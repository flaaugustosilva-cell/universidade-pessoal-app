'use strict';
// 22/12/2026 (pedido do Flavio): só as abas Trilha e Revisar na Universidade e nos Idiomas, sem o botão Q flutuante.
// Aulas e materiais continuam no app e se abrem de dentro da Trilha; nada do que foi salvo muda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS, RAIZ } = require('./apoio');

async function comApp(dados, corpo) {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({ viewport: { width: 390, height: 800 } });
    const erros = []; p.on('pageerror', e => erros.push(e.message)); p.setDefaultTimeout(7000);
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : r.abort());
    await p.addInitScript(ini => {
      if (sessionStorage.getItem('iniciado')) return;
      sessionStorage.setItem('iniciado', '1');
      for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
    }, dados);
    await p.goto(srv.url + '#estudar');
    await p.waitForFunction(() => window.__universidade && window.__trilha && window.UPQ);
    await corpo(p, srv);
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
}
const naTrilha = p => p.locator('.up-hoje').isVisible();
const VENCIDO = Object.assign({}, FICTICIOS, { up_universidade_v1: Object.assign({}, FICTICIOS.up_universidade_v1, { srs: { 'q:M01.U01:b1:p01': { ivl: 3, due: 1, reps: 2 } } }) });
const visiveis = (p, sel) => p.locator(sel + ':visible').allInnerTexts().then(l => l.map(t => t.trim()));

test('Só Trilha e Revisar, na Universidade e nos Idiomas, e sem o botão Q', () => comApp(FICTICIOS, async p => {
  assert.equal(await p.locator('#up-q #abrir').count(), 0);
  assert.deepEqual(await visiveis(p, '.up-abas button'), ['Trilha', 'Revisar']);
  assert.equal(await p.locator('#es-nav [data-es-tab="trilha"]').getAttribute('aria-current'), 'page');
  assert.equal(await p.locator('#areas button').count(), 3, 'Conversa, Universidade e Idiomas continuam');
  await p.click('#mode-switch [data-mode="idiomas"]');
  assert.deepEqual(await visiveis(p, '.up-abas button'), ['Trilha', 'Revisar']);
  assert.equal(await p.locator('#lang-row button').count(), 3, 'Inglês, Mandarim e Libras continuam');
  for (const l of ['zh', 'libras', 'en']) await p.click(`#lang-row [data-up-lang="${l}"]`);
  assert.ok(await p.locator('.tl-caminho').isVisible());
}));

test('Universidade: a aba Revisar abre o cartão vencido, e os materiais se abrem na Trilha e voltam para ela', () => comApp(VENCIDO, async p => {
  await p.click('#es-nav [data-es-tab="revisar"]');
  assert.ok(await p.locator('.es-flash').isVisible());
  assert.equal(await p.locator('#es-nav [data-es-tab="revisar"]').getAttribute('aria-current'), 'page');
  await p.reload(); await p.waitForFunction(() => window.__universidade);
  assert.ok(await p.locator('.es-flash').isVisible(), 'recarregar mantém a aba Revisar');
  await p.click('#es-nav [data-es-tab="trilha"]'); assert.ok(await naTrilha(p));
  const un = p.locator('details.up-tu[data-un="M01.U03"]');
  await un.locator('> summary').click();
  await un.getByRole('button', { name: 'Materiais da unidade' }).click();
  assert.ok(await p.locator('[data-obra]:visible').count() > 0);
  assert.equal(await p.evaluate(() => window.__universidade.S.matUn), 'M01.U03');
  await p.click('.up-voltar'); assert.ok(await naTrilha(p));
  await p.getByRole('button', { name: 'Todos os materiais' }).click();
  assert.equal(await p.evaluate(() => window.__universidade.S.matUn), '');
  await p.click('#mode-switch [data-mode="estudos"]');
  assert.ok(await naTrilha(p), 'tocar em Universidade de novo volta à Trilha');
}));

test('Idiomas: a aba Revisar abre os cartões, e as aulas se abrem na Trilha e voltam para ela', () => comApp(FICTICIOS, async p => {
  await p.click('#mode-switch [data-mode="idiomas"]');
  await p.click('#lang-nav [data-tab="vocab"]');
  assert.ok(await p.locator('.tl-sessao [data-rv]').first().isVisible());
  await p.click('#lang-nav [data-tab="trilha"]'); assert.ok(await p.locator('.tl-caminho').isVisible());
  await p.click('.tl-mais [data-v="lessons"]');
  assert.ok(await p.locator('.rc-item').first().isVisible());
  await p.click('.up-voltar'); assert.ok(await p.locator('.tl-caminho').isVisible());
  await p.click('#lang-nav [data-tab="vocab"]'); await p.click('#mode-switch [data-mode="idiomas"]');
  assert.ok(await p.locator('.tl-caminho').isVisible(), 'tocar em Idiomas de novo volta à Trilha');
}));

for (const tab of ['materiais', 'exercicios', 'aulas']) {
  test(`Quem parou na antiga aba "${tab}" reabre na Trilha, com tudo o que estava salvo`, () =>
    comApp(Object.assign({}, FICTICIOS, { up_universidade_v1: Object.assign({}, FICTICIOS.up_universidade_v1, { tab }) }), async p => {
      assert.ok(await naTrilha(p));
      for (const [k, f] of Object.entries(MARCAS)) assert.ok(f(JSON.parse(await p.evaluate(x => localStorage.getItem(x), k))), k);
    }));
}

test('Perguntar sobre a aula, a etapa e a unidade abre o QUANTUM no lugar certo; na avaliação não há botão', () => comApp({}, async p => {
  const abriu = async re => { assert.match(await p.locator('#up-q #onde').innerText(), re); await p.locator('#up-q #fechar').click(); };
  await p.click('.up-hero button');
  await p.getByRole('button', { name: 'Perguntar sobre esta etapa' }).click(); await abriu(/M01\.U01/);
  const aval = await p.evaluate(() => { const U = window.__universidade; for (const b of Object.values(window.UP_PERCURSOS || {})) { const s = (b.passos || []).find(x => x.tipo === 'avaliacao'); if (s) { U.S.pcUn = b.codigo; U.S.pcPasso = s.id; U.irPara('percurso'); return s.titulo; } } return ''; });
  assert.ok(aval && (await p.textContent('.pc-passo h2')) === aval, 'etapa de avaliação aberta');
  assert.equal(await p.getByRole('button', { name: /Perguntar/ }).count(), 0);
  await p.evaluate(() => window.__universidade.irPara('aulas'));
  await p.locator('[data-aula-un]:visible').getByRole('button', { name: 'Perguntar sobre esta aula' }).click(); await abriu(/Aulas › M01/);
  await p.locator('[data-aula-un]:visible [data-es="abrir-un"]').click();
  await p.getByRole('button', { name: 'Perguntar sobre a unidade' }).click(); await abriu(/M01/);
}));

test('Bordas do Android: a faixa do sistema usa a mesma cor da barra do App no modo escuro', () => {
  const m = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.webmanifest'), 'utf8')), pagina = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  const escuro = pagina.match(/:root\.dark \{[^}]*--q-sup:(#[0-9a-f]{6})/)[1];
  assert.equal(m.theme_color, escuro);
  assert.equal(m.background_color, escuro);
  assert.match(pagina, /name="viewport" content="[^"]*viewport-fit=cover"/);
});
