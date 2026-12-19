// Etapa 03 (19/12/2026): Biblioteca organizada pelas decisões aprovadas e percursos da trilha, sem navegador.
// Confere os 46 IDs, as contagens antes e depois por área (incluindo o Arquivo) e a validação dos dados.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..', '..');
const ler = rel => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
function carregar(extras = []) {
  const g = { console }; g.window = g;
  const ctx = vm.createContext(g);
  ['dados/curriculo.js', 'dados/complementos.js', 'dados/materiais-decisoes.js', 'app/materiais.js', 'app/percurso.js', ...extras].forEach(f => vm.runInContext(ler(f), ctx, { filename: f }));
  fs.readdirSync(path.join(RAIZ, 'dados/percursos')).filter(f => /^M\d\d\.U\d\d\.js$/.test(f)).forEach(f => vm.runInContext(ler('dados/percursos/' + f), ctx));
  return g;
}
const puro = v => JSON.parse(JSON.stringify(v));
const G = carregar();
const CAT = G.UP_COMPLEMENTOS.materiais, BIB = G.UP_BIBLIOTECA, UB = G.UPBiblioteca, UP = G.UPPercurso;
const CODIGOS = G.UP_CURRICULO.modulos.flatMap(m => [m.codigo].concat(m.unidades.map(u => u.codigo)));

test('46 IDs: todos com decisão aprovada, nenhum ID novo, removido ou repetido', () => {
  const ids = CAT.map(m => m.id);
  assert.equal(ids.length, 46);
  assert.equal(new Set(ids).size, 46);
  assert.deepEqual(puro(Object.keys(BIB.itens).sort()), puro(ids.slice().sort()));
  assert.deepEqual(puro(UB.validar(CAT, BIB, CODIGOS)), []);
});

test('categorias do parecer aprovado: A 15, B 13, C 13, D 3, E 2, F 0', () => {
  const c = puro(UB.contagens(CAT, BIB).categorias);
  assert.deepEqual(c, { A: 15, B: 13, C: 13, D: 3, E: 2, F: 0 });
});

test('contagens antes e depois por área: nada some; só a resenha de Hume vai para o Arquivo', () => {
  const r = puro(UB.contagens(CAT, BIB));
  assert.deepEqual(r.antes, { Biblioteca: 30, Aulas: 12, 'Exercícios': 4, Arquivo: 0, total: 46 });
  assert.deepEqual(r.depois, { Biblioteca: 29, Aulas: 12, 'Exercícios': 4, Arquivo: 1, total: 46 });
  // Ajuste de 19/12: só M01.U01 é unidade ativa; M01.U02 e M01.U03 ficam em Próximas, com vínculos preservados.
  assert.deepEqual(r.proximas, { Biblioteca: 24, Aulas: 11, 'Exercícios': 3 });
  // Com as três unidades antigas ativas, as Próximas seriam as de antes (a regra de organização não mudou)
  assert.deepEqual(puro(UB.contagens(CAT, BIB, ['M01.U01', 'M01.U02', 'M01.U03']).proximas), { Biblioteca: 7, Aulas: 3, 'Exercícios': 1 });
  console.log('Contagens (relatório):', JSON.stringify(r));
});

test('Arquivo reversível: pc-kriterion-hume arquivado com nota do caderno; pc-v-univesp-intro só depois de conferir', () => {
  const k = UB.enriquecer(CAT.find(m => m.id === 'pc-kriterion-hume'), BIB, {});
  assert.equal(k.estado, 'arquivado'); assert.match(k.notaCaderno, /inferência causal/);
  assert.equal(UB.enriquecer(CAT.find(m => m.id === 'pc-kriterion-hume'), BIB, { 'pc-kriterion-hume': true }).estado, 'ativo', 'restaurar devolve à lista');
  const u = UB.enriquecer(CAT.find(m => m.id === 'pc-v-univesp-intro'), BIB, {});
  assert.equal(u.cat, 'E'); assert.equal(u.estado, 'ativo'); assert.match(u.pendencias.join(' '), /sobreposição/);
});

