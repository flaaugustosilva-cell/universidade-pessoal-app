'use strict';
// P8b: falar a pergunta (reconhecimento de fala SIMULADO). Aviso no primeiro uso; texto vai só ao campo.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor } = require('./apoio');

test('Q: 🎤 avisa no 1º uso, põe a fala no campo sem enviar e para ao fechar', async () => {
  const srv = await servidor(); const nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 390, height: 800 } });
    const externos = [];
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : (externos.push(r.request().url()), r.abort()));
    await p.addInitScript(() => {
      window.__inicios = 0; window.__abortos = 0;
      class R { start() { window.__inicios++; window.__rec = this; } abort() { window.__abortos++; } }
      window.webkitSpeechRecognition = R; window.SpeechRecognition = R;
      window.__falar = t => { window.__rec.onresult({ results: [[{ transcript: t }]] }); window.__rec.onend(); };
    });
    await p.goto(srv.url + '#estudar');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    const mic = p.locator('#up-q #falar');
    await mic.click();
    assert.equal(await p.locator('#up-q #micAviso').isVisible(), true);
    assert.equal(await p.evaluate(() => window.__inicios), 0, 'nada liga antes do aviso');
    await p.locator('#up-q #micNao').click();
    assert.equal(await p.evaluate(() => window.__inicios), 0);
    await mic.click();
    await p.locator('#up-q #micOk').click();
    assert.equal(await p.evaluate(() => window.__inicios), 1);
    assert.equal(await mic.getAttribute('aria-pressed'), 'true');
    const logAntes = await p.locator('#up-q #log').innerText();
    await p.evaluate(() => window.__falar('O que é crença?'));
    assert.equal(await p.locator('#up-q #campo').inputValue(), 'O que é crença?');
    assert.equal(await p.locator('#up-q #log').innerText(), logAntes, 'não envia sozinho');
    assert.equal(await mic.getAttribute('aria-pressed'), 'false');
    await mic.click();  // sem aviso de novo
    assert.equal(await p.locator('#up-q #micAviso').isVisible(), false);
    assert.equal(await p.evaluate(() => window.__inicios), 2);
    await p.locator('#up-q #fechar').click();
    await p.waitForFunction(() => window.__abortos >= 1, null, { timeout: 3000 });  // fechar o Q desliga o microfone
    assert.deepEqual(externos, []);
  } finally { await nav.close(); await srv.fechar(); }
});

test('Q: sem reconhecimento de fala no navegador, o 🎤 não aparece', async () => {
  const srv = await servidor(); const nav = await chromium.launch();
  try {
    const p = await nav.newPage();
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : r.abort());
    await p.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; });
    await p.goto(srv.url + '#estudar');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    assert.equal(await p.locator('#up-q #falar').isHidden(), true);
  } finally { await nav.close(); await srv.fechar(); }
});
