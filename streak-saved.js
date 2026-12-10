// 0.7.8 (Felipe): «Racha guardada». A missed gym day does not break the streak when a saved streak covers it,
// and this is its moment: the emblem of your fire breaks at once down the middle and its halves part, «But it
// refused.» is typed out, and the halves come back together with a flash. The reference and its sound are the
// clip Felipe sent; the look is Evento X's own (its fire, its colours, its type).
// Only transform and opacity move (the compositor plays it even while the app is busy). With «Reducir
// movimiento» it is a still card. It never blocks the app: no pointer events, and it leaves by itself.

import { flameLevel } from "./streak.js";
import { blip } from "./sfx.js";

const TEXT = "But it refused.";
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ease = { out: "cubic-bezier(.16,1,.3,1)", in: "cubic-bezier(.6,0,.9,.4)", inOut: "cubic-bezier(.65,0,.35,1)" };
// The crack runs down the middle of the emblem, a little jagged (percent of the emblem's box).
const CRACK = [[52, -2], [47, 16], [55, 31], [45, 49], [56, 64], [47, 81], [53, 102]];
const LEFT = `polygon(0% -2%, ${CRACK.map(([x, y]) => `${x}% ${y}%`).join(", ")}, 0% 102%)`;
const RIGHT = `polygon(100% -2%, ${CRACK.map(([x, y]) => `${x}% ${y}%`).join(", ")}, 100% 102%)`;

let current = null;
export const streakSavedOpen = () => Boolean(current);
export function closeStreakSaved() {
  current?.();
}

/** The timeline, in ms from the start (also read by the tests). */
export const SAVED_TIMING = { split: 700, shake: 2600, rejoin: 4200, type: 4650, perLetter: 72, caption: 6000, leave: 7700, end: 8200 };

// The sound of Felipe's reference (the same short tone when it breaks and when it comes back together).
const SOUND = "./assets/racha/guardada.m4a";
let audio = null;
async function prepareSound() {
  try {
    audio ??= { ctx: new AudioContext(), buffer: null };
    if (!audio.buffer) audio.buffer = await audio.ctx.decodeAudioData(await (await fetch(SOUND)).arrayBuffer());
    await Promise.race([audio.ctx.resume(), wait(200)]);
    return audio.ctx.state === "running" ? audio : null;
  } catch {
    return null;
  }
}
// Plays the tone `at` ms after `start` (performance.now()), on the audio clock.
function tone(sound, start, at) {
  if (!sound) return;
  const { ctx, buffer } = sound;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(ctx.currentTime + Math.max(0, (start + at - performance.now()) / 1000));
}