test('vínculos múltiplos não duplicam a obra; destinos futuros vão para Próximas', () => {
  const lista = CAT.map(m => UB.enriquecer(m, BIB, {}));
  const o = UB.organizar(lista, { atuais: UB.unidadesAtivas(BIB, '') });
  const ids = [...o.agora, ...o.proximas, ...o.arquivo].map(m => m.id);
  assert.equal(ids.length, 46); assert.equal(new Set(ids).size, 46);
  assert.ok(o.proximas.some(m => m.id === 'pc-seeing-theory'));
  assert.ok(o.agora.some(m => m.id === 'm-ime-metodo'), 'M01.U01 secundário mantém o método na lista atual');
  const u01 = UB.organizar(lista, { unidade: 'M01.U01', atuais: UB.unidadesAtivas(BIB, '') }).agora.map(m => m.id);
  assert.deepEqual(puro(u01.slice(0, 3).sort()), ['pc-ilusoes', 'pc-muller-lyer', 'pc-v-sensacao']);
  assert.ok(!u01.includes('pc-andrade'), 'vínculo com U01 não confirmado sai de U01');
});

test('correções da seção 6 aparecem e o original fica guardado; datas ambíguas continuam pendentes', () => {
  const t = UB.enriquecer(CAT.find(m => m.id === 'm-usp-teeteto'), BIB, {});
  assert.match(t.autor, /Luciano Ferreira de Souza/); assert.equal(t.original.autor, 'Tese de doutorado, FFLCH-USP');
  assert.match(UB.enriquecer(CAT.find(m => m.id === 'm-pucrio-gettier'), BIB, {}).autor, /Rogério Soares da Costa/);
  assert.match(UB.enriquecer(CAT.find(m => m.id === 'm-unesp-falsif'), BIB, {}).autor, /Tassinari/);
  assert.match(UB.enriquecer(CAT.find(m => m.id === 'pc-nunes-hume'), BIB, {}).porque, /45 min/);
  const e = UB.enriquecer(CAT.find(m => m.id === 'm-unesp-ebook'), BIB, {});
  assert.match(e.ano, /a confirmar/); assert.ok(e.pendencias.length >= 1);
  const r = UB.enriquecer(CAT.find(m => m.id === 'pc-f-rashomon'), BIB, {});
  assert.match(r.porque, /87 min/); assert.doesNotMatch(r.porque, /Grátis/); assert.match(r.aviso, /não confirmados/);
  assert.match(UB.enriquecer(CAT.find(m => m.id === 'pc-seeing-theory'), BIB, {}).idioma, /sem português/);
});

test('Gettier: uma só tradução essencial; Wason: enunciado separado e solução fora do texto visível', () => {
  const g = ['m-gettier-pt', 'pc-gettier-teixeira'].map(id => UB.enriquecer(CAT.find(m => m.id === id), BIB, {}));
  assert.deepEqual(g.map(m => m.cat), ['A', 'B']);
  assert.match(g[1].nota, /Leia só uma/);
  const w = UB.enriquecer(CAT.find(m => m.id === 'pc-wason'), BIB, {});
  assert.ok(w.enunciado && w.solucao);
  assert.doesNotMatch(w.enunciado, /modus|erro clássico/); assert.doesNotMatch(w.porque, /modus|erro clássico/);
});

test('percurso M01.U01 válido; dados incompletos são recusados', () => {
  const opc = { codigos: CODIGOS, catalogo: CAT.map(m => m.id) };
  const p = G.UP_PERCURSOS.find(x => x.codigo === 'M01.U01');
  assert.deepEqual(puro(UP.validar(p, opc)), []);
  for (const s of p.passos) for (const k of ['id', 'objetivo', 'duracao', 'instrucao', 'recurso', 'ferramenta', 'evidencia']) assert.ok(s[k], `${s.id} tem ${k}`);
  const ruim = JSON.parse(JSON.stringify(p));
  delete ruim.passos[0].evidencia; ruim.passos[1].id = ruim.passos[0].id; ruim.passos[3].materiais[0].ref = 'nao-existe'; ruim.passos[2].objetivos = ['o9'];
  const e = UP.validar(ruim, opc).join('\n');
  assert.match(e, /falta evidencia/); assert.match(e, /etapa repetida/); assert.match(e, /ref inexistente/); assert.match(e, /objetivo inexistente o9/);
});

