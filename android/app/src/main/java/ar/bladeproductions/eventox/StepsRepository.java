package ar.bladeproductions.eventox;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsGroupedByPeriodResponse;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.LocalTimeRangeFilter;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.text.SimpleDateFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneId;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Executors;

/**
 * Single source of today's steps for the app and the home screen widget. Reads the daily total from
 * Health Connect, stores only the last total and its time, and refreshes every widget.
 */
final class StepsRepository {
    static final String READ_STEPS = "android.permission.health.READ_STEPS";
    static final String READ_IN_BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";

    interface Callback { void done(StepsState state); }
    interface HistoryCallback { void done(JSArray days); }

    private StepsRepository() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("evento_x_steps", Context.MODE_PRIVATE); }

    static String today() { return LocalDate.now(ZoneId.systemDefault()).toString(); }

    static boolean available(Context c) {
        return Build.VERSION.SDK_INT >= 34 && c.getSystemService(HealthConnectManager.class) != null;
    }

    static boolean permitted(Context c) {
        return Build.VERSION.SDK_INT >= 34 && c.checkSelfPermission(READ_STEPS) == PackageManager.PERMISSION_GRANTED;
    }

    /** Health Connect versions that offer reading with the app closed define this permission. */
    static boolean backgroundSupported(Context c) {
        if (!available(c)) return false;
        try {
            c.getPackageManager().getPermissionInfo(READ_IN_BACKGROUND, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    static boolean backgroundGranted(Context c) {
        return backgroundSupported(c) && c.checkSelfPermission(READ_IN_BACKGROUND) == PackageManager.PERMISSION_GRANTED;
    }

    private static final Object LOCK = new Object();
    private static StepsLedger cached;

    /** Today's ledger (Health Connect total plus sensor stretches), loaded once and kept in memory. */
    static StepsLedger ledger(Context c) {
        synchronized (LOCK) {
            if (cached == null) {
                SharedPreferences p = prefs(c);
                cached = StepsLedger.decode(p.getString("ledger", null), today());
                if (cached == null) cached = migrate(p);
                // The process died while listening: that stretch ended with its last step.
                StepsLedger.Session open = cached.openSession();
                if (open != null) cached.stop(Math.max(open.start, open.lastStepAt));
            }
            return cached;
        }
    }

    /** 0.6 stored only the last total and its time: keep it as today's Health Connect total if it is from today. */
    private static StepsLedger migrate(SharedPreferences p) {
        String day = p.getString("day", null);
        StepsLedger ledger = new StepsLedger(day == null ? today() : day);
        String status = p.getString("status", StepsState.PENDING);
        if (day != null && (StepsState.READY.equals(status) || StepsState.EMPTY.equals(status)))
            ledger.healthConnectTotal(StepsState.EMPTY.equals(status) ? null : p.getLong("count", 0), p.getLong("readAt", 0));
        return ledger;
    }

    interface Change { void apply(StepsLedger ledger); }

    /** Applies a change under the lock, rolling over to a new day first, and saves it. */
    static StepsLedger update(Context c, Change change) {
        StepsLedger ledger;
        synchronized (LOCK) {
            ledger = ledger(c);
            ledger.rollover(today(), System.currentTimeMillis());
            change.apply(ledger);
            prefs(c).edit().putString("ledger", ledger.encode()).apply();
        }
        // 0.8.1: the goal (and the full day) is noticed with whatever total arrives first, app open or closed.
        try {
            StepsState state = display(c);
            if (state.hasNumber()) EventoNotify.onSteps(c, state.count);
        } catch (RuntimeException ignored) { }
        return ledger;
    }

    /** Same as {@link #update} but only in memory: the sensor saves every few seconds and when it stops. */
    static void touch(Context c, Change change) {
        synchronized (LOCK) {
            StepsLedger ledger = ledger(c);
            ledger.rollover(today(), System.currentTimeMillis());
            change.apply(ledger);
        }
    }

    static StepsState display(Context c) {
        StepsLedger copy;
        synchronized (LOCK) { copy = StepsLedger.decode(ledger(c).encode(), today()); }
        return StepsState.forDisplay(copy, today(), available(c), permitted(c), prefs(c).getString("error", null));
    }

    static String time(long at) {
        return at == 0 ? "" : new SimpleDateFormat("HH:mm", Locale.US).format(new Date(at));
    }

    interface Answer { void done(Long value, boolean ok); }

    private static void aggregate(Context c, Instant from, Instant to, Answer answer) {
        if (!to.isAfter(from)) { answer.done(0L, true); return; }
        TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder().setStartTime(from).setEndTime(to).build();
        AggregateRecordsRequest<Long> request = new AggregateRecordsRequest.Builder<Long>(range)
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
        try {
            c.getSystemService(HealthConnectManager.class).aggregate(request, EXECUTOR,
                new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                    @Override public void onResult(AggregateRecordsResponse<Long> result) { answer.done(result.get(StepsRecord.STEPS_COUNT_TOTAL), true); }
                    @Override public void onError(HealthConnectException error) {
                        markError(c, "Health Connect no respondió (" + error.getErrorCode() + ").");
                        answer.done(null, false);
                    }
                });
        } catch (RuntimeException error) {
            markError(c, "No se pudo consultar Health Connect.");
            answer.done(null, false);
        }
    }

    private static final java.util.concurrent.ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    /**
     * Reads today's total and, for every sensor stretch that still adds steps, what Health Connect holds inside
     * that stretch. The total is read first: if Health Connect writes between the two reads we briefly show a
     * few steps less, never the same steps twice. From the background this only works with the background
     * permission; otherwise the stored value is kept and shown as pending once the day changes.
     */
    static void refresh(Context context, boolean foreground, Callback callback) {
        Context c = context.getApplicationContext();
        if (!available(c) || !permitted(c) || (!foreground && !backgroundGranted(c))) {
            finish(c, callback);
            return;
        }
        String day = today();
        Instant now = Instant.now();
        Instant start = LocalDate.now(ZoneId.systemDefault()).atStartOfDay(ZoneId.systemDefault()).toInstant();
        aggregate(c, start, now, (total, ok) -> {
            if (!ok || !day.equals(today())) { finish(c, callback); return; }
            prefs(c).edit().remove("error").apply();
            update(c, ledger -> {
                ledger.healthConnectTotal(total, now.toEpochMilli());
                ledger.cut(now.toEpochMilli());
            });
            // Recent stretches every time; older ones still waiting for Health Connect, at most every 10 minutes.
            List<long[]> windows = new java.util.ArrayList<>();
            long t = now.toEpochMilli();
            synchronized (LOCK) {
                for (StepsLedger.Session s : ledger(c).sessions) {
                    if (s.open() || s.pending() == 0) continue;
                    boolean recent = t - s.end < 15 * 60_000;
                    if (!recent && t - s.checkedAt < 10 * 60_000) continue;
                    windows.add(new long[] { s.start, s.end });
                    if (windows.size() >= 12) break;
                }
            }
            windows(c, day, windows, 0, callback);
        });
    }

    private static void windows(Context c, String day, List<long[]> windows, int index, Callback callback) {
        if (index >= windows.size()) { finish(c, callback); return; }
        long[] w = windows.get(index);
        aggregate(c, Instant.ofEpochMilli(w[0]), Instant.ofEpochMilli(w[1]), (inside, ok) -> {
            // A failed read keeps what we knew: we never assume Health Connect already has those steps.
            if (ok && day.equals(today())) update(c, ledger -> ledger.healthConnectWindow(w[0], inside == null ? 0 : inside, System.currentTimeMillis()));
            windows(c, day, windows, index + 1, callback);
        });
    }

    /**
     * Totals per local day for the last {@code days} days, grouped by Health Connect itself. Nothing is stored:
     * the chart asks again each time. Days without data are left out; errors answer an empty list.
     */
    static void history(Context context, int days, HistoryCallback callback) {
        Context c = context.getApplicationContext();
        if (!available(c) || !permitted(c)) {
            callback.done(new JSArray());
            return;
        }
        LocalDateTime start = LocalDate.now(ZoneId.systemDefault()).minusDays(days - 1).atStartOfDay();
        LocalDateTime end = LocalDate.now(ZoneId.systemDefault()).plusDays(1).atStartOfDay();
        LocalTimeRangeFilter range = new LocalTimeRangeFilter.Builder().setStartTime(start).setEndTime(end).build();
        AggregateRecordsRequest<Long> request = new AggregateRecordsRequest.Builder<Long>(range)
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
        try {
            c.getSystemService(HealthConnectManager.class).aggregateGroupByPeriod(request, Period.ofDays(1), Executors.newSingleThreadExecutor(),
                new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<Long>>, HealthConnectException>() {
                    @Override public void onResult(List<AggregateRecordsGroupedByPeriodResponse<Long>> result) {
                        JSArray list = new JSArray();
                        for (AggregateRecordsGroupedByPeriodResponse<Long> group : result) {
                            Long total = group.get(StepsRecord.STEPS_COUNT_TOTAL);
                            if (total == null) continue;
                            JSObject day = new JSObject();
                            day.put("day", group.getStartTime().toLocalDate().toString());
                            day.put("count", total);
                            list.put(day);
                        }
                        callback.done(list);
                    }
                    @Override public void onError(HealthConnectException error) {
                        callback.done(new JSArray());
                    }
                });
        } catch (RuntimeException error) {
            callback.done(new JSArray());
        }
    }

    private static void markError(Context c, String message) {
        prefs(c).edit().putString("error", message).putLong("errorAt", System.currentTimeMillis()).commit();
    }

    static void finish(Context c, Callback callback) {
        StepsWidgetProvider.updateAll(c);
        if (callback != null) callback.done(display(c));
    }

    static JSObject toJS(Context c, StepsState s) {
        JSObject data = new JSObject();
        data.put("status", s.status);
        if (s.hasNumber()) {
            data.put("count", s.count);
            data.put("synced", s.synced);
            data.put("syncedAt", s.syncedAt);
            data.put("pending", s.pending);
        }
        data.put("live", s.live);
        data.put("sensor", LiveSteps.sensorAvailable(c));
        data.put("motionGranted", LiveSteps.permitted(c));
        data.put("day", s.day);
        if (s.readAt > 0) data.put("readAt", s.readAt);
        if (s.error != null) data.put("error", s.error);
        data.put("backgroundSupported", backgroundSupported(c));
        data.put("backgroundGranted", backgroundGranted(c));
        data.put("widgets", StepsWidgetProvider.ids(c).length);
        data.put("pinSupported", StepsWidgetProvider.pinSupported(c));
        return data;
    }
}
