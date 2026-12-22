// Universidade Pessoal — Revisar: cartões de memorização mistos (som, fala e escrita).
// Usa a mesma repetição espaçada do motor de idiomas (state.srs, chave "id:idioma"), então a agenda
// e o histórico de revisão já existentes continuam valendo. Cada cartão pede uma habilidade:
//   som     → ouvir e lembrar o significado;
//   fala    → ver em português e dizer no idioma (microfone, quando o navegador permite);
//   escrita → ver em português e escrever no idioma.
// XP mede prática de idioma; não é domínio acadêmico (D0–D5).
(function () {
  'use strict';
  const T = window.__trilingua;
  if (!T || !T.state) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const lang = () => T.state.targetLang === 'zh' ? 'zh' : 'en';
  const nomeL = l => l === 'zh' ? 'mandarim' : 'inglês';
  const MODOS = ['som', 'fala', 'escrita'];
  const ROT = { som: '🔊 Som', fala: '🎤 Fala', escrita: '✍️ Escrita' };
  const NOTAS = [{ q: 1, t: 'Errei' }, { q: 3, t: 'Difícil' }, { q: 4, t: 'Bom' }, { q: 5, t: 'Fácil' }];
  const REC = T.SpeechRecognitionAPI;
  const alvo = (w, L) => L === 'zh' ? w.zh : w.en;

  let R = null;
  function itens() {
    const L = lang(), l = T.getActiveLesson();
    return [...new Set(l.vocab)].filter(id => T.VOCAB[id] && T.VOCAB[id][L]);
  }
  function montar(livre) {
    const L = lang(), ids = itens();
    let fila;
    if (livre) fila = shuffle(ids).slice(0, 10);
    else {
      const due = ids.filter(id => T.isDue(id, L)).sort((a, b) => T.getSrs(a, L).due - T.getSrs(b, L).due);
      const novos = ids.filter(id => !T.getSrs(id, L)).slice(0, Math.max(0, T.NEW_PER_DAY - T.newToday(L)));
      fila = due.concat(novos);
    }
    const off = Math.floor(Math.random() * 3);
    R = { lang: L, lesson: T.state.activeLessonId, livre: !!livre, fila: fila.map((id, i) => ({ id, modo: MODOS[(i + off) % 3], novo: !T.getSrs(id, L) })),
      i: 0, fase: 'pergunta', resposta: '', check: null, fala: null, ouvindo: false, feitos: 0, acertos: 0 };
  }
  function atual() { return R && R.fila[R.i]; }
  function autoAudio() { const c = atual(); if (c && R.fase === 'pergunta' && c.modo === 'som') setTimeout(() => T.speakText(alvo(T.VOCAB[c.id], R.lang), R.lang, 1), 250); }

  function viewVazio() {
    const L = lang(), ids = itens();
    const amanha = ids.filter(id => { const s = T.getSrs(id, L); return s && s.due <= Date.now() + 864e5; }).length;
    const firmes = ids.filter(id => T.levelOf(T.getSrs(id, L)) >= 2).length;
    return `<div class="rv-topo"><b>Revisar · ${nomeL(L)}</b><small>Cartões mistos: som, fala e escrita</small></div>
      <div class="es-card rv-vazio"><div class="rv-ic">✓</div><h2>${R && R.feitos ? `Revisão feita: ${R.acertos}/${R.feitos} lembrados` : 'Nada para revisar agora'}</h2>
        <p class="es-muted">${amanha ? `${amanha} cartão(ões) voltam nas próximas 24 horas.` : 'Faça lições na Trilha para ganhar cartões novos.'} ${firmes}/${ids.length} palavras firmes nesta seleção.</p>
        <button class="tl-btn" data-rv="livre">Treino livre (não muda a agenda)</button></div>
      <p class="es-muted">Os cartões voltam em intervalos cada vez maiores conforme você lembra (repetição espaçada). Troque a unidade no seletor acima ou escolha “Todas as aulas”.</p>`;
  }
  function viewCartao() {
    const c = atual(), w = Object.assign({ id: c.id }, T.VOCAB[c.id]), L = R.lang, zh = L === 'zh';
    const tgt = alvo(w, L), resp = R.fase === 'resposta';
    const som = (t, r, cls) => `<button class="tl-som ${cls || ''}" data-rv="som" data-v="${esc(t)}" data-r="${r}" aria-label="Ouvir">${r < 1 ? '🐢' : '🔊'}</button>`;
    let pergunta = '';
    if (c.modo === 'som') pergunta = `<p class="tl-enun">Ouça. O que significa?</p><div class="tl-sons">${som(tgt, 1, 'grande')}${som(tgt, 0.6, 'lento')}</div>`;
    if (c.modo === 'fala') pergunta = `<p class="tl-enun">Diga em ${nomeL(L)}:</p><div class="tl-grande"><span>${esc(w.pt)}</span></div>
      ${!resp && REC ? `<button class="tl-mic ${R.ouvindo ? 'on' : ''}" data-rv="mic">🎤<span>${R.ouvindo ? 'Ouvindo… fale agora' : 'Toque e fale'}</span></button>` : ''}
      ${R.fala ? `<div class="tl-ouvi"><small>O app entendeu:</small><b class="${zh ? 'hanzi-font' : ''}">${esc(R.fala.texto)}</b><span>${R.fala.pct}% parecido</span></div>` : ''}`;
    if (c.modo === 'escrita') pergunta = `<p class="tl-enun">Escreva em ${nomeL(L)}${zh ? ' (pinyin com tons, ex.: zhi1 shi, ou caracteres)' : ''}:</p><div class="tl-grande"><span>${esc(w.pt)}</span></div>
      <input class="es-input tl-digitar" id="rv-in" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(R.resposta)}" ${resp ? 'disabled' : ''} placeholder="Digite aqui">
      ${R.check ? `<p class="rv-check ${R.check.status}">${esc(R.check.msg || '')}</p>` : ''}`;
    const sugestao = c.modo === 'fala' && R.fala ? (R.fala.pct >= 85 ? 4 : R.fala.pct >= 70 ? 3 : 1)
      : c.modo === 'escrita' && R.check ? (R.check.status === 'correct' ? 4 : R.check.status === 'wrong' ? 1 : 3) : 0;
    const resposta = resp ? `<div class="es-card rv-resp"><div class="rv-alvo"><span class="${zh ? 'hanzi-font' : ''}">${esc(tgt)}</span>${zh ? `<small>${esc(w.pinyin)}</small>` : ''}<small>${esc(w.pt)}</small>
        <div class="tl-sons">${som(tgt, 1)}${som(tgt, 0.6)}</div></div>
        ${window.__pron ? `<details class="pr-det"><summary>Como pronunciar</summary>${window.__pron.html(zh ? { lang: 'zh', texto: w.zh, pinyin: w.pinyin } : { lang: 'en', texto: w.en }, { semTitulo: true })}</details>` : ''}</div>
      <p class="rv-q">Quanto você lembrou?${R.livre ? ' <small>(treino livre: não muda a agenda)</small>' : ''}</p>
      <div class="rv-notas">${NOTAS.map(n => `<button class="rv-nota n${n.q} ${sugestao === n.q ? 'sug' : ''}" data-rv="nota" data-v="${n.q}">${n.t}</button>`).join('')}</div>`
      : `<div class="tl-rod">${c.modo === 'escrita' ? `<button class="tl-btn" data-rv="conferir" ${String(R.resposta).trim() ? '' : 'disabled'}>Conferir</button>` : `<button class="tl-btn" data-rv="mostrar">${c.modo === 'fala' && REC ? 'Mostrar resposta' : 'Mostrar resposta'}</button>`}</div>`;
    const pct = Math.round(R.i / R.fila.length * 100);
    return `<div class="tl-sessao rv-sessao"><div class="tl-barra"><span class="rv-modo">${ROT[c.modo]}${c.novo ? ' · nova' : ''}</span><div class="tl-prog"><i style="width:${pct}%"></i></div><small class="rv-cont">${R.i + 1}/${R.fila.length}</small></div>
      ${pergunta}${resposta}</div>`;
  }
  function render(main) {
    main = main || document.getElementById('main-content');
    if (!R || R.lang !== lang() || R.lesson !== T.state.activeLessonId) montar(false);
    main.innerHTML = (window.__trilha ? window.__trilha.VOLTAR : '') + (atual() ? viewCartao() : viewVazio());
    const inp = document.getElementById('rv-in'); if (inp && R.fase === 'pergunta') inp.focus();
  }

  let recAtivo = null;
  function ouvir() {
    if (!REC) return;
    if (recAtivo) { try { recAtivo.stop(); } catch (e) {} return; }
    const c = atual(), w = T.VOCAB[c.id], L = R.lang;
    try {
      T.stopAllAudio && T.stopAllAudio();
      const rec = new REC(); recAtivo = rec;
      rec.lang = L === 'zh' ? 'zh-CN' : 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
      rec.onstart = () => { R.ouvindo = true; render(); };
      rec.onresult = ev => {
        let best = { pct: -1, texto: '' }; const res = ev.results[0];
        for (let i = 0; i < res.length; i++) { const sim = T.computeSimilarity(alvo(w, L), res[i].transcript, L); if (sim.pct > best.pct) best = { pct: sim.pct, texto: res[i].transcript }; }
        R.fala = best; R.fase = 'resposta';
      };
      rec.onerror = ev => { T.showToast && T.showToast(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Microfone bloqueado. Libere o microfone nas configurações do navegador.' : ev.error === 'no-speech' ? 'Não ouvi nada. Fale logo depois de tocar.' : 'Não consegui captar o áudio.'); };
      rec.onend = () => { recAtivo = null; if (R) { R.ouvindo = false; if (T.state.activeTab === 'vocab') render(); } };
      rec.start();
    } catch (e) { recAtivo = null; T.showToast && T.showToast('Microfone indisponível aqui.'); }
  }
  function conferir() {
    const c = atual(), w = T.VOCAB[c.id];
    R.check = T.checkAnswer(R.resposta, { text: alvo(w, R.lang), pinyin: w.pinyin || '' }, R.lang);
    R.fase = 'resposta'; T.speakText(alvo(w, R.lang), R.lang, 1); render();
  }
  function nota(q) {
    const c = atual(), L = R.lang;
    if (!R.livre) T.rateCard(c.id, L, q);
    T.saveState(); T.addXP(q < 3 ? 2 : 10, 'vocab');
    if (window.__trilha && window.__trilha.somarDia) window.__trilha.somarDia(q < 3 ? 2 : 10);
    R.feitos++; if (q >= 3) R.acertos++;
    if (q < 3 && !c.repetido) R.fila.push({ id: c.id, modo: MODOS[(MODOS.indexOf(c.modo) + 1) % 3], repetido: true });
    R.i++; R.fase = 'pergunta'; R.resposta = ''; R.check = null; R.fala = null;
    render(); window.scrollTo(0, 0); autoAudio();
  }

  const main = document.getElementById('main-content');
  main.addEventListener('click', ev => {
    if (T.state.activeTab !== 'vocab' || (window.__libras && window.__libras.ativo())) return;
    const el = ev.target.closest('[data-rv]'); if (!el) return;
    const a = el.dataset.rv;
    if (a === 'livre') { montar(true); render(); autoAudio(); }
    else if (a === 'som') T.speakText(el.dataset.v, R ? R.lang : lang(), +el.dataset.r || 1);
    else if (a === 'mic') ouvir();
    else if (a === 'mostrar') { R.fase = 'resposta'; const c = atual(); if (c.modo !== 'som') T.speakText(alvo(T.VOCAB[c.id], R.lang), R.lang, 1); render(); }
    else if (a === 'conferir') conferir();
    else if (a === 'nota') nota(+el.dataset.v);
  });
  main.addEventListener('input', ev => { if (R && ev.target.id === 'rv-in') { R.resposta = ev.target.value; const b = main.querySelector('[data-rv="conferir"]'); if (b) b.disabled = !R.resposta.trim(); } });
  main.addEventListener('keydown', ev => { if (R && ev.target.id === 'rv-in' && ev.key === 'Enter' && R.resposta.trim() && R.fase === 'pergunta') { ev.preventDefault(); conferir(); } });

  window.__revisar = { render: m => { const novo = !R; render(m); if (novo) autoAudio(); }, get sessao() { return R; }, reiniciar: () => { R = null; } };
})();
