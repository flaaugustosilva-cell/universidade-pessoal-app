// Teste manual de reversão da Etapa 03: uso  node testes/manual/reversao-etapa03.js <pasta com a versão anterior>
// Prepare a pasta com:  mkdir /tmp/antigo && git archive q2-1-tutor universidade | tar -x -C /tmp/antigo  (use a pasta universidade/)
// Usa a trilha no código novo, volta ao código anterior (que grava o registro) e retorna ao novo, conferindo que
// respostas, ajudas, status e as outras áreas continuam iguais.
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('../navegador/apoio.js');
(async () => {
  const novo = await servidor(require('node:path').join(__dirname, '..', '..')), velho = await servidor(process.argv[2]);
  const b = await chromium.launch(); const out = {}, erros = [];
  const ctx = await b.newContext(); const p = await ctx.newPage();
  p.on('pageerror', e => erros.push(e.message));
  let alvo = novo.url;
  await p.route('http://app.teste/**', async r => { const u = new URL(r.request().url()); const res = await fetch(alvo + u.pathname.slice(1)); const body = Buffer.from(await res.arrayBuffer()); r.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'text/plain' }, body }); });
  await p.goto('http://app.teste/'); await p.waitForTimeout(500);
  await p.evaluate(f => { localStorage.clear(); for (const [k, v] of Object.entries(f)) localStorage.setItem(k, JSON.stringify(v)); }, FICTICIOS);
  await p.reload(); await p.waitForTimeout(800);
  await p.click('#mode-switch [data-mode="estudos"]'); await p.click('[data-es="pc-continuar"]');
  await p.fill('#pc-c-u01-diagnostico-vejo', 'FICTICIO-REVERSAO'); await p.click('[data-es="pc-guardar"][data-v="u01-diagnostico:vejo"]');
  await p.evaluate(() => window.__universidade.irPara('materiais')); await p.locator('#up-arquivo > summary').click(); await p.click('[data-es="bib-restaurar"]');
  const antes = await p.evaluate(() => localStorage.getItem('up_universidade_v1'));
  alvo = velho.url; await p.reload(); await p.waitForTimeout(1200);
  out.velho_abre = await p.evaluate(() => !!window.__universidade);
  for (const t of ['exercicios', 'aulas', 'materiais', 'caderno']) { await p.click(`#es-nav [data-es-tab="${t}"]`); await p.waitForTimeout(150); }
  const velhoU = JSON.parse(await p.evaluate(() => localStorage.getItem('up_universidade_v1')));
  const A = JSON.parse(antes);
  out.velho_mantem_trilha = ['percurso', 'percursoPiloto', 'trilhaAtiva', 'bibRestaurados'].every(k => JSON.stringify(velhoU[k]) === JSON.stringify(A[k])) && !!(A.percursoPiloto || {})['M01.U01@v1'];
  out.velho_outras_areas = await p.evaluate(m => Object.entries(m).every(([k, f]) => (new Function('o', 'return (' + f + ')(o)'))(JSON.parse(localStorage.getItem(k)))), Object.fromEntries(Object.entries(MARCAS).map(([k, f]) => [k, f.toString()])));
  alvo = novo.url; await p.reload(); await p.waitForTimeout(1000);
  await p.click('#mode-switch [data-mode="estudos"]');
  if (!(await p.locator('.pc-orig').count())) await p.click('[data-es="pc-abrir"][data-p="u01-diagnostico"]');
  out.novo_resposta_original = /FICTICIO-REVERSAO/.test(await p.textContent('.pc-orig'));
  out.erros = erros;
  console.log(JSON.stringify(out, null, 1));
  await b.close(); await novo.fechar(); await velho.fechar();
  process.exit(out.velho_abre && out.velho_mantem_trilha && out.velho_outras_areas && out.novo_resposta_original && !erros.length ? 0 : 1);
})();
