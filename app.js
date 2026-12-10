import {
  html,
  STORAGE_KEY,
  newState,
  newWorkout,
  readState,
  finishWorkout,
  periodSessions,
  saveRoutine,
  routinesByWeek,
  duplicateRoutine,
  deleteRoutine,
  addCustomExercise,
  suggestedRoutine,
  routineForDay,
  resumePoint,
  lastPerformance,
  reuseLast,
  swapExercise,
  improvements,
  comparableCount,
  formatKg,
  doneCount,
  exerciseDone,
  exerciseTop,
  exerciseProposal,
  markExercise,
  unmarkExercise,
  personalBest,
  isRecord,
  lastSessionToday,
} from "./model.js";
import {
  isNative,
  readSavedState,
  writeSavedState,
  initializeAndroid,
  saveTextFile,
  openTextFile,
} from "./native.js";
import {
  backupFileName,
  createBackup,
  parseBackup,
  mergeBackup,
} from "./backup.js";
import { getGymStatus, saveGym } from "./location.js";
import { openRoutineEditor, openExercisePicker } from "./routine-editor.js";
import { libraryEntry, replacementsFor, EQUIPMENT } from "./library.js";
import {
  refreshSteps,
  loadHistory,
  setStepsVisible,
  enableLiveSteps,
  paintSteps,
  renderStepsScreen,
  onStepsChange,
  openStepsSettings,
  pinStepsWidget,
  launchRoute,
  setStepsRange,
  setStepGoal,
  syncWidgetRing,
  currentStepStreak,
} from "./steps.js";
import { stepCelebrationDue, markStepCelebrated } from "./steps-streak.js";
import { flame, renderStreak } from "./streak-ui.js";
import { thump, chime } from "./sfx.js";
import { playStreakSaved, streakSavedOpen } from "./streak-saved.js";
import { renderHomeScreen, homeHeader } from "./home.js";
import { playMoment, momentOpen, closeMoment } from "./moments.js";
import { playStreakMoment, streakMomentOpen } from "./streak-moment.js";
import { animateTally, holdTally } from "./tally.js";
import { createStreakController } from "./streak-controller.js";
import { enableTabSwipe, fingerDown } from "./swipe-tabs.js";
import { openSession, openCalendar, showExerciseHistory } from "./activity-history.js";
import { reviewPermissions, permissionsGateOpen, renderPermissionsGate, requestPermission, watchPermissions } from "./permissions.js";
import { WEEKDAYS, streakStats, attendanceReason, dateKey, clock, pendingCelebration, markCelebrated } from "./streak.js";

