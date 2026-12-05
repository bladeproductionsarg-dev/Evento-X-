import {
  EXERCISES,
  STORAGE_KEY,
  newState,
  newWorkout,
  readState,
  finishWorkout,
  weeklyCount,
  periodSessions,
} from "./model.js";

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
  spark: '<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3Z"/>',
};
const icon = (name, extra = "") =>
  `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
const number = (value) =>
  new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(value);
const main = document.querySelector("main");
let storageAvailable = true;
let state;
try {
  state = readState(localStorage.getItem(STORAGE_KEY));
} catch {
  state = newState();
  storageAvailable = false;
}
let period = "Mes";
let toastTimeout;
let installPrompt;
let timerEnd = state.active?.restEndsAt || null;
let timerRemaining = state.active?.restRemaining ?? 90;

function toast(message) {
  const element = document.querySelector("#toast");
  element.textContent = message;
  element.classList.add("visible");
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => element.classList.remove("visible"), 3500);
}

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    storageAvailable = false;
    toast("No se pudo guardar. Tus cambios durarán hasta cerrar esta página.");
  }
}

function currentRoute() {
  const route = location.hash.slice(1);
  return ["inicio", "rutina", "progreso", "perfil"].includes(route)
    ? route
    : "inicio";
}

const sampleNote = () =>
  '<div class="sample-note">Vista previa · Datos de ejemplo</div>';
const actualNote = () =>
  '<div class="sample-note">Tu actividad en este dispositivo</div>';
const equipment = () =>
  `<div class="equipment-visual"><svg viewBox="0 0 180 82" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="24" y="8" width="10" height="39" rx="3"/><rect x="12" y="15" width="9" height="26" rx="3"/><rect x="146" y="8" width="10" height="39" rx="3"/><rect x="159" y="15" width="9" height="26" rx="3"/><path d="M34 27h112M4 27h8m156 0h8M38 49h104l9 9H29l9-9Zm0 9v18m104-18v18M30 76h16m88 0h16M53 49V28m74 21V28"/></svg><span class="equipment-caption">EVENTO X / TRAINING</span></div>`;

function weekDays(demo) {
  const today = new Date();
  const monday = new Date(today);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return ["L", "M", "M", "J", "V", "S", "D"]
    .map((label, i) => {
      const date = new Date(monday);
      date.setDate(date.getDate() + i);
      const done = demo
        ? [0, 2, 4].includes(i)
        : state.sessions.some(
            (session) =>
              new Date(session.finishedAt).toDateString() ===
              date.toDateString(),
          );
      const isToday = date.toDateString() === today.toDateString();
      return `<span class="week-day"><span>${label}</span><span class="day-dot ${done ? "done" : ""} ${isToday ? "today" : ""}" aria-label="${date.toLocaleDateString("es-AR", { weekday: "long" })}${done ? ", completado" : ""}${isToday ? ", hoy" : ""}">${done ? icon("check") : ""}</span></span>`;
    })
    .join("");
}

function renderHome() {
  const demo = state.sessions.length === 0;
  const weekly = demo ? 3 : weeklyCount(state.sessions);
  const percentage = Math.min(100, Math.round((weekly / state.weekGoal) * 100));
  const days = new Set(
    state.sessions.map((session) =>
      new Date(session.finishedAt).toDateString(),
    ),
  ).size;
  return `<section class="home-intro"><span class="eyebrow">TU ESPACIO DE ENTRENAMIENTO</span><h1>Superá tus<br />límites.</h1><p>Un entrenamiento a la vez.</p><div class="hero-x" aria-hidden="true"></div></section>
    <section class="panel workout-hero" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">${state.active ? "TU ENTRENAMIENTO EN CURSO" : "ENTRENAMIENTO DE HOY"}</span><span class="tag">${icon("spark")} FUERZA</span></div><span class="x-mark hero-emblem" aria-hidden="true"></span><h2 id="today-title">Tren superior</h2><p class="workout-meta">${icon("dumbbell")} 6 ejercicios <span>·</span> ${icon("clock")} 45 min</p><button class="button primary wide" data-action="start">${state.active ? "Continuar entrenamiento" : "Empezar entrenamiento"}${icon("arrow")}</button></section>
    <div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("calendar")} ESTA SEMANA</div><strong class="stat-number">${weekly} <small>/ ${state.weekGoal}</small></strong><span class="stat-caption">entrenamientos</span></section><section class="panel stat"><div class="stat-label">${icon("flame")} ${demo ? "CONSTANCIA" : "DÍAS ACTIVOS"}</div><strong class="stat-number">${demo ? "12" : days} <small>días</small></strong><span class="stat-caption">${demo ? "construyendo tu mejor versión" : "con entrenamiento registrado"}</span></section></div>
    <section aria-labelledby="goal-title"><div class="section-row"><h2 class="section-heading" id="goal-title">Tu próxima meta</h2><span class="tag">SEMANAL</span></div><div class="panel goal-panel"><div class="goal-caption"><span>Completar 4 entrenamientos</span><strong>${percentage} %</strong></div><div class="track" role="progressbar" aria-label="Meta semanal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage}"><span style="width:${percentage}%"></span></div><div class="week-days">${weekDays(demo)}</div></div></section>
    <section class="home-next"><div class="section-row"><h2 class="section-heading">El primer paso</h2><a class="section-link" href="#rutina">Ver rutina →</a></div><a href="#rutina" class="panel mini-exercise"><span class="exercise-glyph">${icon("dumbbell")}</span><div><h3>Press de banca</h3><p>3 series · 10 repeticiones</p></div>${icon("chevron")}</a></section>${demo ? sampleNote() : actualNote()}`;
}

function renderWorkout() {
  if (!state.active)
    return `<section class="workout-not-started"><span class="eyebrow">TU RUTINA</span><h1 class="page-heading">Tren superior</h1><p>Un recorrido de 6 ejercicios.<br />Registrá cada serie a tu ritmo.</p>${equipment()}<div class="exercise-list">${EXERCISES.map((exercise, i) => `<div class="setting-row setting-static"><span class="muted tiny">0${i + 1}</span><div><strong>${exercise.name}</strong><p>${exercise.sets} series · ${exercise.reps} repeticiones</p></div></div>`).join("")}</div>${sampleNote()}<button class="button primary wide" data-action="start">Empezar entrenamiento ${icon("arrow")}</button></section>`;
  const workout = state.active;
  const exercise = EXERCISES[workout.exercise];
  const sets = workout.sets[workout.exercise];
  const allDone = sets.every((set) => set.done);
  return `<div class="workout-bar"><a href="#inicio" class="icon-button" aria-label="Volver al inicio">${icon("back")}</a><h1>Entrenamiento</h1><span class="workout-counter">${workout.exercise + 1} / ${EXERCISES.length}</span></div><span class="eyebrow">TREN SUPERIOR</span><h2 class="exercise-heading">${exercise.name}</h2><p class="exercise-subtitle">${exercise.muscle} · Ejercicio ${workout.exercise + 1} de ${EXERCISES.length}</p><div class="exercise-steps" aria-label="Ejercicio ${workout.exercise + 1} de ${EXERCISES.length}">${EXERCISES.map((_, i) => `<span class="exercise-step ${i === workout.exercise ? "current" : workout.sets[i].every((set) => set.done) ? "completed" : ""}"></span>`).join("")}</div>${equipment()}
    <section class="set-section" aria-labelledby="sets-title"><h2 class="section-heading" id="sets-title">Registrá tus series</h2><div class="set-table"><div class="set-row set-head" aria-hidden="true"><span>SERIE</span><span>KG</span><span>REPS</span><span>✓</span></div>${sets.map((set, i) => `<div class="set-row"><span class="set-index">${i + 1}</span><input class="set-input" type="number" min="0" max="1000" step="0.5" required inputmode="decimal" value="${set.kg}" aria-label="Peso de la serie ${i + 1} en kilogramos" data-set="${i}" data-field="kg"/><input class="set-input" type="number" min="1" max="100" step="1" required inputmode="numeric" value="${set.reps}" aria-label="Repeticiones de la serie ${i + 1}" data-set="${i}" data-field="reps"/><button class="set-check" data-action="toggle-set" data-index="${i}" aria-pressed="${set.done}" aria-label="${set.done ? "Desmarcar" : "Completar"} serie ${i + 1}">${set.done ? icon("check") : ""}</button></div>`).join("")}</div><p class="set-hint">Pesos de ejemplo. Ajustalos a tu rutina antes de guardar.</p></section>
    <section class="panel timer" aria-label="Temporizador de descanso"><div class="timer-ring">${icon("clock")}</div><div><span class="eyebrow">DESCANSO</span><time class="timer-time" id="timer-time">01:30</time></div><button class="timer-control" data-action="timer" aria-label="Iniciar descanso" id="timer-control">${icon("play")}</button></section><div class="workout-actions"><button class="button primary wide" data-action="save-set" ${allDone ? "disabled" : ""}>${allDone ? "Series completas" : "Guardar serie"}${icon("check")}</button><button class="button text wide" data-action="next">${workout.exercise === EXERCISES.length - 1 ? "Finalizar entrenamiento" : "Siguiente ejercicio"}${icon("arrow")}</button></div><section class="workout-summary"><details><summary>Ver ejercicios de la rutina</summary><div class="exercise-list">${EXERCISES.map((item, i) => `<button data-action="select-exercise" data-index="${i}" class="${i === workout.exercise ? "active" : ""}"><span>${item.name}</span><small>${workout.sets[i].filter((set) => set.done).length} / ${item.sets}</small></button>`).join("")}</div></details><button class="button text wide" data-action="finish">Terminar y guardar sesión</button></section>`;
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
  return `<div class="screen-title-row"><h1 class="page-heading">Tu progreso</h1>${icon("calendar")}</div><div class="segmented" role="group" aria-label="Período del progreso">${["Semana", "Mes", "Año"].map((item) => `<button class="segment" data-action="period" data-period="${item}" aria-pressed="${period === item}">${item}</button>`).join("")}</div><section aria-label="Volumen de entrenamiento"><div class="big-metric"><strong>${demo ? "+12 %" : number(volume)}</strong>${icon(demo ? "up" : "dumbbell")}</div><p class="metric-caption">${demo ? "Volumen de entrenamiento" : "kg acumulados · peso × repeticiones"}</p>${chart(data.values, data.labels, demo)}<p class="chart-caption">${demo ? "Evolución ilustrativa" : `Volumen del período · ${period.toLowerCase()}`}</p></section><div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("dumbbell")} ENTRENAMIENTOS</div><strong class="stat-number">${demo ? 14 : sessions.length}</strong><span class="stat-caption">${demo ? "este mes" : "en este período"}</span></section><section class="panel stat"><div class="stat-label">${icon("trophy")} ${demo ? "RÉCORDS PERSONALES" : "EJERCICIOS"}</div><strong class="stat-number">${demo ? 3 : bestByExercise.size}</strong><span class="stat-caption">${demo ? "nuevas marcas" : "con series registradas"}</span></section></div><section><h2 class="section-heading">${demo ? "Último récord" : "Mayor carga registrada"}</h2>${demo || best ? `<div class="panel record"><div class="exercise-glyph">${icon("dumbbell")}</div><div><h3>${demo ? "Press de banca" : best.exercise}</h3><strong>${demo ? 65 : number(best.kg)} kg</strong><p>${demo ? 10 : best.reps} repeticiones${demo ? "" : " · en este período"}</p></div></div>` : `<div class="panel empty-state">${icon("chart")}<h3>Tu próximo registro empieza acá.</h3><p>Completá una sesión para ver el progreso de este período.</p><a href="#rutina" class="button secondary">Ir a mi rutina</a></div>`}</section>${
    state.sessions.length
      ? `<section class="history-list"><h2 class="section-heading">Sesiones recientes</h2>${
          sessions.length
            ? [...sessions]
                .sort((a, b) => b.finishedAt - a.finishedAt)
                .slice(0, 5)
                .map(
                  (session) =>
                    `<div class="history-row"><div>Tren superior<p>${new Date(session.finishedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })} · ${session.duration} min</p></div><strong>${number(session.volume)} kg</strong></div>`,
                )
                .join("")
            : '<p class="profile-note">Todavía no hay sesiones en este período.</p>'
        }</section>`
      : ""
  }${demo ? sampleNote() : actualNote()}`;
}

function renderProfile() {
  return `<section class="profile-hero"><div class="profile-emblem"><span class="x-mark" aria-hidden="true"></span></div><h1>Tu espacio. Tus reglas.</h1><p>EVENTO X · PERSONAL</p></section><div class="settings"><button class="setting-row" data-action="replay">${icon("spark")}<div><strong>Volver a ver la intro</strong><p>La X. El neón. Tu punto de partida.</p></div>${icon("play")}</button><div class="setting-row setting-static">${icon("shield")}<div><strong>Tu progreso se queda con vos</strong><p>${storageAvailable ? "Los registros se guardan en este navegador." : "Este navegador no permite guardar los registros."}</p></div></div><button class="setting-row" data-action="install">${icon("download")}<div><strong>En tu pantalla de inicio</strong><p>Abrí Evento X como una app en tu Android.</p></div>${icon("chevron")}</button><button class="setting-row" data-action="reset">${icon("replay")}<div><strong>Reiniciar esta versión</strong><p>Borrar sesiones y volver al ejemplo inicial.</p></div>${icon("chevron")}</button></div><p class="profile-note">Primera versión visual. La rutina y las estadísticas iniciales son ejemplos. Cuando guardes tu primera sesión, vas a ver tus propios registros.<br /><br />La intro respeta la opción de reducir movimiento de tu teléfono.</p><p class="version-label">EVENTO X / VERSIÓN 0.1</p>`;
}

function render({ focus = false } = {}) {
  const route = currentRoute();
  const screens = {
    inicio: renderHome,
    rutina: renderWorkout,
    progreso: renderProgress,
    perfil: renderProfile,
  };
  main.innerHTML = screens[route]();
  document.querySelector(".bottom-nav").innerHTML = [
    ["inicio", "Inicio", "home"],
    ["rutina", "Rutina", "dumbbell"],
    ["progreso", "Progreso", "chart"],
    ["perfil", "Perfil", "user"],
  ]
    .map(
      ([target, title, glyph]) =>
        `<a class="nav-item" href="#${target}" ${route === target ? 'aria-current="page"' : ""}>${icon(glyph)}<span>${title}</span></a>`,
    )
    .join("");
  document.title = `Evento X — ${{ inicio: "Inicio", rutina: "Entrenamiento", progreso: "Tu progreso", perfil: "Tu espacio" }[route]}`;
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
  if (action === "start") {
    if (!state.active) {
      state.active = newWorkout();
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
    main
      .querySelector(`[data-action="toggle-set"][data-index="${index}"]`)
      ?.focus({ preventScroll: true });
    toast(
      done
        ? `Serie ${index + 1} guardada. Buen trabajo.`
        : `Serie ${index + 1} desmarcada.`,
    );
  } else if (action === "next" || action === "select-exercise") {
    if (!validInputs()) return;
    storeInputs();
    if (action === "next" && state.active.exercise === EXERCISES.length - 1) {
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
  else if (action === "install") {
    if (installPrompt) {
      await installPrompt.prompt();
      installPrompt = null;
    } else
      toast(
        location.protocol === "https:" || location.hostname === "localhost"
          ? "En Chrome: menú ⋮ → Agregar a pantalla principal."
          : "La instalación requiere un enlace HTTPS. La vista previa ya funciona en el navegador.",
      );
  }
});
document
  .querySelector("#cancel-reset")
  .addEventListener("click", () =>
    document.querySelector("#reset-dialog").close(),
  );
document.querySelector("#confirm-reset").addEventListener("click", () => {
  state = newState();
  timerEnd = null;
  timerRemaining = 90;
  persist();
  document.querySelector("#reset-dialog").close();
  render();
  toast("Volviste al ejemplo inicial.");
});
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
});
window.addEventListener("hashchange", () => render({ focus: true }));
document.querySelector("#profile-link").innerHTML = icon("user");
render();
playIntro();
setInterval(updateTimer, 250);
if (!storageAvailable)
  toast("Este navegador no permite guardar tus registros.");
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
