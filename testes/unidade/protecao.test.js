// P0 (20/12/2026): proteção do armazenamento (app/backup.js), sem navegador. Só dados fictícios.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { FICTICIOS } = require('../navegador/apoio.js');

const RAIZ = path.join(__dirname, '..', '..');
const ARQUIVOS = ['app/nucleo.js', 'app/migracoes.js', 'dados/ids-legado.js', 'app/backup.js'].map(r => fs.readFileSync(path.join(RAIZ, r), 'utf8'));
function armazenamento(inicial = {}, { falhar = false } = {}) {
  const m = new Map(Object.entries(inicial));
  return { get length() { return m.size; }, key: i => [...m.keys()][i] ?? null, getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) { if (falhar) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; } m.set(k, String(v)); },
    removeItem: k => m.delete(k), _mapa: m };
}
function carregar(st) {
  const g = { localStorage: st, crypto: globalThis.crypto, TextEncoder, Uint8Array, Date, JSON };
  g.window = g;
  const ctx = vm.createContext(g);
  for (const c of ARQUIVOS) vm.runInContext(c, ctx);
  return g.UPBackup;
}
const estudo = () => Object.fromEntries(Object.entries(FICTICIOS).map(([k, v]) => [k, JSON.stringify(v)]));
const soEstudo = st => JSON.stringify([...st._mapa.entries()].filter(([k]) => k !== 'up_protecao_v1').sort());
const nav = (persisted, persist) => ({ storage: { persisted: async () => persisted, persist: async () => persist } });

test('pede persistência só quando ainda não há, e anota o resultado sem tocar nos estudos', async () => {
  const st = armazenamento(estudo()), antes = soEstudo(st), B = carregar(st);
  let pedidos = 0;
  const n = { storage: { persisted: async () => false, persist: async () => { pedidos++; return true; } } };
  assert.equal(await B.protegerArmazenamento(st, n), true);
  assert.equal(pedidos, 1);
  assert.equal(B.lerProtecao(st).persistente, true);
  assert.equal(await B.protegerArmazenamento(st, nav(true, false)), true, 'já persistente: não pede de novo');
  assert.equal(soEstudo(st), antes, 'chaves de estudo idênticas');
});

test('navegador recusa, não tem a API ou falha: anota false ou null, sem erro', async () => {
  const st = armazenamento(), B = carregar(st);
  assert.equal(await B.protegerArmazenamento(st, nav(false, false)), false);
  assert.equal(B.lerProtecao(st).persistente, false);
  assert.equal(await B.protegerArmazenamento(st, {}), null);
  assert.equal(await B.protegerArmazenamento(st, { storage: { persisted: async () => { throw new Error('x'); } } }), null);
  assert.equal(B.lerProtecao(st).persistente, null);
});

test('registra a última cópia e devolve o dia local; preserva o resto do registro', async () => {
  const st = armazenamento(), B = carregar(st);
  assert.equal(B.ultimaCopiaDia(st), '');
  await B.protegerArmazenamento(st, nav(true, true));
  assert.equal(B.registrarCopia('2026-03-04T12:00:00.000Z', st), true);
  const d = new Date('2026-03-04T12:00:00.000Z');
  assert.equal(B.ultimaCopiaDia(st), `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  assert.equal(B.lerProtecao(st).persistente, true, 'persistência continua anotada');
});

test('o registro de proteção fica fora do backup e uma restauração não o leva', async () => {
  const st = armazenamento(estudo()), B = carregar(st);
  B.registrarCopia('2026-03-04T12:00:00.000Z', st);
  const b = await B.criar(st);
  assert.ok(!('up_protecao_v1' in b.registros) && !('up_protecao_v1' in (b.copias || {})));
  const destino = armazenamento(), D = carregar(destino);
  const r = D.aplicar(D.planejar(await D.analisar(JSON.stringify(b)), 'substituir', destino), destino);
  assert.equal(r.ok, true);
  assert.equal(destino.getItem('up_protecao_v1'), null);
});

test('registro ilegível ou armazenamento cheio não quebram nada', async () => {
  const st = armazenamento({ up_protecao_v1: '{QUEBRADO' }), B = carregar(st);
  assert.equal(B.lerProtecao(st).persistente, null);
  const cheio = armazenamento(estudo(), { falhar: true }), C = carregar(cheio);
  assert.equal(C.registrarCopia(undefined, cheio), false);
  assert.equal(await C.protegerArmazenamento(cheio, nav(true, true)), true);
});
