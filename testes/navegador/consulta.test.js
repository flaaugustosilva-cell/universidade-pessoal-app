'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

test('Q encontra aulas sem rede e preserva os cinco registros do aparelho', async () => {
  const srv = await servidor();
  let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({viewport:{width:360,height:740}});
    await p.addInitScript(ini => {
      for (const [k,v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
    }, FICTICIOS);
    await p.goto(srv.url + '#estudar');
    await p.context().setOffline(true);
    const dados = () => p.evaluate(() => JSON.stringify(localStorage));
    const antes = await dados();
    await p.getByRole('button',{name:'Abrir QUANTUM'}).click();
    await p.locator('#up-q #campo').fill('Popper');
    await p.locator('#up-q #buscar').click();
    assert.match(await p.locator('#up-q #log').innerText(), /cisne negro/);
    // Só a pergunta e Enviar: o resto fica atrás de "Revisar uma aula".
    assert.equal(await p.locator('#up-q #buscar').getAttribute('aria-label'), 'Enviar');
    for (const id of ['#aula', '#resumo', '#quiz', '#pista']) assert.equal(await p.locator('#up-q ' + id).isVisible(), false, id);
    await p.locator('#up-q #campo').fill('O que é o pensamento?');
    await p.locator('#up-q #buscar').click();
    assert.match(await p.locator('#up-q #log p').last().innerText(), /ainda não explicam isso/);
    await p.locator('#up-q #mais').click();
    await p.locator('#up-q #aula').selectOption('0');
    await p.locator('#up-q #quiz').click();
    assert.match(await p.locator('#up-q #log').innerText(), /M01.U01/);
    await p.locator('#up-q #fechar').click();
    assert.equal(await dados(),antes);
    for (const [k,valida] of Object.entries(MARCAS)) assert.ok(valida(JSON.parse(JSON.parse(antes)[k])), k);
  } finally { await nav?.close(); await srv.fechar(); }
});
