// Only public files in this directory can enter the offline copy. Never cache runtime requests.
const files = [
  'index.html', 'studio.html', 'manifest.webmanifest',
  'favicon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/qrcode.js', 'js/app.js', 'js/audioEngine.js',
  'js/catalog.js', 'js/cues.js', 'js/cueview.js',
  'js/data.js', 'js/guide.js', 'js/journal.js',
  'js/matching.js', 'js/mixtape.js', 'js/mixview.js', 'js/motion.js',
  'js/offline.js', 'js/poster.js', 'js/preset.js',
  'js/releases.js', 'js/room.js', 'js/shelf.js',
  'js/shop.js', 'js/sound.js', 'js/studioTools.js',
  'js/transfer.js', 'js/ui.js', 'js/views.js',
  'css/counter.css', 'css/fonts.css', 'css/room.css', 'css/shop.css',
  'css/styles.css', 'fonts/ComicNeue-Bold.ttf', 'fonts/ComicNeue-Regular.ttf',
  'fonts/DMMono-Regular.ttf', 'covers/alpha.jpg', 'covers/apollo.jpg',
  'covers/back.jpg', 'covers/beloved.jpg', 'covers/birds.jpg',
  'covers/blonde.jpg', 'covers/broken.jpg', 'covers/casestudy.jpg',
  'covers/ctrl.jpg', 'covers/cyan.jpg', 'covers/ego.jpg',
  'covers/fin.jpg', 'covers/freudian.jpg', 'covers/gemini.jpg',
  'covers/giveortake.jpg', 'covers/gold.jpg', 'covers/heaven.jpg',
  'covers/her.jpg', 'covers/hive.jpg', 'covers/isolation.jpg',
  'covers/lahai.jpg', 'covers/larger.jpg', 'covers/mother.jpg',
  'covers/neverenough.jpg', 'covers/orange.jpg', 'covers/pilgrim.jpg',
  'covers/praise.jpg', 'covers/process.jpg', 'covers/redmoon.jpg',
  'covers/rose.jpg', 'covers/sonder.jpg', 'covers/sos.jpg',
  'covers/spergy.jpg', 'covers/taketime.jpg', 'covers/v-japanese-denim.jpg',
  'covers/v-waiting-in-vain.jpg', 'covers/v-who-hurt-you.jpg', 'covers/v-wont-live-here.jpg',
  'covers/wasteland.jpg',
];
const scope = self.registration.scope;
const storageName = 'danstudio:offline:' + scope;
const savedAt = new URL('offline-stamp', scope).href;
const assets = new Set(files.map(path => new URL(path, scope).href));
let writing;

function saveCopy() {
  if (writing) return writing;
  writing = (async () => {
    const copy = await caches.open(storageName);
    // addAll commits together. A broken connection cannot replace half of an earlier copy.
    await copy.addAll([...assets].map(url => new Request(url, { cache: 'reload', credentials: 'omit' })));
    await copy.put(savedAt, new Response(String(Date.now())));
  })().finally(() => { writing = null; });
  return writing;
}

self.addEventListener('install', event => {
  event.waitUntil(saveCopy().then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'refresh' || !port) return;
  event.waitUntil(saveCopy().then(() => port.postMessage(true), () => port.postMessage(false)));
});

async function onlineOrCopy(request, key) {
  const local = () => caches.match(key, { cacheName: storageName });
  if (self.navigator.onLine === false) {
    const saved = await local();
    if (saved) return saved;
  }
  let timer;
  try {
    const network = fetch(request);
    // Do not block the library for a long time on a train with poor reception.
    const first = await Promise.race([network, new Promise(resolve => { timer = setTimeout(resolve, 4200); })]);
    if (first?.ok) return first;
    return (await local()) || network;
  } catch {
    return (await local()) || Response.error();
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const key = url.href === scope ? new URL('index.html', scope).href : url.href;
  if (assets.has(key)) event.respondWith(onlineOrCopy(request, key));
});
