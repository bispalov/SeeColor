// Версия кэша. При каждом изменении файлов приложения увеличивайте число —
// тогда установленное приложение скачает новые файлы и обновится само.
const V = 'seecolor-v39';
// Папка приложения берётся из адреса sw.js (на GitHub Pages — /SeeColor/): копию можно положить в любую папку.
const BASE = new URL('./', self.location).pathname,
      PAGE = BASE + 'index.html',
      CN = V + ':' + BASE,
      F = ['', 'index.html', 'colors.js', 'sett.js', 'help.js', 'manifest.json', 'icon-192.png', 'icon-512.png'].map(f => BASE + f);
// Удаляем только свои старые кэши; кэши SeeSay, Govorim, MyVoice, SpeechRehab на том же сайте не трогаем.
// Данные «📖 Прочитать текст» (движок и языки, ~4–12 МБ) — в отдельном постоянном кэше: не скачиваются заранее,
// кладутся при первом использовании и не удаляются при обновлении приложения (удалить — ⚙️ → Лупа).
const OCR = 'seecolorocr:' + BASE, isOcr = p => p.startsWith(BASE + 'ocr/');
const isOld = k => k !== CN && k.startsWith('seecolor-') && k.endsWith(':' + BASE);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CN)
    .then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(k => Promise.all(k.filter(isOld).map(x => caches.delete(x))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  if (isOcr(url.pathname)) {
    e.respondWith(caches.open(OCR).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r ||
      fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res }))));
    return;
  }
  e.respondWith(caches.open(CN).then(c =>
    c.match(e.request, { ignoreSearch: true })
      .then(r => r || fetch(e.request).catch(() => c.match(PAGE).then(p => p || Response.error())))));
});
