'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor } = require('./apoio');

test('Caderno compacto, aula da unidade e busca na biblioteca sem rede externa', async () => {
  const srv = await servidor();
  let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage();
    const erros = [];
    p.on('pageerror', e => erros.push(e.message));
    p.setDefaultTimeout(7000);
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : r.abort());
    await p.goto(srv.url + '#estudar');
    for (const width of [320, 390, 1024]) {
      await p.setViewportSize({width, height:780});
      const q = await p.locator('#up-q #abrir').boundingBox();
      const fim = await p.locator('#mode-switch [data-mode="idiomas"]').boundingBox();
      assert.ok(fim.x + fim.width <= q.x);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    // Etapa 03: "Continuar" leva à próxima etapa da trilha (o estudo começa em M01.U01).
    await p.click('.up-hero button');
    assert.equal(await p.locator('.pc-passo .es-tag').first().textContent(), 'Etapa 1 de 7');
    assert.match(await p.textContent('.pc-passo > small'), /M01\.U01 · piloto · u01-diagnostico/);
    await p.click('[data-es-tab="trilha"]');
    await p.click('details[data-un="M01.U03"] > summary'); // P2: a unidade se abre na própria Trilha
    await p.click('details[data-un="M01.U03"] [data-es="abrir-un"]');
    await p.click('[data-es="ir-aulas"]');
    assert.equal(await p.locator('[data-aula-un]:visible').getAttribute('data-aula-un'), 'M01.U03');
    await p.selectOption('[data-es="escolher-aula"]', {index:1});
    assert.equal(await p.locator('[data-aula-un]:visible').count(), 1);
    await p.click('[data-es-tab="trilha"]'); // P2: a Trilha já volta à lista de módulos
    await p.locator('summary').filter({hasText:'Caderno do módulo'}).first().click();
    await p.locator('summary').filter({hasText:/^Glossário/}).first().click();
    await p.fill('[data-es="busca"]','zzzzinexistente');
    assert.ok(await p.locator('.es-none').first().isVisible());
    await p.click('[data-es-tab="materiais"]');
    await p.fill('[data-es="procurar-obra"]','metodo cientifico');
    assert.ok(await p.locator('[data-obra]:visible').count() > 0);
    await p.selectOption('[data-es="matfiltro"]', 'Texto');
    assert.equal(await p.inputValue('[data-es="procurar-obra"]'), 'metodo cientifico');
    await p.fill('[data-es="procurar-obra"]','zzzzinexistente');
    assert.equal(await p.locator('[data-obra]:visible').count(), 0);
    assert.equal(await p.locator('[data-es="backup"]').count(), 0, 'a cópia dos estudos fica só no Caderno');
    await p.click('[data-es="novo-material"]');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'nm-titulo');
    // Mesmo título nas duas áreas; o selo de dias e XP repetido no topo não aparece
    await p.click('#mode-switch [data-mode="idiomas"]');
    assert.equal(await p.textContent('#app-title'), 'Quantum');
    assert.equal(await p.locator('#lang-controls').isVisible(), false);
    await p.click('#mode-switch [data-mode="estudos"]');
    assert.equal(await p.textContent('#app-title'), 'Quantum');
    assert.equal(await p.title(), 'Quantum');
    // Caderno: a unidade em estudo vem da trilha (Etapa 03: M01.U01); a aula traz o roteiro de estudo (PELA), recolhido
    await p.click('[data-es-tab="trilha"]');
    assert.match(await p.textContent('.up-hero .up-label'), /M01\.U01/);
    await p.evaluate(() => window.__universidade.irPara('aulas'));
    const pela = p.locator('[data-aula-un]:visible .up-pela');
    assert.equal(await pela.count(), 1);
    assert.equal(await pela.evaluate(d => d.open), false);
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Lição de idiomas em modo foco: só a lição na tela, Continuar à vista e lição preservada ao trocar de área', async () => {
  const srv = await servidor();
  let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({viewport:{width:390, height:700}});
    const erros = [];
    p.on('pageerror', e => erros.push(e.message));
    p.setDefaultTimeout(7000);
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : r.abort());
    await p.goto(srv.url + '#estudar');
    await p.click('#mode-switch [data-mode="idiomas"]');
    for (const b of await p.locator('#lang-row button').all()) assert.ok((await b.boundingBox()).height >= 44);
    // "Começar" não encosta na faixa da unidade
    const faixa = await p.locator('.tl-banner').first().boundingBox();
    const comecar = await p.locator('.tl-comecar').boundingBox();
    assert.ok(comecar.y >= faixa.y + faixa.height, 'Começar sobre a faixa da unidade');
    await p.click('.tl-no.atual');
    assert.ok(await p.locator('.tl-sessao').isVisible());
    for (const sel of ['#lang-nav', '#lang-row', '#up-q #abrir']) assert.equal(await p.locator(sel).isVisible(), false, sel);
    // Responde errado de propósito (abre "Como pronunciar") e confere que o Continuar ficou à vista
    // A ordem das questões é sorteada: se a primeira não for de alternativas, sai (sem confirmação na 1ª) e recomeça.
    let respondeu = false;
    for (let i = 0; i < 25 && !respondeu; i++) {
      const ops = p.locator('.tl-op:not([disabled])');
      if (await ops.count()) { await ops.last().click(); await p.click('[data-tl="verificar"]'); respondeu = true; }
      else { await p.click('.tl-x'); await p.click('.tl-no.atual'); }
    }
    assert.ok(respondeu, 'nenhuma lição começou com questão de alternativas');
    const cont = p.locator('[data-tl="continuar"]');
    await p.waitForTimeout(600);
    const bc = await cont.boundingBox();
    assert.ok(bc.y + bc.height <= (await p.locator('#areas').boundingBox()).y + 1, 'Continuar atrás da barra ou fora da tela');
    await cont.click();
    assert.equal(await p.evaluate(() => scrollY), 0);
    // Ir para a Universidade no meio da lição: o botão Q volta e a lição continua ao retornar
    await p.click('#mode-switch [data-mode="estudos"]');
    assert.ok(await p.locator('#up-q #abrir').isVisible());
    await p.click('#mode-switch [data-mode="idiomas"]');
    assert.ok(await p.locator('.tl-sessao').isVisible());
    // Sair pelo ✕ (com confirmação) devolve a barra de baixo
    p.once('dialog', d => d.accept());
    await p.click('.tl-x');
    assert.ok(await p.locator('#lang-nav').isVisible());
    assert.ok(await p.locator('#up-q #abrir').isVisible());
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});
