// End-to-end checks on an Android emulator with the real debug APK (CI only).
// The WebView is driven through Chrome DevTools (Playwright connectOverCDP); the launcher and the widget
// through UiAutomator dumps and taps. Every adb call has a time limit so nothing can hang the run.
import { connectPage } from "./cdp-page.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const PKG = "ar.bladeproductions.eventox.dev";
const ACTIVITY = `${PKG}/ar.bladeproductions.eventox.MainActivity`;
const OUT = process.env.E2E_OUT || "e2e-out";
const GYM = { lat: -34.6037, lon: -58.3816 };
const AWAY = { lat: -34.62, lon: -58.42 }; // ~4 km away
mkdirSync(OUT, { recursive: true });

const results = [];
function check(journey, name, ok, detail = "") {
  results.push({ journey, name, ok: Boolean(ok), detail: String(detail ?? "").slice(0, 400) });
  console.log(`${ok ? "PASS" : "FAIL"} [${journey}] ${name}${detail ? ` — ${detail}` : ""}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const adb = (args, timeout = 60000) =>
  execFileSync("adb", args, { encoding: "utf8", timeout, stdio: ["ignore", "pipe", "pipe"] }).trim();
const shell = async (cmd, timeout = 60000) => adb(["shell", cmd], timeout);
// Both the emulator GPS and Play services' fused location (what geofencing listens to; see DebugLocationReceiver).
const geo = ({ lat, lon }) => {
  adb(["emu", "geo", "fix", String(lon), String(lat)], 15000);
  try {
    adb(["shell", `am broadcast -n ${PKG}/ar.bladeproductions.eventox.DebugLocationReceiver --ef lat ${lat} --ef lon ${lon}`], 15000);
  } catch (error) { console.log("mock location:", error.message.split("\n")[0]); }
};
let shot = 0;
const screenshot = async (name) => {
  const file = `${OUT}/${String(++shot).padStart(2, "0")}-${name}.png`;
  try { writeFileSync(file, execFileSync("adb", ["exec-out", "screencap", "-p"], { timeout: 20000 })); } catch {}
};
const prefs = async (file) => shell(`run-as ${PKG} cat shared_prefs/${file}.xml 2>/dev/null || true`);

// ---- UiAutomator (launcher, dialogs, widget)
async function dump() {
  await shell("uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true", 30000);
  return shell("cat /sdcard/ui.xml", 15000);
}
function nodes(xml) {
  return [...xml.matchAll(/<node [^>]*>/g)].map((m) => {
    const attr = (name) => (m[0].match(new RegExp(` ${name}="([^"]*)"`)) || [])[1] || "";
    const b = attr("bounds").match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    return { text: attr("text"), desc: attr("content-desc"), pkg: attr("package"), res: attr("resource-id"), x: b ? (+b[1] + +b[3]) >> 1 : 0, y: b ? (+b[2] + +b[4]) >> 1 : 0 };
  });
}
async function find(test, timeout = 15000) {
  const until = Date.now() + timeout;
  do {
    const found = nodes(await dump()).find(test);
    if (found) return found;
    await sleep(1500);
  } while (Date.now() < until);
  return null;
}
const tap = (node) => shell(`input tap ${node.x} ${node.y}`);

// Health Connect › Data and access › Activity › Steps › Data sources and priority › Add an app.
async function addStepsPriority() {
  await shell("am start -a android.health.connect.action.HEALTH_HOME_SETTINGS");
  await sleep(3000);
  const intro = await find((n) => /^Get started$/.test(n.text), 6000);
  if (intro) { await tap(intro); await sleep(2500); }
  const path = [/^(Data and access|Browse data)$/, /^Activity$/, /^Steps$/, /^(Data sources and priority|App sources)$/, /^(Add an app|Add app|Add apps)$/, /^Evento X/, /^(Save|Add|Done|OK)$/];
  for (const [i, re] of path.entries()) {
    let node = await find((n) => re.test(n.text), 8000);
    for (let s = 0; !node && s < 3; s++) {
      await shell("input swipe 540 1800 540 700 300");
      node = await find((n) => re.test(n.text), 4000);
    }
    if (!node) {
      writeFileSync(`${OUT}/priority-${i}.xml`, await dump());
      await screenshot(`prioridad-${i}`);
      return `no encontré ${re}`;
    }
    await tap(node);
    await sleep(2000);
  }
  await screenshot("prioridad-pasos");
  await shell("input keyevent KEYCODE_HOME");
  return "agregada";
}

