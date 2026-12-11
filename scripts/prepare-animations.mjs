#!/usr/bin/env node
// Prepares a generated video (e.g. from Gemini) to live inside the APK:
//   node scripts/prepare-animations.mjs <momento> <archivo> [--keep-start S] [--keep-end S]
// momento: intro | llegada-fuego-blanco | llegada-fuego-neon | llegada-fuego-intenso | llegada-fuego-glitch |
//          entrenamiento-guardado | hito-60
// It reports duration, size, frame rate, audio and background; trims empty (black or frozen) seconds at the
// start and the end; removes the audio; re-encodes to H.264 (1080 px wide, CRF 19, +faststart); writes a still
// frame for «Reducir movimiento» and records everything in assets/animaciones/manifest.json.
// Requires ffmpeg and ffprobe. Nothing here decides the identity: look at the contact sheet it writes
// (docs/animaciones-revision/<momento>.jpg) before accepting a video.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const MOMENTS = {
  intro: { max: 3.2 },
  "llegada-fuego-blanco": { max: 4.5 },
  "llegada-fuego-neon": { max: 4.5 },
  "llegada-fuego-intenso": { max: 4.5 },
  "llegada-fuego-glitch": { max: 4.5 },
  "entrenamiento-guardado": { max: 6 },
  "hito-60": { max: 6 },
};
const [moment, input, ...rest] = process.argv.slice(2);
if (!MOMENTS[moment] || !input || !existsSync(input)) {
  console.error(`Uso: node scripts/prepare-animations.mjs <${Object.keys(MOMENTS).join("|")}> <archivo>`);
  process.exit(2);
}
const option = (name) => {
  const i = rest.indexOf(name);
  return i >= 0 ? Number(rest[i + 1]) : null;
};
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = `${root}assets/animaciones/`;
mkdirSync(`${root}docs/animaciones-revision`, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
const runErr = (args) => {
  try {
    execFileSync("ffmpeg", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 << 20 });
    return "";
  } catch (error) {
    return String(error.stderr ?? "");
  }
};
// ffmpeg prints filter reports (blackdetect, freezedetect) on stderr.
const stderrOf = (args) => spawnSync("ffmpeg", ["-hide_banner", ...args, "-f", "null", "-"], { encoding: "utf8", maxBuffer: 64 << 20 }).stderr ?? "";

const probe = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", input]));
const video = probe.streams.find((s) => s.codec_type === "video");
const audio = probe.streams.some((s) => s.codec_type === "audio");
const duration = Number(probe.format.duration);
const [num, den] = String(video.avg_frame_rate || "0/1").split("/").map(Number);
const info = { original: input.split("/").at(-1), durationOriginal: +duration.toFixed(2), width: video.width, height: video.height, fps: den ? +(num / den).toFixed(2) : null, codec: video.codec_name, audio };

// Empty stretches: black frames, or the image frozen, touching the start or the end.
const black = [...stderrOf(["-i", input, "-vf", "blackdetect=d=0.15:pix_th=0.08:pic_th=0.97", "-an"]).matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => [+m[1], +m[2]]);
const frozen = [...stderrOf(["-i", input, "-vf", "freezedetect=n=0.003:d=0.4", "-an"]).matchAll(/freeze_start: ([\d.]+)[\s\S]*?(?:freeze_end: ([\d.]+)|$)/g)].map((m) => [+m[1], m[2] ? +m[2] : duration]);
const empty = [...black, ...frozen];
let start = option("--keep-start") ?? Math.max(0, ...empty.filter(([a]) => a < 0.05).map(([, b]) => b));
let end = option("--keep-end") ?? Math.min(duration, ...empty.filter(([, b]) => b > duration - 0.1).map(([a]) => a));
if (end - start < 0.8) {
  start = 0;
  end = duration;
}
end = Math.min(end, start + MOMENTS[moment].max);

// Background: the four corners of the middle frame. Near-black corners blend with the app's dark backdrop.
const mid = (start + end) / 2;
const corners = run("ffmpeg", ["-v", "error", "-ss", String(mid), "-i", input, "-frames:v", "1", "-vf", "scale=64:64,format=gray", "-f", "rawvideo", "-"]);
const pixels = Buffer.from(corners, "latin1");
const at = (x, y) => pixels[y * 64 + x] ?? 0;
const corner = [at(1, 1), at(62, 1), at(1, 62), at(62, 62)];
const luma = corner.reduce((a, b) => a + b, 0) / corner.length;
const background = luma < 14 ? "black" : luma > 235 ? "white" : "color";

// Phones show these at ~1000 px wide (Pixel 9 Pro, 3x): 1080 px wide with lanczos and a light sharpen looks
// cleaner than letting the WebView stretch a 720 px video. CRF 19 with aq-mode 3 keeps the dark gradients
// (seen through the screen blend) free of blocks.
const QUALITY_VF = "scale=1080:-2:flags=lanczos,unsharp=5:5:0.45:5:5:0,format=yuv420p";
const out = `${moment}.mp4`;
const poster = `${moment}.webp`;
runErr(["-y", "-v", "error", "-ss", String(start), "-to", String(end), "-i", input, "-an", "-vf", QUALITY_VF, "-c:v", "libx264", "-preset", "slower", "-crf", "19", "-x264-params", "aq-mode=3:aq-strength=0.9", "-profile:v", "high", "-movflags", "+faststart", `${dir}${out}`]);
// The still for «Reducir movimiento»: the frame at two thirds of the useful part, with the emblem formed.
runErr(["-y", "-v", "error", "-ss", String(start + (end - start) * 0.66), "-i", input, "-frames:v", "1", "-vf", QUALITY_VF.replace(",format=yuv420p", ""), "-quality", "92", `${dir}${poster}`]);
// Contact sheet for the human check (emblem whole, no Roman numerals, no white/black halves).
runErr(["-y", "-v", "error", "-ss", String(start), "-to", String(end), "-i", input, "-vf", `fps=${Math.max(1, 8 / (end - start)).toFixed(3)},scale=240:-2,tile=4x2`, "-frames:v", "1", `${root}docs/animaciones-revision/${moment}.jpg`]);
const final = JSON.parse(run("ffprobe", ["-v", "error", "-show_format", "-show_streams", "-of", "json", `${dir}${out}`]));
const manifestFile = `${dir}manifest.json`;
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : { videos: {} };
manifest.videos[out] = {
  moment,
  ...info,
  trimmed: [+start.toFixed(2), +end.toFixed(2)],
  durationFinal: +Number(final.format.duration).toFixed(2),
  bytes: Number(final.format.size),
  width: final.streams[0].width,
  height: final.streams[0].height,
  background,
  poster,
};
manifest.videos[out].duration = manifest.videos[out].durationFinal; // what the app reads
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(JSON.stringify({ [out]: manifest.videos[out], vacios: empty }, null, 2));
