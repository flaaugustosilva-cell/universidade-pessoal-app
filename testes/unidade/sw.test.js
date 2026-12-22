// P3 (20/12/2026): atualização segura do app instalado (PC e celular). Sem navegador.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const RAIZ = path.join(__dirname, '..', '..');
const ler = r => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const html = ler('index.html'), sw = ler('sw.js');
const LISTA = /const ASSETS = (\{.*?\});/s.exec(sw)[1], SOMAS = JSON.parse(LISTA), ASSETS = Object.keys(SOMAS);
const sha = x => crypto.createHash('sha256').update(x).digest('hex');

test('o nome do cache resume a lista, e cada arquivo da lista tem a soma do conteúdo publicado', () => {
  assert.ok(sw.includes(`const CACHE = 'universidade-${sha(LISTA).slice(0, 10)}';`));
  for (const a of ASSETS) assert.equal(SOMAS[a], sha(fs.readFileSync(path.join(RAIZ, a))).slice(0, 16), a);
});

test('todo arquivo que o app carrega está na lista guardada para uso sem internet, e todos existem', () => {
  const refs = [...html.matchAll(/(?:src|href)="(\.?\/?[^"?#:]+\.(?:js|css|json|png|webmanifest))(?:\?[^"]*)?"/g)].map(m => './' + m[1].replace(/^\.\//, ''));
  assert.ok(refs.length > 20);
  for (const r of new Set(refs)) assert.ok(ASSETS.includes(r), 'falta no service worker: ' + r);
  for (const a of ASSETS) assert.ok(fs.existsSync(path.join(RAIZ, a)), 'arquivo inexistente: ' + a);
});
