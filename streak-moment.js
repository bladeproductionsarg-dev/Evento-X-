// 0.7.4 (Felipe): the streak's own moment. When the day's attendance is recorded, «Día N» appears over the
// app with the emblem of its fire animated in, like the intro but without covering the screen behind it.
// Each fire has its own choreography (white, neon, intense, glitch). On the first day of a new fire the old
// emblem charges up and breaks into the new one, which is never announced beforehand: it is a surprise.
// Drawn by the app (WAAPI + one canvas for particles); with «Reducir movimiento» it is a still card.

const SOUND = "./assets/intro/golpe.m4a";
const COLORS = {
  1: { main: "#f4efff", glow: "rgba(236,226,255,.9)", sparks: ["#ffffff", "#e9dcff", "#c9a6ff"] },
  2: { main: "#c46bff", glow: "rgba(190,92,255,.95)", sparks: ["#d58bff", "#b04dff", "#f0c8ff"] },
  3: { main: "#ff4fd8", glow: "rgba(255,70,214,.7)", sparks: ["#ff7ae3", "#ffb347", "#ff3fb4", "#ffd6f5"] },
  4: { main: "#e24bff", glow: "rgba(226,75,255,.7)", sparks: ["#3df2ff", "#ff3fd2", "#ffffff", "#b25cff"] },
};
// 0.7.5: the steps streak (days in a row reaching the step goal) has its own four stars, sent by Felipe.
const STEP_COLORS = {
  1: { main: "#c77dff", glow: "rgba(176,92,255,.9)", sparks: ["#d9a8ff", "#a855ff", "#8ff3d9"] },
  2: { main: "#e2b6ff", glow: "rgba(200,130,255,.95)", sparks: ["#f1dcff", "#c77dff", "#8ff3d9"] },
  3: { main: "#d7b8ff", glow: "rgba(190,150,255,.85)", sparks: ["#ffffff", "#e6d4ff", "#b98aff", "#8ff3d9"] },
  4: { main: "#b46bff", glow: "rgba(170,90,255,.95)", sparks: ["#f3e6ff", "#a64dff", "#8ff3d9", "#ffffff"] },
};
// The first day of each fire or star. Kept here and in streak.js / steps-streak.js only; the app never lists them.
const SETS = {
  gym: {
    moment: "streak",
    emblem: (id) => `./assets/racha/fuego-${id}.webp`,
    previous: (id) => `./assets/racha/fuego-${id - 1}.webp`,
    colors: COLORS,
    first: { 1: 1, 2: 21, 3: 41, 4: 60 },
    styles: { 1: "rise", 2: "neon", 3: "slam", 4: "glitch" },
    label: (count) => `Día ${count} de tu racha`,
    caption: { lit: "Racha encendida", start: "Tu fuego se encendió", evolve: "Tu fuego evolucionó" },
  },
  steps: {
    moment: "steps-streak",
    emblem: (id) => `./assets/pasos/pasos-${id}.webp`,
    previous: (id) => (id > 1 ? `./assets/pasos/pasos-${id - 1}.webp` : null),
    colors: STEP_COLORS,
    first: { 1: 1, 2: 7, 3: 21, 4: 45 },
    styles: { 1: "rise", 2: "neon", 3: "crystal", 4: "slam" },
    label: (count) => `Día ${count} de tu racha de pasos`,
    caption: { lit: "Meta de pasos cumplida", start: "Empezó tu racha de pasos", evolve: "Tu estrella evolucionó" },
  },
};

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let current = null;
export const streakMomentOpen = () => Boolean(current);
export function closeStreakMoment() {
  current?.stop();
}

let audio = null;
async function hit(volumeDb = -14) {
  try {
    audio ??= { ctx: new AudioContext(), buffer: null };
    const { ctx } = audio;
    if (!audio.buffer) {
      const response = await fetch(SOUND);
      audio.buffer = await ctx.decodeAudioData(await response.arrayBuffer());
    }
    await Promise.race([ctx.resume(), wait(200)]);
    if (ctx.state !== "running") return;
    const source = ctx.createBufferSource();
    source.buffer = audio.buffer;
    const gain = ctx.createGain();
    gain.gain.value = 10 ** (volumeDb / 20);
    source.connect(gain).connect(ctx.destination);
    // A running AudioContext keeps the audio thread busy: suspend it as soon as the hit is over.
    source.onended = () => void ctx.suspend().catch(() => {});
    source.start();
  } catch {
    // Silent when sound cannot play: the light still follows the same timing.
  }
}

