/* service worker — network-first للـHTML والبيانات، cache-first للأصول الثابتة */
const VERSION = 'quran-sw-v3';
const CORE = [
  './', './index.html', './styles.css', './app.js', './js/quran-static.js',
  './manifest.webmanifest', './manifest.json',
  './data/surahs.json', './data/search-config.json', './data/manifest.json',
  './data/lessons.json', './data/khawatir.json', './data/adhkar.json', './data/audio/reciters.json',
  './data/app/hadith-map.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-512-maskable.png'
];

/* الأوفلاين الكامل للقرآن: كل السور + فهرس بحث القرآن + الترجمة */
async function precacheQuran(){
  const c = await caches.open(VERSION);
  const urls = [];
  for(let i=1;i<=114;i++) urls.push('./data/quran/surah-' + String(i).padStart(3,'0') + '.json');
  for(let i=0;i<192;i++) urls.push('./data/search/quran/shard-' + String(i).padStart(2,'0') + '.json');
  for(let i=0;i<64;i++) urls.push('./data/search/quran/entries-' + String(i).padStart(3,'0') + '.json');
  for(let i=1;i<=114;i++) urls.push('./data/trans/en/' + String(i).padStart(3,'0') + '.json');
  await Promise.all(urls.map(u => c.match(u).then(hit => hit ? null : fetch(u).then(r => r.ok ? c.put(u, r) : null).catch(()=>null))));
}

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => c.addAll(CORE).catch(() => {}))
      .then(() => precacheQuran().catch(()=>{}))
      .then(() => self.skipWaiting())
  );
});

/* رسالة من الصفحة: نزّل باقي البيانات (أحاديث) للأوفلاين */
self.addEventListener('message', (e) => {
  if(!e.data || e.data.type !== 'cache-hadith') return;
  const port = e.ports && e.ports[0];
  e.waitUntil((async ()=>{
    const c = await caches.open(VERSION);
    const urls = [];
    for(let i=0;i<365;i++) urls.push('./data/hadith/chunk-' + String(i).padStart(3,'0') + '.json');
    for(let i=0;i<165;i++) urls.push('./data/search/hadith/shard-' + String(i).padStart(2,'0') + '.json');
    for(let i=0;i<36;i++) urls.push('./data/search/hadith/entries-' + String(i).padStart(3,'0') + '.json');
    let done = 0;
    for(const u of urls){
      const hit = await c.match(u);
      if(!hit){ try{ const r = await fetch(u); if(r.ok) await c.put(u, r); }catch(_){} }
      done++;
      if(port && done % 10 === 0) port.postMessage({ done, total: urls.length });
    }
    if(port) port.postMessage({ done: urls.length, total: urls.length, finished: true });
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // mp3quran / youtube تمر عادي

  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html');
  const isData = url.pathname.includes('/data/');
  const isVersion = url.pathname.endsWith('/version.json');

  if (isVersion) { // فحص التحديث لازم يروح للشبكة دايمًا
    e.respondWith(fetch(req, { cache: 'no-store' }).catch(() => caches.match(req)));
    return;
  }

  if (isDoc || isData) {
    // network-first: التحديثات تظهر على طول، والكاش شبكة أمان
    e.respondWith(
      fetch(req).then(res => {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
    return;
  }

  // cache-first للأصول الثابتة
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy)).catch(() => {});
      return res;
    }))
  );
});
