// ===========================================================
// ACTUALIZACIONES DE LA APP — mobile/js/updater.js
// ===========================================================
// Al abrir la app (con internet) revisa si hay novedades:
//  1) Web nueva  → se descarga y se aplica desde la app, sin instalar nada.
//  2) APK nuevo  → se ofrece descargarlo; Android pide confirmar la instalación.
// Sin conexión, o si GitHub no responde, no pasa nada: sigue la versión actual.

(function () {
  "use strict";

  var M = window.CineMobile;
  if (!M || !M.isNative) return;

  var cap = window.Capacitor;
  var BUILD = window.CineBuild || {};
  var REPO = BUILD.repo || "cornetagang/cinecorneta";
  var API = "https://api.github.com/repos/" + REPO;

  function plugin(name) {
    try {
      if (cap.Plugins && cap.Plugins[name]) return cap.Plugins[name];
      if (typeof cap.registerPlugin === "function") return cap.registerPlugin(name);
    } catch (e) {}
    return null;
  }

  var Updater = plugin("CapacitorUpdater");
  var AppPlugin = plugin("App");

  // Avisa al plugin de que esta versión de la web arrancó bien.
  // Si no se llama en cada arranque, el plugin vuelve a la versión anterior.
  try {
    if (Updater && Updater.notifyAppReady) Updater.notifyAppReady();
  } catch (e) {}

  // ---------- Aviso con botones ----------
  var box = null;
  function ui() {
    if (box) return box;
    var el = document.createElement("div");
    el.style.cssText =
      "position:fixed;left:12px;right:12px;bottom:calc(16px + env(safe-area-inset-bottom,0px));" +
      "z-index:2147483646;background:#161616;color:#fff;border:1px solid #333;border-radius:14px;" +
      "padding:14px 16px;font:500 14px/1.35 sans-serif;box-shadow:0 8px 28px rgba(0,0,0,.6);" +
      "display:flex;flex-direction:column;gap:10px";
    var text = document.createElement("div");
    var row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px;justify-content:flex-end";
    el.appendChild(text);
    el.appendChild(row);
    document.body.appendChild(el);
    box = {
      el: el,
      show: function (msg, buttons) {
        text.textContent = msg;
        row.innerHTML = "";
        (buttons || []).forEach(function (b) {
          var btn = document.createElement("button");
          btn.textContent = b.label;
          btn.style.cssText =
            "border:0;border-radius:10px;padding:8px 14px;font:600 14px sans-serif;cursor:pointer;" +
            (b.primary ? "background:#e50914;color:#fff" : "background:#2a2a2a;color:#ddd");
          btn.onclick = b.onClick;
          row.appendChild(btn);
        });
        el.style.display = "flex";
      },
      hide: function () {
        el.style.display = "none";
      },
    };
    return box;
  }

  function ask(msg, okLabel, onOk) {
    var b = ui();
    b.show(msg, [
      { label: "Luego", onClick: function () { b.hide(); } },
      { label: okLabel, primary: true, onClick: onOk },
    ]);
  }

  // ---------- Red ----------
  function getJSON(url, ms) {
    var ctrl = typeof AbortController === "function" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms || 8000) : null;
    return fetch(url, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      signal: ctrl ? ctrl.signal : undefined,
    }).then(
      function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      },
      function (e) {
        clearTimeout(timer);
        throw e;
      }
    );
  }

  // ---------- 1) Web ----------
  function checkWeb(nativeBuild) {
    return getJSON(API + "/releases/tags/web-latest").then(function (rel) {
      var meta;
      try { meta = JSON.parse(rel.body); } catch (e) { return false; }
      if (!meta || !meta.web || meta.web === BUILD.web) return false; // ya está al día

      var asset = (rel.assets || []).filter(function (a) { return a.name === "bundle.zip"; })[0];
      if (!asset || !Updater) return false;

      // La web nueva necesita un APK más nuevo que el instalado → que lo trate checkApk
      if ((meta.minApk || 0) > nativeBuild) return false;

      ask("Hay una actualización de Cine Corneta.", "Actualizar", function () {
        var b = ui();
        b.show("Descargando actualización…", []);
        Updater.download({ url: asset.browser_download_url, version: meta.web })
          .then(function (bundle) {
            b.show("Aplicando…", []);
            return Updater.set({ id: bundle.id }); // recarga la app con la versión nueva
          })
          .catch(function (err) {
            // Se muestra el motivo real para poder diagnosticar
            var why = (err && (err.message || err.errorMessage || err.code)) || String(err || "desconocido");
            b.show("No se pudo actualizar (" + why + "). Se intentará de nuevo al abrir la app.", [
              { label: "Cerrar", onClick: function () { b.hide(); } },
            ]);
          });
      });
      return true;
    });
  }

  // ---------- 2) APK ----------
  function checkApk(nativeBuild) {
    return getJSON(API + "/releases/latest").then(function (rel) {
      var m = /versionCode:\s*(\d+)/.exec(rel.body || "");
      if (!m) return;
      if (!(parseInt(m[1], 10) > nativeBuild)) return; // ya tienes el último
      var apk = (rel.assets || []).filter(function (a) { return /\.apk$/i.test(a.name); })[0];
      if (!apk) return;
      ask(
        "Hay una nueva versión de la app (" + (rel.name || rel.tag_name) + ").",
        "Descargar",
        function () {
          window.open(apk.browser_download_url, "_blank"); // se descarga; luego tocar "Instalar"
          ui().hide();
        }
      );
    });
  }

  // ---------- Arranque ----------
  function getNativeBuild() {
    if (AppPlugin && AppPlugin.getInfo) {
      return AppPlugin.getInfo().then(
        function (i) { return parseInt(i && i.build, 10) || 0; },
        function () { return 0; }
      );
    }
    return Promise.resolve(0);
  }

  function run() {
    if (navigator.onLine === false) return;
    getNativeBuild()
      .then(function (nb) {
        return checkWeb(nb).then(function (handled) {
          if (!handled) return checkApk(nb);
        });
      })
      .catch(function () { /* sin conexión o GitHub no responde: seguir como está */ });
  }

  // Esperar a que la app termine de arrancar para no competir con la carga
  function start() { setTimeout(run, 4000); }
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start);

  M.checkForUpdates = run;
})();
