import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("exports the data to a file and imports it into an empty install", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#rutina");
  await page.getByRole("button", { name: "Empezar", exact: true }).click();
  await page.getByRole("button", { name: /^Marcar .* como hecho$/ }).first().click();
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  await page.goto("/#perfil");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Exportar mis datos/ }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^evento-x-copia-\d{4}-\d{2}-\d{2}\.json$/);
  const file = testInfo.outputPath("copia.json");
  await download.saveAs(file);
  const backup = JSON.parse(await readFile(file, "utf8"));
  expect(backup.app).toBe("evento-x");
  expect(backup.data.sessions).toHaveLength(1);

  // Simulate the new phone: nothing saved yet.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.goto("/#perfil");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: /Importar una copia/ }).click(),
  ]);
  await chooser.setFiles(file);
  await expect(page.locator("#import-summary")).toContainText("1 sesión");
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await expect(page.locator("#toast")).toContainText("Copia importada");
  await page.reload();
  await page.goto("/#progreso");
  await expect(page.getByText("Tu actividad en este dispositivo")).toBeVisible();
  expect(errors).toEqual([]);
});

test("rejects a file that is not an Evento X backup", async ({ page }, testInfo) => {
  const file = testInfo.outputPath("otro.json");
  await (await import("node:fs/promises")).writeFile(file, '{"hola":1}');
  await page.goto("/#perfil");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: /Importar una copia/ }).click(),
  ]);
  await chooser.setFiles(file);
  await expect(page.locator("#toast")).toContainText("no es una copia de Evento X");
  await expect(page.locator("#import-dialog")).not.toBeVisible();
});
