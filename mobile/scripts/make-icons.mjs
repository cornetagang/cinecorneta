// Genera los íconos de Android (normal, redondo y adaptable) desde una imagen.
// Fuente, en este orden:
//   1) mobile/icons/icon-normal.png  (si pones ahí tu PNG cuadrado de 1024x1024)
//   2) el ícono "normal" que ya usa la web en Cloudinary
// Se ejecuta en GitHub Actions después de crear el proyecto Android.
import sharp from "sharp";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const MOBILE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RES = join(MOBILE, "android", "app", "src", "main", "res");
const LOCAL = join(MOBILE, "icons", "icon-normal.png");
const URL_DEFAULT = "https://res.cloudinary.com/djhgmmdjx/image/upload/v1759209689/u71QEFc_bet4rv.png";
const FALLBACK_BG = { r: 11, g: 15, b: 12 }; // fondo oscuro si la imagen tiene transparencia

const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const FOREGROUND = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };
const SAFE = 0.62; // tamaño del dibujo dentro del ícono adaptable (Android recorta los bordes)

function warn(msg) {
  console.log(`::warning::[make-icons] ${msg}`);
}

async function loadSource() {
  if (existsSync(LOCAL)) {
    console.log("[make-icons] usando", LOCAL);
    return readFileSync(LOCAL);
  }
  const url = process.env.ICON_URL || URL_DEFAULT;
  console.log("[make-icons] descargando", url);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} al descargar el ícono`);
  return Buffer.from(await r.arrayBuffer());
}

async function cornerColor(buf) {
  const { data } = await sharp(buf)
    .ensureAlpha()
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const [r, g, b, a] = data;
  const opaque = a >= 250;
  return { color: opaque ? { r, g, b } : FALLBACK_BG, opaque };
}

const hex = ({ r, g, b }) =>
  "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

try {
  if (!existsSync(RES)) throw new Error("no existe el proyecto Android (corre antes `npx cap add android`)");

  const src = await loadSource();
  const meta = await sharp(src).metadata();
  console.log(`[make-icons] imagen ${meta.width}x${meta.height} (${meta.format})`);

  const { color: bg, opaque } = await cornerColor(src);
  // Imagen opaca (con su propio fondo): se usa tal cual, sin achicarla más.
  // Imagen con transparencia: se achica para que quepa en la zona segura.
  const scale = opaque ? 1 : SAFE;
  console.log("[make-icons] color de fondo:", hex(bg), opaque ? "(imagen con fondo propio)" : "(imagen transparente: fondo por defecto)");

  // Cuadrado completo (para el ícono clásico y el redondo)
  const square = await sharp(src)
    .resize(1024, 1024, { fit: "contain", background: { ...bg, alpha: 1 } })
    .flatten({ background: bg })
    .png()
    .toBuffer();

  // Dibujo centrado sobre transparente (primer plano del ícono adaptable)
  const inner = Math.round(1024 * scale);
  const logo = await sharp(src)
    .resize(inner, inner, { fit: "contain", background: opaque ? { ...bg, alpha: 1 } : { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const foreground = await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toBuffer();

  for (const [name, size] of Object.entries(DENSITIES)) {
    const dir = join(RES, `mipmap-${name}`);
    mkdirSync(dir, { recursive: true });
    const base = await sharp(square).resize(size, size).png().toBuffer();
    writeFileSync(join(dir, "ic_launcher.png"), base);
    const mask = Buffer.from(
      `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`
    );
    const round = await sharp(base).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
    writeFileSync(join(dir, "ic_launcher_round.png"), round);
    const fsize = FOREGROUND[name];
    writeFileSync(join(dir, "ic_launcher_foreground.png"), await sharp(foreground).resize(fsize, fsize).png().toBuffer());
  }

  writeFileSync(
    join(RES, "values", "ic_launcher_background.xml"),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${hex(bg)}</color>\n</resources>\n`
  );
  console.log("[make-icons] íconos generados");
} catch (e) {
  warn(`no se pudo generar el ícono (${e.message}). Se queda el ícono por defecto.`);
}
