let context, decoded;
export async function animateStar(layer, signal) {
  const star = layer.querySelector(".moment-emblem img");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ctx = context ??= new AudioContext();
  const emblemNode = star.parentElement;
  if (!reduce) emblemNode.style.opacity = "0";
  void ctx.resume().catch(() => {});
  decoded ??= fetch("./assets/animaciones/estrella.m4a").then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes)).catch(() => null);
  const sound = await decoded;
  if (signal.aborted) return;
  emblemNode.style.opacity = "";
  const source = ctx.createBufferSource();
  if (sound) source.buffer = sound;
  const highs = ctx.createBiquadFilter();
  highs.type = 'highshelf';
  highs.frequency.value = 3200;
  highs.gain.value = -4;
  const level = ctx.createGain();
  level.gain.value = 10 ** (-12 / 20);
  signal.addEventListener("abort", () => { try { source.stop(); } catch {} }, {once:true});
  source.connect(highs).connect(level).connect(ctx.destination);
  source.onended = () => { source.disconnect(); highs.disconnect(); level.disconnect(); };
  // Measure short audio windows so the light follows the recorded attack and decay.
  const samples = sound?.getChannelData(0) ?? [];
  const hop = Math.round((sound?.sampleRate || 48000) * .01);
  const energy = [];
  for (let i = 0; i < samples.length; i += hop) {
    let sum = 0;
    const stop = Math.min(i + hop, samples.length);
    for (let j = i; j < stop; j++) sum += samples[j] ** 2;
    energy.push(Math.sqrt(sum / (stop - i)));
  }
  const peak = Math.max(...energy, .0001);
  const first = Math.max(0, energy.findIndex(e => e > peak * .08));
  const skip = first * hop / (sound?.sampleRate || 48000);
  const rise = reduce ? .08 : 1.12;
  const started = performance.now();
  const arrival = ctx.currentTime + rise;
  if (sound && ctx.state === "running") {
    source.start(arrival, skip);
  }
  const emblem = star.parentElement;
  const glint = layer.querySelector('.glint');
  layer.hidden = false;
  const travel = innerHeight / 2 + emblem.offsetHeight + 100;
  let glow = 0, lastTime = 0;
  await new Promise(resolve => {
    function frame() {
      if (signal.aborted) return resolve();
      const stamp = sound && ctx.state === "running" && ctx.getOutputTimestamp?.();
      const audible = stamp?.performanceTime > 0
        ? stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
        : ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
      const t = sound && ctx.state === "running" ? audible - arrival : (performance.now() - started) / 1000 - rise;
      if (!reduce && t < 0) {
        const remaining = Math.min(1, -t / rise);
        const ease = remaining ** 3 * (10 - 15 * remaining + 6 * remaining ** 2);
        const y = travel * ease;
        const angle = -360 * remaining ** 2 * (3 - 2 * remaining);
        emblem.style.transform = 'translateY(' + y + 'px) rotate(' + angle + 'deg)';
      } else if (!reduce) {
        const sample = energy[first + Math.floor(t * (sound?.sampleRate || 48000) / hop)] || 0;
        const attack = Math.min(1, t / .075);
        const impact = attack ** 2 * (3 - 2 * attack) * Math.exp(-(Math.max(0,t - .075) ** 2) / .045);
        const target = Math.max(impact, Math.sqrt(sample / peak) * .86);
        glow += (target - glow) * (1 - Math.exp(-(t - lastTime) / .045));
        lastTime = t;
        emblem.style.transform = 'scale(' + (1 + .14 * impact + .03 * glow) + ')';
        emblem.style.filter = 'brightness(' + (1 + .55 * glow) + ') drop-shadow(0 0 ' + (25 * glow) + 'px rgba(171,65,255,' + (.83 * glow) + '))';
        glint.style.opacity = String(.82 * glow);
        glint.style.backgroundPosition = (80 - 62 * Math.min(1,t / .38)) + '% 40%';
      }
      if (t >= 1) resolve(); else requestAnimationFrame(frame);
    }
    frame();
  });
}
