import {
  html,
  STORAGE_KEY,
  newState,
  newWorkout,
  readState,
  finishWorkout,
  weeklyCount,
  periodSessions,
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
import { openRoutineEditor } from "./routine-editor.js";
import { stepsCard, refreshSteps } from "./steps.js";
import { flame, streakTile, renderStreak } from "./streak-ui.js";
import { renderHomeScreen } from "./home.js";
import { createStreakController } from "./streak-controller.js";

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
};
const icon = (name, extra = "") =>
  `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
const number = (value) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value);
const APP_VERSION = "0.4.0";
const main = document.querySelector("main");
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

function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove("visible"), 3500);
}

let pendingSave = Promise.resolve();
const streakController = createStreakController({
  getState: () => state,
  setStreak: (value) => {
    state.streak = value;
  },
  render,
  persist,
  toast,
  route: currentRoute,
});
function persist() {
  const snapshot = JSON.stringify(state);
  pendingSave = pendingSave
    .then(() => writeSavedState(STORAGE_KEY, snapshot))
    .catch(() => {
      storageAvailable = false;
      toast("No se pudo guardar en este dispositivo. Volvé a intentarlo.");
    });
  return pendingSave;
}

function currentRoute() {
  const route = location.hash.slice(1);
  return ["inicio", "rutina", "racha", "progreso", "perfil"].includes(route)
    ? route
    : "inicio";
}

const sampleNote = () =>
  '<div class="sample-note">Vista previa · Datos de ejemplo</div>';
const actualNote = () =>
  '<div class="sample-note">Tu actividad en este dispositivo</div>';
const equipment = () =>
  `<div class="equipment-visual"><svg viewBox="0 0 180 82" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="24" y="8" width="10" height="39" rx="3"/><rect x="12" y="15" width="9" height="26" rx="3"/><rect x="146" y="8" width="10" height="39" rx="3"/><rect x="159" y="15" width="9" height="26" rx="3"/><path d="M34 27h112M4 27h8m156 0h8M38 49h104l9 9H29l9-9Zm0 9v18m104-18v18M30 76h16m88 0h16M53 49V28m74 21V28"/></svg><span class="equipment-caption">EVENTO X / TRAINING</span></div>`;

function renderWorkout() {
  const routine = state.active?.routine ?? state.routine;
  const exercises = routine.exercises;
  if (!state.active)
    return `<section class="workout-not-started"><span class="eyebrow">TU RUTINA</span><h1 class="page-heading">${html(routine.name)}</h1><p>${exercises.length} ejercicios · ${exercises.reduce((n, e) => n + e.sets, 0)} series</p><button class="button secondary wide" data-action="edit-routine">Personalizar rutina</button><div class="exercise-list">${exercises.map((exercise, i) => `<div class="setting-row setting-static"><span class="muted tiny">${String(i + 1).padStart(2, "0")}</span><div><strong>${html(exercise.name)}</strong><p>${exercise.sets} series · ${exercise.reps} repeticiones</p></div></div>`).join("")}</div><button class="button primary wide" data-action="start">Empezar entrenamiento ${icon("arrow")}</button></section>`;
  const workout = state.active;
  const exercise = exercises[workout.exercise];
  const sets = workout.sets[workout.exercise];
  const allDone = sets.every((set) => set.done);
  return `<div class="workout-bar"><a href="#inicio" class="icon-button" aria-label="Volver al inicio">${icon("back")}</a><h1>Entrenamiento</h1><span class="workout-counter">${workout.exercise + 1} / ${exercises.length}</span></div><span class="eyebrow">${html(routine.name)}</span><h2 class="exercise-heading">${html(exercise.name)}</h2><p class="exercise-subtitle">${html(exercise.muscle)} · Ejercicio ${workout.exercise + 1} de ${exercises.length}</p><div class="exercise-steps" aria-label="Ejercicio ${workout.exercise + 1} de ${exercises.length}">${exercises.map((_, i) => `<span class="exercise-step ${i === workout.exercise ? "current" : workout.sets[i].every((set) => set.done) ? "completed" : ""}"></span>`).join("")}</div>${equipment()}
    <section class="set-section" aria-labelledby="sets-title"><h2 class="section-heading" id="sets-title">Registrá tus series</h2><div class="set-table"><div class="set-row set-head" aria-hidden="true"><span>SERIE</span><span>KG</span><span>REPS</span><span>✓</span></div>${sets.map((set, i) => `<div class="set-row"><span class="set-index">${i + 1}</span><input class="set-input" type="number" min="0" max="1000" step="0.5" required inputmode="decimal" value="${set.kg}" aria-label="Peso de la serie ${i + 1} en kilogramos" data-set="${i}" data-field="kg"/><input class="set-input" type="number" min="1" max="100" step="1" required inputmode="numeric" value="${set.reps}" aria-label="Repeticiones de la serie ${i + 1}" data-set="${i}" data-field="reps"/><button class="set-check" data-action="toggle-set" data-index="${i}" aria-pressed="${set.done}" aria-label="${set.done ? "Desmarcar" : "Completar"} serie ${i + 1}">${set.done ? icon("check") : ""}</button></div>`).join("")}</div><p class="set-hint">Podés ajustar el peso y las repeticiones de cada serie.</p></section>
    <section class="panel timer" aria-label="Temporizador de descanso"><div class="timer-ring">${icon("clock")}</div><div><span class="eyebrow">DESCANSO</span><time class="timer-time" id="timer-time">01:30</time></div><button class="timer-control" data-action="timer" aria-label="Iniciar descanso" id="timer-control">${icon("play")}</button></section><div class="workout-actions"><button class="button primary wide" data-action="save-set" ${allDone ? "disabled" : ""}>${allDone ? "Series completas" : "Guardar serie"}${icon("check")}</button><button class="button text wide" data-action="next">${workout.exercise === exercises.length - 1 ? "Finalizar entrenamiento" : "Siguiente ejercicio"}${icon("arrow")}</button></div><section class="workout-summary"><button class="button secondary wide" data-action="edit-routine">Editar rutina para la próxima sesión</button><details><summary>Ver ejercicios de la rutina</summary><div class="exercise-list">${exercises.map((item, i) => `<button data-action="select-exercise" data-index="${i}" class="${i === workout.exercise ? "active" : ""}"><span>${html(item.name)}</span><small>${workout.sets[i].filter((set) => set.done).length} / ${item.sets}</small></button>`).join("")}</div></details><button class="button text wide" data-action="finish">Terminar y guardar sesión</button></section>`;
}

function chart(values, labels, demo) {
  const maximum = Math.max(...values, 1) * 1.15;
  const points = values.map(
    (value, i) => `${38 + i * 93},${166 - (value / maximum) * 132}`,
  );
  return `<svg class="chart" viewBox="0 0 350 197" role="img" aria-label="${demo ? "Ejemplo de evolución del volumen semanal" : "Volumen de entrenamiento de los últimos cuatro períodos"}"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#aa3df5" stop-opacity=".38"/><stop offset="1" stop-color="#aa3df5" stop-opacity="0"/></linearGradient><filter id="line-glow"><feGaussianBlur stdDeviation="3"/></filter></defs>${[0, 1, 2, 3].map((i) => `<line class="grid" x1="34" x2="328" y1="${166 - i * 44}" y2="${166 - i * 44}"/><text x="0" y="${170 - i * 44}">${demo ? `${i * 5}%` : number(Math.round((maximum / 3) * i))}</text>`).join("")}<path d="M${points.join(" L")} L317 170 L38 170Z" fill="url(#chart-fill)"/><polyline points="${points.join(" ")}" fill="none" stroke="#b24dff" stroke-width="5" opacity=".5" filter="url(#line-glow)"/><polyline points="${points.join(" ")}" fill="none" stroke="#bc67ff" stroke-width="2.5" stroke-linejoin="round"/>${points
    .map((point) => {
      const [x, y] = point.split(",");
      return `<circle cx="${x}" cy="${y}" r="4" fill="#f2dfff"/>`;
    })
    .join(
      "",
    )}${labels.map((label, i) => `<text x="${38 + i * 93}" y="194" text-anchor="middle">${label}</text>`).join("")}</svg>`;
}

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
  if (period === "Semana") labels.push("LUN–MAR", "MIÉ–JUE", "VIE–SÁB", "DOM");
  else if (period === "Mes") labels.push("1–7", "8–14", "15–21", "22–FIN");
  else labels.push("ENE–MAR", "ABR–JUN", "JUL–SEP", "OCT–DIC");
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
    ? { values: [3, 6, 9, 12], labels: ["SEM 1", "SEM 2", "SEM 3", "SEM 4"] }
    : chartData(sessions);
  return `<div class="screen-title-row"><h1 class="page-heading">Tu progreso</h1>${icon("calendar")}</div><div class="segmented" role="group" aria-label="Período del progreso">${["Semana", "Mes", "Año"].map((item) => `<button class="segment" data-action="period" data-period="${item}" aria-pressed="${period === item}">${item}</button>`).join("")}</div><section aria-label="Volumen de entrenamiento"><div class="big-metric"><strong>${demo ? "+12 %" : number(volume)}</strong>${icon(demo ? "up" : "dumbbell")}</div><p class="metric-caption">${demo ? "Volumen de entrenamiento" : "kg acumulados · peso × repeticiones"}</p>${chart(data.values, data.labels, demo)}<p class="chart-caption">${demo ? "Evolución ilustrativa" : `Volumen del período · ${period.toLowerCase()}`}</p></section><div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("dumbbell")} ENTRENAMIENTOS</div><strong class="stat-number">${demo ? 14 : sessions.length}</strong><span class="stat-caption">${demo ? "este mes" : "en este período"}</span></section><section class="panel stat"><div class="stat-label">${icon("trophy")} ${demo ? "RÉCORDS PERSONALES" : "EJERCICIOS"}</div><strong class="stat-number">${demo ? 3 : bestByExercise.size}</strong><span class="stat-caption">${demo ? "nuevas marcas" : "con series registradas"}</span></section></div><section><h2 class="section-heading">${demo ? "Último récord" : "Mayor carga registrada"}</h2>${demo || best ? `<div class="panel record"><div class="exercise-glyph">${icon("dumbbell")}</div><div><h3>${demo ? "Press de banca" : html(best.exercise)}</h3><strong>${demo ? 65 : number(best.kg)} kg</strong><p>${demo ? 10 : best.reps} repeticiones${demo ? "" : " · en este período"}</p></div></div>` : `<div class="panel empty-state">${icon("chart")}<h3>Tu próximo registro empieza acá.</h3><p>Completá una sesión para ver el progreso de este período.</p><a href="#rutina" class="button secondary">Ir a mi rutina</a></div>`}</section>${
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
  return `<section class="profile-hero"><div class="profile-emblem"><span class="x-mark" aria-hidden="true"></span></div><h1>Tu espacio. Tus reglas.</h1><p>EVENTO X · PERSONAL</p></section><div class="settings"><button class="setting-row" data-action="replay">${icon("spark")}<div><strong>Volver a ver la intro</strong><p>La X. El neón. Tu punto de partida.</p></div>${icon("play")}</button><div class="setting-row setting-static">${icon("shield")}<div><strong>Tu progreso se queda con vos</strong><p>${storageAvailable ? (isNative ? "Guardado en el almacenamiento de la app. Las actualizaciones lo conservan." : "Los registros se guardan en este navegador.") : "No se pueden guardar los registros en este dispositivo."}</p></div></div>${platformRow}<button class="setting-row" data-action="export">${icon("download")}<div><strong>Exportar mis datos</strong><p>Guardá una copia para cambiar de teléfono o tener un respaldo.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="import">${icon("upload")}<div><strong>Importar una copia</strong><p>Sumá tus registros desde un archivo de Evento X.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="reset">${icon("replay")}<div><strong>Reiniciar esta versión</strong><p>Borrar sesiones y volver al ejemplo inicial.</p></div>${icon("chevron")}</button></div><p class="profile-note">La rutina y las estadísticas iniciales son ejemplos. Cuando guardes tu primera sesión, vas a ver tus propios registros.<br /><br />La intro respeta la opción de reducir movimiento de tu teléfono.</p><p class="version-label">EVENTO X / VERSIÓN ${APP_VERSION}</p>`;
}

