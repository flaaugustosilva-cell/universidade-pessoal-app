'use strict';
// P5: Conta QUANTUM de ponta a ponta. Dois aparelhos simulados (dois perfis do Chromium) falam com a PONTE REAL
// (ponte/worker.js, rodando aqui no Node) com o armazenamento KV simulado. Nenhuma rede externa, nenhuma chave.
// No repositório público a ponte não existe: o teste é pulado.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const WORKER = path.join(__dirname, '..', '..', '..', 'ponte', 'worker.js');
const PONTE = 'https://ponte-q.exemplo.invalid';
const CHAVES = Object.keys(FICTICIOS);

async function aparelho(nav, srv, env, w, inicial) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 900 } });
  const p = await ctx.newPage();
  const erros = [], externos = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('dialog', d => d.dismiss());
  await p.addInitScript(ini => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1'); localStorage.clear();
    for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
  }, inicial);
  await p.route('**/*', async rota => {
    const r = rota.request(), u = r.url();
    if (u.startsWith(srv.url)) return rota.continue();
    if (!u.startsWith(PONTE)) { externos.push(u); return rota.abort(); }
    const h = r.headers();
    const pedido = new Request(u, { method: r.method(), headers: h, body: ['GET', 'HEAD', 'OPTIONS'].includes(r.method()) ? undefined : r.postData() || '' });
    const resp = await w.atender(pedido, env);
    return rota.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: Buffer.from(await resp.arrayBuffer()) });
  });
  await p.goto(srv.url + '#estudar');
  await p.waitForFunction(() => window.__universidade && window.UPConta);
  // Ativa a ponte deste aparelho pelo botão Q (como o estudante faz) e devolve a impressão para autorizar na ponte.
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  await p.locator('#up-q #modoIA').click();
  await p.locator('#up-q #cfgUrl').fill(PONTE + '/');
  await p.locator('#up-q #cfgSalvar').click();
  await p.locator('#up-q #cfgImpressao').waitFor();
  const impressao = (await p.locator('#up-q #cfgImpressao').textContent()).trim();
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const q = document.querySelector('#up-q'); const f = q && q.shadowRoot && q.shadowRoot.getElementById('fechar'); if (f) f.click(); });
  return { ctx, p, erros, externos, impressao };
}
const armazenado = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
const abrirCopia = p => p.evaluate(() => { const d = document.querySelector('.up-copia-conta'); if (d && !d.open) d.open = true; });
async function botao(p, acao) { await abrirCopia(p); await p.click(`#up-conta [data-conta="${acao}"]`); }
async function esperarMeta(p, cond) { await p.waitForFunction(c => { const m = JSON.parse(localStorage.getItem('up_conta_v1') || '{}'); return new Function('m', 'return ' + c)(m); }, cond, { timeout: 20000 }); }

