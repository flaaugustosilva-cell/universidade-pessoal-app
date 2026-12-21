// Universidade Pessoal — service worker
// Estratégia "rede primeiro": com internet, sempre pega a versão mais nova; sem internet, usa a cópia guardada.
const CACHE = 'universidade-736aa95751';
const ASSETS = ["./app/consulta-aulas.js", "./app/consulta.js", "./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./app/nucleo.js", "./app/migracoes.js", "./dados/ids-legado.js", "./app/backup.js", "./dados/curriculo.js", "./dados/documentos.js", "./dados/situacao.js", "./dados/complementos.js", "./dados/caderno.js", "./dados/unidades/_registro.js", "./dados/pronuncia.js", "./dados/recomendacoes.js", "./app/pronuncia.js", "./app/trilha.js", "./app/escrita.js", "./vendor/hanzi-writer.min.js", "./vendor/tracos.json", "./app/revisar.js", "./app/recomendacoes.js", "./app/libras.js", "./app/universidade.js", "./dados/materiais-decisoes.js", "./app/materiais.js", "./app/percurso.js", "./app/conta.js", "./dados/unidades/M01.U01.js", "./dados/unidades/M01.U02.js", "./dados/unidades/M01.U03.js", "./dados/percursos/M01.U01.js"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then(res => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html')))
  );
});
