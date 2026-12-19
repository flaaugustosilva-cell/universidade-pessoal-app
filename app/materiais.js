// Universidade Pessoal — organização da Biblioteca (Etapa 03, 19/12/2026).
// Funções puras (sem DOM, sem gravação): juntam o catálogo (dados/complementos.js) com as decisões aprovadas
// (dados/materiais-decisoes.js) e devolvem o que mostrar agora, o que fica em "Próximas" e o que está no Arquivo.
// Nada aqui apaga ou renomeia ID; status e anotações continuam ligados ao mesmo ID.
// Funciona em Node para os testes (testes/unidade/etapa03.test.js).
(function (g) {
  'use strict';
  const CATS = ['A', 'B', 'C', 'D', 'E'];
  const ORDEM_CAT = { A: 0, B: 1, D: 2, C: 3, E: 4 };
  const PAPEIS = { principal: 'Principal', secundario: 'Secundário', aprofundamento: 'Aprofundamento', alternativa: 'Alternativa',
    opcional: 'Opcional', consulta: 'Consulta', complementar: 'Complementar' };
  const ORDEM_PAPEL = { principal: 0, alternativa: 1, complementar: 2, secundario: 3, aprofundamento: 4, opcional: 5, consulta: 6 };
  const CAMPOS_CORRIGIVEIS = ['autor', 'ano', 'idioma', 'porque', 'titulo'];
  const ehObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const areaDoTipo = tipo => tipo === 'Vídeo' ? 'Aulas' : tipo === 'Atividade' ? 'Exercícios' : 'Biblioteca';
  const unidadesAntigas = m => [...new Set((m.etapas || []).map(e => String(e).split(':')[0]))];

  // Item do catálogo + decisão aprovada. Sem decisão, o item é preservado como estava (vínculo antigo).
  function enriquecer(m, bib, restaurados) {
    const d = (bib && ehObj(bib.itens) && bib.itens[m.id]) || null;
    const out = Object.assign({}, m);
    out.antigas = unidadesAntigas(m);
    if (!d) { out.cat = ''; out.destinos = out.antigas.map(u => [u, 'principal']); out.estado = 'ativo'; out.pendencias = []; out.original = {}; return out; }
    out.cat = d.cat;
    out.destinos = Array.isArray(d.destinos) ? d.destinos.map(x => [x[0], x[1] || 'principal']) : [];
    out.estado = d.estado === 'arquivado' && !(restaurados && restaurados[m.id]) ? 'arquivado' : 'ativo';
    out.restaurado = d.estado === 'arquivado' && !!(restaurados && restaurados[m.id]);
    out.pendencias = Array.isArray(d.pendencias) ? d.pendencias.slice() : [];
    out.original = {};
    const cor = ehObj(d.correcoes) ? d.correcoes : {};
    CAMPOS_CORRIGIVEIS.forEach(k => { if (typeof cor[k] === 'string' && cor[k] !== m[k]) { out.original[k] = m[k] === undefined ? '' : m[k]; out[k] = cor[k]; } });
    ['nota', 'aviso', 'alternativaManual', 'enunciado', 'solucao', 'notaCaderno', 'trecho'].forEach(k => { if (typeof d[k] === 'string') out[k] = d[k]; });
    if (typeof d.verificacao === 'string') out.verificacaoProposta = d.verificacao;
    if (typeof d.leituraUnica === 'string') out.leituraUnica = d.leituraUnica;
    if (ehObj(d.reconferencia)) out.reconferencia = Object.assign({}, d.reconferencia);
    return out;
  }

  const unidadesDe = m => (m.destinos || []).map(x => x[0]);
  const papelEm = (m, cod) => { const x = (m.destinos || []).find(y => y[0] === cod); return x ? x[1] : ''; };
  // Item restaurado do Arquivo sem destino volta para a lista atual (foi o estudante quem pediu).
  const ehAtual = (m, atuais) => m.meu || (m.restaurado && !unidadesDe(m).length) || unidadesDe(m).some(u => atuais.includes(u));
  const ordenar = cod => (a, b) => (ORDEM_CAT[a.cat] ?? 9) - (ORDEM_CAT[b.cat] ?? 9)
    || (cod ? (ORDEM_PAPEL[papelEm(a, cod)] ?? 9) - (ORDEM_PAPEL[papelEm(b, cod)] ?? 9) : 0)
    || String(a.titulo).localeCompare(String(b.titulo), 'pt');

  // lista: itens já enriquecidos. unidade: '' (todas) ou um código. atuais: unidades em estudo.
  // Devolve { agora, proximas, arquivo }. Cada item aparece uma só vez em cada lista (vínculos múltiplos não duplicam).
  function organizar(lista, opcoes) {
    const o = opcoes || {}, atuais = o.atuais || [], cod = o.unidade || '';
    const arquivo = lista.filter(m => m.estado === 'arquivado').sort(ordenar(''));
    const vivos = lista.filter(m => m.estado !== 'arquivado');
    if (cod) return { agora: vivos.filter(m => m.meu ? false : unidadesDe(m).includes(cod)).sort(ordenar(cod)), proximas: [], arquivo };
    return { agora: vivos.filter(m => ehAtual(m, atuais)).sort(ordenar('')), proximas: vivos.filter(m => !ehAtual(m, atuais)).sort(ordenar('')), arquivo };
  }

  // Contagens antes (catálogo como estava) e depois (com as decisões) por área. O total de IDs nunca muda.
  // atuais: unidades em estudo (padrão: a unidade inicial das decisões, M01.U01).
  function contagens(materiais, bib, atuaisOpc) {
    const atuais = atuaisOpc || unidadesAtivas(bib, '');
    const antes = { Biblioteca: 0, Aulas: 0, 'Exercícios': 0, Arquivo: 0, total: 0 };
    const depois = { Biblioteca: 0, Aulas: 0, 'Exercícios': 0, Arquivo: 0, total: 0 };
    const proximas = { Biblioteca: 0, Aulas: 0, 'Exercícios': 0 };
    const categorias = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    const pendentes = [];
    materiais.forEach(m => {
      const area = areaDoTipo(m.tipo); antes[area]++; antes.total++;
      const e = enriquecer(m, bib);
      if (e.cat) categorias[e.cat]++;
      if (e.pendencias.length) pendentes.push(m.id);
      if (e.estado === 'arquivado') depois.Arquivo++;
      else { depois[area]++; if (!ehAtual(e, atuais)) proximas[area]++; }
      depois.total++;
    });
    return { antes, depois, proximas, categorias, pendentes };
  }

  // Unidade ativa = unidade efetivamente em estudo. Começa na unidade inicial das decisões e acompanha a trilha
  // (o app passa a unidade ativa guardada no registro). As demais são "disponíveis" e ficam em Próximas.
  function unidadesAtivas(bib, ativa) {
    const ini = (bib && typeof bib.unidadeInicial === 'string' && bib.unidadeInicial) || 'M01.U01';
    return [/^M\d\d\.U\d\d$/.test(ativa || '') ? ativa : ini];
  }

  // Itens equivalentes (ex.: duas traduções do mesmo artigo): todos ficam no catálogo; basta ler um.
  // Devolve { grupo: [ids] } e, para um item, se outro do mesmo grupo já foi concluído.
  function gruposLeitura(lista) {
    const gr = {};
    lista.forEach(m => { if (m.leituraUnica) (gr[m.leituraUnica] = gr[m.leituraUnica] || []).push(m.id); });
    return gr;
  }
  const outroConcluido = (m, lista, mat) => !!m.leituraUnica && lista.some(x => x.id !== m.id && x.leituraUnica === m.leituraUnica && mat && mat[x.id] && mat[x.id].status === 'Concluído');

  // Validação dos dados (também feita no build). codigos: códigos válidos do currículo (unidades e módulos).
  function validar(materiais, bib, codigos) {
    const erros = [];
    if (!bib || !ehObj(bib.itens)) return ['dados/materiais-decisoes.js sem "itens"'];
    const ids = new Set(materiais.map(m => m.id));
    materiais.forEach(m => { if (!bib.itens[m.id]) erros.push(`${m.id}: sem decisão (o item fica como estava)`); });
    Object.entries(bib.itens).forEach(([id, d]) => {
      if (!ids.has(id)) erros.push(`${id}: decisão para um ID que não existe no catálogo`);
      if (!CATS.includes(d.cat)) erros.push(`${id}: categoria inválida ${d.cat}`);
      if (d.estado !== undefined && !['ativo', 'arquivado'].includes(d.estado)) erros.push(`${id}: estado inválido ${d.estado}`);
      if (!Array.isArray(d.destinos)) erros.push(`${id}: destinos deveria ser uma lista`);
      else d.destinos.forEach(x => {
        if (!Array.isArray(x) || typeof x[0] !== 'string') { erros.push(`${id}: destino inválido`); return; }
        if (codigos && !codigos.includes(x[0])) erros.push(`${id}: destino ${x[0]} não existe no currículo`);
        if (x[1] && !PAPEIS[x[1]]) erros.push(`${id}: papel inválido ${x[1]}`);
      });
      if (d.estado !== 'arquivado' && Array.isArray(d.destinos) && !d.destinos.length) erros.push(`${id}: item ativo sem destino`);
      if (d.correcoes !== undefined && !ehObj(d.correcoes)) erros.push(`${id}: correcoes deveria ser um objeto`);
      if (d.reconferencia !== undefined) {
        const r = d.reconferencia;
        if (!ehObj(r) || !['pendente', 'feita'].includes(r.estado) || typeof r.motivo !== 'string' || !r.motivo.trim()) erros.push(`${id}: reconferencia precisa de estado (pendente/feita) e motivo`);
        else if (r.estado === 'feita' && !/^\d{4}-\d\d-\d\d$/.test(r.data || '')) erros.push(`${id}: reconferência feita precisa da data`);
      }
    });
    materiais.filter(m => m.tipo === 'Vídeo').forEach(m => { const d = bib.itens[m.id]; if (d && !ehObj(d.reconferencia)) erros.push(`${m.id}: vídeo sem estado de reconferência`); });
    const gr = {};
    Object.entries(bib.itens).forEach(([id, d]) => { if (typeof d.leituraUnica === 'string') (gr[d.leituraUnica] = gr[d.leituraUnica] || []).push(id); });
    Object.entries(gr).forEach(([k, ids2]) => { if (ids2.length < 2) erros.push(`leituraUnica ${k}: grupo com um item só`); });
    return erros;
  }

  g.UPBiblioteca = Object.freeze({ CATS, PAPEIS, areaDoTipo, enriquecer, organizar, contagens, validar, unidadesDe, papelEm, ehAtual, unidadesAtivas, gruposLeitura, outroConcluido });
})(typeof window !== 'undefined' ? window : globalThis);
