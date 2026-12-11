package ar.bladeproductions.eventox;
import android.Manifest;
import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.location.Location;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.location.CurrentLocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import org.json.JSONObject;

@CapacitorPlugin(name = "GymLocation", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    @Permission(alias = "background", strings = { Manifest.permission.ACCESS_BACKGROUND_LOCATION })
})
public class GymLocationPlugin extends Plugin {
    private BroadcastReceiver receiver;
    @Override public void load() {
        receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent intent) { notifyListeners("attendanceChanged", GymStore.status(c)); }
        };
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(GymStore.ACTION_VISIT), ContextCompat.RECEIVER_NOT_EXPORTED);
    }
    // ---- A place shared from Google Maps («Compartir» › Evento X)
    private String pendingShare;

    static String sharedText(Intent intent) {
        if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return null;
        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        intent.setAction(Intent.ACTION_MAIN);
        intent.removeExtra(Intent.EXTRA_TEXT);
        return text == null || text.isEmpty() ? null : text.length() > 2000 ? text.substring(0, 2000) : text;
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String text = sharedText(intent);
        if (text == null) return;
        pendingShare = text;
        JSObject data = new JSObject();
        data.put("text", text);
        notifyListeners("sharedPlace", data);
    }

    @PluginMethod public void takeSharedPlace(PluginCall call) {
        if (pendingShare == null && getActivity() != null) pendingShare = sharedText(getActivity().getIntent());
        JSObject data = new JSObject();
        if (pendingShare != null) data.put("text", pendingShare);
        pendingShare = null;
        call.resolve(data);
    }

    /**
     * Follows a short Google Maps link (maps.app.goo.gl) to the full address, which has the coordinates. Only
     * Google hosts are followed and nothing else is read: the app sends nothing about the user.
     */
    @PluginMethod public void resolveLink(PluginCall call) {
        String start = call.getString("url", "");
        new Thread(() -> {
            try {
                String url = start;
                for (int hop = 0; hop < 6; hop++) {
                    Uri uri = Uri.parse(url);
                    String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase(java.util.Locale.ROOT);
                    if (!"https".equals(uri.getScheme()) || !(host.equals("maps.app.goo.gl") || host.equals("goo.gl") || host.equals("g.co")
                        || host.equals("google.com") || host.endsWith(".google.com") || host.matches("(www\\.|maps\\.)?google\\.[a-z.]{2,6}")))
                        break;
                    if (url.contains("!3d") || url.contains("@") && hop > 0) break;
                    java.net.HttpURLConnection connection = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setRequestMethod("GET");
                    connection.setConnectTimeout(8000);
                    connection.setReadTimeout(8000);
                    int code = connection.getResponseCode();
                    String location = connection.getHeaderField("Location");
                    connection.disconnect();
                    if (code < 300 || code >= 400 || location == null) break;
                    url = new java.net.URL(new java.net.URL(url), location).toString();
                }
                JSObject data = new JSObject();
                data.put("url", url);
                call.resolve(data);
            } catch (Exception e) {
                call.reject("No se pudo abrir el link. Revisá la conexión.");
            }
        }).start();
    }

    @Override protected void handleOnDestroy() { if (receiver != null) getContext().unregisterReceiver(receiver); }
    @PluginMethod public void getStatus(PluginCall call) {
        if (GymStore.prefs(getContext()).getBoolean("registered", false)) { call.resolve(GymStore.status(getContext())); return; }
        GymMonitor.restore(getContext()).addOnCompleteListener(task -> call.resolve(GymStore.status(getContext())));
    }
    @PluginMethod public void configure(PluginCall call) {
        Double lat = call.getDouble("latitude"), lon = call.getDouble("longitude"), radius = call.getDouble("radius", 200.0);
        if (lat == null || lon == null || !Double.isFinite(lat) || !Double.isFinite(lon) || !Double.isFinite(radius) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || radius < 100 || radius > 500) { call.reject("Revisá las coordenadas y elegí un radio entre 100 y 500 metros."); return; }
        try {
            String name = call.getString("name", "Mi gimnasio").trim(); if (name.isEmpty()) name = "Mi gimnasio";
            JSONObject previous = GymStore.gym(getContext());
            JSONObject gym = new JSONObject().put("name", name.substring(0, Math.min(60, name.length()))).put("latitude", lat).put("longitude", lon).put("radius", radius).put("enabled", true); // 0.7.1: detection is always on; it needs «ubicación siempre», asked when the app opens
            GymStore.saveGym(getContext(), gym);
            GymMonitor.stop(getContext()).addOnCompleteListener(ignored -> GymMonitor.restore(getContext()).addOnCompleteListener(task -> call.resolve(GymStore.status(getContext()))));
        } catch (Exception error) { call.reject("No se pudo guardar el gimnasio.", error); }
    }
    @PluginMethod public void getCurrentPosition(PluginCall call) { requestPosition(call); }
    @PluginMethod public void verify(PluginCall call) {
        if (GymStore.gym(getContext()) == null) { call.reject("Primero guardá la ubicación de tu gimnasio."); return; }
        requestPosition(call);
    }
    private void requestPosition(PluginCall call) {
        if (!GymMonitor.preciseGranted(getContext())) requestPermissionForAlias("location", call, "locationPermission");
        else locate(call);
    }
    @PermissionCallback private void locationPermission(PluginCall call) {
        if (GymMonitor.preciseGranted(getContext())) locate(call);
        else call.reject("Permití la ubicación precisa en los permisos de Evento X para reconocer el gimnasio.");
    }
    @SuppressLint("MissingPermission") private void locate(PluginCall call) {
        CurrentLocationRequest request = new CurrentLocationRequest.Builder().setPriority(Priority.PRIORITY_HIGH_ACCURACY).setMaxUpdateAgeMillis(0).setDurationMillis(20000).build();
        LocationServices.getFusedLocationProviderClient(getContext()).getCurrentLocation(request, null).addOnSuccessListener(location -> {
            if (location == null) { call.reject("No se pudo obtener tu ubicación. Activala en el teléfono y volvé a intentar."); return; }
            JSObject result = new JSObject();
            result.put("latitude", location.getLatitude()); result.put("longitude", location.getLongitude()); result.put("accuracy", location.getAccuracy());
            if ("verify".equals(call.getMethodName())) {
                JSONObject gym = GymStore.gym(getContext());
                if (gym == null) { call.reject("Primero guardá la ubicación de tu gimnasio."); return; }
                double radius = gym.optDouble("radius", 200);
                if (!location.hasAccuracy() || !GymRules.preciseEnough(location.getAccuracy(), radius)) { call.reject("La ubicación todavía es imprecisa (±" + Math.round(location.getAccuracy()) + " m). Esperá una mejor señal GPS y volvé a intentar."); return; }
                float[] distance = new float[1];
                Location.distanceBetween(location.getLatitude(), location.getLongitude(), gym.optDouble("latitude"), gym.optDouble("longitude"), distance);
                boolean inside = GymRules.inside(distance[0], location.getAccuracy(), radius);
                if (inside) { GymStore.record(getContext(), "gps"); EventoNotify.arrival(getContext()); }
                result = GymStore.status(getContext()); result.put("inside", inside); result.put("distance", distance[0]); result.put("accuracy", location.getAccuracy());
            }
            call.resolve(result);
        }).addOnFailureListener(error -> call.reject("No se pudo consultar la ubicación del teléfono.", error));
    }
    @PluginMethod public void enableBackground(PluginCall call) {
        if (GymStore.gym(getContext()) == null) { call.reject("Primero guardá tu gimnasio."); return; }
        if (!GymMonitor.preciseGranted(getContext())) { call.reject("Primero verificá tu ubicación para habilitar el permiso de ubicación precisa."); return; }
        try { JSONObject gym = GymStore.gym(getContext()); gym.put("enabled", true); GymStore.saveGym(getContext(), gym); }
        catch (Exception error) { call.reject("No se pudo activar la detección."); return; }
        if (GymMonitor.backgroundGranted(getContext())) {
            GymMonitor.restore(getContext()).addOnSuccessListener(ignored -> call.resolve(GymStore.status(getContext())))
                .addOnFailureListener(error -> call.reject("Android no pudo activar la zona. Comprobá que la ubicación esté encendida.", error));
        } else if (Build.VERSION.SDK_INT == 29) requestPermissionForAlias("background", call, "backgroundPermission");
        else {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
            JSObject result = GymStore.status(getContext()); result.put("settingsOpened", true); call.resolve(result);
        }
    }
    @PermissionCallback private void backgroundPermission(PluginCall call) {
        if (!GymMonitor.backgroundGranted(getContext())) { call.reject("La detección con la app cerrada necesita el permiso de ubicación siempre."); return; }
        GymMonitor.restore(getContext()).addOnCompleteListener(task -> call.resolve(GymStore.status(getContext())));
    }
    @PluginMethod public void disableBackground(PluginCall call) {
        try { JSONObject gym = GymStore.gym(getContext()); if (gym != null) { gym.put("enabled", false); GymStore.saveGym(getContext(), gym); } } catch (Exception ignored) { }
        GymMonitor.stop(getContext()).addOnCompleteListener(task -> call.resolve(GymStore.status(getContext())));
    }
    @PluginMethod public void clear(PluginCall call) {
        GymMonitor.stop(getContext()).addOnCompleteListener(task -> { GymStore.prefs(getContext()).edit().clear().commit(); call.resolve(GymStore.status(getContext())); });
    }
}
