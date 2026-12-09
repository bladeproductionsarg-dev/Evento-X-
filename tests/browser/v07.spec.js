import { test, expect } from "@playwright/test";

// Evento X 0.7 in the browser preview: celebrations tied to real events, the saved-workout moment and its
// retry, honest progress, the streak's history and «Reemplazar por hoy».
const MONDAY = new Date("2026-12-07T19:00:00-03:00");
const day = (offset) => {
  const date = new Date("2026-12-07T12:00:00-03:00");
  date.setDate(date.getDate() + offset);
  return date.toISOString().slice(0, 10);
};

function seeded({ attendanceDays = 1, celebratedThrough = day(-1), milestones = [] } = {}) {
  const attendance = Array.from({ length: attendanceDays }, (_, i) => ({ date: day(-(attendanceDays - 1) + i), at: Date.parse(`${day(-(attendanceDays - 1) + i)}T18:42:00-03:00`), source: "geofence" }));
  return {
    version: 2,
    routines: [{ id: "r1", name: "Pecho", days: [1], exercises: [{ id: "e1", ref: "press-banca", name: "Press de banca", muscle: "Pecho", sets: 1, reps: 8, kg: 60 }, { id: "e2", ref: "jalon-pecho", name: "Jalón al pecho", muscle: "Espalda", sets: 1, reps: 10, kg: 40 }] }],
    customExercises: [],
    sessions: [],
    active: null,
    weekGoal: 4,
    streak: { schedules: [{ from: day(-(attendanceDays - 1)), weekdays: [0, 1, 2, 3, 4, 5, 6] }], attendance },
    ui: { celebratedThrough, milestones, lastSession: null },
    evidence: [],
  };
}

async function open(page, state, hash = "inicio") {
  await page.clock.install({ time: MONDAY });
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem("evento-x:v1", JSON.stringify(value));
      localStorage.setItem("evento-x:last-seen", String(Date.now())); // no intro: we test the other moments
      sessionStorage.setItem("seeded", "1");
    }
  }, state);
  await page.goto(`/#${hash}`);
}

test("an arrival recorded while the app was closed lights the fire in the arrival card, once", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 3 }));
  const card = page.getByTestId("arrival-card");
  await expect(card).toHaveClass(/ignite/);
  await expect(card).toContainText("Llegada confirmada · 18:42");
  await expect(card).toContainText("Racha de 3 asistencias");
  await expect(card).toContainText("Hoy: Pecho");
  // One card, one button: start today's routine. No full-screen moment and no separate streak tile.
  await expect(card.getByRole("button")).toHaveCount(1);
  await expect(card.getByRole("button")).toContainText("Empezar Pecho");
  await expect(page.locator(".moment")).toHaveCount(0);
  await expect(page.locator(".streak-home")).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("arrival-card")).not.toHaveClass(/ignite/);
  await expect(page.locator(".moment")).toHaveCount(0);
  // With a session open, the same button resumes the exact set.
  await card.getByRole("button").click();
  await page.getByRole("button", { name: "Guardar serie 1" }).click();
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await expect(page.getByTestId("arrival-card").getByRole("button")).toContainText("Retomar jalón al pecho · serie 1 de 1");
});

test("the 60th attendance plays the milestone instead of the arrival, and never again", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 60 }));
  const moment = page.locator('.moment[data-moment="milestone"]');
  await expect(moment).toBeVisible();
  await expect(moment).toContainText("60 asistencias seguidas");
  await expect(page.locator('.moment[data-moment^="arrival"]')).toHaveCount(0);
  // Reduced motion (the default here): a still card with the same text and a reachable button.
  await expect(moment).toHaveClass(/is-still/);
  await page.getByRole("button", { name: "Cerrar" }).click();
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.locator(".moment")).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).ui);
  expect(saved.milestones).toHaveLength(1);
});

test("the streak explains why it changed", async ({ page }) => {
  const state = seeded({ attendanceDays: 2, celebratedThrough: day(0) });
  state.streak.schedules = [{ from: day(-3), weekdays: [6, 0, 1] }]; // Sat, Sun, Mon
  state.streak.attendance = [{ date: day(-2), at: Date.parse(`${day(-2)}T10:05:00-03:00`), source: "geofence" }];
  state.evidence = [{ date: day(-1), reason: "location-off", at: Date.parse(`${day(-1)}T09:30:00-03:00`) }];
  await open(page, state, "racha");
  const why = page.getByTestId("streak-why");
  await expect(why).toContainText("Lunes 7 · hoy toca gimnasio, esperando la llegada");
  await expect(why).toContainText("Domingo 6 · sin asistencia registrada · ese día la ubicación del teléfono estaba apagada (09:30)");
  await expect(why).toContainText("racha de 1 a 0");
  await expect(why).toContainText("Sábado 5 · llegada confirmada a las 10:05");
  await expect(why).toContainText("Viernes 4 · descanso");
});