const paths = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"/>',
  dumbbell: '<path d="M7 8v8m10-8v8M4 6v12m16-12v12M1 9v6m22-6v6M7 12h10"/>',
  chart: '<path d="M5 20v-7m7 7V4m7 16V9"/>',
  user: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2Z"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  chevron: '<path d="m9 5 7 7-7 7"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  flame:
    '<path d="M13 3c2 5-2 6 1 9 2 0 3-2 3-4 5 5 3 13-5 13-7 0-10-7-6-12 0 3 2 4 3 3 1-2 0-5 4-9Z"/>',
  trophy:
    '<path d="M8 3h8v8a4 4 0 0 1-8 0Zm4 12v6m-4 0h8M8 5H4v4a4 4 0 0 0 4 4m8-8h4v4a4 4 0 0 1-4 4"/>',
  up: '<path d="M5 19 19 5M6 5h13v13"/>',
  play: '<path d="m9 5 10 7-10 7Z"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  replay: '<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>',
  shield:
    '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 16v5h16v-5"/>',
  spark: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',
  pulse: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
};
const icon = (name, extra = "") =>
  `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
const number = (value) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value);
const APP_VERSION = "0.9.1";
const main = document.querySelector("main");
const SEEN_KEY = "evento-x:last-seen";
let storageAvailable = true;
if (shouldPlayIntro()) void playIntro();
else document.querySelector("#splash").hidden = true;
let homeLoading = true;
const homePlaceholder = main.innerHTML;
async function loadInitialState() {
  let timeout;
  try {
    return await Promise.race([
      readSavedState(STORAGE_KEY),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error("Tiempo de lectura agotado")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}
const stateAtStartup = await loadInitialState();
let state = readState(stateAtStartup);
let period = "Mes";
let toastTimeout;
let timerEnd = state.active?.restEndsAt || null;
let timerRemaining = state.active?.restRemaining ?? 90;
let timerTotal = 90;

function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove("visible"), 3500);
}

let pendingSave = null;
const streakController = createStreakController({
  getState: () => state,
  setStreak: (value) => {
    state.streak = value;
  },
  render,
  persist,
  toast,
  route: currentRoute,
  onAttendance: () => setTimeout(celebrateAttendance, 0),
  onStatus: (status) => noteEvidence(status),
});
// Only the newest state matters: while a write is on its way, later changes collapse into one next write,
// so a slow bridge never builds a backlog of stale snapshots.
let latestSnapshot = null;
function persist() {
  if (state.active) state.active.updatedAt = Date.now();
  latestSnapshot = JSON.stringify(state);
  if (pendingSave) return pendingSave;
  // Resolves true once everything is on disk, false if the write failed.
  pendingSave = (async () => {
    try {
      while (latestSnapshot !== null) {
        const snapshot = latestSnapshot;
        latestSnapshot = null;
        await writeSavedState(STORAGE_KEY, snapshot);
      }
      return true;
    } catch {
      storageAvailable = false;
      toast("No se pudo guardar en este dispositivo. Volvé a intentarlo.");
      return false;
    } finally {
      pendingSave = null;
    }
  })();
  return pendingSave;
}

const ROUTES = ["inicio", "rutina", "racha", "progreso", "perfil", "pasos"];
function currentRoute() {
  const route = location.hash.slice(1);
  return ROUTES.includes(route) ? route : "inicio";
}

const actualNote = () =>
  '<div class="sample-note">Tu actividad en este dispositivo</div>';
const dayLabels = (days) =>
  days.length
    ? WEEKDAYS.filter((day) => days.includes(day.id)).map((day) => day.name.slice(0, 3)).join(" · ")
    : "Sin días asignados";
const exerciseCount = (session) => {
  const n = new Set(session.records.map((record) => record.ref ?? record.exercise)).size;
  return `${n} ${n === 1 ? "ejercicio" : "ejercicios"}`;
};
const seriesCount = (routine) => routine.exercises.reduce((n, e) => n + e.sets, 0);

// ---------- Mis rutinas ----------

function renderRoutines() {
  const today = routineForDay(state);
  const suggested = suggestedRoutine(state);
  return `<div class="screen-title-row"><div><span class="eyebrow">Armá tu semana</span><h1 class="page-heading">Mis rutinas</h1></div><button class="button primary" data-action="new-routine">+ Nueva</button></div>
    <div class="routine-list">${routinesByWeek(state.routines)
      .map((routine) => {
        const isToday = today?.id === routine.id;
        return `<article class="panel routine-card ${isToday ? "today" : ""}" aria-labelledby="routine-${html(routine.id)}"><div class="routine-card-top"><div><span class="eyebrow">${isToday ? "Hoy toca" : html(dayLabels(routine.days))}</span><h2 id="routine-${html(routine.id)}">${html(routine.name)}</h2><p class="workout-meta">${routine.exercises.length} ejercicios · ${seriesCount(routine)} series</p></div></div>
        <p class="routine-preview">${routine.exercises.slice(0, 4).map((e) => html(e.name)).join(" · ")}${routine.exercises.length > 4 ? " …" : ""}</p>
        <div class="routine-actions"><button class="button ${routine.id === suggested.id ? "primary" : "secondary"}" data-action="start" data-routine="${html(routine.id)}">Empezar</button><button class="button secondary" data-action="edit-routine" data-id="${html(routine.id)}" aria-label="Editar ${html(routine.name)}">Editar</button><button class="button text" data-action="duplicate-routine" data-id="${html(routine.id)}" aria-label="Duplicar ${html(routine.name)}">Duplicar</button></div></article>`;
      })
      .join("")}</div>
    <p class="field-hint">Asigná cada rutina a sus días y Evento X te propone la que toca. Podés reemplazar un ejercicio solo por hoy durante la sesión.</p>`;
}

function editRoutine(routine) {
  const gymDays = state.streak.schedules.at(-1)?.weekdays ?? [];
  openRoutineEditor({
    routine,
    gymDays,
    custom: () => state.customExercises,
    createCustom: (name, muscle) => {
      const result = addCustomExercise(state, name, muscle);
      state = result.state;
      persist();
      return result.exercise;
    },
    onSave: (draft) => {
      const result = saveRoutine(state, draft);
      state = result.state;
      persist();
      render();
      const moved = result.moved.map((item) => `${item.days.map((d) => WEEKDAYS.find((w) => w.id === d).name).join(" y ")} pasó de ${item.from}`).join(". ");
      toast(moved ? `Rutina guardada. ${moved}.` : "Rutina guardada.");
    },
    onDelete: routine
      ? (id) => {
          try {
            state = deleteRoutine(state, id);
            persist();
            render();
            toast("Rutina eliminada. Tu historial no cambia.");
          } catch (error) {
            toast(error.message);
          }
        }
      : null,
  });
}

// ---------- Entrenamiento ----------

const equipment = () =>
  `<div class="equipment-visual compact"><svg viewBox="0 0 180 82" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="24" y="8" width="10" height="39" rx="3"/><rect x="12" y="15" width="9" height="26" rx="3"/><rect x="146" y="8" width="10" height="39" rx="3"/><rect x="159" y="15" width="9" height="26" rx="3"/><path d="M34 27h112M4 27h8m156 0h8M38 49h104l9 9H29l9-9Zm0 9v18m104-18v18M30 76h16m88 0h16M53 49V28m74 21V28"/></svg></div>`;

// 0.7.2 (Felipe): one card per exercise. Mark it done with the top weight and its reps: no set-by-set logging.
// Beating the personal best shows the «Nuevo récord» emblem on the card.
let recordFlash = -1;
function viewSavedSession(session) {
  if (!session) return;
  openSession(session, state.sessions, async records => {
    const previous = { records: session.records, volume: session.volume, editedAt: session.editedAt };
    session.editedAt = Date.now();
    session.records = records;
    session.volume = records.reduce((sum, r) => sum + r.kg * r.reps, 0);
    if (!await persist()) {
      Object.assign(session, previous);
      return false;
    }
    render();
    toast("Sesión corregida.");
    return true;
  });
}

function renderWorkout() {
  if (!state.active) return renderRoutines();
  const workout = state.active;
  const routine = workout.routine;
  const exercises = routine.exercises;
  const done = doneCount(workout);
  const pending = resumePoint(workout);
  const arrival = workout.startedBy === "arrival" && !done ? arrivalStrip() : "";
  const cards = exercises
    .map((exercise, i) => {
      const top = exerciseDone(workout, i) ? exerciseTop(workout, i) : null;
      const best = personalBest(state.sessions, exercise);
      const record = isRecord(top, best);
      const entry = libraryEntry(exercise);
      const plan = `${exercise.sets} × ${exercise.reps}${exercise.replaces ? ` · <span class="swap-note">Hoy en lugar de ${html(exercise.replaces)}</span>` : ""}`;
      const bestLine = best ? `Tu récord: ${formatKg(best.kg)} kg × ${best.reps}` : "Primera vez: lo que marques hoy es tu referencia";
      if (top)
        return `<article class="lift-card is-done ${record ? "is-record" : ""} ${record && recordFlash === i ? "record-new" : ""}" data-index="${i}" data-testid="lift-${i}"><div class="lift-head"><span class="lift-check" aria-hidden="true">${icon("check")}</span><div><h3>${html(exercise.name)}</h3><small>${html(exercise.muscle)} · ${plan}</small><button class="button text" data-action="exercise-history" data-index="${i}">Últimas sesiones</button></div></div><div class="lift-result"><strong>${formatKg(top.kg ?? 0)} kg × ${top.reps}</strong>${record ? `<span class="record-badge" role="status"><img src="./assets/emblema.webp" alt="" aria-hidden="true"/>Nuevo récord</span>` : `<small class="muted">${html(bestLine)}</small>`}<button class="button text" data-action="unmark-exercise" data-index="${i}" aria-label="Corregir ${html(exercise.name)}">Corregir</button></div></article>`;
      const proposal = exerciseProposal(workout, i, state.sessions);
      return `<article class="lift-card ${i === pending.exercise ? "is-next" : ""}" data-index="${i}" data-testid="lift-${i}"><div class="lift-head"><span class="lift-check" aria-hidden="true"></span><div><h3>${html(exercise.name)}</h3><small>${html(exercise.muscle)} · ${plan}</small><button class="button text" data-action="exercise-history" data-index="${i}">Últimas sesiones</button></div>${entry?.cue ? "" : ""}</div><p class="lift-best tiny">${html(bestLine)}</p><div class="lift-inputs"><label><span>Peso máximo</span><input class="lift-input" type="number" min="0" max="1000" step="0.5" required inputmode="decimal" value="${proposal.kg ?? ""}" placeholder="kg" aria-label="Peso máximo de ${html(exercise.name)} en kilogramos" data-field="kg"/><em>kg</em></label><label><span>Repeticiones</span><input class="lift-input" type="number" min="1" max="100" step="1" required inputmode="numeric" value="${proposal.reps ?? ""}" aria-label="Repeticiones con ese peso en ${html(exercise.name)}" data-field="reps"/></label><button class="button primary lift-done" data-action="mark-exercise" data-index="${i}" aria-label="Marcar ${html(exercise.name)} como hecho">${icon("check")} Hecho</button></div><button class="button text lift-swap" data-action="swap-exercise" data-index="${i}">Reemplazar por hoy</button></article>`;
    })
    .join("");
  return `<div class="workout-bar"><a href="#inicio" class="icon-button" aria-label="Volver al inicio">${icon("back")}</a><h1>Entrenamiento</h1><span class="workout-counter" data-testid="done-count">${done} / ${exercises.length}</span></div>${arrival}<span class="eyebrow">${html(routine.name)}</span><h2 class="exercise-heading">${done === exercises.length ? "¡Todo hecho!" : `${done} de ${exercises.length} ejercicios hechos`}</h2><p class="exercise-subtitle">Marcá cada ejercicio cuando lo termines, con el peso más alto que usaste y sus repeticiones.</p><div class="exercise-steps" aria-hidden="true">${exercises.map((_, i) => `<span class="exercise-step ${exerciseDone(workout, i) ? "completed" : i === pending.exercise ? "current" : ""}"></span>`).join("")}</div>
    <section class="lift-list" aria-label="Ejercicios de hoy">${cards}</section>
    <div class="workout-actions"><button class="button ${done ? "primary" : "secondary"} wide" data-action="finish" ${done ? "" : "disabled"}>Terminar y guardar sesión${icon("check")}</button></div>
    <section class="workout-summary">${equipment()}<button class="button text wide" data-action="edit-routine" data-id="${html(workout.routineId ?? "")}">Editar la rutina para la próxima vez</button></section>`;
}
function arrivalStrip() {
  const stats = streakStats(state.streak);
  const today = state.streak.attendance.find((item) => item.date === dateKey());
  return `<div class="arrival-strip" data-testid="arrival-strip"><div class="arrival-flame" aria-hidden="true">${flame(stats.current, "flame-arrival")}</div><div><span class="eyebrow arrival ok">Racha encendida${today ? ` · ${clock(today.at)}` : ""}</span><strong>Día ${stats.current} · arrancó tu entrenamiento</strong></div></div>`;
}

function chart(values, labels, demo) {
  const maximum = Math.max(...values, 1);
  const filled = values.reduce((last, value, i) => (value > 0 ? i : last), -1);
  return `<div class="volume-chart" role="img" aria-label="${demo ? "Ejemplo de evolución del volumen" : `Volumen por tramo: ${labels.map((label, i) => `${label}, ${number(values[i])} kg`).join("; ")}`}">${values
    .map((value, i) => `<div class="chart-col"><div class="chart-track"><span class="chart-bar ${i === filled ? "current" : ""} ${value ? "" : "none"}" style="height:${Math.max(3, (value / maximum) * 100).toFixed(1)}%"></span></div><small>${label(labels[i])}</small></div>`)
    .join("")}</div>`;
}
const label = (text) => html(text);

function chartData(sessions) {
  const now = new Date();
  const values = [0, 0, 0, 0];
  const labels = [];
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === "Semana")
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  else if (period === "Mes") start.setDate(1);
  else start.setMonth(0, 1);
  if (period === "Semana") labels.push("Lun–mar", "Mié–jue", "Vie–sáb", "Dom");
  else if (period === "Mes") labels.push("1–7", "8–14", "15–21", "22–fin");
  else labels.push("Ene–mar", "Abr–jun", "Jul–sep", "Oct–dic");
  for (const session of sessions) {
    const date = new Date(session.finishedAt);
    const bucket =
      period === "Año"
        ? Math.floor(date.getMonth() / 3)
        : period === "Mes"
          ? Math.min(3, Math.floor((date.getDate() - 1) / 7))
          : Math.min(3, Math.floor(((date.getDay() + 6) % 7) / 2));
    values[bucket] += session.volume;
  }
  return { values, labels };
}

// Only real data: an empty account says so, the first session is the reference, later ones show concrete gains.
function renderProgress() {
  if (!state.sessions.length)
    return `<div class="screen-title-row"><h1 class="page-heading">Tu progreso</h1><button class="button secondary" data-action="calendar">Calendario</button></div><section class="panel empty-state progress-empty" data-testid="progress-empty">${icon("chart")}<h2>Todavía no hay sesiones guardadas.</h2><p>Tu primera sesión queda como referencia. Desde la segunda, acá vas a ver mejoras concretas, por ejemplo «2 repeticiones más con 60 kg».</p><a href="#rutina" class="button secondary">Ir a mis rutinas</a></section>${actualNote()}`;
  const sessions = periodSessions(state.sessions, period);
  const records = sessions.flatMap((session) => session.records);
  const bestByExercise = new Map();
  for (const record of records) {
    const key = record.ref ?? record.exercise;
    if (!bestByExercise.has(key) || bestByExercise.get(key).kg < record.kg) bestByExercise.set(key, record);
  }
  const best = [...bestByExercise.values()].sort((a, b) => b.kg - a.kg)[0];
  const volume = sessions.reduce((total, session) => total + session.volume, 0);
  const data = chartData(sessions);
  const sorted = [...state.sessions].sort((a, b) => b.finishedAt - a.finishedAt);
  const gains = sorted
    .slice(0, 12)
    .flatMap((session) => improvements(session, state.sessions).map((item) => ({ ...item, at: session.finishedAt })))
    .slice(0, 5);
  const firstOnly = state.sessions.length === 1 || sorted.every((session) => comparableCount(session, state.sessions) === 0);
  const gainsBlock = gains.length
    ? `<section><h2 class="section-heading">Mejoras recientes</h2><ul class="panel improvements progress-gains" data-testid="progress-gains">${gains.map((item) => `<li>${icon("up")}<span>${html(item.text)}<small>${new Date(item.at).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}</small></span></li>`).join("")}</ul></section>`
    : `<p class="panel progress-reference tiny" data-testid="progress-reference">${firstOnly ? "Tu primera sesión quedó como referencia. Cuando repitas esos ejercicios, acá aparecen las mejoras concretas." : "Sin marcas nuevas en tus últimas sesiones: repetir lo de la última vez también es constancia."}</p>`;
  return `<div class="screen-title-row"><h1 class="page-heading">Tu progreso</h1><button class="button secondary" data-action="calendar">Calendario</button></div>${gainsBlock}<div class="segmented" role="group" aria-label="Período del progreso">${["Semana", "Mes", "Año"].map((item) => `<button class="segment" data-action="period" data-period="${item}" aria-pressed="${period === item}">${item}</button>`).join("")}</div><section class="panel volume-panel" aria-label="Volumen de entrenamiento"><span class="label">Volumen del período</span><div class="big-metric"><strong>${number(volume)}</strong><span class="unit">kg</span></div><p class="metric-caption">peso × repeticiones</p>${chart(data.values, data.labels, false)}</section><div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("dumbbell")} Entrenamientos</div><strong class="stat-number">${sessions.length}</strong><span class="stat-caption">en este período</span></section><section class="panel stat"><div class="stat-label">${icon("trophy")} Ejercicios</div><strong class="stat-number">${bestByExercise.size}</strong><span class="stat-caption">con series registradas</span></section></div><section><h2 class="section-heading">Mayor carga registrada</h2>${best ? `<div class="panel record"><div class="exercise-glyph">${icon("dumbbell")}</div><div><h3>${html(best.exercise)}</h3><strong>${number(best.kg)} kg</strong><p>${best.reps} repeticiones · en este período</p></div></div>` : `<div class="panel empty-state">${icon("chart")}<h3>Sin sesiones en este período.</h3><p>Elegí otro período o completá una sesión.</p></div>`}</section><section class="history-list"><h2 class="section-heading">Sesiones recientes</h2>${
    sessions.length
      ? [...sessions]
          .sort((a, b) => b.finishedAt - a.finishedAt)
          .slice(0, 5)
          .map((session) => `<button class="history-row" data-action="session-detail" data-id="${html(session.id)}"><div>${html(session.routineName ?? "Entrenamiento")}<p>${new Date(session.finishedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })} · ${session.duration} min · ${exerciseCount(session)}</p></div><strong>${number(session.volume)} kg</strong></button>`)
          .join("")
      : '<p class="profile-note">Todavía no hay sesiones en este período.</p>'
  }</section>${actualNote()}`;
}

function renderProfile() {
  const platformRow = isNative
    ? `<div class="setting-row setting-static">${icon("check")}<div><strong>Evento X para Android</strong><p>Instalada en tu teléfono. Lista para entrenar sin conexión.</p></div></div>`
    : `<a class="setting-row" href="https://github.com/bladeproductionsarg-dev/Evento-X-/releases" target="_blank" rel="noopener noreferrer">${icon("download")}<div><strong>Descargar para Android</strong><p>Instalá Evento X desde el APK de la última versión.</p></div>${icon("chevron")}</a>`;
  return `<section class="profile-hero"><div class="profile-emblem"><span class="x-mark" aria-hidden="true"></span></div><h1>Tu espacio. Tus reglas.</h1><p>Evento X · personal</p></section><div class="settings">${isNative ? '<button class="setting-row" data-action="show-permissions">Permisos de la app</button>' : ""}<button class="setting-row" data-action="replay">${icon("spark")}<div><strong>Volver a ver la intro</strong><p>La estrella. El golpe. Tu punto de partida.</p></div>${icon("play")}</button><a class="setting-row" href="#pasos">${icon("up")}<div><strong>Pasos y widget</strong><p>Health Connect y el widget «Pasos de hoy».</p></div>${icon("chevron")}</a><div class="setting-row setting-static">${icon("shield")}<div><strong>Tu progreso se queda con vos</strong><p>${storageAvailable ? (isNative ? "Guardado en el almacenamiento de la app. Las actualizaciones lo conservan." : "Los registros se guardan en este navegador.") : "No se pueden guardar los registros en este dispositivo."}</p></div></div>${platformRow}<button class="setting-row" data-action="export">${icon("download")}<div><strong>Exportar mis datos</strong><p>Guardá una copia para cambiar de teléfono o tener un respaldo.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="import">${icon("upload")}<div><strong>Importar una copia</strong><p>Sumá tus registros desde un archivo de Evento X.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="reset">${icon("replay")}<div><strong>Reiniciar esta versión</strong><p>Borrar rutinas, sesiones y racha de este teléfono.</p></div>${icon("chevron")}</button></div><p class="profile-note">La intro respeta la opción de reducir movimiento de tu teléfono y no se repite cuando volvés de otra app entre series.</p><p class="version-label">Evento X · versión ${APP_VERSION}</p>`;
}

const tabs = [
  ["inicio", "Inicio", "home"],
  ["rutina", "Rutinas", "dumbbell"],
  ["racha", "Racha", "flame"],
  ["pasos", "Pasos", "pulse"],
  ["progreso", "Progreso", "chart"],
];
const nav = document.querySelector(".bottom-nav");
nav.innerHTML = tabs
  .map(([target, title, glyph]) => `<a class="nav-item" href="#${target}">${icon(glyph)}<span>${title}</span></a>`)
  .join("");
let previousTab = -1;
const motionAllowed = matchMedia("(prefers-reduced-motion: no-preference)");

function routineDays() {
  return [...new Set(state.routines.flatMap((routine) => routine.days))].sort(
    (a, b) => ((a + 6) % 7) - ((b + 6) % 7),
  );
}

// A new screen comes in with a short cascade and its rings draw themselves; repaints of numbers never do.
let lastRendered = "";
let enterTimer;
// A new screen: one compositor-only slide (transform + opacity on main) from the side it comes from, and the
// progress bars and rings fill in. No staggered cascade and no forced layout: it was what made tabs stutter.
let swipeStep = 0;
function enterScreen(direction = 0) {
  main.style.opacity = "";
  if (!motionAllowed.matches) return;
  main.getAnimations().forEach((animation) => animation.cancel());
  const from = swipeStep ? swipeStep * Math.min(window.innerWidth * 0.3, 140) : direction * 24;
  main.animate(
    [
      { opacity: swipeStep ? 0.2 : 0.55, transform: `translate3d(${from}px, 0, 0)` },
      { opacity: 1, transform: "translate3d(0, 0, 0)" },
    ],
    { duration: swipeStep ? 220 : 180, easing: "cubic-bezier(.2, .8, .2, 1)" },
  );
  swipeStep = 0;
  main.classList.add("screen-enter");
  clearTimeout(enterTimer);
  enterTimer = setTimeout(() => main.classList.remove("screen-enter"), 900);
  for (const circle of main.querySelectorAll("circle[stroke-dasharray][stroke-dashoffset]")) {
    const full = Number(circle.getAttribute("stroke-dasharray"));
    const to = Number(circle.getAttribute("stroke-dashoffset"));
    if (!Number.isFinite(full) || !Number.isFinite(to) || to >= full) continue;
    circle.animate([{ strokeDashoffset: full }, { strokeDashoffset: to }], { duration: 900, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", delay: 120, fill: "backwards" });
  }
}
function render({ focus = false } = {}) {
  // Android: until every permission the automatic recording needs is granted, the app is only that screen.
  const gate = permissionsGateOpen();
  document.body.classList.toggle("gate-open", gate);
  if (gate) {
    main.innerHTML = renderPermissionsGate();
    lastRendered = "permisos";
    document.querySelector("#header-lead").innerHTML = homeHeader();
    document.querySelector(".app-header").dataset.route = "permisos";
    document.title = "Evento X — Permisos";
    return;
  }
  const route = currentRoute();
  const gym = streakController.status;
  const screens = {
    inicio: () => renderHomeScreen(state, icon, { gym, native: isNative, activityPlaceholder: homeLoading ? homePlaceholder : null }),
    rutina: renderWorkout,
    progreso: renderProgress,
    perfil: renderProfile,
    pasos: renderStepsScreen,
    racha: () =>
      renderStreak(state.streak, gym, streakController.draft, attendanceReason(state.streak, gym, { native: isNative }), {
        native: isNative,
        routineDays: routineDays(),
        evidence: state.evidence,
      }),
  };
  main.innerHTML = screens[route]();
  const week = streakStats(state.streak);
  syncWidgetRing(state.streak.schedules.length ? { gymCount: week.weekCount, gymGoal: week.weekGoal } : {});
  if (route !== lastRendered) {
    const from = tabs.findIndex(([target]) => target === lastRendered);
    const to = tabs.findIndex(([target]) => target === route);
    enterScreen(from >= 0 && to >= 0 ? Math.sign(to - from) : 0);
  } else main.style.opacity = "";
  lightArrival();
  playTally();
  // The summary of a session saved a moment ago enters with its gains (also on the re-render of the hash change).
  // Counted from the first Inicio drawn after the save (on a slow phone that can come late), not from the save.
  if (route === "inicio" && dayDonePending && main.querySelector(".mode-finished")) {
    dayDonePending = false;
    justSaved = Date.now();
    // «Día completado»: the emblem lands with a deep hit and a chime, once per save (not on a re-render).
    window.__eventoX = { ...(window.__eventoX ?? {}), dayDone: justSaved };
    thump(0.12);
    chime(0.42);
  }
  if (route === "inicio" && Date.now() - justSaved < 1500) main.querySelector(".mode-finished")?.classList.add("just-saved");

  lastRendered = route;
  document.querySelector("#header-lead").innerHTML =
    route === "inicio"
      ? homeHeader()
      : '<a class="brand" href="#inicio" aria-label="Evento X, inicio"><span class="x-mark" aria-hidden="true"></span>Evento X</a>';
  document.querySelector(".app-header").dataset.route = route;
  const tab = tabs.findIndex(([target]) => target === route);
  if (tab !== previousTab) {
    nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
    if (tab >= 0) nav.children[tab].setAttribute("aria-current", "page");
    nav.style.setProperty("--tab", tab);
    previousTab = tab;
  }
  document.title = `Evento X — ${{ inicio: "Inicio", rutina: state.active ? "Entrenamiento" : "Mis rutinas", racha: "Tu racha", progreso: "Tu progreso", perfil: "Tu espacio", pasos: "Pasos" }[route]}`;
  updateTimer();
  if (focus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function storeInputs() {
  if (!state.active) return;
  for (const input of main.querySelectorAll(".set-input")) {
    if (input.value !== "" && input.checkValidity())
      state.active.sets[state.active.exercise][Number(input.dataset.set)][input.dataset.field] = Number(input.value);
  }
  persist();
}

function startRest() {
  timerRemaining = 90;
  timerTotal = 90;
  timerEnd = Date.now() + 90000;
  if (state.active) {
    state.active.restEndsAt = timerEnd;
    state.active.restRemaining = 90;
    persist();
  }
  updateTimer();
}

function updateTimer() {
  const label = document.querySelector("#timer-time");
  const control = document.querySelector("#timer-control");
  let remaining = timerEnd
    ? Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000))
    : timerRemaining;
  if (timerEnd && remaining === 0) {
    timerEnd = null;
    timerRemaining = 0;
    if (state.active) {
      state.active.restEndsAt = null;
      state.active.restRemaining = 0;
      persist();
    }
    toast("Descanso completo. Seguimos a tu ritmo.");
  }
  const arc = document.querySelector("#timer-arc");
  if (arc) arc.style.strokeDashoffset = String(263.9 * (1 - Math.min(1, remaining / Math.max(90, timerTotal, remaining))));
  if (label)
    label.textContent = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;
  if (control) {
    control.innerHTML = icon(
      timerEnd ? "pause" : remaining === 0 ? "replay" : "play",
    );
    control.setAttribute(
      "aria-label",
      timerEnd
        ? "Pausar descanso"
        : remaining === 0
          ? "Reiniciar descanso"
          : "Iniciar descanso",
    );
  }
}


function startWorkout(routineId) {
  if (!state.active) {
    const routine = state.routines.find((item) => item.id === routineId) ?? suggestedRoutine(state);
    state.active = newWorkout(Date.now(), routine, state.sessions);
    timerEnd = null;
    timerRemaining = 90;
  }
  // Always land on the first pending set.
  const point = resumePoint(state.active);
  state.active.exercise = point.exercise;
  persist();
  if (currentRoute() !== "rutina") location.hash = "rutina";
  else render({ focus: true });
}

// The session is saved first; only a confirmed save gets its animation and its real summary. If the write fails,
// nothing is lost: the session stays open and a copy waits in this WebView until a retry works.
const RECOVERY_KEY = "evento-x:sesion-sin-guardar";
let justSaved = 0;
let dayDonePending = false;
async function completeSession(trigger = null) {
  storeInputs();
  const session = finishWorkout(state.active);
  if (!session) {
    toast("Completá al menos una serie para guardar la sesión.");
    return;
  }
  const active = state.active;
  state.sessions.push(session);
  state.ui.lastSession = session.id;
  state.active = null;
  const saved = await persist();
  if (!saved) {
    state.sessions = state.sessions.filter((item) => item.id !== session.id);
    state.active = active;
    try {
      localStorage.setItem(RECOVERY_KEY, JSON.stringify(session));
    } catch {}
    render();
    saveFailed(session);
    return;
  }
  try {
    localStorage.removeItem(RECOVERY_KEY);
  } catch {}
  timerEnd = null;
  timerRemaining = 90;
  // A short confirmation on the button itself, then the summary right away: what you achieved leads Inicio.
  const button = trigger?.isConnected ? trigger : main.querySelector('[data-action="finish"]');
  if (button) {
    button.classList.add("is-saved");
    button.innerHTML = `${icon("check")} Sesión guardada`;
    await new Promise((resolve) => setTimeout(resolve, motionAllowed.matches ? 650 : 250));
  }
  dayDonePending = true;
  location.hash = "inicio";
  if (currentRoute() === "inicio") render();
}

function saveFailed(session) {
  document.querySelector("#save-failed-dialog")?.remove();
  const dialog = document.createElement("dialog");
  dialog.id = "save-failed-dialog";
  dialog.setAttribute("aria-label", "No se pudo guardar la sesión");
  dialog.innerHTML = `<h2>No se pudo guardar la sesión</h2><p>Tus ${exerciseCount(session)} siguen acá, en la sesión abierta. Podés reintentar ahora o seguir entrenando y guardar después.</p><div class="dialog-actions"><button class="button secondary" data-retry="later">Seguir con la sesión</button><button class="button primary" data-retry="now">Reintentar guardado</button></div>`;
  dialog.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-retry]")?.dataset.retry;
    if (!choice) return;
    dialog.close();
    dialog.remove();
    if (choice === "now") void completeSession();
  });
  document.body.append(dialog);
  dialog.showModal();
}

// A session saved only in the recovery copy (the app closed before a retry worked) is offered back once.
function recoverSession() {
  let session;
  try {
    session = JSON.parse(localStorage.getItem(RECOVERY_KEY) || "null");
  } catch {}
  if (!session?.id || !Array.isArray(session.records)) return;
  if (state.sessions.some((item) => item.id === session.id)) {
    localStorage.removeItem(RECOVERY_KEY);
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "Hay una sesión sin guardar");
  dialog.innerHTML = `<h2>Hay una sesión sin guardar</h2><p>${html(session.routineName ?? "Entrenamiento")} · ${exerciseCount(session)} del ${new Date(session.finishedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}.</p><div class="dialog-actions"><button class="button secondary" data-recover="no">Descartar</button><button class="button primary" data-recover="yes">Recuperar</button></div>`;
  dialog.addEventListener("click", async (event) => {
    const choice = event.target.closest("[data-recover]")?.dataset.recover;
    if (!choice) return;
    dialog.close();
    dialog.remove();
    if (choice === "yes") {
      state.sessions.push(session);
      if (state.active?.startedAt === session.startedAt) state.active = null;
      if (!(await persist())) return toast("Todavía no se puede guardar. La copia sigue disponible.");
      render();
      toast("Sesión recuperada.");
    }
    try {
      localStorage.removeItem(RECOVERY_KEY);
    } catch {}
  });
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- Intro y celebración ----------

// Android's own launch screen is only the dark background (no icon): the intro is the single presentation.
async function playIntro() {
  const splash = document.querySelector("#splash");
  window.__eventoX = { ...(window.__eventoX ?? {}), intro: Date.now() }; // read by the emulator checks
  const shown = playMoment("intro");
  // The static emblem of index.html covers the first frames until the moment is on screen.
  requestAnimationFrame(() => (splash.hidden = true));
  await shown;
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {}
}
// 0.7.6 (Felipe): the intro plays every time the app opens (a cold start: closed and opened again). Coming back
// from another app without closing it (the app was only in the background) does not replay it.
// The browser tests set evento-x:no-intro to look at the other screens without waiting for it.
function shouldPlayIntro() {
  try {
    if (localStorage.getItem("evento-x:no-intro") === "1") return false;
  } catch {}
  return true;
}

// One moment per new attendance (also one recorded with the screen locked: it shows when Evento X opens).
// It is marked as shown before it plays, so reopening the app, or a second check, never repeats it.
// An attendance noticed while the app is in the background waits: it is neither shown nor marked until the
// screen shows Evento X again (the moment would otherwise play, unseen, behind the lock screen).
let celebrating = Promise.resolve();
let igniteArrival = false;
// 0.7.6: the tally marks of Inicio. A new mark is drawn when Inicio is actually seen: while the intro or a
// «Día N» is on screen (or the app is in the background) it waits, then Inicio is drawn again and it plays.
let tallyWaiting = false;
function playTally() {
  if (currentRoute() !== "inicio") return;
  const covered = () => momentOpen() || streakMomentOpen() || streakSavedOpen() || document.hidden || !appActive || !document.querySelector("#splash")?.hidden;
  const stats = () => streakStats(state.streak);
  if (covered()) {
    // Inicio is ready under the intro (or a moment): the new marks wait undrawn and play on this same
    // drawing as soon as it is in view. No second render at the end of the intro.
    holdTally(main, { count: stats().current, best: stats().best });
    if (tallyWaiting) return;
    tallyWaiting = true;
    const retry = () => {
      if (currentRoute() !== "inicio") return void (tallyWaiting = false);
      if (covered()) return void setTimeout(retry, 150);
      tallyWaiting = false;
      animateTally(main, { count: stats().current, best: stats().best, delay: 500 });
    };
    setTimeout(retry, 150);
    return;
  }
  animateTally(main, { count: stats().current, best: stats().best });
}
// After a render of Inicio: the fire of a new arrival lights up in its card, once.
function lightArrival() {
  if (!igniteArrival || !["inicio", "rutina"].includes(currentRoute())) return;
  const card = main.querySelector(".arrival-card, .arrival-strip");
  if (!card) return;
  igniteArrival = false;
  card.classList.add("ignite");
}
// 0.7.2 (Felipe): arriving at the gym starts today's workout by itself — once a day, only when today has a
// routine, nothing is open and today's session is not already saved. It starts at the arrival time.
function autoStart(event) {
  if (event.date !== dateKey() || state.active || lastSessionToday(state)) return false;
  if (state.ui.autoStarted === event.date) return false;
  const routine = routineForDay(state);
  if (!routine) return false;
  const arrived = state.streak.attendance.find((item) => item.date === event.date)?.at;
  state.active = newWorkout(Math.min(Date.now(), arrived ?? Date.now()), routine, state.sessions);
  state.active.startedBy = "arrival";
  state.ui = { ...state.ui, autoStarted: event.date };
  timerEnd = null;
  timerRemaining = 90;
  return true;
}
let appActive = true;
function celebrateAttendance() {
  celebrating = celebrating.then(async () => {
    if (!appActive || document.hidden) return;
    const event = pendingCelebration(state.streak, state.ui);
    if (!event) return;
    state.ui = markCelebrated(state.ui, event);
    const started = autoStart(event);
    await persist();
    // 0.7.4 (Felipe): the streak simply lights up. «Día N» with its fire plays over the app (Rutina when the
    // workout started by itself, otherwise wherever the user is) and the fire ignites in its card.
    igniteArrival = true;
    if (started) {
      if (currentRoute() === "rutina") render();
      else location.hash = "rutina";
    } else if (currentRoute() === "inicio") render();
    if (!event.show) return;
    while (momentOpen()) await new Promise((resolve) => setTimeout(resolve, 200));
    await new Promise((resolve) => setTimeout(resolve, 350));
    window.__eventoX = { ...(window.__eventoX ?? {}), streakMoment: { count: event.count, level: event.level.id, at: Date.now() } }; // read by the emulator checks
    await playStreakMoment({ count: event.count, level: event.level.id });
  });
  celebrating = celebrating.then(showStreakSaved).catch(() => {});
  return celebrating;
}

// 0.7.8: a missed gym day that a saved streak covered is shown once, when Evento X is next on screen
// («But it refused.»). Saves already in the history when this version first opens are not replayed.
async function showStreakSaved() {
  if (!appActive || document.hidden) return;
  const stats = streakStats(state.streak);
  const recent = dateKey(new Date(Date.now() - 3 * 86400000));
  if (state.ui.savedShown == null) {
    state.ui.savedShown = stats.saved.filter((date) => date < recent);
    await persist();
  }
  const fresh = stats.saved.filter((date) => date >= recent && !state.ui.savedShown.includes(date));
  if (!fresh.length) return;
  state.ui.savedShown = [...state.ui.savedShown, ...fresh].slice(-20);
  await persist();
  while (momentOpen() || streakMomentOpen()) await new Promise((resolve) => setTimeout(resolve, 200));
  await new Promise((resolve) => setTimeout(resolve, 350));
  if (currentRoute() === "inicio" || currentRoute() === "racha") render();
  await playStreakSaved({ count: stats.current });
}

// Evidence for «¿por qué cambió mi racha?»: what was wrong on a day, noted on that same day.
function noteEvidence(status = streakController.status) {
  const notes = [];
  const today = dateKey();
  const stats = streakStats(state.streak);
  if (stats.status === "pending" && status.gym) {
    if (isNative && status.preciseGranted === false) notes.push({ date: today, reason: "permission", at: Date.now() });
    else if (isNative && status.gym.enabled && status.backgroundGranted === false) notes.push({ date: today, reason: "background", at: Date.now() });
    if (isNative && status.locationEnabled === false) notes.push({ date: today, reason: "location-off", at: Date.now() });
  }
  for (const issue of [...(status.issues ?? []), ...(status.lastIssue ? [status.lastIssue] : [])])
    if (Number.isFinite(issue?.at) && ["accuracy", "unavailable"].includes(issue.reason)) notes.push({ date: dateKey(new Date(issue.at)), reason: issue.reason, at: issue.at });
  const fresh = notes.filter((note) => !state.evidence.some((item) => item.date === note.date && item.reason === note.reason));
  if (!fresh.length) return;
  state.evidence = [...state.evidence, ...fresh].slice(-120);
  void persist();
}

// ---------- Acciones ----------

main.addEventListener("change", (event) => {
  if (event.target.matches('[data-action-change="steps-goal"]')) {
    setStepGoal(Number(event.target.value));
    render();
    toast("Meta de pasos guardada.");
  }
});
main.addEventListener("input", (event) => {
  if (event.target.matches(".set-input") && event.target.checkValidity()) storeInputs();
});
main.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === "show-permissions" || action === "close-permissions") {
    reviewPermissions(action === "show-permissions");
    render({ focus: true });
    return;
  }
  if (action === "calendar") return openCalendar(state, viewSavedSession);
  if (action === "session-detail") return viewSavedSession(state.sessions.find(s => s.id === button.dataset.id));
  if (action === "exercise-history") return showExerciseHistory(state.sessions, state.active.routine.exercises[Number(button.dataset.index)]);
  if (action === "grant-permission") {
    button.disabled = true;
    try {
      await requestPermission(button.dataset.kind);
    } catch (error) {
      toast(error.message || "No se pudo pedir el permiso.");
    } finally {
      if (button.isConnected) button.disabled = false;
    }
    return;
  }
  if (streakController.handles(action)) {
    await streakController.handle(action, button);
    return;
  }
  if (action === "new-routine") return editRoutine(null);
  if (action === "edit-routine") {
    const routine = state.routines.find((item) => item.id === button.dataset.id);
    if (routine) editRoutine(routine);
    else toast("Esa rutina ya no existe.");
    return;
  }
  if (action === "duplicate-routine") {
    state = duplicateRoutine(state, button.dataset.id);
    persist();
    render();
    toast("Rutina duplicada. Asignale días cuando quieras.");
    return;
  }
  if (action === "steps-connect") {
    const result = await refreshSteps({ connect: true });
    if (result.denied) toast("Sin el permiso no podemos leer tus pasos. Podés habilitarlo desde Health Connect.");
    return;
  }
  if (action === "replay-flame") {
    const stats = streakStats(state.streak);
    if (!stats.current || momentOpen()) return;
    if (streakMomentOpen()) return;
    await playStreakMoment({ count: stats.current, level: stats.level.id, replay: true });
    return;
  }
  if (action === "replay-saved") {
    const stats = streakStats(state.streak);
    if (!stats.saved.length || momentOpen() || streakMomentOpen() || streakSavedOpen()) return;
    await playStreakSaved({ count: stats.current });
    return;
  }
  if (action === "replay-step-star") {
    const streak = currentStepStreak();
    if (!streak.current || streakMomentOpen()) return;
    await playStreakMoment({ count: streak.current, level: streak.level, kind: "steps", replay: true });
    return;
  }
  if (action === "steps-refresh") {
    await refreshSteps();
    if (await loadHistory({ force: true })) redrawKeepingPlace();
    toast("Pasos actualizados.");
    return;
  }
  if (action === "steps-live") {
    const result = await enableLiveSteps();
    toast(result.live ? "Conteo en vivo activado: caminá y mirá cómo avanza." : "Sin el permiso, seguimos con Health Connect.");
    return;
  }
  if (action === "steps-settings") return openStepsSettings();
  if (action === "steps-range") {
    setStepsRange(button.dataset.range);
    if (button.dataset.range !== "Día") void loadHistory().then((loaded) => loaded && redrawKeepingPlace());
    render();
    main.querySelector(`[data-range="${button.dataset.range}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (action === "steps-pin") {
    const requested = await pinStepsWidget();
    toast(requested ? "Confirmá «Agregar» para sumar el widget a tu pantalla principal." : "Agregalo desde Widgets en la pantalla principal.");
    return;
  }
  if (action === "start") return startWorkout(button.dataset.routine);
  if (action === "timer-adjust" && state.active) {
    const delta = Number(button.dataset.delta) * 1000;
    if (timerEnd) {
      timerEnd = Math.max(Date.now() + 1000, timerEnd + delta);
      timerTotal = Math.max(timerTotal, Math.ceil((timerEnd - Date.now()) / 1000));
    } else {
      timerRemaining = Math.max(15, Math.min(600, (timerRemaining || 90) + delta / 1000));
      timerTotal = Math.max(90, timerRemaining);
    }
    state.active.restEndsAt = timerEnd;
    state.active.restRemaining = timerRemaining;
    persist();
    updateTimer();
    return;
  }
  if (!state.active && ["mark-exercise", "unmark-exercise", "finish", "timer", "reuse-last", "swap-exercise"].includes(action)) return;
  if (action === "reuse-last") {
    const exercise = state.active.routine.exercises[state.active.exercise];
    state.active = reuseLast(state.active, state.active.exercise, lastPerformance(state.sessions, exercise));
    persist();
    render();
    toast("Cargamos los valores de la última vez.");
  } else if (action === "swap-exercise") {
    const index = Number(button.dataset.index ?? state.active.exercise);
    const exercise = state.active.routine.exercises[index];
    openExercisePicker({
      custom: () => state.customExercises,
      createCustom: (name, muscle) => {
        const result = addCustomExercise(state, name, muscle);
        state = result.state;
        persist();
        return result.exercise;
      },
      single: true,
      title: `Reemplazar por hoy: ${exercise.name}`,
      note: `Primero, movimientos para ${exercise.muscle.toLowerCase()} con otro equipo${libraryEntry(exercise)?.equipment ? ` (no ${EQUIPMENT[libraryEntry(exercise).equipment].toLowerCase()})` : ""}. Tu rutina guardada no cambia.`,
      suggest: replacementsFor(exercise.replaces ? { name: exercise.replaces, muscle: exercise.muscle } : exercise, state.customExercises),
      exclude: state.active.routine.exercises.map((item) => item.name),
      onPick: ([replacement]) => {
        try {
          state.active = swapExercise(state.active, index, replacement, state.sessions);
          persist();
          render();
          toast(`Hoy hacés ${replacement.name}. Tu rutina no cambia.`);
        } catch (error) {
          toast(error.message);
        }
      },
    });
  } else if (action === "mark-exercise") {
    const index = Number(button.dataset.index);
    const card = button.closest(".lift-card");
    const inputs = [...card.querySelectorAll(".lift-input")];
    for (const input of inputs) if (!input.reportValidity()) return;
    const value = (field) => Number(card.querySelector(`[data-field="${field}"]`).value);
    try {
      state.active = markExercise(state.active, index, value("kg"), value("reps"));
    } catch (error) {
      toast(error.message);
      return;
    }
    const exercise = state.active.routine.exercises[index];
    const record = isRecord(exerciseTop(state.active, index), personalBest(state.sessions, exercise));
    state.active.exercise = resumePoint(state.active).exercise;
    persist();
    recordFlash = record ? index : -1;
    const scroll = window.scrollY;
    render();
    window.scrollTo(0, scroll);
    recordFlash = -1;
    main.querySelector(`.lift-card[data-index="${index}"]`)?.scrollIntoView?.({ block: "nearest", behavior: motionAllowed.matches ? "smooth" : "auto" });
    toast(record ? `¡Nuevo récord en ${exercise.name}!` : `${exercise.name} hecho.`);
  } else if (action === "unmark-exercise") {
    const index = Number(button.dataset.index);
    state.active = unmarkExercise(state.active, index);
    persist();
    const scroll = window.scrollY;
    render();
    window.scrollTo(0, scroll);
    main.querySelector(`.lift-card[data-index="${index}"] .lift-input`)?.focus({ preventScroll: true });
  } else if (action === "finish") completeSession(button);
  else if (action === "timer") {
    if (timerEnd) {
      timerRemaining = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
      timerEnd = null;
    } else {
      if (timerRemaining === 0) timerRemaining = 90;
      timerEnd = Date.now() + timerRemaining * 1000;
    }
    state.active.restEndsAt = timerEnd;
    state.active.restRemaining = timerRemaining;
    persist();
    updateTimer();
  } else if (action === "period") {
    period = button.dataset.period;
    render();
    main.querySelector(`[data-period="${period}"]`)?.focus({ preventScroll: true });
  } else if (action === "replay") {
    // Replayed from Perfil, the zoom at the end lands in Inicio, like opening the app.
    location.hash = "#inicio";
    void playIntro();
  }
  else if (action === "reset") document.querySelector("#reset-dialog").showModal();
  else if (action === "export") await exportData();
  else if (action === "import") await chooseBackup();
});

