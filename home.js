import {
  html,
  routineForDay,
  nextRoutine,
  suggestedRoutine,
  resumePoint,
  lastSessionToday,
  improvements,
  formatKg,
} from "./model.js";
import { streakStats, attendanceReason, WEEKDAYS } from "./streak.js";
import { streakTile } from "./streak-ui.js";
import { stepsCard } from "./steps.js";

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
  const done = workout.sets.flat().filter((set) => set.done).length;
  const total = workout.sets.flat().length;
  const minutes = Math.max(1, Math.round((Date.now() - workout.startedAt) / 60000));
  return `<section class="panel workout-hero mode-active" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">SESIÓN EN CURSO · ${minutes} MIN</span><span class="tag">${done} / ${total} SERIES</span></div>
    <h2 id="today-title">${html(exercise.name)}</h2>
    <p class="workout-meta">${point.set >= 0 ? `Serie ${point.set + 1} de ${workout.sets[point.exercise].length}` : "Todas las series completas"} · ${html(workout.routine.name)}</p>
    <button class="button primary wide" data-action="start">${point.set >= 0 ? `Retomar serie ${point.set + 1}` : "Terminar sesión"}${icon("arrow")}</button></section>`;
}

function finishedHero(state, icon, now) {
  const session = lastSessionToday(state, now);
  const better = improvements(session, state.sessions);
  return `<section class="panel workout-hero mode-finished" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">SESIÓN TERMINADA</span><span class="tag">${icon("check")} GUARDADA</span></div>
    <h2 id="today-title">${html(session.routineName ?? "Entrenamiento")}</h2>
    <p class="workout-meta">${session.duration} min · ${session.records.length} series · ${formatKg(session.volume)} kg de volumen</p>
    ${better.length ? `<ul class="improvements" aria-label="Mejoras">${better.map((item) => `<li>${icon("up")} ${html(item.text)}</li>`).join("")}</ul>` : '<p class="muted tiny">Sin marcas nuevas hoy: repetir lo de la última vez también es constancia.</p>'}
    <a class="section-link" href="#progreso">Ver en mi historial →</a></section>`;
}

function trainingHero(state, icon, reason, now) {
  const routine = suggestedRoutine(state, now);
  const assigned = routineForDay(state, now);
  const confirmed = reason.kind === "recorded";
  const setup = reason.kind === "setup" || reason.kind === "rest";
  return `<section class="panel workout-hero mode-training ${confirmed ? "confirmed" : ""}" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow arrival ${confirmed ? "ok" : ""}">${confirmed ? `LLEGADA CONFIRMADA · ${html(reason.title.slice(-5))}` : setup ? "TU PRÓXIMA RUTINA" : html(reason.title.toUpperCase())}</span></div>
    <h2 id="today-title">${assigned ? `Hoy toca ${html(routine.name)}` : html(routine.name)}</h2>
    <p class="workout-meta">${icon("dumbbell")} ${routine.exercises.length} ejercicios · ${series(routine)} series${assigned ? "" : " · próxima en tu lista"}</p>
    <button class="button primary wide" data-action="start" data-routine="${html(routine.id)}">Empezar ${html(routine.name)}${icon("arrow")}</button>
    ${setup ? "" : `<p class="hero-reason tiny">${html(confirmed ? `Llegada confirmada · ${assigned ? `Hoy toca ${routine.name}` : routine.name}` : reason.detail)}</p>`}</section>`;
}

function restHero(state, icon, now) {
  const next = nextRoutine(state, now);
  return `<section class="panel workout-hero mode-rest" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">HOY DESCANSÁS</span><span class="tag">RACHA A SALVO</span></div>
    <h2 id="today-title">Próxima: ${html(next.routine.name)}</h2>
    <p class="workout-meta">${next.date ? `${next.offset === 1 ? "Mañana" : `El ${dayName(next.date)}`} · ` : ""}${next.routine.exercises.length} ejercicios · ${series(next.routine)} series</p>
    <a class="section-link" href="#rutina">Ver mis rutinas →</a>
    <button class="button text wide" data-action="start" data-routine="${html(next.routine.id)}">Entrenar igual hoy</button></section>`;
}

export function renderHomeScreen(state, icon, { gym = {}, native = false, now = new Date() } = {}) {
  const mode = homeMode(state, now);
  const stats = streakStats(state.streak, now);
  const reason = attendanceReason(state.streak, gym, { native, now });
  const hero = {
    active: () => activeHero(state, icon),
    finished: () => finishedHero(state, icon, now),
    training: () => trainingHero(state, icon, reason, now),
    rest: () => restHero(state, icon, now),
    setup: () => trainingHero(state, icon, reason, now),
  }[mode]();
  const steps = stepsCard({ prominent: mode === "rest" });
  const week = state.streak.schedules.length
    ? `<section><div class="section-row"><h2 class="section-heading">Tu semana</h2><a class="section-link" href="#racha">Racha →</a></div><div class="panel goal-panel"><div class="goal-caption"><span>Asistencias</span><strong>${stats.weekCount} / ${stats.weekGoal}</strong></div><div class="week-days">${stats.week.map((day) => `<span class="week-day"><span>${day.short}</span><span class="day-dot ${day.done ? "done" : ""} ${day.today ? "today" : ""}" aria-label="${day.name}${day.planned ? ", programado" : ", descanso"}${day.done ? ", asistencia confirmada" : ""}">${day.done ? icon("check") : day.planned ? "·" : ""}</span></span>`).join("")}</div></div></section>`
    : `<section class="panel setup-hint"><p class="muted tiny">Elegí tus días de gimnasio y guardá su ubicación: la racha suma sola cuando llegás.</p><a href="#racha" class="button secondary wide">Configurar mi racha</a></section>`;
  const order = mode === "rest" ? [steps, hero, streakTile(state.streak, reason)] : [hero, streakTile(state.streak, reason), steps];
  return `<section class="home-intro compact"><span class="eyebrow">${mode === "active" ? "SEGUIMOS DONDE QUEDASTE" : mode === "rest" ? "DÍA DE DESCANSO" : "TU ESPACIO DE ENTRENAMIENTO"}</span><div class="hero-x" aria-hidden="true"></div></section>
    <div class="home-stack" data-mode="${mode}">${order.join("")}</div>${week}`;
}
