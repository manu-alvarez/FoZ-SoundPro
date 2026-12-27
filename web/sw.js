/**
 * FoZ SoundPro — Service Worker para Soporte Offline PWA
 * =======================================================
 * Almacena en caché los recursos estáticos para permitir la ejecución
 * de la estación de producción musical sin conexión a Internet.
 */

const CACHE_NAME = "foz-soundpro-v1.8.1-personal";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./css/style.css?v=1.7.1",
  "./css/workspace.css?v=1.8.0",
  "./js/workspace.js?v=1.8.0",
  "./js/local-studio.js?v=1.8.0-public",
  "./js/constants.js?v=1.8.1-personal",
  "./js/studio-mix.js?v=1.7.1",
  "./js/studio-mix-ui.js?v=1.7.1",
  "./js/studio-store.js?v=1.7.1",
  "./js/studio-dj.js?v=1.7.1",
  "./js/studio-live.js?v=1.7.1-midi-edge",
  "./workers/mixtape-capture.js?v=1.7.1",
  "./js/studio-synth.js?v=1.7.1",
  "./workers/track-analysis.js",
  "./workers/deck-stretch.js",
  "./js/audio-engine.js?v=1.7.1",
  "./js/midi-engine.js",
  "./js/breaks.js",
  "./js/project-manager.js?v=1.7.1",
  "./js/sequencer.js?v=1.7.1",
  "./js/sampler.js?v=1.5.1",
  "./sounds/kits.json?v=1.5.1",
  "./sounds/sample-bank.json?v=1.5.1",
  "./js/trackpad.js",
  "./js/pads.js?v=1.7.1",
  "./js/base-library.js?v=1.7.1",
  "./js/rec-studio.js?v=1.7.1",
  "./js/ai-assistant.js?v=1.8.1-personal",
  "./js/clip-looper.js?v=1.7.1",
  "./js/sound-library.js?v=1.7.1",
  "./js/app.js?v=1.8.1-personal",
  "./manifest.json",
  "./icons/logo.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon-180.png",
];

// Instalación: Precargar recursos esenciales
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await cache.addAll(ASSETS_TO_CACHE);
      // Make the factory library usable even if no kit was opened before going offline.
      try {
        const [kits,bank]=await Promise.all([
          cache.match("./sounds/kits.json?v=1.5.1").then(r=>r.json()),
          cache.match("./sounds/sample-bank.json?v=1.5.1").then(r=>r.json())
        ]);
        const media=[...new Set([...Object.values(kits).flatMap(k=>Object.values(k.voices)),...bank.map(t=>t.file)])];
        for(let i=0;i<media.length;i+=8)
          await Promise.allSettled(media.slice(i,i+8).filter(f=>/^[a-z0-9_/-]+\.(wav|mp3)$/i.test(f)).map(f=>cache.add("./sounds/"+f)));
      } catch { /* The core and local files work even when storage is constrained. */ }
    }).then(() => self.skipWaiting())
  );
});

// Activación: Limpiar cachés antiguas si las hubiera
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key.startsWith("foz-soundpro-") && key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Navegación: red primero. Recursos versionados: caché primero.
self.addEventListener("fetch", (event) => {
  // Never cache AI/API calls, authenticated third-party requests or non-GET traffic.
  const url = new URL(event.request.url);
  if (url.pathname.includes("/api/") || event.request.method!=="GET" || url.origin!==self.location.origin || !url.href.startsWith(self.registration.scope)) {
    return;
  }

  if (event.request.mode === "navigate" && url.origin === self.location.origin) {
    event.respondWith(fetch(event.request).catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match("./index.html")) || Response.error();
    }));
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(event.request).then((networkResponse) => {
        // Cachear recursos válidos
        if (
          !networkResponse ||
          networkResponse.status !== 200 ||
          networkResponse.type !== "basic"
        ) {
          return networkResponse;
        }

        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, responseToCache);
        });

        return networkResponse;
      });
    }).catch(() => {
      // Fallback a index.html para navegación si falla la red
      if (event.request.mode === "navigate") {
        return caches.match("./index.html");
      }
    })
  );
});
