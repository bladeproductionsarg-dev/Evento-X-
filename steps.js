import { Capacitor, registerPlugin } from "@capacitor/core";
import { html } from "./model.js";
import { stepStreak, stepLevel } from "./steps-streak.js";

// The native side (StepsRepository + LiveSteps) decides the state; app and widget show the same thing.
// Health Connect gives the consolidated total; the phone's step sensor adds the steps it does not hold yet,
// only while Inicio or Pasos are on screen (see StepsLedger.java for the reconciliation).
const health = registerPlugin("HealthSteps");
const android = Capacitor.getPlatform() === "android";
let result = { status: android ? "loading" : "web" };
let busy = false;
const listeners = new Set();

export const stepsState = () => result;
// callback(result, kind): kind "paint" (same structure, new numbers) or "render" (something to show changed).
export const onStepsChange = (callback) => listeners.add(callback);

// What decides the structure of the steps screens; numbers, the unsynced part and the «En vivo» chip only repaint.
const shape = (data) =>
  [data.status, Boolean(data.sensor), Boolean(data.motionGranted), Boolean(data.backgroundGranted), data.widgets ?? 0, data.motionDenied ?? false].join("|");
function changed(previous) {
  const kind = shape(previous) === shape(result) ? "paint" : "render";
  for (const callback of listeners) callback(result, kind);
}

const time = (at) =>
  at
    ? new Date(at).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false })
    : "";

// Daily goal, kept on the phone. Steps never touch the streak.
const GOAL_KEY = "evento-x:step-goal";
export const GOALS = [5000, 6000, 8000, 10000, 12000];
export function stepGoal() {
  try {
    const value = Number(localStorage.getItem(GOAL_KEY));
    return GOALS.includes(value) ? value : 8000;
  } catch {
    return 8000;
  }
}
export function setStepGoal(value) {
  try {
    if (GOALS.includes(Number(value))) localStorage.setItem(GOAL_KEY, String(value));
  } catch {}
}

// The widget draws the same ring as Inicio: it needs the goal and this week's gym days, which live in the app.
let widgetRing = "";
export function syncWidgetRing({ gymCount = 0, gymGoal = 0 } = {}) {
  if (!android) return;
  const data = { goal: stepGoal(), gymCount, gymGoal };
  const key = JSON.stringify(data);
  if (key === widgetRing) return;
  widgetRing = key;
  health.setWidgetRing(data).catch(() => (widgetRing = ""));
}

// Totals per day: Health Connect's own history when the app can read it, plus every total this app has seen.
const SEEN_DAYS_KEY = "evento-x:steps-days";
let history = {};
const dayKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
function seenDays() {
  try {
    return JSON.parse(localStorage.getItem(SEEN_DAYS_KEY)) ?? {};
  } catch {
    return {};
  }
}
function remember(data) {
  if (!["ready", "empty"].includes(data.status) || !data.day) return;
  const days = seenDays();
  days[data.day] = Number(data.count ?? 0);
  const keep = Object.keys(days).sort().slice(-62);
  try {
    localStorage.setItem(SEEN_DAYS_KEY, JSON.stringify(Object.fromEntries(keep.map((key) => [key, days[key]]))));
  } catch {}
}
export function dailySteps(count, now = new Date()) {
  const seen = seenDays();
  const today = dayKey(now);
  return Array.from({ length: count }, (_, i) => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (count - 1 - i));
    const key = dayKey(date);
    let value = history[key] ?? seen[key] ?? null;
    if (key === result.day && ["ready", "empty"].includes(result.status)) value = Number(result.count ?? 0);
    return { key, date, count: value, today: key === today };
  });
}

export function stepsView(data = result) {
  const count = Number(data.count ?? 0).toLocaleString("es-AR");
  switch (data.status) {
    case "ready":
      return {
        number: count,
        // 0.7.3 (Felipe): no explanations of how often it updates; the number speaks for itself.
        caption: "",
        short: "pasos hoy",
        tone: "ok",
      };
    case "empty":
      return { number: "0", caption: "", short: "pasos hoy", tone: "ok" };
    case "pending":
      return {
        number: "—",
        caption: data.readAt
          ? "Pendiente: todavía no se pudo leer el total de hoy."
          : "Pendiente: todavía no hay una lectura de hoy.",
        short: "lectura pendiente",
        tone: "pending",
      };
    case "permission":
      return { number: "—", caption: "Falta el permiso para leer tus pasos.", short: "tocá para conectar", tone: "warn" };
    case "unavailable":
      return { number: "—", caption: "Necesitás Android 14 o posterior con Health Connect.", short: "sin Health Connect", tone: "warn" };
    case "loading":
      return { number: "…", caption: "Consultando Health Connect…", short: "consultando", tone: "pending" };
    case "error":
      return { number: "—", caption: "No se pudo consultar Health Connect. Volvé a intentar.", short: "tocá para reintentar", tone: "warn" };
    default:
      return { number: "—", caption: "Disponible en la app Android con Health Connect.", short: "pasos en Android", tone: "pending" };
  }
}

