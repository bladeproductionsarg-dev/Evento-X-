package ar.bladeproductions.eventox;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static final String EXTRA_ROUTE = "ar.bladeproductions.eventox.ROUTE";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GymLocationPlugin.class);
        registerPlugin(AppPermissionsPlugin.class);
        registerPlugin(HealthStepsPlugin.class);
        registerPlugin(BackupFilePlugin.class);
        registerPlugin(SavedStatePlugin.class);
        registerPlugin(NotificationsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        StepsScheduler.ensure(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        setIntent(intent);
        super.onNewIntent(intent);
    }

    /** Route requested by the widget (e.g. "pasos"), read once. */
    static String takeRoute(Intent intent) {
        if (intent == null) return null;
        String route = intent.getStringExtra(EXTRA_ROUTE);
        intent.removeExtra(EXTRA_ROUTE);
        return route;
    }
}
