package ar.bladeproductions.eventox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectManager;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.InsertRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.datatypes.Metadata;
import android.health.connect.datatypes.StepsRecord;
import android.os.OutcomeReceiver;
import android.util.Log;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.concurrent.Executors;

/** adb shell am broadcast -a ar.bladeproductions.eventox.DEBUG_STEPS --el count 1234 (writes steps for the last minutes). */
public class DebugStepsReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        // --el live N: as if the phone's step sensor had counted N more steps (the emulator has no step sensor).
        long live = intent.getLongExtra("live", 0);
        if (live > 0) {
            HealthStepsPlugin.injectLive(c, live);
            Log.i("EventoXDebug", "live +" + live + " total=" + StepsRepository.display(c).count + " pending=" + StepsRepository.display(c).pending);
            return;
        }
        long count = intent.getLongExtra("count", 1000);
        PendingResult pending = goAsync();
        if (count <= 0) { diagnose(c, pending); return; } // count 0: only report what reads see
        Instant end = Instant.now().minus(1, ChronoUnit.MINUTES);
        Instant start = end.minus(5, ChronoUnit.MINUTES);
        // --ez inSession true: a record inside the current sensor stretch (as Health Connect or a watch would write it).
        // The newest stretch in which the "sensor" counted steps: Health Connect writes them with those times.
        StepsLedger.Session walked = null;
        for (StepsLedger.Session s : StepsRepository.ledger(c).sessions) if (s.steps > 0 && (walked == null || s.start > walked.start)) walked = s;
        if (intent.getBooleanExtra("inSession", false) && walked != null) {
            long now = System.currentTimeMillis();
            start = Instant.ofEpochMilli(walked.start + 300);
            end = Instant.ofEpochMilli(Math.min(now - 200, walked.windowEnd(now) - 300));
        }
        // --el earlierMinutes M: steps that arrive late for an earlier hour of today (e.g. a watch syncing).
        long earlier = intent.getLongExtra("earlierMinutes", 0);
        if (earlier > 0) {
            end = Instant.now().minus(earlier, ChronoUnit.MINUTES);
            start = end.minus(10, ChronoUnit.MINUTES);
            Instant today = java.time.LocalDate.now().atStartOfDay(java.time.ZoneId.systemDefault()).toInstant();
            if (start.isBefore(today)) start = today; // stays inside today, even just after midnight
        }
        StepsRecord record = new StepsRecord.Builder(
            new Metadata.Builder().setRecordingMethod(Metadata.RECORDING_METHOD_MANUAL_ENTRY).build(),
            start, end, count).build();
        c.getSystemService(HealthConnectManager.class).insertRecords(Collections.singletonList(record), Executors.newSingleThreadExecutor(),
            new OutcomeReceiver<InsertRecordsResponse, HealthConnectException>() {
                @Override public void onResult(InsertRecordsResponse response) { Log.i("EventoXDebug", "steps inserted " + count); diagnose(c, pending); }
                @Override public void onError(HealthConnectException error) { Log.e("EventoXDebug", "steps insert failed " + error.getErrorCode() + " " + error.getMessage()); pending.finish(); }
            });
    }

    // Logs what an aggregate (subject to Health Connect's source priority) and a raw read see for today.
    private static void diagnose(Context c, PendingResult pending) {
        HealthConnectManager hc = c.getSystemService(HealthConnectManager.class);
        TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder()
            .setStartTime(java.time.LocalDate.now(java.time.ZoneId.systemDefault()).atStartOfDay(java.time.ZoneId.systemDefault()).toInstant()).setEndTime(Instant.now()).build();
        hc.aggregate(new AggregateRecordsRequest.Builder<Long>(range).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build(),
            Executors.newSingleThreadExecutor(), new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                @Override public void onResult(AggregateRecordsResponse<Long> r) {
                    Log.i("EventoXDebug", "aggregate today=" + r.get(StepsRecord.STEPS_COUNT_TOTAL));
                    hc.readRecords(new ReadRecordsRequestUsingFilters.Builder<>(StepsRecord.class).setTimeRangeFilter(range).build(),
                        Executors.newSingleThreadExecutor(), new OutcomeReceiver<ReadRecordsResponse<StepsRecord>, HealthConnectException>() {
                            @Override public void onResult(ReadRecordsResponse<StepsRecord> raw) {
                                long sum = 0; for (StepsRecord s : raw.getRecords()) sum += s.getCount();
                                Log.i("EventoXDebug", "raw today records=" + raw.getRecords().size() + " sum=" + sum); pending.finish();
                            }
                            @Override public void onError(HealthConnectException e) { Log.e("EventoXDebug", "raw failed " + e.getMessage()); pending.finish(); }
                        });
                }
                @Override public void onError(HealthConnectException e) { Log.e("EventoXDebug", "aggregate failed " + e.getMessage()); pending.finish(); }
            });
    }
}