// ---- Racha de pasos (0.7.5): days in a row with the goal reached, and the stars reached so far.
const BEST_KEY = "evento-x:steps-best-level";
export function currentStepStreak(now = new Date()) {
  const streak = stepStreak(dailySteps(62, now), stepGoal());
  let stored = 0;
  try {
    stored = Number(localStorage.getItem(BEST_KEY)) || 0;
    if (streak.bestLevel > stored) localStorage.setItem(BEST_KEY, String((stored = streak.bestLevel)));
  } catch {}
  return { ...streak, unlocked: Math.max(stored, streak.bestLevel) };
}
const STAR_NAMES = ["Estrella", "Neón", "Cristal", "Aura"];
export function stepStar(level, className = "") {
  return `<span class="step-star ${level ? `star-${level}` : "unlit"} ${className}" aria-hidden="true"><img src="./assets/pasos/pasos-${level || 1}.webp" alt="" decoding="async"/></span>`;
}
function stepStreakPanel(count, goal) {
  const streak = currentStepStreak();
  const today = count == null ? "" : streak.metToday ? "Hoy ya cumpliste la meta." : `Hoy te faltan ${fmt(Math.max(0, goal - count))} pasos para sumar un día.`;
  return `<section class="panel step-streak" data-testid="step-streak"><div class="step-streak-top"><button type="button" class="step-star-replay" data-action="replay-step-star" aria-label="Ver la animación de tu estrella"${streak.current ? "" : " disabled"}>${stepStar(streak.level, "star-hero")}</button><div><span class="eyebrow">Racha de pasos</span><strong class="step-streak-count"><b data-testid="step-streak-count">${streak.current}</b> ${streak.current === 1 ? "día seguido" : "días seguidos"}</strong><p>${streak.current ? html(today) : "Cumplí la meta de pasos para encender tu primera estrella."}</p></div></div><div class="step-stars" aria-label="Tus estrellas: ${streak.unlocked} de 4">${[1, 2, 3, 4].map((level) => (level <= streak.unlocked ? `<div class="step-star-slot ${streak.level === level ? "current" : ""}">${stepStar(level)}<span>${STAR_NAMES[level - 1]}</span></div>` : `<div class="step-star-slot locked">${stepStar(0)}<span>?</span></div>`)).join("")}</div></section>`;
}

let range = "Día";
export const setStepsRange = (value) => {
  if (["Día", "Semana", "Mes"].includes(value)) range = value;
};

const fmt = (value) => Number(value).toLocaleString("es-AR");
const LETTERS = ["D", "L", "M", "M", "J", "V", "S"];

function bars(days, goal) {
  const top = Math.max(goal * 1.25, ...days.map((day) => day.count ?? 0));
  const goalAt = (goal / top) * 100;
  const many = days.length > 10;
  return `<div class="steps-chart ${many ? "dense" : ""}" role="img" aria-label="Pasos por día: ${days.map((day) => `${day.date.getDate()}, ${day.count == null ? "sin datos" : fmt(day.count)}`).join("; ")}"><div class="chart-goal" style="--at:${goalAt.toFixed(1)}"><em>Meta ${fmt(goal)}</em></div>${days
    .map((day) => `<div class="chart-col ${day.today ? "today" : ""}"><div class="chart-track"><span class="chart-bar ${day.count == null ? "none" : day.count >= goal ? "hit" : ""}" style="height:${day.count == null ? 3 : Math.max(3, (day.count / top) * 100).toFixed(1)}%"></span></div><small>${many ? (day.date.getDate() % 5 === 0 || day.today ? day.date.getDate() : "") : LETTERS[day.date.getDay()]}</small></div>`)
    .join("")}</div>`;
}

function rangeLabel(days) {
  const opts = { day: "numeric", month: "short" };
  return `${days[0].date.toLocaleDateString("es-AR", opts)} – ${days.at(-1).date.toLocaleDateString("es-AR", opts)}`.replaceAll(".", "");
}

