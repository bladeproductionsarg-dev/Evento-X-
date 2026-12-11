package ar.bladeproductions.eventox;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 0.8.1 (Felipe): the workout in progress on the lock screen, like a music player: the current exercise, the time
 * since the session started, how many are done and buttons to move between exercises and mark one done with the
 * values the app proposes (last time's top, or the routine's plan). It is a normal notification, not a media
 * session, so it never takes over the music's controls. What is pressed here waits in a queue until the app
 * applies it (right away when the app is alive, otherwise the next time it opens).
 */
final class WorkoutNotice {
    private WorkoutNotice() { }

    interface Listener { void changed(); }
    static volatile Listener listener;

    static JSONObject data(Context c) {
        try { return new JSONObject(EventoNotify.prefs(c).getString("workout", "null")); } catch (Exception e) { return null; }
    }

    static synchronized void show(Context c, JSONObject workout) {
        if (workout == null) { clear(c); return; }
        EventoNotify.prefs(c).edit().putString("workout", workout.toString()).commit();
        render(c, workout);
    }

    static synchronized void clear(Context c) {
        EventoNotify.prefs(c).edit().remove("workout").commit();
        NotificationManagerCompat.from(c).cancel(EventoNotify.ID_WORKOUT);
    }

    static synchronized JSONArray takeQueue(Context c) {
        JSONArray queue;
        try { queue = new JSONArray(EventoNotify.prefs(c).getString("workoutQueue", "[]")); } catch (Exception e) { queue = new JSONArray(); }
        EventoNotify.prefs(c).edit().remove("workoutQueue").commit();
        return queue;
    }

    private static void enqueue(Context c, JSONObject entry) throws Exception {
        JSONArray queue;
        try { queue = new JSONArray(EventoNotify.prefs(c).getString("workoutQueue", "[]")); } catch (Exception e) { queue = new JSONArray(); }
        queue.put(entry);
        EventoNotify.prefs(c).edit().putString("workoutQueue", queue.toString()).commit();
    }

    static int pendingAfter(JSONArray exercises, int from, int direction) {
        int n = exercises.length();
        for (int step = 1; step <= n; step++) {
            int i = ((from + direction * step) % n + n) % n;
            if (!exercises.optJSONObject(i).optBoolean("done")) return i;
        }
        return -1;
    }

    /** A button on the notification: "done", "next" or "previous". */
    static synchronized void act(Context c, String action) {
        JSONObject workout = data(c);
        if (workout == null) return;
        try {
            JSONArray exercises = workout.getJSONArray("exercises");
            if (exercises.length() == 0) return;
            int current = Math.max(0, Math.min(exercises.length() - 1, workout.optInt("current", 0)));
            JSONObject exercise = exercises.getJSONObject(current);
            if ("done".equals(action) && !exercise.optBoolean("done") && exercise.optBoolean("canMark", true)) {
                exercise.put("done", true);
                enqueue(c, new JSONObject().put("type", "done").put("index", current).put("name", exercise.optString("name"))
                    .put("kg", exercise.optDouble("kg", 0)).put("reps", exercise.optInt("reps", 10)).put("at", System.currentTimeMillis()));
                int next = pendingAfter(exercises, current, 1);
                workout.put("current", next < 0 ? current : next);
            } else if ("next".equals(action) || "previous".equals(action)) {
                int next = pendingAfter(exercises, current, "next".equals(action) ? 1 : -1);
                if (next >= 0) workout.put("current", next);
            } else return;
            enqueue(c, new JSONObject().put("type", "focus").put("index", workout.getInt("current")).put("at", System.currentTimeMillis()));
            EventoNotify.prefs(c).edit().putString("workout", workout.toString()).commit();
            render(c, workout);
        } catch (Exception ignored) { return; }
        Listener current = listener;
        if (current != null) current.changed();
    }

    private static PendingIntent button(Context c, String action, int code) {
        Intent intent = new Intent(c, NotifyReceiver.class).setAction(NotifyReceiver.ACTION_WORKOUT).putExtra("do", action);
        return PendingIntent.getBroadcast(c, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void render(Context c, JSONObject workout) {
        JSONArray exercises = workout.optJSONArray("exercises");
        if (exercises == null || exercises.length() == 0) return;
        int total = exercises.length(), done = 0;
        for (int i = 0; i < total; i++) if (exercises.optJSONObject(i).optBoolean("done")) done++;
        int current = Math.max(0, Math.min(total - 1, workout.optInt("current", 0)));
        JSONObject exercise = exercises.optJSONObject(current);
        boolean finished = done == total;
        String title = finished ? "¡Todo hecho!" : exercise.optString("name");
        String text = finished
            ? "Abrí Evento X para guardar la sesión."
            : (current + 1) + " de " + total + " · " + exercise.optString("plan") + (exercise.optString("proposal").isEmpty() ? "" : " · «Hecho» marca " + exercise.optString("proposal"));
        NotificationCompat.Builder builder = EventoNotify.base(c, EventoNotify.CHANNEL_WORKOUT, "rutina")
            .setAutoCancel(false)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory("workout")
            .setContentTitle(title)
            .setContentText(text)
            .setSubText(workout.optString("routine") + " · " + done + "/" + total)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setProgress(total, done, false)
            .setShowWhen(true)
            .setWhen(workout.optLong("startedAt", System.currentTimeMillis()))
            .setUsesChronometer(true);
        if (!finished) {
            if (total - done > 1) builder.addAction(0, "◀ Anterior", button(c, "previous", 851));
            // Without a weight to propose «Hecho» opens the app to type it, instead of marking 0 kg.
            builder.addAction(0, "✓ Hecho", exercise.optBoolean("canMark", true) ? button(c, "done", 852) : StepsWidgetProvider.openApp(c, "rutina"));
            if (total - done > 1) builder.addAction(0, "Siguiente ▶", button(c, "next", 853));
        }
        EventoNotify.post(c, EventoNotify.ID_WORKOUT, builder);
    }
}
