// Arma mobile/www = la web de la raíz del repo + los extras de la app.
// La web original NO se modifica: los scripts de la app se inyectan solo en la copia.
import { cpSync, rmSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT = resolve(MOBILE, "..");
const OUT = join(MOBILE, "www");

// Lo que se copia desde la raíz del repo (la web)
const ITEMS = ["index.html", "script.js", "sw.js", "assets", "core", "css", "extras", "features", "utils"];

// Identificador de esta versión de la web (el commit en GitHub Actions, "dev" en local)
const WEB_BUILD = (process.env.WEB_BUILD || "dev").slice(0, 7);
const REPO = process.env.GITHUB_REPOSITORY || "cornetagang/cinecorneta";

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

for (const item of ITEMS) {
  const src = join(ROOT, item);
  if (!existsSync(src)) {
    console.warn(`[build-www] aviso: no existe "${item}", se omite`);
    continue;
  }
  cpSync(src, join(OUT, item), { recursive: true });
}

// Archivos propios de la app (mobile/js → www/mobile)
cpSync(join(MOBILE, "js"), join(OUT, "mobile"), { recursive: true });
writeFileSync(
  join(OUT, "mobile", "build-info.js"),
  `window.CineBuild = ${JSON.stringify({ web: WEB_BUILD, repo: REPO })};\n`
);

// Inyecta los scripts de la app en la copia del index.html
const indexPath = join(OUT, "index.html");
if (!existsSync(indexPath)) {
  console.error("[build-www] ERROR: falta index.html en la raíz del repo");
  process.exit(1);
}
let html = readFileSync(indexPath, "utf8");
if (!html.includes("</head>")) {
  console.error("[build-www] ERROR: no encontré </head> en index.html");
  process.exit(1);
}
const tags = ["build-info.js", "mobile.js", "updater.js"]
  .map((f) => `    <script src="mobile/${f}"></script>`)
  .join("\n");
html = html.replace("</head>", `${tags}\n  </head>`);
writeFileSync(indexPath, html);

console.log("[build-www] listo →", OUT, `(versión web ${WEB_BUILD})`);
