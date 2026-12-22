// Migração para IDs permanentes no navegador: cópia prévia, validação, interrupção, reordenação e reversão. Dados fictícios.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS } = require('./apoio');

let srv, nav;
test.before(async () => { srv = await servidor(); nav = await chromium.launch(); });
test.after(async () => { await nav.close(); await srv.fechar(); });

// Registro no formato antigo (esquema 1, IDs por posição e por texto), como estava no aparelho em 90aa013.
const ANTIGO = {
  mode: 'estudos', tab: 'caderno',
  srs: { 'q:M01.U01:b1:0': { ivl: 3, due: 4102444800000, reps: 2 }, 'q:M01.U03:b1:4': { ivl: 8, due: 4102444800000, reps: 5 }, 'g:Ceticismo': { ivl: 1, due: 4102444800000, reps: 1 } },
  un: { 'M01.U01': { aval: {}, conclusao: { data: '2000-01-02' }, revisoes: [], passo: 0, proxima: '2000-01-03' } },
  contrib: { 'M01.U01': [{ data: '2000-01-01', agente: 'Estudante', contribuicao: 'FICTICIO-CONTRIB', estado: 'Pendente', destino: 'Caderno' }] }
};
const ANTIGO_TXT = JSON.stringify(ANTIGO);

async function abrir(inicial, { antes, rota } = {}) {
  const ctx = await nav.newContext();
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  if (rota) await p.route(rota.padrao, rota.fn);
  await p.addInitScript(ini => { if (!sessionStorage.getItem('ini')) { localStorage.clear(); for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, v); sessionStorage.setItem('ini', '1'); } }, inicial);
  if (antes) await p.addInitScript(antes);
  await p.goto(srv.url + '#estudar');
  await p.waitForFunction(() => window.__universidade);
  return { ctx, p, erros };
}
const st = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
const copias = o => Object.keys(o).filter(k => k.startsWith('up_pre_migracao:up_universidade_v1:'));

test('registro antigo é convertido, com cópia prévia idêntica e relatório da migração', async () => {
  const { ctx, p, erros } = await abrir({ up_universidade_v1: ANTIGO_TXT });
  const s = await st(p), u = JSON.parse(s.up_universidade_v1);
  assert.equal(u.esquema, 2);
  assert.deepEqual(u.srs['q:M01.U01:b1:p01'], ANTIGO.srs['q:M01.U01:b1:0']);
  assert.deepEqual(u.srs['q:M01.U03:b1:p05'], ANTIGO.srs['q:M01.U03:b1:4']);
  assert.deepEqual(u.srs['g:M01.U01:ceticismo'], ANTIGO.srs['g:Ceticismo']);
  assert.equal(u.srs['q:M01.U01:b1:0'], undefined);
  assert.deepEqual(u.un, ANTIGO.un);
  assert.deepEqual(u.contrib, ANTIGO.contrib);
  const c = copias(s);
  assert.equal(c.length, 1);
  assert.equal(s[c[0]], ANTIGO_TXT, 'cópia prévia idêntica ao registro original');
  const m = u.migracoes.find(x => x.tipo === 'ids-permanentes');
  assert.equal(m.convertidos, 3);
  assert.equal(m.copia, c[0]);
  // o cartão com o progresso é o mesmo de antes (mesma pergunta)
  const card = await p.evaluate(() => window.__universidade.allCards().find(c => c.id === 'q:M01.U01:b1:p01').frente);
  assert.match(card, /percepção e interpretação/);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('cadeia completa: registro da antiga Aula 001 chega aos IDs permanentes', async () => {
  const aula001 = JSON.stringify({ srs: { 'q:u001-e2:5': { ivl: 9, due: 4102444800000, reps: 4 } } });
  const { ctx, p } = await abrir({ up_universidade_v1: aula001 });
  const u = JSON.parse((await st(p)).up_universidade_v1);
  assert.deepEqual(u.srs, { 'q:M01.U02:b1:p06': { ivl: 9, due: 4102444800000, reps: 4 } });
  await ctx.close();
});

test('reordenar perguntas no arquivo da unidade não troca o progresso de pergunta', async () => {
  const rota = { padrao: '**/dados/unidades/M01.U01.js*', fn: async r => {
    const res = await r.fetch(); let s = await res.text();
    const a = s.indexOf('{\n        "id": "p01"'), b = s.indexOf('{\n        "id": "p02"'), c = s.indexOf('{\n        "id": "p03"');
    s = s.slice(0, a) + s.slice(b, c) + s.slice(a, b) + s.slice(c); // p02 passa à frente de p01
    r.fulfill({ response: res, body: s });
  } };
  const { ctx, p } = await abrir({ up_universidade_v1: ANTIGO_TXT }, { rota });
  const r = await p.evaluate(() => { const U = window.__universidade; const c = U.allCards().filter(c => c.aulaId === 'M01.U01:b1' && c.tipo === 'Pergunta'); return { primeira: c[0].id, frente: c.find(x => x.id === 'q:M01.U01:b1:p01').frente, reps: U.S.srs['q:M01.U01:b1:p01'].reps }; });
  assert.equal(r.primeira, 'q:M01.U01:b1:p02', 'a ordem mudou de fato');
  assert.match(r.frente, /percepção e interpretação/, 'o progresso continua ligado à mesma pergunta');
  assert.equal(r.reps, 2);
  await ctx.close();
});

test('interrupção: se a gravação da migração falhar, o original fica e a migração é refeita depois', async () => {
  const quebra = () => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'up_universidade_v1' && !sessionStorage.getItem('voltou')) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); }; };
  const { ctx, p } = await abrir({ up_universidade_v1: ANTIGO_TXT }, { antes: quebra });
  let s = await st(p);
  assert.equal(s.up_universidade_v1, ANTIGO_TXT, 'original intacto');
  assert.equal(copias(s).length, 1, 'cópia prévia já feita');
  assert.equal(await p.locator('.up-aviso[data-chave="up_universidade_v1"][data-tipo="gravacao"]').count(), 1);
  await p.evaluate(() => sessionStorage.setItem('voltou', '1'));
  await p.reload(); await p.waitForFunction(() => window.__universidade);
  s = await st(p);
  assert.equal(JSON.parse(s.up_universidade_v1).esquema, 2);
  assert.equal(copias(s).length, 1, 'não duplica a cópia prévia');
  await ctx.close();
});