const RING = 2 * Math.PI * 92;
const todayCount = (data = result) => (["ready", "empty"].includes(data.status) ? Number(data.count ?? 0) : null);

// One short line about where the number comes from, only when it helps.
function sourceLine(data = result) {
  if (!["ready", "empty"].includes(data.status)) return "";
  const synced = Number(data.synced ?? data.count ?? 0);
  const pending = Number(data.pending ?? 0);
  if (pending > 0)
    return `Health Connect: ${fmt(synced)} a las ${time(data.syncedAt)} · +${fmt(pending)} del sensor, todavía sin sincronizar`;
  return data.live && data.syncedAt ? `Sincronizado con Health Connect a las ${time(data.syncedAt)}` : "";
}

function liveChip(data = result) {
  if (!["ready", "empty"].includes(data.status)) return "";
  return data.live
    ? '<span class="chip mint live-chip" data-steps="chip"><i class="live-dot" aria-hidden="true"></i>En vivo</span>'
    : '<span data-steps="chip"></span>';
}

// Invitation to the live count, in context: only where the phone has the sensor and it is not allowed yet.
function liveCard() {
  if (!result.sensor || result.motionGranted) return "";
  return '<button class="button secondary wide" data-action="steps-live">Activar pasos en vivo</button>';
}

export function renderStepsScreen() {
  const view = stepsView();
  const status = result.status;
  const needsAccess = status === "permission";
  const goal = stepGoal();
  const count = todayCount();
  const days = dailySteps(range === "Mes" ? 30 : 7);
  const known = days.filter((day) => day.count != null);
  const average = known.length ? Math.round(known.reduce((sum, day) => sum + day.count, 0) / known.length) : null;
  const hits = known.filter((day) => day.count >= goal).length;
  const best = known.reduce((top, day) => (!top || day.count > top.count ? day : top), null);
  const share = count == null ? 0 : Math.min(1, count / goal);
  const dayView = `<section class="panel steps-day" aria-label="Pasos de hoy"><div class="steps-ring"><svg viewBox="0 0 220 220" aria-hidden="true"><defs><linearGradient id="steps-mint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff3d9"/><stop offset="1" stop-color="#3fcfae"/></linearGradient></defs><circle cx="110" cy="110" r="92" fill="none" stroke="var(--ring-track)" stroke-width="18"/><circle class="live-arc" data-steps="arc" data-length="${RING.toFixed(1)}" cx="110" cy="110" r="92" fill="none" stroke="url(#steps-mint)" stroke-width="18" stroke-linecap="round" stroke-dasharray="${RING.toFixed(1)}" stroke-dashoffset="${(RING * (1 - share)).toFixed(1)}" transform="rotate(-90 110 110)" ${share > 0 ? "" : 'visibility="hidden"'}/></svg><div class="ring-center"><strong class="steps-big" data-testid="steps-count" data-steps="count" data-value="${count ?? ""}">${html(view.number)}</strong><span data-steps="goal">${count == null ? "pasos de hoy" : `de ${fmt(goal)}`}</span></div></div><p class="steps-caption" data-steps="caption" ${view.caption ? "" : "hidden"}>${html(view.caption)}</p><p class="visually-hidden" data-steps="source">${html(sourceLine())}</p><p class="visually-hidden" aria-live="polite" data-steps="announce"></p></section>`;
  const chartView = `<section class="panel steps-week"><span class="label">Promedio diario</span><div class="metric-line"><strong class="metric-big">${average == null ? "—" : fmt(average)}</strong></div><span class="label soft">${rangeLabel(days)}</span>${known.length ? bars(days, goal) : `<p class="steps-empty">${android ? "Todavía no hay días leídos. El gráfico se completa con lo que guarda Health Connect." : "El historial aparece en la app Android con Health Connect."}</p>`}</section>
    <div class="tile-row"><section class="tile"><span class="label">Hoy</span><strong class="tile-number" data-testid="steps-count" data-steps="count" data-value="${count ?? ""}">${html(view.number)}</strong><span class="label soft" data-steps="left">${count == null ? html(view.short) : count >= goal ? "Meta cumplida" : `Faltan ${fmt(goal - count)}`}</span></section><section class="tile"><span class="label">Días con meta</span><strong class="tile-number">${hits}<small> / ${days.length}</small></strong><span class="label soft">${best ? `Mejor: ${best.date.toLocaleDateString("es-AR", { weekday: "long" })}` : "Sin datos todavía"}</span></section></div>`;
  const actions = android && status !== "unavailable"
    ? `<div class="steps-actions">${needsAccess || (result.backgroundSupported && !result.backgroundGranted) ? `<button class="button primary wide" data-action="steps-connect">${needsAccess ? "Permitir leer mis pasos" : "Permitir lectura con la app cerrada"}</button>` : ""}</div>`
    : "";
  const background = ""; // 0.7.3: no «se actualiza cada 30 minutos» line.
  const widget = !android
    ? ""
    : `<section class="panel widget-card"><div class="widget-preview" aria-hidden="true"><svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="var(--ring-track)" stroke-width="5"/><circle data-steps="mini-arc" data-length="119.4" cx="23" cy="23" r="19" fill="none" stroke="#5ee6c4" stroke-width="5" stroke-linecap="round" stroke-dasharray="119.4" stroke-dashoffset="${(119.4 * (1 - share)).toFixed(1)}" transform="rotate(-90 23 23)"/></svg><span data-steps="count" data-value="${count ?? ""}">${html(view.number)}</span></div><div><h2>Widget de pasos</h2>${result.widgets ? `<p>Tenés ${result.widgets === 1 ? "un widget" : `${result.widgets} widgets`} «Pasos de hoy» en la pantalla principal.</p>` : `<p>Mantené presionada la pantalla principal, tocá <strong>Widgets</strong> y buscá <strong>Evento X</strong>.</p>${result.pinSupported ? '<button class="button text" data-action="steps-pin">Agregar widget «Pasos de hoy»</button>' : ""}`}</div></section>`;
  return `<div class="screen-title-row"><h1 class="page-heading">Pasos</h1>${liveChip()}</div>
    <div class="segmented" role="group" aria-label="Período de los pasos">${["Día", "Semana", "Mes"].map((item) => `<button class="segment" data-action="steps-range" data-range="${item}" aria-pressed="${range === item}">${item}</button>`).join("")}</div>
    ${range === "Día" ? dayView : chartView}
    ${android || count != null ? stepStreakPanel(count, goal) : ""}
    ${liveCard()}
    ${actions}
    ${needsAccess ? `<section class="panel steps-help" id="steps-permission"><h2 class="section-heading">¿Para qué es el permiso?</h2><p class="tiny">Evento X lee el <strong>total de pasos por día</strong> que guarda Health Connect (lo cargan tu Pixel, Fitbit u otras apps). Con «lectura en segundo plano» el widget se mantiene al día con la app cerrada. No guardamos tus recorridos ni enviamos datos a ningún servidor.</p><button class="button text wide" data-action="steps-settings">Abrir permisos de Health Connect</button></section>` : ""}
    ${background}${widget}
    <label class="goal-row"><span>Meta diaria</span><select class="text-input" data-action-change="steps-goal" aria-label="Meta diaria de pasos">${GOALS.map((value) => `<option value="${value}" ${value === goal ? "selected" : ""}>${fmt(value)} pasos</option>`).join("")}</select></label>
    <p class="field-hint">Caminar suma días a tu racha de pasos. La racha del gimnasio depende solo de la llegada.</p>
    ${android && !needsAccess ? '<button class="button text wide" data-action="steps-settings">Permisos de Health Connect</button>' : ""}`;
}

