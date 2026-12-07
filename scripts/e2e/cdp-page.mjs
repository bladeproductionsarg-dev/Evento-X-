// Minimal Playwright-like page over the Chrome DevTools Protocol, enough to drive the app's WebView.
// (Android WebView rejects Playwright's connectOverCDP because it has no browser contexts.)

const PRELUDE = `
const norm = (s) => (s || "").replace(/\\s+/g, " ").trim();
const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden"; };
const labelOf = (el) => el.getAttribute("aria-label") || (el.labels && el.labels[0] && (el.labels[0].innerText || el.labels[0].textContent)) || "";
const nameOf = (el) => norm(labelOf(el) || el.innerText || el.textContent || el.value);
const ROLES = { button: "button,[role=button]", heading: "h1,h2,h3,h4", dialog: "dialog[open]", checkbox: "input[type=checkbox]", textbox: "input:not([type]),input[type=text],input[type=search],textarea", link: "a[href]" };
const matches = (name, text, exact) => name == null || (name.re ? new RegExp(name.re, name.flags).test(text) : exact ? text === name : text.toLowerCase().includes(name.toLowerCase()));
function pick(list, name, exact) {
  const shown = list.filter((el) => el.matches("dialog") || visible(el) || (el.matches("input[type=checkbox]") && el.closest("label") && visible(el.closest("label"))));
  if (name == null) return shown;
  const exactHits = shown.filter((el) => nameOf(el) === (typeof name === "string" ? name : null));
  return exactHits.length ? exactHits : shown.filter((el) => matches(name, nameOf(el), exact));
}
function resolveAll(spec) {
  if (!spec) return [document];
  const roots = resolveAll(spec.scope);
  const root = spec.scope ? roots[roots.length - 1] : document;
  if (!root) return [];
  let list;
  if (spec.kind === "role") list = pick([...root.querySelectorAll(ROLES[spec.role])], spec.name, spec.exact);
  else if (spec.kind === "label") list = pick([...root.querySelectorAll("input,select,textarea")], spec.name, spec.exact);
  else if (spec.kind === "testid") list = [...root.querySelectorAll('[data-testid="' + spec.id + '"]')];
  else list = [...root.querySelectorAll(spec.css)];
  if (spec.kind === "role" && spec.role === "dialog") list = list.slice(-1);
  return spec.index != null ? list.slice(spec.index, spec.index + 1) : list;
}
const one = (spec) => resolveAll(spec)[0] || null;
`;

class Locator {
  constructor(page, spec) {
    this.page = page;
    this.spec = spec;
  }
  child(spec) { return new Locator(this.page, { ...spec, scope: this.spec }); }
  getByRole(role, { name, exact } = {}) { return this.child({ kind: "role", role, name: serial(name), exact }); }
  getByLabel(name, { exact } = {}) { return this.child({ kind: "label", name: serial(name), exact }); }
  getByTestId(id) { return this.child({ kind: "testid", id }); }
  locator(css) { return this.child({ kind: "css", css }); }
  first() { return new Locator(this.page, { ...this.spec, index: 0 }); }
  async run(body, { wait = true, timeout = 20000 } = {}) {
    const until = Date.now() + timeout;
    for (;;) {
      const result = await this.page.raw(`(() => { ${PRELUDE} const el = one(${JSON.stringify(this.spec)}); if (!el) return { missing: true }; ${body} })()`);
      if (!result?.missing || !wait) return result?.missing ? undefined : result?.value;
      if (Date.now() > until) throw new Error(`no se encontró ${describe(this.spec)}`);
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  click() { return this.run(`el.scrollIntoView({ block: "center" }); el.click(); return { value: true };`); }
  check() { return this.run(`if (!el.checked) el.click(); return { value: el.checked };`); }
  fill(value) {
    return this.run(`el.focus(); const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(String(value))});
      el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); return { value: true };`);
  }
  textContent() { return this.run(`return { value: norm(el.textContent) };`); }
  async isVisible() { return Boolean(await this.run(`return { value: visible(el) };`, { wait: false })); }
  async isHidden() { return !(await this.isVisible()); }
  waitFor(options) { return this.run(`return visible(el) ? { value: true } : { missing: true };`, options); }
}

const serial = (name) => (name instanceof RegExp ? { re: name.source, flags: name.flags } : name);
const describe = (spec) => (spec ? `${describe(spec.scope)} › ${spec.kind}:${spec.role ?? ""}${JSON.stringify(spec.name ?? spec.css ?? spec.id ?? "")}` : "page");

export async function connectPage(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find((t) => t.type === "page" && t.url.startsWith("https://localhost")) || targets.find((t) => t.type === "page");
  if (!target) throw new Error("no hay página en la WebView");
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error("no se pudo abrir DevTools")); });
  let id = 0;
  const pending = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
  };
  const send = (method, params) => new Promise((resolve) => { const n = ++id; pending.set(n, resolve); socket.send(JSON.stringify({ id: n, method, params })); });
  const page = {
    url: target.url,
    async raw(expression) {
      const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description || "error en la página");
      return reply.result?.result?.value;
    },
    async evaluate(fn) {
      const value = await page.raw(`(async () => ({ v: await (${fn.toString()})() }))()`);
      return value?.v;
    },
    waitForTimeout: (ms) => new Promise((r) => setTimeout(r, ms)),
    getByRole: (role, options) => new Locator(page, null).getByRole(role, options),
    getByLabel: (name, options) => new Locator(page, null).getByLabel(name, options),
    getByTestId: (id) => new Locator(page, null).getByTestId(id),
    locator: (css) => new Locator(page, null).locator(css),
    close: () => socket.close(),
  };
  return page;
}
