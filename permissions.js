import { registerPlugin } from "@capacitor/core";
import { isNative } from "./native.js";
import { refreshSteps, openStepsSettings } from "./steps.js";
import { escapeHTML } from "./streak-ui.js";

// 0.7.1: Evento X records on its own (arrival at the gym, steps, the widget at midnight). On Android the app
// asks for everything that needs before anything else, in one screen, and keeps asking while something is missing.
const AppPermissions = registerPlugin("AppPermissions");

const ITEMS = [
  {
    id: "location",
    title: "Ubicación precisa",
    detail: "Para reconocer tu gimnasio cuando llegás.",
    button: "Permitir ubicación",
  },
  {
    id: "background",
    title: "Ubicación siempre",
    detail: "Para registrar la llegada con la app cerrada. En la pantalla de Android elegí «Permitir siempre».",
    button: "Elegir «Permitir siempre»",
  },
  {
    id: "locationOn",
    title: "Ubicación del teléfono encendida",
    detail: "Sin ella Android no puede avisar la llegada.",
    button: "Encender la ubicación",
  },
  {
    id: "health",
    title: "Health Connect",
    detail: "Para contar tus pasos de hoy, también con la app cerrada.",
    button: "Permitir leer mis pasos",
  },
  {
    id: "motion",
    title: "Actividad física",
    detail: "Para sumar los pasos en vivo mientras mirás la app.",
    button: "Permitir actividad física",
  },
  {
    id: "notifications",
    title: "Notificaciones",
    detail: "Para avisarte la llegada, la meta de pasos, el día completo y el recordatorio de las 20:00, y ver el entrenamiento con el teléfono bloqueado.",
    button: "Permitir notificaciones",
  },
  {
    id: "battery",
    title: "Sin restricción de batería",
    detail: "Para que Android no frene la detección de llegada ni los pasos.",
    button: "Quitar la restricción",
  },
  {
    id: "alarms",
    title: "Alarmas exactas",
    detail: "Para que el widget cambie de día justo a la medianoche.",
    button: "Permitir alarmas",
  },
];

let status = null;
let listeners = [];
const asked = new Set();
let busy = false;

const granted = (item, data) =>
  item.id === "health" ? !data.healthAvailable || (data.health && data.healthBackground) : data[item.id] !== false;

/** The items still missing, in the order they are asked. Health Connect only counts where the phone has it. */
export function missingPermissions(data = status) {
  if (!data) return [];
  return ITEMS.filter((item) => !granted(item, data)).map((item) => item.id);
}

/** True while the app must show the permissions screen instead of everything else. */
export const permissionsGateOpen = () => isNative && missingPermissions().length > 0;

function accept(next) {
  const before = permissionsGateOpen();
  const previous = JSON.stringify(status);
  status = { ...next };
  delete status.settingsOpened;
  if (JSON.stringify(status) !== previous || before !== permissionsGateOpen()) listeners.forEach((callback) => callback(status, before));
}

export async function checkPermissions() {
  if (!isNative) return null;
  try {
    accept(await AppPermissions.check());
  } catch {}
  return status;
}

/** callback(status, wasOpen) runs each time something changes (also on return from Android's settings). */
export async function watchPermissions(callback) {
  listeners.push(callback);
  if (!isNative) return;
  await AppPermissions.addListener("changed", accept);
  await checkPermissions();
}

export async function requestPermission(kind) {
  if (!isNative || busy) return;
  busy = true;
  try {
    // A permission Android stopped offering (denied twice) is changed in the app's settings.
    if (kind === "health") {
      if (asked.has(kind)) await openStepsSettings();
      else await refreshSteps({ connect: true });
    } else {
      const settings = asked.has(kind) && ["location", "background", "motion"].includes(kind);
      accept(await AppPermissions.request({ kind: settings ? "settings" : kind }));
    }
    asked.add(kind);
  } finally {
    busy = false;
    await checkPermissions();
  }
}

export function renderPermissionsGate(data = status) {
  const missing = missingPermissions(data);
  const items = ITEMS.filter((item) => item.id !== "health" || data?.healthAvailable);
  const next = ITEMS.find((item) => item.id === missing[0]);
  const done = items.length - missing.length;
  return `<section class="permissions-gate" data-testid="permissions-gate" aria-labelledby="gate-title">
    <span class="eyebrow">Antes de empezar · ${done} de ${items.length}</span>
    <h1 class="page-heading" id="gate-title">Evento X registra todo solo</h1>
    <p class="gate-lead">Tu llegada al gimnasio y tus pasos se guardan sin que toques nada. Para eso Android necesita estos permisos. Todo queda en tu teléfono: no se guardan recorridos.</p>
    <ol class="panel gate-list">${items
      .map((item) => {
        const ok = !missing.includes(item.id);
        return `<li class="gate-item ${ok ? "is-granted" : ""}" data-permission="${item.id}"><span class="gate-check" aria-hidden="true">${ok ? "✓" : ""}</span><div><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.detail)}</small></div>${ok ? '<span class="gate-ok">Listo</span>' : `<button type="button" class="button secondary gate-button" data-action="grant-permission" data-kind="${item.id}" aria-label="Permitir: ${escapeHTML(item.title)}">Permitir</button>`}</li>`;
      })
      .join("")}</ol>
    ${next ? `<button type="button" class="button primary wide gate-next" data-action="grant-permission" data-kind="${next.id}">${escapeHTML(next.button)}</button>` : ""}
    <p class="field-hint">Si Android ya no muestra la pregunta, se abren los ajustes de Evento X: activalo ahí y volvé.</p>
  </section>`;
}
