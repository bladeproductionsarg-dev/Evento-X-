export const WEEKDAYS = [
  { id: 1, short: "L", name: "Lunes" },
  { id: 2, short: "M", name: "Martes" },
  { id: 3, short: "M", name: "Miércoles" },
  { id: 4, short: "J", name: "Jueves" },
  { id: 5, short: "V", name: "Viernes" },
  { id: 6, short: "S", name: "Sábado" },
  { id: 0, short: "D", name: "Domingo" },
];

export const newStreak = () => ({ schedules: [], attendance: [] });
export function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function parseDay(key) {
  return new Date(`${key}T12:00:00`);
}
export function validDay(key) {
  return (
    typeof key === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(key) &&
    !Number.isNaN(+parseDay(key)) &&
    dateKey(parseDay(key)) === key
  );
}
export function nextDay(key) {
  const date = parseDay(key);
  date.setDate(date.getDate() + 1);
  return dateKey(date);
}
export function sanitizeStreak(value) {
  if (
    !value ||
    !Array.isArray(value.schedules) ||
    !Array.isArray(value.attendance)
  )
    return newStreak();
  const schedules = value.schedules
    .filter(
      (item) =>
        validDay(item?.from) &&
        Array.isArray(item.weekdays) &&
        item.weekdays.length > 0 &&
        item.weekdays.length <= 7 &&
        new Set(item.weekdays).size === item.weekdays.length &&
        item.weekdays.every(
          (day) => Number.isInteger(day) && day >= 0 && day <= 6,
        ),
    )
    .map((item) => ({ from: item.from, weekdays: [...item.weekdays] }))
    .sort((a, b) => a.from.localeCompare(b.from));
  const attendance = [
    ...new Map(
      value.attendance
        .filter(
          (item) =>
            validDay(item?.date) &&
            ["gps", "geofence"].includes(item.source) &&
            Number.isFinite(item.at),
        )
        .map((item) => [
          item.date,
          { date: item.date, source: item.source, at: item.at },
        ]),
    ).values(),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return { schedules, attendance };
}
export function scheduleFor(streak, key) {
  return (
    [...streak.schedules].reverse().find((item) => item.from <= key)
      ?.weekdays || []
  );
}
export function isScheduled(streak, key) {
  return scheduleFor(streak, key).includes(parseDay(key).getDay());
}
export function saveSchedule(streak, weekdays, now = new Date()) {
  if (
    !weekdays.length ||
    weekdays.length > 7 ||
    weekdays.some((day) => !Number.isInteger(day) || day < 0 || day > 6) ||
    new Set(weekdays).size !== weekdays.length
  )
    throw new Error("Elegí entre uno y siete días diferentes.");
  const today = dateKey(now);
  const initialToday =
    streak.schedules.length === 1 &&
    streak.schedules[0].from === today &&
    !streak.attendance.some((item) => item.date === today);
  const from =
    !streak.schedules.length || initialToday ? today : nextDay(today);
  return {
    ...streak,
    schedules: [
      ...streak.schedules.filter((item) => item.from !== from),
      { from, weekdays: [...weekdays] },
    ].sort((a, b) => a.from.localeCompare(b.from)),
  };
}
export function mergeVisits(streak, visits, now = new Date()) {
  const today = dateKey(now);
  const byDay = new Map(streak.attendance.map((item) => [item.date, item]));
  for (const visit of visits) {
    if (
      validDay(visit.date) &&
      visit.date <= today &&
      Number.isFinite(visit.at) &&
      ["gps", "geofence"].includes(visit.source) &&
      isScheduled(streak, visit.date) &&
      !byDay.has(visit.date)
    )
      byDay.set(visit.date, {
        date: visit.date,
        at: visit.at,
        source: visit.source,
      });
  }
  return {
    ...streak,
    attendance: [...byDay.values()].sort((a, b) =>
      a.date.localeCompare(b.date),
    ),
  };
}
export function flameLevel(days) {
  if (days >= 60)
    return {
      id: 4,
      name: "Fuego glitch",
      from: 60,
      next: null,
      label: "60+ asistencias",
    };
  if (days > 40)
    return {
      id: 3,
      name: "Fuego intenso",
      from: 41,
      next: 60,
      label: "41–59 asistencias",
    };
  if (days > 20)
    return {
      id: 2,
      name: "Fuego neón",
      from: 21,
      next: 41,
      label: "21–40 asistencias",
    };
  return {
    id: 1,
    name: "Fuego blanco",
    from: 1,
    next: 21,
    label: "1–20 asistencias",
  };
}
// Protection awards and spending are reconstructed from the dated attendance ledger.
export const SAVE_EVERY = 7;
export const SAVE_MAX = 6;
export const SAVE_MONTHLY = 2;
const PROTECTION_START = "2026-12-10";

// Schedule changes and attendance imports replace the streak object. Reuse today's
// computation across the home, calendar and widget during the same render.
const dailyStatsCache = new WeakMap();
export function streakStats(streak, now = new Date()) {
  const key = dateKey(now);
  const cached = dailyStatsCache.get(streak);
  if (cached?.key === key && cached.attendance === streak.attendance && cached.schedules === streak.schedules &&
      cached.count === streak.attendance.length && cached.plans === streak.schedules.length) return cached.stats;
  const stats = computeStats(streak, now);
  dailyStatsCache.set(streak, { key, attendance: streak.attendance, schedules: streak.schedules,
    count: streak.attendance.length, plans: streak.schedules.length, stats });
  return stats;
}
function computeStats(streak, now) {
  const today = dateKey(now);
  const dates = new Set(
    streak.attendance
      .filter((item) => item.date <= today && isScheduled(streak, item.date))
      .map((item) => item.date),
  );
  let current = 0,
    best = 0,
    runStart = null,
    saves = 0;
  let awardMonth = null;
  let earned = 0;
  const saved = [];
  let key = streak.schedules[0]?.from;
  for (
    let guard = 0;
    key && key <= today && guard < 73050;
    guard++, key = nextDay(key)
  ) {
    if (!isScheduled(streak, key)) continue;
    if (dates.has(key)) {
      if (current === 0) runStart = key;
      current++;
      best = Math.max(best, current);
      const month = key.slice(0, 7);
      if (awardMonth !== month) {
        awardMonth = month;
        earned = 0;
      }
      const legacy = key < PROTECTION_START;
      if (current % SAVE_EVERY === 0 && saves < (legacy ? 2 : SAVE_MAX) && (legacy || earned < SAVE_MONTHLY)) {
        saves++;
        earned++;
      }
    } else if (key < today) {
      if (current && saves) {
        saves--;
        saved.push(key);
      } else {
        current = 0;
        runStart = null;
        saves = 0;
      }
    }
  }
  const savedDays = new Set(saved);
  const status = !streak.schedules.length
    ? "setup"
    : dates.has(today)
      ? "recorded"
      : isScheduled(streak, today)
        ? "pending"
        : "rest";
  const monday = new Date(now);
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = WEEKDAYS.map((day, i) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + i);
    const key = dateKey(date);
    return {
      ...day,
      key,
      date: date.getDate(),
      today: key === today,
      planned: isScheduled(streak, key),
      done: dates.has(key),
      saved: savedDays.has(key),
      missed: key < today && isScheduled(streak, key) && !dates.has(key) && !savedDays.has(key),
    };
  });
  return {
    current,
    best,
    runStart,
    earnedThisMonth: awardMonth === today.slice(0, 7) ? earned : 0,
    total: dates.size,
    saves,
    saved,
    status,
    level: flameLevel(current),
    week,
    weekCount: week.filter((day) => day.done).length,
    weekGoal: week.filter((day) => day.planned).length,
  };
}

