// Universidade Pessoal — Trilha de idiomas (inglês e mandarim).
// Lições curtas em sequência, por unidade do currículo (Mxx.Uyy), com exercícios variados:
// escolher a tradução, ouvir, formar pares, montar frases, digitar, tons e caracteres do mandarim.
// Erros voltam no fim da lição e alimentam o treino de pontos fracos (revisão adaptativa).
// XP e sequência de dias medem prática de idioma; não são domínio acadêmico (D0–D5).
// Visual e textos próprios. Progresso salvo só neste aparelho (localStorage 'up_trilha_v1').
(function () {
  'use strict';
  const T = window.__trilingua;
  if (!T || !T.state) return;
  const KEY = 'up_trilha_v1';
  const POR_LICAO = 4;          // palavras novas por lição
  const XP_LICAO = 10, XP_PERFEITA = 5;
  const METAS = [10, 20, 30, 50];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dstr = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const hoje = () => dstr(Date.now());
  const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (arr, n) => shuffle(arr).slice(0, n);
  const lang = () => T.state.targetLang === 'zh' ? 'zh' : 'en';
  const nomeL = l => l === 'zh' ? 'mandarim' : 'inglês';

  // ---------------------------------------------------------------- estado
  const P = { meta: 20, dia: { data: '', xp: 0 }, en: { feitas: {}, erros: {} }, zh: { feitas: {}, erros: {} } };
  { const lido = window.UPNucleo.ler(KEY); if (lido.estado === 'ok') Object.assign(P, lido.valor); ['en', 'zh'].forEach(l => { P[l] = Object.assign({ feitas: {}, erros: {} }, P[l]); }); }
  const save = () => window.UPNucleo.gravar(KEY, P);
  const xpHoje = () => P.dia.data === hoje() ? P.dia.xp : 0;
  function somarDia(xp) { if (P.dia.data !== hoje()) P.dia = { data: hoje(), xp: 0 }; P.dia.xp += xp; save(); }

  // ---------------------------------------------------------------- trilha: unidades → lições
  const codigoDe = l => { const m = /^(M\d\d\.U\d\d)/.exec(l.title || ''); return m ? m[1] : ''; };
  function unidades() {
    const L = lang();
    return T.LESSONS.map(l0 => {
      const l = T.lessonById(l0.id) || l0;
      const cod = codigoDe(l), titulo = String(l.title || '').replace(/^M\d\d\.U\d\d\s*—\s*/, '');
      const palavras = (l.vocab || []).filter(id => T.VOCAB[id] && T.VOCAB[id][L]);
      const frases = ((l.phrases || {})[L] || []).filter(p => p.tokens && p.tokens.length);
      const licoes = [];
      for (let i = 0; i < palavras.length; i += POR_LICAO) licoes.push({ tipo: 'palavras', ids: palavras.slice(i, i + POR_LICAO) });
      if (frases.length) licoes.push({ tipo: 'frases', ids: palavras.slice(), frases: frases.map(f => f.id) });
      if (palavras.length) licoes.push({ tipo: 'revisao', ids: palavras.slice(), frases: frases.map(f => f.id) });
      licoes.forEach((x, i) => { x.key = `${l.id}:${i + 1}`; x.n = i + 1; x.nome = x.tipo === 'frases' ? 'Frases' : x.tipo === 'revisao' ? 'Revisão da unidade' : `Lição ${i + 1}`; });
      return { id: l.id, cod, titulo, licoes, frasesTodas: frases, palavras };
    }).filter(u => u.licoes.length);
  }
  const todasLicoes = us => us.flatMap(u => u.licoes.map(x => Object.assign({ unidade: u }, x)));
  function atual(us) { const t = todasLicoes(us); return t.find(x => !P[lang()].feitas[x.key]) || null; }
  const liberada = (us, key) => { const t = todasLicoes(us); const i = t.findIndex(x => x.key === key); return i <= 0 || t.slice(0, i).every(x => P[lang()].feitas[x.key]); };

  // ---------------------------------------------------------------- exercícios
  const W = id => Object.assign({ id }, T.VOCAB[id]);
  const alvo = (w, L) => L === 'zh' ? w.zh : w.en;
  const fraseById = (us, id) => { for (const u of us) { const f = u.frasesTodas.find(x => x.id === id); if (f) return f; } return null; };
  function distratores(ids, certo, n, campo) {
    const pool = Object.keys(T.VOCAB).filter(id => id !== certo && T.VOCAB[id][campo] && T.VOCAB[id][campo] !== T.VOCAB[certo][campo]);
    const pref = ids.filter(id => pool.includes(id));
    return [...new Set(shuffle(pref).concat(shuffle(pool)).map(id => T.VOCAB[id][campo]))].slice(0, n);
  }
  const pronPalavra = (w, L) => L === 'zh' ? { lang: 'zh', texto: w.zh, pinyin: w.pinyin } : { lang: 'en', texto: w.en };
  const pronFrase = (f, L) => L === 'zh' ? { lang: 'zh', texto: f.text, pinyin: f.pinyin } : { lang: 'en', texto: f.text };
  function exPalavra(id, ids, tipo) {
    const e = exPalavra0(id, ids, tipo); if (e) e.pron = pronPalavra(W(id), lang()); return e;
  }
  function exPalavra0(id, ids, tipo) {
    const L = lang(), w = W(id);
    if (tipo === 'escolha') return { tipo, item: id, enunciado: `Como se diz <b>“${esc(w.pt)}”</b> em ${nomeL(L)}?`, certa: alvo(w, L), ops: shuffle([alvo(w, L)].concat(distratores(ids, id, 3, L))), falar: alvo(w, L) };
    if (tipo === 'reverso') return { tipo, item: id, enunciado: 'O que significa?', grande: alvo(w, L), sub: L === 'zh' ? w.pinyin : '', certa: w.pt, ops: shuffle([w.pt].concat(distratores(ids, id, 3, 'pt'))), audio: alvo(w, L) };
    if (tipo === 'escuta') return { tipo, item: id, enunciado: 'Ouça e escolha o significado', audio: alvo(w, L), auto: true, certa: w.pt, ops: shuffle([w.pt].concat(distratores(ids, id, 3, 'pt'))) };
    if (tipo === 'tons') { const t = T.toneOptions(w.pinyin || ''); if (!t) return null; return { tipo, item: id, enunciado: 'Qual é a pronúncia com os tons certos?', grande: w.zh, sub: w.pt, certa: t.right, ops: t.opts, audio: w.zh }; }
    if (tipo === 'caractere') return { tipo, item: id, enunciado: `Qual é o caractere de <b>${esc(w.pinyin)}</b> (“${esc(w.pt)}”)?`, certa: w.zh, ops: shuffle([w.zh].concat(distratores(ids, id, 3, 'zh'))), hanzi: true, falar: w.zh };
    if (tipo === 'falar') return { tipo, item: id, enunciado: `Fale em ${nomeL(L)}`, grande: alvo(w, L), sub: (L === 'zh' ? w.pinyin + ' · ' : '') + w.pt, audio: alvo(w, L), certa: alvo(w, L), fala: alvo(w, L) };
    if (tipo === 'ditado') return { tipo, item: id, enunciado: L === 'zh' ? 'Ouça e escreva (pinyin com tons, ex.: zhi1 shi, ou caracteres)' : 'Ouça e escreva em inglês', audio: alvo(w, L), auto: true, alvo: { text: alvo(w, L), pinyin: w.pinyin || '' }, certa: L === 'zh' ? `${w.zh} (${w.pinyin})` : w.en };
    if (tipo === 'digitar') return { tipo, item: id, enunciado: L === 'zh' ? `Escreva “${esc(w.pt)}” em pinyin com tons (ex.: zhi1 shi) ou em caracteres` : `Escreva “${esc(w.pt)}” em inglês`, alvo: { text: alvo(w, L), pinyin: w.pinyin || '' }, certa: L === 'zh' ? `${w.zh} (${w.pinyin})` : w.en, falar: alvo(w, L) };
    return null;
  }
  function exPares(ids) {
    const L = lang(), ws = pick(ids, Math.min(4, ids.length)).map(W);
    if (ws.length < 3) return null;
    return { tipo: 'pares', item: null, enunciado: 'Toque nos pares', esq: shuffle(ws.map(w => ({ id: w.id, t: w.pt }))), dir: shuffle(ws.map(w => ({ id: w.id, t: alvo(w, L) }))), feitos: [], sel: null };
  }
  function exFrase(f, us, tipo) {
    const L = lang(), outras = us.flatMap(u => u.frasesTodas).filter(x => x.id !== f.id).flatMap(x => x.tokens).filter(t => /\S/.test(t) && !/^[.?!。？！，,]$/.test(t) && !f.tokens.includes(t));
    const banco = shuffle(f.tokens.filter(t => !/^[.?!。？！，,]$/.test(t)).concat(pick([...new Set(outras)], 2)));
    return { tipo, item: 'f:' + f.id, enunciado: tipo === 'ouvir-montar' ? 'Ouça e monte a frase' : `Monte em ${nomeL(L)}: <b>“${esc(f.pt)}”</b>`, banco: banco.map((t, i) => ({ i, t })), escolhidos: [],
      resposta: f.tokens.filter(t => !/^[.?!。？！，,]$/.test(t)), certa: f.text, audio: tipo === 'ouvir-montar' ? f.text : '', auto: tipo === 'ouvir-montar', falar: f.text, hanzi: L === 'zh', pron: pronFrase(f, L) };
  }
  function exFalarFrase(f) {
    const L = lang();
    return { tipo: 'falar', item: 'f:' + f.id, enunciado: `Fale em ${nomeL(L)}`, grande: f.text, sub: (L === 'zh' && f.pinyin ? f.pinyin + ' · ' : '') + f.pt, audio: f.text, certa: f.text, fala: f.text, pron: pronFrase(f, L) };
  }
  function montarLicao(us, x) {
    const L = lang(), ex = [];
    const fracos = id => (P[L].erros[id] || 0);
    if (x.tipo === 'palavras') {
      x.ids.forEach(id => ex.push(exPalavra(id, x.ids, 'escolha')));
      pick(x.ids, 2).forEach(id => ex.push(exPalavra(id, x.ids, 'escuta')));
      if (L === 'zh') { pick(x.ids, 2).forEach(id => ex.push(exPalavra(id, x.ids, 'tons'))); ex.push(exPalavra(pick(x.ids, 1)[0], x.ids, 'caractere')); }
      else pick(x.ids, 2).forEach(id => ex.push(exPalavra(id, x.ids, 'reverso')));
      ex.push(exPares(x.ids));
      ex.push(exPalavra(pick(x.ids, 1)[0], x.ids, 'falar'));
      ex.push(exPalavra(pick(x.ids, 1)[0], x.ids, 'ditado'));
      ex.push(exPalavra(pick(x.ids, 1)[0], x.ids, 'digitar'));
    } else if (x.tipo === 'frases') {
      x.frases.forEach(fid => { const f = fraseById(us, fid); if (f) ex.push(exFrase(f, us, 'montar')); });
      pick(x.frases, 2).forEach(fid => { const f = fraseById(us, fid); if (f) ex.push(exFrase(f, us, 'ouvir-montar')); });
      pick(x.ids, 2).forEach(id => ex.push(exPalavra(id, x.ids, 'reverso')));
      pick(x.frases, 2).forEach(fid => { const f = fraseById(us, fid); if (f) ex.push(exFalarFrase(f)); });
    } else { // revisão: prioriza o que você mais errou
      const ord = x.ids.slice().sort((a, b) => fracos(b) - fracos(a) || Math.random() - .5).slice(0, 6);
      const tipos = L === 'zh' ? ['escolha', 'escuta', 'tons', 'caractere', 'digitar', 'reverso'] : ['escolha', 'escuta', 'reverso', 'digitar', 'escolha', 'escuta'];
      ord.forEach((id, i) => ex.push(exPalavra(id, x.ids, tipos[i % tipos.length])));
      ex.push(exPares(x.ids));
      pick(x.frases || [], 2).forEach(fid => { const f = fraseById(us, fid); if (f) ex.push(exFrase(f, us, 'montar')); });
      pick(x.frases || [], 1).forEach(fid => { const f = fraseById(us, fid); if (f) ex.push(exFalarFrase(f)); });
      ex.push(exPalavra(pick(ord, 1)[0], x.ids, 'ditado'));
    }
    const lista = ex.filter(Boolean).filter(e => e.tipo !== 'falar' || !(P.semFalaAte > Date.now()));
    const fim = lista.filter(e => e.tipo === 'digitar' || e.tipo === 'ditado');
    return shuffle(lista.filter(e => !fim.includes(e))).concat(fim);
  }
  function licaoPontosFracos(us) {
    const L = lang(), ids = Object.entries(P[L].erros).filter(([k, n]) => n > 0 && T.VOCAB[k] && T.VOCAB[k][L]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k]) => k);
    if (ids.length < 2) return null;
    const tipos = L === 'zh' ? ['escolha', 'tons', 'escuta', 'caractere', 'reverso', 'digitar'] : ['escolha', 'escuta', 'reverso', 'digitar', 'escolha', 'reverso'];
    return ids.map((id, i) => exPalavra(id, ids, tipos[i % tipos.length])).filter(Boolean).concat(ids.length >= 3 ? [exPares(ids)] : []).filter(Boolean);
  }

  // ---------------------------------------------------------------- sessão
  let S = null; // { key, nome, ex, i, total, erros, resposta, estado: 'respondendo'|'certo'|'errado', fim }
  function iniciar(key, nome, ex) {
    if (!ex.length) { T.showToast && T.showToast('Ainda não há exercícios aqui.'); return; }
    S = { lang: lang(), key, nome, ex, i: 0, total: ex.length, errosSessao: 0, resposta: '', estado: 'respondendo', fim: false, erradas: new Set() };
    render(); window.scrollTo(0, 0); autoAudio();
  }
  const ex = () => S.ex[S.i];
  function autoAudio() { const e = S && ex(); if (e && e.auto && e.audio) setTimeout(() => T.speakText(e.audio, lang(), 1), 250); }
  function registrarErro(e) {
    const L = lang(), k = e.item && !String(e.item).startsWith('f:') ? e.item : null;
    if (k) { P[L].erros[k] = (P[L].erros[k] || 0) + 1; save(); }
  }
  function registrarAcerto(e) {
    const L = lang(), k = e.item && !String(e.item).startsWith('f:') ? e.item : null;
    if (k && P[L].erros[k]) { P[L].erros[k] = Math.max(0, P[L].erros[k] - 1); if (!P[L].erros[k]) delete P[L].erros[k]; save(); }
  }
  function verificar() {
    const e = ex(); let ok;
    if (e.tipo === 'digitar' || e.tipo === 'ditado') { const r = T.checkAnswer(S.resposta, e.alvo, lang()); ok = r.status === 'correct' || r.status === 'almost'; S.msg = r.msg; }
    else if (e.tipo === 'montar' || e.tipo === 'ouvir-montar') { const a = e.escolhidos.map(i => e.banco[i].t), b = e.resposta; ok = a.length === b.length && a.every((t, i) => t.toLowerCase() === b[i].toLowerCase()); S.msg = ''; }
    else { ok = S.resposta === e.certa; S.msg = ''; }
    S.estado = ok ? 'certo' : 'errado';
    if (ok) { if (!S.erradas.has(S.i) && !e.repetida) registrarAcerto(e); }
    else {
      S.errosSessao++; registrarErro(e);
      if (!e.repetida) { const c = JSON.parse(JSON.stringify(e)); c.repetida = true; if (c.escolhidos) c.escolhidos = []; if (c.feitos) { c.feitos = []; c.sel = null; } S.ex.push(c); S.total++; }
      S.erradas.add(S.i);
    }
    if (e.falar) T.speakText(e.falar, lang(), 1);
    render();
  }
  // O retorno da resposta pode ficar abaixo da tela (sobretudo com "Como pronunciar" aberto): rola até o Continuar.
  function mostrarContinuar() {
    const b = document.querySelector('#main-content .tl-fb [data-tl="continuar"]');
    if (b && b.scrollIntoView) b.scrollIntoView({ block: 'end', behavior: 'smooth' });
  }
  function continuar() {
    S.i++; S.resposta = ''; S.estado = 'respondendo'; S.msg = ''; S.fala = null; S.tentativas = 0;
    if (S.i >= S.ex.length) concluir(); else { render(); window.scrollTo(0, 0); autoAudio(); }
  }
  function concluir() {
    const L = lang(), perfeita = S.errosSessao === 0, xp = XP_LICAO + (perfeita ? XP_PERFEITA : 0);
    if (S.key) { const f = P[L].feitas[S.key] || { vezes: 0 }; P[L].feitas[S.key] = { vezes: f.vezes + 1, data: hoje(), perfeita: f.perfeita || perfeita }; }
    somarDia(xp);
    T.addXP(xp, null);
    S.fim = { xp, perfeita }; render(); window.scrollTo(0, 0);
  }

  // ---------------------------------------------------------------- telas
  function anel(pct) {
    const r = 22, c = 2 * Math.PI * r, d = Math.max(0, Math.min(1, pct)) * c;
    return `<svg class="tl-anel" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="${r}" class="tl-anel-f"/><circle cx="28" cy="28" r="${r}" class="tl-anel-p" stroke-dasharray="${d} ${c}" transform="rotate(-90 28 28)"/></svg>`;
  }
  function viewTrilha() {
    const us = unidades(), L = lang(), cur = atual(us), xh = xpHoje();
    const streak = T.state.lastDay === hoje() || T.state.lastDay === dstr(Date.now() - 864e5) ? (T.state.streak || 0) : 0;
    const fracos = Object.values(P[L].erros).filter(n => n > 0).length;
    const devidas = [...new Set(T.LESSONS.flatMap(l => l.vocab || []))].filter(id => T.VOCAB[id] && T.VOCAB[id][L] && T.isDue(id, L)).length;
    let k = 0;
    // P2 (20/12/2026): unidades agrupadas por módulo do currículo, com o progresso de cada unidade.
    const MODS = ((window.UP_CURRICULO || {}).modulos || []), nomeMod = c => { const m = MODS.find(x => x.codigo === c); return m ? m.titulo : ''; };
    let modAnt = '';
    const cabMod = u => { const m = (u.cod || '').slice(0, 3); if (!m || m === modAnt) return ''; modAnt = m;
      return `<h3 class="tl-mod" data-mod="${esc(m)}"><small>Módulo ${esc(m.slice(1))}</small>${esc(nomeMod(m))}</h3>`; };
    const progU = u => { const f = u.licoes.filter(x => P[L].feitas[x.key]).length; return `${f} de ${u.licoes.length} concluídas`; };
    const caminho = us.map(u => cabMod(u) + `<div class="tl-unid"><div class="tl-banner ${L}"><small>${esc(u.cod || 'Unidade')}</small><b>${esc(u.titulo)}</b><span>${u.palavras.length} palavras · ${u.frasesTodas.length} frases · ${progU(u)}</span><div class="tl-guia-bts">${window.__pron ? `<button class="tl-guia-btn" data-tl="guia" data-v="${esc(u.id)}">🗣 Como pronunciar</button>` : ''}${L === 'zh' && window.__escrita ? `<button class="tl-guia-btn" data-tl="escrita" data-v="${esc(u.id)}">✍️ Como escrever</button>` : ''}</div></div>
      <div class="tl-nos">${u.licoes.map(x => {
        const feita = P[L].feitas[x.key], lib = liberada(us, x.key), eAtual = cur && cur.key === x.key, off = ['0', '42px', '64px', '42px', '0', '-42px', '-64px', '-42px'][k++ % 8];
        const cls = feita ? 'feita' : eAtual ? 'atual' : lib ? 'livre' : 'bloq';
        const icone = feita ? (feita.perfeita ? '★' : '✓') : x.tipo === 'revisao' ? '◆' : x.tipo === 'frases' ? '“”' : String(x.n);
        return `<div class="tl-no-w${eAtual ? ' tem-comecar' : ''}" style="transform:translateX(${off})">${eAtual ? '<span class="tl-comecar">Começar</span>' : ''}
          <button class="tl-no ${cls} ${L}" data-tl="licao" data-v="${esc(x.key)}" ${lib ? '' : 'disabled'} aria-label="${esc(u.cod)} ${esc(x.nome)}${feita ? ', concluída' : lib ? '' : ', bloqueada'}">${icone}</button>
          <small>${esc(x.nome)}</small></div>`;
      }).join('')}</div></div>`).join('');
    return `<div class="tl-topo">
        <div class="tl-stat"><span class="tl-fogo">${streak}</span><small>dias seguidos</small></div>
        <div class="tl-stat tl-meta">${anel(xh / P.meta)}<div><b>${xh}/${P.meta} XP</b><small>meta de hoje</small></div></div>
        <div class="tl-stat"><b>${T.state.xp}</b><small>XP total</small></div></div>
      ${devidas ? `<button class="tl-fracos tl-revisar" data-tl="tela" data-v="vocab"><b>Revisar ${devidas} palavra${devidas > 1 ? 's' : ''}</b><span>Está na hora de lembrar em ${nomeL(L)}. Depois vêm palavras novas.</span></button>` : ''}
      ${fracos >= 2 ? `<button class="tl-fracos" data-tl="fracos"><b>Treinar pontos fracos</b><span>${fracos} palavras que você errou em ${nomeL(L)}</span></button>` : ''}
      <div class="tl-caminho">${caminho || '<p class="es-muted es-center">Ainda não há aulas de idiomas.</p>'}</div>
      <div class="es-card tl-mais"><h3 class="es-h3">Praticar mais</h3><div class="up-tu-bts">
        <button class="es-btn es-ghost es-sm" data-tl="tela" data-v="vocab">Revisar palavras</button>
        <button class="es-btn es-ghost es-sm" data-tl="tela" data-v="lessons">Aulas, textos e filmes</button></div></div>
      <details class="es-card es-details tl-ajustes"><summary>Meta diária e como funciona</summary>
        <div class="es-chips">${METAS.map(m => `<button class="es-chip ${P.meta === m ? 'on' : ''}" data-tl="meta" data-v="${m}">${m} XP</button>`).join('')}</div>
        <p class="es-muted">Cada lição tem de 8 a 12 exercícios curtos e vale ${XP_LICAO} XP (mais ${XP_PERFEITA} se não errar). O que você erra volta no fim da lição e entra no treino de pontos fracos. A revisão de cada unidade dá prioridade às palavras mais erradas.</p>
        <p class="es-muted">XP e dias seguidos medem a prática de idioma. Não indicam domínio acadêmico (D0–D5) da unidade.</p></details>`;
  }
  let G = null; // unidade aberta no guia de pronúncia
  function viewGuia() {
    const L = lang(), u = unidades().find(x => x.id === G); if (!u) { G = null; return viewTrilha(); }
    const item = (titulo, sub, alvo) => `<details class="es-card es-details pr-item"><summary><span class="${L === 'zh' ? 'hanzi-font' : ''}">${esc(titulo)}</span> <small>${esc(sub)}</small></summary>${window.__pron.html(alvo, { semTitulo: true })}</details>`;
    return `<div class="tl-barra"><button class="tl-x" data-tl="guia-fechar" aria-label="Voltar">←</button><b>Como pronunciar · ${esc(u.cod)}</b></div>
      <p class="es-muted">Toque numa palavra ou frase para ver como produzir os sons. A escrita em português é uma aproximação: ouça o áudio (normal e devagar) e repita em voz alta.${L === 'zh' ? ' A cor de cada sílaba mostra o tom.' : ' A parte em negrito é a sílaba forte.'}</p>
      <h3 class="pr-h">Palavras</h3>${u.palavras.map(id => { const w = W(id); return item(alvo(w, L), (L === 'zh' ? w.pinyin + ' · ' : '') + w.pt, pronPalavra(w, L)); }).join('')}
      ${u.frasesTodas.length ? `<h3 class="pr-h">Frases</h3>${u.frasesTodas.map(f => item(f.text, (L === 'zh' && f.pinyin ? f.pinyin + ' · ' : '') + f.pt, pronFrase(f, L))).join('')}` : ''}`;
  }
  function opcoes(e) {
    const resp = S.estado !== 'respondendo';
    return `<div class="tl-ops">${e.ops.map(o => {
      let c = 'tl-op'; if (S.resposta === o) c += ' sel'; if (resp && o === e.certa) c += ' ok'; else if (resp && S.resposta === o) c += ' erro';
      return `<button class="${c} ${e.hanzi || (lang() === 'zh' && (e.tipo === 'escolha')) ? 'hanzi-font tl-hz' : ''}" data-tl="op" data-v="${esc(o)}" ${resp ? 'disabled' : ''}>${esc(o)}</button>`;
    }).join('')}</div>`;
  }
  function corpo(e) {
    const L = lang(), resp = S.estado !== 'respondendo';
    const audioBtn = e.audio ? `<button class="tl-som ${e.auto ? 'grande' : ''}" data-tl="som" aria-label="Ouvir">🔊</button>${e.auto ? '<button class="tl-som lento" data-tl="som-lento" aria-label="Ouvir devagar">🐢</button>' : ''}` : '';
    if (['escolha', 'reverso', 'escuta', 'tons', 'caractere'].includes(e.tipo)) {
      return `${e.grande ? `<div class="tl-grande"><span class="${L === 'zh' ? 'hanzi-font' : ''}">${esc(e.grande)}</span>${e.sub ? `<small>${esc(e.sub)}</small>` : ''}${audioBtn}</div>` : audioBtn ? `<div class="tl-sons">${audioBtn}</div>` : ''}${opcoes(e)}`;
    }
    if (e.tipo === 'falar') return viewFalar(e, audioBtn);
    if (e.tipo === 'ditado') return `${audioBtn ? `<div class="tl-sons">${audioBtn}</div>` : ''}<input class="es-input tl-digitar" id="tl-in" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(S.resposta)}" ${resp ? 'disabled' : ''} placeholder="Escreva o que ouviu">`;
    if (e.tipo === 'digitar') return `<input class="es-input tl-digitar" id="tl-in" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(S.resposta)}" ${resp ? 'disabled' : ''} placeholder="Digite aqui">`;
    if (e.tipo === 'montar' || e.tipo === 'ouvir-montar') {
      const usados = new Set(e.escolhidos);
      return `${audioBtn ? `<div class="tl-sons">${audioBtn}</div>` : ''}<div class="tl-linha">${e.escolhidos.map((bi, j) => `<button class="tl-ficha ${e.hanzi ? 'hanzi-font' : ''}" data-tl="tirar" data-v="${j}" ${resp ? 'disabled' : ''}>${esc(e.banco[bi].t)}</button>`).join('') || '<span class="tl-vazio">Toque nas palavras abaixo</span>'}</div>
        <div class="tl-banco">${e.banco.map(b => `<button class="tl-ficha ${e.hanzi ? 'hanzi-font' : ''} ${usados.has(b.i) ? 'usada' : ''}" data-tl="por" data-v="${b.i}" ${usados.has(b.i) || resp ? 'disabled' : ''}>${esc(b.t)}</button>`).join('')}</div>`;
    }
    if (e.tipo === 'pares') {
      const col = (lado, arr) => arr.map(x => { const f = e.feitos.includes(x.id), s = e.sel && e.sel.lado === lado && e.sel.id === x.id;
        return `<button class="tl-par ${f ? 'feito' : ''} ${s ? 'sel' : ''} ${lado === 'dir' && L === 'zh' ? 'hanzi-font tl-hz' : ''}" data-tl="par" data-lado="${lado}" data-v="${esc(x.id)}" ${f ? 'disabled' : ''}>${esc(x.t)}</button>`; }).join('');
      return `<div class="tl-pares"><div>${col('esq', e.esq)}</div><div>${col('dir', e.dir)}</div></div>`;
    }
    return '';
  }
  // ---------------------------------------------------------------- fala (microfone)
  const REC = T.SpeechRecognitionAPI;
  let recAtivo = null;
  function viewFalar(e, audioBtn) {
    const f = S.fala || {}, resp = S.estado !== 'respondendo', L = lang();
    const cartao = `<div class="tl-grande"><span class="${L === 'zh' ? 'hanzi-font' : ''}">${esc(e.grande)}</span>${e.sub ? `<small>${esc(e.sub)}</small>` : ''}${audioBtn}</div>`;
    if (!REC) return cartao + `<p class="es-muted tl-c">Este navegador não reconhece fala. Ouça o modelo, repita em voz alta duas ou três vezes e avalie você mesmo.</p>
      ${resp ? '' : '<div class="lb-auto"><button class="tl-btn errado" data-tl="auto-nao">Preciso treinar</button><button class="tl-btn certo" data-tl="auto-ok">Falei bem</button></div>'}`;
    return cartao + `${resp ? '' : `<button class="tl-mic ${S.ouvindo ? 'on' : ''}" data-tl="mic" aria-label="${S.ouvindo ? 'Parar' : 'Toque e fale'}">🎤<span>${S.ouvindo ? 'Ouvindo… fale agora' : f.texto ? 'Tentar de novo' : 'Toque e fale'}</span></button>`}
      ${f.texto ? `<div class="tl-ouvi"><small>O app entendeu:</small><b class="${L === 'zh' ? 'hanzi-font' : ''}">${esc(f.texto)}</b><span>${f.pct}% parecido</span></div>` : ''}
      ${!resp && f.texto && f.pct < 70 ? '<p class="es-muted tl-c">Ouça o modelo devagar (🐢) e tente de novo, imitando o ritmo.</p>' : ''}`;
  }
  function ouvir() {
    if (!REC) return;
    if (recAtivo) { try { recAtivo.stop(); } catch (er) {} return; }
    const e = ex(), L = lang();
    try {
      T.stopAllAudio && T.stopAllAudio();
      const rec = new REC(); recAtivo = rec;
      rec.lang = L === 'zh' ? 'zh-CN' : 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
      rec.onstart = () => { S.ouvindo = true; render(); };
      rec.onresult = ev => {
        let best = { pct: -1, texto: '' }; const res = ev.results[0];
        for (let i = 0; i < res.length; i++) { const sim = T.computeSimilarity(e.fala, res[i].transcript, L); if (sim.pct > best.pct) best = { pct: sim.pct, texto: res[i].transcript }; }
        resultadoFala(best);
      };
      rec.onerror = ev => { T.showToast && T.showToast(ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'Microfone bloqueado. Libere o microfone nas configurações do navegador.' : ev.error === 'no-speech' ? 'Não ouvi nada. Fale logo depois de tocar.' : 'Não consegui captar o áudio. Tente de novo.'); };
      rec.onend = () => { recAtivo = null; if (S) { S.ouvindo = false; render(); } };
      rec.start();
    } catch (er) { recAtivo = null; T.showToast && T.showToast('Microfone indisponível aqui.'); }
  }
  function resultadoFala(best) {
    if (!S || S.fim) return;
    const e = ex();
    S.fala = best; S.tentativas = (S.tentativas || 0) + 1;
    if (best.pct >= 70) { S.estado = 'certo'; if (!S.erradas.has(S.i)) registrarAcerto(e); }
    else if (S.tentativas >= 3) { S.estado = 'errado'; S.errosSessao++; S.erradas.add(S.i); }
    render();
  }
  function podeVerificar(e) {
    if (e.tipo === 'pares') return false;
    if (e.tipo === 'montar' || e.tipo === 'ouvir-montar') return e.escolhidos.length > 0;
    return !!String(S.resposta).trim();
  }
  function viewSessao() {
    if (S.fim) {
      return `<div class="tl-fim"><div class="tl-fim-ic">${S.fim.perfeita ? '★' : '✓'}</div><h2>${S.fim.perfeita ? 'Lição perfeita!' : 'Lição concluída!'}</h2>
        <div class="tl-fim-st"><div><b>+${S.fim.xp}</b><small>XP</small></div><div><b>${Math.max(0, Math.round((S.total - S.errosSessao) / S.total * 100))}%</b><small>acertos</small></div><div><b>${xpHoje()}/${P.meta}</b><small>meta de hoje</small></div></div>
        <p class="es-muted">${S.errosSessao ? `${S.errosSessao} erro(s): essas palavras voltam no treino de pontos fracos.` : 'Nenhum erro.'}</p>
        <button class="tl-btn" data-tl="sair">Continuar</button></div>`;
    }
    const e = ex(), resp = S.estado !== 'respondendo', pct = Math.round(S.i / S.total * 100);
    const rodape = resp
      ? `<div class="tl-fb ${S.estado}"><b>${S.estado === 'certo' ? (S.msg && /Quase/.test(S.msg) ? 'Quase! Conta como certo.' : 'Muito bem!') : e.tipo === 'falar' ? 'Vamos treinar mais esta:' : 'Resposta certa:'}</b>${S.estado === 'errado' || (S.msg && /Quase/.test(S.msg)) ? `<span class="${lang() === 'zh' ? 'hanzi-font' : ''}">${esc(e.certa)}</span>` : ''}${S.estado === 'errado' && !e.repetida && e.tipo !== 'falar' ? '<small>Ela volta no fim da lição.</small>' : ''}${e.pron && window.__pron ? `<details class="pr-det"${S.estado === 'errado' ? ' open' : ''}><summary>Como pronunciar</summary>${window.__pron.html(e.pron, { semTitulo: true })}</details>` : ''}<button class="tl-btn ${S.estado}" data-tl="continuar">Continuar</button></div>`
      : e.tipo === 'falar' ? `<div class="tl-rod"><button class="tl-pular" data-tl="pular-fala">Não posso falar agora</button></div>`
      : `<div class="tl-rod"><button class="tl-btn" data-tl="verificar" ${podeVerificar(e) ? '' : 'disabled'}>${e.tipo === 'pares' ? 'Forme os pares' : 'Verificar'}</button></div>`;
    return `<div class="tl-sessao"><div class="tl-barra"><button class="tl-x" data-tl="sair" aria-label="Sair da lição">✕</button><div class="tl-prog"><i style="width:${pct}%"></i></div></div>
      ${e.repetida ? '<p class="tl-rep">Erro anterior: tente de novo</p>' : ''}<p class="tl-enun">${e.enunciado}</p>${corpo(e)}${rodape}</div>`;
  }
  function render(main) {
    main = main || document.getElementById('main-content');
    if (S && S.lang !== lang()) S = null; // trocou de idioma no meio da lição
    if (!S && window.__escrita && window.__escrita.aberto()) {
      if (lang() === 'zh') { focoLicao(false); window.__escrita.render(main); const lr0 = document.getElementById('lesson-row'); if (lr0) lr0.style.display = 'none'; return; }
      window.__escrita.fechar();
    }
    main.innerHTML = S ? viewSessao() : G ? viewGuia() : viewTrilha();
    focoLicao(!!S);
    if (S && !S.fim && S.estado !== 'respondendo') mostrarContinuar();
    const lr = document.getElementById('lesson-row'); if (lr) lr.style.display = 'none';
    const inp = document.getElementById('tl-in'); if (inp && S && S.estado === 'respondendo') inp.focus();
  }

  // Durante a lição só aparece a lição: some a barra de baixo e o seletor de idioma (trocar de idioma
  // no meio descartava a lição sem aviso). Para sair, o ✕ continua pedindo confirmação.
  function focoLicao(on) { document.body.classList.toggle('up-licao', on); }

  // Telas abertas de dentro da Trilha: vocab (revisar palavras) e lessons (aulas e recomendações). Cada uma volta com "← Trilha".
  const VOLTAR = '<button type="button" class="es-btn es-ghost es-sm up-voltar" data-tl-tela="trilha">← Trilha</button>';
  function irTela(tela) {
    T.stopAllAudio && T.stopAllAudio();
    if (tela === 'vocab') { T.state.activeLessonId = 'all'; if (window.__revisar) window.__revisar.reiniciar(); }
    T.state.activeTab = tela; T.renderMain(); window.scrollTo(0, 0);
  }
  // Tocar em Idiomas, na barra, estando em Idiomas: volta à Trilha. No meio de uma lição não faz nada, para não perdê-la.
  function inicio() {
    if (S || (window.__libras && window.__libras.ativo())) return;
    G = null; if (window.__escrita) window.__escrita.fechar();
    irTela('trilha');
  }

  // ---------------------------------------------------------------- eventos
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-tl-tela]'); if (b) irTela(b.dataset.tlTela); });
  const main = document.getElementById('main-content');
  main.addEventListener('click', ev => {
    if (T.state.activeTab !== 'trilha') return;
    const el = ev.target.closest('[data-tl]'); if (!el) return;
    const a = el.dataset.tl, us = unidades();
    if (a === 'licao') { G = null; const x = todasLicoes(us).find(y => y.key === el.dataset.v); if (x && liberada(us, x.key)) iniciar(x.key, `${x.unidade.cod} · ${x.nome}`, montarLicao(us, x)); }
    else if (a === 'tela') irTela(el.dataset.v);
    else if (a === 'fracos') { const e = licaoPontosFracos(us); if (e) iniciar(null, 'Pontos fracos', e); }
    else if (a === 'escrita') { G = null; window.__escrita.abrir(el.dataset.v); }
    else if (a === 'guia') { G = el.dataset.v; render(); window.scrollTo(0, 0); }
    else if (a === 'guia-fechar') { G = null; render(); window.scrollTo(0, 0); }
    else if (a === 'meta') { P.meta = +el.dataset.v; save(); render(); }
    else if (a === 'sair') { if (recAtivo) { try { recAtivo.abort(); } catch (er) {} } if (S && !S.fim && S.i > 0 && !confirm('Sair da lição? O progresso desta lição não será salvo.')) return; T.stopAllAudio && T.stopAllAudio(); S = null; render(); window.scrollTo(0, 0); }
    else if (!S) return;
    else if (a === 'op') { S.resposta = el.dataset.v; const e = ex(); if (e.tipo === 'escolha' && lang() === 'zh' || e.tipo === 'caractere') T.speakText(el.dataset.v, lang(), 1); render(); }
    else if (a === 'som') T.speakText(ex().audio, lang(), 1);
    else if (a === 'som-lento') T.speakText(ex().audio, lang(), 0.6);
    else if (a === 'por') { const e = ex(); e.escolhidos.push(+el.dataset.v); T.speakText(e.banco[+el.dataset.v].t, lang(), 1); render(); }
    else if (a === 'tirar') { ex().escolhidos.splice(+el.dataset.v, 1); render(); }
    else if (a === 'par') {
      const e = ex(), lado = el.dataset.lado, id = el.dataset.v;
      if (lado === 'dir') T.speakText(e.dir.find(x => x.id === id).t, lang(), 1);
      if (!e.sel || e.sel.lado === lado) { e.sel = { lado, id }; render(); return; }
      if (e.sel.id === id) { e.feitos.push(id); e.sel = null; registrarAcerto({ item: id }); if (e.feitos.length === e.esq.length) { S.estado = 'certo'; S.resposta = 'ok'; } render(); }
      else { e.sel = null; S.errosSessao++; registrarErro({ item: id }); el.classList.add('tremer'); T.showToast && T.showToast('Esse par não combina.'); setTimeout(render, 350); }
    }
    else if (a === 'verificar') verificar();
    else if (a === 'mic') ouvir();
    else if (a === 'auto-ok' || a === 'auto-nao') { const e = ex(); S.fala = null; if (a === 'auto-ok') { S.estado = 'certo'; registrarAcerto(e); } else { S.estado = 'errado'; S.errosSessao++; S.erradas.add(S.i); } render(); }
    else if (a === 'pular-fala') { P.semFalaAte = Date.now() + 15 * 60e3; save(); if (recAtivo) { try { recAtivo.abort(); } catch (er) {} }
      const resto = S.ex.slice(S.i + 1).filter(x => x.tipo !== 'falar'); S.ex = S.ex.slice(0, S.i).concat(resto); S.total = S.ex.length; S.i--; T.showToast && T.showToast('Sem exercícios de fala pelos próximos 15 minutos.'); continuar(); }
    else if (a === 'continuar') continuar();
  });
  main.addEventListener('input', ev => { if (T.state.activeTab === 'trilha' && S && ev.target.id === 'tl-in') { S.resposta = ev.target.value; const b = main.querySelector('[data-tl="verificar"]'); if (b) b.disabled = !S.resposta.trim(); } });
  main.addEventListener('keydown', ev => { if (T.state.activeTab === 'trilha' && S && ev.key === 'Enter' && ev.target.id === 'tl-in' && S.resposta.trim()) { ev.preventDefault(); verificar(); } });

  if (['listen', 'speak', 'write'].includes(T.state.activeTab)) T.state.activeTab = 'trilha';
  window.__trilha = { VOLTAR, irTela, inicio, render: m => render(m), somarDia, testeFala: pct => resultadoFala({ pct, texto: '(teste)' }), sair: () => { S = null; G = null; }, get sessao() { return S; }, P, unidades, montarLicao: (key) => { const us = unidades(); const x = todasLicoes(us).find(y => y.key === key); return montarLicao(us, x); } };
  if (T.state.activeTab === 'trilha') T.renderMain();
})();
