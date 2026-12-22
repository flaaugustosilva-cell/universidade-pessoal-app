// Testes no navegador (Chromium, via Playwright) do backup integral e da restauração segura. Só dados fictícios.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const CHAVES = Object.keys(FICTICIOS);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'up-backup-'));
let srv, nav;
test.before(async () => { srv = await servidor(); nav = await chromium.launch(); });
test.after(async () => { await nav.close(); await srv.fechar(); fs.rmSync(TMP, { recursive: true, force: true }); });

const texto = v => typeof v === 'string' ? v : JSON.stringify(v);
async function abrir(inicial) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('dialog', d => d.dismiss());
  await p.addInitScript(([ini, marcador]) => {
    if (!sessionStorage.getItem(marcador)) { localStorage.clear(); for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, v); sessionStorage.setItem(marcador, '1'); }
  }, [Object.fromEntries(Object.entries(inicial).map(([k, v]) => [k, texto(v)])), 'up-teste-iniciado']);
  await p.goto(srv.url + '#estudar');
  await p.waitForFunction(() => window.__universidade && window.__trilingua && window.UPBackup);
  return { ctx, p, erros };
}
const armazenado = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
const arquivo = (nome, conteudo) => { const f = path.join(TMP, nome); fs.writeFileSync(f, conteudo); return f; };
const abrirCopia = p => p.evaluate(() => { const d = document.querySelector('.up-copia-conta'); if (d && !d.open) d.open = true; });
async function escolher(p, seletor, caminho) {
  await abrirCopia(p);
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click(seletor)]);
  await fc.setFiles(caminho);
}
async function confirmarERecarregar(p) {
  await Promise.all([p.waitForEvent('load'), p.click('[data-upb="confirmar"]')]);
  await p.waitForFunction(() => window.__universidade && window.UPBackup);
}

