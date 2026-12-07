package ar.bladeproductions.eventox;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

// Lets the user pick where the backup goes (Drive, Descargas, etc.) through Android's file picker.
@CapacitorPlugin(name = "BackupFile")
public class BackupFilePlugin extends Plugin {
    private static final int MAX_BYTES = 20 * 1024 * 1024;

    @PluginMethod public void save(PluginCall call) {
        if (call.getString("content") == null) { call.reject("No hay datos para guardar."); return; }
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "evento-x-copia.json"));
        startActivityForResult(call, intent, "saved");
    }

    @ActivityCallback private void saved(PluginCall call, ActivityResult result) {
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) { call.resolve(cancelled()); return; }
        try (OutputStream out = getContext().getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IllegalStateException();
            out.write(call.getString("content").getBytes(StandardCharsets.UTF_8));
            JSObject done = new JSObject(); done.put("cancelled", false); call.resolve(done);
        } catch (Exception error) { call.reject("No se pudo guardar la copia en ese lugar.", error); }
    }

    @PluginMethod public void open(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/json", "text/plain", "application/octet-stream" });
        startActivityForResult(call, intent, "opened");
    }

    @ActivityCallback private void opened(PluginCall call, ActivityResult result) {
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) { call.resolve(cancelled()); return; }
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IllegalStateException();
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int read;
            while ((read = in.read(chunk)) != -1) {
                buffer.write(chunk, 0, read);
                if (buffer.size() > MAX_BYTES) { call.reject("El archivo es demasiado grande para ser una copia de Evento X."); return; }
            }
            JSObject done = new JSObject();
            done.put("cancelled", false);
            done.put("content", buffer.toString(StandardCharsets.UTF_8.name()));
            call.resolve(done);
        } catch (Exception error) { call.reject("No se pudo leer el archivo.", error); }
    }

    private static JSObject cancelled() { JSObject result = new JSObject(); result.put("cancelled", true); return result; }
}
