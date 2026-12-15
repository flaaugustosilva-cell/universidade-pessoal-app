// Testes do backup integral e da restauração segura (app/backup.js), sem navegador. Só dados fictícios.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..', '..');
const ler = rel => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const ARQUIVOS = ['app/nucleo.js', 'app/migracoes.js', 'dados/ids-legado.js', 'app/backup.js'].map(ler);
const { FICTICIOS } = require('../navegador/apoio.js');

// Armazenamento falso: cota em caracteres, falhas por chave e "queda" depois de N gravações (app fechado no meio).
function armazenamento(inicial = {}, { cota = Infinity, falharEm = () => false, falharRemover = () => false } = {}) {
  const m = new Map(Object.entries(inicial));
  const st = {
    gravacoes: 0, caiu: false, cairApos: Infinity,
    get length() { return m.size; },
    key: i => [...m.keys()][i] ?? null,
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      if (st.caiu || st.gravacoes >= st.cairApos) { st.caiu = true; throw new Error('app fechado'); }
      v = String(v);
      const uso = [...m.entries()].reduce((t, [a, b]) => t + (a === k ? 0 : a.length + b.length), 0) + k.length + v.length;
      if (falharEm(k) || uso > cota) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, v); st.gravacoes++;
    },
    falharRemover,
    removeItem(k) { if (st.caiu) throw new Error('app fechado'); if (st.falharRemover(k)) throw new Error('remoção recusada'); m.delete(k); },
    _mapa: m
  };
  return st;
}
function carregar(st) {
  const g = { localStorage: st, crypto: globalThis.crypto, TextEncoder, Uint8Array, Date, JSON };
  g.window = g;
  const ctx = vm.createContext(g);
  for (const c of ARQUIVOS) vm.runInContext(c, ctx);
  return g;
}
const json = o => JSON.stringify(o);
const puro = v => JSON.parse(JSON.stringify(v)); // objetos de outro contexto (vm) comparados como dados
const doAparelho = () => Object.fromEntries(Object.entries(FICTICIOS).map(([k, v]) => [k, json(v)]));
const fotografia = st => JSON.stringify([...st._mapa.entries()].sort());

test('backup completo inclui as 5 áreas, cópias de segurança e chaves antigas, com SHA-256 conferível', async () => {
  const st = armazenamento(Object.assign(doAparelho(), {
    'up_quarentena:up_trilha_v1:2000-01-01T00:00:00.000Z': '{QUEBRADO', 'up_pre_migracao:up_universidade_v1:2000-01-01T00:00:00.000Z': '{"srs":{}}',
    trilingua_state_v2: '{"xp":1}', 'outra_coisa': 'não é do app'
  }));
  const { UPBackup: B } = carregar(st);
  const b = await B.criar(st, '2000-02-01T00:00:00.000Z');
  assert.equal(b.formato, 'up-backup/1');
  assert.deepEqual(Object.keys(b.registros).sort(), Object.keys(FICTICIOS).sort());
  assert.deepEqual(Object.keys(b.copias).sort(), ['trilingua_state_v2', 'up_pre_migracao:up_universidade_v1:2000-01-01T00:00:00.000Z', 'up_quarentena:up_trilha_v1:2000-01-01T00:00:00.000Z']);
  assert.ok(!('outra_coisa' in b.copias), 'chaves que não são do app ficam fora');
  assert.equal(b.integridade.algoritmo, 'SHA-256');
  assert.match(b.integridade.valor, /^[0-9a-f]{64}$/);
  assert.equal(b.resumo.up_universidade_v1['contribuições'], 1);
  const a = await B.analisar(JSON.stringify(b));
  assert.equal(a.ok, true, a.erros.join('; '));
  assert.equal(a.tipo, 'completo');
});

