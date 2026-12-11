package ar.bladeproductions.eventox;
import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

final class GymStore {
    static final String ACTION_VISIT = "ar.bladeproductions.eventox.GYM_VISIT";
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("evento_x_gym", Context.MODE_PRIVATE); }
    static JSONObject gym(Context c) { try { return new JSONObject(prefs(c).getString("gym", "null")); } catch (Exception e) { return null; } }
    static void saveGym(Context c, JSONObject gym) { prefs(c).edit().putString("gym", gym.toString()).putBoolean("registered", false).apply(); }
    static JSONArray visits(Context c) { try { return new JSONArray(prefs(c).getString("visits", "[]")); } catch (Exception e) { return new JSONArray(); } }
    static String today() { return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date()); }
    static boolean recordedToday(Context c) {
        try {
            JSONArray visits = visits(c);
            for (int i = 0; i < visits.length(); i++) if (today().equals(visits.getJSONObject(i).optString("date"))) return true;
        } catch (Exception ignored) { }
        return false;
    }
    static void markUnregistered(Context c) { prefs(c).edit().putBoolean("registered", false).commit(); }
    /** Keeps only the latest problem (time and kind), never the location itself. */
    static synchronized void issue(Context c, String reason) {
        try {
            JSONObject entry = new JSONObject().put("at", System.currentTimeMillis()).put("reason", reason);
            // A short dated list (no locations) so the app can explain a missed day with evidence from that day.
            JSONArray issues;
            try { issues = new JSONArray(prefs(c).getString("issues", "[]")); } catch (Exception e) { issues = new JSONArray(); }
            issues.put(entry);
            while (issues.length() > 30) issues.remove(0);
            prefs(c).edit().putString("lastIssue", entry.toString()).putString("issues", issues.toString()).commit();
        }
        catch (Exception ignored) { }
    }
    static synchronized void record(Context c, String source) {
        try {
            long now = System.currentTimeMillis();
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(now));
            JSONArray visits = visits(c);
            for (int i = 0; i < visits.length(); i++) if (today.equals(visits.getJSONObject(i).optString("date"))) return;
            visits.put(new JSONObject().put("date", today).put("at", now).put("source", source));
            while (visits.length() > 800) visits.remove(0);
            // Persist before the background receiver returns, without a live activity.
            prefs(c).edit().putString("visits", visits.toString()).commit();
        } catch (Exception ignored) { }
    }
    static JSObject status(Context c) {
        JSObject result = new JSObject();
        JSONObject gym = gym(c);
        result.put("gym", gym == null ? JSONObject.NULL : gym);
        try { result.put("visits", new JSArray(visits(c).toString())); } catch (Exception e) { result.put("visits", new JSArray()); }
        try { String issue = prefs(c).getString("lastIssue", null); result.put("lastIssue", issue == null ? JSONObject.NULL : new JSONObject(issue)); } catch (Exception e) { result.put("lastIssue", JSONObject.NULL); }
        try { result.put("issues", new JSArray(prefs(c).getString("issues", "[]"))); } catch (Exception e) { result.put("issues", new JSArray()); }
        result.put("preciseGranted", GymMonitor.preciseGranted(c));
        result.put("backgroundGranted", GymMonitor.backgroundGranted(c));
        result.put("trackingActive", gym != null && gym.optBoolean("enabled") && GymMonitor.preciseGranted(c) && GymMonitor.backgroundGranted(c) && prefs(c).getBoolean("registered", false));
        result.put("locationEnabled", androidx.core.location.LocationManagerCompat.isLocationEnabled((android.location.LocationManager) c.getSystemService(Context.LOCATION_SERVICE)));
        return result;
    }
}
