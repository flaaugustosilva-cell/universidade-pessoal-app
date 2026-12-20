// Universidade Pessoal — backup integral e restauração segura (Fase 1, PR 3).
// Um arquivo único com tudo o que o app guarda neste aparelho: Universidade, Idiomas (inglês e mandarim),
// Trilha, Libras, Recomendações, cópias de segurança (quarentenas, pré-migração, pré-restauração),
// conflitos e históricos. Formato documentado em docs/formato-backup.md.
//
// Regras:
// 1. Nada é alterado antes de validar o arquivo inteiro (estrutura, versões, integridade e conteúdo).
// 2. Backups antigos (só Universidade ou só Idiomas) passam pelas migrações antes de entrar no aparelho.
// 3. O estudante vê o que será restaurado e escolhe: substituir ou mesclar. Na mescla, o que já está no
//    aparelho prevalece e cada divergência fica guardada em "up_conflitos_restauracao" (nada some em silêncio).
// 4. Antes de gravar: cópia conferida do estado atual em "up_pre_restauracao:<data>" e um diário em
//    "up_restauracao_pendente". Se uma gravação falhar, tudo volta ao estado anterior. Se o app for fechado
//    no meio, a próxima abertura desfaz a restauração incompleta antes de qualquer área ler seus dados.
// 5. Cópias de segurança nunca são apagadas nem sobrescritas pela restauração.
// 6. SHA-256 serve só para detectar arquivo corrompido ou alterado. Não é criptografia: o arquivo contém
//    registros pessoais legíveis e deve ser guardado em local privado.
// Funciona sem DOM (testes em Node): as funções puras ficam em UPBackup; a interface só é montada com document.
(function (g) {
  'use strict';
  const FORMATO = 'up-backup/1';
  const VERSAO_FORMATO = 1;
  const PRINCIPAIS = ['up_universidade_v1', 'up_idiomas_v2', 'up_trilha_v1', 'up_libras_v1', 'up_recomendacoes_v1', 'up_conflitos_restauracao'];
  const NOMES = { up_universidade_v1: 'Universidade', up_idiomas_v2: 'Idiomas (inglês e mandarim)', up_trilha_v1: 'Trilha', up_libras_v1: 'Libras',
    up_recomendacoes_v1: 'Recomendações', up_conflitos_restauracao: 'Conflitos de restaurações anteriores' };
  const PREFIXOS_COPIA = ['up_quarentena:', 'up_pre_migracao:', 'up_pre_restauracao:'];
  const LEGADO = ['trilingua_state_v2', 'trilingua_state_v1', 'trilingua_teste_estudos_v2']; // chaves antigas, guardadas como cópia
  const CHAVE_CONFLITOS = 'up_conflitos_restauracao';
  const CHAVE_DIARIO = 'up_restauracao_pendente';
  const PREFIXO_PRE = 'up_pre_restauracao:';
  // Preferências de tela: na mescla, fica a do aparelho, sem registrar conflito.
  const PREFERENCIAS = {
    up_universidade_v1: ['mode', 'tab', 'exSub', 'filtro', 'matFiltro', 'matUn', 'unAberta', 'modAberto', 'newByDay', 'vozVariada', 'pcUn', 'pcPasso'],
    up_idiomas_v2: ['targetLang', 'audioEngine', 'voiceRate', 'activeLessonId', 'newByDay', 'savedAt'],
    up_trilha_v1: ['dia', 'meta'], up_libras_v1: ['ativo'], up_recomendacoes_v1: ['filtro']
  };

  const storagePadrao = () => { try { return g.localStorage; } catch (e) { return null; } };
  const agora = () => new Date().toISOString();
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const ehObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  // JSON canônico (chaves em ordem): base da verificação de integridade.
  const canonico = v => Array.isArray(v) ? '[' + v.map(canonico).join(',') + ']'
    : ehObj(v) ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonico(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v);
  const igual = (a, b) => canonico(a) === canonico(b);

  async function sha256(texto) {
    const c = g.crypto && g.crypto.subtle;
    if (!c || typeof g.TextEncoder !== 'function') return null;
    const buf = await c.digest('SHA-256', new g.TextEncoder().encode(texto));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const conteudoIntegridade = b => canonico({ registros: b.registros || {}, copias: b.copias || {} });

  function chaves(st) { const out = []; try { for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k !== null) out.push(k); } } catch (e) {} return out; }
  const ehCopia = k => PREFIXOS_COPIA.some(p => k.startsWith(p)) || LEGADO.includes(k);
  function lerJson(texto) { try { const v = JSON.parse(texto); return ehObj(v) ? v : undefined; } catch (e) { return undefined; } }

  // ---------------------------------------------------------------- resumo legível de cada área
  const n = o => ehObj(o) ? Object.keys(o).length : Array.isArray(o) ? o.length : 0;
  const soma = (o, f) => ehObj(o) ? Object.values(o).reduce((t, x) => t + f(x), 0) : 0;
  function resumir(chave, v) {
    if (!ehObj(v)) return [];
    if (chave === 'up_universidade_v1') return [
      ['cartões de revisão', n(v.srs)], ['unidades com registro', n(v.un)],
      ['avaliações de domínio', soma(v.un, u => soma(u && u.aval, h => Array.isArray(h) ? h.length : 0))],
      ['revisões feitas', soma(v.un, u => Array.isArray(u && u.revisoes) ? u.revisoes.length : 0)],
      ['contribuições', soma(v.contrib, l => Array.isArray(l) ? l.length : 0)], ['ligações em mapas', soma(v.mapas, l => Array.isArray(l) ? l.length : 0)],
      ['materiais próprios', n(v.meusMateriais)], ['conflitos de IDs guardados', n(v.srsConflitos)],
      ['respostas da trilha', soma(v.percurso, r => n(r && r.respostas))], ['respostas do piloto (separadas)', soma(v.percursoPiloto, r => n(r && r.respostas))]];
    if (chave === 'up_idiomas_v2') return [['XP (prática de idiomas)', Number(v.xp) || 0], ['cartões de revisão', n(v.srs)], ['palavras adicionadas', n(v.customWords)]];
    if (chave === 'up_trilha_v1') return [['lições feitas em inglês', n(v.en && v.en.feitas)], ['lições feitas em mandarim', n(v.zh && v.zh.feitas)]];
    if (chave === 'up_libras_v1') return [['sinais com registro', n(v.sinais)]];
    if (chave === 'up_recomendacoes_v1') return [['itens marcados', n(v.marcas)]];
    if (chave === CHAVE_CONFLITOS) return [['conflitos guardados', n(v.itens)]];
    return [];
  }

  // ---------------------------------------------------------------- validação de conteúdo (semântica)
  function validarRegistro(chave, v) {
    const e = [], objDe = (o, nome, f) => { if (o === undefined) return; if (!ehObj(o)) { e.push(nome + ' deveria ser um objeto'); return; } if (f) for (const [k, x] of Object.entries(o)) f(k, x); };
    const lista = (o, nome) => { if (o !== undefined && !Array.isArray(o)) e.push(nome + ' deveria ser uma lista'); };
    if (!ehObj(v)) return ['o registro não é um objeto'];
    if (chave === 'up_universidade_v1') {
      if (v.esquema !== undefined && !(Number.isInteger(v.esquema) && v.esquema >= 1)) e.push('esquema inválido');
      objDe(v.srs, 'srs', (k, x) => { if (!ehObj(x)) e.push('cartão ' + k + ' inválido'); });
      objDe(v.un, 'un', (k, u) => { if (!ehObj(u)) { e.push('unidade ' + k + ' inválida'); return; }
        objDe(u.aval, 'avaliações de ' + k, (o, h) => { if (!Array.isArray(h)) e.push('histórico de ' + k + '/' + o + ' deveria ser uma lista'); });
        lista(u.revisoes, 'revisões de ' + k); });
      objDe(v.contrib, 'contrib', (k, l) => { if (!Array.isArray(l)) e.push('contribuições de ' + k + ' deveriam ser uma lista'); });
      objDe(v.mapas, 'mapas', (k, l) => { if (!Array.isArray(l)) e.push('mapa ' + k + ' deveria ser uma lista'); });
      objDe(v.mat, 'mat'); objDe(v.pratica, 'pratica'); objDe(v.srsConflitos, 'srsConflitos');
      lista(v.meusMateriais, 'meusMateriais'); lista(v.migracoes, 'migracoes');
      // Etapa 03: trilha da Universidade (respostas originais, correções, ajudas, devolutivas, transferência).
      objDe(v.percurso, 'percurso', (k, r) => { if (!ehObj(r)) { e.push('trilha ' + k + ' inválida'); return; }
        objDe(r.passos, 'etapas de ' + k); objDe(r.respostas, 'respostas de ' + k); objDe(r.escolhas, 'escolhas de ' + k); if (r.aval !== undefined) objDe(r.aval, 'avaliações de ' + k);
        ['ajudas', 'devolutivas', 'transferencia'].forEach(c => lista(r[c], c + ' de ' + k)); });
      objDe(v.percursoPiloto, 'percursoPiloto', (k, r) => { if (!/^M\d\d\.U\d\d@v\d+$/.test(k)) e.push('piloto ' + k + ': nome inválido'); if (!ehObj(r)) { e.push('piloto ' + k + ' inválido'); return; }
        objDe(r.passos, 'etapas do piloto ' + k); objDe(r.respostas, 'respostas do piloto ' + k); objDe(r.aval, 'avaliações do piloto ' + k);
        ['ajudas', 'devolutivas', 'transferencia', 'revisoes'].forEach(c => lista(r[c], c + ' do piloto ' + k)); });
      if (v.trilhaAtiva !== undefined && !(typeof v.trilhaAtiva === 'string' && /^M\d\d\.U\d\d$/.test(v.trilhaAtiva))) e.push('trilhaAtiva inválida');
      objDe(v.bibRestaurados, 'bibRestaurados');
    } else if (chave === 'up_idiomas_v2') {
      if (v.version !== undefined && v.version !== 2) e.push(v.version > 2 ? 'versão ' + v.version + ' é mais nova que este app' : 'versão ' + v.version + ' do TriLingua não é aceita aqui');
      objDe(v.srs, 'srs', (k, x) => { if (!ehObj(x)) e.push('cartão ' + k + ' inválido'); else if ('level' in x && !('ef' in x)) e.push('cartão ' + k + ' no formato antigo do TriLingua'); });
      lista(v.customWords, 'customWords');
      (Array.isArray(v.customWords) ? v.customWords : []).forEach((w, i) => { if (!ehObj(w) || typeof w.id !== 'string') e.push('palavra adicionada ' + (i + 1) + ' sem id'); });
      if (v.xp !== undefined && !(typeof v.xp === 'number' && v.xp >= 0)) e.push('XP inválido');
    } else if (chave === 'up_trilha_v1') {
      ['en', 'zh'].forEach(l => objDe(v[l], l, (k, x) => { if (['feitas', 'erros'].includes(k) && !ehObj(x)) e.push(l + '.' + k + ' deveria ser um objeto'); }));
    } else if (chave === 'up_libras_v1') {
      objDe(v.sinais, 'sinais', (k, x) => { if (!ehObj(x)) e.push('sinal ' + k + ' inválido'); });
    } else if (chave === 'up_recomendacoes_v1') {
      objDe(v.marcas, 'marcas', (k, x) => { if (typeof x !== 'string') e.push('marca ' + k + ' inválida'); });
    } else if (chave === CHAVE_CONFLITOS) {
      if (!Array.isArray(v.itens)) e.push('itens deveria ser uma lista');
    }
    return e.map(x => (NOMES[chave] || chave) + ': ' + x);
  }

  // Universidade: leva o registro ao esquema atual (Aula 001 → M01, IDs permanentes) e confere que nada se perdeu.
  function migrarUniversidade(v, quando) {
    const M = g.UPMigracoes, L = g.UP_IDS_LEGADO;
    const esquema = v.esquema || 1;
    if (!M) return { erros: ['migrações indisponíveis neste app'] };
    if (esquema > M.ESQUEMA_ATUAL) return { erros: ['Universidade: esquema ' + esquema + ' é mais novo que este app (' + M.ESQUEMA_ATUAL + '). Atualize o app antes de restaurar.'] };
    const s = clone(v);
    const aula = M.aula001(s, quando);
    if (!L) { if (esquema < M.ESQUEMA_ATUAL || aula) return { erros: ['tabela de IDs indisponível: não é possível migrar este backup'] }; return { valor: s, migracoes: [] }; }
    if (!M.pendentesIds(s, L) && esquema >= M.ESQUEMA_ATUAL) return { valor: s, migracoes: aula ? ['Aula 001 → M01.U01–U03'] : [] };
    const antes = clone(s);
    const { estado, relatorio } = M.idsPermanentes(antes, L, quando);
    const erros = M.validarIds(antes, estado, L);
    if (erros.length) return { erros: erros.map(x => 'Universidade: ' + x) };
    if (estado.migracoes && estado.migracoes.length) estado.migracoes[estado.migracoes.length - 1].fonte = 'restauração de backup';
    const feitas = (aula ? ['Aula 001 → M01.U01–U03'] : []).concat(['IDs permanentes (' + relatorio.convertidos + (relatorio.convertidos === 1 ? ' cartão convertido' : ' cartões convertidos') + (relatorio.conflitos ? ', ' + relatorio.conflitos + ' conflitos guardados' : '') + ')']);
    return { valor: estado, migracoes: feitas };
  }

  // ---------------------------------------------------------------- criar o backup
  // Lê tudo do aparelho. Registro principal ilegível vai como cópia (texto exato) e é listado em "ilegiveis".
  async function criar(storage, quando) {
    const st = storage || storagePadrao();
    const b = { formato: FORMATO, app: 'universidade-pessoal', criadoEm: quando || agora(),
      aviso: 'Este arquivo contém registros pessoais de estudo, legíveis por qualquer pessoa que o abrir. Guarde em local privado e não publique.',
      registros: {}, copias: {}, ilegiveis: [], bancos: {}, resumo: {} };
    for (const k of chaves(st).sort()) {
      let t; try { t = st.getItem(k); } catch (e) { continue; }
      if (t === null) continue;
      if (PRINCIPAIS.includes(k)) { const v = lerJson(t); if (v !== undefined) b.registros[k] = v; else { b.copias[k] = t; b.ilegiveis.push(k); } }
      else if (ehCopia(k)) b.copias[k] = t;
    }
    for (const [k, v] of Object.entries(b.registros)) b.resumo[k] = Object.fromEntries(resumir(k, v));
    b.resumo.copias = Object.keys(b.copias).length;
    const h = await sha256(conteudoIntegridade(b));
    b.integridade = h ? { algoritmo: 'SHA-256', sobre: 'JSON canônico de {registros, copias}', valor: h, nota: 'Detecta corrupção ou alteração; não é criptografia.' }
      : { algoritmo: null, nota: 'Este navegador não calculou SHA-256; o arquivo segue sem verificação de integridade.' };
    return b;
  }
  const nomeArquivo = quando => 'universidade-pessoal-backup-' + (quando || agora()).slice(0, 10) + '.json';

  // ---------------------------------------------------------------- analisar um arquivo (nada é gravado aqui)
  // Retorna { ok, erros, avisos, tipo, criadoEm, registros, copias, migracoes }.
  async function analisar(texto, quando) {
    const r = { ok: false, erros: [], avisos: [], tipo: '', criadoEm: '', registros: {}, copias: {}, migracoes: [] };
    if (typeof texto !== 'string' || !texto.trim()) { r.erros.push('O arquivo está vazio.'); return r; }
    let d; try { d = JSON.parse(texto); } catch (e) { r.erros.push('O arquivo não é um JSON válido (pode estar corrompido ou incompleto).'); return r; }
    if (!ehObj(d)) { r.erros.push('O arquivo não contém um backup.'); return r; }
    if (typeof d.formato === 'string' && d.formato.startsWith('up-backup/')) {
      const ver = parseInt(d.formato.split('/')[1], 10);
      if (!(ver >= 1)) { r.erros.push('Formato de backup desconhecido: ' + d.formato); return r; }
      if (ver > VERSAO_FORMATO) { r.erros.push('Este backup foi feito por uma versão mais nova do app (' + d.formato + '). Atualize o app antes de restaurar.'); return r; }
      if (!ehObj(d.registros) || (d.copias !== undefined && !ehObj(d.copias))) { r.erros.push('Estrutura do backup incompleta (faltam "registros" ou "copias").'); return r; }
      if (ehObj(d.bancos) && Object.keys(d.bancos).length) { r.erros.push('O backup contém bancos de dados que esta versão do app ainda não sabe restaurar.'); return r; }
      const integ = d.integridade || {};
      if (integ.valor) {
        const h = await sha256(conteudoIntegridade(d));
        if (h === null) r.avisos.push('Este navegador não consegue conferir a integridade (SHA-256) do arquivo.');
        else if (h !== integ.valor) { r.erros.push('A verificação de integridade falhou: o arquivo foi alterado ou corrompido depois de salvo.'); return r; }
      } else r.avisos.push('O arquivo não tem verificação de integridade.');
      r.tipo = 'completo'; r.criadoEm = d.criadoEm || '';
      for (const [k, v] of Object.entries(d.registros)) {
        if (!PRINCIPAIS.includes(k)) { r.avisos.push('Registro desconhecido ignorado: ' + k); continue; }
        r.registros[k] = clone(v);
      }
      for (const [k, t] of Object.entries(d.copias || {})) {
        if (typeof t !== 'string') { r.erros.push('Cópia ' + k + ' inválida (deveria ser texto).'); continue; }
        if (!ehCopia(k) && !PRINCIPAIS.includes(k)) { r.avisos.push('Cópia desconhecida ignorada: ' + k); continue; }
        r.copias[k] = t;
      }
    } else if (d.app === 'universidade-pessoal' && 'srs' in d || ('srs' in d && (('un' in d) || ('mat' in d) || ('pratica' in d) || Object.keys(ehObj(d.srs) ? d.srs : {}).some(k => /^[qg]:/.test(k))))) {
      const v = clone(d); delete v.app; delete v.exportadoEm;
      r.tipo = 'universidade-antigo'; r.criadoEm = d.exportadoEm || '';
      r.registros.up_universidade_v1 = v;
      r.avisos.push('Backup antigo, só da Universidade: as outras áreas não serão alteradas.');
    } else if ('srs' in d && ('savedAt' in d || 'xp' in d || 'targetLang' in d || 'customWords' in d)) {
      const v = clone(d); delete v.app; if (v.version === undefined) v.version = 2;
      r.tipo = 'idiomas-antigo'; r.criadoEm = d.savedAt || '';
      r.registros.up_idiomas_v2 = v;
      r.avisos.push('Backup antigo, só de Idiomas: as outras áreas não serão alteradas.');
    } else { r.erros.push('Formato não reconhecido: não é um backup do app.'); return r; }

    for (const [k, v] of Object.entries(r.registros)) r.erros.push(...validarRegistro(k, v));
    if (r.erros.length) return r;
    if (r.registros.up_universidade_v1) {
      const m = migrarUniversidade(r.registros.up_universidade_v1, quando);
      if (m.erros) { r.erros.push(...m.erros); return r; }
      r.registros.up_universidade_v1 = m.valor; r.migracoes = m.migracoes;
    }
    if (!Object.keys(r.registros).length && !Object.keys(r.copias).length) { r.erros.push('O backup não contém registros.'); return r; }
    r.ok = true;
    return r;
  }

  // ---------------------------------------------------------------- mescla
  function mesclar(a, b, cam, conf, ignorar) {
    if (igual(a, b)) return clone(a);
    if (a === undefined) return clone(b);
    if (b === undefined) return clone(a);
    if (cam.length === 1 && ignorar.includes(cam[0])) return clone(a);
    // Um cartão de revisão é uma unidade: misturar campos de dois históricos geraria um cartão que nunca existiu.
    const atomico = cam.length === 2 && cam[0] === 'srs';
    if (!atomico && ehObj(a) && ehObj(b)) {
      const out = {};
      for (const k of Object.keys(a).concat(Object.keys(b).filter(k => !(k in a)))) out[k] = mesclar(a[k], b[k], cam.concat(k), conf, ignorar);
      return out;
    }
    if (!atomico && Array.isArray(a) && Array.isArray(b)) {
      const comId = l => l.every(x => ehObj(x) && typeof x.id === 'string');
      const out = clone(a);
      if (comId(a) && comId(b)) {
        for (const x of b) { const i = out.findIndex(y => y.id === x.id); if (i < 0) out.push(clone(x)); else out[i] = mesclar(out[i], x, cam.concat(x.id), conf, ignorar); }
      } else for (const x of b) if (!out.some(y => igual(y, x))) out.push(clone(x));
      return out;
    }
    conf.push({ caminho: cam.join(' › '), atual: clone(a), backup: clone(b) });
    return clone(a);
  }

  // ---------------------------------------------------------------- plano (o que será gravado; nada é gravado aqui)
  // modo: 'substituir' (as áreas do backup substituem as do aparelho) ou 'mesclar'.
  function planejar(analise, modo, storage, quando) {
    const st = storage || storagePadrao(), em = quando || agora();
    const p = { modo, escritas: {}, criar: {}, conflitos: [], areas: [], copiasNovas: 0, copiasRepetidas: 0 };
    const existentes = chaves(st);
    const textoDe = k => { try { return st.getItem(k); } catch (e) { return null; } };
    const nomeLivre = base => { let nome = base, i = 2; while (existentes.includes(nome) || nome in p.criar) nome = base + ':' + i++; return nome; };
    // Cópia nova, sem repetir uma que já existe com o mesmo conteúdo.
    const guardar = (prefixoChave, texto) => {
      const ja = existentes.concat(Object.keys(p.criar)).some(k => k.startsWith(prefixoChave) && (k in p.criar ? p.criar[k] : textoDe(k)) === texto);
      if (ja) { p.copiasRepetidas++; return; }
      p.criar[nomeLivre(prefixoChave + em)] = texto; p.copiasNovas++;
    };
    const conflitosNovos = [];
    for (const k of PRINCIPAIS) {
      if (!(k in analise.registros) || k === CHAVE_CONFLITOS) continue;
      const bk = analise.registros[k], t = textoDe(k), atual = t === null ? undefined : lerJson(t);
      if (t !== null && atual === undefined) guardar('up_quarentena:' + k + ':', t); // registro atual ilegível: guardado antes de ser trocado
      const area = { chave: k, nome: NOMES[k], atual: resumir(k, atual), backup: resumir(k, bk), acao: '', conflitos: 0 };
      let novo;
      if (modo === 'mesclar' && atual !== undefined) {
        const conf = [];
        novo = mesclar(atual, bk, [], conf, PREFERENCIAS[k] || []);
        area.conflitos = conf.length;
        conf.forEach(c => conflitosNovos.push(Object.assign({ chave: k, em, backupDe: analise.criadoEm || '' }, c)));
        area.acao = igual(novo, atual) ? 'sem mudança' : 'mesclar';
      } else { novo = bk; area.acao = atual === undefined ? 'criar' : igual(atual, bk) ? 'sem mudança' : 'substituir'; }
      area.resultado = resumir(k, novo);
      if (area.acao !== 'sem mudança') p.escritas[k] = JSON.stringify(novo);
      p.areas.push(area);
    }
    // Conflitos: sempre acumulados (os de restaurações anteriores, os do aparelho e os do backup), sem repetir.
    {
      const t = textoDe(CHAVE_CONFLITOS), atual = t === null ? undefined : lerJson(t);
      if (t !== null && atual === undefined) guardar('up_quarentena:' + CHAVE_CONFLITOS + ':', t);
      const itens = (atual && Array.isArray(atual.itens) ? atual.itens : []).slice();
      const chaveItem = c => canonico([c.chave, c.caminho, c.backup]);
      const vistos = new Set(itens.map(chaveItem));
      const vindos = ((analise.registros[CHAVE_CONFLITOS] || {}).itens || []).concat(conflitosNovos);
      let novos = 0;
      for (const c of vindos) if (!vistos.has(chaveItem(c))) { vistos.add(chaveItem(c)); itens.push(c); novos++; }
      p.conflitos = conflitosNovos;
      if (novos) p.escritas[CHAVE_CONFLITOS] = JSON.stringify({ versao: 1, itens });
    }
    // Cópias do backup: nunca sobrescrevem nada. Registro principal ilegível no backup volta como quarentena.
    for (const [k, t] of Object.entries(analise.copias)) {
      if (PRINCIPAIS.includes(k)) { guardar('up_quarentena:' + k + ':', t); continue; }
      const atual = textoDe(k);
      if (atual === t) { p.copiasRepetidas++; continue; }
      if (atual === null && !(k in p.criar)) { p.criar[k] = t; p.copiasNovas++; continue; }
      const base = LEGADO.includes(k) ? 'up_quarentena:' + k + ':restaurada:' : k + ':restaurada:';
      guardar(base, t);
    }
    p.mudancas = Object.keys(p.escritas).length + Object.keys(p.criar).length;
    return p;
  }

  // ---------------------------------------------------------------- aplicar, com cópia prévia, diário e reversão
  function confere(st, k, t) { try { return st.getItem(k) === t; } catch (e) { return false; } }

  // Impressão de um texto (tamanho + FNV-1a de 32 bits). Serve só para reconhecer, na reabertura, se uma gravação
  // chegou ao fim. Não é verificação de segurança.
  function impressao(t) {
    if (t === null || t === undefined) return null;
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return t.length + ':' + h.toString(16);
  }
  const ler = (st, k) => { try { return st.getItem(k); } catch (e) { return undefined; } };
  // Remove e confere. Retorna true só se a chave não existe mais.
  function remover(st, k) { try { st.removeItem(k); } catch (e) {} return ler(st, k) === null; }

  // Retorna { ok, copia, etapa, erro, desfeito, diarioPendente }.
  // ok: true só depois de conferir cada gravação. Se o diário não puder ser apagado no fim, ok continua true
  // (os dados estão gravados e conferidos), mas diarioPendente avisa que a próxima abertura precisa concluir a limpeza
  // — ela reconhece pela impressão que a restauração terminou e NÃO a desfaz.
  function aplicar(plano, storage, quando) {
    const st = storage || storagePadrao(), em = quando || agora();
    if (!st) return { ok: false, etapa: 'armazenamento', erro: 'armazenamento indisponível' };
    if (!plano.mudancas) return { ok: true, copia: null, nada: true };
    const pend = ler(st, CHAVE_DIARIO);
    if (pend === undefined) return { ok: false, etapa: 'armazenamento', erro: 'não foi possível ler o armazenamento' };
    if (pend !== null) return { ok: false, etapa: 'pendente', erro: 'há uma restauração anterior incompleta' };
    const anteriores = {};
    for (const k of Object.keys(plano.escritas)) { const t = ler(st, k); if (t === undefined) return { ok: false, etapa: 'leitura', erro: 'não foi possível ler ' + k }; anteriores[k] = t; }
    for (const k of Object.keys(plano.criar)) { if (ler(st, k) !== null) return { ok: false, etapa: 'plano', erro: 'a cópia ' + k + ' apareceu durante a restauração' }; }
    // 1. Cópia do estado atual (só o que vai mudar), conferida. Nunca é apagada depois de conferida.
    let copia = PREFIXO_PRE + em; for (let i = 2; ler(st, copia) !== null; i++) copia = PREFIXO_PRE + em + ':' + i;
    const textoCopia = JSON.stringify({ formato: 'up-pre-restauracao/1', em, anteriores });
    try { st.setItem(copia, textoCopia); } catch (e) { remover(st, copia); return { ok: false, etapa: 'copia', erro: nomeErro(e) }; }
    if (!confere(st, copia, textoCopia)) { remover(st, copia); return { ok: false, etapa: 'copia', erro: 'cópia prévia não conferiu' }; }
    // 2. Diário, com a impressão do que será gravado: na reabertura distingue "terminou" de "parou no meio".
    const alvo = {};
    for (const [k, t] of Object.entries(plano.escritas).concat(Object.entries(plano.criar))) alvo[k] = impressao(t);
    const diario = JSON.stringify({ versao: 2, copia, chaves: Object.keys(plano.escritas), criadas: Object.keys(plano.criar), alvo, inicio: em });
    let erroDiario = null;
    try { st.setItem(CHAVE_DIARIO, diario); if (!confere(st, CHAVE_DIARIO, diario)) erroDiario = 'diário não conferiu'; } catch (e) { erroDiario = nomeErro(e); }
    if (erroDiario) {
      // Nada foi gravado nos registros. Se o diário incompleto não sair, a próxima abertura o trata (a cópia fica).
      const limpo = remover(st, CHAVE_DIARIO);
      return { ok: false, etapa: 'diario', erro: erroDiario, copia, diarioPendente: !limpo };
    }
    // 3. Gravações, cada uma conferida. Registros principais primeiro, depois as cópias.
    const ordem = Object.entries(plano.escritas).concat(Object.entries(plano.criar));
    for (const [k, t] of ordem) {
      let erro = null;
      try { st.setItem(k, t); if (!confere(st, k, t)) erro = 'gravação não conferiu'; } catch (e) { erro = nomeErro(e); }
      if (erro) { const r = desfazer(st); return { ok: false, etapa: 'gravacao', chave: k, erro, copia, desfeito: r.desfeito, diarioPendente: !r.diarioApagado }; }
    }
    // 4. Concluído: apaga o diário e confere.
    const apagado = remover(st, CHAVE_DIARIO);
    return { ok: true, copia, diarioPendente: !apagado };
  }
  const nomeErro = e => String(e && (e.name === 'QuotaExceededError' ? 'sem espaço no armazenamento' : e.message || e.name) || e);

  // Volta ao estado anterior a partir do diário e da cópia (que nunca é apagada).
  // Retorna { desfeito, diarioApagado }: desfeito = todos os registros conferidos iguais aos de antes.
  function desfazer(storage) {
    const st = storage || storagePadrao();
    let d, c;
    try { d = JSON.parse(st.getItem(CHAVE_DIARIO)); c = JSON.parse(st.getItem(d.copia)); } catch (e) { return { desfeito: false, diarioApagado: false }; }
    if (!ehObj(d) || !ehObj(c) || !ehObj(c.anteriores)) return { desfeito: false, diarioApagado: false };
    let ok = true;
    // Primeiro remove o que a restauração criou (libera espaço), depois devolve os valores anteriores.
    for (const k of d.criadas || []) if (!remover(st, k)) ok = false;
    for (const [k, t] of Object.entries(c.anteriores)) {
      try { if (t === null) st.removeItem(k); else st.setItem(k, t); } catch (e) {}
      if (ler(st, k) !== t) ok = false;
    }
    // O diário só sai quando tudo voltou: se sair antes, ninguém mais saberia que algo ficou pela metade.
    const diarioApagado = ok ? remover(st, CHAVE_DIARIO) : false;
    return { desfeito: ok, diarioApagado };
  }

  // A restauração descrita no diário chegou ao fim? (todas as gravações estão no aparelho, conferidas pela impressão)
  function terminou(st, d) {
    if (!ehObj(d) || !ehObj(d.alvo)) return false;
    const ks = Object.keys(d.alvo);
    return ks.length > 0 && ks.every(k => impressao(ler(st, k)) === d.alvo[k]);
  }

  // Na abertura do app (antes de qualquer área ler seus dados).
  // estado: 'nada' | 'descartado' (diário incompleto; nenhum registro tinha mudado) | 'concluida' (terminou; só faltava apagar o diário) | 'desfeita' (parou no meio e foi desfeita)
  //       | 'travada' (situação resolvida nos dados, mas o diário não sai: gravações bloqueadas nesta sessão)
  //       | 'falhou' (não foi possível desfazer: gravações bloqueadas) | 'indisponivel'
  function recuperar(storage) {
    const st = storage || storagePadrao();
    const t = st ? ler(st, CHAVE_DIARIO) : undefined;
    if (t === undefined) return { estado: 'indisponivel' };
    if (t === null) return { estado: 'nada' };
    let d = null; try { d = JSON.parse(t); } catch (e) {}
    const copia = (ehObj(d) && typeof d.copia === 'string' && d.copia) || '';
    const copiaExiste = !!copia && typeof ler(st, copia) === 'string';
    // Diário ilegível = nunca chegou a ser conferido, e aplicar() só grava registros depois de conferir o diário.
    // Então nenhum registro foi alterado: basta descartá-lo.
    if (!ehObj(d) || !Array.isArray(d.chaves)) return remover(st, CHAVE_DIARIO) ? { estado: 'descartado' } : { estado: 'travada', copia, copiaExiste, de: 'descartado' };
    if (terminou(st, d)) return remover(st, CHAVE_DIARIO) ? { estado: 'concluida', copia, copiaExiste } : { estado: 'travada', copia, copiaExiste, de: 'concluida' };
    const r = desfazer(st);
    if (r.desfeito && r.diarioApagado) return { estado: 'desfeita', copia, copiaExiste };
    if (r.desfeito) return { estado: 'travada', copia, copiaExiste, de: 'desfeita' };
    return { estado: 'falhou', copia, copiaExiste };
  }

  // ---------------------------------------------------------------- abertura do app
  const N = g.UPNucleo;
  const rec = recuperar();
  if (N && N.aviso) {
    if (rec.estado === 'desfeita') N.aviso('informacao', '', 'A última recuperação de cópia não terminou. O app desfez o que tinha começado e conferiu: seus estudos estão como antes dela. Você pode tentar de novo.');
    if (rec.estado === 'travada' || rec.estado === 'falhou') {
      // Situação incerta: nenhuma área grava por cima até resolver (docs/recuperacao.md §4). A cópia anterior fica guardada.
      PRINCIPAIS.forEach(k => N.bloquear(k, 'restauração incompleta', true));
      const base = rec.estado === 'falhou'
        ? 'A última recuperação de cópia não terminou e o app não conseguiu desfazê-la sozinho.'
        : 'A última recuperação de cópia deixou uma pendência que o app não conseguiu limpar.';
      N.aviso('restauracao', rec.copiaExiste ? rec.copia : '', base + ' Para não arriscar seus dados, nada será salvo até isso ser resolvido. '
        + (rec.copiaExiste ? 'Toque em "Baixar cópia", guarde o arquivo e feche e abra o app de novo. Se o aviso continuar, peça ajuda.' : 'Feche e abra o app de novo. Se o aviso continuar, peça ajuda.'));
    }
  }

  // ---------------------------------------------------------------- proteção do armazenamento (P0, 20/12/2026)
  // 1. Pede ao navegador que não apague os dados deste site sozinho quando faltar espaço (navigator.storage.persist).
  //    O navegador decide; o resultado fica anotado (true, false ou null = não deu para saber).
  // 2. Anota a data da última cópia salva, venha ela do botão da Universidade, de Idiomas ou das Recomendações.
  // Registro só deste aparelho, fora do backup: não lê nem muda nenhuma chave de estudo.
  const CHAVE_PROTECAO = 'up_protecao_v1';
  function lerProtecao(storage) {
    const r = N ? N.ler(CHAVE_PROTECAO, storage) : { estado: 'vazio' };
    const v = r.estado === 'ok' ? r.valor : {};
    return { persistente: typeof v.persistente === 'boolean' ? v.persistente : null,
      conferidoEm: typeof v.conferidoEm === 'string' ? v.conferidoEm : '', ultimaCopia: typeof v.ultimaCopia === 'string' ? v.ultimaCopia : '' };
  }
  const gravarProtecao = (mudanca, storage) => !!N && N.gravar(CHAVE_PROTECAO, Object.assign(lerProtecao(storage), mudanca), storage);
  async function protegerArmazenamento(storage, nav) {
    const sm = (nav || g.navigator || {}).storage;
    let persistente = null;
    if (sm && typeof sm.persisted === 'function') {
      try {
        persistente = !!(await sm.persisted());
        if (!persistente && typeof sm.persist === 'function') persistente = !!(await sm.persist());
      } catch (e) { persistente = null; }
    }
    gravarProtecao({ persistente, conferidoEm: agora() }, storage);
    return persistente;
  }
  const registrarCopia = (quando, storage) => gravarProtecao({ ultimaCopia: quando || agora() }, storage);
  // Dia local (AAAA-MM-DD) da última cópia, ou '' se nunca houve.
  function ultimaCopiaDia(storage) {
    const d = new Date(lerProtecao(storage).ultimaCopia);
    if (isNaN(d)) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (g.document && rec.estado !== 'travada' && rec.estado !== 'falhou') protegerArmazenamento().catch(() => {});

  // ---------------------------------------------------------------- interface (só no navegador)
  // Diretriz de simplicidade (docs/diretrizes.md): linguagem simples, decisões técnicas automáticas,
  // só aparece o que depende do estudante; detalhes técnicos ficam em "Detalhes" (fechado).
  // Decisão automática: recuperar = MESCLAR (nada deste aparelho é apagado; diferenças ficam guardadas).
  // "Substituir" continua disponível dentro de "Detalhes", para quem quer voltar exatamente ao conteúdo do arquivo.
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dataBR = iso => { if (!iso) return ''; const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }); };

  function baixarTexto(texto, nome) {
    const d = g.document, a = d.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    a.download = nome; d.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function exportar() {
    const quando = agora();
    const b = await criar(null, quando);
    baixarTexto(JSON.stringify(b, null, 2), nomeArquivo(quando));
    registrarCopia(quando);
    return b;
  }

  // Estilos da janela (próprios, para não depender do resto do app). Celular: folha que sobe de baixo; computador: centro.
  const CSS = `#up-backup{position:fixed;inset:0;z-index:9998;background:rgba(15,23,42,.55);display:flex;align-items:flex-end;justify-content:center;padding:12px;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
#up-backup .upb-caixa{background:#fff;color:#0f172a;border-radius:20px;max-width:480px;width:100%;max-height:90vh;overflow:auto;padding:22px 20px 18px;box-shadow:0 20px 50px rgba(0,0,0,.3)}
#up-backup h2{margin:0 0 8px;font-size:20px;line-height:1.3}
#up-backup p{margin:0 0 12px}
#up-backup .upb-ok{display:flex;gap:10px;align-items:flex-start;background:#ecfdf5;color:#065f46;border-radius:14px;padding:12px 14px;margin:0 0 14px;font-size:15px}
#up-backup .upb-ruim{background:#fef2f2;color:#991b1b}
#up-backup ul.upb-lista{margin:0 0 14px;padding-left:22px;list-style:disc}
#up-backup ul.upb-lista li{margin:2px 0}
#up-backup .upb-bts{display:flex;flex-direction:column-reverse;gap:8px;margin-top:6px}
#up-backup button{border:0;border-radius:14px;padding:13px 16px;font:700 16px/1.2 inherit;cursor:pointer;min-height:48px}
#up-backup .upb-pri{background:#4f46e5;color:#fff}
#up-backup .upb-sec{background:#f1f5f9;color:#0f172a}
#up-backup button:focus-visible{outline:3px solid #a5b4fc;outline-offset:2px}
#up-backup details{margin:14px 0 4px;border-top:1px solid #e2e8f0;padding-top:10px;font-size:14px;color:#334155}
#up-backup summary{cursor:pointer;font-weight:600;color:#475569;padding:4px 0}
#up-backup table{width:100%;border-collapse:collapse;font-size:13px;margin:4px 0 10px}
#up-backup th{text-align:left;color:#64748b;font-weight:600}
#up-backup td,#up-backup th{padding:2px 4px}
#up-backup fieldset{border:1px solid #cbd5e1;border-radius:12px;padding:6px 12px 8px;margin:10px 0}
#up-backup label{display:block;margin:6px 0}
@media (min-width:640px){#up-backup{align-items:center}#up-backup .upb-bts{flex-direction:row;justify-content:flex-end}}`;

  function painel(titulo, corpoHtml) {
    const d = g.document;
    fechar();
    if (!d.getElementById('upb-css')) { const st = d.createElement('style'); st.id = 'upb-css'; st.textContent = CSS; d.head.appendChild(st); }
    const fundo = d.createElement('div'); fundo.id = 'up-backup';
    fundo.innerHTML = `<div class="upb-caixa" role="dialog" aria-modal="true" aria-labelledby="upb-tit"><h2 id="upb-tit">${esc(titulo)}</h2>${corpoHtml}</div>`;
    d.body.appendChild(fundo);
    const foco = fundo.querySelector('.upb-pri') || fundo.querySelector('button'); if (foco) foco.focus();
    return fundo;
  }
  function fechar() { const el = g.document && g.document.getElementById('up-backup'); if (el) el.remove(); }
  const botaoFechar = rotulo => `<div class="upb-bts"><button type="button" class="upb-sec" data-upb="fechar">${rotulo || 'Fechar'}</button></div>`;
  function ligarFechar(el) { const b = el.querySelector('[data-upb="fechar"]'); if (b) b.onclick = fechar; }

  // O que o arquivo tem, em frases curtas (só o que existe).
  function frasesConteudo(analise) {
    const r = analise.registros, f = [];
    const u = r.up_universidade_v1;
    if (u) { const n = Object.keys(u.un || {}).length; f.push(n ? `Universidade: registros de ${n} unidade${n === 1 ? '' : 's'}, revisões e anotações` : 'Universidade: cartões, anotações e preferências'); }
    if (r.up_idiomas_v2) f.push('Idiomas: inglês e mandarim (palavras, revisões e XP)');
    if (r.up_trilha_v1) f.push('Trilha de lições');
    if (r.up_libras_v1) f.push('Libras');
    if (r.up_recomendacoes_v1) f.push('Aulas e recomendações marcadas');
    if (Object.keys(analise.copias).length) f.push('Cópias de segurança guardadas pelo app');
    return f;
  }

  // Erro técnico → frase simples. Os motivos técnicos ficam em "Detalhes".
  function fraseErro(erros) {
    const t = erros.join(' ');
    if (/vazio|JSON válido|não contém um backup/.test(t)) return 'Este arquivo está danificado ou incompleto.';
    if (/integridade/.test(t)) return 'Este arquivo foi modificado depois de salvo, então não é seguro usá-lo.';
    if (/mais nova|mais novo|bancos/.test(t)) return 'Esta cópia foi feita numa versão mais nova do app. Recarregue a página para atualizar o app e tente de novo.';
    if (/não reconhecido|não contém registros/.test(t)) return 'Este arquivo não é uma cópia dos seus estudos.';
    if (/formato antigo do TriLingua/.test(t)) return 'Esta cópia é de uma versão muito antiga do TriLingua e não pode ser usada aqui.';
    return 'Este arquivo tem informações com problema e não pode ser usado.';
  }
  function mostrarErros(erros) {
    const el = painel('Não deu para usar este arquivo', `<div data-upb="erros">
      <p>${esc(fraseErro(erros))}</p>
      <div class="upb-ok">✓ <span>Nada foi alterado. Seus estudos neste aparelho continuam como estavam.</span></div>
      <details><summary>Detalhes</summary><ul class="upb-lista">${erros.slice(0, 12).map(e => `<li>${esc(e)}</li>`).join('')}</ul></details></div>${botaoFechar()}`);
    ligarFechar(el);
  }

  const tabelaAreas = areas => areas.map(a => {
    const linhas = a.backup.map(([rot, v], i) => `<tr><td>${esc(rot)}</td><td>${(a.atual[i] || [, '—'])[1]}</td><td>${v}</td><td>${(a.resultado[i] || [, '—'])[1]}</td></tr>`).join('');
    const acao = { criar: 'será criada', substituir: 'será substituída', mesclar: 'será mesclada', 'sem mudança': 'sem mudança' }[a.acao];
    return `<div class="upb-area" data-chave="${esc(a.chave)}" data-acao="${esc(a.acao)}"><b>${esc(a.nome)}</b> <small>· ${acao}${a.conflitos ? ` · <span data-conflitos="${a.conflitos}">${a.conflitos} diferença(s) guardada(s)</span>` : ''}</small>
      <table><thead><tr><th></th><th>Aparelho</th><th>Arquivo</th><th>Depois</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
  }).join('');

  function mostrarPrevia(analise) {
    let modo = 'mesclar'; // automático e seguro: nada do aparelho é apagado
    const el = painel('Recuperar seus estudos', '<div data-upb="previa"></div>');
    const caixa = el.querySelector('[data-upb="previa"]');
    let aberto = false;
    const desenhar = () => {
      const p = planejar(analise, modo);
      const quando = dataBR(analise.criadoEm);
      const conflitos = p.conflitos.length;
      caixa.innerHTML = `<p>${quando ? `Cópia de <b>${esc(quando)}</b>. ` : ''}Ela tem:</p>
        <ul class="upb-lista">${frasesConteudo(analise).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        ${p.mudancas ? `<div class="upb-ok">✓ <span>${modo === 'mesclar'
          ? 'Nada do que está neste aparelho será apagado. O que estiver na cópia e faltar aqui será acrescentado.'
          : 'Antes de trocar, o app guarda o que está neste aparelho. Você pode voltar atrás.'}</span></div>`
          : '<div class="upb-ok">✓ <span>Tudo o que está nesta cópia já está neste aparelho. Não há nada para recuperar.</span></div>'}
        ${conflitos ? `<p data-upb="aviso-diferencas">Algumas informações estão diferentes entre a cópia e este aparelho. Mantivemos as deste aparelho e guardamos as da cópia, sem perder nada.</p>` : ''}
        <details data-upb="detalhes" ${aberto ? 'open' : ''}><summary>Detalhes e opções avançadas</summary>
          ${analise.avisos.length ? `<ul class="upb-lista">${analise.avisos.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
          ${analise.migracoes.length ? `<p data-upb="migracoes">A cópia é de uma versão anterior e será atualizada automaticamente: ${analise.migracoes.map(esc).join('; ')}.</p>` : ''}
          <div data-upb="areas">${tabelaAreas(p.areas)}</div>
          <p>Cópias de segurança no arquivo: ${p.copiasNovas} nova(s), ${p.copiasRepetidas} já presente(s). Nenhuma cópia deste aparelho é apagada.
          Antes de gravar, o estado atual fica guardado (up_pre_restauracao); se algo falhar, tudo volta ao que era.</p>
          <fieldset><legend>Como recuperar</legend>
            <label><input type="radio" name="upb-modo" value="mesclar" ${modo === 'mesclar' ? 'checked' : ''}> <b>Juntar</b> (recomendado): acrescenta o que falta e não apaga nada.</label>
            <label><input type="radio" name="upb-modo" value="substituir" ${modo === 'substituir' ? 'checked' : ''}> <b>Trocar</b>: as áreas da cópia ficam exatamente como no arquivo. O estado atual fica guardado numa cópia de segurança.</label>
          </fieldset>
          <p><button type="button" class="upb-sec" data-upb="baixar-atual">Salvar antes uma cópia deste aparelho</button></p>
        </details>
        <div class="upb-bts"><button type="button" class="upb-sec" data-upb="cancelar">${p.mudancas ? 'Cancelar' : 'Fechar'}</button>
          <button type="button" class="upb-pri" data-upb="confirmar" ${p.mudancas ? '' : 'disabled hidden'}>Recuperar</button></div>`;
      caixa.querySelector('details').addEventListener('toggle', e => { aberto = e.target.open; });
    };
    desenhar();
    caixa.addEventListener('change', e => { if (e.target.name === 'upb-modo') { modo = e.target.value; desenhar(); } });
    caixa.addEventListener('click', e => {
      const b = e.target.closest('[data-upb]'); if (!b) return;
      if (b.dataset.upb === 'cancelar') fechar();
      else if (b.dataset.upb === 'baixar-atual') exportar();
      else if (b.dataset.upb === 'confirmar') {
        const r = aplicar(planejar(analise, modo)); // recalculado agora, sobre o estado atual do aparelho
        if (r.ok) {
          // As áreas abertas têm os dados antigos na memória: nada mais é gravado nesta sessão e o app recarrega.
          if (N && N.congelar) N.congelar();
          painel('Pronto!', `<p data-upb="sucesso" data-pendente="${r.diarioPendente ? 1 : 0}">Seus estudos foram recuperados e conferidos. O app vai recarregar em um instante.</p>`);
          setTimeout(() => { try { g.location.reload(); } catch (e) {} }, 1200);
          return;
        }
        // Situação incerta (não desfeita ou pendência no armazenamento): nada mais é gravado até reabrir o app.
        const incerto = r.diarioPendente || (r.etapa === 'gravacao' && !r.desfeito);
        if (incerto && N && N.congelar) N.congelar();
        const [titulo, txt] = incerto
          ? ['A recuperação não terminou', 'Houve um problema ao gravar neste aparelho e o app não conseguiu conferir que tudo voltou ao normal. Uma cópia do que havia antes ficou guardada. Para não arriscar seus dados, nada será salvo agora: feche e abra o app, e ele vai tentar resolver.']
          : r.etapa === 'copia' || r.etapa === 'diario'
          ? ['Falta espaço neste aparelho', 'O navegador está sem espaço para guardar uma cópia de segurança antes de recuperar, então a recuperação não foi feita. Seus estudos não foram alterados.']
          : r.etapa === 'gravacao' ? ['Não deu para recuperar', 'Houve um problema ao gravar (provavelmente falta de espaço). O app desfez o que tinha começado e conferiu: seus estudos estão como antes.']
          : r.etapa === 'pendente' ? ['Há uma recuperação anterior pendente', 'Feche e abra o app antes de tentar de novo. Seus estudos não foram alterados.']
          : ['Não deu para recuperar', 'Seus estudos não foram alterados. Tente de novo.'];
        const f = painel(titulo, `<p data-upb="falha" data-etapa="${esc(r.etapa)}">${txt}</p>
          <details><summary>Detalhes</summary><p>Etapa: ${esc(r.etapa)}${r.erro ? ' · ' + esc(r.erro) : ''}</p></details>${botaoFechar()}`);
        ligarFechar(f);
      }
    });
  }

  async function restaurarTexto(texto) {
    const a = await analisar(texto);
    if (!a.ok) mostrarErros(a.erros); else mostrarPrevia(a);
    return a;
  }
  function escolherArquivo() {
    const d = g.document, inp = d.createElement('input');
    inp.type = 'file'; inp.accept = 'application/json,.json'; inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) f.text().then(restaurarTexto, () => mostrarErros(['Não foi possível ler o arquivo.'])); };
    d.body.appendChild(inp); inp.click();
  }

  g.UPBackup = { FORMATO, PRINCIPAIS, CHAVE_DIARIO, CHAVE_CONFLITOS, PREFIXO_PRE, canonico, sha256, resumir, validarRegistro,
    criar, analisar, planejar, aplicar, desfazer, recuperar, terminou, impressao, mesclar, nomeArquivo, exportar, escolherArquivo, restaurarTexto,
    CHAVE_PROTECAO, lerProtecao, protegerArmazenamento, registrarCopia, ultimaCopiaDia };
})(typeof window !== 'undefined' ? window : globalThis);
