import { build } from "esbuild";
import { cp, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url);
const output = new URL("../www/", import.meta.url);
await mkdir(output, { recursive: true });
for (const name of [
  "index.html",
  "styles.css",
  "streak.css",
  "v5.css",
  "v6.css",
  "v7.css",
  "model.js",
  "streak.js",
  "library.js",
  "sw.js",
  "manifest.webmanifest",
  "assets",
]) {
  await cp(new URL(name, root), new URL(name, output), { recursive: true });
}
await build({
  entryPoints: [fileURLToPath(new URL("app.js", root))],
  outfile: fileURLToPath(new URL("app.js", output)),
  bundle: true,
  format: "esm",
  target: "chrome110",
  minify: true,
  legalComments: "eof",
});
console.log("Evento X empaquetado con todos sus recursos locales.");
