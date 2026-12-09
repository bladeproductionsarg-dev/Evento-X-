// Built-in exercise catalogue. Ids are stable so routines and history can refer to them.
export const MUSCLES = [
  "Pecho",
  "Espalda",
  "Hombros",
  "Bíceps",
  "Tríceps",
  "Antebrazo",
  "Trapecio",
  "Piernas",
  "Glúteos",
  "Gemelos",
  "Aductores",
  "Abductores",
  "Lumbares",
  "Core",
  "Cuello",
  "Cardio",
  "General",
];

// Equipment, so «Reemplazar por hoy» can avoid whatever is busy.
export const EQUIPMENT = {
  barra: "Barra",
  mancuernas: "Mancuernas",
  polea: "Polea",
  maquina: "Máquina",
  corporal: "Peso corporal",
  cardio: "Máquina de cardio",
};

// [id, name, muscle, equipment, short technique cue, alternatives (ids, best first)]
const raw = [
  ["press-banca", "Press de banca", "Pecho", "barra", "Escápulas juntas y pies firmes; la barra baja a la mitad del pecho.", ["press-inclinado-mancuernas", "flexiones", "peck-deck", "fondos"]],
  ["press-inclinado-mancuernas", "Press inclinado con mancuernas", "Pecho", "mancuernas", "Banco a 30°; codos a unos 45° del torso.", ["press-banca", "flexiones", "cruce-poleas"]],
  ["press-declinado", "Press declinado", "Pecho", "barra", "Bajá controlado hacia la parte baja del pecho.", ["fondos", "press-banca", "cruce-poleas"]],
  ["aperturas-mancuernas", "Aperturas con mancuernas", "Pecho", "mancuernas", "Codos apenas flexionados; abrí hasta sentir estiramiento, sin dolor.", ["peck-deck", "cruce-poleas"]],
  ["cruce-poleas", "Cruce de poleas", "Pecho", "polea", "Pecho alto; cerrá los brazos en arco frente al cuerpo.", ["peck-deck", "aperturas-mancuernas"]],
  ["fondos", "Fondos en paralelas", "Pecho", "corporal", "Torso algo inclinado hacia adelante; bajá hasta 90° de codo.", ["press-declinado", "flexiones"]],
  ["flexiones", "Flexiones de brazos", "Pecho", "corporal", "Cuerpo en bloque; el pecho baja cerca del piso.", ["press-banca", "press-inclinado-mancuernas"]],
  ["peck-deck", "Peck deck", "Pecho", "maquina", "Hombros atrás; juntá los brazos sin despegar la espalda.", ["aperturas-mancuernas", "cruce-poleas"]],
  ["dominadas", "Dominadas", "Espalda", "corporal", "Tirá con los codos hacia abajo; el pecho va a la barra.", ["jalon-pecho", "remo-mancuerna"]],
  ["jalon-pecho", "Jalón al pecho", "Espalda", "polea", "Pecho arriba; la barra baja a la clavícula, sin balancearte.", ["dominadas", "remo-maquina", "remo-mancuerna"]],
  ["remo-mancuerna", "Remo con mancuerna", "Espalda", "mancuernas", "Espalda neutra; llevá el codo hacia la cadera.", ["remo-barra", "remo-maquina", "remo-polea"]],
  ["remo-barra", "Remo con barra", "Espalda", "barra", "Bisagra de cadera y espalda neutra; la barra va al ombligo.", ["remo-mancuerna", "remo-maquina", "remo-polea"]],
  ["remo-polea", "Remo en polea baja", "Espalda", "polea", "Torso quieto; juntá las escápulas al final.", ["remo-maquina", "remo-mancuerna", "remo-barra"]],
  ["remo-maquina", "Remo en máquina", "Espalda", "maquina", "Pecho apoyado; tirá con los codos, no con las manos.", ["remo-mancuerna", "remo-polea", "remo-barra"]],
  ["peso-muerto", "Peso muerto", "Espalda", "barra", "Barra pegada a las piernas; empujá el piso y extendé la cadera.", ["peso-muerto-rumano", "remo-barra"]],
  ["pullover-polea", "Pullover en polea", "Espalda", "polea", "Brazos casi rectos; bajá la barra hasta los muslos.", ["dominadas", "remo-mancuerna"]],
  ["press-hombros", "Press de hombros", "Hombros", "mancuernas", "Abdomen firme; empujá hacia arriba sin arquear la zona lumbar.", ["press-militar", "elevaciones-laterales"]],
  ["press-militar", "Press militar con barra", "Hombros", "barra", "Glúteos apretados; la cabeza pasa por debajo de la barra.", ["press-hombros", "elevaciones-frontales"]],
  ["elevaciones-laterales", "Elevaciones laterales", "Hombros", "mancuernas", "Codos apenas flexionados; subí hasta la altura de los hombros.", ["press-hombros", "face-pull"]],
  ["elevaciones-frontales", "Elevaciones frontales", "Hombros", "mancuernas", "Subí hasta la altura de los ojos, sin impulso.", ["press-hombros", "press-militar"]],
  ["pajaros", "Pájaros (deltoides posterior)", "Hombros", "mancuernas", "Torso inclinado; abrí los brazos llevando los codos hacia atrás.", ["face-pull", "remo-mancuerna"]],
  ["face-pull", "Face pull", "Hombros", "polea", "Cuerda a la altura de la cara; separá las manos al tirar.", ["pajaros", "elevaciones-laterales"]],
  ["curl-biceps", "Curl de bíceps", "Bíceps", "mancuernas", "Codos quietos al costado; bajá completo.", ["curl-barra", "curl-martillo", "curl-predicador"]],
  ["curl-barra", "Curl con barra", "Bíceps", "barra", "Sin balancear el torso; subí y bajá controlado.", ["curl-biceps", "curl-predicador"]],
  ["curl-martillo", "Curl martillo", "Bíceps", "mancuernas", "Palmas enfrentadas; codos fijos.", ["curl-biceps", "curl-barra"]],
  ["curl-predicador", "Curl en banco Scott", "Bíceps", "maquina", "Brazo apoyado; no bloquees el codo abajo.", ["curl-biceps", "curl-barra"]],
  ["extension-triceps", "Extensión de tríceps", "Tríceps", "mancuernas", "Codos apuntando arriba; movés solo el antebrazo.", ["press-frances", "triceps-polea", "patada-triceps"]],
  ["triceps-polea", "Tríceps en polea", "Tríceps", "polea", "Codos pegados; extendé hasta abajo y volvé despacio.", ["extension-triceps", "press-frances", "fondos"]],
  ["press-frances", "Press francés", "Tríceps", "barra", "La barra baja a la frente con los codos quietos.", ["extension-triceps", "triceps-polea"]],
  ["patada-triceps", "Patada de tríceps", "Tríceps", "mancuernas", "Brazo paralelo al piso; extendé hacia atrás.", ["extension-triceps", "triceps-polea"]],
  ["sentadilla", "Sentadilla", "Piernas", "barra", "Rodillas en la línea de los pies; bajá con el pecho alto.", ["prensa", "hack", "bulgaras", "sentadilla-frontal"]],
  ["sentadilla-frontal", "Sentadilla frontal", "Piernas", "barra", "Codos altos; torso erguido durante toda la bajada.", ["sentadilla", "hack", "prensa"]],
  ["prensa", "Prensa de piernas", "Piernas", "maquina", "Zona lumbar apoyada; no bloquees las rodillas arriba.", ["hack", "sentadilla", "bulgaras"]],
  ["hack", "Sentadilla hack", "Piernas", "maquina", "Espalda apoyada; bajá hasta donde mantengas la cadera quieta.", ["prensa", "sentadilla", "bulgaras"]],
  ["extension-cuadriceps", "Extensión de cuádriceps", "Piernas", "maquina", "Pausa arriba; bajá controlado.", ["bulgaras", "estocadas", "sentadilla"]],
  ["curl-femoral", "Curl femoral", "Piernas", "maquina", "Cadera pegada al banco; flexioná sin levantar la pelvis.", ["peso-muerto-rumano", "hip-thrust"]],
  ["peso-muerto-rumano", "Peso muerto rumano", "Piernas", "barra", "Rodillas suaves; la cadera va atrás hasta sentir los isquios.", ["curl-femoral", "peso-muerto", "hip-thrust"]],
  ["estocadas", "Estocadas", "Piernas", "mancuernas", "Paso largo; la rodilla de atrás baja cerca del piso.", ["bulgaras", "sentadilla", "prensa"]],
  ["bulgaras", "Sentadilla búlgara", "Piernas", "mancuernas", "Pie de atrás en el banco; el peso va sobre la pierna de adelante.", ["estocadas", "sentadilla", "prensa"]],
  ["gemelos-pie", "Gemelos de pie", "Gemelos", "maquina", "Subí bien alto y bajá hasta estirar.", ["gemelos-sentado"]],
  ["gemelos-sentado", "Gemelos sentado", "Gemelos", "maquina", "Pausa arriba; recorrido completo.", ["gemelos-pie"]],
  ["hip-thrust", "Hip thrust", "Glúteos", "barra", "Mentón al pecho; extendé la cadera y apretá arriba.", ["patada-gluteo", "peso-muerto-rumano", "abductores"]],
  ["abductores", "Abducción en máquina", "Abductores", "maquina", "Torso quieto; abrí y volvé despacio.", ["patada-gluteo", "hip-thrust"]],
  ["patada-gluteo", "Patada de glúteo en polea", "Glúteos", "polea", "Cadera estable; empujá hacia atrás con el talón.", ["hip-thrust", "abductores"]],
  ["plancha", "Plancha", "Core", "corporal", "Cuerpo recto; apretá abdomen y glúteos.", ["rueda-abdominal", "crunch"]],
  ["crunch", "Abdominales crunch", "Core", "corporal", "Despegá los omóplatos sin tirar del cuello.", ["elevacion-piernas", "plancha"]],
  ["elevacion-piernas", "Elevación de piernas colgado", "Core", "corporal", "Sin balanceo; subí las piernas con la pelvis.", ["crunch", "rueda-abdominal"]],
  ["rueda-abdominal", "Rueda abdominal", "Core", "corporal", "Abdomen firme; avanzá solo hasta donde no se arquee la espalda.", ["plancha", "elevacion-piernas"]],
  ["russian-twist", "Giros rusos", "Core", "corporal", "Torso inclinado; girá desde el tronco, no desde los brazos.", ["plancha", "crunch"]],
  ["cinta", "Cinta", "Cardio", "cardio", "Ritmo en el que todavía puedas hablar.", ["bici", "remo-ergometro"]],
  ["bici", "Bicicleta fija", "Cardio", "cardio", "Asiento a la altura de la cadera; rodilla apenas flexionada abajo.", ["cinta", "remo-ergometro"]],
  ["remo-ergometro", "Remo ergómetro", "Cardio", "cardio", "Piernas, después torso, después brazos.", ["bici", "cinta"]],
  // ---- 0.7: more of each group
  ["press-banca-mancuernas", "Press de banca con mancuernas", "Pecho", "mancuernas", "Mancuernas a la altura del pecho; subí juntándolas apenas arriba.", ["press-banca", "press-maquina-pecho", "flexiones"]],
  ["press-inclinado-barra", "Press inclinado con barra", "Pecho", "barra", "Banco a 30°; la barra baja debajo de la clavícula.", ["press-inclinado-mancuernas", "press-inclinado-maquina", "press-banca"]],
  ["press-maquina-pecho", "Press de pecho en máquina", "Pecho", "maquina", "Asiento con las manijas a la altura del pecho; empujá sin despegar la espalda.", ["press-banca-mancuernas", "press-banca", "flexiones"]],
  ["press-inclinado-maquina", "Press inclinado en máquina", "Pecho", "maquina", "Escápulas atrás; extendé sin bloquear los codos.", ["press-inclinado-mancuernas", "press-inclinado-barra"]],
  ["press-smith", "Press de banca en Smith", "Pecho", "maquina", "La barra baja a la mitad del pecho, guiada y controlada.", ["press-banca", "press-maquina-pecho"]],
  ["cruce-poleas-bajo", "Cruce de poleas de abajo hacia arriba", "Pecho", "polea", "Poleas bajas; subí en arco hasta la altura de los hombros.", ["cruce-poleas", "aperturas-inclinadas"]],
  ["aperturas-inclinadas", "Aperturas inclinadas", "Pecho", "mancuernas", "Banco a 30°; abrí con los codos suaves.", ["cruce-poleas-bajo", "aperturas-mancuernas"]],
  ["flexiones-inclinadas", "Flexiones con manos elevadas", "Pecho", "corporal", "Manos en un banco; cuerpo en bloque.", ["flexiones", "press-maquina-pecho"]],
  ["jalon-agarre-cerrado", "Jalón con agarre cerrado", "Espalda", "polea", "Manijas en V; llevá los codos a las costillas.", ["jalon-pecho", "remo-polea", "dominadas"]],
  ["jalon-tras-nuca", "Jalón con agarre supino", "Espalda", "polea", "Palmas hacia vos; bajá al pecho sin tirar con los bíceps.", ["jalon-pecho", "dominadas-supinas"]],
  ["dominadas-supinas", "Dominadas supinas", "Espalda", "corporal", "Palmas hacia vos; subí hasta pasar el mentón.", ["dominadas", "jalon-tras-nuca"]],
  ["dominadas-asistidas", "Dominadas asistidas", "Espalda", "maquina", "Rodillas en la plataforma; subí controlado.", ["dominadas", "jalon-pecho"]],
  ["remo-t", "Remo en T", "Espalda", "barra", "Pecho abierto y espalda neutra; tirá hacia el abdomen.", ["remo-barra", "remo-maquina", "remo-mancuerna"]],
  ["remo-pendlay", "Remo Pendlay", "Espalda", "barra", "Torso paralelo al piso; la barra vuelve al piso en cada repetición.", ["remo-barra", "remo-t"]],
  ["remo-invertido", "Remo invertido", "Espalda", "corporal", "Cuerpo recto bajo la barra; el pecho va a la barra.", ["remo-mancuerna", "remo-polea"]],
  ["remo-alto-polea", "Remo alto en polea", "Espalda", "polea", "Codos abiertos a la altura de los hombros.", ["face-pull", "remo-polea"]],
  ["hiperextensiones", "Hiperextensiones", "Lumbares", "maquina", "Bisagra de cadera; subí hasta alinear el cuerpo, sin pasarte.", ["peso-muerto-rumano", "buenos-dias"]],
  ["buenos-dias", "Buenos días", "Lumbares", "barra", "Barra en la espalda; la cadera va atrás con las rodillas suaves.", ["hiperextensiones", "peso-muerto-rumano"]],
  ["encogimientos", "Encogimientos de hombros", "Trapecio", "mancuernas", "Subí los hombros hacia las orejas, pausa y bajá.", ["encogimientos-barra"]],
  ["encogimientos-barra", "Encogimientos con barra", "Trapecio", "barra", "Brazos rectos; subí y bajá sin girar los hombros.", ["encogimientos"]],
  ["press-arnold", "Press Arnold", "Hombros", "mancuernas", "Arrancá con las palmas hacia vos y girá mientras subís.", ["press-hombros", "press-hombros-maquina"]],
  ["press-hombros-maquina", "Press de hombros en máquina", "Hombros", "maquina", "Espalda apoyada; empujá sin bloquear los codos.", ["press-hombros", "press-militar"]],
  ["elevaciones-laterales-polea", "Elevaciones laterales en polea", "Hombros", "polea", "Polea baja del lado contrario; subí hasta el hombro.", ["elevaciones-laterales", "elevaciones-laterales-maquina"]],
  ["elevaciones-laterales-maquina", "Elevaciones laterales en máquina", "Hombros", "maquina", "Codos contra las almohadillas; subí hasta la altura de los hombros.", ["elevaciones-laterales", "elevaciones-laterales-polea"]],
  ["pajaros-maquina", "Deltoides posterior en máquina", "Hombros", "maquina", "Pecho al respaldo; abrí los brazos hacia atrás.", ["pajaros", "face-pull"]],
  ["remo-al-menton", "Remo al mentón", "Hombros", "barra", "Agarre a lo ancho de los hombros; los codos suben primero.", ["elevaciones-laterales", "remo-alto-polea"]],
  ["curl-polea", "Curl en polea", "Bíceps", "polea", "Codos quietos; tensión constante arriba y abajo.", ["curl-biceps", "curl-barra"]],
  ["curl-inclinado", "Curl inclinado con mancuernas", "Bíceps", "mancuernas", "Banco a 45°; brazos colgando detrás del torso.", ["curl-biceps", "curl-predicador"]],
  ["curl-concentrado", "Curl concentrado", "Bíceps", "mancuernas", "Codo apoyado en el muslo; subí despacio.", ["curl-biceps", "curl-predicador"]],
  ["curl-barra-z", "Curl con barra Z", "Bíceps", "barra", "Agarre en la curva de la barra; codos al costado.", ["curl-barra", "curl-biceps"]],
  ["curl-martillo-polea", "Curl martillo con cuerda", "Bíceps", "polea", "Cuerda en la polea baja; palmas enfrentadas.", ["curl-martillo", "curl-polea"]],
  ["triceps-cuerda", "Tríceps con cuerda", "Tríceps", "polea", "Separá la cuerda abajo; codos pegados.", ["triceps-polea", "extension-triceps"]],
  ["triceps-polea-alta-nuca", "Extensión de tríceps en polea sobre la cabeza", "Tríceps", "polea", "De espaldas a la polea; extendé hacia adelante y arriba.", ["extension-triceps", "triceps-cuerda"]],
  ["fondos-banco", "Fondos en banco", "Tríceps", "corporal", "Manos en el banco detrás tuyo; bajá hasta 90° de codo.", ["fondos", "triceps-polea"]],
  ["press-cerrado", "Press de banca agarre cerrado", "Tríceps", "barra", "Manos a lo ancho de los hombros; codos cerca del cuerpo.", ["fondos", "press-frances"]],
  ["flexiones-diamante", "Flexiones diamante", "Tríceps", "corporal", "Manos juntas bajo el pecho; codos hacia atrás.", ["fondos-banco", "press-cerrado"]],
  ["triceps-maquina", "Tríceps en máquina", "Tríceps", "maquina", "Codos apoyados; extendé completo y volvé despacio.", ["triceps-polea", "fondos"]],
  ["sentadilla-goblet", "Sentadilla goblet", "Piernas", "mancuernas", "Mancuerna pegada al pecho; bajá entre las rodillas.", ["sentadilla", "prensa", "hack"]],
  ["sentadilla-smith", "Sentadilla en Smith", "Piernas", "maquina", "Pies un poco adelante; bajá con la espalda recta.", ["sentadilla", "hack", "prensa"]],
  ["peso-muerto-sumo", "Peso muerto sumo", "Piernas", "barra", "Pies anchos y puntas afuera; empujá el piso con las piernas.", ["peso-muerto", "sentadilla-goblet"]],
  ["peso-muerto-rumano-mancuernas", "Peso muerto rumano con mancuernas", "Piernas", "mancuernas", "Mancuernas pegadas a las piernas; la cadera va atrás.", ["peso-muerto-rumano", "curl-femoral"]],
  ["curl-femoral-sentado", "Curl femoral sentado", "Piernas", "maquina", "Rodilla alineada con el eje; flexioná completo.", ["curl-femoral", "peso-muerto-rumano"]],
  ["estocadas-caminando", "Estocadas caminando", "Piernas", "mancuernas", "Pasos largos y torso erguido.", ["estocadas", "bulgaras"]],
  ["subida-cajon", "Subida al cajón", "Piernas", "mancuernas", "Todo el pie en el cajón; subí empujando con esa pierna.", ["estocadas", "bulgaras"]],
  ["sentadilla-peso-corporal", "Sentadilla sin peso", "Piernas", "corporal", "Bajá con el pecho alto y los talones apoyados.", ["sentadilla-goblet", "prensa"]],
  ["aductores", "Aducción en máquina", "Aductores", "maquina", "Cerrá las piernas despacio, sin rebotar.", ["sentadilla-goblet", "peso-muerto-sumo"]],
  ["gemelos-prensa", "Gemelos en prensa", "Gemelos", "maquina", "Solo la punta del pie en la plataforma; estirá abajo.", ["gemelos-pie", "gemelos-sentado"]],
  ["hip-thrust-maquina", "Hip thrust en máquina", "Glúteos", "maquina", "Pausa arriba con la cadera extendida.", ["hip-thrust", "puente-gluteo"]],
  ["puente-gluteo", "Puente de glúteo", "Glúteos", "corporal", "Talones cerca; subí la cadera y apretá arriba.", ["hip-thrust", "hip-thrust-maquina"]],
  ["patada-gluteo-maquina", "Patada de glúteo en máquina", "Glúteos", "maquina", "Torso quieto; empujá hacia atrás sin arquear la espalda.", ["patada-gluteo", "hip-thrust"]],
  ["abduccion-polea", "Abducción en polea", "Abductores", "polea", "Tobillera en la polea baja; abrí la pierna hacia el costado.", ["abductores", "patada-gluteo"]],
  ["pull-through", "Pull through en polea", "Glúteos", "polea", "De espaldas a la polea; la cadera va atrás y empuja adelante.", ["hip-thrust", "peso-muerto-rumano"]],
  ["plancha-lateral", "Plancha lateral", "Core", "corporal", "Codo bajo el hombro; cadera alta y quieta.", ["plancha", "pallof"]],
  ["crunch-polea", "Crunch en polea", "Core", "polea", "De rodillas; enrollá el torso hacia el piso.", ["crunch", "crunch-maquina"]],
  ["crunch-maquina", "Abdominales en máquina", "Core", "maquina", "Exhalá al cerrar; volvé despacio.", ["crunch", "crunch-polea"]],
  ["pallof", "Press Pallof", "Core", "polea", "De costado a la polea; empujá adelante sin dejar que te gire.", ["plancha-lateral", "plancha"]],
  ["mountain-climbers", "Escaladores", "Core", "corporal", "Posición de plancha; llevá las rodillas al pecho alternando.", ["plancha", "elevacion-piernas"]],
  ["dead-bug", "Bicho muerto", "Core", "corporal", "Zona lumbar pegada al piso; extendé brazo y pierna contrarios.", ["plancha", "crunch"]],
  ["eliptico", "Elíptico", "Cardio", "cardio", "Postura erguida; empujá también con los brazos.", ["cinta", "bici"]],
  ["escaladora", "Escaladora", "Cardio", "cardio", "Sin apoyarte en las barandas; pasos completos.", ["cinta", "eliptico"]],
  ["soga", "Saltar la soga", "Cardio", "corporal", "Saltos cortos en las puntas de los pies.", ["cinta", "burpees"]],
  ["burpees", "Burpees", "General", "corporal", "Bajá al piso, flexión, y saltá arriba con ritmo parejo.", ["mountain-climbers", "soga"]],
  ["kettlebell-swing", "Swing con pesa rusa", "General", "mancuernas", "Bisagra de cadera; la pesa sube por el impulso de la cadera.", ["hip-thrust", "peso-muerto-rumano"]],
  ["paseo-granjero", "Paseo del granjero", "General", "mancuernas", "Caminá erguido con una mancuerna pesada en cada mano.", ["encogimientos", "plancha"]],
  ["thruster", "Thruster", "General", "barra", "Sentadilla frontal y, al subir, empujá la barra arriba.", ["sentadilla-frontal", "press-militar"]],
  // ---- 0.7: groups that were missing
  ["curl-muneca", "Curl de muñeca", "Antebrazo", "barra", "Antebrazos apoyados en el banco; subí solo con la muñeca.", ["curl-muneca-inverso", "curl-inverso"]],
  ["curl-muneca-inverso", "Curl de muñeca inverso", "Antebrazo", "mancuernas", "Palmas hacia abajo; subí el dorso de la mano despacio.", ["curl-muneca", "curl-inverso"]],
  ["curl-inverso", "Curl inverso", "Antebrazo", "barra", "Agarre prono; codos quietos al costado.", ["curl-martillo", "curl-muneca-inverso"]],
  ["enrollar-cuerda", "Enrollador de muñeca", "Antebrazo", "corporal", "Brazos al frente; enrollá la cuerda con giros cortos.", ["curl-muneca", "colgarse-barra"]],
  ["colgarse-barra", "Colgarse de la barra", "Antebrazo", "corporal", "Agarre firme y hombros activos; aguantá el tiempo.", ["paseo-granjero", "enrollar-cuerda"]],
  ["curl-muneca-polea", "Curl de muñeca en polea", "Antebrazo", "polea", "Antebrazo apoyado; recorrido completo de la muñeca.", ["curl-muneca", "curl-muneca-inverso"]],
  ["encogimientos-maquina", "Encogimientos en máquina", "Trapecio", "maquina", "Subí los hombros recto hacia arriba, pausa y bajá.", ["encogimientos", "encogimientos-barra"]],
  ["encogimientos-polea", "Encogimientos en polea", "Trapecio", "polea", "Brazos rectos; tensión constante arriba.", ["encogimientos", "encogimientos-maquina"]],
  ["remo-menton-polea", "Remo al mentón en polea", "Trapecio", "polea", "Codos arriba y afuera; la barra sube pegada al cuerpo.", ["remo-al-menton", "encogimientos-polea"]],
  ["gemelos-mancuerna", "Gemelos a una pierna con mancuerna", "Gemelos", "mancuernas", "Punta del pie en un escalón; subí bien alto.", ["gemelos-pie", "gemelos-prensa"]],
  ["gemelos-smith", "Gemelos en Smith", "Gemelos", "maquina", "Puntas sobre un disco; estirá abajo y pausa arriba.", ["gemelos-pie", "gemelos-sentado"]],
  ["tibial", "Elevación de puntas (tibial)", "Gemelos", "corporal", "Espalda contra la pared; subí las puntas de los pies.", ["gemelos-pie"]],
  ["aductores-polea", "Aducción en polea", "Aductores", "polea", "Tobillera en la polea; cruzá la pierna por delante.", ["aductores", "sentadilla-sumo-mancuerna"]],
  ["sentadilla-sumo-mancuerna", "Sentadilla sumo con mancuerna", "Aductores", "mancuernas", "Pies bien abiertos; bajá con las rodillas hacia afuera.", ["aductores", "peso-muerto-sumo"]],
  ["plancha-copenhague", "Plancha Copenhague", "Aductores", "corporal", "Pierna de arriba en el banco; cadera alta.", ["aductores", "aductores-polea"]],
  ["abduccion-banda", "Caminata lateral con banda", "Abductores", "corporal", "Banda sobre las rodillas; pasos cortos al costado.", ["abductores", "abduccion-polea"]],
  ["abduccion-acostado", "Abducción acostado de costado", "Abductores", "corporal", "Pierna de arriba recta; subí sin girar la cadera.", ["abduccion-banda", "abductores"]],
  ["superman", "Superman", "Lumbares", "corporal", "Boca abajo; levantá brazos y piernas y aguantá un segundo.", ["hiperextensiones", "bird-dog"]],
  ["bird-dog", "Bird dog", "Lumbares", "corporal", "En cuatro apoyos; extendé brazo y pierna contrarios sin girar.", ["superman", "dead-bug"]],
  ["lumbares-maquina", "Extensión lumbar en máquina", "Lumbares", "maquina", "Movimiento lento; no te pases de la línea del cuerpo.", ["hiperextensiones", "superman"]],
  ["cuello-flexion", "Flexión de cuello", "Cuello", "corporal", "Acostado boca arriba; llevá el mentón al pecho despacio.", ["cuello-extension", "cuello-isometrico"]],
  ["cuello-extension", "Extensión de cuello", "Cuello", "corporal", "Boca abajo en el banco; subí la cabeza sin arquear la espalda.", ["cuello-flexion", "cuello-isometrico"]],
  ["cuello-isometrico", "Cuello isométrico con la mano", "Cuello", "corporal", "Empujá la cabeza contra la mano sin moverla; 10 a 20 segundos.", ["cuello-flexion", "cuello-extension"]],
];

