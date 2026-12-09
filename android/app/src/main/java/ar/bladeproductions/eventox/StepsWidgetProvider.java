package ar.bladeproductions.eventox;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;

/** "Pasos de hoy" on the launcher. Every instance shows the same stored total. */
public class StepsWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "ar.bladeproductions.eventox.STEPS_REFRESH";
    static final String ACTION_MIDNIGHT = "ar.bladeproductions.eventox.STEPS_MIDNIGHT";

    static ComponentName component(Context c) { return new ComponentName(c, StepsWidgetProvider.class); }

    static int[] ids(Context c) {
        try { return AppWidgetManager.getInstance(c).getAppWidgetIds(component(c)); }
        catch (RuntimeException e) { return new int[0]; }
    }

    static boolean pinSupported(Context c) {
        return Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(c).isRequestPinAppWidgetSupported();
    }

    static boolean requestPin(Context c) {
        if (!pinSupported(c)) return false;
        return AppWidgetManager.getInstance(c).requestPinAppWidget(component(c), null, null);
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        render(c, manager, ids, false);
        StepsScheduler.ensure(c);
        PendingResult pending = goAsync();
        StepsRepository.refresh(c, false, state -> pending.finish());
    }

    @Override public void onEnabled(Context c) { StepsScheduler.ensure(c); }

    @Override public void onDisabled(Context c) { StepsScheduler.cancelIfUnused(c); }

    @Override public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (ACTION_REFRESH.equals(action) || ACTION_MIDNIGHT.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            // Show the new day as pending right away, then try to read it.
            render(c, AppWidgetManager.getInstance(c), ids(c), ACTION_REFRESH.equals(action));
            if (ACTION_MIDNIGHT.equals(action) || !ACTION_REFRESH.equals(action)) StepsScheduler.scheduleMidnight(c);
            PendingResult pending = goAsync();
            StepsRepository.refresh(c, false, state -> pending.finish());
            return;
        }
        super.onReceive(c, intent);
    }

    static void updateAll(Context c) {
        int[] ids = ids(c);
        if (ids.length > 0) render(c, AppWidgetManager.getInstance(c), ids, false);
    }

    static void render(Context c, AppWidgetManager manager, int[] ids, boolean refreshing) {
        if (ids.length == 0) return;
        StepsState state = StepsRepository.display(c);
        java.util.Locale locale = StepsState.locale();
        String number = state.headline(locale);
        String caption = refreshing ? "Actualizando…" : state.caption(StepsState.dayLabel(LocalDate.parse(state.day)), StepsRepository.time(state.readAt), StepsRepository.backgroundGranted(c));
        int goal = WidgetRing.goal(c), gymCount = WidgetRing.gymCount(c), gymGoal = WidgetRing.gymGoal(c);
        float stepShare = WidgetRing.stepShare(state, goal);
        float gymShare = gymGoal > 0 ? Math.min(1f, gymCount / (float) gymGoal) : 0f;
        String goalLabel = WidgetRing.goalLabel(goal, locale);
        String gym = gymGoal > 0 ? gymCount + " de " + gymGoal + " esta semana" : "sin días elegidos";
        String steps = state.hasNumber() ? Math.round(stepShare * 100) + "% " + goalLabel : goalLabel;
        android.graphics.Bitmap ring = WidgetRing.draw(c, number, state.hasNumber() ? goalLabel : "pasos", stepShare, gymShare);
        String description = "Pasos de hoy: " + number + ". " + caption + ". Gimnasio: " + gym + ".";
        boolean needsPermission = StepsState.PERMISSION.equals(state.status);
        boolean canRefresh = !(needsPermission || StepsState.UNAVAILABLE.equals(state.status));

        RemoteViews square = views(c, R.layout.widget_steps, ring, caption, description, needsPermission, canRefresh);
        RemoteViews views = square;
        if (Build.VERSION.SDK_INT >= 31) {
            // Android 12+ picks the layout that fits each widget's size: the ring alone when it is square,
            // the ring with the goal and gym week beside it when it is stretched wide.
            RemoteViews wide = views(c, R.layout.widget_steps_wide, ring, caption, description, needsPermission, canRefresh);
            wide.setTextViewText(R.id.steps_goal, "Pasos " + steps);
            wide.setTextViewText(R.id.steps_gym, "Gimnasio " + gym);
            java.util.Map<android.util.SizeF, RemoteViews> sizes = new java.util.HashMap<>();
            sizes.put(new android.util.SizeF(100f, 80f), square);
            sizes.put(new android.util.SizeF(230f, 100f), wide);
            views = new RemoteViews(sizes);
        }
        manager.updateAppWidget(ids, views);
    }

    private static RemoteViews views(Context c, int layout, android.graphics.Bitmap ring, String caption, String description, boolean needsPermission, boolean canRefresh) {
        RemoteViews views = new RemoteViews(c.getPackageName(), layout);
        views.setImageViewBitmap(R.id.steps_ring, ring);
        views.setTextViewText(R.id.steps_caption, caption);
        views.setContentDescription(R.id.steps_root, description);
        views.setOnClickPendingIntent(R.id.steps_root, openApp(c, needsPermission ? "pasos-permiso" : "pasos"));
        views.setViewVisibility(R.id.steps_refresh, canRefresh ? View.VISIBLE : View.GONE);
        views.setOnClickPendingIntent(R.id.steps_refresh, broadcast(c, ACTION_REFRESH, 1));
        return views;
    }

    static PendingIntent openApp(Context c, String route) {
        Intent intent = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .putExtra(MainActivity.EXTRA_ROUTE, route)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, route.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent broadcast(Context c, String action, int code) {
        Intent intent = new Intent(c, StepsWidgetProvider.class).setAction(action);
        return PendingIntent.getBroadcast(c, code, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static long nextMidnight() {
        return LocalDate.now(ZoneId.systemDefault()).plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    static void scheduleMidnightAlarm(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        // Right after midnight the widget has to stop showing yesterday's number. setWindow does not run in Doze
        // (deferred until the phone wakes) and its window is clipped to at least 10 minutes on Android 12+;
        // setAndAllowWhileIdle may run during Doze and needs no exact-alarm permission, but Android may deliver it
        // later than asked, by up to 3/4 of the time remaining when it was set. So without the exact-alarm
        // permission the alarm is set in steps that get closer to midnight (see StepsState.midnightStep), and the last one is
        // set at most 6 minutes before 00:00:20: it fires by ~00:05. If Android still delays it, the caption names
        // the day ("Dom 7 · 23:58"), so the number never passes as today's.
        PendingIntent midnight = broadcast(c, ACTION_MIDNIGHT, 2);
        long target = nextMidnight() + 20_000;
        if (Build.VERSION.SDK_INT >= 31 && alarms.canScheduleExactAlarms())
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, target, midnight);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, StepsState.midnightStep(System.currentTimeMillis(), target), midnight);
    }
}
