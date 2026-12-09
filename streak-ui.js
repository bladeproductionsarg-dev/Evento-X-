import { WEEKDAYS, streakStats, flameLevel, streakTimeline, timelineText } from "./streak.js";
import { isNative } from "./native.js";
export const escapeHTML = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
// The streak is shown with the emblem as each fire video leaves it (white, neon, intense, glitch): the same
// look as the arrival moments (assets/racha, cut from the last frame of each video). If one is missing, the logo.
export function flame(days, className = "") {
  const level = flameLevel(days);
  const src = days ? `./assets/racha/fuego-${level.id}.webp` : "./assets/emblema.webp";
  const img = (extra = "") => `<img class="ember ${extra}" src="${src}" alt="" decoding="async" data-fallback="./assets/emblema.webp"/>`;
  return `<span class="streak-flame streak-emblem level-${level.id} ${days ? "" : "unlit"} ${className}" aria-hidden="true"><i class="ember-glow"></i>${img()}${level.id === 4 && days ? img("glitch-a") + img("glitch-b") : ""}${level.id >= 3 && days ? '<i class="ember-sparks"></i>' : ""}</span>`;
}
export function streakTile(streak, reason) {
  const stats = streakStats(streak);
  return `<a class="panel streak-home reason-${reason?.kind ?? stats.status}" href="#racha" aria-label="Abrir mi racha"><div class="streak-home-icon">${flame(stats.current)}</div><div><span class="eyebrow">Tu racha · ${stats.current} ${stats.current === 1 ? "asistencia" : "asistencias"}</span><h2 class="reason-title">${escapeHTML(reason?.title ?? "")}</h2><p>${escapeHTML(reason?.detail ?? "")}</p></div><span class="streak-open" aria-hidden="true">↗</span></a>`;
}
export function reasonCard(reason, location, native) {
  const action =
    reason.kind === "permission"
      ? location.preciseGranted
        ? '<button class="button primary wide" data-action="enable-background">Permitir ubicación siempre</button>'
        : '<button class="button primary wide" data-action="verify-gym">Permitir ubicación precisa</button>'
      : ["waiting", "imprecise"].includes(reason.kind)
        ? '<button class="button secondary wide" data-action="verify-gym">Verificar mi ubicación ahora</button>'
        : "";
  return `<section class="panel reason-card reason-${reason.kind}" aria-live="polite" data-testid="streak-reason"><span class="reason-dot" aria-hidden="true"></span><div><h2>${escapeHTML(reason.title)}</h2><p>${escapeHTML(reason.detail)}</p>${native || reason.kind !== "permission" ? action : ""}</div></section>`;
}
// «¿Por qué cambió mi racha?»: the last days in one line each.
export function streakHistory(streak, evidence = [], now = new Date()) {
  const rows = streakTimeline(streak, evidence, now, 10);
  if (!rows.length) return "";
  return `<section class="streak-section" aria-labelledby="why-title"><div class="section-row"><h2 class="section-heading" id="why-title">¿Por qué cambió mi racha?</h2></div><ol class="panel streak-why" data-testid="streak-why">${rows
    .map((row) => {
      const text = timelineText(row);
      return `<li class="why-${row.kind}"><span class="why-dot" aria-hidden="true"></span><div><strong>${escapeHTML(text.day)}</strong> · ${escapeHTML(text.what)}${text.effect ? `<small>${escapeHTML(text.effect)}</small>` : ""}</div></li>`;
    })
    .join("")}</ol><p class="field-hint">Una falta solo se atribuye a un permiso o a la precisión cuando quedó registrado ese mismo día. Evento X guarda la fecha y la hora de cada llegada, nunca recorridos.</p></section>`;
}
export function renderStreak(streak, location, draft, reason, { native = isNative, routineDays = [], evidence = [] } = {}) {
  const stats = streakStats(streak);
  const gym = location.gym;
  const next = stats.level.next;
  const progress = next
    ? Math.min(100, Math.round((stats.current / next) * 100))
    : 100;
  const configured = streak.schedules.length > 0;
  return `<div class="screen-title-row"><div><span class="eyebrow">La constancia toma forma</span><h1 class="page-heading">Tu racha</h1></div><span class="tag">${stats.status === "recorded" ? "Encendida" : stats.current ? "En marcha" : "Por encender"}</span></div>
    <section class="panel streak-hero" aria-label="Racha actual"><button type="button" class="flame-replay" data-action="replay-flame" aria-label="Ver la animación de tu fuego"${stats.current ? "" : " disabled"}>${flame(stats.current, "flame-hero")}</button><div class="streak-count"><strong data-testid="streak-count">${stats.current}</strong><span>${stats.current === 1 ? "asistencia consecutiva" : "asistencias consecutivas"}</span></div><h2>${stats.current ? stats.level.name : "Todo empieza con una visita."}</h2><p>${stats.current ? stats.level.label : "El fuego se enciende con tu primera llegada al gimnasio en un día programado."}</p><div class="streak-best"><span>Mejor racha <strong>${stats.best}</strong></span><span>Total de asistencias <strong>${stats.total}</strong></span></div></section>
    ${reasonCard(reason, location, native)}
    <section class="streak-section"><div class="section-row"><h2 class="section-heading">Esta semana</h2><span class="tiny muted">${stats.weekCount} / ${stats.weekGoal} asistencias</span></div><div class="panel attendance-week">${stats.week.map((day) => `<div class="attendance-day ${day.today ? "is-today" : ""}"><span>${day.short}</span><span class="attendance-circle ${day.done ? "done" : day.missed ? "missed" : day.planned ? "planned" : "rest"}" aria-label="${day.name}, ${day.done ? "asistencia confirmada" : day.missed ? "asistencia pendiente no registrada" : day.planned ? "programado" : "descanso"}">${day.done ? "✓" : day.missed ? "×" : day.date}</span></div>`).join("")}</div><p class="field-hint">Los descansos no cortan la racha. Si termina un día programado sin asistencia, volvés a cero.</p></section>
    ${streakHistory(streak, evidence)}
    <section class="streak-section"><div class="section-row"><h2 class="section-heading">Tu fuego evoluciona</h2><span class="tiny muted">${next ? `${stats.current} / ${next}` : "Nivel máximo"}</span></div><div class="panel evolution"><div class="flame-levels">${[1, 21, 41, 60].map((days, index) => `<div class="flame-level ${stats.level.id === index + 1 && stats.current ? "current" : ""}">${flame(days)}<strong>${["1–20", "21–40", "41–59", "60+"][index]}</strong><span>${["Blanco", "Neón", "Intenso", "Glitch"][index]}</span></div>`).join("")}</div><div class="track"><span style="width:${progress}%"></span></div><p>${next ? `${Math.max(0, next - stats.current)} asistencias para el siguiente fuego.` : "Sesenta asistencias. El fuego ya tiene tu historia."}</p></div></section>
    <section class="streak-section" aria-labelledby="plan-title"><div class="section-row"><h2 class="section-heading" id="plan-title">Configurá tu racha</h2><span class="tag">Tu plan</span></div><form id="schedule-form" class="panel streak-form"><label class="field-label">¿Cuántos días por semana?</label><div class="frequency-options" role="group" aria-label="Días por semana">${[1, 2, 3, 4, 5, 6, 7].map((count) => `<button type="button" data-action="streak-frequency" data-count="${count}" aria-pressed="${draft.count === count}" aria-label="${count} ${count === 1 ? "día" : "días"} por semana">${count}</button>`).join("")}</div><span class="field-label">Elegí tus días</span><div class="weekday-options" role="group" aria-label="Días de entrenamiento">${WEEKDAYS.map((day) => `<button type="button" data-action="streak-weekday" data-day="${day.id}" aria-pressed="${draft.weekdays.includes(day.id)}" aria-label="${day.name}">${day.short}</button>`).join("")}</div><p class="field-hint">${draft.weekdays.length} de ${draft.count} días elegidos.${configured ? " Los cambios se aplican desde mañana y conservan tu historial." : " El calendario empieza hoy, sin penalizar días anteriores."}</p>${routineDays.length && routineDays.join() !== draft.weekdays.join() ? `<button type="button" class="button text wide" data-action="streak-use-routines" data-days="${routineDays.join(",")}">Usar los días de mis rutinas (${routineDays.map((id) => WEEKDAYS.find((day) => day.id === id).short).join(" ")})</button>` : ""}<button type="submit" class="button primary wide">Guardar mis días</button></form></section>
    <section class="streak-section" aria-labelledby="gym-title"><div class="section-row"><h2 class="section-heading" id="gym-title">Mi gimnasio</h2><span class="tag">Ubicación</span></div><div class="panel gym-status"><div class="gym-status-title"><span class="gym-pin">⌖</span><div><h3>${gym ? escapeHTML(gym.name) : "Elegí dónde empieza tu racha"}</h3><p>${gym ? `Radio de detección: ${numberRadius(gym.radius)} metros` : "La asistencia se confirma con la ubicación del teléfono."}</p></div></div>${gym ? `<div class="zone-preview" aria-label="Zona circular de detección del gimnasio"><span class="zone-orbit"></span><span class="zone-center">⌖</span><span class="zone-label">${numberRadius(gym.radius)} m</span></div><button class="button primary wide" data-action="verify-gym" ${!configured ? "disabled" : ""}>Verificar mi ubicación</button>${!configured ? '<p class="field-hint">Primero guardá tus días de entrenamiento.</p>' : ""}<p class="location-feedback" role="status">${escapeHTML(location.feedback || (stats.status === "recorded" ? "Asistencia de hoy confirmada." : "Una sola asistencia por día, aunque entres varias veces."))}</p><div class="background-row"><div><strong>Con la app cerrada</strong><p>${location.trackingActive ? "Detección automática activada." : "Activá la ubicación siempre para registrar al llegar."}</p></div><button class="button secondary" data-action="${location.trackingActive || gym.enabled ? "disable-background" : "enable-background"}">${location.trackingActive || gym.enabled ? "Desactivar" : "Activar"}</button></div>${!location.locationEnabled ? '<p class="field-hint location-alert">La ubicación del teléfono está apagada.</p>' : ""}` : ""}<details ${gym ? "" : "open"}><summary>${gym ? "Cambiar ubicación del gimnasio" : "Guardar mi gimnasio"}</summary><form id="gym-form" class="gym-form"><label class="field-label" for="gym-name">Nombre del gimnasio</label><input id="gym-name" name="gym-name" class="text-input" maxlength="60" required value="${escapeHTML(draft.gym.name)}" autocomplete="off"/><button type="button" class="button primary wide" data-action="map-gym">Buscar en el mapa</button><button type="button" class="button secondary wide" data-action="locate-gym">⌖ Usar mi ubicación actual</button>${placeSummary(draft.gym)}<input type="hidden" name="latitude" value="${draft.gym.latitude ?? ""}"/><input type="hidden" name="longitude" value="${draft.gym.longitude ?? ""}"/><label class="field-label" for="gym-radius">Radio de detección</label><select class="text-input" id="gym-radius" name="radius">${[100, 150, 200, 300, 500].map((radius) => `<option value="${radius}" ${draft.gym.radius === radius ? "selected" : ""}>${radius} metros</option>`).join("")}</select><button class="button primary wide" type="submit">Guardar gimnasio</button></form></details></div><p class="field-hint privacy-note">Tu gimnasio y tus asistencias se guardan en el teléfono. Evento X no guarda recorridos. ${isNative ? "Android puede tardar unos minutos en detectar la llegada. Para registrar con la app cerrada, permití ubicación precisa y «Permitir siempre»." : "La detección con la app cerrada está disponible en la app Android descargable."}</p></section>`;
}
// Where the gym is, in words: the map is where it is chosen, so no coordinates are shown or typed.
function placeSummary(gym) {
  const chosen = Number.isFinite(gym.latitude) && Number.isFinite(gym.longitude);
  return `<div class="gym-place ${chosen ? "chosen" : ""}" role="status"><img src="./assets/emblema.webp" alt="" aria-hidden="true"/><div><strong>${chosen ? "Lugar elegido en el mapa" : "Todavía no elegiste el lugar"}</strong><small>${chosen ? `Zona de detección de ${numberRadius(gym.radius)} m alrededor del punto.` : "Buscalo en el mapa, pegá el link de Google Maps o usá tu ubicación cuando estés ahí."}</small></div></div>`;
}

function numberRadius(radius) {
  return Number(radius) || 200;
}
