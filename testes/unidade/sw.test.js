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
const ASSETS = JSON.parse(/const ASSETS = (\[.*?\]);/s.exec(sw)[1]);

test('o nome do cache é a versão do index.html publicado', () => {
  const v = crypto.createHash('sha256').update(html, 'utf8').digest('hex').slice(0, 10);
  assert.match(sw, new RegExp(`const CACHE = 'universidade-${v}';`));
});

test('todo arquivo que o app carrega está na lista guardada para uso sem internet, e todos existem', () => {
  const refs = [...html.matchAll(/(?:src|href)="(\.?\/?[^"?#:]+\.(?:js|css|json|png|webmanifest))(?:\?[^"]*)?"/g)].map(m => './' + m[1].replace(/^\.\//, ''));
  assert.ok(refs.length > 20);
  for (const r of new Set(refs)) assert.ok(ASSETS.includes(r), 'falta no service worker: ' + r);
  for (const a of ASSETS) if (a !== './') assert.ok(fs.existsSync(path.join(RAIZ, a)), 'arquivo inexistente: ' + a);
});

test('rede primeiro, só do próprio site, e a versão antiga só sai depois da nova estar guardada', () => {
  assert.match(sw, /fetch\(e\.request, \{ cache: 'no-store' \}\)/);
  assert.match(sw, /url\.origin !== location\.origin\) return/);
  assert.match(sw, /c\.addAll\(ASSETS\)/);
  assert.match(sw, /keys\.filter\(k => k !== CACHE\)/);
});
