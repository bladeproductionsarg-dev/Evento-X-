package ar.bladeproductions.eventox;

import android.app.Activity;
import android.appwidget.AppWidgetHost;
import android.appwidget.AppWidgetHostView;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.widget.FrameLayout;
import android.widget.TextView;

/**
 * Hosts the real "Pasos de hoy" widget the way a launcher does, so CI can render and tap it.
 * Needs: adb shell appwidget grantbind --package ar.bladeproductions.eventox.dev
 */
public class DebugWidgetHostActivity extends Activity {
    private AppWidgetHost host;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(30, 30, 36));
        setContentView(root);
        host = new AppWidgetHost(this, 4242);
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        int id = host.allocateAppWidgetId();
        boolean bound = manager.bindAppWidgetIdIfAllowed(id, StepsWidgetProvider.component(this));
        Log.i("EventoXDebug", "widget bound=" + bound + " id=" + id);
        if (!bound) {
            TextView text = new TextView(this);
            text.setText("Sin permiso para alojar el widget");
            root.addView(text);
            return;
        }
        AppWidgetProviderInfo info = manager.getAppWidgetInfo(id);
        AppWidgetHostView view = host.createView(this, id, info);
        int width = (int) (180 * getResources().getDisplayMetrics().density);
        int height = (int) (180 * getResources().getDisplayMetrics().density);
        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(width, height);
        params.leftMargin = params.topMargin = (int) (40 * getResources().getDisplayMetrics().density);
        root.addView(view, params);
        // Same broadcast the launcher sends when a widget is added.
        sendBroadcast(new android.content.Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .setComponent(StepsWidgetProvider.component(this))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, new int[] { id }));
    }

    @Override protected void onStart() { super.onStart(); host.startListening(); }
    @Override protected void onStop() { super.onStop(); host.stopListening(); }
}
