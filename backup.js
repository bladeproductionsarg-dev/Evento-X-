import { readState } from "./model.js";
import { sanitizeStreak } from "./streak.js";

export const BACKUP_FORMAT = 2;

const validGym = (gym) =>
  gym &&
  typeof gym.name === "string" &&
  Number.isFinite(gym.latitude) &&
  Math.abs(gym.latitude) <= 90 &&
  Number.isFinite(gym.longitude) &&
  Math.abs(gym.longitude) <= 180 &&
  Number.isFinite(gym.radius) &&
  gym.radius >= 100 &&
  gym.radius <= 500;

export function backupFileName(now = new Date()) {
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return `evento-x-copia-${day}.json`;
}

export function createBackup(state, gym, appVersion, now = new Date()) {
  return JSON.stringify(
    {
      app: "evento-x",
      kind: "backup",
      format: BACKUP_FORMAT,
      appVersion,
      exportedAt: now.toISOString(),
      data: state,
      gym: validGym(gym)
        ? {
            name: gym.name.slice(0, 60),
            latitude: gym.latitude,
            longitude: gym.longitude,
            radius: gym.radius,
          }
        : null,
    },
    null,
    2,
  );
}

export function parseBackup(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error("El archivo no es una copia de Evento X.");
  }
  if (file?.app !== "evento-x" || file.kind !== "backup")
    throw new Error("El archivo no es una copia de Evento X.");
  if (!Number.isInteger(file.format) || file.format > BACKUP_FORMAT)
    throw new Error(
      "Esta copia es de una versión más nueva. Actualizá Evento X y volvé a intentar.",
    );
  if (![1, 2].includes(file.data?.version) || !Array.isArray(file.data.sessions))
    throw new Error("La copia está incompleta o dañada.");
  return {
    state: readState(JSON.stringify(file.data)),
    gym: validGym(file.gym) ? file.gym : null,
    exportedAt: file.exportedAt,
    sessions: file.data.sessions.length,
  };
}

// Joins a backup with what is already on this phone without losing records.
export function mergeBackup(current, incoming) {
  const sessionsById = new Map();
  for (const session of [...current.sessions, ...incoming.sessions]) {
    const prior = sessionsById.get(session.id);
    if (!prior || (session.editedAt ?? 0) >= (prior.editedAt ?? 0)) sessionsById.set(session.id, session);
  }
  const sessions = [...sessionsById.values()].sort((a, b) => a.finishedAt - b.finishedAt);
  const streak = sanitizeStreak({
    schedules: incoming.streak.schedules.length
      ? incoming.streak.schedules
      : current.streak.schedules,
    attendance: [...incoming.streak.attendance, ...current.streak.attendance],
  });
  // Routines from the copy replace the ones with the same id; the phone's other routines stay.
  const byId = new Map(current.routines.map((routine) => [routine.id, routine]));
  for (const routine of incoming.routines) byId.set(routine.id, structuredClone(routine));
  const incomingDays = new Set(incoming.routines.flatMap((routine) => routine.days));
  const routines = [...byId.values()].map((routine) =>
    incoming.routines.some((item) => item.id === routine.id)
      ? routine
      : { ...routine, days: routine.days.filter((day) => !incomingDays.has(day)) },
  );
  const custom = new Map(
    [...current.customExercises, ...incoming.customExercises].map((item) => [item.id, item]),
  );
  return {
    ...current,
    routines,
    customExercises: [...custom.values()],
    weekGoal: incoming.weekGoal,
    active: current.active ?? incoming.active,
    sessions,
    streak,
    evidence: [
      ...new Map([...(current.evidence ?? []), ...(incoming.evidence ?? [])].map((item) => [`${item.date}:${item.reason}`, item])).values(),
    ]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-120),
  };
}
