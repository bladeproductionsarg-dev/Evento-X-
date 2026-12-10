// 0.7.6: small sound effects for the tally on Inicio, made by the app (no audio files): the pen stroke of a
// new mark, the slash that closes a group and the chime of a new emblem or record. Quiet, short, and the
// audio thread is suspended right after, so nothing keeps running.
let ctx = null;
let idle = 0;
let idleAt = 0;
// `delay`: when the sound plays (seconds from now). The audio thread is suspended 4 s after the last one.
function audio(delay = 0) {
  try {
    ctx ??= new AudioContext();
  } catch {
    return null;
  }
  const until = performance.now() + (delay + 4) * 1000;
  if (until > idleAt) {
    idleAt = until;
    clearTimeout(idle);
    idle = setTimeout(() => void ctx?.suspend().catch(() => {}), until - performance.now());
  }
  void ctx.resume().catch(() => {});
  return ctx;
}
function noise(ac, seconds) {
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * seconds), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  return source;
}
function envelope(ac, at, peak, attack, decay) {
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  return gain;
}

/** A chalk-like stroke: filtered noise with a quick scrape. */
export function scratch(delay = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  const source = noise(ac, 0.2);
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(1800, at);
  band.frequency.linearRampToValueAtTime(3200, at + 0.16);
  const gain = envelope(ac, at, 0.22, 0.012, 0.16);
  source.connect(band).connect(gain).connect(ac.destination);
  source.start(at);
  source.stop(at + 0.2);
}

/** The slash across a full group: a longer swipe and a soft thump. */
export function slash(delay = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  const source = noise(ac, 0.36);
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(900, at);
  band.frequency.exponentialRampToValueAtTime(5200, at + 0.3);
  const gain = envelope(ac, at, 0.28, 0.02, 0.3);
  source.connect(band).connect(gain).connect(ac.destination);
  source.start(at);
  source.stop(at + 0.36);
  const thump = ac.createOscillator();
  thump.type = "sine";
  thump.frequency.setValueAtTime(140, at + 0.22);
  thump.frequency.exponentialRampToValueAtTime(55, at + 0.4);
  const low = envelope(ac, at + 0.22, 0.35, 0.01, 0.22);
  thump.connect(low).connect(ac.destination);
  thump.start(at + 0.22);
  thump.stop(at + 0.5);
}

/** A bright three-note chime for a new emblem or a new record. */
export function chime(delay = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  [1318.5, 1975.5, 2637].forEach((frequency, i) => {
    const tone = ac.createOscillator();
    tone.type = i === 2 ? "triangle" : "sine";
    tone.frequency.value = frequency;
    const gain = envelope(ac, at + i * 0.08, 0.12, 0.008, 0.9);
    tone.connect(gain).connect(ac.destination);
    tone.start(at + i * 0.08);
    tone.stop(at + i * 0.08 + 1);
  });
}

/** 0.7.7: a deep hit for «Día completado»: a low tone that falls, with a short burst of noise on top. */
export function thump(delay = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  const tone = ac.createOscillator();
  tone.type = "sine";
  tone.frequency.setValueAtTime(150, at);
  tone.frequency.exponentialRampToValueAtTime(45, at + 0.35);
  tone.connect(envelope(ac, at, 0.5, 0.005, 0.45)).connect(ac.destination);
  tone.start(at);
  tone.stop(at + 0.5);
  const burst = noise(ac, 0.12);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  burst.connect(filter).connect(envelope(ac, at, 0.18, 0.003, 0.1)).connect(ac.destination);
  burst.start(at);
}

/** 0.7.8: a crack: a few dry pops of filtered noise, close together. */
export function crack(delay = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  [0, 0.045, 0.07, 0.13, 0.16].forEach((offset, i) => {
    const pop = noise(ac, 0.05);
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 2400 + i * 700;
    filter.Q.value = 1.4;
    pop.connect(filter).connect(envelope(ac, at + offset, 0.35 - i * 0.04, 0.002, 0.04)).connect(ac.destination);
    pop.start(at + offset);
  });
}

/** 0.7.8: the tick of a letter being typed (alternating pitch, very short). */
export function blip(delay = 0, index = 0) {
  const ac = audio(delay);
  if (!ac) return;
  const at = ac.currentTime + delay;
  const tone = ac.createOscillator();
  tone.type = "square";
  tone.frequency.value = index % 2 ? 760 : 700;
  tone.connect(envelope(ac, at, 0.05, 0.002, 0.045)).connect(ac.destination);
  tone.start(at);
  tone.stop(at + 0.06);
}
