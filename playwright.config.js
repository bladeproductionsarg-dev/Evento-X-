import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  use: {
    timezoneId: "America/Argentina/Buenos_Aires",
    baseURL: "http://localhost:4173",
    viewport: { width: 412, height: 915 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  },
  webServer: {
    command: "npm start",
    url: "http://localhost:4173",
    reuseExistingServer: true,
  },
  reporter: "list",
});
