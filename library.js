// Built-in exercise catalogue. Ids are stable so routines and history can refer to them.
export const MUSCLES = [
  "Pecho",
  "Espalda",
  "Hombros",
  "Bíceps",
  "Tríceps",
  "Piernas",
  "Glúteos",
  "Core",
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
  ["gemelos-pie", "Gemelos de pie", "Piernas", "maquina", "Subí bien alto y bajá hasta estirar.", ["gemelos-sentado"]],
  ["gemelos-sentado", "Gemelos sentado", "Piernas", "maquina", "Pausa arriba; recorrido completo.", ["gemelos-pie"]],
  ["hip-thrust", "Hip thrust", "Glúteos", "barra", "Mentón al pecho; extendé la cadera y apretá arriba.", ["patada-gluteo", "peso-muerto-rumano", "abductores"]],
  ["abductores", "Abducción en máquina", "Glúteos", "maquina", "Torso quieto; abrí y volvé despacio.", ["patada-gluteo", "hip-thrust"]],
  ["patada-gluteo", "Patada de glúteo en polea", "Glúteos", "polea", "Cadera estable; empujá hacia atrás con el talón.", ["hip-thrust", "abductores"]],
  ["plancha", "Plancha", "Core", "corporal", "Cuerpo recto; apretá abdomen y glúteos.", ["rueda-abdominal", "crunch"]],
  ["crunch", "Abdominales crunch", "Core", "corporal", "Despegá los omóplatos sin tirar del cuello.", ["elevacion-piernas", "plancha"]],
  ["elevacion-piernas", "Elevación de piernas colgado", "Core", "corporal", "Sin balanceo; subí las piernas con la pelvis.", ["crunch", "rueda-abdominal"]],
  ["rueda-abdominal", "Rueda abdominal", "Core", "corporal", "Abdomen firme; avanzá solo hasta donde no se arquee la espalda.", ["plancha", "elevacion-piernas"]],
  ["russian-twist", "Giros rusos", "Core", "corporal", "Torso inclinado; girá desde el tronco, no desde los brazos.", ["plancha", "crunch"]],
  ["cinta", "Cinta", "Cardio", "cardio", "Ritmo en el que todavía puedas hablar.", ["bici", "remo-ergometro"]],
  ["bici", "Bicicleta fija", "Cardio", "cardio", "Asiento a la altura de la cadera; rodilla apenas flexionada abajo.", ["cinta", "remo-ergometro"]],
  ["remo-ergometro", "Remo ergómetro", "Cardio", "cardio", "Piernas, después torso, después brazos.", ["bici", "cinta"]],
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
  return [...LIBRARY, ...custom.map((item) => ({ ...item, custom: true }))]
    .filter((item) => !muscle || item.muscle === muscle)
    .filter((item) => {
      const haystack = fold(`${item.name} ${item.muscle}`);
      return words.every((word) => haystack.includes(word));
    });
}

export function sameName(a, b) {
  return fold(a) === fold(b);
}
