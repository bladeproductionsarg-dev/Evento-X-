// The intro: the star rises spinning, hits with a flash that follows the recorded sound, and the camera
// zooms through it into Inicio. Timing comes from the audio clock when sound can play, otherwise from the
// page clock (the same choreography, silent). Built from the intro Felipe designed (docs/animaciones.md).

const SOUND = "./assets/intro/golpe.m4a";
const RISE = 1.12; // s, from below the screen to the centre
const HIT = 1.0; // s, flash and glow after the impact
const ZOOM = 0.62; // s, through the star into Inicio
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

/**
 * Plays the choreography inside `stage` (the moment's emblem box). Resolves when the zoom is done.
 * `isOpen()` stops it early when the user skips.
 */
export async function playStarIntro(emblem, glint, overlay, isOpen) {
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
  const startAt = performance.now() / 1000;
  const clock = () => {
    if (!audible) return performance.now() / 1000 - startAt;
    const stamp = ctx.getOutputTimestamp?.();
    return stamp?.performanceTime > 0 ? stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000 : ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  };
  let arrival = RISE;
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
    arrival = ctx.currentTime + RISE;
    source.start(arrival, (sound.first * sound.hop) / sound.rate);
    source.onended = () => void ctx.close().catch(() => {});
  } else if (ctx) void ctx.close().catch(() => {});

  const travel = innerHeight / 2 + emblem.offsetHeight + 100;
  let glow = 0;
  let last = 0;
  let prepared = false;
  await new Promise((resolve) => {
    function frame() {
      if (!isOpen()) return resolve();
      const t = clock() - arrival;
      if (t < 0) {
        const remaining = Math.min(1, -t / RISE);
        const ease = remaining ** 3 * (10 - 15 * remaining + 6 * remaining ** 2);
        const angle = -360 * remaining ** 2 * (3 - 2 * remaining);
        emblem.style.transform = `translateY(${travel * ease}px) rotate(${angle}deg)`;
      } else {
        if (!prepared) prepareZoom(), (prepared = true);
        const sample = sound ? sound.energy[sound.first + Math.floor((t * sound.rate) / sound.hop)] || 0 : Math.exp(-t * 3.2) * 0.7;
        const attack = Math.min(1, t / 0.075);
        const impact = smooth(attack) * Math.exp(-(Math.max(0, t - 0.075) ** 2) / 0.045);
        const target = Math.max(impact, Math.sqrt(sample / (sound?.peak ?? 1)) * 0.86);
        glow += (target - glow) * (1 - Math.exp(-(t - last) / 0.045));
        last = t;
        emblem.style.transform = `scale(${1 + 0.14 * impact + 0.03 * glow})`;
        emblem.style.filter = `brightness(${1 + 0.55 * glow}) drop-shadow(0 0 ${25 * glow}px rgba(171,65,255,${0.83 * glow}))`;
        glint.style.opacity = String(0.82 * glow);
        glint.style.backgroundPosition = `${80 - 62 * Math.min(1, t / 0.38)}% 40%`;
      }
      if (t >= HIT) resolve();
      else requestAnimationFrame(frame);
    }
    frame();
  });
  if (!isOpen()) return;
  // Through the star: it grows past the screen while Inicio comes forward from behind it.
  // 0.7.7 (Felipe: «el zoom se traba»): only transform and opacity move, so the phone's compositor runs it on
  // its own even while the app is still busy starting. No blur of the whole screen and no colour animation
  // (both were repainted on every frame); the dark background is its own layer that fades.
  const shell = document.querySelector(".app-shell");
  const backdrop = overlay.querySelector(".intro-backdrop");
  const easing = "cubic-bezier(.55,0,.2,1)";
  emblem.style.filter = "";
  const duration = ZOOM * 1000;
  const zoom = [
    emblem.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(2.2)", opacity: 1, offset: 0.45 }, { transform: "scale(16)", opacity: 0 }], { duration, easing, fill: "forwards" }),
    backdrop?.animate([{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }], { duration, easing, fill: "forwards" }),
  ].filter(Boolean);
  const entering = shell?.animate([{ transform: "scale(.86)", opacity: 0 }, { transform: "scale(.86)", opacity: 0, offset: 0.3 }, { transform: "scale(1)", opacity: 1 }], { duration, easing });
  await Promise.all(zoom.map((animation) => animation.finished.catch(() => {})));
  await entering?.finished.catch(() => {});
  if (shell) shell.style.willChange = "";
}

/** Called when the hit starts: the layers of the zoom are prepared before it, not on its first frame. */
export function prepareZoom() {
  const shell = document.querySelector(".app-shell");
  if (shell) shell.style.willChange = "transform, opacity";
}
