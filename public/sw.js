const STATIC_CACHE = "roomly-static-v1";
const PAGE_CACHE = "roomly-pages-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  const keep = [STATIC_CACHE, PAGE_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => !keep.includes(name)).map((name) => caches.delete(name)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(event));
  } else if (request.mode === "navigate") {
    event.respondWith(networkFirst(event));
  }
});

// Build files have hashed names, so a cached copy never goes stale
async function cacheFirst(event) {
  const cached = await caches.match(event.request);
  if (cached) return cached;

  const response = await fetch(event.request);
  if (response.ok) event.waitUntil(save(STATIC_CACHE, event.request, response.clone(), 150));
  return response;
}

// Pages show live money data, so the cached copy is only for offline use
async function networkFirst(event) {
  try {
    const response = await fetch(event.request);
    if (response.ok) event.waitUntil(save(PAGE_CACHE, event.request, response.clone(), 30));
    return response;
  } catch (error) {
    const cached = (await caches.match(event.request)) ?? (await caches.match("/"));
    if (cached) return cached;
    throw error;
  }
}

async function save(cacheName, request, response, limit) {
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  const keys = await cache.keys();
  // Keys keep insert order, so the first ones are the oldest
  await Promise.all(keys.slice(0, -limit).map((key) => cache.delete(key)));
}
