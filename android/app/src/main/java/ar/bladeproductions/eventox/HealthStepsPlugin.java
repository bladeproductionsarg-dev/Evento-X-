package ar.bladeproductions.eventox;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.ArrayList;
import java.util.List;

@CapacitorPlugin(name = "HealthSteps", permissions = {
    @Permission(alias = "steps", strings = { StepsRepository.READ_STEPS }),
    @Permission(alias = "background", strings = { StepsRepository.READ_IN_BACKGROUND })
})
public class HealthStepsPlugin extends Plugin {
    private String pendingRoute;

    @Override public void load() {
        pendingRoute = MainActivity.takeRoute(getActivity().getIntent());
    }

    @Override protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        String route = MainActivity.takeRoute(intent);
        if (route == null) return;
        JSObject data = new JSObject();
        data.put("route", route);
        notifyListeners("route", data, true);
    }

    @PluginMethod public void takeLaunchRoute(PluginCall call) {
        JSObject data = new JSObject();
        if (pendingRoute != null) data.put("route", pendingRoute);
        pendingRoute = null;
        call.resolve(data);
    }

    /** Current stored state without asking Health Connect. */
    @PluginMethod public void cached(PluginCall call) {
        call.resolve(StepsRepository.toJS(getContext(), StepsRepository.display(getContext())));
    }

    /** Reads now; the app is on screen so Health Connect allows it. */
    @PluginMethod public void today(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("connect")) && StepsRepository.available(getContext()) && !StepsRepository.permitted(getContext())) {
            requestAccess(call);
            return;
        }
        StepsRepository.refresh(getContext(), true, state -> call.resolve(StepsRepository.toJS(getContext(), state)));
    }

    /** Asks for today's steps and, where Health Connect supports it, for reading with the app closed. */
    @PluginMethod public void requestAccess(PluginCall call) {
        if (!StepsRepository.available(getContext())) {
            call.resolve(StepsRepository.toJS(getContext(), StepsRepository.display(getContext())));
            return;
        }
        List<String> aliases = new ArrayList<>();
        if (!StepsRepository.permitted(getContext())) aliases.add("steps");
        if (StepsRepository.backgroundSupported(getContext()) && !StepsRepository.backgroundGranted(getContext())) aliases.add("background");
        if (aliases.isEmpty()) { today(call); return; }
        requestPermissionForAliases(aliases.toArray(new String[0]), call, "accessResult");
    }

    @PermissionCallback private void accessResult(PluginCall call) {
        StepsRepository.refresh(getContext(), true, state -> {
            JSObject data = StepsRepository.toJS(getContext(), state);
            data.put("denied", !StepsRepository.permitted(getContext()));
            call.resolve(data);
        });
    }

    /** Opens Health Connect on Evento X's permissions, or the app details as a fallback. */
    @PluginMethod public void openSettings(PluginCall call) {
        Intent intent = new Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS")
            .putExtra(Intent.EXTRA_PACKAGE_NAME, getContext().getPackageName());
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException | SecurityException error) {
            getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        }
        call.resolve();
    }

    /** Daily totals for the last days (today included), for the weekly and monthly charts. Only read on screen. */
    @PluginMethod public void history(PluginCall call) {
        int days = Math.max(1, Math.min(30, call.getInt("days", 7)));
        StepsRepository.history(getContext(), days, list -> {
            JSObject data = new JSObject();
            data.put("days", list);
            call.resolve(data);
        });
    }

    @PluginMethod public void pinWidget(PluginCall call) {
        JSObject data = new JSObject();
        data.put("requested", StepsWidgetProvider.requestPin(getContext()));
        call.resolve(data);
    }
}
