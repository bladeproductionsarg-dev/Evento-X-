package ar.bladeproductions.eventox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Debug builds only: the emulator checks press the lock-screen buttons and fire the 20:00 reminder without
 * waiting for it (adb shell am broadcast -n ar.bladeproductions.eventox.dev/ar.bladeproductions.eventox.DebugNotifyReceiver --es do done).
 */
public class DebugNotifyReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        String what = intent.getStringExtra("do");
        if ("reminder".equals(what)) {
            EventoNotify.prefs(c).edit().remove("reminder").commit();
            EventoNotify.remind(c);
        } else if ("arrival".equals(what)) {
            EventoNotify.prefs(c).edit().remove("arrival").commit();
            EventoNotify.arrival(c);
        } else if (what != null) WorkoutNotice.act(c, what);
        Log.i("EventoXDebug", "notify " + what + " allowed=" + EventoNotify.allowed(c));
    }
}
