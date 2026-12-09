# Evento X para Android

App personal de gimnasio con diseño negro, violeta y blanco, neón y una X original con glitch. Se instala mediante un APK y lleva sus pantallas, tipografía y recursos dentro de la app.

## Instalar en tu Pixel

Entrar a las [versiones descargables](https://github.com/bladeproductionsarg-dev/Evento-X-/releases), abrir la más reciente y descargar **evento-x-v….apk**. Abrir el archivo desde el teléfono y confirmar la instalación o la actualización.

Desde la 0.4.0 la app usa un solo identificador (`ar.bladeproductions.eventox`) y una firma fija, así que cada versión nueva se instala encima de la anterior y conserva los datos. Los builds locales de desarrollo (`assembleDebug`) se instalan aparte como `ar.bladeproductions.eventox.dev`.

## Copia de seguridad y cambio de teléfono

En **Perfil → Exportar mis datos** se genera un archivo JSON con la rutina, las sesiones, la racha y el gimnasio. **Perfil → Importar una copia** lo lee en cualquier instalación: suma sesiones, asistencias y rutinas sin borrar las existentes y toma el calendario de la copia. Lee también las copias de la 0.4. Es el camino para pasar a otro Pixel o para llevar los datos a una futura versión de Google Play.

## Firma del APK

GitHub Actions firma el APK con una clave fija guardada en los secretos del repositorio:

| Secreto | Contenido |
|---|---|
| `EVENTOX_KEYSTORE_BASE64` | El archivo `.jks` en base64 |
| `EVENTOX_KEYSTORE_PASSWORD` | Contraseña del keystore |
| `EVENTOX_KEY_ALIAS` | Alias de la clave |
| `EVENTOX_KEY_PASSWORD` | Contraseña de la clave |

La variable opcional `EVENTOX_CERT_SHA256` hace que el workflow rechace un APK firmado con otra clave. **Guardá una copia del keystore y sus contraseñas fuera de GitHub**: si se pierde, Android no acepta más actualizaciones sobre la app instalada. En los pull requests se compila un APK sin firmar solo para comprobar el código; si los secretos están disponibles, el APK firmado del PR queda en un borrador privado de versión.

## Rutinas

- **Mis rutinas**: varias rutinas, cada una con nombre y días. Un día tiene una sola rutina; asignarlo a otra la mueve y lo avisa.
- Alta rápida: nombre → **Agregar ejercicios** (búsqueda sin tildes, filtro por grupo muscular, selección múltiple, ejercicios propios) → guardar. Series y repeticiones iniciales editables; el peso puede quedar pendiente hasta la sesión.
- Reordenar, quitar, duplicar y eliminar. La rutina de la 0.4 se conserva como primera rutina.
- En la sesión: «Última vez: 60 kg × 8» y **Usar 60 × 8**; **Reemplazar por hoy** (sugiere primero el mismo grupo muscular sin el equipo ocupado; no cambia la plantilla; el registro guarda qué reemplazó); al reabrir la app se vuelve a la serie pendiente exacta, sin intro.
- Al terminar, Inicio muestra mejoras reales (más peso, o más repeticiones con el mismo peso).

## Racha por ubicación

- Panel **Racha** con días de entrenamiento, gimnasio (coordenadas o ubicación actual) y radio de 100 a 500 m. El primer calendario empieza el día que se configura; los cambios rigen desde el día siguiente y conservan las obligaciones pasadas.
- Una asistencia por día programado. Entrar, salir, volver a entrar, verificar desde la app o abrirla varias veces no suma más. Los descansos conservan la racha; un día programado sin asistencia la reinicia cuando termina (fecha local).
- Pasos, empezar una rutina o terminar una sesión no acreditan asistencia.
- Fuego: 0 apagado; 1–20 blanco; 21–40 violeta neón; 41–59 violeta con más detalle; 60+ violeta con glitch. La animación expresiva queda para la confirmación de la asistencia y el cambio de nivel, y respeta «Reducir movimiento».
- Cada estado muestra su motivo: «Hoy descansás», «Esperando llegada al gimnasio», «Asistencia confirmada a las 18:42», «Falta permiso de ubicación», ubicación apagada o llegada con poca precisión.
- Detección con la pantalla bloqueada: zona de Google Play Services con **entrada** y **permanencia** (2 minutos). Si la lectura que acompaña el aviso no es precisa, la app pide una lectura nueva de hasta 8 s antes de acreditar; si sigue imprecisa, lo muestra y la app vuelve a revisar sola cada pocos minutos mientras está abierta (0.7.1: no hay botón de verificar; al abrir, la app exige ubicación precisa y «siempre», Health Connect, actividad física, sin restricción de batería y alarmas exactas). Se acepta una lectura con precisión de hasta el radio (mínimo 150 m) y dentro del radio (`GymRules.java`).
- Solo se guarda la fecha y la hora de cada visita y el último problema detectado. No se guardan recorridos.
- La zona se vuelve a registrar al reiniciar, al actualizar la app y cada ~30 minutos si había desaparecido (por ejemplo, al apagar y prender la ubicación).

## Pasos y widget

- `StepsRepository.java` es la única fuente: lee el total diario de Health Connect, guarda solo el último total y su hora, y actualiza todas las instancias del widget. La sección **Pasos** de la app y el widget muestran el mismo estado (`StepsState.java`).
- Estados distintos: total (incluido 0), «sin pasos registrados hoy», **pendiente** (por ejemplo después de medianoche si todavía no hubo lectura: nunca se muestran los pasos de ayer como de hoy), **falta permiso** y Health Connect no disponible.
- Frecuencia: WorkManager cada 30 minutos (con margen de 10) y una alarma en la ventana de 5 minutos posterior a la medianoche. Con el teléfono en reposo profundo Android puede demorarlas; el widget muestra la hora de la última lectura y tiene un botón para actualizar. Tocarlo abre la sección Pasos; sin permiso, lleva a habilitarlo.
- La lectura con la app cerrada usa el permiso `READ_HEALTH_DATA_IN_BACKGROUND`. Sin ese permiso, el widget se actualiza cada vez que abrís la app.

## Novedades 0.7

- **Pasos en vivo** con el sensor del teléfono mientras Inicio o Pasos están en pantalla, conciliados con Health Connect sin doble conteo: ver [docs/pasos-en-vivo.md](docs/pasos-en-vivo.md) (`StepsLedger.java`, `LiveSteps.java`).
- **Widget** con día y hora en cada número («Lun 8 · 18:42»), actualizado al salir de la app; alarma de medianoche que corre en reposo.
- **Racha**: «¿Por qué cambió mi racha?» (`streakTimeline` en `streak.js`); una falta se atribuye a un permiso o a la precisión solo con una nota de ese mismo día. Una celebración por asistencia y el hito de 60 una vez por racha (`pendingCelebration`).
- **Biblioteca** con equipo, indicación técnica y alternativas (`library.js`); la última referencia compara el mismo ejercicio del catálogo, no nombres parecidos.
- **Progreso** sin cifras de ejemplo.
- **Animaciones**: intro, llegada, entrenamiento guardado e hito 60, con video local o el emblema como alternativa: ver [docs/animaciones.md](docs/animaciones.md).

## Diseño 0.6

- Inicio con un anillo doble: pasos del día por fuera y días de gimnasio de la semana por dentro. Tocarlo abre Pasos.
- **Pasos** es una pestaña propia: vista del día con anillo, gráfico de la semana y del mes con línea de meta, y meta diaria elegible (5.000 a 12.000). El historial sale de Health Connect agrupado por día (`StepsRepository.history`); si no se puede leer, el gráfico usa los totales que la app ya vio.
- Perfil pasa al botón de arriba a la derecha. Barra de navegación flotante: Inicio, Rutinas, Racha, Pasos y Progreso.
- Descanso con anillo y botones de ±15 s. Progreso con barras por tramo.
- Violeta para el gimnasio y menta solo para los pasos. Estilos en `v6.css`; maquetas en `docs/rediseno/`.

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

Las pruebas verifican calendario, descansos, faltas, duplicados, niveles del fuego, GPS fuera de zona, permisos denegados y precisión insuficiente, además de las sesiones, la intro, los tamaños móviles y el modo sin conexión.

Pruebas: `npm test` (rutinas, migración, racha, motivos, copias), `npm run test:ui` (Playwright; incluye el recorrido 1 completo y la racha con reloj simulado) y `cd android && ./gradlew testReleaseUnitTest` (reglas de pasos y de ubicación). El flujo **Evento X - Pruebas en emulador Android** instala el APK de depuración en un emulador API 35 y recorre los tres recorridos: rutina y retomar, llegada con la pantalla bloqueada y widget en el lanzador (`scripts/e2e/`). La evidencia (capturas y resultados) se publica como borrador privado de versión.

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

El flujo **Evento X - APK Android** de GitHub compila, verifica la firma y publica el APK como una versión preliminar descargable. Cada ejecución genera una descarga separada para conservar los archivos anteriores.
