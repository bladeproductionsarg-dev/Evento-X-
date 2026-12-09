// The four animated moments of Evento X: intro, arrival at the gym, workout saved and the 60th attendance.
// Each one plays a local, silent video when it was added to assets/animaciones/ (see manifest.json there and
// docs/animaciones.md); without it, a light animation of the emblem (assets/emblema.webp) takes its place, and
// with «Reducir movimiento» a still card with the same text. Numbers and names always come from the app.
import { animateStar } from "./star-intro.js";
import { html } from "./model.js";

export const MOMENT_FILES = {
  "arrival-1": "llegada-fuego-blanco.mp4", // 1–20 attendances
  "arrival-2": "llegada-fuego-neon.mp4", // 21–40
  "arrival-3": "llegada-fuego-intenso.mp4", // 41–59
  "arrival-4": "llegada-fuego-glitch.mp4", // 60+
  saved: "entrenamiento-guardado.mp4",
  milestone: "hito-60.mp4",
};

let manifest = null;
async function videos() {
  if (manifest) return manifest;
  try {
    const response = await fetch("./assets/animaciones/manifest.json", { cache: "no-store" });
    manifest = response.ok ? ((await response.json()).videos ?? {}) : {};
  } catch {
    manifest = {};
  }
  return manifest;
}
export const resetMomentCache = () => (manifest = null);

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let open = null;
export const momentOpen = () => Boolean(open);

/** Closes the moment on screen (back button, «Saltar», end of the video). */
export function closeMoment() {
  open?.close();
}

/**
 * Shows a moment and resolves when it is gone. `card` = { eyebrow, title, detail, lines[], flame (html) }.
 * The intro has no card. A moment never blocks the app: it can always be closed and it closes by itself.
 */
export async function playMoment(kind, card = null, { flame = "" } = {}) {
  closeMoment();
  const files = kind === "intro" ? {} : await videos();
  const file = MOMENT_FILES[kind];
  const entry = file && files[file] ? files[file] : null;
  const video = !reduced() ? entry : null;
  // «Reducir movimiento»: the video's own still frame (or the emblem), with the same text.
  const still = reduced() && entry?.poster ? `<img class="moment-still" src="./assets/animaciones/${html(entry.poster)}" alt="" aria-hidden="true"/>` : null;
  const overlay = document.createElement("div");
  overlay.className = `moment moment-${kind.replace(/-\d$/, "")} ${video ? "has-video" : reduced() ? "is-still" : "is-fallback"}`;
  overlay.dataset.moment = kind;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", card?.title ?? "Evento X");
  const media = video
    ? `<video class="moment-video ${video.background === "black" ? "blend" : ""}" src="./assets/animaciones/${html(file)}" muted playsinline autoplay preload="auto" ${video.poster ? `poster="./assets/animaciones/${html(video.poster)}"` : ""} aria-hidden="true"></video>`
    : still ?? `<div class="moment-emblem ${kind === "milestone" ? "glitch" : ""}" aria-hidden="true">${flame ? `<div class="moment-flame">${flame}</div>` : ""}<img src="./assets/emblema.webp" alt="" width="256" height="256"/>${kind === "intro" ? '<span class="glint"></span>' : ""}</div>`;
  const body = card
    ? `<div class="moment-card" role="status">${card.eyebrow ? `<span class="eyebrow">${html(card.eyebrow)}</span>` : ""}<strong class="moment-title">${html(card.title)}</strong>${card.detail ? `<span class="moment-detail">${html(card.detail)}</span>` : ""}${card.lines?.length ? `<ul class="moment-lines">${card.lines.map((line) => `<li>${html(line)}</li>`).join("")}</ul>` : ""}</div>`
    : "";
  overlay.innerHTML = `<div class="moment-stage">${media}${body}</div><button type="button" class="moment-skip" data-moment-close>${card ? "Cerrar" : "Saltar"}</button>`;
  document.body.append(overlay);
  const previous = document.activeElement;
  overlay.querySelector("[data-moment-close]").focus({ preventScroll: true });
  return new Promise((resolve) => {
    let timer;
    const controller = new AbortController();
    const close = () => {
      if (!overlay.isConnected) return;
      if (controller.signal.aborted) return;
      controller.abort();
      clearTimeout(timer);
      overlay.classList.add("leaving");
      setTimeout(() => overlay.remove(), reduced() ? 0 : 220);
      open = null;
      if (previous?.isConnected) previous.focus?.({ preventScroll: true });
      resolve();
    };
    open = { close };
    overlay.addEventListener("click", (event) => {
      if (event.target.closest("[data-moment-close]") || !card) close();
    });
    overlay.addEventListener("keydown", (event) => event.key === "Escape" && close());
    // A card stays a moment after the video so its numbers can be read; the intro leaves with its video.
    const linger = card ? (reduced() ? 4000 : 1600) : 0;
    const fallback = kind === "intro" ? 1900 : reduced() ? 4000 : 2800;
    const element = overlay.querySelector("video");
    if (kind === "intro") {
      timer = setTimeout(close, 4200);
      animateStar(overlay, controller.signal).then(close, close);
    } else if (element) {
      const limit = Math.min(8000, (video.duration ?? 3) * 1000 + 800);
      element.addEventListener("ended", () => (timer = setTimeout(close, linger)), { once: true });
      // A video that cannot play falls back to the emblem at once.
      element.addEventListener("error", () => {
        element.replaceWith(Object.assign(document.createElement("div"), { className: "moment-emblem", innerHTML: '<img src="./assets/emblema.webp" alt="" width="256" height="256"/>' }));
        timer = setTimeout(close, fallback);
      }, { once: true });
      element.play?.().catch(() => {});
      timer = setTimeout(close, limit + linger);
    } else timer = setTimeout(close, fallback);
  });
}

/** What is actually in the APK, for Perfil and for the report. */
export async function momentInventory() {
  const files = await videos();
  return Object.entries(MOMENT_FILES).map(([kind, file]) => ({ kind, file, included: Boolean(files[file]) }));
}
