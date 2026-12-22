// Testes no navegador (Chromium, via Playwright) da proteção dos dados do estudante. Dados fictícios.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const CHAVES = Object.keys(FICTICIOS);
let srv, nav;
test.before(async () => { srv = await servidor(); nav = await chromium.launch(); });
test.after(async () => { await nav.close(); await srv.fechar(); });

// Abre o app com um armazenamento inicial. "antes" roda no navegador antes de qualquer script do app.
async function abrir(inicial, { antes } = {}) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('dialog', d => d.dismiss());
  await p.addInitScript(([ini, marcador]) => {
    if (!sessionStorage.getItem(marcador)) { localStorage.clear(); for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, v); sessionStorage.setItem(marcador, '1'); }
  }, [Object.fromEntries(Object.entries(inicial).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)])), 'up-teste-iniciado']);
  if (antes) await p.addInitScript(antes);
  await p.goto(srv.url + '#estudar');
  await p.waitForFunction(() => window.__universidade && window.__trilingua);
  return { ctx, p, erros };
}
const armazenado = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
// Usa o app: abre e fecha unidade, passa pelas 4 áreas da Universidade e pelas abas de Idiomas, liga e desliga Libras.
async function usar(p) {
  await p.evaluate(async () => {
    const espera = () => new Promise(r => setTimeout(r, 60));
    const clica = s => { const e = document.querySelector(s); if (e) e.click(); };
    clica('#mode-switch [data-mode="estudos"]'); await espera();
    for (const t of ['caderno', 'exercicios', 'aulas', 'materiais', 'caderno']) { window.__universidade.irPara(t === 'caderno' ? 'trilha' : t); await espera(); }
    clica('[data-es="abrir-un"][data-v="M01.U01"]'); await espera(); clica('[data-es="fechar-un"]'); await espera();
    clica('#mode-switch [data-mode="idiomas"]'); await espera();
    for (const t of ['trilha', 'vocab', 'lessons', 'trilha']) { clica(`#lang-nav [data-tab="${t}"]`); await espera(); }
    clica('#mode-switch [data-mode="estudos"]'); await espera();
  });
}

test('abre sem erros de script e com dados fictícios preservados nas 5 áreas', async () => {
  const { ctx, p, erros } = await abrir(FICTICIOS);
  await usar(p);
  const st = await armazenado(p);
  for (const k of CHAVES) assert.ok(MARCAS[k](JSON.parse(st[k])), `marca preservada em ${k}`);
  assert.equal(await p.locator('.up-aviso').count(), 0, 'nenhum aviso com dados válidos');
  assert.deepEqual(erros, []);
  await ctx.close();
});

for (const chave of CHAVES) {
  test(`registro ilegível em ${chave}: cópia idêntica em quarentena, aviso e demais áreas intactas`, async () => {
    const bruto = '{"FICTICIO": 1, QUEBRADO';
    const inicial = Object.assign({}, FICTICIOS, { [chave]: bruto });
    const { ctx, p, erros } = await abrir(inicial);
    await usar(p);
    const st = await armazenado(p);
    const q = Object.keys(st).filter(k => k.startsWith('up_quarentena:' + chave + ':'));
    assert.equal(q.length, 1, 'uma cópia em quarentena');
    assert.equal(st[q[0]], bruto, 'cópia idêntica ao original');
    assert.ok(await p.locator(`.up-aviso[data-chave="${chave}"][data-tipo="ilegivel"]`).count() >= 1, 'aviso visível');
    for (const k of CHAVES) if (k !== chave) assert.ok(MARCAS[k](JSON.parse(st[k])), `outra área intacta: ${k}`);
    assert.deepEqual(erros, []);
    // Reabrir não cria outra quarentena nem novo aviso: o registro novo já é legível.
    await p.reload(); await p.waitForFunction(() => window.__universidade);
    const st2 = await armazenado(p);
    assert.equal(Object.keys(st2).filter(k => k.startsWith('up_quarentena:' + chave + ':')).length, 1);
    await ctx.close();
  });
}

test('se a quarentena falhar, o registro ilegível não é sobrescrito nem depois de usar o app', async () => {
  const bruto = '{"FICTICIO": 2, QUEBRADO';
  const inicial = Object.assign({}, FICTICIOS, { up_universidade_v1: bruto, up_libras_v1: bruto });
  const { ctx, p } = await abrir(inicial, { antes: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('up_quarentena:')) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); };
  } });
  await usar(p);
  await p.evaluate(() => { const b = document.querySelector('[data-es="mod"]'); if (b) b.click(); });
  const st = await armazenado(p);
  assert.equal(st.up_universidade_v1, bruto, 'Universidade: original intacto');
  assert.equal(st.up_libras_v1, bruto, 'Libras: original intacto');
  assert.ok(await p.locator('.up-aviso[data-chave="up_universidade_v1"][data-tipo="ilegivel"]').count() >= 1);
  await ctx.close();
});

