'use strict';
// Conversa livre do Q e atalho ./#quantum, com a ponte SIMULADA (page.route). Nenhuma rede real, nenhuma chave.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, menu, FICTICIOS } = require('./apoio');
const manifesto = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', 'manifest.webmanifest'), 'utf8');

const PONTE = 'https://ponte-q.exemplo.invalid';

async function comApp(caminho, fazer) {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({ viewport: { width: 360, height: 740 } });
    await p.addInitScript(ini => {
      if (sessionStorage.getItem('iniciado')) return;
      sessionStorage.setItem('iniciado', '1');
      for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
    }, FICTICIOS);
    const pedidos = [];
    await p.route('**/*', rota => {
      const u = rota.request().url();
      if (u.startsWith(srv.url)) return rota.continue();
      if (!u.startsWith(PONTE)) return rota.abort();
      pedidos.push(JSON.parse(rota.request().postData() || '{}'));
      return rota.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ versao: 'qp/1', resposta: 'Resposta simulada.', modelo: 'x' }) });
    });
    await p.goto(srv.url + caminho);
    const q = s => p.locator('#up-q ' + s);
    await fazer({ p, q, pedidos, srv,
      configurar: async () => { await q('#cfgUrl').fill(PONTE + '/'); await q('#cfgSalvar').click(); await q('#cfgImpressao').waitFor(); },
      perguntar: async t => { await q('#campo').fill(t); await q('#buscar').click(); await q('#enviar').click(); await q('#parar').waitFor({ state: 'hidden' }); } });
  } finally { await nav?.close(); await srv.fechar(); }
}

test('conversa livre manda só a pergunta, sem aula, e não mistura com a conversa da aula', () => comApp('#estudar', async ({ p, q, pedidos, configurar, perguntar }) => {
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  assert.equal(await q('#livre').getAttribute('hidden'), '');  // só no modo IA
  await q('#modo').click();
  await configurar();
  await perguntar('Pergunta da aula');
  await menu(p, '#livre');
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  for (const s of ['#aula', '#nivel', '#explicar', '#trecho', '#onde']) assert.equal(await q(s).isVisible(), false, s);
  const longa = 'Como funciona um avião? ' + 'a'.repeat(900);
  await q('#campo').fill(longa); await q('#buscar').click();
  const previa = await q('#previaTexto').innerText();
  assert.match(previa, /sua pergunta[\s\S]*Não vai: seu progresso/);
  assert.doesNotMatch(previa, /a aula|trecho|nível|undefined|mensagens anteriores/);
  assert.equal(pedidos.length, 1);  // a prévia não envia
  await q('#enviar').click(); await q('#log .ia').nth(1).waitFor();
  assert.deepEqual(pedidos[1], { versao: 'qp/1', mensagens: [{ papel: 'estudante', texto: longa }], contexto: {} });
  await perguntar('E um helicóptero?');  // continuidade dentro da conversa livre
  assert.equal(pedidos[2].mensagens.length, 3);
  await menu(p, '#livre');
  assert.equal(await q('#aula').isVisible(), true);
  await perguntar('De volta à aula');
  assert.equal(pedidos[3].versao, 'qp/2');
  assert.equal(pedidos[3].mensagens.length, 1);
  assert.ok(pedidos[3].contexto.aula);
  await q('#modo').click();
  assert.equal(await q('#campo').getAttribute('maxlength'), '400');
}));

test('atalho ./#quantum abre na conversa livre, sem enviar nada e sem reabrir ao recarregar', () => comApp('#quantum', async ({ p, q, pedidos, srv, configurar, perguntar }) => {
  assert.equal(await q('#casa').isVisible(), true);
  assert.equal(await q('#cfg').isVisible(), true);  // ainda sem ponte: mostra como ligar
  assert.equal(p.url(), srv.url);
  await configurar();
  await p.locator('#mode-switch [data-mode=estudos]').click();
  assert.equal(await q('#casa').isVisible(), false);
  await p.evaluate(() => { location.hash = '#quantum'; });  // app já aberto, dentro do estudo
  await q('#casa').waitFor();
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  assert.equal(pedidos.length, 0);
  await perguntar('Oi');
  assert.deepEqual(pedidos[0].contexto, {});
  await p.reload();
  assert.equal(await q('#log .eu').count(), 0);
  assert.ok(JSON.parse(manifesto).shortcuts.some(a => a.url === './#quantum'));
}));