test('registro principal ilegível vai para o backup como cópia exata e volta como quarentena', async () => {
  const st = armazenamento({ up_libras_v1: '{"sinais":{"FICTICIO":', up_trilha_v1: json(FICTICIOS.up_trilha_v1) });
  const { UPBackup: B } = carregar(st);
  const b = await B.criar(st);
  assert.deepEqual(puro(b.ilegiveis), ['up_libras_v1']);
  assert.equal(b.copias.up_libras_v1, '{"sinais":{"FICTICIO":');
  const destino = armazenamento();
  const D = carregar(destino).UPBackup;
  const p = D.planejar(await D.analisar(JSON.stringify(b)), 'substituir', destino, '2000-03-01T00:00:00.000Z');
  assert.equal(D.aplicar(p, destino, '2000-03-01T00:00:00.000Z').ok, true);
  assert.equal(destino.getItem('up_libras_v1'), null, 'texto ilegível nunca é gravado como registro principal');
  assert.equal(destino.getItem('up_quarentena:up_libras_v1:2000-03-01T00:00:00.000Z'), '{"sinais":{"FICTICIO":');
});

test('arquivo corrompido, alterado, de versão nova ou com conteúdo inválido é recusado sem alterar nada', async () => {
  const st = armazenamento(doAparelho());
  const { UPBackup: B } = carregar(st);
  const antes = fotografia(st);
  const bom = await B.criar(st);
  const texto = JSON.stringify(bom);
  const casos = [
    ['', /vazio/], [texto.slice(0, texto.length / 2), /JSON válido/], ['[1,2]', /não contém/], ['{"a":1}', /não reconhecido/],
    [texto.replace('FICTICIO-CONTRIB', 'FICTICIO-ALTERADO'), /integridade/],
    [JSON.stringify(Object.assign({}, bom, { formato: 'up-backup/2' })), /mais nova/],
    [JSON.stringify(Object.assign({}, bom, { registros: undefined })), /incompleta/],
    [JSON.stringify({ formato: 'up-backup/1', registros: { up_universidade_v1: { srs: [], un: { X: { aval: { o: 'x' } } } } }, copias: {} }), /srs deveria ser um objeto|deveria ser uma lista/],
    [JSON.stringify({ formato: 'up-backup/1', registros: { up_universidade_v1: { esquema: 9, srs: {} } }, copias: {} }), /mais novo/],
    [JSON.stringify({ formato: 'up-backup/1', registros: { up_idiomas_v2: { version: 3, srs: {} } }, copias: {} }), /mais nova/],
    [JSON.stringify({ formato: 'up-backup/1', registros: {}, copias: {}, bancos: { tentativas: [1] } }), /bancos/],
    [JSON.stringify({ formato: 'up-backup/1', registros: {}, copias: {} }), /não contém registros/]
  ];
  for (const [t, re] of casos) {
    const a = await B.analisar(t);
    assert.equal(a.ok, false, 'deveria recusar: ' + t.slice(0, 60));
    assert.match(a.erros.join(' | '), re);
  }
  assert.equal(fotografia(st), antes);
});

test('backup antigo da Universidade (Aula 001 e IDs por posição) é migrado antes de entrar', async () => {
  const antigo = { app: 'universidade-pessoal', exportadoEm: '2000-01-05T00:00:00.000Z', srs: { 'q:u001-e1:0': { reps: 4 }, 'q:M01.U02:b1:1': { reps: 1 } },
    un: {}, contrib: { 'AULA-001': [{ contribuicao: 'FICTICIO-A001' }] }, pratica: {}, mapas: { 'u001-e2': [{ a: 'A', r: 'r', b: 'B' }] } };
  const st = armazenamento();
  const { UPBackup: B } = carregar(st);
  const a = await B.analisar(JSON.stringify(antigo), '2000-03-01T00:00:00.000Z');
  assert.equal(a.ok, true, a.erros.join('; '));
  assert.equal(a.tipo, 'universidade-antigo');
  const u = a.registros.up_universidade_v1;
  assert.equal(u.esquema, 2);
  assert.deepEqual(puro(u.srs), { 'q:M01.U01:b1:p01': { reps: 4 }, 'q:M01.U02:b1:p02': { reps: 1 } });
  assert.equal(u.contrib['M01.U01'][0].contribuicao, 'FICTICIO-A001');
  assert.ok(u.mapas['M01.U02:b1']);
  assert.ok(!('app' in u) && !('exportadoEm' in u));
  assert.equal(u.migracoes[u.migracoes.length - 1].fonte, 'restauração de backup');
  assert.equal(a.migracoes.length, 2);
});

