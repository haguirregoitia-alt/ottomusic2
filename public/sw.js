
const CACHE_NAME = "ottomusic-app-v3";

const STATIC_ASSETS = [
  "/manifest.json",
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(STATIC_ASSETS);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();

      await Promise.all(
        cacheNames
          .filter(
            (name) =>
              name.startsWith("ottomusic-app-") &&
              name !== CACHE_NAME
          )
          .map((name) => caches.delete(name))
      );

      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET") return;
  if (url.origin !== self.location.origin) return;

  // No almacenar API ni autenticación.
  if (url.pathname.startsWith("/api/")) return;

  // Página principal: guardar la última versión recibida
  // y recuperarla si no hay conexión.
  if (request.mode === "navigate") {
    if (url.pathname !== "/") return;

    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);

          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put("/", response.clone());
          }

          return response;
                } catch {
          const cache = await caches.open(CACHE_NAME);

          const cached = await cache.match(
            new URL("/", self.location.origin).href,
            { ignoreSearch: true }
          );

          if (cached) return cached;

          return new Response(
            "OttoMusic todavía no se ha abierto con conexión. Abre la aplicación una vez con Internet para prepararla.",
            {
              status: 503,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
              },
            }
          );
        }
      })()
    );

    return;
  }

  // Guardar los archivos JavaScript y CSS de Next.js.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(request);

        if (cached) return cached;

        const response = await fetch(request);

        if (response.ok) {
          await cache.put(request, response.clone());
        }

        return response;
      })()
    );

    return;
  }

  // Otros recursos: utilizar la caché si están disponibles.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);

      if (cached) return cached;

      return fetch(request);
    })()
  );
});