let pendingImport = null;
async function exportData() {
  try {
    await persist();
    const { gym } = await getGymStatus().catch(() => ({ gym: null }));
    const saved = await saveTextFile(
      backupFileName(),
      createBackup(state, gym, APP_VERSION),
    );
    if (saved) toast("Copia guardada. Llevala con vos.");
  } catch (error) {
    toast(error.message || "No se pudo guardar la copia.");
  }
}
async function chooseBackup() {
  try {
    const text = await openTextFile();
    if (text === null) return;
    pendingImport = parseBackup(text);
  } catch (error) {
    toast(error.message || "No se pudo leer el archivo.");
    return;
  }
  const when = Date.parse(pendingImport.exportedAt);
  document.querySelector("#import-summary").textContent =
    `Copia ${Number.isFinite(when) ? `del ${new Date(when).toLocaleDateString("es-AR")} ` : ""}con ${pendingImport.state.sessions.length} ${pendingImport.state.sessions.length === 1 ? "sesión" : "sesiones"} y ${pendingImport.state.streak.attendance.length} ${pendingImport.state.streak.attendance.length === 1 ? "asistencia" : "asistencias"}.`;
  document.querySelector("#import-dialog").showModal();
}
document.querySelector("#cancel-import").addEventListener("click", () => {
  pendingImport = null;
  document.querySelector("#import-dialog").close();
});
document.querySelector("#confirm-import").addEventListener("click", async () => {
  if (!pendingImport) return;
  const backup = pendingImport;
  pendingImport = null;
  state = mergeBackup(state, backup.state);
  // Imported attendances are history, not new arrivals: no celebration for them.
  state.ui = markCelebrated(state.ui, { date: state.streak.attendance.at(-1)?.date ?? "", kind: "arrival" });
  timerEnd = state.active?.restEndsAt || null;
  timerRemaining = state.active?.restRemaining ?? 90;
  await persist();
  let gymRestored = true;
  if (backup.gym) {
    try {
      const { gym } = await getGymStatus();
      if (!gym) await saveGym({ ...backup.gym });
    } catch {
      gymRestored = false;
    }
  }
  await streakController.refresh();
  document.querySelector("#import-dialog").close();
  render();
  toast(
    gymRestored
      ? "Copia importada. Tus registros ya están acá."
      : "Copia importada. Volvé a guardar la ubicación del gimnasio en Racha.",
  );
});
document
  .querySelector("#cancel-reset")
  .addEventListener("click", () =>
    document.querySelector("#reset-dialog").close(),
  );
