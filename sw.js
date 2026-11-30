// Cache-first for the app shell so the binder opens offline. Bump VERSION when files change.
const VERSION = 'zm-9';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/main.css',
  'assets/fonts/fonts.css',
  'assets/icons/favicon.svg',
  'assets/icons/icon-32.png',
  'assets/icons/icon-180.png',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/icon-maskable-512.png',
  'assets/fonts/overpass-latin-400-normal.woff2',
  'assets/fonts/overpass-latin-700-normal.woff2',
  'assets/fonts/overpass-latin-ext-400-normal.woff2',
  'assets/fonts/overpass-latin-ext-700-normal.woff2',
  'assets/fonts/courier-prime-latin-400-normal.woff2',
  'assets/fonts/courier-prime-latin-700-normal.woff2',
  'assets/fonts/courier-prime-latin-ext-400-normal.woff2',
  'assets/fonts/courier-prime-latin-ext-700-normal.woff2',
  'assets/fonts/big-shoulders-stencil-display-latin-800-normal.woff2',
  'assets/fonts/big-shoulders-stencil-display-latin-ext-800-normal.woff2',
  'src/main.js',
  'src/audio/audio.js',
  'src/core/contour.js',
  'src/core/geom.js',
  'src/core/rng.js',
  'src/core/spatial.js',
  'src/game/achievements.js',
  'src/game/autoplan.js',
  'src/game/campaign.js',
  'src/game/save.js',
  'src/game/session.js',
  'src/game/watch.js',
  'src/i18n/i18n.js',
  'src/i18n/en.js',
  'src/i18n/pl.js',
  'src/i18n/de.js',
  'src/input/input.js',
  'src/map/citygen.js',
  'src/map/codec.js',
  'src/map/grid.js',
  'src/map/names.js',
  'src/map/osm.js',
  'src/render/camera.js',
  'src/render/fx.js',
  'src/render/mapdraw.js',
  'src/render/palette.js',
  'src/render/renderer.js',
  'src/render/symbols.js',
  'src/sim/defs.js',
  'src/sim/fields.js',
  'src/sim/mission.js',
  'src/sim/mutators.js',
  'src/sim/placement.js',
  'src/sim/sim.js',
  'src/ui/dom.js',
  'src/ui/coach.js',
  'src/ui/editor.js',
  'src/ui/forms.js',
  'src/ui/game.js',
  'src/ui/menus.js',
  'src/ui/results.js',
  'src/ui/watch.js',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches
      .open(VERSION)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches
      .keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(
      hit =>
        hit ||
        fetch(e.request)
          .then(res => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then(c => c.put(e.request, copy));
            }
            return res;
          })
          .catch(() => caches.match('index.html')),
    ),
  );
});
