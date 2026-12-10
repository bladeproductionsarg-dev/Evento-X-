// 0.7.6 (Felipe): inside the steps ring of Inicio, the gym streak counted like on a cell wall. One mark per
// attendance; when the marks reach the days per week you chose, they get a slash across and a new group
// starts. Each new mark is drawn with the pen when you see Inicio, the slash closes a full group, and a new
// emblem (new fire) or a new record shows up with its own animation. With sound effects (sfx.js).
import { flameLevel } from "./streak.js";
import { scratch, slash, chime } from "./sfx.js";

const SHOWN_KEY = "evento-x:tally-shown";
const BEST_KEY = "evento-x:tally-best";
const read = (key) => {
  try {
    const value = localStorage.getItem(key);
    return value == null ? null : Number(value);
  } catch {
    return null;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {}
};

/** How the marks are laid out for `count` attendances in groups of `size`. */
export function tallyGroups(count, size) {
  const group = Math.max(1, Math.min(7, size || 1));
  if (!count) return { group, marks: 0, closed: 0, complete: false };
  const remainder = count % group;
  const complete = remainder === 0;
  return { group, marks: complete ? group : remainder, closed: complete ? count / group - 1 : Math.floor(count / group), complete };
}

const X0 = 14;
const X1 = 106;
function stroke(i, group, lit) {
  const x = group === 1 ? 60 : X0 + (i * (X1 - X0)) / (group - 1);
  const tilt = ((i * 7) % 5) - 2; // a hand-made look: each mark leans a little differently
  return `<path class="tally-mark ${lit ? "lit" : ""}" data-mark="${i}" pathLength="1" d="M${(x - 1.5 + tilt * 0.4).toFixed(1)} 6 Q${(x + 1).toFixed(1)} 22 ${(x + 1.5 - tilt * 0.3).toFixed(1)} 38"/>`;
}

export function tallyMarkup({ count, size, emblem }) {
  const { group, marks, closed, complete } = tallyGroups(count, size);
  const label = `Racha del gimnasio: ${count} ${count === 1 ? "día" : "días"}${closed || complete ? `, ${closed + (complete ? 1 : 0)} ${closed + (complete ? 1 : 0) === 1 ? "grupo tachado" : "grupos tachados"}` : ""}`;
  return `<div class="tally ${complete ? "is-complete" : ""} ${count ? "" : "is-empty"}" data-testid="tally" data-count="${count}" data-group="${group}" role="img" aria-label="${label}">
    <span class="tally-emblem">${emblem}</span>
    <svg class="tally-marks" viewBox="0 0 120 44" aria-hidden="true"><defs><linearGradient id="tally-ink" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0d9ff"/><stop offset=".45" stop-color="#c084fc"/><stop offset="1" stop-color="#8b5cf6"/></linearGradient><linearGradient id="tally-cut" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff6ad5"/><stop offset="1" stop-color="#8ff3d9"/></linearGradient></defs>${Array.from({ length: group }, (_, i) => stroke(i, group, i < marks)).join("")}<path class="tally-slash ${complete ? "lit" : ""}" pathLength="1" d="M4 33 Q60 24 116 9"/></svg>
    ${closed ? `<span class="tally-bundles" aria-hidden="true"><i></i>×${closed}</span>` : ""}
  </div>`;
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = "cubic-bezier(.2,.8,.2,1)";

// Inicio can be drawn again while the marks are animating (a new steps reading, the detection): the same
// animation is put back on the new drawing at the point it had reached, without repeating the sounds.
let active = null;

/**
 * Plays what changed since the last time Inicio showed the tally: the new mark(s), the slash and the emblem.
 * Call it right after Inicio is drawn (before the browser paints), so the new marks start undrawn.
 */
// What animateTally will play, without recording it as seen.
function planFor(tally, count, best) {
  const shown = read(SHOWN_KEY);
  const bestBefore = read(BEST_KEY) ?? 0;
  if (!count || (shown != null && count <= shown)) return null;
  const lit = tally.querySelectorAll(".tally-mark.lit").length;
  const fresh = shown == null ? lit : Math.min(lit, count - shown);
  const newFire = shown != null && flameLevel(count).id > flameLevel(Math.max(1, shown)).id;
  const record = shown != null && !newFire && count > bestBefore && bestBefore > 0;
  return { fresh, complete: tally.classList.contains("is-complete"), newFire, record, first: shown == null };
}

/**
 * 0.7.7: Inicio is drawn under the intro, and the marks wait for it to end. Until then, what is about to be
 * drawn stays undrawn, so the end of the intro needs no second drawing of Inicio (that redraw made the zoom
 * stutter) and nothing flashes before its animation.
 */
export function holdTally(root, { count, best }) {
  const tally = root.querySelector('[data-testid="tally"]');
  if (!tally || reduced()) return false;
  const plan = planFor(tally, count, best);
  if (!plan) return false;
  if (plan.fresh) [...tally.querySelectorAll(".tally-mark.lit")].slice(-plan.fresh).forEach((mark) => (mark.style.strokeDashoffset = "1"));
  if (plan.complete) tally.querySelector(".tally-slash").style.strokeDashoffset = "1";
  if (plan.newFire || plan.record || plan.first) tally.querySelector(".tally-emblem").style.opacity = "0";
  return true;
}
const release = (tally) => tally.querySelectorAll(".tally-mark, .tally-slash, .tally-emblem").forEach((node) => {
  node.style.strokeDashoffset = "";
  node.style.opacity = "";
});

export function animateTally(root, { count, best, delay = 450 }) {
  const tally = root.querySelector('[data-testid="tally"]');
  if (!tally) return null;
  release(tally);
  if (active && active.count === count && performance.now() - active.start < active.length) {
    tally.dataset.played = JSON.stringify(active.result);
    if (!reduced()) apply(tally, active.plan, performance.now() - active.start, false);
    return active.result;
  }
  const shown = read(SHOWN_KEY);
  const bestBefore = read(BEST_KEY) ?? 0;
  write(SHOWN_KEY, count);
  write(BEST_KEY, Math.max(bestBefore, best ?? 0, count));
  if (!count || (shown != null && count <= shown)) return null;
  const lit = tally.querySelectorAll(".tally-mark.lit").length;
  // First time on this version: the current group is drawn mark by mark. Otherwise only the new ones.
  const fresh = shown == null ? lit : Math.min(lit, count - shown);
  const newFire = shown != null && flameLevel(count).id > flameLevel(Math.max(1, shown)).id;
  const record = shown != null && !newFire && count > bestBefore && bestBefore > 0;
  const complete = tally.classList.contains("is-complete");
  const result = { marks: fresh, slash: complete, newFire, record };
  const plan = { fresh, complete, emblem: newFire ? "fire" : record ? "record" : shown == null ? "first" : null, delay };
  tally.dataset.played = JSON.stringify(result); // read by the tests
  if (reduced()) return result;
  const length = apply(tally, plan, 0, true);
  active = { count, plan, result, start: performance.now(), length };
  return result;
}

const GAP = 260;
// Puts the animations on `tally`, `elapsed` ms into them. Returns how long the whole thing lasts.
function apply(tally, { fresh, complete, emblem, delay }, elapsed, sound) {
  const running = [];
  const marks = fresh ? [...tally.querySelectorAll(".tally-mark.lit")].slice(-fresh) : [];
  marks.forEach((mark, i) => {
    const at = delay + i * GAP;
    running.push(mark.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 300, delay: at, easing: ease, fill: "backwards" }));
    running.push(mark.animate([{ filter: "drop-shadow(0 0 0 transparent)" }, { filter: "drop-shadow(0 0 6px #e9b8ff) brightness(1.8)", offset: 0.3 }, { filter: "drop-shadow(0 0 2px #c084fc)" }], { duration: 700, delay: at }));
    if (sound) scratch(at / 1000);
  });
  let next = delay + marks.length * GAP + 120;
  if (complete) {
    running.push(tally.querySelector(".tally-slash").animate([{ strokeDashoffset: 1, opacity: 1 }, { strokeDashoffset: 0, opacity: 1 }], { duration: 380, delay: next, easing: "cubic-bezier(.7,0,.2,1)", fill: "backwards" }));
    running.push(tally.querySelector(".tally-marks").animate([{ transform: "scale(1)" }, { transform: "scale(1.12) rotate(-2deg)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 520, delay: next + 250, easing: ease }));
    if (sound) slash(next / 1000);
    next += 650;
  }
  if (emblem) {
    running.push(
      tally.querySelector(".tally-emblem").animate(
        [
          { transform: "scale(0) rotate(-200deg)", filter: "brightness(3)", opacity: 0 },
          { transform: "scale(1.35) rotate(12deg)", filter: "brightness(1.8) drop-shadow(0 0 14px #d48cff)", opacity: 1, offset: 0.6 },
          { transform: "scale(1) rotate(0)", filter: "brightness(1)", opacity: 1 },
        ],
        { duration: emblem === "fire" ? 900 : 650, delay: next, easing: ease, fill: "backwards" },
      ),
    );
    if (emblem === "fire" || emblem === "record") {
      tally.classList.add(emblem === "fire" ? "new-fire" : "new-record");
      const badge = document.createElement("span");
      badge.className = "tally-badge";
      badge.textContent = emblem === "fire" ? "Nuevo fuego" : "Nuevo récord";
      tally.append(badge);
      const shown = badge.animate([{ opacity: 0, transform: "translate(-50%, 6px) scale(.8)" }, { opacity: 1, transform: "translate(-50%, 0) scale(1)", offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0, transform: "translate(-50%, -4px)" }], { duration: 2600, delay: next + 200, fill: "both" });
      shown.finished.then(() => badge.remove(), () => badge.remove());
      running.push(shown);
      if (sound) chime((next + 150) / 1000);
    }
    next += 2800;
  }
  if (elapsed) for (const animation of running) animation.currentTime = elapsed;
  return next + 400;
}
