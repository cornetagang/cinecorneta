// Copia SOLO los archivos de la web a ./www (lo que Capacitor empaqueta en la app).
// Así no se cuelan .github, node_modules, android/, etc.
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync } from "node:fs";

const OUT = "www";
const ITEMS = [
  "index.html",
  "script.js",
  "sw.js",
  "assets",
  "core",
  "css",
  "extras",
  "features",
  "utils",
];

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const item of ITEMS) {
  if (!existsSync(item)) {
    console.warn(`[build-www] aviso: no existe "${item}", se omite`);
    continue;
  }
  cpSync(item, `${OUT}/${item}`, { recursive: true });
}

if (!existsSync(`${OUT}/index.html`)) {
  console.error("[build-www] ERROR: falta index.html");
  process.exit(1);
}
console.log("[build-www] listo →", OUT, `(${readFileSync(`${OUT}/index.html`).length} bytes de index.html)`);
