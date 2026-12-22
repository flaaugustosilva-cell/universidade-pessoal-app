// Universidade Pessoal — Libras (Língua Brasileira de Sinais) na área Idiomas.
// Libras é uma língua visual-gestual: não tem pronúncia sonora. O app NÃO descreve nem inventa sinais.
// Para cada palavra das unidades, o estudante abre o sinal em vídeo numa fonte de referência,
// registra a própria descrição pelos parâmetros da Libras e pratica com autoavaliação.
// Prática e XP aqui não são domínio acadêmico (D0–D5). Dados em localStorage 'up_libras_v1'.
(function () {
  'use strict';
  const T = window.__trilingua;
  if (!T || !T.state) return;
  const KEY = 'up_libras_v1';
  const XP_RODADA = 10;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dstr = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const hoje = () => dstr(Date.now());
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const L = { ativo: false, sinais: {} };
  { const lido = window.UPNucleo.ler(KEY); if (lido.estado === 'ok') Object.assign(L, lido.valor); L.sinais = L.sinais || {}; }
  const save = () => window.UPNucleo.gravar(KEY, L);
  const reg = id => (L.sinais[id] = L.sinais[id] || {});

  // Parâmetros da Libras (Quadros e Karnopp, 2004; Ferreira-Brito, 1995)
  const PARAM = [
    { k: 'cm', n: 'Configuração de mão', d: 'o formato que a mão (ou as mãos) assume' },
    { k: 'pa', n: 'Ponto de articulação (locação)', d: 'onde o sinal é feito: no rosto, no peito, no espaço à frente do corpo…' },
    { k: 'mov', n: 'Movimento', d: 'se a mão se move, para onde e como (reto, circular, repetido…)' },
    { k: 'ori', n: 'Orientação da palma', d: 'para onde a palma da mão aponta' },
    { k: 'enm', n: 'Expressões não manuais', d: 'expressão do rosto, olhar e movimento da cabeça ou do corpo' }
  ];
  const FONTES = [
    { n: 'Spread the Sign (português do Brasil)', u: 'https://www.spreadthesign.com/pt.br/search/', d: 'Dicionário internacional de línguas de sinais, com vídeos. Busca por palavra.' },
    { n: 'Signbank da Libras (UFSC)', u: 'https://signbank.libras.ufsc.br/', d: 'Base de sinais da Universidade Federal de Santa Catarina, com busca por palavra e por parâmetros.' }
  ];
  const termo = pt => String(pt || '').split(/[,;/]/)[0].trim().toLowerCase();
  const linkVideo = pt => 'https://www.spreadthesign.com/pt.br/search/?q=' + encodeURIComponent(termo(pt));

  function unidades() {
    const us = window.__trilha ? window.__trilha.unidades() : [];
    return us.map(u => ({ id: u.id, cod: u.cod, titulo: u.titulo, ids: ((T.lessonById(u.id) || {}).vocab || []).filter(id => T.VOCAB[id] && T.VOCAB[id].pt) })).filter(u => u.ids.length);
  }
  function estado(id) {
    const r = L.sinais[id] || {};
    if (r.acertos) return { c: 'ok', t: `Praticado ${r.acertos}×` };
    if (PARAM.some(p => r[p.k])) return { c: 'desc', t: 'Descrito' };
    if (r.visto) return { c: 'visto', t: 'Vídeo visto' };
    return { c: '', t: 'Não visto' };
  }

  // ---------------------------------------------------------------- telas
  let S = null;      // sessão de prática
  let aberto = '';   // palavra aberta para registro
  function viewInicio() {
    const us = unidades();
    const total = us.reduce((n, u) => n + u.ids.length, 0), vistos = us.reduce((n, u) => n + u.ids.filter(id => (L.sinais[id] || {}).visto).length, 0);
    return `<div class="lb-topo"><div><b>Libras</b><small>Língua Brasileira de Sinais</small></div><span>${vistos}/${total} sinais vistos</span></div>
      <div class="es-card lb-aviso"><p><b>Como funciona:</b> a Libras não tem som; em vez de pronúncia, cada sinal é formado por <b>parâmetros</b> (formato da mão, lugar, movimento, orientação da palma e expressão do rosto e do corpo).</p>
        <p>O app não descreve os sinais por conta própria. Para cada palavra: <b>1.</b> abra o sinal em vídeo numa fonte de referência; <b>2.</b> registre como ele é feito, com as suas palavras; <b>3.</b> pratique e confira.</p>
        <p class="es-muted">Pode haver variação regional. Se possível, confirme com uma pessoa surda ou intérprete. A prática aqui é autoavaliação: soma XP, mas não indica domínio (D0–D5).</p></div>
      ${us.map(u => `<div class="lb-unid"><div class="tl-banner lb"><small>${esc(u.cod)}</small><b>${esc(u.titulo)}</b><span>${u.ids.length} palavras</span>
          <button class="tl-guia-btn" data-lb="praticar" data-v="${esc(u.id)}">Praticar sinais</button></div>
        ${u.ids.map(id => { const w = T.VOCAB[id], e = estado(id), r = L.sinais[id] || {}, ab = aberto === u.id + '|' + id;
          return `<div class="es-card lb-pal ${ab ? 'aberta' : ''}"><button class="lb-pal-cab" data-lb="abrir" data-v="${esc(u.id + '|' + id)}"><b>${esc(w.pt)}</b><span class="lb-chip ${e.c}">${e.t}</span></button>
            ${ab ? `<div class="lb-pal-corpo">
              <a class="lb-video" href="${esc(linkVideo(w.pt))}" target="_blank" rel="noopener" data-lb="video" data-v="${esc(id)}">▶ Ver o sinal de “${esc(termo(w.pt))}” em vídeo</a>
              <p class="es-muted">Abre o Spread the Sign. Se aparecer mais de um sinal, escolha o que corresponde ao sentido estudado e anote qual foi na observação.</p>
              ${PARAM.map(p => `<label class="lb-campo"><span>${p.n}<small>${p.d}</small></span><textarea class="es-input" rows="2" data-lb-campo="${p.k}" data-v="${esc(id)}" placeholder="Descreva com suas palavras">${esc(r[p.k] || '')}</textarea></label>`).join('')}
              <label class="lb-campo"><span>Observação<small>qual vídeo ou fonte usou, variação regional, dúvidas</small></span><textarea class="es-input" rows="2" data-lb-campo="obs" data-v="${esc(id)}">${esc(r.obs || '')}</textarea></label>
              <button class="tl-btn" data-lb="salvar" data-v="${esc(id)}">Salvar descrição</button>
              ${r.visto ? `<p class="es-muted">Vídeo aberto em ${esc(r.visto)}.${r.ultima ? ` Última prática: ${esc(r.ultima)}.` : ''}</p>` : ''}
            </div>` : ''}</div>`; }).join('')}</div>`).join('')}
      ${window.__recom ? `<h3 class="pr-h">Recomendações</h3>${window.__recom.blocoLista('libras', false)}` : ''}
      <details class="es-card es-details"><summary>Sobre a Libras e fontes</summary>
        <p class="es-muted">A Libras é reconhecida como meio legal de comunicação e expressão pela Lei nº 10.436/2002, regulamentada pelo Decreto nº 5.626/2005. Tem gramática própria: não é o português feito com as mãos.</p>
        <p class="es-muted"><b>Parâmetros:</b></p><ul class="pr-dicas">${PARAM.map(p => `<li><b>${p.n}</b>: ${p.d}.</li>`).join('')}</ul>
        <p class="es-muted"><b>Datilologia</b> (alfabeto manual) é usada para soletrar nomes próprios e palavras sem sinal; não substitui os sinais.</p>
        <p class="es-muted"><b>Fontes de sinais:</b></p><ul class="pr-dicas">${FONTES.map(f => `<li><a href="${f.u}" target="_blank" rel="noopener">${esc(f.n)}</a>: ${esc(f.d)}</li>`).join('')}</ul>
        <p class="es-muted">Referência sugerida para os parâmetros (V0, ainda não consultada): QUADROS, R. M.; KARNOPP, L. B. <i>Língua de sinais brasileira: estudos linguísticos</i>. Porto Alegre: Artmed, 2004.</p></details>`;
  }
  function iniciar(uid) {
    const u = unidades().find(x => x.id === uid); if (!u) return;
    const peso = id => { const r = L.sinais[id] || {}; return (r.falhas || 0) - (r.acertos || 0); };
    const fila = shuffle(u.ids).sort((a, b) => peso(b) - peso(a)).slice(0, 8).map(id => ({ id }));
    S = { uid, cod: u.cod, fila, i: 0, total: fila.length, revelado: false, erros: 0, fim: null };
    render(); window.scrollTo(0, 0);
  }
  function viewSessao() {
    if (S.fim) return `<div class="tl-fim"><div class="tl-fim-ic lb">✓</div><h2>Prática concluída!</h2>
      <div class="tl-fim-st"><div><b>+${S.fim.xp}</b><small>XP</small></div><div><b>${S.total - S.fim.ainda}/${S.total}</b><small>fiz certo</small></div><div><b>${esc(S.cod)}</b><small>unidade</small></div></div>
      <p class="es-muted">Autoavaliação. ${S.fim.ainda ? 'Os sinais marcados como “ainda não” voltam primeiro na próxima prática.' : ''} Quando puder, confirme com uma pessoa surda ou intérprete.</p>
      <button class="tl-btn" data-lb="sair">Continuar</button></div>`;
    const it = S.fila[S.i], w = T.VOCAB[it.id], r = L.sinais[it.id] || {}, pct = Math.round(S.i / S.total * 100);
    const desc = PARAM.filter(p => r[p.k]);
    return `<div class="tl-sessao"><div class="tl-barra"><button class="tl-x" data-lb="sair" aria-label="Sair">✕</button><div class="tl-prog lb"><i style="width:${pct}%"></i></div></div>
      ${it.rep ? '<p class="tl-rep">De novo: tente outra vez</p>' : ''}
      <p class="tl-enun">Faça o sinal de</p><div class="tl-grande"><span>${esc(w.pt)}</span><small>${esc(w.en || '')}${w.zh ? ' · ' + esc(w.zh) : ''}</small></div>
      ${S.revelado ? `<div class="es-card lb-conf">${desc.length ? `<p><b>Sua descrição:</b></p><ul class="pr-dicas">${desc.map(p => `<li><b>${p.n}:</b> ${esc(r[p.k])}</li>`).join('')}</ul>` : '<p class="es-muted">Você ainda não registrou a descrição deste sinal.</p>'}
          <a class="lb-video" href="${esc(linkVideo(w.pt))}" target="_blank" rel="noopener" data-lb="video" data-v="${esc(it.id)}">▶ Conferir no vídeo</a></div>
        <div class="lb-auto"><button class="tl-btn errado" data-lb="ainda">Ainda não</button><button class="tl-btn certo" data-lb="certo">Fiz certo</button></div>`
      : '<div class="tl-rod"><button class="tl-btn" data-lb="revelar">Conferir</button></div>'}</div>`;
  }
  function responder(ok) {
    const it = S.fila[S.i], r = reg(it.id);
    r.praticas = (r.praticas || 0) + 1; r.ultima = hoje();
    if (ok) r.acertos = (r.acertos || 0) + 1; else { r.falhas = (r.falhas || 0) + 1; S.erros++; if (!it.rep) { S.fila.push({ id: it.id, rep: true }); S.total++; } }
    save(); S.i++; S.revelado = false;
    if (S.i >= S.fila.length) {
      T.addXP(XP_RODADA, null); if (window.__trilha && window.__trilha.somarDia) window.__trilha.somarDia(XP_RODADA);
      S.fim = { xp: XP_RODADA, ainda: S.erros };
    }
    render(); window.scrollTo(0, 0);
  }

  function render(main) {
    main = main || document.getElementById('main-content');
    document.body.classList.add('up-libras');
    main.innerHTML = S ? viewSessao() : viewInicio();
    marcarBotoes();
  }

  // ---------------------------------------------------------------- seletor de idioma (Inglês | Mandarim | Libras)
  function marcarBotoes() {
    const atual = L.ativo ? 'libras' : (T.state.targetLang === 'zh' ? 'zh' : 'en');
    document.querySelectorAll('#lang-row [data-up-lang]').forEach(b => { const on = b.dataset.upLang === atual; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function ativar(l) {
    if (l === 'libras') { if (L.ativo) return; L.ativo = true; save(); T.stopAllAudio && T.stopAllAudio(); T.renderMain(); window.scrollTo(0, 0); return; }
    const era = L.ativo; L.ativo = false; S = null; save(); document.body.classList.remove('up-libras');
    if (T.state.targetLang !== l) document.getElementById(l === 'zh' ? 'lang-zh-btn' : 'lang-en-btn').click();
    else if (era) T.renderMain();
    marcarBotoes(); window.scrollTo(0, 0);
  }
  const topo = document.querySelector('#app-shell > header');
  if (topo && !document.getElementById('lang-row')) {
    const row = document.createElement('div'); row.id = 'lang-row'; row.className = 'up-langrow'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Idioma de prática');
    row.innerHTML = '<button type="button" data-up-lang="en">Inglês</button><button type="button" data-up-lang="zh"><span class="hanzi-font">中文</span> Mandarim</button><button type="button" data-up-lang="libras">Libras</button>';
    document.getElementById('lesson-row').before(document.getElementById('lang-nav'), row);
    row.addEventListener('click', ev => { const b = ev.target.closest('[data-up-lang]'); if (b) ativar(b.dataset.upLang); });
  }
  ['lang-en-btn', 'lang-zh-btn'].forEach(id => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => setTimeout(marcarBotoes, 0)); });
  if (!L.ativo) document.body.classList.remove('up-libras');

  // ---------------------------------------------------------------- eventos
  const main = document.getElementById('main-content');
  main.addEventListener('click', ev => {
    if (!L.ativo) return;
    const el = ev.target.closest('[data-lb]'); if (!el) return;
    const a = el.dataset.lb, id = el.dataset.v;
    if (a === 'video') { // deixa o link abrir; só atualiza o selo da palavra, sem redesenhar (preserva o que foi digitado)
      const r = reg(id); if (!r.visto) { r.visto = hoje(); save(); }
      const chip = el.closest('.lb-pal') && el.closest('.lb-pal').querySelector('.lb-chip'); if (chip) { const e = estado(id); chip.className = 'lb-chip ' + e.c; chip.textContent = e.t; }
      return;
    }
    if (a === 'abrir') { aberto = aberto === id ? '' : id; render(); }
    else if (a === 'salvar') {
      const r = reg(id);
      el.closest('.lb-pal').querySelectorAll('[data-lb-campo]').forEach(t => { const v = t.value.trim(); if (v) r[t.dataset.lbCampo] = v; else delete r[t.dataset.lbCampo]; });
      r.editado = hoje(); const ok = save(); T.showToast && T.showToast(ok ? 'Descrição salva.' : 'Não foi salvo neste aparelho. Veja o aviso no topo da tela.'); render();
    }
    else if (a === 'praticar') iniciar(id);
    else if (a === 'sair') { S = null; render(); window.scrollTo(0, 0); }
    else if (!S) return;
    else if (a === 'revelar') { S.revelado = true; render(); }
    else if (a === 'certo') responder(true);
    else if (a === 'ainda') responder(false);
  });

  window.__libras = { ativo: () => L.ativo, render: m => render(m), L, ativar, linkVideo };
  marcarBotoes();
  if (L.ativo && T.renderMain) T.renderMain();
})();
