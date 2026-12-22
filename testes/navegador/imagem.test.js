'use strict';
// P7: anexar uma imagem à próxima pergunta do Q (ponte SIMULADA; nenhuma rede real).
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const { chromium } = require('playwright');
const { servidor, FICTICIOS } = require('./apoio');

const PONTE = 'https://ponte-q.exemplo.invalid';

// PNG de 2000x1500 (listras) feito aqui, sem biblioteca.
function png(w, h) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const bloco = (tipo, dados) => { const t = Buffer.concat([Buffer.from(tipo), dados]); const l = Buffer.alloc(4); l.writeUInt32BE(dados.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(t)); return Buffer.concat([l, t, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const linhas = [];
  for (let y = 0; y < h; y++) { const l = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) l[1 + x * 3] = (x >> 4) & 1 ? 255 : 0; linhas.push(l); }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', zlib.deflateSync(Buffer.concat(linhas))), bloco('IEND', Buffer.alloc(0))]);
}

test('P7: imagem reduzida vai só na próxima pergunta, com prévia, e é descartada depois', async () => {
  const srv = await servidor(); const nav = await chromium.launch();
  try {
    const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
    await p.addInitScript(ini => {
      if (sessionStorage.getItem('iniciado')) return;
      sessionStorage.setItem('iniciado', '1');
      for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
    }, FICTICIOS);
    const pedidos = [], externos = [];
    await p.route('**/*', rota => {
      const u = rota.request().url();
      if (u.startsWith(srv.url)) return rota.continue();
      if (u.startsWith(PONTE)) {
        pedidos.push(JSON.parse(rota.request().postData() || '{}'));
        return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ versao: 'qp/1', resposta: 'Vejo listras.', modelo: 'x' }) });
      }
      externos.push(u); return rota.abort();
    });
    await p.goto(srv.url + '#estudar');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await p.locator('#up-q #modoIA').click();
    await p.locator('#up-q #cfgUrl').fill(PONTE + '/');
    await p.locator('#up-q #cfgSalvar').click();
    await p.locator('#up-q #cfgImpressao').waitFor();

    await p.locator('#up-q #fotoArq').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png(2000, 1500) });
    await p.locator('#up-q #fotoInfo').waitFor();
    await p.locator('#up-q #campo').fill('O que tem nesta imagem?');
    await p.locator('#up-q #buscar').click();
    assert.match(await p.locator('#up-q #previaTexto').innerText(), /a imagem que você anexou/);
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log >> text=Vejo listras.').waitFor();
    assert.equal(pedidos.length, 1);
    const img = pedidos[0].imagem;
    assert.match(img, /^data:image\/jpeg;base64,/);
    assert.ok(img.length <= 390000);
    const dims = await p.evaluate(async u => { const i = new Image(); i.src = u; await i.decode(); return [i.width, i.height]; }, img);
    assert.deepEqual(dims, [1024, 768]);
    assert.equal(await p.locator('#up-q #fotoInfo').isHidden(), true);

    // Pergunta seguinte: sem imagem (descartada), e a imagem não ficou salva no aparelho.
    await p.locator('#up-q #campo').fill('E agora?');
    await p.locator('#up-q #buscar').click();
    await p.waitForFunction(n => document.querySelectorAll('#up-q #log .ia').length >= 2 || false, 2).catch(() => {});
    await p.waitForTimeout(300);
    assert.equal(pedidos.length, 2);
    assert.equal(pedidos[1].imagem, undefined);
    const salvo = await p.evaluate(() => JSON.stringify(localStorage));
    assert.doesNotMatch(salvo, /data:image\/jpeg/);
    assert.deepEqual(externos, []);
  } finally { await nav.close(); await srv.fechar(); }
});

test('P7: arquivo que não é imagem é recusado sem enviar nada', async () => {
  const srv = await servidor(); const nav = await chromium.launch();
  try {
    const p = await nav.newPage();
    await p.route('**/*', r => r.request().url().startsWith(srv.url) ? r.continue() : r.abort());
    await p.goto(srv.url + '#estudar');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await p.locator('#up-q #fotoArq').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('oi') });
    await p.locator('#up-q #log >> text=Não consegui usar essa imagem').waitFor();
    assert.equal(await p.locator('#up-q #fotoInfo').isHidden(), true);
  } finally { await nav.close(); await srv.fechar(); }
});