test('sem espaço para a cópia prévia: não migra, não grava e avisa', async () => {
  const quebra = () => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('up_pre_migracao:')) throw new DOMException('cheio', 'QuotaExceededError'); return set.call(this, k, v); }; };
  const { ctx, p } = await abrir({ up_universidade_v1: ANTIGO_TXT }, { antes: quebra });
  await p.evaluate(() => { document.querySelector('[data-es="abrir-un"][data-v="M01.U01"]').click(); });
  const s = await st(p);
  assert.equal(s.up_universidade_v1, ANTIGO_TXT);
  assert.equal(await p.locator('.up-aviso[data-chave="up_universidade_v1"][data-tipo="migracao"]').count(), 1);
  await ctx.close();
});

test('registro já no formato novo não é tocado nem copiado', async () => {
  const novo = JSON.stringify(FICTICIOS.up_universidade_v1);
  const { ctx, p } = await abrir({ up_universidade_v1: novo });
  const s = await st(p);
  assert.equal(copias(s).length, 0);
  assert.deepEqual(JSON.parse(s.up_universidade_v1).srs, FICTICIOS.up_universidade_v1.srs);
  await ctx.close();
});

test('depois de uma reversão: progresso feito com IDs antigos é convertido sem sobrescrever o novo', async () => {
  // Simula: migrado (p01 com 2 reps), versão antiga usada de novo criou "q:M01.U01:b1:0" e "q:M01.U01:b1:1".
  const misto = { esquema: 2, srs: { 'q:M01.U01:b1:p01': { ivl: 3, due: 1, reps: 2 }, 'q:M01.U01:b1:0': { ivl: 1, due: 2, reps: 1 }, 'q:M01.U01:b1:1': { ivl: 4, due: 3, reps: 3 } } };
  const { ctx, p } = await abrir({ up_universidade_v1: JSON.stringify(misto) });
  const u = JSON.parse((await st(p)).up_universidade_v1);
  assert.deepEqual(u.srs['q:M01.U01:b1:p01'], { ivl: 3, due: 1, reps: 2 }, 'o progresso novo não foi sobrescrito');
  assert.deepEqual(u.srs['q:M01.U01:b1:p02'], { ivl: 4, due: 3, reps: 3 }, 'o feito na versão antiga foi convertido');
  assert.deepEqual(u.srsConflitos['q:M01.U01:b1:0'][0].valor, { ivl: 1, due: 2, reps: 1 }, 'o conflito ficou guardado');
  await ctx.close();
});

test('item aposentado ("obsoleto") sai dos cartões, mas o progresso dele continua guardado', async () => {
  const rota = { padrao: '**/dados/unidades/M01.U01.js*', fn: async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()).replace('"id": "p01",', '"id": "p01", "obsoleto": true,') }); } };
  const { ctx, p } = await abrir({ up_universidade_v1: ANTIGO_TXT }, { rota });
  const r = await p.evaluate(() => ({ ids: window.__universidade.allCards().map(c => c.id), reps: JSON.parse(localStorage.getItem('up_universidade_v1')).srs['q:M01.U01:b1:p01'].reps }));
  assert.ok(!r.ids.includes('q:M01.U01:b1:p01'));
  assert.ok(r.ids.includes('q:M01.U01:b1:p02'));
  assert.equal(r.reps, 2);
  await ctx.close();
});

test('várias reversões seguidas: nada se perde e os conflitos se acumulam sem duplicar', async () => {
  const { ctx, p } = await abrir({ up_universidade_v1: ANTIGO_TXT });
  for (const reps of [10, 11, 10]) {
    // a "versão anterior" grava progresso no ID antigo e o app novo é reaberto
    await p.evaluate(rp => { const o = JSON.parse(localStorage.getItem('up_universidade_v1')); o.srs['q:M01.U01:b1:0'] = { ivl: 1, due: 1, reps: rp }; localStorage.setItem('up_universidade_v1', JSON.stringify(o)); }, reps);
    await p.reload(); await p.waitForFunction(() => window.__universidade);
  }
  const s = await st(p), u = JSON.parse(s.up_universidade_v1);
  assert.deepEqual(u.srs['q:M01.U01:b1:p01'], ANTIGO.srs['q:M01.U01:b1:0'], 'o progresso no ID novo nunca foi sobrescrito');
  assert.deepEqual(u.srsConflitos['q:M01.U01:b1:0'].map(c => c.valor.reps), [10, 11]);
  assert.equal(u.migracoes.filter(m => m.tipo === 'ids-permanentes').length, 3);
  assert.equal(copias(s).length, 4, 'uma cópia prévia antes de cada uma das 4 migrações (estados diferentes)');
  assert.deepEqual(u.contrib, ANTIGO.contrib);
  await ctx.close();
});
