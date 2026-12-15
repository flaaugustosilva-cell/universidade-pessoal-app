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
    await p.goto(srv.url);
    for (const width of [320, 390, 1024]) {
      await p.setViewportSize({width, height:780});
      const q = await p.locator('#up-q #abrir').boundingBox();
      const fim = await p.locator('[data-es-tab="materiais"]').boundingBox();
      assert.ok(fim.x + fim.width <= q.x);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await p.click('.up-hero button');
    await p.click('[data-es="ir-aulas"]');
    assert.equal(await p.locator('[data-aula-un]:visible').getAttribute('data-aula-un'), 'M01.U03');
    await p.selectOption('[data-es="escolher-aula"]', {index:1});
    assert.equal(await p.locator('[data-aula-un]:visible').count(), 1);
    await p.click('[data-es-tab="caderno"]');
    await p.click('[data-es="fechar-un"]');
    await p.locator('summary').filter({hasText:'Glossário'}).first().click();
    await p.fill('[data-es="busca"]','zzzzinexistente');
    assert.ok(await p.locator('.es-none').first().isVisible());
    await p.click('[data-es-tab="materiais"]');
    await p.fill('[data-es="procurar-obra"]','metodo cientifico');
    assert.ok(await p.locator('[data-obra]:visible').count() > 0);
    await p.selectOption('[data-es="matfiltro"]', 'Texto');
    assert.equal(await p.inputValue('[data-es="procurar-obra"]'), 'metodo cientifico');
    await p.fill('[data-es="procurar-obra"]','zzzzinexistente');
    assert.equal(await p.locator('[data-obra]:visible').count(), 0);
    await p.click('[data-es="novo-material"]');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'nm-titulo');
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});