test('backup antigo de Idiomas é reconhecido; formato v1 do TriLingua é recusado com explicação', async () => {
  const { UPBackup: B } = carregar(armazenamento());
  const a = await B.analisar(JSON.stringify({ version: 2, savedAt: '2000-01-01T00:00:00.000Z', xp: 10, srs: { 'v001-01:en': { ef: 2.5 } }, customWords: [] }));
  assert.equal(a.ok, true);
  assert.equal(a.tipo, 'idiomas-antigo');
  assert.ok(a.registros.up_idiomas_v2);
  const v1 = await B.analisar(JSON.stringify({ xp: 1, srs: { 'v001-01': { level: 2 } } }));
  assert.equal(v1.ok, false);
  assert.match(v1.erros.join(' '), /formato antigo do TriLingua/);
});

test('substituir: troca só as áreas do backup, guarda cópia prévia e não apaga cópias do aparelho', async () => {
  const st = armazenamento(Object.assign(doAparelho(), { 'up_quarentena:x:1': 'Q' }));
  const B = carregar(st).UPBackup;
  const outro = armazenamento({ up_libras_v1: json({ ativo: true, sinais: { 'FICTICIO-OUTRO': { descricao: 'B' } } }) });
  const b = await carregar(outro).UPBackup.criar(outro);
  const p = B.planejar(await B.analisar(JSON.stringify(b)), 'substituir', st, '2000-04-01T00:00:00.000Z');
  assert.deepEqual(Object.keys(p.escritas), ['up_libras_v1']);
  const r = B.aplicar(p, st, '2000-04-01T00:00:00.000Z');
  assert.equal(r.ok, true);
  assert.deepEqual(JSON.parse(st.getItem('up_libras_v1')).sinais, { 'FICTICIO-OUTRO': { descricao: 'B' } });
  assert.equal(st.getItem('up_trilha_v1'), json(FICTICIOS.up_trilha_v1), 'área fora do backup não muda');
  assert.equal(st.getItem('up_quarentena:x:1'), 'Q');
  const copia = JSON.parse(st.getItem(r.copia));
  assert.equal(copia.anteriores.up_libras_v1, json(FICTICIOS.up_libras_v1), 'estado anterior guardado');
  assert.equal(st.getItem(B.CHAVE_DIARIO), null);
});

test('mesclar: junta históricos, mantém o aparelho nas divergências e guarda cada conflito', async () => {
  const atual = JSON.parse(json(FICTICIOS.up_universidade_v1));
  const doBackup = JSON.parse(json(FICTICIOS.up_universidade_v1));
  doBackup.srs['q:M01.U01:b1:p01'] = { ivl: 9, due: 1, reps: 7 };           // cartão divergente
  doBackup.srs['q:M01.U01:b1:p02'] = { ivl: 1, due: 2, reps: 1 };           // cartão só no backup
  doBackup.un['M01.U01'].revisoes.push({ data: '2000-01-11', resultado: 'retida', nota: 'FICTICIO-REV2', etapa: 1 });
  doBackup.un['M01.U01'].proxima = '2000-02-09';                            // escalar divergente
  doBackup.meusMateriais.push({ id: 'meu-2', titulo: 'FICTICIO-MAT2' });
  doBackup.tab = 'aulas';                                                   // preferência de tela: sem conflito
  const st = armazenamento({ up_universidade_v1: json(atual) });
  const B = carregar(st).UPBackup;
  const analise = { ok: true, registros: { up_universidade_v1: doBackup }, copias: {}, criadoEm: '2000-05-01T00:00:00.000Z', migracoes: [], avisos: [] };
  const p = B.planejar(analise, 'mesclar', st, '2000-05-02T00:00:00.000Z');
  assert.equal(p.conflitos.length, 2, JSON.stringify(p.conflitos.map(c => c.caminho)));
  assert.equal(B.aplicar(p, st).ok, true);
  const u = JSON.parse(st.getItem('up_universidade_v1'));
  assert.equal(u.srs['q:M01.U01:b1:p01'].reps, 2, 'o cartão do aparelho prevalece');
  assert.equal(u.srs['q:M01.U01:b1:p02'].reps, 1, 'cartão novo entra');
  assert.equal(u.un['M01.U01'].revisoes.length, 2, 'histórico unido');
  assert.equal(u.un['M01.U01'].proxima, '2000-01-10');
  assert.equal(u.meusMateriais.length, 2);
  assert.equal(u.tab, 'caderno');
  const c = JSON.parse(st.getItem(B.CHAVE_CONFLITOS));
  assert.equal(c.itens.length, 2);
  assert.deepEqual(c.itens.find(x => x.caminho.startsWith('srs')).backup, { ivl: 9, due: 1, reps: 7 });
  // Duplicidade: mesclar o mesmo backup de novo não muda nada nem repete conflitos.
  const p2 = B.planejar(analise, 'mesclar', st, '2000-05-03T00:00:00.000Z');
  assert.equal(p2.mudancas, 0);
  assert.equal(B.aplicar(p2, st).nada, true);
  assert.equal(JSON.parse(st.getItem(B.CHAVE_CONFLITOS)).itens.length, 2);
});

