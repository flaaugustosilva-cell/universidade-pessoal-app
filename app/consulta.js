// QUANTUM: a tela inicial do app e, dentro das áreas de estudo, o botão Q. É a mesma peça nos dois lugares
// (o conteúdo muda de lugar na página), mas cada lugar guarda a própria conversa. Dois modos:
// - "Aulas": pergunta a todo o material distribuído com a página (app/consulta-aulas.js). Sem rede e sem gravar nada.
// - "IA" (Q1, opcional): conversa com IA generativa pela ponte privada do estudante (Cloudflare -> Groq).
//   Só funciona depois de configurada neste aparelho. Cada envio mostra antes o que vai sair; nada do
//   progresso, das respostas ou das anotações vai junto. A conversa fica só na memória da página.
// A configuração da ponte fica de propósito FORA das chaves "up_*": não é registro de estudo, não entra em backup
// nem em cópias, e pode ser apagada aqui. Q1.1: o aparelho se identifica por um par de chaves ECDSA P-256 cuja parte
// privada é NÃO EXPORTÁVEL e fica no IndexedDB ("quantum_ponte"/"aparelho"); nem este app nem outro site do mesmo
// endereço (ex.: TriLingua) consegue copiá-la para fora do aparelho. Atenção: um script do mesmo endereço ainda
// consegue USÁ-LA enquanto estiver aberto aqui (gastando a cota); isolamento total exigiria outro endereço. No localStorage ("quantum_ponte_v2") ficam só o endereço da ponte e a
// chave pública, que não são segredo. Cada pedido vai assinado (método, caminho, hora e SHA-256 do corpo).
(() => {
  'use strict';
  const aulas = (window.UP_UNIDADES_LISTA || []).filter(u => u && !u.obsoleto).flatMap(u =>
    (u.etapas || []).map((e, i) => e && ({...e, idEtapa: u.codigo + ':' + (e.id || 'e' + (i + 1))}))
      .filter(e => e && !e.obsoleto && e.ideia && e.pontos?.length && e.perguntas?.length)
      .map(e => ({...e, codigo:u.codigo, pontos:e.pontos.filter(p => p && !p.obsoleto),
        perguntas:e.perguntas.filter(q => q && !q.obsoleto)})))
    .filter(e => e.pontos.length && e.perguntas.length);
  document.body.classList.remove('up-abrindo');
  if (!aulas.length || document.getElementById('up-q')) return;  // sem o Q, o app abre direto no estudo

  const CHAVE_PONTE = 'quantum_ponte_v2';
  // A versão 1 guardava um código que funcionava como senha; ela é apagada e o aparelho precisa ser configurado de novo.
  try { localStorage.removeItem('quantum_ponte_v1'); } catch (e) {}
  // total 7000 (era 11000): a ponte aceita até 8000, para caber no limite por minuto do plano gratuito da Groq.
  const LIM = { historico: 10, texto: 2000, total: 7000, trecho: 3000 };

  const host = document.createElement('div');
  host.id = 'up-q';
  (document.getElementById('app-shell') || document.body).append(host);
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
      #onde{margin:8px 12px 0;font-size:13px;color:#4a5878}
      #log{height:clamp(112px,30dvh,300px);overflow:auto;background:#f1f5fb;padding:12px;overscroll-behavior:contain}
      p{padding:11px;margin:0 0 8px;border-radius:14px;background:white;overflow-wrap:anywhere;white-space:pre-line}
      .ouvir{margin:-4px 0 8px;font-size:13px;padding:4px 10px;background:#eef2ff;border-color:#c7d2fe;color:#302d72}
      .eu{margin-left:26px;background:#d6f6ed}
      .ia{border-left:4px solid #0f937e}
      .aviso{background:#fff4d6}
      #iaOpcoes{flex-wrap:wrap}
      #livre[aria-pressed="true"]{background:#302d72;color:white}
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
      @media(min-width:1024px){#abrir{right:32px;bottom:32px;width:56px;height:56px;font-size:26px}}
      #casa{display:flex;flex-direction:column;flex:1;min-height:0;color:#193452;background:white;font:15px/1.45 system-ui}
      #casa #corpo{display:flex;flex-direction:column;flex:1;min-height:0;overflow:auto}
      #casa #corpo>*{flex-shrink:0}
      #casa #log{flex:1 1 160px;min-height:160px;height:auto}
      #casa #iaOpcoes{padding-bottom:10px}
      #casa #iaOpcoes button{font-size:13px;padding:8px}
      #areas{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 12px max(10px,env(safe-area-inset-bottom));border-top:1px solid #e5e7ef}
      #areas button{background:#efefff;border-color:#dcdafa;color:#302d72}
      [hidden]{display:none!important}
    </style>
    <button id="abrir" aria-label="Abrir QUANTUM" aria-haspopup="dialog">Q</button>
    <dialog aria-label="QUANTUM">
      <header><div><b>QUANTUM</b><small id="sub">Consulta local às aulas</small></div><button id="fechar" aria-label="Fechar">×</button></header>
      <div id="corpo">
      <div id="modos" class="linha" role="group" aria-label="Modo">
        <button id="modoAulas" aria-pressed="true">Minhas aulas</button>
        <button id="modoIA" aria-pressed="false">IA online</button>
      </div>
      <p id="onde" role="note" hidden></p>
      <select id="aula" aria-label="Escolher aula"></select>
      <div id="cfg" class="caixa" hidden>
        <p id="cfgAtiva" hidden><b>IA ativa neste aparelho.</b> A ponte reconheceu este aparelho no último teste.</p>
        <div id="cfgTecnico">
          <p><b>Ligar a IA neste aparelho</b></p>
          <p>Cole o endereço da sua ponte (ele aparece no painel da Cloudflare). Nada é enviado agora.</p>
          <div class="linha"><input id="cfgUrl" aria-label="Endereço da ponte" placeholder="https://….workers.dev" inputmode="url" autocomplete="off"><button id="cfgSalvar">Gerar código</button></div>
          <div id="cfgImp" hidden>
            <p id="cfgInstrucao">Copie esta impressão e cole na variável <b>TOKENS_SHA256</b> da ponte, no painel da Cloudflare. Ela não é segredo.</p>
            <p id="cfgAutorizado" hidden>Este aparelho foi reconhecido pela ponte no último teste. A impressão abaixo só serve para revogar depois.</p>
            <p><code id="cfgImpressao"></code></p>
            <div class="linha"><button id="cfgCopiar">Copiar impressão</button></div>
          </div>
        </div>
        <div id="cfgPronto" hidden>
          <div class="linha"><button id="cfgTestar">Testar a ponte</button><button id="cfgVer" hidden aria-expanded="false">Detalhes técnicos</button></div>
          <p id="cfgEstado" role="status"></p>
        </div>
        <div class="linha"><button id="cfgDesligar" hidden>Desligar a IA neste aparelho</button></div>
      </div>
      <div id="iaOpcoes" class="linha" hidden>
        <button id="livre" type="button" aria-pressed="false">Conversa livre</button>
        <select id="nivel" aria-label="Seu nível neste assunto" style="margin:0;width:auto;flex:1">
          <option value="iniciante">Estou começando</option>
          <option value="intermediario" selected>Já sei o básico</option>
          <option value="avancado">Tenho boa base</option>
        </select>
        <button id="explicar">Explicar esta aula</button>
        <button id="trecho" hidden>Explicar o trecho selecionado</button>
        <button id="foto" aria-label="Anexar imagem à próxima pergunta">📷 Imagem</button>
        <input type="file" id="fotoArq" accept="image/*" hidden>
        <button id="nova">Nova conversa</button>
        <button id="ajustes" aria-label="Configurar a IA">⚙</button>
      </div>
      <p id="fotoInfo" class="linha" hidden><img id="fotoMini" alt="Imagem anexada" style="max-height:64px;max-width:96px;border-radius:6px"><span id="fotoNome"></span> <button id="fotoTirar" type="button">Tirar imagem</button></p>
      <div id="log" role="log" aria-live="polite"></div>
      <div id="previa" class="caixa" hidden>
        <p id="previaTexto"></p>
        <label style="display:block"><input type="checkbox" id="previaSempre" style="min-height:auto;flex:none"> Não perguntar de novo nesta conversa</label>
        <div class="linha"><button id="enviar">Enviar</button><button id="cancelar">Cancelar</button></div>
      </div>
      <div id="micAviso" class="caixa" hidden>
        <p>Para virar texto, o navegador envia o áudio da sua fala ao serviço de voz dele (no Android, o Google). Só enquanto o 🎤 estiver ligado; o app não grava áudio. O texto aparece no campo para você conferir antes de enviar.</p>
        <div class="linha"><button id="micOk" type="button">Entendi, usar o microfone</button><button id="micNao" type="button">Agora não</button></div>
      </div>
      <nav id="acoes"><button id="mais" type="button" aria-expanded="false">Revisar uma aula</button><button id="resumo">Resumo</button><button id="quiz">Me pergunte</button><button id="pista">Outra pista</button></nav>
      <form><input id="campo" aria-label="Pergunta" placeholder="Ex. O que é crença?" maxlength="400" autocomplete="off" required><button id="falar" type="button" aria-label="Falar a pergunta" aria-pressed="false" hidden>🎤</button><button id="paraPC" type="button" aria-label="Mandar para o PC" title="Mandar para o PC" hidden>💻</button><button id="buscar">Enviar</button><button id="parar" type="button" hidden>Parar</button></form>
      </div>
    </dialog>
    <section id="casa" aria-label="QUANTUM" hidden>
      <nav id="areas" aria-label="Áreas de estudo"><button type="button" data-area="estudos">Universidade</button><button type="button" data-area="idiomas">Idiomas</button></nav>
    </section>`;
  const get = s => ui.querySelector(s);
  const tela = get('dialog'), log = get('#log'), escolha = get('#aula'), campo = get('#campo');
  aulas.forEach((a,i) => escolha.add(new Option(a.codigo+' · '+a.titulo, i)));
  escolha.selectedIndex = aulas.length - 1;
  const atual = () => aulas[escolha.selectedIndex];
  let pista = 0, pergunta = 0;
  let modo = 'aulas', historico = [], semPrevia = false, selecao = '', envioPendente = null, emCurso = null, emAvaliacao = false;
  // Conversa livre (22/12/2026): pergunta sobre qualquer assunto, sem mandar aula nem trecho. Usa o pedido qp/1, que a
  // ponte publicada já aceita sem contexto: não pede Deploy novo.
  let livre = false;
  let emCasa = false; // true na tela inicial; false dentro das áreas de estudo
  // P7 (20/12/2026): uma imagem para a PRÓXIMA pergunta. Reduzida aqui (lado maior até 1024 px, JPEG), vai só
  // naquele pedido e é descartada logo depois: não entra no histórico, no backup nem em nada salvo no aparelho.
  let imagemAnexada = null, atualizarParaPC = null;
  const IMAGEM_MAX = 390000;
  async function reduzirImagem(arquivo) {
    const bmp = await createImageBitmap(arquivo);
    try {
      for (const [lado, qualidade] of [[1024, 0.8], [1024, 0.6], [768, 0.6], [512, 0.6]]) {
        const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * escala)); c.height = Math.max(1, Math.round(bmp.height * escala));
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        const url = c.toDataURL('image/jpeg', qualidade);
        if (url.startsWith('data:image/jpeg;base64,') && url.length <= IMAGEM_MAX) return url;
      }
      return null;
    } finally { if (bmp.close) bmp.close(); }
  }
  function tirarImagem() {
    imagemAnexada = null;
    get('#fotoInfo').hidden = true; get('#fotoNome').textContent = ''; get('#fotoMini').removeAttribute('src'); get('#fotoArq').value = '';
  }

  // Q1.2: a IA escreve em Markdown simples (**negrito**, listas, títulos). Aqui ele vira formatação SEM HTML:
  // só nós de texto e os elementos strong/em/code criados pelo próprio app. Nada da resposta vira tag ou atributo.
  function formatarIA(p, texto) {
    const linhas = String(texto).replace(/\r\n?/g, '\n').split('\n').map(l => {
      const t = /^\s{0,3}#{1,6}\s+(.*)$/.exec(l);
      if (t) return '**' + t[1].replace(/\*\*/g, '') + '**';
      return l.replace(/^(\s*)[-*+]\s+/, '$1• ');
    });
    const fonte = linhas.join('\n').replace(/\n{3,}/g, '\n\n');
    const marca = /\*\*([^*\n][^\n]*?)\*\*|__([^_\n][^\n]*?)__|`([^`\n]+)`|(?<![\w*])\*([^*\s][^*\n]*?)\*(?![\w*])/g;
    let pos = 0, m;
    while ((m = marca.exec(fonte))) {
      if (m.index > pos) p.append(document.createTextNode(fonte.slice(pos, m.index)));
      const el = document.createElement(m[1] !== undefined || m[2] !== undefined ? 'strong' : m[3] !== undefined ? 'code' : 'em');
      el.textContent = m[1] ?? m[2] ?? m[3] ?? m[4];
      p.append(el);
      pos = marca.lastIndex;
    }
    if (pos < fonte.length) p.append(document.createTextNode(fonte.slice(pos)));
  }

  // P8a (20/12/2026): ouvir a resposta em voz alta, com a voz do próprio aparelho (speechSynthesis: nada sai do
  // aparelho, sem microfone). Um toque fala, outro para; fechar o Q, nova pergunta ou nova conversa param a fala.
  const voz = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
  let falando = null;
  function calar() { if (voz && (voz.speaking || voz.pending)) voz.cancel(); if (falando) { falando.setAttribute('aria-pressed', 'false'); falando.textContent = '🔊 Ouvir'; } falando = null; }
  function botaoOuvir(texto) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ouvir'; b.textContent = '🔊 Ouvir'; b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      if (falando === b) return calar();
      calar();
      const u = new SpeechSynthesisUtterance(texto.replace(/[*_#`]/g, ''));
      u.lang = 'pt-BR'; u.rate = 1;
      const pt = voz.getVoices().find(v => /^pt(-|_)BR/i.test(v.lang)) || voz.getVoices().find(v => /^pt/i.test(v.lang));
      if (pt) u.voice = pt;
      u.onend = u.onerror = () => { if (falando === b) calar(); };
      falando = b; b.setAttribute('aria-pressed', 'true'); b.textContent = '⏹ Parar';
      voz.speak(u);
    };
    return b;
  }
  function mostrar(texto, classe='') {
    if (classe === 'eu') calar(); // nova pergunta: para a fala anterior
    const p = document.createElement('p');
    if (classe === 'ia') formatarIA(p, texto);
    else p.textContent = texto;  // nunca HTML: o texto entra sempre como texto puro
    if (classe) p.className = classe;

    log.append(p);
    if (voz && classe !== 'eu' && classe !== 'aviso' && texto.length > 20) log.append(botaoOuvir(texto)); // fora do parágrafo: o texto fica igual
    while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
  }

  // ------------------------------------------------------------------ modo Aulas (sem rede)
  // O índice é montado na primeira pergunta, com o que a página já carregou.
  let indice = null;
  const deOnde = b => b.origem === 'aula' ? 'Aula '+b.u : b.origem === 'caderno' ? 'Caderno'+(b.u ? ' · '+b.u : '') : 'Currículo · '+b.u;
  function linha(b) {
    if (b.tipo === 'futura') return 'O currículo cita isso em “'+b.t+'”, que você ainda não estudou. ('+deOnde(b)+')';
    const titulo = b.t && b.tipo !== 'autor' && b.tipo !== 'ligacao' ? b.t+': ' : '';
    return (b.tipo === 'exemplo' ? 'Exercício: '+b.q+'\n' : titulo)+b.x+' ('+deOnde(b)+')';
  }
  function responderLocal(texto, eco=true) {
    if (eco) mostrar(texto,'eu');
    const Q = window.UPConsultaAulas;
    if (!Q) return mostrar('A consulta às aulas não carregou. Recarregue a página.','aviso');
    indice ||= Q.preparar(Q.montar({ unidades: window.UP_UNIDADES_LISTA, caderno: window.UP_CADERNO, curriculo: window.UP_CURRICULO, complementos: window.UP_COMPLEMENTOS }));
    const r = Q.consultar(indice, texto, { semRespostas: emAvaliacao }), partes = [];
    if (r.principal) partes.push(linha(r.principal));
    else partes.push(r.tipo === 'futura' ? 'Suas aulas ainda não explicam isso.' : 'Não encontrei isso nas suas aulas.');
    if (r.perto) partes.push('O mais perto que achei\n• '+linha(r.perto));
    if (r.mais.length) partes.push('Veja também\n'+r.mais.map(b => '• '+linha(b)).join('\n'));
    if (r.ligacoes.length) partes.push((r.principal ? 'Ligações\n' : '')+r.ligacoes.map(b => '• '+linha(b)).join('\n'));
    const i = r.principal ? aulas.findIndex(a => a.codigo === r.principal.u) : -1;
    if (i >= 0 && i !== escolha.selectedIndex) { escolha.selectedIndex = i; pista = pergunta = 0; }
    mostrar(partes.join('\n\n'));
    // Resposta comprida: a tela fica no começo dela, não no fim.
    const inicio = [...log.querySelectorAll('.eu')].pop();
    if (inicio) log.scrollTop += inicio.getBoundingClientRect().top - log.getBoundingClientRect().top - 8;
  }

  // ------------------------------------------------------------------ modo IA (ponte privada, opcional)
  function lerPonte() {
    try {
      const v = JSON.parse(localStorage.getItem(CHAVE_PONTE) || 'null');
      return v && typeof v.url === 'string' && v.url === urlValida(v.url) && /^[A-Za-z0-9_-]{87}$/.test(v.publica || '') ? v : null;
    } catch (e) { return null; }
  }
  function urlValida(texto) {
    try {
      const u = new URL(texto.trim());
      return u.protocol === 'https:' && !u.username && !u.password && u.pathname === '/' && !u.search && !u.hash ? u.origin : null;
    } catch (e) { return null; }
  }
  const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const deB64url = t => Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/') + '='.repeat((4 - t.length % 4) % 4)), c => c.charCodeAt(0));
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2,'0')).join('');
  const sha256 = async dados => hex(await crypto.subtle.digest('SHA-256', typeof dados === 'string' ? new TextEncoder().encode(dados) : dados));
  async function impressao(p) { return sha256(deB64url(p.publica)); }
  // IndexedDB: guarda o objeto CryptoKey (não exportável) sem nunca transformá-lo em texto.
  function banco() {
    return new Promise((ok, falha) => {
      const r = indexedDB.open('quantum_ponte', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('aparelho');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => falha(r.error);
    });
  }
  async function operar(modoTx, fazer) {
    const db = await banco();
    try {
      return await new Promise((ok, falha) => {
        const tx = db.transaction('aparelho', modoTx);
        const r = fazer(tx.objectStore('aparelho'));
        tx.oncomplete = () => ok(r && r.result);
        tx.onerror = tx.onabort = () => falha(tx.error);
      });
    } finally { db.close(); }
  }
  async function novoAparelho() {
    const par = await crypto.subtle.generateKey({ name:'ECDSA', namedCurve:'P-256' }, false, ['sign']);
    const publica = b64url(await crypto.subtle.exportKey('raw', par.publicKey));
    await operar('readwrite', loja => loja.put({ publica, privada: par.privateKey }, 'atual'));
    return publica;
  }
  async function apagarAparelho() {
    try { await operar('readwrite', loja => loja.delete('atual')); } catch (e) {}
  }
  async function assinar(p, metodo, caminho, corpo) {
    const guardada = await operar('readonly', loja => loja.get('atual'));
    if (!guardada || guardada.publica !== p.publica || !(guardada.privada instanceof CryptoKey)) throw new Error('sem_chave');
    const segundos = Math.floor(Date.now() / 1000);
    const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const texto = 'qp2\n' + metodo + '\n' + caminho + '\n' + segundos + '\n' + nonce + '\n' + await sha256(corpo);
    const sig = await crypto.subtle.sign({ name:'ECDSA', hash:'SHA-256' }, guardada.privada, new TextEncoder().encode(texto));
    return 'QP2 ' + p.publica + '.' + segundos + '.' + nonce + '.' + b64url(sig);
  }
  // P5 (20/12/2026): a cópia central (app/conta.js) usa a MESMA ponte e a mesma assinatura do aparelho, só no
  // caminho /v1/cofre. Nada mais da ponte fica exposto; o conteúdo chega aqui já cifrado.
  Object.defineProperty(window, 'UPPonte', { value: Object.freeze({
    configurada: () => !!lerPonte(),
    cofre: (metodo, corpo) => chamarConta('/v1/cofre', metodo, corpo),
    // P11 (21/12/2026): só PEDIR (POST); ler e apagar a fila é coisa do PC.
    fila: dados => chamarConta('/v1/fila', 'POST', { acao: 'pedir', dados }) }), writable: false, configurable: false });
  async function chamarConta(caminho, metodo, corpo) {
    const p = lerPonte();
    if (!p) throw new Error('sem_ponte');
    if (metodo !== 'GET' && metodo !== 'POST') throw new Error('metodo');
    const bruto = metodo === 'POST' ? JSON.stringify(corpo) : '';
    const controle = new AbortController(), relogio = setTimeout(() => controle.abort(), 30000);
    try {
      const r = await fetch(p.url + caminho, { method: metodo, signal: controle.signal, redirect: 'error', credentials: 'omit', cache: 'no-store',
        headers: Object.assign({ authorization: await assinar(p, metodo, caminho, bruto) }, metodo === 'POST' ? { 'content-type': 'application/json' } : {}),
        body: metodo === 'POST' ? bruto : undefined });
      let dados = null; try { dados = await r.json(); } catch (e) {}
      return { status: r.status, dados };
    } finally { clearTimeout(relogio); }
  }
  async function mostrarConfig() {
    const p = lerPonte();
    get('#cfg').hidden = false;
    get('#cfgEstado').textContent = '';
    get('#cfgDesligar').hidden = !p;
    get('#cfgPronto').hidden = !p;
    get('#cfgImp').hidden = !p;
    simplificar(!!(p && p.autorizado));
    if (p) { get('#cfgUrl').value = p.url; get('#cfgImpressao').textContent = await impressao(p); }
  }
  // Q2.1: depois da ativação, o painel mostra só "IA ativa", testar e desligar; endereço e impressão ficam em
  // "Detalhes técnicos" (para trocar de ponte ou revogar). Antes da ativação, mostra tudo.
  function simplificar(ativa) {
    get('#cfgAtiva').hidden = !ativa;
    get('#cfgTecnico').hidden = ativa;
    get('#cfgVer').hidden = !ativa;
    get('#cfgVer').setAttribute('aria-expanded', 'false');
    get('#cfgInstrucao').hidden = ativa;
    get('#cfgAutorizado').hidden = !ativa;
  }
  // Q1.2: depois de um teste completo, o aparelho fica marcado como autorizado (só para a tela; a ponte é quem decide).
  function marcarAutorizado(p, sim) {
    const atual = lerPonte();
    if (!mesmaPonte(p, atual) || !!atual.autorizado === sim) return;
    localStorage.setItem(CHAVE_PONTE, JSON.stringify({ url: atual.url, publica: atual.publica, autorizado: sim }));
  }
  // Modo Aulas: só a pergunta e Enviar. Resumo, perguntas e pistas de uma aula ficam atrás de "Revisar uma aula".
  function ajustarMais(aberto) {
    get('#mais').setAttribute('aria-expanded', String(aberto));
    for (const id of ['#resumo','#quiz','#pista']) get(id).hidden = !aberto;
    escolha.hidden = modo !== 'ia' && !aberto;
  }
  // Na conversa livre somem os controles que só valem para uma aula. O campo aceita um texto maior.
  function mostrarLivre() {
    const ia = modo === 'ia', solta = ia && livre, configurada = !!lerPonte();
    get('#livre').setAttribute('aria-pressed', String(livre));
    escolha.hidden = solta || (!ia && get('#mais').getAttribute('aria-expanded') !== 'true');
    get('#nivel').hidden = solta;
    get('#explicar').hidden = !ia || solta || !configurada;
    get('#trecho').hidden = !ia || solta || !configurada || !selecao;
    get('#onde').hidden = solta || !get('#onde').textContent;
    campo.maxLength = solta ? LIM.texto : 400;
    campo.placeholder = solta ? 'Pergunte qualquer coisa' : 'Ex. O que é crença?';
  }
  function ajustarModo(novo) {
    if (novo !== modo) reiniciar();
    modo = novo;
    const ia = modo === 'ia';
    get('#modoAulas').setAttribute('aria-pressed', String(!ia));
    get('#modoIA').setAttribute('aria-pressed', String(ia));
    get('#sub').textContent = ia ? 'IA pela sua ponte privada' : 'Consulta local às aulas';
    get('#acoes').hidden = ia;
    ajustarMais(false);
    get('#buscar').textContent = ia ? 'Perguntar' : 'Enviar';
    const configurada = !!lerPonte();
    get('#iaOpcoes').hidden = !(ia && configurada);
    mostrarLivre();
    if (ia && !configurada) mostrarConfig(); else get('#cfg').hidden = true;
    get('#previa').hidden = true;
    envioPendente = null;
  }
  function trechoDaAula(a) {
    return (a.ideia + '\n' + a.pontos.join('\n')).slice(0, LIM.trecho);
  }
  // Q2.1: títulos das unidades que vêm ANTES da aula atual no currículo (conteúdo público do curso, nunca progresso).
  function anterioresDe(codigo) {
    const vistos = new Map();
    for (const a of aulas) if (a.codigo < codigo && !vistos.has(a.codigo)) vistos.set(a.codigo, String(a.titulo || '').slice(0, 200));
    return [...vistos].filter(([, t]) => t.trim()).sort((x, y) => x[0].localeCompare(y[0])).slice(-6).map(([c, t]) => ({ codigo: c, titulo: t }));
  }
  function montarPedido(texto, trechoEscolhido, intencao) {
    const todas = historico.concat([{papel:'estudante', texto:texto.slice(0, LIM.texto)}]);
    const mensagens = todas.slice();
    while (mensagens.length > LIM.historico || mensagens.reduce((n,m) => n + m.texto.length, 0) > LIM.total) mensagens.shift();
    while (mensagens.length && mensagens[0].papel !== 'estudante') mensagens.shift();
    if (livre) {
      const pedido = { versao: 'qp/1', mensagens, contexto: {} };
      if (imagemAnexada) pedido.imagem = imagemAnexada;
      Object.defineProperty(pedido, 'cortadas', { value: todas.length - mensagens.length, enumerable: false });
      return pedido;
    }
    const a = atual();
    const contexto = { aula: { codigo: a.codigo, titulo: String(a.titulo || '').slice(0, 200) },
      trecho: (trechoEscolhido || trechoDaAula(a)).slice(0, LIM.trecho), nivel: get('#nivel').value };
    if (a.nome && String(a.nome).trim()) contexto.etapa = String(a.nome).slice(0, 200);
    const anteriores = anterioresDe(a.codigo);
    if (anteriores.length) contexto.anteriores = anteriores;
    const pedido = { versao: 'qp/2', intencao: intencao || (trechoEscolhido ? 'trecho' : 'duvida'), modo: 'aprendizagem', mensagens, contexto };
    if (imagemAnexada) pedido.imagem = imagemAnexada;
    // Corte explícito (plano Q2, princípio 4): o app não resume; diz quantas mensagens antigas ficam de fora.
    Object.defineProperty(pedido, 'cortadas', { value: todas.length - mensagens.length, enumerable: false });
    return pedido;
  }
  const NOMES_NIVEL = { iniciante: 'Estou começando', intermediario: 'Já sei o básico', avancado: 'Tenho boa base' };
  function descrever(pedido, deSelecao) {
    const ultima = pedido.mensagens.at(-1).texto;
    const anteriores = pedido.mensagens.length - 1;
    return 'Vai para a IA (Groq, pela sua ponte):\n'
      + '• sua pergunta: “' + (ultima.length > 160 ? ultima.slice(0,160) + '…' : ultima) + '”\n'
      + (pedido.contexto.aula ? '• a aula ' + pedido.contexto.aula.codigo + ' · ' + pedido.contexto.aula.titulo + '\n' : '')
      + (!pedido.contexto.trecho ? '' : deSelecao ? '• TODO o texto que você selecionou na tela (' + pedido.contexto.trecho.length + ' caracteres; confira se não tem anotação sua): “'
          + pedido.contexto.trecho + '”\n'
        : '• um trecho desta aula (' + pedido.contexto.trecho.length + ' caracteres, conteúdo do curso)\n')
      + (pedido.imagem ? '• a imagem que você anexou (' + Math.round(pedido.imagem.length * 0.75 / 1024) + ' KB; confira se não mostra dados pessoais)\n' : '')
      + (anteriores ? '• as ' + anteriores + ' mensagens anteriores desta conversa\n' : '')
      + (pedido.cortadas > 0 ? '• ' + pedido.cortadas + (pedido.cortadas === 1 ? ' mensagem antiga NÃO será enviada' : ' mensagens antigas NÃO serão enviadas') + ' (limite de tamanho; a IA não verá)\n' : '')
      + (pedido.contexto.etapa ? '• a etapa: ' + pedido.contexto.etapa + '\n' : '')
      + (pedido.contexto.nivel ? '• o nível que você escolheu: ' + (NOMES_NIVEL[pedido.contexto.nivel] || pedido.contexto.nivel) + '\n' : '')
      + (pedido.contexto.anteriores ? '• os títulos das aulas anteriores do currículo (conteúdo do curso): '
          + pedido.contexto.anteriores.map(x => x.codigo).join(', ') + '\n' : '')
      + 'Não vai: seu progresso, suas respostas, anotações, cópias ou nada salvo no aparelho.';
  }
  let destino = lerPonte();
  function mesmaPonte(a,b) {
    return a === b || !!(a && b && a.url === b.url && a.publica === b.publica);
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
    tirarImagem();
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
  function prepararIA(texto, trechoEscolhido, intencao) {
    // MAPII: em "Revisar (sem consultar)" a IA fica pausada para a resposta valer como evidência independente.
    if (emAvaliacao) { mostrar(texto,'eu'); return mostrar('Durante "Revisar (sem consultar)", a IA fica pausada: responda primeiro, sem consulta. Depois de registrar, a IA pode ajudar a entender.','aviso'); }
    if (!navigator.onLine) { mostrar(texto,'eu'); mostrar('Sem internet agora: respondi pela consulta às aulas.','aviso'); return responderLocal(texto,false); }
    if (emCurso || modo !== 'ia') return;
    if (!mesmaPonte(destino, lerPonte())) reiniciar();
    if (!destino) return ajustarModo('aulas');
    const pedido = montarPedido(texto, trechoEscolhido, intencao);
    envioPendente = { pedido, texto, ponte: destino };
    if (semPrevia && !trechoEscolhido && !pedido.imagem) return enviarIA();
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
    if (pedido.imagem) tirarImagem();  // descarte: a imagem vai só neste pedido
    if (get('#previaSempre').checked) semPrevia = true;
    get('#previa').hidden = true;
    mostrar(texto,'eu');
    const controle = emCurso = new AbortController();
    get('#parar').hidden = false; get('#buscar').disabled = true;
    try {
      const corpoTexto = JSON.stringify(pedido);
      const autorizacao = await assinar(ponte, 'POST', '/v1/conversa', corpoTexto);
      if (controle !== emCurso) return;
      const r = await fetch(ponte.url + '/v1/conversa', { method:'POST', signal: controle.signal, redirect:'error', credentials:'omit', cache:'no-store',
        headers: { 'content-type':'application/json', authorization: autorizacao }, body: corpoTexto });
      let corpo = {};
      try { corpo = await r.json(); } catch (e) {}
      if (controle !== emCurso || !mesmaPonte(ponte, lerPonte())) return;
      if (r.ok && typeof corpo.resposta === 'string') {
        mostrar(corpo.resposta, 'ia');
        marcarAutorizado(ponte, true);
        historico = pedido.mensagens.concat([{ papel:'quantum', texto: corpo.resposta.slice(0, LIM.texto) }]);
      } else {
        let msg = typeof corpo.mensagem === 'string' ? corpo.mensagem.slice(0,240) : 'A IA não respondeu agora.';
        if (corpo.erro === 'nao_autorizado') marcarAutorizado(ponte, false);
        if (corpo.erro === 'pedido_invalido' && /^Versão do pedido desconhecida/.test(msg))
          msg = 'A ponte está com o código antigo: no painel da Cloudflare, cole o worker.js novo e clique em Deploy.';
        mostrar(/consulta às aulas continua/.test(msg) ? msg : msg + ' A consulta às aulas continua funcionando.', 'aviso');
      }
    } catch (e) {
      if (controle !== emCurso) return;
      if (e && e.message === 'sem_chave') mostrar('A chave deste aparelho sumiu (dados do site apagados?). Configure a IA de novo em ⚙.', 'aviso');
      else mostrar('Não consegui falar com a ponte. A consulta às aulas continua funcionando.', 'aviso');
    } finally {
      if (controle === emCurso) interromper();
    }
  }

  // ------------------------------------------------------------------ eventos
  // Q2.0: onde o estudante está (só leitura local, nada é enviado nem gravado). Sem contexto, nada muda.
  function lerContexto() {
    let c = null;
    try { c = window.UPContexto && window.UPContexto.atual(); } catch (e) { c = null; }
    const onde = get('#onde');
    // Na tela inicial não há aula nem revisão aberta.
    if (emCasa) c = null;
    emAvaliacao = !!(c && (c.avaliacao === true || c.atividade === 'Revisar (sem consultar)'));
    if (!c || !c.area) { onde.hidden = true; onde.textContent = ''; return; }
    const partes = [c.area];
    if (c.unidade) partes.push(c.unidade + (c.titulo ? ' · ' + c.titulo : ''));
    if (c.etapa) partes.push(c.etapa);
    if (c.atividade) partes.push(c.atividade);
    onde.textContent = 'Você está em: ' + partes.join(' › ');
    onde.hidden = false;
    // Pré-seleciona a aula aberta (só muda o seletor do Q; a prévia continua mostrando o que sairia).
    let i = c.etapaId ? aulas.findIndex(a => a.idEtapa === c.etapaId) : -1;
    if (i < 0 && c.unidade) { const k = aulas.map(a => a.codigo).lastIndexOf(c.unidade); i = k; }
    if (i >= 0 && i !== escolha.selectedIndex && !historico.length) { escolha.selectedIndex = i; pista = pergunta = 0; }
  }
  function abrirQ() {
    if (emCasa) return campo.focus();
    selecao = String((window.getSelection && window.getSelection()) || '').trim().slice(0, LIM.trecho);
    lerContexto();
    if (typeof atualizarParaPC === 'function') atualizarParaPC();
    tela.showModal();
    const avisos = document.getElementById('up-avisos');
    if (avisos && avisos.textContent.trim()) mostrar('Há um aviso de proteção dos seus dados na tela. Feche o Q para lê-lo.','aviso');
    if (!log.children.length) mostrar((livre ? 'Pergunte sobre qualquer assunto.' : 'Pergunte algo das suas aulas.') + ' Ao recarregar, a conversa desaparece.');
    ajustarModo(modo);
  }
  get('#abrir').onclick = abrirQ;
  // ------------------------------------------------------------------ tela inicial (22/12/2026, pedido do Flavio)
  // O app abre no QUANTUM; Universidade e Idiomas são áreas dentro dele. O endereço diz onde o estudante está:
  // sem nada = tela inicial; ./#estudar = última área de estudo; ./#quantum = tela inicial já pronta para escrever
  // (atalho do ícone no Android). Assim o botão Voltar e o recarregar funcionam. Nada é enviado nem gravado ao trocar.
  const guardada = { casa: null, area: null };
  function trocarConversa(paraCasa) {
    calar(); pararMic(); interromper(); tirarImagem();
    envioPendente = null; get('#previa').hidden = true;
    guardada[emCasa ? 'casa' : 'area'] = { modo, livre, historico, semPrevia, destino, falas: [...log.childNodes] };
    const g = guardada[paraCasa ? 'casa' : 'area'] || { modo: 'aulas', livre: false, historico: [], semPrevia: false, destino: lerPonte(), falas: [] };
    ({ modo, livre, historico, semPrevia, destino } = g);
    log.replaceChildren(...g.falas);
    emCasa = paraCasa;
  }
  function mostrarCasa() {
    if (tela.open) tela.close();
    if (window.__trilingua && window.__trilingua.stopAllAudio) window.__trilingua.stopAllAudio();
    trocarConversa(true);
    get('#casa').prepend(get('#corpo'));
    get('#casa').hidden = false; get('#abrir').hidden = true;
    document.body.classList.add('up-casa');
    selecao = '';
    lerContexto(); atualizarParaPC();
    // Com a IA ligada, a tela inicial começa na conversa livre; sem ela, na consulta às aulas, que funciona sem internet.
    if (!lerPonte()) { livre = false; ajustarModo('aulas'); }
    else if (!log.querySelector('.eu')) { livre = true; ajustarModo('ia'); }
    else ajustarModo(modo);
    if (!log.children.length) mostrar(lerPonte() ? 'Oi! Pergunte sobre qualquer assunto. Ao recarregar, a conversa desaparece.'
      : 'Oi! Pergunte algo das suas aulas. Para conversar sobre qualquer assunto, toque em “IA online” e ligue a IA. Ao recarregar, a conversa desaparece.');
    log.scrollTop = log.scrollHeight;
    window.scrollTo(0, 0);
  }
  function mostrarArea() {
    if (emCasa) trocarConversa(false);
    tela.append(get('#corpo'));
    get('#casa').hidden = true; get('#abrir').hidden = false;
    document.body.classList.remove('up-casa');
    window.scrollTo(0, 0);
  }
  function seguirEndereco() {
    if (location.hash === '#estudar') { if (emCasa) mostrarArea(); return; }
    const atalho = location.hash === '#quantum';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (!emCasa) mostrarCasa();
    if (!atalho) return;
    if (!livre) { reiniciar(); livre = true; }
    ajustarModo('ia');
    if (lerPonte()) campo.focus();
  }
  function irParaCasa() {
    // Se o estudo foi aberto pela tela inicial, volta por onde veio; se abriu direto em ./#estudar, troca o endereço.
    if (history.state && history.state.daCasa) return history.back();
    history.replaceState(null, '', location.pathname + location.search);
    seguirEndereco();
  }
  get('#areas').onclick = e => {
    const b = e.target.closest('[data-area]'); if (!b) return;
    const area = document.querySelector('#mode-switch [data-mode="' + b.dataset.area + '"]');
    if (area) area.click();
    history.pushState({ daCasa: true }, '', '#estudar');
    seguirEndereco();
  };
  const voltar = document.getElementById('ir-quantum');
  if (voltar) voltar.onclick = irParaCasa;
  window.addEventListener('popstate', seguirEndereco); // também cobre a troca do endereço à mão
  tela.addEventListener('close', calar);
  get('#fechar').onclick = () => { calar(); if (emCurso) emCurso.abort(); tela.close(); };
  get('#modoAulas').onclick = () => ajustarModo('aulas');
  get('#modoIA').onclick = () => { if (emCasa && modo !== 'ia') { reiniciar(); livre = true; } ajustarModo('ia'); };
  // Trocar entre aula e conversa livre começa uma conversa nova: o que foi dito numa não vai junto na outra.
  get('#livre').onclick = () => {
    calar(); reiniciar(); livre = !livre; mostrarLivre();
    mostrar(livre ? 'Conversa livre: pergunte sobre qualquer assunto. A aula não vai junto. A IA pode errar e não consulta a internet.'
      : 'De volta às aulas: a aula escolhida vai junto com a pergunta.');
  };
  get('#ajustes').onclick = () => mostrarConfig();
  get('#cfgSalvar').onclick = async () => {
    const url = urlValida(get('#cfgUrl').value);
    if (!url) return mostrar('Endereço inválido: use o endereço https da sua ponte, sem nada depois.','aviso');
    const atualP = lerPonte();
    let publica = atualP && atualP.url === url ? atualP.publica : null;
    try {
      if (publica) {
        const guardada = await operar('readonly', loja => loja.get('atual'));
        if (!guardada || guardada.publica !== publica) publica = null;
      }
      if (!publica) publica = await novoAparelho();
    } catch (e) {
      return mostrar('Este navegador não permitiu criar a chave do aparelho (modo anônimo?). A consulta às aulas continua funcionando.', 'aviso');
    }
    const jaAutorizado = !!(atualP && atualP.autorizado && atualP.url === url && atualP.publica === publica);
    localStorage.setItem(CHAVE_PONTE, JSON.stringify(jaAutorizado ? { url, publica, autorizado: true } : { url, publica }));
    reiniciar();
    await mostrarConfig();
    get('#iaOpcoes').hidden = modo !== 'ia';
    mostrarLivre();
    mostrar(jaAutorizado ? 'Mesmo endereço e mesmo código deste aparelho: nada mudou. Toque em "Testar a ponte" para conferir.'
      : 'Pronto neste aparelho. Falta colar a impressão na ponte (painel da Cloudflare). Depois é só perguntar.');
  };
  get('#cfgCopiar').onclick = async () => {
    const t = get('#cfgImpressao').textContent;
    try { await navigator.clipboard.writeText(t); get('#cfgEstado').textContent = 'Impressão copiada.'; }
    catch (e) { get('#cfgEstado').textContent = 'Não consegui copiar: toque e segure a impressão para copiar.'; }
  };
  // Q1.1: diagnóstico. Só vai o código do aparelho (como em toda pergunta); nenhuma pergunta, aula ou dado de estudo.
  const FALTA = {
    chave: 'Falta a chave da Groq na ponte: cadastre-a como segredo (Secret) no painel da Cloudflare, com o nome indicado no guia.',
    aparelho: 'A ponte ainda não reconhece este aparelho: cole a impressão acima na variável TOKENS_SHA256 e salve (pode levar alguns segundos).',
    ligar: 'Falta ligar: crie a variável PONTE_LIGADA com o valor sim.',
    hora: 'O relógio deste aparelho está diferente da hora certa. Ative data e hora automáticas e teste de novo.',
  };
  get('#cfgTestar').onclick = async () => {
    const p = lerPonte(), saida = get('#cfgEstado'), botao = get('#cfgTestar');
    if (!p || botao.disabled) return;
    if (!navigator.onLine) { saida.textContent = 'Sem internet agora.'; return; }
    saida.textContent = 'Testando…';
    botao.disabled = true;
    try {
      const r = await fetch(p.url + '/v1/estado', { method:'GET', redirect:'error', credentials:'omit', cache:'no-store',
        headers: { authorization: await assinar(p, 'GET', '/v1/estado', '') }, signal: AbortSignal.timeout ? AbortSignal.timeout(15000) : undefined });
      const e = await r.json().catch(() => ({}));
      if (!mesmaPonte(p, lerPonte())) { saida.textContent = ''; return; }  // desligada ou trocada durante o teste
      if (!r.ok || e.versao !== 'qp/1') saida.textContent = 'A ponte respondeu de um jeito inesperado. Confira o endereço e se o código colado é o mais novo.';
      else if (e.falta && FALTA[e.falta]) { saida.textContent = FALTA[e.falta]; if (e.falta === 'aparelho') { marcarAutorizado(p, false); simplificar(false); } }
      else {
        // Q1.2: a ponte está configurada; agora confere a ligação real com a Groq (lista de modelos, sem gerar texto).
        saida.textContent = 'Ponte pronta. Conferindo a Groq…';
        const rd = await fetch(p.url + '/v1/diagnostico', { method:'GET', redirect:'error', credentials:'omit', cache:'no-store',
          headers: { authorization: await assinar(p, 'GET', '/v1/diagnostico', '') }, signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
        const d = await rd.json().catch(() => ({}));
        if (!mesmaPonte(p, lerPonte())) { saida.textContent = ''; return; }
        if (rd.status === 404 || d.erro === 'nao_encontrado') {
          saida.textContent = 'A ponte está com o código antigo: no painel da Cloudflare, cole o worker.js novo e clique em Deploy.';
        } else if (rd.ok && d.groq === 'ok') {
          const g = e.cota_groq && Number(e.cota_groq.pedidos_dia);
          saida.textContent = 'Tudo pronto: conexão, chave e modelo ' + (d.modelo_disponivel ? 'principal' : 'reserva') + ' conferidos na Groq. '
            + 'A primeira pergunta confirma a IA. Limite da ponte: ' + (Number(e.limite_diario) || '?') + ' perguntas por dia neste aparelho.'
            + (g ? ' Cota informada pela Groq: ' + g + ' por dia.' : '');
          marcarAutorizado(p, true);
          simplificar(true);
          setTimeout(() => { if (mesmaPonte(p, lerPonte()) && get('#cfgTecnico').hidden) { get('#cfg').hidden = true; if (modo === 'ia' && (tela.open || emCasa)) mostrar('IA online pronta. Já pode perguntar.'); } }, 2500);
        } else if (d.groq !== 'falha') {
          saida.textContent = typeof d.mensagem === 'string' ? d.mensagem.slice(0, 240) : 'A ponte não conseguiu fazer o teste agora.';
        } else {
          const msg = typeof d.mensagem === 'string' ? d.mensagem.slice(0, 240) : 'Não consegui conferir a Groq.';
          const det = [d.status_groq ? 'status ' + Number(d.status_groq) : '', typeof d.codigo_groq === 'string' ? d.codigo_groq.slice(0, 48) : '',
            typeof d.erro_rede === 'string' ? d.erro_rede.slice(0, 40) : ''].filter(Boolean).join(', ');
          saida.textContent = 'A ponte está pronta, mas a Groq falhou: ' + msg + (det ? ' (' + det + ')' : '');
        }
      }
    } catch (err) {
      if (!mesmaPonte(p, lerPonte())) return;
      saida.textContent = err && err.message === 'sem_chave' ? 'A chave deste aparelho sumiu. Toque em "Desligar a IA neste aparelho" e configure de novo.'
        : 'Não consegui falar com a ponte. Confira o endereço (https://….workers.dev) e a internet.';
    } finally { botao.disabled = false; }
  };
  get('#cfgDesligar').onclick = async () => {
    localStorage.removeItem(CHAVE_PONTE);
    await apagarAparelho();
    reiniciar();
    mostrar('A IA foi desligada neste aparelho. Para cortar também na ponte, tire a impressão da variável TOKENS_SHA256.');
    ajustarModo('aulas');
  };
  get('#nova').onclick = () => { calar(); reiniciar(); mostrar('Nova conversa: a IA não lembra das mensagens anteriores.'); };
  get('#trecho').onclick = () => prepararIA('Explique este trecho de forma clara.', selecao, 'trecho');
  get('#explicar').onclick = () => prepararIA('Explique a ideia central desta aula.', null, 'explicar');
  get('#cfgVer').onclick = () => {
    const abrir = get('#cfgTecnico').hidden;
    get('#cfgTecnico').hidden = !abrir;
    get('#cfgVer').setAttribute('aria-expanded', String(abrir));
  };
  get('#enviar').onclick = () => enviarIA();
  // P11 (21/12/2026, aprovado pelo Flavio): deixa um pedido curto para o QUANTUM do PC. Vai cifrado com a chave da
  // conta; no PC, o comando "fila" mostra o pedido e nada é feito sem o "sim" do Flavio lá (porta única + guardião).
  const contaAtiva = () => !!(window.UPConta && window.UPConta.lerMeta().ativa && window.UPPonte.configurada());
  atualizarParaPC = () => { get('#paraPC').hidden = !contaAtiva(); };
  atualizarParaPC();
  get('#paraPC').onclick = async () => {
    const texto = campo.value.trim().replace(/\s+/g, ' ');
    if (!texto) return mostrar('Escreva o pedido para o PC no campo (ex.: criar nota resumo_u03) e toque em 💻.', 'aviso');
    if (texto.length > 400) return mostrar('O pedido para o PC aceita até 400 letras. Encurte e toque em 💻 de novo.', 'aviso');
    if (!contaAtiva()) return mostrar('Para mandar pedidos ao PC, entre na Conta QUANTUM (fim da Trilha) neste aparelho.', 'aviso');
    get('#paraPC').disabled = true;
    try {
      const bloco = await window.UPConta.pedidoCifrado(texto.slice(0, 400));
      if (!bloco) return mostrar('A chave da conta sumiu deste aparelho. Entre na conta de novo.', 'aviso');
      const r = await window.UPPonte.fila(bloco);
      if (r.status === 200) { campo.value = ''; mostrar('💻 Enviado ao PC: “' + texto.slice(0, 400) + '”. No QUANTUM do PC, digite "fila": nada é feito sem o seu sim lá.'); }
      else mostrar((r.dados && typeof r.dados.mensagem === 'string' ? r.dados.mensagem.slice(0, 200) : 'A ponte não aceitou o pedido.') + ' Se a ponte for antiga, faça o Deploy do worker novo.', 'aviso');
    } catch (e) { mostrar('Não consegui falar com a ponte. Tente de novo.', 'aviso'); }
    finally { get('#paraPC').disabled = false; }
  };
  // P8b (20/12/2026, decisão do Flavio): falar a pergunta. Aviso no primeiro uso; o texto só vai ao campo,
  // nunca é enviado sozinho. Sem reconhecimento de fala no navegador, o botão não aparece.
  const Reconhecer = window.SpeechRecognition || window.webkitSpeechRecognition;
  const CHAVE_MIC = 'quantum_mic_aviso_v1';
  let ouvindo = null;
  function pararMic() {
    if (ouvindo) { const o = ouvindo; ouvindo = null; try { o.abort(); } catch (e) {} }
    get('#falar').setAttribute('aria-pressed', 'false'); get('#falar').textContent = '🎤';
  }
  function ligarMic() {
    const rec = new Reconhecer();
    rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1; rec.continuous = false;
    rec.onresult = ev => {
      const t = ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript;
      if (typeof t === 'string' && t.trim()) { campo.value = t.trim().slice(0, 400); campo.focus(); }
    };
    rec.onerror = ev => { if (ouvindo === rec && ev && ev.error !== 'aborted') mostrar(ev.error === 'not-allowed' ? 'O microfone não foi liberado neste navegador.' : 'Não entendi a fala. Tente de novo ou digite.', 'aviso'); };
    rec.onend = () => { if (ouvindo === rec) { ouvindo = null; pararMic(); } };
    ouvindo = rec;
    get('#falar').setAttribute('aria-pressed', 'true'); get('#falar').textContent = '⏹';
    try { rec.start(); } catch (e) { pararMic(); }
  }
  if (Reconhecer) get('#falar').hidden = false;
  get('#falar').onclick = () => {
    if (ouvindo) return pararMic();
    if (localStorage.getItem(CHAVE_MIC) !== '1') { get('#micAviso').hidden = false; return get('#micOk').focus(); }
    ligarMic();
  };
  get('#micOk').onclick = () => { localStorage.setItem(CHAVE_MIC, '1'); get('#micAviso').hidden = true; ligarMic(); };
  get('#micNao').onclick = () => { get('#micAviso').hidden = true; };
  tela.addEventListener('close', pararMic);
  get('#foto').onclick = () => get('#fotoArq').click();
  get('#fotoTirar').onclick = () => tirarImagem();
  get('#fotoArq').onchange = async () => {
    const arquivo = get('#fotoArq').files && get('#fotoArq').files[0];
    if (!arquivo) return;
    let url = null;
    try { url = /^image\//.test(arquivo.type) ? await reduzirImagem(arquivo) : null; } catch (e) { url = null; }
    if (!url) { tirarImagem(); return mostrar('Não consegui usar essa imagem. Tente uma foto JPG ou PNG.', 'aviso'); }
    imagemAnexada = url;
    get('#fotoMini').src = url;  // miniatura: confira o que vai antes de enviar
    get('#fotoNome').textContent = '📷 Imagem pronta (' + Math.round(url.length * 0.75 / 1024) + ' KB): vai junto com a próxima pergunta.';
    get('#fotoInfo').hidden = false;
    campo.focus();
  };
  get('#cancelar').onclick = () => { envioPendente = null; tirarImagem(); get('#previa').hidden = true; mostrar('Cancelado. Nada foi enviado.'); };
  get('#parar').onclick = () => { interromper(); mostrar('Parei de esperar. A IA pode ter recebido a pergunta.', 'aviso'); };
  get('form').onsubmit = e => {
    e.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    campo.value = '';
    campo.blur();
    if (modo === 'ia' && lerPonte()) prepararIA(texto); else responderLocal(texto);
  };
  get('#mais').onclick = () => ajustarMais(get('#mais').getAttribute('aria-expanded') !== 'true');
  get('#resumo').onclick = () => mostrar(atual().codigo+' · '+atual().ideia);
  escolha.onchange = () => { pista = pergunta = 0; if (modo === 'aulas') get('#resumo').click(); };
  get('#quiz').onclick = () => mostrar(atual().codigo+' · '+atual().perguntas[pergunta++ % atual().perguntas.length].q);
  get('#pista').onclick = () => mostrar(atual().codigo+' · '+atual().pontos[pista++ % atual().pontos.length]);
  seguirEndereco();
})();
