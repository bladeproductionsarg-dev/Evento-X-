package ar.bladeproductions.eventox;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import com.google.android.gms.location.GeofencingEvent;
import com.google.android.gms.location.Geofence;
import org.json.JSONObject;
public class GymGeofenceReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent intent) {
        GeofencingEvent event = GeofencingEvent.fromIntent(intent);
        JSONObject gym = GymStore.gym(c);
        if (event == null || event.hasError() || gym == null || !gym.optBoolean("enabled") || event.getGeofenceTransition() != Geofence.GEOFENCE_TRANSITION_ENTER) return;
        if (event.getTriggeringGeofences() == null || event.getTriggeringGeofences().stream().noneMatch(fence -> "evento-x-gym".equals(fence.getRequestId()))) return;
        GymStore.record(c, "geofence");
        c.sendBroadcast(new Intent(GymStore.ACTION_VISIT).setPackage(c.getPackageName()));
    }
}
