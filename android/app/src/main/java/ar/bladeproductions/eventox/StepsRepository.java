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

    static StepsState stored(Context c) {
        SharedPreferences p = prefs(c);
        String day = p.getString("day", null);
        if (day == null) return null;
        return new StepsState(p.getString("status", StepsState.PENDING), p.getLong("count", 0), day, p.getLong("readAt", 0), p.getString("error", null));
    }

    static void store(Context c, StepsState s) {
        prefs(c).edit().putString("status", s.status).putLong("count", s.count).putString("day", s.day)
            .putLong("readAt", s.readAt).putString("error", s.error).commit();
    }

    static StepsState display(Context c) {
        return StepsState.forDisplay(stored(c), today(), available(c), permitted(c));
    }

    static String time(long at) {
        return at == 0 ? "" : new SimpleDateFormat("HH:mm", Locale.US).format(new Date(at));
    }

    /**
     * Reads today's total. From the background this only works with the background permission; otherwise the
     * stored value is kept and shown as pending once the day changes.
     */
    static void refresh(Context context, boolean foreground, Callback callback) {
        Context c = context.getApplicationContext();
        if (!available(c) || !permitted(c) || (!foreground && !backgroundGranted(c))) {
            finish(c, callback);
            return;
        }
        String day = today();
        Instant start = LocalDate.now(ZoneId.systemDefault()).atStartOfDay(ZoneId.systemDefault()).toInstant();
        TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(Instant.now()).build();
        AggregateRecordsRequest<Long> request = new AggregateRecordsRequest.Builder<Long>(range)
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
        try {
            c.getSystemService(HealthConnectManager.class).aggregate(request, Executors.newSingleThreadExecutor(),
                new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                    @Override public void onResult(AggregateRecordsResponse<Long> result) {
                        // The day may have changed while Health Connect answered: never label it as the new day.
                        if (day.equals(today())) store(c, StepsState.read(day, result.get(StepsRecord.STEPS_COUNT_TOTAL), System.currentTimeMillis()));
                        finish(c, callback);
                    }
                    @Override public void onError(HealthConnectException error) {
                        markError(c, "Health Connect no respondió (" + error.getErrorCode() + ").");
                        finish(c, callback);
                    }
                });
        } catch (RuntimeException error) {
            markError(c, "No se pudo consultar Health Connect.");
            finish(c, callback);
        }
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

    private static void finish(Context c, Callback callback) {
        StepsWidgetProvider.updateAll(c);
        if (callback != null) callback.done(display(c));
    }

    static JSObject toJS(Context c, StepsState s) {
        JSObject data = new JSObject();
        data.put("status", s.status);
        if (s.hasNumber()) data.put("count", s.count);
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
