'use strict';
// Documentos de referência e ponto de retomada conferidos com a versão 1.1 (11/12/2026) dos Documentos 01–03.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const RAIZ = path.join(__dirname, '..', '..');

function carregar(arquivo) {
  global.window = {};
  delete require.cache[require.resolve(path.join(RAIZ, 'dados', arquivo))];
  require(path.join(RAIZ, 'dados', arquivo));
  return global.window;
}

test('os três documentos de referência estão na versão 1.1 e citam o PELA', () => {
  const docs = carregar('documentos.js').UP_DOCUMENTOS;
  assert.deepEqual(docs.map(d => d.numero), ['01', '02', '03']);
  for (const d of docs) { assert.equal(d.versao, 'Versão 1.1'); assert.equal(d.data, '2026-12-11'); }
  assert.match(docs[1].resumo, /PELA/);
});

test('currículo 1.1: 12 módulos, 114 unidades, 13 percursos e retomada em M01.U03', () => {
  const c = carregar('curriculo.js').UP_CURRICULO;
  assert.match(c.documento, /versão 1\.1/);
  assert.equal(c.modulos.length, 12);
  assert.equal(c.modulos.reduce((n, m) => n + m.unidades.length, 0), 114);
  assert.equal(c.percursos.length, 13);
  assert.match(c.modulos[0].retomada, /M01\.U03 em estudo/);
  const sit = carregar('situacao.js').UP_SITUACAO;
  assert.equal(sit.retomada.unidade, 'M01.U03');
});
