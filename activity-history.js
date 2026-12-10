import { html, formatKg, sameExercise } from "./model.js";
import { dateKey, parseDay, isScheduled, streakStats } from "./streak.js";
import { dailySteps, loadHistory } from "./steps.js";

const shortDate = time => new Date(time).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
const clock = time => new Date(time).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

export function exerciseHistory(sessions, exercise) {
  const recent = [...sessions].sort((a, b) => b.finishedAt - a.finishedAt)
    .map(s => ({ date: s.finishedAt, records: s.records.filter(r => sameExercise(r, exercise)) }))
    .filter(s => s.records.length).slice(0, 3);
  if (!recent.length) return '<p class="field-hint">Todavía no registraste este ejercicio.</p>';
  return recent.map(s => `<p><strong>${shortDate(s.date)}</strong><br>${s.records.map(r => `${formatKg(r.kg)} kg × ${r.reps}`).join(" · ")}</p>`).join("");
}

function sheet(title, content) {
  const dialog = document.createElement("dialog");
  dialog.className = "activity-sheet";
  dialog.setAttribute("aria-label", title);
  dialog.innerHTML = `<header><h2>${html(title)}</h2><button class="icon-button" aria-label="Cerrar" data-close>×</button></header>${content}`;
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

export function showExerciseHistory(sessions, exercise) {
  sheet(exercise.name, exerciseHistory(sessions, exercise));
}

export function openSession(session, sessions, save) {
  const dialog = sheet(session.routineName || "Entrenamiento", `<p>${shortDate(session.finishedAt)} · ${session.duration} min</p>
    <form>${session.records.map(r => `<fieldset><legend>${html(r.exercise)}</legend>
      <label>Peso (kg)<input class="text-input" type="number" min="0" max="1000" step="any" required value="${r.kg}" name="kg"></label>
      <label>Repeticiones<input class="text-input" type="number" min="1" max="100" step="1" required value="${r.reps}" name="reps"></label>
      <details><summary>Historial del ejercicio</summary>${exerciseHistory(sessions, {name:r.exercise, ref:r.ref})}</details>
    </fieldset>`).join("")}<button class="button primary wide">Guardar corrección</button></form>`);
  dialog.querySelector("form").onsubmit = async event => {
    event.preventDefault();
    const records = Array.from(dialog.querySelectorAll("fieldset"), (row, i) => ({
      ...session.records[i], kg: row.querySelector('[name="kg"]').valueAsNumber,
      reps: row.querySelector('[name="reps"]').valueAsNumber,
    }));
    const button = dialog.querySelector('form button');
    button.disabled = true;
    try { if (await save(records)) dialog.close(); } finally { button.disabled = false; }
  };
}

export function openCalendar(state, openRecord) {
  const now = new Date(), today = dateKey(now);
  let selected = today;
  const month = new Date(now.getFullYear(), now.getMonth(), 1, 12);
  const dialog = sheet("Calendario de actividad", '<div data-calendar></div>');
  const body = dialog.querySelector("[data-calendar]");
  const covered = new Set(streakStats(state.streak).saved);
  const attendance = new Map(state.streak.attendance.map(a => [a.date, a]));
  const sessions = new Map();
  for (const session of state.sessions) {
    const key = dateKey(new Date(session.finishedAt));
    if (!sessions.has(key)) sessions.set(key, []);
    sessions.get(key).push(session);
  }
  function draw() {
    const end = new Date(month.getFullYear(), month.getMonth()+1, 0, 12);
    const steps = new Map(dailySteps(end.getDate(), end).map(d => [d.key, d.count]));
    const visit = attendance.get(selected), workouts = sessions.get(selected) || [];
    const gym = visit ? "Llegada confirmada · " + clock(visit.at) : covered.has(selected) ? "Falta cubierta" :
      !isScheduled(state.streak, selected) ? "Sin asistencia programada" : selected < today ? "Sin llegada registrada" : "Asistencia pendiente";
    const cells = Array.from({length:end.getDate()}, (_,i) => {
      const key = dateKey(new Date(month.getFullYear(), month.getMonth(), i+1, 12));
      const marks = [attendance.has(key) && "asistencia", sessions.has(key) && "sesión", steps.get(key) != null && "pasos"].filter(Boolean);
      return `<button data-day="${key}" aria-label="${key} ${marks.join(", ")}" aria-pressed="${selected === key}" style="${i === 0 ? "grid-column-start:"+((month.getDay()+6)%7+1) : ""}">${i+1}<small>${marks.map(m => `<i class="mark-${m}"></i>`).join("")}</small></button>`;
    }).join("");
    body.innerHTML = `<div class="month-controls"><button data-month="-1" aria-label="Mes anterior">‹</button><strong>${month.toLocaleDateString("es-AR",{month:"long", year:"numeric"})}</strong><button data-month="1" aria-label="Mes siguiente">›</button></div>
      <div class="month-grid">${["L","M","M","J","V","S","D"].map(d=>`<small>${d}</small>`).join("")}${cells}</div>
      <p class="calendar-legend"><i class="mark-asistencia"></i>Llegada <i class="mark-sesión"></i>Sesión <i class="mark-pasos"></i>Pasos</p>
      <h3>${shortDate(parseDay(selected))}</h3><p>${gym}</p>
      ${workouts.length ? workouts.map((s,i)=>`<button class="button secondary wide" data-session="${i}">${html(s.routineName || "Entrenamiento")} · ${s.duration} min</button>`).join("") : "<p>Sin sesión registrada</p>"}
      <p>${steps.get(selected) == null ? "Pasos sin lectura" : formatKg(steps.get(selected))+" pasos"}</p>`;
  }
  body.onclick = event => {
    const b = event.target.closest("button");
    if (!b) return;
    if (b.dataset.session != null) { openRecord(sessions.get(selected)[Number(b.dataset.session)]); return; }
    if (b.dataset.day) selected = b.dataset.day;
    if (b.dataset.month) { month.setMonth(month.getMonth()+Number(b.dataset.month)); selected = dateKey(month); }
    draw();
  };
  draw();
  void loadHistory().then(loaded => { if (loaded && dialog.open) draw(); }).catch(() => {});
}
