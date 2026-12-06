import { Capacitor, registerPlugin } from "@capacitor/core";

const health = registerPlugin("HealthSteps");
const android = Capacitor.getPlatform() === "android";
let result = { status: android ? "loading" : "web" };
let busy = false;
const messages = {
  web: "Disponible en la app Android con Health Connect.",
  loading: "Consultando Health Connect…",
  unavailable: "Necesitás Android 14 o posterior con Health Connect disponible.",
  permission: "Conectá Health Connect para ver los pasos de hoy en este teléfono.",
  denied: "Podés habilitar la lectura de pasos en Ajustes → Health Connect → Permisos de aplicaciones.",
  empty: "Todavía no hay pasos registrados hoy. El total aparece cuando Health Connect recibe datos.",
  ready: "Total de hoy en Health Connect.",
  error: "No se pudo consultar Health Connect. Volvé a intentar.",
};
export function stepsCard() {
  const { status, count } = result;
  const connect = status === "permission" || status === "denied";
  return `<section class="panel daily-steps" id="steps-card" aria-label="Pasos de hoy">
    <h2 class="section-heading">Pasos de hoy</h2>
    ${status === "ready" ? `<strong class="stat-number">${Number(count).toLocaleString("es-AR")}</strong>` : ""}
    <p>${messages[status]}</p>
    ${android && !["unavailable","loading"].includes(status) ? `<button class="button secondary" data-action="steps">${connect ? "Conectar Health Connect" : "Actualizar pasos"}</button>` : ""}
  </section>`;
}
export async function refreshSteps(connect = false) {
  if (!android || busy) return;
  busy = true;
  try {
    result = await health.today({ connect });
  } catch {
    result = { status: "error" };
  } finally {
    busy = false;
    const card = document.querySelector("#steps-card");
    if (card) card.outerHTML = stepsCard();
  }
}
