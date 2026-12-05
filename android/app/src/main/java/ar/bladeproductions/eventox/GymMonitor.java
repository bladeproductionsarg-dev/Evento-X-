package ar.bladeproductions.eventox;
import android.Manifest;
import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.content.ContextCompat;
import com.google.android.gms.location.Geofence;
import com.google.android.gms.location.GeofencingRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.tasks.Task;
import com.google.android.gms.tasks.Tasks;
import org.json.JSONObject;

final class GymMonitor {
    static boolean preciseGranted(Context c) { return ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED; }
    static boolean backgroundGranted(Context c) { return Build.VERSION.SDK_INT < 29 || ContextCompat.checkSelfPermission(c, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED; }
    static PendingIntent intent(Context c) {
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 31) flags |= PendingIntent.FLAG_MUTABLE;
        return PendingIntent.getBroadcast(c, 712, new Intent(c, GymGeofenceReceiver.class), flags);
    }
    @SuppressLint("MissingPermission") static Task<Void> restore(Context c) {
        JSONObject gym = GymStore.gym(c);
        if (gym == null || !gym.optBoolean("enabled") || !preciseGranted(c) || !backgroundGranted(c)) return Tasks.forResult(null);
        Geofence fence = new Geofence.Builder().setRequestId("evento-x-gym")
            .setCircularRegion(gym.optDouble("latitude"), gym.optDouble("longitude"), (float) gym.optDouble("radius", 200))
            .setExpirationDuration(Geofence.NEVER_EXPIRE).setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER).setNotificationResponsiveness(60000).build();
        GeofencingRequest request = new GeofencingRequest.Builder().setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_ENTER).addGeofence(fence).build();
        return LocationServices.getGeofencingClient(c).addGeofences(request, intent(c))
            .addOnSuccessListener(ignored -> GymStore.prefs(c).edit().putBoolean("registered", true).apply())
            .addOnFailureListener(error -> GymStore.prefs(c).edit().putBoolean("registered", false).apply());
    }
    static Task<Void> stop(Context c) {
        GymStore.prefs(c).edit().putBoolean("registered", false).apply();
        return LocationServices.getGeofencingClient(c).removeGeofences(intent(c));
    }
}
