'use strict';
// Q2.0: o botão Q identifica área, unidade, etapa e atividade abertas. Só leitura local: nada sai, nada é gravado.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS } = require('./apoio');

async function abrir(nav, srv) {
  const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
  await p.addInitScript(ini => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1');
    for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
  }, FICTICIOS);
  const externos = [];
  await p.route('**/*', rota => rota.request().url().startsWith(srv.url) ? rota.continue() : (externos.push(rota.request().url()), rota.abort()));
  await p.goto(srv.url + '#estudar');
  return { p, externos };
}
const tudo = p => p.evaluate(() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
async function onde(p) {
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  const t = await p.locator('#up-q #onde').innerText();
  const aula = await p.locator('#up-q #aula').evaluate(s => s.options[s.selectedIndex].text);
  await p.locator('#up-q #fechar').click();
  return { t, aula };
}

test('Q2.0: M01.U03 — Lógica e argumentação aberta em Aulas aparece no Q e vira a aula do Q', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, externos } = await abrir(nav, srv);
    await p.evaluate(() => window.__universidade.irPara('aulas'));
    const idx = await p.locator('[data-es="escolher-aula"] option').evaluateAll(os => os.findIndex(o => o.textContent.startsWith('M01.U03')));
    assert.ok(idx >= 0, 'M01.U03 existe nas Aulas');
    await p.selectOption('[data-es="escolher-aula"]', { index: idx });
    const antes = await tudo(p);  // a navegação já grava a aba aberta (desde antes do Q2.0); abrir o Q não grava nada
    const { t, aula } = await onde(p);
    assert.match(t, /^Você está em: Aulas › M01\.U03 · Lógica e argumentação › /);
    assert.match(aula, /^M01\.U03/);
    const c = await p.evaluate(() => window.UPContexto.atual());
    assert.equal(c.area, 'Aulas'); assert.equal(c.unidade, 'M01.U03'); assert.match(c.etapaId, /^M01\.U03:/);
    assert.deepEqual(Object.keys(c).sort(), ['area', 'atividade', 'avaliacao', 'etapa', 'etapaId', 'titulo', 'unidade']);
    assert.equal(await tudo(p), antes, 'abrir o Q e ler o contexto não mudou nenhum registro');
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q2.0: Caderno, Exercícios, Biblioteca e Idiomas', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, externos } = await abrir(nav, srv);
    const antesTudo = await tudo(p);
    await p.click('[data-es-tab="trilha"]');
    assert.match((await onde(p)).t, /^Você está em: Caderno/);
    await p.evaluate(() => window.__universidade.irPara('exercicios'));
    assert.match((await onde(p)).t, /^Você está em: Exercícios › /);
    await p.click('[data-es-tab="materiais"]');
    assert.match((await onde(p)).t, /^Você está em: Biblioteca/);
    await p.click('#mode-switch [data-mode="idiomas"]');
    const c = await p.evaluate(() => window.UPContexto.atual());
    assert.equal(c.area, 'Idiomas');
    await p.click('#mode-switch [data-mode="estudos"]');
    // A navegação grava a aba aberta (já era assim antes do Q2.0); o Q2.0 não acrescenta nenhuma gravação:
    const reg = JSON.parse(antesTudo).filter(([k]) => k !== 'up_universidade_v1');
    const depois = JSON.parse(await tudo(p)).filter(([k]) => k !== 'up_universidade_v1');
    assert.deepEqual(depois, reg);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q2.0: o contexto é só leitura, sem dados do estudante, e não pode ser trocado por outro script', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p } = await abrir(nav, srv);
    const r = await p.evaluate(() => {
      const a = window.UPContexto.atual();
      let mudou = true;
      try { 'use strict'; a.unidade = 'X'; } catch (e) {}
      mudou = window.UPContexto.atual().unidade === 'X';
      let trocou = true;
      try { window.UPContexto = { atual: () => ({ area: 'FALSO' }) }; } catch (e) {}
      trocou = window.UPContexto.atual().area === 'FALSO';
      return { congelado: Object.isFrozen(a), mudou, trocou, texto: JSON.stringify(a) };
    });
    assert.equal(r.congelado, true); assert.equal(r.mudou, false); assert.equal(r.trocou, false);
    assert.doesNotMatch(r.texto, /FICTICIO|4321|xp|srs|revis|contrib|nota/i);
  } finally { await nav?.close(); await srv.fechar(); }
});
