import { html, exercisesFromPicks, validRoutine, isRepsOnly } from "./model.js";
import { MUSCLES, EQUIPMENT, searchExercises, sameName } from "./library.js";
import { WEEKDAYS } from "./streak.js";

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function sheet(className, label) {
  const dialog = document.createElement("dialog");
  dialog.className = `sheet ${className}`;
  dialog.setAttribute("aria-label", label);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  return dialog;
}

// Multi-select catalogue with search and "create your own". `single` picks one and closes.
const detail = (item) => [item.muscle, EQUIPMENT[item.equipment], item.custom ? "propio" : ""].filter(Boolean).join(" · ");

// Multi-select catalogue with search and "create your own". `single` picks one and closes. `suggest` (for
// «Reemplazar por hoy») lists the fitting movements first while nothing is searched.
export function openExercisePicker({ custom, title = "Agregar ejercicios", single = false, exclude = [], createCustom, onPick, suggest = null, note = "" }) {
  const dialog = sheet("picker-sheet", title);
  const chosen = new Map();
  let query = "";
  let muscle = "";
  let creating = false;
  dialog.innerHTML = `<form method="dialog" class="sheet-body">
    <header class="sheet-head"><h2>${html(title)}</h2><button type="button" class="icon-button" data-pick="close" aria-label="Cerrar">✕</button></header>
    ${note ? `<p class="tiny muted picker-note">${html(note)}</p>` : ""}
    <input class="text-input" type="search" name="query" placeholder="Buscar ejercicio" aria-label="Buscar ejercicio" autocomplete="off" />
    <div class="chip-row" role="group" aria-label="Grupo muscular"></div>
    <div class="pick-list"></div>
    <div class="create-row"></div>
    ${single ? "" : '<footer class="sheet-foot"><button type="button" class="button primary wide" data-pick="done" disabled>Agregar</button></footer>'}
  </form>`;
  const list = dialog.querySelector(".pick-list");
  const chips = dialog.querySelector(".chip-row");
  const createRow = dialog.querySelector(".create-row");
  const done = dialog.querySelector('[data-pick="done"]');
  function draw() {
    chips.innerHTML = ["", ...MUSCLES].map((item) => `<button type="button" class="chip" data-muscle="${html(item)}" aria-pressed="${muscle === item}">${item || "Todos"}</button>`).join("");
    const suggesting = suggest && !query.trim() && !muscle;
    const items = (suggesting ? suggest : searchExercises(query, custom(), muscle)).filter((item) => !exclude.some((name) => sameName(name, item.name)));
    const row = (item) => single
      ? `<button type="button" class="pick-row ${item.suggested ? "suggested" : ""}" data-id="${html(item.id)}"><span><strong>${html(item.name)}</strong><small>${html(detail(item))}</small>${item.cue ? `<small class="cue">${html(item.cue)}</small>` : ""}</span><span aria-hidden="true">→</span></button>`
      : `<label class="pick-row"><input type="checkbox" data-id="${html(item.id)}" ${chosen.has(item.id) ? "checked" : ""}/><span><strong>${html(item.name)}</strong><small>${html(detail(item))}</small></span></label>`;
    const first = suggesting ? items.filter((item) => item.suggested) : [];
    const rest = suggesting ? items.filter((item) => !item.suggested) : items;
    list.innerHTML = items.length
      ? `${first.length ? `<h3 class="pick-group">Sugeridos para hoy</h3>${first.map(row).join("")}` : ""}${first.length && rest.length ? '<h3 class="pick-group">Mismo grupo, mismo equipo</h3>' : ""}${rest.map(row).join("")}`
      : `<p class="muted tiny">No encontramos «${html(query)}» en la biblioteca.</p>`;
    const exact = items.some((item) => sameName(item.name, query));
    createRow.innerHTML = query.trim() && !exact
      ? creating
        ? `<div class="create-form"><span class="field-label">Crear «${html(query.trim())}»</span><select class="text-input" name="muscle" aria-label="Grupo muscular del ejercicio nuevo">${MUSCLES.map((item) => `<option ${item === (muscle || "General") ? "selected" : ""}>${item}</option>`).join("")}</select><button type="button" class="button secondary wide" data-pick="create">Guardar ejercicio propio</button></div>`
        : `<button type="button" class="button text wide" data-pick="start-create">+ Crear «${html(query.trim())}» como ejercicio propio</button>`
      : "";
    if (done) {
      done.disabled = chosen.size === 0;
      done.textContent = chosen.size ? `Agregar ${chosen.size} ${chosen.size === 1 ? "ejercicio" : "ejercicios"}` : "Elegí uno o varios";
    }
  }
  const all = () => [...(suggest ?? []), ...searchExercises("", custom())];
  function finish(items) {
    dialog.close();
    onPick(items);
  }
  dialog.addEventListener("input", (event) => {
    if (event.target.name === "query") {
      query = event.target.value;
      creating = false;
      draw();
    }
  });
  dialog.addEventListener("change", (event) => {
    const id = event.target.dataset?.id;
    if (!id) return;
    const item = all().find((entry) => entry.id === id);
    if (event.target.checked && item) chosen.set(id, item);
    else chosen.delete(id);
    draw();
  });
  dialog.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-muscle]");
    if (chip) {
      muscle = chip.dataset.muscle;
      draw();
      return;
    }
    const row = event.target.closest("button.pick-row");
    if (row) {
      finish([all().find((entry) => entry.id === row.dataset.id)]);
      return;
    }
    const action = event.target.closest("[data-pick]")?.dataset.pick;
    if (action === "close") dialog.close();
    if (action === "done") finish([...chosen.values()]);
    if (action === "start-create") {
      creating = true;
      draw();
      dialog.querySelector('select[name="muscle"]').focus();
    }
    if (action === "create") {
      try {
        const exercise = createCustom(query.trim(), dialog.querySelector('select[name="muscle"]').value);
        if (single) return finish([exercise]);
        chosen.set(exercise.id, exercise);
        query = "";
        creating = false;
        dialog.querySelector('[name="query"]').value = "";
        draw();
      } catch (error) {
        createRow.insertAdjacentHTML("beforeend", `<p class="field-hint" role="alert">${html(error.message)}</p>`);
      }
    }
  });
  document.body.append(dialog);
  draw();
  dialog.showModal();
  dialog.querySelector('[name="query"]').focus();
}

