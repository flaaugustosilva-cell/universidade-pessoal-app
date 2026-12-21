'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const raiz = path.join(__dirname, '../..');
const Q = require('../../app/consulta-aulas.js');

function dados() {
  const j = { console }; j.window = j; vm.createContext(j);
  const pasta = path.join(raiz, 'dados');
  const unidades = fs.readdirSync(path.join(pasta, 'unidades')).filter(n => /^M\d\d\.U\d\d\.js$/.test(n)).sort().map(n => 'unidades/' + n);
  for (const n of ['unidades/_registro.js', ...unidades, 'curriculo.js', 'complementos.js', 'caderno.js']) vm.runInContext(fs.readFileSync(path.join(pasta, n), 'utf8'), j);
  return { unidades: j.UP_UNIDADES_LISTA, caderno: j.UP_CADERNO, curriculo: j.UP_CURRICULO, complementos: j.UP_COMPLEMENTOS };
}
const D = dados(), base = Q.montar(D), idx = Q.preparar(base);
const textos = r => [r.principal, ...r.mais].filter(Boolean).map(b => b.t + ' ' + b.x);
const todos = r => [r.principal, r.perto, ...r.mais, ...r.ligacoes].filter(Boolean);

test('acha a resposta nas aulas', () => {
  for (const [q, certo] of [['Popper', /cisne negro/], ['O que é crença?', /pessoa considera verdadeiro/], ['Quem foi Platão?', /epistēmē/],
    ['O que os racionalistas pensam?', /papel central/], ['Qual a diferença entre crença e verdade?', /corresponde aos fatos/],
    ['Quais são as características da ciência?', /metodologicamente organizada/]])
    assert.ok(textos(Q.consultar(idx, q)).some(t => certo.test(t)), q);
});

test('"O que é X" sem explicação nas aulas não vira resposta com trecho solto', () => {
  for (const q of ['O que é o pensamento?', 'O que é memória?', 'Quem foi Napoleão?']) {   // "Napoleão" não é "Nápoles"
    const r = Q.consultar(idx, q);
    assert.equal(r.principal, null, q);
    assert.equal(r.mais.length, 0, q);
  }
});

test('assunto só do currículo é avisado; assunto de fora não tem resposta', () => {
  const r = Q.consultar(idx, 'O que é fotossíntese?');
  assert.equal(r.tipo, 'futura');
  assert.ok(r.ligacoes.every(b => b.origem === 'curriculo'));
  for (const q of ['Qual a capital da França?', 'Como fazer um bolo de cenoura?', 'oi', '', '???', 'x'.repeat(501), null]) assert.equal(Q.consultar(idx, q).principal, null, String(q));
});

test('durante a revisão sem consulta, nenhum gabarito aparece', () => {
  for (const b of base.filter(b => b.q)) {
    assert.ok(todos(Q.consultar(idx, b.q, { semRespostas: true })).every(x => !['pergunta', 'exemplo'].includes(x.tipo)), b.q);
    assert.ok(todos(Q.consultar(idx, b.q)).length, b.q);
  }
});

test('só devolve trechos da base, ignora obsoletos e aceita unidade nova sem caderno', () => {
  const conhecidos = new Set(base);
  for (const q of ['evidência', 'ciência', 'Kuhn', 'interpretação e realidade']) assert.ok(todos(Q.consultar(idx, q)).every(b => conhecidos.has(b)));
  const nova = { codigo: 'M01.U04', etapas: [{ titulo: 'Zebralógica', ideia: 'Ideia.', pontos: ['Ponto.'], perguntas: [], praticas: [],
    glossario: [{ t: 'Zebralógica', d: 'Termo inventado do teste.' }, { t: 'Velharia', d: 'Aposentado.', obsoleto: true }] }] };
  const i2 = Q.preparar(Q.montar({ ...D, unidades: [...D.unidades, nova] }));
  assert.equal(Q.consultar(i2, 'O que é zebralógica?').principal.x, 'Termo inventado do teste.');
  assert.equal(Q.consultar(i2, 'O que é velharia?').principal, null);
  assert.ok(Q.montar({}).length === 0);
});
