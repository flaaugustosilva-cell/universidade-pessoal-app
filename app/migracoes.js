// Universidade Pessoal — migrações do registro da Universidade (funções puras, testadas em Node).
// Regras (Fase 1, aprovadas em 11/12/2026): copiar antes, validar antes de substituir, nunca sobrescrever em
// conflito, manter a correspondência entre IDs antigos e novos, poder repetir sem efeito (idempotente).
(function (g) {
  'use strict';
  const ESQUEMA_ATUAL = 2;
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  // Quantas chaves do registro ainda usam IDs antigos da tabela.
  function pendentesIds(estado, tabela) {
    const mapa = (tabela && tabela.mapa) || {};
    return Object.keys((estado && estado.srs) || {}).filter(k => Object.prototype.hasOwnProperty.call(mapa, k)).length;
  }

  // srsConflitos: { idAntigo: [ { valor, idNovo, em, origem, existenteNoIdNovo } ] }. Aceita o formato de um item só.
  function normalizarConflitos(c) {
    const out = {};
    for (const [k, v] of Object.entries(c && typeof c === 'object' ? c : {})) out[k] = (Array.isArray(v) ? v : [v]).map(x => Object.assign({}, x));
    return out;
  }

  // Esquema 1 → 2: cartões passam de IDs por posição/texto para IDs permanentes.
  // Retorna { estado, relatorio } sem alterar o objeto recebido.
  function idsPermanentes(estadoOriginal, tabela, agora) {
    const estado = JSON.parse(JSON.stringify(estadoOriginal || {}));
    const mapa = (tabela && tabela.mapa) || {};
    const srs = estado.srs && typeof estado.srs === 'object' ? estado.srs : {};
    const novo = {}, conflitos = normalizarConflitos(estado.srsConflitos);
    const em = agora || new Date().toISOString();
    let convertidos = 0, nConflitos = 0;
    // Primeiro as chaves que não mudam (já novas ou desconhecidas), para que tenham precedência.
    for (const [k, v] of Object.entries(srs)) if (!Object.prototype.hasOwnProperty.call(mapa, k)) novo[k] = v;
    for (const [k, v] of Object.entries(srs)) {
      if (!Object.prototype.hasOwnProperty.call(mapa, k)) continue;
      const n = mapa[k];
      if (Object.prototype.hasOwnProperty.call(novo, n)) {
        // Conflito: já existe progresso no ID novo. Não sobrescreve; guarda o antigo à parte, numa lista por ID antigo
        // (reversões sucessivas podem gerar versões diferentes do mesmo cartão). Versão idêntica já guardada não duplica.
        if (!igual(novo[n], v)) {
          const lista = conflitos[k] = conflitos[k] || [];
          if (!lista.some(c => igual(c.valor, v))) { lista.push({ valor: v, idNovo: n, em, origem: 'ids-permanentes v' + ((tabela && tabela.versao) || 0), existenteNoIdNovo: novo[n] }); nConflitos++; }
        }
      } else { novo[n] = v; convertidos++; }
    }
    estado.srs = novo;
    if (Object.keys(conflitos).length) estado.srsConflitos = conflitos;
    const relatorio = { de: estadoOriginal && estadoOriginal.esquema || 1, para: ESQUEMA_ATUAL, tabela: (tabela && tabela.versao) || 0,
      convertidos, conflitos: nConflitos, em };
    if (convertidos || nConflitos || (estado.esquema || 1) < ESQUEMA_ATUAL)
      estado.migracoes = (estado.migracoes || []).concat([Object.assign({ tipo: 'ids-permanentes' }, relatorio)]);
    estado.esquema = Math.max(estado.esquema || 1, ESQUEMA_ATUAL);
    return { estado, relatorio };
  }

  // Confere que nada se perdeu: todo valor de srs antigo está no novo (no ID novo, no mesmo ID ou nos conflitos)
  // e que os demais campos não mudaram.
  function validarIds(antes, depois, tabela) {
    const erros = [], mapa = (tabela && tabela.mapa) || {};
    const a = (antes && antes.srs) || {}, d = (depois && depois.srs) || {}, c = (depois && depois.srsConflitos) || {};
    for (const [k, v] of Object.entries(a)) {
      const alvo = Object.prototype.hasOwnProperty.call(mapa, k) ? mapa[k] : k;
      const ok = igual(d[alvo], v) || (Array.isArray(c[k]) && c[k].some(x => igual(x.valor, v)));
      if (!ok) erros.push('cartão sem correspondência: ' + k);
    }
    // Conflitos e histórico anteriores nunca se perdem.
    const ca = normalizarConflitos(antes && antes.srsConflitos), cd = normalizarConflitos(depois && depois.srsConflitos);
    for (const [k, lista] of Object.entries(ca)) for (const x of lista)
      if (!(cd[k] || []).some(y => igual(y, x))) erros.push('conflito anterior perdido: ' + k);
    const ma = (antes && antes.migracoes) || [], md = (depois && depois.migracoes) || [];
    if (md.length < ma.length || !ma.every((x, i) => igual(x, md[i]))) erros.push('histórico de migrações alterado');
    for (const k of Object.keys(antes || {})) {
      if (['srs', 'srsConflitos', 'migracoes', 'esquema'].includes(k)) continue;
      if (!igual(antes[k], depois[k])) erros.push('campo alterado: ' + k);
    }
    try { JSON.parse(JSON.stringify(depois)); } catch (e) { erros.push('não serializa'); }
    return erros;
  }

  // 10/12/2026: a antiga Aula 001 virou M01.U01–U03 (Etapa n = M01.U0n). Renomeia os registros sem perder progresso.
  // Altera o objeto recebido (como fazia em app/universidade.js) e devolve true se algo mudou.
  // Usada na abertura do app e na restauração de backups antigos.
  function aula001(S, agora) {
    const M = { 'u001-e1': 'M01.U01:b1', 'u001-e2': 'M01.U02:b1', 'u001-e3': 'M01.U03:b1' };
    let mudou = false;
    const ren = (obj, f) => { if (!obj || typeof obj !== 'object') return; Object.keys(obj).forEach(k => { const n = f(k); if (n !== k) { if (!(n in obj)) obj[n] = obj[k]; delete obj[k]; mudou = true; } }); };
    ren(S.srs, k => { const m = /^q:(u001-e\d):(\d+)$/.exec(k); return m && M[m[1]] ? `q:${M[m[1]]}:${m[2]}` : k; });
    ren(S.pratica, k => M[k] || k);
    ren(S.mapas, k => M[k] || k);
    if (M[S.filtro]) { S.filtro = M[S.filtro]; mudou = true; }
    if (S.contrib && S.contrib['AULA-001']) { (S.contrib['M01.U01'] = S.contrib['M01.U01'] || []).push(...S.contrib['AULA-001']); delete S.contrib['AULA-001']; mudou = true; }
    if (mudou) S.migracoes = (S.migracoes || []).concat([{ em: agora || new Date().toISOString(), de: 'Aula 001', para: 'M01.U01–U03' }]);
    return mudou;
  }

  g.UPMigracoes = { ESQUEMA_ATUAL, idsPermanentes, validarIds, pendentesIds, aula001 };
})(typeof window !== 'undefined' ? window : globalThis);
