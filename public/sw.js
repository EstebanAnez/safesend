/*
 * Saves the stage demo's pages on ONE device, for a room with bad Wi-Fi (D45).
 * Registered only by the button on /business/present, so a visitor's phone never gets it.
 *
 * - Pages: the network first, then the saved copy if it doesn't answer in time.
 * - Never saved: anything under /api, and any page not listed here (vendor links hold tokens).
 *   So decisions from the server and the audit log are never shown from a stale copy.
 */
const CACHE = 'safesend-stage-v1';
const PAGES = [
  '/',
  '/business',
  '/business/payouts',
  '/business/audit',
  '/business/present',
  '/demo',
  '/demo/dust-poisoning',
];
const WAIT_MS = 2500;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (event.data !== 'save' || !port) return;
  event.waitUntil(
    save().then(
      (files) => port.postMessage({ ok: true, files }),
      (error) => port.postMessage({ ok: false, message: String(error) }),
    ),
  );
});

async function download(url) {
  const response = await fetch(url, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return response;
}

/** Every page, and every script, style, font and image it names. All or nothing. */
async function save() {
  const found = new Map();
  const assets = new Set();
  for (const page of PAGES) {
    const response = await download(page);
    found.set(page, response.clone());
    const html = await response.text();
    for (const [url] of html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+\.(?:js|css|woff2)/g))
      assets.add(url);
    // Code named only in Next's inline page data has no /_next prefix.
    for (const [, url] of html.matchAll(/["\\](static\/chunks\/[^"'\\\s]+\.js)/g))
      assets.add(`/_next/${url}`);
    for (const [url] of html.matchAll(/\/brand\/[\w.-]+/g)) assets.add(url);
  }
  for (const url of [...assets].filter((a) => a.includes('.css'))) {
    const css = await (await download(url)).text();
    for (const [, target] of css.matchAll(/url\(["']?([^"')]+)["']?\)/g)) {
      const full = new URL(target, new URL(url, self.location.origin));
      if (full.origin === self.location.origin) assets.add(full.pathname);
    }
  }
  await Promise.all([...assets].map(async (url) => found.set(url, await download(url))));

  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  await Promise.all([...found].map(([url, response]) => cache.put(url, response)));
  return found.size;
}

const saved = async (path) => (await caches.open(CACHE)).match(path);

function fetchInTime(request) {
  return fetch(request, { signal: AbortSignal.timeout(WAIT_MS) });
}

async function page(request, path) {
  const copy = await saved(path);
  if (!copy) return fetch(request);
  try {
    const response = await fetchInTime(request);
    return response.status >= 500 ? copy : response;
  } catch {
    return copy;
  }
}

/** File names carry a content hash, so a saved copy is never out of date. */
async function asset(request, path) {
  const copy = await saved(path);
  if (copy) return copy;
  const response = await fetch(request);
  if (response.ok && (await caches.has(CACHE))) {
    await (await caches.open(CACHE)).put(path, response.clone());
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(asset(request, url.pathname));
  } else if (url.pathname.startsWith('/brand/')) {
    event.respondWith(
      fetch(request).catch(async () => (await saved(url.pathname)) ?? Response.error()),
    );
  } else if (!PAGES.includes(url.pathname)) {
    return;
  } else if (request.mode === 'navigate') {
    event.respondWith(page(request, url.pathname));
  } else if (url.searchParams.has('_rsc')) {
    // In-app link: give up in time, and Next loads the whole page instead, which is saved.
    event.respondWith(fetchInTime(request).catch(() => Response.error()));
  }
});
