'use strict';
// P8a: ouvir respostas do Q com a voz do aparelho (speechSynthesis simulado). Nada sai do aparelho.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor } = require('./apoio');

test('Q: "Ouvir" fala a resposta em pt-BR, um segundo toque para, e fechar o Q para a fala', async () => {
  const srv = await servidor(); const nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 390, height: 800 } });
    const externos = [];
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : (externos.push(r.request().url()), r.abort()));
    await p.addInitScript(() => {
      window.__falas = []; window.__cancelados = 0;
      class U { constructor(t) { this.text = t; } }
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: U });
      Object.defineProperty(window, 'speechSynthesis', { value: {
        speaking: false, pending: false, getVoices: () => [{ lang: 'en-US' }, { lang: 'pt-BR', name: 'pt' }],
        speak(u) { this.speaking = true; window.__falas.push({ texto: u.text, lang: u.lang, voz: u.voice && u.voice.lang }); },
        cancel() { this.speaking = false; window.__cancelados++; } } });
    });
    await p.goto(srv.url + '#estudar');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await p.locator('#up-q #mais').click();
    await p.locator('#up-q #resumo').click();
    const ouvir = p.locator('#up-q .ouvir').last();
    await ouvir.click();
    let falas = await p.evaluate(() => window.__falas);
    assert.equal(falas.length, 1); assert.equal(falas[0].lang, 'pt-BR'); assert.equal(falas[0].voz, 'pt-BR');
    assert.ok(falas[0].texto.length > 20);
    assert.equal(await ouvir.getAttribute('aria-pressed'), 'true');
    await ouvir.click();
    assert.equal(await ouvir.getAttribute('aria-pressed'), 'false');
    assert.ok(await p.evaluate(() => window.__cancelados) >= 1);
    await ouvir.click();
    const antes = await p.evaluate(() => window.__cancelados);
    await p.locator('#up-q #fechar').click();
    assert.ok(await p.evaluate(() => window.__cancelados) > antes, 'fechar o Q para a fala');
    assert.deepEqual(externos, []);
  } finally { await nav.close(); await srv.fechar(); }
});
