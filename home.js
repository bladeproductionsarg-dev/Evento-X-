import { tallyMarkup } from "./tally.js";
import {
  html,
  routineForDay,
  nextRoutine,
  suggestedRoutine,
  resumePoint,
  lastSessionToday,
  improvements,
  comparableCount,
  formatKg,
  doneCount,
  sessionRecords,
} from "./model.js";
import { streakStats, attendanceReason, WEEKDAYS } from "./streak.js";
import { streakTile, flame } from "./streak-ui.js";
import { stepsState, stepsView, stepGoal } from "./steps.js";

const dayName = (date) => WEEKDAYS.find((day) => day.id === date.getDay()).name.toLowerCase();
const series = (routine) => routine.exercises.reduce((n, e) => n + e.sets, 0);

// What Inicio is about right now: a session to resume, a session just finished, a gym day or a rest day.
export function homeMode(state, now = new Date()) {
  if (state.active) return "active";
  const finished = lastSessionToday(state, now);
  if (finished && now - finished.finishedAt < 6 * 3600000) return "finished";
  const stats = streakStats(state.streak, now);
  if (stats.status === "pending" || stats.status === "recorded" || routineForDay(state, now)) return "training";
  return state.streak.schedules.length ? "rest" : "setup";
}

function activeHero(state, icon) {
  const workout = state.active;
  const point = resumePoint(workout);
  const exercise = workout.routine.exercises[point.exercise];
  const done = doneCount(workout);
  const total = workout.routine.exercises.length;
  const minutes = Math.max(1, Math.round((Date.now() - workout.startedAt) / 60000));
  return `<section class="panel workout-hero mode-active" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">Sesión en curso · ${minutes} min</span><span class="tag">${done} / ${total} hechos</span></div>
    <h2 id="today-title">${point.set >= 0 ? html(exercise.name) : "Todo hecho"}</h2>
    <p class="workout-meta">${html(workout.routine.name)} · ${done} de ${total} ejercicios</p>
    <button class="button primary wide" data-action="start">${point.set >= 0 ? `Seguir con ${html(exercise.name.toLowerCase())}` : "Terminar sesión"}${icon("arrow")}</button></section>`;
}

function finishedHero(state, icon, now) {
  const session = lastSessionToday(state, now);
  const records = sessionRecords(session, state.sessions);
  const better = improvements(session, state.sessions).filter((item) => !records.some((record) => record.exercise === item.exercise));
  const exercises = new Set(session.records.map((record) => record.ref ?? record.exercise)).size;
  // 0.7.7 (Felipe): the day is done. The gym's emblem (the fire of the current streak; the Evento X emblem
  // before the first attendance) leads the card, and it lands with its animation right after saving.
  const days = streakStats(state.streak, now).current;
  const emblem = days ? flame(days, "flame-done") : `<span class="streak-emblem flame-done" aria-hidden="true"><img class="ember" src="./assets/emblema.webp" alt=""/></span>`;
  return `<section class="panel workout-hero mode-finished day-done" data-testid="day-done" aria-labelledby="today-title"><div class="day-done-head"><div class="day-done-mark" aria-hidden="true"><i class="done-burst"></i><i class="done-ring"></i>${emblem}<span class="done-check">${icon("check")}</span></div><div><span class="eyebrow">Día completado</span><span class="tag">${icon("check")} Sesión guardada</span></div></div>
    <h2 id="today-title">${html(session.routineName ?? "Entrenamiento")}</h2>
    ${records.length ? `<ul class="session-records" aria-label="Nuevos récords">${records.map((item) => `<li><span class="record-badge"><img src="./assets/emblema.webp" alt="" aria-hidden="true"/>Nuevo récord</span> <span>${html(item.text)}</span></li>`).join("")}</ul>` : ""}
    ${better.length ? `<ul class="improvements saved-gains" aria-label="Lo que lograste hoy">${better.map((item) => `<li>${icon("up")} <span>${html(item.text)}</span></li>`).join("")}</ul>` : records.length ? "" : `<p class="saved-note">${comparableCount(session, state.sessions) ? "Sin marcas nuevas hoy: repetir lo de la última vez también es constancia." : "Primera vez con estos ejercicios: esta sesión queda como tu referencia."}</p>`}
    <p class="workout-meta">${session.duration} min · ${exercises} ${exercises === 1 ? "ejercicio" : "ejercicios"}</p>
    <a class="section-link" href="#progreso">Ver en mi historial →</a></section>`;
}

