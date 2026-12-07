import { Capacitor, registerPlugin } from "@capacitor/core";
import { html } from "./model.js";

// The native side (StepsRepository) decides the state; app and widget show the same thing.
const health = registerPlugin("HealthSteps");
const android = Capacitor.getPlatform() === "android";
let result = { status: android ? "loading" : "web" };
let busy = false;
const listeners = new Set();

export const stepsState = () => result;
export const onStepsChange = (callback) => listeners.add(callback);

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
    if (key === today && ["ready", "empty"].includes(result.status) && result.day === today) value = Number(result.count ?? 0);
    return { key, date, count: value, today: key === today };
  });
}

export function stepsView(data = result) {
  const count = Number(data.count ?? 0).toLocaleString("es-AR");
  switch (data.status) {
    case "ready":
      return { number: count, caption: `Actualizado ${time(data.readAt)}`, short: "pasos hoy", tone: "ok" };
    case "empty":
      return { number: "0", caption: `Health Connect todavía no tiene pasos de hoy · ${time(data.readAt)}`, short: "pasos hoy", tone: "ok" };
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

let range = "Semana";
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

export function renderStepsScreen() {
  const view = stepsView();
  const status = result.status;
  const needsAccess = status === "permission";
  const goal = stepGoal();
  const count = ["ready", "empty"].includes(status) ? Number(result.count ?? 0) : null;
  const days = dailySteps(range === "Mes" ? 30 : 7);
  const known = days.filter((day) => day.count != null);
  const average = known.length ? Math.round(known.reduce((sum, day) => sum + day.count, 0) / known.length) : null;
  const hits = known.filter((day) => day.count >= goal).length;
  const best = known.reduce((top, day) => (!top || day.count > top.count ? day : top), null);
  const share = count == null ? 0 : Math.min(1, count / goal);
  const ring = 2 * Math.PI * 92;
  const dayView = `<section class="panel steps-day" aria-live="polite"><div class="steps-ring"><svg viewBox="0 0 220 220" aria-hidden="true"><defs><linearGradient id="steps-mint" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ff3d9"/><stop offset="1" stop-color="#3fcfae"/></linearGradient></defs><circle cx="110" cy="110" r="92" fill="none" stroke="var(--ring-track)" stroke-width="18"/>${share > 0 ? `<circle cx="110" cy="110" r="92" fill="none" stroke="url(#steps-mint)" stroke-width="18" stroke-linecap="round" stroke-dasharray="${ring.toFixed(1)}" stroke-dashoffset="${(ring * (1 - share)).toFixed(1)}" transform="rotate(-90 110 110)"/>` : ""}</svg><div class="ring-center"><strong class="steps-big" data-testid="steps-count">${html(view.number)}</strong><span>${count == null ? "pasos de hoy" : `de ${fmt(goal)}`}</span></div></div><p class="steps-caption">${html(view.caption)}</p></section>`;
  const chartView = `<section class="panel steps-week" aria-live="polite"><span class="label">Promedio diario</span><div class="metric-line"><strong class="metric-big">${average == null ? "—" : fmt(average)}</strong></div><span class="label soft">${rangeLabel(days)}</span>${known.length ? bars(days, goal) : `<p class="steps-empty">${android ? "Todavía no hay días leídos. El gráfico se completa con lo que guarda Health Connect." : "El historial aparece en la app Android con Health Connect."}</p>`}</section>
    <div class="tile-row"><section class="tile"><span class="label">Hoy</span><strong class="tile-number" data-testid="steps-count">${html(view.number)}</strong><span class="label soft">${count == null ? html(view.short) : count >= goal ? "Meta cumplida" : `Faltan ${fmt(goal - count)}`}</span></section><section class="tile"><span class="label">Días con meta</span><strong class="tile-number">${hits}<small> / ${days.length}</small></strong><span class="label soft">${best ? `Mejor: ${best.date.toLocaleDateString("es-AR", { weekday: "long" })}` : "Sin datos todavía"}</span></section></div>`;
  const actions = android && status !== "unavailable"
    ? `<div class="steps-actions">${needsAccess || (result.backgroundSupported && !result.backgroundGranted) ? `<button class="button primary wide" data-action="steps-connect">${needsAccess ? "Permitir leer mis pasos" : "Permitir lectura con la app cerrada"}</button>` : ""}${needsAccess ? "" : '<button class="button secondary wide" data-action="steps-refresh">Actualizar ahora</button>'}</div>`
    : "";
  const background = result.backgroundGranted
    ? '<p class="steps-row ok">✓ Lectura con la app cerrada permitida. El widget se actualiza cada 30 minutos aproximadamente.</p>'
    : result.backgroundSupported
      ? '<p class="steps-row warn">Sin lectura en segundo plano: el widget muestra el último total y se actualiza cuando abrís Evento X.</p>'
      : "";
  const widget = !android
    ? ""
    : `<section class="panel widget-card"><div class="widget-preview" aria-hidden="true"><svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="var(--ring-track)" stroke-width="5"/><circle cx="23" cy="23" r="19" fill="none" stroke="#5ee6c4" stroke-width="5" stroke-linecap="round" stroke-dasharray="119.4" stroke-dashoffset="${(119.4 * (1 - share)).toFixed(1)}" transform="rotate(-90 23 23)"/></svg><span>${html(view.number)}</span></div><div><h2>Widget de pasos</h2>${result.widgets ? `<p>Tenés ${result.widgets === 1 ? "un widget" : `${result.widgets} widgets`} «Pasos de hoy» en la pantalla principal.</p>` : `<p>Mantené presionada la pantalla principal, tocá <strong>Widgets</strong> y buscá <strong>Evento X</strong>.</p>${result.pinSupported ? '<button class="button text" data-action="steps-pin">Agregar widget «Pasos de hoy»</button>' : ""}`}</div></section>`;
  return `<div class="screen-title-row"><h1 class="page-heading">Pasos</h1>${count != null ? `<span class="chip mint">${html(view.caption)}</span>` : ""}</div>
    <div class="segmented" role="group" aria-label="Período de los pasos">${["Día", "Semana", "Mes"].map((item) => `<button class="segment" data-action="steps-range" data-range="${item}" aria-pressed="${range === item}">${item}</button>`).join("")}</div>
    ${range === "Día" ? dayView : chartView}
    ${actions}
    ${needsAccess ? `<section class="panel steps-help" id="steps-permission"><h2 class="section-heading">¿Para qué es el permiso?</h2><p class="tiny">Evento X lee el <strong>total de pasos por día</strong> que guarda Health Connect (lo cargan tu Pixel, Fitbit u otras apps). Con «lectura en segundo plano» el widget se mantiene al día con la app cerrada. No guardamos tus recorridos ni enviamos datos a ningún servidor.</p><button class="button text wide" data-action="steps-settings">Abrir permisos de Health Connect</button></section>` : ""}
    ${background}${widget}
    <label class="goal-row"><span>Meta diaria</span><select class="text-input" data-action-change="steps-goal" aria-label="Meta diaria de pasos">${GOALS.map((value) => `<option value="${value}" ${value === goal ? "selected" : ""}>${fmt(value)} pasos</option>`).join("")}</select></label>
    <p class="field-hint">Caminar suma pasos, pero no acredita asistencias: tu racha depende solo de la llegada al gimnasio.</p>
    ${android && !needsAccess ? '<button class="button text wide" data-action="steps-settings">Permisos de Health Connect</button>' : ""}`;
}

async function loadHistory() {
  try {
    const answer = await health.history({ days: 30 });
    history = Object.fromEntries((answer.days ?? []).map((item) => [item.day, Number(item.count ?? 0)]));
  } catch {
    // Older builds or a refused read: the chart uses the totals this app has seen.
  }
}

function changed() {
  for (const callback of listeners) callback(result);
}

export async function refreshSteps({ connect = false, cachedOnly = false } = {}) {
  if (!android || busy) return result;
  busy = true;
  try {
    if (cachedOnly) result = await health.cached();
    else result = connect ? await health.requestAccess() : await health.today();
    remember(result);
    if (!cachedOnly && ["ready", "empty"].includes(result.status)) await loadHistory();
  } catch {
    result = { ...result, status: "error" };
  } finally {
    busy = false;
    changed();
  }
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
