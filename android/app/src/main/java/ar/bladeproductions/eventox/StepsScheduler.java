package ar.bladeproductions.eventox;

import android.content.Context;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.concurrent.TimeUnit;

/** Keeps the widget and the gym zone fresh with the app closed, at a battery-friendly pace. */
final class StepsScheduler {
    static final String WORK = "evento-x-steps";
    static final long MINUTES = 30;

    private StepsScheduler() { }

    static void ensure(Context c) {
        if (StepsWidgetProvider.ids(c).length == 0) return;
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(StepsWorker.class, MINUTES, TimeUnit.MINUTES, 10, TimeUnit.MINUTES).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request);
        scheduleMidnight(c);
    }

    static void scheduleMidnight(Context c) {
        if (StepsWidgetProvider.ids(c).length > 0) StepsWidgetProvider.scheduleMidnightAlarm(c);
    }

    static void cancelIfUnused(Context c) {
        if (StepsWidgetProvider.ids(c).length == 0) WorkManager.getInstance(c).cancelUniqueWork(WORK);
    }
}
