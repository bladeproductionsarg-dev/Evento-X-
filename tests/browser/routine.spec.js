import { test, expect } from "@playwright/test";

// Journey 1: build a routine from scratch, train, close the app mid-session, resume the exact set,
// then find the session in the history.
test("journey 1: new routine, train, close, resume the right set, history", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-12-07T18:00:00-03:00") }); // a Monday
  await page.goto("/#rutina");
  await page.getByRole("button", { name: "+ Nueva" }).click();
  const editor = page.getByRole("dialog", { name: "Nueva rutina" });
  await editor.getByLabel("Nombre de la rutina").fill("Piernas");
  await editor.getByRole("button", { name: "Lunes", exact: true }).click();
  await editor.getByLabel("Series iniciales").fill("2");
  await editor.getByLabel("Repeticiones iniciales").fill("8");
  await editor.getByRole("button", { name: "+ Agregar ejercicios" }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  // The muscle groups stay readable above a long list, including the groups added in 0.7.
  const forearm = picker.getByRole("button", { name: "Antebrazo", exact: true });
  await forearm.scrollIntoViewIfNeeded();
  expect((await forearm.boundingBox()).height).toBeGreaterThanOrEqual(30);
  await picker.getByLabel("Buscar ejercicio").fill("sentadilla");
  await picker.getByRole("checkbox", { name: /^Sentadilla Piernas ·/ }).check();
  await picker.getByLabel("Buscar ejercicio").fill("prensa");
  await picker.getByRole("checkbox", { name: /Prensa de piernas/ }).check();
  // An exercise that is not in the library.
  await picker.getByLabel("Buscar ejercicio").fill("Sentadilla con cadenas");
  await picker.getByRole("button", { name: /Crear «Sentadilla con cadenas»/ }).click();
  await picker.getByRole("button", { name: "Guardar ejercicio propio" }).click();
  await picker.getByRole("button", { name: "Agregar 3 ejercicios" }).click();
  await expect(editor.locator(".edit-row")).toHaveCount(3);
  await expect(editor.getByLabel("Series de Sentadilla", { exact: true })).toHaveValue("2");
  await expect(editor.getByLabel("Peso de Sentadilla", { exact: true })).toHaveValue("");
  await editor.getByRole("button", { name: "Subir Sentadilla con cadenas" }).click();
  await editor.getByRole("button", { name: "Quitar Prensa de piernas" }).click();
  await editor.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page.getByRole("heading", { name: "Piernas" })).toBeVisible();

  // Inicio knows that Monday is leg day.
  await page.goto("/#inicio");
  await expect(page.getByRole("heading", { name: "Hoy toca Piernas" })).toBeVisible();
  await page.getByRole("button", { name: "Empezar Piernas" }).click();
  // 0.7.2: the session is a list of exercises; each one is marked done with its top weight and reps.
  await expect(page.getByRole("heading", { name: "Sentadilla con cadenas", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sentadilla", exact: true })).toBeVisible();
  // Weight was left pending: it has to be filled before marking.
  await page.getByRole("button", { name: "Marcar Sentadilla con cadenas como hecho" }).click();
  await expect(page.getByTestId("lift-1")).not.toHaveClass(/is-done/);
  await page.getByLabel("Peso máximo de Sentadilla con cadenas en kilogramos").fill("40");
  await page.getByRole("button", { name: "Marcar Sentadilla con cadenas como hecho" }).click();
  await expect(page.getByTestId("lift-1")).toContainText("40 kg × 8");

  // Close the app between exercises and come back.
  await page.goto("about:blank");
  await page.goto("/");
  await expect(page.getByTestId("lift-1")).toHaveClass(/is-done/);
  await expect(page.getByTestId("lift-0")).toHaveClass(/is-next/);
  await expect(page.locator("#splash")).toBeHidden();
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await page.getByRole("button", { name: "Seguir con sentadilla" }).click();
  await page.getByLabel("Peso máximo de Sentadilla en kilogramos").fill("60");
  await page.getByRole("button", { name: "Marcar Sentadilla como hecho" }).click();
  await expect(page.getByRole("heading", { name: "¡Todo hecho!" })).toBeVisible();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  await expect(page.locator(".mode-finished")).toContainText("Piernas");
  await page.getByRole("link", { name: "Ver en mi historial →" }).click();
  await expect(page.locator(".history-row").first()).toContainText("Piernas");
  await page.reload();
  await expect(page.locator(".history-row").first()).toContainText("Piernas");
  expect(errors).toEqual([]);
});

test("last time, reuse, today-only swap and a real improvement", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-07T18:00:00-03:00") });
  await page.goto("/#rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  await expect(page.getByRole("heading", { name: "Press de banca" })).toBeVisible();
  await page.getByLabel("Peso máximo de Press de banca en kilogramos").fill("60");
  await page.getByLabel("Repeticiones con ese peso en Press de banca").fill("8");
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();

  await page.clock.setFixedTime(new Date("2026-12-09T18:00:00-03:00"));
  await page.goto("/#rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  // Last time's top comes proposed, with the personal best in sight.
  await expect(page.getByTestId("lift-0")).toContainText("Tu récord: 60 kg × 8");
  await expect(page.getByLabel("Peso máximo de Press de banca en kilogramos")).toHaveValue("60");
  await expect(page.getByLabel("Repeticiones con ese peso en Press de banca")).toHaveValue("8");
  await page.getByLabel("Repeticiones con ese peso en Press de banca").fill("9");
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
  // One more rep with the same weight beats the record: the emblem appears with its animation.
  await expect(page.getByTestId("lift-0").locator(".record-badge")).toHaveText("Nuevo récord");
  await expect(page.getByTestId("lift-0")).toHaveClass(/record-new/);
  // Machine taken: swap another exercise only for today.
  await page.locator(".lift-card", { hasText: "Remo con mancuerna" }).getByRole("button", { name: "Reemplazar por hoy" }).click();
  const picker = page.getByRole("dialog");
  await picker.getByLabel("Buscar ejercicio").fill("remo con barra");
  await picker.getByRole("button", { name: /Remo con barra/ }).click();
  await expect(page.getByRole("heading", { name: "Remo con barra" })).toBeVisible();
  await expect(page.locator(".swap-note")).toHaveText("Hoy en lugar de Remo con mancuerna");
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  await expect(page.locator(".session-records")).toContainText("Nuevo récord Press de banca · 60 kg × 9");
  await page.goto("/#rutina");
  await expect(page.locator(".routine-preview").first()).toContainText("Remo con mancuerna");
});