// Arrival at the gym, in one card: what just happened (the arrival and the streak), today's routine and the one
// thing to do next — start it, or resume the exact set when a session is already open.
function arrivalHero(state, icon, reason, now) {
  const stats = streakStats(state.streak, now);
  const time = reason.title.slice(-5);
  const workout = state.active;
  let today;
  let button;
  if (workout) {
    const point = resumePoint(workout);
    const exercise = workout.routine.exercises[point.exercise];
    today = `${html(workout.routine.name)} · ${workout.routine.exercises.length} ejercicios`;
    button = `<button class="button primary wide" data-action="start">${point.set >= 0 ? `Seguir con ${html(exercise.name.toLowerCase())} · ${doneCount(workout)} de ${workout.routine.exercises.length} hechos` : "Terminar la sesión"}${icon("arrow")}</button>`;
  } else {
    const routine = suggestedRoutine(state, now);
    today = `${html(routine.name)} · ${routine.exercises.length} ejercicios`;
    button = `<button class="button primary wide" data-action="start" data-routine="${html(routine.id)}">Empezar ${html(routine.name)}${icon("arrow")}</button>`;
  }
  return `<section class="panel workout-hero arrival-card" aria-labelledby="today-title" data-testid="arrival-card"><div class="arrival-top"><div class="arrival-flame" aria-hidden="true">${flame(stats.current, "flame-arrival")}</div><div class="arrival-text"><span class="eyebrow arrival ok">Racha encendida · ${html(time)}</span><strong class="arrival-streak">Día ${stats.current} de tu racha</strong></div></div>
    <h2 id="today-title">Hoy: ${today}</h2>
    ${button}</section>`;
}

function trainingHero(state, icon, reason, now) {
  const routine = suggestedRoutine(state, now);
  const assigned = routineForDay(state, now);
  const confirmed = reason.kind === "recorded";
  const setup = reason.kind === "setup" || reason.kind === "rest";
  return `<section class="panel workout-hero mode-training ${confirmed ? "confirmed" : ""}" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow arrival ${confirmed ? "ok" : ""}">${confirmed ? `Racha encendida · ${html(reason.title.slice(-5))}` : setup ? "Tu próxima rutina" : html(reason.title)}</span></div>
    <h2 id="today-title">${assigned ? `Hoy toca ${html(routine.name)}` : html(routine.name)}</h2>
    <p class="workout-meta">${icon("dumbbell")} ${routine.exercises.length} ejercicios · ${series(routine)} series${assigned ? "" : " · próxima en tu lista"}</p>
    <button class="button primary wide" data-action="start" data-routine="${html(routine.id)}">Empezar ${html(routine.name)}${icon("arrow")}</button>
    ${setup ? "" : `<p class="hero-reason tiny">${html(confirmed ? `Racha encendida · ${assigned ? `Hoy toca ${routine.name}` : routine.name}` : reason.detail)}</p>`}</section>`;
}

function restHero(state, icon, now) {
  const next = nextRoutine(state, now);
  return `<section class="panel workout-hero mode-rest" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">Hoy descansás</span><span class="tag">Racha a salvo</span></div>
    <h2 id="today-title">Próxima: ${html(next.routine.name)}</h2>
    <p class="workout-meta">${next.date ? `${next.offset === 1 ? "Mañana" : `El ${dayName(next.date)}`} · ` : ""}${next.routine.exercises.length} ejercicios · ${series(next.routine)} series</p>
    <a class="section-link" href="#rutina">Ver mis rutinas →</a>
    <button class="button text wide" data-action="start" data-routine="${html(next.routine.id)}">Entrenar igual hoy</button></section>`;
}

const STEP_RING = 2 * Math.PI * 110;