test("progress shows no example figures; the first session is the reference", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 1, celebratedThrough: day(0) }), "progreso");
  await expect(page.getByTestId("progress-empty")).toContainText("Todavía no hay sesiones guardadas");
  await expect(page.locator("main")).not.toContainText("+12 %");
  await expect(page.locator("main")).not.toContainText("Press de banca");
});

test("saving a workout: the summary follows the confirmed save; a failed save offers a retry and keeps the sets", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 1, celebratedThrough: day(0) }), "rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  await page.getByRole("button", { name: "Guardar serie 1" }).click();
  // The phone refuses to write.
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    window.__restoreStorage = () => (Storage.prototype.setItem = original);
    Storage.prototype.setItem = function (key, value) {
      if (key === "evento-x:v1") throw new Error("disco lleno");
      return original.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  const failed = page.getByRole("dialog", { name: "No se pudo guardar la sesión" });
  await expect(failed).toBeVisible();
  await expect(page.locator(".moment")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Press de banca" })).toBeVisible(); // still in the session
  await page.evaluate(() => window.__restoreStorage());
  await failed.getByRole("button", { name: "Reintentar guardado" }).click();
  // No clip: a short confirmation on the button, then the summary leads Inicio at once.
  await expect(page.locator(".mode-finished.just-saved")).toBeVisible({ timeout: 3000 });
  await expect(page.locator(".moment")).toHaveCount(0);
  const summary = page.locator(".mode-finished");
  await expect(summary).toContainText("Pecho");
  await expect(summary).toContainText("1 serie · 480 kg");
  await expect(summary).toContainText("Primera vez con estos ejercicios");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")));
  expect(saved.sessions).toHaveLength(1);
  expect(saved.active).toBeNull();
});

test("«Reemplazar por hoy» suggests the same group without the busy equipment and keeps the routine", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 1, celebratedThrough: day(0) }), "rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
  await expect(page.locator(".exercise-cue")).toContainText("Polea");
  await page.getByRole("button", { name: "Reemplazar por hoy" }).click();
  const picker = page.getByRole("dialog");
  await expect(picker.locator(".pick-group").first()).toHaveText("Sugeridos para hoy");
  await expect(picker.locator(".pick-row").first()).toContainText("Dominadas");
  await picker.locator(".pick-row").first().click();
  await expect(page.getByRole("heading", { name: "Dominadas" })).toBeVisible();
  await expect(page.locator(".swap-note")).toHaveText("Hoy en lugar de Jalón al pecho");
  const routine = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).routines[0].exercises[1].name);
  expect(routine).toBe("Jalón al pecho");
});

// The intro: the star rises spinning, hits with its sound and the camera zooms through it into Inicio.
test("the star intro plays with its sound, ends by zooming into Inicio, and can be skipped", async ({ page }) => {
  let sound = 0;
  page.on("request", (request) => request.url().endsWith("/assets/intro/golpe.m4a") && sound++);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const intro = page.locator('.moment[data-moment="intro"]');
  await expect(intro).toHaveClass(/has-star/);
  const star = intro.locator(".star-intro img");
  await expect(star).toBeVisible();
  expect(await star.getAttribute("src")).toBe("./assets/emblema.webp");
  // Rising: the star starts below the centre and turns.
  await expect.poll(() => intro.locator(".star-intro").evaluate((el) => el.style.transform), { timeout: 3000 }).toMatch(/translateY\(\d/);
  await expect(intro).toBeHidden({ timeout: 6000 });
  expect(sound).toBe(1);
  await expect(page).toHaveURL(/#inicio$|\/$/);
  // Replayed from Perfil it also lands on Inicio; «Saltar» stops it at once.
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await expect(intro).toHaveClass(/has-star/);
  await expect(page).toHaveURL(/#inicio$/);
  await expect(intro).toBeHidden({ timeout: 6000 });
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await intro.getByRole("button", { name: "Saltar" }).click();
  await expect(intro).toBeHidden({ timeout: 1000 });
  await expect(page.locator(".app-shell")).toBeVisible();
});

test("the streak shows the emblem of its fire level and replays its animation on tap", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 25, celebratedThrough: day(0) }), "racha");
  const hero = page.locator(".flame-hero");
  await expect(hero).toHaveClass(/level-2/);
  await expect(hero.locator("img.ember").first()).toHaveAttribute("src", "./assets/racha/fuego-2.webp");
  await expect.poll(() => hero.locator("img.ember").first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Ver la animación de tu fuego" }).click();
  await expect(page.locator('.moment[data-moment="arrival-2"]')).toContainText("25 asistencias en tu racha");
});
