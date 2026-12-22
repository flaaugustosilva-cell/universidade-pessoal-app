'use strict';
// Plano do dia (17/12/2026): "Continuar meus estudos" (3 h) e "Tenho menos tempo hoje" (1 h), blocos que levam
// ao lugar certo do app, síntese no diário, lembrete de cópia e nenhuma dívida no dia seguinte.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS } = require('./apoio');

async function abrir(nav, srv) {
  const p = await nav.newPage({ viewport: { width: 360, height: 740 }, acceptDownloads: true });
  await p.addInitScript(ini => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1');
    for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, JSON.stringify(v));
  }, FICTICIOS);
  const externos = [];
  await p.route('**/*', rota => rota.request().url().startsWith(srv.url) ? rota.continue() : (externos.push(rota.request().url()), rota.abort()));
  await p.goto(srv.url + '#estudar');
  return { p, externos };
}
const estado = p => p.evaluate(() => JSON.parse(localStorage.getItem('up_universidade_v1')));
const hoje = p => p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

test('Plano do dia: 1 hora, revisão devida, síntese, dia concluído e registros preservados', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, externos } = await abrir(nav, srv);
    const cartao = p.locator('.up-hoje');
    await cartao.waitFor();
    assert.ok(await cartao.getByRole('button', { name: '3 horas', exact: true }).isVisible());
    assert.match(await cartao.innerText(), /ainda não salvou uma cópia/);
    await cartao.getByRole('button', { name: '1 hora', exact: true }).click();
    assert.equal(await p.locator('.up-hoje .up-bloco').count(), 5);
    assert.match(await p.locator('.up-hoje').innerText(), /1 revisão de unidade devida/);

    // A revisão devida (M01.U01, prevista para 2000-01-10) abre a unidade certa.
    await p.locator('.up-hoje [data-es="hoje-ir"][data-v="revisar"]').click();
    assert.equal((await estado(p)).unAberta, 'M01.U01');
    await p.click('#mode-switch [data-mode="estudos"]'); // segundo toque no Caderno volta à lista
    await p.locator('.up-hoje').waitFor();

    for (let i = 0; i < 5; i++) await p.locator(`.up-hoje [data-es="hoje-feito"][data-v="${i}"]`).click();
    await p.fill('#hj-sintese', 'FICTICIO-SINTESE: validade não é verdade.');
    await p.locator('.up-hoje [data-es="hoje-sintese"]').click();
    const texto = await p.locator('.up-hoje').innerText();
    assert.match(texto, /Dia concluído/);
    assert.match(texto, /síntese do dia salva/);

    const s = await estado(p), d = await hoje(p);
    assert.deepEqual(s.hoje, { data: d, modo: '1h', feitos: [0, 1, 2, 3, 4] });
    assert.equal(s.diario[d], 'FICTICIO-SINTESE: validade não é verdade.');
    const orig = FICTICIOS.up_universidade_v1;
    assert.deepEqual(s.un['M01.U01'], orig.un['M01.U01'], 'o plano não mexe nos registros da unidade');
    assert.deepEqual(s.srs, orig.srs);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Plano do dia: no dia seguinte recomeça sem dívida; a cópia apaga o lembrete', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, externos } = await abrir(nav, srv);
    await p.locator('.up-hoje').getByRole('button', { name: '3 horas', exact: true }).click();
    assert.equal(await p.locator('.up-hoje .up-bloco').count(), 6);
    await p.locator('.up-hoje [data-es="hoje-feito"][data-v="0"]').click();

    // Simula a virada do dia: o plano guardado é de outra data.
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('up_universidade_v1')); s.hoje.data = '2000-01-01'; localStorage.setItem('up_universidade_v1', JSON.stringify(s)); });
    await p.reload();
    const cartao = p.locator('.up-hoje');
    await cartao.waitFor();
    assert.ok(await cartao.getByRole('button', { name: '1 hora', exact: true }).isVisible(), 'volta a escolha, sem blocos atrasados');
    assert.equal(await p.locator('.up-hoje .up-bloco').count(), 0);

    const baixou = p.waitForEvent('download');
    await cartao.getByRole('button', { name: 'Salvar cópia agora' }).click();
    await baixou;
    await p.waitForFunction(() => JSON.parse(localStorage.getItem('up_universidade_v1')).ultimaCopia);
    assert.equal((await estado(p)).ultimaCopia, await hoje(p));
    assert.doesNotMatch(await p.locator('.up-hoje').innerText(), /cópia/);
    assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});