// ---------- Particles ----------
function particles(canvas) {
  const ratio = Math.min(2, devicePixelRatio || 1);
  const resize = () => {
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
  };
  resize();
  const ctx = canvas.getContext("2d");
  let list = [];
  let running = true;
  let last = performance.now();
  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = "lighter";
    list = list.filter((p) => (p.age += dt) < p.life);
    for (const p of list) {
      p.vx *= 1 - p.drag * dt;
      p.vy = p.vy * (1 - p.drag * dt) + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fade = 1 - p.age / p.life;
      ctx.globalAlpha = Math.max(0, fade * fade);
      ctx.fillStyle = p.color;
      if (p.shape === "pixel") {
        const s = p.size * (Math.random() < 0.15 ? 1.8 : 1);
        ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      } else if (p.shape === "streak") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
        ctx.stroke();
      } else {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.size * 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * fade), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  return {
    burst(x, y, { count, speed, colors, life = 1.2, size = 2.4, gravity = 0, drag = 1.6, shape = "dot", spread = Math.PI * 2, angle = 0 }) {
      for (let i = 0; i < count; i++) {
        const a = angle + (Math.random() - 0.5) * spread;
        const v = speed * (0.35 + Math.random() * 0.65);
        list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: life * (0.6 + Math.random() * 0.6), size: size * (0.5 + Math.random()), color: colors[i % colors.length], gravity, drag, shape });
      }
    },
    stop() {
      running = false;
    },
  };
}

// ---------- Choreographies ----------
// Every entrance ends with the emblem in place, at the instant of the impact (when the light and sound hit).
const ease = { out: "cubic-bezier(.16,1,.3,1)", in: "cubic-bezier(.55,0,.85,.35)", inOut: "cubic-bezier(.65,0,.35,1)", spring: "cubic-bezier(.34,1.56,.64,1)" };

