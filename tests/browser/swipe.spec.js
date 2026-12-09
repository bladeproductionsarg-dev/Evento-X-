import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

// A real finger through Chrome's input pipeline (touch-action: pan-y applies, as on the phone).
async function drag(page, from, to, steps = 8, pause = 0) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x, y) => [{ x, y, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(...from) });
  for (let i = 1; i <= steps; i++)
  {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps) });
    if (pause) await page.waitForTimeout(pause);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("swiping moves between the sections in the order of the bar; vertical drags and the ends do not", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("evento-x:last-seen", String(Date.now())));
  await page.goto("/#inicio");
  await page.locator("main > *").first().waitFor();
  await page.evaluate(() => document.querySelector("#splash")?.setAttribute("hidden", ""));
  const y = 500;
  await drag(page, [360, y], [60, y]);
  await expect(page).toHaveURL(/#rutina$/);
  await drag(page, [360, y], [60, y]);
  await expect(page).toHaveURL(/#racha$/);
  await expect(page.locator(".bottom-nav [aria-current=page]")).toContainText("Racha");
  await drag(page, [60, y], [360, y]);
  await expect(page).toHaveURL(/#rutina$/);
  // A short, slow drag goes back into place (a quick flick of the same length would change section).
  await drag(page, [300, y], [250, y], 5, 60);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/#rutina$/);
  // Mostly vertical: it scrolls, never changes section.
  await drag(page, [200, 700], [120, 300]);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/#rutina$/);
  await drag(page, [60, y], [360, y]);
  await expect(page).toHaveURL(/#inicio$/);
  // Inicio is the first one: nothing before it.
  await drag(page, [60, y], [360, y]);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/#inicio$/);
  await expect(page.locator("main")).toHaveCSS("opacity", "1");
  await expect(page.locator("main")).toHaveCSS("transform", "none");
});
