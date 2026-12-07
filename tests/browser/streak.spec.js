import { test, expect } from "@playwright/test";
test("GPS attendance, duplicate prevention, rest days and missed-day reset", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({
    latitude: -34.6037,
    longitude: -58.3816,
    accuracy: 10,
  });
  await page.clock.install({ time: new Date("2026-12-07T15:00:00-03:00") });
  await page.goto("/#racha");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await page
    .getByRole("button", { name: "1 día por semana", exact: true })
    .click();
  await page.getByRole("button", { name: "Lunes", exact: true }).click();
  await page
    .getByRole("button", { name: "Guardar mis días", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Nombre del gimnasio" })
    .fill("Mi gimnasio de prueba");
  await page
    .getByRole("button", { name: "Usar mi ubicación actual", exact: false })
    .click();
  await page
    .getByRole("button", { name: "Guardar gimnasio", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Verificar mi ubicación", exact: true })
    .click();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await expect(page.getByTestId("streak-reason")).toContainText("Asistencia confirmada a las 15:00");
  await page
    .getByRole("button", { name: "Verificar mi ubicación", exact: true })
    .click();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await context.setGeolocation({
    latitude: -34.6,
    longitude: -58.5,
    accuracy: 10,
  });
  await page
    .getByRole("button", { name: "Verificar mi ubicación", exact: true })
    .click();
  await expect(page.locator(".location-feedback")).toContainText(
    "fuera de la zona",
  );
  await page.clock.setSystemTime(new Date("2026-12-08T15:00:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await expect(page.getByTestId("streak-reason")).toContainText("Hoy descansás");
  await page.goto("/#inicio");
  await expect(page.locator(".home-stack")).toHaveAttribute("data-mode", "rest");
  await page.goto("/#racha");
  await page.clock.setSystemTime(new Date("2026-12-14T23:59:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await page.clock.setSystemTime(new Date("2026-12-15T00:01:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await expect(page.locator(".streak-best")).toContainText("Mejor racha 1");
});

test("denied and imprecise GPS cannot add an attendance", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "evento-x:v1",
      JSON.stringify({
        version: 1,
        sessions: [],
        active: null,
        streak: {
          schedules: [{ from: "2020-01-01", weekdays: [0, 1, 2, 3, 4, 5, 6] }],
          attendance: [],
        },
      }),
    );
    localStorage.setItem(
      "evento-x:gym",
      JSON.stringify({
        gym: {
          name: "Prueba",
          latitude: -34.6037,
          longitude: -58.3816,
          radius: 200,
        },
        visits: [],
      }),
    );
    Object.defineProperty(navigator, "geolocation", {
      value: { getCurrentPosition: (_success, error) => error({ code: 1 }) },
      configurable: true,
    });
  });
  await page.goto("/#racha");
  await page
    .getByRole("button", { name: "Verificar mi ubicación", exact: true })
    .click();
  await expect(page.locator("#toast")).toContainText("No se pudo obtener");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (success) =>
          success({
            coords: { latitude: -34.6037, longitude: -58.3816, accuracy: 1000 },
          }),
      },
      configurable: true,
    }),
  );
  await page
    .getByRole("button", { name: "Verificar mi ubicación", exact: true })
    .click();
  await expect(page.locator("#toast")).toContainText("imprecisa");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
});
