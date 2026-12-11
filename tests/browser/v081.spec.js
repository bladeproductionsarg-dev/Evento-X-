import { test, expect } from "@playwright/test";

// 0.8.1 (Felipe): exercises that only need repetitions (no weight).
const MONDAY = new Date("2026-12-07T19:00:00-03:00");
const state = {
  version: 2,
  routines: [{ id: "r1", name: "Espalda", days: [1], exercises: [
    { id: "e1", ref: "dominadas", name: "Dominadas", muscle: "Espalda", sets: 3, reps: 8, kg: null },
    { id: "e2", ref: "remo-barra", name: "Remo con barra", muscle: "Espalda", sets: 3, reps: 10, kg: 50 },
  ] }],
  customExercises: [],
  sessions: [],
  active: null,
  weekGoal: 4,
  streak: { schedules: [{ from: "2026-12-01", weekdays: [1] }], attendance: [] },
  ui: { celebratedThrough: "2026-12-07", milestones: [], lastSession: null, savedShown: [] },
  evidence: [],
};

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: MONDAY });
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("evento-x:v1", JSON.stringify(value));
      localStorage.setItem("evento-x:no-intro", "1");
      sessionStorage.setItem("seeded", "1");
    }
  }, state);
  await page.goto("/#rutina");
});

test("0.8.1: a body-weight exercise is marked with repetitions only; the weighted one keeps its weight", async ({ page }) => {
  await page.getByRole("button", { name: "Empezar" }).first().click();
  const pullups = page.getByTestId("lift-0");
  await expect(pullups).toContainText("solo repeticiones");
  await expect(pullups.getByLabel("Peso máximo de Dominadas en kilogramos")).toHaveCount(0);
  await expect(page.getByLabel("Peso máximo de Remo con barra en kilogramos")).toHaveValue("50");
  await pullups.getByLabel("Repeticiones de Dominadas").fill("12");
  await pullups.getByRole("button", { name: "Marcar Dominadas como hecho" }).click();
  await expect(page.getByTestId("lift-0").locator(".lift-result strong")).toHaveText("12 repeticiones");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).active.sets[0][0]);
  expect(saved).toMatchObject({ kg: 0, reps: 12, done: true });
});

test("0.8.1: the routine editor turns «solo repeticiones» on and off per exercise", async ({ page }) => {
  await page.getByRole("button", { name: "Editar Espalda" }).click();
  const editor = page.getByRole("dialog", { name: "Editar rutina" });
  await expect(editor.getByLabel("Solo repeticiones en Dominadas")).toBeChecked();
  await expect(editor.getByLabel("Peso de Dominadas")).toHaveCount(0);
  await expect(editor.getByLabel("Solo repeticiones en Remo con barra")).not.toBeChecked();
  await editor.getByLabel("Solo repeticiones en Dominadas").uncheck();
  await expect(editor.getByLabel("Peso de Dominadas")).toBeVisible();
  await editor.getByLabel("Solo repeticiones en Remo con barra").check();
  await expect(editor.getByLabel("Peso de Remo con barra")).toHaveCount(0);
  await editor.getByRole("button", { name: "Guardar rutina" }).click();
  const exercises = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).routines[0].exercises);
  expect(exercises.map((e) => [e.name, e.repsOnly, e.kg])).toEqual([["Dominadas", false, null], ["Remo con barra", true, null]]);
});
