// Universidade Pessoal — service worker
// Regra (22/12/2026): a página e os arquivos dela são SEMPRE da mesma versão.
// 1. Cada versão tem um cache próprio, instalado inteiro ou não instalado. Cada arquivo é conferido pelo conteúdo (SHA-256):
//    logo depois de uma publicação, o servidor pode devolver um arquivo antigo; nesse caso nada muda e a próxima abertura tenta de novo.
// 2. A página e os arquivos da lista vêm só desse cache, com ou sem internet. Antes a página vinha da rede e podia chegar
//    antiga com um script novo.
// 3. A versão nova é procurada ao abrir o app. Pronta, a página se recarrega sozinha se ainda não foi tocada (fonte/build_app.py).
// CACHE e ASSETS são preenchidos por fonte/build_app.py.
const CACHE = 'universidade-2ed08774d3';
const ASSETS = {"./app/consulta-aulas.js": "70eb3678fd60f0cd", "./app/consulta.js": "6273d5d88c5146c2", "./index.html": "6ed6721bae447142", "./manifest.webmanifest": "9025b3f5f931e4e7", "./icon-192.png": "aa38f38b914aefd5", "./icon-512.png": "414d169646de6bb3", "./app/nucleo.js": "3449f0b3db60cd07", "./app/migracoes.js": "07a3bd7c6860e215", "./dados/ids-legado.js": "afddb28fa669d740", "./app/backup.js": "8a67665e782ac944", "./dados/curriculo.js": "8b484d06f0541662", "./dados/documentos.js": "c89356377a19964e", "./dados/situacao.js": "3ba0d2c8ded80aa9", "./dados/complementos.js": "a0ab77250ffc932c", "./dados/caderno.js": "dcefc78124751d5e", "./dados/unidades/_registro.js": "843c065572694ed8", "./dados/pronuncia.js": "5e97e5a5098d8184", "./dados/recomendacoes.js": "ee8f685d26dd6b81", "./app/pronuncia.js": "219d71a5bcf7db61", "./app/trilha.js": "43c34a1d85d447cf", "./app/escrita.js": "b1e3a3117b5592f2", "./vendor/hanzi-writer.min.js": "17b11a1e025b780c", "./vendor/tracos.json": "33de57c20f67afeb", "./app/revisar.js": "474ff4e4bca167cf", "./app/recomendacoes.js": "85a9bac4f2eefc21", "./app/libras.js": "3efd88e55ca45496", "./app/universidade.js": "2025ee25d3109ef6", "./dados/materiais-decisoes.js": "425bd1d3b33f885b", "./app/materiais.js": "022a734e88dabb95", "./app/percurso.js": "045d514c257740e9", "./app/conta.js": "880276d5e3de1f38", "./dados/unidades/M01.U01.js": "4af8719c22520955", "./dados/unidades/M01.U02.js": "1fd2b5be693054e7", "./dados/unidades/M01.U03.js": "4331693a90b4292d", "./dados/percursos/M01.U01.js": "3cbd434fabb67e13"};
const PREFIXOS = ['universidade-', 'trilingua-']; // só os caches deste app

async function baixar(caminho) {
  // O endereço com a versão evita a cópia antiga guardada no servidor ou no navegador.
  const res = await fetch(`${caminho}?v=${ASSETS[caminho]}`, { cache: 'reload' });
  if (!res.ok) throw new Error('não chegou: ' + caminho);
  const soma = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer()));
  if (![...soma].map(b => b.toString(16).padStart(2, '0')).join('').startsWith(ASSETS[caminho])) throw new Error('outra versão: ' + caminho);
  return [caminho, res];
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const prontos = await Promise.all(Object.keys(ASSETS).map(baixar));
    const c = await caches.open(CACHE);
    await Promise.all(prontos.map(([caminho, res]) => c.put(caminho, res)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && PREFIXOS.some(p => k.startsWith(p))).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const raiz = new URL('./', location.href).pathname;
  const caminho = url.pathname === raiz ? './index.html' : url.pathname.startsWith(raiz) ? './' + url.pathname.slice(raiz.length) : '';
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const guardado = Object.hasOwn(ASSETS, caminho) && await c.match(caminho);
    if (guardado) return guardado;
    // Fora da lista (por exemplo, o Caderno): rede primeiro; sem internet, a última cópia.
    try {
      const res = await fetch(e.request, { cache: 'no-store' });
      if (res.ok && !Object.hasOwn(ASSETS, caminho)) c.put(e.request, res.clone()).catch(() => {});
      return res;
    } catch (erro) {
      const copia = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' && await c.match('./index.html'));
      if (copia) return copia;
      throw erro;
    }
  })());
});
