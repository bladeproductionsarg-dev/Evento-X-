package ar.bladeproductions.eventox;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
public class GymBootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction()) && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        StepsScheduler.ensure(c);
        StepsWidgetProvider.updateAll(c);
        EventoNotify.scheduleReminder(c);
        // An open workout comes back on the lock screen after a restart.
        org.json.JSONObject workout = WorkoutNotice.data(c);
        if (workout != null) WorkoutNotice.render(c, workout);
        PendingResult pending = goAsync();
        GymMonitor.restore(c).addOnCompleteListener(task -> pending.finish());
    }
}
