import { newStreak, sanitizeStreak, dateKey } from "./streak.js";
import { LIBRARY, MUSCLES, sameName } from "./library.js";

export const STORAGE_KEY = "evento-x:v1";
export const STATE_VERSION = 2;
export const EXERCISES = [
  { name: "Press de banca", muscle: "Pecho", sets: 3, reps: 10, kg: 60 },
  { name: "Remo con mancuerna", muscle: "Espalda", sets: 3, reps: 10, kg: 20 },
  { name: "Press de hombros", muscle: "Hombros", sets: 3, reps: 10, kg: 14 },
  { name: "Jalón al pecho", muscle: "Espalda", sets: 3, reps: 12, kg: 35 },
  { name: "Curl de bíceps", muscle: "Bíceps", sets: 3, reps: 12, kg: 10 },
  { name: "Extensión de tríceps", muscle: "Tríceps", sets: 3, reps: 12, kg: 15 },
];

let counter = 0;
export function uid(prefix = "id") {
  const random =
    globalThis.crypto?.randomUUID?.().slice(0, 8) ??
    Math.random().toString(36).slice(2, 10);
  counter = (counter + 1) % 1e6;
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}-${random}`;
}

const libraryId = (name) => LIBRARY.find((item) => sameName(item.name, name))?.id;
const bodyweight = (exercise) => {
  const entry = LIBRARY.find((item) => (exercise.ref && item.id === exercise.ref) || sameName(item.name, exercise.name));
  return entry?.equipment === "corporal";
};
// 0.8.1 (Felipe): some exercises only need repetitions, no weight. A routine saved before 0.8.1 has no choice
// stored: a body-weight movement of the catalogue without a planned weight counts as «solo repeticiones».
export const isRepsOnly = (exercise) =>
  typeof exercise?.repsOnly === "boolean" ? exercise.repsOnly : Boolean(exercise && (exercise.kg ?? null) === null && bodyweight(exercise));
const withIds = (exercise) => ({
  id: exercise.id || uid("e"),
  ref: exercise.ref ?? libraryId(exercise.name) ?? null,
  name: exercise.name,
  muscle: exercise.muscle,
  sets: exercise.sets,
  reps: exercise.reps,
  kg: exercise.repsOnly === true ? null : exercise.kg ?? null,
  ...(typeof exercise.repsOnly === "boolean" ? { repsOnly: exercise.repsOnly } : {}),
});

export const defaultRoutine = () => ({
  id: "rutina-inicial",
  name: "Tren superior",
  days: [],
  exercises: EXERCISES.map((e, i) => withIds({ ...e, id: `inicial-${i + 1}` })),
});

const label = (value) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 80;
const validKg = (kg) => kg === null || (Number.isFinite(kg) && kg >= 0 && kg <= 1000);
export const validDays = (days) =>
  Array.isArray(days) &&
  days.length <= 7 &&
  new Set(days).size === days.length &&
  days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6);

export function validExercise(e) {
  return (
    label(e?.name) &&
    label(e.muscle) &&
    Number.isInteger(e.sets) &&
    e.sets >= 1 &&
    e.sets <= 20 &&
    Number.isInteger(e.reps) &&
    e.reps >= 1 &&
    e.reps <= 100 &&
    validKg(e.kg ?? null) &&
    (e.repsOnly === undefined || typeof e.repsOnly === "boolean")
  );
}
export function validRoutine(routine) {
  return (
    label(routine?.name) &&
    Array.isArray(routine.exercises) &&
    routine.exercises.length > 0 &&
    routine.exercises.length <= 40 &&
    routine.exercises.every(validExercise) &&
    (routine.days === undefined || validDays(routine.days))
  );
}
export function html(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function newState() {
  return {
    version: STATE_VERSION,
    routines: [defaultRoutine()],
    customExercises: [],
    sessions: [],
    active: null,
    weekGoal: 4,
    streak: newStreak(),
    ui: { celebrated: null, lastSession: null, celebratedThrough: "", milestones: [], autoStarted: null, savedShown: null },
    evidence: [],
  };
}

// ---------- Routines ----------

export function normalizeRoutine(routine) {
  return {
    id: routine.id || uid("r"),
    name: routine.name.trim(),
    days: [...(routine.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)),
    exercises: routine.exercises.map(withIds),
  };
}

// Routines in the order of the week (Monday first), by the first day each one has; routines without days go last,
// in the order they were made. Only for showing: the stored order does not change.
export function routinesByWeek(routines) {
  const first = (routine) => (routine.days?.length ? Math.min(...routine.days.map((day) => (day + 6) % 7)) : 7);
  return routines.map((routine, index) => ({ routine, index })).sort((a, b) => first(a.routine) - first(b.routine) || a.index - b.index).map((item) => item.routine);
}

// Saves a routine. A weekday belongs to one routine only: assigning it here frees it elsewhere.
export function saveRoutine(state, routine) {
  if (!validRoutine(routine)) throw new Error("Completá el nombre y al menos un ejercicio.");
  const next = normalizeRoutine(routine);
  const moved = [];
  const routines = state.routines.map((item) => {
    if (item.id === next.id) return next;
    const taken = item.days.filter((day) => next.days.includes(day));
    if (taken.length) moved.push({ from: item.name, days: taken });
    return { ...item, days: item.days.filter((day) => !next.days.includes(day)) };
  });
  if (!routines.some((item) => item.id === next.id)) routines.push(next);
  return { state: { ...state, routines }, routine: next, moved };
}

export function duplicateRoutine(state, id) {
  const source = state.routines.find((item) => item.id === id);
  if (!source) return state;
  const copy = {
    ...structuredClone(source),
    id: uid("r"),
    name: `${source.name} (copia)`.slice(0, 80),
    days: [],
    exercises: source.exercises.map((e) => ({ ...e, id: uid("e") })),
  };
  const index = state.routines.indexOf(source);
  const routines = [...state.routines];
  routines.splice(index + 1, 0, copy);
  return { ...state, routines };
}

export function deleteRoutine(state, id) {
  if (state.routines.length <= 1) throw new Error("Necesitás al menos una rutina.");
  return { ...state, routines: state.routines.filter((item) => item.id !== id) };
}

export function addCustomExercise(state, name, muscle) {
  const clean = String(name || "").trim().slice(0, 80);
  if (!clean) throw new Error("Escribí el nombre del ejercicio.");
  const existing = [...LIBRARY, ...state.customExercises].find((item) =>
    sameName(item.name, clean),
  );
  if (existing) return { state, exercise: existing };
  const exercise = {
    id: uid("c"),
    name: clean,
    muscle: MUSCLES.includes(muscle) ? muscle : "General",
  };
  return {
    state: { ...state, customExercises: [...state.customExercises, exercise] },
    exercise,
  };
}

// Picks routine exercises from the catalogue with the default sets and reps.
export function exercisesFromPicks(picks, defaults = { sets: 3, reps: 10 }) {
  return picks.map((item) =>
    withIds({
      ref: item.id,
      name: item.name,
      muscle: item.muscle,
      sets: defaults.sets,
      reps: defaults.reps,
      kg: null,
      repsOnly: item.equipment === "corporal",
    }),
  );
}

export function routineForDay(state, date = new Date()) {
  const day = date.getDay();
  return state.routines.find((item) => item.days.includes(day)) || null;
}

// What comes next: the routine assigned to the closest upcoming day, or the one after the
// last session when no days are assigned.
export function nextRoutine(state, date = new Date()) {
  for (let offset = 1; offset <= 7; offset++) {
    const next = new Date(date);
    next.setHours(12, 0, 0, 0);
    next.setDate(next.getDate() + offset);
    const routine = routineForDay(state, next);
    if (routine) return { routine, date: next, offset };
  }
  const last = [...state.sessions].sort((a, b) => b.finishedAt - a.finishedAt)[0];
  const index = state.routines.findIndex((item) => item.id === last?.routineId);
  return {
    routine: state.routines[(index + 1) % state.routines.length] || state.routines[0],
    date: null,
    offset: null,
  };
}

// The routine to offer today: the one assigned to today, otherwise the next in line.
export function suggestedRoutine(state, date = new Date()) {
  return routineForDay(state, date) || nextRoutine(state, date).routine;
}

// ---------- History ----------

// The same exercise means the same catalogue entry (or your own exercise) when both sides know it; older
// records without that reference match only the exact same name (accents and capitals aside), never a similar one.
const target = (exercise) => (typeof exercise === "string" ? { name: exercise, ref: null } : { name: exercise.name, ref: exercise.ref ?? null });
export function sameExercise(record, exercise) {
  const wanted = target(exercise);
  if (record.ref && wanted.ref) return record.ref === wanted.ref;
  return sameName(record.exercise, wanted.name);
}
// A reps-only exercise compares only with reps-only marks (kg 0), so an old weighted mark never hides a record.
function recordsFor(session, exercise) {
  const repsOnly = typeof exercise === "object" && isRepsOnly(exercise);
  return session.records.filter((record) => sameExercise(record, exercise) && (!repsOnly || record.kg === 0));
}
/** «60 kg × 8», or «12 repeticiones» for a mark without weight. */
export const liftText = ({ kg, reps }) => ((kg ?? 0) > 0 ? `${formatKg(kg)} kg × ${reps}` : `${reps} ${reps === 1 ? "repetición" : "repeticiones"}`);

// The best set the last time this exercise was done, e.g. 60 kg × 8.
export function lastPerformance(sessions, exercise, before = Infinity) {
  const sorted = [...sessions]
    .filter((session) => session.finishedAt < before)
    .sort((a, b) => b.finishedAt - a.finishedAt);
  for (const session of sorted) {
    const records = recordsFor(session, exercise);
    if (!records.length) continue;
    const top = records.reduce((best, record) =>
      record.kg > best.kg || (record.kg === best.kg && record.reps > best.reps) ? record : best,
    );
    return {
      kg: top.kg,
      reps: top.reps,
      sets: records.map(({ kg, reps }) => ({ kg, reps })),
      finishedAt: session.finishedAt,
    };
  }
  return null;
}

export function formatKg(kg) {
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(kg);
}

/** How many exercises of this session had an earlier record to compare with. 0 means: this is the reference. */
export function comparableCount(session, sessions) {
  const seen = new Map();
  for (const record of session.records) seen.set(record.ref ?? `name:${record.exercise}`, { name: record.exercise, ref: record.ref ?? null, repsOnly: record.kg === 0 });
  const earlier = sessions.filter((item) => item.id !== session.id);
  return [...seen.values()].filter((exercise) => lastPerformance(earlier, exercise, session.finishedAt)).length;
}

export function improvements(session, sessions) {
  const seen = new Map();
  for (const record of session.records) seen.set(record.ref ?? `name:${record.exercise}`, { name: record.exercise, ref: record.ref ?? null, repsOnly: record.kg === 0 });
  const result = [];
  for (const exercise of seen.values()) {
    const name = exercise.name;
    const previous = lastPerformance(
      sessions.filter((item) => item.id !== session.id),
      exercise,
      session.finishedAt,
    );
    if (!previous) continue;
    const now = lastPerformance([session], exercise);
    if (now.kg > previous.kg)
      result.push({
        exercise: name,
        kind: "kg",
        text: `${name} · ${formatKg(now.kg - previous.kg)} kg más que la última vez (${formatKg(now.kg)} kg × ${now.reps})`,
      });
    else if (now.kg === previous.kg && now.reps > previous.reps) {
      const extra = now.reps - previous.reps;
      result.push({
        exercise: name,
        kind: "reps",
        text: `${name} · ${extra === 1 ? "una repetición más" : `${extra} repeticiones más`} ${now.kg > 0 ? `con ${formatKg(now.kg)} kg` : "que la última vez"}`,
      });
    }
  }
  return result;
}

// ---------- Active workout ----------

function setsFor(exercise, previous) {
  return Array.from({ length: exercise.sets }, (_, i) => {
    const last = previous?.sets[i] ?? previous;
    return {
      kg: exercise.kg ?? last?.kg ?? null,
      reps: exercise.reps,
      done: false,
    };
  });
}

export function newWorkout(now = Date.now(), routine = defaultRoutine(), sessions = []) {
  const snapshot = structuredClone(normalizeRoutine(routine));
  return {
    routineId: snapshot.id,
    routine: snapshot,
    startedAt: now,
    updatedAt: now,
    exercise: 0,
    sets: snapshot.exercises.map((exercise) =>
      setsFor(exercise, lastPerformance(sessions, exercise)),
    ),
    restEndsAt: null,
    restRemaining: 90,
  };
}

// 0.7.2: each exercise is marked done once, with its top weight and reps (no set-by-set logging).
// An exercise marked done keeps one entry. A session open since 0.6/0.7 keeps one per set: there it is done when
// every set is, and a half-done one stays pending with its best set proposed.
export const exerciseDone = (workout, index) => (workout.sets[index]?.length ?? 0) > 0 && workout.sets[index].every((set) => set.done);
export const doneCount = (workout) => workout.sets.filter((_, i) => exerciseDone(workout, i)).length;
export function exerciseTop(workout, index) {
  const done = (workout.sets[index] ?? []).filter((set) => set.done);
  if (!done.length) return null;
  return done.reduce((best, set) => ((set.kg ?? 0) > (best.kg ?? 0) || ((set.kg ?? 0) === (best.kg ?? 0) && set.reps > best.reps) ? set : best));
}
// What the card proposes before marking: last time's top, else the routine's plan.
export function exerciseProposal(workout, index, sessions = []) {
  const exercise = workout.routine.exercises[index];
  const last = lastPerformance(sessions, exercise);
  const today = exerciseTop(workout, index);
  if (today) return { kg: today.kg, reps: today.reps };
  // «Corregir» keeps what was marked, to adjust it.
  const corrected = workout.sets[index]?.length === 1 && workout.sets[index][0].corrected ? workout.sets[index][0] : null;
  if (corrected) return { kg: corrected.kg, reps: corrected.reps };
  const pending = (workout.sets[index] ?? [])[0];
  return { kg: last?.kg ?? exercise.kg ?? pending?.kg ?? null, reps: last?.reps ?? exercise.reps ?? pending?.reps ?? 10 };
}
export function markExercise(workout, index, kg, reps, now = Date.now()) {
  if (!workout.routine.exercises[index]) throw new Error("Ese ejercicio no está en la sesión.");
  if (isRepsOnly(workout.routine.exercises[index])) kg = 0;
  if (!Number.isFinite(kg) || kg < 0 || kg > 1000) throw new Error("Revisá el peso máximo (0 a 1000 kg).");
  if (!Number.isInteger(reps) || reps < 1 || reps > 100) throw new Error("Revisá las repeticiones (1 a 100).");
  const next = structuredClone(workout);
  next.sets[index] = [{ kg, reps, done: true }];
  next.updatedAt = now;
  return next;
}
export function unmarkExercise(workout, index, now = Date.now()) {
  const next = structuredClone(workout);
  const top = exerciseTop(workout, index);
  next.sets[index] = [{ kg: top?.kg ?? null, reps: top?.reps ?? workout.routine.exercises[index].reps, done: false, corrected: true }];
  next.updatedAt = now;
  return next;
}
// The best ever (heaviest, then most reps at that weight) before a moment.
export function personalBest(sessions, exercise, before = Infinity) {
  let best = null;
  for (const session of sessions) {
    if (!(session.finishedAt < before)) continue;
    for (const record of recordsFor(session, exercise)) {
      if (!best || record.kg > best.kg || (record.kg === best.kg && record.reps > best.reps)) best = { kg: record.kg, reps: record.reps, at: session.finishedAt };
    }
  }
  return best;
}
// A new record beats the personal best; the first time with an exercise sets the reference, it is not a record.
export const isRecord = (top, best) => Boolean(top && best && (top.kg > best.kg || (top.kg === best.kg && top.reps > best.reps)));
export function sessionRecords(session, sessions) {
  const earlier = sessions.filter((item) => item.id !== session.id);
  const seen = new Map();
  for (const record of session.records) seen.set(record.ref ?? `name:${record.exercise}`, { name: record.exercise, ref: record.ref ?? null, repsOnly: record.kg === 0 });
  const result = [];
  for (const exercise of seen.values()) {
    const top = lastPerformance([session], exercise);
    const best = personalBest(earlier, exercise, session.finishedAt);
    if (isRecord(top, best)) result.push({ exercise: exercise.name, kg: top.kg, reps: top.reps, text: `${exercise.name} · ${liftText(top)}` });
  }
  return result;
}

// First exercise not done yet, starting from the one on screen (set: 0), or set -1 when all are done.
export function resumePoint(workout) {
  const count = workout.routine.exercises.length;
  for (let step = 0; step < count; step++) {
    const exercise = (workout.exercise + step) % count;
    if (!exerciseDone(workout, exercise)) return { exercise, set: workout.sets[exercise].findIndex((item) => !item.done) };
  }
  return { exercise: workout.exercise, set: -1 };
}

// Replaces one exercise for this session only. The routine and past records stay as they were.
export function swapExercise(workout, index, replacement, sessions = []) {
  const current = workout.routine.exercises[index];
  if (!current) throw new Error("Ese ejercicio no está en la sesión.");
  if (workout.sets[index].some((set) => set.done))
    throw new Error("Ya registraste series de este ejercicio. Reemplazalo antes de empezarlo.");
  const original = current.replaces ?? current.name;
  const restoring = sameName(replacement.name, original);
  const exercise = {
    ...current,
    ref: replacement.id ?? null,
    name: replacement.name,
    muscle: replacement.muscle,
    kg: null,
    repsOnly: replacement.equipment ? replacement.equipment === "corporal" : isRepsOnly(current),
  };
  if (restoring) delete exercise.replaces;
  else exercise.replaces = original;
  const next = structuredClone(workout);
  next.routine.exercises[index] = exercise;
  next.sets[index] = setsFor(exercise, lastPerformance(sessions, exercise));
  next.updatedAt = Date.now();
  return next;
}

// Copies last time's weights and reps into the sets that are still pending.
export function reuseLast(workout, index, previous) {
  if (!previous) return workout;
  const next = structuredClone(workout);
  next.sets[index] = next.sets[index].map((set, i) => {
    if (set.done) return set;
    const source = previous.sets[i] ?? previous.sets.at(-1) ?? previous;
    return { ...set, kg: source.kg, reps: Math.min(100, Math.max(1, source.reps)) };
  });
  next.updatedAt = Date.now();
  return next;
}

export function workoutVolume(workout) {
  return workout.sets
    .flat()
    .reduce((total, set) => total + (set.done ? (set.kg ?? 0) * set.reps : 0), 0);
}

export function finishWorkout(workout, now = Date.now()) {
  const records = workout.sets.flatMap((sets, i) =>
    sets
      .filter((set) => set.done)
      .map((set) => {
        const exercise = workout.routine.exercises[i];
        const record = { exercise: exercise.name, kg: set.kg ?? 0, reps: set.reps };
        if (exercise.ref) record.ref = exercise.ref;
        if (exercise.replaces) record.replaces = exercise.replaces;
        return record;
      }),
  );
  if (!records.length) return null;
  return {
    id: `${workout.startedAt}-${now}`,
    routineId: workout.routineId ?? null,
    routineName: workout.routine.name,
    startedAt: workout.startedAt,
    finishedAt: now,
    duration: Math.max(1, Math.round((now - workout.startedAt) / 60000)),
    volume: workoutVolume(workout),
    records,
  };
}

export function lastSessionToday(state, now = new Date()) {
  const today = dateKey(now);
  return (
    [...state.sessions]
      .filter((session) => dateKey(new Date(session.finishedAt)) === today)
      .sort((a, b) => b.finishedAt - a.finishedAt)[0] || null
  );
}

// ---------- Saved state ----------

const validSession = (session) =>
  typeof session?.id === "string" &&
  Number.isFinite(session.finishedAt) &&
  Number.isFinite(session.duration) &&
  session.duration > 0 &&
  Number.isFinite(session.volume) &&
  session.volume >= 0 &&
  Array.isArray(session.records) &&
  session.records.every(
    (record) =>
      label(record?.exercise) &&
      Number.isFinite(record.kg) &&
      record.kg >= 0 &&
      Number.isFinite(record.reps) &&
      record.reps > 0,
  );
const validSet = (set) =>
  validKg(set?.kg ?? null) &&
  Number.isInteger(set.reps) &&
  set.reps > 0 &&
  set.reps <= 100 &&
  typeof set.done === "boolean" &&
  (!set.done || set.kg !== null);

function readActive(active) {
  if (!active) return null;
  const snapshot = active.routine;
  const valid =
    validRoutine(snapshot) &&
    Number.isFinite(active.startedAt) &&
    Number.isInteger(active.exercise) &&
    active.exercise >= 0 &&
    active.exercise < snapshot.exercises.length &&
    Array.isArray(active.sets) &&
    active.sets.length === snapshot.exercises.length &&
    active.sets.every(
      (sets, i) =>
        Array.isArray(sets) &&
        // 0.7.2: a done exercise keeps one entry (its top weight); a pending one keeps the planned sets.
        sets.length >= 1 &&
        sets.length <= Math.max(1, snapshot.exercises[i].sets) &&
        sets.every(validSet),
    );
  if (!valid) return null;
  return {
    ...active,
    routineId: active.routineId ?? null,
    routine: { ...snapshot, days: snapshot.days ?? [], exercises: snapshot.exercises.map((e) => ({ ...withIds(e), ...(e.replaces ? { replaces: e.replaces } : {}) })) },
    updatedAt: Number.isFinite(active.updatedAt) ? active.updatedAt : active.startedAt,
    restEndsAt: Number.isFinite(active.restEndsAt) ? active.restEndsAt : null,
    restRemaining: Number.isFinite(active.restRemaining) ? active.restRemaining : 90,
  };
}

// Reads version 1 (one routine) and version 2 (several) without losing anything.
export function readState(raw) {
  try {
    const state = JSON.parse(raw);
    if (![1, 2].includes(state?.version) || !Array.isArray(state.sessions)) return newState();
    let routines;
    if (state.version === 1) {
      const legacy = validRoutine(state.routine) ? state.routine : null;
      routines = [
        legacy
          ? normalizeRoutine({ ...legacy, id: "rutina-inicial", days: [] })
          : defaultRoutine(),
      ];
    } else {
      routines = (Array.isArray(state.routines) ? state.routines : [])
        .filter(validRoutine)
        .map(normalizeRoutine);
      if (!routines.length) routines = [defaultRoutine()];
    }
    const active = readActive(state.active);
    if (active && state.version === 1) active.routineId = routines[0].id;
    const customExercises = (Array.isArray(state.customExercises) ? state.customExercises : [])
      .filter((item) => typeof item?.id === "string" && label(item.name) && label(item.muscle))
      .map(({ id, name, muscle }) => ({ id, name, muscle }));
    const ui = state.ui && typeof state.ui === "object" ? state.ui : {};
    const streak = sanitizeStreak(state.streak);
    // 0.6 remembered only the day of the last celebration: everything up to it (or up to yesterday, when there
    // was none) counts as already celebrated, so an update never replays old arrivals.
    const yesterday = dateKey(new Date(Date.now() - 86400000));
    const celebratedThrough =
      typeof ui.celebratedThrough === "string"
        ? ui.celebratedThrough
        : typeof ui.celebrated?.date === "string"
          ? ui.celebrated.date
          : streak.attendance.map((item) => item.date).filter((date) => date <= yesterday).at(-1) ?? "";
    const evidence = (Array.isArray(state.evidence) ? state.evidence : [])
      .filter((item) => typeof item?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && typeof item.reason === "string" && Number.isFinite(item.at))
      .map(({ date, reason, at }) => ({ date, reason: reason.slice(0, 20), at }))
      .slice(-120);
    return {
      ...newState(),
      routines,
      customExercises,
      sessions: state.sessions.filter(validSession),
      active,
      weekGoal: Number.isInteger(state.weekGoal) ? state.weekGoal : 4,
      streak,
      evidence,
      ui: {
        celebratedThrough,
        milestones: Array.isArray(ui.milestones) ? ui.milestones.filter((item) => typeof item === "string").slice(-10) : [],
        celebrated:
          ui.celebrated && typeof ui.celebrated.date === "string" && Number.isInteger(ui.celebrated.level)
            ? { date: ui.celebrated.date, level: ui.celebrated.level, count: Number(ui.celebrated.count) || 0 }
            : null,
        lastSession: typeof ui.lastSession === "string" ? ui.lastSession : null,
        autoStarted: typeof ui.autoStarted === "string" ? ui.autoStarted : null,
        // 0.7.8: the days whose «Racha guardada» was already shown (null: not yet looked at on this phone).
        savedShown: Array.isArray(ui.savedShown) ? ui.savedShown.filter((item) => typeof item === "string").slice(-20) : null,
      },
    };
  } catch {
    return newState();
  }
}

export function weeklyCount(sessions, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return sessions.filter(
    (session) => session.finishedAt >= +start && session.finishedAt <= +now,
  ).length;
}

export function periodSessions(sessions, period, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === "Semana") start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  else if (period === "Mes") start.setDate(1);
  else start.setMonth(0, 1);
  return sessions.filter(
    (session) => session.finishedAt >= +start && session.finishedAt <= +now,
  );
}
