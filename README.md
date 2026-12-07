# Evento X para Android

App personal de gimnasio con diseño negro, violeta y blanco, neón y una X original con glitch. Se instala mediante un APK y lleva sus pantallas, tipografía y recursos dentro de la app.

## Instalar en tu Pixel

Entrar a las [versiones descargables](https://github.com/bladeproductionsarg-dev/Evento-X-/releases), abrir la más reciente y descargar **evento-x-v….apk**. Abrir el archivo desde el teléfono y confirmar la instalación o la actualización.

Desde la 0.4.0 la app usa un solo identificador (`ar.bladeproductions.eventox`) y una firma fija, así que cada versión nueva se instala encima de la anterior y conserva los datos. Los builds locales de desarrollo (`assembleDebug`) se instalan aparte como `ar.bladeproductions.eventox.dev`.

## Copia de seguridad y cambio de teléfono

En **Perfil → Exportar mis datos** se genera un archivo JSON con la rutina, las sesiones, la racha y el gimnasio. **Perfil → Importar una copia** lo lee en cualquier instalación: suma sesiones y asistencias sin borrar las existentes y toma la rutina y el calendario de la copia. Es el camino para pasar a otro Pixel o para llevar los datos a una futura versión de Google Play.

## Firma del APK

GitHub Actions firma el APK con una clave fija guardada en los secretos del repositorio:

| Secreto | Contenido |
|---|---|
| `EVENTOX_KEYSTORE_BASE64` | El archivo `.jks` en base64 |
| `EVENTOX_KEYSTORE_PASSWORD` | Contraseña del keystore |
| `EVENTOX_KEY_ALIAS` | Alias de la clave |
| `EVENTOX_KEY_PASSWORD` | Contraseña de la clave |

La variable opcional `EVENTOX_CERT_SHA256` hace que el workflow rechace un APK firmado con otra clave. **Guardá una copia del keystore y sus contraseñas fuera de GitHub**: si se pierde, Android no acepta más actualizaciones sobre la app instalada. En los pull requests se compila un APK sin firmar solo para comprobar el código.

## Racha por ubicación

- Panel **Racha** con frecuencia semanal y selección de los días concretos.
- El primer calendario comienza el día de su configuración; no penaliza días anteriores. Las modificaciones posteriores entran en vigor al día siguiente para conservar el historial.
- Se guarda un gimnasio por coordenadas o por la ubicación actual del teléfono, con un radio configurable entre 100 y 500 metros.
- Estar en el gimnasio en un día programado suma una asistencia. No se puede sumar dos veces en la misma fecha. Completar una rutina, por sí solo, no suma una asistencia.
- Los días de descanso conservan la racha. Un día programado sin asistencia la reinicia cuando termina, según la fecha local del teléfono. La mejor racha se conserva.
- Fuego blanco de 1 a 20 asistencias; violeta neón de 21 a 40; violeta detallado de 41 a 59; violeta con glitches desde 60. El movimiento reducido desactiva las animaciones.
- Al abrir o volver a la app, se puede comprobar la ubicación con permiso preciso. La comprobación manual permite reintentar si el GPS demora o no tiene buena precisión.
- La detección con la app cerrada es opcional. Utiliza la zona de entrada de Android/Google Play Services; se habilita desde el panel con ubicación precisa y **Permitir siempre**. Android puede demorar unos minutos en entregar la llegada. Forzar la detención, revocar permisos o desactivar la ubicación impide la detección hasta volver a abrir o habilitar la app. Se vuelve a registrar la zona después de reiniciar o actualizar el teléfono/app.
- La app guarda únicamente el gimnasio y la fecha/hora de las asistencias detectadas, sin un historial de recorridos ni un servidor propio. Los días detectados fuera del calendario no aumentan la racha.

## Entrenamientos

Rutina de ejemplo con seis ejercicios, pesos y repeticiones editables, series completadas, temporizador y sesiones guardadas. El progreso de entrenamiento inicial es ilustrativo y se reemplaza por registros propios después de la primera sesión.

Los registros de Android se guardan con almacenamiento nativo privado y se conservan al actualizar. No hay cuenta, sincronización ni nutrición. Desinstalar o reiniciar la app borra los registros y el gimnasio, salvo que hayas exportado una copia.

## Desarrollo y pruebas

Node.js 24 o posterior. Para revisar las pantallas en la computadora:

```sh
npm ci
npm start
```

Abrir http://localhost:4173. Esta dirección es solo la vista previa de desarrollo.

```sh
npm test
npx playwright install chromium
npm run test:ui
```

Las pruebas verifican calendario, descansos, faltas, duplicados, niveles del fuego, GPS fuera de zona, permisos denegados y precisión insuficiente, además de las sesiones, la intro, los tamaños móviles y el modo sin conexión. Las pruebas de ubicación de la interfaz usan GPS simulado; el comportamiento del sistema de ubicación en segundo plano requiere verificación en un Android físico.

La edición **Evento X 0.3** se instala junto a las pruebas anteriores. Cada instalación conserva su propio historial. En **Rutina** podés personalizar ejercicios, orden y objetivos. En **Inicio → Pasos de hoy** podés permitir la lectura del total diario de Health Connect en Android 14 o posterior. La app consulta el total mientras está abierta y no almacena esos datos.

## Generar el APK

```sh
npm run android:sync
npm run android:open
```

El proyecto nativo está en `android/`. Compilación por terminal con Java 21 y Android SDK 36:

```sh
cd android
./gradlew assembleDebug
```

En Windows, usar `gradlew.bat assembleDebug`. El resultado queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

El flujo **Evento X - APK Android** de GitHub compila, verifica la firma y publica el APK como una versión preliminar descargable. Cada ejecución genera una descarga separada para conservar los archivos anteriores. Esta primera entrega utiliza firma de desarrollo; antes de distribuir actualizaciones de uso continuo se debe configurar y respaldar una clave de firma estable.
