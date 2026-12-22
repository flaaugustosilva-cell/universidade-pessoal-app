// O build (fonte/build_app.py) precisa recusar ID faltando, repetido ou removido. Roda numa cópia temporária.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const raiz = path.join(__dirname, '..', '..');
function copiaDoRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'up-build-'));
  for (const p of ['fonte', 'dados', 'app', 'vendor', 'sw.js', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png']) fs.cpSync(path.join(raiz, p), path.join(dir, p), { recursive: true });
  return dir;
}
const build = dir => spawnSync('python3', [path.join(dir, 'fonte', 'build_app.py')], { encoding: 'utf8' });
const editar = (dir, f, fn) => { const p = path.join(dir, f); fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8'))); };

test('build passa com os dados atuais', () => {
  const r = build(copiaDoRepo());
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

test('reordenar perguntas é permitido', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/unidades/M01.U01.js', s => {
    const a = s.indexOf('{\n        "id": "p01"'), b = s.indexOf('{\n        "id": "p02"');
    const c = s.indexOf('{\n        "id": "p03"');
    return s.slice(0, a) + s.slice(b, c) + s.slice(a, b) + s.slice(c);
  });
  const r = build(dir);
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

test('ID removido de pergunta publicada é recusado', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/unidades/M01.U01.js', s => s.replace('"id": "p03"', '"id": "p99"'));
  const r = build(dir);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /IDs publicados removidos \['p03'\]/);
});

test('ID repetido e pergunta sem ID são recusados', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/unidades/M01.U02.js', s => s.replace('"id": "p02"', '"id": "p01"').replace('"id": "x04",', ''));
  const r = build(dir);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /id repetido p01/);
  assert.match(r.stderr + r.stdout, /praticas\[3\] sem id válido/);
});

test('bloco sem ID e bloco repetido são recusados', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/unidades/M01.U01.js', s => s.replace('"id": "b1",', ''));
  editar(dir, 'dados/unidades/M01.U02.js', s => s.replace(/etapas: \[\{([\s\S]*?)\n  \}\],/, (m, corpo) => `etapas: [{${corpo}\n  }, {${corpo.replace(/"id": "p\d\d", /g, '').replace(/"id": "b1"/, '"id": "b1"')}\n  }],`));
  const r = build(dir);
  assert.notEqual(r.status, 0);
  const saida = r.stderr + r.stdout;
  assert.match(saida, /M01\.U01:_unidade blocos\[0\] sem id válido/);
  assert.match(saida, /M01\.U01:_unidade blocos: IDs publicados removidos \['b1'\]|IDs publicados removidos/);
  assert.match(saida, /M01\.U02:_unidade blocos: id repetido b1/);
  assert.match(saida, /colisão de identificador completo: b:M01\.U02:b1/);
});

test('objetivos precisam de ID válido e único; ID publicado não some', () => {
  const dir = copiaDoRepo();
  const comObjetivos = s => s.replace("  versao: 1,", '  versao: 1,\n  objetivos: [{ "id": "o1", "texto": "FICTICIO" }, { "id": "o1", "texto": "FICTICIO 2" }, { "texto": "sem id" }],');
  editar(dir, 'dados/unidades/M01.U03.js', comObjetivos);
  let r = build(dir);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /M01\.U03:_unidade objetivos: id repetido o1/);
  assert.match(r.stderr + r.stdout, /objetivos\[2\] sem id válido/);
  // corrige, publica, e depois tenta remover
  editar(dir, 'dados/unidades/M01.U03.js', s => s.replace('{ "id": "o1", "texto": "FICTICIO 2" }, { "texto": "sem id" }', '{ "id": "o2", "texto": "FICTICIO 2" }'));
  r = build(dir); assert.equal(r.status, 0, r.stderr + r.stdout);
  editar(dir, 'dados/unidades/M01.U03.js', s => s.replace(', { "id": "o2", "texto": "FICTICIO 2" }', ''));
  r = build(dir);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /objetivos: IDs publicados removidos \['o2'\]/);
});

test('aposentar com "obsoleto": true é aceito e mantém o ID', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/unidades/M01.U01.js', s => s.replace('"id": "p03",', '"id": "p03", "obsoleto": true,'));
  const r = build(dir);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'dados', 'ids-publicados.json'), 'utf8'))['M01.U01'].b1.perguntas.includes('p03'));
});

test('alterar a tabela congelada de IDs antigos é recusado', () => {
  const dir = copiaDoRepo();
  editar(dir, 'dados/ids-legado.js', s => s.replace('"q:M01.U01:b1:0": "q:M01.U01:b1:p01"', '"q:M01.U01:b1:0": "q:M01.U01:b1:p02"'));
  const r = build(dir);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr + r.stdout, /a tabela congelada não pode mudar/);
});

test('o registro de IDs publicados no repositório está atualizado (o build não o altera)', () => {
  const dir = copiaDoRepo();
  const antes = fs.readFileSync(path.join(dir, 'dados', 'ids-publicados.json'), 'utf8');
  assert.equal(build(dir).status, 0);
  assert.equal(fs.readFileSync(path.join(dir, 'dados', 'ids-publicados.json'), 'utf8'), antes);
});
