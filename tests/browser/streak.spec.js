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
  // No button: saving the gym checks right away, and the arrival is recorded on its own.
  await expect(page.getByRole("button", { name: "Verificar mi ubicación" })).toHaveCount(0);
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await expect(page.getByTestId("streak-reason")).toContainText("Asistencia confirmada a las 15:00");
  await expect(page.getByTestId("auto-status")).toContainText("Última revisión: 15:00");
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await page.clock.setSystemTime(new Date("2026-12-08T15:00:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await expect(page.getByTestId("streak-reason")).toContainText("Hoy descansás");
  await page.goto("/#inicio");
  await expect(page.locator(".home-stack")).toHaveAttribute("data-mode", "rest");
  await page.goto("/#racha");
  // Next Monday the phone is far from the gym: the automatic check finds nothing and the day is lost at midnight.
  await context.setGeolocation({ latitude: -34.6, longitude: -58.5, accuracy: 10 });
  await page.clock.setSystemTime(new Date("2026-12-14T23:59:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await page.clock.setSystemTime(new Date("2026-12-15T00:01:00-03:00"));
  await page.reload();
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await expect(page.locator(".streak-best")).toContainText("Mejor racha 1");
});

test("the automatic check: denied, imprecise or far GPS never adds an attendance; arriving does", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-07T15:00:00-03:00") });
  await page.addInitScript(() => {
    if (!localStorage.getItem("evento-x:v1")) {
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
          gym: { name: "Prueba", latitude: -34.6037, longitude: -58.3816, radius: 200 },
          visits: [],
        }),
      );
    }
    // The test moves the phone by changing window.fix: null = permission denied.
    window.fix = null;
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (success, error) =>
          window.fix ? success({ coords: window.fix }) : error({ code: 1 }),
      },
      configurable: true,
    });
  });
  await page.goto("/#racha");
  await expect(page.locator(".location-feedback")).toContainText("No se pudo obtener");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await page.evaluate(() => (window.fix = { latitude: -34.6037, longitude: -58.3816, accuracy: 1000 }));
  await page.clock.runFor(3 * 60000);
  await expect(page.locator(".location-feedback")).toContainText("imprecisa");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await page.evaluate(() => (window.fix = { latitude: -34.6, longitude: -58.5, accuracy: 10 }));
  await page.clock.runFor(3 * 60000);
  await expect(page.locator(".location-feedback")).toContainText("Todavía no llegaste: estás a 10,8 km del gimnasio");
  await expect(page.getByTestId("streak-count")).toHaveText("0");
  await page.evaluate(() => (window.fix = { latitude: -34.6038, longitude: -58.3817, accuracy: 12 }));
  await page.clock.runFor(3 * 60000);
  await expect(page.getByTestId("streak-count")).toHaveText("1");
  await expect(page.locator(".location-feedback")).toContainText("Llegada detectada");
});

test("the gym can be chosen on the map: search by name, tap to adjust, or paste a Google Maps link", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // No network in tests: an empty tile and a canned search answer.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
  await page.route("https://*.basemaps.cartocdn.com/**", (route) => route.fulfill({ contentType: "image/png", body: png }));
  let asked = "";
  await page.route("https://nominatim.openstreetmap.org/**", (route) => {
    asked = new URL(route.request().url()).searchParams.get("q");
    route.fulfill({ json: [{ name: "SportClub Caballito", display_name: "SportClub Caballito, Avenida Rivadavia 5000, Caballito, Buenos Aires", lat: "-34.6181234", lon: "-58.4381234" }] });
  });
  await page.goto("/#racha");
  await page.getByRole("button", { name: "Buscar en el mapa" }).click();
  const sheet = page.getByRole("dialog", { name: "Elegir el gimnasio en el mapa" });
  await expect(sheet.locator(".leaflet-container")).toBeVisible();
  await sheet.getByLabel("Buscar gimnasio").fill("sportclub caballito");
  await sheet.getByRole("button", { name: "Buscar", exact: true }).click();
  await sheet.getByRole("button", { name: /SportClub Caballito/ }).click();
  expect(asked).toBe("sportclub caballito");
  await expect(sheet.locator(".leaflet-overlay-pane path")).toHaveCount(1); // the zone
  await expect(sheet.locator(".map-pin img")).toBeVisible(); // the star as the pin
  // The zone follows the chosen radius.
  await sheet.getByRole("button", { name: "300 m" }).click();
  await expect(sheet.getByText(/zona de 300 m/)).toBeVisible();
  await sheet.getByRole("button", { name: "Usar «SportClub Caballito»" }).click();
  const lat = page.locator('#gym-form input[name="latitude"]');
  await expect(lat).toHaveValue("-34.6181234");
  await expect(page.locator('#gym-form input[name="longitude"]')).toHaveValue("-58.4381234");
  await expect(page.getByLabel("Radio de detección")).toHaveValue("300");
  // No coordinates on screen: only where it is, in words.
  await expect(page.getByText("Lugar elegido en el mapa")).toBeVisible();
  await expect(page.getByLabel("Latitud")).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Nombre del gimnasio" })).toHaveValue("SportClub Caballito");

  // A full link pasted from Google Maps: the place's pin wins over the map view in the link.
  await page.getByRole("button", { name: "Buscar en el mapa" }).click();
  await sheet.getByLabel("¿Lo tenés en Google Maps?").fill("https://www.google.com/maps/place/Gym/@-34.50,-58.50,17z/data=!3d-34.5011111!4d-58.5022222");
  await sheet.getByRole("button", { name: "Usar «Gym»" }).click();
  await expect(lat).toHaveValue("-34.5011111");
  // The name the user already wrote is kept.
  await expect(page.getByRole("textbox", { name: "Nombre del gimnasio" })).toHaveValue("SportClub Caballito");

  // Tapping the map moves the point.
  await page.getByRole("button", { name: "Buscar en el mapa" }).click();
  const box = await sheet.locator(".map-canvas").boundingBox();
  await page.mouse.click(box.x + box.width * 0.75, box.y + box.height * 0.32);
  await sheet.getByRole("button", { name: /^Usar/ }).click();
  expect(Number(await lat.inputValue())).toBeGreaterThan(-34.5011111);
  await page.getByRole("button", { name: "Guardar gimnasio", exact: true }).click();
  await expect(page.getByRole("heading", { name: "SportClub Caballito" })).toBeVisible();
  expect(errors).toEqual([]);
});
