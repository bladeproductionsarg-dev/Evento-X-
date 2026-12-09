import { test, expect } from "@playwright/test";

test("records a session, preserves it after reload, and removes example statistics", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Empezar Tren superior" }).click();
  await expect(page.getByRole("heading", { name: "Press de banca" })).toBeVisible();
  // 0.7.2: one line per exercise, its top weight and reps.
  await page.getByRole("spinbutton", { name: "Peso máximo de Press de banca en kilogramos" }).fill("62.5");
  await page.getByRole("spinbutton", { name: "Repeticiones con ese peso en Press de banca" }).fill("8");
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
  await expect(page.getByTestId("lift-0")).toHaveClass(/is-done/);
  await expect(page.getByTestId("lift-0")).toContainText("62,5 kg × 8");
  await expect(page.getByTestId("done-count")).toHaveText(/^1 \//);
  await page.reload();
  await expect(page.getByTestId("lift-0")).toContainText("62,5 kg × 8");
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
  // Nothing marked yet: the session cannot be saved.
  await expect(page.getByRole("button", { name: "Terminar y guardar sesión" })).toBeDisabled();
  await page.getByRole("spinbutton", { name: "Repeticiones con ese peso en Press de banca" }).fill("0");
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
  await expect(page.getByTestId("lift-0")).not.toHaveClass(/is-done/);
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
  // 0.7.2: it cannot be skipped: no button, and a tap does not cut it. It leaves by itself.
  await expect(intro.getByRole("button")).toHaveCount(0);
  await intro.click({ force: true });
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 8000 });
  // The intro always ends in Inicio, so Perfil is opened again.
  await expect(page).toHaveURL(/#inicio$/);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await expect(intro).toHaveClass(/is-still/);
  await expect(intro).toBeHidden({ timeout: 4000 });
  // 0.7.6: closing and opening the app again (a fresh load) plays it again, and Inicio never shows before it:
  // whenever the splash is lifted, the intro is already covering the app.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.__bareFrames = 0;
    const check = () => {
      const splash = document.querySelector("#splash");
      const intro = document.querySelector('.moment[data-moment="intro"]');
      if (intro) window.__introSeen = true;
      if (window.__introSeen && !intro) window.__introDone = true;
      if (splash && splash.hidden && !intro && !window.__introDone) window.__bareFrames++;
      if (!window.__introDone) requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  await page.reload();
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 8000 });
  expect(await page.evaluate(() => window.__bareFrames)).toBe(0);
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
    .getByRole("button", { name: "Marcar Press de banca como hecho" })
    .boundingBox();
  const navigation = await page.getByRole("navigation").boundingBox();
  expect(button.y + button.height).toBeLessThanOrEqual(navigation.y);
});
