package ar.bladeproductions.eventox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.health.connect.HealthConnectManager;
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
        long count = intent.getLongExtra("count", 1000);
        PendingResult pending = goAsync();
        Instant end = Instant.now().minus(1, ChronoUnit.MINUTES);
        StepsRecord record = new StepsRecord.Builder(
            new Metadata.Builder().setRecordingMethod(Metadata.RECORDING_METHOD_MANUAL_ENTRY).build(),
            end.minus(5, ChronoUnit.MINUTES), end, count).build();
        c.getSystemService(HealthConnectManager.class).insertRecords(Collections.singletonList(record), Executors.newSingleThreadExecutor(),
            new OutcomeReceiver<InsertRecordsResponse, HealthConnectException>() {
                @Override public void onResult(InsertRecordsResponse response) { Log.i("EventoXDebug", "steps inserted " + count); pending.finish(); }
                @Override public void onError(HealthConnectException error) { Log.e("EventoXDebug", "steps insert failed " + error.getErrorCode() + " " + error.getMessage()); pending.finish(); }
            });
    }
}
