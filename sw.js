/* MEDIAR: abre sem internet depois da primeira visita.
   A VERSAO é calculada por tools/atualizar-versao.mjs (npm run versao) a partir do conteúdo dos arquivos
   guardados abaixo. Não troque o número à mão: a verificação automática (npm test) acusa se ele estiver
   desatualizado. Quando o site muda, o número muda; quem já usa o portal vê o aviso "Há uma versão nova"
   e escolhe quando atualizar. */
const VERSAO = 'mediar-245678b3a0';
const ARQUIVOS = ['./', 'index.html', 'conteudo.json', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png',
  'fonts/lato-400-normal.woff2', 'fonts/lato-700-normal.woff2', 'fonts/lato-900-normal.woff2', 'fonts/lato-400-italic.woff2'];
// Sem skipWaiting automático: a versão nova espera a pessoa tocar em "Atualizar agora" (mensagem ATUALIZAR).
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS))); });
self.addEventListener('message', e => { if (e.data && e.data.tipo === 'ATUALIZAR') self.skipWaiting(); });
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
