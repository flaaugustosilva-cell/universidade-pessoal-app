'use strict';
// 22/12/2026 (pedido do Flavio): só a Trilha na Universidade e nos Idiomas, sem abas e sem o botão Q flutuante.
// Revisões, aulas e materiais continuam no app e se abrem de dentro da Trilha; nada do que foi salvo muda.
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

test('Sem abas e sem botão Q: na Universidade e nos Idiomas só existe a Trilha', () => comApp(FICTICIOS, async p => {
  assert.equal(await p.locator('#es-nav, #lang-nav, [data-es-tab], .nav-btn, #up-q #abrir').count(), 0);
  assert.equal(await p.locator('#areas button').count(), 3, 'Conversa, Universidade e Idiomas continuam');
  await p.click('#mode-switch [data-mode="idiomas"]');
  assert.equal(await p.locator('#lang-row button').count(), 3, 'Inglês, Mandarim e Libras continuam');
  assert.ok(await p.locator('.tl-caminho').isVisible());
  for (const l of ['zh', 'libras', 'en']) await p.click(`#lang-row [data-up-lang="${l}"]`);
  assert.ok(await p.locator('.tl-caminho').isVisible());
}));

test('Universidade: revisões vencidas e materiais se abrem na Trilha e voltam para ela', () => comApp(VENCIDO, async p => {
  await p.click('#mode-switch [data-mode="estudos"]');
  assert.match(await p.textContent('.up-devidas'), /1 cartão/);
  await p.click('.up-devidas [data-es="revisar-etapa"]');
  assert.ok(await p.locator('.es-flash').isVisible(), 'abre direto no cartão vencido');
  await p.click('.up-voltar'); assert.ok(await naTrilha(p));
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

test('Universidade: sem nada vencido o cartão de revisão não aparece', () => comApp({}, async p => {
  assert.equal(await p.locator('.up-devidas').count(), 0);
}));

test('Idiomas: revisar palavras e aulas se abrem na Trilha e voltam para ela', () => comApp(FICTICIOS, async p => {
  await p.click('#mode-switch [data-mode="idiomas"]');
  assert.equal(await p.locator('.tl-revisar').count(), 0, 'nada vencido, sem cartão');
  await p.evaluate(() => { const T = window.__trilingua, id = T.LESSONS[0].vocab.find(v => T.VOCAB[v].en); T.state.srs[id + ':en'] = { ef: 2.5, int: 1, reps: 1, lapses: 0, due: 1, last: 1 }; T.renderMain(); });
  assert.match(await p.textContent('.tl-revisar'), /Revisar 1 palavra/);
  await p.click('.tl-revisar');
  assert.ok(await p.locator('.tl-sessao [data-rv]').first().isVisible());
  await p.click('.up-voltar'); assert.ok(await p.locator('.tl-caminho').isVisible());
  await p.click('.tl-mais [data-v="lessons"]');
  assert.ok(await p.locator('.rc-item').first().isVisible());
  await p.click('#mode-switch [data-mode="idiomas"]');
  assert.ok(await p.locator('.tl-caminho').isVisible(), 'tocar em Idiomas de novo volta à Trilha');
}));

for (const tab of ['materiais', 'exercicios', 'aulas', 'revisar']) {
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

test('Bordas do Android: o App não impõe mais o roxo e ocupa a tela de ponta a ponta', () => {
  const m = JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.theme_color, undefined, 'sem cor fixa, a barra do Android segue o modo claro ou escuro do aparelho');
  assert.match(fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8'), /name="viewport" content="[^"]*viewport-fit=cover"/);
});