test('duplicidades: restaurar o mesmo backup completo duas vezes não duplica cópias nem registros', async () => {
  const st = armazenamento(Object.assign(doAparelho(), { 'up_quarentena:up_trilha_v1:1': '{Q' }));
  const B = carregar(st).UPBackup;
  const b = JSON.stringify(await B.criar(st));
  for (const modo of ['substituir', 'mesclar']) {
    const p = B.planejar(await B.analisar(b), modo, st);
    assert.equal(p.mudancas, 0, modo);
    assert.equal(p.copiasRepetidas, 1);
  }
  // Num aparelho vazio, a segunda restauração também não acrescenta nada.
  const vazio = armazenamento();
  const V = carregar(vazio).UPBackup;
  assert.equal(V.aplicar(V.planejar(await V.analisar(b), 'mesclar', vazio), vazio).ok, true);
  const n = vazio._mapa.size;
  assert.equal(V.planejar(await V.analisar(b), 'mesclar', vazio).mudancas, 0);
  assert.equal(vazio._mapa.size, n);
});

test('cópia do backup com nome já usado e conteúdo diferente vira cópia nova; nada é sobrescrito', async () => {
  const st = armazenamento({ 'up_pre_migracao:up_universidade_v1:2000': 'AQUI' });
  const B = carregar(st).UPBackup;
  const analise = { ok: true, registros: {}, copias: { 'up_pre_migracao:up_universidade_v1:2000': 'DO-BACKUP' }, criadoEm: '', migracoes: [], avisos: [] };
  const p = B.planejar(analise, 'substituir', st, '2000-06-01T00:00:00.000Z');
  assert.equal(B.aplicar(p, st, '2000-06-01T00:00:00.000Z').ok, true);
  assert.equal(st.getItem('up_pre_migracao:up_universidade_v1:2000'), 'AQUI');
  assert.equal(st.getItem('up_pre_migracao:up_universidade_v1:2000:restaurada:2000-06-01T00:00:00.000Z'), 'DO-BACKUP');
});

test('armazenamento insuficiente para a cópia prévia: nada é alterado', async () => {
  const inicial = doAparelho();
  const usado = Object.entries(inicial).reduce((t, [a, b]) => t + a.length + b.length, 0);
  const st = armazenamento(inicial, { cota: usado + 50 });
  const B = carregar(st).UPBackup;
  const analise = { ok: true, registros: { up_trilha_v1: { meta: 10, en: { feitas: {}, erros: {} } } }, copias: {}, criadoEm: '', migracoes: [], avisos: [] };
  const antes = fotografia(st);
  const r = B.aplicar(B.planejar(analise, 'substituir', st), st);
  assert.equal(r.ok, false);
  assert.equal(r.etapa, 'copia');
  assert.equal(fotografia(st), antes);
});

