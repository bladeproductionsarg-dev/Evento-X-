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
      localStorage.setItem("evento-x:no-intro", "1"); // no intro: we test the other moments
      sessionStorage.setItem("seeded", "1");
    }
  }, state);
  await page.goto(`/#${hash}`);
}

test("arriving at the gym starts today's workout by itself, with the fire lit in its strip, once", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 3 }));
  // 0.7.2: the arrival (recorded with the app closed) opens today's session on its own.
  await expect(page).toHaveURL(/#rutina$/);
  const strip = page.getByTestId("arrival-strip");
  await expect(strip).toHaveClass(/ignite/);
  await expect(strip).toContainText("Racha encendida · 18:42");
  await expect(strip).toContainText("Día 3 · arrancó tu entrenamiento");
  // 0.7.4: «Día 3» with its fire plays over Rutina, without covering it, and leaves by itself.
  const day3 = page.locator('.streak-moment[data-moment="streak"]');
  await expect(day3).toHaveAttribute("aria-label", "Día 3 de tu racha");
  await expect(day3).toHaveAttribute("data-level", "1");
  await expect(day3).toHaveCSS("pointer-events", "none");
  await expect(day3).toBeHidden({ timeout: 6000 });
  await expect(page.getByRole("heading", { name: "0 de 2 ejercicios hechos" })).toBeVisible();
  await expect(page.locator(".moment")).toHaveCount(0);
  const active = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).active);
  expect(active.startedBy).toBe("arrival");
  expect(active.startedAt).toBe(Date.parse("2026-12-07T18:42:00-03:00"));
  // Reopening keeps that same session: nothing starts twice, the fire does not light again.
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("arrival-strip")).not.toHaveClass(/ignite/);
  await expect(page.locator(".moment")).toHaveCount(0);
  await page.getByRole("link", { name: "Inicio", exact: true }).click();
  await expect(page.getByTestId("arrival-card").getByRole("button")).toContainText("Seguir con press de banca · 0 de 2 hechos");
});

test("no automatic start when today's session is already saved", async ({ page }) => {
  const state = seeded({ attendanceDays: 1 });
  state.sessions = [{ id: "hoy", routineId: "r1", routineName: "Pecho", startedAt: Date.parse("2026-12-07T17:00:00-03:00"), finishedAt: Date.parse("2026-12-07T18:00:00-03:00"), duration: 60, volume: 480, records: [{ exercise: "Press de banca", ref: "press-banca", kg: 60, reps: 8 }] }];
  await open(page, state);
  await page.waitForTimeout(1500);
  await expect(page).toHaveURL(/#inicio$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).active)).toBeNull();
});

test("the 60th attendance unveils the glitch fire as a surprise, and never again", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 60 }));
  const moment = page.locator('.streak-moment[data-moment="streak"]');
  await expect(moment).toHaveAttribute("aria-label", "Día 60 de tu racha");
  await expect(moment).toHaveAttribute("data-level", "4");
  await expect(moment).toHaveClass(/is-reveal/);
  await expect(moment).toContainText("Tu fuego evolucionó");
  await expect(moment.locator("img.sm-emblem")).toHaveAttribute("src", "./assets/racha/fuego-4.webp");
  await expect(page.locator(".moment")).toHaveCount(0);
  await expect(moment).toBeHidden({ timeout: 6000 });
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.locator(".streak-moment")).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).ui);
  expect(saved.milestones).toHaveLength(1);
});

