'use strict';
// Q1: modo IA do botão Q com a ponte SIMULADA (page.route). Nenhuma rede real, nenhuma chave.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const PONTE = 'https://ponte-q.exemplo.invalid';

// Q1.1: confere a assinatura ECDSA do aparelho do jeito que a ponte confere (chave pública do localStorage).
const deB64url = t => Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
async function assinaturaValida(auth, metodo, caminho, corpo, cfg) {
  const m = /^QP2 ([A-Za-z0-9_-]{87})\.(\d+)\.([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{86})$/.exec(auth || '');
  if (!m || m[1] !== cfg.publica) return false;
  if (Math.abs(Date.now() / 1000 - Number(m[2])) > 120) return false;
  const hash = crypto.createHash('sha256').update(corpo || '').digest('hex');
  const chave = await crypto.webcrypto.subtle.importKey('raw', deB64url(m[1]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  return crypto.webcrypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chave, deB64url(m[4]), Buffer.from(`qp2\n${metodo}\n${caminho}\n${m[2]}\n${m[3]}\n${hash}`));
}

async function abrir(nav, srv, { configurar = true } = {}) {
  const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
  await p.addInitScript(ini => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1');
    for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
  }, FICTICIOS);
  const externos = [];
  const pedidos = [];
  let respostas = [];
  await p.route('**/*', rota => {
    const u = rota.request().url();
    if (u.startsWith(srv.url)) return rota.continue();
    if (u.startsWith(PONTE)) {
      pedidos.push({ corpo: JSON.parse(rota.request().postData() || '{}'), auth: rota.request().headers().authorization,
        metodo: rota.request().method(), caminho: new URL(u).pathname, bruto: rota.request().postData() });
      const r = respostas.shift() || { status: 200, corpo: { versao: 'qp/1', resposta: 'Resposta simulada.', modelo: 'x' } };
      return rota.fulfill({ status: r.status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(r.corpo) });
    }
    externos.push(u);
    return rota.abort();
  });
  await p.goto(srv.url + '#estudar');
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  await p.locator('#up-q #modoIA').click();
  if (configurar) {
    await p.locator('#up-q #cfgUrl').fill(PONTE + '/');
    await p.locator('#up-q #cfgSalvar').click();
    await p.locator('#up-q #cfgImpressao').waitFor();
  }
  return { p, pedidos, externos, responder: lista => { respostas = lista; } };
}

const perguntar = async (p, texto) => { await p.locator('#up-q #campo').fill(texto); await p.locator('#up-q #buscar').click(); };
const registros = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('up_')).map(k => [k, localStorage.getItem(k)])));

