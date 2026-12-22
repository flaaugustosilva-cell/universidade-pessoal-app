'use strict';
// Novo visual (22/12/2026): tema claro e escuro, barra das áreas, cartão de continuar e pedido de autorização.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, menu } = require('./apoio');
const PONTE = 'https://ponte-q.exemplo.invalid';

async function comApp(opcoes, caminho, fazer) {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const p = await nav.newPage({ viewport: { width: 390, height: 800 }, colorScheme: opcoes.colorScheme });
    p.setDefaultTimeout(8000);
    const erros = [], externos = [];
    p.on('pageerror', e => erros.push(e.message));
    await p.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(srv.url)) return r.continue();
      externos.push(u); return r.abort();
    });
    if (opcoes.semAulas) await p.addInitScript(() => Object.defineProperty(window, 'UP_UNIDADES_LISTA', { get: () => [], set() {} }));
    await p.goto(srv.url + caminho);
    await fazer({ p, q: s => p.locator('#up-q ' + s), srv, externos });
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
}
const escuro = p => p.evaluate(() => document.documentElement.classList.contains('dark'));

test('tema: segue o aparelho até a pessoa escolher, e a escolha fica guardada', () => comApp({ colorScheme: 'dark' }, '', async ({ p }) => {
  assert.equal(await escuro(p), true);
  await p.emulateMedia({ colorScheme: 'light' });
  await p.waitForFunction(() => !document.documentElement.classList.contains('dark'));
  await p.getByRole('button', { name: 'Usar modo escuro' }).click();
  assert.equal(await escuro(p), true);
  await p.reload();
  assert.equal(await escuro(p), true);
  assert.equal(await p.locator('meta[name="theme-color"]').getAttribute('content'), '#1a2038');
  await p.getByRole('button', { name: 'Usar modo claro' }).click();
  assert.equal(await p.evaluate(() => localStorage.getItem('quantum_tema')), 'claro');
}));