// ---- WebView through DevTools
let current;
async function launch({ start = true } = {}) {
  if (start) await shell(`am start -W -n ${ACTIVITY}`);
  await sleep(2500);
  let pid = "";
  for (let i = 0; i < 20 && !pid; i++) {
    pid = (await shell(`pidof ${PKG} || true`)).split(/\s+/)[0];
    if (!pid) await sleep(1000);
  }
  if (!pid) throw new Error("la app no está corriendo");
  try { adb(["forward", "--remove", "tcp:9333"]); } catch {}
  adb(["forward", "tcp:9333", `localabstract:webview_devtools_remote_${pid}`]);
  if (current) current.close();
  let page;
  for (let i = 0; i < 15 && !page; i++) {
    try { page = await connectPage(9333); } catch (error) { if (i === 14) throw error; await sleep(1000); }
  }
  current = page;
  await page.locator("main > *").waitFor({ timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  return page;
}
async function step(journey, name, fn, minutes = 4) {
  console.log(`--- ${journey}: ${name}`);
  let timer;
  try {
    await Promise.race([
      fn(),
      new Promise((_, reject) => (timer = setTimeout(() => reject(new Error(`tiempo agotado (${minutes} min)`)), minutes * 60000))),
    ]);
  } catch (error) {
    check(journey, name, false, error.message.split("\n")[0]);
    try { writeFileSync(`${OUT}/devices-${journey}.txt`, adb(["devices", "-l"], 10000)); } catch (e) { console.log("adb devices:", e.message); }
    await screenshot(`error-${journey}`);
  } finally {
    clearTimeout(timer);
    writeFileSync(`${OUT}/results.md`, results.map((r) => `- ${r.ok ? "✅" : "❌"} [${r.journey}] ${r.name}${r.detail ? ` — ${r.detail}` : ""}`).join("\n") + "\n");
  }
}
const weekdayName = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][Number(await shell("date +%w"))];
console.log("Emulator weekday:", weekdayName, await shell("date"));

// ---------------------------------------------------------------- Journey 1
await step("1-rutina", "flujo completo", async () => {
  let page = await launch();
  await page.evaluate(() => (location.hash = "rutina"));
  await page.getByRole("button", { name: "+ Nueva" }).click();
  const editor = page.getByRole("dialog", { name: "Nueva rutina" });
  await editor.getByLabel("Nombre de la rutina").fill("Piernas");
  await editor.getByRole("button", { name: weekdayName, exact: true }).click();
  await editor.getByLabel("Series iniciales").fill("2");
  await editor.getByRole("button", { name: "+ Agregar ejercicios" }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill("sentadilla");
  await picker.getByRole("checkbox", { name: /^Sentadilla Piernas$/ }).check();
  await picker.getByRole("checkbox", { name: /Sentadilla búlgara/ }).check();
  await picker.getByRole("button", { name: "Agregar 2 ejercicios" }).click();
  await editor.getByRole("button", { name: "Guardar rutina" }).click();
  await page.evaluate(() => (location.hash = "inicio"));
  await page.getByRole("heading", { name: "Hoy toca Piernas" }).waitFor();
  check("1-rutina", "Inicio muestra «Hoy toca Piernas»", true);
  await screenshot("inicio-hoy-toca");
  await page.getByRole("button", { name: "Empezar Piernas" }).click();
  await page.getByLabel("Peso de la serie 1 en kilogramos").fill("60");
  await page.getByRole("button", { name: "Guardar serie 1" }).click();
  await page.getByLabel("Peso de la serie 2 en kilogramos").fill("60");
  await page.getByRole("button", { name: "Guardar serie 2" }).click();
  await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
  await page.getByRole("heading", { name: "Sentadilla búlgara" }).waitFor();
  await page.getByLabel("Peso de la serie 1 en kilogramos").fill("20");
  await page.getByRole("button", { name: "Guardar serie 1" }).click();
  await page.getByRole("button", { name: "Guardar serie 2" }).waitFor();
  await sleep(4000);
  await screenshot("serie-guardada");
  // Kill the app outright between sets (harsher than swiping it away: no chance to save on the way out).
  await shell(`am force-stop ${PKG}`);
  await sleep(1500);
  page = await launch();
  const heading = await page.locator(".exercise-heading").textContent();
  const current = await page.locator(".set-row.current-set .set-index").textContent();
  const splashHidden = await page.locator("#splash").isHidden();
  check("1-rutina", "al reabrir retoma ejercicio y serie exactos", heading === "Sentadilla búlgara" && current === "2", `${heading} / serie ${current}`);
  check("1-rutina", "no repite la intro al volver entre series", splashHidden);
  await screenshot("retoma-serie-2");
  await page.getByLabel("Peso de la serie 2 en kilogramos").fill("20");
  await page.getByRole("button", { name: "Guardar serie 2" }).click();
  await page.getByRole("button", { name: "Finalizar entrenamiento" }).click();
  await page.locator(".mode-finished").waitFor();
  await page.evaluate(() => (location.hash = "progreso"));
  const history = await page.locator(".history-row").first().textContent();
  check("1-rutina", "la sesión aparece en el historial", history.includes("Piernas"), history);
  await screenshot("historial");
});

// ---------------------------------------------------------------- Journey 2
await step("2-racha", "configuración", async () => {
  await shell("cmd location set-location-enabled true");
  await shell(`appops set ${PKG} android:mock_location allow`);
  for (const p of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "ACCESS_BACKGROUND_LOCATION"])
    await shell(`pm grant ${PKG} android.permission.${p}`);
  geo(GYM);
  await sleep(3000);
  geo(GYM);
  const page = await launch();
  await page.evaluate(() => (location.hash = "racha"));
  await page.getByRole("button", { name: "7 días por semana" }).click();
  for (const day of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"])
    await page.getByRole("button", { name: day, exact: true }).click();
  await page.getByRole("button", { name: "Guardar mis días" }).click();
  await page.getByRole("textbox", { name: "Nombre del gimnasio" }).fill("Gimnasio de prueba");
  await page.getByLabel("Latitud").fill(String(GYM.lat));
  await page.getByLabel("Longitud").fill(String(GYM.lon));
  await page.getByRole("button", { name: "Guardar gimnasio" }).click();
  await page.waitForTimeout(1500);
  // Go away before turning detection on, so the arrival is a real entry.
  geo(AWAY);
  await sleep(4000);
  await page.getByRole("button", { name: "Activar", exact: true }).click();
  await page.locator("#confirm-background").click();
  await page.waitForTimeout(3000);
  const reason = await page.getByTestId("streak-reason").textContent();
  check("2-racha", "antes de llegar: «Esperando llegada al gimnasio»", reason.includes("Esperando llegada"), reason);
  const prefsXml = await prefs("evento_x_gym");
  check("2-racha", "zona de Android registrada", /name="registered" value="true"/.test(prefsXml), prefsXml.match(/registered[^/]*/)?.[0]);
  await screenshot("racha-esperando");
});

await step("2-racha", "llegada con el teléfono bloqueado", async () => {
  await shell("input keyevent KEYCODE_HOME");
  await shell("input keyevent KEYCODE_SLEEP");
  let visits = "";
  const started = Date.now();
  // Walk in: a few fixes on the way, then stay inside (enter or dwell after 2 minutes).
  for (const t of [0.6, 0.3, 0.1, 0, 0]) {
    geo({ lat: GYM.lat + (AWAY.lat - GYM.lat) * t, lon: GYM.lon + (AWAY.lon - GYM.lon) * t });
    await sleep(5000);
  }
  while (Date.now() - started < 6 * 60000) {
    geo(GYM);
    visits = await prefs("evento_x_gym");
    if (visits.includes("geofence")) break;
    await sleep(10000);
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  check("2-racha", "Android registró la llegada con pantalla bloqueada (geofence)", visits.includes("geofence"), `${seconds} s`);
  writeFileSync(`${OUT}/gym-prefs-after-arrival.xml`, visits);
}, 8);

await step("2-racha", "una sola asistencia y motivo visible", async () => {
  // Leave and come back, open the app several times: still one attendance.
  geo(AWAY);
  await sleep(20000);
  geo(GYM);
  await sleep(20000);
  await shell("input keyevent KEYCODE_WAKEUP");
  await shell("wm dismiss-keyguard");
  let page = await launch();
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(2000);
  const count1 = await page.getByTestId("streak-count").textContent();
  const reason = await page.getByTestId("streak-reason").textContent();
  await screenshot("racha-confirmada");
  // Verify from the app too.
  const verify = page.getByRole("button", { name: "Verificar mi ubicación", exact: true });
  if (await verify.isVisible()) await verify.click();
  await page.waitForTimeout(3000);
  await shell(`am force-stop ${PKG}`);
  page = await launch();
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(1500);
  const count2 = await page.getByTestId("streak-count").textContent();
  check("2-racha", "la llegada suma exactamente una asistencia", count1 === "1" && count2 === "1", `antes ${count1}, después ${count2}`);
  check("2-racha", "«Asistencia confirmada a las HH:MM»", /Asistencia confirmada a las \d\d:\d\d/.test(reason), reason);
  await page.evaluate(() => (location.hash = "inicio"));
  await page.waitForTimeout(800);
  const home = await page.locator(".workout-hero").first().textContent();
  // Journey 1 already finished today's session, and a finished session leads Inicio for six hours.
  if (await page.locator(".mode-finished").isVisible())
    check("2-racha", "Inicio: sesión de hoy terminada (la llegada se ve en Racha)", /Piernas/.test(home), home.replace(/\s+/g, " ").slice(0, 160));
  else
    check("2-racha", "Inicio: «Llegada confirmada · Hoy toca …»", /LLEGADA CONFIRMADA/i.test(home) && /Hoy toca Piernas/.test(home), home.replace(/\s+/g, " ").slice(0, 160));
  await screenshot("inicio-llegada-confirmada");
  // Native store keeps the date and time of the visit, never a route.
  const xml = await prefs("evento_x_gym");
  const visitsJson = (xml.match(/name="visits">([^<]*)</) || [])[1]?.replaceAll("&quot;", '"') || "[]";
  const visitList = JSON.parse(visitsJson);
  const onlyDateTime = visitList.every((v) => Object.keys(v).every((k) => ["date", "at", "source"].includes(k)));
  check("2-racha", "solo se guarda fecha/hora de la visita", visitList.length === 1 && onlyDateTime, visitsJson);
});

await step("2-racha", "permiso revocado se explica", async () => {
  await shell(`pm revoke ${PKG} android.permission.ACCESS_BACKGROUND_LOCATION`);
  const page = await launch();
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(1500);
  // Today already counts, so the reason stays "confirmada"; the gym panel shows the missing permission.
  const text = await page.locator("main").textContent();
  check("2-racha", "sin «Permitir siempre» la app lo indica", /Permitir siempre|ubicación siempre/.test(text));
  await screenshot("racha-sin-permiso-siempre");
  await shell(`pm grant ${PKG} android.permission.ACCESS_BACKGROUND_LOCATION`);
});

// ---------------------------------------------------------------- Journey 3
await step("3-pasos", "Health Connect y widget", async () => {
  for (const p of ["READ_STEPS", "READ_HEALTH_DATA_IN_BACKGROUND", "WRITE_STEPS"]) {
    try { await shell(`pm grant ${PKG} android.permission.health.${p}`); } catch (e) { console.log("grant", p, e.message); }
  }
  const granted = await shell(`dumpsys package ${PKG} | grep -E "health.READ_STEPS|READ_HEALTH_DATA_IN_BACKGROUND" || true`);
  writeFileSync(`${OUT}/health-permissions.txt`, granted);
  await shell(`am broadcast -n ${PKG}/ar.bladeproductions.eventox.DebugStepsReceiver --el count 4321`);
  await sleep(4000);
  let seen = adb(["logcat", "-d", "-s", "EventoXDebug"], 20000);
  console.log(seen);
  // Health Connect only aggregates sources on its priority list. A test app granted via adb may not be on it;
  // add it through Health Connect's own screens, as a person would.
  if (/aggregate today=(null|0)\b/.test(seen) && /raw today records=[1-9]/.test(seen)) {
    console.log("priority:", await addStepsPriority());
    await shell(`am broadcast -n ${PKG}/ar.bladeproductions.eventox.DebugStepsReceiver --el count 0`);
    await sleep(4000);
    seen = adb(["logcat", "-d", "-s", "EventoXDebug"], 20000);
    console.log(seen.split("\n").slice(-3).join("\n"));
  }
  writeFileSync(`${OUT}/health-debug.txt`, seen);
  let page = await launch();
  await page.evaluate(() => (location.hash = "pasos"));
  await page.getByRole("button", { name: "Actualizar ahora" }).click().catch(() => {});
  await page.waitForTimeout(3000);
  const inApp = await page.getByTestId("steps-count").textContent();
  check("3-pasos", "la app lee el total de hoy de Health Connect", inApp === "4.321", inApp);
  await screenshot("pasos-app");
  const pin = page.getByRole("button", { name: "Agregar widget «Pasos de hoy»" });
  let pinned = false;
  if (await pin.isVisible()) {
    await pin.click();
    await sleep(2500);
    await screenshot("pin-dialog");
    const add = await find((n) => /^(Add|ADD|Agregar|AGREGAR|Add automatically|Add to home screen|Agregar a la pantalla principal|Añadir)$/.test(n.text));
    if (add) { await tap(add); pinned = true; }
    else writeFileSync(`${OUT}/pin-dialog.xml`, await dump());
  }
  check("3-pasos", "el lanzador acepta el widget «Pasos de hoy»", pinned);
  await shell("input keyevent KEYCODE_HOME");
  await sleep(4000);
  await screenshot("home-con-widget");
  const onHome = await find((n) => n.text === "4.321");
  writeFileSync(`${OUT}/home.xml`, await dump());
  check("3-pasos", "el widget en la pantalla principal muestra el total de hoy", onHome);
  const caption = onHome ? await find((n) => n.text.startsWith("Actualizado"), 3000) : null;
  check("3-pasos", "el widget muestra la hora de la última lectura", Boolean(caption), caption?.text);
  if (onHome) {
    await tap(onHome);
    await sleep(3000);
    page = await launch({ start: false });
    const hash = await page.evaluate(() => location.hash);
    check("3-pasos", "tocar el widget abre la sección de pasos", hash === "#pasos", hash);
    await screenshot("toque-abre-pasos");
  }
  // Revoke the permission: the widget must say so and lead to where it can be enabled.
  await shell(`pm revoke ${PKG} android.permission.health.READ_STEPS`);
  await sleep(1500);
  page = await launch();
  await page.waitForTimeout(2000);
  await shell("input keyevent KEYCODE_HOME");
  await sleep(3000);
  const revoked = await find((n) => n.text.includes("Falta permiso"));
  await screenshot("widget-sin-permiso");
  check("3-pasos", "sin permiso el widget lo indica claramente", revoked, revoked?.text);
  if (revoked) {
    await tap(revoked);
    await sleep(3000);
    page = await launch({ start: false });
    const visible = await page.getByRole("button", { name: "Permitir leer mis pasos" }).isVisible();
    check("3-pasos", "el toque lleva a habilitar el permiso", visible);
    await screenshot("toque-sin-permiso");
  }
  // Two widgets show the same total.
  await shell(`pm grant ${PKG} android.permission.health.READ_STEPS`);
  await shell(`appwidget grantbind --package ${PKG}`);
  await shell(`am start -W -n ${PKG}/ar.bladeproductions.eventox.DebugWidgetHostActivity`);
  await sleep(6000);
  const second = await find((n) => n.text === "4.321" && n.pkg === PKG);
  await screenshot("segundo-widget");
  check("3-pasos", "una segunda instancia muestra el mismo total", second);
});

writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
writeFileSync(`${OUT}/results.md`, results.map((r) => `- ${r.ok ? "✅" : "❌"} [${r.journey}] ${r.name}${r.detail ? ` — ${r.detail}` : ""}`).join("\n") + "\n");
if (current) current.close();
console.log(`${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
