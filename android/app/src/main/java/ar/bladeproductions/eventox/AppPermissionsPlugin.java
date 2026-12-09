package ar.bladeproductions.eventox;

import android.Manifest;
import android.app.AlarmManager;
import android.content.Intent;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Everything Evento X needs to record on its own (0.7.1): the gym arrival without opening the app, steps from
 * Health Connect and the phone's sensor, and a widget that changes day at midnight. The app shows one screen
 * with these until all are granted (see permissions.js).
 */
@CapacitorPlugin(name = "AppPermissions", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    @Permission(alias = "background", strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION }),
    @Permission(alias = "motion", strings = { Manifest.permission.ACTIVITY_RECOGNITION })
})
public class AppPermissionsPlugin extends Plugin {
    // Gyms saved before 0.7.1 could have detection turned off: now it is always on.
    @Override public void load() {
        try {
            org.json.JSONObject gym = GymStore.gym(getContext());
            if (gym != null && !gym.optBoolean("enabled")) { gym.put("enabled", true); GymStore.saveGym(getContext(), gym); }
        } catch (Exception ignored) { }
        GymMonitor.restore(getContext());
    }

    private JSObject status() {
        JSObject data = new JSObject();
        data.put("location", GymMonitor.preciseGranted(getContext()));
        data.put("background", GymMonitor.backgroundGranted(getContext()));
        data.put("motion", LiveSteps.permitted(getContext()));
        boolean health = StepsRepository.available(getContext());
        data.put("healthAvailable", health);
        data.put("health", health && StepsRepository.permitted(getContext()));
        data.put("healthBackground", !health || !StepsRepository.backgroundSupported(getContext()) || StepsRepository.backgroundGranted(getContext()));
        PowerManager power = getContext().getSystemService(PowerManager.class);
        data.put("battery", power == null || power.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        AlarmManager alarms = getContext().getSystemService(AlarmManager.class);
        data.put("alarms", Build.VERSION.SDK_INT < 31 || alarms == null || alarms.canScheduleExactAlarms());
        LocationManager location = getContext().getSystemService(LocationManager.class);
        data.put("locationOn", location == null || location.isLocationEnabled());
        return data;
    }

    @PluginMethod public void check(PluginCall call) { call.resolve(status()); }

    @PluginMethod public void request(PluginCall call) {
        String kind = call.getString("kind", "");
        switch (kind) {
            case "location": requestPermissionForAlias("location", call, "answered"); return;
            // Android 11+ shows its own settings page for «Permitir siempre» and comes back here.
            case "background":
                if (!GymMonitor.preciseGranted(getContext())) { call.reject("Primero permití la ubicación precisa."); return; }
                requestPermissionForAlias("background", call, "answered");
                return;
            case "motion": requestPermissionForAlias("motion", call, "answered"); return;
            case "battery": open(call, new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName()))); return;
            case "alarms":
                if (Build.VERSION.SDK_INT >= 31) { open(call, new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getContext().getPackageName()))); return; }
                call.resolve(status());
                return;
            case "locationOn": open(call, new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); return;
            default: open(call, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        }
    }

    private void open(PluginCall call, Intent intent) {
        try { getActivity().startActivity(intent); }
        catch (RuntimeException e) { getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()))); }
        JSObject data = status();
        data.put("settingsOpened", true);
        call.resolve(data);
    }

    @PermissionCallback private void answered(PluginCall call) {
        // A newly granted location permission: register the gym's zone right away.
        GymMonitor.restore(getContext());
        call.resolve(status());
    }

    @Override protected void handleOnResume() {
        super.handleOnResume();
        notifyListeners("changed", status());
    }
}