test('falha de gravação mostra aviso (não é silenciosa)', async () => {
  const { ctx, p } = await abrir(FICTICIOS, { antes: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'up_universidade_v1' && window.__quebrarGravacao) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); };
  } });
  const antes = (await armazenado(p)).up_universidade_v1;
  await p.evaluate(() => { window.__quebrarGravacao = true; document.querySelector('[data-es="abrir-un"][data-v="M01.U01"]').click(); });
  assert.equal(await p.locator('.up-aviso[data-chave="up_universidade_v1"][data-tipo="gravacao"]').count(), 1);
  assert.equal((await armazenado(p)).up_universidade_v1, antes, 'o último registro bom continua lá');
  await ctx.close();
});

test('cópia das chaves antigas do TriLingua continua funcionando e não apaga as antigas', async () => {
  const antigaIdiomas = JSON.stringify(FICTICIOS.up_idiomas_v2);
  const antigaEstudos = JSON.stringify({ srs: {}, contrib: { 'M01.U01': [{ data: '2000-01-01', agente: 'Estudante', contribuicao: 'FICTICIO-ANTIGO', estado: 'Pendente', destino: 'Caderno' }] } });
  const { ctx, p } = await abrir({ trilingua_state_v2: antigaIdiomas, trilingua_teste_estudos_v2: antigaEstudos });
  const st = await armazenado(p);
  assert.equal(st.trilingua_state_v2, antigaIdiomas, 'chave antiga de idiomas preservada');
  assert.equal(st.trilingua_teste_estudos_v2, antigaEstudos, 'chave antiga de estudos preservada');
  assert.equal(JSON.parse(st.up_idiomas_v2).xp, 4321);
  const u = JSON.parse(st.up_universidade_v1);
  assert.equal(u.migradoDe, 'trilingua_teste_estudos_v2');
  assert.equal(u.contrib['M01.U01'][0].contribuicao, 'FICTICIO-ANTIGO');
  await ctx.close();
});

test('falha temporária de leitura ao abrir: o registro da Universidade não é sobrescrito', async () => {
  const original = JSON.stringify(FICTICIOS.up_universidade_v1);
  const { ctx, p } = await abrir(FICTICIOS, { antes: () => {
    const get = Storage.prototype.getItem; let falhas = 1;
    Storage.prototype.getItem = function (k) { if (k === 'up_universidade_v1' && falhas-- > 0) throw new DOMException('falha', 'UnknownError'); return get.call(this, k); };
  } });
  await usar(p);
  assert.equal((await armazenado(p)).up_universidade_v1, original);
  assert.equal(await p.locator('.up-aviso[data-chave="up_universidade_v1"][data-tipo="indisponivel"]').count(), 1);
  await ctx.close();
});

test('cópia do TriLingua respeita o núcleo: falha de gravação e registro antigo ilegível', async () => {
  const antiga = JSON.stringify(FICTICIOS.up_idiomas_v2);
  // 1) gravação da chave nova falha: a antiga fica, nada é criado e o aviso aparece
  let r = await abrir({ trilingua_state_v2: antiga }, { antes: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'up_idiomas_v2') throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); };
  } });
  let st = await armazenado(r.p);
  assert.equal(st.trilingua_state_v2, antiga);
  assert.equal(st.up_idiomas_v2, undefined);
  assert.equal(await r.p.evaluate(() => window.__trilingua.state.xp), 4321, 'o progresso antigo é usado mesmo sem gravar');
  assert.ok(await r.p.locator('.up-aviso[data-chave="up_idiomas_v2"][data-tipo="gravacao"]').count() >= 1);
  await r.ctx.close();
  // 2) registro antigo ilegível: vai para quarentena, não é copiado para a chave nova e continua no lugar
  const quebrado = '{"xp": 1, QUEBRADO';
  r = await abrir({ trilingua_state_v2: quebrado });
  st = await armazenado(r.p);
  assert.equal(st.trilingua_state_v2, quebrado);
  assert.ok(!st.up_idiomas_v2 || !st.up_idiomas_v2.includes('QUEBRADO'));
  assert.equal(Object.keys(st).filter(k => k.startsWith('up_quarentena:trilingua_state_v2:')).length, 1);
  await r.ctx.close();
});

test('sem falso sucesso: quando a gravação falha, a mensagem diz que não salvou', async () => {
  const { ctx, p } = await abrir(FICTICIOS, { antes: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'up_universidade_v1' && window.__quebrarGravacao) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); };
  } });
  await p.evaluate(() => document.querySelector('[data-es="abrir-un"][data-v="M01.U01"]').click());
  await p.evaluate(() => { window.__quebrarGravacao = true; document.getElementById('ct-c-M01.U01').value = 'FICTICIO-NOVA'; document.querySelector('[data-es="add-contrib"][data-id="M01.U01"]').click(); });
  const msg = await p.evaluate(() => document.getElementById('toast-msg').textContent);
  assert.match(msg, /Não foi salvo/);
  assert.doesNotMatch(msg, /registrada/);
  // com a gravação funcionando, a mensagem normal volta
  await p.evaluate(() => { window.__quebrarGravacao = false; document.getElementById('ct-c-M01.U01').value = 'FICTICIO-NOVA-2'; document.querySelector('[data-es="add-contrib"][data-id="M01.U01"]').click(); });
  assert.equal(await p.evaluate(() => document.getElementById('toast-msg').textContent), 'Contribuição registrada.');
  await ctx.close();
});