const ENTRANCES = {
  // Blanco: it rises spinning from below the screen, like the intro's star.
  rise: (emblem) => {
    const travel = innerHeight / 2 + 160;
    return emblem.animate(
      [
        { transform: `translateY(${travel}px) rotate(-360deg) scale(.7)`, opacity: 0, filter: "brightness(1.6) blur(2px)" },
        { opacity: 1, offset: 0.25 },
        { transform: "translateY(0) rotate(0) scale(1)", opacity: 1, filter: "brightness(1) blur(0)" },
      ],
      { duration: 1050, easing: ease.out, fill: "both" },
    );
  },
  // Neón: a tube switching on, with the stutter of a real neon sign.
  neon: (emblem, stage) => {
    stage.querySelector(".sm-ring circle")?.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, easing: ease.inOut, fill: "both" });
    return emblem.animate(
      [
        { opacity: 0, transform: "scale(.94)", filter: "brightness(.4) saturate(.4)" },
        { opacity: 0.85, filter: "brightness(1.8)", offset: 0.12 },
        { opacity: 0.08, filter: "brightness(.5)", offset: 0.2 },
        { opacity: 0.9, filter: "brightness(1.6)", offset: 0.34 },
        { opacity: 0.2, filter: "brightness(.6)", offset: 0.42 },
        { opacity: 0.25, offset: 0.6 },
        { opacity: 1, transform: "scale(.98)", filter: "brightness(2)", offset: 0.68 },
        { opacity: 0.55, offset: 0.74 },
        { opacity: 1, transform: "scale(1)", filter: "brightness(1) saturate(1)" },
      ],
      { duration: 1000, easing: "linear", fill: "both" },
    );
  },
  // Intenso: it drops from above the camera and slams into place.
  slam: (emblem) =>
    emblem.animate(
      [
        { transform: "scale(3.2) rotate(18deg)", opacity: 0, filter: "blur(10px) brightness(2)" },
        { opacity: 1, offset: 0.55 },
        { transform: "scale(1) rotate(0)", opacity: 1, filter: "blur(0) brightness(1)" },
      ],
      { duration: 620, delay: 380, easing: ease.in, fill: "both" },
    ),
  // Crystal (steps): it turns in the air like a cut gem and a glint runs over its facets as it lands.
  crystal: (emblem, stage) => {
    stage.querySelector(".sm-glint i")?.animate([{ transform: "translateX(-120%) skewX(-18deg)", opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: "translateX(120%) skewX(-18deg)", opacity: 0 }], { duration: 650, delay: 820, easing: ease.inOut, fill: "both" });
    return emblem.animate(
      [
        { transform: "perspective(600px) translateY(-40px) rotateY(-540deg) scale(.55)", opacity: 0, filter: "brightness(2.2) blur(3px)" },
        { opacity: 1, offset: 0.2 },
        { transform: "perspective(600px) translateY(6px) rotateY(-20deg) scale(1.04)", filter: "brightness(1.3) blur(0)", offset: 0.82 },
        { transform: "perspective(600px) translateY(0) rotateY(0) scale(1)", opacity: 1, filter: "brightness(1)" },
      ],
      { duration: 1050, easing: ease.out, fill: "both" },
    );
  },
  // Glitch: torn slices and split colours that lock together.
  glitch: (emblem, stage) => {
    const copies = [...stage.querySelectorAll(".sm-split")];
    const jitter = (dx) =>
      Array.from({ length: 11 }, (_, i) => ({
        transform: `translate(${i === 10 ? 0 : (Math.random() - 0.5) * dx}px, ${i === 10 ? 0 : (Math.random() - 0.5) * 8}px)`,
        clipPath: i === 10 ? "inset(0 0 0 0)" : `inset(${Math.round(Math.random() * 60)}% 0 ${Math.round(Math.random() * 40)}% 0)`,
        opacity: i === 10 ? 0 : 0.9,
      }));
    copies.forEach((copy, i) => copy.animate(jitter(i ? -46 : 46), { duration: 1000, easing: "steps(11, end)", fill: "both" }));
    return emblem.animate(
      [
        { opacity: 0, transform: "scale(1.06) skewX(8deg)", clipPath: "inset(48% 0 48% 0)" },
        { opacity: 1, clipPath: "inset(20% 0 64% 0)", transform: "translateX(14px) skewX(-6deg)", offset: 0.2 },
        { clipPath: "inset(62% 0 8% 0)", transform: "translateX(-18px)", offset: 0.38 },
        { opacity: 0.4, clipPath: "inset(0 0 70% 0)", offset: 0.52 },
        { opacity: 1, clipPath: "inset(8% 0 30% 0)", transform: "translateX(8px) skewX(4deg)", offset: 0.7 },
        { clipPath: "inset(40% 0 0 0)", transform: "translateX(-6px)", offset: 0.86 },
        { opacity: 1, clipPath: "inset(0 0 0 0)", transform: "none" },
      ],
      { duration: 1000, easing: "steps(7, end)", fill: "both" },
    );
  },
};

function impact(level, style, colorsSet, stage, field, emblem) {
  const box = emblem.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const colors = colorsSet[level].sparks;
  const flash = stage.querySelector(".sm-flash");
  const wave = stage.querySelector(".sm-wave");
  flash.animate([{ opacity: 0, transform: "scale(.4)" }, { opacity: 0.95, transform: "scale(1)", offset: 0.12 }, { opacity: 0, transform: "scale(1.5)" }], { duration: 700, easing: ease.out });
  wave.animate([{ transform: "scale(.5)", opacity: 0.95 }, { transform: "scale(2.6)", opacity: 0 }], { duration: 900, easing: ease.out });
  emblem.animate([{ transform: "scale(1)" }, { transform: `scale(${style === "slam" ? 1.16 : 1.1})`, offset: 0.18 }, { transform: "scale(1)" }], { duration: 600, easing: ease.out, composite: "add" });
  if (style === "crystal") {
    field.burst(x, y, { count: 30, speed: 560, colors, life: 0.8, size: 1.4, drag: 2.8, shape: "streak" });
    field.burst(x, y, { count: 34, speed: 200, colors, life: 1.6, size: 2, gravity: -50, drag: 1.5 });
  } else if (style === "rise") {
    field.burst(x, y, { count: 46, speed: 260, colors, life: 1.6, size: 2.2, gravity: -60, drag: 1.8 });
  } else if (style === "neon") {
    field.burst(x, y, { count: 36, speed: 520, colors, life: 0.9, size: 1.6, drag: 2.6, shape: "streak" });
    field.burst(x, y, { count: 18, speed: 160, colors, life: 1.4, size: 2.4, drag: 1.4 });
  } else if (style === "slam") {
    stage.animate(
      [{ transform: "translate(0,0)" }, { transform: "translate(-9px,6px)" }, { transform: "translate(8px,-7px)" }, { transform: "translate(-6px,-4px)" }, { transform: "translate(5px,5px)" }, { transform: "translate(-2px,2px)" }, { transform: "translate(0,0)" }],
      { duration: 420, easing: "linear" },
    );
    wave.animate([{ transform: "scale(.4)", opacity: 0.8 }, { transform: "scale(3.4)", opacity: 0 }], { duration: 1100, delay: 120, easing: ease.out });
    field.burst(x, y, { count: 70, speed: 620, colors, life: 1.5, size: 2.8, gravity: -140, drag: 2.2 });
  } else {
    field.burst(x, y, { count: 64, speed: 480, colors, life: 1.1, size: 4, drag: 2.4, shape: "pixel" });
    stage.querySelector(".sm-scan").animate([{ opacity: 0.55 }, { opacity: 0 }], { duration: 800, easing: ease.out });
  }
  void hit(style === "slam" || style === "glitch" ? -11 : -14);
}