test('falha no meio das gravações (sem espaço): tudo volta ao estado anterior', async () => {
  const inicial = doAparelho();
  const usado = Object.entries(inicial).reduce((t, [a, b]) => t + a.length + b.length, 0);
  const st = armazenamento(inicial, { cota: usado + 3000 }); // cabem a cópia prévia, o diário e a Trilha; a Libras grande não
  const B = carregar(st).UPBackup;
  const analise = { ok: true, registros: { up_trilha_v1: { meta: 10, en: { feitas: {}, erros: {} } }, up_libras_v1: { sinais: { 'FICTICIO-GRANDE': { descricao: 'x'.repeat(5000) } } } },
    copias: { 'up_quarentena:z:1': 'Z' }, criadoEm: '', migracoes: [], avisos: [] };
  const antes = JSON.stringify(Object.keys(FICTICIOS).map(k => st.getItem(k)));
  const r = B.aplicar(B.planejar(analise, 'substituir', st), st);
  assert.equal(r.ok, false);
  assert.equal(r.etapa, 'gravacao');
  assert.equal(r.desfeito, true);
  assert.equal(JSON.stringify(Object.keys(FICTICIOS).map(k => st.getItem(k))), antes, 'registros iguais aos de antes');
  assert.equal(st.getItem('up_quarentena:z:1'), null, 'o que a restauração criou foi retirado');
  assert.equal(st.getItem(B.CHAVE_DIARIO), null);
  assert.ok(st.getItem(r.copia), 'a cópia prévia continua guardada');
});

test('restauração interrompida (app fechado no meio): a próxima abertura desfaz antes de qualquer leitura', async () => {
  for (let corte = 2; corte <= 4; corte++) {
    const st = armazenamento(doAparelho());
    const B = carregar(st).UPBackup;
    const analise = { ok: true, registros: { up_trilha_v1: { meta: 10, en: { feitas: {}, erros: {} } }, up_libras_v1: { sinais: {} }, up_recomendacoes_v1: { marcas: {} } },
      copias: {}, criadoEm: '', migracoes: [], avisos: [] };
    const antes = JSON.stringify(Object.keys(FICTICIOS).map(k => st.getItem(k)));
    st.cairApos = st.gravacoes + corte; // cópia + diário + (corte − 2) registros
    const r = B.aplicar(B.planejar(analise, 'substituir', st), st);
    assert.equal(r.ok, false, 'corte ' + corte);
    assert.notEqual(st.getItem(B.CHAVE_DIARIO), null, 'o diário ficou: a restauração está incompleta');
    // Reabertura: o armazenamento volta a funcionar e o app carrega app/backup.js antes das áreas.
    st.caiu = false; st.cairApos = Infinity;
    const g = carregar(st);
    assert.equal(st.getItem(g.UPBackup.CHAVE_DIARIO), null);
    assert.equal(JSON.stringify(Object.keys(FICTICIOS).map(k => st.getItem(k))), antes, 'corte ' + corte + ': registros iguais aos de antes');
    assert.ok(g.UPNucleo.problemas().some(p => p.tipo === 'informacao'), 'o estudante é avisado');
  }
});

test('se não der para desfazer na abertura, as áreas ficam bloqueadas para gravação', () => {
  const st = armazenamento(Object.assign(doAparelho(), { up_restauracao_pendente: json({ copia: 'up_pre_restauracao:sumiu', chaves: ['up_trilha_v1'], criadas: [], alvo: { up_trilha_v1: '1:0' } }) }));
  const g = carregar(st);
  assert.equal(g.UPNucleo.bloqueada('up_trilha_v1'), true);
  assert.equal(g.UPNucleo.gravar('up_trilha_v1', { meta: 1 }), false);
  assert.equal(st.getItem('up_trilha_v1'), json(FICTICIOS.up_trilha_v1));
});