// The ring of Inicio: today's steps around, the gym streak inside as tally marks (0.7.6, Felipe: the purple
// ring of this week's gym days is replaced by the marks).
export function activityRing(state, now = new Date()) {
  const steps = stepsState();
  const view = stepsView(steps);
  const goal = stepGoal();
  const count = typeof steps.count === "number" && ["ready", "empty"].includes(steps.status) ? steps.count : null;
  const stepShare = count == null ? 0 : Math.min(1, count / goal);
  const stats = streakStats(state.streak, now);
  const configured = state.streak.schedules.length > 0;
  // A group of marks is as long as the days per week chosen for the gym (the plan in force today).
  const plan = state.streak.schedules.at(-1);
  const perWeek = plan?.weekdays?.length || stats.weekGoal || 4;
  // The steps arc is always present (hidden at 0) so new numbers can repaint it in place.
  const arc = (r, length, share, color, width, hook = "") =>
    `<circle cx="125" cy="125" r="${r}" fill="none" stroke="var(--ring-track)" stroke-width="${width}"/>${share > 0 || hook ? `<circle class="live-arc" ${hook ? `data-steps="${hook}" data-length="${length.toFixed(1)}"` : ""} cx="125" cy="125" r="${r}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-dasharray="${length.toFixed(1)}" stroke-dashoffset="${(length * (1 - share)).toFixed(1)}" transform="rotate(-90 125 125)" ${share > 0 ? "" : 'visibility="hidden"'}/>` : ""}`;
  return `<a class="activity-ring ${steps.live ? "is-live" : ""}" href="#pasos" data-steps="ring-label" data-rest="Gimnasio: ${configured ? `${stats.weekCount} de ${stats.weekGoal} esta semana` : "sin días elegidos"}." aria-label="Pasos de hoy: ${html(view.number)}${count == null ? "" : ` de ${goal.toLocaleString("es-AR")}`}. Gimnasio: ${configured ? `${stats.weekCount} de ${stats.weekGoal} esta semana` : "sin días elegidos"}." id="steps-card">
    <div class="ring-figure"><svg viewBox="0 0 250 250" aria-hidden="true"><defs><linearGradient id="ring-mint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff3d9"/><stop offset="1" stop-color="#3fcfae"/></linearGradient><linearGradient id="ring-violet" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9a2ff"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>${arc(110, STEP_RING, stepShare, "url(#ring-mint)", 18, "ring-steps")}</svg>
      <div class="ring-center">${tallyMarkup({ count: stats.current, size: perWeek, emblem: flame(stats.current, "flame-tally") })}<strong class="ring-number" data-steps="count" data-value="${count ?? ""}">${html(view.number)}</strong><span>${count == null ? html(view.short) : `de ${goal.toLocaleString("es-AR")} pasos`}</span></div></div>
    <div class="ring-legend"><span><i class="dot mint"></i>Pasos <b data-steps="share">${count == null ? "—" : `${Math.round(stepShare * 100)}%`}</b></span><span><i class="dot violet"></i>Racha <b data-testid="ring-streak">${stats.current} ${stats.current === 1 ? "día" : "días"}</b></span></div>
  </a>`;
}

function greeting(now) {
  const hour = now.getHours();
  return hour < 5 ? "Buenas noches" : hour < 13 ? "Buen día" : hour < 20 ? "Buenas tardes" : "Buenas noches";
}

export function homeHeader(now = new Date()) {
  const date = now.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  return `<div class="home-greeting"><span>${html(date.charAt(0).toUpperCase() + date.slice(1))}</span><strong>${greeting(now)}</strong></div>`;
}

export function renderHomeScreen(state, icon, { gym = {}, native = false, now = new Date(), activityPlaceholder = null } = {}) {
  const mode = homeMode(state, now);
  const reason = attendanceReason(state.streak, gym, { native, now });
  // Arrived today (and not finished yet): the arrival card replaces both the hero and the streak tile.
  const arrived = reason.kind === "recorded" && ["active", "training"].includes(mode);
  const hero = arrived ? () => arrivalHero(state, icon, reason, now) : null;
  const heroes = {
    active: () => activeHero(state, icon),
    finished: () => finishedHero(state, icon, now),
    training: () => trainingHero(state, icon, reason, now),
    rest: () => restHero(state, icon, now),
    setup: () => trainingHero(state, icon, reason, now),
  };
  const top = hero ? hero() : heroes[mode]();
  const setup = state.streak.schedules.length
    ? ""
    : `<section class="panel setup-hint"><p class="muted tiny">Elegí tus días de gimnasio y guardá su ubicación: la racha suma sola cuando llegás.</p><a href="#racha" class="button secondary wide">Configurar mi racha</a></section>`;
  // Rest day: steps first, then the next routine. Gym day or a session in course: what to do comes first.
  const ring = activityPlaceholder ?? activityRing(state, now);
  const ordered = ["active", "training"].includes(mode) ? `${top}${ring}` : `${ring}${top}`;
  return `<div class="home-stack" data-mode="${mode}">${ordered}${arrived || setup ? "" : streakTile(state.streak, reason)}${setup}</div>`;
}
