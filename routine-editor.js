import { html, validRoutine } from "./model.js";

function field(caption, key, value, attributes) {
  return `<label>${caption}<input name="${key}" value="${html(value)}" ${attributes} required></label>`;
}

function exerciseRow(exercise) {
  const row = document.createElement("fieldset");
  row.innerHTML = `<legend>Ejercicio</legend>
    ${field("Nombre del ejercicio", "name", exercise.name, 'maxlength="80"')}
    ${field("Grupo muscular", "muscle", exercise.muscle, 'maxlength="80"')}
    <div class="routine-numbers">
      ${field("Series", "sets", exercise.sets, 'type="number" min="1" max="20"')}
      ${field("Reps", "reps", exercise.reps, 'type="number" min="1" max="100"')}
      ${field("Kg", "kg", exercise.kg, 'type="number" min="0" max="1000" step="any"')}
    </div>
    <div class="routine-tools"><button type="button" data-edit="up">Subir</button>
    <button type="button" data-edit="down">Bajar</button>
    <button type="button" data-edit="remove">Quitar</button></div>`;
  return row;
}

export function openRoutineEditor(routine, save) {
  const dialog = document.createElement("dialog");
  dialog.className = "routine-editor";
  dialog.setAttribute("aria-labelledby", "editor-heading");
  dialog.innerHTML = `<form><h2 id="editor-heading">Personalizar rutina</h2>
    ${field("Nombre de la rutina", "title", routine.name, 'maxlength="80"')}
    <div class="routine-rows"></div>
    <button type="button" class="button secondary wide" data-edit="add">Agregar ejercicio</button>
    <p role="status"></p><div class="dialog-actions"><button class="button secondary" type="button" data-edit="cancel">Cancelar</button>
    <button class="button primary" type="submit">Guardar rutina</button></div></form>`;
  const rows = dialog.querySelector(".routine-rows");
  const add = dialog.querySelector('[data-edit="add"]');
  function updateOrder() {
    Array.from(rows.children).forEach((row, i) => {
      row.querySelector("legend").textContent = `Ejercicio ${i + 1}`;
      row.querySelector('[data-edit="up"]').disabled = i === 0;
      row.querySelector('[data-edit="down"]').disabled = i === rows.children.length - 1;
      row.querySelector('[data-edit="remove"]').disabled = rows.children.length === 1;
    });
    add.disabled = rows.children.length >= 40;
  }
  rows.append(...routine.exercises.map(exerciseRow));
  updateOrder();
  dialog.addEventListener("click", event => {
    const action = event.target.closest("[data-edit]")?.dataset.edit;
    if (!action) return;
    const row = event.target.closest("fieldset");
    if (action === "cancel") return dialog.close();
    if (action === "remove") row.remove();
    if (action === "up") rows.insertBefore(row, row.previousElementSibling);
    if (action === "down") rows.insertBefore(row.nextElementSibling, row);
    if (action === "add") {
      const next = exerciseRow({ name: "", muscle: "General", sets: 3, reps: 10, kg: 0 });
      rows.append(next);
      next.querySelector("input").focus();
    }
    updateOrder();
  });
  dialog.querySelector("form").onsubmit = event => {
    event.preventDefault();
    const next = {
      name: dialog.querySelector('[name="title"]').value.trim(),
      exercises: Array.from(rows.children, row =>
        Object.fromEntries(Array.from(row.querySelectorAll("input"), input =>
          [input.name, input.type === "number" ? input.valueAsNumber : input.value.trim()]))),
    };
    if (!validRoutine(next)) {
      dialog.querySelector('[role="status"]').textContent = "Completá los nombres y revisá los valores.";
      return;
    }
    dialog.close();
    save(next);
  };
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
