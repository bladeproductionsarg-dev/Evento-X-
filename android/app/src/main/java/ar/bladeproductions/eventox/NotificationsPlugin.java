package ar.bladeproductions.eventox;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

/** 0.8.1: notifications (see EventoNotify) and the workout on the lock screen (see WorkoutNotice). */
@CapacitorPlugin(name = "EventoNotifications", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public class NotificationsPlugin extends Plugin {
    @Override public void load() {
        EventoNotify.channels(getContext());
        EventoNotify.scheduleReminder(getContext());
        WorkoutNotice.listener = () -> getActivity().runOnUiThread(() -> notifyListeners("workoutAction", new JSObject()));
    }

    private JSObject status() {
        JSObject data = new JSObject();
        data.put("granted", EventoNotify.allowed(getContext()));
        return data;
    }

    @PluginMethod public void check(PluginCall call) { call.resolve(status()); }

    @PluginMethod public void request(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "answered");
            return;
        }
        if (!EventoNotify.allowed(getContext())) {
            // Turned off in the system settings (or denied twice): only the settings page can turn them on.
            try { getActivity().startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName())); }
            catch (RuntimeException ignored) { }
        }
        call.resolve(status());
    }

    @PermissionCallback private void answered(PluginCall call) {
        EventoNotify.channels(getContext());
        call.resolve(status());
    }

    /** Gym days, today's routine, streaks and whether the gym is already done today. */
    @PluginMethod public void sync(PluginCall call) {
        try { EventoNotify.savePlan(getContext(), new JSONObject(call.getData().toString())); call.resolve(); }
        catch (Exception e) { call.reject("No se pudo guardar el plan de avisos."); }
    }

    /** The open workout for the lock screen, or {active: false} to remove it. */
    @PluginMethod public void workout(PluginCall call) {
        JSObject data = call.getData();
        if (!data.optBoolean("active", false)) WorkoutNotice.clear(getContext());
        else WorkoutNotice.show(getContext(), data);
        call.resolve();
    }

    /** Buttons pressed on the lock screen since the last call, oldest first. */
    @PluginMethod public void takeWorkoutActions(PluginCall call) {
        JSObject result = new JSObject();
        try { result.put("actions", new JSArray(WorkoutNotice.takeQueue(getContext()).toString())); }
        catch (Exception e) { result.put("actions", new JSArray()); }
        call.resolve(result);
    }
}