test('modelo de percurso (MODELO.js.txt) é um percurso válido', () => {
  const txt = ler('dados/percursos/MODELO.js.txt');
  const j = JSON.parse(txt.slice(txt.indexOf('/* PERCURSO-INICIO */') + 21, txt.indexOf('/* PERCURSO-FIM */')));
  assert.deepEqual(puro(UP.validar(j, { codigos: CODIGOS, catalogo: CAT.map(m => m.id) })), []);
});

test('material pendente não pode ser concluído; material do catálogo herda a ficha sem duplicar', () => {
  const p = G.UP_PERCURSOS.find(x => x.codigo === 'M01.U01'), f = p.passos.find(s => s.tipo === 'fontes');
  const lista = CAT.map(m => UB.enriquecer(m, BIB, {}));
  const ms = f.materiais.map(x => UP.materialDe(x, lista));
  assert.equal(ms.filter(m => m.pendente).length, 3);
  ms.filter(m => m.pendente).forEach(m => assert.deepEqual(puro(UP.faltasMaterial(m)), ['aguardando fonte verificada da curadoria']));
  const il = ms.find(m => m.ref === 'pc-ilusoes');
  assert.equal(il.autoria, CAT.find(m => m.id === 'pc-ilusoes').autor); assert.deepEqual(puro(UP.faltasMaterial(il)), []);
});

test('resumo para avaliação: original, correção, ajuda e dúvida; nada de chaves; domínio não é inferido', () => {
  const p = G.UP_PERCURSOS.find(x => x.codigo === 'M01.U01');
  const reg = { passos: { 'u01-diagnostico': { feito: '2000-01-02' } }, respostas: {
      'u01-diagnostico:vejo': { original: { texto: 'FICTICIO-ORIGINAL', em: '2000-01-02T10:00:00.000Z' }, correcoes: [{ texto: 'FICTICIO-CORRECAO', em: '2000-01-02T11:00:00.000Z' }] },
      'u01-sintese:duvida': { original: { texto: 'FICTICIO-DUVIDA', em: '2000-01-02T12:00:00.000Z' } } },
    escolhas: { 'u01-relato-causa:f1': { primeira: 'interpretacao' }, 'u01-relato-causa:f2': { primeira: 'interpretacao' } },
    ajudas: [{ id: 'aj-1', passo: 'u01-diagnostico', origem: 'Q (IA)', texto: 'FICTICIO-AJUDA', em: '2000-01-02T10:30:00.000Z' }], devolutivas: [], transferencia: [] };
  const t = UP.resumoTexto(p, { registro: reg, unidade: {}, mat: { 'pc-ilusoes': { status: 'Concluído', notas: 'FICTICIO-NOTA-PRIVADA' } }, catalogo: CAT, titulo: 'X', hoje: '2000-01-03' });
  for (const x of ['FICTICIO-ORIGINAL', 'FICTICIO-CORRECAO', 'FICTICIO-AJUDA', 'FICTICIO-DUVIDA', 'Pronto, estudei.', 'NA (não avaliado)', '1 de 6 certas', 'status: Concluído', '3 material(is) aguardando curadoria'])
    assert.ok(t.includes(x), 'falta no resumo: ' + x);
  assert.ok(!t.includes('FICTICIO-NOTA-PRIVADA'), 'anotações livres da Biblioteca não vão no resumo');
  assert.doesNotMatch(t, /\bXP\b|chave|token|\bponte\b|senha/i);
  assert.equal(UP.errosClassificar(p, reg, 'u01-relato-causa'), 1);
  assert.equal(UP.proximoPasso(p, reg).id, 'u01-aula');
});

test('intervalos de revisão ajustáveis: 4 números crescentes de 1 a 365', () => {
  assert.equal(UP.intervalosValidos([1, 7, 30, 90]), true);
  assert.equal(UP.intervalosValidos([2, 10, 40, 120]), true);
  for (const r of [[1, 7, 30], [7, 1, 30, 90], [0, 7, 30, 90], [1, 7, 30, 400], [1, 7.5, 30, 90]]) assert.equal(UP.intervalosValidos(r), false, JSON.stringify(r));
});

