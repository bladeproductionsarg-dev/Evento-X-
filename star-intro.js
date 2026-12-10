// The intro: the star rises spinning, hits with a flash that follows the recorded sound, and the camera
// zooms through it into Inicio. Built from the intro Felipe designed (docs/animaciones.md).
//
// 0.7.8 (Felipe's screen recording, «se traba»): the whole choreography is handed to the phone's compositor
// up front, as Web Animations of transform and opacity only. Before, the star was moved frame by frame from
// JavaScript while the app was starting (drawing Inicio, reading Health Connect, checking permissions), so
// every busy moment froze it (0.3 s in the rise and 0.3 s at the hit on the Pixel). Now the app can be busy:
// the compositor keeps drawing. The light that followed the sound is the same: the recording's loudness is
// turned into keyframes before anything moves.

const SOUND = "./assets/intro/golpe.m4a";
const RISE = 1.12; // s, from below the screen to the centre
const HIT = 1.0; // s, flash and glow after the impact
const ZOOM = 0.62; // s, through the star into Inicio
const STEP = 0.02; // s between the keyframes of the hit
let cached = null;

async function loadSound(ctx) {
  if (cached) return cached;
  const response = await fetch(SOUND);
  if (!response.ok) throw new Error("sin sonido");
  const buffer = await ctx.decodeAudioData(await response.arrayBuffer());
  // Short windows of loudness, so the light follows the attack and decay of the recording.
  const samples = buffer.getChannelData(0);
  const hop = Math.round(buffer.sampleRate * 0.01);
  const energy = [];
  for (let i = 0; i < samples.length; i += hop) {
    let sum = 0;
    const stop = Math.min(i + hop, samples.length);
    for (let j = i; j < stop; j++) sum += samples[j] ** 2;
    energy.push(Math.sqrt(sum / (stop - i)));
  }
  const peak = Math.max(...energy, 0.0001);
  const first = Math.max(0, energy.findIndex((e) => e > peak * 0.08));
  cached = { buffer, energy, peak, first, hop, rate: buffer.sampleRate };
  return cached;
}

const smooth = (x) => x * x * (3 - 2 * x);

/** The rise: exact positions of the old frame-by-frame version, as keyframes. */
export function riseFrames(travel, steps = 28) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const remaining = 1 - i / steps;
    const ease = remaining ** 3 * (10 - 15 * remaining + 6 * remaining ** 2);
    const angle = -360 * smooth(remaining);
    return { transform: `translateY(${(travel * ease).toFixed(1)}px) rotate(${angle.toFixed(2)}deg)`, offset: i / steps };
  });
}

/** The hit: scale of the star and strength of its light, from the impact and the sound's loudness. */
export function hitFrames(sound) {
  const scale = [];
  const light = [];
  let glow = 0;
  let last = 0;
  const steps = Math.round(HIT / STEP);
  for (let i = 0; i <= steps; i++) {
    const t = i * STEP;
    const sample = sound ? sound.energy[sound.first + Math.floor((t * sound.rate) / sound.hop)] || 0 : Math.exp(-t * 3.2) * 0.7;
    const attack = Math.min(1, t / 0.075);
    const impact = smooth(attack) * Math.exp(-(Math.max(0, t - 0.075) ** 2) / 0.045);
    const target = Math.max(impact, Math.sqrt(sample / (sound?.peak ?? 1)) * 0.86);
    glow += (target - glow) * (1 - Math.exp(-(t - last) / 0.045));
    last = t;
    const offset = i / steps;
    scale.push({ transform: `scale(${(1 + 0.14 * impact + 0.03 * glow).toFixed(4)})`, offset });
    light.push({ opacity: glow.toFixed(3), offset });
  }
  light[light.length - 1].opacity = "0";
  return { scale, light };
}

/**
 * Plays the intro inside the overlay. Resolves when the zoom is done.
 * `emblem` is the star's box; it holds the image, `.star-light` (a lighter copy for the flash),
 * `.star-glint` (a streak of light) and `.star-halo` (the glow around it).
 */