test('conta: criar no celular, entrar no PC, receber os estudos cifrados e juntar; código errado não lê nada', { skip: !fs.existsSync(WORKER) && 'ponte ausente (repositório público)', timeout: 120000 }, async () => {
  const w = await import(WORKER);
  w._zerarContagens();
  const srv = await servidor(), nav = await chromium.launch();
  const kv = new Map();
  const env = { PONTE_LIGADA: 'sim', ORIGENS: srv.url.replace(/\/$/, ''), TOKENS_SHA256: '', LIMITE_POR_MINUTO: '100',
    COFRE: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
  try {
    const cel = await aparelho(nav, srv, env, w, FICTICIOS);
    const pc = await aparelho(nav, srv, env, w, {});
    const intruso = await aparelho(nav, srv, env, w, {});
    env.TOKENS_SHA256 = `${cel.impressao},${pc.impressao},${intruso.impressao}`;

    // Celular: cria a conta, vê o código uma vez e envia a primeira cópia (cifrada).
    await cel.p.evaluate(() => window.__universidade.irPara('trilha'));
    await botao(cel.p, 'criar');
    const codigo = (await cel.p.locator('#up-conta [data-conta="codigo"]').textContent()).trim();
    assert.match(codigo, /^([A-Z2-9]{4}-){7}[A-Z2-9]{4}$/);
    await botao(cel.p, 'anotei');
    await esperarMeta(cel.p, 'm.versao && m.enviado');
    const guardado = kv.get('cofre/v1');
    assert.ok(guardado);
    for (const marca of ['FICTICIO', 'up_universidade_v1', 'contribuicao']) assert.ok(!guardado.includes(marca), 'a ponte não pode ver texto em claro: ' + marca);
    assert.equal(JSON.parse(guardado).dados.f, 'qc/1');

    // PC: entra com o código, recebe, toca em Atualizar e fica com os estudos do celular.
    await pc.p.evaluate(() => window.__universidade.irPara('trilha'));
    await botao(pc.p, 'entrar');
    await pc.p.fill('#up-conta [data-conta="campo"]', codigo.toLowerCase().replace(/-/g, ' '));
    await botao(pc.p, 'entrar-ok');
    await pc.p.waitForSelector('#up-conta [data-conta="aplicar"]', { timeout: 20000 });
    await Promise.all([pc.p.waitForEvent('load'), botao(pc.p, 'aplicar')]);
    await pc.p.waitForFunction(() => window.__universidade && window.UPConta);
    const st = await armazenado(pc.p);
    for (const k of CHAVES) assert.ok(MARCAS[k](JSON.parse(st[k])), 'estudo recebido em ' + k);
    // Depois de juntar, o PC envia a versão juntada (base = a do celular) e o celular a aceita sem conflito.
    await pc.p.evaluate(() => window.UPConta.sincronizar());
    await esperarMeta(pc.p, 'm.enviado && m.versao');
    const versaoPc = JSON.parse(kv.get('cofre/v1')).versao;
    await cel.p.evaluate(() => window.UPConta.sincronizar());
    await esperarMeta(cel.p, `m.versao === ${JSON.stringify(versaoPc)} || m.pendente === ${JSON.stringify(versaoPc)}`);

    // Código errado: não lê, avisa e não grava nada nos estudos.
    await intruso.p.evaluate(() => window.__universidade.irPara('trilha'));
    const antes = await armazenado(intruso.p);
    await botao(intruso.p, 'entrar');
    await intruso.p.fill('#up-conta [data-conta="campo"]', 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA');
    await botao(intruso.p, 'entrar-ok');
    await intruso.p.waitForSelector('[data-conta-msg="erro"]', { timeout: 20000 });
    assert.match(await intruso.p.textContent('[data-conta-msg="erro"]'), /outro código/);
    const depois = await armazenado(intruso.p);
    for (const k of CHAVES) assert.equal(depois[k], antes[k]);
    // Sem o código antigo, só um toque explícito troca a cópia central (a antiga era ilegível para este aparelho).
    const antiga = JSON.parse(kv.get('cofre/v1')).versao;
    await botao(intruso.p, 'substituir');
    await esperarMeta(intruso.p, 'm.enviado && m.versao');
    assert.notEqual(JSON.parse(kv.get('cofre/v1')).versao, antiga);
    // Sair da conta não apaga estudos nem a cópia central.
    await pc.p.evaluate(() => window.UPConta.sair());

    for (const a of [cel, pc, intruso]) { assert.deepEqual(a.erros, []); assert.deepEqual(a.externos, []); await a.ctx.close(); }
  } finally { await nav.close(); await srv.fechar(); }
});

test('P11: com a conta, o 💻 deixa um pedido cifrado na fila do PC; sem conta, só avisa', { skip: !fs.existsSync(WORKER) && 'ponte ausente (repositório público)', timeout: 120000 }, async () => {
  const w = await import(WORKER);
  w._zerarContagens();
  const srv = await servidor(), nav = await chromium.launch();
  const kv = new Map();
  const env = { PONTE_LIGADA: 'sim', ORIGENS: srv.url.replace(/\/$/, ''), TOKENS_SHA256: '', LIMITE_POR_MINUTO: '100',
    COFRE: { get: async k => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } } };
  try {
    const cel = await aparelho(nav, srv, env, w, FICTICIOS);
    env.TOKENS_SHA256 = cel.impressao;
    const q = cel.p.locator('#up-q');
    // Sem conta: o botão fica escondido.
    await cel.p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    assert.equal(await q.locator('#paraPC').isHidden(), true);
    await cel.p.evaluate(() => { const f = document.querySelector('#up-q').shadowRoot.getElementById('fechar'); f.click(); });
    await cel.p.evaluate(() => window.__universidade.irPara('trilha'));
    await botao(cel.p, 'criar');
    const codigo = (await cel.p.locator('#up-conta [data-conta="codigo"]').textContent()).trim();
    await botao(cel.p, 'anotei');
    await esperarMeta(cel.p, 'm.versao && m.enviado');
    await cel.p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await q.locator('#paraPC').click();  // campo vazio: só avisa
    assert.match(await q.locator('#log').innerText(), /Escreva o pedido para o PC/);
    await q.locator('#campo').fill('criar nota resumo_u03');
    await q.locator('#paraPC').click();
    await q.locator('#log >> text=Enviado ao PC').waitFor();
    const fila = JSON.parse(kv.get('fila/v1'));
    assert.equal(fila.length, 1);
    assert.ok(!kv.get('fila/v1').includes('resumo_u03'), 'a ponte não vê o pedido em claro');
    const claro = await cel.p.evaluate(async ([b, c]) => window.UPConta.decifrar(b, await window.UPConta.derivarChave(c)), [fila[0].dados, codigo]);
    assert.equal(JSON.parse(claro).pedido, 'criar nota resumo_u03');
    assert.deepEqual(cel.erros, []); assert.deepEqual(cel.externos, []);
    await cel.ctx.close();
  } finally { await nav.close(); await srv.fechar(); }
});