test('recuperação completa: backup → aparelho vazio → backup de novo dá os mesmos registros e cópias', async () => {
  const origem = armazenamento(Object.assign(doAparelho(), { 'up_quarentena:up_trilha_v1:1': '{Q', trilingua_teste_estudos_v2: '{"srs":{}}' }));
  const b1 = await carregar(origem).UPBackup.criar(origem, '2000-07-01T00:00:00.000Z');
  const destino = armazenamento();
  const D = carregar(destino).UPBackup;
  const r = D.aplicar(D.planejar(await D.analisar(JSON.stringify(b1)), 'substituir', destino), destino);
  assert.equal(r.ok, true);
  for (const k of Object.keys(FICTICIOS)) assert.deepEqual(JSON.parse(destino.getItem(k)), FICTICIOS[k], k);
  const b2 = await D.criar(destino, '2000-07-01T00:00:00.000Z');
  assert.deepEqual(puro(b2.registros), puro(b1.registros));
  // A única cópia nova é a pré-restauração (registro do estado anterior, vazio).
  assert.deepEqual(Object.keys(b2.copias).filter(k => !k.startsWith(D.PREFIXO_PRE)).sort(), Object.keys(b1.copias).sort());
});

// ---------------------------------------------------------------- revisão final (11/12): diário de restauração
const D = 'up_restauracao_pendente';
const planoTrilhaLibras = { ok: true, registros: { up_trilha_v1: { meta: 10, en: { feitas: { 'FICTICIO-NOVA': 1 }, erros: {} } }, up_libras_v1: { sinais: { 'FICTICIO-NOVO': {} } } },
  copias: { 'up_quarentena:z:1': 'Z' }, criadoEm: '', migracoes: [], avisos: [] };
const valores = st => JSON.stringify(Object.keys(FICTICIOS).concat(['up_quarentena:z:1']).map(k => st.getItem(k)));

test('diário que não sai no fim: sucesso conferido, e a reabertura conclui sem desfazer', () => {
  const st = armazenamento(doAparelho(), { falharRemover: k => k === D });
  const B = carregar(st).UPBackup;
  const r = B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  assert.equal(r.ok, true);
  assert.equal(r.diarioPendente, true, 'a pendência é informada, não escondida');
  assert.notEqual(st.getItem(D), null);
  const depois = valores(st);
  // Reabertura com o armazenamento normal.
  st.falharRemover = () => false;
  const g = carregar(st);
  assert.equal(st.getItem(D), null, 'diário limpo');
  assert.equal(valores(st), depois, 'a restauração concluída NÃO foi desfeita');
  assert.equal(JSON.parse(st.getItem('up_trilha_v1')).en.feitas['FICTICIO-NOVA'], 1);
  assert.equal(g.UPNucleo.problemas().length, 0, 'sem aviso: nada a resolver');
  assert.equal(g.UPNucleo.gravar('up_trilha_v1', { meta: 1 }), true, 'gravações liberadas');
  // Reabertura seguinte: nada a fazer.
  const g2 = carregar(st);
  assert.equal(g2.UPBackup.recuperar(st).estado, 'nada');
});

test('diário que continua sem sair na reabertura: dados preservados e gravações bloqueadas', () => {
  const st = armazenamento(doAparelho(), { falharRemover: k => k === D });
  const B = carregar(st).UPBackup;
  B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  const depois = valores(st);
  const g = carregar(st); // a remoção continua falhando
  assert.equal(valores(st), depois, 'nada desfeito');
  for (const k of Object.keys(FICTICIOS)) assert.equal(g.UPNucleo.gravar(k, { FICTICIO: 1 }), false, 'bloqueada: ' + k);
  assert.equal(valores(st), depois, 'nenhuma gravação passou');
  const av = g.UPNucleo.problemas().find(p => p.tipo === 'restauracao');
  assert.ok(av && /nada será salvo/.test(av.mensagem));
});

test('app fechado depois de todas as gravações e antes de apagar o diário: a reabertura conclui, não desfaz', () => {
  const st = armazenamento(doAparelho(), { falharRemover: k => k === D });
  st.falharRemover = k => { if (k === D) { st.caiu = true; return true; } return false; }; // "fecha" exatamente aí
  const B = carregar(st).UPBackup;
  B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  const depois = valores(st);
  st.caiu = false; st.falharRemover = () => false;
  carregar(st);
  assert.equal(st.getItem(D), null);
  assert.equal(valores(st), depois);
});

