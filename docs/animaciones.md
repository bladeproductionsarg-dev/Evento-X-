# Animaciones de Evento X

Cada momento busca primero su video en `assets/animaciones/`. Si el archivo no está, la app compila y funciona igual: muestra el emblema (`assets/emblema.webp`, sacado del PNG de referencia `docs/emblema-referencia.png`) con una animación liviana. Con **Reducir movimiento / Quitar animaciones** se ve una tarjeta quieta con el mismo texto (el cuadro fijo del video si existe, o el emblema). Todos los textos y números salen de la app; los videos van sin sonido.

| Momento | Archivo | Cuándo se reproduce |
|---|---|---|
| Intro | `intro.mp4` | Arranque en frío (más de 30 min sin abrir y sin una sesión en curso) y «Volver a ver la intro» en Perfil. La pantalla de arranque de Android queda solo con el fondo oscuro, así hay una sola presentación. Al volver de otra app entre series no aparece. |
| Llegada (0.7.1) | — | Sin clip a pantalla completa: el fuego de tu nivel se enciende dentro de la tarjeta «Llegada confirmada · HH:MM» en Inicio (o un aviso corto en otra pantalla). Los videos de llegada quedan para repetir la animación desde «Tu racha». |
| Llegada, fuego blanco (1–20) | `llegada-fuego-blanco.mp4` | Una vez por cada asistencia nueva y válida. Si llegó con la pantalla bloqueada, al abrir Evento X (hasta 3 días después). |
| Llegada, violeta neón (21–40) | `llegada-fuego-neon.mp4` | Igual, en ese nivel. Sin video: emblema + fuego de ese nivel. |
| Llegada, violeta detallado (41–59) | `llegada-fuego-intenso.mp4` | Igual. |
| Llegada, violeta glitch (60+) | `llegada-fuego-glitch.mp4` | Igual, desde la 61. |
| Entrenamiento guardado | — (0.7.1: sin clip) | El botón confirma en el lugar («✓ Sesión guardada») y Inicio muestra enseguida el resumen real con la mejora concreta («Press de banca · 2 repeticiones más con 60 kg»). Si falla el guardado aparece «Reintentar guardado» y la sesión sigue abierta. |
| Hito de 60 | `hito-60.mp4` | Al pasar de 59 a 60 dentro de una misma racha. Reemplaza la llegada de ese día. Se guarda qué racha ya lo vio: reabrir en 60 o pasar a 61 no lo repite. |

## Cómo se incorpora un video

```sh
node scripts/prepare-animations.mjs llegada-fuego-blanco ~/Descargas/gemini-llegada.mp4
```

El script informa duración, tamaño, cuadros por segundo, audio y fondo; recorta los segundos vacíos (negro o imagen quieta) del principio y del final; quita el audio; lo pasa a H.264 de hasta 720 px de ancho; guarda el cuadro fijo para «Reducir movimiento» y una hoja de contacto en `docs/animaciones-revision/` para revisar a ojo que el emblema esté entero (cuatro puntas continuas, cuerpo violeta, aro central) y que no aparezcan números romanos ni mitades blanca y negra. Todo queda anotado en `assets/animaciones/manifest.json`, que es lo que la app lee.

Un video con fondo negro puro se mezcla con el fondo oscuro (`mix-blend-mode: screen`), así nunca aparece como un rectángulo negro sobre el violeta.

## Estado de los videos

| Archivo | Estado |
| --- | --- |
| `intro.mp4` | Incluido (8 dic). Dreamina, 720×1280 → recortado a 720×720 centrado para sacar la marca «AI» y el logo de Dreamina; sin audio; 3,2 s (se quitaron 0,23 s vacíos al inicio y 1,6 s casi quietos al final). Emblema entero, de cuatro puntas, sin números romanos. Revisión: `docs/animaciones-revision/intro.jpg`. |
| `llegada-fuego-blanco.mp4` | Incluido (video_5). Fuego blanco, emblema de 6 puntas. Al encenderse, el fuego dibuja ~1 s una forma parecida a «Ш» dentro del anillo. |
| `llegada-fuego-neon.mp4` | Incluido (video_6). Fuego violeta, emblema de 6 puntas. |
| `llegada-fuego-intenso.mp4` | Incluido (video_7). Fuego violeta intenso con chispas, emblema de 8 puntas. |
| `llegada-fuego-glitch.mp4` | Generado (8 dic) a partir de video_7: emblema de 8 puntas; glitch hecho por código solo sobre el brillo del fuego (una copia desenfocada con separación RGB en ráfagas, sumada en modo pantalla), así el emblema queda nítido y entero. Receta: separación RGB de ±22 px, 6 ráfagas de 0,18 s, opacidad 0,6. |
| `hito-60.mp4` | Generado (8 dic) a partir de video_7: 5 s de fuego con fundido al emblema asentado (5,9 s), con un glitch más fuerte (±30 px, 13 ráfagas, también sobre el emblema ya quieto). El emblema no se corta. |

Los videos de llegada duran 10 s en el original; se dejó el encendido y el pico del fuego (3,6 s) y se pasa con un fundido de 0,5 s al final, con el emblema ya asentado: 4,5 s en total. Ninguno tenía marca de agua ni audio útil.

Decisión de Felipe (8 dic): las puntas del emblema crecen con el nivel. Logo e intro: 4; fuego blanco y neón: 6; intenso, glitch, hito 60 y entrenamiento guardado: 8. El video_8 original (4 puntas, glitch que cortaba el emblema) quedó afuera.

## Racha

La racha muestra el emblema del nivel actual con su fuego: `assets/racha/fuego-1..4.webp` (blanco, neón, intenso, glitch), recortados del último cuadro de cada video de llegada, con el negro pasado a transparencia. Sin racha se ve el logo apagado. Tocar el emblema grande en Racha repite la animación de tu nivel. Con «Quitar animaciones» el emblema queda quieto.

## Calidad (9 dic)

Todos los videos se re-codificaron a 1080 px de ancho (escalado lanczos con nitidez suave), con CRF 19 y aq-mode 3 para que los degradés oscuros no se vean en bloques. Los videos de fuego, que venían a 24 cuadros por segundo, se interpolaron a 48 (minterpolate con compensación de movimiento) antes de sumarles el glitch. Los emblemas de la racha pasaron de 360 a 720 px y el logo de 512 a 720 px. El techo de nitidez lo pone el original: los videos generados vienen en 720p.

## Intro nueva (estrella)

La intro ya no es un video: es la estrella de 4 puntas que mandó Felipe (`assets/emblema.webp`, también logo de la app), animada por `star-intro.js` a partir de su `intro.html`. Sube girando, pega el golpe con un brillo que sigue al sonido (`assets/intro/golpe.m4a`) y la cámara hace zoom a través de la estrella hasta Inicio. Si el sonido no puede sonar, la coreografía es la misma, en silencio. Con «Quitar animaciones» se ve la estrella quieta. Se quitó `intro.mp4`.
