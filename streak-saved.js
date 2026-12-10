// 0.7.8 (Felipe): «Racha guardada». A missed gym day does not break the streak when a saved streak covers it,
// and this is its moment: the emblem of your fire cracks and splits in two, the screen holds its breath while
// «But it refused.» is typed out, and the halves slam back together with a flash. The reference is the
// scene Felipe sent; the look is Evento X's own (its fire, its colours, its type).
// Only transform and opacity move (the compositor plays it even while the app is busy). With «Reducir
// movimiento» it is a still card. It never blocks the app: no pointer events, and it leaves by itself.
import { crack, blip, thump, chime } from "./sfx.js";
import { flameLevel } from "./streak.js";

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
export const SAVED_TIMING = { crack: 600, crackLength: 1150, split: 1850, type: 2550, perLetter: 72, rejoin: 4150, caption: 4450, leave: 6400, end: 6900 };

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
  // 1. The dark falls and the fire is there, dimmed: something is wrong.
  $(".ss-shade").animate([{ opacity: 0 }, { opacity: 1 }], at(0, 420, { easing: ease.out }));
  box.animate([{ opacity: 0, transform: "scale(.86)" }, { opacity: 1, transform: "scale(1)" }], at(80, 520, { easing: ease.out }));
  $(".ss-aura").animate([{ opacity: 0 }, { opacity: 0.55, offset: 0.4 }, { opacity: 0.18 }], at(80, 1300));
  // 2. It cracks, slowly: the emblem shudders and a line of light runs down it (only inside the emblem).
  $(".ss-crack").animate([{ opacity: 0.9, transform: "scaleY(0)" }, { opacity: 1, transform: "scaleY(.35)", offset: 0.3 }, { opacity: 1, transform: "scaleY(.45)", offset: 0.55 }, { opacity: 1, transform: "scaleY(1)" }], at(T.crack, T.crackLength, { easing: "cubic-bezier(.4,0,.6,1)" }));
  box.animate(
    [0, -2, 2, -1.5, 1.5, -3, 3, -2, 2, -4, 4, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    { delay: T.crack, duration: T.crackLength + 100, easing: "linear", composite: "add" },
  );
  crack(T.crack / 1000);
  crack((T.crack + T.crackLength * 0.55) / 1000);
  crack((T.split - 60) / 1000);
  // 3. It splits in place: the two halves part a little, like a broken heart, and stay there trembling.
  const apart = (side) => [
    { transform: "translateX(0) rotate(0)" },
    { transform: `translateX(${side * 8}%) rotate(${side * 3}deg)`, offset: 0.08 },
    { transform: `translateX(${side * 6.5}%) rotate(${side * 2.4}deg)`, offset: 0.14 },
    ...[0.3, 0.45, 0.6, 0.75, 0.9].map((offset, i) => ({ transform: `translateX(${side * (i % 2 ? 6.2 : 7)}%) rotate(${side * (i % 2 ? 2.2 : 2.6)}deg)`, offset })),
    { transform: `translateX(${side * 6.8}%) rotate(${side * 2.5}deg)` },
  ];
  const holdFor = T.rejoin - T.split;
  left.animate(apart(-1), at(T.split, holdFor, { easing: "linear" }));
  right.animate(apart(1), at(T.split, holdFor, { easing: "linear" }));
  $(".ss-crack").animate([{ opacity: 1 }, { opacity: 0 }], at(T.split, 160));
  $(".ss-aura").animate([{ opacity: 0.18 }, { opacity: 0.05 }], at(T.split, 400));
  thump(T.split / 1000);
  // 4. «But it refused.», one letter at a time, each with its tick.
  [...root.querySelectorAll(".ss-text span")].forEach((letter, i) => {
    const delay = T.type + i * T.perLetter + (i >= 3 ? 60 : 0) + (i >= 6 ? 60 : 0);
    letter.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }], at(delay, 90));
    if (TEXT[i] !== " ") blip(delay / 1000, i);
  });
  // 5. It refused: the halves slam back together, a flash, a ring, sparks; the crack shines and heals.
  const snap = 200;
  const close = (side) => [{ transform: `translateX(${side * 6.8}%) rotate(${side * 2.5}deg)` }, { transform: "translateX(0) rotate(0)" }];
  left.animate(close(-1), { delay: T.rejoin, duration: snap, easing: ease.in, fill: "forwards" });
  right.animate(close(1), { delay: T.rejoin, duration: snap, easing: ease.in, fill: "forwards" });
  const hit = T.rejoin + snap;
  $(".ss-flash").animate([{ opacity: 0 }, { opacity: 0.92, offset: 0.08 }, { opacity: 0 }], at(hit, 700, { easing: "ease-out" }));
  $(".ss-crack").animate([{ opacity: 0, transform: "scaleY(1)" }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], at(hit, 900, { easing: "ease-out" }));
  $(".ss-wave").animate([{ opacity: 0.95, transform: "scale(.5)" }, { opacity: 0, transform: "scale(2.6)" }], at(hit, 900, { easing: ease.out }));
  $(".ss-aura").animate([{ opacity: 0.05, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1.1)", offset: 0.2 }, { opacity: 0.6, transform: "scale(1)" }], at(hit, 1200, { easing: ease.out }));
  box.animate([{ transform: "scale(1)" }, { transform: "scale(1.16)", offset: 0.18 }, { transform: "scale(1)" }], { delay: hit, duration: 600, easing: ease.out, composite: "add" });
  root.querySelectorAll(".ss-sparks i").forEach((spark, i) =>
    spark.animate(
      [{ opacity: 1, transform: `rotate(${SPARKS[i].angle}deg) translateY(0) scale(1)` }, { opacity: 0, transform: `rotate(${SPARKS[i].angle}deg) translateY(${-SPARKS[i].reach}px) scale(.3)` }],
      at(hit + (i % 3) * 30, 760, { easing: ease.out }),
    ),
  );
  root.querySelector(".ss-text").animate([{ opacity: 1 }, { opacity: 0.55 }], at(hit + 300, 500));
  thump(hit / 1000);
  chime((hit + 120) / 1000);
  // 6. What it means.
  $(".ss-caption").animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], at(T.caption, 520, { easing: ease.out }));
  // 7. Out.
  root.animate([{ opacity: 1 }, { opacity: 0 }], at(T.leave, T.end - T.leave, { easing: ease.inOut }));
  await wait(T.end);
  clearTimeout(guard);
  end();
  return done;
}
