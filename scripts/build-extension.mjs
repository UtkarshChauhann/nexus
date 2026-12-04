import { build } from "esbuild";
import { mkdir, copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const out = new URL("../extension/dist/", import.meta.url);
await mkdir(new URL("popup/", out), { recursive: true });
await copyFile(new URL("../extension/manifest.json", import.meta.url), new URL("manifest.json", out));
for (const name of ["popup.html", "popup.css"]) await copyFile(new URL(`../extension/popup/${name}`, import.meta.url), new URL(`popup/${name}`, out));
await build({ absWorkingDir: root, entryPoints: { "background/service-worker": "extension/background/service-worker.ts", "popup/popup": "extension/popup/popup.ts" },
  outdir: fileURLToPath(out), bundle: true, format: "esm", platform: "browser", target: "chrome120", minify: true, logLevel: "warning" });
console.log("Focus Shield built: extension/dist (load this folder unpacked).");
