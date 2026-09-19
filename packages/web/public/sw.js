/* HabitOS service worker.
 *
 * Strategy:
 *  - Navigations: network-first with a cached app-shell fallback, so a cold
 *    offline launch always boots the app instead of the browser error page.
 *  - Same-origin static assets (JS/CSS/fonts/icons): stale-while-revalidate,
 *    so the second visit is instant and offline-capable.
 *  - Everything else: passthrough.
 *
 * No app data goes through here — habits/tasks live in IndexedDB, which is
 * already offline by nature.
 */

const VERSION = "habitos-v1";
const SHELL_CACHE = `${VERSION}-shell`;
const ASSET_CACHE = `${VERSION}-assets`;

/** Bootstrapped so a fresh install works offline even before any navigation. */
const SHELL_URLS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/fonts/sora-latin.woff2",
  "/fonts/inter-tight-latin.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      // Individual failures must not abort the whole install.
      await Promise.allSettled(SHELL_URLS.map((url) => cache.add(new Request(url, { cache: "reload" }))));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)),
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.disable();
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function isAsset(url) {
  return (
    /\.(?:js|mjs|css|woff2?|ttf|otf|png|jpg|jpeg|svg|webp|ico|json|webmanifest)$/.test(url.pathname) ||
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/fonts/")
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache the API or the dev-server plumbing.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/@vite") || url.pathname.startsWith("/@id")) {
    return;
  }

  // Navigations → network first, fall back to the cached shell.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          const cache = await caches.open(SHELL_CACHE);
          cache.put("/", response.clone()).catch(() => {});
          return response;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          const cached = (await cache.match(request)) || (await cache.match("/"));
          if (cached) return cached;
          return new Response(
            "<!doctype html><meta charset=utf-8><title>HabitOS offline</title><body style=\"background:#14141B;color:#f4f4f6;font-family:system-ui;display:grid;place-items:center;height:100vh;margin:0\"><div style=\"text-align:center\"><h1>HabitOS is offline</h1><p>Open the app once while connected to finish installing.</p></div>",
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }
      })(),
    );
    return;
  }

  // Static assets → stale-while-revalidate.
  if (isAsset(url)) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE);
        const cached = await cache.match(request);

        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
            return response;
          })
          .catch(() => null);

        if (cached) {
          network.catch(() => {});
          return cached;
        }

        const response = await network;
        if (response) return response;
        return new Response("", { status: 504, statusText: "Offline" });
      })(),
    );
  }
});

/* --- Reminders -----------------------------------------------------------
 * The page schedules reminders and posts them here so the notification is
 * shown by the SW registration (required on Android/Chrome).
 */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clientList) {
        if ("focus" in client) {
          client.navigate?.(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