export const LIBRARY = raw.map(([id, name, muscle, equipment, cue, alternatives]) => ({ id, name, muscle, equipment, cue, alternatives }));
export const libraryEntry = (exercise) =>
  LIBRARY.find((item) => item.id === exercise?.ref || item.id === exercise?.id) ?? LIBRARY.find((item) => sameName(item.name, exercise?.name ?? ""));

/**
 * What to offer first when something is busy: the exercise's own alternatives that do not use the busy
 * equipment, then the same muscle group with other equipment, then the rest of that group.
 */
export function replacementsFor(exercise, custom = []) {
  const entry = libraryEntry(exercise);
  const muscle = entry?.muscle ?? exercise?.muscle;
  const busy = entry?.equipment ?? null;
  const pool = [...LIBRARY, ...custom.map((item) => ({ ...item, custom: true }))].filter(
    (item) => item.id !== entry?.id && !sameName(item.name, exercise?.name ?? ""),
  );
  const score = (item) => {
    const alt = entry?.alternatives?.indexOf(item.id) ?? -1;
    const freeEquipment = !busy || item.equipment !== busy;
    if (alt >= 0 && freeEquipment) return alt;
    if (item.muscle === muscle && freeEquipment) return 20;
    if (alt >= 0) return 40 + alt;
    if (item.muscle === muscle) return 60;
    return null;
  };
  return pool
    .map((item) => ({ item, rank: score(item) }))
    .filter((entry) => entry.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map(({ item, rank }) => ({ ...item, suggested: rank < 40 }));
}

const fold = (text) =>
  String(text)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();

// Built-ins first, then the user's own; every word of the query has to match.
export function searchExercises(query, custom = [], muscle = "") {
  const words = fold(query).split(/\s+/).filter(Boolean);
  // A built-in with the same name as one of the user's own exercises (made before it was in the list) is left out.
  const own = custom.map((item) => fold(item.name));
  return [...LIBRARY.filter((item) => !own.includes(fold(item.name))), ...custom.map((item) => ({ ...item, custom: true }))]
    .filter((item) => !muscle || item.muscle === muscle)
    .filter((item) => {
      const haystack = fold(`${item.name} ${item.muscle}`);
      return words.every((word) => haystack.includes(word));
    });
}

export function sameName(a, b) {
  return fold(a) === fold(b);
}
