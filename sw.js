// Decrypts the app files in the browser with the key that index.html stored.
const BUILD = 'b61ab1ca51509968';
const ROOT = self.registration.scope;
const APP = ROOT + 'app/';
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json',
  wasm: 'application/wasm', png: 'image/png', webp: 'image/webp', txt: 'text/plain; charset=utf-8',
  ttf: 'font/ttf', otf: 'font/otf',
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('readercrab-') && name !== 'readercrab-' + BUILD) await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const url = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== 'GET' || !url.startsWith(APP)) return;
  const name = decodeURIComponent(url.slice(APP.length)) || 'index.html';
  if (name === 'manifest.json' || name.startsWith('icons/')) return;
  event.respondWith(serve(name, event.request.mode === 'navigate'));
});

async function serve(name, page) {
  const back = () => page ? Response.redirect(ROOT) : new Response('', {status: 404});
  try {
    const key = await readKey();
    if (!key) return back();
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(BUILD + '/' + name));
    const address = ROOT + 'x/' + [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
    const cache = await caches.open('readercrab-' + BUILD);
    let locked = await cache.match(address);
    if (!locked) {
      locked = await fetch(address);
      if (!locked.ok) return back();
      await cache.put(address, locked.clone()).catch(() => {}); // A full cache only costs speed.
    }
    const bytes = new Uint8Array(await locked.arrayBuffer());
    const packed = await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.slice(0, 12)}, key, bytes.slice(12));
    const body = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    return new Response(body, {headers: {
      'content-type': TYPES[name.split('.').pop()] || 'application/octet-stream',
      'cache-control': 'no-store',
    }});
  } catch (error) {
    return back();
  }
}

let known;
async function readKey() {
  return known ??= await new Promise((done, fail) => {
    const open = indexedDB.open('readercrab-lock', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction('keys').objectStore('keys').get('key');
      get.onsuccess = () => { done(get.result); open.result.close(); };
      get.onerror = () => fail(get.error);
    };
  });
}
