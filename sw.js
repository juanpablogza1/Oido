/* Oído sin conexión. Sube VERSION en cada publicación: el teléfono baja la nueva y se recarga sola.
   Las muestras del piano viven aparte para no volver a bajarlas con cada cambio. */
const VERSION = '1.0.0';
const APP = `oido-${VERSION}`;
const SOUND = 'oido-piano-1';

const FILES = [
  './', 'manifest.webmanifest', 'css/oido.css',
  'js/app.js', 'js/audio.js', 'js/engine.js', 'js/icons.js', 'js/keyboard.js', 'js/levels.js', 'js/music.js', 'js/sand.js', 'js/store.js',
  'fonts/anybody.woff2', 'fonts/sharp-text.woff2', 'fonts/sharp-display.woff2',
  'icons/apple-touch-icon.png', 'icons/favicon-64.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png',
];
const NOTES = Array.from({ length: 21 }, (_, i) => `audio/${36 + i * 3}.mp3`);

self.addEventListener('install', (e) => e.waitUntil((async () => {
  const app = await caches.open(APP), sound = await caches.open(SOUND);
  await app.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
  await Promise.all(NOTES.map(async (f) => { if (!(await sound.match(f))) await sound.add(f); }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('oido-') && k !== APP && k !== SOUND) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const hit = request.mode === 'navigate' ? await caches.match('./') : await caches.match(request, { ignoreSearch: true });
    return hit || fetch(request);
  })());
});