test("an ordinary day is «Día N» with the fire it already has, and no fire is announced ahead", async ({ page }) => {
  const state = seeded({ attendanceDays: 25 });
  state.routines[0].days = []; // nothing assigned today: no automatic start, Racha stays on screen
  await open(page, state, "racha");
  const moment = page.locator('.streak-moment[data-moment="streak"]');
  await expect(moment).toHaveAttribute("aria-label", "Día 25 de tu racha");
  await expect(moment).toHaveAttribute("data-level", "2");
  await expect(moment).not.toHaveClass(/is-reveal/);
  await expect(moment).toContainText("Racha encendida");
  const collection = page.getByTestId("flame-collection");
  await expect(collection.locator(".flame-level:not(.locked)")).toHaveCount(2);
  await expect(collection.locator(".flame-level.locked")).toHaveCount(2);
  await expect(collection.locator(".flame-level.locked img").first()).toHaveAttribute("src", "./assets/racha/fuego-0.webp");
  const text = await page.locator("main").innerText();
  for (const hint of ["21–40", "41–59", "60+", "1–20", "para el siguiente fuego", "Intenso", "Glitch"]) expect(text).not.toContain(hint);
  await expect(page.getByTestId("streak-reason")).not.toContainText("Android");
});

test("Inicio counts the gym streak in tally marks: one per day, a slash when the week's days are reached", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 3, celebratedThrough: day(0) }));
  const tally = page.getByTestId("tally");
  await expect(tally).toHaveAttribute("aria-label", "Racha del gimnasio: 3 días");
  await expect(tally).toHaveAttribute("data-group", "7"); // seven gym days a week in this plan
  await expect(tally.locator(".tally-mark.lit")).toHaveCount(3);
  await expect(tally.locator(".tally-slash.lit")).toHaveCount(0);
  await expect(page.getByTestId("ring-streak")).toHaveText("3 días");
  // First time on this version the current group is drawn; afterwards only what is new.
  await expect(tally).toHaveAttribute("data-played", /"marks":3/);
  await page.evaluate(() => localStorage.setItem("evento-x:tally-shown", "2"));
  await page.reload();
  await expect(tally).toHaveAttribute("data-played", /"marks":1,"slash":false/);
  await page.reload();
  await expect(tally.locator(".tally-mark.lit")).toHaveCount(3);
  await expect(tally).not.toHaveAttribute("data-played", /.+/);
});

test("a full group of marks is slashed, and reaching a new fire shows the new emblem", async ({ page }) => {
  const state = seeded({ attendanceDays: 21, celebratedThrough: day(0) });
  await page.addInitScript(() => { if (!sessionStorage.getItem("tally")) { localStorage.setItem("evento-x:tally-shown", "20"); localStorage.setItem("evento-x:tally-best", "20"); sessionStorage.setItem("tally", "1"); } });
  await open(page, state);
  const tally = page.getByTestId("tally");
  await expect(tally).toHaveAttribute("aria-label", "Racha del gimnasio: 21 días, 3 grupos tachados");
  await expect(tally.locator(".tally-mark.lit")).toHaveCount(7);
  await expect(tally.locator(".tally-slash.lit")).toHaveCount(1);
  await expect(tally.locator(".tally-bundles")).toHaveText("×2");
  await expect(tally).toHaveAttribute("data-played", /"marks":1,"slash":true,"newFire":true/);
  await expect(tally.locator(".tally-emblem .streak-flame")).toHaveClass(/level-2/);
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
  await expect(why).toContainText("Sábado 5 · racha encendida a las 10:05");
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
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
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
  await expect(summary).toContainText("1 ejercicio");
  await expect(summary).toContainText("Primera vez con estos ejercicios");
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")));
  expect(saved.sessions).toHaveLength(1);
  expect(saved.active).toBeNull();
});

test("0.7.7: after saving, Inicio says «Día completado» with the gym's emblem landing once", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 1, celebratedThrough: day(0) }), "rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  await page.getByRole("button", { name: "Marcar Press de banca como hecho" }).click();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  const done = page.getByTestId("day-done");
  await expect(done).toBeVisible({ timeout: 3000 });
  await expect(done).toHaveClass(/just-saved/);
  await expect(done.locator(".eyebrow")).toHaveText("Día completado");
  await expect(done).toContainText("Sesión guardada");
  // The fire of the current streak (1 attendance: the first fire), not the generic app emblem.
  await expect(done.locator(".flame-done")).toHaveClass(/level-1/);
  const first = await page.evaluate(() => window.__eventoX?.dayDone ?? null);
  expect(first).not.toBeNull();
  // Going away and back shows the card without replaying the landing or its sound.
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(1700);
  await page.evaluate(() => (location.hash = "inicio"));
  await expect(page.getByTestId("day-done")).toBeVisible();
  await expect(page.getByTestId("day-done")).not.toHaveClass(/just-saved/);
  expect(await page.evaluate(() => window.__eventoX?.dayDone)).toBe(first);
});

