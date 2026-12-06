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

export function stepsView(data = result) {
  const count = Number(data.count ?? 0).toLocaleString("es-AR");
  switch (data.status) {
    case "ready":
      return { number: count, caption: `Actualizado ${time(data.readAt)}`, tone: "ok" };
    case "empty":
      return { number: "0", caption: `Health Connect todavía no tiene pasos de hoy · ${time(data.readAt)}`, tone: "ok" };
    case "pending":
      return {
        number: "—",
        caption: data.readAt
          ? "Pendiente: todavía no se pudo leer el total de hoy."
          : "Pendiente: todavía no hay una lectura de hoy.",
        tone: "pending",
      };
    case "permission":
      return { number: "—", caption: "Falta el permiso para leer tus pasos.", tone: "warn" };
    case "unavailable":
      return { number: "—", caption: "Necesitás Android 14 o posterior con Health Connect.", tone: "warn" };
    case "loading":
      return { number: "…", caption: "Consultando Health Connect…", tone: "pending" };
    case "error":
      return { number: "—", caption: "No se pudo consultar Health Connect. Volvé a intentar.", tone: "warn" };
    default:
      return { number: "—", caption: "Disponible en la app Android con Health Connect.", tone: "pending" };
  }
}

export function stepsCard({ prominent = false } = {}) {
  const view = stepsView();
  const needsAccess = result.status === "permission";
  return `<a class="panel daily-steps ${prominent ? "prominent" : ""} tone-${view.tone}" id="steps-card" href="#pasos" aria-label="Pasos de hoy: ${html(view.number)}. ${html(view.caption)}">
    <span class="eyebrow">PASOS DE HOY</span>
    <strong class="stat-number steps-number">${html(view.number)}</strong>
    <p>${html(view.caption)}</p>
    ${needsAccess ? '<span class="steps-cta">Conectar Health Connect →</span>' : '<span class="steps-cta muted">No modifican tu racha</span>'}
  </a>`;
}

export function renderStepsScreen() {
  const view = stepsView();
  const status = result.status;
  const needsAccess = status === "permission";
  const background = result.backgroundGranted
    ? '<p class="steps-row ok">✓ Lectura con la app cerrada permitida. El widget se actualiza cada 30 minutos aproximadamente.</p>'
    : result.backgroundSupported
      ? '<p class="steps-row warn">Sin lectura en segundo plano: el widget muestra el último total y se actualiza cuando abrís Evento X.</p>'
      : "";
  const widget = !android
    ? ""
    : result.widgets
      ? `<p class="steps-row ok">✓ Tenés ${result.widgets === 1 ? "un widget" : `${result.widgets} widgets`} «Pasos de hoy» en la pantalla principal.</p>`
      : `<section class="panel steps-help"><h2 class="section-heading">Widget en tu pantalla principal</h2>${result.pinSupported ? '<button class="button secondary wide" data-action="steps-pin">Agregar widget «Pasos de hoy»</button>' : ""}<ol class="tiny muted"><li>Mantené presionado un espacio vacío de la pantalla principal.</li><li>Tocá <strong>Widgets</strong> y buscá <strong>Evento X</strong>.</li><li>Arrastrá <strong>Pasos de hoy</strong> a donde quieras.</li></ol></section>`;
  return `<div class="workout-bar"><a href="#inicio" class="icon-button" aria-label="Volver al inicio">←</a><h1>Pasos</h1><span></span></div>
    <section class="panel steps-hero tone-${view.tone}" aria-live="polite"><span class="eyebrow">PASOS DE HOY</span><strong class="steps-big" data-testid="steps-count">${html(view.number)}</strong><p>${html(view.caption)}</p>
      ${android && status !== "unavailable" ? `<div class="steps-actions">${needsAccess || (result.backgroundSupported && !result.backgroundGranted) ? `<button class="button primary wide" data-action="steps-connect">${needsAccess ? "Permitir leer mis pasos" : "Permitir lectura con la app cerrada"}</button>` : ""}${needsAccess ? "" : '<button class="button secondary wide" data-action="steps-refresh">Actualizar ahora</button>'}</div>` : ""}
    </section>
    ${needsAccess ? `<section class="panel steps-help" id="steps-permission"><h2 class="section-heading">¿Para qué es el permiso?</h2><p class="tiny">Evento X lee solo el <strong>total de pasos de hoy</strong> que guarda Health Connect (lo cargan tu Pixel, Fitbit u otras apps). Con «lectura en segundo plano» el widget se mantiene al día con la app cerrada. No guardamos tus recorridos ni enviamos datos a ningún servidor.</p><button class="button text wide" data-action="steps-settings">Abrir permisos de Health Connect</button></section>` : ""}
    ${background}${widget}
    <p class="field-hint">Caminar suma pasos, pero no acredita asistencias: tu racha depende solo de la llegada al gimnasio.</p>
    ${android && !needsAccess ? '<button class="button text wide" data-action="steps-settings">Permisos de Health Connect</button>' : ""}`;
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