document.querySelector("#confirm-reset").addEventListener("click", async () => {
  try {
    await streakController.reset();
  } catch (error) {
    toast(error.message);
    return;
  }
  state = newState();
  timerEnd = null;
  timerRemaining = 90;
  persist();
  document.querySelector("#reset-dialog").close();
  render();
  toast("Listo: este teléfono volvió a empezar.");
});


window.addEventListener("hashchange", () => render({ focus: true }));
document.querySelector("#profile-link").innerHTML = icon("user");

function goTo(route) {
  const target = route === "pasos-permiso" ? "pasos" : route;
  if (!ROUTES.includes(target)) return;
  if (currentRoute() === target) render({ focus: true });
  else location.hash = target;
  if (route === "pasos-permiso")
    requestAnimationFrame(() => main.querySelector("#steps-permission, [data-action='steps-connect']")?.scrollIntoView({ block: "center" }));
}

// Coming back mid-session lands on the exact exercise and set, without replaying the intro.
const resumeSession = state.active && Date.now() - state.active.updatedAt < 4 * 3600000;
if (resumeSession) {
  state.active.exercise = resumePoint(state.active).exercise;
  if (!location.hash || location.hash === "#inicio") location.replace("#rutina");
}
render();

recoverSession();
markSeen();
setInterval(markSeen, 60000);
setInterval(updateTimer, 250);
if (!storageAvailable) toast("Este navegador no permite guardar tus registros.");
if (!isNative && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});

