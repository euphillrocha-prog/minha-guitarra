// Abre sem internet: usa a rede quando há, e a cópia guardada quando não há.
const CACHE = 'guitarra-v51';
const FILES = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  ...['A2','A3','A4','A5','C3','C4','C5','C6','Cs2','Ds3','Ds4','Ds5','E2','Fs2','Fs3','Fs4','Fs5'].map(n => `sons/${n}.mp3`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

// Vídeo do Drive tocando dentro do app: o player pede "drive-video/ID" e aqui buscamos com o acesso do Google.
const PIECE = 4 * 1024 * 1024;
const infos = new Map();
async function driveVideo(request, id) {
  const saved = await (await caches.open('guitarra-acesso')).match('token');
  if (!saved) return new Response('sem acesso', { status: 401 });
  const auth = { Authorization: 'Bearer ' + await saved.text() };
  const url = `https://www.googleapis.com/drive/v3/files/${id}?supportsAllDrives=true&`;
  let info = infos.get(id);
  if (!info) {
    const res = await fetch(url + 'fields=size,mimeType', { headers: auth });
    if (!res.ok) return new Response('erro', { status: res.status });
    info = await res.json();
    infos.set(id, info);
  }
  const size = +info.size;
  const [, from, to] = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '') || [0, '0', ''];
  const start = +from, end = Math.min(size - 1, to ? +to : start + PIECE - 1, start + PIECE - 1);
  const res = await fetch(url + 'alt=media', { headers: { ...auth, Range: `bytes=${start}-${end}` } });
  if (!res.ok) return new Response('erro', { status: res.status });
  const body = await res.blob();
  return new Response(body, { status: 206, headers: {
    'Content-Type': info.mimeType === 'video/quicktime' ? 'video/mp4' : info.mimeType,
    'Content-Length': String(body.size), 'Accept-Ranges': 'bytes',
    'Content-Range': `bytes ${start}-${start + body.size - 1}/${size}`,
  } });
}

self.addEventListener('fetch', e => {
  const video = /\/drive-video\/([\w-]+)$/.exec(new URL(e.request.url).pathname);
  if (video && new URL(e.request.url).origin === location.origin) return e.respondWith(driveVideo(e.request, video[1]));
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // o leitor de fotos é grande e não muda: baixa uma vez e guarda
  if (new URL(e.request.url).pathname.includes('/vendor/ocr/')) return e.respondWith(caches.open('guitarra-leitor-1').then(async cache => {
    const saved = await cache.match(e.request);
    if (saved) return saved;
    const res = await fetch(e.request);
    if (res.ok) cache.put(e.request, res.clone());
    return res;
  }));
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
