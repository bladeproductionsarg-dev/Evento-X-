package ar.bladeproductions.eventox;

import android.content.Context;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.concurrent.TimeUnit;

/** Keeps the widget, the steps notifications and the gym zone fresh with the app closed, at a battery-friendly pace. */
final class StepsScheduler {
    static final String WORK = "evento-x-steps";
    static final long MINUTES = 30;

    private StepsScheduler() { }

    // 0.8.1: always, not only with a widget: the steps goal and the full day are noticed with the app closed.
    static void ensure(Context c) {
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(StepsWorker.class, MINUTES, TimeUnit.MINUTES, 10, TimeUnit.MINUTES).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request);
        scheduleMidnight(c);
    }

    static void scheduleMidnight(Context c) {
        if (StepsWidgetProvider.ids(c).length > 0) StepsWidgetProvider.scheduleMidnightAlarm(c);
    }

    /** Kept for the widget's removal: since 0.8.1 the work stays, the notifications need it. */
    static void cancelIfUnused(Context c) { }
}
