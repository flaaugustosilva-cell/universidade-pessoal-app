'use strict';
// Q1: modo IA do botão Q com a ponte SIMULADA (page.route). Nenhuma rede real, nenhuma chave.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const PONTE = 'https://ponte-q.exemplo.invalid';

async function abrir(nav, srv, { configurar = true } = {}) {
  const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
  await p.addInitScript(ini => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1');
    for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
  }, FICTICIOS);
  const externos = [];
  const pedidos = [];
  let respostas = [];
  await p.route('**/*', rota => {
    const u = rota.request().url();
    if (u.startsWith(srv.url)) return rota.continue();
    if (u.startsWith(PONTE)) {
      pedidos.push({ corpo: JSON.parse(rota.request().postData() || '{}'), auth: rota.request().headers().authorization });
      const r = respostas.shift() || { status: 200, corpo: { versao: 'qp/1', resposta: 'Resposta simulada.', modelo: 'x' } };
      return rota.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.corpo) });
    }
    externos.push(u);
    return rota.abort();
  });
  await p.goto(srv.url);
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  await p.locator('#up-q #modoIA').click();
  if (configurar) {
    await p.locator('#up-q #cfgUrl').fill(PONTE + '/');
    await p.locator('#up-q #cfgSalvar').click();
    await p.locator('#up-q #cfgImpressao').waitFor();
  }
  return { p, pedidos, externos, responder: lista => { respostas = lista; } };
}

const perguntar = async (p, texto) => { await p.locator('#up-q #campo').fill(texto); await p.locator('#up-q #buscar').click(); };
const registros = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('up_')).map(k => [k, localStorage.getItem(k)])));