// Contraste do texto visível contra a primeira cor de fundo sólida atrás dele. Fundos com imagem ou degradê ficam de fora.
const fracos = p => p.evaluate(() => {
  const cor = s => (s.match(/[\d.]+/g) || []).map(Number);
  const lum = ([r, g, b]) => [r, g, b].map(c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((t, c, i) => t + c * [.2126, .7152, .0722][i], 0);
  const pai = e => e.parentElement || (e.getRootNode().host ?? null);
  const fundo = e => {
    const camadas = [];
    for (; e; e = pai(e)) {
      const c = getComputedStyle(e);
      if (c.backgroundImage !== 'none') return null;
      const f = cor(c.backgroundColor), a = f.length > 3 ? f[3] : 1;
      if (a) camadas.push([f, a]);
      if (a === 1) break;
    }
    return camadas.reverse().reduce((b, [f, a]) => b.map((x, i) => x * (1 - a) + f[i] * a), [255, 255, 255]);
  };
  const saida = new Set();
  const olhar = raiz => {
    for (const e of raiz.querySelectorAll('*')) {
      if (e.shadowRoot) olhar(e.shadowRoot);
      const t = [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join('');
      if (!t || !/[\p{L}\d]/u.test(t) || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest(':disabled,[aria-disabled=true],svg,script,style,.sr-only')) continue;
      const c = getComputedStyle(e), f = fundo(e); if (!f) continue;
      const k = cor(c.color), a = k[3] ?? 1, x = lum(k.slice(0, 3).map((v, i) => v * a + f[i] * (1 - a))), y = lum(f);
      const r = (Math.max(x, y) + .05) / (Math.min(x, y) + .05), px = parseFloat(c.fontSize);
      if (r < (px >= 24 || (px >= 18.66 && c.fontWeight >= 700) ? 3 : 4.5) - .01) saida.add(`${r.toFixed(2)} ${e.tagName}.${e.className} "${t.slice(0, 30)}"`);
    }
  };
  olhar(document);
  return [...saida];
});

for (const tema of ['light', 'dark']) test(`contraste e largura no modo ${tema === 'dark' ? 'escuro' : 'claro'}, em todas as áreas`, () => comApp({ colorScheme: tema }, '', async ({ p, q }) => {
  const conferir = async onde => {
    await p.waitForTimeout(250);  // transições de cor
    assert.deepEqual(await fracos(p), [], onde);
    for (const width of [320, 1280, 390]) {
      await p.setViewportSize({ width, height: 800 });
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${onde} passa da largura em ${width}`);
    }
  };
  await conferir('conversa');
  await p.click('#mode-switch [data-mode="estudos"]'); await conferir('trilha');
  for (const aba of ['aulas', 'percurso', 'exercicios', 'materiais']) { await p.evaluate(a => window.__universidade.irPara(a), aba); await conferir(aba); }
  await p.getByRole('button', { name: 'Abrir QUANTUM' }).click(); await conferir('Q sobre o estudo'); await q('#fechar').click();
  await p.click('#mode-switch [data-mode="idiomas"]'); await conferir('idiomas');
  for (const aba of await p.locator('#lang-nav button').all()) { await aba.click(); await conferir('aba de idiomas'); }
  await p.locator('#lang-nav button').first().click();
  await p.click('.tl-no.atual'); await conferir('lição');
}));

test('Continuar leva da conversa à aula em estudo, e o botão Conversa volta', () => comApp({}, '', async ({ p, q }) => {
  await q('#continuar').click();
  assert.equal(await q('#casa').isVisible(), false);
  assert.equal(await p.locator('.pc-passo .es-tag').first().textContent(), 'Etapa 1 de 7');
  await p.click('#ir-quantum');
  assert.equal(await q('#casa').isVisible(), true);
}));

test('sem resposta nas aulas, oferece a IA online; nada sai antes da autorização, e dá para dispensar o aviso', () => comApp({}, '', async ({ p, q, externos }) => {
  await q('#modo').click();
  await q('#cfgUrl').fill(PONTE); await q('#cfgSalvar').click(); await q('#cfgImpressao').waitFor();
  await q('#modo').click();
  await q('#campo').fill('Como o avião voa?'); await q('#buscar').click();
  await q('.oferta').click();
  assert.equal(await q('#folha').isVisible(), true);
  assert.match(await q('.sai').innerText(), /Vai sair do aparelho[\s\S]*Como o avião voa/);
  assert.match(await q('.fica').innerText(), /Não vai: seu progresso/);
  assert.deepEqual(externos, []);
  await p.keyboard.press('Escape');
  assert.equal(await q('#folha').isVisible(), false);
  assert.deepEqual(externos, []);
  await q('#campo').fill('Como o avião voa?'); await q('#buscar').click();
  assert.equal(await q('#enviar').innerText(), 'Autorizar uma vez');
  await q('#previaSempre').check();
  assert.equal(await q('#enviar').innerText(), 'Autorizar nesta conversa');
  await q('#enviar').click();
  await p.waitForFunction(() => document.querySelector('#up-q').shadowRoot.querySelector('#parar').hidden);
  assert.equal(externos.length, 1);
  // Mesmo com o aviso dispensado, o botão da oferta abre a autorização.
  await q('.oferta').click();
  assert.equal(await q('#folha').isVisible(), true);
  await q('#cancelar').click();
  assert.equal(externos.length, 1);
  // Pergunta comprida em tela baixa: aparece inteira, começando pelo que sai, com os botões à vista; Enter não autoriza.
  await menu(p, '#nova');
  await p.setViewportSize({ width: 320, height: 568 });
  const longa = 'palavra '.repeat(200) + 'FIM';
  await q('#campo').fill(longa); await q('#campo').press('Enter');
  assert.ok((await q('.sai').innerText()).includes('FIM'));
  assert.equal(await q('#previaTexto').evaluate(e => e.scrollTop), 0);
  const [sai, enviar, barra] = [await q('.sai h3').boundingBox(), await q('#enviar').boundingBox(), await p.locator('#areas').boundingBox()];
  assert.ok(sai.y > 0 && sai.y < enviar.y && enviar.y + enviar.height <= barra.y);
  await p.keyboard.press('Enter');
  assert.equal(externos.length, 1);
  await q('#cancelar').click();
  // Conversa nova volta a perguntar.
  await menu(p, '#nova');
  await q('#campo').fill('Outra pergunta'); await q('#buscar').click();
  assert.equal(await q('#folha').isVisible(), true);
  assert.equal(await q('#previaSempre').isChecked(), false);
  assert.equal(externos.length, 1);
}));

test('sem nenhuma aula carregada, o QUANTUM continua abrindo e explica como ligar a IA', () => comApp({ semAulas: true }, '', async ({ p, q }) => {
  assert.equal(await q('#casa').isVisible(), true);
  assert.equal(await q('#cfg').isVisible(), true);
  assert.match(await q('#log').innerText(), /As aulas não carregaram/);
  assert.equal(await p.locator('#areas').isVisible(), true);
}));
