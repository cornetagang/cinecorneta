# App móvil (Android) — Cine Corneta

Todo lo de la app vive en esta carpeta. La web de la raíz del repo no se toca.

- `package.json`, `capacitor.config.json`: configuración de Capacitor.
- `scripts/build-www.mjs`: copia la web a `mobile/www` e inyecta `js/mobile.js`.
- `js/mobile.js`: funciones solo-app (botón atrás, barra de estado, conexión...).
- `icons/`: imágenes del ícono (pendiente).
- `android/` y `www/` se generan solos en GitHub Actions; no se suben al repo.

Compilar: pestaña **Actions → Compilar APK Android → Run workflow**.