test('Q1: sem configurar, o modo IA não usa a rede e pede o endereço da ponte', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv, { configurar: false });
    assert.equal(await p.locator('#up-q #cfg').isVisible(), true);
    await perguntar(p, 'O que é crença?');  // sem ponte: cai na consulta local
    assert.match(await p.locator('#up-q #log').innerText(), /M01/);
    await p.locator('#up-q #cfgUrl').fill('http://inseguro.exemplo');
    await p.locator('#up-q #cfgSalvar').click();
    assert.match(await p.locator('#up-q #log').innerText(), /Endereço inválido/);
    assert.equal(await p.evaluate(() => localStorage.getItem('quantum_ponte_v1')), null);
    assert.equal(pedidos.length, 0); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: configuração gera código local, mostra a impressão certa e fica fora do backup', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos } = await abrir(nav, srv);
    const cfg = JSON.parse(await p.evaluate(() => localStorage.getItem('quantum_ponte_v1')));
    assert.equal(cfg.url, PONTE);
    assert.match(cfg.token, /^qp1_[A-Za-z0-9_-]{43}$/);
    const esperado = crypto.createHash('sha256').update(cfg.token).digest('hex');
    assert.equal(await p.locator('#up-q #cfgImpressao').innerText(), esperado);
    const backup = await p.evaluate(async () => JSON.stringify(await window.UPBackup.criar(localStorage, '2000-01-01T00:00:00Z')));
    assert.doesNotMatch(backup, /quantum_ponte|qp1_/);
    assert.equal(pedidos.length, 0);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: prévia antes de enviar; cancelar não envia; enviar manda só pergunta, aula e trecho', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    const antes = await registros(p);
    await perguntar(p, 'O que é uma hipótese?');
    assert.match(await p.locator('#up-q #previaTexto').innerText(), /sua pergunta[\s\S]*Não vai: seu progresso/);
    await p.locator('#up-q #cancelar').click();
    assert.equal(pedidos.length, 0);
    await perguntar(p, 'O que é uma hipótese?');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    assert.equal(pedidos.length, 1);
    const { corpo, auth } = pedidos[0];
    const cfg = JSON.parse(await p.evaluate(() => localStorage.getItem('quantum_ponte_v1')));
    assert.equal(auth, 'Bearer ' + cfg.token);
    assert.deepEqual(Object.keys(corpo).sort(), ['contexto', 'mensagens', 'versao']);
    assert.deepEqual(Object.keys(corpo.contexto).sort(), ['aula', 'nivel', 'trecho']);
    assert.deepEqual(corpo.mensagens, [{ papel: 'estudante', texto: 'O que é uma hipótese?' }]);
    assert.match(corpo.contexto.aula.codigo, /^M\d\d\.U\d\d$/);
    assert.doesNotMatch(JSON.stringify(corpo), /FICTICIO|4321|up_/);
    assert.deepEqual(await registros(p), antes);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: conversa continua com o histórico e a resposta é sempre texto puro', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, responder } = await abrir(nav, srv);
    responder([{ status: 200, corpo: { versao: 'qp/1', resposta: '<img src=x onerror="window.invadiu=1">Primeira', modelo: 'x' } },
      { status: 200, corpo: { versao: 'qp/1', resposta: 'Segunda', modelo: 'x' } }]);
    await perguntar(p, 'Pergunta um');
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    assert.equal(await p.evaluate(() => document.getElementById('up-q').shadowRoot.querySelectorAll('#log img').length), 0);
    assert.equal(await p.evaluate(() => window.invadiu), undefined);
    await perguntar(p, 'Pergunta dois');  // "não perguntar de novo": vai direto
    await p.locator('#up-q #log .ia').nth(1).waitFor();
    assert.equal(pedidos.length, 2);
    assert.deepEqual(pedidos[1].corpo.mensagens.map(m => m.papel), ['estudante', 'quantum', 'estudante']);
    await p.locator('#up-q #nova').click();
    await perguntar(p, 'Pergunta três');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);  // nova conversa volta a mostrar a prévia
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').nth(2).waitFor();
    assert.equal(pedidos[2].corpo.mensagens.length, 1);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: sem internet usa a consulta local; erro da ponte vira aviso; desligar apaga o código', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, responder } = await abrir(nav, srv);
    await p.context().setOffline(true);
    await perguntar(p, 'Popper');
    assert.match(await p.locator('#up-q #log').innerText(), /Sem internet[\s\S]*cisne negro/);
    assert.equal(pedidos.length, 0);
    await p.context().setOffline(false);
    responder([{ status: 429, corpo: { versao: 'qp/1', erro: 'limite_provedor', mensagem: 'O limite gratuito de hoje acabou.' } }]);
    await perguntar(p, 'Outra');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log p', { hasText: 'limite gratuito' }).waitFor();
    assert.match(await p.locator('#up-q #log').innerText(), /limite gratuito[\s\S]*consulta às aulas continua/);
    await p.locator('#up-q #ajustes').click();
    await p.locator('#up-q #cfgDesligar').click();
    assert.equal(await p.evaluate(() => localStorage.getItem('quantum_ponte_v1')), null);
    for (const [k, valida] of Object.entries(MARCAS)) assert.ok(valida(JSON.parse(await p.evaluate(c => localStorage.getItem(c), k))), k);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: troca de endereço invalida prévia e histórico', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    await perguntar(p, 'Primeira');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    await perguntar(p, 'Segunda');
    await p.locator('#up-q #previaSempre').check();
    await p.evaluate(() => {
      const k = 'quantum_ponte_v1';
      const cfg = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({...cfg, url:'https://outra.invalid'}));
    });
    await p.locator('#up-q #enviar').click();
    await perguntar(p, 'Terceira');
    const previa = await p.locator('#up-q #previaTexto').innerText();
    assert.match(previa, /outra.invalid/);
    assert.doesNotMatch(previa, /Primeira|Segunda/);
    assert.equal(pedidos.length, 1);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: resposta tardia não reabre conversa', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    await p.evaluate(() => {
      window.fetch = (_, op) => new Promise(resolve => {
        window.op = op;
        window.terminar = () => resolve(new Response(JSON.stringify({ resposta: 'Atrasada' })));
      });
    });
    await perguntar(p, 'Anterior');
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #nova').click();
    assert.deepEqual(await p.evaluate(() => {
      window.terminar();
      return [window.op.signal.aborted, window.op.redirect];
    }), [true, 'error']);
    await perguntar(p, 'Atual');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);
    assert.doesNotMatch(await p.locator('#up-q #previaTexto').innerText(), /Anterior|Atrasada/);
    assert.equal(await p.locator('#up-q #log .ia').count(), 0);
  } finally { await nav?.close(); await srv.fechar(); }
});