// ---- Painting new numbers in place: no re-render, so scroll, focus and the chosen tab stay put.
const reduceMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const tweens = new WeakMap();
function tweenNumber(element, target) {
  const from = Number(element.dataset.value);
  element.dataset.value = String(target);
  const write = (value) => (element.textContent = fmt(Math.round(value)));
  cancelAnimationFrame(tweens.get(element));
  if (!Number.isFinite(from) || element.dataset.value === "" || target <= from || reduceMotion()) return write(target);
  // Android may hand over several steps at once: the number travels to the value it received, never past it.
  const duration = Math.min(900, 160 + (target - from) * 40);
  const started = performance.now();
  const frame = (now) => {
    const t = Math.min(1, (now - started) / duration);
    write(from + (target - from) * (1 - (1 - t) ** 3));
    if (t < 1) tweens.set(element, requestAnimationFrame(frame));
  };
  tweens.set(element, requestAnimationFrame(frame));
}

let announced = 0;
export function paintSteps(root, data = result) {
  const count = todayCount(data);
  const goal = stepGoal();
  const view = stepsView(data);
  for (const element of root.querySelectorAll('[data-steps="chip"]')) {
    const chip = liveChip(data);
    if (chip && element.outerHTML !== chip) element.outerHTML = chip;
  }
  for (const element of root.querySelectorAll(".activity-ring")) element.classList.toggle("is-live", Boolean(data.live));
  for (const element of root.querySelectorAll('[data-steps="count"]')) {
    if (count == null) {
      element.dataset.value = "";
      element.textContent = view.number;
    } else tweenNumber(element, count);
  }
  const share = count == null ? 0 : Math.min(1, count / goal);
  for (const arc of root.querySelectorAll('[data-steps="arc"], [data-steps="mini-arc"], [data-steps="ring-steps"]')) {
    const length = Number(arc.dataset.length);
    arc.setAttribute("stroke-dashoffset", (length * (1 - share)).toFixed(1));
    if (share > 0) arc.removeAttribute("visibility");
    else arc.setAttribute("visibility", "hidden");
  }
  for (const element of root.querySelectorAll('[data-steps="caption"]')) {
    element.textContent = view.caption;
    element.hidden = !view.caption;
  }
  for (const element of root.querySelectorAll('[data-steps="source"]')) element.textContent = sourceLine(data);
  for (const element of root.querySelectorAll('[data-steps="share"]')) element.textContent = count == null ? "—" : `${Math.round(share * 100)}%`;
  for (const element of root.querySelectorAll('[data-steps="left"]'))
    element.textContent = count == null ? view.short : count >= goal ? "Meta cumplida" : `Faltan ${fmt(goal - count)}`;
  for (const element of root.querySelectorAll('[data-steps="ring-label"]'))
    element.setAttribute("aria-label", `Pasos de hoy: ${view.number}${count == null ? "" : ` de ${fmt(goal)}`}. ${element.dataset.rest ?? ""}`.trim());
  // Screen readers hear the number every 100 steps, not every step.
  const announce = root.querySelector('[data-steps="announce"]');
  if (announce && count != null && Math.floor(count / 100) !== Math.floor(announced / 100)) {
    announce.textContent = `${fmt(count)} pasos`;
    announced = count;
  }
}

