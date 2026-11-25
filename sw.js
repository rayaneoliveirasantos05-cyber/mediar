/* MEDIAR: abre sem internet depois da primeira visita. Troque o número da versão a cada atualização do site. */
const VERSAO = 'mediar-2026-11-v4';
const ARQUIVOS = ['./', 'index.html', 'conteudo.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/lato-400-normal.woff2', 'fonts/lato-700-normal.woff2', 'fonts/lato-900-normal.woff2', 'fonts/lato-400-italic.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/conteudo.json')) {  // conteúdo publicado: rede primeiro, para a edição aparecer logo
    e.respondWith(fetch(r, { cache: 'no-store' }).then(res => { if (res && res.ok) { const c2 = res.clone(); caches.open(VERSAO).then(c => c.put(r, c2)); } return res; }).catch(() => caches.match(r)));
    return;
  }
  e.respondWith(caches.open(VERSAO).then(c => c.match(r, { ignoreSearch: true }).then(hit => {
    const rede = fetch(r).then(res => { if (res && res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || rede;
  })));
});
