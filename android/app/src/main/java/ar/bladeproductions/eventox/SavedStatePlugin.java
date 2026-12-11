package ar.bladeproductions.eventox;

import android.content.Context;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

// Writes the app state to the same file Capacitor Preferences reads ("CapacitorStorage"), but with commit():
// the call only resolves once the data is on disk, so a saved set survives the app being killed right after.
@CapacitorPlugin(name = "SavedState")
public class SavedStatePlugin extends Plugin {
    static final String FILE = "CapacitorStorage";
    private final ExecutorService writer = Executors.newSingleThreadExecutor();

    @PluginMethod public void write(PluginCall call) {
        String key = call.getString("key");
        String value = call.getString("value");
        if (key == null || value == null) { call.reject("Faltan datos para guardar."); return; }
        writer.execute(() -> {
            boolean ok = getContext().getSharedPreferences(FILE, Context.MODE_PRIVATE).edit().putString(key, value).commit();
            if (ok) call.resolve(); else call.reject("No se pudo guardar en este dispositivo.");
        });
    }
}
