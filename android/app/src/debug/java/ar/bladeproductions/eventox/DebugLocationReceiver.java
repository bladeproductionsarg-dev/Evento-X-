package ar.bladeproductions.eventox;

import android.annotation.SuppressLint;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import android.os.SystemClock;
import android.util.Log;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationServices;

/**
 * Feeds a position to Google Play services' fused location, which is what geofencing listens to
 * (the emulator's "geo fix" only reaches the GPS provider, which the geofence engine may never wake).
 * adb shell appops set <pkg> android:mock_location allow
 * adb shell am broadcast -n <pkg>/ar.bladeproductions.eventox.DebugLocationReceiver --ef lat -34.6 --ef lon -58.38
 */
public class DebugLocationReceiver extends BroadcastReceiver {
    @SuppressLint("MissingPermission")
    @Override public void onReceive(Context c, Intent intent) {
        PendingResult pending = goAsync();
        Location location = new Location("fused");
        location.setLatitude(intent.getFloatExtra("lat", 0));
        location.setLongitude(intent.getFloatExtra("lon", 0));
        location.setAccuracy(intent.getFloatExtra("accuracy", 8));
        location.setTime(System.currentTimeMillis());
        location.setElapsedRealtimeNanos(SystemClock.elapsedRealtimeNanos());
        FusedLocationProviderClient client = LocationServices.getFusedLocationProviderClient(c.getApplicationContext());
        client.setMockMode(true)
            .continueWithTask(task -> client.setMockLocation(location))
            .addOnCompleteListener(task -> {
                Log.i("EventoXDebug", "mock location " + location.getLatitude() + "," + location.getLongitude()
                    + (task.isSuccessful() ? " ok" : " failed " + task.getException()));
                pending.finish();
            });
    }
}