// The emblem the user had before (or the plain star before the first attendance) charges up and breaks.
async function reveal(stage, field, colorsSet, level, alive) {
  const old = stage.querySelector(".sm-old");
  const glow = colorsSet[level].glow;
  old.animate([{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1)" }], { duration: 380, easing: ease.out, fill: "both" });
  await wait(380);
  if (!alive()) return;
  old.animate(
    [
      { transform: "scale(1) rotate(0)", filter: "brightness(1)" },
      { transform: "scale(.96) rotate(-3deg)", filter: `brightness(1.4) drop-shadow(0 0 18px ${glow})`, offset: 0.3 },
      { transform: "scale(1.02) rotate(3deg)", filter: `brightness(1.9) drop-shadow(0 0 34px ${glow})`, offset: 0.65 },
      { transform: "scale(.92) rotate(0)", filter: `brightness(3) drop-shadow(0 0 60px ${glow})` },
    ],
    { duration: 620, easing: ease.in, fill: "both" },
  );
  const box = old.getBoundingClientRect();
  field.burst(box.left + box.width / 2, box.top + box.height / 2, { count: 26, speed: -150, colors: colorsSet[level].sparks, life: 0.6, size: 1.8, drag: 0.2 });
  await wait(620);
  if (!alive()) return;
  old.animate([{ opacity: 1, transform: "scale(.92)", filter: "brightness(3)" }, { opacity: 0, transform: "scale(1.9)", filter: "brightness(4) blur(6px)" }], { duration: 360, easing: ease.out, fill: "both" });
  stage.querySelector(".sm-flash").animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 520 });
}

/**
 * Plays «Día N» with the emblem of its fire. `count` is the streak after today's attendance; `replay` is
 * the tap on the fire in Racha (no surprise reveal, no counting up). Resolves when it is gone.
 */
