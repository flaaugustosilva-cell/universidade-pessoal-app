// Universidade Pessoal — Aulas e recomendações (Idiomas, abertas pela Trilha): recomendações de aulas, textos, livros, filmes e séries.
// Dados em dados/recomendacoes.js (sugestões V0). O estudante marca cada item como
// "Quero ver", "Vendo" ou "Concluído" (localStorage 'up_recomendacoes_v1'). Isso registra o uso,
// não indica domínio (D0–D5). As notas de gramática das unidades continuam no fim da aba.
(function () {
  'use strict';
  const T = window.__trilingua;
  if (!T || !T.state) return;
  const KEY = 'up_recomendacoes_v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TIPOS = [['todos', 'Todos'], ['aula', 'Aulas'], ['texto', 'Textos'], ['livro', 'Livros'], ['filme', 'Filmes'], ['serie', 'Séries']];
  const NOME_TIPO = { aula: 'Aula / curso', texto: 'Texto', livro: 'Livro', filme: 'Filme', serie: 'Série' };
  const ESTADOS = [['', 'Marcar'], ['quero', 'Quero ver'], ['vendo', 'Vendo'], ['feito', 'Concluído']];
  const R = { filtro: 'todos', marcas: {} };
  { const lido = window.UPNucleo.ler(KEY); if (lido.estado === 'ok') Object.assign(R, lido.valor); R.marcas = R.marcas || {}; }
  const save = () => window.UPNucleo.gravar(KEY, R);
  const lista = l => (window.UP_RECOMENDACOES || []).filter(x => x.lang === l);
  const nomeL = l => l === 'zh' ? 'mandarim' : l === 'libras' ? 'Libras' : 'inglês';

  function itemHTML(x) {
    const m = R.marcas[x.id] || '', st = ESTADOS.find(e => e[0] === m) || ESTADOS[0];
    return `<div class="es-card rc-item ${m ? 'm-' + m : ''}">
      <div class="rc-cab"><span class="rc-tipo t-${x.tipo}">${NOME_TIPO[x.tipo] || x.tipo}</span>${x.unidade ? `<span class="rc-un">${esc(x.unidade)}</span>` : ''}<button class="rc-marca" data-rc="marca" data-v="${esc(x.id)}">${st[1]}</button></div>
      <b class="rc-tit">${esc(x.titulo)}</b>${x.original ? `<small class="rc-orig ${/[㐀-鿿]/.test(x.original) ? 'hanzi-font' : ''}">${esc(x.original)}</small>` : ''}
      <small class="rc-meta">${[x.autor, x.ano, x.nivel].filter(Boolean).map(esc).join(' · ')}</small>
      <p class="rc-porque">${esc(x.porque)}</p>${x.aviso ? `<p class="rc-aviso">${esc(x.aviso)}</p>` : ''}
      <a class="es-btn es-ghost es-sm rc-link" href="${esc(x.link)}" target="_blank" rel="noopener">${/google\.com|youtube\.com\/results|search/.test(x.link) ? 'Buscar' : 'Abrir'} ↗</a></div>`;
  }
  function blocoLista(l, comFiltro) {
    const todos = lista(l), f = comFiltro ? R.filtro : 'todos';
    const vis = todos.filter(x => f === 'todos' || x.tipo === f);
    return `${comFiltro ? `<div class="es-chips rc-filtros">${TIPOS.map(([k, n]) => { const c = k === 'todos' ? todos.length : todos.filter(x => x.tipo === k).length; return c ? `<button class="es-chip ${f === k ? 'on' : ''}" data-rc="filtro" data-v="${k}">${n} (${c})</button>` : ''; }).join('')}</div>` : ''}
      ${vis.map(itemHTML).join('') || '<p class="es-muted">Nada nesta categoria ainda.</p>'}`;
  }
  function notasGramatica(l) {
    const notas = T.LESSONS.flatMap(x => (x.grammarNotes || []).filter(n => n.lang === l).map(n => Object.assign({ aula: (String(x.title).match(/^M\d\d\.U\d\d/) || [''])[0] }, n)));
    if (!notas.length) return '';
    return `<details class="es-card es-details"><summary>Notas de gramática das unidades (${notas.length})</summary>
      <ul class="rc-gram">${notas.map(n => `<li><b class="${l === 'zh' ? 'hanzi-font' : ''}">${esc(n.term)}</b>${n.py ? ` <small>${esc(n.py)}</small>` : ''} · ${esc(n.meaning)}${n.aula ? ` <small>(${esc(n.aula)})</small>` : ''}<br><span>${esc(n.note)}</span></li>`).join('')}</ul></details>`;
  }
  function render(main) {
    main = main || document.getElementById('main-content');
    const l = T.state.targetLang === 'zh' ? 'zh' : 'en';
    const marcados = lista(l).filter(x => R.marcas[x.id]).length;
    main.innerHTML = `${window.__trilha ? window.__trilha.VOLTAR : ''}<div class="rv-topo"><b>Aulas e recomendações · ${nomeL(l)}</b><small>Aulas, textos, livros, filmes e séries ligados aos seus estudos</small></div>
      <div class="es-card"><p class="es-muted">Sugestões para praticar ${nomeL(l)} fora do app (nível V0: identificadas, ainda não consultadas por você). Os links abrem a página oficial ou uma busca. Marque o que quer ver e o que já concluiu${marcados ? ` (${marcados} marcados)` : ''}. Isso registra uso, não domínio (D0–D5).</p></div>
      ${l === 'zh' && window.__escrita ? `<div class="es-card ec-atalho"><b>Como escrever os caracteres</b><p class="es-muted">Ordem dos traços com animação, treino com o dedo e como usar o teclado pinyin.</p>
        <div class="ec-bts"><button class="es-btn es-primary es-sm" data-ec-abrir="mao">✍️ À mão</button><button class="es-btn es-ghost es-sm" data-ec-abrir="teclado">⌨️ Pelo teclado</button></div></div>` : ''}
      ${blocoLista(l, true)}${notasGramatica(l)}
      <div class="es-card"><b>Cópia dos seus estudos</b><p class="es-muted">Inclui idiomas, Trilha, Libras e Universidade. Salve de vez em quando e guarde em lugar seguro.</p>
        <div class="es-row"><button class="es-btn es-primary es-sm" data-rc="backup">Salvar cópia</button><button class="es-btn es-ghost es-sm" data-rc="restaurar">Recuperar de uma cópia</button></div></div>`;
  }

  document.addEventListener('click', ev => {
    const ab = ev.target.closest('[data-ec-abrir]');
    if (ab && window.__escrita) { const u = window.__trilha && window.__trilha.unidades()[0]; const uid = (T.state.activeLessonId && T.lessonById(T.state.activeLessonId) ? T.state.activeLessonId : u && u.id); window.__escrita.abrir(uid, ab.dataset.ecAbrir); return; }
    const el = ev.target.closest('[data-rc]'); if (!el) return;
    const a = el.dataset.rc;
    if (a === 'backup') window.UPBackup.exportar(); // app/backup.js
    else if (a === 'restaurar') window.UPBackup.escolherArquivo();
    else if (a === 'filtro') { R.filtro = el.dataset.v; save(); T.renderMain(); }
    else if (a === 'marca') {
      const i = ESTADOS.findIndex(e => e[0] === (R.marcas[el.dataset.v] || '')), prox = ESTADOS[(i + 1) % ESTADOS.length][0];
      if (prox) R.marcas[el.dataset.v] = prox; else delete R.marcas[el.dataset.v];
      save();
      const card = el.closest('.rc-item'); const x = (window.UP_RECOMENDACOES || []).find(y => y.id === el.dataset.v);
      if (card && x) card.outerHTML = itemHTML(x);
    }
  });

  window.__recom = { render: m => render(m), blocoLista, R };
})();
