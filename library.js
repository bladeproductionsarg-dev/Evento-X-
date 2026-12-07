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

const raw = [
  ["press-banca", "Press de banca", "Pecho"],
  ["press-inclinado-mancuernas", "Press inclinado con mancuernas", "Pecho"],
  ["press-declinado", "Press declinado", "Pecho"],
  ["aperturas-mancuernas", "Aperturas con mancuernas", "Pecho"],
  ["cruce-poleas", "Cruce de poleas", "Pecho"],
  ["fondos", "Fondos en paralelas", "Pecho"],
  ["flexiones", "Flexiones de brazos", "Pecho"],
  ["peck-deck", "Peck deck", "Pecho"],
  ["dominadas", "Dominadas", "Espalda"],
  ["jalon-pecho", "Jalón al pecho", "Espalda"],
  ["remo-mancuerna", "Remo con mancuerna", "Espalda"],
  ["remo-barra", "Remo con barra", "Espalda"],
  ["remo-polea", "Remo en polea baja", "Espalda"],
  ["remo-maquina", "Remo en máquina", "Espalda"],
  ["peso-muerto", "Peso muerto", "Espalda"],
  ["pullover-polea", "Pullover en polea", "Espalda"],
  ["press-hombros", "Press de hombros", "Hombros"],
  ["press-militar", "Press militar con barra", "Hombros"],
  ["elevaciones-laterales", "Elevaciones laterales", "Hombros"],
  ["elevaciones-frontales", "Elevaciones frontales", "Hombros"],
  ["pajaros", "Pájaros (deltoides posterior)", "Hombros"],
  ["face-pull", "Face pull", "Hombros"],
  ["curl-biceps", "Curl de bíceps", "Bíceps"],
  ["curl-barra", "Curl con barra", "Bíceps"],
  ["curl-martillo", "Curl martillo", "Bíceps"],
  ["curl-predicador", "Curl en banco Scott", "Bíceps"],
  ["extension-triceps", "Extensión de tríceps", "Tríceps"],
  ["triceps-polea", "Tríceps en polea", "Tríceps"],
  ["press-frances", "Press francés", "Tríceps"],
  ["patada-triceps", "Patada de tríceps", "Tríceps"],
  ["sentadilla", "Sentadilla", "Piernas"],
  ["sentadilla-frontal", "Sentadilla frontal", "Piernas"],
  ["prensa", "Prensa de piernas", "Piernas"],
  ["hack", "Sentadilla hack", "Piernas"],
  ["extension-cuadriceps", "Extensión de cuádriceps", "Piernas"],
  ["curl-femoral", "Curl femoral", "Piernas"],
  ["peso-muerto-rumano", "Peso muerto rumano", "Piernas"],
  ["estocadas", "Estocadas", "Piernas"],
  ["bulgaras", "Sentadilla búlgara", "Piernas"],
  ["gemelos-pie", "Gemelos de pie", "Piernas"],
  ["gemelos-sentado", "Gemelos sentado", "Piernas"],
  ["hip-thrust", "Hip thrust", "Glúteos"],
  ["abductores", "Abducción en máquina", "Glúteos"],
  ["patada-gluteo", "Patada de glúteo en polea", "Glúteos"],
  ["plancha", "Plancha", "Core"],
  ["crunch", "Abdominales crunch", "Core"],
  ["elevacion-piernas", "Elevación de piernas colgado", "Core"],
  ["rueda-abdominal", "Rueda abdominal", "Core"],
  ["russian-twist", "Giros rusos", "Core"],
  ["cinta", "Cinta", "Cardio"],
  ["bici", "Bicicleta fija", "Cardio"],
  ["remo-ergometro", "Remo ergómetro", "Cardio"],
];

export const LIBRARY = raw.map(([id, name, muscle]) => ({ id, name, muscle }));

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
