// ===========================================================
// FUNCIONES DE LA APP MÓVIL — mobile/js/mobile.js
// ===========================================================
// Solo se carga dentro del APK (el script de build lo inyecta en la copia
// del index.html). En la web de GitHub Pages este archivo no existe.
// Fuera de la app, además, no hace nada.
//
// Expone window.CineMobile para que el resto del código pueda preguntar
// "¿estoy en la app?" (CineMobile.isNative) y, más adelante, usar las
// descargas sin conexión.

(function () {
  "use strict";

  var cap = window.Capacitor;
  var isNative = !!(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
  if (!isNative) return;

  var Mobile = (window.CineMobile = {
    isNative: true,
    platform: typeof cap.getPlatform === "function" ? cap.getPlatform() : "android",
    online: navigator.onLine !== false,
  });

  // Acceso a un plugin de Capacitor sin bundler
  function plugin(name) {
    try {
      if (cap.Plugins && cap.Plugins[name]) return cap.Plugins[name];
      if (typeof cap.registerPlugin === "function") return cap.registerPlugin(name);
    } catch (e) {}
    return null;
  }

  // ---------- Marca de "estoy en la app" (para CSS) ----------
  document.documentElement.classList.add("is-app", "is-app-" + Mobile.platform);

  // ---------- Ajustes visuales solo para la app ----------
  var appStyle = document.createElement("style");
  appStyle.textContent =
    // Tarjetas de Novedades: en móvil la web oculta el botón; en la app se muestra
    ".is-app .nh-cta{display:inline-flex}";
  (document.head || document.documentElement).appendChild(appStyle);

  // ---------- Avisos pequeños (toast) ----------
  var toastEl = null;
  var toastTimer = null;
  function toast(text, ms) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.style.cssText =
        "position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));" +
        "transform:translateX(-50%);z-index:2147483647;background:rgba(20,20,20,.95);" +
        "color:#fff;padding:10px 16px;border-radius:999px;font:500 14px/1.2 sans-serif;" +
        "box-shadow:0 4px 16px rgba(0,0,0,.5);max-width:90vw;text-align:center;" +
        "pointer-events:none;transition:opacity .2s;opacity:0";
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.style.opacity = "0";
    }, ms || 2000);
  }
  Mobile.toast = toast;

  // ---------- Botón "atrás" de Android ----------
  var App = plugin("App");
  var lastBack = 0;
  if (App && typeof App.addListener === "function") {
    App.addListener("backButton", function (ev) {
      // 1) Hay un modal abierto (detalle, reproductor...): cerrarlo.
      //    ModalManager ya escucha la tecla Escape.
      if (document.body && document.body.classList.contains("modal-open")) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        return;
      }
      // 2) Pantalla completa del reproductor: salir de ella.
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen();
        return;
      }
      // 3) Hay historial de navegación: volver.
      if (ev && ev.canGoBack) {
        window.history.back();
        return;
      }
      // 4) Raíz de la app: pedir doble pulsación para salir.
      var now = Date.now();
      if (now - lastBack < 2000) {
        App.exitApp();
      } else {
        lastBack = now;
        toast("Presiona atrás otra vez para salir");
      }
    });
  }

  // ---------- Barra de estado ----------
  var StatusBar = plugin("StatusBar");
  if (StatusBar) {
    try {
      if (StatusBar.setStyle) StatusBar.setStyle({ style: "DARK" });
      if (StatusBar.setBackgroundColor) StatusBar.setBackgroundColor({ color: "#000000" });
    } catch (e) {}
  }

  // ---------- Login con Google (selector de cuentas nativo) ----------
  // ID de cliente WEB de Firebase: Authentication → Método de acceso → Google →
  // "Configuración del SDK web" → ID de cliente web. Es un dato público, no un secreto.
  var GOOGLE_WEB_CLIENT_ID = "404306744690-hhuuhcpcvaolcekk7apc1p1ckfp5r6vk.apps.googleusercontent.com";
  var SocialLogin = plugin("SocialLogin");
  var socialReady = false;

  // Devuelve (en una promesa) el idToken de Google. google-auth.js lo cambia por
  // una credencial de Firebase.
  Mobile.googleSignIn = function () {
    if (!SocialLogin) {
      return Promise.reject(new Error("Esta versión de la app no trae el login de Google. Instala la última."));
    }
    if (/^PON_AQUI/.test(GOOGLE_WEB_CLIENT_ID)) {
      return Promise.reject(new Error("Falta poner el ID de cliente web de Google en mobile.js."));
    }
    var ready = socialReady
      ? Promise.resolve()
      : SocialLogin.initialize({ google: { webClientId: GOOGLE_WEB_CLIENT_ID } }).then(function () {
          socialReady = true;
        });
    return ready
      .then(function () {
        return SocialLogin.login({ provider: "google", options: { scopes: ["email", "profile"] } });
      })
      .then(function (res) {
        var token = res && res.result && res.result.idToken;
        if (!token) throw new Error("Google no devolvió el token de acceso.");
        return token;
      });
  };

  // ---------- Conexión ----------
  function setOnline(on) {
    Mobile.online = on;
    document.documentElement.classList.toggle("is-offline", !on);
    toast(on ? "Conexión restablecida" : "Sin conexión", on ? 1800 : 3000);
    try {
      window.dispatchEvent(new CustomEvent("cine:connection", { detail: { online: on } }));
    } catch (e) {}
  }
  window.addEventListener("online", function () { setOnline(true); });
  window.addEventListener("offline", function () { setOnline(false); });
  if (!Mobile.online) document.documentElement.classList.add("is-offline");

  // ---------- Pendiente (siguientes pasos) ----------
  // - Girar a horizontal y pantalla encendida en el reproductor
  // - Login con Google nativo
  // - Descargas sin conexión (guardar y reproducir archivos locales)
  // - Ícono de la app por temporada
})();