/** Plays «Racha guardada» for a streak of `count` days. Resolves when it is gone. */
export async function playStreakSaved({ count }) {
  closeStreakSaved();
  const level = count ? flameLevel(count).id : 1;
  const src = `./assets/racha/fuego-${level}.webp`;
  const still = reduced();
  const T = SAVED_TIMING;
  const root = document.createElement("div");
  root.className = `streak-saved ss-level-${level} ${still ? "is-still" : ""}`;
  root.dataset.moment = "streak-saved";
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  root.setAttribute("aria-label", `Racha guardada. ${TEXT} Tu racha sigue en ${count} ${count === 1 ? "día" : "días"}.`);
  const letters = [...TEXT].map((ch) => `<span>${ch === " " ? "&nbsp;" : ch}</span>`).join("");
  const SPARKS = Array.from({ length: 14 }, (_, i) => ({ angle: (i * 360) / 14 + (i % 2 ? 9 : -6), reach: 86 + ((i * 37) % 50) }));
  const sparks = SPARKS.map(() => "<i></i>").join("");
  root.innerHTML = `<div class="ss-shade" aria-hidden="true"></div><div class="ss-flash" aria-hidden="true"></div>
    <div class="ss-stage" aria-hidden="true">
      <div class="ss-emblem">
        <span class="ss-aura"></span><span class="ss-wave"></span>
        <img class="ss-half ss-left" src="${src}" alt="" style="clip-path:${LEFT}"/>
        <img class="ss-half ss-right" src="${src}" alt="" style="clip-path:${RIGHT}"/>
        <span class="ss-crack-box" style="--ss-mask:url(${src})"><svg class="ss-crack" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="${CRACK.map(([x, y]) => `${x},${y}`).join(" ")}" pathLength="1"/></svg></span>
        <span class="ss-sparks">${sparks}</span>
      </div>
      <p class="ss-text">${letters}</p>
      <div class="ss-caption"><strong>Racha guardada</strong><span>Tu racha sigue: ${count} ${count === 1 ? "día" : "días"}</span></div>
    </div>`;
  document.body.append(root);
  let stopped = false;
  let finish;
  const done = new Promise((resolve) => (finish = resolve));
  const end = () => {
    if (stopped) return;
    stopped = true;
    root.remove();
    current = null;
    finish();
  };
  current = end;
  const guard = setTimeout(end, 10000);
  window.__eventoX = { ...(window.__eventoX ?? {}), streakSaved: { count, level, at: Date.now() } }; // read by the tests

  if (still) {
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "both" });
    await wait(3200);
    clearTimeout(guard);
    end();
    return done;
  }

  const $ = (selector) => root.querySelector(selector);
  // Forwards only: a step that has not started yet must not hold its first frame over the steps before it.
  const at = (delay, duration, extra = {}) => ({ delay, duration, fill: "forwards", ...extra });
  const left = $(".ss-left");
  const right = $(".ss-right");
  const box = $(".ss-emblem");
  const start = performance.now();
  void prepareSound().then((sound) => {
    if (stopped) return;
    tone(sound, start, T.split);
    tone(sound, start, T.rejoin);
    if (sound) setTimeout(() => void sound.ctx.suspend().catch(() => {}), T.end + 200);
  });
  // 1. The dark falls and the fire is there.
  $(".ss-shade").animate([{ opacity: 0 }, { opacity: 1 }], at(0, 420, { easing: ease.out }));
  box.animate([{ opacity: 0, transform: "scale(.86)" }, { opacity: 1, transform: "scale(1)" }], at(80, 520, { easing: ease.out }));
  $(".ss-aura").animate([{ opacity: 0 }, { opacity: 0.4 }], at(80, 520));
  // 2. It breaks at once, down the middle: the two halves part sideways, straight, and stay there.
  // Apart, with a light tremble; then, before coming back, it shakes harder and harder (as in the reference).
  const apart = (side) => [
    { transform: "translate(0,0)" },
    { transform: `translate(${side * 11}%,0)`, offset: 0.06 },
    { transform: `translate(${side * 9}%,0)`, offset: 0.12 },
    ...[0.3, 0.45, 0.6, 0.75, 0.9].map((offset, i) => ({ transform: `translate(${side * (i % 2 ? 8.6 : 9.2)}%,0)`, offset })),
    { transform: `translate(${side * 9}%,0)` },
  ];
  const shaking = (side) => {
    const steps = 26;
    return Array.from({ length: steps + 1 }, (_, i) => {
      const k = i / steps; // the tremble grows towards the moment they join
      const amp = i === steps ? 0 : 0.6 + 3.4 * k * k;
      const jx = (i % 2 ? 1 : -1) * amp * (0.6 + ((i * 7) % 5) / 10);
      const jy = (((i * 3) % 4) - 1.5) * amp * 0.35;
      return { transform: `translate(${(side * 9 + jx).toFixed(2)}%, ${jy.toFixed(2)}%)`, offset: k };
    });
  };
  left.animate(apart(-1), at(T.split, T.shake - T.split, { easing: "linear" }));
  right.animate(apart(1), at(T.split, T.shake - T.split, { easing: "linear" }));
  left.animate(shaking(-1), at(T.shake, T.rejoin - T.shake, { easing: "linear" }));
  right.animate(shaking(1), at(T.shake, T.rejoin - T.shake, { easing: "linear" }));
  $(".ss-aura").animate([{ opacity: 0.06 }, { opacity: 0.35 }], at(T.shake, T.rejoin - T.shake, { easing: "ease-in" }));
  $(".ss-crack").animate([{ opacity: 1, transform: "scaleY(1)" }, { opacity: 0 }], at(T.split, 220, { easing: "ease-out" }));
  $(".ss-aura").animate([{ opacity: 0.4 }, { opacity: 0.06 }], at(T.split, 300));
  box.animate([0, -4, 4, -2, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { delay: T.split, duration: 260, easing: "linear", composite: "add" });
  // 3. After they join: «But it refused.», one letter at a time.
  [...root.querySelectorAll(".ss-text span")].forEach((letter, i) => {
    const delay = T.type + i * T.perLetter + (i >= 3 ? 60 : 0) + (i >= 6 ? 60 : 0);
    letter.animate([{ opacity: 0 }, { opacity: 1 }], at(delay, 40));
    if (TEXT[i] !== " ") blip(Math.max(0, start + delay - performance.now()) / 1000, i); // the tick of each letter
  });
  // 4. It refused: the halves come back together at once, with a flash and a ring.
  const snap = 140;
  const close = (side) => [{ transform: `translate(${side * 9}%,0)` }, { transform: "translate(0,0)" }];
  left.animate(close(-1), { delay: T.rejoin, duration: snap, easing: ease.in, fill: "forwards" });
  right.animate(close(1), { delay: T.rejoin, duration: snap, easing: ease.in, fill: "forwards" });
  const hit = T.rejoin + snap;
  $(".ss-flash").animate([{ opacity: 0 }, { opacity: 0.92, offset: 0.08 }, { opacity: 0 }], at(hit, 700, { easing: "ease-out" }));
  $(".ss-wave").animate([{ opacity: 0.95, transform: "scale(.5)" }, { opacity: 0, transform: "scale(2.6)" }], at(hit, 900, { easing: ease.out }));
  $(".ss-aura").animate([{ opacity: 0.06, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1.1)", offset: 0.2 }, { opacity: 0.6, transform: "scale(1)" }], at(hit, 1200, { easing: ease.out }));
  box.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)", offset: 0.18 }, { transform: "scale(1)" }], { delay: hit, duration: 600, easing: ease.out, composite: "add" });
  root.querySelectorAll(".ss-sparks i").forEach((spark, i) =>
    spark.animate(
      [{ opacity: 1, transform: `rotate(${SPARKS[i].angle}deg) translateY(0) scale(1)` }, { opacity: 0, transform: `rotate(${SPARKS[i].angle}deg) translateY(${-SPARKS[i].reach}px) scale(.3)` }],
      at(hit + (i % 3) * 30, 760, { easing: ease.out }),
    ),
  );
    // 6. What it means.
  $(".ss-caption").animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], at(T.caption, 520, { easing: ease.out }));
  // 7. Out.
  root.animate([{ opacity: 1 }, { opacity: 0 }], at(T.leave, T.end - T.leave, { easing: ease.inOut }));
  await wait(T.end);
  clearTimeout(guard);
  end();
  return done;
}
