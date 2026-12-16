// Botão Q. Dois modos:
// - "Aulas": consulta só ao material das aulas distribuído com a página. Sem rede e sem gravar nada.
// - "IA" (Q1, opcional): conversa com IA generativa pela ponte privada do estudante (Cloudflare -> Groq).
//   Só funciona depois de configurada neste aparelho. Cada envio mostra antes o que vai sair; nada do
//   progresso, das respostas ou das anotações vai junto. A conversa fica só na memória da página.
// A configuração da ponte (endereço + código do aparelho) fica na chave "quantum_ponte_v1", de propósito FORA
// das chaves "up_*": ela não é registro de estudo, não entra em backup nem em cópias, e pode ser apagada aqui.
(() => {
  'use strict';
  const aulas = (window.UP_UNIDADES_LISTA || []).filter(u => u && !u.obsoleto).flatMap(u =>
    (u.etapas || []).filter(e => e && !e.obsoleto && e.ideia && e.pontos?.length && e.perguntas?.length)
      .map(e => ({...e, codigo:u.codigo, pontos:e.pontos.filter(p => p && !p.obsoleto),
        perguntas:e.perguntas.filter(q => q && !q.obsoleto)})))
    .filter(e => e.pontos.length && e.perguntas.length);
  if (!aulas.length || document.getElementById('up-q')) return;

  const CHAVE_PONTE = 'quantum_ponte_v1';
  const LIM = { historico: 10, texto: 2000, total: 11000, trecho: 3000 };

  const host = document.createElement('div');
  host.id = 'up-q';
  document.body.append(host);
  const ui = host.attachShadow({mode:'open'});
  ui.innerHTML = `
    <style>
      *{box-sizing:border-box}
      button,input,select{font:inherit;color:inherit;border:1px solid #cfd8e9;border-radius:13px;padding:10px;background:white;min-height:44px}
      button{cursor:pointer;font-weight:600}
      button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid #0f937e}
      #abrir{position:fixed;bottom:calc(8px + max(0px,env(safe-area-inset-bottom) - 6px));right:max(10px,calc(50% - 328px));z-index:60;width:48px;height:48px;background:#473bb7;color:white;border:2px solid #e3e0ff;border-radius:50%;font:bold 23px Georgia;box-shadow:0 4px 14px #3b369629}
      dialog{position:fixed;inset:auto max(10px,calc(50% - 330px)) max(10px,env(safe-area-inset-bottom)) auto;margin:0;padding:0;width:min(410px,calc(100vw - 20px));max-width:none;max-height:92vh;max-height:92dvh;border:0;border-radius:20px;color:#193452;background:white;font:15px/1.45 system-ui;box-shadow:0 10px 48px #1234;overflow:auto}
      dialog::backdrop{background:#12213d50}
      header,form,nav,.linha{display:flex;align-items:center;gap:6px;padding:12px}
      header{background:#302d72;color:white;justify-content:space-between}
      header b{letter-spacing:.08em}small{display:block;color:#bcf1e9}
      #fechar{font-size:22px;width:44px;background:transparent;border-color:#ffffff60;padding:0}
      #modos{padding:10px 12px 0}
      #modos button{flex:1;padding:6px}
      #modos button[aria-pressed="true"]{background:#302d72;color:white}
      select{margin:12px;width:calc(100% - 24px);font-size:16px}
      #log{height:clamp(112px,30dvh,300px);overflow:auto;background:#f1f5fb;padding:12px;overscroll-behavior:contain}
      p{padding:11px;margin:0 0 8px;border-radius:14px;background:white;overflow-wrap:anywhere;white-space:pre-line}
      .eu{margin-left:26px;background:#d6f6ed}
      .ia{border-left:4px solid #0f937e}
      .aviso{background:#fff4d6}
      nav{flex-wrap:wrap;font-size:13px;padding-bottom:0}
      nav button{flex:auto;padding:6px}
      input{min-width:0;flex:1;font-size:16px}
      form button{background:#302d72;color:white}
      .caixa{margin:0 12px 10px;padding:10px;border:1px solid #cfd8e9;border-radius:14px;background:#fbfdff;font-size:14px}
      .caixa p{background:transparent;padding:0;margin:0 0 6px}
      #previaTexto{max-height:40dvh;overflow:auto}
      .caixa .linha{padding:6px 0 0;flex-wrap:wrap}
      code{font-size:12px;overflow-wrap:anywhere;user-select:all}
      @media(max-width:359px){#abrir{right:6px;width:44px;height:44px;bottom:calc(10px + max(0px,env(safe-area-inset-bottom) - 6px))}}
      [hidden]{display:none!important}
    </style>
    <button id="abrir" aria-label="Abrir QUANTUM" aria-haspopup="dialog">Q</button>
    <dialog aria-label="QUANTUM">
      <header><div><b>QUANTUM</b><small id="sub">Consulta local às aulas</small></div><button id="fechar" aria-label="Fechar">×</button></header>
      <div id="modos" class="linha" role="group" aria-label="Modo">
        <button id="modoAulas" aria-pressed="true">Minhas aulas</button>
        <button id="modoIA" aria-pressed="false">IA online</button>
      </div>
      <select id="aula" aria-label="Escolher aula"></select>
      <div id="cfg" class="caixa" hidden>
        <p><b>Ligar a IA neste aparelho</b></p>
        <p>Cole o endereço da sua ponte (ele aparece no painel da Cloudflare). Nada é enviado agora.</p>
        <div class="linha"><input id="cfgUrl" aria-label="Endereço da ponte" placeholder="https://….workers.dev" inputmode="url" autocomplete="off"><button id="cfgSalvar">Gerar código</button></div>
        <div id="cfgPronto" hidden>
          <p>Copie esta impressão e cole na variável <b>TOKENS_SHA256</b> da ponte, no painel da Cloudflare. Ela não é segredo.</p>
          <p><code id="cfgImpressao"></code></p>
        </div>
        <div class="linha"><button id="cfgDesligar" hidden>Desligar a IA neste aparelho</button></div>
      </div>
      <div id="iaOpcoes" class="linha" hidden>
        <select id="nivel" aria-label="Seu nível neste assunto" style="margin:0;width:auto;flex:1">
          <option value="iniciante">Estou começando</option>
          <option value="intermediario" selected>Já sei o básico</option>
          <option value="avancado">Tenho boa base</option>
        </select>
        <button id="trecho" hidden>Explicar o trecho selecionado</button>
        <button id="nova">Nova conversa</button>
        <button id="ajustes" aria-label="Configurar a IA">⚙</button>
      </div>
      <div id="log" role="log" aria-live="polite"></div>
      <div id="previa" class="caixa" hidden>
        <p id="previaTexto"></p>
        <label style="display:block"><input type="checkbox" id="previaSempre" style="min-height:auto;flex:none"> Não perguntar de novo nesta conversa</label>
        <div class="linha"><button id="enviar">Enviar</button><button id="cancelar">Cancelar</button></div>
      </div>
      <nav id="acoes"><button id="resumo">Resumo</button><button id="quiz">Me pergunte</button><button id="pista">Outra pista</button></nav>
      <form><input id="campo" aria-label="Pergunta" placeholder="Ex. O que é crença?" maxlength="400" autocomplete="off" required><button id="buscar">Buscar</button><button id="parar" type="button" hidden>Parar</button></form>
    </dialog>`;
  const get = s => ui.querySelector(s);
  const tela = get('dialog'), log = get('#log'), escolha = get('#aula'), campo = get('#campo');
  aulas.forEach((a,i) => escolha.add(new Option(a.codigo+' · '+a.titulo, i)));
  escolha.selectedIndex = aulas.length - 1;
  const atual = () => aulas[escolha.selectedIndex];
  let pista = 0, pergunta = 0;
  let modo = 'aulas', historico = [], semPrevia = false, selecao = '', envioPendente = null, emCurso = null;

  function mostrar(texto, classe='') {
    const p = document.createElement('p');
    p.textContent = texto;  // nunca HTML: a resposta da IA é sempre texto puro
    if (classe) p.className = classe;
    log.append(p);
    if (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  // ------------------------------------------------------------------ modo Aulas (sem rede)
  function termos(texto) {
    const palavras = texto.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').split(/[^a-z0-9]+/);
    return new Set(palavras.filter(x => x.length > 2 && !['como','que','por','uma','qual','das','dos','para','sao','sobre','explique','isso','tem','com','mais'].includes(x))
      .map(x => x.length > 4 ? x.replace(/s$/,'') : x));
  }
  function responderLocal(texto, eco=true) {
    if (eco) mostrar(texto,'eu');
    const busca = [...termos(texto)];
    let melhor = 0, trecho, indice;
    const ordem = [escolha.selectedIndex,...aulas.map((_,i)=>i).filter(i=>i!==escolha.selectedIndex)];
    for (const i of ordem) {
      const a = aulas[i];
      for (const frase of [...a.pontos,a.ideia]) {
        const palavras = termos(frase);
        const nota = busca.filter(x => palavras.has(x)).length;
        if (nota > melhor) { melhor = nota; trecho = frase; indice = i; }
      }
    }
    if (!melhor) return mostrar('Não encontrei esse assunto nas aulas. Tente “percepção”, “crença” ou “Popper”.');
    escolha.selectedIndex = indice;
    pista = pergunta = 0;
    mostrar(atual().codigo+' · '+atual().titulo+'\n'+trecho);
  }

  // ------------------------------------------------------------------ modo IA (ponte privada, opcional)
  function lerPonte() {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_PONTE) || 'null');
      return v && typeof v.url === 'string' && v.url === urlValida(v.url) && /^qp1_[A-Za-z0-9_-]{43}$/.test(v.token || '') ? v : null;
    } catch (e) { return null; }
  }
  function urlValida(texto) {
    try {
      const u = new URL(texto.trim());
      return u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash ? u.origin : null;
    } catch (e) { return null; }
  }
  function novoToken() {
    const b = crypto.getRandomValues(new Uint8Array(32));
    return 'qp1_' + btoa(String.fromCharCode(...b)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  async function impressao(token) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
    return [...h].map(x => x.toString(16).padStart(2,'0')).join('');
  }
  async function mostrarConfig() {
    const p = lerPonte();
    get('#cfg').hidden = false;
    get('#cfgDesligar').hidden = !p;
    get('#cfgPronto').hidden = !p;
    if (p) { get('#cfgUrl').value = p.url; get('#cfgImpressao').textContent = await impressao(p.token); }
  }
  function ajustarModo(novo) {
    if (novo !== modo) reiniciar();
    modo = novo;
    const ia = modo === 'ia';
    get('#modoAulas').setAttribute('aria-pressed', String(!ia));
    get('#modoIA').setAttribute('aria-pressed', String(ia));
    get('#sub').textContent = ia ? 'IA pela sua ponte privada' : 'Consulta local às aulas';
    get('#acoes').hidden = ia;
    get('#buscar').textContent = ia ? 'Perguntar' : 'Buscar';
    const configurada = !!lerPonte();
    get('#iaOpcoes').hidden = !(ia && configurada);
    get('#trecho').hidden = !(ia && configurada && selecao);
    if (ia && !configurada) mostrarConfig(); else get('#cfg').hidden = true;
    get('#previa').hidden = true;
    envioPendente = null;
  }
  function trechoDaAula(a) {
    return (a.ideia + '\n' + a.pontos.join('\n')).slice(0, LIM.trecho);
  }
  function montarPedido(texto, trechoEscolhido) {
    const a = atual();
    const mensagens = historico.concat([{papel:'estudante', texto:texto.slice(0, LIM.texto)}]);
    while (mensagens.length > LIM.historico || mensagens.reduce((n,m) => n + m.texto.length, 0) > LIM.total) mensagens.shift();
    while (mensagens.length && mensagens[0].papel !== 'estudante') mensagens.shift();
    return {
      versao: 'qp/1', mensagens,
      contexto: { aula: { codigo: a.codigo, titulo: String(a.titulo || '').slice(0, 200) },
        trecho: (trechoEscolhido || trechoDaAula(a)).slice(0, LIM.trecho), nivel: get('#nivel').value },
    };
  }
  function descrever(pedido, deSelecao) {
    const ultima = pedido.mensagens.at(-1).texto;
    const anteriores = pedido.mensagens.length - 1;
    return 'Vai para a IA (Groq, pela sua ponte):\n'
      + '• sua pergunta: “' + (ultima.length > 160 ? ultima.slice(0,160) + '…' : ultima) + '”\n'
      + '• a aula ' + pedido.contexto.aula.codigo + ' · ' + pedido.contexto.aula.titulo + '\n'
      + (deSelecao ? '• TODO o texto que você selecionou na tela (' + pedido.contexto.trecho.length + ' caracteres; confira se não tem anotação sua): “'
          + pedido.contexto.trecho + '”\n'
        : '• um trecho desta aula (' + pedido.contexto.trecho.length + ' caracteres, conteúdo do curso)\n')
      + (anteriores ? '• as ' + anteriores + ' mensagens anteriores desta conversa\n' : '')
      + 'Não vai: seu progresso, suas respostas, anotações, cópias ou nada salvo no aparelho.';
  }
  let destino = lerPonte();
  function mesmaPonte(a,b) {
    return a === b || !!(a && b && a.url === b.url && a.token === b.token);
  }
  function interromper() {
    if (emCurso) emCurso.abort();
    emCurso = null;
    get('#parar').hidden = true;
    get('#buscar').disabled = false;
  }
  function reiniciar() {
    interromper();
    historico = [];
    semPrevia = false;
    envioPendente = null;
    get('#previa').hidden = true;
    get('#previaTexto').textContent = '';
    get('#previaSempre').checked = false;
    destino = lerPonte();
  }
  window.addEventListener('storage', e => {
    if (e.key === CHAVE_PONTE || e.key === null) { reiniciar(); ajustarModo('aulas'); }
  });
  function prepararIA(texto, trechoEscolhido) {
    if (!navigator.onLine) { mostrar(texto,'eu'); mostrar('Sem internet agora: respondi pela consulta às aulas.','aviso'); return responderLocal(texto,false); }
    if (emCurso || modo !== 'ia') return;
    if (!mesmaPonte(destino, lerPonte())) reiniciar();
    if (!destino) return ajustarModo('aulas');
    const pedido = montarPedido(texto, trechoEscolhido);
    envioPendente = { pedido, texto, ponte: destino };
    if (semPrevia && !trechoEscolhido) return enviarIA();
    get('#previaTexto').textContent = destino.url + '\n' + descrever(pedido, !!trechoEscolhido);
    get('#previaSempre').checked = false;
    get('#previa').hidden = false;
    get('#enviar').focus();
  }
  async function enviarIA() {
    const ponte = lerPonte();
    if (!envioPendente || emCurso || modo !== 'ia') return;
    if (!ponte || !mesmaPonte(ponte, envioPendente.ponte)) {
      reiniciar();
      return mostrar('A configuração mudou. Confira o endereço e pergunte de novo.', 'aviso');
    }
    const { pedido, texto } = envioPendente;
    envioPendente = null;
    if (get('#previaSempre').checked) semPrevia = true;
    get('#previa').hidden = true;
    mostrar(texto,'eu');
    const controle = emCurso = new AbortController();
    get('#parar').hidden = false; get('#buscar').disabled = true;
    try {
      const r = await fetch(ponte.url + '/v1/conversa', { method:'POST', signal: controle.signal, redirect:'error', credentials:'omit', cache:'no-store',
        headers: { 'content-type':'application/json', authorization: 'Bearer ' + ponte.token }, body: JSON.stringify(pedido) });
      let corpo = {};
      try { corpo = await r.json(); } catch (e) {}
      if (controle !== emCurso || !mesmaPonte(ponte, lerPonte())) return;
      if (r.ok && typeof corpo.resposta === 'string') {
        mostrar(corpo.resposta, 'ia');
        historico = pedido.mensagens.concat([{ papel:'quantum', texto: corpo.resposta.slice(0, LIM.texto) }]);
      } else {
        mostrar((typeof corpo.mensagem === 'string' ? corpo.mensagem.slice(0,200) : 'A IA não respondeu agora.') + ' A consulta às aulas continua funcionando.', 'aviso');
      }
    } catch (e) {
      if (controle === emCurso) mostrar('Não consegui falar com a ponte. A consulta às aulas continua funcionando.', 'aviso');
    } finally {
      if (controle === emCurso) interromper();
    }
  }

  // ------------------------------------------------------------------ eventos
  get('#abrir').onclick = () => {
    selecao = String((window.getSelection && window.getSelection()) || '').trim().slice(0, LIM.trecho);
    tela.showModal();
    const avisos = document.getElementById('up-avisos');
    if (avisos && avisos.textContent.trim()) mostrar('Há um aviso de proteção dos seus dados na tela. Feche o Q para lê-lo.','aviso');
    if (!log.children.length) mostrar('Digite uma dúvida para buscar nas aulas ou escolha uma aula para revisar. Ao recarregar, a conversa desaparece.');
    ajustarModo(modo);
  };
  get('#fechar').onclick = () => { if (emCurso) emCurso.abort(); tela.close(); };
  get('#modoAulas').onclick = () => ajustarModo('aulas');
  get('#modoIA').onclick = () => ajustarModo('ia');
  get('#ajustes').onclick = () => mostrarConfig();
  get('#cfgSalvar').onclick = async () => {
    const url = urlValida(get('#cfgUrl').value);
    if (!url) return mostrar('Endereço inválido: use o endereço https da sua ponte, sem nada depois.','aviso');
    const atualP = lerPonte();
    const token = atualP && atualP.url === url ? atualP.token : novoToken();
    localStorage.setItem(CHAVE_PONTE, JSON.stringify({ url, token }));
    reiniciar();
    await mostrarConfig();
    get('#iaOpcoes').hidden = modo !== 'ia';
    mostrar('Pronto neste aparelho. Falta colar a impressão na ponte (painel da Cloudflare). Depois é só perguntar.');
  };
  get('#cfgDesligar').onclick = () => {
    localStorage.removeItem(CHAVE_PONTE);
    reiniciar();
    mostrar('A IA foi desligada neste aparelho. Para cortar também na ponte, tire a impressão da variável TOKENS_SHA256.');
    ajustarModo('aulas');
  };
  get('#nova').onclick = () => { reiniciar(); mostrar('Nova conversa: a IA não lembra das mensagens anteriores.'); };
  get('#trecho').onclick = () => prepararIA('Explique este trecho de forma clara.', selecao);
  get('#enviar').onclick = () => enviarIA();
  get('#cancelar').onclick = () => { envioPendente = null; get('#previa').hidden = true; mostrar('Cancelado. Nada foi enviado.'); };
  get('#parar').onclick = () => { interromper(); mostrar('Parei de esperar. A IA pode ter recebido a pergunta.', 'aviso'); };
  get('form').onsubmit = e => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    campo.blur();
    if (modo === 'ia' && lerPonte()) prepararIA(texto); else responderLocal(texto);
  };
  get('#resumo').onclick = () => mostrar(atual().codigo+' · '+atual().ideia);
  escolha.onchange = () => { pista = pergunta = 0; if (modo === 'aulas') get('#resumo').click(); };
  get('#quiz').onclick = () => mostrar(atual().codigo+' · '+atual().perguntas[pergunta++ % atual().perguntas.length].q);
  get('#pista').onclick = () => mostrar(atual().codigo+' · '+atual().pontos[pista++ % atual().pontos.length]);
})();
