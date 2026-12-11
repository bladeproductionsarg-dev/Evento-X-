package ar.bladeproductions.eventox;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.BitmapFactory;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * 0.8.1 (Felipe): Evento X tells you, also with the phone locked, when you arrive at the gym, when today's steps
 * reach the goal, when the whole day is done (steps and gym) and, at 20:00, what is still missing so the streak
 * is not lost. Each notice is posted at most once a day. The app hands over what only it knows (gym days,
 * today's routine, the streak, a saved session) with {@link #savePlan}; the steps goal is the widget's.
 */
final class EventoNotify {
    static final String CHANNEL_ARRIVAL = "llegada";
    static final String CHANNEL_GOALS = "logros";
    static final String CHANNEL_REMINDER = "recordatorio";
    static final String CHANNEL_WORKOUT = "entrenamiento";
    static final int ID_ARRIVAL = 81;
    static final int ID_STEPS = 82;
    static final int ID_DAY = 83;
    static final int ID_REMINDER = 84;
    static final int ID_WORKOUT = 85;
    static final int REMINDER_HOUR = 20;

    private EventoNotify() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("evento_x_notify", Context.MODE_PRIVATE); }

    static String today() { return LocalDate.now(ZoneId.systemDefault()).toString(); }

    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        return NotificationManagerCompat.from(c).areNotificationsEnabled();
    }

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel arrival = new NotificationChannel(CHANNEL_ARRIVAL, "Llegada al gimnasio", NotificationManager.IMPORTANCE_HIGH);
        arrival.setDescription("Cuando Evento X registra que llegaste a tu gimnasio.");
        NotificationChannel goals = new NotificationChannel(CHANNEL_GOALS, "Metas cumplidas", NotificationManager.IMPORTANCE_DEFAULT);
        goals.setDescription("Meta de pasos del día y jornada completa (pasos y gimnasio).");
        NotificationChannel reminder = new NotificationChannel(CHANNEL_REMINDER, "Recordatorio de racha", NotificationManager.IMPORTANCE_HIGH);
        reminder.setDescription("A las 20:00, si todavía falta algo para no perder la racha.");
        NotificationChannel workout = new NotificationChannel(CHANNEL_WORKOUT, "Entrenamiento en curso", NotificationManager.IMPORTANCE_LOW);
        workout.setDescription("El ejercicio actual en la pantalla de bloqueo, con botones para marcarlo.");
        workout.setShowBadge(false);
        for (NotificationChannel channel : new NotificationChannel[] { arrival, goals, reminder, workout }) {
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
            manager.createNotificationChannel(channel);
        }
    }

    // ---------- What the app knows ----------

    static JSONObject plan(Context c) {
        try { return new JSONObject(prefs(c).getString("plan", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    /** Saves the app's view of today and re-checks the full-day notice (a session saved just now completes it). */
    static void savePlan(Context c, JSONObject plan) {
        prefs(c).edit().putString("plan", plan.toString()).apply();
        scheduleReminder(c);
        checkDay(c);
    }

    /** JS weekday (0 = Sunday) of a date. */
    static int weekday(LocalDate date) { return date.getDayOfWeek().getValue() % 7; }

    static boolean gymDayToday(Context c) {
        JSONArray days = plan(c).optJSONArray("gymDays");
        if (days == null) return false;
        int today = weekday(LocalDate.now(ZoneId.systemDefault()));
        for (int i = 0; i < days.length(); i++) if (days.optInt(i, -1) == today) return true;
        return false;
    }

    static String routineToday(Context c) {
        JSONObject routines = plan(c).optJSONObject("routines");
        if (routines == null) return null;
        String name = routines.optString(String.valueOf(weekday(LocalDate.now(ZoneId.systemDefault()))), "");
        return name.isEmpty() ? null : name;
    }

    /** Gym done today: the arrival was recorded here, or the app counted attendance or saved a session today. */
    static boolean gymDone(Context c) {
        return GymStore.recordedToday(c) || today().equals(plan(c).optString("gymDoneDate", ""));
    }

    static long stepsToday(Context c) {
        StepsState state = StepsRepository.display(c);
        return state.hasNumber() ? state.count : -1;
    }

    private static boolean once(Context c, String key) {
        String today = today();
        SharedPreferences p = prefs(c);
        synchronized (EventoNotify.class) {
            if (today.equals(p.getString(key, ""))) return false;
            p.edit().putString(key, today).commit();
            return true;
        }
    }

    // ---------- Notices ----------

    static NotificationCompat.Builder base(Context c, String channel, String route) {
        return new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_evento)
            .setLargeIcon(BitmapFactory.decodeResource(c.getResources(), R.drawable.widget_emblem))
            .setColor(0xFFB78BFF)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(StepsWidgetProvider.openApp(c, route));
    }

    @android.annotation.SuppressLint("MissingPermission")
    static void post(Context c, int id, NotificationCompat.Builder builder) {
        if (!allowed(c)) return;
        channels(c);
        try { NotificationManagerCompat.from(c).notify(id, builder.build()); } catch (SecurityException ignored) { }
    }

    /** The geofence recorded today's visit. */
    static void arrival(Context c) {
        if (!allowed(c) || !once(c, "arrival")) return;
        String routine = routineToday(c);
        String text = routine != null ? "Tu asistencia de hoy ya cuenta. Tocá para empezar «" + routine + "»." : "Tu asistencia de hoy ya cuenta.";
        post(c, ID_ARRIVAL, base(c, CHANNEL_ARRIVAL, "rutina").setContentTitle("Llegaste al gimnasio").setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text)).setCategory(NotificationCompat.CATEGORY_STATUS));
        checkDay(c);
    }

    /** Called with every new total: the goal notice once a day, then the full day when the gym is done too. */
    static void onSteps(Context c, long count) {
        if (count < 0) return;
        int goal = WidgetRing.goal(c);
        if (count < goal) return;
        if (allowed(c) && once(c, "steps")) {
            String text = "Llegaste a " + format(count) + " pasos. " + (gymDone(c) || !gymDayToday(c) ? "Sumaste un día a tu racha de pasos." : "Ahora falta el gimnasio para completar el día.");
            post(c, ID_STEPS, base(c, CHANNEL_GOALS, "pasos").setContentTitle("Meta de pasos cumplida · " + format(goal))
                .setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text)));
        }
        checkDay(c);
    }

    /** Steps goal and gym, both today. */
    static void checkDay(Context c) {
        if (!allowed(c) || !gymDone(c)) return;
        long steps = stepsToday(c);
        if (steps < WidgetRing.goal(c)) return;
        if (!once(c, "day")) return;
        int streak = plan(c).optInt("streak", 0);
        String text = "Meta de pasos y gimnasio, los dos hoy." + (streak > 0 ? " Tu racha va en " + streak + (streak == 1 ? " día." : " días.") : "");
        NotificationManagerCompat.from(c).cancel(ID_STEPS);
        post(c, ID_DAY, base(c, CHANNEL_GOALS, "inicio").setContentTitle("¡Jornada completa!")
            .setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text)));
    }

    static String format(long value) { return NumberFormat.getIntegerInstance(StepsState.locale()).format(value); }

    // ---------- 20:00 reminder ----------

    static long nextReminder() {
        ZoneId zone = ZoneId.systemDefault();
        LocalDateTime now = LocalDateTime.now(zone);
        LocalDateTime at = now.toLocalDate().atTime(REMINDER_HOUR, 0);
        if (!at.isAfter(now)) at = at.plusDays(1);
        return at.atZone(zone).toInstant().toEpochMilli();
    }

    static PendingIntent reminderIntent(Context c) {
        Intent intent = new Intent(c, NotifyReceiver.class).setAction(NotifyReceiver.ACTION_REMINDER);
        return PendingIntent.getBroadcast(c, 84, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void scheduleReminder(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        long at = nextReminder();
        PendingIntent intent = reminderIntent(c);
        try {
            if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent);
            else alarms.setWindow(AlarmManager.RTC_WAKEUP, at, 10 * 60_000L, intent);
        } catch (SecurityException e) {
            alarms.setWindow(AlarmManager.RTC_WAKEUP, at, 10 * 60_000L, intent);
        }
    }

    /** What is still missing today, or null when nothing is. Pure so it can be unit tested. */
    static String reminderText(boolean gymDay, boolean gymDone, long steps, int goal, int streak, int stepStreak) {
        boolean gymMissing = gymDay && !gymDone;
        boolean stepsMissing = steps >= 0 && steps < goal;
        if (!gymMissing && !stepsMissing) return null;
        String left = stepsMissing ? format(goal - steps) + " pasos" : null;
        if (gymMissing && stepsMissing) return "Hoy te falta ir al gimnasio y " + left + " para la meta." + (streak > 0 ? " No pierdas tu racha de " + streak + (streak == 1 ? " día." : " días.") : "");
        if (gymMissing) return "Hoy toca gimnasio y todavía no fuiste." + (streak > 0 ? " Tenés hasta la medianoche para no perder tu racha de " + streak + (streak == 1 ? " día." : " días.") : " Tenés hasta la medianoche.");
        return "Te faltan " + left + " para la meta de hoy." + (stepStreak > 0 ? " No cortes tu racha de pasos de " + stepStreak + (stepStreak == 1 ? " día." : " días.") : "");
    }

    static void remind(Context c) {
        scheduleReminder(c);
        if (!allowed(c) || !once(c, "reminder")) return;
        JSONObject plan = plan(c);
        String text = reminderText(gymDayToday(c), gymDone(c), stepsToday(c), WidgetRing.goal(c), plan.optInt("streak", 0), plan.optInt("stepStreak", 0));
        if (text == null) return;
        post(c, ID_REMINDER, base(c, CHANNEL_REMINDER, gymDayToday(c) && !gymDone(c) ? "inicio" : "pasos").setContentTitle("No pierdas la racha")
            .setContentText(text).setStyle(new NotificationCompat.BigTextStyle().bigText(text)).setCategory(NotificationCompat.CATEGORY_REMINDER));
    }
}