export async function playStreakMoment({ count, level, replay = false, kind = "gym" }) {
  closeStreakMoment();
  const set = SETS[kind] ?? SETS.gym;
  const id = Math.min(4, Math.max(1, level));
  const style = set.styles[id];
  const COLORS = set.colors;
  const EMBLEM = set.emblem;
  const unveil = !replay && set.first[id] === count;
  const old = unveil ? set.previous(id) : null;
  const still = reduced();
  const root = document.createElement("div");
  root.className = `streak-moment sm-${kind} sm-level-${id} sm-style-${style} ${still ? "is-still" : ""} ${unveil ? "is-reveal" : ""}`;
  root.dataset.moment = set.moment;
  root.dataset.level = String(id);
  root.setAttribute("role", "status");
  root.setAttribute("aria-live", "polite");
  root.setAttribute("aria-label", set.label(count));
  root.style.setProperty("--sm-color", COLORS[id].main);
  root.style.setProperty("--sm-glow", COLORS[id].glow);
  const split = style === "glitch" ? `<img class="sm-split sm-split-a" src="${EMBLEM(4)}" alt=""/><img class="sm-split sm-split-b" src="${EMBLEM(4)}" alt=""/>` : "";
  const from = unveil || replay || count <= 1 ? count : count - 1;
  root.innerHTML = `<canvas class="sm-particles" aria-hidden="true"></canvas>
    <div class="sm-stage" aria-hidden="true">
      <div class="sm-emblem-box"><span class="sm-aura"></span><span class="sm-wave"></span>${style === "neon" ? '<svg class="sm-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" pathLength="1"/></svg>' : ""}${old ? `<img class="sm-old" src="${old}" alt=""/>` : ""}${split}<img class="sm-emblem" src="${EMBLEM(id)}" alt=""/><span class="sm-flash"></span>${style === "glitch" ? '<span class="sm-scan"></span>' : ""}${style === "crystal" ? `<span class="sm-glint" style="--sm-mask:url(${EMBLEM(id)})"><i></i></span>` : ""}</div>
      <div class="sm-day"><span class="sm-dia">Día</span><span class="sm-num">${from !== count ? `<b class="sm-from">${from}</b>` : ""}<b class="sm-to">${count}</b></span></div>
      <span class="sm-caption">${unveil ? (id === 1 ? set.caption.start : set.caption.evolve) : set.caption.lit}</span>
    </div>`;
  document.body.append(root);
  const stage = root.querySelector(".sm-stage");
  const emblem = root.querySelector(".sm-emblem");
  const field = still ? null : particles(root.querySelector(".sm-particles"));
  let stopped = false;
  let finish;
  const done = new Promise((resolve) => (finish = resolve));
  const end = () => {
    if (stopped) return;
    stopped = true;
    field?.stop();
    root.remove();
    if (current?.root === root) current = null;
    finish();
  };
  current = { root, stop: end };
  const alive = () => !stopped;
  // Never stays on screen, whatever happens to the timers of a paused WebView.
  const guard = setTimeout(end, 9000);

  const day = root.querySelector(".sm-day");
  const caption = root.querySelector(".sm-caption");
  const textIn = (delay) => {
    day.animate([{ opacity: 0, transform: "translateY(14px)", letterSpacing: ".5em" }, { opacity: 1, transform: "none", letterSpacing: "0" }], { duration: 560, delay, easing: ease.out, fill: "both" });
    root.querySelector(".sm-dia").animate([{ letterSpacing: ".9em", opacity: 0 }, { letterSpacing: ".34em", opacity: 1 }], { duration: 700, delay, easing: ease.out, fill: "both" });
    caption.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 480, delay: delay + 260, easing: ease.out, fill: "both" });
    if (from !== count) {
      root.querySelector(".sm-from").animate([{ transform: "translateY(0)", opacity: 1, filter: "blur(0)" }, { transform: "translateY(-60%)", opacity: 0, filter: "blur(6px)" }], { duration: 520, delay: delay + 380, easing: ease.spring, fill: "both" });
      root.querySelector(".sm-to").animate([{ transform: "translateY(60%) scale(.9)", opacity: 0, filter: "blur(6px)" }, { transform: "translateY(0) scale(1)", opacity: 1, filter: "blur(0)" }], { duration: 520, delay: delay + 380, easing: ease.spring, fill: "both" });
    }
  };

  if (still) {
    root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, fill: "both" });
    await wait(2800);
  } else {
    root.querySelector(".sm-aura").animate([{ opacity: 0, transform: "scale(.6)" }, { opacity: id >= 3 ? 0.45 : 1, transform: "scale(1)" }], { duration: 900, easing: ease.out, fill: "both" });
    if (old) await reveal(stage, field, COLORS, id, alive);
    if (!alive()) return done;
    const entrance = ENTRANCES[style](emblem, stage);
    await entrance.finished.catch(() => {});
    if (!alive()) return done;
    impact(id, style, COLORS, stage, field, emblem);
    emblem.classList.add("is-lit");
    textIn(120);
    await wait(unveil ? 2300 : 1900);
    if (!alive()) return done;
    const out = { duration: 420, easing: ease.inOut, fill: "both" };
    stage.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(.94) translateY(-10px)" }], out);
    root.classList.add("leaving");
    await wait(440);
  }
  clearTimeout(guard);
  end();
  return done;
}
