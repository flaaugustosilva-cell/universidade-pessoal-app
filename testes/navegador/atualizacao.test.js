'use strict';
// 22/12/2026: publicação de versão nova com o service worker de verdade. O celular do Flavio abriu a página antiga com um
// script novo; aqui o servidor devolve a página antiga de propósito e o app nunca pode misturar as duas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { RAIZ } = require('./apoio');

const sha = x => crypto.createHash('sha256').update(x).digest('hex');
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };

// Uma "publicação": os arquivos do app com o número da versão na página e no script do Q. O registro também vale em http.
function publicacao(n) {
  const arq = {}, ler = a => fs.readFileSync(path.join(RAIZ, a));
  const sw = ler('sw.js').toString(), somas = JSON.parse(/const ASSETS = (\{.*?\});/s.exec(sw)[1]);
  for (const a of Object.keys(somas)) arq[a] = ler(a);
  arq['./app/consulta.js'] = Buffer.concat([arq['./app/consulta.js'], Buffer.from(`\nwindow.__versaoScript = ${n};\n`)]);
  arq['./index.html'] = Buffer.from(arq['./index.html'].toString().replace("&& location.protocol === 'https:'", '').replace('<body', `<body data-versao="${n}"`)
    .replace(/app\/consulta\.js\?v=\w+/, 'app/consulta.js?v=' + sha(arq['./app/consulta.js']).slice(0, 10)));
  for (const a of Object.keys(arq)) somas[a] = sha(arq[a]).slice(0, 16);
  const lista = JSON.stringify(somas);
  arq['./sw.js'] = Buffer.from(sw.replace(/const ASSETS = \{.*?\};/s, () => `const ASSETS = ${lista};`).replace(/const CACHE = '[^']*'/, `const CACHE = 'universidade-${sha(lista).slice(0, 10)}'`));
  return arq;
}
async function com(f) {
  const site = { arq: publicacao(1), velho: {}, fora: false, pedidos: [] };
  const s = http.createServer((req, res) => {
    if (site.fora) return req.socket.destroy();
    const u = new URL(req.url, 'http://x'); let a = '.' + u.pathname; if (a === './') a = './index.html';
    site.pedidos.push(req.url);
    const corpo = site.velho[a] || site.arq[a];
    if (!corpo) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TIPOS[path.extname(a)] || 'application/octet-stream', 'cache-control': 'max-age=600' }); res.end(corpo);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  const nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 390, height: 800 } }), erros = [];
    p.setDefaultTimeout(9000); p.on('pageerror', e => erros.push(e.message));
    const url = `http://127.0.0.1:${s.address().port}/`;
    await p.goto(url);
    await p.waitForFunction(() => navigator.serviceWorker.controller);
    await f({ p, site, url });
    assert.deepEqual(erros, []);
  } finally { await nav.close(); s.closeAllConnections(); await new Promise(ok => s.close(ok)); }
}
const versao = p => p.evaluate(() => [Number(document.body.dataset.versao), window.__versaoScript]);
const chegou = (p, n) => p.waitForFunction(v => document.body?.dataset.versao === String(v) && window.__versaoScript === v, n);

test('versão nova: abre na antiga inteira e se troca sozinha pela nova inteira, também sem internet depois', () => com(async ({ p, site }) => {
  assert.deepEqual(await versao(p), [1, 1]);
  await p.evaluate(() => { localStorage.setItem('ficticio', 'fica'); return Promise.all([caches.open('outro-site'), caches.open('universidade-antiga')]); });
  site.arq = publicacao(2);
  await p.reload();
  await chegou(p, 2);
  const nomes = await p.evaluate(() => caches.keys());
  assert.equal(nomes.filter(n => n.startsWith('universidade-')).length, 1); assert.ok(nomes.includes('outro-site'));
  assert.equal(await p.evaluate(() => localStorage.getItem('ficticio')), 'fica');
  site.fora = true;
  await p.reload();
  assert.deepEqual(await versao(p), [2, 2]);
  assert.equal(await p.locator('#areas').isVisible(), true);
}));

test('servidor ainda entrega a página antiga com o script novo: nada se mistura, e a próxima abertura conserta', () => com(async ({ p, site }) => {
  const antiga = site.arq['./index.html'];
  site.arq = publicacao(2); site.velho = { './index.html': antiga };
  const antes = site.pedidos.length;
  await p.reload();
  await p.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !r.installing && !r.waiting; });
  while (!site.pedidos.slice(antes).some(u => u.startsWith('/index.html?v='))) await p.waitForTimeout(50);
  await p.waitForTimeout(300);
  await p.reload();
  assert.deepEqual(await versao(p), [1, 1]);
  site.velho = {};
  await p.reload();
  await chegou(p, 2);
}));

test('quem já está usando não perde a conversa: a versão nova espera a próxima abertura', () => com(async ({ p, site, url }) => {
  await p.reload();
  await p.locator('#up-q #campo').fill('FICTICIO: pergunta pela metade');
  await p.locator('#up-q #campo').press('End');
  site.arq = publicacao(2);
  const trocou = p.evaluate(() => new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', () => ok(true), { once: true })));
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));  // voltou ao app
  assert.equal(await trocou, true);
  await p.waitForTimeout(400);
  assert.equal(await p.locator('#up-q #campo').inputValue(), 'FICTICIO: pergunta pela metade');
  assert.deepEqual(await versao(p), [1, 1]);
  await p.goto(url);
  await chegou(p, 2);
}));
