// Ajustes al tema nativo de Android (se ejecuta en GitHub Actions después de `cap add android`):
//  · fondo de la ventana negro (antes quedaba gris en las franjas del notch)
//  · permitir que la ventana ocupe la zona del notch en horizontal (shortEdges)
//  · fijar androidx.browser en 1.8.0: el plugin de login con Google pide la 1.9.0, que exige
//    compileSdk 36 y Android Gradle Plugin 8.9.1, y Capacitor 7 usa compileSdk 35 y AGP 8.7.2
// Es idempotente: si ya está aplicado, no repite nada.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STYLES = join(MOBILE, "android", "app", "src", "main", "res", "values", "styles.xml");

function warn(msg) {
  console.log(`::warning::[patch-android] ${msg}`);
}

try {
  if (!existsSync(STYLES)) throw new Error("no existe styles.xml (corre antes `npx cap add android`)");
  let xml = readFileSync(STYLES, "utf8");

  const ITEMS = [
    ['android:windowBackground', "@android:color/black"],
    ['android:windowLayoutInDisplayCutoutMode', "shortEdges"],
  ];

  // Estilo que usa la app una vez cargada
  const m = xml.match(/(<style name="AppTheme\.NoActionBar"[^>]*>)([\s\S]*?)(<\/style>)/);
  if (!m) throw new Error('no encontré el estilo "AppTheme.NoActionBar"');

  let body = m[2];
  let changed = false;
  for (const [name, value] of ITEMS) {
    if (body.includes(`name="${name}"`)) continue;
    body = body.replace(/\s*$/, "") + `\n        <item name="${name}">${value}</item>\n    `;
    changed = true;
  }

  if (changed) {
    xml = xml.replace(m[0], m[1] + body + m[3]);
    writeFileSync(STYLES, xml);
    console.log("[patch-android] tema actualizado");
  } else {
    console.log("[patch-android] el tema ya estaba ajustado");
  }
} catch (e) {
  warn(`no se pudo ajustar el tema (${e.message}). La app compila igual.`);
}

// ── Versión de androidx.browser ──
const ROOT_GRADLE = join(MOBILE, "android", "build.gradle");
const MARK = "// cinecorneta: androidx.browser";
try {
  if (!existsSync(ROOT_GRADLE)) throw new Error("no existe android/build.gradle");
  let g = readFileSync(ROOT_GRADLE, "utf8");
  if (g.includes(MARK)) {
    console.log("[patch-android] androidx.browser ya estaba fijado");
  } else {
    g =
      g.replace(/\s*$/, "") +
      `

${MARK}
// El plugin de login con Google pide androidx.browser 1.9.0 (exige compileSdk 36 y AGP 8.9.1).
// Capacitor 7 usa compileSdk 35 y AGP 8.7.2, así que se fija la 1.8.0, que es compatible.
allprojects {
    configurations.configureEach {
        resolutionStrategy.force 'androidx.browser:browser:1.8.0'
    }
}
`;
    writeFileSync(ROOT_GRADLE, g);
    console.log("[patch-android] androidx.browser fijado en 1.8.0");
  }
} catch (e) {
  console.log(`::error::[patch-android] no se pudo fijar androidx.browser (${e.message}). El build probablemente falle.`);
  process.exitCode = 1;
}
