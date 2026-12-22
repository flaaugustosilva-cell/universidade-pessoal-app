'use strict';
// Modo escuro gerado no build (fonte/noturno.py): confere, no index.html publicado, que toda cor trocada tem par escuro.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');

test('toda variável de cor usada tem valor no modo escuro, e as cores claras originais continuam no CSS', () => {
  const bloco = html.match(/:root\.dark\{(--[^}]+)\}/)[1];
  const definidas = new Set([...bloco.matchAll(/(--[ftl][0-9a-f]{6}):/g)].map(m => m[1]));
  const usadas = [...html.matchAll(/var\((--[ftl])([0-9a-f]{6}),(\d+) (\d+) (\d+)\)/g)];
  assert.ok(usadas.length > 200);
  for (const [, papel, hex, ...rgb] of usadas) {
    assert.ok(definidas.has(papel + hex), papel + hex);
    assert.equal(rgb.map(n => Number(n).toString(16).padStart(2, '0')).join(''), hex);
  }
});