test('ciclo completo pela tela: salvar backup, restaurar num aparelho vazio, todas as áreas de volta', async () => {
  const a = await abrir(Object.assign({}, FICTICIOS, { 'up_quarentena:up_trilha_v1:2000-01-01T00:00:00.000Z': '{QUEBRADO' }));
  await abrirCopia(a.p);
  const [dl] = await Promise.all([a.p.waitForEvent('download'), a.p.click('.up-copia-conta [data-es="backup"]')]);
  assert.match(dl.suggestedFilename(), /^universidade-pessoal-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const caminho = path.join(TMP, 'completo.json');
  await dl.saveAs(caminho);
  const b = JSON.parse(fs.readFileSync(caminho, 'utf8'));
  assert.equal(b.formato, 'up-backup/1');
  assert.deepEqual(Object.keys(b.registros).sort(), CHAVES.slice().sort());
  assert.ok(b.copias['up_quarentena:up_trilha_v1:2000-01-01T00:00:00.000Z']);
  assert.match(b.integridade.valor, /^[0-9a-f]{64}$/);
  assert.deepEqual(a.erros, []);
  await a.ctx.close();

  const v = await abrir({});
  await escolher(v.p, '[data-es="restaurar"]', caminho);
  await v.p.waitForSelector('[data-upb="previa"] .upb-area', { state: 'attached' });
  assert.equal(await v.p.locator('.upb-area').count(), CHAVES.length); // o app recém-aberto já grava padrões em algumas áreas
  await confirmarERecarregar(v.p);
  const st = await armazenado(v.p);
  for (const k of CHAVES) assert.ok(MARCAS[k](JSON.parse(st[k])), 'marca restaurada em ' + k);
  assert.equal(st['up_quarentena:up_trilha_v1:2000-01-01T00:00:00.000Z'], '{QUEBRADO');
  assert.equal(st.up_restauracao_pendente, undefined);
  assert.ok(Object.keys(st).some(k => k.startsWith('up_pre_restauracao:')), 'cópia prévia guardada');
  assert.equal(await v.p.locator('.up-aviso').count(), 0);
  assert.deepEqual(v.erros, []);
  await v.ctx.close();
});

test('backup antigo da Universidade, restaurado pela área Idiomas com a opção avançada "Trocar": migrado antes de entrar', async () => {
  const antigo = { app: 'universidade-pessoal', exportadoEm: '2000-01-05T00:00:00.000Z', srs: { 'q:u001-e1:0': { ivl: 3, due: 4102444800000, reps: 5 } },
    un: {}, contrib: { 'AULA-001': [{ data: '2000-01-01', contribuicao: 'FICTICIO-A001' }] }, mapas: {}, pratica: {} };
  const { ctx, p, erros } = await abrir(FICTICIOS);
  await p.evaluate(() => { document.querySelector('#mode-switch [data-mode="idiomas"]').click(); });
  await p.click('#lang-nav [data-tab="lessons"]');
  await escolher(p, '[data-rc="restaurar"]', arquivo('antigo-universidade.json', JSON.stringify(antigo)));
  await p.waitForSelector('[data-upb="migracoes"]', { state: 'attached' });
  assert.match(await p.textContent('[data-upb="migracoes"]'), /IDs permanentes/);
  // Opção avançada: "Trocar" fica dentro de "Detalhes" (a decisão automática é juntar).
  assert.equal(await p.isVisible('input[name="upb-modo"]'), false, 'escolha técnica escondida por padrão');
  await p.click('[data-upb="detalhes"] summary');
  await p.check('input[name="upb-modo"][value="substituir"]');
  await confirmarERecarregar(p);
  const st = await armazenado(p);
  const u = JSON.parse(st.up_universidade_v1);
  assert.equal(u.esquema, 2);
  assert.deepEqual(Object.keys(u.srs), ['q:M01.U01:b1:p01']);
  assert.equal(u.srs['q:M01.U01:b1:p01'].reps, 5);
  assert.equal(u.contrib['M01.U01'][0].contribuicao, 'FICTICIO-A001');
  for (const k of CHAVES.filter(k => k !== 'up_universidade_v1')) assert.equal(st[k], texto(FICTICIOS[k]), 'área fora do backup intacta: ' + k);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('arquivo corrompido ou alterado: mensagem clara e nada muda no aparelho', async () => {
  const { ctx, p, erros } = await abrir(FICTICIOS);
  const antes = await armazenado(p);
  const bom = await p.evaluate(async () => JSON.stringify(await window.UPBackup.criar()));
  for (const [nome, conteudo, re] of [['cortado.json', bom.slice(0, 200), /JSON válido/],
    ['alterado.json', bom.replace('FICTICIO-CONTRIB', 'FICTICIO-MUDADO'), /integridade/],
    ['nova.json', bom.replace('"up-backup/1"', '"up-backup/7"'), /mais nova/]]) {
    await escolher(p, '[data-es="restaurar"]', arquivo(nome, conteudo));
    await p.waitForSelector('[data-upb="erros"]');
    assert.match(await p.textContent('[data-upb="erros"]'), re, nome);
    await p.click('[data-upb="fechar"]');
  }
  assert.deepEqual(await armazenado(p), antes);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('recuperar pela tela junta automaticamente: divergências guardadas como conflito, aparelho prevalece, nada some', async () => {
  const doBackup = JSON.parse(JSON.stringify(FICTICIOS));
  doBackup.up_universidade_v1.srs['q:M01.U01:b1:p01'] = { ivl: 30, due: 1, reps: 9 };
  doBackup.up_universidade_v1.srs['q:M01.U01:b1:p02'] = { ivl: 1, due: 2, reps: 1 };
  doBackup.up_recomendacoes_v1.marcas['FICTICIO-REC2'] = 'feito';
  const { ctx, p, erros } = await abrir(FICTICIOS);
  const b = await p.evaluate(async reg => {
    const b = { formato: 'up-backup/1', criadoEm: '2000-08-01T00:00:00.000Z', registros: reg, copias: {} };
    b.integridade = { algoritmo: 'SHA-256', valor: await window.UPBackup.sha256(window.UPBackup.canonico({ registros: b.registros, copias: b.copias })) };
    return JSON.stringify(b);
  }, doBackup);
  await escolher(p, '[data-es="restaurar"]', arquivo('mesclar.json', b));
  await p.waitForSelector('[data-upb="previa"]');
  // Juntar é automático: sem escolha técnica na tela principal.
  assert.equal(await p.isChecked('input[name="upb-modo"][value="mesclar"]'), true);
  await p.waitForSelector('[data-upb="aviso-diferencas"]');
  await p.waitForSelector('.upb-area[data-chave="up_universidade_v1"] [data-conflitos="1"]', { state: 'attached' });
  await confirmarERecarregar(p);
  const st = await armazenado(p);
  const u = JSON.parse(st.up_universidade_v1);
  assert.equal(u.srs['q:M01.U01:b1:p01'].reps, 2);
  assert.equal(u.srs['q:M01.U01:b1:p02'].reps, 1);
  assert.equal(JSON.parse(st.up_recomendacoes_v1).marcas['FICTICIO-REC2'], 'feito');
  assert.ok(MARCAS.up_universidade_v1(u));
  const c = JSON.parse(st.up_conflitos_restauracao);
  assert.equal(c.itens.length, 1);
  assert.equal(c.itens[0].backup.reps, 9);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('restauração interrompida: ao reabrir, o app desfaz antes de carregar as áreas e avisa', async () => {
  // Estado deixado por uma restauração que parou no meio: Trilha e Libras já trocadas, diário presente.
  const copia = 'up_pre_restauracao:2000-09-01T00:00:00.000Z';
  const inicial = Object.assign({}, FICTICIOS, {
    up_trilha_v1: { meta: 10, en: { feitas: {}, erros: {} }, zh: { feitas: {}, erros: {} } }, up_libras_v1: { sinais: {} },
    'up_quarentena:nova:1': 'CRIADA-PELA-RESTAURACAO',
    [copia]: { formato: 'up-pre-restauracao/1', em: '2000-09-01T00:00:00.000Z', anteriores: { up_trilha_v1: texto(FICTICIOS.up_trilha_v1), up_libras_v1: texto(FICTICIOS.up_libras_v1), up_recomendacoes_v1: texto(FICTICIOS.up_recomendacoes_v1) } },
    up_restauracao_pendente: { copia, chaves: ['up_trilha_v1', 'up_libras_v1', 'up_recomendacoes_v1'], criadas: ['up_quarentena:nova:1'], inicio: '2000-09-01T00:00:00.000Z' }
  });
  const { ctx, p, erros } = await abrir(inicial);
  const st = await armazenado(p);
  for (const k of CHAVES) assert.ok(MARCAS[k](JSON.parse(st[k])), 'estado anterior de volta em ' + k);
  assert.equal(st.up_restauracao_pendente, undefined);
  assert.equal(st['up_quarentena:nova:1'], undefined);
  assert.ok(st[copia], 'a cópia prévia continua guardada');
  assert.equal(await p.locator('.up-aviso[data-tipo="informacao"]').count(), 1);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('armazenamento cheio: restauração recusada antes de gravar, nada muda', async () => {
  const { ctx, p, erros } = await abrir(FICTICIOS);
  const outro = JSON.parse(JSON.stringify(FICTICIOS));
  outro.up_libras_v1.sinais['FICTICIO-NOVO'] = { descricao: 'novo' };
  const b = await p.evaluate(async reg => {
    const b = { formato: 'up-backup/1', criadoEm: '2000-10-01T00:00:00.000Z', registros: reg, copias: {} };
    b.integridade = { algoritmo: 'SHA-256', valor: await window.UPBackup.sha256(window.UPBackup.canonico({ registros: b.registros, copias: b.copias })) };
    return JSON.stringify(b);
  }, outro);
  // Enche o armazenamento até o limite do navegador.
  await p.evaluate(() => {
    let tam = 1 << 20, i = 0;
    while (tam >= 16) { try { localStorage.setItem('enchimento-' + i, 'x'.repeat(tam)); i++; } catch (e) { tam = tam >> 1; } }
  });
  const antes = await armazenado(p);
  await escolher(p, '[data-es="restaurar"]', arquivo('cheio.json', b));
  await p.waitForSelector('[data-upb="previa"]');
  await p.click('[data-upb="confirmar"]');
  await p.waitForSelector('[data-upb="falha"]');
  assert.equal(await p.getAttribute('[data-upb="falha"]', 'data-etapa'), 'copia');
  assert.deepEqual(await armazenado(p), antes);
  assert.deepEqual(erros, []);
  await ctx.close();
});

// ---------------------------------------------------------------- revisão final (11/12): diário de restauração
test('diário que não sai no fim: a tela confirma o que foi conferido e a reabertura conclui sem desfazer', async () => {
  const { ctx, p, erros } = await abrir(FICTICIOS);
  const outro = JSON.parse(JSON.stringify(FICTICIOS));
  outro.up_libras_v1.sinais['FICTICIO-NOVO'] = { descricao: 'novo' };
  const b = await p.evaluate(async reg => {
    const b = { formato: 'up-backup/1', criadoEm: '2000-11-01T00:00:00.000Z', registros: reg, copias: {} };
    b.integridade = { algoritmo: 'SHA-256', valor: await window.UPBackup.sha256(window.UPBackup.canonico({ registros: b.registros, copias: b.copias })) };
    return JSON.stringify(b);
  }, outro);
  await escolher(p, '[data-es="restaurar"]', arquivo('diario.json', b));
  await p.waitForSelector('[data-upb="confirmar"]');
  await p.evaluate(() => { const r = Storage.prototype.removeItem; Storage.prototype.removeItem = function (k) { if (k === 'up_restauracao_pendente') throw new Error('recusado'); return r.call(this, k); }; });
  await Promise.all([p.waitForEvent('load'), p.click('[data-upb="confirmar"]')]);
  await p.waitForFunction(() => window.__universidade && window.UPBackup);
  const st = await armazenado(p);
  assert.equal(st.up_restauracao_pendente, undefined, 'a reabertura limpou o diário');
  assert.equal(JSON.parse(st.up_libras_v1).sinais['FICTICIO-NOVO'].descricao, 'novo', 'a restauração concluída foi mantida');
  assert.equal(await p.locator('.up-aviso').count(), 0);
  assert.deepEqual(erros, []);
  await ctx.close();
});

test('recuperação incompleta que não pode ser desfeita: aviso simples e nenhuma gravação durante o uso', async () => {
  const inicial = Object.assign({}, FICTICIOS, {
    up_restauracao_pendente: { versao: 2, copia: 'up_pre_restauracao:sumiu', chaves: ['up_trilha_v1'], criadas: [], alvo: { up_trilha_v1: '1:0' } }
  });
  const { ctx, p, erros } = await abrir(inicial);
  const antes = await armazenado(p);
  await p.waitForSelector('.up-aviso[data-tipo="restauracao"]');
  assert.match(await p.textContent('.up-aviso[data-tipo="restauracao"]'), /nada será salvo/);
  // Usa o app e tenta registrar coisas em várias áreas.
  await p.evaluate(async () => {
    const espera = () => new Promise(r => setTimeout(r, 60));
    const clica = s => { const e = document.querySelector(s); if (e) e.click(); };
    for (const t of ['exercicios', 'aulas', 'materiais', 'caderno']) { window.__universidade.irPara(t === 'caderno' ? 'trilha' : t); await espera(); }
    clica('#mode-switch [data-mode="idiomas"]'); await espera();
    for (const t of ['trilha', 'vocab', 'lessons']) { clica(`#lang-nav [data-tab="${t}"]`); await espera(); }
    clica('[data-rc="marca"]'); await espera();
    clica('#mode-switch [data-mode="estudos"]'); await espera();
  });
  assert.deepEqual(await armazenado(p), antes, 'nada foi gravado');
  assert.deepEqual(erros, []);
  await ctx.close();
});
