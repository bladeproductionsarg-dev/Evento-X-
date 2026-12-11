package ar.bladeproductions.eventox;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import com.google.android.gms.location.CurrentLocationRequest;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofenceStatusCodes;
import com.google.android.gms.location.GeofencingEvent;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import org.json.JSONObject;

/**
 * Android tells us about an arrival (enter) or a stay (dwell), also with the phone locked. The visit is
 * recorded only with a fix that is precise enough and inside the radius; otherwise we ask for one fresh
 * fix and, if that is still not enough, keep a note so the app can explain it.
 */
public class GymGeofenceReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        Context c = context.getApplicationContext();
        GeofencingEvent event = GeofencingEvent.fromIntent(intent);
        JSONObject gym = GymStore.gym(c);
        if (event == null || gym == null || !gym.optBoolean("enabled")) return;
        if (event.hasError()) {
            if (event.getErrorCode() == GeofenceStatusCodes.GEOFENCE_NOT_AVAILABLE) GymStore.markUnregistered(c);
            GymStore.issue(c, "unavailable");
            return;
        }
        int transition = event.getGeofenceTransition();
        if (transition != Geofence.GEOFENCE_TRANSITION_ENTER && transition != Geofence.GEOFENCE_TRANSITION_DWELL) return;
        if (event.getTriggeringGeofences() == null || event.getTriggeringGeofences().stream().noneMatch(fence -> GymMonitor.FENCE_ID.equals(fence.getRequestId()))) return;
        if (GymStore.recordedToday(c)) return;
        if (check(c, gym, event.getTriggeringLocation())) return;
        PendingResult pending = goAsync();
        freshFix(c, gym, pending);
    }

    /** True when the location proves the visit (and records it). */
    static boolean check(Context c, JSONObject gym, Location location) {
        if (location == null || !location.hasAccuracy()) return false;
        double radius = gym.optDouble("radius", 200);
        float[] distance = new float[1];
        Location.distanceBetween(location.getLatitude(), location.getLongitude(), gym.optDouble("latitude"), gym.optDouble("longitude"), distance);
        if (!GymRules.inside(distance[0], location.getAccuracy(), radius)) return false;
        GymStore.record(c, "geofence");
        EventoNotify.arrival(c);
        c.sendBroadcast(new Intent(GymStore.ACTION_VISIT).setPackage(c.getPackageName()));
        return true;
    }

    @SuppressLint("MissingPermission")
    private static void freshFix(Context c, JSONObject gym, PendingResult pending) {
        if (!GymMonitor.preciseGranted(c) || !GymMonitor.backgroundGranted(c)) {
            GymStore.issue(c, "accuracy");
            pending.finish();
            return;
        }
        CurrentLocationRequest request = new CurrentLocationRequest.Builder()
            .setPriority(Priority.PRIORITY_HIGH_ACCURACY).setMaxUpdateAgeMillis(30_000).setDurationMillis(8_000).build();
        try {
            LocationServices.getFusedLocationProviderClient(c).getCurrentLocation(request, null)
                .addOnCompleteListener(task -> {
                    Location location = task.isSuccessful() ? task.getResult() : null;
                    if (!check(c, gym, location)) GymStore.issue(c, "accuracy");
                    c.sendBroadcast(new Intent(GymStore.ACTION_VISIT).setPackage(c.getPackageName()));
                    pending.finish();
                });
        } catch (RuntimeException error) {
            GymStore.issue(c, "accuracy");
            pending.finish();
        }
    }
}
