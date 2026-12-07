import {
  html,
  STORAGE_KEY,
  newState,
  newWorkout,
  readState,
  finishWorkout,
  periodSessions,
  saveRoutine,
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
  formatKg,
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
import {
  refreshSteps,
  renderStepsScreen,
  onStepsChange,
  openStepsSettings,
  pinStepsWidget,
  launchRoute,
  setStepsRange,
  setStepGoal,
} from "./steps.js";
import { flame, renderStreak } from "./streak-ui.js";
import { renderHomeScreen, homeHeader } from "./home.js";
import { createStreakController } from "./streak-controller.js";
import { WEEKDAYS, streakStats, attendanceReason, dateKey, clock } from "./streak.js";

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
const APP_VERSION = "0.6.0";
const main = document.querySelector("main");
const SEEN_KEY = "evento-x:last-seen";
let storageAvailable = true;
let state;
try {
  state = readState(await readSavedState(STORAGE_KEY));
} catch {
  state = newState();
  storageAvailable = false;
}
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
  onAttendance: () => setTimeout(maybeCelebrate, 0),
});
// Only the newest state matters: while a write is on its way, later changes collapse into one next write,
// so a slow bridge never builds a backlog of stale snapshots.
let latestSnapshot = null;
function persist() {
  if (state.active) state.active.updatedAt = Date.now();
  latestSnapshot = JSON.stringify(state);
  if (pendingSave) return pendingSave;
  pendingSave = (async () => {
    try {
      while (latestSnapshot !== null) {
        const snapshot = latestSnapshot;
        latestSnapshot = null;
        await writeSavedState(STORAGE_KEY, snapshot);
      }
    } catch {
      storageAvailable = false;
      toast("No se pudo guardar en este dispositivo. Volvé a intentarlo.");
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

const sampleNote = () =>
  '<div class="sample-note">Vista previa · Datos de ejemplo</div>';
const actualNote = () =>
  '<div class="sample-note">Tu actividad en este dispositivo</div>';
const dayLabels = (days) =>
  days.length
    ? WEEKDAYS.filter((day) => days.includes(day.id)).map((day) => day.name.slice(0, 3)).join(" · ")
    : "Sin días asignados";
const seriesCount = (routine) => routine.exercises.reduce((n, e) => n + e.sets, 0);

// ---------- Mis rutinas ----------

function renderRoutines() {
  const today = routineForDay(state);
  const suggested = suggestedRoutine(state);
  return `<div class="screen-title-row"><div><span class="eyebrow">Armá tu semana</span><h1 class="page-heading">Mis rutinas</h1></div><button class="button primary" data-action="new-routine">+ Nueva</button></div>
    <div class="routine-list">${state.routines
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

function renderWorkout() {
  if (!state.active) return renderRoutines();
  const workout = state.active;
  const routine = workout.routine;
  const exercises = routine.exercises;
  const exercise = exercises[workout.exercise];
  const sets = workout.sets[workout.exercise];
  const allDone = sets.every((set) => set.done);
  const current = sets.findIndex((set) => !set.done);
  const last = lastPerformance(state.sessions, exercise.name);
  const lastLine = last
    ? `<div class="last-time panel"><div><span class="eyebrow">Última vez</span><strong data-testid="last-time">Última vez: ${formatKg(last.kg)} kg × ${last.reps}</strong><small>${new Date(last.finishedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })} · ${last.sets.length} ${last.sets.length === 1 ? "serie" : "series"}</small></div>${allDone ? "" : `<button class="button secondary" data-action="reuse-last">Usar ${formatKg(last.kg)} × ${last.reps}</button>`}</div>`
    : `<p class="last-time empty muted tiny">Primera vez con este ejercicio: cargá el peso que uses hoy.</p>`;
  return `<div class="workout-bar"><a href="#inicio" class="icon-button" aria-label="Volver al inicio">${icon("back")}</a><h1>Entrenamiento</h1><span class="workout-counter">${workout.exercise + 1} / ${exercises.length}</span></div><span class="eyebrow">${html(routine.name)}</span><h2 class="exercise-heading">${html(exercise.name)}</h2><p class="exercise-subtitle">${html(exercise.muscle)} · Ejercicio ${workout.exercise + 1} de ${exercises.length}${exercise.replaces ? ` · <span class="swap-note">Hoy en lugar de ${html(exercise.replaces)}</span>` : ""}</p><div class="exercise-steps" aria-label="Ejercicio ${workout.exercise + 1} de ${exercises.length}">${exercises.map((_, i) => `<span class="exercise-step ${i === workout.exercise ? "current" : workout.sets[i].every((set) => set.done) ? "completed" : ""}"></span>`).join("")}</div>
    ${lastLine}
    <section class="set-section" aria-labelledby="sets-title"><h2 class="section-heading" id="sets-title">Registrá tus series</h2><div class="set-table"><div class="set-row set-head" aria-hidden="true"><span>Serie</span><span>Kg</span><span>Reps</span><span>✓</span></div>${sets.map((set, i) => `<div class="set-row ${i === current ? "current-set" : ""}" ${i === current ? 'aria-current="step"' : ""}><span class="set-index">${i + 1}</span><input class="set-input" type="number" min="0" max="1000" step="0.5" required inputmode="decimal" value="${set.kg ?? ""}" placeholder="kg" aria-label="Peso de la serie ${i + 1} en kilogramos" data-set="${i}" data-field="kg"/><input class="set-input" type="number" min="1" max="100" step="1" required inputmode="numeric" value="${set.reps}" aria-label="Repeticiones de la serie ${i + 1}" data-set="${i}" data-field="reps"/><button class="set-check" data-action="toggle-set" data-index="${i}" aria-pressed="${set.done}" aria-label="${set.done ? "Desmarcar" : "Completar"} serie ${i + 1}">${set.done ? icon("check") : ""}</button></div>`).join("")}</div><p class="set-hint">${exercise.kg == null && sets.some((set) => set.kg == null) ? "El peso quedó pendiente en tu rutina: cargalo ahora." : "Podés ajustar el peso y las repeticiones de cada serie."}</p></section>
    <section class="panel timer" aria-label="Temporizador de descanso"><div class="timer-ring"><svg viewBox="0 0 96 96" aria-hidden="true"><circle cx="48" cy="48" r="42" fill="none" stroke="var(--ring-track)" stroke-width="8"/><circle id="timer-arc" cx="48" cy="48" r="42" fill="none" stroke="var(--violet)" stroke-width="8" stroke-linecap="round" stroke-dasharray="263.9" stroke-dashoffset="0" transform="rotate(-90 48 48)"/></svg><time class="timer-time" id="timer-time">01:30</time></div><div class="timer-body"><span class="timer-title">Descanso</span><div class="timer-adjust"><button class="chip" data-action="timer-adjust" data-delta="-15" aria-label="Restar 15 segundos">−15 s</button><button class="chip" data-action="timer-adjust" data-delta="15" aria-label="Sumar 15 segundos">+15 s</button></div></div><button class="timer-control" data-action="timer" aria-label="Iniciar descanso" id="timer-control">${icon("play")}</button></section><div class="workout-actions"><button class="button primary wide" data-action="save-set" ${allDone ? "disabled" : ""}>${allDone ? "Series completas" : `Guardar serie ${current + 1}`}${icon("check")}</button><button class="button text wide" data-action="next">${workout.exercise === exercises.length - 1 ? "Finalizar entrenamiento" : "Siguiente ejercicio"}${icon("arrow")}</button></div>
    <section class="workout-summary">${sets.some((set) => set.done) ? "" : `<button class="button secondary wide" data-action="swap-exercise">Máquina ocupada: reemplazar solo por hoy</button>`}<details><summary>Ver ejercicios de la sesión</summary><div class="exercise-list">${exercises.map((item, i) => `<button data-action="select-exercise" data-index="${i}" class="${i === workout.exercise ? "active" : ""}"><span>${html(item.name)}</span><small>${workout.sets[i].filter((set) => set.done).length} / ${item.sets}</small></button>`).join("")}</div></details>${equipment()}<button class="button text wide" data-action="edit-routine" data-id="${html(workout.routineId ?? "")}">Editar la rutina para la próxima vez</button><button class="button text wide" data-action="finish">Terminar y guardar sesión</button></section>`;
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

function renderProgress() {
  const demo = state.sessions.length === 0;
  const sessions = periodSessions(state.sessions, period);
  const records = sessions.flatMap((session) => session.records);
  const bestByExercise = new Map();
  for (const record of records)
    if (
      !bestByExercise.has(record.exercise) ||
      bestByExercise.get(record.exercise).kg < record.kg
    )
      bestByExercise.set(record.exercise, record);
  const best = [...bestByExercise.values()].sort((a, b) => b.kg - a.kg)[0];
  const volume = sessions.reduce((total, session) => total + session.volume, 0);
  const data = demo
    ? { values: [3, 6, 9, 12], labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4"] }
    : chartData(sessions);
  return `<div class="screen-title-row"><h1 class="page-heading">Tu progreso</h1></div><div class="segmented" role="group" aria-label="Período del progreso">${["Semana", "Mes", "Año"].map((item) => `<button class="segment" data-action="period" data-period="${item}" aria-pressed="${period === item}">${item}</button>`).join("")}</div><section class="panel volume-panel" aria-label="Volumen de entrenamiento"><span class="label">${demo ? "Volumen de entrenamiento" : "Volumen del período"}</span><div class="big-metric"><strong>${demo ? "+12 %" : number(volume)}</strong>${demo ? "" : '<span class="unit">kg</span>'}</div><p class="metric-caption">${demo ? "Ejemplo: así se ve tu evolución" : "peso × repeticiones"}</p>${chart(data.values, data.labels, demo)}</section><div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("dumbbell")} Entrenamientos</div><strong class="stat-number">${demo ? 14 : sessions.length}</strong><span class="stat-caption">${demo ? "este mes" : "en este período"}</span></section><section class="panel stat"><div class="stat-label">${icon("trophy")} ${demo ? "Récords personales" : "Ejercicios"}</div><strong class="stat-number">${demo ? 3 : bestByExercise.size}</strong><span class="stat-caption">${demo ? "nuevas marcas" : "con series registradas"}</span></section></div><section><h2 class="section-heading">${demo ? "Último récord" : "Mayor carga registrada"}</h2>${demo || best ? `<div class="panel record"><div class="exercise-glyph">${icon("dumbbell")}</div><div><h3>${demo ? "Press de banca" : html(best.exercise)}</h3><strong>${demo ? 65 : number(best.kg)} kg</strong><p>${demo ? 10 : best.reps} repeticiones${demo ? "" : " · en este período"}</p></div></div>` : `<div class="panel empty-state">${icon("chart")}<h3>Tu próximo registro empieza acá.</h3><p>Completá una sesión para ver el progreso de este período.</p><a href="#rutina" class="button secondary">Ir a mi rutina</a></div>`}</section>${
    state.sessions.length
      ? `<section class="history-list"><h2 class="section-heading">Sesiones recientes</h2>${
          sessions.length
            ? [...sessions]
                .sort((a, b) => b.finishedAt - a.finishedAt)
                .slice(0, 5)
                .map(
                  (session) =>
                    `<div class="history-row"><div>${html(session.routineName ?? "Tren superior")}<p>${new Date(session.finishedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })} · ${session.duration} min</p></div><strong>${number(session.volume)} kg</strong></div>`,
                )
                .join("")
            : '<p class="profile-note">Todavía no hay sesiones en este período.</p>'
        }</section>`
      : ""
  }${demo ? sampleNote() : actualNote()}`;
}


function renderProfile() {
  const platformRow = isNative
    ? `<div class="setting-row setting-static">${icon("check")}<div><strong>Evento X para Android</strong><p>Instalada en tu teléfono. Lista para entrenar sin conexión.</p></div></div>`
    : `<a class="setting-row" href="https://github.com/bladeproductionsarg-dev/Evento-X-/releases" target="_blank" rel="noopener noreferrer">${icon("download")}<div><strong>Descargar para Android</strong><p>Instalá Evento X desde el APK de la última versión.</p></div>${icon("chevron")}</a>`;
  return `<section class="profile-hero"><div class="profile-emblem"><span class="x-mark" aria-hidden="true"></span></div><h1>Tu espacio. Tus reglas.</h1><p>Evento X · personal</p></section><div class="settings"><button class="setting-row" data-action="replay">${icon("spark")}<div><strong>Volver a ver la intro</strong><p>La X. El neón. Tu punto de partida.</p></div>${icon("play")}</button><a class="setting-row" href="#pasos">${icon("up")}<div><strong>Pasos y widget</strong><p>Health Connect y el widget «Pasos de hoy».</p></div>${icon("chevron")}</a><div class="setting-row setting-static">${icon("shield")}<div><strong>Tu progreso se queda con vos</strong><p>${storageAvailable ? (isNative ? "Guardado en el almacenamiento de la app. Las actualizaciones lo conservan." : "Los registros se guardan en este navegador.") : "No se pueden guardar los registros en este dispositivo."}</p></div></div>${platformRow}<button class="setting-row" data-action="export">${icon("download")}<div><strong>Exportar mis datos</strong><p>Guardá una copia para cambiar de teléfono o tener un respaldo.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="import">${icon("upload")}<div><strong>Importar una copia</strong><p>Sumá tus registros desde un archivo de Evento X.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="reset">${icon("replay")}<div><strong>Reiniciar esta versión</strong><p>Borrar rutinas, sesiones y racha de este teléfono.</p></div>${icon("chevron")}</button></div><p class="profile-note">La intro respeta la opción de reducir movimiento de tu teléfono y no se repite cuando volvés de otra app entre series.</p><p class="version-label">Evento X · versión ${APP_VERSION}</p>`;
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

function render({ focus = false } = {}) {
  const route = currentRoute();
  const gym = streakController.status;
  const screens = {
    inicio: () => renderHomeScreen(state, icon, { gym, native: isNative }),
    rutina: renderWorkout,
    progreso: renderProgress,
    perfil: renderProfile,
    pasos: renderStepsScreen,
    racha: () =>
      renderStreak(state.streak, gym, streakController.draft, attendanceReason(state.streak, gym, { native: isNative }), {
        native: isNative,
        routineDays: routineDays(),
      }),
  };
  main.innerHTML = screens[route]();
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
    if (previousTab >= 0 && tab >= 0 && motionAllowed.matches) {
      main.getAnimations().forEach((animation) => animation.cancel());
      main.animate(
        [
          { opacity: 0.65, transform: `translateX(${Math.sign(tab - previousTab) * 8}px)` },
          { opacity: 1, transform: "translateX(0)" },
        ],
        { duration: 180, easing: "cubic-bezier(.2,.75,.25,1)" },
      );
    }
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

function completeSession() {
  storeInputs();
  const session = finishWorkout(state.active);
  if (!session) {
    toast("Completá al menos una serie para guardar la sesión.");
    return;
  }
  state.sessions.push(session);
  state.ui.lastSession = session.id;
  state.active = null;
  timerEnd = null;
  timerRemaining = 90;
  persist();
  const better = improvements(session, state.sessions);
  location.hash = "inicio";
  toast(better.length ? `Sesión guardada. ${better[0].text}` : "Sesión guardada. Un paso más en tu evolución.");
}

// ---------- Intro y celebración ----------

let splashTimeout;
function playIntro() {
  const splash = document.querySelector("#splash");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    splash.hidden = true;
    return;
  }
  clearTimeout(splashTimeout);
  splash.hidden = true;
  void splash.offsetWidth;
  splash.hidden = false;
  splashTimeout = setTimeout(() => {
    splash.hidden = true;
  }, 1950);
}
function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {}
}
// The intro is for opening the app, not for coming back between sets.
function shouldPlayIntro() {
  const seen = Number(localStorage.getItem(SEEN_KEY)) || 0;
  if (Date.now() - seen < 30 * 60000) return false;
  if (state.active && Date.now() - state.active.updatedAt < 4 * 3600000) return false;
  return true;
}

function maybeCelebrate() {
  const stats = streakStats(state.streak);
  if (stats.status !== "recorded") return;
  const today = dateKey();
  const previous = state.ui.celebrated;
  if (previous?.date === today) return;
  const levelUp = previous && stats.level.id > previous.level;
  state.ui.celebrated = { date: today, level: stats.level.id, count: stats.current };
  persist();
  const attendance = state.streak.attendance.find((item) => item.date === today);
  const overlay = document.querySelector("#celebration");
  overlay.innerHTML = `<div class="celebration-card ${levelUp ? "level-up" : ""}" role="status">${flame(stats.current, "flame-celebrate")}<strong>${levelUp ? stats.level.name : "Asistencia confirmada"}</strong><span>${levelUp ? `Tu fuego cambió: ${stats.level.label}` : `${clock(attendance.at)} · ${stats.current} ${stats.current === 1 ? "asistencia" : "asistencias"} en tu racha`}</span></div>`;
  overlay.hidden = false;
  overlay.classList.toggle("still", !motionAllowed.matches);
  clearTimeout(overlay.timer);
  overlay.timer = setTimeout(() => (overlay.hidden = true), motionAllowed.matches ? 2800 : 2000);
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
  if (action === "steps-refresh") {
    await refreshSteps();
    toast("Pasos actualizados.");
    return;
  }
  if (action === "steps-settings") return openStepsSettings();
  if (action === "steps-range") {
    setStepsRange(button.dataset.range);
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
  if (!state.active && ["save-set", "toggle-set", "next", "select-exercise", "finish", "timer", "reuse-last", "swap-exercise"].includes(action)) return;
  if (action === "reuse-last") {
    const exercise = state.active.routine.exercises[state.active.exercise];
    state.active = reuseLast(state.active, state.active.exercise, lastPerformance(state.sessions, exercise.name));
    persist();
    render();
    toast("Cargamos los valores de la última vez.");
  } else if (action === "swap-exercise") {
    const index = state.active.exercise;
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
      title: `Reemplazar ${exercise.name} solo por hoy`,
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
  } else if (action === "save-set" || action === "toggle-set") {
    const sets = state.active.sets[state.active.exercise];
    const index = action === "toggle-set" ? Number(button.dataset.index) : sets.findIndex((set) => !set.done);
    if (index < 0) return;
    if (!sets[index].done) {
      const inputs = main.querySelectorAll(`.set-input[data-set="${index}"]`);
      for (const input of inputs) if (!input.reportValidity()) return;
    }
    storeInputs();
    sets[index].done = !sets[index].done;
    const done = sets[index].done;
    persist();
    if (done) startRest();
    const scroll = window.scrollY;
    render();
    window.scrollTo(0, scroll);
    const check = main.querySelector(`[data-action="toggle-set"][data-index="${index}"]`);
    check.focus({ preventScroll: true });
    if (done) check.classList.add("just-completed");
    toast(done ? `Serie ${index + 1} guardada. Buen trabajo.` : `Serie ${index + 1} desmarcada.`);
  } else if (action === "next" || action === "select-exercise") {
    storeInputs();
    if (action === "next" && state.active.exercise === state.active.routine.exercises.length - 1) {
      completeSession();
      return;
    }
    state.active.exercise = action === "next" ? state.active.exercise + 1 : Number(button.dataset.index);
    persist();
    render({ focus: true });
  } else if (action === "finish") completeSession();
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
  } else if (action === "replay") playIntro();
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
if (shouldPlayIntro()) playIntro();
else document.querySelector("#splash").hidden = true;
markSeen();
setInterval(markSeen, 60000);
setInterval(updateTimer, 250);
if (!storageAvailable) toast("Este navegador no permite guardar tus registros.");
if (!isNative && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});

document.body.classList.toggle("native", isNative);
initializeAndroid({
  onBack: async () => {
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
    markSeen();
    void persist();
  },
  onResume: () => {
    markSeen();
    updateTimer();
    void refreshSteps();
    void streakController.refresh({ auto: true });
  },
}).catch(() => toast("No se pudieron inicializar los controles de Android."));
onStepsChange(() => {
  if (!["inicio", "pasos"].includes(currentRoute())) return;
  if (main.contains(document.activeElement) && document.activeElement.matches("input")) return;
  const scroll = window.scrollY;
  render();
  window.scrollTo(0, scroll);
});
launchRoute(goTo)
  .then((route) => route && goTo(route))
  .catch(() => {});
streakController.init();
void refreshSteps();
setTimeout(maybeCelebrate, 600);
setInterval(() => {
  if (!document.hidden && ["inicio", "pasos"].includes(currentRoute())) void refreshSteps();
}, 120000);