const tabs = [
  ["inicio", "Inicio", "home"],
  ["rutina", "Rutina", "dumbbell"],
  ["racha", "Racha", "flame"],
  ["progreso", "Progreso", "chart"],
  ["perfil", "Perfil", "user"],
];
const nav = document.querySelector(".bottom-nav");
nav.innerHTML = tabs.map(([target, title, glyph]) =>
  `<a class="nav-item" href="#${target}">${icon(glyph)}<span>${title}</span></a>`
).join("");
let previousTab = -1;
const motionAllowed = matchMedia("(prefers-reduced-motion: no-preference)");

function render({ focus = false } = {}) {
  const route = currentRoute();
  const screens = {
    inicio: () => renderHomeScreen(state, icon) + stepsCard(),
    rutina: renderWorkout,
    progreso: renderProgress,
    perfil: renderProfile,
    racha: () =>
      renderStreak(
        state.streak,
        streakController.status,
        streakController.draft,
      ),
  };
  main.innerHTML = screens[route]();
  const tab = tabs.findIndex(([target]) => target === route);
  if (tab !== previousTab) {
    nav.querySelector("[aria-current]")?.removeAttribute("aria-current");
    nav.children[tab].setAttribute("aria-current", "page");
    nav.style.setProperty("--tab", tab);
    if (previousTab >= 0 && motionAllowed.matches) {
      main.getAnimations().forEach(animation => animation.cancel());
      main.animate([
        { opacity: 0.65, transform: `translateX(${Math.sign(tab - previousTab) * 8}px)` },
        { opacity: 1, transform: "translateX(0)" },
      ], { duration: 180, easing: "cubic-bezier(.2,.75,.25,1)" });
    }
    previousTab = tab;
  }
  document.title = `Evento X — ${{ inicio: "Inicio", rutina: "Entrenamiento", racha: "Tu racha", progreso: "Tu progreso", perfil: "Tu espacio" }[route]}`;
  updateTimer();
  if (focus) {
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function validInputs() {
  for (const input of main.querySelectorAll(".set-input"))
    if (!input.reportValidity()) return false;
  return true;
}

function storeInputs() {
  if (!state.active) return;
  for (const input of main.querySelectorAll(".set-input")) {
    if (input.checkValidity())
      state.active.sets[state.active.exercise][Number(input.dataset.set)][
        input.dataset.field
      ] = Number(input.value);
  }
  persist();
}

function startRest() {
  timerRemaining = 90;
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

function completeSession() {
  if (!validInputs()) return;
  storeInputs();
  const session = finishWorkout(state.active);
  if (!session) {
    toast("Completá al menos una serie para guardar la sesión.");
    return;
  }
  state.sessions.push(session);
  state.active = null;
  timerEnd = null;
  timerRemaining = 90;
  persist();
  location.hash = "progreso";
  toast("Sesión guardada. Un paso más en tu evolución.");
}

let splashTimeout;
function playIntro() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.querySelector("#splash").hidden = true;
    return;
  }
  const splash = document.querySelector("#splash");
  clearTimeout(splashTimeout);
  splash.hidden = true;
  void splash.offsetWidth;
  splash.hidden = false;
  splashTimeout = setTimeout(() => {
    splash.hidden = true;
  }, 1950);
}

main.addEventListener("input", (event) => {
  if (event.target.matches(".set-input") && event.target.checkValidity())
    storeInputs();
});
main.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (streakController.handles(action)) {
    await streakController.handle(action, button);
    return;
  }
  if (action === "edit-routine") {
    openRoutineEditor(state.routine, routine => { state.routine = routine; persist(); render(); toast("Rutina guardada."); });
    return;
  }
  if (action === "steps") { await refreshSteps(true); return; }
  if (action === "start") {
    if (!state.active) {
      state.active = newWorkout(Date.now(), state.routine);
      timerEnd = null;
      timerRemaining = 90;
      persist();
    }
    if (currentRoute() !== "rutina") location.hash = "rutina";
    else render({ focus: true });
  } else if (action === "save-set" || action === "toggle-set") {
    if (!validInputs()) return;
    storeInputs();
    const sets = state.active.sets[state.active.exercise];
    const index =
      action === "toggle-set"
        ? Number(button.dataset.index)
        : sets.findIndex((set) => !set.done);
    if (index < 0) return;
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
    toast(
      done
        ? `Serie ${index + 1} guardada. Buen trabajo.`
        : `Serie ${index + 1} desmarcada.`,
    );
  } else if (action === "next" || action === "select-exercise") {
    if (!validInputs()) return;
    storeInputs();
    if (action === "next" && state.active.exercise === state.active.routine.exercises.length - 1) {
      completeSession();
      return;
    }
    state.active.exercise =
      action === "next"
        ? state.active.exercise + 1
        : Number(button.dataset.index);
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
    main
      .querySelector(`[data-period="${period}"]`)
      ?.focus({ preventScroll: true });
  } else if (action === "replay") playIntro();
  else if (action === "reset")
    document.querySelector("#reset-dialog").showModal();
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
  toast("Volviste al ejemplo inicial.");
});

window.addEventListener("hashchange", () => render({ focus: true }));
document.querySelector("#profile-link").innerHTML = icon("user");
render();
playIntro();
setInterval(updateTimer, 250);
if (!storageAvailable)
  toast("Este navegador no permite guardar tus registros.");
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
    void persist();
  },
  onResume: () => {
    updateTimer();
    void refreshSteps();
    void streakController.refresh({ auto: true });
  },
}).catch(() => toast("No se pudieron inicializar los controles de Android."));
streakController.init();
void refreshSteps();
setInterval(() => { if (!document.hidden && currentRoute() === "inicio") void refreshSteps(); }, 60000);
