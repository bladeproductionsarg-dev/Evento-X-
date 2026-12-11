package ar.bladeproductions.eventox;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

public class StepsWorker extends Worker {
    public StepsWorker(@NonNull Context context, @NonNull WorkerParameters params) { super(context, params); }

    @NonNull @Override public Result doWork() {
        Context c = getApplicationContext();
        CountDownLatch latch = new CountDownLatch(1);
        StepsRepository.refresh(c, false, state -> latch.countDown());
        try { latch.await(20, TimeUnit.SECONDS); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
        // Geofences disappear when location is switched off or Play services resets: put the gym zone back.
        try { GymMonitor.restore(c); } catch (RuntimeException ignored) { }
        StepsScheduler.scheduleMidnight(c);
        // The 20:00 reminder survives a cleared alarm (an app update, the clock changed).
        EventoNotify.scheduleReminder(c);
        return Result.success();
    }
}
