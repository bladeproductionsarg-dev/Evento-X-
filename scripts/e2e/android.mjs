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
  execFileSync("adb", args, { encoding: "utf8", timeout, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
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
  try { writeFileSync(file, execFileSync("adb", ["exec-out", "screencap", "-p"], { timeout: 20000, maxBuffer: 64 * 1024 * 1024 })); } catch (error) { console.log(`captura ${name}:`, error.message.split("\n")[0]); }
};
const prefs = async (file) => shell(`run-as ${PKG} cat shared_prefs/${file}.xml 2>/dev/null || true`);
const unxml = (text) => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&#10;", "\n").replaceAll("&apos;", "'").replaceAll("&amp;", "&");
// The app's saved state as written to disk (Capacitor Preferences file).
async function savedState() {
  const xml = await prefs("CapacitorStorage");
  const raw = xml.match(/<string name="evento-x:v1">([\s\S]*?)<\/string>/)?.[1];
  try { return raw ? JSON.parse(unxml(raw)) : null; } catch { return null; }
}

// ---- UiAutomator (launcher, dialogs, widget)
// The widget draws its number inside the ring (a picture), and says it in the widget's description.
const widgetShows = (n, label) => n.text === label || (n.desc ?? "").startsWith(`Pasos de hoy: ${label}.`);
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
  // 0.7.6: a cold start always plays the intro (a few seconds, it cannot be skipped): the checks start after it,
  // as a user would. Bringing an open app back does not play it, and then this returns at once.
  await page.locator('.moment[data-moment="intro"]').waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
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
// 0.7.1: the app shows only its permissions screen until everything the automatic recording needs is granted.
// Here they are granted through adb, as if the person tapped «Permitir» on each.
async function grantAll() {
  await shell("cmd location set-location-enabled true");
  for (const p of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "ACCESS_BACKGROUND_LOCATION", "ACTIVITY_RECOGNITION", "health.READ_STEPS", "health.READ_HEALTH_DATA_IN_BACKGROUND", "POST_NOTIFICATIONS"]) {
    try { await shell(`pm grant ${PKG} android.permission.${p}`); } catch (error) { console.log("grant", p, error.message.split("\n")[0]); }
  }
  await shell(`dumpsys deviceidle whitelist +${PKG}`);
  await shell(`appops set ${PKG} SCHEDULE_EXACT_ALARM allow`);
}
const gate = (page) => page.getByTestId("permissions-gate");
// Out and back in, as after returning from Android's settings: the app checks its permissions again on resume.
async function reopen() {
  await shell("input keyevent KEYCODE_HOME");
  await sleep(1500);
  return launch();
}
const weekdayName = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"][Number(await shell("date +%w"))];
console.log("Emulator weekday:", weekdayName, await shell("date"));