test('unidade ativa: começa em M01.U01 e acompanha a trilha; valor inválido volta para a inicial', () => {
  assert.deepEqual(puro(UB.unidadesAtivas(BIB, '')), ['M01.U01']);
  assert.deepEqual(puro(UB.unidadesAtivas(BIB, 'M01.U02')), ['M01.U02']);
  assert.deepEqual(puro(UB.unidadesAtivas(BIB, 'x')), ['M01.U01']);
  const lista = CAT.map(m => UB.enriquecer(m, BIB, {}));
  const em02 = UB.organizar(lista, { atuais: ['M01.U02'] });
  assert.ok(em02.agora.some(m => m.id === 'm-gettier-pt')); assert.ok(em02.proximas.some(m => m.id === 'pc-ilusoes'));
});

test('12 vídeos com estado de reconferência registrado (pendente, com motivo); vídeo sem estado é recusado', () => {
  const vids = CAT.filter(m => m.tipo === 'Vídeo');
  assert.equal(vids.length, 12);
  vids.forEach(m => { const e = UB.enriquecer(m, BIB, {}); assert.equal(e.reconferencia.estado, 'pendente', m.id); assert.match(e.reconferencia.motivo, /YouTube/); });
  const b2 = puro(BIB); delete b2.itens['pc-v-popper'].reconferencia;
  assert.ok(UB.validar(CAT, b2, CODIGOS).some(e => /pc-v-popper: vídeo sem estado de reconferência/.test(e)));
  b2.itens['pc-v-popper'].reconferencia = { estado: 'feita', motivo: 'conferido' };
  assert.ok(UB.validar(CAT, b2, CODIGOS).some(e => /precisa da data/.test(e)));
});

test('Gettier: as duas traduções ficam (IDs preservados), uma só leitura exigida', () => {
  const lista = CAT.map(m => UB.enriquecer(m, BIB, {}));
  assert.deepEqual(puro(UB.gruposLeitura(lista)), { 'gettier-1963': ['m-gettier-pt', 'pc-gettier-teixeira'] });
  const pt = lista.find(m => m.id === 'm-gettier-pt'), tx = lista.find(m => m.id === 'pc-gettier-teixeira');
  assert.equal(pt.cat, 'A'); assert.equal(tx.cat, 'B'); assert.equal(tx.estado, 'ativo');
  assert.equal(UB.outroConcluido(tx, lista, { 'm-gettier-pt': { status: 'Concluído' } }), true);
  assert.equal(UB.outroConcluido(tx, lista, {}), false);
});

test('registros: piloto em percursoPiloto["código@vN"], oficial em percurso[código]; leitura não cria nada', () => {
  const base = { codigo: 'M01.U01', versao: 1, estado: 'piloto' };
  assert.deepEqual(puro(UP.ondeFica(base)), { grupo: 'percursoPiloto', chave: 'M01.U01@v1' });
  assert.deepEqual(puro(UP.ondeFica(Object.assign({}, base, { estado: 'aprovado' }))), { grupo: 'percurso', chave: 'M01.U01' });
  const S = { percursoPiloto: { 'M01.U01@v1': { respostas: { 'a:b': { original: { texto: 'x' } } }, aval: { o1: [{ nivel: 'D3' }] }, passos: { a: { feito: '2000-01-01' } } } } };
  const oficial = UP.leRegistro(S, Object.assign({}, base, { estado: 'aprovado' }));
  assert.deepEqual(puro(oficial.respostas), {}); assert.deepEqual(puro(oficial.aval), {}); assert.equal(oficial.conclusao, null);
  assert.equal(S.percurso, undefined, 'ler não grava');
  const ant = puro(UP.registrosPiloto(S, Object.assign({}, base, { estado: 'aprovado' })));
  assert.equal(ant.length, 1); assert.equal(ant[0].respostas, 1); assert.equal(ant[0].avaliacoes, 1);
  assert.equal(UP.registrosPiloto(S, base).length, 0, 'o próprio piloto não aparece como guardado');
});

test('posição ≠ concluídas e estados das etapas (concluída, disponível, pendente)', () => {
  const p = G.UP_PERCURSOS.find(x => x.codigo === 'M01.U01');
  const r = { passos: { [p.passos[0].id]: { feito: '2000-01-01' }, [p.passos[2].id]: { feito: '2000-01-01' } } };
  assert.deepEqual(puro(UP.posicao(p, r)), { etapa: 2, total: 7, concluidas: 2 });
  const e = puro(UP.estadosEtapas(p, r)).map(x => x.estado);
  assert.deepEqual(e, ['concluida', 'disponivel', 'concluida', 'pendente', 'pendente', 'pendente', 'pendente']);
});