test('na conversa livre, a avaliação sem consulta e a falta de internet continuam barrando o envio', () => comApp('#quantum', async ({ p, q, pedidos, configurar }) => {
  await configurar();
  await p.context().setOffline(true);
  await q('#campo').fill('crença'); await q('#buscar').click();
  assert.match(await q('#log').innerText(), /Sem internet agora/);
  await p.context().setOffline(false);
  await p.locator('#mode-switch [data-mode=estudos]').click();
  await p.evaluate(() => window.__universidade.irPara('exercicios'));
  await p.click('[data-es="exsub"][data-v="revisar"]');
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  await q('#modo').click();
  await q('#campo').fill('Oi'); await q('#buscar').click();
  assert.match(await q('#log').innerText(), /a IA fica pausada/);
  assert.equal(pedidos.length, 0);
}));

test('o app abre no QUANTUM; Universidade e Idiomas ficam dentro dele, com Voltar e recarregar funcionando', () => comApp('', async ({ p, q, pedidos, configurar, perguntar }) => {
  const erros = []; p.on('pageerror', e => erros.push(e.message));
  const casa = async sim => {
    assert.equal(await q('#casa').isVisible(), sim, 'tela inicial');
    assert.equal(await p.locator('#main-content').isVisible(), !sim, 'área de estudo');
    assert.equal(await p.locator('#ir-quantum').getAttribute('aria-current') === 'page', sim);
    assert.equal(await q('#abrir').isVisible(), !sim);
  };
  await casa(true);
  // Sem a IA ligada, a tela inicial já responde pelas aulas.
  assert.equal(await q('#modo').getAttribute('data-modo'), 'aulas');
  await q('#modo').click();
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  await configurar();
  await p.reload();
  // Com a IA ligada, abre na conversa livre, sem enviar nada.
  assert.equal(await q('#livre').getAttribute('aria-pressed'), 'true');
  assert.equal(pedidos.length, 0);
  await perguntar('Como o avião voa?');
  assert.deepEqual(pedidos[0].contexto, {});

  await p.locator('#mode-switch [data-mode=idiomas]').click(); await casa(false);
  assert.equal(await p.locator('#mode-switch .on').innerText(), 'Idiomas');
  await p.reload(); await casa(false);           // recarregar continua no estudo
  await p.goBack(); await casa(true);            // Voltar do Android
  await perguntar('Oi');
  await p.locator('#mode-switch [data-mode=estudos]').click(); await casa(false);
  // No estudo, o botão Q começa nas aulas, com a própria conversa.
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click();
  assert.equal(await q('#modo').getAttribute('data-modo'), 'aulas');
  assert.equal(await q('#log .eu').count(), 0);
  await q('#fechar').click();
  await p.getByRole('button', { name: 'Conversa', exact: true }).click();
  await q('#casa').waitFor(); await casa(true);
  assert.equal(await q('#log .eu').textContent(), 'Oi');  // a conversa da tela inicial continua
  await perguntar('E agora?');
  assert.equal(pedidos.at(-1).mensagens.length, 3);
  // O progresso não muda por abrir no QUANTUM.
  assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('up_universidade_v1')).un['M01.U01'].conclusao.data === '2000-01-02'));
  assert.deepEqual(erros, []);
}));

test('./#estudar abre direto no estudo, e o botão Conversa leva ao QUANTUM; em lição de idiomas a tela inicial também aparece', () => comApp('#estudar', async ({ p, q }) => {
  assert.equal(await q('#casa').isVisible(), false);
  await p.evaluate(() => document.body.classList.add('up-licao'));
  await p.getByRole('button', { name: 'Conversa', exact: true }).click();
  assert.equal(await q('#casa').isVisible(), true);
  assert.equal(new URL(p.url()).hash, '');
  assert.ok(JSON.parse(manifesto).shortcuts.some(a => a.url === './#estudar'));
}));

test('na tela pequena, a prévia e os botões das áreas não se sobrepõem', () => comApp('', async ({ p, q, configurar }) => {
  await p.setViewportSize({ width: 320, height: 568 });
  await q('#modo').click(); await configurar(); await p.reload();
  await q('#campo').fill('Oi'); await q('#buscar').click();
  const [enviar, areas] = [await q('#enviar').boundingBox(), await p.locator('#areas').boundingBox()];
  assert.ok(enviar.y + enviar.height <= areas.y, 'Enviar à vista, acima das áreas');
  assert.ok(areas.y + areas.height <= 568);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}));