document.body.classList.toggle("native", isNative);
initializeAndroid({
  onBack: async () => {
    if (momentOpen()) {
      closeMoment();
      return true;
    }
    const dialog = document.querySelector("dialog[open]");
    if (dialog) {
      dialog.close();
      return true;
    }
    if (currentRoute() !== "inicio") {
      location.replace("#inicio");
      return true;
    }
    await persist();
    return false;
  },
  onPause: () => {
    appActive = false;
    markSeen();
    void setStepsVisible(false);
    void persist();
  },
  onResume: () => {
    appActive = true;
    setTimeout(celebrateAttendance, 400);
    markSeen();
    updateTimer();
    void refreshSteps().then(syncStepsVisibility);
    void streakController.refresh({ auto: true });
  },
}).catch(() => toast("No se pudieron inicializar los controles de Android."));
// Steps: new numbers repaint in place (no re-render: scroll, focus and the chosen tab stay put); only a change of
// what has to be shown (permission, live on/off, …) redraws the screen.
let redrawWaiting = false;
function redrawKeepingPlace() {
  if (!["inicio", "pasos"].includes(currentRoute())) return;
  if (fingerDown()) {
    if (!redrawWaiting) {
      redrawWaiting = true;
      const retry = () => {
        if (fingerDown()) return setTimeout(retry, 150);
        redrawWaiting = false;
        redrawKeepingPlace();
      };
      setTimeout(retry, 150);
    }
    return;
  }
  const focused = document.activeElement;
  if (main.contains(focused) && focused.matches("input, select, textarea")) return;
  const key = focused?.dataset?.action ? `[data-action="${focused.dataset.action}"]${focused.dataset.range ? `[data-range="${focused.dataset.range}"]` : ""}` : null;
  const scroll = window.scrollY;
  render();
  window.scrollTo(0, scroll);
  if (key) main.querySelector(key)?.focus({ preventScroll: true });
}
// 0.7.5: the day the step goal is reached, «Día N» of the steps streak plays with its star, once.
let stepCelebrating = false;
async function celebrateSteps() {
  if (stepCelebrating || document.hidden || permissionsGateOpen()) return;
  const streak = currentStepStreak();
  const today = dateKey();
  if (!stepCelebrationDue(streak, today)) return;
  stepCelebrating = true;
  markStepCelebrated(today);
  try {
    if (currentRoute() === "pasos") redrawKeepingPlace();
    while (momentOpen() || streakMomentOpen()) await new Promise((resolve) => setTimeout(resolve, 300));
    window.__eventoX = { ...(window.__eventoX ?? {}), stepMoment: { count: streak.current, level: streak.level, at: Date.now() } }; // read by the emulator checks
    await playStreakMoment({ count: streak.current, level: streak.level, kind: "steps" });
  } finally {
    stepCelebrating = false;
  }
}
onStepsChange((_, kind) => {
  void celebrateSteps();
  if (!["inicio", "pasos"].includes(currentRoute())) return;
  if (kind === "paint") paintSteps(main);
  else redrawKeepingPlace();
});
// The live count runs only while Inicio or Pasos are on screen and the app is in front.
let stepsDay = dateKey();
function syncStepsVisibility() {
  const visible = !document.hidden && ["inicio", "pasos"].includes(currentRoute());
  void setStepsVisible(visible);
  if (visible && currentRoute() === "pasos") void loadHistory().then((loaded) => loaded && redrawKeepingPlace());
}
window.addEventListener("hashchange", syncStepsVisibility);
// An emblem image that is missing (an APK built without the videos) falls back to the logo.
document.addEventListener("error", (event) => {
  const img = event.target;
  if (img instanceof HTMLImageElement && img.dataset.fallback && !img.src.endsWith(img.dataset.fallback.slice(1))) img.src = img.dataset.fallback;
}, true);
document.addEventListener("visibilitychange", syncStepsVisibility);
document.addEventListener("visibilitychange", () => !document.hidden && setTimeout(celebrateAttendance, 400));
launchRoute(goTo)
  .then((route) => route && goTo(route))
  .catch(() => {});