test("0.7.8: «Racha guardada»: the fire splits, «But it refused.» is typed, and it comes back together", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, seeded({ attendanceDays: 12, celebratedThrough: day(0) }), "inicio");
  await page.waitForFunction(() => typeof window.__eventoX?.playStreakSaved === 'function');
  await page.evaluate(() => void window.__eventoX.playStreakSaved({ count: 12 }));
  const saved = page.locator('.streak-saved[data-moment="streak-saved"]');
  await expect(saved).toHaveAttribute("aria-label", "Racha guardada. But it refused. Tu racha sigue en 12 días.");
  await expect(saved.locator(".ss-half")).toHaveCount(2);
  await expect(saved.locator(".ss-left")).toHaveAttribute("src", "./assets/racha/fuego-1.webp");
  await expect(saved.locator(".ss-text")).toHaveText("But it refused.");
  // Only the compositor's properties move, so a busy phone does not freeze it.
  const props = await saved.evaluate((el) => [...new Set(el.getAnimations({ subtree: true }).flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((key) => !["offset", "easing", "composite", "computedOffset"].includes(key)))))]);
  expect(props.sort()).toEqual(["opacity", "transform"]);
  // It never blocks the app, and it leaves by itself.
  expect(await saved.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await page.clock.runFor(9000);
  await expect(saved).toHaveCount(0);
});

test("0.7.8: a missed gym day after 7 days spends a saved streak: the streak goes on and «But it refused.» plays once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const state = seeded({ attendanceDays: 9, celebratedThrough: day(0) });
  state.streak.attendance = state.streak.attendance.filter((item) => item.date < day(-1)); // 7 days, then yesterday missed
  await open(page, state, "racha");
  const saved = page.locator('.streak-saved[data-moment="streak-saved"]');
  await expect(saved).toBeVisible({ timeout: 4000 });
  await expect(saved).toHaveAttribute("aria-label", /Tu racha sigue en 7 días/);
  await page.clock.runFor(9000);
  await expect(saved).toHaveCount(0);
  await expect(page.getByTestId("streak-count")).toHaveText("7");
  await expect(page.getByTestId("streak-saves")).toHaveAttribute("data-saves", "0");
  // (Monday: yesterday is last week, so it shows in the history rather than in this week's row.)
  await expect(page.locator("main")).toContainText("Falta cubierta por una protección de racha");
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("evento-x:v1")).ui.savedShown);
  expect(stored).toEqual([day(-1)]);
  // Opening again does not repeat it; «Ver» replays it.
  await page.reload();
  await page.clock.runFor(2500);
  await expect(saved).toHaveCount(0);
  await page.getByRole("button", { name: "Ver la animación de racha guardada" }).click();
  await expect(saved).toBeVisible();
});

