// Universidade Pessoal — núcleo de gravação dos dados do estudante (Fase 1, PR 1).
// Usado por todas as áreas (Universidade, Idiomas, Trilha, Libras, Recomendações).
//
// Regras:
// 1. Dado ilegível nunca é sobrescrito. A chave fica bloqueada para gravação e o app tenta guardar uma
//    cópia exata em "up_quarentena:<chave>:<data>". Só depois de conferir que a cópia é idêntica a chave
//    é liberada. Se a cópia falhar, a chave continua bloqueada e o original fica onde está.
// 2. Falha de gravação não é mais silenciosa: aparece um aviso na tela, uma vez por chave e sessão.
// 3. Se a leitura falhar (armazenamento indisponível), a chave também fica bloqueada: não se grava por cima
//    de um registro que não foi lido.
// 4. Antes de mudar o formato de um registro, guardarCopia() faz uma cópia conferida em "up_pre_migracao:...".
// 5. Nada aqui apaga dados. Quarentenas só saem do aparelho por decisão do estudante (ainda não há botão).
// Funciona sem DOM (para os testes em Node): sem "document", só registra os problemas.
(function (g) {
  'use strict';
  const PREFIXO_QUARENTENA = 'up_quarentena:';
  const bloqueadas = new Set();
  const travadas = new Set(); // bloqueio que nenhuma leitura libera (ex.: restauração incompleta)
  const problemas = [];
  const avisadas = new Set();
  let congelado = false; // depois de restaurar um backup: nada mais é gravado até recarregar

  const storagePadrao = () => { try { return g.localStorage; } catch (e) { return null; } };
  const agora = () => new Date().toISOString();

  function registrar(p) {
    p.em = agora();
    problemas.push(p);
    avisar(p);
  }

  // Lê uma chave JSON. Retorna { estado, valor, bruto, quarentena, erro }.
  // estado: 'vazio' | 'ok' | 'ilegivel' | 'indisponivel'
  function ler(chave, storage) {
    const st = storage || storagePadrao();
    let bruto;
    try { if (!st) throw new Error('armazenamento indisponível'); bruto = st.getItem(chave); }
    catch (e) {
      // Não foi possível ler: o que está gravado é desconhecido, então nada pode ser gravado por cima nesta sessão.
      bloqueadas.add(chave);
      registrar({ tipo: 'indisponivel', chave, erro: String(e && e.message || e) });
      return { estado: 'indisponivel', erro: e };
    }
    if (bruto === null || bruto === undefined) return { estado: 'vazio' };
    let valor, erro = null;
    try {
      valor = JSON.parse(bruto);
      if (!valor || typeof valor !== 'object' || Array.isArray(valor)) erro = new Error('o registro não é um objeto JSON');
    } catch (e) { erro = e; }
    if (!erro) return { estado: 'ok', valor, bruto };
    // Ilegível: bloquear antes de qualquer outra coisa, para nada gravar por cima.
    bloqueadas.add(chave);
    const quarentena = copiarParaQuarentena(chave, bruto, st);
    if (quarentena && !travadas.has(chave)) bloqueadas.delete(chave); // há cópia conferida: a chave pode voltar a ser usada
    registrar({ tipo: 'ilegivel', chave, quarentena, bruto, erro: String(erro.message || erro) });
    return { estado: 'ilegivel', bruto, quarentena, erro };
  }

  const copiarParaQuarentena = (chave, bruto, st) => guardarCopia(PREFIXO_QUARENTENA, chave, bruto, st);

  // Guarda uma cópia exata de "bruto" em "<prefixo><chave>:<data>" e confere. Retorna o nome ou null.
  // Se já existe uma cópia idêntica com o mesmo prefixo (o app foi reaberto no meio do caminho), reaproveita.
  function guardarCopia(prefixo, chave, bruto, storage) {
    const st = storage || storagePadrao();
    if (!st || typeof bruto !== 'string') return null;
    try { for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && k.startsWith(prefixo + chave + ':') && st.getItem(k) === bruto) return k; } } catch (e) {}
    const nome = prefixo + chave + ':' + agora();
    try {
      st.setItem(nome, bruto);
      if (st.getItem(nome) === bruto) return nome;
    } catch (e) { /* sem espaço ou bloqueado: a chave original continua bloqueada e intacta */ }
    return null;
  }

  // Grava um objeto como JSON. Retorna true se gravou; false se a chave está bloqueada ou a gravação falhou.
  function gravar(chave, valor, storage) {
    if (congelado) return false;
    if (bloqueadas.has(chave)) {
      // Um aviso por chave basta: se a leitura já avisou (ilegível ou indisponível), não repete.
      if (!avisadas.has('bloq:' + chave) && !avisadas.has('ilegivel:' + chave) && !avisadas.has('indisponivel:' + chave) && !avisadas.has('migracao:' + chave)) registrar({ tipo: 'bloqueada', chave });
      return false;
    }
    const st = storage || storagePadrao();
    try {
      if (!st) throw new Error('armazenamento indisponível');
      st.setItem(chave, JSON.stringify(valor));
      return true;
    } catch (e) {
      registrar({ tipo: 'gravacao', chave, erro: String(e && (e.name || e.message) || e) });
      return false;
    }
  }

  // Lista as cópias em quarentena (nome e tamanho), sem lê-las por inteiro.
  function quarentenas(storage) {
    const st = storage || storagePadrao(), out = [];
    try { for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && k.startsWith(PREFIXO_QUARENTENA)) out.push({ nome: k, tamanho: (st.getItem(k) || '').length }); } } catch (e) {}
    return out.sort((a, b) => a.nome.localeCompare(b.nome));
  }

  // ---------------------------------------------------------------- aviso na tela
  const MSG = {
    ilegivel: p => p.quarentena
      ? 'Um registro salvo neste aparelho estava ilegível. Ele foi guardado intacto numa cópia de segurança e o app continua com um registro novo. Baixe a cópia e guarde-a.'
      : 'Um registro salvo neste aparelho está ilegível e não pôde ser copiado. Para não perdê-lo, o app não vai gravar nada por cima dele. Baixe a cópia agora.',
    bloqueada: () => 'Alterações nesta área não estão sendo salvas, para proteger um registro ilegível. Baixe a cópia do registro.',
    gravacao: () => 'Não consegui salvar no aparelho (armazenamento cheio ou bloqueado). As últimas alterações podem se perder. Faça um backup agora.',
    migracao: () => 'Não foi possível atualizar o formato do registro com segurança (sem espaço para a cópia prévia ou validação falhou). Nada foi alterado, mas as alterações desta área não serão salvas até resolver. Faça um backup.',
    indisponivel: () => 'Não consegui ler o que está salvo neste aparelho. Para não apagar nada, o app não vai salvar alterações desta área até ser reaberto.',
    restauracao: p => p.mensagem || '',
    informacao: p => p.mensagem || ''
  };
  const NOMES = { up_universidade_v1: 'Universidade', up_idiomas_v2: 'Idiomas', up_trilha_v1: 'Trilha', up_libras_v1: 'Libras', up_recomendacoes_v1: 'Recomendações' };

  function avisar(p) {
    const marca = (p.tipo === 'bloqueada' ? 'bloq:' : p.tipo + ':') + p.chave;
    if (avisadas.has(marca)) return;
    avisadas.add(marca);
    if (!g.document || !g.document.body) { if (g.document) g.document.addEventListener('DOMContentLoaded', () => mostrar(p)); return; }
    mostrar(p);
  }

  function mostrar(p) {
    const d = g.document;
    let box = d.getElementById('up-avisos');
    if (!box) {
      box = d.createElement('div'); box.id = 'up-avisos';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:9999;width:min(94vw,440px);display:flex;flex-direction:column;gap:8px';
      d.body.appendChild(box);
    }
    const card = d.createElement('div');
    card.className = 'up-aviso';
    card.dataset.tipo = p.tipo; card.dataset.chave = p.chave;
    card.style.cssText = 'background:' + (p.tipo === 'informacao' ? '#1e3a8a' : '#7f1d1d') + ';color:#fff;border-radius:14px;padding:12px 14px;font:500 14px/1.4 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.25)';
    const txt = d.createElement('p'); txt.style.margin = '0 0 8px';
    txt.textContent = (NOMES[p.chave] ? NOMES[p.chave] + ': ' : '') + MSG[p.tipo](p);
    card.appendChild(txt);
    const linha = d.createElement('div'); linha.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap';
    const botao = (rotulo, fn) => { const b = d.createElement('button'); b.type = 'button'; b.textContent = rotulo; b.style.cssText = 'background:#fff;color:#7f1d1d;border:0;border-radius:10px;padding:6px 10px;font-weight:700;cursor:pointer'; b.addEventListener('click', fn); linha.appendChild(b); return b; };
    const bruto = p.bruto !== undefined ? p.bruto : (() => { try { return g.localStorage.getItem(p.chave); } catch (e) { return null; } })();
    if (bruto) botao('Baixar cópia', () => baixar(p.chave, bruto));
    botao('Fechar', () => card.remove());
    card.appendChild(linha);
    box.appendChild(card);
  }

  function baixar(chave, texto) {
    const d = g.document;
    const blob = new Blob([texto], { type: 'application/octet-stream' });
    const a = d.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'copia-' + chave + '-' + agora().slice(0, 19).replace(/[:T]/g, '-') + '.txt';
    d.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // Impede gravações numa chave nesta sessão (por exemplo, migração que não pôde ser feita com segurança).
  // silencioso: bloqueia sem aviso próprio (quem chamou já mostrou um aviso que explica).
  function bloquear(chave, motivo, silencioso) {
    bloqueadas.add(chave);
    if (silencioso) { travadas.add(chave); avisadas.add('migracao:' + chave); problemas.push({ tipo: 'migracao', chave, erro: motivo || '', em: agora() }); return; }
    registrar({ tipo: 'migracao', chave, erro: motivo || '' });
  }

  // Aviso avulso (por exemplo, restauração de backup interrompida). "chave" pode ser o nome de uma cópia: o botão
  // "Baixar cópia" baixa o conteúdo dela.
  function aviso(tipo, chave, mensagem) { registrar({ tipo, chave, mensagem }); }

  g.UPNucleo = {
    ler, gravar, quarentenas, guardarCopia, bloquear, aviso, PREFIXO_PRE_MIGRACAO: 'up_pre_migracao:',
    congelar: () => { congelado = true; },
    bloqueada: chave => bloqueadas.has(chave),
    problemas: () => problemas.map(p => Object.assign({}, p, { bruto: undefined })),
    PREFIXO_QUARENTENA
  };
})(typeof window !== 'undefined' ? window : globalThis);