// ---------------------------------------------------------------- Journey 0: update from 0.6.0
// The 0.6.0 debug build (same code as the installed 0.6.0, same debug key as this run) is installed first;
// we create a routine, a saved session, a session in course and an attendance, install 0.7 on top and check.
const OLD_APK = process.env.E2E_OLD_APK;
const NEW_APK = process.env.E2E_NEW_APK || "android/app/build/outputs/apk/debug/app-debug.apk";
if (OLD_APK) {
  let before = "";
  await step("0-actualizacion", "preparar datos en la 0.6.0", async () => {
    await shell("cmd location set-location-enabled true");
    await shell(`appops set ${PKG} android:mock_location allow`);
    for (const p of ["ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION"]) await shell(`pm grant ${PKG} android.permission.${p}`);
    geo(GYM);
    const page = await launch();
    console.log("versión instalada:", await shell(`dumpsys package ${PKG} | grep versionName || true`));
    await page.evaluate(() => (location.hash = "rutina"));
    await page.getByRole("button", { name: "+ Nueva" }).click();
    const editor = page.getByRole("dialog", { name: "Nueva rutina" });
    await editor.getByLabel("Nombre de la rutina").fill("Actualización");
    await editor.getByRole("button", { name: weekdayName, exact: true }).click();
    await editor.getByLabel("Series iniciales").fill("2");
    await editor.getByRole("button", { name: "+ Agregar ejercicios" }).click();
    const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
    await picker.getByLabel("Buscar ejercicio").fill("sentadilla");
    await picker.getByRole("checkbox", { name: /^Sentadilla Piernas/ }).check();
    await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
    await editor.getByRole("button", { name: "Guardar rutina" }).click();
    // A finished session…
    await page.evaluate(() => (location.hash = "inicio"));
    await page.getByRole("button", { name: "Empezar Actualización" }).click();
    await page.getByLabel("Peso de la serie 1 en kilogramos").fill("50");
    await page.getByRole("button", { name: "Guardar serie 1" }).click();
    await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
    await page.locator(".mode-finished").waitFor();
    // …the streak with today's attendance, verified from the app…
    await page.evaluate(() => (location.hash = "racha"));
    await page.getByRole("button", { name: "7 días por semana" }).click();
    for (const day of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"])
      await page.getByRole("button", { name: day, exact: true }).click();
    await page.getByRole("button", { name: "Guardar mis días" }).click();
    await page.getByRole("textbox", { name: "Nombre del gimnasio" }).fill("Gimnasio 0.6");
    await page.getByLabel("Latitud").fill(String(GYM.lat));
    await page.getByLabel("Longitud").fill(String(GYM.lon));
    await page.getByRole("button", { name: "Guardar gimnasio" }).click();
    await page.waitForTimeout(1500);
    geo(GYM);
    await page.getByRole("button", { name: "Verificar mi ubicación", exact: true }).click();
    await page.waitForTimeout(5000);
    before = await page.getByTestId("streak-count").textContent();
    // The emulator's first GPS fix can be late: the 0.6 app is asked once more before going on.
    for (let attempt = 0; attempt < 2 && before !== "1"; attempt++) {
      geo(GYM);
      await sleep(4000);
      await page.getByRole("button", { name: "Verificar mi ubicación", exact: true }).click();
      await page.waitForTimeout(6000);
      before = await page.getByTestId("streak-count").textContent();
    }
    // …and a session in course, stopped after its first set. With today's session finished, 0.6.0's Inicio
    // has no start button, so it starts from the routine card.
    await page.evaluate(() => (location.hash = "rutina"));
    await page.locator(".routine-card", { hasText: "Actualización" }).getByRole("button", { name: "Empezar", exact: true }).click();
    await page.getByLabel("Peso de la serie 1 en kilogramos").fill("55");
    await page.getByRole("button", { name: "Guardar serie 1" }).click();
    await sleep(3000);
    await screenshot("0.6-antes-de-actualizar");
  }, 6);
  await step("0-actualizacion", "datos de la 0.6.0 sobreviven a la 0.8", async () => {
    current?.close();
    current = null;
    const installed = adb(["install", "-r", NEW_APK], 180000);
    check("0-actualizacion", "la 0.8 se instala encima de la 0.6.0 sin desinstalar", /Success/.test(installed), installed.split("\n").at(-1));
    const version = await shell(`dumpsys package ${PKG} | grep versionName || true`);
    check("0-actualizacion", "versión instalada 0.8.2", /0\.8\.2/.test(version), version.trim());
    let page = await launch();
    // The 0.6.0 only had precise location: the 0.7.1 asks for the rest before showing anything else.
    await gate(page).waitFor({ timeout: 10000 }).catch(() => {});
    const asked = await gate(page).textContent().catch(() => "");
    check("6-permisos", "al actualizar, la app pide los permisos que faltan antes de abrir", /Ubicación siempre/.test(asked) && /Health Connect/.test(asked) && (await page.locator(".bottom-nav").isHidden()), asked.replace(/\s+/g, " ").slice(0, 160));
    await screenshot("0.7-pide-permisos");
    await grantAll();
    page = await reopen();
    await gate(page).waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
    check("6-permisos", "con todo permitido la pantalla de permisos se cierra sola", (await gate(page).count()) === 0);
    // 0.7.2: one card per exercise. The squat had 1 of 2 sets done in 0.6: it stays pending, with that set proposed.
    const card = page.getByTestId("lift-0");
    const name = await card.locator("h3").textContent().catch(() => "");
    const kg = await page.getByLabel("Peso máximo de Sentadilla en kilogramos").getAttribute("value").catch(() => "");
    const pending = /is-next/.test((await card.getAttribute("class").catch(() => "")) ?? "");
    check("0-actualizacion", "la sesión en curso de la 0.6 sigue abierta, con la serie hecha propuesta", name === "Sentadilla" && pending && kg === "55", `${name} · pendiente ${pending} · ${kg} kg`);
    await screenshot("0.7-retoma-sesion-de-la-0.6");
    await page.evaluate(() => (location.hash = "rutina"));
    await page.getByRole("link", { name: "Volver al inicio" }).click().catch(() => {});
    await page.evaluate(() => (location.hash = "progreso"));
    await page.waitForTimeout(800);
    const history = await page.locator(".history-row").first().textContent().catch(() => "");
    check("0-actualizacion", "la sesión guardada en la 0.6 está en el historial", history.includes("Actualización"), history);
    await page.evaluate(() => (location.hash = "racha"));
    await page.waitForTimeout(1500);
    const after = await page.getByTestId("streak-count").textContent();
    check("0-actualizacion", "la racha y su asistencia se conservan", before === "1" && after === "1", `antes ${before}, después ${after}`);
    const why = await page.getByTestId("streak-why").textContent().catch(() => "");
    check("0-actualizacion", "el historial de la racha explica la asistencia de la 0.6", /racha encendida a las \d\d:\d\d/.test(why), why.slice(0, 120));
    check("0-actualizacion", "una asistencia ya celebrada en la 0.6 no se vuelve a celebrar", (await page.locator('.moment:not([data-moment="intro"]), .streak-moment').count()) === 0);
    const gymName = await page.locator(".gym-status h3").textContent().catch(() => "");
    check("0-actualizacion", "el gimnasio guardado se conserva", gymName.includes("Gimnasio 0.6"), gymName);
    await page.evaluate(() => (location.hash = "rutina"));
    await screenshot("0.7-datos-conservados");
    current?.close();
    current = null;
  }, 8);
  // The other journeys start from a clean install of 0.7, even if the update journey failed half-way.
  current?.close();
  current = null;
  if (!/0\.8\.2/.test(await shell(`dumpsys package ${PKG} | grep versionName || true`))) {
    console.log("la 0.8 no quedó instalada; la instalo para los demás recorridos");
    console.log(adb(["install", "-r", NEW_APK], 180000).split("\n").at(-1));
  }
  await shell(`pm clear ${PKG}`);
  await sleep(2000);
}

// ---------------------------------------------------------------- Journey 1
await step("1-rutina", "flujo completo", async () => {
  let page = await launch();
  // A fresh install opens with the intro (the emblem; still card with «Quitar animaciones» on).
  const introAt = await page.evaluate(() => window.__eventoX?.intro ?? null);
  check("5-animaciones", "arranque en frío: se reproduce la intro (una sola presentación)", Boolean(introAt));
  await page.locator(".moment").waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
  // A fresh install: the permissions screen first, with every item and no navigation.
  await gate(page).waitFor({ timeout: 10000 });
  const items = await page.locator(".gate-item").count();
  check("6-permisos", "instalación nueva: pantalla de permisos obligatoria antes de usar la app", items >= 6 && (await page.locator(".bottom-nav").isHidden()), `${items} permisos`);
  await screenshot("permisos-obligatorios");
  // The first one through Android's real dialog: «Permitir ubicación» → «Mientras la app está en uso».
  await gate(page).locator(".gate-next").click();
  await sleep(2500);
  // A failed UI dump must not stop the journey: the remaining permissions are granted below anyway.
  const allow = await find((n) => /^(While using the app|Mientras la app está en uso|Only this time|Allow|Permitir)$/i.test(n.text), 8000).catch((error) => (console.log("diálogo:", error.message.split("\n")[0]), null));
  if (allow) await tap(allow);
  await sleep(2500);
  page = await launch({ start: false });
  const precise = await page.locator('.gate-item[data-permission="location"]').getAttribute("class").catch(() => "");
  check("6-permisos", "permitir en el diálogo de Android marca la ubicación como lista", /is-granted/.test(precise), allow?.text ?? "sin diálogo");
  await grantAll();
  page = await reopen();
  await gate(page).waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  check("6-permisos", "con todo permitido se abre la app", (await gate(page).count()) === 0 && (await page.locator(".bottom-nav").isVisible()));
  await page.evaluate(() => (location.hash = "rutina"));
  await page.getByRole("button", { name: "+ Nueva" }).click();
  const editor = page.getByRole("dialog", { name: "Nueva rutina" });
  await editor.getByLabel("Nombre de la rutina").fill("Piernas");
  await editor.getByRole("button", { name: weekdayName, exact: true }).click();
  await editor.getByLabel("Series iniciales").fill("2");
  await editor.getByRole("button", { name: "+ Agregar ejercicios" }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill("sentadilla");
  await picker.getByRole("checkbox", { name: /^Sentadilla Piernas ·/ }).check();
  await picker.getByRole("checkbox", { name: /Sentadilla búlgara/ }).check();
  // 0.8.1: a body-weight exercise comes in as «solo repeticiones» (no weight).
  await picker.getByLabel("Buscar ejercicio").fill("flexiones de brazos");
  await picker.getByRole("checkbox", { name: /^Flexiones de brazos/ }).check();
  await picker.getByRole("button", { name: "Agregar 3 ejercicios" }).click();
  const repsOnlyBox = await page.evaluate(() => document.querySelector('[aria-label="Solo repeticiones en Flexiones de brazos"]')?.checked === true).catch(() => false);
  const kgField = await page.evaluate(() => document.querySelectorAll('[aria-label="Peso de Flexiones de brazos"]').length).catch(() => -1);
  check("7-avisos", "un ejercicio de peso corporal entra como «solo repeticiones», sin campo de peso", repsOnlyBox && kgField === 0, `marcado ${repsOnlyBox} · campos de kg ${kgField}`);
  await editor.getByRole("button", { name: "Guardar rutina" }).click();
  await page.evaluate(() => (location.hash = "inicio"));
  await page.getByRole("heading", { name: "Hoy toca Piernas" }).waitFor();
  check("1-rutina", "Inicio muestra «Hoy toca Piernas»", true);
  await screenshot("inicio-hoy-toca");
  await page.getByRole("button", { name: "Empezar Piernas" }).click();
  // The squat rack is busy: replace it only for today with the first suggestion.
  await page.getByTestId("lift-0").getByRole("button", { name: "Reemplazar por hoy" }).click();
  const swap = page.getByRole("dialog");
  const suggestion = (await swap.locator(".pick-row.suggested strong").first().textContent()).trim();
  await swap.locator(".pick-row.suggested").first().click();
  await page.getByRole("heading", { name: suggestion, exact: true }).waitFor();
  const note = await page.locator(".swap-note").textContent();
  check("4-entrenamiento", "reemplazo solo por hoy con una sugerencia del mismo grupo", note === "Hoy en lugar de Sentadilla", `${suggestion} · ${note}`);
  // 0.7.2: each exercise is marked done once, with its top weight and reps.
  // The suggestion can be a body-weight squat: since 0.8.1 that one has no weight field.
  const weighted = (await page.getByLabel(`Peso máximo de ${suggestion} en kilogramos`).count()) > 0;
  if (weighted) await page.getByLabel(`Peso máximo de ${suggestion} en kilogramos`).fill("60");
  await page.getByRole("button", { name: `Marcar ${suggestion} como hecho` }).click();
  await page.waitForTimeout(800);
  const first = await page.getByTestId("lift-0").textContent();
  check("4-entrenamiento", "un ejercicio se marca hecho con peso máximo y repeticiones", weighted ? /60 kg × 10/.test(first) : /10 repeticiones/.test(first), first.replace(/\s+/g, " ").slice(0, 120));
  await sleep(3000);
  await screenshot("ejercicio-hecho");
  // Kill the app outright mid-session (harsher than swiping it away: no chance to save on the way out).
  await shell(`am force-stop ${PKG}`);
  await sleep(1500);
  page = await launch();
  const done = await page.getByTestId("lift-0").getAttribute("class").catch(() => "");
  const next = await page.getByTestId("lift-1").getAttribute("class").catch(() => "");
  const kept = await page.getByTestId("lift-0").textContent().catch(() => "");
  // 0.7.6 (Felipe): opening the app again always plays the intro, also in the middle of a session; then the
  // session is there, as it was left.
  const introAgain = await page.evaluate(() => window.__eventoX?.intro ?? null);
  await page.locator('.moment[data-moment="intro"]').waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  const splashHidden = (await page.locator("#splash").isHidden()) && (await page.locator('.moment[data-moment="intro"]').count()) === 0 && Boolean(introAgain);
  check("1-rutina", "al reabrir sigue la sesión con lo marcado (y el reemplazo de hoy)", /is-done/.test(done) && /is-next/.test(next) && kept.includes(suggestion), `${kept.replace(/\s+/g, " ").slice(0, 80)} · siguiente ${next}`);
  check("1-rutina", "al abrir de nuevo se ve la intro y después la sesión sigue igual", splashHidden);
  await screenshot("retoma-sesion");
  // 0.8.1 (Felipe): the session is on the lock screen, like a music player, with its buttons.
  const notices = async () => shell("dumpsys notification --noredact").catch(() => "");
  let shade = await notices();
  check("7-avisos", "el entrenamiento en curso aparece como notificación de pantalla de bloqueo", /Sentadilla búlgara/.test(shade) && /✓ Hecho/.test(shade), (shade.match(/android\.title=[^\n]*/g) ?? []).filter((line) => /búlgara|Hecho|Flexiones/.test(line)).join(" · ").slice(0, 160));
  await page.getByLabel("Peso máximo de Sentadilla búlgara en kilogramos").fill("20");
  await page.getByRole("button", { name: "Marcar Sentadilla búlgara como hecho" }).click();
  await page.waitForTimeout(1500);
  shade = await notices();
  check("7-avisos", "la notificación sigue a la app: pasa al ejercicio siguiente", /Flexiones de brazos/.test(shade), "");
  // «✓ Hecho» pressed on the lock screen (debug receiver = the same code the button runs): the app marks it.
  await shell(`am broadcast -n ${PKG}/ar.bladeproductions.eventox.DebugNotifyReceiver --es do done`);
  await page.getByTestId("lift-2").locator(".lift-result").waitFor({ timeout: 8000 }).catch(() => {});
  const pushups = await page.getByTestId("lift-2").textContent().catch(() => "");
  check("7-avisos", "«Hecho» en la pantalla de bloqueo marca el ejercicio en la app (solo repeticiones)", /10 repeticiones/.test(pushups) && !/kg/.test(pushups), pushups.replace(/\s+/g, " ").slice(0, 120));
  await screenshot("hecho-desde-bloqueo");
  await page.getByRole("button", { name: "Terminar y guardar sesión" }).click();
  // 0.7.1: no clip. The button confirms the save in place and Inicio shows the summary right away, with its gains.
  await page.getByRole("button", { name: "✓ Sesión guardada" }).waitFor({ timeout: 10000 }).catch(() => {});
  await screenshot("boton-sesion-guardada");
  const summary = page.locator(".mode-finished");
  await summary.waitFor({ timeout: 10000 });
  const savedText = await summary.textContent();
  const stored = await savedState();
  check("4-entrenamiento", "resumen inmediato después del guardado, con el resumen real y sin clip", /Piernas/.test(savedText) && /3 ejercicios/.test(savedText) && stored?.sessions?.length === 1 && (await page.locator('.moment:not([data-moment="intro"])').count()) === 0 && (await page.evaluate(() => location.hash)) === "#inicio", savedText.replace(/\s+/g, " ").slice(0, 160));
  // 0.7.7 (Felipe): Inicio marks the day as done, with the gym's emblem landing (and its sound) once.
  const dayDone = await page.evaluate(() => { const card = document.querySelector('[data-testid="day-done"]'); return card ? { eyebrow: card.querySelector(".eyebrow")?.textContent, emblem: card.querySelector(".flame-done")?.className ?? "", played: Boolean(window.__eventoX?.dayDone) } : null; });
  check("4-entrenamiento", "Inicio: «Día completado» con el emblema del gimnasio animado", dayDone?.eyebrow === "Día completado" && /flame-done/.test(dayDone.emblem) && dayDone.played, JSON.stringify(dayDone));
  await sleep(1200);
  await screenshot("dia-completado");
  const after = await shell("dumpsys notification --noredact").catch(() => "");
  check("7-avisos", "al guardar la sesión la notificación del entrenamiento se va", !/Flexiones de brazos/.test(after) && !/✓ Hecho/.test(after));
  const alarms = await shell(`dumpsys alarm | grep -c "ar.bladeproductions.eventox.REMINDER" || true`);
  check("7-avisos", "el recordatorio de las 20:00 queda programado", Number(alarms.trim()) > 0, `${alarms.trim()} alarmas`);
  await screenshot("resumen-entrenamiento-guardado");
  await page.evaluate(() => (location.hash = "progreso"));
  const history = await page.locator(".history-row").first().textContent();
  check("1-rutina", "la sesión aparece en el historial", history.includes("Piernas"), history);
  const replaced = stored?.sessions?.[0]?.records?.find((record) => record.replaces === "Sentadilla");
  check("4-entrenamiento", "el historial guarda el ejercicio real y qué reemplazó", replaced?.exercise === suggestion, JSON.stringify(replaced));
  await screenshot("historial");
  await page.evaluate(() => (location.hash = "rutina"));
  await page.waitForTimeout(600);
  const preview = await page.locator(".routine-card", { hasText: "Piernas" }).locator(".routine-preview").textContent();
  check("4-entrenamiento", "la plantilla original no cambia", preview.includes("Sentadilla ·") || preview.startsWith("Sentadilla"), preview);
});

// ---------------------------------------------------------------- Journey 2
await step("2-racha", "configuración", async () => {
  await grantAll();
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
  // 0.7 has no coordinate fields: the place is chosen on the map (here, by pasting it).
  await page.getByRole("button", { name: "Buscar en el mapa" }).click();
  await page.getByLabel("¿Lo tenés en Google Maps?").fill(`https://www.google.com/maps/@${GYM.lat},${GYM.lon},17z`);
  await page.getByRole("button", { name: "Usar este punto" }).click();
  // Away from the gym before saving: saving turns detection on by itself (no switch, no «Verificar») and the
  // app checks right away, so the arrival later is a real entry.
  geo(AWAY);
  await sleep(4000);
  check("2-racha", "sin botones de verificación ni de activación", (await page.getByRole("button", { name: /Verificar|^Activar$/ }).count()) === 0);
  await page.getByRole("button", { name: "Guardar gimnasio" }).click();
  await page.waitForTimeout(4000);
  const auto = await page.getByTestId("auto-status").textContent().catch(() => "");
  check("2-racha", "la detección automática queda activa sola al guardar el gimnasio", /Detección automática activa/.test(auto), auto.replace(/\s+/g, " ").slice(0, 140));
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
  await sleep(2000);
  const arrivalShade = await shell("dumpsys notification --noredact").catch(() => "");
  check("7-avisos", "notificación «Llegaste al gimnasio» con el teléfono bloqueado", /Llegaste al gimnasio/.test(arrivalShade), "");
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
  // 0.7.4: the arrival happened with the screen locked; on opening, «Día 1» with its fire plays over the app
  // (no video, nothing covering the screen) and the first fire is unveiled.
  // Opening the app and attaching to it takes a few seconds: the moment may already be playing or gone, so
  // the app notes what it played and the screenshot is taken only if it is still on screen.
  const dayMoment = page.locator('.streak-moment[data-moment="streak"]');
  let played = null;
  for (let i = 0; i < 24 && !played; i++) {
    played = await page.evaluate(() => window.__eventoX?.streakMoment ?? null).catch(() => null);
    if (!played) await page.waitForTimeout(500);
  }
  const label = (await dayMoment.count()) ? await dayMoment.getAttribute("aria-label").catch(() => "") : "";
  if (label) await screenshot("racha-dia-1");
  check("2-racha", "al abrir aparece «Día 1» con su fuego, sin tapar la app", played?.count === 1 && played?.level === 1 && (await page.locator('.moment:not([data-moment="intro"])').count()) === 0, played ? `Día ${played.count} · fuego ${played.level}${label ? " · en pantalla" : ""}` : "no apareció");
  await dayMoment.waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
  check("2-racha", "«Día 1» se va sola", (await dayMoment.count()) === 0);
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(2000);
  const count1 = await page.getByTestId("streak-count").textContent();
  const reason = await page.getByTestId("streak-reason").textContent();
  await screenshot("racha-confirmada");
  // The app's own automatic check runs too while it is open: it must not add a second attendance.
  await page.waitForTimeout(3000);
  await shell(`am force-stop ${PKG}`);
  page = await launch();
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(1500);
  const count2 = await page.getByTestId("streak-count").textContent();
  check("2-racha", "la llegada suma exactamente una asistencia", count1 === "1" && count2 === "1", `antes ${count1}, después ${count2}`);
  await page.waitForTimeout(1500);
  check("2-racha", "volver a abrir no repite la celebración", (await page.locator('.moment:not([data-moment="intro"]), .streak-moment').count()) === 0);
  const why = await page.getByTestId("streak-why").textContent();
  check("2-racha", "«¿Por qué cambió mi racha?» muestra la llegada", /racha encendida a las \d\d:\d\d/.test(why), why.replace(/\s+/g, " ").slice(0, 140));
  check("2-racha", "«Racha encendida a las HH:MM», sin «Android detectó tu llegada»", /Racha encendida a las \d\d:\d\d/.test(reason) && !/Android/.test(reason), reason);
  await page.evaluate(() => (location.hash = "inicio"));
  await page.waitForTimeout(800);
  const home = await page.locator(".workout-hero, .arrival-card").first().textContent();
  // Journey 1 already finished today's session, and a finished session leads Inicio for six hours.
  if (await page.locator(".mode-finished").isVisible())
    check("2-racha", "Inicio: sesión de hoy terminada (la llegada se ve en Racha)", /Piernas/.test(home), home.replace(/\s+/g, " ").slice(0, 160));
  else
    check("2-racha", "Inicio: «Racha encendida · …» con un solo botón", /Racha encendida/i.test(home) && /Hoy: Piernas/.test(home), home.replace(/\s+/g, " ").slice(0, 160));
  await screenshot("inicio-llegada-confirmada");
  // 0.7.6: inside the steps ring, the gym streak as tally marks: one mark for the first attendance.
  const tally = await page.evaluate(() => { const t = document.querySelector('[data-testid="tally"]'); return t ? { label: t.getAttribute("aria-label"), lit: t.querySelectorAll(".tally-mark.lit").length, group: t.dataset.group } : null; }).catch(() => null);
  check("2-racha", "Inicio: la racha en rayas dentro de la rueda de pasos (1 raya)", tally?.lit === 1 && /1 día/.test(tally?.label ?? ""), JSON.stringify(tally));
  // Native store keeps the date and time of the visit, never a route.
  const xml = await prefs("evento_x_gym");
  const visitsJson = (xml.match(/name="visits">([^<]*)</) || [])[1]?.replaceAll("&quot;", '"') || "[]";
  const visitList = JSON.parse(visitsJson);
  const onlyDateTime = visitList.every((v) => Object.keys(v).every((k) => ["date", "at", "source"].includes(k)));
  check("2-racha", "solo se guarda fecha/hora de la visita", visitList.length === 1 && onlyDateTime, visitsJson);
});

await step("2-racha", "permiso revocado: la app lo vuelve a exigir", async () => {
  await shell(`pm revoke ${PKG} android.permission.ACCESS_BACKGROUND_LOCATION`);
  let page = await launch();
  await gate(page).waitFor({ timeout: 10000 }).catch(() => {});
  const missing = await page.evaluate(() => [...document.querySelectorAll(".gate-item:not(.is-granted)")].map((item) => item.textContent));
  check("2-racha", "sin «Permitir siempre» la app muestra la pantalla de permisos", missing.length === 1 && /Ubicación siempre/.test(missing[0]), missing.join(" | ").slice(0, 160));
  await screenshot("permisos-falta-ubicacion-siempre");
  await shell(`pm grant ${PKG} android.permission.ACCESS_BACKGROUND_LOCATION`);
  page = await reopen();
  await gate(page).waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  check("2-racha", "al volver a permitirlo la app sigue donde estaba", (await gate(page).count()) === 0);
});

// ---------------------------------------------------------------- Journey 3
await step("3-pasos", "Health Connect y widget", async () => {
  await grantAll();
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
  await page.evaluate(() => window.__eventoX.refreshSteps());
  await page.waitForTimeout(3000);
  const inApp = await page.getByTestId("steps-count").textContent();
  check("3-pasos", "la app lee el total de hoy de Health Connect", inApp === "4.321", inApp);
  // 0.8.2 (Felipe): with every permission granted, Pasos no longer mentions permissions.
  const stepsText = await page.evaluate(() => document.querySelector("main")?.innerText ?? "").catch(() => "");
  check("6-permisos", "con todos los permisos dados, Pasos no habla de permisos", !/permis/i.test(stepsText), (stepsText.match(/.{0,40}permis.{0,40}/i) ?? [""])[0]);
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
  const onHome = await find((n) => widgetShows(n, "4.321"));
  writeFileSync(`${OUT}/home.xml`, await dump());
  check("3-pasos", "el widget en la pantalla principal muestra el total de hoy", onHome);
  const caption = onHome ? await find((n) => /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+ · \d\d:\d\d/.test(n.text), 3000) : null;
  check("3-pasos", "el widget muestra el día y la hora de la lectura", Boolean(caption), caption?.text);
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
  const second = await find((n) => n.pkg === PKG && widgetShows(n, "4.321"));
  await screenshot("segundo-widget");
  check("3-pasos", "una segunda instancia muestra el mismo total", second);
});

// ---------------------------------------------------------------- Journey 3b: live steps
// The emulator has no step sensor: DebugStepsReceiver feeds steps exactly where the sensor would (--el live N)
// and writes Health Connect records inside the live stretch (--ez inSession true), like the phone or a watch.
const debugSteps = (extras) => shell(`am broadcast -n ${PKG}/ar.bladeproductions.eventox.DebugStepsReceiver ${extras}`);
// The last aggregate DebugStepsReceiver logged after writing to Health Connect.
const hcAggregate = async () => Number((await shell("logcat -d -s EventoXDebug:I | grep 'aggregate today=' | tail -1")).match(/today=(\d+)/)?.[1] ?? NaN);
const shownCount = async (page) => Number((await page.getByTestId("steps-count").first().getAttribute("data-value")) || "NaN");
await step("3-pasos", "en vivo y conciliación con Health Connect", async () => {
  await shell(`pm grant ${PKG} android.permission.health.READ_STEPS`);
  try { await shell(`pm grant ${PKG} android.permission.ACTIVITY_RECOGNITION`); } catch {}
  let page = await launch();
  await page.evaluate(() => (location.hash = "pasos"));
  await page.getByRole("button", { name: "Día", exact: true }).click();
  await page.waitForTimeout(3000);
  const base = await shownCount(page);
  check("3-pasos", "lectura inicial de Health Connect", Number.isFinite(base) && base >= 4321, String(base));
  // Scroll a little and leave the focus on «Día»: walking must not move either.
  await page.getByRole("button", { name: "Día", exact: true }).focus();
  await page.evaluate(() => window.scrollTo(0, 120));
  const scrollBefore = await page.evaluate(() => window.scrollY);
  // Where the ring sits on screen: content above it may change height (the «En vivo» chip) and Chrome's scroll
  // anchoring then moves scrollY so the ring stays put. What must not move is what the user is looking at.
  const ringAt = () => page.evaluate(() => Math.round(document.querySelector(".steps-ring")?.getBoundingClientRect().top ?? NaN));
  const ringBefore = await ringAt();
  const renders = await page.evaluate(() => { window.__renders = 0; new MutationObserver(() => window.__renders++).observe(document.querySelector("main"), { childList: true }); return 0; });
  await debugSteps("--el live 30");
  await page.waitForTimeout(2500);
  const live = await shownCount(page);
  const source = await page.locator('[data-steps="source"]').textContent();
  check("3-pasos", "30 pasos del sensor se suman al instante (≈ base + 30)", live === base + 30, `${base} → ${live} · ${source}`);
  check("3-pasos", "sin reconstruir la pantalla: desplazamiento, foco y pestaña se conservan",
    Math.abs((await ringAt()) - ringBefore) <= 2 && (await page.evaluate(() => document.activeElement?.dataset?.range)) === "Día" && (await page.evaluate(() => window.__renders)) === 0,
    `scroll ${scrollBefore} → ${await page.evaluate(() => window.scrollY)}, anillo ${ringBefore} → ${await ringAt()}, renders ${await page.evaluate(() => window.__renders)}, foco ${await page.evaluate(() => { const el = document.activeElement; return el ? `${el.tagName}.${el.className}[${el.dataset?.range ?? el.getAttribute("aria-label") ?? ""}]` : "ninguno"; })}`);
  check("3-pasos", "se explica qué parte todavía no sincronizó", /\+30 del sensor/.test(source), source);
  await screenshot("pasos-en-vivo");
  // Partial sync: Health Connect gets 12 of those 30.
  await debugSteps("--el count 12 --ez inSession true");
  await sleep(2500);
  await page.evaluate(() => window.__eventoX.refreshSteps());
  await page.waitForTimeout(3000);
  const partial = await shownCount(page);
  const partialSource = await page.locator('[data-steps="source"]').textContent();
  check("3-pasos", "sincronización parcial: el total no cambia y quedan 18 por sincronizar", partial === base + 30 && /\+18 del sensor/.test(partialSource), `${partial} · ${partialSource}`);
  // Full sync.
  await debugSteps("--el count 18 --ez inSession true");
  await sleep(2500);
  await page.evaluate(() => window.__eventoX.refreshSteps());
  await page.waitForTimeout(3000);
  const full = await shownCount(page);
  check("3-pasos", "sincronización completa: se estabiliza en base + 30, sin doble conteo", full === base + 30, String(full));
  // A watch reports the same stretch with more steps: Health Connect wins, nothing is added twice.
  await debugSteps("--el count 50 --ez inSession true");
  await sleep(2500);
  await page.evaluate(() => window.__eventoX.refreshSteps());
  await page.waitForTimeout(3000);
  const watch = await shownCount(page);
  // Health Connect resolves overlapping records itself (the watch's stretch can replace the phone's): the app
  // must show exactly its aggregate, with nothing from the sensor on top.
  const watchHc = await hcAggregate();
  check("3-pasos", "datos de un reloj en el mismo tramo: se muestra el total de Health Connect, sin sumar el sensor", watch === watchHc && watchHc >= base + 30, `${watch} · Health Connect ${watchHc}`);
  // Late data for an earlier hour only moves the total.
  // "Earlier" has to stay inside today: just after midnight, 40 minutes back would be yesterday.
  const minutesToday = Number((await shell("date +%H")).trim()) * 60 + Number((await shell("date +%M")).trim());
  if (minutesToday < 7) await sleep((7 - minutesToday) * 60000);
  const earlier = Math.min(40, Math.max(5, minutesToday - 1));
  await debugSteps(`--el count 100 --el earlierMinutes ${earlier}`);
  await sleep(2500);
  await page.evaluate(() => window.__eventoX.refreshSteps());
  await page.waitForTimeout(3000);
  const late = await shownCount(page);
  const lateHc = await hcAggregate();
  check("3-pasos", "datos demorados de horas anteriores se suman una vez", late === lateHc && lateHc === watchHc + 100, `${late} · Health Connect ${lateHc}`);
  // Walk again and leave: the widget gets the newest number and its time.
  await debugSteps("--el live 25");
  await page.waitForTimeout(2000);
  const beforeLeaving = await shownCount(page);
  await shell("input keyevent KEYCODE_HOME");
  await sleep(4000);
  const label = beforeLeaving.toLocaleString("es-AR");
  const onWidget = await find((n) => n.pkg === PKG && widgetShows(n, label), 8000) ?? await find((n) => widgetShows(n, label), 4000);
  await screenshot("widget-tras-caminar");
  check("3-pasos", "al salir de la app el widget recibe la lectura reciente", Boolean(onWidget), `${label} · ${onWidget?.desc || onWidget?.text || "no encontrado"}`);
  const stamp = await find((n) => /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+ · \d\d:\d\d/.test(n.text), 3000);
  check("3-pasos", "con su día y hora", Boolean(stamp), stamp?.text);
  // Back to the app: listening resumes and the stretch that was not synced is still there.
  page = await launch();
  await page.evaluate(() => (location.hash = "pasos"));
  await page.waitForTimeout(2500);
  const back = await shownCount(page);
  check("3-pasos", "al volver retoma con el mismo total", back === beforeLeaving, `${beforeLeaving} → ${back}`);
  await debugSteps("--el live 5");
  await page.waitForTimeout(2000);
  check("3-pasos", "y sigue contando en vivo", (await shownCount(page)) === beforeLeaving + 5, String(await shownCount(page)));
  // 0.7.5: the steps streak. Reaching the goal lights the first star with «Día 1», once.
  // The CDP bridge's evaluate takes no arguments: the value goes into the expression.
  const setGoal = (value) => page.raw(`(() => { const select = document.querySelector('[data-action-change="steps-goal"]'); select.value = "${Number(value)}"; select.dispatchEvent(new Event("change", { bubbles: true })); return select.value; })()`);
  await page.getByRole("button", { name: "Día", exact: true }).click();
  const goalSet = await setGoal(5000);
  await page.waitForTimeout(1000);
  console.log("meta de pasos:", goalSet);
  const beforeGoal = await shownCount(page);
  const pending = await page.getByTestId("step-streak").textContent().catch(() => "");
  check("3-pasos", "racha de pasos: antes de la meta dice cuánto falta, sin anunciar estrellas", /Racha de pasos/.test(pending) && !/7|21|45/.test(pending.replace(/[\d.]+ pasos/g, "")), pending.replace(/\s+/g, " ").slice(0, 160));
  await debugSteps(`--el live ${Math.max(10, 5000 - beforeGoal + 20)}`);
  let starMoment = null;
  for (let i = 0; i < 20 && !starMoment; i++) {
    await page.waitForTimeout(500);
    starMoment = await page.evaluate(() => window.__eventoX?.stepMoment ?? null).catch(() => null);
  }
  const starShown = await page.locator('.streak-moment[data-moment="steps-streak"]').count();
  if (starShown) { await sleep(1500); await screenshot("racha-pasos-dia-1"); }
  check("3-pasos", "al cumplir la meta aparece «Día 1» con la primera estrella", starMoment?.count === 1 && starMoment?.level === 1, starMoment ? `Día ${starMoment.count} · estrella ${starMoment.level}${starShown ? " · en pantalla" : ""}` : "no apareció");
  await page.locator(".streak-moment").waitFor({ state: "detached", timeout: 9000 }).catch(() => {});
  await page.waitForTimeout(800);
  const streakDays = await page.getByTestId("step-streak-count").textContent().catch(() => "");
  check("3-pasos", "la racha de pasos queda en 1 día", streakDays.trim() === "1", streakDays);
  await debugSteps("--el live 15");
  await page.waitForTimeout(2500);
  check("3-pasos", "seguir caminando no repite la animación", (await page.locator(".streak-moment").count()) === 0);
  await screenshot("racha-pasos");
  console.log("meta de pasos de vuelta:", await setGoal(8000));
  await page.waitForTimeout(800);
  // 0.7.1: without physical activity the app asks for it again before going on.
  try { await shell(`pm revoke ${PKG} android.permission.ACTIVITY_RECOGNITION`); } catch {}
  page = await launch();
  await gate(page).waitFor({ timeout: 10000 }).catch(() => {});
  const missing = await page.evaluate(() => [...document.querySelectorAll(".gate-item:not(.is-granted)")].map((item) => item.textContent));
  check("3-pasos", "sin permiso de actividad física la app lo vuelve a pedir", missing.length === 1 && /Actividad física/.test(missing[0]), missing.join(" | ").slice(0, 160));
  await screenshot("permisos-falta-actividad");
  await grantAll();
  page = await reopen();
  await gate(page).waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
}, 15);

// ---------------------------------------------------------------- Journey 7: swipe between sections, fluidity
await step("7-fluidez", "deslizar entre secciones", async () => {
  let page = await launch();
  await page.evaluate(() => (location.hash = "inicio"));
  await page.waitForTimeout(1500);
  await shell(`dumpsys gfxinfo ${PKG} reset`);
  const seen = [];
  // Without a GPU the emulator draws a frame in up to a second: wait for the section to change (up to 3 s)
  // instead of reading it at a fixed moment, then let the screen settle before the next gesture.
  const settle = async (before) => {
    for (let t = 0; t < 12; t++) {
      await sleep(250);
      const hash = await page.evaluate(() => location.hash);
      if (hash !== before) { await sleep(600); return hash; }
    }
    return before;
  };
  // Diagnostics: what the finger lands on and what the page sees, in case a section does not change.
  await page.evaluate(() => {
    window.__swipeLog = [];
    const log = (what) => (event) => window.__swipeLog.push(`${Math.round(performance.now())} ${what} ${event.target?.className ?? ""} ${event.touches?.[0] ? Math.round(event.touches[0].clientX) + "," + Math.round(event.touches[0].clientY) : ""} ${location.hash}`.slice(0, 160));
    for (const type of ["touchstart", "touchend", "touchcancel"]) document.addEventListener(type, log(type), { capture: true, passive: true });
    addEventListener("hashchange", () => window.__swipeLog.push(`${Math.round(performance.now())} hash ${location.hash}`));
    return true;
  });
  // What could hold a gesture: an open moment or dialog (logged when a section does not change).
  const holders = () => page.evaluate(() => [...document.querySelectorAll(".moment, .streak-moment, dialog[open], [data-testid=\"permissions-gate\"]")].map((e) => e.className).join(" | ") || "nada");
  const swipe = async (cmd) => {
    const before = await page.evaluate(() => location.hash);
    await shell(cmd);
    let after = await settle(before);
    // The emulator has no GPU: a touch can arrive as a single late event and read as a tap. One more try,
    // logged, so a real problem (the section never changes) still fails.
    if (after === before) {
      console.log(`deslizamiento sin cambio en ${before} (encima: ${await holders()}), reintento`);
      await shell(cmd);
      after = await settle(before);
    }
    return after;
  };
  for (let i = 0; i < 4; i++) seen.push(await swipe("input swipe 950 1300 150 1300 160"));
  console.log((await page.evaluate(() => ({ log: window.__swipeLog.slice(-24), at: (() => { const e = document.elementFromPoint(innerWidth * 950 / 1080, innerHeight * 1300 / 2400); return e ? e.tagName + "." + e.className : "-"; })(), scroll: scrollY, main: document.querySelector("main").className })).catch((e) => e.message)));
  check("7-fluidez", "deslizando a la izquierda recorre Rutinas, Racha, Pasos y Progreso", seen.join() === "#rutina,#racha,#pasos,#progreso", seen.join(" "));
  await screenshot("deslizar-progreso");
  const back = [];
  for (let i = 0; i < 4; i++) back.push(await swipe("input swipe 150 1300 950 1300 160"));
  check("7-fluidez", "y a la derecha vuelve hasta Inicio", back.join() === "#pasos,#racha,#rutina,#inicio", back.join(" "));
  await shell("input swipe 540 1700 540 700 250");
  await sleep(900);
  check("7-fluidez", "un deslizamiento vertical solo desplaza la pantalla", (await page.evaluate(() => location.hash)) === "#inicio");
  const settled = await page.evaluate(() => getComputedStyle(document.querySelector("main")).opacity === "1" && getComputedStyle(document.querySelector("main")).transform === "none");
  check("7-fluidez", "la pantalla queda en su lugar después de cada gesto", settled);
  const gfx = await shell(`dumpsys gfxinfo ${PKG}`);
  writeFileSync(`${OUT}/gfxinfo-deslizar.txt`, gfx);
  const total = gfx.match(/Total frames rendered: (\d+)/)?.[1];
  const janky = gfx.match(/Janky frames: (\d+) \(([\d.]+)%\)/);
  const p90 = gfx.match(/90th percentile: (\d+)ms/)?.[1];
  console.log(`cuadros: ${total} · trabados: ${janky?.[1]} (${janky?.[2]}%) · p90 ${p90} ms`);
  check("7-fluidez", "medición de cuadros (emulador sin GPU real, solo referencia)", Boolean(total), `cuadros ${total} · trabados ${janky?.[2]}% · p90 ${p90} ms`);
}, 4);

// ---------------------------------------------------------------- Journey 5: animations on the Pixel-shaped screen
await step("5-animaciones", "movimiento y «Quitar animaciones»", async () => {
  // With animations on, the moment animates the emblem; with «Quitar animaciones» it is a still card.
  // The WebView reads «Quitar animaciones» (prefers-reduced-motion) when its process starts: restart the app.
  for (const key of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) await shell(`settings put global ${key} 1`);
  await shell(`am force-stop ${PKG}`);
  let page = await launch();
  await page.evaluate(() => (location.hash = "perfil"));
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  const moving = page.locator('.moment[data-moment="intro"]');
  await moving.waitFor({ timeout: 5000 });
  const cls = await moving.getAttribute("class");
  // Measure while it is on screen (the intro closes by itself after a few seconds), then capture it.
  const box = await moving.locator(".moment-emblem img, video").first().boundingBox();
  const viewport = await page.evaluate(() => [innerWidth, innerHeight]);
  await sleep(300);
  await screenshot("intro-con-movimiento");
  check("5-animaciones", "intro con movimiento (la estrella con su sonido), centrada en pantalla 20:9", /has-star|has-video|is-fallback/.test(cls) && box && Math.abs(box.x + box.width / 2 - viewport[0] / 2) < 8, `${cls} · ${JSON.stringify(box)} · ${viewport}`);
  await moving.waitFor({ state: "detached", timeout: 12000 });
  // 0.7.4: «Día N» with movement, replayed from the fire in Racha (the streak has its attendance by now).
  await page.evaluate(() => (location.hash = "racha"));
  await page.waitForTimeout(1200);
  const replay = page.getByRole("button", { name: "Ver la animación de tu fuego" });
  if (await page.evaluate(() => document.querySelector('[data-action="replay-flame"]')?.disabled === false).catch(() => false)) {
    await replay.click();
    const day = page.locator('.streak-moment[data-moment="streak"]');
    await day.waitFor({ timeout: 5000 });
    const dayClass = (await day.getAttribute("class")) ?? "";
    // The box that holds the emblem (the emblem itself moves while it animates).
    const measured = await page.evaluate(() => { const box = document.querySelector(".sm-emblem-box")?.getBoundingClientRect(); const root = document.querySelector(".streak-moment"); return { box: box ? { x: box.x, width: box.width } : null, pointer: root ? getComputedStyle(root).pointerEvents : "" }; }).catch((error) => ({ box: null, pointer: String(error.message).slice(0, 60) }));
    const emblemBox = measured.box;
    const passes = measured.pointer;
    await sleep(1700);
    await screenshot("racha-dia-n-movimiento");
    check("5-animaciones", "«Día N» con movimiento: el emblema animado, centrado, sin bloquear la app", !/is-still/.test(dayClass) && emblemBox && Math.abs(emblemBox.x + emblemBox.width / 2 - viewport[0] / 2) < 12 && passes === "none", `${dayClass} · ${JSON.stringify(emblemBox)} · pointer-events ${passes}`);
    await day.waitFor({ state: "detached", timeout: 9000 }).catch(() => {});
  } else check("5-animaciones", "«Día N» con movimiento", false, "sin racha para repetir");
  // 0.7.8: «Racha guardada» on the phone: the two halves, «But it refused.», and it leaves by itself.
  await page.raw("void window.__eventoX.playStreakSaved({ count: 7 })");
  const savedMoment = page.locator('.streak-saved[data-moment="streak-saved"]');
  await savedMoment.waitFor({ timeout: 5000 }).catch(() => {});
  const halves = await page.locator(".streak-saved .ss-half").count();
  await sleep(3200);
  await screenshot("racha-guardada");
  // Since 0.8.0 the words are typed after the halves join (about 4.6 s in): wait for them.
  let refusedText = "";
  for (let i = 0; i < 20 && refusedText !== "But it refused."; i++) {
    refusedText = (await page.locator(".streak-saved .ss-text").textContent().catch(() => "")) ?? "";
    if (refusedText !== "But it refused.") await sleep(250);
  }
  await savedMoment.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
  check("5-animaciones", "«Racha guardada»: el fuego partido en dos, «But it refused.», y se va sola", halves === 2 && refusedText === "But it refused." && (await savedMoment.count()) === 0, `mitades ${halves} · «${refusedText}»`);
  for (const key of ["window_animation_scale", "transition_animation_scale", "animator_duration_scale"]) await shell(`settings put global ${key} 0`);
  await shell(`am force-stop ${PKG}`);
  page = await launch();
  await page.evaluate(() => (location.hash = "perfil"));
  await page.getByRole("button", { name: "Volver a ver la intro" }).click();
  const still = page.locator('.moment[data-moment="intro"]');
  await still.waitFor({ timeout: 5000 });
  check("5-animaciones", "con «Quitar animaciones» la intro es un estado estático", /is-still/.test(await still.getAttribute("class")));
  // 0.7.2: the intro cannot be skipped: no button, and Android's back button does not cut it.
  const buttons = await still.locator("button").count();
  await shell("input keyevent KEYCODE_BACK");
  await sleep(400);
  const stays = (await still.count()) === 1;
  check("5-animaciones", "la intro no se puede saltear (sin botón, «atrás» no la corta)", buttons === 0 && stays, `botones ${buttons} · sigue ${stays}`);
  await still.waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
  const inventory = await page.evaluate(async () => (await fetch("./assets/animaciones/manifest.json")).json());
  writeFileSync(`${OUT}/animaciones-incluidas.json`, JSON.stringify(inventory, null, 2));
  console.log("videos en el APK:", Object.keys(inventory.videos ?? {}).join(", ") || "ninguno (se usa el emblema)");
});

// ---------------------------------------------------------------- Journey 3c: midnight and reboot
await step("3-pasos", "medianoche: el widget no muestra los pasos de ayer", async () => {
  // Move the clock to 23:59:30 and let midnight pass with the app closed.
  await shell("input keyevent KEYCODE_HOME");
  const rooted = adb(["root"], 30000);
  await sleep(3000);
  adb(["wait-for-device"], 60000);
  await shell("settings put global auto_time 0");
  const tomorrow = (await shell("date -d @$(( $(date +%s) )) +%m%d%Y")).trim();
  await shell(`date ${tomorrow.slice(0, 4)}2359${tomorrow.slice(4)}.30`);
  await sleep(3000);
  const beforeMidnight = await find((n) => n.pkg === PKG && /^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+ · /.test(n.text), 5000);
  console.log("alarma:", (await shell(`dumpsys alarm | grep -B1 -A3 STEPS_MIDNIGHT || true`)).trim().split("\n").slice(0, 6).join(" | "));
  // The alarm asks for 00:00:20; without the exact-alarm permission Android may run it up to 3/4 of the
  // remaining time later (here, at most ~40 s), so wait until ~00:01:30.
  await sleep(120000);
  await screenshot("widget-despues-de-medianoche");
  const after = nodes(await dump()).filter((n) => n.pkg === PKG).map((n) => n.text).filter(Boolean);
  const newDay = new Date(Date.parse((await shell("date +%Y-%m-%dT%H:%M:%S")).trim()));
  const label = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][newDay.getDay()] + " " + newDay.getDate();
  const ok = after.some((t) => t.startsWith("Pendiente") || t.startsWith(label)) && !after.some((t) => beforeMidnight && t === beforeMidnight.text);
  check("3-pasos", "a las 00:00 el widget pasa a pendiente o al día nuevo", ok, `${rooted.trim()} · antes «${beforeMidnight?.text}» · después ${JSON.stringify(after)}`);
  const page = await launch();
  await page.evaluate(() => (location.hash = "pasos"));
  await page.waitForTimeout(3000);
  const inApp = await page.getByTestId("steps-count").first().textContent();
  check("3-pasos", "en la app, después de medianoche no aparecen los pasos de ayer", !/^[1-9]/.test(inApp.replace(/\./g, "")) || inApp === "0", inApp);
}, 5);

await step("3-pasos", "reinicio del teléfono", async () => {
  adb(["reboot"], 30000);
  await sleep(10000);
  adb(["wait-for-device"], 240000);
  for (let i = 0; i < 60 && (await shell("getprop sys.boot_completed").catch(() => "")).trim() !== "1"; i++) await sleep(4000);
  await sleep(25000);
  await shell("input keyevent KEYCODE_WAKEUP");
  await shell("wm dismiss-keyguard");
  await shell("input keyevent KEYCODE_HOME");
  await sleep(4000);
  let widget = null;
  for (let i = 0; i < 4 && !widget; i++) {
    widget = await find((n) => n.pkg === PKG && (/^(Lun|Mar|Mié|Jue|Vie|Sáb|Dom) \d+ · /.test(n.text) || n.text.startsWith("Pendiente")), 15000).catch(() => null);
    if (!widget) {
      console.log("tras reinicio, en pantalla:", JSON.stringify(nodes(await dump()).map((n) => n.text).filter(Boolean).slice(0, 20)));
      await shell("input keyevent KEYCODE_WAKEUP");
      await shell("wm dismiss-keyguard");
      await shell("input keyevent KEYCODE_HOME");
      await sleep(5000);
    }
  }
  await screenshot("widget-tras-reinicio");
  try { writeFileSync(`${OUT}/appwidget-tras-reinicio.txt`, await shell("dumpsys appwidget", 30000)); } catch (e) { console.log("dumpsys appwidget:", e.message.split("\n")[0]); }
  console.log("widgets tras reinicio:", (await shell(`dumpsys appwidget | grep -c "${PKG}/" || true`)).trim());
  // The emulator's launcher sometimes comes back from a reboot with its default home layout (the widget is
  // still bound, just not placed). Android does not keep a widget's views across a reboot, so views on the
  // launcher's binding mean Evento X drew it again after booting.
  const bound = (await shell("dumpsys appwidget", 30000)).split(/\n(?=\s+\[\d+\] id=)/).find((block) => block.includes("nexuslauncher") && block.includes(`${PKG}/`));
  const redrawn = Boolean(bound && /views=android\.widget\.RemoteViews@/.test(bound));
  check("3-pasos", "después de reiniciar, el widget vuelve a mostrar día y hora (o pendiente)", Boolean(widget) || redrawn,
    widget?.text ?? (redrawn ? "el lanzador volvió con su pantalla por defecto; el widget sigue vinculado y Evento X lo volvió a dibujar" : "sin vista"));
  const alarm = await shell(`dumpsys alarm | grep -A2 "${PKG}" | grep -i MIDNIGHT || true`);
  check("3-pasos", "la alarma de medianoche vuelve a programarse", /MIDNIGHT/.test(alarm), alarm.split("\n")[0]);
}, 7);

writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok);
writeFileSync(`${OUT}/results.md`, results.map((r) => `- ${r.ok ? "✅" : "❌"} [${r.journey}] ${r.name}${r.detail ? ` — ${r.detail}` : ""}`).join("\n") + "\n");
if (current) current.close();
console.log(`${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
