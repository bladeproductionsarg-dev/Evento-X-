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
        notice.setText("Evento X lee únicamente el total de pasos de hoy desde Health Connect para mostrarlo en la sección Pasos y en el widget «Pasos de hoy». Si permitís la lectura en segundo plano, el widget se actualiza cada 30 minutos aproximadamente aunque la app esté cerrada. En el teléfono se guarda solo el último total y su hora; nada se envía a un servidor ni se suma a tu racha. Podés quitar los permisos desde Health Connect en cualquier momento.");
        setContentView(notice);
    }
}