function exerciseRow(exercise, i, count) {
  return `<li class="edit-row" data-index="${i}">
    <div class="edit-row-top"><span class="edit-index">${String(i + 1).padStart(2, "0")}</span><div class="edit-name"><strong>${html(exercise.name)}</strong><small>${html(exercise.muscle)}</small></div>
      <div class="edit-tools"><button type="button" class="mini" data-edit="up" aria-label="Subir ${html(exercise.name)}" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="mini" data-edit="down" aria-label="Bajar ${html(exercise.name)}" ${i === count - 1 ? "disabled" : ""}>↓</button><button type="button" class="mini" data-edit="remove" aria-label="Quitar ${html(exercise.name)}">✕</button></div></div>
    <div class="edit-numbers"><label>Series<input type="number" inputmode="numeric" min="1" max="20" data-field="sets" value="${exercise.sets}" aria-label="Series de ${html(exercise.name)}"/></label><label>Reps<input type="number" inputmode="numeric" min="1" max="100" data-field="reps" value="${exercise.reps}" aria-label="Repeticiones de ${html(exercise.name)}"/></label>${isRepsOnly(exercise) ? "" : `<label>Kg<input type="number" inputmode="decimal" min="0" max="1000" step="any" data-field="kg" value="${exercise.kg ?? ""}" placeholder="En la sesión" aria-label="Peso de ${html(exercise.name)}"/></label>`}</div>
    <label class="reps-only-toggle"><input type="checkbox" data-edit="reps-only" ${isRepsOnly(exercise) ? "checked" : ""} aria-label="Solo repeticiones en ${html(exercise.name)}"/><span>Solo repeticiones, sin peso</span></label>
  </li>`;
}

