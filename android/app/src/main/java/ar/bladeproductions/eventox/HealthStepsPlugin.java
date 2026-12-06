package ar.bladeproductions.eventox;

import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.AggregateRecordsResponse;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import androidx.annotation.RequiresApi;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

@CapacitorPlugin(name = "HealthSteps", permissions = {
    @Permission(alias = "steps", strings = {"android.permission.health.READ_STEPS"})
})
public class HealthStepsPlugin extends Plugin {
    @PluginMethod
    public void today(PluginCall call) {
        if (Build.VERSION.SDK_INT < 34 || getContext().getSystemService(HealthConnectManager.class) == null) {
            resolve(call, "unavailable", null);
            return;
        }
        if (getContext().checkSelfPermission("android.permission.health.READ_STEPS") == PackageManager.PERMISSION_GRANTED) {
            readToday(call);
        } else if (Boolean.TRUE.equals(call.getBoolean("connect"))) {
            requestPermissionForAlias("steps", call, "permissionResult");
        } else {
            resolve(call, "permission", null);
        }
    }

    @PermissionCallback
    private void permissionResult(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34 && getContext().checkSelfPermission("android.permission.health.READ_STEPS") == PackageManager.PERMISSION_GRANTED) {
            readToday(call);
        } else {
            resolve(call, "denied", null);
        }
    }

    @RequiresApi(34)
    private void readToday(PluginCall call) {
        Instant start = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant();
        TimeInstantRangeFilter range = new TimeInstantRangeFilter.Builder()
            .setStartTime(start).setEndTime(Instant.now()).build();
        AggregateRecordsRequest<Long> request = new AggregateRecordsRequest.Builder<Long>(range)
            .addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();
        getContext().getSystemService(HealthConnectManager.class).aggregate(request, getContext().getMainExecutor(),
            new OutcomeReceiver<AggregateRecordsResponse<Long>, HealthConnectException>() {
                public void onResult(AggregateRecordsResponse<Long> result) {
                    Long count = result.get(StepsRecord.STEPS_COUNT_TOTAL);
                    resolve(call, count == null ? "empty" : "ready", count);
                }
                public void onError(HealthConnectException error) {
                    call.reject("No se pudieron leer los pasos de hoy.");
                }
            });
    }

    private void resolve(PluginCall call, String status, Long count) {
        JSObject data = new JSObject();
        data.put("status", status);
        if (count != null) data.put("count", count.longValue());
        call.resolve(data);
    }
}
