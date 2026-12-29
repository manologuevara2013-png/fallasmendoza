/*
  Fallas Mendoza — Service Worker
  Paso 2 de PWA: cacheo básico para carga rápida y uso sin señal.

  Estrategia:
  - Archivos de la app (HTML, manifest, iconos): se guardan en caché.
    Al pedirlos, primero intenta la red; si la red falla, usa la caché.
  - Supabase, Google Maps y Georef: NO se cachean. Son datos vivos
    que deben pedirse siempre a la red.

  Si en el futuro cambiamos la app y queremos forzar que todos los
  vecinos bajen la versión nueva, aumentamos el número de versión
  (fallas-v1 → fallas-v2) y el navegador borra la caché vieja.
*/

var CACHE_VERSION = "fallas-v1";

var ARCHIVOS_BASICOS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// 1) INSTALACIÓN: guarda los archivos básicos en caché
self.addEventListener("install", function(evento) {
  console.log("[SW] Instalando versión:", CACHE_VERSION);
  evento.waitUntil(
    caches.open(CACHE_VERSION).then(function(cache) {
      return cache.addAll(ARCHIVOS_BASICOS);
    })
  );
  // Que el SW nuevo tome control sin esperar a que se cierre la pestaña
  self.skipWaiting();
});

// 2) ACTIVACIÓN: borra cachés de versiones viejas
self.addEventListener("activate", function(evento) {
  console.log("[SW] Activando y limpiando cachés viejas...");
  evento.waitUntil(
    caches.keys().then(function(nombres) {
      return Promise.all(
        nombres.map(function(nombre) {
          if (nombre !== CACHE_VERSION) {
            console.log("[SW] Borrando caché vieja:", nombre);
            return caches.delete(nombre);
          }
        })
      );
    })
  );
  self.clients.claim();
});

// 3) FETCH: intercepta cada pedido que hace la app
self.addEventListener("fetch", function(evento) {
  // Solo manejamos lecturas (GET). Los envíos a Supabase son POST/PATCH
  // y pasan directo por la red.
  if (evento.request.method !== "GET") {
    return;
  }

  var url = evento.request.url;

  // Dejar pasar directo (sin cachear) los servicios externos vivos:
  // Supabase, Google Maps, Georef del gobierno.
  if (
    url.indexOf("supabase.co") !== -1 ||
    url.indexOf("google.com/maps") !== -1 ||
    url.indexOf("maps.google.com") !== -1 ||
    url.indexOf("datos.gob.ar") !== -1 ||
    url.indexOf("cdn.jsdelivr.net") !== -1
  ) {
    return;
  }

  // Para el resto: red primero, caché como respaldo si no hay señal
  evento.respondWith(
    fetch(evento.request)
      .then(function(respuesta) {
        // Si la red funcionó, guardamos una copia actualizada en caché
        if (respuesta && respuesta.ok) {
          var copia = respuesta.clone();
          caches.open(CACHE_VERSION).then(function(cache) {
            cache.put(evento.request, copia);
          });
        }
        return respuesta;
      })
      .catch(function() {
        // Red caída: devolvemos lo que tengamos en caché
        return caches.match(evento.request);
      })
  );
});
