package ar.bladeproductions.eventox;

import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;

public class StepsPrivacyActivity extends Activity {
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        setTitle("Pasos en Evento X");
        TextView notice = new TextView(this);
        int padding = (int) (24 * getResources().getDisplayMetrics().density);
        notice.setPadding(padding, padding * 3, padding, padding);
        notice.setTextSize(18);
        notice.setText("Evento X lee el total de pasos de hoy desde Health Connect para mostrarlo en Inicio. El total se consulta en tu teléfono mientras usás la app. No se envía a un servidor ni se guarda en tu historial de entrenamientos. Podés quitar el permiso desde Health Connect.");
        setContentView(notice);
    }
}
