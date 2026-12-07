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
export function streakStats(streak, now = new Date()) {
  const today = dateKey(now);
  const dates = new Set(
    streak.attendance
      .filter((item) => item.date <= today && isScheduled(streak, item.date))
      .map((item) => item.date),
  );
  let current = 0,
    best = 0;
  let key = streak.schedules[0]?.from;
  for (
    let guard = 0;
    key && key <= today && guard < 73050;
    guard++, key = nextDay(key)
  ) {
    if (!isScheduled(streak, key)) continue;
    if (dates.has(key)) {
      current++;
      best = Math.max(best, current);
    } else if (key < today) current = 0;
  }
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
      missed: key < today && isScheduled(streak, key) && !dates.has(key),
    };
  });
  return {
    current,
    best,
    total: dates.size,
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
      title: `Asistencia confirmada a las ${clock(recorded.at)}`,
      detail: recorded.source === "geofence" ? "Android detectó tu llegada al gimnasio." : "Verificada con tu ubicación desde la app.",
    };
  if (!gym.gym)
    return { kind: "no-gym", title: "Falta guardar tu gimnasio", detail: "Guardá su ubicación para que la llegada cuente." };
  if (native && !gym.preciseGranted)
    return { kind: "permission", title: "Falta permiso de ubicación", detail: "Permití la ubicación precisa para reconocer tu gimnasio." };
  if (native && gym.locationEnabled === false)
    return { kind: "location-off", title: "La ubicación del teléfono está apagada", detail: "Encendela para que Android detecte tu llegada." };
  if (native && gym.gym.enabled && !gym.backgroundGranted)
    return { kind: "permission", title: "Falta permiso de ubicación", detail: "Elegí «Permitir siempre» para registrar la llegada con el teléfono bloqueado." };
  const issue = gym.lastIssue;
  if (issue && dateKey(new Date(issue.at)) === today)
    return {
      kind: "imprecise",
      title: "Esperando llegada al gimnasio",
      detail: `A las ${clock(issue.at)} Android avisó una llegada con poca precisión. Verificá tu ubicación desde la app.`,
    };
  return {
    kind: "waiting",
    title: "Esperando llegada al gimnasio",
    detail: gym.trackingActive
      ? "Se registra sola al llegar, aunque el teléfono esté bloqueado."
      : native
        ? "Activá la detección automática o verificá tu ubicación al llegar."
        : "Verificá tu ubicación al llegar.",
  };
}
