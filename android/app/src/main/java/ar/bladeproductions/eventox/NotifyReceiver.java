package ar.bladeproductions.eventox;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** The 20:00 reminder alarm and the buttons of the workout on the lock screen. */
public class NotifyReceiver extends BroadcastReceiver {
    static final String ACTION_REMINDER = "ar.bladeproductions.eventox.REMINDER";
    static final String ACTION_WORKOUT = "ar.bladeproductions.eventox.WORKOUT";

    @Override public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        String action = intent.getAction();
        if (ACTION_WORKOUT.equals(action)) { WorkoutNotice.act(c, intent.getStringExtra("do")); return; }
        if (!ACTION_REMINDER.equals(action)) return;
        // Read today's steps first, so the reminder never asks for steps that are already done.
        PendingResult pending = goAsync();
        try {
            StepsRepository.refresh(c, false, state -> {
                try { EventoNotify.remind(c); } finally { pending.finish(); }
            });
        } catch (RuntimeException e) {
            EventoNotify.remind(c);
            pending.finish();
        }
    }
}