export function distanceMeters(a, b) {
  const rad = (number) => (number * Math.PI) / 180;
  const x =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - Math.min(x, 1)));
}

export function clock(at) {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

// Why the streak looks the way it does today, in words. `gym` is the native status.
export function attendanceReason(streak, gym = {}, { native = false, now = new Date() } = {}) {
  const today = dateKey(now);
  const stats = streakStats(streak, now);
  const visitToday = (gym.visits || []).find((visit) => visit.date === today);
  const recorded = streak.attendance.find((item) => item.date === today);
  if (!streak.schedules.length)
    return { kind: "setup", title: "Elegí tus días de gimnasio", detail: "Tu racha sigue tu calendario." };
  if (stats.status === "rest")
    return {
      kind: "rest",
      title: "Hoy descansás",
      detail: visitToday
        ? "Registramos tu visita, pero en descanso no suma. Tu racha se conserva."
        : "Tu racha se conserva. Los pasos de hoy no la modifican.",
    };
  if (recorded)
    return {
      kind: "recorded",
      title: `Racha encendida a las ${clock(recorded.at)}`,
      detail: `Día ${stats.current} de tu racha.`,
    };
  if (!gym.gym)
    return { kind: "no-gym", title: "Falta guardar tu gimnasio", detail: "Guardá su ubicación para que la llegada cuente." };
  if (native && !gym.preciseGranted)
    return { kind: "permission", title: "Falta permiso de ubicación", detail: "Evento X te la pide al abrir la app para reconocer tu gimnasio." };
  if (native && gym.locationEnabled === false)
    return { kind: "location-off", title: "La ubicación del teléfono está apagada", detail: "Encendela para que Android detecte tu llegada." };
  if (native && gym.gym.enabled && !gym.backgroundGranted)
    return { kind: "permission", title: "Falta permiso de ubicación", detail: "Hace falta «Permitir siempre» para registrar la llegada con el teléfono bloqueado." };
  const issue = gym.lastIssue;
  if (issue && dateKey(new Date(issue.at)) === today)
    return {
      kind: "imprecise",
      title: "Esperando llegada al gimnasio",
      detail: `A las ${clock(issue.at)} Android avisó una llegada con poca precisión. Evento X vuelve a revisar sola en unos minutos.`,
    };
  return {
    kind: "waiting",
    title: "Esperando llegada al gimnasio",
    detail: native
      ? "Se registra sola al llegar, aunque el teléfono esté bloqueado."
      : "Se registra sola al llegar mientras la app está abierta.",
  };
}

// ---------- Why the streak changed ----------

const DAY_NAMES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const EVIDENCE_REASONS = {
  permission: "faltaba el permiso de ubicación",
  background: "faltaba «Permitir siempre» en la ubicación",
  "location-off": "la ubicación del teléfono estaba apagada",
  accuracy: "Android avisó una llegada con poca precisión",
  unavailable: "Android no pudo vigilar la zona del gimnasio",
};

/**
 * One line per day for the last days: what happened and what it did to the streak. A missed day is only
 * blamed on a permission or on accuracy when there is a note from that same day (`evidence`: {date, reason, at}).
 */
export function streakTimeline(streak, evidence = [], now = new Date(), limit = 14) {
  if (!streak.schedules.length) return [];
  const today = dateKey(now);
  const first = streak.schedules[0].from;
  const byDay = new Map(streak.attendance.map((item) => [item.date, item]));
  const rows = [];
  let key = first;
  let count = 0;
  const saved = new Set(streakStats(streak, now).saved);
  for (let guard = 0; key <= today && guard < 73050; guard++, key = nextDay(key)) {
    const scheduled = isScheduled(streak, key);
    const visit = byDay.get(key);
    const before = count;
    let kind;
    if (!scheduled) kind = "rest";
    else if (visit) {
      kind = "attended";
      count++;
    } else if (saved.has(key)) kind = "saved";
    else if (key < today) {
      kind = "missed";
      count = 0;
    } else kind = "waiting";
    const notes = evidence.filter((item) => item.date === key);
    rows.push({ date: key, kind, at: visit?.at ?? null, source: visit?.source ?? null, before, after: count, evidence: kind === "missed" ? notes[0] ?? null : null });
  }
  return rows.slice(-limit).reverse();
}

export function timelineText(row) {
  const date = parseDay(row.date);
  const day = `${DAY_NAMES[date.getDay()]} ${date.getDate()}`;
  switch (row.kind) {
    case "attended":
      return { day, what: `racha encendida a las ${clock(row.at)}`, effect: `racha ${row.after}` };
    case "saved":
      return { day, what: "Falta cubierta por una protección de racha", effect: `racha ${row.after}, guardada` };
    case "rest":
      return { day, what: "descanso", effect: row.after ? `racha ${row.after}, se conserva` : "sin cambios" };
    case "missed":
      return {
        day,
        what: row.evidence ? `sin asistencia registrada · ese día ${EVIDENCE_REASONS[row.evidence.reason] ?? "hubo un problema con la ubicación"} (${clock(row.evidence.at)})` : "sin asistencia registrada",
        effect: row.before ? `racha de ${row.before} a 0` : "racha en 0",
      };
    default:
      return { day, what: "hoy toca gimnasio, esperando la llegada", effect: row.after ? `racha ${row.after}` : "" };
  }
}

// ---------- One celebration per attendance ----------

/**
 * The attendance that still deserves its moment, or null. Each attendance is celebrated once (even if it was
 * recorded with the screen locked and the app opens later), only if it is recent. Reaching 60 within one run
 * replaces the normal arrival with the milestone, once per run.
 */
export function pendingCelebration(streak, ui = {}, now = new Date()) {
  const through = ui.celebratedThrough ?? "";
  const fresh = streak.attendance.filter((item) => item.date > through && item.date <= dateKey(now));
  if (!fresh.length) return null;
  // If several arrived while the app was closed, the 60th (when one of them is) keeps its milestone.
  const reached = fresh.slice(-5).find((item) => {
    const at = streakStats(streak, parseDay(item.date));
    return at.current === 60 && !(ui.milestones ?? []).includes(at.runStart);
  });
  const latest = reached ?? fresh.at(-1);
  const recent = now - parseDay(latest.date) < 3 * 86400000;
  const stats = streakStats(streak, parseDay(latest.date));
  const milestone = Boolean(reached);
  return {
    date: latest.date,
    at: latest.at,
    count: stats.current,
    level: flameLevel(stats.current),
    runStart: stats.runStart,
    kind: milestone ? "milestone" : "arrival",
    show: recent,
    through: fresh.at(-1).date,
  };
}

export function markCelebrated(ui = {}, event) {
  return {
    ...ui,
    // Everything up to today is settled once one moment was shown: older arrivals never pop up later.
    celebratedThrough: [event.through ?? event.date, ui.celebratedThrough ?? ""].sort().at(-1),
    milestones: event.kind === "milestone" ? [...new Set([...(ui.milestones ?? []), event.runStart])].slice(-10) : ui.milestones ?? [],
  };
}
