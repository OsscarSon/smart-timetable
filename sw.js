// Service Worker：让网页版能离线打开，并负责通知点击。
// 策略：本站文件 = 先给缓存、后台更新（下次打开就是新版）；CDN 脚本 / 字体 = 缓存优先；/api/ 一律走网络，绝不缓存。
const VER = 'mochi-v10-1-1';
const SHELL = [
  './',
  'index.html',
  'manifest.json',
  'dist/app.bundle.css',
  'js/config.js',
  'dist/boot.bundle.js',
  'dist/app.bundle.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.pathname.startsWith('/api/') || u.protocol.indexOf('http') !== 0) return;
  const same = u.origin === self.location.origin;
  const cdn = /(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(u.hostname);
  if (!same && !cdn) return;
  if (cdn) {   // 缓存优先
    e.respondWith(caches.open(VER).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }))));
    return;
  }
  if (r.mode === 'navigate' || u.pathname.endsWith('/index.html') || u.pathname === '/') {   // HTML 优先走网络，防止新旧版本 JS/HTML 错配；离线再退回缓存
    e.respondWith(caches.open(VER).then(c =>
      fetch(r).then(res => { if (res && res.ok) c.put(r, res.clone()); return res; })
        .catch(() => c.match(r, { ignoreSearch: true }).then(hit => hit || c.match('index.html')))
    ));
    return;
  }
  e.respondWith(caches.open(VER).then(c => c.match(r, { ignoreSearch: true }).then(hit => {
    const net = fetch(r).then(res => { if (res && res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});