// The 30-day history is separate from today's number: walking never asks for it again. It is read when Pasos
// opens (at most every 10 minutes), when the day changes, or on request.
let historyAt = 0;
let historyDay = "";
export async function loadHistory({ force = false } = {}) {
  if (!android || !["ready", "empty"].includes(result.status)) return false;
  const today = dayKey(new Date());
  if (!force && historyDay === today && Date.now() - historyAt < 10 * 60000) return false;
  try {
    const answer = await health.history({ days: 30 });
    history = Object.fromEntries((answer.days ?? []).map((item) => [item.day, Number(item.count ?? 0)]));
    historyAt = Date.now();
    historyDay = today;
    return true;
  } catch {
    // Older builds or a refused read: the chart uses the totals this app has seen.
    return false;
  }
}

function accept(next) {
  const previous = result;
  result = { ...result, ...next };
  if (!("count" in next) && !["ready", "empty"].includes(result.status)) delete result.count;
  remember(result);
  changed(previous);
}

/** Today's total from Health Connect, reconciled with the sensor stretches. Never reads the history. */
export async function refreshSteps({ connect = false, cachedOnly = false } = {}) {
  if (!android || busy) return result;
  busy = true;
  try {
    if (cachedOnly) accept(await health.cached());
    else accept(connect ? await health.requestAccess() : await health.today());
  } catch {
    accept({ status: "error" });
  } finally {
    busy = false;
  }
  return result;
}

// ---- Live count while Inicio or Pasos are on screen.
let liveWanted = false;
let liveListener = null;
export async function setStepsVisible(visible) {
  if (!android || visible === liveWanted) return;
  liveWanted = visible;
  try {
    if (!liveListener)
      liveListener = await health.addListener("live", (data) => {
        if (liveWanted) accept(data);
      });
    accept(await (visible ? health.startLive() : health.stopLive()));
  } catch {
    // Older native side: Health Connect alone keeps working.
  }
}

/** Asks for "Actividad física" from the steps card, then starts the live count if allowed. */
export async function enableLiveSteps() {
  if (!android) return result;
  try {
    const answer = await health.requestMotion();
    liveWanted = true;
    accept({ ...answer, motionDenied: Boolean(answer.denied) });
  } catch {}
  return result;
}

export async function openStepsSettings() {
  if (android) await health.openSettings();
}

export async function pinStepsWidget() {
  if (!android) return false;
  return (await health.pinWidget()).requested;
}

export async function launchRoute(callback) {
  if (!android) return null;
  await health.addListener("route", ({ route }) => callback(route));
  return (await health.takeLaunchRoute()).route ?? null;
}