test("«Reemplazar por hoy» suggests the same group without the busy equipment and keeps the routine", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 1, celebratedThrough: day(0) }), "rutina");
  await page.getByRole("button", { name: "Empezar" }).first().click();
  await page.getByTestId("lift-1").getByRole("button", { name: "Reemplazar por hoy" }).click();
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
test("the star intro plays with its sound, ends by zooming into Inicio, and cannot be skipped", async ({ page }) => {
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
  // 0.7.8: the rise, the hit and the zoom are Web Animations of transform/opacity (the compositor plays them).
  await expect.poll(() => intro.locator(".star-intro").evaluate((el) => el.getAnimations().map((a) => a.effect.getKeyframes()[0].transform).join(" ")), { timeout: 3000 }).toMatch(/translateY\(\d/);
  const props = await intro.evaluate((el) => [...new Set(el.getAnimations({ subtree: true }).flatMap((a) => a.effect.getKeyframes().flatMap((k) => Object.keys(k).filter((key) => !["offset", "easing", "composite", "computedOffset"].includes(key)))))]);
  expect(props.sort()).toEqual(["opacity", "transform"]);
  await expect(intro).toBeHidden({ timeout: 6000 });
  expect(sound).toBe(1);
  await expect(page).toHaveURL(/#inicio$|\/$/);
  // Replayed from Perfil it also lands on Inicio.
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  await expect(intro).toHaveClass(/has-star/);
  await expect(page).toHaveURL(/#inicio$/);
  await expect(intro).toBeHidden({ timeout: 6000 });
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  // 0.7.2: no «Saltar», and neither a tap nor Escape cuts it.
  await expect(intro.getByRole("button")).toHaveCount(0);
  await intro.click({ force: true });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await expect(intro).toBeVisible();
  await expect(intro).toBeHidden({ timeout: 7000 });
  await expect(page.locator(".app-shell")).toBeVisible();
});

test("the streak shows the emblem of its fire level and replays its animation on tap", async ({ page }) => {
  await open(page, seeded({ attendanceDays: 25, celebratedThrough: day(0) }), "racha");
  const hero = page.locator(".flame-hero");
  await expect(hero).toHaveClass(/level-2/);
  await expect(hero.locator("img.ember").first()).toHaveAttribute("src", "./assets/racha/fuego-2.webp");
  await expect.poll(() => hero.locator("img.ember").first().evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Ver la animación de tu fuego" }).click();
  const replay = page.locator('.streak-moment[data-moment="streak"]');
  await expect(replay).toHaveAttribute("aria-label", "Día 25 de tu racha");
  await expect(replay).toHaveAttribute("data-level", "2");
  await expect(replay).not.toHaveClass(/is-reveal/);
});

test("calendar opens a saved session and corrections survive a restart", async ({ page }) => {
  const state = seeded({ celebratedThrough: day(0) });
  state.sessions.push({ id:"a", routineName:"Piernas", finishedAt:+MONDAY, duration:20, volume:100, records:[{exercise:"Prensa", kg:20, reps:5}] });
  await open(page, state, "progreso");
  await page.getByRole("button", { name:"Calendario" }).click();
  await page.getByRole("button", { name:"Piernas · 20 min" }).click();
  await page.getByLabel("Peso (kg)").fill("30");
  await page.getByRole("button", { name:"Guardar corrección" }).click();
  await expect(page.getByLabel("Peso (kg)")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".history-row")).toContainText("150 kg");
});

test("a failed startup offers retry and keeps the saved session", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("failedOnce")) {
      const get = Storage.prototype.getItem;
      Storage.prototype.getItem = function(key) {
        if (key === "evento-x:v1") {
          sessionStorage.setItem("failedOnce","1");
          throw new Error("temporary read failure");
        }
        return get.call(this,key);
      };
    }
  });
  await open(page, seeded(), "progreso");
  await expect(page.locator("main [role=alert]")).toContainText("No se pudo abrir");
  await page.getByRole("button",{name:"Reintentar"}).click();
  await expect(page.getByRole("heading",{name:"Tu progreso"})).toBeVisible();
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});

test("slow gym lookup only loads the activity card and keeps navigation usable", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("evento-x:gym", JSON.stringify({ gym: { name:"Mi gimnasio", latitude:0, longitude:0, radius:150 } }));
    Object.defineProperty(navigator.geolocation, "getCurrentPosition", { value: () => {} });
  });
  const state = seeded();
  state.streak.attendance = [];
  await open(page, state);
  await expect(page.locator("main .home-loading")).toBeVisible();
  await expect(page.locator("#boot, progress")).toHaveCount(0);
  await page.locator('.bottom-nav a[href="#progreso"]').click();
  await expect(page.getByRole("heading", { name:"Tu progreso" })).toBeVisible();
  await page.clock.runFor(3000);
  await page.locator('.bottom-nav a[href="#inicio"]').click();
  await expect(page.locator("#steps-card")).toBeVisible();
});