export function openRoutineEditor({ routine, gymDays = [], custom, createCustom, onSave, onDelete }) {
  const editing = Boolean(routine);
  const draft = routine
    ? structuredClone(routine)
    : { id: undefined, name: "", days: [], exercises: [] };
  const defaults = { sets: 3, reps: 10 };
  const dialog = sheet("routine-editor", editing ? "Editar rutina" : "Nueva rutina");
  dialog.innerHTML = `<form class="sheet-body" novalidate>
    <header class="sheet-head"><h2 id="editor-heading">${editing ? "Editar rutina" : "Nueva rutina"}</h2><button type="button" class="icon-button" data-edit="cancel" aria-label="Cerrar sin guardar">✕</button></header>
    <label class="field-label" for="routine-name">Nombre de la rutina</label>
    <input class="text-input" id="routine-name" name="title" maxlength="80" placeholder="Ej.: Piernas" value="${html(draft.name)}" autocomplete="off" required />
    <span class="field-label">Días</span>
    <div class="weekday-options" role="group" aria-label="Días de esta rutina">${WEEKDAYS.map((day) => `<button type="button" data-day="${day.id}" aria-pressed="${draft.days.includes(day.id)}" aria-label="${day.name}" class="${gymDays.includes(day.id) ? "gym-day" : ""}">${day.short}</button>`).join("")}</div>
    <p class="field-hint">${gymDays.length ? `Tus días de gimnasio están marcados con un punto. Un día solo puede tener una rutina.` : "Opcional. Un día solo puede tener una rutina."}</p>
    <div class="defaults-row"><span>Al agregar, empezar con</span><label>Series<input type="number" min="1" max="20" inputmode="numeric" data-default="sets" value="${defaults.sets}" aria-label="Series iniciales"/></label><label>Reps<input type="number" min="1" max="100" inputmode="numeric" data-default="reps" value="${defaults.reps}" aria-label="Repeticiones iniciales"/></label></div>
    <ol class="edit-list"></ol>
    <button type="button" class="button secondary wide" data-edit="add">+ Agregar ejercicios</button>
    <p class="field-hint" role="status" aria-live="polite"></p>
    <footer class="sheet-foot">${editing && onDelete ? '<button type="button" class="button text" data-edit="delete">Eliminar</button>' : ""}<button class="button primary wide" type="submit">Guardar rutina</button></footer>
  </form>`;
  const list = dialog.querySelector(".edit-list");
  const status = dialog.querySelector('[role="status"]');
  const draw = () => {
    list.innerHTML = draft.exercises.length
      ? draft.exercises.map((exercise, i) => exerciseRow(exercise, i, draft.exercises.length)).join("")
      : '<li class="edit-empty">Todavía no hay ejercicios. Agregá varios de una vez.</li>';
  };
  dialog.addEventListener("input", (event) => {
    const input = event.target;
    if (input.name === "title") draft.name = input.value;
    if (input.dataset.default) defaults[input.dataset.default] = clamp(Math.round(Number(input.value) || 1), 1, input.dataset.default === "sets" ? 20 : 100);
    const row = input.closest(".edit-row");
    if (row && input.dataset.field) {
      const exercise = draft.exercises[Number(row.dataset.index)];
      const value = input.value === "" ? null : Number(input.value);
      if (input.dataset.field === "kg") exercise.kg = value === null || !Number.isFinite(value) ? null : clamp(value, 0, 1000);
      else exercise[input.dataset.field] = Number.isFinite(value) ? Math.round(value) : 0;
    }
  });
  dialog.addEventListener("click", (event) => {
    const day = event.target.closest("[data-day]");
    if (day) {
      const id = Number(day.dataset.day);
      draft.days = draft.days.includes(id) ? draft.days.filter((d) => d !== id) : [...draft.days, id];
      day.setAttribute("aria-pressed", draft.days.includes(id));
      return;
    }
    const action = event.target.closest("[data-edit]")?.dataset.edit;
    if (!action) return;
    const index = Number(event.target.closest(".edit-row")?.dataset.index);
    if (action === "cancel") return dialog.close();
    if (action === "delete") {
      if (confirmDelete(dialog)) {
        dialog.close();
        onDelete(draft.id);
      }
      return;
    }
    if (action === "reps-only") {
      const exercise = draft.exercises[index];
      exercise.repsOnly = event.target.checked;
      if (exercise.repsOnly) exercise.kg = null;
    }
    if (action === "remove") draft.exercises.splice(index, 1);
    if (action === "up" && index > 0) draft.exercises.splice(index - 1, 0, ...draft.exercises.splice(index, 1));
    if (action === "down") draft.exercises.splice(index + 1, 0, ...draft.exercises.splice(index, 1));
    if (action === "add") {
      openExercisePicker({
        custom,
        createCustom,
        exclude: draft.exercises.map((e) => e.name),
        onPick: (items) => {
          draft.exercises.push(...exercisesFromPicks(items, defaults));
          if (draft.exercises.length > 40) draft.exercises.length = 40;
          draw();
          status.textContent = `${items.length} ${items.length === 1 ? "ejercicio agregado" : "ejercicios agregados"}.`;
        },
      });
      return;
    }
    draw();
    const target = list.querySelector(`[data-index="${action === "up" ? index - 1 : action === "down" ? index + 1 : index}"] [data-edit="${action}"]`);
    target?.focus();
  });
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const next = { ...draft, name: draft.name.trim() };
    if (!next.name) {
      status.textContent = "Poné un nombre a la rutina.";
      dialog.querySelector("#routine-name").focus();
      return;
    }
    if (!next.exercises.length) {
      status.textContent = "Agregá al menos un ejercicio.";
      return;
    }
    if (!validRoutine(next)) {
      status.textContent = "Revisá series (1–20), repeticiones (1–100) y peso (0–1000).";
      return;
    }
    dialog.close();
    onSave(next);
  });
  document.body.append(dialog);
  draw();
  dialog.showModal();
  if (!editing) dialog.querySelector("#routine-name").focus();
}

function confirmDelete(dialog) {
  const button = dialog.querySelector('[data-edit="delete"]');
  if (button.dataset.armed) return true;
  button.dataset.armed = "1";
  button.textContent = "Tocá de nuevo para eliminar";
  return false;
}
