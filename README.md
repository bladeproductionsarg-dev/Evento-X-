# Evento X

Aplicación personal de entrenamiento, pensada primero para Android. Primera versión navegable del diseño negro, violeta y blanco con acentos neón y una X original con desvanecimiento y glitch breve.

## Probar en la computadora

Requiere Node.js 22 o posterior. La aplicación no necesita dependencias para ejecutarse.

```sh
npm start
```

Abrir http://localhost:4173. Para verla en un Android conectado a la misma red, abrir `http://IP-DE-TU-PC:4173`. La computadora debe permitir la conexión entrante al puerto 4173. La vista previa por red local funciona en el navegador; la instalación y el funcionamiento sin conexión requieren HTTPS o localhost.

## Primera versión

- Inicio con entrenamiento, actividad y meta semanal.
- Intro de menos de dos segundos: X violeta, fragmentos de glitch y desvanecimiento. Puede repetirse desde Perfil y respeta la preferencia de reducir movimiento.
- Rutina de ejemplo con seis ejercicios. Pesos y repeticiones editables, series completadas, temporizador de descanso y guardado de sesiones.
- Progreso por semana, mes y año. Al guardar la primera sesión, los ejemplos se reemplazan por los registros propios.
- Registros guardados únicamente en el navegador de este dispositivo. Todavía no hay cuenta, sincronización, nutrición ni APK nativa.
- Diseño adaptable y soporte web instalable. Al servir por HTTPS, el navegador puede ofrecer agregar a la pantalla de inicio. Después de la primera visita completa, las pantallas quedan disponibles sin conexión.

La rutina y los pesos iniciales son datos de demostración para revisar el diseño; se deben reemplazar por la rutina personal. Las estadísticas de ejemplo están identificadas. Borrar los datos del navegador elimina los registros: esta primera versión no tiene copia en la nube.

## Verificar

```sh
npm test
npm ci
npx playwright install chromium
npm run test:ui
```

Las pruebas verifican el guardado de sesiones, la recuperación al recargar, números inválidos, períodos, la intro, movimiento reducido, tamaños móviles y funcionamiento sin conexión.

## Publicar más adelante

Es una aplicación web estática sin proceso de compilación. Los archivos de la raíz y `assets/` se pueden servir en un alojamiento HTTPS, incluido un subdirectorio. Esta entrega no publica una URL pública ni configura GitHub Pages.