const initialGym = streakController.init();
// Swipe left or right to go to the next or previous section (not over the permissions screen or a dialog).
enableTabSwipe({
  main,
  surface: document.querySelector(".app-shell"),
  routes: tabs.map(([route]) => route),
  current: currentRoute,
  motion: () => motionAllowed.matches,
  blocked: () => permissionsGateOpen() || momentOpen() || streakSavedOpen() || Boolean(document.querySelector("dialog[open]")),
  go: (route, step) => {
    swipeStep = step;
    location.hash = route;
  },
});
// A permission granted or taken away (also in Android's settings) opens or closes the permissions screen.
void watchPermissions((_, wasOpen) => {
  if (wasOpen !== permissionsGateOpen() || permissionsGateOpen()) render({ focus: wasOpen !== permissionsGateOpen() });
  if (wasOpen && !permissionsGateOpen()) {
    void refreshSteps().then(syncStepsVisibility);
    void streakController.refresh({ auto: true, force: true });
  }
}).catch(() => {});
// Keep the gym and steps bridges off the navigation path. A slow GPS fix can
// update the visible card later, after the saved activity has been displayed.
function revealHomeActivity() {
  if (!homeLoading) return;
  homeLoading = false;
  if (currentRoute() === "inicio" && !permissionsGateOpen()) redrawKeepingPlace();
}
const homeFallback = setTimeout(revealHomeActivity, 2500);
void Promise.allSettled([initialGym, refreshSteps().then(syncStepsVisibility)]).then(() => {
  clearTimeout(homeFallback);
  revealHomeActivity();
});
setTimeout(celebrateAttendance, 600);
// While visible: the sensor moves the number with each step; Health Connect is reconciled every 15 s (today only,
// never the history), with no button to press. A new day is noticed (yesterday's number is never today's).
setInterval(() => {
  if (document.hidden || !["inicio", "pasos"].includes(currentRoute())) return;
  const today = dateKey();
  void refreshSteps();
  if (today !== stepsDay) {
    stepsDay = today;
    void loadHistory({ force: true }).then((loaded) => loaded && redrawKeepingPlace());
  }
}, 15000);
// For the emulator checks: the same reconciliation, on demand.
window.__eventoX = { ...window.__eventoX, refreshSteps: () => refreshSteps().then(() => true) };
// 0.7.8: «Racha guardada», reachable for the checks and previews (what triggers it comes with its rules).
window.__eventoX = { ...(window.__eventoX ?? {}), playStreakSaved };