test('falha ao desfazer durante a restauração: resultado incerto informado; a reabertura desfaz e confere', () => {
  const inicial = doAparelho();
  const st = armazenamento(inicial);
  const B = carregar(st).UPBackup;
  const antes = valores(st);
  let n = 0; const original = st.setItem;
  st.setItem = function (k, v) { if (k === 'up_libras_v1' || (k === 'up_trilha_v1' && ++n > 1)) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; } return original.call(st, k, v); };
  const r = B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  assert.equal(r.ok, false);
  assert.equal(r.desfeito, false, 'não conseguiu devolver a Trilha');
  assert.equal(r.diarioPendente, true, 'diário mantido: a reabertura sabe que há algo a resolver');
  assert.ok(st.getItem(r.copia), 'cópia anterior disponível');
  st.setItem = original;
  const g = carregar(st);
  assert.equal(valores(st), antes, 'estado anterior de volta');
  assert.equal(st.getItem(D), null);
  assert.ok(st.getItem(r.copia), 'a cópia anterior continua guardada');
  assert.ok(g.UPNucleo.problemas().some(p => p.tipo === 'informacao'));
});

test('desfazer funciona mas o diário não sai: gravações bloqueadas até resolver; leitura não libera o bloqueio', () => {
  const st = armazenamento(Object.assign(doAparelho(), { up_recomendacoes_v1: '{QUEBRADO' }), { falharRemover: k => k === D });
  const B = carregar(st).UPBackup;
  st.cairApos = st.gravacoes + 3; // cópia + diário + 1 registro
  B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  st.caiu = false; st.cairApos = Infinity;
  const g = carregar(st);
  assert.equal(st.getItem('up_trilha_v1'), json(FICTICIOS.up_trilha_v1), 'desfeito');
  assert.notEqual(st.getItem(D), null);
  // Uma área lê um registro ilegível: a quarentena funciona, mas o bloqueio da restauração continua.
  assert.equal(g.UPNucleo.ler('up_recomendacoes_v1').estado, 'ilegivel');
  assert.equal(g.UPNucleo.gravar('up_recomendacoes_v1', { marcas: {} }), false);
  assert.equal(g.UPNucleo.gravar('up_universidade_v1', {}), false);
  assert.equal(st.getItem('up_recomendacoes_v1'), '{QUEBRADO');
});

test('diário gravado pela metade e impossível de apagar: nada nos registros, reabertura resolve', () => {
  const st = armazenamento(doAparelho());
  const B = carregar(st).UPBackup;
  const antes = valores(st);
  const original = st.setItem;
  st.setItem = function (k, v) { if (k === D) { original.call(st, k, v.slice(0, 20)); throw new Error('falhou no meio'); } return original.call(st, k, v); };
  st.falharRemover = k => k === D;
  const r = B.aplicar(B.planejar(planoTrilhaLibras, 'substituir', st), st);
  assert.equal(r.ok, false);
  assert.equal(r.etapa, 'diario');
  assert.equal(r.diarioPendente, true);
  assert.equal(valores(st), antes, 'nenhum registro alterado');
  st.setItem = original; st.falharRemover = () => false;
  const g = carregar(st);
  assert.equal(valores(st), antes);
  // Diário ilegível nunca foi conferido, então nenhum registro mudou: é descartado e o app segue normal.
  assert.equal(st.getItem(D), null);
  assert.equal(g.UPNucleo.bloqueada('up_trilha_v1'), false);
});

test('impressão: distingue conteúdos e reconhece o mesmo texto', () => {
  const { UPBackup: B } = carregar(armazenamento());
  assert.equal(B.impressao('abc'), B.impressao('abc'));
  assert.notEqual(B.impressao('{"a":1}'), B.impressao('{"a":2}'));
  assert.equal(B.impressao(null), null);
});
