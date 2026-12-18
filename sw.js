// Offline support: keeps a copy of every game file on the phone.
// VERSION must match version.js. Changing this line is what tells Safari there is an update.
const VERSION = '1.6.9';
const CACHE = 'hoops-' + VERSION;
const CODES = ['ATL','BOS','BKN','CHA','CHI','CLE','DAL','DEN','DET','GSW','HOU','IND','LAC','LAL','MEM','MIA','MIL','MIN','NOP','NYK','OKC','ORL','PHI','PHX','POR','SAC','SAS','TOR','UTA','WAS','NBA'];
const PHOTOS = ["ant", "bird", "brunson", "curry", "dirk", "duncan", "embiid", "giannis", "hakeem", "jb", "jokic", "jordan", "kareem", "kawhi", "kd", "kerr", "kobe", "lebron", "luka", "magic", "p2530530", "p2581018", "p2583632", "p2595516", "p2990984", "p2990992", "p2991070", "p2991230", "p2991235", "p3032976", "p3032979", "p3037789", "p3059319", "p3062679", "p3064290", "p3064440", "p3064482", "p3064514", "p3078576", "p3102531", "p3133603", "p3133628", "p3134908", "p3135045", "p3136193", "p3136195", "p3147657", "p3149673", "p3155526", "p3155942", "p3195", "p3213", "p3448", "p3908809", "p3908845", "p3913176", "p3934719", "p3936299", "p3978", "p3992", "p4017837", "p4065732", "p4066211", "p4066259", "p4066261", "p4066262", "p4066320", "p4066328", "p4066336", "p4066354", "p4066372", "p4066383", "p4066457", "p4066650", "p4222252", "p4251", "p4277811", "p4277813", "p4277905", "p4277956", "p4277961", "p4278049", "p4278067", "p4278104", "p4278129", "p4279888", "p4351851", "p4351852", "p4395625", "p4395628", "p4395630", "p4395651", "p4395712", "p4395724", "p4395725", "p4396907", "p4396909", "p4396971", "p4396993", "p4397002", "p4397020", "p4397688", "p4431671", "p4431678", "p4431680", "p4431736", "p4431767", "p4432158", "p4432165", "p4432166", "p4432174", "p4432573", "p4432582", "p4432639", "p4432810", "p4432816", "p4432848", "p4433134", "p4433136", "p4433218", "p4433247", "p4433255", "p4433621", "p4433627", "p4566434", "p4593125", "p4593803", "p4594327", "p4683021", "p4683634", "p4683678", "p4683688", "p4683692", "p4683778", "p4684740", "p4684742", "p4701230", "p4701232", "p4711272", "p4845367", "p4869342", "p4871144", "p4871145", "p5037871", "p5041939", "p5105565", "p5105623", "p5160992", "p5211175", "p6430", "p6440", "p6442", "p6475", "p6478", "p6583", "p6589", "p6606", "phil", "harper", "billups", "spo", "russell", "red", "pippen", "nash", "iverson", "garnett", "barkley", "pop", "riley", "rodman", "sga", "shaq", "tatum", "wade", "wemby", "wilt", "yao"];
const CORE = ['./', 'index.html', 'style.css', 'version.js', 'players.js', 'teams.js', 'engine.js', 'ui.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
// Always download fresh copies when installing (skip the browser's own HTTP cache).
const fresh = (c, url) => fetch(new Request(url, { cache: 'reload' })).then((r) => { if (r.ok) return c.put(url, r); throw new Error(url); });
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await Promise.all(CORE.map((u) => fresh(c, u)));
    await Promise.all(CODES.map((k) => fresh(c, 'logos/' + k + '.png').catch(() => {})));
    await Promise.all(PHOTOS.map((k) => fresh(c, 'photos/' + k + '.png').catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Game code (page, scripts, styles): network first when online, so updates show up right away; the saved copy when offline.
// Pictures: saved copy first (fast), download if missing.
const isCode = (url) => url.origin === location.origin && /(\/|\.html|\.js|\.css|\.json)$/.test(url.pathname);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (isCode(url)) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  })));
});
