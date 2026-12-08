package ar.bladeproductions.eventox;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

/**
 * The phone's step sensor, only while Inicio or Pasos are on screen.
 *
 * TYPE_STEP_COUNTER is the reference (a hardware counter since boot, the same sensor Health Connect uses to
 * record the phone's steps). TYPE_STEP_DETECTOR fires on each step with less delay, so the number reacts right
 * away; the next counter reading replaces those provisional steps. The count of a stretch never goes back.
 * Each stretch starts from 0 at registration, so a reboot or the counter's own value never matters.
 */
final class LiveSteps implements SensorEventListener {
    interface Listener { void changed(StepsState state); }

    private static LiveSteps running;

    private final Context context;
    private final SensorManager sensors;
    private final Listener listener;
    private long base = -1;          // counter value when the stretch started
    private long counterSteps;       // steps by the counter since then
    private long detectorSince;      // detector steps since the last counter reading
    private long shown;              // steps of this stretch already reported
    private long lastPersist;
    private final Handler main = new Handler(Looper.getMainLooper());

    private LiveSteps(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.sensors = context.getSystemService(SensorManager.class);
        this.listener = listener;
    }

    static boolean sensorAvailable(Context c) {
        SensorManager sensors = c.getSystemService(SensorManager.class);
        return sensors != null && (sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null || sensors.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR) != null);
    }

    /** Android 10+ asks for "Physical activity" before handing out the step sensors. */
    static boolean permitted(Context c) {
        return Build.VERSION.SDK_INT < 29 || c.checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED;
    }

    static synchronized boolean isRunning() { return running != null; }

    /** Starts listening. Returns false when there is no sensor or no permission: Health Connect alone keeps working. */
    static synchronized boolean start(Context c, Listener listener) {
        if (running != null) return true;
        if (!sensorAvailable(c) || !permitted(c)) return false;
        LiveSteps live = new LiveSteps(c, listener);
        if (!live.register()) return false;
        running = live;
        StepsRepository.update(c, ledger -> ledger.start(System.currentTimeMillis()));
        return true;
    }

    /** Stops listening and keeps the stretch so Health Connect can be reconciled with it later. */
    static synchronized void stop(Context c) {
        if (running != null) {
            running.sensors.unregisterListener(running);
            running = null;
        }
        StepsRepository.update(c, ledger -> ledger.stop(System.currentTimeMillis()));
    }

    /** Debug builds and tests: pretend the sensor saw {@code steps} more steps. */
    static synchronized void inject(Context c, long steps, Listener fallback) {
        if (running == null) {
            LiveSteps virtual = new LiveSteps(c, fallback);
            running = virtual;
            StepsRepository.update(c, ledger -> ledger.start(System.currentTimeMillis()));
        }
        running.counted(running.shown + steps, true);
    }

    private boolean register() {
        Sensor counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        Sensor detector = sensors.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR);
        boolean ok = false;
        // No batching: report as soon as the hardware knows.
        if (counter != null) ok |= sensors.registerListener(this, counter, SensorManager.SENSOR_DELAY_FASTEST, 0);
        if (detector != null) ok |= sensors.registerListener(this, detector, SensorManager.SENSOR_DELAY_FASTEST, 0);
        return ok;
    }

    @Override public void onSensorChanged(SensorEvent event) {
        synchronized (LiveSteps.class) {
            if (running != this) return;
            // A new day starts a new stretch from 0.
            String day = StepsRepository.today();
            if (!day.equals(StepsRepository.ledger(context).day)) {
                StepsRepository.update(context, ledger -> { });
                base = -1;
                counterSteps = 0;
                detectorSince = 0;
                shown = 0;
            }
            if (event.sensor.getType() == Sensor.TYPE_STEP_COUNTER) {
                long value = (long) event.values[0];
                if (base < 0) { base = value - counterSteps; return; } // first reading is the starting point
                if (value < base + counterSteps) base = value - counterSteps; // counter restarted: keep what we had
                counterSteps = value - base;
                detectorSince = 0;
                counted(counterSteps, false);
            } else if (event.sensor.getType() == Sensor.TYPE_STEP_DETECTOR) {
                detectorSince += Math.max(1, (long) event.values[0]);
                counted(counterSteps + detectorSince, false);
            }
        }
    }

    private void counted(long steps, boolean force) {
        if (steps <= shown) return;
        long now = System.currentTimeMillis();
        long delta = steps - shown;
        shown = steps;
        boolean save = force || now - lastPersist > 5000;
        if (save) {
            lastPersist = now;
            StepsRepository.update(context, ledger -> ledger.sensed(delta, now));
        } else {
            StepsRepository.touch(context, ledger -> ledger.sensed(delta, now));
        }
        StepsState state = StepsRepository.display(context);
        if (listener != null) main.post(() -> listener.changed(state));
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) { }
}
