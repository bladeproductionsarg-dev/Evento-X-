package ar.bladeproductions.eventox;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "HealthSteps", permissions = {
    @Permission(alias = "steps", strings = { StepsRepository.READ_STEPS }),
    @Permission(alias = "background", strings = { StepsRepository.READ_IN_BACKGROUND }),
    @Permission(alias = "motion", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
})
public class HealthStepsPlugin extends Plugin {
    private String pendingRoute;
    private boolean liveWanted;

    static volatile HealthStepsPlugin current;

    @Override public void load() {
        current = this;
        pendingRoute = MainActivity.takeRoute(getActivity().getIntent());
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String route = MainActivity.takeRoute(intent);
        if (route == null) return;
        JSObject data = new JSObject();
        data.put("route", route);
        notifyListeners("route", data, true);
    }

    // ---- Live steps: only while Inicio or Pasos are on screen.

    private void sendLive(StepsState state) {
        JSObject data = new JSObject();
        data.put("status", state.status);
        if (state.hasNumber()) {
            data.put("count", state.count);
            data.put("synced", state.synced);
            data.put("syncedAt", state.syncedAt);
            data.put("pending", state.pending);
        }
        data.put("day", state.day);
        data.put("readAt", state.readAt);
        data.put("live", state.live);
        notifyListeners("live", data);
    }

    private JSObject liveAnswer(boolean started) {
        JSObject data = StepsRepository.toJS(getContext(), StepsRepository.display(getContext()));
        data.put("started", started);
        return data;
    }

    /** Starts the sensor (if there is one and it is allowed) and reconciles with Health Connect. */
    @PluginMethod public void startLive(PluginCall call) {
        liveWanted = true;
        boolean started = LiveSteps.start(getContext(), this::sendLive);
        StepsRepository.refresh(getContext(), true, state -> call.resolve(liveAnswer(started)));
    }

    @PluginMethod public void stopLive(PluginCall call) {
        liveWanted = false;
        LiveSteps.stop(getContext());
        StepsWidgetProvider.updateAll(getContext());
        call.resolve(liveAnswer(false));
    }

    /** Asks for "Physical activity" in context (from the steps card), then starts listening if allowed. */
    @PluginMethod public void requestMotion(PluginCall call) {
        if (LiveSteps.permitted(getContext())) { startLive(call); return; }
        requestPermissionForAlias("motion", call, "motionResult");
    }

    @PermissionCallback private void motionResult(PluginCall call) {
        if (!LiveSteps.permitted(getContext())) {
            JSObject data = liveAnswer(false);
            data.put("denied", true);
            call.resolve(data);
            return;
        }
        startLive(call);
    }

    @Override protected void handleOnPause() {
        super.handleOnPause();
        // Leaving the app: stop listening and hand the latest reading and its time to the widget.
        if (LiveSteps.isRunning()) LiveSteps.stop(getContext());
        StepsWidgetProvider.updateAll(getContext());
    }

    @Override protected void handleOnResume() {
        super.handleOnResume();
        if (liveWanted && !LiveSteps.isRunning()) LiveSteps.start(getContext(), this::sendLive);
    }

    /** Debug builds: steps as if the sensor had seen them (see DebugStepsReceiver). */
    static void injectLive(android.content.Context c, long steps) {
        HealthStepsPlugin plugin = current;
        LiveSteps.inject(c, steps, plugin == null ? null : plugin::sendLive);
    }

    @PluginMethod public void takeLaunchRoute(PluginCall call) {
        JSObject data = new JSObject();
        if (pendingRoute != null) data.put("route", pendingRoute);
        pendingRoute = null;
        call.resolve(data);
    }

    /** Current stored state without asking Health Connect. */
    @PluginMethod public void cached(PluginCall call) {
        call.resolve(StepsRepository.toJS(getContext(), StepsRepository.display(getContext())));
    }

    /** Reads now; the app is on screen so Health Connect allows it. */
    @PluginMethod public void today(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("connect")) && StepsRepository.available(getContext()) && !StepsRepository.permitted(getContext())) {
            requestAccess(call);
            return;
        }
        StepsRepository.refresh(getContext(), true, state -> call.resolve(StepsRepository.toJS(getContext(), state)));
    }

    /** Asks for today's steps and, where Health Connect supports it, for reading with the app closed. */
    @PluginMethod public void requestAccess(PluginCall call) {
        if (!StepsRepository.available(getContext())) {
            call.resolve(StepsRepository.toJS(getContext(), StepsRepository.display(getContext())));
            return;
        }
        List<String> aliases = new ArrayList<>();
        if (!StepsRepository.permitted(getContext())) aliases.add("steps");
        if (StepsRepository.backgroundSupported(getContext()) && !StepsRepository.backgroundGranted(getContext())) aliases.add("background");
        if (aliases.isEmpty()) { today(call); return; }
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "accessResult");
    }

    @PermissionCallback private void accessResult(PluginCall call) {
        StepsRepository.refresh(getContext(), true, state -> {
            JSObject data = StepsRepository.toJS(getContext(), state);
            data.put("denied", !StepsRepository.permitted(getContext()));
            call.resolve(data);
        });
    }

    /** Opens Health Connect on Evento X's permissions, or the app details as a fallback. */
    @PluginMethod public void openSettings(PluginCall call) {
        Intent intent = new Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS")
            .putExtra(Intent.EXTRA_PACKAGE_NAME, getContext().getPackageName());
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException error) {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        }
        call.resolve();
    }

    /** Daily totals for the last days (today included), for the weekly and monthly charts. Only read on screen. */
    @PluginMethod public void history(PluginCall call) {
        int days = Math.max(1, Math.min(30, call.getInt("days", 7)));
        StepsRepository.history(getContext(), days, list -> {
            JSObject data = new JSObject();
            data.put("days", list);
            call.resolve(data);
        });
    }

    /** The app's step goal and this week's gym days, for the widget's ring. Redraws only when they change. */
    @PluginMethod public void setWidgetRing(PluginCall call) {
        Integer goal = call.getInt("goal"), gymCount = call.getInt("gymCount"), gymGoal = call.getInt("gymGoal");
        if (goal == null || gymCount == null || gymGoal == null) { call.reject("goal, gymCount y gymGoal son obligatorios"); return; }
        if (WidgetRing.save(getContext(), goal, gymCount, gymGoal)) StepsWidgetProvider.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod public void pinWidget(PluginCall call) {
        JSObject data = new JSObject();
        data.put("requested", StepsWidgetProvider.requestPin(getContext()));
        call.resolve(data);
    }
}