export async function playStarIntro(emblem, glint, overlay) {
  let ctx = null;
  let sound = null;
  try {
    ctx = new AudioContext();
    sound = await Promise.race([loadSound(ctx), new Promise((_, no) => setTimeout(() => no(new Error("lento")), 900))]);
    await Promise.race([ctx.resume(), new Promise((ok) => setTimeout(ok, 250))]);
  } catch {
    sound = null;
  }
  const audible = ctx?.state === "running" && sound;
  // Everything starts together: the sound is scheduled on the audio clock and the animations get the same
  // delay, measured in the page's clock, plus what the speaker adds.
  const lead = 0.06;
  let delay = lead;
  if (audible) {
    const source = ctx.createBufferSource();
    source.buffer = sound.buffer;
    const highs = ctx.createBiquadFilter();
    highs.type = "highshelf";
    highs.frequency.value = 3200;
    highs.gain.value = -4;
    const level = ctx.createGain();
    level.gain.value = 10 ** (-12 / 20);
    source.connect(highs).connect(level).connect(ctx.destination);
    source.start(ctx.currentTime + lead + RISE, (sound.first * sound.hop) / sound.rate);
    source.onended = () => void ctx.close().catch(() => {});
    delay += ctx.outputLatency || ctx.baseLatency || 0;
  } else if (ctx) void ctx.close().catch(() => {});

  const ms = (s) => Math.round(s * 1000);
  const travel = innerHeight / 2 + emblem.offsetHeight + 100;
  const { scale, light } = hitFrames(audible ? sound : null);
  const flash = emblem.querySelector(".star-light");
  const halo = emblem.querySelector(".star-halo");
  const shell = document.querySelector(".app-shell");
  const backdrop = overlay.querySelector(".intro-backdrop");
  const zoomEase = "cubic-bezier(.55,0,.2,1)";
  const hitAt = ms(delay + RISE);
  const zoomAt = ms(delay + RISE + HIT);
  const timing = (start, duration, extra = {}) => ({ delay: start, duration, fill: "both", ...extra });
  // The star's box: rise, then the zoom. Its image: the beat of the hit (a separate element, so both run at once).
  const img = emblem.querySelector("img");
  const animations = [
    emblem.animate(riseFrames(travel), timing(ms(delay), ms(RISE))),
    img.animate(scale, timing(hitAt, ms(HIT))),
    flash?.animate(light.map((frame) => ({ ...frame, opacity: (0.6 * Number(frame.opacity)).toFixed(3) })), timing(hitAt, ms(HIT))),
    halo?.animate(light.map((frame) => ({ ...frame, transform: `scale(${(0.8 + 0.5 * Number(frame.opacity)).toFixed(3)})` })), timing(hitAt, ms(HIT))),
    glint?.firstElementChild?.animate(
      [{ transform: "translateX(28%)", opacity: 0 }, { transform: "translateX(10%)", opacity: 0.82, offset: 0.12 }, { transform: "translateX(-34%)", opacity: 0.5, offset: 0.38 }, { transform: "translateX(-40%)", opacity: 0 }],
      timing(hitAt, ms(HIT * 0.8)),
    ),
    // Through the star: it grows past the screen while Inicio comes forward from behind it.
    emblem.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(2.2)", opacity: 1, offset: 0.45 }, { transform: "scale(16)", opacity: 0 }], { delay: zoomAt, duration: ms(ZOOM), easing: zoomEase, fill: "forwards" }),
    backdrop?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], timing(zoomAt, ms(ZOOM), { easing: zoomEase })),
    shell?.animate([{ transform: "scale(.86)", opacity: 0 }, { transform: "scale(.86)", opacity: 0, offset: 0.3 }, { transform: "scale(1)", opacity: 1 }], { delay: zoomAt, duration: ms(ZOOM), easing: zoomEase, fill: "backwards" }),
  ].filter(Boolean);
  await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
}