test('Q1: sem configurar, o modo IA não usa a rede e pede o endereço da ponte', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv, { configurar: false });
    assert.equal(await p.locator('#up-q #cfg').isVisible(), true);
    await perguntar(p, 'O que é crença?');  // sem ponte: cai na consulta local
    assert.match(await p.locator('#up-q #log').innerText(), /M01/);
    await p.locator('#up-q #cfgUrl').fill('http://inseguro.exemplo');
    await p.locator('#up-q #cfgSalvar').click();
    assert.match(await p.locator('#up-q #log').innerText(), /Endereço inválido/);
    assert.equal(await p.evaluate(() => localStorage.getItem('quantum_ponte_v2')), null);
    assert.equal(pedidos.length, 0); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: configuração gera código local, mostra a impressão certa e fica fora do backup', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos } = await abrir(nav, srv);
    const cfg = JSON.parse(await p.evaluate(() => localStorage.getItem('quantum_ponte_v2')));
    assert.equal(cfg.url, PONTE);
    assert.deepEqual(Object.keys(cfg).sort(), ['publica', 'url']);
    assert.match(cfg.publica, /^[A-Za-z0-9_-]{87}$/);
    const esperado = crypto.createHash('sha256').update(deB64url(cfg.publica)).digest('hex');
    assert.equal(await p.locator('#up-q #cfgImpressao').innerText(), esperado);
    const backup = await p.evaluate(async () => JSON.stringify(await window.UPBackup.criar(localStorage, '2000-01-01T00:00:00Z')));
    assert.doesNotMatch(backup, /quantum_ponte|qp1_|QP2|publica/);
    assert.equal(pedidos.length, 0);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: prévia antes de enviar; cancelar não envia; enviar manda só pergunta, aula e trecho', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    const antes = await registros(p);
    await perguntar(p, 'O que é uma hipótese?');
    assert.match(await p.locator('#up-q #previaTexto').innerText(), /sua pergunta[\s\S]*Não vai: seu progresso/);
    await p.locator('#up-q #cancelar').click();
    assert.equal(pedidos.length, 0);
    await perguntar(p, 'O que é uma hipótese?');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    assert.equal(pedidos.length, 1);
    const { corpo, auth, bruto } = pedidos[0];
    const cfg = JSON.parse(await p.evaluate(() => localStorage.getItem('quantum_ponte_v2')));
    assert.ok(await assinaturaValida(auth, 'POST', '/v1/conversa', bruto, cfg));
    assert.equal(await assinaturaValida(auth, 'POST', '/v1/conversa', bruto + ' ', cfg), false);
    // Q2.1: protocolo do tutor (intenção e modo de uma lista fechada); contexto só com conteúdo público do curso.
    assert.deepEqual(Object.keys(corpo).sort(), ['contexto', 'intencao', 'mensagens', 'modo', 'versao']);
    assert.deepEqual([corpo.versao, corpo.intencao, corpo.modo], ['qp/2', 'duvida', 'aprendizagem']);
    assert.deepEqual(Object.keys(corpo.contexto).filter(k => !['aula', 'nivel', 'trecho', 'etapa', 'anteriores'].includes(k)), []);
    for (const a of corpo.contexto.anteriores || []) assert.deepEqual(Object.keys(a).sort(), ['codigo', 'titulo']);
    assert.deepEqual(corpo.mensagens, [{ papel: 'estudante', texto: 'O que é uma hipótese?' }]);
    assert.match(corpo.contexto.aula.codigo, /^M\d\d\.U\d\d$/);
    assert.doesNotMatch(JSON.stringify(corpo), /FICTICIO|4321|up_/);
    assert.deepEqual(await registros(p), antes);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: conversa continua com o histórico e a resposta é sempre texto puro', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, responder } = await abrir(nav, srv);
    responder([{ status: 200, corpo: { versao: 'qp/1', resposta: '<img src=x onerror="window.invadiu=1">Primeira', modelo: 'x' } },
      { status: 200, corpo: { versao: 'qp/1', resposta: 'Segunda', modelo: 'x' } }]);
    await perguntar(p, 'Pergunta um');
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    assert.equal(await p.evaluate(() => document.getElementById('up-q').shadowRoot.querySelectorAll('#log img').length), 0);
    assert.equal(await p.evaluate(() => window.invadiu), undefined);
    await perguntar(p, 'Pergunta dois');  // "não perguntar de novo": vai direto
    await p.locator('#up-q #log .ia').nth(1).waitFor();
    assert.equal(pedidos.length, 2);
    assert.deepEqual(pedidos[1].corpo.mensagens.map(m => m.papel), ['estudante', 'quantum', 'estudante']);
    await p.locator('#up-q #nova').click();
    await perguntar(p, 'Pergunta três');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);  // nova conversa volta a mostrar a prévia
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').nth(2).waitFor();
    assert.equal(pedidos[2].corpo.mensagens.length, 1);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.2: Markdown simples da IA vira formatação sem HTML (negrito, itálico, código, listas, títulos)', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, responder } = await abrir(nav, srv);
    const resposta = '## Ideia\n**Crença** é uma *proposição* aceita.\n- item **<b onclick="window.invadiu=1">x</b>**\n* outro `<i>c</i>`\n2 * 3 * 4 fica igual.';
    responder([{ status: 200, corpo: { versao: 'qp/1', resposta, modelo: 'x' } }]);
    await perguntar(p, 'O que é crença?');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    const r = await p.evaluate(() => {
      const el = document.getElementById('up-q').shadowRoot.querySelector('#log .ia');
      return { texto: el.textContent, fortes: [...el.querySelectorAll('strong')].map(x => x.textContent),
        em: [...el.querySelectorAll('em')].map(x => x.textContent), code: [...el.querySelectorAll('code')].map(x => x.textContent),
        tags: [...el.querySelectorAll('*')].map(x => x.tagName.toLowerCase()).sort().join(','), attrs: [...el.querySelectorAll('*')].some(x => x.attributes.length) };
    });
    assert.deepEqual(r.fortes, ['Ideia', 'Crença', '<b onclick="window.invadiu=1">x</b>']);
    assert.deepEqual(r.em, ['proposição']);
    assert.deepEqual(r.code, ['<i>c</i>']);
    assert.match(r.tags, /^(code,)?(em,)?(strong,?)+$/);
    assert.equal(r.attrs, false);
    assert.ok(!r.texto.includes('**') && !r.texto.includes('##'));
    assert.ok(r.texto.includes('• item') && r.texto.includes('• outro') && r.texto.includes('2 * 3 * 4 fica igual.'));
    assert.equal(await p.evaluate(() => window.invadiu), undefined);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q2.1: "Explicar esta aula" vai com a intenção certa; o corte da conversa aparece na prévia', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    await p.locator('#up-q #explicar').click();
    assert.match(await p.locator('#up-q #previaTexto').innerText(), /Explique a ideia central desta aula/);
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    assert.equal(pedidos[0].corpo.intencao, 'explicar');
    assert.ok(pedidos[0].corpo.contexto.aula && pedidos[0].corpo.contexto.trecho);
    // Conversa longa: mensagens antigas ficam de fora e a prévia diz quantas (sem resumo escondido).
    await p.locator('#up-q #nova').click();
    for (let i = 0; i < 6; i++) {
      await perguntar(p, 'Pergunta ' + i + ' ' + 'x'.repeat(300));
      await p.locator('#up-q #previa').waitFor();
      const prev = await p.locator('#up-q #previaTexto').innerText();
      if (i < 5) assert.doesNotMatch(prev, /NÃO ser/);
      else assert.match(prev, /2 mensagens antigas NÃO serão enviadas/);
      assert.match(prev, /o nível que você escolheu: Já sei o básico/);
      await p.locator('#up-q #enviar').click();
      await p.locator('#up-q #log .ia').nth(i + 1).waitFor();
    }
    const ultimo = pedidos.at(-1).corpo;
    assert.equal(ultimo.mensagens.length, 9);
    assert.equal(ultimo.mensagens[0].papel, 'estudante');
    assert.match(ultimo.mensagens[0].texto, /^Pergunta 1 /);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q2.1: em "Revisar (sem consultar)" a IA fica pausada e nada é enviado', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos } = await abrir(nav, srv);
    await p.locator('#up-q #fechar').click();
    await p.evaluate(() => window.__universidade.irPara('exercicios'));
    await p.click('[data-es="exsub"][data-v="revisar"]');
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await perguntar(p, 'Qual é a resposta?');
    assert.match(await p.locator('#up-q #log').innerText(), /IA fica pausada: responda primeiro/);
    assert.equal(await p.locator('#up-q #previa').isVisible(), false);
    await p.locator('#up-q #explicar').click();
    assert.equal(pedidos.length, 0);
    // Saindo da avaliação, a IA volta.
    await p.locator('#up-q #fechar').click();
    await p.evaluate(() => window.__universidade.irPara('aulas'));
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await perguntar(p, 'Agora sim');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q2.1: ponte com o código antigo (só qp/1) vira instrução clara', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, responder } = await abrir(nav, srv);
    responder([{ status: 400, corpo: { versao: 'qp/1', erro: 'pedido_invalido', mensagem: 'Versão do pedido desconhecida.' } }]);
    await perguntar(p, 'Teste');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .aviso').last().waitFor();
    assert.match(await p.locator('#up-q #log').innerText(), /ponte está com o código antigo: no painel da Cloudflare, cole o worker\.js novo/);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: sem internet usa a consulta local; erro da ponte vira aviso; desligar apaga o código', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, responder } = await abrir(nav, srv);
    await p.context().setOffline(true);
    await perguntar(p, 'Popper');
    assert.match(await p.locator('#up-q #log').innerText(), /Sem internet[\s\S]*cisne negro/);
    assert.equal(pedidos.length, 0);
    await p.context().setOffline(false);
    responder([{ status: 429, corpo: { versao: 'qp/1', erro: 'limite_provedor', mensagem: 'O limite gratuito de hoje acabou.' } }]);
    await perguntar(p, 'Outra');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log p', { hasText: 'limite gratuito' }).waitFor();
    assert.match(await p.locator('#up-q #log').innerText(), /limite gratuito[\s\S]*consulta às aulas continua/);
    await p.locator('#up-q #ajustes').click();
    await p.locator('#up-q #cfgDesligar').click();
    assert.equal(await p.evaluate(() => localStorage.getItem('quantum_ponte_v2')), null);
    for (const [k, valida] of Object.entries(MARCAS)) assert.ok(valida(JSON.parse(await p.evaluate(c => localStorage.getItem(c), k))), k);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: troca de endereço invalida prévia e histórico', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    await perguntar(p, 'Primeira');
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    await perguntar(p, 'Segunda');
    await p.locator('#up-q #previaSempre').check();
    await p.evaluate(() => {
      const k = 'quantum_ponte_v2';
      const cfg = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({...cfg, url:'https://outra.invalid'}));
    });
    await p.locator('#up-q #enviar').click();
    await perguntar(p, 'Terceira');
    const previa = await p.locator('#up-q #previaTexto').innerText();
    assert.match(previa, /outra.invalid/);
    assert.doesNotMatch(previa, /Primeira|Segunda/);
    assert.equal(pedidos.length, 1);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1: resposta tardia não reabre conversa', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos } = await abrir(nav, srv);
    await p.evaluate(() => {
      window.fetch = (_, op) => new Promise(resolve => {
        window.op = op;
        window.terminar = () => resolve(new Response(JSON.stringify({ resposta: 'Atrasada' })));
      });
    });
    await perguntar(p, 'Anterior');
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #nova').click();
    assert.deepEqual(await p.evaluate(() => {
      window.terminar();
      return [window.op.signal.aborted, window.op.redirect];
    }), [true, 'error']);
    await perguntar(p, 'Atual');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);
    assert.doesNotMatch(await p.locator('#up-q #previaTexto').innerText(), /Anterior|Atrasada/);
    assert.equal(await p.locator('#up-q #log .ia').count(), 0);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.1: "Testar a ponte" diz em português qual passo falta, sem mandar pergunta nem dados de estudo', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos, externos, responder } = await abrir(nav, srv);
    const antes = await registros(p);
    const testar = async () => {
      await p.locator('#up-q #cfgTestar').click();
      await p.waitForFunction(() => !/Testando|Conferindo/.test(document.querySelector('#up-q').shadowRoot.querySelector('#cfgEstado').textContent));
      return p.locator('#up-q #cfgEstado').innerText();
    };
    const estado = falta => ({ status: 200, corpo: { versao: 'qp/1', falta, ligada: falta !== 'ligar', limite_diario: 90 } });
    const diag = corpo => ({ status: 200, corpo: Object.assign({ versao: 'qp/1', modelo: 'openai/gpt-oss-120b' }, corpo) });
    responder([estado('chave'), estado('aparelho'), estado('ligar'),
      estado(null), diag({ groq: 'falha', causa: 'chave_recusada', mensagem: 'A Groq recusou a chave.', status_groq: 401, codigo_groq: 'invalid_api_key' }),
      { status: 404, corpo: {} },
      estado(null), { status: 404, corpo: { versao: 'qp/1', erro: 'nao_encontrado', mensagem: 'Caminho desconhecido.' } },
      estado(null), diag({ groq: 'ok', modelo_disponivel: true, reserva_disponivel: true })]);
    assert.match(await testar(), /chave da Groq/);
    assert.match(await testar(), /TOKENS_SHA256/);
    assert.match(await testar(), /PONTE_LIGADA/);
    assert.match(await testar(), /ponte está pronta, mas a Groq falhou: A Groq recusou a chave\. \(status 401, invalid_api_key\)/);
    assert.match(await testar(), /inesperado/);
    assert.match(await testar(), /código antigo: no painel da Cloudflare, cole o worker\.js novo/);
    assert.ok(await p.locator('#up-q #cfgInstrucao').isVisible(), 'antes do teste completo, a instrução da impressão aparece');
    assert.match(await testar(), /Tudo pronto: conexão, chave e modelo principal conferidos.*primeira pergunta confirma.*90 perguntas/);
    // Q1.2/Q2.1: depois da ativação, só "IA ativa"; a parte técnica fica em "Detalhes técnicos"; o painel se recolhe.
    assert.ok(await p.locator('#up-q #cfgAtiva').isVisible());
    assert.ok(!(await p.locator('#up-q #cfgInstrucao').isVisible()));
    assert.ok(!(await p.locator('#up-q #cfgUrl').isVisible()));
    assert.ok(!(await p.locator('#up-q #cfgImpressao').isVisible()));
    await p.waitForFunction(() => document.querySelector('#up-q').shadowRoot.querySelector('#cfg').hidden, null, { timeout: 5000 });
    assert.match(await p.locator('#up-q #log').innerText(), /IA online pronta/);
    assert.equal(pedidos.length, 10);
    const cfg = JSON.parse(await p.evaluate(() => localStorage.getItem('quantum_ponte_v2')));
    assert.equal(cfg.autorizado, true);
    for (const ped of pedidos) {
      assert.equal(ped.metodo, 'GET');
      assert.ok(['/v1/estado', '/v1/diagnostico'].includes(ped.caminho));
      assert.equal(ped.bruto ?? null, null);
      assert.ok(await assinaturaValida(ped.auth, 'GET', ped.caminho, '', cfg));
    }
    assert.deepEqual(pedidos.filter(x => x.caminho === '/v1/diagnostico').length, 3);
    // Abrir de novo a configuração: painel simples; "Detalhes técnicos" mostra endereço e impressão (para revogar).
    await p.locator('#up-q #ajustes').click();
    assert.ok(await p.locator('#up-q #cfgAtiva').isVisible());
    assert.ok(!(await p.locator('#up-q #cfgUrl').isVisible()));
    await p.locator('#up-q #cfgVer').click();
    assert.ok(await p.locator('#up-q #cfgUrl').isVisible());
    assert.ok(await p.locator('#up-q #cfgAutorizado').isVisible());
    assert.equal(await p.locator('#up-q #cfgVer').getAttribute('aria-expanded'), 'true');
    assert.doesNotMatch(JSON.stringify(pedidos), /FICTICIO|4321/);
    assert.deepEqual(await registros(p), antes);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.1: "Testar a ponte" sem internet não usa a rede', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const ctx = await nav.newContext();
    const { p, pedidos } = await abrir(ctx, srv);
    await ctx.setOffline(true);
    await p.locator('#up-q #cfgTestar').click();
    assert.match(await p.locator('#up-q #cfgEstado').innerText(), /Sem internet/);
    assert.equal(pedidos.length, 0);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.1: a chave privada do aparelho não pode ser copiada nem por outro script do mesmo endereço', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p } = await abrir(nav, srv);
    // simula um script qualquer do mesmo endereço (ex.: outro app no mesmo github.io) tentando levar a chave
    const r = await p.evaluate(() => new Promise(ok => {
      const req = indexedDB.open('quantum_ponte');
      req.onsuccess = () => {
        const get = req.result.transaction('aparelho').objectStore('aparelho').get('atual');
        get.onsuccess = async () => {
          const k = get.result.privada;
          let exportou = true;
          try { await crypto.subtle.exportKey('pkcs8', k); } catch (e) { exportou = false; }
          let jwk = true;
          try { await crypto.subtle.exportKey('jwk', k); } catch (e) { jwk = false; }
          ok({ tipo: k.type, extraivel: k.extractable, usos: k.usages, exportou, jwk, texto: JSON.stringify(get.result) });
        };
      };
    }));
    assert.equal(r.tipo, 'private');
    assert.equal(r.extraivel, false);
    assert.deepEqual(r.usos, ['sign']);
    assert.equal(r.exportou, false);
    assert.equal(r.jwk, false);
    assert.doesNotMatch(r.texto, /"d"|BEGIN|pkcs/);  // nada de material da chave em texto
    const tudo = await p.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
    assert.doesNotMatch(tudo, /qp1_|"d":/);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.1: código antigo (v1) é apagado ao abrir; desligar apaga a chave do aparelho', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const pg = await nav.newPage();
    await pg.addInitScript(() => { if (!sessionStorage.getItem('x')) { sessionStorage.setItem('x', '1'); localStorage.setItem('quantum_ponte_v1', JSON.stringify({ url: 'https://a.invalid', token: 'qp1_' + 'A'.repeat(43) })); } });
    await pg.route('**/*', rota => rota.request().url().startsWith(srv.url) ? rota.continue() : rota.abort());
    await pg.goto(srv.url + '#estudar');
    assert.equal(await pg.evaluate(() => localStorage.getItem('quantum_ponte_v1')), null);
    await pg.close();
    const { p } = await abrir(nav, srv);
    const temChave = () => p.evaluate(() => new Promise(ok => { const r = indexedDB.open('quantum_ponte'); r.onsuccess = () => { const g = r.result.transaction('aparelho').objectStore('aparelho').get('atual'); g.onsuccess = () => ok(!!g.result); }; }));
    assert.equal(await temChave(), true);
    await p.locator('#up-q #cfgDesligar').click();
    await p.waitForFunction(() => !localStorage.getItem('quantum_ponte_v2'));
    await p.waitForTimeout(200);
    assert.equal(await temChave(), false);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Q1.1: "não perguntar de novo" não cobre texto selecionado, outro destino nem conversa nova', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, pedidos } = await abrir(nav, srv);
    await perguntar(p, 'Primeira');
    await p.locator('#up-q #previaSempre').check();
    await p.locator('#up-q #enviar').click();
    await p.locator('#up-q #log .ia').first().waitFor();
    // 1) texto selecionado na tela: a prévia volta, mostrando todo o texto, mesmo com a opção marcada
    await p.locator('#up-q #fechar').click();
    await p.evaluate(() => { const el = document.querySelector('h1, h2, p'); const r = document.createRange(); r.selectNodeContents(el); getSelection().removeAllRanges(); getSelection().addRange(r); });
    await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
    await p.locator('#up-q #trecho').click();
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);
    assert.match(await p.locator('#up-q #previaTexto').innerText(), /TODO o texto que você selecionou/);
    assert.equal(pedidos.length, 1);
    await p.locator('#up-q #cancelar').click();
    // 2) conversa nova: a opção é desfeita
    await p.locator('#up-q #nova').click();
    await perguntar(p, 'Depois da conversa nova');
    assert.equal(await p.locator('#up-q #previa').isVisible(), true);
    assert.equal(pedidos.length, 1);
  } finally { await nav?.close(); await srv.fechar(); }
});
