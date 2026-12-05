import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
await mkdir("output", { recursive: true });
const browser = await chromium.launch();
const iconPage = await browser.newPage();
for (const size of [192, 512]) {
  await iconPage.setViewportSize({ width: size, height: size });
  await iconPage.goto("http://localhost:4173/assets/icon.svg");
  await iconPage.screenshot({ path: `assets/icon-${size}.png` });
}
await iconPage.close();
const context = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
});
const page = await context.newPage();
await page.goto("http://localhost:4173/");
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: "output/evento-x-inicio.png", fullPage: true });
await page.getByRole("button", { name: "Empezar entrenamiento" }).click();
await page.screenshot({
  path: "output/evento-x-entrenamiento.png",
  fullPage: true,
});
await page.getByRole("link", { name: "Progreso", exact: true }).click();
await page.screenshot({ path: "output/evento-x-progreso.png", fullPage: true });
await page.getByRole('link', { name: 'Racha', exact: true }).click();
await page.getByRole('heading', { name: 'Tu racha', exact: true }).waitFor();
await page.screenshot({ path: 'output/evento-x-racha.png', fullPage: true });
await context.close();
const desktop = await browser.newPage({
  viewport: { width: 1440, height: 1100 },
  reducedMotion: "reduce",
});
await desktop.goto("http://localhost:4173/");
await desktop.screenshot({
  path: "output/evento-x-escritorio.png",
  fullPage: true,
});
await desktop.close();
const videoContext = await browser.newContext({
  viewport: { width: 412, height: 915 },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  recordVideo: { dir: "output/video", size: { width: 412, height: 915 } },
});
const videoPage = await videoContext.newPage();
await videoPage.goto("http://localhost:4173/");
await videoPage.waitForTimeout(2700);
await videoContext.close();
await videoPage.video().saveAs("output/evento-x-intro.webm");
await browser.close();
console.log("Iconos y vistas previas creados en assets/ y output/.");
