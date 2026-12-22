// Universidade Pessoal — trilha interativa da Universidade (Etapa 03, 19/12/2026).
// Percurso principal, aprofundamento opcional e recuperação específica; Laboratório; acompanhamento pedagógico
// (conclusão, domínio NA/D0–D5, retenção e transferência separados); "Copiar resumo para avaliação".
//
// Regras (Documentos v1.3):
// - Os percursos vêm de dados/percursos/Mxx.Uyy.js. Uma unidade nova entra só com dados validados (o build confere);
//   a tela não precisa mudar.
// - A primeira resposta do estudante fica guardada como original; correções e ajudas são registradas à parte, com data.
// - Material pendente (sem verificação) não pode ser marcado como concluído. Nada é inventado para cobrir lacunas.
// - Domínio nunca é inferido de etapas feitas, acertos ou XP. D3 ou mais exige evidência de tarefa inédita feita sem
//   ajuda relevante. Não há XP na Universidade.
// - Tudo fica neste aparelho, dentro do registro da Universidade (up_universidade_v1), coberto pelo backup:
//   percurso oficial ("aprovado") em S.percurso[código]; piloto em S.percursoPiloto["código@vN"], separado por versão.
//   Respostas, conclusão, domínio, revisões e transferência do piloto NUNCA são atribuídos ao percurso oficial; quando
//   o conteúdo aprovado entra, o oficial começa vazio e o piloto fica preservado, só para consulta. Os registros
//   antigos da unidade (S.un, estudo em conversa) também não são tocados pela trilha.
// - Unidade ativa (em estudo) ≠ unidade disponível: começa em M01.U01 (S.trilhaAtiva) e só avança no percurso oficial,
//   depois da devolutiva.
// Funções puras (validar, materialDe, proximoPasso, resumoTexto...) funcionam em Node para os testes.
(function (g) {
  'use strict';
  const TIPOS_PASSO = ['registro', 'classificar', 'fontes', 'laboratorio', 'avaliacao'];
  const SECOES = { passos: 'principal', aprofundamento: 'aprofundamento', recuperacao: 'recuperacao' };
  const TIPOS_MATERIAL = ['Artigo', 'Livro', 'Texto', 'Vídeo', 'Áudio', 'Filme', 'Série', 'Música', 'Demonstração', 'Atividade', 'Enciclopédia'];
  const VS = ['V0', 'V1', 'V2', 'V3', 'V4'];
  const METAS = ['D1', 'D2', 'D3', 'D4', 'D5'];
  const NIVEIS_T = [['T0', 'Sem transferência'], ['T1', 'Transferência próxima, com apoio'], ['T2', 'Transferência próxima, sem apoio'],
    ['T3', 'Transferência para contexto diferente'], ['T4', 'Transferência distante ou criativa']];
  const ORIGENS_AJUDA = ['Q (IA)', 'ChatGPT', 'Gemini', 'Livro ou fonte', 'Pessoa', 'Outra'];
  const ID = /^[a-z0-9][a-z0-9-]*$/;
  const OBRIGATORIOS = ['id', 'titulo', 'objetivo', 'instrucao', 'recurso', 'ferramenta', 'evidencia'];
  const INTERVALOS_PADRAO = [1, 7, 30, 90];
  const ehObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const texto = v => typeof v === 'string' && v.trim().length > 0;
  const todosPassos = p => [].concat(p.passos || [], p.aprofundamento || [], p.recuperacao || []);

  // ---------------------------------------------------------------- validação (também no build: fonte/build_app.py)
  // opcoes: { codigos: [códigos do currículo], catalogo: [ids de dados/complementos.js] }
  function validar(p, opcoes) {
    const o = opcoes || {}, e = [];
    if (!ehObj(p)) return ['percurso não é um objeto'];
    const cod = p.codigo;
    if (!/^M\d\d\.U\d\d$/.test(cod || '')) e.push('codigo inválido: ' + cod);
    else if (o.codigos && !o.codigos.includes(cod)) e.push(cod + ': unidade não existe no currículo');
    const pre = (cod || '?') + ': ';
    if (!Number.isInteger(p.versao) || p.versao < 1) e.push(pre + 'versao deveria ser um inteiro ≥ 1');
    if (!['piloto', 'aprovado'].includes(p.estado)) e.push(pre + 'estado deveria ser "piloto" ou "aprovado"');
    if (!texto(p.pergunta)) e.push(pre + 'falta a pergunta central');
    const objs = new Set();
    if (!Array.isArray(p.objetivos) || !p.objetivos.length) e.push(pre + 'faltam objetivos');
    (p.objetivos || []).forEach((x, i) => {
      if (!ehObj(x) || !ID.test(x.id || '')) { e.push(pre + `objetivo ${i + 1} sem id válido`); return; }
      if (objs.has(x.id)) e.push(pre + 'objetivo repetido ' + x.id);
      objs.add(x.id);
      if (!texto(x.texto)) e.push(pre + `objetivo ${x.id} sem texto`);
      if (x.meta !== undefined && !METAS.includes(x.meta)) e.push(pre + `objetivo ${x.id}: meta inválida ${x.meta}`);
    });
    if (!Array.isArray(p.passos) || !p.passos.length) e.push(pre + 'o percurso principal (passos) está vazio');
    const ids = new Set(), classificar = new Set();
    Object.entries(SECOES).forEach(([sec, camada]) => {
      if (p[sec] !== undefined && !Array.isArray(p[sec])) { e.push(pre + sec + ' deveria ser uma lista'); return; }
      (p[sec] || []).forEach((s, i) => {
        const q = pre + `${sec}[${i}] `;
        if (!ehObj(s)) { e.push(q + 'não é um objeto'); return; }
        OBRIGATORIOS.forEach(k => { if (!texto(s[k])) e.push(q + 'falta ' + k); });
        if (s.id !== undefined && !ID.test(s.id)) e.push(q + 'id inválido ' + s.id);
        if (ids.has(s.id)) e.push(pre + 'etapa repetida ' + s.id);
        ids.add(s.id);
        if (!(typeof s.duracao === 'number' && s.duracao > 0)) e.push(q + 'duracao deveria ser minutos (> 0)');
        if (s.camada !== camada) e.push(q + `camada deveria ser "${camada}"`);
        if (!TIPOS_PASSO.includes(s.tipo)) e.push(q + 'tipo inválido ' + s.tipo);
        (s.objetivos || []).forEach(x => { if (!objs.has(x)) e.push(q + 'objetivo inexistente ' + x); });
        const campos = new Set();
        (s.campos || []).forEach((c, k) => {
          if (!ehObj(c) || !ID.test(c.id || '') || !texto(c.rotulo)) e.push(q + `campo ${k + 1} precisa de id e rótulo`);
          else if (campos.has(c.id)) e.push(q + 'campo repetido ' + c.id); else campos.add(c.id);
        });
        if (s.tipo === 'classificar') {
          classificar.add(s.id);
          const ops = (s.opcoes || []).map(x => x[0]);
          if (ops.length < 2) e.push(q + 'classificar precisa de pelo menos 2 opções');
          const its = new Set();
          (s.itens || []).forEach((it, k) => {
            if (!ehObj(it) || !ID.test(it.id || '') || !texto(it.texto)) { e.push(q + `item ${k + 1} precisa de id e texto`); return; }
            if (its.has(it.id)) e.push(q + 'item repetido ' + it.id);
            its.add(it.id);
            if (!ops.includes(it.certo)) e.push(q + `item ${it.id}: resposta fora das opções`);
          });
          if (!its.size) e.push(q + 'classificar sem itens');
        }
        if (s.tipo === 'fontes') (s.materiais || []).forEach((m, k) => {
          const qm = q + `material ${k + 1} `;
          if (!ehObj(m)) { e.push(qm + 'inválido'); return; }
          if (!texto(m.funcao)) e.push(qm + 'falta a função do material');
          if (m.pendente) return; // espaço reservado: será preenchido depois da curadoria
          if (m.ref !== undefined) { if (o.catalogo && !o.catalogo.includes(m.ref)) e.push(qm + 'ref inexistente no catálogo: ' + m.ref); }
          else {
            if (!TIPOS_MATERIAL.includes(m.tipo)) e.push(qm + 'tipo inválido ' + m.tipo);
            if (!texto(m.titulo) || !texto(m.autoria)) e.push(qm + 'faltam título e autoria');
            if (!/^https:\/\//.test(m.link || '')) e.push(qm + 'link precisa começar com https://');
            if (!VS.includes(m.verificacao)) e.push(qm + 'verificacao deveria ser V0–V4');
          }
          if (!ehObj(m.roteiro) || !['antes', 'durante', 'depois'].every(k2 => texto(m.roteiro[k2]))) e.push(qm + 'roteiro precisa de antes, durante e depois');
        });
      });
    });
    todosPassos(p).forEach(s => {
      if (s && s.aparecequando !== undefined) {
        const m = /^erros:([a-z0-9-]+)$/.exec(s.aparecequando);
        if (!m || !classificar.has(m[1])) e.push(pre + `${s.id}: aparecequando deveria ser "erros:<etapa de classificar>"`);
      }
    });
    return e;
  }

  // ---------------------------------------------------------------- materiais
  // Junta o item do percurso com a ficha do catálogo (sem duplicar a obra) e diz o que falta para ficar pronto.
  function materialDe(item, catalogo) {
    const c = item.ref ? (catalogo || []).find(x => x.id === item.ref) || null : null;
    const m = {
      ref: item.ref || '', pendente: !!item.pendente || (!!item.ref && !c), funcao: item.funcao || '', tipos: item.tipos || [],
      tipo: item.tipo || (c && c.tipo) || '', titulo: item.titulo || (c && c.titulo) || '', autoria: item.autoria || (c && c.autor) || '',
      ano: item.ano || (c && c.ano) || '', link: item.link || (c && c.url) || '', paginas: item.paginas || '', minutos: item.minutos || '',
      acesso: item.acesso || (c ? (c.gratis === true ? 'Acesso livre' : c.gratis === false ? 'Pago' : '') : ''),
      verificacao: item.verificacao || (c && (c.verificacaoProposta || c.verificacao)) || '', extensao: item.extensao || '',
      roteiro: item.roteiro || null, aviso: (c && c.aviso) || '', alternativaManual: item.alternativaManual || (c && c.alternativaManual) || '',
      pendencias: (c && c.pendencias) || [], idioma: (c && c.idioma) || ''
    };
    return m;
  }
  function faltasMaterial(m) {
    if (m.pendente) return ['aguardando fonte verificada da curadoria'];
    const f = [];
    if (!m.autoria) f.push('autoria'); if (!m.link) f.push('link'); if (!m.paginas && !m.minutos) f.push('páginas ou minutos');
    if (!m.acesso) f.push('acesso'); if (!VS.includes(m.verificacao)) f.push('verificação V0–V4'); if (!m.extensao) f.push('extensão consultada');
    if (!m.roteiro || !['antes', 'durante', 'depois'].every(k => texto(m.roteiro[k]))) f.push('roteiro antes/durante/depois');
    return f;
  }

  // ---------------------------------------------------------------- registro do estudante (puro)
  const registroVazio = () => ({ passos: {}, respostas: {}, escolhas: {}, ajudas: [], devolutivas: [], transferencia: [], aval: {}, conclusao: null, revisoes: [], passoRev: 0, proxima: '' });
  // Onde fica o registro de um percurso: oficial em S.percurso[código]; piloto em S.percursoPiloto["código@vN"].
  const ondeFica = p => p.estado === 'piloto' ? { grupo: 'percursoPiloto', chave: `${p.codigo}@v${p.versao}` } : { grupo: 'percurso', chave: p.codigo };
  function regDe(S, p) {
    const o = ondeFica(p);
    if (!ehObj(S[o.grupo])) S[o.grupo] = {};
    if (!ehObj(S[o.grupo][o.chave])) S[o.grupo][o.chave] = registroVazio();
    const r = S[o.grupo][o.chave];
    ['passos', 'respostas', 'escolhas', 'aval'].forEach(k => { if (!ehObj(r[k])) r[k] = {}; });
    ['ajudas', 'devolutivas', 'transferencia', 'revisoes'].forEach(k => { if (!Array.isArray(r[k])) r[k] = []; });
    return r;
  }
  function leRegistro(S, p) {
    const o = ondeFica(p), r = ehObj(S[o.grupo]) && ehObj(S[o.grupo][o.chave]) ? S[o.grupo][o.chave] : null;
    return r ? Object.assign(registroVazio(), r) : registroVazio();
  }
  // Registros de piloto guardados para esta unidade, exceto o do próprio percurso (para consulta, nunca somados).
  function registrosPiloto(S, p) {
    const atual = ondeFica(p), l = ehObj(S.percursoPiloto) ? S.percursoPiloto : {};
    return Object.keys(l).filter(k => k.split('@')[0] === p.codigo && !(atual.grupo === 'percursoPiloto' && atual.chave === k)).sort()
      .map(k => { const r = Object.assign(registroVazio(), l[k]); return { chave: k, versao: k.split('@')[1] || '', etapas: Object.keys(r.passos || {}).length,
        respostas: Object.values(r.respostas || {}).filter(x => x && x.original).length, avaliacoes: Object.values(r.aval || {}).reduce((n, h) => n + (Array.isArray(h) ? h.length : 0), 0),
        devolutivas: (r.devolutivas || []).length, transferencias: (r.transferencia || []).length, conclusao: r.conclusao && r.conclusao.data || '' }; });
  }
  const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  // Estado de cada etapa do caminho principal: concluída, disponível (a próxima a fazer) ou pendente (depois dela).
  function estadosEtapas(p, r) {
    const prox = proximoPasso(p, r);
    return (p.passos || []).map(s => ({ id: s.id, estado: feito(r, s.id) ? 'concluida' : prox && prox.id === s.id ? 'disponivel' : 'pendente' }));
  }
  function posicao(p, r) {
    const ps = p.passos || [], prox = proximoPasso(p, r), i = prox ? ps.findIndex(s => s.id === prox.id) : ps.length - 1;
    return { etapa: i + 1, total: ps.length, concluidas: ps.filter(s => feito(r, s.id)).length };
  }
  const feito = (r, id) => !!(r.passos && r.passos[id] && r.passos[id].feito);
  const proximoPasso = (p, r) => (p.passos || []).find(s => !feito(r, s.id)) || null;
  function errosClassificar(p, r, id) {
    const s = todosPassos(p).find(x => x.id === id);
    if (!s || s.tipo !== 'classificar') return 0;
    return (s.itens || []).filter(it => { const e = (r.escolhas || {})[`${id}:${it.id}`]; return e && e.primeira !== it.certo; }).length;
  }
  const recuperacaoAtiva = (p, r, s) => { const m = /^erros:(.+)$/.exec(s.aparecequando || ''); return !!m && errosClassificar(p, r, m[1]) > 0; };
  function intervalosValidos(l) { return Array.isArray(l) && l.length === 4 && l.every((n, i) => Number.isInteger(n) && n >= 1 && n <= 365 && (!i || n > l[i - 1])); }

  // ---------------------------------------------------------------- resumo para avaliação (sem segredos)
  // Usa só o percurso, o status dos materiais e os registros de domínio/revisão desta unidade. Nunca lê outras chaves
  // do aparelho (ponte, chaves, configurações) nem anotações livres da Biblioteca.
  function resumoTexto(p, dados) {
    const d = dados || {}, r = Object.assign(registroVazio(), d.registro || {}), mat = d.mat || {}, cat = d.catalogo || [];
    const fd = iso => { if (!iso) return ''; const s = String(iso); const [y, m, dd] = s.slice(0, 10).split('-'); return `${dd}/${m}/${y}${s.length > 10 ? ' ' + s.slice(11, 16) : ''}`; };
    const L = [];
    L.push('Universidade Pessoal — resumo para avaliação');
    L.push(`Unidade: ${p.codigo}${d.titulo ? ' — ' + d.titulo : ''}`);
    L.push(`Pergunta central: ${p.pergunta}`);
    L.push(`Data do resumo: ${fd(d.hoje || '')}`);
    if (p.estado === 'piloto') L.push(`Percurso: PILOTO v${p.versao} (conteúdo provisório; estes registros são de teste e não contam para o percurso oficial)`);
    L.push('');
    L.push(`Objetivos (meta definida antes da avaliação: ${p.metaDominio || 'D3'}; domínio só com tarefa inédita e evidência):`);
    (p.objetivos || []).forEach(o => {
      const h = (r.aval || {})[o.id] || [], a = h[h.length - 1];
      L.push(`- ${o.id} ${o.texto} — ${a ? `último registro ${a.nivel} em ${fd(a.data)}${a.independente ? ' (tarefa inédita, sem ajuda relevante)' : ''}` : 'NA (não avaliado)'}`);
    });
    L.push('');
    const ps = p.passos || [];
    L.push(`Atividades do percurso principal (${ps.filter(s => feito(r, s.id)).length} de ${ps.length} feitas):`);
    ps.forEach(s => L.push(`- [${feito(r, s.id) ? 'feita ' + fd(r.passos[s.id].feito) : 'não feita'}] ${s.titulo}`));
    const extras = [].concat(p.aprofundamento || [], p.recuperacao || []).filter(s => feito(r, s.id));
    if (extras.length) { L.push('Aprofundamento e recuperação feitos:'); extras.forEach(s => L.push(`- ${s.titulo} (${s.camada})`)); }
    L.push('');
    L.push('Fontes:');
    const fontes = todosPassos(p).filter(s => s.tipo === 'fontes').flatMap(s => s.materiais || []).map(x => materialDe(x, cat));
    const prontas = fontes.filter(m => !m.pendente);
    prontas.forEach(m => L.push(`- ${m.titulo} — ${m.autoria}${m.ano ? ' (' + m.ano + ')' : ''} — status: ${(mat[m.ref] && mat[m.ref].status) || 'Quero ver'}${m.verificacao ? ' — ' + m.verificacao : ''}`));
    const pend = fontes.filter(m => m.pendente).length;
    if (pend) L.push(`- ${pend} material(is) aguardando curadoria (não estudados)`);
    L.push('');
    L.push('Respostas (a original fica preservada; correções vêm depois):');
    todosPassos(p).forEach(s => {
      (s.campos || []).forEach(c => {
        const x = (r.respostas || {})[`${s.id}:${c.id}`];
        if (!x || !x.original) return;
        L.push(`${s.titulo} › ${c.rotulo}`);
        L.push(`  Original (${fd(x.original.em)}): ${x.original.texto}`);
        (x.correcoes || []).forEach(k => L.push(`  Correção (${fd(k.em)}): ${k.texto}`));
      });
      if (s.tipo === 'classificar') {
        const its = s.itens || [], resp = its.filter(it => (r.escolhas || {})[`${s.id}:${it.id}`]);
        if (resp.length) {
          const certas = resp.filter(it => r.escolhas[`${s.id}:${it.id}`].primeira === it.certo).length;
          L.push(`${s.titulo}: ${certas} de ${its.length} certas na primeira escolha${resp.length < its.length ? ` (${its.length - resp.length} sem resposta)` : ''}.`);
          resp.filter(it => r.escolhas[`${s.id}:${it.id}`].primeira !== it.certo).forEach(it => L.push(`  Errei: "${it.texto}"`));
        }
      }
    });
    const duvidas = todosPassos(p).flatMap(s => (s.campos || []).filter(c => /duvida/.test(c.id)).map(c => (r.respostas || {})[`${s.id}:${c.id}`])).filter(x => x && x.original);
    L.push('');
    L.push('Dúvidas:');
    if (duvidas.length) duvidas.forEach(x => L.push(`- ${(x.correcoes && x.correcoes.length ? x.correcoes[x.correcoes.length - 1].texto : x.original.texto)}`)); else L.push('- nenhuma registrada');
    L.push('Ajudas recebidas:');
    if ((r.ajudas || []).length) r.ajudas.forEach(a => L.push(`- ${fd(a.em)} · ${a.origem}${a.passo ? ' · ' + a.passo : ''}: ${a.texto}`)); else L.push('- nenhuma registrada');
    if ((r.transferencia || []).length) { L.push('Transferência:'); r.transferencia.forEach(t => L.push(`- ${fd(t.data)} · ${t.nivel}: ${t.tarefa}${t.evidencia ? ' — ' + t.evidencia : ''}`)); }
    if ((r.devolutivas || []).length) { L.push('Devolutivas anteriores:'); r.devolutivas.forEach(v => L.push(`- ${fd(v.data)}: ${v.texto}`)); }
    L.push('');
    L.push('Peço avaliação com um caso inédito, sem gabarito. Etapas feitas e acertos não são domínio.');
    L.push('Pronto, estudei.');
    return L.join('\n');
  }

  // ---------------------------------------------------------------- interface
  function criar(ctx) {
    const { S, esc } = ctx;
    const LISTA = (g.UP_PERCURSOS || []).filter(p => { const er = validar(p, ctx.opcoesValidacao); if (er.length && g.console) console.error('Percurso inválido; fica fora da trilha', er); return !er.length; })
      .sort((a, b) => a.codigo.localeCompare(b.codigo));
    const porCod = cod => LISTA.find(p => p.codigo === cod) || null;
    const fdh = iso => { if (!iso) return ''; const dt = new Date(iso); return isNaN(dt) ? ctx.fmtDate(String(iso).slice(0, 10)) : dt.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
    const novoId = pre => pre + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const passoDe = (p, id) => todosPassos(p).find(s => s.id === id) || null;
    const ROT_ESTADO = { concluida: ['Concluída', 'es-b4'], disponivel: ['Disponível', 'pc-disp'], pendente: ['Pendente', 'pc-pend-b'] };
    const estadoChip = e => { const x = ROT_ESTADO[e] || ROT_ESTADO.pendente; return `<span class="es-badge ${x[1]}">${x[0]}</span>`; };
    const objetivoTxt = (p, id) => ((p.objetivos || []).find(o => o.id === id) || {}).texto || id;
    if (typeof S.pcUn !== 'string') S.pcUn = '';
    if (typeof S.pcPasso !== 'string') S.pcPasso = '';
    if (S.pcUn && !porCod(S.pcUn) && !ctx.unidadeDoc(S.pcUn)) S.pcUn = '';
    // Unidade ativa (em estudo): guardada em S.trilhaAtiva; começa na unidade inicial e só avança no percurso oficial.
    const ativa = () => { const a = ctx.unidadeAtiva(); return porCod(a) || ctx.unidadeDoc(a) ? a : (LISTA[0] ? LISTA[0].codigo : ''); };
    const unAtual = () => (S.pcUn && (porCod(S.pcUn) || ctx.unidadeDoc(S.pcUn))) ? S.pcUn : ativa();

    function continuar() {
      const cod = ativa(), p = porCod(cod);
      if (!p) return { cod, passo: '' };
      const r = leRegistro(S, p), prox = proximoPasso(p, r);
      return { cod, passo: prox ? prox.id : '' };
    }

    // ---- campos com original + correções
    function viewCampo(p, s, c) {
      const k = `${s.id}:${c.id}`, x = leRegistro(S, p).respostas[k], idc = `pc-c-${s.id}-${c.id}`;
      if (!x || !x.original) return `<div class="pc-campo"><label class="es-label" for="${esc(idc)}">${esc(c.rotulo)}</label>
        <textarea class="es-input" rows="3" id="${esc(idc)}"></textarea>
        <button class="es-btn es-primary es-sm" data-es="pc-guardar" data-v="${esc(k)}">Guardar resposta</button></div>`;
      const cs = Array.isArray(x.correcoes) ? x.correcoes : [], ult = cs[cs.length - 1];
      return `<div class="pc-campo"><b class="pc-rot">${esc(c.rotulo)}</b>
        <div class="pc-orig"><small>Resposta original · ${esc(fdh(x.original.em))}</small><span>${esc(x.original.texto)}</span></div>
        ${cs.length ? `<details class="es-details"><summary>Correções (${cs.length})</summary><ul class="es-links">${cs.map(k2 => `<li><span>${esc(fdh(k2.em))} — ${esc(k2.texto)}</span></li>`).join('')}</ul></details>` : ''}
        <details class="es-details"><summary>Corrigir ou completar</summary><p class="es-muted">A resposta original continua guardada.</p>
          <textarea class="es-input" rows="3" id="${esc(idc)}">${esc(ult ? ult.texto : x.original.texto)}</textarea>
          <button class="es-btn es-ghost es-sm" data-es="pc-corrigir" data-v="${esc(k)}">Guardar correção</button></details></div>`;
    }
    function viewAjudas(p, s) {
      const l = leRegistro(S, p).ajudas.filter(a => a.passo === s.id);
      return `<details class="es-details pc-ajuda"><summary>Recebi ajuda${l.length ? ` (${l.length})` : ''}</summary>
        <p class="es-muted">Registre ajudas à parte (IA, pessoa, livro). Elas não apagam nem mudam a resposta original.</p>
        ${l.length ? `<ul class="es-links">${l.map(a => `<li><span>${esc(fdh(a.em))} · ${esc(a.origem)} — ${esc(a.texto)}</span></li>`).join('')}</ul>` : ''}
        <select class="es-input" id="pc-aj-o-${esc(s.id)}" aria-label="Origem da ajuda">${ORIGENS_AJUDA.map(x => `<option>${esc(x)}</option>`).join('')}</select>
        <textarea class="es-input" rows="2" id="pc-aj-t-${esc(s.id)}" placeholder="Que ajuda foi e o que ela mudou" aria-label="Ajuda recebida"></textarea>
        <button class="es-btn es-ghost es-sm" data-es="pc-ajuda" data-v="${esc(s.id)}">Registrar ajuda</button></details>`;
    }
    function viewFicha(p, s) {
      const linha = (n, v) => `<div><dt>${n}</dt><dd>${esc(v)}</dd></div>`;
      return `<dl class="pc-ficha">${linha('Objetivo', s.objetivo)}${linha('Duração', s.duracao + ' min')}${linha('Recurso', s.recurso)}${linha('Ferramenta', s.ferramenta)}${linha('Evidência', s.evidencia)}
        ${(s.objetivos || []).length ? linha('Objetivos da unidade', s.objetivos.map(o => objetivoTxt(p, o)).join(' · ')) : ''}</dl>`;
    }
    function viewClassificar(p, s) {
      const r = leRegistro(S, p);
      return `<div class="pc-class">${(s.itens || []).map(it => {
        const e = r.escolhas[`${s.id}:${it.id}`];
        return `<div class="pc-item"><p class="es-text">${esc(it.texto)}</p><div class="es-row">${(s.opcoes || []).map(([v, l]) => {
          const cls = !e ? '' : v === it.certo ? ' pc-certa' : v === e.primeira ? ' pc-errada' : '';
          return `<button class="es-btn es-ghost es-sm${cls}" data-es="pc-escolher" data-v="${esc(s.id + ':' + it.id)}" data-o="${esc(v)}" ${e ? 'disabled' : ''}>${esc(l)}</button>`; }).join('')}</div>
          ${e ? `<p class="es-muted">${e.primeira === it.certo ? 'Certo.' : 'Não foi dessa vez.'} ${esc(it.exp || '')}</p>` : ''}</div>`;
      }).join('')}</div>`;
    }
    function viewMaterial(m, i) {
      const f = faltasMaterial(m), st = (S.mat[m.ref] && S.mat[m.ref].status) || 'Quero ver';
      if (m.pendente) return `<div class="pc-mat pc-pend"><span class="es-badge">Pendente</span><b>${esc(m.funcao)}</b>
        <small>Aguardando fonte verificada da pesquisa (formatos aceitos: ${esc((m.tipos.length ? m.tipos : TIPOS_MATERIAL).join(', '))}). Não pode ser marcado como concluído.</small></div>`;
      return `<div class="pc-mat"><div class="es-row es-between"><span class="es-tag">${esc(m.tipo || 'Material')}</span><span class="es-badge">${esc(st)}</span></div>
        <b>${esc(m.titulo)}</b><small>${esc(m.autoria)}${m.ano ? ' · ' + esc(m.ano) : ''}${m.idioma ? ' · ' + esc(m.idioma) : ''}</small>
        <p class="es-text">${esc(m.funcao)}</p>
        <dl class="pc-ficha">${m.paginas ? `<div><dt>Páginas</dt><dd>${esc(m.paginas)}</dd></div>` : ''}${m.minutos ? `<div><dt>Minutos</dt><dd>${esc(m.minutos)}</dd></div>` : ''}
          <div><dt>Acesso</dt><dd>${esc(m.acesso || '—')}</dd></div><div><dt>Verificação</dt><dd>${esc(m.verificacao || '—')} ${esc(ctx.VERIF[m.verificacao] || '')}</dd></div>
          <div><dt>Extensão consultada</dt><dd>${esc(m.extensao || '—')}</dd></div></dl>
        ${m.aviso ? `<p class="es-text pc-aviso">${esc(m.aviso)}</p>` : ''}
        ${m.pendencias.length ? `<p class="es-muted">Pendente: ${esc(m.pendencias.join(' '))}</p>` : ''}
        ${m.roteiro ? `<ol class="es-ol pc-roteiro"><li><b>Antes:</b> ${esc(m.roteiro.antes)}</li><li><b>Durante:</b> ${esc(m.roteiro.durante)}</li><li><b>Depois:</b> ${esc(m.roteiro.depois)}</li></ol>` : ''}
        ${m.alternativaManual ? `<details class="es-details"><summary>Alternativa sem internet</summary><p class="es-text">${esc(m.alternativaManual)}</p></details>` : ''}
        <div class="es-row">${m.link ? `<a class="es-btn es-primary es-sm" href="${esc(m.link)}" target="_blank" rel="noopener">Abrir</a>` : ''}
          ${f.length ? `<small class="es-muted">Falta: ${esc(f.join(', '))}</small>` : `<button class="es-btn es-ghost es-sm" data-es="pc-mat" data-id="${esc(m.ref)}" data-v="Em andamento">Estudando</button><button class="es-btn es-ghost es-sm" data-es="pc-mat" data-id="${esc(m.ref)}" data-v="Concluído">Concluído</button>`}</div></div>`;
    }
    function viewAvaliacao(p) {
      const cod = p.codigo, r = leRegistro(S, p), doc = ctx.unidadeDoc(cod), txt = resumo(p);
      const prox = ctx.proximaUnidade(cod);
      return `<div class="pc-bloco"><button class="es-btn es-primary es-full" data-es="pc-copiar">Copiar resumo para avaliação</button>
        <p class="es-muted">Depois, volte ao ChatGPT e escreva <b>Pronto, estudei</b>. O resumo não leva chaves, senhas nem configurações.</p>
        <details class="es-details"><summary>Ver o texto do resumo</summary><textarea class="es-input pc-resumo" rows="10" readonly aria-label="Resumo para avaliação">${esc(txt)}</textarea></details></div>
        <div class="pc-bloco"><h3 class="es-h3">Devolutiva da avaliação</h3>
        ${r.devolutivas.length ? `<ul class="es-links">${r.devolutivas.map(v => `<li><span>${esc(ctx.fmtDate(v.data))} — ${esc(v.texto)}</span></li>`).join('')}</ul>` : '<p class="es-muted">Nenhuma devolutiva registrada ainda.</p>'}
        <input class="es-input" type="date" id="pc-dv-d" value="${ctx.today()}" aria-label="Data da devolutiva">
        <textarea class="es-input" rows="3" id="pc-dv-t" placeholder="Resultado por objetivo, o que retomar e próxima revisão" aria-label="Devolutiva"></textarea>
        <button class="es-btn es-ghost es-full" data-es="pc-devolutiva">Registrar devolutiva</button>
        ${prox && p.estado === 'piloto' ? `<p class="es-muted">Piloto: a unidade ativa não avança com registros de teste. Ela avança no percurso oficial, depois da devolutiva.</p>` : ''}
        ${prox && p.estado !== 'piloto' ? `<p class="es-muted">${r.devolutivas.length ? 'Devolutiva registrada.' : 'Registre a devolutiva antes de seguir (recomendado).'}</p>
          <button class="es-btn ${r.devolutivas.length ? 'es-primary' : 'es-ghost'} es-full" data-es="pc-seguir" data-v="${esc(prox)}">Seguir para ${esc(prox)}</button>` : ''}</div>
        <p class="es-muted">${esc(doc ? doc.titulo : '')}: domínio, retenção e transferência ficam em Acompanhamento, na trilha.</p>`;
    }
    function viewPasso(p, s) {
      const cod = p.codigo, r = leRegistro(S, p), todos = p.passos || [], i = todos.findIndex(x => x.id === s.id);
      const corpo = s.tipo === 'classificar' ? viewClassificar(p, s)
        : s.tipo === 'avaliacao' ? viewAvaliacao(p)
        : (s.tipo === 'fontes' ? (s.campos || []).slice(0, 1).map(c => viewCampo(p, s, c)).join('') + `<div class="pc-mats">${(s.materiais || []).map(x => viewMaterial(materialDe(x, ctx.catalogo()))).join('')}</div>` + (s.campos || []).slice(1).map(c => viewCampo(p, s, c)).join('')
          : (s.campos || []).map(c => viewCampo(p, s, c)).join(''));
      const lab = s.tipo === 'laboratorio';
      const respondeuTudo = (s.campos || []).every(c => (r.respostas[`${s.id}:${c.id}`] || {}).original);
      const nConc = todos.filter(x => feito(r, x.id)).length, est = s.camada === 'principal' ? (estadosEtapas(p, r).find(x => x.id === s.id) || {}).estado : (feito(r, s.id) ? 'concluida' : 'disponivel');
      const posTxt = s.camada === 'principal' ? `Etapa ${i + 1} de ${todos.length}` : s.camada === 'aprofundamento' ? 'Aprofundamento (opcional)' : 'Recuperação';
      return `<div class="tl-barra"><button class="tl-x" data-es="pc-voltar" aria-label="Voltar à trilha">←</button>
          <div class="tl-prog" role="progressbar" aria-label="Etapas concluídas" aria-valuemin="0" aria-valuemax="${todos.length}" aria-valuenow="${nConc}"><i style="width:${todos.length ? Math.round(nConc / todos.length * 100) : 0}%"></i></div>
          <small class="pc-conc">${nConc} de ${todos.length} concluídas</small></div>
        <div class="es-card pc-passo"><div class="es-row es-between"><span class="es-tag pc-pos">${esc(posTxt)}</span>${estadoChip(est)}</div>
          <small class="es-muted">${esc(cod)}${p.estado === 'piloto' ? ' · piloto' : ''} · ${esc(s.id)}</small>
          <h2 class="es-h3">${esc(s.titulo)}</h2>
          ${s.provisorio ? '<p class="es-muted pc-aviso">Texto provisório do piloto: será substituído depois da curadoria.</p>' : ''}
          <p class="es-text pc-instr">${esc(s.instrucao)}</p>
          ${lab && s.semIA ? `<p class="es-text pc-semia">${esc(s.semIA)}</p>` : ''}
          ${(s.pontos || []).length ? `<ol class="es-ol">${s.pontos.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
          ${s.tipo !== 'avaliacao' && ctx.temQ() ? '<button class="es-btn es-ghost es-sm" data-es="pc-q">Perguntar sobre esta etapa</button>' : ''}
          <details class="es-details"><summary>Objetivo, tempo, recurso e evidência</summary>${viewFicha(p, s)}</details></div>
        <div class="es-card">${corpo}
          ${lab && s.modelo ? (respondeuTudo ? `<details class="es-details"><summary>Conferir com uma resposta-modelo</summary><p class="es-text">${esc(s.modelo)}</p><p class="es-muted">Compare e registre a revisão em "Corrigir ou completar". A original fica guardada.</p></details>` : '<p class="es-muted">A resposta-modelo aparece depois que você guardar todas as partes.</p>') : ''}
          ${s.debate ? `<div class="pc-bloco"><b>Debate opcional com o QUANTUM</b><p class="es-muted">Peça ao QUANTUM uma objeção à sua síntese e registre o que mudou em "Recebi ajuda". Sem IA, use o campo de objeção acima.</p>${ctx.temQ() ? '<button class="es-btn es-ghost es-sm" data-es="pc-q">Abrir o QUANTUM</button>' : '<p class="es-muted">O QUANTUM não está disponível neste aparelho agora.</p>'}</div>` : ''}
          ${s.tipo !== 'avaliacao' ? viewAjudas(p, s) : ''}</div>
        <div class="es-row pc-acoes">${feito(r, s.id) ? `<button class="es-btn es-ghost" data-es="pc-desfeito" data-v="${esc(s.id)}">Desmarcar</button>` : `<button class="es-btn es-primary" data-es="pc-feito" data-v="${esc(s.id)}">Marcar etapa como feita</button>`}
          <button class="es-btn es-ghost" data-es="pc-voltar">Voltar à trilha</button></div>`;
    }
    function viewAcompanhamento(p) {
      const cod = p.codigo, r = leRegistro(S, p), un = r, piloto = p.estado === 'piloto', antigos = registrosPiloto(S, p);
      const iv = intervalosValidos(r.intervalos) ? r.intervalos : INTERVALOS_PADRAO, ps = p.passos || [], nf = ps.filter(s => feito(r, s.id)).length;
      const objs = (p.objetivos || []).map(o => {
        const h = (r.aval || {})[o.id] || [], a = h[h.length - 1], meta = o.meta || p.metaDominio || 'D3';
        return `<div class="es-vt"><div class="es-row es-between"><b>${esc(o.texto)}</b><span class="es-badge ${a ? (a.erroCritico ? 'es-b1' : ctx.nivelRank(a.nivel) >= ctx.nivelRank(meta) ? 'es-b4' : 'es-b3') : ''}">${a ? esc(a.nivel) : 'NA'}</span></div>
          <small>Meta ${esc(meta)}${a ? ` · ${esc(ctx.fmtDate(a.data))} · ${esc(a.modalidade)}${a.independente ? ' · tarefa inédita, sem ajuda' : ''}` : ' · sem avaliação registrada'}</small>
          ${h.length ? `<details class="es-details"><summary>Histórico (${h.length})</summary><ul class="es-links">${h.map(x => `<li><span>${esc(ctx.fmtDate(x.data))} · <b>${esc(x.nivel)}</b> · ${esc(x.modalidade)}${x.evidencia ? ' — ' + esc(x.evidencia) : ''}</span></li>`).join('')}</ul></details>` : ''}
          <details class="es-details"><summary>Registrar avaliação</summary>
            <select class="es-input" id="pc-av-n-${esc(o.id)}" aria-label="Nível">${ctx.NIVEIS.map(([c, n]) => `<option value="${c}">${c} — ${n}</option>`).join('')}</select>
            <select class="es-input" id="pc-av-m-${esc(o.id)}" aria-label="Modalidade">${['Diagnóstica', 'Formativa', 'Domínio'].map(x => `<option>${x}</option>`).join('')}</select>
            <input class="es-input" type="date" id="pc-av-d-${esc(o.id)}" value="${ctx.today()}" aria-label="Data real">
            <textarea class="es-input" rows="2" id="pc-av-e-${esc(o.id)}" placeholder="Evidência: tarefa, resposta, correção e ajuda" aria-label="Evidência"></textarea>
            <label class="es-check"><input type="checkbox" id="pc-av-i-${esc(o.id)}"> Tarefa inédita, feita sem ajuda relevante</label>
            <label class="es-check"><input type="checkbox" id="pc-av-c-${esc(o.id)}"> Houve erro crítico</label>
            <button class="es-btn es-primary es-full" data-es="pc-avaliar" data-v="${esc(o.id)}">Registrar</button></details></div>`;
      }).join('');
      const rev = un.conclusao ? `<p class="es-text">Conclusão registrada em <b>${esc(ctx.fmtDate(un.conclusao.data))}</b>.${un.proxima ? ` Próxima revisão: <b>${esc(ctx.fmtDate(un.proxima))}</b>.` : ' Ciclo de revisões cumprido.'}</p>
          ${(un.revisoes || []).length ? `<ul class="es-links">${un.revisoes.map(v => `<li><span>${esc(ctx.fmtDate(v.data))} · ${v.resultado === 'retida' ? 'retida' : 'não retida'}${v.nota ? ' — ' + esc(v.nota) : ''}</span></li>`).join('')}</ul>` : ''}
          ${un.proxima ? `<input class="es-input" type="date" id="pc-rv-d" value="${ctx.today()}" aria-label="Data real da revisão"><input class="es-input" id="pc-rv-n" placeholder="Observação (opcional)" aria-label="Observação">
            <div class="es-grade es-grade2"><button class="es-btn es-bad" data-es="pc-revisao" data-v="falha">Não retive</button><button class="es-btn es-good" data-es="pc-revisao" data-v="retida">Retive</button></div>` : ''}`
        : `<p class="es-muted">Sem conclusão registrada. As revisões começam a partir da data da conclusão.</p>`;
      const blocoPiloto = antigos.length ? `<details class="es-details pc-piloto-antigo"><summary>Registros de piloto guardados (${antigos.length})</summary>
          <p class="es-muted">Ficam separados${piloto ? ' desta versão do piloto' : ' do percurso oficial'}: não contam para conclusão, domínio, revisões nem transferência. Nada foi apagado.</p>
          <ul class="es-links">${antigos.map(x => `<li><span><b>Piloto ${esc(x.versao)}</b> · ${x.etapas} etapa(s) feita(s) · ${x.respostas} resposta(s) · ${x.avaliacoes} avaliação(ões) · ${x.devolutivas} devolutiva(s) · ${x.transferencias} transferência(s)${x.conclusao ? ' · conclusão ' + esc(ctx.fmtDate(x.conclusao)) : ''}</span></li>`).join('')}</ul></details>` : '';
      return `<div class="es-card pc-acomp"><h2 class="es-h2">Acompanhamento · ${esc(cod)}${piloto ? ' <span class="es-badge">Piloto</span>' : ''}</h2>
        <p class="es-muted">Conclusão, domínio, retenção e transferência são registros separados. Etapas feitas não são domínio.</p>
        ${piloto ? `<p class="es-text pc-aviso">Piloto v${esc(String(p.versao))}: estes registros são de teste e ficam separados. Quando o conteúdo aprovado entrar, o percurso oficial começa do zero e este piloto continua guardado.</p>` : ''}
        ${blocoPiloto}
        <details class="es-details"><summary>Conclusão · ${nf} de ${ps.length} etapas</summary>
          <p class="es-muted">Concluir a unidade é um registro administrativo. Ele agenda as revisões; não declara domínio.</p>
          ${un.conclusao ? '' : `<input class="es-input" type="date" id="pc-cc-d" value="${ctx.today()}" aria-label="Data da conclusão"><button class="es-btn es-ghost es-full" data-es="pc-concluir">Registrar conclusão da unidade</button>`}</details>
        <details class="es-details"><summary>Domínio por objetivo (NA, D0–D5)</summary><p class="es-muted">Meta ${esc(p.metaDominio || 'D3')} em cada objetivo, em tarefa inédita feita sem ajuda relevante.</p>${objs}</details>
        <details class="es-details"><summary>Retenção (revisões em ${iv.join(', ')} dias)</summary>${rev}
          <p class="es-muted">Ajuste os intervalos (em dias) conforme a dificuldade e a retenção observada.</p>
          <div class="pc-iv">${iv.map((n, k) => `<input class="es-input" type="number" min="1" max="365" id="pc-iv-${k}" value="${n}" aria-label="Revisão ${k + 1} (dias)">`).join('')}</div>
          <button class="es-btn es-ghost es-sm" data-es="pc-intervalos">Salvar intervalos</button></details>
        <details class="es-details"><summary>Transferência (T0–T4)${r.transferencia.length ? ` · ${r.transferencia.length}` : ''}</summary>
          ${r.transferencia.length ? `<ul class="es-links">${r.transferencia.map(t => `<li><span>${esc(ctx.fmtDate(t.data))} · <b>${esc(t.nivel)}</b> · ${esc(t.tarefa)}${t.evidencia ? ' — ' + esc(t.evidencia) : ''}</span></li>`).join('')}</ul>` : ''}
          <input class="es-input" id="pc-tr-t" placeholder="Tarefa ou situação nova" aria-label="Tarefa">
          <select class="es-input" id="pc-tr-n" aria-label="Nível de transferência">${NIVEIS_T.map(([c, n]) => `<option value="${c}">${c} — ${n}</option>`).join('')}</select>
          <input class="es-input" type="date" id="pc-tr-d" value="${ctx.today()}" aria-label="Data">
          <textarea class="es-input" rows="2" id="pc-tr-e" placeholder="Evidência" aria-label="Evidência da transferência"></textarea>
          <button class="es-btn es-ghost es-sm" data-es="pc-transfer">Registrar transferência</button></details></div>`;
    }
    function viewLaboratorio() {
      const labs = LISTA.flatMap(p => todosPassos(p).filter(s => s.tipo === 'laboratorio').map(s => ({ p, s })));
      const atividades = ctx.catalogo().filter(m => m.tipo === 'Atividade' && m.estado !== 'arquivado');
      const atuais = [ativa()];
      const doModulo = atividades.filter(m => (m.destinos || []).some(d => atuais.includes(d[0])));
      return `<div class="es-card pc-lab"><h2 class="es-h2">Laboratório · M01</h2>
        <p class="es-muted">Experimentos por unidade. Cada um diz se reaproveita, adapta, integra ou cria a ferramenta, e tem alternativa manual sem IA.</p>
        <div class="es-mini">${labs.map(({ p, s }) => { const r = leRegistro(S, p); return `<button class="es-urow" data-es="pc-abrir" data-v="${esc(p.codigo)}" data-p="${esc(s.id)}"><div><b>${esc(p.codigo)} · ${esc(s.titulo)}</b><small>${s.duracao} min · ${esc({ criar: 'ferramenta criada', reusar: 'reaproveitada', adaptar: 'adaptada', integrar: 'integrada' }[s.origem] || 'ferramenta')} · sem IA</small></div><span class="es-badge ${feito(r, s.id) ? 'es-b4' : ''}">${feito(r, s.id) ? 'Feito' : 'A fazer'}</span></button>`; }).join('') || '<p class="es-muted">Nenhum experimento cadastrado.</p>'}
        ${doModulo.map(m => `<button class="es-urow" data-es="exsub" data-v="atividades"><div><b>${esc((m.destinos[0] || [''])[0])} · ${esc(m.titulo)}</b><small>Atividade reaproveitada da Biblioteca${m.alternativaManual ? ' · tem alternativa em papel' : ''}</small></div><span class="es-badge">${esc((S.mat[m.id] && S.mat[m.id].status) || 'Quero ver')}</span></button>`).join('')}</div></div>`;
    }
    function viewTrilha() {
      const mod = ctx.modulo(), cod0 = unAtual(), c = continuar();
      const banners = mod.unidades.map(u => {
        const p = porCod(u.codigo);
        if (!p) return '';
        const r = leRegistro(S, p), ps = p.passos || [], prox = proximoPasso(p, r);
        const ests = estadosEtapas(p, r);
        const nos = ps.map((s, i) => {
          const f = feito(r, s.id), atual = prox && prox.id === s.id, est = ests[i].estado;
          const off = ['0', '28px', '40px', '28px', '0', '-28px', '-40px', '-28px'][i % 8];
          return `<div class="tl-no-w${atual ? ' tem-comecar' : ''}" style="transform:translateX(${off})">${atual ? '<span class="tl-comecar">Continuar</span>' : ''}
            <button class="tl-no pc-no ${f ? 'feita' : ''} ${atual ? 'atual' : ''} pc-${est}" data-es="pc-abrir" data-v="${esc(u.codigo)}" data-p="${esc(s.id)}" aria-label="Etapa ${i + 1} de ${ps.length}: ${esc(s.titulo)}, ${ROT_ESTADO[est][0].toLowerCase()}">${f ? '✓' : esc(s.icone || String(i + 1))}</button>
            <small>${i + 1}. ${esc(s.titulo.split(':')[0])} · ${s.duracao} min</small><span class="pc-est pc-est-${est}">${ROT_ESTADO[est][0]}</span></div>`;
        }).join('');
        const recs = (p.recuperacao || []).filter(s => recuperacaoAtiva(p, r, s));
        const extra = (lista, titulo, cls) => lista.length ? `<div class="pc-camada ${cls}"><b>${titulo}</b>${lista.map(s => `<button class="es-urow" data-es="pc-abrir" data-v="${esc(u.codigo)}" data-p="${esc(s.id)}"><div><b>${esc(s.titulo)}</b><small>${s.duracao} min · ${esc(s.objetivo)}</small></div><span class="es-badge ${feito(r, s.id) ? 'es-b4' : ''}">${feito(r, s.id) ? 'Feito' : s.camada === 'recuperacao' ? 'Recomendado' : 'Opcional'}</span></button>`).join('')}</div>` : '';
        return `<div class="tl-unid"><div class="tl-banner pc-banner"><small>${esc(u.codigo)}${p.estado === 'piloto' ? ' · PILOTO' : ''}${u.codigo === ativa() ? ' · EM ESTUDO' : ' · DISPONÍVEL'}</small><b>${esc(u.titulo)}</b><span>${ps.filter(s => feito(r, s.id)).length} de ${ps.length} concluídas · ${ps.reduce((n, s) => n + s.duracao, 0)} min · ${esc(p.pergunta)}</span></div>
          ${p.aviso ? `<p class="es-muted pc-aviso">${esc(p.aviso)}</p>` : ''}
          ${extra(recs, 'Recuperação recomendada', 'pc-rec')}
          <div class="tl-nos">${nos}</div>
          ${extra(p.aprofundamento || [], 'Aprofundamento opcional', 'pc-ap')}
          ${(p.recuperacao || []).length && !recs.length ? `<details class="es-details"><summary>Recuperação (aparece se você errar)</summary>${extra(p.recuperacao, '', 'pc-rec')}</details>` : ''}</div>
          ${viewAcompanhamento(p)}`;
      }).join('');
      const semPercurso = mod.unidades.filter(u => !porCod(u.codigo));
      const docAtual = ctx.unidadeDoc(c.cod);
      return `<section class="es-card pc-topo"><span class="up-label">Trilha da Universidade · ${esc(mod.codigo)}</span>
          <h2 class="es-h2">${esc(docAtual ? `${c.cod} · ${docAtual.titulo}` : 'Trilha')}</h2>
          ${porCod(c.cod) ? (() => { const pp = porCod(c.cod), po = posicao(pp, leRegistro(S, pp));
            return `<p class="pc-posicao"><b>Etapa ${po.etapa} de ${po.total}</b> · ${po.concluidas} concluída${po.concluidas === 1 ? '' : 's'}</p>
            <p class="es-muted pc-legenda"><span class="pc-est pc-est-concluida">Concluída</span> <span class="pc-est pc-est-disponivel">Disponível</span> <span class="pc-est pc-est-pendente">Pendente</span></p>
            <button class="es-btn es-primary es-full pc-continuar" data-es="pc-continuar">${c.passo ? 'Continuar' : 'Ver acompanhamento'}</button>
            <p class="es-muted">${c.passo ? 'Próxima etapa: ' + esc(passoDe(pp, c.passo).titulo) : 'Todas as etapas do percurso principal estão concluídas.'}</p>`; })()
            : `<p class="es-muted">O percurso de ${esc(cod0)} ainda está em preparação. O conteúdo entra quando a curadoria for concluída.</p>`}</section>
        <div class="tl-caminho">${banners || '<p class="es-muted">Nenhum percurso cadastrado.</p>'}</div>
        ${semPercurso.length ? `<details class="es-card es-details"><summary>Próximas unidades (${semPercurso.length})</summary><div class="es-mini">${semPercurso.map(u => `<div class="es-mrow"><div><b>${esc(u.codigo)} ${esc(u.titulo)}</b><small>Percurso em preparação</small></div></div>`).join('')}</div></details>` : ''}
        ${viewLaboratorio()}`;
    }
    function resumo(p) {
      return resumoTexto(p, { registro: leRegistro(S, p), mat: S.mat || {}, catalogo: ctx.catalogo(),
        titulo: (ctx.unidadeDoc(p.codigo) || {}).titulo || '', hoje: ctx.today() });
    }
    function view() {
      const p = porCod(S.pcUn), s = p && S.pcPasso ? passoDe(p, S.pcPasso) : null;
      return s ? viewPasso(p, s) : viewTrilha();
    }

    // ---- ações (devolve true quando tratou o clique)
    function clique(el) {
      const a = el.dataset.es, v = el.dataset.v;
      const val = id => { const x = g.document.getElementById(id); return x ? x.value : ''; };
      const p = porCod(S.pcUn);
      const ir = (cod, passo) => { S.pcUn = cod; S.pcPasso = passo || ''; ctx.save(); ctx.render(); g.scrollTo && g.scrollTo(0, 0); };
      if (a === 'pc-continuar') { const c = continuar(); S.tab = 'percurso'; ir(c.cod, c.passo); return true; }
      if (a === 'pc-abrir') { S.tab = 'percurso'; ir(v, el.dataset.p || ''); return true; }
      if (a === 'pc-voltar') { ir(S.pcUn, ''); return true; }
      if (a === 'pc-seguir') {
        // Só o percurso oficial, com devolutiva registrada, avança a unidade ativa. O piloto nunca avança.
        const pa = porCod(S.pcUn);
        if (pa && pa.estado !== 'piloto' && leRegistro(S, pa).devolutivas.length && ctx.proximaUnidade(pa.codigo) === v && ativa() === pa.codigo) ctx.definirAtiva(v);
        ir(v, ''); ctx.toast(`Trilha de ${v}.`); return true;
      }
      if (a === 'pc-q') { ctx.abrirQ(); return true; }
      if (!p) return a.startsWith('pc-');
      const cod = p.codigo;
      if (a === 'pc-guardar' || a === 'pc-corrigir') {
        const [sid, cid] = v.split(':'), t = val(`pc-c-${sid}-${cid}`).trim();
        if (!t) { ctx.toast('Escreva a resposta antes de guardar.'); return true; }
        const r = regDe(S, p), x = r.respostas[v] || (r.respostas[v] = {});
        if (a === 'pc-guardar' && !x.original) x.original = { texto: t, em: new Date().toISOString() };
        else { x.correcoes = Array.isArray(x.correcoes) ? x.correcoes : []; const ult = x.correcoes[x.correcoes.length - 1]; if ((ult ? ult.texto : x.original.texto) === t) { ctx.toast('Nada mudou.'); return true; } x.correcoes.push({ texto: t, em: new Date().toISOString() }); }
        ctx.save(); ctx.render(); ctx.toastSalvo(a === 'pc-guardar' ? 'Resposta original guardada.' : 'Correção guardada. A original continua lá.'); return true;
      }
      if (a === 'pc-escolher') {
        const r = regDe(S, p); if (r.escolhas[v]) return true;
        r.escolhas[v] = { primeira: el.dataset.o, em: new Date().toISOString() }; ctx.save(); ctx.render(); return true;
      }
      if (a === 'pc-ajuda') {
        const t = val('pc-aj-t-' + v).trim(); if (!t) { ctx.toast('Descreva a ajuda.'); return true; }
        regDe(S, p).ajudas.push({ id: novoId('aj'), passo: v, origem: val('pc-aj-o-' + v) || 'Outra', texto: t, em: new Date().toISOString() });
        ctx.save(); ctx.render(); ctx.toastSalvo('Ajuda registrada à parte.'); return true;
      }
      if (a === 'pc-mat') {
        const id = el.dataset.id, s0 = todosPassos(p).find(s => (s.materiais || []).some(m => m.ref === id));
        const m = s0 ? materialDe(s0.materiais.find(x => x.ref === id), ctx.catalogo()) : null;
        if (!m || faltasMaterial(m).length) { ctx.toast('Material pendente: não pode ser concluído.'); return true; }
        S.mat[id] = Object.assign({}, S.mat[id], { status: v }); ctx.save(); ctx.render(); ctx.toastSalvo('Status do material: ' + v + '.'); return true;
      }
      if (a === 'pc-feito') {
        const s = passoDe(p, v), r = regDe(S, p);
        if (!s) return true;
        if (s.tipo === 'classificar' && (s.itens || []).some(it => !r.escolhas[`${s.id}:${it.id}`])) { ctx.toast('Responda todas as frases antes.'); return true; }
        const exig = s.tipo === 'laboratorio' ? (s.campos || []) : s.tipo === 'fontes' ? (s.campos || []).slice(0, 1) : (s.campos || []).slice(0, 1);
        if (exig.some(c => !(r.respostas[`${s.id}:${c.id}`] || {}).original)) { ctx.toast(s.tipo === 'laboratorio' ? 'Guarde todas as partes do experimento antes.' : 'Guarde sua resposta antes de marcar como feita.'); return true; }
        if (s.tipo === 'avaliacao' && !r.devolutivas.length) { ctx.toast('Registre a devolutiva antes de marcar esta etapa.'); return true; }
        r.passos[s.id] = { feito: ctx.today() };
        const prox = s.camada === 'principal' ? proximoPasso(p, r) : null;
        if (s.tipo === 'classificar' && errosClassificar(p, r, s.id)) { S.pcPasso = ''; ctx.toast('Feita. Há uma recuperação recomendada na trilha.'); }
        else S.pcPasso = prox ? prox.id : '';
        ctx.save(); ctx.render(); g.scrollTo && g.scrollTo(0, 0);
        if (!(s.tipo === 'classificar' && errosClassificar(p, r, s.id))) ctx.toastSalvo(prox ? 'Etapa feita. Próxima etapa aberta.' : 'Etapa feita.');
        return true;
      }
      if (a === 'pc-desfeito') { const r = regDe(S, p); delete r.passos[v]; ctx.save(); ctx.render(); return true; }
      if (a === 'pc-copiar') {
        const t = resumo(p), fim = ok => ctx.toast(ok ? 'Resumo copiado. Volte ao ChatGPT e escreva "Pronto, estudei".' : 'Não deu para copiar sozinho: abra "Ver o texto do resumo" e copie de lá.');
        const area = g.document.querySelector('.pc-resumo');
        if (g.navigator && g.navigator.clipboard && g.navigator.clipboard.writeText) g.navigator.clipboard.writeText(t).then(() => fim(true), () => { if (area) { area.closest('details').open = true; area.select(); } fim(false); });
        else { if (area) { area.closest('details').open = true; area.select(); } fim(false); }
        return true;
      }
      if (a === 'pc-devolutiva') {
        const d = val('pc-dv-d'), t = val('pc-dv-t').trim();
        if (!ctx.validIso(d) || d > ctx.today()) { ctx.toast('Informe a data real da devolutiva (não futura).'); return true; }
        if (!t) { ctx.toast('Escreva a devolutiva.'); return true; }
        const r = regDe(S, p); r.devolutivas.push({ id: novoId('dv'), data: d, texto: t, em: new Date().toISOString() });
        const sAval = (p.passos || []).find(s => s.tipo === 'avaliacao'); if (sAval && !feito(r, sAval.id)) r.passos[sAval.id] = { feito: ctx.today() };
        ctx.save(); ctx.render(); ctx.toastSalvo('Devolutiva registrada.'); return true;
      }
      if (a === 'pc-avaliar') {
        const o = v, d = val(`pc-av-d-${o}`), nivel = val(`pc-av-n-${o}`), ev = val(`pc-av-e-${o}`).trim();
        const indep = !!(g.document.getElementById(`pc-av-i-${o}`) || {}).checked, crit = !!(g.document.getElementById(`pc-av-c-${o}`) || {}).checked;
        if (!ctx.validIso(d) || d > ctx.today()) { ctx.toast('Informe a data real da avaliação (não futura).'); return true; }
        if (ctx.nivelRank(nivel) >= 3 && (!ev || !indep)) { ctx.toast('D3 ou mais exige evidência descrita de tarefa inédita feita sem ajuda relevante.'); return true; }
        if (nivel !== 'NA' && !ev) { ctx.toast('Descreva a evidência.'); return true; }
        const u = regDe(S, p), k = o;
        (u.aval[k] = Array.isArray(u.aval[k]) ? u.aval[k] : []).push({ data: d, nivel, modalidade: val(`pc-av-m-${o}`) || 'Formativa', evidencia: ev, erroCritico: crit, independente: indep, registradoEm: new Date().toISOString() });
        u.aval[k].sort((x, y) => x.data.localeCompare(y.data));
        ctx.save(); ctx.render(); ctx.toastSalvo('Avaliação registrada.'); return true;
      }
      if (a === 'pc-intervalos') {
        const l = [0, 1, 2, 3].map(k => parseInt(val('pc-iv-' + k), 10));
        if (!intervalosValidos(l)) { ctx.toast('Use 4 números crescentes, de 1 a 365 dias.'); return true; }
        regDe(S, p).intervalos = l; ctx.save(); ctx.render(); ctx.toastSalvo('Intervalos salvos: ' + l.join(', ') + ' dias.'); return true;
      }
      if (a === 'pc-concluir') {
        const d = val('pc-cc-d'); if (!ctx.validIso(d) || d > ctx.today()) { ctx.toast('Informe a data real da conclusão (não futura).'); return true; }
        const r = regDe(S, p), iv = intervalosValidos(r.intervalos) ? r.intervalos : INTERVALOS_PADRAO;
        r.conclusao = { data: d }; r.passoRev = 0; r.proxima = addDias(d, iv[0]);
        ctx.save(); ctx.render(); ctx.toastSalvo(`Conclusão registrada. Primeira revisão em ${ctx.fmtDate(r.proxima)}.`); return true;
      }
      if (a === 'pc-revisao') {
        const d = val('pc-rv-d'); if (!ctx.validIso(d) || d > ctx.today()) { ctx.toast('Informe a data real da revisão (não futura).'); return true; }
        const r = regDe(S, p), iv = intervalosValidos(r.intervalos) ? r.intervalos : INTERVALOS_PADRAO, ok = v === 'retida';
        r.revisoes.push({ data: d, resultado: ok ? 'retida' : 'falha', nota: val('pc-rv-n').trim(), etapa: r.passoRev || 0 });
        if (ok) { r.passoRev = (r.passoRev || 0) + 1; r.proxima = r.passoRev < iv.length ? addDias(d, iv[r.passoRev]) : ''; } else r.proxima = addDias(d, 1);
        ctx.save(); ctx.render(); ctx.toastSalvo(ok ? (r.proxima ? `Retida. Próxima revisão em ${ctx.fmtDate(r.proxima)}.` : 'Retida. Ciclo de revisões cumprido.') : 'Registrado. Reveja, pratique e teste de novo amanhã.'); return true;
      }
      if (a === 'pc-transfer') {
        const t = val('pc-tr-t').trim(), d = val('pc-tr-d');
        if (!t) { ctx.toast('Descreva a tarefa.'); return true; }
        if (!ctx.validIso(d) || d > ctx.today()) { ctx.toast('Informe a data real (não futura).'); return true; }
        regDe(S, p).transferencia.push({ id: novoId('tr'), data: d, tarefa: t, nivel: val('pc-tr-n') || 'T0', evidencia: val('pc-tr-e').trim(), em: new Date().toISOString() });
        ctx.save(); ctx.render(); ctx.toastSalvo('Transferência registrada.'); return true;
      }
      return a.startsWith('pc-');
    }
    const intervalos = cod => { const r = porCod(cod) ? leRegistro(S, porCod(cod)) : registroVazio(); return intervalosValidos(r.intervalos) ? r.intervalos : INTERVALOS_PADRAO; };
    // Revisões devidas só do percurso oficial (o piloto não entra na agenda do dia).
    const revisoesDevidas = () => LISTA.filter(p => p.estado !== 'piloto').map(p => ({ cod: p.codigo, r: leRegistro(S, p) })).filter(x => x.r.proxima && x.r.proxima <= ctx.today());
    return { view, clique, continuar, intervalos, ativa, revisoesDevidas, lista: () => LISTA.slice(), porCod, resumo: cod => porCod(cod) ? resumo(porCod(cod)) : '' };
  }

  g.UPPercurso = Object.freeze({ validar, materialDe, faltasMaterial, proximoPasso, resumoTexto, criar, intervalosValidos, errosClassificar, INTERVALOS_PADRAO, TIPOS_MATERIAL,
    ondeFica, leRegistro, registrosPiloto, estadosEtapas, posicao });
})(typeof window !== 'undefined' ? window : globalThis);
