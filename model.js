import { newStreak, sanitizeStreak } from "./streak.js";
export const STORAGE_KEY = "evento-x:v1";
export const EXERCISES = [
  { name: "Press de banca", muscle: "Pecho", sets: 3, reps: 10, kg: 60 },
  { name: "Remo con mancuerna", muscle: "Espalda", sets: 3, reps: 10, kg: 20 },
  { name: "Press de hombros", muscle: "Hombros", sets: 3, reps: 10, kg: 14 },
  { name: "Jalón al pecho", muscle: "Espalda", sets: 3, reps: 12, kg: 35 },
  { name: "Curl de bíceps", muscle: "Bíceps", sets: 3, reps: 12, kg: 10 },
  {
    name: "Extensión de tríceps",
    muscle: "Tríceps",
    sets: 3,
    reps: 12,
    kg: 15,
  },
];

export const defaultRoutine = () => ({ name: "Tren superior", exercises: EXERCISES.map(e => ({ ...e })) });
const label = value => typeof value === "string" && value.trim().length > 0 && value.length <= 80;
export function validRoutine(routine) {
  return label(routine?.name) && Array.isArray(routine.exercises) &&
    routine.exercises.length > 0 && routine.exercises.length <= 40 &&
    routine.exercises.every(e => label(e?.name) && label(e.muscle) &&
      Number.isInteger(e.sets) && e.sets >= 1 && e.sets <= 20 &&
      Number.isInteger(e.reps) && e.reps >= 1 && e.reps <= 100 &&
      Number.isFinite(e.kg) && e.kg >= 0 && e.kg <= 1000);
}
export function html(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
export function newState() {
  return {
    version: 1,
    routine: defaultRoutine(),
    sessions: [],
    active: null,
    weekGoal: 4,
    streak: newStreak(),
  };
}

export function newWorkout(now = Date.now(), routine = defaultRoutine()) {
  return {
    routine: structuredClone(routine),
    startedAt: now,
    exercise: 0,
    sets: routine.exercises.map((exercise) =>
      Array.from({ length: exercise.sets }, () => ({
        kg: exercise.kg,
        reps: exercise.reps,
        done: false,
      })),
    ),
  };
}

export function readState(raw) {
  try {
    const state = JSON.parse(raw);
    if (state?.version !== 1 || !Array.isArray(state.sessions))
      return newState();
    const validSession = (session) =>
      typeof session.id === "string" &&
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
      Number.isFinite(set?.kg) &&
      set.kg >= 0 &&
      set.kg <= 1000 &&
      Number.isInteger(set.reps) &&
      set.reps > 0 &&
      set.reps <= 100 &&
      typeof set.done === "boolean";
    const active = state.active;
    const snapshot = active?.routine ?? defaultRoutine();
    const validActive =
      active && validRoutine(snapshot) &&
      Number.isFinite(active.startedAt) &&
      Number.isInteger(active.exercise) &&
      active.exercise >= 0 &&
      active.exercise < snapshot.exercises.length &&
      Array.isArray(active.sets) &&
      active.sets.length === snapshot.exercises.length &&
      active.sets.every(
        (sets, i) =>
          Array.isArray(sets) &&
          sets.length === snapshot.exercises[i].sets &&
          sets.every(validSet),
      );
    return {
      ...newState(),
      sessions: state.sessions.filter(validSession),
      routine: validRoutine(state.routine) ? state.routine : defaultRoutine(),
      active: validActive ? { ...active, routine: snapshot } : null,
      streak: sanitizeStreak(state.streak),
    };
  } catch {
    return newState();
  }
}

export function workoutVolume(workout) {
  return workout.sets
    .flat()
    .reduce((total, set) => total + (set.done ? set.kg * set.reps : 0), 0);
}

export function finishWorkout(workout, now = Date.now()) {
  const records = workout.sets.flatMap((sets, i) =>
    sets
      .filter((set) => set.done)
      .map((set) => ({
        exercise: workout.routine.exercises[i].name,
        kg: set.kg,
        reps: set.reps,
      })),
  );
  if (!records.length) return null;
  return {
    id: `${workout.startedAt}-${now}`,
    routineName: workout.routine.name,
    finishedAt: now,
    duration: Math.max(1, Math.round((now - workout.startedAt) / 60000)),
    volume: workoutVolume(workout),
    records,
  };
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
  if (period === "Semana")
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  else if (period === "Mes") start.setDate(1);
  else {
    start.setMonth(0, 1);
  }
  return sessions.filter(
    (session) => session.finishedAt >= +start && session.finishedAt <= +now,
  );
}
