import { test, expect } from "@playwright/test";

test("records a session, preserves it after reload, and removes example statistics", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Empezar Tren superior" }).click();
  await expect(
    page.getByRole("heading", { name: "Press de banca" }),
  ).toBeVisible();
  await page
    .getByRole("spinbutton", { name: "Peso de la serie 1 en kilogramos" })
    .fill("62.5");
  await page
    .getByRole("spinbutton", {
      name: "Repeticiones de la serie 1",
      exact: true,
    })
    .fill("8");
  await page.getByRole("button", { name: "Guardar serie" }).click();
  await expect(
    page.getByRole("button", { name: "Desmarcar serie 1" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByRole("button", { name: "Pausar descanso" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pausar descanso" }).click();
  await expect(
    page.getByRole("button", { name: "Iniciar descanso" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("spinbutton", { name: "Peso de la serie 1 en kilogramos" }),
  ).toHaveValue("62.5");
  await expect(
    page.getByRole("button", { name: "Desmarcar serie 1" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  await page.getByRole("link", { name: "Ver en mi historial →" }).click();
  await expect(
    page.getByRole("heading", { name: "Tu progreso" }),
  ).toBeVisible();
  await expect(page.locator(".big-metric")).toContainText("500");
  await expect(page.locator("main .sample-note")).toHaveText(
    "Tu actividad en este dispositivo",
  );
  await page.reload();
  await expect(page.locator(".big-metric")).toContainText("500");
  await page.getByRole("button", { name: "Semana", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Semana", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".history-row")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("cannot save an empty session or invalid numbers and reset requires confirmation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Empezar Tren superior" }).click();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  await expect(
    page.getByRole("heading", { name: "Registrá tus series" }),
  ).toBeVisible();
  await expect(page.getByRole("status")).toContainText(
    "Completá al menos una serie",
  );
  await page
    .getByRole("spinbutton", {
      name: "Repeticiones de la serie 1",
      exact: true,
    })
    .fill("0");
  await page.getByRole("button", { name: "Guardar serie 1" }).click();
  await expect(
    page.getByRole("button", { name: "Completar serie 1", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  // Perfil lives in the header of the other screens; the workout keeps the whole screen for the sets.
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Reiniciar esta versión" }).click();
  await page.getByRole("button", { name: "Cancelar", exact: true }).click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("evento-x:v1")).active,
    ),
  ).not.toBeNull();
  await page.getByRole("button", { name: "Reiniciar esta versión" }).click();
  await page.getByRole("button", { name: "Reiniciar", exact: true }).click();
  expect(
    await page.evaluate(
      () => JSON.parse(localStorage.getItem("evento-x:v1")).active,
    ),
  ).toBeNull();
});

test("intro plays once on a cold start, can be replayed from Perfil, and respects reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  // The intro video (or, without it, the emblem animation) plays and then leaves by itself.
  const intro = page.locator('.moment[data-moment="intro"]');
  await expect(intro).toBeVisible();
  await expect(intro.locator(".moment-video, .moment-emblem img").first()).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 8000 });
  await expect(page.locator("#splash")).toBeHidden();
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await expect(intro).toBeVisible();
  // «Saltar» is reachable and closes it at once.
  await page.getByRole("button", { name: "Saltar" }).click();
  await expect(intro).toBeHidden();
  // The intro always ends in Inicio, so Perfil is opened again.
  await expect(page).toHaveURL(/#inicio$/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await expect(intro).toHaveClass(/is-still/);
  await expect(intro).toBeHidden({ timeout: 4000 });
  // A reload a moment later (coming back from another app) does not repeat it.
  await page.reload();
  await page.waitForTimeout(500);
  await expect(intro).toHaveCount(0);
});

test("all screens fit small and large Android viewports without horizontal scrolling", async ({
  page,
}) => {
  for (const width of [320, 412, 448]) {
    await page.setViewportSize({ width, height: 915 });
    for (const route of ["inicio", "rutina", "racha", "progreso", "perfil", "pasos"]) {
      await page.goto(`/#${route}`);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${route} at ${width}px`,
      ).toBe(true);
      await expect(page.getByRole("navigation")).toBeVisible();
    }
  }
});

test("can reopen cached screens offline after the first load", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(() =>
      page.evaluate(() => navigator.serviceWorker.controller !== null),
    )
    .toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Tren superior" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Progreso", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Tu progreso" }),
  ).toBeVisible();
});

test("Pixel-sized workout keeps the save action above the fixed navigation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Empezar Tren superior" }).click();
  const button = await page
    .getByRole("button", { name: "Guardar serie" })
    .boundingBox();
  const navigation = await page.getByRole("navigation").boundingBox();
  expect(button.y + button.height).toBeLessThanOrEqual(navigation.y);
});
