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
  if (document.getElementById('up-q')) return;
  // 22/12/2026: o QUANTUM existe mesmo sem aulas; nesse caso fica só a conversa livre.
  const temAulas = aulas.length > 0;

  const CHAVE_PONTE = 'quantum_ponte_v2';
  // A versão 1 guardava um código que funcionava como senha; ela é apagada e o aparelho precisa ser configurado de novo.
  try { localStorage.removeItem('quantum_ponte_v1'); } catch (e) {}
  // total 7000 (era 11000): a ponte aceita até 8000, para caber no limite por minuto do plano gratuito da Groq.
  const LIM = { historico: 10, texto: 2000, total: 7000, trecho: 3000 };

  const host = document.createElement('div');
  host.id = 'up-q';
  (document.getElementById('app-shell') || document.body).append(host);
  const ui = host.attachShadow({mode:'open'});
  // Ícones desenhados no próprio app (nenhum arquivo externo): iguais no Android e no Windows.
  const ICONE = Object.fromEntries(Object.entries({
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', fechar: '<path d="M6 6l12 12M18 6 6 18"/>', mais: '<path d="M12 5v14M5 12h14"/>',
    troca: '<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/>', enviar: '<path d="M12 20V4m-7 7 7-7 7 7"/>',
    mic: '<path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5 11a7 7 0 0 0 14 0M12 18v3"/>',
    pc: '<path d="M4 5h16v11H4ZM9 20h6M12 16v4"/>', parar: '<path d="M7 7h10v10H7Z"/>',
    som: '<path d="M4 9v6h4l5 4V5L8 9ZM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
    escudo: '<path d="M12 2l8 3v6q0 7-8 11-8-4-8-11V5ZM9 12l2 2 4-5"/>',
  }).map(([n, d]) => [n, '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>']));
  ui.innerHTML = `
    <style>
      /* As cores vêm de fonte/visual.css (--q-*): atravessam o Shadow DOM e trocam sozinhas no modo escuro. */
      *{box-sizing:border-box}
      button,input,select{font:inherit;color:inherit;border:1px solid var(--q-linha);border-radius:14px;padding:10px 14px;background:var(--q-sup);min-height:44px}
      button{cursor:pointer;font-weight:600}
      button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid var(--q-tinta);outline-offset:2px}
      button:disabled{opacity:.55}
      svg{width:22px;height:22px;flex:none;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
      .so-icone{display:inline-grid;place-items:center;flex:none;width:44px;padding:0;border:0;background:transparent;color:var(--q-suave)}
      .so-icone[aria-pressed="true"]{background:var(--q-sutil);color:var(--q-tinta)}
      .principal{background:var(--q-cor);border-color:var(--q-cor);color:#fff}
      #abrir{position:fixed;bottom:calc(8px + max(0px,env(safe-area-inset-bottom) - 6px));right:max(10px,calc(50% - 328px));z-index:60;width:48px;height:48px;padding:0;background:var(--q-cor);color:#fff;border:0;border-radius:16px;font:bold 23px Georgia}
      dialog{position:fixed;inset:auto max(10px,calc(50% - 330px)) max(10px,env(safe-area-inset-bottom)) auto;margin:0;padding:0;width:min(430px,calc(100vw - 20px));max-width:none;max-height:92vh;max-height:92dvh;border:1px solid var(--q-linha);border-radius:24px;color:var(--q-ink);background:var(--q-fundo);font:16px/1.5 system-ui;box-shadow:0 10px 48px #0a0e2040;overflow:auto}
      dialog::backdrop{background:#0a0e2080}
      header,nav,.linha{display:flex;align-items:center;gap:8px;padding:12px}
      header{background:var(--q-sup);border-bottom:1px solid var(--q-linha);padding:8px 8px 8px 16px}
      header>div{flex:1}header b{letter-spacing:.05em}small{display:block;font-size:13px;color:var(--q-suave)}
      select{margin:8px 12px;width:calc(100% - 24px);font-size:16px}
      #corpo{position:relative}
      #onde{margin:8px 12px 0;padding:0;background:none;border:0;font-size:13px;color:var(--q-suave)}
      #log{height:clamp(180px,38dvh,380px);overflow:auto;padding:16px;overscroll-behavior:contain}
      p{margin:0;overflow-wrap:anywhere;white-space:pre-line}
      #log>p{padding:12px 16px;margin:0 0 14px;border-radius:18px;background:var(--q-sup);border:1px solid var(--q-linha)}
      #log>.eu{margin-left:auto;width:fit-content;max-width:86%;background:var(--q-eu);border-color:transparent;border-radius:20px 20px 6px 20px}
      #log>.aviso{background:var(--q-aviso);border-color:var(--q-aviso-linha)}
      .fala{margin:0 0 14px;padding:14px 8px 4px 16px;border:1px solid var(--q-linha);border-radius:6px 20px 20px 20px;background:var(--q-sup)}
      .fala p{padding-right:8px}
      .fala .pe{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;min-height:10px}
      .ouvir{color:var(--q-tinta)}
      .oferta{margin:10px auto 6px 0;border:0;background:var(--q-sutil);color:var(--q-tinta)}
      #continuar{display:flex;align-items:center;gap:14px;width:100%;padding:10px;margin:0 0 14px;text-align:left;border-radius:20px;line-height:1.3}
      #continuar svg{width:76px;height:76px;border-radius:13px;stroke:none}
      #continuar span{display:grid;gap:3px;min-width:0}#continuar small{font-weight:500}#continuar em{font-style:normal;color:var(--q-tinta);font-size:15px}
      #menu{position:absolute;top:8px;right:8px;z-index:3;display:grid;min-width:230px;padding:8px;border:1px solid var(--q-linha);border-radius:20px;background:var(--q-sup);box-shadow:0 10px 30px #0a0e2033}
      #menu button{border:0;text-align:left;min-height:48px}
      #livre[aria-pressed="true"]::after{content:' ✓';color:var(--q-tinta)}
      #iaOpcoes{flex-wrap:wrap;padding-bottom:0}
      #acoes{flex-wrap:wrap;padding:0 12px 8px}
      #acoes button{font-size:14px;color:var(--q-tinta)}
      form{margin:0 12px 12px;padding:8px;border:1px solid var(--q-suave);border-radius:24px;background:var(--q-sup)}
      form:focus-within{border-color:var(--q-tinta);box-shadow:0 0 0 2px var(--q-tinta)}
      #campo{display:block;width:100%;border:0;outline:none;background:none;font-size:16px;padding:10px}
      #campo::placeholder{color:var(--q-suave);opacity:1}
      .ferramentas{display:flex;align-items:center;gap:4px}
      #modo{display:flex;align-items:center;gap:7px;margin-right:auto;padding:0 12px;border:0;font-size:14px;white-space:nowrap;background:var(--q-sutil);color:var(--q-tinta)}
      #modo svg{width:18px;height:18px}
      #buscar{width:48px;height:48px;color:#fff;background:var(--q-cor);border-radius:16px}
      .caixa{margin:0 12px 10px;padding:14px;border:1px solid var(--q-linha);border-radius:18px;background:var(--q-sup);font-size:15px}
      .caixa p{margin:0 0 8px}
      .caixa input{width:100%;min-width:0}
      .caixa .linha{padding:6px 0 0;flex-wrap:wrap}
      #previa{position:absolute;inset:0;z-index:4;display:flex;align-items:flex-end;justify-content:center;background:#0a0e2099}
      #folha{display:flex;flex-direction:column;gap:12px;width:100%;max-width:520px;max-height:100%;overflow:auto;padding:20px;border-radius:26px 26px 0 0;background:var(--q-sup)}
      #folha h2{display:flex;align-items:center;gap:12px;margin:0;font-size:21px;line-height:1.2}
      #folha h2 svg{box-sizing:content-box;padding:11px;border-radius:14px;background:var(--q-aviso);color:var(--q-aviso-tinta)}
      #folha h3{margin:0 0 4px;font-size:15px}
      #folha:focus{outline:0}#folha>*{flex:none}
      /* Só o texto rola, começando pelo que sai; título e botões ficam à vista. */
      #folha>#previaTexto{flex:0 1 auto;min-height:110px;overflow:auto;display:grid;gap:12px;align-content:start;font-size:15px}
      .sai{padding:12px 14px;border:1px solid var(--q-aviso-linha);border-radius:18px;background:var(--q-aviso)}.sai h3{color:var(--q-aviso-tinta)}
      .sai small{margin-top:6px}
      .fica{padding:0 4px;color:var(--q-suave)}.fica h3{color:var(--q-ok)}
      #folha label{display:flex;align-items:center;gap:10px;min-height:44px;font-size:15px}
      #previaSempre{width:22px;height:22px;min-height:0;margin:0;accent-color:var(--q-cor)}
      #folha .linha{padding:0;flex-wrap:wrap}#folha .linha button{flex:1 1 130px;min-height:50px}
      code{font-size:13px;overflow-wrap:anywhere;user-select:all}
      @media(max-width:359px){#abrir{right:6px;width:44px;height:44px;bottom:calc(10px + max(0px,env(safe-area-inset-bottom) - 6px))}#modo svg{display:none}#log{padding:12px}#folha{padding:14px;gap:8px}}
      @media(min-width:1024px){#abrir{right:32px;bottom:32px;width:56px;height:56px;font-size:26px}dialog{inset:auto 32px 32px auto}}
      #casa{display:flex;flex-direction:column;flex:1;min-height:0;color:var(--q-ink);background:var(--q-fundo);font:16px/1.5 system-ui}
      #casa #corpo{display:flex;flex-direction:column;flex:1;min-height:0;overflow:auto}
      #casa #corpo>*{flex-shrink:0}
      #casa #log{flex:1 1 120px;min-height:120px;height:auto}
      #casa #corpo>:not(#previa,#menu){width:calc(100% - 24px);max-width:720px;margin-left:auto;margin-right:auto}
      #casa #corpo>#log,#casa #corpo>.linha,#casa #corpo>nav{width:100%}
      @media(min-width:1024px){#casa form{margin-bottom:12px}#casa #previa{align-items:center}#casa #folha{border-radius:26px;padding:28px}}
      [hidden]{display:none!important}
    </style>
    <button id="abrir" aria-label="Abrir QUANTUM" aria-haspopup="dialog">Q</button>
    <dialog aria-label="QUANTUM">
      <header><div><b>QUANTUM</b><small id="sub">Consulta local às aulas</small></div><button id="menuQ" class="so-icone" type="button" aria-label="Menu da conversa" aria-expanded="false">${ICONE.menu}</button><button id="fechar" class="so-icone" aria-label="Fechar">${ICONE.fechar}</button></header>
      <div id="corpo">
      <div id="menu" role="group" aria-label="Menu da conversa" hidden>
        <button id="nova" type="button">Nova conversa</button>
        <button id="livre" type="button" aria-pressed="false">Conversa livre, sem a aula</button>
        <button id="ajustes" type="button">Configurar a IA online</button>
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
        <select id="nivel" aria-label="Seu nível neste assunto" style="margin:0;width:auto;flex:1">
          <option value="iniciante">Estou começando</option>
          <option value="intermediario" selected>Já sei o básico</option>
          <option value="avancado">Tenho boa base</option>
        </select>
        <button id="explicar">Explicar esta aula</button>
        <button id="trecho" hidden>Explicar o trecho selecionado</button>
      </div>
      <p id="fotoInfo" class="linha" hidden><img id="fotoMini" alt="Imagem anexada" style="max-height:64px;max-width:96px;border-radius:6px"><span id="fotoNome"></span> <button id="fotoTirar" type="button">Tirar imagem</button></p>
      <div id="log" role="log" aria-live="polite"></div>
      <div id="previa" hidden><div id="folha" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="previaTitulo">
        <h2 id="previaTitulo">${ICONE.escudo}Enviar para a IA online?</h2>
        <div id="previaTexto"></div>
        <label><input type="checkbox" id="previaSempre"> Não perguntar de novo nesta conversa</label>
        <div class="linha"><button id="cancelar" type="button">Cancelar</button><button id="enviar" class="principal" type="button">Autorizar uma vez</button></div>
      </div></div>
      <div id="micAviso" class="caixa" hidden>
        <p>Para virar texto, o navegador envia o áudio da sua fala ao serviço de voz dele (no Android, o Google). Só enquanto o microfone estiver ligado; o app não grava áudio. O texto aparece no campo para você conferir antes de enviar.</p>
        <div class="linha"><button id="micOk" class="principal" type="button">Entendi, usar o microfone</button><button id="micNao" type="button">Agora não</button></div>
      </div>
      <nav id="acoes"><button id="mais" type="button" aria-expanded="false">Revisar uma aula</button><button id="resumo">Resumo</button><button id="quiz">Me pergunte</button><button id="pista">Outra pista</button></nav>
      <form><input id="campo" aria-label="Pergunta" placeholder="Pergunte sobre as aulas" maxlength="400" autocomplete="off" required>
        <div class="ferramentas"><button id="foto" class="so-icone" type="button" aria-label="Anexar imagem à próxima pergunta">${ICONE.mais}</button><input type="file" id="fotoArq" accept="image/*" hidden>
        <button id="modo" type="button">${ICONE.troca}<span></span></button>
        <button id="falar" class="so-icone" type="button" aria-label="Falar a pergunta" aria-pressed="false" hidden>${ICONE.mic}</button><button id="paraPC" class="so-icone" type="button" aria-label="Mandar para o PC" title="Mandar para o PC" hidden>${ICONE.pc}</button><button id="parar" type="button" hidden>Parar</button><button id="buscar" class="so-icone" aria-label="Enviar">${ICONE.enviar}</button></div></form>
      </div>
    </dialog>
    <section id="casa" aria-label="QUANTUM" hidden>
    </section>`;
  const get = s => ui.querySelector(s);
  const tela = get('dialog'), log = get('#log'), escolha = get('#aula'), campo = get('#campo');
  aulas.forEach((a,i) => escolha.add(new Option(a.codigo+' · '+a.titulo, i)));
  if (temAulas) escolha.selectedIndex = aulas.length - 1;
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
  function calar() { if (voz && (voz.speaking || voz.pending)) voz.cancel(); if (falando) { rotularOuvir(falando, false); } falando = null; }
  function rotularOuvir(b, tocando) {
    b.setAttribute('aria-pressed', String(tocando)); b.setAttribute('aria-label', tocando ? 'Parar de ouvir' : 'Ouvir resposta');
    b.innerHTML = tocando ? ICONE.parar : ICONE.som; // só ícones fixos do app
  }
  function botaoOuvir(texto) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ouvir so-icone'; rotularOuvir(b, false);
    b.onclick = () => {
      if (falando === b) return calar();
      calar();
      const u = new SpeechSynthesisUtterance(texto.replace(/[*_#`]/g, ''));
      u.lang = 'pt-BR'; u.rate = 1;
      const pt = voz.getVoices().find(v => /^pt(-|_)BR/i.test(v.lang)) || voz.getVoices().find(v => /^pt/i.test(v.lang));
      if (pt) u.voice = pt;
      u.onend = u.onerror = () => { if (falando === b) calar(); };
      falando = b; rotularOuvir(b, true);
      voz.speak(u);
    };
    return b;
  }
  // Cartão "Continuar aula" da tela inicial. Só lê onde o estudo parou (app/universidade.js); some na primeira pergunta.
  const cartao = document.createElement('button');
  cartao.type = 'button'; cartao.id = 'continuar';
  cartao.innerHTML = '<svg viewBox="0 0 84 84" aria-hidden="true"><path fill="#4a4497" d="M0 0h84v84H0z"/><circle cx="55" cy="33" r="20" fill="#7a70c4"/><circle cx="55" cy="33" r="14" fill="#ffe3c0"/><path fill="#8d80d3" d="M0 52l28-18 20 14 14-7 22 12v31H0"/><path fill="#554fa6" d="M0 62l30-12 24 12 30-10v32H0"/><path fill="#1f2455" d="M0 76q50-2 84-16v24H0M66 40l-9 26h18z"/></svg><span><small></small><b></b><em>Continuar aula</em></span>';
  cartao.onclick = () => { irParaArea('estudos'); window.UPContinuar.abrir(); };
  function mostrarCartao() {
    let c = null;
    try { c = window.UPContinuar && window.UPContinuar.atual(); } catch (e) { c = null; }
    cartao.remove();
    if (!emCasa || !c || log.querySelector('.eu')) return;
    cartao.querySelector('small').textContent = 'Universidade, ' + c.codigo;
    cartao.querySelector('b').textContent = c.titulo;
    log.append(cartao);
  }
  function mostrar(texto, classe='', oferta=null) {
    if (classe === 'eu') calar(); // nova pergunta: para a fala anterior
    const p = document.createElement('p');
    if (classe === 'ia') formatarIA(p, texto);
    else p.textContent = texto;  // nunca HTML: o texto entra sempre como texto puro
    if (classe) p.className = classe;
    if (classe === 'eu') cartao.remove();
    if (classe === 'eu' || classe === 'aviso') log.append(p);
    else { // resposta: um balão com o texto e, no rodapé, os botões (fora do parágrafo: o texto fica igual)
      const fala = document.createElement('div'), pe = document.createElement('div');
      fala.className = 'fala'; pe.className = 'pe';
      if (oferta) pe.append(oferta);
      if (voz && texto.length > 20) pe.append(botaoOuvir(texto));
      fala.append(p, pe); log.append(fala);
    }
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
    // Nada nas aulas: oferece a IA online ali mesmo. O toque só abre o pedido de autorização; nada é enviado antes.
    let oferta = null;
    if (!r.principal && !emAvaliacao && navigator.onLine) {
      oferta = document.createElement('button');
      oferta.type = 'button'; oferta.className = 'oferta'; oferta.textContent = 'Perguntar à IA online';
      oferta.onclick = () => {
        if (emCurso) return;
        if (modo !== 'ia') irParaIA();
        if (lerPonte()) prepararIA(texto, null, null, true); else campo.value = texto;
      };
    }
    mostrar(partes.join('\n\n'), '', oferta);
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
    if (!temAulas) livre = true;
    const ia = modo === 'ia', solta = ia && livre, configurada = !!lerPonte();
    get('#livre').hidden = !ia || !temAulas; get('#nova').hidden = !ia;
    get('#iaOpcoes').hidden = !ia || solta || !configurada; // nível e explicar: só valem para uma aula
    get('#livre').setAttribute('aria-pressed', String(livre));
    escolha.hidden = solta || (!ia && get('#mais').getAttribute('aria-expanded') !== 'true');
    get('#nivel').hidden = solta;
    get('#explicar').hidden = !ia || solta || !configurada;
    get('#trecho').hidden = !ia || solta || !configurada || !selecao;
    get('#onde').hidden = solta || !get('#onde').textContent;
    campo.maxLength = solta ? LIM.texto : 400;
    campo.placeholder = solta ? 'Pergunte qualquer coisa' : 'Pergunte sobre as aulas';
  }
  function ajustarModo(novo) {
    if (!temAulas) novo = 'ia'; // sem aulas não há o que consultar no aparelho
    if (novo !== modo) reiniciar();
    modo = novo;
    const ia = modo === 'ia';
    get('#modo').dataset.modo = modo;
    get('#modo span').textContent = ia ? 'IA online' : 'Minhas aulas';
    get('#modo').setAttribute('aria-label', ia ? 'IA online. Trocar para Minhas aulas' : 'Minhas aulas. Trocar para a IA online');
    get('#modo').hidden = !temAulas;
    abrirMenu(false);
    get('#sub').textContent = ia ? 'IA pela sua ponte privada' : 'Consulta local às aulas';
    get('#acoes').hidden = ia || !temAulas;
    ajustarMais(false);
    const configurada = !!lerPonte();
    get('#foto').hidden = !(ia && configurada);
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
      + '• sua pergunta: “' + ultima + '”\n'
      + (pedido.contexto.aula ? '• a aula ' + pedido.contexto.aula.codigo + ' · ' + pedido.contexto.aula.titulo + '\n' : '')
      + (!pedido.contexto.trecho ? '' : deSelecao ? '• TODO o texto que você selecionou na tela (' + pedido.contexto.trecho.length + ' caracteres; confira se não tem anotação sua): “'
          + pedido.contexto.trecho + '”\n'
        : '• um trecho desta aula (' + pedido.contexto.trecho.length + ' caracteres, conteúdo do curso)\n')
      + (pedido.imagem ? '• a imagem que você anexou (' + Math.round(pedido.imagem.length * 0.75 / 1024) + ' KB; confira se não mostra dados pessoais)\n' : '')
      + (anteriores ? '• as ' + anteriores + ' mensagens anteriores desta conversa\n' : '')
      + (pedido.contexto.etapa ? '• a etapa: ' + pedido.contexto.etapa + '\n' : '')
      + (pedido.contexto.nivel ? '• o nível que você escolheu: ' + (NOMES_NIVEL[pedido.contexto.nivel] || pedido.contexto.nivel) + '\n' : '')
      + (pedido.contexto.anteriores ? '• os títulos das aulas anteriores do currículo (conteúdo do curso): '
          + pedido.contexto.anteriores.map(x => x.codigo).join(', ') + '\n' : '')
      + 'Não vai: seu progresso, suas respostas, anotações, cópias ou nada salvo no aparelho.'
      + (pedido.cortadas > 0 ? '\n' + pedido.cortadas + (pedido.cortadas === 1 ? ' mensagem antiga NÃO será enviada' : ' mensagens antigas NÃO serão enviadas') + ' (limite de tamanho; a IA não verá).' : '');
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
  function prepararIA(texto, trechoEscolhido, intencao, sempreMostrar) {
    // MAPII: em "Revisar (sem consultar)" a IA fica pausada para a resposta valer como evidência independente.
    if (emAvaliacao) { mostrar(texto,'eu'); return mostrar('Durante "Revisar (sem consultar)", a IA fica pausada: responda primeiro, sem consulta. Depois de registrar, a IA pode ajudar a entender.','aviso'); }
    if (!navigator.onLine) { mostrar(texto,'eu'); mostrar('Sem internet agora: respondi pela consulta às aulas.','aviso'); return responderLocal(texto,false); }
    if (emCurso || modo !== 'ia') return;
    if (!mesmaPonte(destino, lerPonte())) reiniciar();
    if (!destino) return ajustarModo(temAulas ? 'aulas' : 'ia');
    const pedido = montarPedido(texto, trechoEscolhido, intencao);
    envioPendente = { pedido, texto, ponte: destino };
    if (semPrevia && !sempreMostrar && !trechoEscolhido && !pedido.imagem) return enviarIA();
    mostrarPrevia(destino.url, descrever(pedido, !!trechoEscolhido));
    get('#previaSempre').checked = false; get('#enviar').textContent = 'Autorizar uma vez';
    get('#previa').hidden = false;
    // O foco vai para a folha, não para o botão: Enter segurado não pode autorizar sozinho.
    get('#previaTexto').scrollTop = 0; get('#folha').focus();
  }
  // O texto de descrever() continua inteiro; aqui ele só é dividido em "o que sai" e "o que fica".
  function mostrarPrevia(url, texto) {
    const corte = texto.lastIndexOf('Não vai:'), nl = texto.indexOf('\n');
    const parte = (classe, titulo, corpo, nota) => {
      const d = document.createElement('div'), h = document.createElement('h3'), p = document.createElement('p');
      d.className = classe; h.textContent = titulo; p.textContent = corpo; d.append(h, p);
      if (nota) { const n = document.createElement('small'); n.textContent = nota; d.append(n); }
      return d;
    };
    get('#previaTexto').replaceChildren(
      parte('sai', 'Vai sair do aparelho', texto.slice(nl + 1, corte).trim(), 'Para: Groq, pela sua ponte (' + url + ')'),
      parte('fica', 'Fica só com você', texto.slice(corte)));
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
      if (e && e.message === 'sem_chave') mostrar('A chave deste aparelho sumiu (dados do site apagados?). Configure a IA de novo no menu da conversa.', 'aviso');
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
    if (!log.children.length) mostrar((livre || !temAulas ? 'Pergunte sobre qualquer assunto.' : 'Pergunte algo das suas aulas.') + ' Ao recarregar, a conversa desaparece.');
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
    if (!lerPonte()) { livre = !temAulas; ajustarModo('aulas'); }
    else if (!log.querySelector('.eu')) { livre = true; ajustarModo('ia'); }
    else ajustarModo(modo);
    if (!log.children.length) mostrar(lerPonte() ? 'Oi! Pergunte sobre qualquer assunto. Ao recarregar, a conversa desaparece.'
      : !temAulas ? 'Oi! As aulas não carregaram. Para conversar, ligue a IA online abaixo. Ao recarregar, a conversa desaparece.'
      : 'Oi! Pergunte algo das suas aulas. Para conversar sobre qualquer assunto, toque em “Minhas aulas”, embaixo, e ligue a IA online. Ao recarregar, a conversa desaparece.');
    mostrarCartao(); marcarBarra();
    log.scrollTop = log.scrollHeight;
    window.scrollTo(0, 0);
  }
  function mostrarArea() {
    if (emCasa) trocarConversa(false);
    tela.append(get('#corpo'));
    get('#casa').hidden = true; get('#abrir').hidden = false;
    document.body.classList.remove('up-casa');
    marcarBarra();
    window.scrollTo(0, 0);
  }
  function seguirEndereco() {
    if (location.hash === '#estudar') { if (emCasa) mostrarArea(); return; }
    const atalho = location.hash === '#quantum';
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    if (!emCasa) mostrarCasa();
    if (!atalho) return;
    if (!livre) { reiniciar(); livre = true; }
    ajustarModo('ia'); mostrarCartao();
    if (lerPonte()) campo.focus();
  }
  function irParaCasa() {
    // Se o estudo foi aberto pela tela inicial, volta por onde veio; se abriu direto em ./#estudar, troca o endereço.
    if (history.state && history.state.daCasa) return history.back();
    history.replaceState(null, '', location.pathname + location.search);
    seguirEndereco();
  }
  // Barra das áreas (fonte/build_app.py): Conversa, Universidade e Idiomas, sempre no mesmo lugar.
  const barra = document.getElementById('areas'), voltar = document.getElementById('ir-quantum');
  function abrirArea() {
    if (!emCasa) return;
    history.pushState({ daCasa: true }, '', '#estudar');
    seguirEndereco();
  }
  function irParaArea(area) { const b = document.querySelector('#mode-switch [data-mode="' + area + '"]'); if (b) b.click(); }
  if (barra) barra.addEventListener('click', e => { if (e.target.closest('[data-mode]')) abrirArea(); });
  function marcarBarra() {
    if (voltar) voltar.setAttribute('aria-current', emCasa ? 'page' : 'false');
    document.querySelectorAll('#mode-switch [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(!emCasa && b.classList.contains('on'))));
  }
  if (voltar) voltar.onclick = () => { if (emCasa) campo.focus(); else irParaCasa(); };
  window.addEventListener('popstate', seguirEndereco); // também cobre a troca do endereço à mão
  tela.addEventListener('close', calar);
  get('#fechar').onclick = () => { calar(); if (emCurso) emCurso.abort(); tela.close(); };
  function irParaIA() { if (emCasa && modo !== 'ia') { reiniciar(); livre = true; } ajustarModo('ia'); }
  get('#modo').onclick = () => modo === 'ia' ? ajustarModo('aulas') : irParaIA();
  // Menu da conversa: na tela inicial abre pelo cabeçalho do app; dentro das áreas, pelo cabeçalho da janela.
  const botoesMenu = [get('#menuQ'), document.getElementById('abrir-menu')].filter(Boolean);
  function abrirMenu(sim) { get('#menu').hidden = !sim; botoesMenu.forEach(b => b.setAttribute('aria-expanded', String(sim))); }
  botoesMenu.forEach(b => { b.onclick = () => { const abrir = get('#menu').hidden; abrirMenu(abrir); if (abrir) get('#menu').querySelector('button:not([hidden])').focus(); }; });
  get('#corpo').addEventListener('click', e => { if (!e.target.closest('#menu')) abrirMenu(false); });
  get('#menu').addEventListener('click', () => abrirMenu(false));
  get('#menu').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); abrirMenu(false); (emCasa ? botoesMenu.at(-1) : botoesMenu[0]).focus(); } };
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
    get('#foto').hidden = modo !== 'ia';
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
    if (!texto) return mostrar('Escreva o pedido para o PC no campo (ex.: criar nota resumo_u03) e toque no botão do computador.', 'aviso');
    if (texto.length > 400) return mostrar('O pedido para o PC aceita até 400 letras. Encurte e toque no botão do computador de novo.', 'aviso');
    if (!contaAtiva()) return mostrar('Para mandar pedidos ao PC, entre na Conta QUANTUM (fim da Trilha) neste aparelho.', 'aviso');
    get('#paraPC').disabled = true;
    try {
      const bloco = await window.UPConta.pedidoCifrado(texto.slice(0, 400));
      if (!bloco) return mostrar('A chave da conta sumiu deste aparelho. Entre na conta de novo.', 'aviso');
      const r = await window.UPPonte.fila(bloco);
      if (r.status === 200) { campo.value = ''; mostrar('Enviado ao PC: “' + texto.slice(0, 400) + '”. No QUANTUM do PC, digite "fila": nada é feito sem o seu sim lá.'); }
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
    get('#falar').setAttribute('aria-pressed', 'false'); get('#falar').innerHTML = ICONE.mic;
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
    get('#falar').setAttribute('aria-pressed', 'true'); get('#falar').innerHTML = ICONE.parar;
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
    get('#fotoNome').textContent = 'Imagem pronta (' + Math.round(url.length * 0.75 / 1024) + ' KB): vai junto com a próxima pergunta.';
    get('#fotoInfo').hidden = false;
    campo.focus();
  };
  get('#previaSempre').onchange = e => { get('#enviar').textContent = e.target.checked ? 'Autorizar nesta conversa' : 'Autorizar uma vez'; };
  get('#previa').onkeydown = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); get('#cancelar').click(); } };
  get('#cancelar').onclick = () => { envioPendente = null; tirarImagem(); get('#previa').hidden = true; mostrar('Cancelado. Nada foi enviado.'); campo.focus(); };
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
