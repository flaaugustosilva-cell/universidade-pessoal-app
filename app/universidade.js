// Universidade Pessoal — área Universidade (currículo, domínio, revisões, aulas, materiais).
// Regras: Documento 01 (Currículo Progressivo), 02 (Modelos e Metodologias — MAPII) e 03 (Guia de Funcionamento),
// versão 1.1, 11/12/2026 (conferido em 16/12/2026).
// - Domínio acadêmico em NA e D0–D5, registrado por objetivo, com data e evidência. Nunca inferido de XP,
//   tempo ou quantidade/percentual de exercícios.
// - XP pertence só à área Idiomas.
// - Revisões propostas após 1, 7, 30 e 90 dias, com a data real registrada.
// - O conteúdo das unidades vem de dados/unidades/ (um arquivo por unidade); o app não inventa conteúdo.
// Tudo o que você digita ou marca fica só neste aparelho (localStorage).
(function () {
  'use strict';
  const T = window.__trilingua || {};
  const C = window.UP_CURRICULO || { modulos: [], percursos: [] };
  const CMP = window.UP_COMPLEMENTOS || { materiais: [], extensivo: {}, radicais: [] };
  // Itens marcados "obsoleto": true continuam nos arquivos (o ID nunca é reutilizado e o histórico fica ligado a ele),
  // mas saem das telas, dos cartões e dos exercícios.
  const ativos = l => (l || []).filter(x => x && !x.obsoleto);
  const UNIDADES = (window.UP_UNIDADES_LISTA || []).slice().sort((a, b) => a.codigo.localeCompare(b.codigo)).map(u => Object.assign({}, u, {
    objetivos: ativos(u.objetivos),
    etapas: ativos(u.etapas).map(e => Object.assign({}, e, { perguntas: ativos(e.perguntas), praticas: ativos(e.praticas), glossario: ativos(e.glossario) }))
  }));
  const SIT = window.UP_SITUACAO || null;    // ponto de retomada
  const DOCS = window.UP_DOCUMENTOS || [];   // documentos de referência (versão e estado)
  const KEY = 'up_universidade_v1';
  const KEY_ANTIGA = 'trilingua_teste_estudos_v2'; // área Estudos da versão de teste (TriLingua)
  const DAY = 864e5;
  const NEW_PER_DAY = 10;
  const TABS = ['trilha', 'caderno', 'exercicios', 'aulas', 'materiais', 'percurso'];
  const CAD = window.UP_CADERNO || { modulos: {}, unidades: {}, autores: [], resumos: {} };
  const STATUS = ['Quero ver', 'Em andamento', 'Concluído'];
  const TIPOS = ['Vídeo', 'Texto', 'Artigo', 'Livro', 'Enciclopédia', 'Filme', 'Atividade'];
  const META_SEMANA = { en: 140, zh: 70 }; // minutos por semana (Bloco C do plano de idiomas)
  const VERTENTES = [
    ['input', 'Ouvir e ler', 'Entrada com foco no sentido: podcasts, vídeos, textos fáceis'],
    ['output', 'Falar e escrever', 'Produção com foco no sentido: contar, explicar, escrever'],
    ['lingua', 'Estudar a língua', 'Vocabulário, gramática, pronúncia, tons, caracteres'],
    ['fluencia', 'Fluência', 'Repetir o que já sabe, mais rápido e sem travar']
  ];

  // ---------------------------------------------------------------- MAPII (Documento 02)
  const NIVEIS = [
    ['NA', 'Não avaliado', 'Ainda não há evidência; não equivale a D0.'],
    ['D0', 'Não demonstrado', 'Tentativa realizada sem evidência suficiente de compreensão.'],
    ['D1', 'Reconhecimento', 'Identifica termos e exemplos familiares, com apoio.'],
    ['D2', 'Compreensão inicial', 'Explica a ideia central, mas ainda apresenta lacunas ou precisa de apoio.'],
    ['D3', 'Domínio funcional', 'Explica, justifica e aplica corretamente em tarefa inédita de complexidade adequada, sem ajuda relevante.'],
    ['D4', 'Domínio avançado', 'Integra conceitos, compara alternativas, explica limites e transfere a contextos variados.'],
    ['D5', 'Domínio especializado', 'Investiga e produz soluções ou análises rigorosas em problemas especializados, com evidências consistentes.']
  ];
  const nivelRank = n => n === 'NA' || !n ? -1 : parseInt(String(n).slice(1), 10);
  const nivelNome = n => (NIVEIS.find(x => x[0] === n) || NIVEIS[0])[1];
  const MODALIDADES = ['Diagnóstica', 'Formativa', 'Domínio', 'Retenção', 'Transferência'];
  const INTERVALOS = [1, 7, 30, 90]; // proposta inicial de espaçamento (revisável)
  const VERIF = { V0: 'Referência sugerida', V1: 'Identidade bibliográfica verificada', V2: 'Consulta parcial', V3: 'Consulta integral', V4: 'Análise crítica' };
  const CICLO_DIARIO = [
    ['Recuperação', 15, 'Recordar conhecimentos sem consultar; corrigir lacunas.'],
    ['Aquisição', 55, 'Aula dialogada, explicação, demonstrações e leitura.'],
    ['Prática orientada', 40, 'Resolver problemas com exemplos e ajuda progressiva.'],
    ['Aplicação independente', 35, 'Resolver tarefa nova, argumentar, investigar ou produzir.'],
    ['Integração e idiomas', 20, 'Conectar áreas e praticar inglês e mandarim.'],
    ['Síntese e metacognição', 15, 'Explicar o aprendido, registrar erros e próximos passos.']
  ];
  // Plano do dia (Plano de Continuidade v1.1): "Continuar meus estudos" usa o ciclo de 3 h acima;
  // "Tenho menos tempo hoje" usa o dia de 1 hora. Cada bloco leva a um lugar do app. O plano vale só
  // para o dia: o que não foi feito não vira dívida no dia seguinte.
  const PLANO_DIA = {
    '3h': CICLO_DIARIO.map(([n, m, d], i) => [n, m, d, ['revisar', 'aula', 'praticar', 'atividades', 'idiomas', 'sintese'][i]]),
    '1h': [['Revisão', 10, 'Recordar sem consultar e corrigir lacunas.', 'revisar'],
      ['Aula', 20, 'Continuar a unidade em estudo.', 'aula'],
      ['Aplicação', 15, 'Resolver uma questão nova e explicar o raciocínio.', 'praticar'],
      ['Idiomas', 10, 'Inglês e mandarim: uma lição curta.', 'idiomas'],
      ['Síntese', 5, 'Avanços, dúvidas e próxima atividade.', 'sintese']]
  };
  const DIAS_SEM_COPIA = 7;
  const SEMANA = ['Revisão, avaliação e planejamento breve', 'Fundamentos e conhecimentos novos', 'Consolidação e prática', 'Aprofundamento conceitual',
    'Investigação e análise de fontes', 'Aplicação e resolução de problemas', 'Integração interdisciplinar e produção']; // índice = getDay()
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

  // ---------------------------------------------------------------- utilidades
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dstr = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const today = () => dstr(Date.now());
  const addDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return dstr(new Date(y, m - 1, d + n).getTime()); };
  const fmtDate = iso => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const validIso = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const weekStart = () => { const d = new Date(); const wd = (d.getDay() + 6) % 7; return dstr(Date.now() - wd * DAY); };
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------------------------------------------------------------- conteúdo (aulas anteriores + unidades recebidas)
  const unidadeDoc = cod => { for (const m of C.modulos) { const u = m.unidades.find(x => x.codigo === cod); if (u) return Object.assign({ modulo: m }, u); } return null; };
  const unidadeConteudo = cod => UNIDADES.find(u => u.codigo === cod) || null;
  const D = {
    curso: 'Universidade Pessoal', cadernoUrl: CMP.cadernoUrl || 'caderno/',
    aulas: [], glossario: [], materiais: (CMP.materiais || []).map(m => Object.assign({}, m)),
    praticas: {}, extensivo: CMP.extensivo || {}, radicais: CMP.radicais || []
  };
  const datas = [CMP.atualizado].concat(UNIDADES.map(u => u.atualizado || u.recebido)).filter(validIso).sort();
  D.atualizado = datas[datas.length - 1] || '';
  UNIDADES.forEach(u => {
    const doc = unidadeDoc(u.codigo);
    const ids = [];
    (u.etapas || []).forEach((e, i) => {
      const id = `${u.codigo}:${e.id || 'e' + (i + 1)}`; ids.push(id);
      D.aulas.push({ id, unidade: u.codigo, aula: u.codigo, etapa: e.nome || `Bloco ${i + 1}`, titulo: e.titulo || (doc ? doc.titulo : u.codigo),
        area: e.area || (doc ? doc.titulo : ''), ideia: e.ideia || '', pontos: e.pontos || [], perguntas: e.perguntas || [], mapa: e.mapa || '' });
      if (Array.isArray(e.praticas) && e.praticas.length) D.praticas[id] = e.praticas;
      (e.glossario || []).forEach(g => D.glossario.push({ id: g.id, t: g.t, d: g.d, e: id }));
    });
    (u.referencias || []).forEach((r, i) => D.materiais.push(Object.assign({ id: `${u.codigo}:ref${i + 1}`, etapas: ids.slice(), unidade: u.codigo }, r)));
  });
  D.glossario.sort((a, b) => a.t.localeCompare(b.t, 'pt'));
  // Etapa 03 (19/12/2026): decisões aprovadas da Biblioteca (dados/materiais-decisoes.js + app/materiais.js). Não muda IDs,
  // vínculos antigos, status nem anotações; só organiza a exibição. Sem o arquivo de decisões, tudo fica como antes.
  const BIB = window.UP_BIBLIOTECA || null, UB = window.UPBiblioteca || null;
  // Unidade ativa (efetivamente em estudo): começa em M01.U01 e acompanha a trilha oficial. As outras ficam em Próximas.
  const atuais = () => UB ? UB.unidadesAtivas(BIB, S.trilhaAtiva) : ['M01.U01'];
  const enriquecer = m => UB ? UB.enriquecer(m, BIB, S.bibRestaurados) : Object.assign({ cat: '', destinos: (m.etapas || []).map(e => [e.split(':')[0], 'principal']), estado: 'ativo', pendencias: [], original: {} }, m);
  let PC = null; // trilha interativa (app/percurso.js), criada depois do estado
  const etapaById = id => D.aulas.find(a => a.id === id);
  const etapaLabel = id => { const a = etapaById(id); return a ? `${a.aula} · ${a.etapa}` : ''; };
  // Percentual de acertos: só descreve o exercício. Não é nível de domínio (Documento 02 §5 e Documento 03 §4).
  const faixa = p => p >= 85 ? ['Muitos acertos', 'es-b4'] : p >= 60 ? ['Acertos parciais', 'es-b3'] : ['Rever o conteúdo', 'es-b2'];

  // ---------------------------------------------------------------- estado (com migração da versão de teste)
  const S = { mode: 'estudos', tab: 'caderno', exSub: 'praticar', filtro: 'all', srs: {}, newByDay: { date: '', n: 0 }, mat: {}, meusMateriais: [], matFiltro: 'all',
    pratica: {}, mapas: {}, vertentes: {}, vozVariada: false, un: {}, unAberta: '', modAberto: 'M01', contrib: {},
    hoje: { data: '', modo: '', feitos: [] }, diario: {}, ultimaCopia: '' };
  // Leitura protegida (app/nucleo.js): registro ilegível não é sobrescrito; vai para quarentena com aviso.
  const N = window.UPNucleo;
  let brutoLido = null; // texto exato lido do aparelho, para a cópia antes de qualquer migração
  {
    const lido = N.ler(KEY);
    if (lido.estado === 'ok') { brutoLido = lido.bruto; Object.assign(S, lido.valor); }
    else if (lido.estado === 'vazio') {
      // Copia (sem apagar) o progresso da área Estudos do TriLingua de teste.
      const antigo = N.ler(KEY_ANTIGA);
      if (antigo.estado === 'ok') { const o = antigo.valor; o.migradoDe = KEY_ANTIGA; o.migradoEm = new Date().toISOString(); N.gravar(KEY, o); Object.assign(S, o); }
    }
  }
  if (!S.un || typeof S.un !== 'object') S.un = {};
  if (!S.contrib || typeof S.contrib !== 'object') S.contrib = {};
  // 10/12/2026: a antiga Aula 001 virou M01.U01–U03 (Etapa n = M01.U0n). Renomeia os registros sem perder progresso.
  window.UPMigracoes.aula001(S);
  // 11/12/2026 (Fase 1): cartões passam a usar IDs permanentes (dados/ids-legado.js + app/migracoes.js).
  // Cópia prévia conferida em up_pre_migracao:..., validação antes de substituir e conflitos guardados à parte.
  // Roda sempre que houver IDs antigos no registro (inclusive progresso feito numa versão anterior após reversão).
  (function migrarIds() {
    const M = window.UPMigracoes, L = window.UP_IDS_LEGADO;
    if (!M || !L || N.bloqueada(KEY)) return;
    if (!M.pendentesIds(S, L) && (S.esquema || 1) >= M.ESQUEMA_ATUAL) return;
    let copia = null;
    if (brutoLido) { copia = N.guardarCopia(N.PREFIXO_PRE_MIGRACAO, KEY, brutoLido); if (!copia) { N.bloquear(KEY, 'sem espaço para a cópia prévia'); return; } }
    const antes = JSON.parse(JSON.stringify(S));
    const { estado } = M.idsPermanentes(antes, L);
    const erros = M.validarIds(antes, estado, L);
    if (erros.length) { N.bloquear(KEY, erros.slice(0, 3).join('; ')); return; }
    if (copia && estado.migracoes && estado.migracoes.length) estado.migracoes[estado.migracoes.length - 1].copia = copia;
    Object.keys(S).forEach(k => { delete S[k]; });
    Object.assign(S, estado);
    // Se esta gravação falhar, o registro antigo continua no aparelho e a migração é refeita na próxima abertura.
    N.gravar(KEY, S);
  })();
  // 11/12/2026: a Universidade passou a ter 4 áreas (Caderno, Exercícios, Aulas, Biblioteca).
  if (S.tab === 'curriculo') S.tab = 'caderno';
  if (S.tab === 'revisar' || S.tab === 'praticar') { S.exSub = S.tab; S.tab = 'exercicios'; }
  if (!['praticar', 'revisar', 'atividades'].includes(S.exSub)) S.exSub = 'praticar';
  if (!TABS.includes(S.tab)) S.tab = 'caderno';
  // 22/12/2026: a Trilha é a única entrada. Exercícios, Aulas e Biblioteca se abrem de dentro dela, então o app não reabre nelas.
  if (['exercicios', 'aulas', 'materiais'].includes(S.tab)) S.tab = 'trilha';
  if (S.mode !== 'idiomas') S.mode = 'estudos';
  // 17/12/2026: plano do dia, diário de sínteses e data da última cópia (campos novos; registros antigos ganham o padrão).
  if (!S.hoje || typeof S.hoje !== 'object' || !Array.isArray(S.hoje.feitos)) S.hoje = { data: '', modo: '', feitos: [] };
  if (!S.diario || typeof S.diario !== 'object' || Array.isArray(S.diario)) S.diario = {};
  if (typeof S.ultimaCopia !== 'string') S.ultimaCopia = '';
  // 19/12/2026 (Etapa 03): trilha da Universidade e Arquivo reversível da Biblioteca (campos novos, padrão vazio).
  if (!S.percurso || typeof S.percurso !== 'object' || Array.isArray(S.percurso)) S.percurso = {};
  if (!S.bibRestaurados || typeof S.bibRestaurados !== 'object' || Array.isArray(S.bibRestaurados)) S.bibRestaurados = {};
  if (!S.percursoPiloto || typeof S.percursoPiloto !== 'object' || Array.isArray(S.percursoPiloto)) S.percursoPiloto = {};
  if (typeof S.trilhaAtiva !== 'string' || !/^M\d\d\.U\d\d$/.test(S.trilhaAtiva)) S.trilhaAtiva = (BIB && BIB.unidadeInicial) || 'M01.U01';
  // save() devolve true só quando gravou; mensagens de sucesso dependem disso (toastSalvo).
  let ultimaGravacaoOk = true;
  const save = () => (ultimaGravacaoOk = N.gravar(KEY, S));
  window.__esVozVariada = !!S.vozVariada;

  // ---------------------------------------------------------------- domínio e revisões
  const reg = cod => (S.un[cod] = S.un[cod] || { aval: {}, conclusao: null, revisoes: [], passo: 0, proxima: '' });
  const nivelAtual = (cod, objId) => { const h = (S.un[cod] && S.un[cod].aval[objId]) || []; return h.length ? h[h.length - 1] : null; };
  function situacao(cod) {
    const cont = unidadeConteudo(cod), r = S.un[cod];
    if (r && r.conclusao) return ['Concluída', 'es-b4'];
    if (!cont) return r && Object.keys(r.aval || {}).length ? ['Em estudo', 'es-b3'] : ['Conteúdo não recebido', ''];
    const objs = (cont.objetivos || []).filter(o => o.essencial !== false);
    const temAval = r && Object.values(r.aval || {}).some(h => h.length);
    if (objs.length && objs.every(o => { const a = nivelAtual(cod, o.id); return a && !a.erroCritico && nivelRank(a.nivel) >= nivelRank(o.meta || cont.metaDominio || 'D3'); }))
      return ['Meta alcançada', 'es-b4'];
    return temAval ? ['Em estudo', 'es-b3'] : ['Conteúdo recebido', 'es-b5'];
  }
  // Modelo mínimo de conteúdo por unidade: o que existe e o que falta
  function completude(cont) {
    const et = (cont && cont.etapas) || [];
    return [
      ['Objetivos', !!(cont && (cont.objetivos || []).length)],
      ['Explicação', !!(cont && (cont.explicacao || et.some(e => e.ideia || (e.pontos || []).length)))],
      ['Prática', et.some(e => (e.praticas || []).length || (e.perguntas || []).length)],
      ['Avaliação', !!(cont && (cont.avaliacoes || []).length)],
      ['Fontes', !!(cont && ((cont.referencias || []).length || D.materiais.some(m => (m.etapas || []).some(id => id.startsWith(cont.codigo + ':')))))],
      ['Relação com outras unidades', !!(cont && (cont.relacoes || []).length)]
    ];
  }
  function viewCompletude(cont) {
    const c = completude(cont), falta = c.filter(x => !x[1]).map(x => x[0]);
    return `<div class="es-card"><h2 class="es-h2">Conteúdo da unidade</h2>
      <div class="es-chips">${c.map(([n, ok]) => `<span class="es-chip ${ok ? 'es-ok' : 'es-falta'}">${ok ? '✓' : '—'} ${n}</span>`).join('')}</div>
      <p class="es-muted">${falta.length ? `Falta: ${esc(falta.join(', '))}.` : 'Todos os itens do modelo mínimo estão presentes.'}</p></div>`;
  }
  // O que falta para avançar num objetivo (sem inferir domínio de aula concluída, acertos ou XP)
  function falta(a, meta) {
    const r = a ? nivelRank(a.nivel) : -1, m = nivelRank(meta);
    if (a && a.erroCritico) return 'Houve erro crítico: corrigir, praticar e reavaliar. Um erro essencial não é compensado por outros acertos.';
    if (r >= m) return `Meta ${meta} alcançada. Manter com revisões de retenção e tarefas de transferência.`;
    const prox = NIVEIS[Math.min(r + 2, NIVEIS.length - 1)];
    return `Próximo nível: ${prox[0]} — ${prox[2]} ${m - r > 1 ? `Faltam ${m - r} níveis até a meta ${meta}.` : `É a meta (${meta}).`}`;
  }
  // Registro curto de contribuições entre GPT, Gemini, Claude e estudante
  const AGENTES = ['GPT', 'Gemini', 'Claude', 'Estudante'];
  const ESTADOS = ['Pendente', 'Auditado', 'Corrigido', 'Incorporado', 'Questão aberta'];
  const DESTINOS = ['Caderno', 'App', 'Biblioteca', 'Próxima aula'];
  function viewContrib(chave, fixas) {
    const lista = (fixas || []).map(c => Object.assign({ fixa: true }, c)).concat((S.contrib[chave] || []).map((c, i) => Object.assign({ i }, c)));
    const sel = (id, ops, v) => `<select class="es-input" id="${id}">${ops.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    const k = esc(chave);
    return `<div class="es-card"><details class="es-details" ${lista.length ? 'open' : ''}><summary>Contribuições (${lista.length})</summary>
      <p class="es-muted">Quem contribuiu, com base em quê, em que estado está e para onde vai. Sem relatórios extensos.</p>
      ${lista.length ? `<div class="es-mini">${lista.map(c => `<div class="es-mrow"><div><b>${esc(c.agente)} · ${esc(c.contribuicao)}</b><small>${fmtDate(c.data)}${c.fonte ? ' · fonte/evidência: ' + esc(c.fonte) : ''} · destino: ${esc(c.destino)}</small></div>
        ${c.fixa ? `<span class="es-badge">${esc(c.estado)}</span>` : `<select class="es-input es-mini-sel" data-es="contrib-estado" data-id="${k}" data-v="${c.i}" aria-label="Estado">${ESTADOS.map(o => `<option ${o === c.estado ? 'selected' : ''}>${o}</option>`).join('')}</select>`}</div>`).join('')}</div>` : ''}
      <div class="es-mapform">
        <div class="es-row es-nowrap">${sel(`ct-a-${k}`, AGENTES, 'GPT')}${sel(`ct-d-${k}`, DESTINOS, 'Caderno')}</div>
        <input class="es-input" id="ct-c-${k}" placeholder="Contribuição (ex.: síntese do bloco)" aria-label="Contribuição">
        <input class="es-input" id="ct-f-${k}" placeholder="Fonte ou evidência (opcional)" aria-label="Fonte ou evidência">
        <button class="es-btn es-ghost es-full" data-es="add-contrib" data-id="${k}">Registrar contribuição</button></div></details></div>`;
  }
  function viewDominio() {
    const linhas = UNIDADES.flatMap(u => (u.objetivos || []).map(o => ({ u, o, a: nivelAtual(u.codigo, o.id), meta: o.meta || u.metaDominio || 'D3' })));
    return `<div class="es-card"><h2 class="es-h2">Domínio por objetivo</h2>
      ${linhas.length ? `<div class="es-mini">${linhas.map(({ u, o, a, meta }) => `<button class="es-urow" data-es="abrir-un" data-v="${u.codigo}"><div><b>${u.codigo} · ${esc(o.texto)}</b><small>${a ? `${fmtDate(a.data)} · ${esc(a.modalidade)}${a.evidencia ? ' · ' + esc(a.evidencia) : ' · sem evidência descrita'}` : 'Sem avaliação registrada'} · meta ${meta}</small><small>${esc(falta(a, meta))}</small></div><span class="es-badge ${a ? (a.erroCritico ? 'es-b1' : nivelRank(a.nivel) >= nivelRank(meta) ? 'es-b4' : 'es-b3') : ''}">${a ? a.nivel : 'NA'}</span></button>`).join('')}</div>`
        : '<p class="es-muted">Nenhuma unidade tem objetivos registrados ainda, então todo o domínio está em NA (não avaliado). M01.U01–U03 têm conteúdo, mas ainda sem objetivos formais.</p>'}
      <p class="es-muted">O nível vem só de avaliações registradas com evidência. Aula concluída, acertos em exercícios e XP não contam como domínio.</p></div>`;
  }
  function viewDocumentos() {
    return `<div class="es-card"><details class="es-details"><summary>Documentos de referência (${DOCS.length})</summary>
      <div class="es-terms">${DOCS.map(d => `<div class="es-term"><b>${d.numero} — ${esc(d.titulo)}</b><small>${esc(d.versao)} · ${fmtDate(d.data)} · ${esc(d.estado)}</small><span>${esc(d.resumo)}</span></div>`).join('')}</div>
      <p class="es-muted">Documentos em versão proposta não são normas aprovadas. Quando houver aprovação formal, o estado muda aqui.</p></details></div>`;
  }
  function viewRetomada() {
    // Etapa 03: com a trilha, "Continuar" leva à próxima etapa do percurso (o estudo recomeça em M01.U01).
    const cont = PC && PC.lista().length ? PC.continuar() : null;
    if (!cont && (!SIT || !SIT.retomada)) return '';
    const r = cont ? { unidade: cont.cod, estado: 'confirmado' } : SIT.retomada;
    const cod = r.unidade || 'M01.U03';
    const doc = unidadeDoc(cod);
    if (!doc) return '';
    return `<section class="up-hero">
      <svg aria-hidden="true" viewBox="0 0 360 210" preserveAspectRatio="xMaxYMax slice">
        <defs>
          <linearGradient id="ceu" x2="0" y2="1"><stop stop-color="#303471"/><stop offset=".58" stop-color="#796ed1"/><stop offset=".86" stop-color="#ffc7ad"/></linearGradient>
          <linearGradient id="nevoa"><stop stop-color="#27285d"/><stop offset=".46" stop-color="#30306ee6"/><stop offset="1" stop-color="#30306e00"/></linearGradient>
        </defs>
        <path fill="url(#ceu)" d="M0 0h360v210H0z"/>
        <g fill="#ffeaca"><circle cx="304" cy="101" r="28"/><circle cx="304" cy="101" r="35" opacity=".14"/>
          <path d="M268 26l1 5 5 1-5 1-1 5-1-5-5-1 5-1zm66 22 1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
          <circle cx="312" cy="24" r="1.2"/><circle cx="243" cy="56" r="1.4"/><circle cx="284" cy="54" r="1"/></g>
        <path fill="#ab8ddd" d="M0 140L178 91l78 45 36-23 18 7 50-30v120H0"/>
        <path fill="#6960b2" d="M0 149l185-50 60 26 52 24 63-39v100H0"/>
        <path fill="#474597" d="M0 170l200-33 42 17 42-17 76 30v43H0"/>
        <path fill="#24295f" d="M0 190Q190 139 240 178L360 129v81H0"/>
        <path fill="url(#nevoa)" d="M0 0h360v210H0z"/>
        <g fill="#181f49"><path id="pin" d="M0 0l-6 19h3l-7 14h5l-9 16h12v9h4v-9h12L5 33h5L3 19h3Z"/>
          <use href="#pin" x="341" y="109"/><use href="#pin" x="319" y="128"/><use href="#pin" x="356" y="119"/>
          <path d="M100 210q140-7 260-60v60Z"/></g>
      </svg>
      <span class="up-label">Em estudo · ${esc(cod)}</span>
      <h2>${esc(doc.titulo)}</h2>
      <button data-es="${cont ? 'pc-continuar' : 'abrir-un'}" data-v="${cod}">Continuar <span aria-hidden="true">→</span></button>
    </section>
    ${r.estado === 'divergente' ? `<div class="es-card"><b>Há uma divergência a confirmar.</b><ul><li>${esc(r.documentos)}</li><li>${esc(r.caderno)}</li></ul></div>` : ''}`;
  }
  const revisoesDevidas = () => Object.entries(S.un).filter(([, r]) => r.proxima && r.proxima <= today()).map(([cod, r]) => ({ cod, r }))
    .concat(PC ? PC.revisoesDevidas().map(x => Object.assign({ trilha: true }, x)) : []);

  // ---------------------------------------------------------------- CURRÍCULO
  function viewHoje() {
    const d = new Date().getDay(), dev = revisoesDevidas();
    return `<div class="es-card"><div class="es-row es-between"><h2 class="es-h2">Hoje · ${DIAS[d]}</h2><span class="es-tag">MAPII</span></div>
      <p class="es-text"><b>Ênfase do dia:</b> ${esc(SEMANA[d])}.</p>
      ${dev.length ? `<div class="es-mine"><b>Revisões devidas (${dev.length})</b>${dev.map(x => `<span><button class="es-link" ${x.trilha ? `data-es="pc-abrir" data-v="${esc(x.cod)}" data-p=""` : `data-es="abrir-un" data-v="${esc(x.cod)}"`}>${esc(x.cod)}${x.trilha ? ' (trilha)' : ''}</button> · prevista para ${fmtDate(x.r.proxima)}</span>`).join('')}</div>` : '<p class="es-muted">Nenhuma revisão de unidade devida hoje.</p>'}
      <details class="es-details"><summary>Ciclo diário de referência (3 h)</summary>
        <div class="es-mini">${CICLO_DIARIO.map(([n, m, d2]) => `<div class="es-mrow"><div><b>${n}</b><small>${d2}</small></div><span class="es-muted">${m} min</span></div>`).join('')}</div>
        <p class="es-muted">Tempos flexíveis; não há prazo rígido para concluir uma unidade. Avance pelo domínio, não pelo calendário.</p></details></div>`;
  }
  function viewCurriculo() {
    const m01 = C.modulos[0] || {};
    const recebidas = UNIDADES.length, total = C.modulos.reduce((n, m) => n + m.unidades.length, 0);
    const mods = C.modulos.map(m => {
      const aberto = S.modAberto === m.codigo;
      const conc = m.unidades.filter(u => S.un[u.codigo] && S.un[u.codigo].conclusao).length;
      const rec = m.unidades.filter(u => unidadeConteudo(u.codigo)).length;
      return `<div class="es-card"><button class="es-modh" data-es="mod" data-v="${m.codigo}" aria-expanded="${aberto}">
          <span class="es-tag">${m.codigo}</span><span class="es-modt"><b>${esc(m.titulo)}</b><small>${m.unidades.length} unidades · ${rec} recebidas · ${conc} concluídas</small></span><span class="es-chev">${aberto ? '−' : '+'}</span></button>
        ${aberto ? `<p class="es-muted">${esc(m.finalidade)}</p>
          <div class="es-mini">${m.unidades.map(u => { const [st, cls] = situacao(u.codigo); return `<button class="es-urow" data-es="abrir-un" data-v="${u.codigo}"><div><b>${u.codigo} ${esc(u.titulo)}</b><small>${esc(u.temas)}</small></div><span class="es-badge ${cls}">${st}</span></button>`; }).join('')}</div>
          <p class="es-muted"><b>Síntese de aprendizagem:</b> ${esc(m.sintese)}</p>` : ''}</div>`;
    }).join('');
    const percs = C.percursos.map(p => `<div class="es-term"><b>${p.numero} ${esc(p.titulo)}</b><small>Base integrada: ${esc(p.base)}</small><span>${esc(p.conteudo)}</span><small>Aplicação avançada: ${esc(p.aplicacao)}</small></div>`).join('');
    return `${viewHoje()}
      ${viewRetomada()}
      <div class="es-card"><h2 class="es-h2">Currículo Progressivo</h2>
        <p class="es-muted">${C.modulos.length} módulos · ${total} unidades · ${recebidas} com conteúdo recebido. O conteúdo de cada unidade entra no app quando é enviado; até lá aparecem só o título e os temas do Documento 01.</p></div>
      ${viewDominio()}
      ${mods}
      <div class="es-card"><details class="es-details"><summary>Percursos disciplinares (${C.percursos.length})</summary>
        <p class="es-muted">Complementam os módulos e começam em paralelo quando houver base suficiente: fundamentos → graduação introdutória → aprofundamento → investigação e produção.</p>
        <div class="es-terms">${percs}</div></details></div>
      <div class="es-card"><details class="es-details"><summary>Níveis de domínio (NA, D0–D5)</summary>
        <div class="es-mini">${NIVEIS.map(([c, n, d]) => `<div class="es-mrow"><div><b>${c} — ${n}</b><small>${d}</small></div></div>`).join('')}</div>
        <p class="es-muted">Rubrica operacional proposta, não escala psicométrica validada. XP, tempo e percentual de acertos não comprovam domínio.</p></details></div>
      ${viewDocumentos()}`;
  }
  function viewUnidade(cod, semCab) {
    const doc = unidadeDoc(cod), cont = unidadeConteudo(cod), r = S.un[cod] || { aval: {}, revisoes: [] }, [st, cls] = situacao(cod);
    const voltar = `<button class="es-btn es-ghost es-sm" data-es="fechar-un">← Voltar à Trilha</button>`;
    const cab = `<div class="es-card"><div class="es-row es-between"><span class="es-tag">${cod}</span><span class="es-badge ${cls}">${st}</span></div>
      <h2 class="es-h3">${esc(doc.titulo)}</h2><p class="es-muted">${esc(doc.modulo.codigo)} · ${esc(doc.modulo.titulo)}</p><p class="es-text">${esc(doc.temas)}</p>${voltar}</div>`;
    if (!cont) return `${semCab ? '' : cab}<div class="es-card es-center"><p class="es-big">Conteúdo ainda não recebido</p>
      <p class="es-muted">Esta unidade entra no app quando o registro dela for enviado. O app não cria conteúdo por conta própria.</p></div>
      ${viewCompletude(null)}${viewContrib(cod)}`;
    const meta = cont.metaDominio || 'D3';
    const objs = (cont.objetivos || []).map(o => {
      const a = nivelAtual(cod, o.id), hist = (r.aval && r.aval[o.id]) || [], om = o.meta || meta;
      return `<div class="es-vt"><div class="es-row es-between"><b>${esc(o.texto)}</b><span class="es-badge ${a ? (a.erroCritico ? 'es-b1' : nivelRank(a.nivel) >= nivelRank(om) ? 'es-b4' : 'es-b3') : ''}">${a ? `${a.nivel}${a.erroCritico ? ' · erro crítico' : ''}` : 'NA'}</span></div>
        <small>${o.essencial === false ? 'Objetivo complementar' : 'Objetivo essencial'} · meta ${om}${a ? ` · último registro ${fmtDate(a.data)} (${esc(a.modalidade)})` : ''}</small>
        ${a && a.evidencia ? `<small>Evidência: ${esc(a.evidencia)}</small>` : ''}
        <p class="es-muted es-next">${esc(falta(a, om))}</p>
        ${(cont.avaliacoes || []).filter(t => t.objetivo === o.id).map(t => `<small>Tarefa de avaliação: ${esc(t.tarefa)}${t.criterio ? ` · critério: ${esc(t.criterio)}` : ''}</small>`).join('')}
        <details class="es-details"><summary>Registrar avaliação${hist.length ? ` · histórico (${hist.length})` : ''}</summary>
          ${hist.length ? `<ul class="es-links">${hist.map(h => `<li><span>${fmtDate(h.data)} · <b>${h.nivel}</b> · ${esc(h.modalidade)}${h.erroCritico ? ' · erro crítico' : ''}${h.evidencia ? ` — ${esc(h.evidencia)}` : ''}</span></li>`).join('')}</ul>` : ''}
          <div class="es-mapform">
            <select class="es-input" id="av-n-${esc(o.id)}" aria-label="Nível">${NIVEIS.map(([c, n]) => `<option value="${c}">${c} — ${n}</option>`).join('')}</select>
            <select class="es-input" id="av-m-${esc(o.id)}" aria-label="Modalidade">${MODALIDADES.map(m => `<option>${m}</option>`).join('')}</select>
            <input class="es-input" type="date" id="av-d-${esc(o.id)}" value="${today()}" aria-label="Data real">
            <textarea class="es-input" rows="2" id="av-e-${esc(o.id)}" placeholder="Evidência: tarefa, resposta, correção, tipo de ajuda..." aria-label="Evidência"></textarea>
            <label class="es-check"><input type="checkbox" id="av-c-${esc(o.id)}"> Houve erro crítico</label>
            <button class="es-btn es-primary es-full" data-es="avaliar" data-id="${esc(o.id)}">Registrar</button></div></details></div>`;
    }).join('');
    const etapas = D.aulas.filter(a => a.unidade === cod);
    const voc = (cont.idiomas && cont.idiomas.vocabulario) || [];
    const refs = cont.referencias || [];
    const devida = r.proxima && r.proxima <= today();
    const [okMeta] = situacao(cod);
    const rev = r.conclusao ? `<p class="es-text">Concluída em <b>${fmtDate(r.conclusao.data)}</b>.${r.proxima ? ` Próxima revisão: <b class="${devida ? 'es-late' : ''}">${fmtDate(r.proxima)}</b>.` : ' Ciclo proposto de revisões (1, 7, 30 e 90 dias) cumprido.'}</p>
        ${(r.revisoes || []).length ? `<ul class="es-links">${r.revisoes.map(v => `<li><span>${fmtDate(v.data)} · ${v.resultado === 'retida' ? 'retida' : 'falhou'}${v.nota ? ` — ${esc(v.nota)}` : ''}</span></li>`).join('')}</ul>` : ''}
        ${r.proxima ? `<div class="es-mapform"><input class="es-input" type="date" id="rv-d" value="${today()}" aria-label="Data real da revisão">
          <input class="es-input" id="rv-n" placeholder="Observação (opcional)" aria-label="Observação">
          <div class="es-grade es-grade2"><button class="es-btn es-bad" data-es="revisao" data-v="falha">Não retive</button><button class="es-btn es-good" data-es="revisao" data-v="retida">Retive</button></div></div>` : ''}`
      : `<p class="es-muted">Quando todos os objetivos essenciais atingirem a meta, sem erro crítico, registre a conclusão. As revisões ficam agendadas a partir da data real.</p>
        <input class="es-input" type="date" id="cc-d" value="${today()}" aria-label="Data da conclusão">
        <button class="es-btn ${okMeta === 'Meta alcançada' ? 'es-primary' : 'es-ghost'} es-full" data-es="concluir">Registrar conclusão da unidade</button>`;
    return `${semCab ? '' : cab}
      ${viewCompletude(cont)}
      ${cont.explicacao ? `<div class="es-card"><h2 class="es-h2">Explicação</h2><p class="es-text">${esc(cont.explicacao)}</p></div>` : ''}
      ${cont.retomada ? `<div class="es-card es-flash"><h2 class="es-h2">Ponto de retomada</h2><p class="es-text">${esc(cont.retomada)}</p></div>` : ''}
      <div class="es-card"><h2 class="es-h2">Objetivos e domínio</h2><p class="es-muted">Meta da unidade definida antes da avaliação: ${meta}. Um erro essencial não é compensado pela média dos acertos.</p>${objs || '<p class="es-muted">Nenhum objetivo registrado no conteúdo desta unidade.</p>'}</div>
      ${etapas.length ? `<div class="es-card"><h2 class="es-h2">Blocos de aula (${etapas.length})</h2><div class="es-mini">${etapas.map(a => `<div class="es-mrow"><div><b>${esc(a.etapa)} — ${esc(a.titulo)}</b><small>${a.perguntas.length} perguntas · ${(D.praticas[a.id] || []).length} exercícios</small></div>
        <div class="es-row"><button class="es-btn es-ghost es-sm" data-es="revisar-etapa" data-v="${esc(a.id)}">Revisar</button>${D.praticas[a.id] ? `<button class="es-btn es-ghost es-sm" data-es="pratica" data-v="${esc(a.id)}">Praticar</button>` : ''}</div></div>`).join('')}</div>
        <button class="es-btn es-primary es-sm" data-es="ir-aulas">Ver a aula</button></div>` : ''}
      ${voc.length ? `<div class="es-card"><h2 class="es-h2">Vocabulário PT · EN · 中文</h2><div class="es-mini">${voc.map(v => `<div class="es-mrow"><div><b>${esc(v.pt)}</b><small>${esc(v.en)} · <span class="hanzi-font">${esc(v.zh)}</span> ${esc(v.pinyin || '')}</small></div></div>`).join('')}</div>
        <p class="es-muted">Estas palavras também aparecem na área Idiomas, na aula ${esc(cod)}.</p></div>` : ''}
      ${cont.idiomasAula ? `<div class="es-card"><h2 class="es-h2">Inglês e mandarim desta unidade</h2><p class="es-muted">Vocabulário e frases em PT · EN · 中文 ficam na área Idiomas.</p><button class="es-btn es-ghost es-full" data-es="ir-idiomas" data-v="${esc(cont.idiomasAula)}">Praticar em Idiomas</button></div>` : ''}
      ${refs.length ? `<div class="es-card"><h2 class="es-h2">Referências (${refs.length})</h2><div class="es-mini">${refs.map(m => `<div class="es-mrow"><div><b>${esc(m.titulo)}</b><small>${esc(m.autor || '')}${m.ano ? ' · ' + esc(m.ano) : ''} · ${esc(m.natureza || m.tipo || '')}${m.verificacao ? ` · ${esc(m.verificacao)} ${esc(VERIF[m.verificacao] || '')}` : ''}</small></div>${matLink(m)}</div>`).join('')}</div></div>` : ''}
      ${(cont.questoesAbertas || []).length ? `<div class="es-card"><h2 class="es-h2">Questões em aberto</h2><ul class="es-list">${cont.questoesAbertas.map(q => `<li class="es-term"><span>${esc(q)}</span></li>`).join('')}</ul></div>` : ''}
      ${(cont.auditoria || []).length ? `<div class="es-card"><details class="es-details"><summary>Auditoria e histórico de correções (${cont.auditoria.length})</summary><ul>${cont.auditoria.map(a => `<li>${esc(a)}</li>`).join('')}</ul></details></div>` : ''}
      ${(cont.relacoes || []).length ? `<div class="es-card"><h2 class="es-h2">Relação com outras unidades</h2><div class="es-mini">${cont.relacoes.map(r => { const d2 = unidadeDoc(r.codigo); return `<button class="es-urow" data-es="abrir-un" data-v="${esc(r.codigo)}"><div><b>${esc(r.codigo)} ${esc(d2 ? d2.titulo : '')}</b><small>${esc(r.tipo || 'conexão')}${r.nota ? ' · ' + esc(r.nota) : ''}</small></div></button>`; }).join('')}</div></div>` : ''}
      <div class="es-card"><h2 class="es-h2">Conclusão e revisões</h2>${rev}</div>
      ${viewContrib(cod, cont.contribuicoes)}`;
  }

  // ---------------------------------------------------------------- REVISAR (cartões)
  let queue = [], current = null, revealed = false, sessionDone = 0, minhaExplicacao = '';
  function allCards() {
    const cards = [];
    // IDs permanentes (Fase 1): pergunta e termo têm "id" no arquivo da unidade; o build recusa ID faltando ou removido.
    // Sem ID não há cartão: nunca usar a posição ou o texto como alternativa silenciosa (o build já recusa isso).
    const semId = o => { console.error('Item sem id permanente; cartão não criado', o); return false; };
    D.aulas.forEach(a => a.perguntas.forEach(p => { if (p.id || semId(p)) cards.push({ id: `q:${a.id}:${p.id}`, tipo: 'Pergunta', aulaId: a.id, frente: p.q, verso: p.a }); }));
    D.glossario.forEach(g => { if (g.id || semId(g)) cards.push({ id: `g:${g.e.split(':')[0]}:${g.id}`, tipo: 'Termo', aulaId: g.e, frente: g.t, verso: g.d }); });
    return cards;
  }
  const filtered = () => allCards().filter(c => S.filtro === 'all' || (S.filtro === 'perguntas' ? c.tipo === 'Pergunta' : S.filtro === 'termos' ? c.tipo === 'Termo' : c.aulaId === S.filtro));
  function intercalar(cards) {
    const grupos = {};
    shuffle(cards).forEach(c => { const k = c.aulaId + c.tipo; (grupos[k] = grupos[k] || []).push(c); });
    const filas = Object.values(grupos), out = [];
    while (filas.some(f => f.length)) filas.forEach(f => { if (f.length) out.push(f.shift()); });
    return out;
  }
  function buildQueue() {
    if (S.newByDay.date !== today()) S.newByDay = { date: today(), n: 0 };
    const now = Date.now(), cards = filtered();
    const due = shuffle(cards.filter(c => S.srs[c.id] && S.srs[c.id].due <= now));
    const fresh = intercalar(cards.filter(c => !S.srs[c.id])).slice(0, Math.max(0, NEW_PER_DAY - S.newByDay.n));
    queue = intercalar(due.concat(fresh)); current = queue.shift() || null; revealed = false; minhaExplicacao = '';
  }
  let praticaLivre = false;
  function grade(g) {
    if (!current) return;
    if (!praticaLivre) {
      const r = S.srs[current.id];
      if (!r) S.newByDay.n++;
      const ivl = r ? r.ivl : 0;
      let next;
      if (g === 'errei') { next = 0; queue.push(current); }
      else if (g === 'acertei') next = ivl < 1 ? 1 : ivl < 3 ? 3 : Math.round(ivl * 2.5);
      else next = ivl < 1 ? 4 : Math.round(ivl * 3.5);
      S.srs[current.id] = { ivl: next, due: g === 'errei' ? Date.now() : Date.now() + next * DAY, reps: (r ? r.reps : 0) + 1 };
      save();
    } else if (g === 'errei') queue.push(current);
    if (g !== 'errei') sessionDone++;
    current = queue.shift() || null; revealed = false; minhaExplicacao = ''; render();
  }
  if (S.filtro !== 'all' && S.filtro !== 'perguntas' && S.filtro !== 'termos' && !etapaById(S.filtro)) S.filtro = 'all';
  const filtroOptions = () => [['all', 'Tudo (intercalado)'], ['perguntas', 'Só perguntas'], ['termos', 'Só termos do glossário']].concat(D.aulas.map(a => [a.id, `${a.aula} · ${a.etapa}`]))
    .map(([v, l]) => `<option value="${esc(v)}" ${S.filtro === v ? 'selected' : ''}>${esc(l)}</option>`).join('');
  function viewRevisar() {
    const cards = filtered(), now = Date.now();
    const vistos = cards.filter(c => S.srs[c.id]).length;
    const firmes = cards.filter(c => S.srs[c.id] && S.srs[c.id].ivl >= 3).length;
    const hoje = cards.filter(c => S.srs[c.id] && S.srs[c.id].due <= now).length;
    let card;
    if (!current) {
      card = `<div class="es-card es-center"><p class="es-big">Nada para revisar agora</p>
        <p class="es-muted">${sessionDone ? `Você revisou ${sessionDone} cartões nesta sessão. ` : ''}Entram até ${NEW_PER_DAY} cartões novos por dia. Volte amanhã, troque o filtro ou vá para Praticar.</p>
        <button class="es-btn es-ghost" data-es="praticar-livre">Revisar mesmo assim (sem mudar as datas)</button></div>`;
    } else {
      const ehPergunta = current.tipo === 'Pergunta';
      card = `<div class="es-card es-flash">
        <div class="es-row es-between"><span class="es-tag">${current.tipo}</span><span class="es-muted">${esc(etapaLabel(current.aulaId))}${praticaLivre ? ' · prática livre' : ''}</span></div>
        <p class="es-front">${esc(ehPergunta ? current.frente : `O que significa "${current.frente}"?`)}</p>
        ${revealed ? `
          ${minhaExplicacao.trim() ? `<div class="es-mine"><b>Sua explicação</b><span>${esc(minhaExplicacao)}</span></div>` : ''}
          <div class="es-back"><b>Resposta</b><span>${esc(current.verso)}</span></div>
          <p class="es-muted">Compare: o que faltou ou sobrou na sua explicação? Depois, avalie com honestidade.</p>
          <div class="es-grade"><button class="es-btn es-bad" data-es="g" data-v="errei">Errei</button><button class="es-btn es-good" data-es="g" data-v="acertei">Acertei</button><button class="es-btn es-easy" data-es="g" data-v="facil">Fácil</button></div>`
        : `<label class="es-label">Explique com suas palavras antes de virar (o porquê, com um exemplo)
            <textarea class="es-input" rows="3" data-es="explic" placeholder="Escreva aqui ou responda em voz alta...">${esc(minhaExplicacao)}</textarea></label>
          <button class="es-btn es-primary es-full" data-es="revelar">Mostrar resposta</button>`}
      </div>`;
    }
    return `<div class="es-card"><div class="es-row es-between"><h2 class="es-h2">Prática de recuperação</h2><span class="es-muted">${queue.length + (current ? 1 : 0)} na fila</span></div>
      <select class="es-input" data-es="filtro" aria-label="O que revisar">${filtroOptions()}</select>
      <div class="es-stats"><div><b>${cards.length}</b><span>Cartões</span></div><div><b>${vistos}</b><span>Vistos</span></div><div><b>${firmes}</b><span>Firmes</span></div><div><b>${hoje}</b><span>Para hoje</span></div></div>
      <p class="es-muted">Responder sem consultar, corrigir e retestar em datas distintas. Os cartões vêm misturados entre unidades.</p></div>${card}`;
  }

  // ---------------------------------------------------------------- PRATICAR
  let P = null;
  function iniciarPratica(id, soErros) {
    let itens;
    if (id === 'misto') itens = shuffle(Object.entries(D.praticas).flatMap(([e, qs]) => qs.map(q => Object.assign({ e }, q)))).slice(0, 10);
    else itens = shuffle(D.praticas[id].map(q => Object.assign({ e: id }, q)));
    if (soErros) itens = soErros;
    itens = itens.map(q => { const ordem = shuffle(q.ops.map((t, k) => k)); return Object.assign({}, q, { ordem }); });
    P = { id, titulo: id === 'misto' ? 'Treino misturado' : `${etapaLabel(id)} — ${etapaById(id).titulo}`, itens, i: 0, escolha: null, acertos: 0, erros: [] };
  }
  function viewPraticar() {
    if (P && P.i < P.itens.length) {
      const q = P.itens[P.i], respondeu = P.escolha !== null;
      const ops = q.ordem.map(k => {
        let cls = 'es-opt';
        if (respondeu) cls += k === q.c ? ' certa' : k === P.escolha ? ' errada' : ' apagada';
        return `<button class="${cls}" data-es="op" data-v="${k}" ${respondeu ? 'disabled' : ''}>${esc(q.ops[k])}</button>`;
      }).join('');
      return `<div class="es-card"><div class="es-row es-between"><span class="es-tag">${esc(etapaLabel(q.e))}</span><span class="es-muted">Questão ${P.i + 1} de ${P.itens.length}</span></div>
        <div class="es-prog"><i style="width:${Math.round(P.i / P.itens.length * 100)}%"></i></div>
        <p class="es-front">${esc(q.q)}</p><div class="es-opts">${ops}</div>
        ${respondeu ? `<div class="${P.escolha === q.c ? 'es-back' : 'es-mine es-wrong'}"><b>${P.escolha === q.c ? 'Certo!' : 'Não foi dessa vez.'}</b><span>${esc(q.exp)}</span></div>
          <button class="es-btn es-primary es-full" data-es="proxima">${P.i + 1 < P.itens.length ? 'Próxima' : 'Ver resultado'}</button>`
        : '<p class="es-muted">Pense no porquê antes de tocar numa alternativa.</p>'}
        <button class="es-btn es-ghost es-sm" data-es="sair-pratica">Sair da lição</button></div>`;
    }
    if (P) {
      const pct = Math.round(P.acertos / P.itens.length * 100), [nome, cls] = faixa(pct);
      return `<div class="es-card es-center"><p class="es-muted">${esc(P.titulo)}</p><p class="es-score">${pct}%</p>
        <span class="es-badge ${cls}">${nome}</span><p class="es-muted">${P.acertos} de ${P.itens.length} corretas. O percentual de acertos não é nível de domínio: registre D0–D5 na unidade, com evidência de tarefa inédita.</p></div>
        ${P.erros.length ? `<div class="es-card"><h2 class="es-h2">Para rever (${P.erros.length})</h2><ul class="es-list">${P.erros.map(q => `<li class="es-term"><b>${esc(q.q)}</b><span>Resposta: ${esc(q.ops[q.c])}</span><small>${esc(q.exp)}</small></li>`).join('')}</ul>
          <button class="es-btn es-primary es-full" data-es="refazer-erros">Refazer só as que errei</button></div>` : ''}
        <button class="es-btn es-ghost es-full" data-es="sair-pratica">Voltar às lições</button>`;
    }
    const linha = (id, titulo, sub, n) => {
      const r = S.pratica[id];
      const badge = r ? (() => { const [nome, cls] = faixa(r.best); return `<span class="es-badge ${cls}">${nome} · melhor ${r.best}%</span>`; })() : '<span class="es-badge">Ainda não feita</span>';
      return `<div class="es-card"><div class="es-row es-between"><span class="es-tag">${esc(sub)}</span><span class="es-muted">${n} questões</span></div>
        <h3 class="es-h3">${esc(titulo)}</h3><div class="es-row">${badge}${r ? `<span class="es-muted">última: ${r.last}% em ${fmtDate(r.date)}</span>` : ''}</div>
        <button class="es-btn es-primary es-full" data-es="pratica" data-v="${esc(id)}">${r ? 'Treinar de novo' : 'Começar'}</button></div>`;
    };
    const total = Object.values(D.praticas).reduce((n, qs) => n + qs.length, 0);
    return `<p class="es-muted">Escolha um treino. Cada resposta vem com uma explicação.</p>
      ${total ? linha('misto', 'Todas as unidades', 'Intercalado', Math.min(10, total)) : ''}
      ${D.aulas.filter(a => D.praticas[a.id]).map(a => linha(a.id, a.titulo, `${a.aula} · ${a.etapa}`, D.praticas[a.id].length)).join('')}
      <p class="es-muted es-center">${total} exercícios no total. Novas lições entram com cada unidade recebida.</p>`;
  }
  function responder(k) {
    const q = P.itens[P.i]; if (P.escolha !== null) return;
    P.escolha = k; if (k === q.c) P.acertos++; else P.erros.push(q);
    render();
  }
  function proxima() {
    P.i++; P.escolha = null;
    if (P.i >= P.itens.length && !P.soErros) {
      const pct = Math.round(P.acertos / P.itens.length * 100), r = S.pratica[P.id] || { best: 0 };
      S.pratica[P.id] = { best: Math.max(r.best || 0, pct), last: pct, date: today() }; save();
    }
    render(); window.scrollTo(0, 0);
  }


  // ---------------------------------------------------------------- CADERNO VIRTUAL
  const TIPO_COR = { conceito: ['#eef2ff', '#6366f1'], autor: ['#fef3c7', '#d97706'], unidade: ['#dcfce7', '#16a34a'], alerta: ['#fee2e2', '#dc2626'], obra: ['#e0f2fe', '#0284c7'] };
  function quebrar(t, n) {
    const out = []; let l = '';
    String(t).split(/\s+/).forEach(w => { if ((l + ' ' + w).trim().length > n && l) { out.push(l); l = w; } else l = (l + ' ' + w).trim(); });
    if (l) out.push(l); return out;
  }
  // Mapa conceitual e relacional: nós em grade de 3 colunas; setas com o nome da relação.
  function svgMapa(mapa, titulo) {
    if (!mapa || !(mapa.nos || []).length) return '';
    const W = 360, CW = 120, RH = 100, BW = 108, LH = 13;
    const pos = {};
    mapa.nos.forEach(n => { const linhas = quebrar(n.t, 16); const h = linhas.length * LH + 12; pos[n.id] = { x: n.c * CW + CW / 2, y: n.r * RH + 34, w: BW, h, linhas, n }; });
    const H = Math.max(...Object.values(pos).map(p => p.y + p.h / 2)) + 16;
    const borda = (p, dx, dy) => { const tx = dx ? (p.w / 2) / Math.abs(dx) : Infinity, ty = dy ? (p.h / 2 + 3) / Math.abs(dy) : Infinity, t = Math.min(tx, ty); return [p.x + dx * t, p.y + dy * t]; };
    // Rótulo no ponto da seta que não cobre caixas nem outros rótulos; se não couber, fica só na lista abaixo do mapa.
    const caixas = Object.values(pos).map(p => [p.x - p.w / 2 - 2, p.y - p.h / 2 - 2, p.x + p.w / 2 + 2, p.y + p.h / 2 + 2]), rotulos = [];
    const bate = (r, q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1];
    const linhas = [], textos = [];
    (mapa.arestas || []).forEach(([a, b, rot]) => {
      const A = pos[a], B = pos[b]; if (!A || !B) return;
      const dx = B.x - A.x, dy = B.y - A.y;
      const [x1, y1] = borda(A, dx, dy), [x2, y2] = borda(B, -dx, -dy);
      linhas.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#94a3b8" stroke-width="1.2" marker-end="url(#seta)"/>`);
      if (!rot) return;
      const lw = String(rot).length * 4.7 + 6;
      for (const t of [0.5, 0.38, 0.62, 0.28, 0.72]) {
        const mx = x1 + (x2 - x1) * t, my = y1 + (y2 - y1) * t, r = [mx - lw / 2, my - 7, mx + lw / 2, my + 6];
        if (r[0] < 0 || r[2] > W || caixas.some(c => bate(r, c)) || rotulos.some(c => bate(r, c))) continue;
        rotulos.push(r);
        textos.push(`<rect x="${r[0].toFixed(1)}" y="${r[1].toFixed(1)}" width="${lw.toFixed(1)}" height="13" rx="3" fill="#fff" opacity=".95"/><text x="${mx.toFixed(1)}" y="${(my + 3).toFixed(1)}" font-size="9" text-anchor="middle" fill="#475569" font-style="italic">${esc(rot)}</text>`);
        break;
      }
    });
    const arestas = linhas.join('') + textos.join('');
    const nome = id => { const n = mapa.nos.find(x => x.id === id); return n ? n.t : id; };
    const lista = `<details class="es-details"><summary>Ler as relações do mapa (${(mapa.arestas || []).length})</summary><ul class="es-rel">${(mapa.arestas || []).map(([a, b, rot]) => `<li><b>${esc(nome(a))}</b> → <i>${esc(rot || '')}</i> → <b>${esc(nome(b))}</b></li>`).join('')}</ul></details>`;
    const nos = Object.values(pos).map(p => { const [f, st] = TIPO_COR[p.n.tipo] || TIPO_COR.conceito;
      return `<g><rect x="${p.x - p.w / 2}" y="${(p.y - p.h / 2).toFixed(1)}" width="${p.w}" height="${p.h}" rx="9" fill="${f}" stroke="${st}" stroke-width="1.3"/>`
        + p.linhas.map((l, i) => `<text x="${p.x}" y="${(p.y - p.h / 2 + 16 + i * LH).toFixed(1)}" font-size="10.5" text-anchor="middle" fill="#0f172a" font-weight="${p.n.tipo === 'unidade' ? 700 : 600}">${esc(l)}</text>`).join('') + '</g>'; }).join('');
    return `<figure class="es-mapa-svg"><svg viewBox="0 0 ${W} ${H.toFixed(0)}" role="img" aria-label="${esc(titulo || 'Mapa conceitual')}" xmlns="http://www.w3.org/2000/svg">
      <defs><marker id="seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#94a3b8"/></marker></defs>${arestas}${nos}</svg>
      <figcaption><span class="es-leg" style="--c:#6366f1">conceito</span><span class="es-leg" style="--c:#d97706">autor</span><span class="es-leg" style="--c:#16a34a">unidade</span><span class="es-leg" style="--c:#dc2626">atenção</span></figcaption></figure>${lista}`;
  }
  const autoresDe = cod => (CAD.autores || []).filter(a => (a.un || []).includes(cod));
  const ORIGEM = { aula: 'citado na aula', pesquisa: 'da pesquisa complementar', claude: 'sugestão do Claude' };
  const viewAutores = lista => `<div class="es-terms">${lista.map(a => `<div class="es-term"><b>${esc(a.nome)}${a.datas ? ` <small class="es-muted">(${esc(a.datas)})</small>` : ''}</b><span>${esc(a.ideia)}</span><small>Obras: ${a.obras.map(esc).join('; ')}</small><small>${(a.un || []).join(' · ')} · ${esc(ORIGEM[a.origem] || '')}</small></div>`).join('')}</div>`;
  const materiaisDe = cod => D.materiais.filter(m => (m.etapas || []).some(e => e.startsWith(cod + ':')));
  function viewMeuMapa(cod) {
    return D.aulas.filter(a => a.unidade === cod).map(a => {
      const termos = D.glossario.filter(g => g.e === a.id).map(g => g.t); if (termos.length < 2) return '';
      const mapa = S.mapas[a.id] || [], opts = termos.map(t => `<option>${esc(t)}</option>`).join('');
      return `<details class="es-details" ${mapa.length ? 'open' : ''}><summary>Meu mapa (${mapa.length} ligações)</summary>
        <p class="es-muted">Ligue dois conceitos e escreva a relação. Montar o próprio mapa fixa mais do que olhar um pronto.</p>
        ${mapa.length ? `<ul class="es-links">${mapa.map((l, i) => `<li><span><b>${esc(l.a)}</b> → <i>${esc(l.r)}</i> → <b>${esc(l.b)}</b></span><button class="es-x" data-es="del-lig" data-id="${esc(a.id)}" data-v="${i}" aria-label="Apagar ligação">✕</button></li>`).join('')}</ul>` : ''}
        <div class="es-mapform"><select class="es-input" id="ma-${esc(a.id)}" aria-label="Conceito A">${opts}</select>
          <input class="es-input" id="mr-${esc(a.id)}" placeholder="relação (ex.: é corrigida por)" aria-label="Relação">
          <select class="es-input" id="mb-${esc(a.id)}" aria-label="Conceito B">${opts}</select>
          <button class="es-btn es-ghost es-full" data-es="add-lig" data-id="${esc(a.id)}">Adicionar ligação</button></div></details>`;
    }).join('');
  }
  function viewCaderno() {
    if (S.unAberta && unidadeDoc(S.unAberta)) return CAD.unidades[S.unAberta] ? viewCadernoUnidade(S.unAberta) : viewUnidade(S.unAberta);
    return viewTrilha();
  }
  // Ferramentas do módulo (antes no topo do Caderno): resumo, notas, mapa, autores, glossário, currículo.
  function ferramentasModulo() {
    const mod = C.modulos[0] || { codigo: 'M01', unidades: [] }, cm = (CAD.modulos || {})[mod.codigo] || {};
    const linhas = mod.unidades.map(u => {
      const [st] = situacao(u.codigo);
      const tem = !!CAD.unidades[u.codigo];
      return `<button class="up-unit" data-es="abrir-un" data-v="${esc(u.codigo)}">
        <span class="up-num">${esc(u.codigo.split('.U').pop())}</span>
        <span>${esc(u.titulo)}${!tem || st !== 'Conteúdo recebido' ? `<small>${tem ? esc(st) : 'Aguardando conteúdo'}</small>` : ''}</span>
        <span aria-hidden="true">›</span></button>`;
    });
    const disponiveis = linhas.filter((_, i) => CAD.unidades[mod.unidades[i].codigo]);
    const futuras = linhas.filter((_, i) => !CAD.unidades[mod.unidades[i].codigo]);
    const autores = (CAD.autores || []).filter(a => (a.un || []).some(c => c.startsWith(mod.codigo + '.')));
    const termos = D.glossario.map(g => `<li class="es-term" data-busca="${esc((g.t + ' ' + g.d).toLowerCase())}"><b>${esc(g.t)}</b><span>${esc(g.d)}</span><small>${esc(etapaLabel(g.e))}</small></li>`).join('');
    return `<section class="es-card up-tools">
      <details class="es-details"><summary>Resumo do módulo</summary>
        ${(cm.sintese || []).map(p => `<p class="es-text">${esc(p)}</p>`).join('')}
        ${SIT?.retomada?.texto ? `<p class="es-muted">${PC && PC.lista().length ? 'Registro anterior (estudo em conversa): ' : ''}${esc(SIT.retomada.texto)}</p>` : ''}</details>
      ${notasAuditoria()}
      ${cm.mapa ? `<details class="es-details"><summary>Mapa do módulo</summary><p class="es-muted">As setas mostram como as ideias se conectam.</p>${svgMapa(cm.mapa, 'Mapa integrado do ' + mod.codigo)}</details>` : ''}
      ${autores.length ? `<details class="es-details"><summary>Autores e obras (${autores.length})</summary>${viewAutores(autores)}</details>` : ''}
      ${(cm.atencao || []).length || (cm.questoes || []).length ? `<details class="es-details"><summary>Para não esquecer</summary>${(cm.atencao || []).length ? `<ul class="es-list">${cm.atencao.map(t => `<li class="es-term es-warn"><span>${esc(t)}</span></li>`).join('')}</ul>` : ''}
        ${(cm.questoes || []).length ? `<details class="es-details"><summary>Questões em aberto na pesquisa (${cm.questoes.length})</summary><ul>${cm.questoes.map(q => `<li>${esc(q)}</li>`).join('')}</ul></details>` : ''}</details>` : ''}
      <details class="es-details"><summary>Glossário · ${D.glossario.length} termos</summary>
        <input class="es-input" type="search" data-es="busca" placeholder="Procurar termo ou palavra..." aria-label="Procurar no glossário">
        <ul class="es-terms">${termos}</ul><p class="es-muted es-none" hidden>Nenhum termo encontrado.</p></details>
      <a class="es-btn es-ghost es-full" href="${esc(D.cadernoUrl)}" target="_blank" rel="noopener">Ler ou imprimir o caderno</a>
      <details class="es-details"><summary>Currículo e documentos</summary>${viewCurriculo()}</details>
      </section>`;
  }
  // ---------------------------------------------------------------- TRILHA DE APRENDIZAGEM (P2, 20/12/2026)
  // Página única de estudo da Universidade. Módulos em divisões visuais iguais às de Idiomas; em cada módulo, as
  // unidades se abrem com progresso, trilha interativa, aulas (com praticar e revisar), avaliações, revisões e caderno.
  // Caderno, Exercícios e Aulas deixaram de ser páginas da barra: continuam como telas internas, abertas daqui, com
  // "← Trilha". Nenhum dado nem ID muda; só a navegação (guarda: testes/navegador/linha-de-base.test.js).
  const aulasDe = cod => D.aulas.filter(a => a.unidade === cod);
  const temConteudo = cod => !!(CAD.unidades[cod] || unidadeConteudo(cod));
  const concluida = cod => !!(S.un[cod] && S.un[cod].conclusao && S.un[cod].conclusao.data);
  function progressoUnidade(cod) {
    const r = S.un[cod] || {}, partes = [];
    if (concluida(cod)) partes.push('concluída em ' + fmtDate(r.conclusao.data));
    const nr = (r.revisoes || []).length;
    if (nr) partes.push(`${nr} revis${nr > 1 ? 'ões' : 'ão'}`);
    if (r.proxima) partes.push('próxima revisão ' + fmtDate(r.proxima));
    return partes.filter(Boolean).join(' · ');
  }
  function viewUnidadeTrilha(u, aberta) {
    const cod = u.codigo, tem = temConteudo(cod), aulas = aulasDe(cod), prog = progressoUnidade(cod), [st, cls] = situacao(cod);
    const linhaAula = a => `<div class="es-mrow"><div><b>${esc(a.titulo)}</b><small>${esc(a.aula)} · ${esc(a.etapa)}</small></div>
      <div class="up-tu-bts"><button class="es-btn es-ghost es-sm" data-es="aula-abrir" data-v="${esc(a.id)}">Abrir</button>${D.praticas[a.id] ? `<button class="es-btn es-ghost es-sm" data-es="pratica" data-v="${esc(a.id)}">Praticar</button>` : ''}<button class="es-btn es-ghost es-sm" data-es="revisar-etapa" data-v="${esc(a.id)}">Revisar</button></div></div>`;
    return `<details class="up-tu" data-un="${esc(cod)}" ${aberta ? 'open' : ''}>
      <summary><span class="up-num">${esc(cod.split('.U').pop())}</span><span class="up-tu-tit">${esc(u.titulo)}<small>${tem ? esc(st) : 'Aguardando conteúdo'}</small></span>${concluida(cod) ? '<span class="es-badge es-b4">✓</span>' : ''}</summary>
      <div class="up-tu-corpo">
        ${prog ? `<p class="es-muted">${esc(prog)}</p>` : ''}
        ${PC && PC.porCod(cod) ? `<button class="es-btn es-primary es-full" data-es="pc-abrir" data-v="${esc(cod)}" data-p="">Abrir a trilha interativa</button>` : ''}
        ${aulas.length ? `<h4 class="up-tu-h">Aulas, exercícios e revisões (${aulas.length})</h4><div class="es-mini">${aulas.map(linhaAula).join('')}</div>` : ''}
        <h4 class="up-tu-h">${tem ? 'Avaliações, revisões e caderno' : 'Unidade'}</h4>
        <div class="up-tu-bts"><button class="es-btn es-ghost es-sm" data-es="abrir-un" data-v="${esc(cod)}">${tem ? 'Abrir caderno e avaliações' : 'Ver a unidade'}</button>${materiaisDe(cod).length ? `<button class="es-btn es-ghost es-sm" data-es="mat-unidade" data-v="${esc(cod)}">Materiais da unidade</button>` : ''}</div>
      </div></details>`;
  }
  function viewModuloTrilha(mod, i) {
    const disp = mod.unidades.filter(u => temConteudo(u.codigo)), fut = mod.unidades.filter(u => !temConteudo(u.codigo));
    const conc = mod.unidades.filter(u => concluida(u.codigo)).length, ativa = unidadeDoDia();
    const resumo = disp.length ? `${disp.length} de ${mod.unidades.length} unidades com conteúdo · ${conc} concluída${conc === 1 ? '' : 's'}` : `${mod.unidades.length} unidades · aguardando conteúdo`;
    return `<details class="up-mod" data-mod="${esc(mod.codigo)}" ${disp.length ? 'open' : ''}>
      <summary class="up-mod-cab"><small>Módulo ${esc(mod.codigo.slice(1))}</small><b>${esc(mod.titulo)}</b><span>${esc(resumo)}</span></summary>
      <div class="up-mod-corpo">
        ${disp.map(u => viewUnidadeTrilha(u, u.codigo === ativa)).join('')}
        ${fut.length ? `<details class="es-details up-next"><summary>${disp.length ? 'Próximas unidades' : 'Unidades'} (${fut.length})</summary>${fut.map(u => viewUnidadeTrilha(u, false)).join('')}</details>` : ''}
        ${i === 0 ? `<details class="es-details up-mod-cad"><summary>Caderno do módulo (resumo, mapa, autores, glossário)</summary>${ferramentasModulo()}</details>` : ''}
      </div></details>`;
  }
  function viewTrilha() {
    return `${viewRetomada()}
      ${viewDevidas()}
      ${viewPlanoHoje()}
      ${C.modulos.map(viewModuloTrilha).join('')}
      <button class="es-btn es-ghost es-full" data-es="mat-unidade" data-v="">Todos os materiais</button>
      ${viewBackup()}`;
  }
  // Revisões na hora certa, dentro da Trilha. Sem nada vencido, o cartão não aparece.
  function viewDevidas() {
    const u = revisoesDevidas().length, c = cartoesDevidos();
    if (!u && !c) return '';
    const linha = (texto, es, v) => `<div class="es-mrow"><div><b>${texto}</b></div><button class="es-btn es-primary es-sm" data-es="${es}" data-v="${v}">Revisar</button></div>`;
    return `<section class="es-card up-devidas"><h2 class="es-h2">Hora de revisar</h2><div class="es-mini">
      ${u ? linha(`${u} unidade${u > 1 ? 's' : ''}`, 'hoje-ir', 'revisar') : ''}${c ? linha(`${c} ${c > 1 ? 'cartões' : 'cartão'}`, 'revisar-etapa', 'all') : ''}</div></section>`;
  }
  // Pergunta ao QUANTUM a partir da aula aberta (app/consulta.js). Sem ele, o botão não aparece.
  const temQ = () => !!(window.UPQ && window.UPQ.abrir);
  const botaoPerguntar = txt => temQ() ? `<button class="es-btn es-ghost es-sm" data-es="perguntar">${txt}</button>` : '';
  const voltarTrilha = () => `<button class="es-btn es-ghost es-sm up-voltar" data-es="ir-trilha">← Trilha</button>`;
  function viewCadernoUnidade(cod) {
    const doc = unidadeDoc(cod), cu = CAD.unidades[cod], [st, cls] = situacao(cod), aulas = D.aulas.filter(a => a.unidade === cod);
    const obras = materiaisDe(cod).filter(m => CAD.resumos[m.id]);
    const autores = autoresDe(cod);
    return `<div class="es-card"><div class="es-row es-between"><span class="es-tag">${cod}</span><span class="es-badge ${cls}">${st}</span></div>
        <h2 class="es-h3">${esc(doc.titulo)}</h2><p class="es-muted">${esc(doc.modulo.codigo)} · ${esc(doc.modulo.titulo)}${aulas[0] ? ' · ' + esc(aulas[0].area) : ''}</p>
        <div class="es-row"><button class="es-btn es-ghost es-sm" data-es="fechar-un">← Trilha</button>${aulas[0] ? `<button class="es-btn es-primary es-sm" data-es="ir-aulas">Ver a aula</button>` : ''}${(unidadeConteudo(cod) || {}).idiomasAula ? `<button class="es-btn es-ghost es-sm" data-es="ir-idiomas" data-v="${esc(unidadeConteudo(cod).idiomasAula)}">Idiomas</button>` : ''}${botaoPerguntar('Perguntar sobre a unidade')}</div></div>
      <div class="es-card"><h2 class="es-h2">O mais importante</h2><ol class="es-ol">${(cu.essencial || []).map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
      ${(cu.conceitos || []).length ? `<div class="es-card"><h2 class="es-h2">Conceitos</h2><div class="es-terms">${cu.conceitos.map(([t, d]) => `<div class="es-term"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}</div></div>` : ''}
      ${cu.mapa ? `<div class="es-card"><h2 class="es-h2">Mapa conceitual e relacional</h2><p class="es-muted">Proposto pelo Claude a partir da aula e das obras. Inclui autores e a ligação com outras unidades.</p>${svgMapa(cu.mapa, 'Mapa de ' + cod)}${viewMeuMapa(cod)}</div>` : ''}
      ${autores.length ? `<div class="es-card"><h2 class="es-h2">Autores e obras (${autores.length})</h2>${viewAutores(autores)}</div>` : ''}
      ${obras.length ? `<div class="es-card"><h2 class="es-h2">Resumos das obras (${obras.length})</h2><p class="es-muted">Feitos a partir do resumo publicado e de trechos consultados. Não substituem a leitura.</p>
        ${obras.map(m => `<details class="es-details"><summary>${esc(m.titulo)}</summary><p class="es-muted">${esc(m.autor || '')}${m.ano ? ' · ' + esc(m.ano) : ''} · ${esc(m.tipo || '')}${m.natureza ? ' · ' + esc(m.natureza) : ''}</p><p class="es-text">${esc(CAD.resumos[m.id])}</p><div class="es-row">${matLink(m)}</div></details>`).join('')}</div>` : ''}
      ${(cu.atencao || []).length ? `<div class="es-card"><h2 class="es-h2">Pontos de atenção</h2><ul class="es-list">${cu.atencao.map(t => `<li class="es-term es-warn"><span>${esc(t)}</span></li>`).join('')}</ul></div>` : ''}
      ${(cu.ligacoes || []).length ? `<div class="es-card"><h2 class="es-h2">Ligação com outras unidades</h2><div class="es-mini">${cu.ligacoes.map(([c2, t]) => { const d2 = unidadeDoc(c2); return `<button class="es-urow" data-es="abrir-un" data-v="${esc(c2)}"><div><b>${esc(c2)} ${esc(d2 ? d2.titulo : '')}</b><small>${esc(t)}</small></div></button>`; }).join('')}</div></div>` : ''}
      <div class="es-card"><details class="es-details"><summary>Meu registro: objetivos, domínio e revisões</summary>${viewUnidade(cod, true)}</details></div>`;
  }

  // ---------------------------------------------------------------- EXERCÍCIOS (prática, revisão e atividades)
  function cardAtividade(m) {
    const st = S.mat[m.id]?.status || 'Quero ver', notas = S.mat[m.id]?.notas || '', resp = S.mat[m.id]?.resposta;
    return `<div class="es-card" data-ativ="${esc(m.id)}"><div class="es-row es-between"><span class="es-tag">Atividade${m.cat ? ' · ' + esc(m.cat) : ''}</span><span class="es-muted">${esc((m.destinos || []).map(d => d[0]).join(' · '))}</span></div>
      <h3 class="es-h3">${esc(m.titulo)}</h3><p class="es-muted">${esc(m.autor || '')}${m.idioma ? ' · ' + esc(m.idioma) : ''}</p>
      ${m.porque ? `<p class="es-text">${esc(m.porque)}</p>` : ''}${viewAvisos(m)}
      ${m.enunciado ? `<div class="es-mine"><b>Enunciado</b><span>${esc(m.enunciado)}</span></div>
        ${resp ? `<div class="es-mine"><b>Minha primeira resposta · ${esc(fmtDate((resp.em || '').slice(0, 10)))}</b><span>${esc(resp.texto)}</span></div>
          ${m.solucao ? `<details class="es-details"><summary>Ver a solução</summary><div class="es-back"><b>Solução</b><span>${esc(m.solucao)}</span></div></details>` : ''}`
        : `<label class="es-label">Minha resposta (antes de ver a solução)<textarea class="es-input" rows="2" id="at-r-${esc(m.id)}"></textarea></label>
          <button class="es-btn es-primary es-sm" data-es="ativ-resposta" data-id="${esc(m.id)}">Registrar resposta</button><p class="es-muted">A solução aparece depois da sua primeira resposta.</p>`}` : ''}
      <div class="es-row">${matLink(m)}</div>
      <details class="es-details"><summary>Status e anotações · ${esc(st)}</summary>
        <label class="es-label">Status<select class="es-input" data-es="status" data-id="${esc(m.id)}">${STATUS.map(s2 => `<option ${s2 === st ? 'selected' : ''}>${s2}</option>`).join('')}</select></label>
        <label class="es-label">O que observei<textarea class="es-input" rows="3" data-es="notas" data-id="${esc(m.id)}" placeholder="Resultado, erro medido, conclusão...">${esc(notas)}</textarea></label></details></div>`;
  }
  function viewAtividades() {
    const lista = D.materiais.filter(m => m.tipo === 'Atividade').map(enriquecer).filter(m => m.estado !== 'arquivado');
    const ag = UB ? UB.organizar(lista, { atuais: atuais() }) : { agora: lista, proximas: [] };
    return `<div class="es-card"><h2 class="es-h2">Atividades interativas</h2><p class="es-muted">Experimentos e ferramentas para pôr a teoria em prática. Anote o que observou. O Laboratório de cada unidade fica na Trilha.</p></div>
      ${ag.agora.map(cardAtividade).join('')}
      ${ag.proximas.length ? `<details class="es-card es-details"><summary>Próximas unidades (${ag.proximas.length})</summary><p class="es-muted">Ficam fora das tarefas atuais até a unidade começar.</p>${ag.proximas.map(cardAtividade).join('')}</details>` : ''}`;
  }
  function viewExercicios() {
    const sub = S.exSub;
    const abas = [['praticar', 'Praticar'], ['revisar', 'Revisar'], ['atividades', 'Atividades']].map(([v, l]) => `<button class="es-chip ${sub === v ? 'on' : ''}" data-es="exsub" data-v="${v}">${l}</button>`).join('');
    const corpo = sub === 'revisar' ? viewRevisar() : sub === 'atividades' ? viewAtividades() : viewPraticar();
    return `<div class="es-card"><h2 class="es-h2">Exercícios</h2><div class="es-chips">${abas}</div></div>${corpo}`;
  }

  // ---------------------------------------------------------------- AULAS
  const materiais = () => D.materiais.map(m => Object.assign({ meu: false }, m)).concat(S.meusMateriais.map(m => Object.assign({ meu: true, etapas: [] }, m)));
  function matLink(m) {
    return m.url ? `<a class="es-btn es-primary es-sm" href="${esc(m.url)}" target="_blank" rel="noopener">${m.busca ? 'Buscar' : 'Abrir'}</a>`
      : `<a class="es-btn es-ghost es-sm" href="https://scholar.google.com/scholar?q=${encodeURIComponent((m.autor || '') + ' ' + m.titulo)}" target="_blank" rel="noopener">Procurar</a>`;
  }
  function viewAulas() {
    const ordenadas = D.aulas.slice().reverse();
    const aulas = ordenadas.map(a => {
      const midia = D.materiais.filter(m => m.tipo === 'Vídeo' && (m.etapas || []).includes(a.id)).map(enriquecer);
      return `<div class="es-card" data-aula-un="${esc(a.unidade)}" data-aula-id="${esc(a.id)}">
      <div class="es-row es-between"><span class="es-tag">${esc(a.aula)} · ${esc(a.etapa)}</span><span class="es-muted">${esc(a.area)}</span></div>
      <h3 class="es-h3">${esc(a.titulo)}</h3>
      ${a.ideia ? `<p class="es-text"><b>Ideia central:</b> ${esc(a.ideia)}</p>` : ''}
      ${botaoPerguntar('Perguntar sobre esta aula')}
      ${viewComoEstudar()}
      ${a.pontos.length ? `<details class="es-details" open><summary>Aula em texto (${a.pontos.length} pontos)</summary><ol class="es-ol">${a.pontos.map(p => `<li>${esc(p)}</li>`).join('')}</ol></details>` : ''}
      ${a.mapa ? `<details class="es-details"><summary>Mapa da aula</summary><a href="${esc(a.mapa)}" target="_blank" rel="noopener"><img class="es-mapa" src="${esc(a.mapa)}" alt="Mapa conceitual: ${esc(a.titulo)}" loading="lazy"></a></details>` : ''}
      ${midia.length ? `<details class="es-details"><summary>Aulas em vídeo e áudio (${midia.length})</summary>
        <div class="es-mini">${midia.map(m => { const audio = /podcast/i.test(m.natureza || ''); return `<div class="es-mrow"><div><b>${audio ? '🎧 ' : '▶ '}${esc(m.titulo)}</b><small>${esc(m.autor || '')}${m.porque ? ' · ' + esc(m.porque.split(' · ')[0]) : ''}${audio ? ' · áudio' : ' · vídeo'}${recTxt(m) ? ' · ' + esc(recTxt(m)) : ''}</small></div>${matLink(m)}</div>`; }).join('')}</div></details>` : ''}
      <div class="es-row"><button class="es-btn es-ghost" data-es="abrir-un" data-v="${esc(a.unidade)}">Caderno</button>${D.praticas[a.id] ? `<button class="es-btn es-ghost" data-es="pratica" data-v="${esc(a.id)}">Praticar</button>` : ''}${a.perguntas.length ? `<button class="es-btn es-ghost" data-es="revisar-etapa" data-v="${esc(a.id)}">Revisar</button>` : ''}</div>
    </div>`;
    }).join('');
    return `<div class="es-card"><h2 class="es-h2">Aulas</h2>
        <select aria-label="Escolher aula para estudar" class="es-input" data-es="escolher-aula">
        ${ordenadas.map((a,i) => `<option value="${i}">${esc(a.unidade)} · ${esc(a.titulo)}</option>`).join('')}</select></div>
      ${aulas}`;
  }

  // PELA (Documento 02, v1.1): estratégia de estudo de cada bloco. Recolhido por padrão, para não pesar na tela.
  const viewComoEstudar = () => `<details class="es-details up-pela"><summary>Como estudar esta aula</summary><ol class="es-ol">
      <li><b>Antes:</b> leia a ideia central e pense no que você já sabe sobre ela.</li>
      <li><b>Durante:</b> um ponto por vez. Anote dúvidas; grife só depois de entender.</li>
      <li><b>Depois:</b> feche a aula e explique com suas palavras, com um exemplo. Só então confira e corrija.</li>
      <li><b>Aplicar:</b> use a ideia num caso novo. Em Exercícios, <i>Revisar</i> pede a resposta sem consultar.</li></ol></details>`;

  function mostrarAula(indice) {
    const cards = main.querySelectorAll('[data-aula-un]');
    const campo = main.querySelector('[data-es="escolher-aula"]');
    if (!campo || !cards.length) return;
    const atual = cards[indice] ? indice : 0;
    campo.value = String(atual);
    cards.forEach((card, i) => { card.hidden = i !== atual; });
  }

  const normalizarBusca = texto => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const PAPEL = (UB && UB.PAPEIS) || {};
  const CATNOME = (BIB && BIB.categorias) || { A: 'Essencial', B: 'Complementar', C: 'Realocado', D: 'Em revisão', E: 'Arquivo' };
  // Reconferência dos vídeos (Etapa 03): pendente ou feita, sempre explícita. Leitura única: itens equivalentes.
  const recTxt = m => m.reconferencia ? (m.reconferencia.estado === 'feita' ? `reconferido em ${fmtDate(m.reconferencia.data)}` : 'reconferência pendente') : '';
  const leituraTxt = m => {
    if (!m.leituraUnica) return '';
    const outros = D.materiais.map(enriquecer).filter(x => x.id !== m.id && x.leituraUnica === m.leituraUnica);
    const lido = outros.find(x => S.mat[x.id] && S.mat[x.id].status === 'Concluído');
    return lido ? `Leitura única: você já concluiu "${lido.titulo}". Esta é opcional.` : `Leitura única: há ${outros.length + 1} versões deste texto; basta ler uma (${m.cat === 'A' ? 'esta é a preferida' : 'esta é a alternativa'}).`;
  };
  const viewAvisos = m => `${m.reconferencia ? `<p class="es-muted pc-rec-video"><b>${m.reconferencia.estado === 'feita' ? 'Reconferido' : 'Reconferência pendente'}</b> — ${esc(m.reconferencia.motivo)}</p>` : ''}${m.leituraUnica ? `<p class="es-text pc-leitura"><b>${esc(leituraTxt(m))}</b></p>` : ''}${m.aviso ? `<p class="es-text pc-aviso">${esc(m.aviso)}</p>` : ''}${m.nota ? `<p class="es-muted">${esc(m.nota)}</p>` : ''}
    ${(m.pendencias || []).length ? `<ul class="es-list pc-pendencias">${m.pendencias.map(t => `<li class="es-term es-warn"><span>Pendente: ${esc(t)}</span></li>`).join('')}</ul>` : ''}
    ${m.alternativaManual ? `<details class="es-details"><summary>Alternativa sem internet</summary><p class="es-text">${esc(m.alternativaManual)}</p></details>` : ''}`;
  function cardMaterial(m, attr) {
    const st = S.mat[m.id]?.status || 'Quero ver', notas = S.mat[m.id]?.notas || '';
    const ativas = atuais(), emEstudo = (m.destinos || []).filter(d => ativas.includes(d[0])), futuros = (m.destinos || []).filter(d => !ativas.includes(d[0]));
    const papel = S.matUn && UB ? UB.papelEm(m, S.matUn) : '';
    const destinoTxt = m.meu ? 'Adicionado por você' : [emEstudo.map(d => `${d[0]} (${(PAPEL[d[1]] || d[1]).toLowerCase()})`).join(' · '), futuros.length ? 'Próximas: ' + futuros.map(d => d[0]).join(' · ') : ''].filter(Boolean).join(' · ');
    const orig = Object.entries(m.original || {});
    return `<div class="es-card" ${attr}="${esc(normalizarBusca(m.titulo + ' ' + (m.autor || '') + ' ' + (m.original && m.original.autor || '') + ' ' + m.id))}" data-id-mat="${esc(m.id)}">
      <div class="es-row es-between"><span class="es-tag">${esc(m.tipo || 'Referência')}${m.cat ? ` · <b>${esc(m.cat)}</b> ${esc(CATNOME[m.cat] || '')}` : ''}</span>${papel ? `<span class="es-badge">${esc(PAPEL[papel] || papel)}</span>` : ''}</div>
      <p class="es-muted">${esc(destinoTxt)}</p>
      <h3 class="es-h3">${esc(m.titulo)}</h3><p class="es-muted">${esc(m.autor || '')}${m.ano ? ' · ' + esc(m.ano) : ''}${m.idioma ? ' · ' + esc(m.idioma) : ''}${m.meu ? '' : m.gratis === true ? ' · acesso livre' : m.gratis === false ? ' · pago' : ''}</p>
      ${m.natureza || m.verificacao ? `<p class="es-muted">${m.natureza ? esc(m.natureza) : ''}${m.natureza && m.verificacao ? ' · ' : ''}${m.verificacao ? `${esc(m.verificacao)} — ${esc(VERIF[m.verificacao] || '')}` : ''}${m.extensao ? ` · leitura: ${esc(m.extensao)}` : ''}</p>` : ''}
      ${m.porque ? `<p class="es-text">${esc(m.porque)}</p>` : ''}${viewAvisos(m)}
      ${m.notaCaderno ? `<p class="es-text"><b>Nota do caderno:</b> ${esc(m.notaCaderno)}</p>` : ''}
      ${CAD.resumos[m.id] ? `<details class="es-details"><summary>Resumo da obra</summary><p class="es-text">${esc(CAD.resumos[m.id])}</p></details>` : ''}
      <div class="es-row">${matLink(m)}${m.meu ? `<button class="es-btn es-ghost es-sm es-danger" data-es="del-mat" data-id="${esc(m.id)}">Excluir</button>` : ''}
        ${m.estado === 'arquivado' ? `<button class="es-btn es-ghost es-sm" data-es="bib-restaurar" data-id="${esc(m.id)}">Voltar para a lista</button>` : m.restaurado ? `<button class="es-btn es-ghost es-sm" data-es="bib-arquivar" data-id="${esc(m.id)}">Arquivar de novo</button>` : ''}</div>
      <details class="es-details"><summary>Status e anotações · ${esc(st)}</summary>
        <label class="es-label">Status<select class="es-input" data-es="status" data-id="${esc(m.id)}">${STATUS.map(s => `<option ${s === st ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="es-label">Minhas anotações (ficam só neste aparelho)<textarea class="es-input" rows="3" data-es="notas" data-id="${esc(m.id)}" placeholder="Ideias, citações curtas, páginas...">${esc(notas)}</textarea></label></details>
      ${m.meu ? '' : `<details class="es-details"><summary>Detalhes</summary><p class="es-muted">ID ${esc(m.id)}${m.antigas && m.antigas.length ? ` · vínculo anterior: ${esc((m.etapas || []).map(etapaLabel).join(' · ') || m.antigas.join(' · '))}` : ''}${m.verificacaoProposta && m.verificacaoProposta !== m.verificacao ? ` · verificação na auditoria de 19/12: ${esc(m.verificacaoProposta)}` : ''}</p>
        ${orig.length ? `<p class="es-muted">Corrigido na auditoria de 19/12. Antes: ${orig.map(([k, v]) => `${esc(k)} "${esc(v)}"`).join('; ')}.</p>` : ''}</details>`}
    </div>`;
  }
  function notasAuditoria() {
    const l = D.materiais.map(enriquecer).filter(m => m.notaCaderno);
    return l.length ? `<details class="es-details"><summary>Notas de auditoria (${l.length})</summary>${l.map(m => `<div class="es-term"><b>${esc(m.titulo)}</b><small>${esc(m.autor || '')}${m.ano ? ' · ' + esc(m.ano) : ''}</small><span>${esc(m.notaCaderno)}</span>${m.url ? `<a class="es-link" href="${esc(m.url)}" target="_blank" rel="noopener">Abrir</a>` : ''}</div>`).join('')}</details>` : '';
  }
  function viewMateriais() {
    const todos = materiais().filter(m => m.meu || !['Vídeo', 'Atividade'].includes(m.tipo))
      .map(m => m.meu ? Object.assign({ cat: '', destinos: [], estado: 'ativo', pendencias: [], original: {} }, m) : enriquecer(m));
    const vivos = todos.filter(m => m.estado !== 'arquivado');
    const ehTipo = (m, v) => v === 'all' || m.tipo === v || (v === 'Texto' && m.tipo === 'Enciclopédia');
    const unDe = m => (m.destinos || []).map(d => d[0]);
    const uns = [...new Set(vivos.flatMap(unDe))].sort();
    if (S.matUn && !uns.includes(S.matUn)) S.matUn = '';
    const doTipo = todos.filter(m => ehTipo(m, S.matFiltro));
    const org = UB ? UB.organizar(doTipo, { unidade: S.matUn, atuais: atuais() }) : { agora: doTipo, proximas: [], arquivo: [] };
    const vivosTipo = doTipo.filter(m => m.estado !== 'arquivado');
    const chipsUn = uns.length > 1 ? [['', 'Unidades']].concat(uns.map(u => [u, u + (atuais().includes(u) ? '' : ' · próxima')])).map(([v, l]) => `<option ${(S.matUn || '') === v ? 'selected' : ''} value="${esc(v)}">${esc(l)} (${v ? vivosTipo.filter(m => unDe(m).includes(v)).length : vivosTipo.length})</option>`).join('') : '';
    const chips = [['all', 'Tipos']].concat(['Texto', 'Artigo', 'Livro', 'Filme'].filter(t => vivos.some(m => ehTipo(m, t))).map(t => [t, t + 's'])).map(([v, l]) =>
      `<option ${S.matFiltro === v ? 'selected' : ''} value="${esc(v)}">${esc(l)} (${vivos.filter(m => ehTipo(m, v)).length})</option>`).join('');
    const grupos = [['A', 'Essenciais'], ['B', 'Complementares'], ['D', 'Em revisão'], ['C', 'Realocados (servem também a esta etapa)'], ['E', 'A arquivar depois de conferir'], ['', 'Adicionados por você']];
    const agora = grupos.map(([c, nome]) => { const l = org.agora.filter(m => (m.cat || '') === c); return l.length ? `<h3 class="up-grupo">${esc(nome)} (${l.length})</h3>${l.map(m => cardMaterial(m, 'data-obra')).join('')}` : ''; }).join('');
    return `<div class="es-card"><div class="es-row es-between"><h2 class="es-h2">Biblioteca</h2><button class="es-link" data-es="novo-material">+ Adicionar</button></div>
        <input class="es-input" data-es="procurar-obra" type="search" placeholder="Buscar título ou autor" aria-label="Buscar título ou autor">
        <div class="up-filters"><select class="es-input" data-es="matfiltro" aria-label="Tipo de material">${chips}</select>
        ${chipsUn ? `<select class="es-input" data-es="matun" aria-label="Unidade">${chipsUn}</select>` : ''}</div>
        <p class="es-muted" role="status" id="up-resultados">${org.agora.length} materiais${org.proximas.length ? ` · ${org.proximas.length} em Próximas` : ''}</p>
        ${BIB ? `<p class="es-muted">Organização aprovada em ${esc(fmtDate(BIB.aprovado))}. Unidade em estudo: ${esc(atuais().join(', '))}. As demais ficam em Próximas, com os vínculos preservados.</p>` : ''}</div>
      ${agora || '<div class="es-card"><p class="es-muted">Nenhum material para esta unidade com este filtro.</p></div>'}
      ${org.proximas.length ? `<details class="es-card es-details" id="up-proximas"><summary>Próximas unidades (${org.proximas.length})</summary><p class="es-muted">Materiais realocados para unidades que ainda não começaram. Ficam fora das tarefas atuais.</p>${org.proximas.map(m => cardMaterial(m, 'data-obra')).join('')}</details>` : ''}
      ${org.arquivo.length ? `<details class="es-card es-details" id="up-arquivo"><summary>Arquivo (${org.arquivo.length})</summary><p class="es-muted">Itens fora da lista de estudo. Nada foi apagado: status e anotações continuam, e cada item pode voltar para a lista.</p>
        <input class="es-input" data-es="procurar-arquivo" type="search" placeholder="Buscar no arquivo" aria-label="Buscar no arquivo"><p class="es-muted" id="up-arq-res">${org.arquivo.length} no arquivo</p>${org.arquivo.map(m => cardMaterial(m, 'data-arq')).join('')}</details>` : ''}
      <details class="es-card es-details" id="up-adicionar"><summary>Adicionar material seu</summary>
        <input class="es-input" id="nm-titulo" placeholder="Título" aria-label="Título">
        <input class="es-input" id="nm-autor" placeholder="Autor ou canal" aria-label="Autor">
        <input class="es-input" id="nm-url" placeholder="Link (opcional)" inputmode="url" aria-label="Link">
        <select class="es-input" id="nm-tipo" aria-label="Tipo">${TIPOS.map(t => `<option>${t}</option>`).join('')}</select>
        <button class="es-btn es-primary es-full" data-es="add-mat">Adicionar</button></details>`;
  }
  // Diretriz de simplicidade (docs/diretrizes.md): texto curto; detalhes técnicos ficam na janela de recuperação.

  // ---------------------------------------------------------------- PLANO DO DIA (estudo diário)
  const unidadeDoDia = () => (PC && PC.lista().length) ? PC.continuar().cod : (S.unAberta && unidadeDoc(S.unAberta)) ? S.unAberta : ((SIT && SIT.retomada && SIT.retomada.unidade) || 'M01.U03');
  const cartoesDevidos = () => { const agora = Date.now(); return Object.values(S.srs || {}).filter(x => x && x.due <= agora).length; };
  const diasDesde = iso => { if (!validIso(iso)) return null; const [y, m, d] = iso.split('-').map(Number), [y2, m2, d2] = today().split('-').map(Number);
    return Math.round((new Date(y2, m2 - 1, d2) - new Date(y, m - 1, d)) / 86400000); };
  // P0: a data vem também do registro de proteção (cópias salvas em Idiomas ou Recomendações contam).
  function avisoCopia() {
    const B = window.UPBackup, outra = (B && B.ultimaCopiaDia) ? B.ultimaCopiaDia() : '';
    const n = diasDesde(validIso(outra) && (!validIso(S.ultimaCopia) || outra > S.ultimaCopia) ? outra : S.ultimaCopia);
    const p = (B && B.lerProtecao) ? B.lerProtecao().persistente : null;
    const risco = p === false ? ' O navegador ainda pode apagar os dados deste app se faltar espaço no aparelho.' : '';
    if (n !== null && n < DIAS_SEM_COPIA) return '';
    return `<p class="es-text up-copia">${n === null ? 'Você ainda não salvou uma cópia dos seus estudos neste aparelho.' : `Sua última cópia foi há ${n} dias.`}${risco}
      <button class="es-link" data-es="backup">Salvar cópia agora</button></p>`;
  }
  function avancosDoDia() {
    const d = today(); let rev = 0, aval = 0;
    Object.values(S.un).forEach(r => { rev += (r.revisoes || []).filter(v => v.data === d).length;
      Object.values(r.aval || {}).forEach(h => { aval += h.filter(a => a.data === d).length; }); });
    const itens = [];
    if (rev) itens.push(`${rev} revisão${rev > 1 ? 'ões' : ''} de unidade registrada${rev > 1 ? 's' : ''}`);
    if (aval) itens.push(`${aval} avaliação${aval > 1 ? 'ões' : ''} com evidência`);
    if (S.diario[d]) itens.push('síntese do dia salva');
    return itens;
  }
  function viewPlanoHoje() {
    const h = S.hoje, ativo = h && h.data === today() && PLANO_DIA[h.modo];
    if (!ativo) return `<section class="es-card up-hoje"><div class="es-row es-between"><h2 class="es-h2">Plano de hoje</h2>
      <div class="es-row"><button class="es-chip" data-es="hoje-modo" data-v="3h">3 horas</button><button class="es-chip" data-es="hoje-modo" data-v="1h">1 hora</button></div></div>${avisoCopia()}</section>`;
    const blocos = PLANO_DIA[h.modo], feitos = new Set(h.feitos), cod = unidadeDoDia();
    const devU = revisoesDevidas().length, devC = cartoesDevidos();
    const detalhe = { revisar: devU ? `${devU} revisão${devU > 1 ? 'ões' : ''} de unidade devida${devU > 1 ? 's' : ''}.` : devC ? `${devC} cartão${devC > 1 ? 'ões' : ''} para revisar.` : 'Nada vencido: recorde a última aula sem consultar.',
      aula: `${cod}${unidadeDoc(cod) ? ' · ' + unidadeDoc(cod).titulo : ''}` };
    const rotulo = { revisar: devU ? 'Abrir a revisão' : 'Revisar', aula: PC && PC.lista().length ? 'Abrir a trilha' : 'Abrir a aula', praticar: 'Praticar', atividades: 'Atividades', idiomas: 'Abrir Idiomas', sintese: '' };
    const linhas = blocos.map(([n, m, d, tipo], i) => `<div class="es-mrow up-bloco${feitos.has(i) ? ' up-feito' : ''}">
        <button class="up-check" data-es="hoje-feito" data-v="${i}" aria-pressed="${feitos.has(i)}" aria-label="${esc(n)}: ${feitos.has(i) ? 'feito' : 'marcar como feito'}">${feitos.has(i) ? '✓' : ''}</button>
        <div><b>${esc(n)}</b> <span class="es-muted">${m} min</span><small>${esc(detalhe[tipo] || d)}</small></div>
        ${rotulo[tipo] ? `<button class="es-btn es-ghost es-sm" data-es="hoje-ir" data-v="${tipo}">${rotulo[tipo]}</button>` : ''}</div>`).join('');
    const tudo = blocos.every((_, i) => feitos.has(i)), av = avancosDoDia();
    return `<section class="es-card up-hoje"><div class="es-row es-between"><h2 class="es-h2">Hoje · ${h.modo === '1h' ? '1 hora' : 'cerca de 3 horas'}</h2>
        <button class="es-link" data-es="hoje-modo" data-v="${h.modo === '1h' ? '3h' : '1h'}">${h.modo === '1h' ? 'Tenho mais tempo' : 'Tenho menos tempo'}</button></div>
      <div class="es-mini">${linhas}</div>
      <label class="es-muted" for="hj-sintese">Síntese: o que aprendi, dúvidas e próxima atividade</label>
      <textarea class="es-input" id="hj-sintese" rows="3">${esc(S.diario[today()] || '')}</textarea>
      <div class="es-row"><button class="es-btn es-ghost es-sm" data-es="hoje-sintese">Salvar síntese</button></div>
      ${tudo ? `<p class="es-text"><b>Dia concluído.</b> ${av.length ? esc(av.join(' · ')) + '.' : ''} Amanhã o plano recomeça do zero, sem atraso acumulado.</p>` : ''}
      ${avisoCopia()}</section>`;
  }
  let copiaAberta = false;
  const viewBackup = () => `<details class="es-card es-details up-copia-conta" ${copiaAberta ? 'open' : ''}><summary>Cópia e Conta QUANTUM</summary><p class="es-muted">Seu progresso fica neste aparelho. Salve uma cópia antes de trocar de celular.</p>
    <div class="es-row"><button class="es-btn es-primary" data-es="backup">Salvar cópia</button><button class="es-btn es-ghost" data-es="restaurar">Recuperar de uma cópia</button></div>
    <p class="es-muted" style="font-size:.8rem;margin-top:.5rem">A cópia tem suas anotações pessoais. Guarde em lugar seguro.</p>
    ${window.UPConta ? window.UPConta.html() : ''}</details>`;

  // ---------------------------------------------------------------- IDIOMAS: cartões extras nas Aulas de Idiomas
  function minutosSemana(lang) {
    const w = S.vertentes[lang]; return w && w.semana === weekStart() ? w.min : { input: 0, output: 0, lingua: 0, fluencia: 0 };
  }
  function viewIdiomasExtra() {
    const lang = (T.state && T.state.targetLang) || 'en', nomeL = lang === 'zh' ? 'mandarim' : 'inglês';
    const min = minutosSemana(lang), alvo = Math.round(META_SEMANA[lang] / 4), total = Object.values(min).reduce((a, b) => a + b, 0);
    const linhas = VERTENTES.map(([k, nome, desc]) => {
      const v = min[k] || 0, pct = Math.min(100, Math.round(v / alvo * 100));
      return `<div class="es-vt"><div class="es-row es-between"><b>${nome}</b><span class="es-muted">${v} / ${alvo} min</span></div><small>${desc}</small>
        <div class="es-prog"><i style="width:${pct}%"></i></div>
        <div class="es-row">${[5, 10, 15].map(n => `<button class="es-btn es-ghost es-sm" data-esi="add-min" data-k="${k}" data-v="${n}">+${n}</button>`).join('')}${v ? `<button class="es-btn es-ghost es-sm" data-esi="add-min" data-k="${k}" data-v="-5">−5</button>` : ''}</div></div>`;
    }).join('');
    const ext = (D.extensivo[lang] || []).map(r => `<div class="es-mrow"><div><b>${esc(r.titulo)}</b><small>${esc(r.nota)}</small></div><a class="es-btn es-primary es-sm" href="${esc(r.url)}" target="_blank" rel="noopener">Abrir</a></div>`).join('');
    const rad = lang === 'zh' && D.radicais.length ? `<div class="es-card"><h2 class="es-h2">Famílias de radicais</h2>
        <p class="es-muted">Caracteres do seu vocabulário que repetem a mesma parte. Estudar juntos os que compartilham o radical ajuda quem está começando.</p>
        ${D.radicais.map(r => `<div class="es-rad"><div class="es-radh"><span class="hanzi-font">${r.radical}</span><small>${esc(r.nome)}</small></div>
          <div class="es-radc">${r.chars.map(([c, py, ex]) => `<div><span class="hanzi-font">${c}</span><small>${py}</small><small>${esc(ex)}</small></div>`).join('')}</div></div>`).join('')}
        <label class="es-check"><input type="checkbox" data-esi="voz" ${S.vozVariada ? 'checked' : ''}> Variar as vozes no áudio em mandarim (treino de tons)</label>
        <p class="es-muted">Ouvir várias vozes ajuda a maioria a reconhecer os tons. Usa as vozes do aparelho, a voz online e pequenas mudanças de altura. Se ficar mais difícil para você, desligue.</p></div>` : '';
    return `<div id="es-idiomas" class="space-y-4">
      <div class="es-card"><p class="es-muted">Português é a língua principal; inglês e mandarim avançam de forma adaptativa, integrados ao assunto estudado. XP e sequência de dias medem prática de idioma, não domínio acadêmico.</p></div>
      <div class="es-card"><div class="es-row es-between"><h2 class="es-h2">Equilíbrio da semana · ${nomeL}</h2><span class="es-muted">${total} / ${META_SEMANA[lang]} min</span></div>
        <p class="es-muted">As 4 vertentes (Paul Nation) devem ter tempo parecido. Anote os minutos de tudo o que fizer, no app ou fora dele.</p>${linhas}</div>
      ${ext ? `<div class="es-card"><h2 class="es-h2">Leitura e áudio extensivo</h2><p class="es-muted">Muito material fácil, quase tudo compreensível, por prazer. Conta como "Ouvir e ler".</p><div class="es-mini">${ext}</div></div>` : ''}
      ${rad}</div>`;
  }
  function injetarIdiomas() {
    if (S.mode !== 'idiomas' || !T.state || T.state.activeTab !== 'lessons' || (window.__libras && window.__libras.ativo())) return;
    const main = document.getElementById('main-content');
    if (document.getElementById('es-idiomas')) return;
    main.insertAdjacentHTML('beforeend', viewIdiomasExtra());
  }
  function refazerIdiomas() { const el = document.getElementById('es-idiomas'); if (el) el.remove(); injetarIdiomas(); }

  // ---------------------------------------------------------------- moldura
  function toastSalvo(msg) { toast(ultimaGravacaoOk ? msg : 'Não foi salvo neste aparelho. Veja o aviso no topo da tela.'); }
  function toast(msg) {
    const t = document.getElementById('toast'); if (!t) return;
    document.getElementById('toast-msg').textContent = msg;
    t.classList.remove('opacity-0'); t.classList.add('opacity-100');
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.classList.add('opacity-0'); t.classList.remove('opacity-100'); }, 2200);
  }
  function applyMode() {
    const est = S.mode === 'estudos';
    document.body.classList.toggle('up-estudos', est);
    if (est) document.body.classList.remove('up-licao'); // modo foco da lição de idiomas (app/trilha.js) vale só lá
    const show = (id, on) => { const el = document.getElementById(id); if (el) el.style.display = on ? '' : 'none'; };
    show('lang-controls', !est); show('lang-row', !est); show('lesson-row', !est && !!(T.state && T.state.activeTab === 'vocab'));
    const sub = document.getElementById('app-sub'); if (sub) sub.textContent = est ? 'Trilha' : 'EN · 中文 · Libras';
    const tit = document.getElementById('app-title'); if (tit) tit.textContent = 'Quantum';
    document.querySelectorAll('#mode-switch [data-mode]').forEach(b => { const on = b.dataset.mode === S.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function render() {
    applyMode();
    if (S.mode !== 'estudos') return;
    const main = document.getElementById('main-content');
    try {
      main.innerHTML = S.tab === 'trilha' ? viewTrilha() : S.tab === 'percurso' ? voltarTrilha() + (PC ? PC.view() : viewTrilha())
        : S.tab === 'exercicios' ? voltarTrilha() + viewExercicios() : S.tab === 'aulas' ? voltarTrilha() + viewAulas() : S.tab === 'materiais' ? voltarTrilha() + viewMateriais() : viewCaderno();
      if (S.tab === 'aulas') mostrarAula(0);
    } catch (err) {
      main.innerHTML = '<div class="es-card">Algo deu errado nesta tela. Troque de aba ou recarregue a página. Seus registros estão salvos.</div>';
      if (window.console) console.error(err);
    }
  }
  function setMode(m) {
    if (S.mode === m) {
      // Tocar de novo na área aberta volta à Trilha. Vindo da Conversa, a área reaparece onde estava.
      if (document.body.classList.contains('up-casa')) return;
      if (m === 'idiomas') { if (window.__trilha) window.__trilha.inicio(); } else { S.unAberta = ''; irPara('trilha'); }
      return;
    }
    S.mode = m; save();
    if (m === 'idiomas') { applyMode(); if (T.renderMain) T.renderMain(); injetarIdiomas(); }
    else { if (S.tab === 'exercicios' && S.exSub === 'revisar') buildQueue(); render(); }
    window.scrollTo(0, 0);
  }
  // Q2.0 (16/12/2026): contexto acadêmico para o QUANTUM. SÓ LEITURA: devolve uma cópia nova a cada chamada, não
  // grava nada, não usa rede e não expõe respostas, anotações, domínio, revisões ou XP. Quem decide o que sai do
  // aparelho continua sendo a prévia do Q.
  const AREAS = { trilha: 'Trilha', percurso: 'Trilha', caderno: 'Caderno', exercicios: 'Exercícios', aulas: 'Aulas', materiais: 'Biblioteca' };
  const ATIVIDADES = { praticar: 'Praticar', revisar: 'Revisar (sem consultar)', atividades: 'Atividades' };
  function contextoAtual() {
    if (S.mode !== 'estudos') return { area: 'Idiomas', unidade: null, titulo: null, etapaId: null, etapa: null, atividade: null, avaliacao: false };
    let etapaId = null, unidade = null, atividade = null;
    if (S.tab === 'aulas') {
      const card = main && main.querySelector('[data-aula-id]:not([hidden])');
      etapaId = card ? card.dataset.aulaId : null;
    } else if (S.tab === 'exercicios') {
      atividade = ATIVIDADES[S.exSub] || null;
      if (S.exSub === 'praticar' && P && P.itens[P.i]) etapaId = P.itens[P.i].e;
      else if (S.exSub === 'revisar' && current) etapaId = current.aulaId || null;
    } else if (S.tab === 'caderno') unidade = S.unAberta || null;
    else if (S.tab === 'materiais') unidade = S.matUn || null;
    else if (S.tab === 'percurso' && PC) unidade = S.pcUn || PC.continuar().cod || null;
    const et = etapaId ? etapaById(etapaId) : null;
    if (et) unidade = et.unidade;
    if (unidade && !unidadeDoc(unidade) && !unidadeConteudo(unidade)) unidade = null;
    const doc = unidade ? unidadeDoc(unidade) : null;
    // avaliacao (Q2.1): campo estável, não depende do texto do rótulo; o QUANTUM pausa a IA quando é verdadeiro.
    return { area: AREAS[S.tab] || 'Caderno', unidade, titulo: doc ? doc.titulo : null,
      etapaId: et ? et.id : null, etapa: et ? et.etapa : null, atividade, avaliacao: S.tab === 'exercicios' && S.exSub === 'revisar' };
  }
  Object.defineProperty(window, 'UPContexto', { value: Object.freeze({ atual: () => Object.freeze(contextoAtual()) }), writable: false, configurable: false });

  // Revisões: 1, 7, 30 e 90 dias por padrão; ajustáveis por unidade na trilha (Etapa 03).
  const intervalosDe = () => INTERVALOS; // Caderno: como antes. A trilha tem intervalos próprios (app/percurso.js).
  function registrarConclusao(c, data) {
    const r = reg(c), iv = intervalosDe(c); r.conclusao = { data }; r.passo = 0; r.proxima = addDias(data, iv[0]); save(); render(); toastSalvo(`Conclusão registrada. Primeira revisão em ${fmtDate(r.proxima)}.`);
  }
  function registrarRevisao(c, data, ok, nota) {
    const r = reg(c), iv = intervalosDe(c);
    r.revisoes.push({ data, resultado: ok ? 'retida' : 'falha', nota, etapa: r.passo });
    if (ok) { r.passo++; r.proxima = r.passo < iv.length ? addDias(data, iv[r.passo]) : ''; }
    else r.proxima = addDias(data, 1); // feedback, nova prática e novo teste
    save(); render(); toastSalvo(ok ? (r.proxima ? `Retida. Próxima revisão em ${fmtDate(r.proxima)}.` : 'Retida. Ciclo proposto de revisões cumprido.') : 'Registrado. Reveja o conteúdo, pratique e teste de novo amanhã.');
  }
  function irPara(tab, sub) { if (tab === 'revisar' || tab === 'praticar') { sub = tab; tab = 'exercicios'; } S.tab = tab; if (sub) S.exSub = sub; save(); praticaLivre = false; if (tab === 'exercicios' && S.exSub === 'revisar') buildQueue(); render(); window.scrollTo(0, 0); }

  // ---------------------------------------------------------------- trilha (app/percurso.js)
  if (window.UPPercurso) {
    const codigos = C.modulos.flatMap(m => [m.codigo].concat(m.unidades.map(u => u.codigo)));
    const catalogo = () => D.materiais.map(enriquecer);
    PC = window.UPPercurso.criar({ S, esc, save, render, toast, toastSalvo, fmtDate, today, validIso, NIVEIS, nivelRank, VERIF, unidadeDoc, catalogo,
      unidadeAtiva: () => S.trilhaAtiva, definirAtiva: c => { if (unidadeDoc(c)) { S.trilhaAtiva = c; save(); } },
      opcoesValidacao: { codigos, catalogo: D.materiais.map(m => m.id) },
      modulo: () => C.modulos.find(m => m.codigo === ((PC && PC.continuar().cod) || 'M01').slice(0, 3)) || C.modulos[0] || { codigo: 'M01', unidades: [] },
      proximaUnidade: c => { const l = C.modulos.flatMap(m => m.unidades.map(u => u.codigo)), i = l.indexOf(c); return i >= 0 && i + 1 < l.length ? l[i + 1] : ''; },
      temQ, abrirQ: () => { if (temQ()) window.UPQ.abrir(); else toast('O QUANTUM não está disponível neste aparelho agora.'); } });
  }

  // Tela inicial do QUANTUM: onde o estudo parou (só código e título, sem respostas nem progresso) e o atalho para abrir.
  window.UPContinuar = Object.freeze({
    atual: () => { const c = PC && PC.lista().length ? PC.continuar().cod : null, d = c && unidadeDoc(c); return d ? Object.freeze({ codigo: c, titulo: d.titulo }) : null; },
    abrir: () => { if (!PC || !PC.lista().length) return; const c = PC.continuar(); S.pcUn = c.cod; S.pcPasso = c.passo; irPara('percurso'); }
  });

  // ---------------------------------------------------------------- eventos
  document.querySelectorAll('#mode-switch [data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const main = document.getElementById('main-content');
  new MutationObserver(() => injetarIdiomas()).observe(main, { childList: true });
  // O bloco Cópia e Conta fica aberto entre as renderizações (o fluxo da Conta renderiza a cada passo).
  main.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('up-copia-conta')) copiaAberta = e.target.open; }, true);
  main.addEventListener('click', e => {
    const ei = e.target.closest('[data-esi]');
    if (ei && ei.dataset.esi === 'add-min') {
      const lang = T.state.targetLang, k = ei.dataset.k, n = parseInt(ei.dataset.v, 10);
      const min = Object.assign({ input: 0, output: 0, lingua: 0, fluencia: 0 }, minutosSemana(lang));
      min[k] = Math.max(0, (min[k] || 0) + n); S.vertentes[lang] = { semana: weekStart(), min }; save(); refazerIdiomas(); return;
    }
    if (S.mode !== 'estudos') return;
    const el = e.target.closest('[data-es]'); if (!el) return;
    const a = el.dataset.es, id = el.dataset.id, cod = S.unAberta;
    if (a.startsWith('pc-')) { if (PC) PC.clique(el); return; }
    if (a === 'mod') { S.modAberto = S.modAberto === el.dataset.v ? '' : el.dataset.v; save(); render(); }
    else if (a === 'abrir-un') { S.unAberta = el.dataset.v; S.tab = 'caderno'; save(); render(); window.scrollTo(0, 0); }
    else if (a === 'fechar-un' || a === 'ir-trilha') { S.unAberta = ''; irPara('trilha'); }
    else if (a === 'perguntar') window.UPQ.abrir();
    else if (a === 'todas-aulas') irPara('aulas');
    else if (a === 'aula-abrir') { const i = D.aulas.slice().reverse().findIndex(x => x.id === el.dataset.v); irPara('aulas'); mostrarAula(Math.max(0, i)); }
    else if (a === 'mat-unidade') { S.matUn = el.dataset.v; irPara('materiais'); }
    else if (a === 'novo-material') { const box = main.querySelector('#up-adicionar'); if (box) box.open = true; main.querySelector('#nm-titulo').focus(); }
    else if (a === 'ir-aulas') {
      irPara('aulas');
      mostrarAula([...main.querySelectorAll('[data-aula-un]')].findIndex(card => card.dataset.aulaUn === S.unAberta));
    }
    else if (a === 'exsub') irPara('exercicios', el.dataset.v);
    else if (a === 'ir-idiomas') { if (T.state) { T.state.activeLessonId = el.dataset.v; T.state.activeTab = 'trilha'; } setMode('idiomas'); }
    else if (a === 'avaliar') {
      const g = k => document.getElementById(`av-${k}-${id}`);
      const data = g('d').value;
      if (!validIso(data) || data > today()) { toast('Informe a data real da avaliação (não futura).'); return; }
      const r = reg(cod); (r.aval[id] = r.aval[id] || []).push({ data, nivel: g('n').value, modalidade: g('m').value, evidencia: g('e').value.trim(), erroCritico: g('c').checked, registradoEm: new Date().toISOString() });
      r.aval[id].sort((x, y) => x.data.localeCompare(y.data)); save(); render(); toastSalvo('Avaliação registrada.');
    }
    else if (a === 'concluir') {
      const data = document.getElementById('cc-d').value;
      if (!validIso(data) || data > today()) { toast('Informe a data real da conclusão (não futura).'); return; }
      if (situacao(cod)[0] !== 'Meta alcançada' && !confirm('Nem todos os objetivos essenciais estão registrados na meta, sem erro crítico. Registrar a conclusão mesmo assim?')) return;
      registrarConclusao(cod, data);
    }
    else if (a === 'revisao') {
      const data = document.getElementById('rv-d').value, nota = document.getElementById('rv-n').value.trim();
      if (!validIso(data) || data > today()) { toast('Informe a data real da revisão (não futura).'); return; }
      registrarRevisao(cod, data, el.dataset.v === 'retida', nota);
    }
    else if (a === 'add-contrib') {
      const g = k => document.getElementById(`ct-${k}-${id}`);
      const txt = g('c').value.trim(); if (!txt) { toast('Descreva a contribuição.'); return; }
      (S.contrib[id] = S.contrib[id] || []).push({ data: today(), agente: g('a').value, contribuicao: txt, fonte: g('f').value.trim(), estado: 'Pendente', destino: g('d').value });
      save(); render(); toastSalvo('Contribuição registrada.');
    }
    else if (a === 'revelar') { const ta = main.querySelector('[data-es="explic"]'); minhaExplicacao = ta ? ta.value : ''; revealed = true; render(); }
    else if (a === 'g') grade(el.dataset.v);
    else if (a === 'praticar-livre') { praticaLivre = true; queue = intercalar(filtered()); current = queue.shift() || null; revealed = false; render(); toast('Prática livre: as datas de revisão não mudam.'); }
    else if (a === 'revisar-etapa') { S.filtro = el.dataset.v; save(); irPara('revisar'); }
    else if (a === 'pratica') { iniciarPratica(el.dataset.v); S.tab = 'exercicios'; S.exSub = 'praticar'; save(); render(); window.scrollTo(0, 0); }
    else if (a === 'op') responder(parseInt(el.dataset.v, 10));
    else if (a === 'proxima') proxima();
    else if (a === 'refazer-erros') { const erros = P.erros.map(q => { const c = Object.assign({}, q); delete c.ordem; return c; }); const id0 = P.id; iniciarPratica(id0, erros); P.soErros = true; P.titulo += ' · só os erros'; render(); window.scrollTo(0, 0); }
    else if (a === 'sair-pratica') { P = null; render(); window.scrollTo(0, 0); }
    else if (a === 'add-lig') {
      const A = document.getElementById('ma-' + id).value, R = document.getElementById('mr-' + id).value.trim(), B = document.getElementById('mb-' + id).value;
      if (!R) { toast('Escreva a relação entre os conceitos.'); return; }
      if (A === B) { toast('Escolha dois conceitos diferentes.'); return; }
      (S.mapas[id] = S.mapas[id] || []).push({ a: A, r: R, b: B }); save(); render(); toastSalvo('Ligação adicionada.');
    }
    else if (a === 'del-lig') { S.mapas[id].splice(parseInt(el.dataset.v, 10), 1); save(); render(); }

    else if (a === 'add-mat') {
      const g = k => document.getElementById(k).value.trim();
      if (!g('nm-titulo')) { toast('Escreva pelo menos o título.'); return; }
      const url = g('nm-url');
      if (url && !/^https?:\/\//i.test(url)) { toast('O link precisa começar com http:// ou https://'); return; }
      S.meusMateriais.push({ id: 'meu-' + Date.now(), titulo: g('nm-titulo'), autor: g('nm-autor'), url, tipo: g('nm-tipo'), idioma: '' });
      save(); render(); toastSalvo('Material adicionado.');
    }
    else if (a === 'bib-restaurar') { S.bibRestaurados[id] = true; save(); render(); toastSalvo('O item voltou para a lista. Você pode arquivá-lo de novo.'); }
    else if (a === 'bib-arquivar') { delete S.bibRestaurados[id]; save(); render(); toastSalvo('Item de volta ao Arquivo.'); }
    else if (a === 'ativ-resposta') {
      const t = ((document.getElementById('at-r-' + id) || {}).value || '').trim();
      if (!t) { toast('Escreva sua resposta antes de ver a solução.'); return; }
      if (!(S.mat[id] && S.mat[id].resposta)) S.mat[id] = Object.assign({}, S.mat[id], { resposta: { texto: t, em: new Date().toISOString() } });
      save(); render(); toastSalvo('Resposta registrada. A solução já pode ser aberta.');
    }
    else if (a === 'del-mat') { if (confirm('Excluir este material?')) { S.meusMateriais = S.meusMateriais.filter(m => m.id !== id); delete S.mat[id]; save(); render(); } }
    // Backup integral e restauração segura: app/backup.js (validação, prévia, substituir × mesclar, cópia prévia e reversão).
    else if (a === 'backup') window.UPBackup.exportar().then(() => { S.ultimaCopia = today(); save(); if (S.tab === 'caderno') render(); toast('Arquivo da cópia gerado. Confira se ele está nos seus downloads.'); }, () => toast('Não deu para salvar a cópia neste aparelho.'));
    else if (a === 'hoje-modo') {
      const mesmoDia = S.hoje && S.hoje.data === today();
      S.hoje = { data: today(), modo: el.dataset.v === '1h' ? '1h' : '3h', feitos: [] };
      save(); render(); if (mesmoDia) toast('Plano trocado; as marcas de hoje recomeçaram.');
    }
    else if (a === 'hoje-feito') {
      const i = +el.dataset.v, f = new Set(S.hoje.feitos || []);
      f.has(i) ? f.delete(i) : f.add(i); S.hoje.feitos = [...f].sort((x, y) => x - y); save(); render();
    }
    else if (a === 'hoje-sintese') {
      const t = (document.getElementById('hj-sintese') || {}).value || '';
      if (t.trim()) S.diario[today()] = t.trim(); else delete S.diario[today()];
      save(); render(); toastSalvo(t.trim() ? 'Síntese salva no seu diário.' : 'Síntese apagada.');
    }
    else if (a === 'hoje-ir') {
      const tipo = el.dataset.v, dev = revisoesDevidas();
      if (tipo === 'revisar') { if (dev.length && dev[0].trilha) { S.pcUn = dev[0].cod; S.pcPasso = ''; irPara('percurso'); } else if (dev.length) { S.unAberta = dev[0].cod; S.tab = 'caderno'; save(); render(); window.scrollTo(0, 0); } else irPara('exercicios', 'revisar'); }
      else if (tipo === 'aula' && PC && PC.lista().length) { const c = PC.continuar(); S.pcUn = c.cod; S.pcPasso = c.passo; irPara('percurso'); }
      else if (tipo === 'aula') { S.unAberta = unidadeDoDia(); irPara('aulas'); mostrarAula([...main.querySelectorAll('[data-aula-un]')].findIndex(card => card.dataset.aulaUn === S.unAberta)); }
      else if (tipo === 'praticar' || tipo === 'atividades') irPara('exercicios', tipo);
      else if (tipo === 'idiomas') setMode('idiomas');
    }
    else if (a === 'restaurar') window.UPBackup.escolherArquivo();
  });
  main.addEventListener('change', e => {
    const ei = e.target.closest('[data-esi="voz"]');
    if (ei) { S.vozVariada = ei.checked; window.__esVozVariada = S.vozVariada; save(); toastSalvo(S.vozVariada ? 'Vozes variadas ligadas.' : 'Vozes variadas desligadas.'); return; }
    if (S.mode !== 'estudos') return;
    const el = e.target.closest('[data-es]'); if (!el) return;
    if (el.dataset.es === 'escolher-aula') return mostrarAula(Number(el.value));
    if (el.dataset.es === 'matfiltro' || el.dataset.es === 'matun') {
      const busca = main.querySelector('[data-es="procurar-obra"]').value;
      if (el.dataset.es === 'matfiltro') S.matFiltro = el.value; else S.matUn = el.value;
      save(); render();
      const campo = main.querySelector('[data-es="procurar-obra"]');
      campo.value = busca;
      campo.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (el.dataset.es === 'filtro') { S.filtro = el.value; praticaLivre = false; save(); buildQueue(); render(); }
    else if (el.dataset.es === 'contrib-estado') { const c = (S.contrib[el.dataset.id] || [])[+el.dataset.v]; if (c) { (c.historico = c.historico || []).push({ data: today(), de: c.estado }); c.estado = el.value; save(); toastSalvo('Estado atualizado.'); } }
    else if (el.dataset.es === 'status') { const id = el.dataset.id; S.mat[id] = Object.assign({}, S.mat[id], { status: el.value }); save(); el.closest('details').querySelector('summary').textContent = 'Status e anotações · ' + el.value; }
  });
  main.addEventListener('input', e => {
    if (S.mode !== 'estudos') return;
    const el = e.target.closest('[data-es]'); if (!el) return;
    if (el.dataset.es === 'notas') { const id = el.dataset.id; S.mat[id] = Object.assign({}, S.mat[id], { notas: el.value }); save(); }
    else if (el.dataset.es === 'explic') minhaExplicacao = el.value;
    else if (el.dataset.es === 'procurar-obra') {
      const q = normalizarBusca(el.value);
      let n = 0;
      main.querySelectorAll('[data-obra]').forEach(card => {
        card.hidden = !card.dataset.obra.includes(q);
        if (!card.hidden) n++;
      });
      main.querySelector('#up-resultados').textContent = !n ? 'Nenhum resultado. Tente outro termo ou filtro.' : n === 1 ? '1 material' : n + ' materiais';
      const prox = main.querySelector('#up-proximas');
      if (prox && q && prox.querySelector('[data-obra]:not([hidden])')) prox.open = true;
    }
    else if (el.dataset.es === 'procurar-arquivo') {
      const q = normalizarBusca(el.value); let n = 0;
      main.querySelectorAll('[data-arq]').forEach(card => { card.hidden = !card.dataset.arq.includes(q); if (!card.hidden) n++; });
      main.querySelector('#up-arq-res').textContent = !n ? 'Nenhum item no arquivo com esse termo.' : n === 1 ? '1 no arquivo' : n + ' no arquivo';
    }
    else if (el.dataset.es === 'busca') {
      const q = normalizarBusca(el.value); let n = 0;
      main.querySelectorAll('.es-term[data-busca]').forEach(li => { const ok = !q || normalizarBusca(li.dataset.busca).includes(q); li.hidden = !ok; if (ok) n++; });
      const none = main.querySelector('.es-none'); if (none) none.hidden = n > 0;
    }
  });

  if (S.mode === 'estudos' && S.tab === 'exercicios' && S.exSub === 'revisar') buildQueue();
  save();
  render(); injetarIdiomas();
  window.__universidade = { S, D, C, UNIDADES, allCards, situacao, buildQueue, grade: g => grade(g), irPara: (t, s) => irPara(t, s) };
})();
