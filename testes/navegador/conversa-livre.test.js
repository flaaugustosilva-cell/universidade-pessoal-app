'use strict';
// Conversa livre do Q e atalho ./#quantum, com a ponte SIMULADA (page.route). Nenhuma rede real, nenhuma chave.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS } = require('./apoio');
const manifesto = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'manifest.webmanifest'), 'utf8');

const PONTE = 'https://ponte-q.exemplo.invalid';

async function comApp(caminho, fazer) {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
    await p.addInitScript(ini => {
      if (sessionStorage.getItem('iniciado')) return;
      sessionStorage.setItem('iniciado', '1');
      for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
    }, FICTICIOS);
    const pedidos = [];
    await p.route('**/*', rota => {
      const u = rota.request().url();
      if (u.startsWith(srv.url)) return rota.continue();
      if (!u.startsWith(PONTE)) return rota.abort();
      pedidos.push(JSON.parse(rota.request().postData() || '{}'));
      return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ versao: 'qp/1', resposta: 'Resposta simulada.', modelo: 'x' }) });
    });
    await p.goto(srv.url + caminho);
    const q = s => p.locator('#up-q ' + s);
    await fazer({ p, q, pedidos, srv,
      configurar: async () => { await q('#cfgUrl').fill(PONTE + '/'); await q('#cfgSalvar').click(); await q('#cfgImpressao').waitFor(); },
      perguntar: async t => { await q('#campo').fill(t); await q('#buscar').click(); await q('#enviar').click(); await q('#parar').waitFor({ state: 'hidden' }); } });
  } finally { await nav?.close(); await srv.fechar(); }
}

test('conversa livre manda só a pergunta, sem aula, e não mistura com a conversa da aula', () => comApp('', async ({ p, q, pedidos, configurar, perguntar }) => {
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  assert.equal(await q('#livre').isVisible(), false);  // só no modo IA
  await q('#modoIA').click();
  await configurar();
  await perguntar('Pergunta da aula');
  await q('#livre').click();
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  for (const s of ['#aula', '#nivel', '#explicar', '#trecho', '#onde']) assert.equal(await q(s).isVisible(), false, s);
  const longa = 'Como funciona um avião? ' + 'a'.repeat(900);
  await q('#campo').fill(longa); await q('#buscar').click();
  const previa = await q('#previaTexto').innerText();
  assert.match(previa, /sua pergunta[\s\S]*Não vai: seu progresso/);
  assert.doesNotMatch(previa, /a aula|trecho|nível|undefined|mensagens anteriores/);
  assert.equal(pedidos.length, 1);  // a prévia não envia
  await q('#enviar').click(); await q('#log .ia').nth(1).waitFor();
  assert.deepEqual(pedidos[1], { versao: 'qp/1', mensagens: [{ papel: 'estudante', texto: longa }], contexto: {} });
  await perguntar('E um helicóptero?');  // continuidade dentro da conversa livre
  assert.equal(pedidos[2].mensagens.length, 3);
  await q('#livre').click();
  assert.equal(await q('#aula').isVisible(), true);
  await perguntar('De volta à aula');
  assert.equal(pedidos[3].versao, 'qp/2');
  assert.equal(pedidos[3].mensagens.length, 1);
  assert.ok(pedidos[3].contexto.aula);
  await q('#modoAulas').click();
  assert.equal(await q('#campo').getAttribute('maxlength'), '400');
}));

test('atalho ./#quantum abre na conversa livre, sem enviar nada e sem reabrir ao recarregar', () => comApp('#quantum', async ({ p, q, pedidos, srv, configurar, perguntar }) => {
  assert.equal(await q('dialog').isVisible(), true);
  assert.equal(await q('#cfg').isVisible(), true);  // ainda sem ponte: mostra como ligar
  assert.equal(p.url(), srv.url);
  await configurar();
  await q('#fechar').click();
  await p.evaluate(() => { location.hash = '#quantum'; });  // app já aberto
  await q('dialog').waitFor();
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  assert.equal(pedidos.length, 0);
  await perguntar('Oi');
  assert.deepEqual(pedidos[0].contexto, {});
  await p.reload();
  assert.equal(await q('dialog').isVisible(), false);
  assert.ok(JSON.parse(manifesto).shortcuts.some(a => a.url === './#quantum'));
}));

test('na conversa livre, a avaliação sem consulta e a falta de internet continuam barrando o envio', () => comApp('#quantum', async ({ p, q, pedidos, configurar }) => {
  await configurar();
  await p.context().setOffline(true);
  await q('#campo').fill('crença'); await q('#buscar').click();
  assert.match(await q('#log').innerText(), /Sem internet agora/);
  await p.context().setOffline(false);
  await q('#fechar').click();
  await p.evaluate(() => window.__universidade.irPara('exercicios'));
  await p.click('[data-es="exsub"][data-v="revisar"]');
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  await q('#campo').fill('Oi'); await q('#buscar').click();
  assert.match(await q('#log').innerText(), /a IA fica pausada/);
  assert.equal(pedidos.length, 0);
}));
