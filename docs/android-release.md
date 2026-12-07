Evento X 0.5 se instala como **Evento X** (`ar.bladeproductions.eventox`) y está firmada con la clave estable de Evento X: se instala encima de la 0.4 y conserva rutinas, sesiones, racha y gimnasio.

**Novedades**
- **Mis rutinas**: varias rutinas con sus días. Nombrás la rutina, elegís varios ejercicios de la biblioteca de una vez y guardás. Series y repeticiones iniciales editables; el peso puede quedar para la sesión.
- **Durante la sesión**: «Última vez: 60 kg × 8» con un toque para reutilizarlo, reemplazo de un ejercicio solo por hoy y retomás la serie exacta si cerrás la app.
- **Racha**: ves el motivo de cada estado («Hoy descansás», «Esperando llegada al gimnasio», «Asistencia confirmada a las 18:42», «Falta permiso de ubicación»).
- **Widget «Pasos de hoy»** para la pantalla principal, con Health Connect.
- **Inicio** cambia según tu día: descanso, día de gimnasio, sesión en curso o sesión terminada.

**Instalar**: descargá **evento-x-v0.5.0.apk** desde el Pixel, abrilo y tocá **Actualizar** (o **Instalar**). Las versiones de prueba 0.2 y 0.3 («preview») son apps aparte: podés desinstalarlas cuando quieras, no comparten datos con esta.

**Configurar en 3 minutos**
1. **Racha → Configurá tu racha**: elegí tus días y tocá **Guardar mis días**.
2. **Racha → Mi gimnasio**: estando en el gimnasio tocá **Usar mi ubicación actual** y **Guardar gimnasio** (o cargá las coordenadas). Después **Activar** y, en los permisos de ubicación, elegí **Permitir siempre** con ubicación precisa.
3. **Inicio → Pasos de hoy → Permitir leer mis pasos**: aceptá «Pasos» y «Acceder a datos en segundo plano» en Health Connect.
4. **Widget**: en **Pasos** tocá **Agregar widget «Pasos de hoy»**, o mantené presionada la pantalla principal → **Widgets** → **Evento X** → arrastrá **Pasos de hoy**.

No hay cuenta ni servidor: tus datos quedan en el teléfono y en las copias que exportes desde **Perfil**.

## Pruebas en emulador (0.5)

El flujo «Evento X - Pruebas en emulador Android» instala el APK de depuración en un Android 15 (API 35, gráficos `guest`) y recorre: crear una rutina, entrenar, matar la app y retomar la serie; llegada al gimnasio con pantalla bloqueada (geofence) y una sola asistencia; widget «Pasos de hoy» con y sin permiso. La evidencia queda en un borrador privado `e2e-*` que se reemplaza en cada corrida.
