'use strict';
// Etapa 03 (19/12/2026): trilha da Universidade (M01.U01 piloto), Laboratório, acompanhamento, resumo para avaliação,
// Biblioteca organizada (Próximas, Arquivo reversível com busca), backup com a trilha, uso sem IA e Idiomas intacto.
// Ajustes de 19/12 (revisão do ChatGPT): unidade ativa só M01.U01; registros do piloto isolados do percurso oficial;
// transição piloto → aprovado; "Etapa 1 de 7" com estados concluída/disponível/pendente.
// Só dados fictícios. Nenhum pedido sai para a internet.
const test = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, MARCAS } = require('./apoio');

const EXTRA = { 'up_segredo_ficticio': { endereco: 'SEGREDO-FICTICIO-PONTE', chave: 'SEGREDO-FICTICIO-CHAVE' } };
function iniciais() {
  const u = JSON.parse(JSON.stringify(FICTICIOS.up_universidade_v1));
  u.mat = { 'pc-kriterion-hume': { status: 'Em andamento', notas: 'FICTICIO-NOTA-ARQ' } };
  return Object.assign({}, FICTICIOS, { up_universidade_v1: u }, EXTRA);
}
async function abrir(nav, srv, { largura = 390, semQ = false, semDecisoes = false, ini = iniciais(), percurso = null } = {}) {
  const ctx = await nav.newContext({ viewport: { width: largura, height: 844 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: srv.url });
  const p = await ctx.newPage();
  p.setDefaultTimeout(7000);
  const erros = [], externos = [];
  p.on('pageerror', e => erros.push(e.message));
  // Erro de desenho de tela é capturado pelo app e vai para o console: também reprova.
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) erros.push(m.text()); });
  await p.addInitScript(dados => {
    if (sessionStorage.getItem('iniciado')) return;
    sessionStorage.setItem('iniciado', '1');
    for (const [k, v] of Object.entries(dados)) localStorage.setItem(k, JSON.stringify(v));
  }, ini);
  await p.route('**/*', async r => {
    const url = r.request().url();
    if (!url.startsWith(srv.url)) { externos.push(url); return r.abort(); }
    if (semQ && url.includes('app/consulta.js')) return r.abort();
    if (semDecisoes && url.includes('dados/materiais-decisoes.js')) return r.abort();
    // Simula a chegada do conteúdo aprovado (ou de outra versão do piloto) trocando só o estado/versão do arquivo.
    if (percurso && url.includes('dados/percursos/M01.U01.js')) {
      const resp = await r.fetch(); let corpo = await resp.text();
      corpo = corpo.replace('"estado": "piloto"', `"estado": "${percurso.estado}"`).replace('"versao": 1,', `"versao": ${percurso.versao},`);
      return r.fulfill({ response: resp, body: corpo });
    }
    return r.continue();
  });
  await p.goto(srv.url + '#estudar');
  return { p, erros, externos };
}
const estado = p => p.evaluate(() => JSON.parse(localStorage.getItem('up_universidade_v1')));
// O piloto v1 grava em percursoPiloto['M01.U01@v1']; o percurso oficial gravaria em percurso['M01.U01'].
const reg = async p => ((await estado(p)).percursoPiloto || {})['M01.U01@v1'] || {};
const regOficial = async p => ((await estado(p)).percurso || {})['M01.U01'];
const idPasso = p => p.textContent('.pc-passo > small');
const abrirDetalhes = (p, sel) => p.evaluate(s => document.querySelectorAll(s + ' details').forEach(d => { d.open = true; }), sel);
async function guardar(p, passo, campo, texto) {
  await p.fill(`#pc-c-${passo}-${campo}`, texto);
  await p.click(`[data-es="pc-guardar"][data-v="${passo}:${campo}"]`);
}
async function preservados(p) {
  for (const [k, ok] of Object.entries(MARCAS)) assert.ok(await p.evaluate(([k2, f]) => (new Function('o', 'return (' + f + ')(o)'))(JSON.parse(localStorage.getItem(k2))), [k, ok.toString()]), 'registro preservado: ' + k);
}

test('Trilha M01.U01 no celular: continuar, original + correção + ajuda, retomada, recuperação, materiais, laboratório', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros, externos } = await abrir(nav, srv);
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    assert.match(await p.textContent('.pc-topo'), /M01\.U01/);
    assert.doesNotMatch(await p.textContent('#main-content'), /\bXP\b/, 'a Universidade não usa XP');
    assert.match(await p.textContent('.pc-topo'), /Etapa 1 de 7 · 0 concluídas/);
    assert.equal(await p.locator('.pc-est-disponivel').count(), 2, 'legenda + a etapa disponível');
    assert.equal(await p.locator('.tl-no.pc-pendente').count(), 6);
    await p.click('[data-es="pc-continuar"]');
    assert.equal(await p.textContent('.pc-passo .es-tag'), 'Etapa 1 de 7');
    assert.match(await idPasso(p), /M01\.U01 · piloto · u01-diagnostico/);
    assert.match(await p.textContent('.pc-passo .es-badge'), /Disponível/);
    assert.match(await p.textContent('.tl-barra'), /0 de 7 concluídas/);
    for (const k of ['Objetivo', 'Duração', 'Recurso', 'Ferramenta', 'Evidência']) assert.match(await p.textContent('.pc-ficha'), new RegExp(k));

    // Marcar sem responder é recusado
    await p.click('[data-es="pc-feito"]');
    assert.equal((await reg(p)).passos?.['u01-diagnostico'], undefined);
    await guardar(p, 'u01-diagnostico', 'vejo', 'FICTICIO-VEJO');
    await p.locator('summary').filter({ hasText: 'Corrigir ou completar' }).first().click();
    await p.fill('#pc-c-u01-diagnostico-vejo', 'FICTICIO-VEJO-CORRIGIDO');
    await p.click('[data-es="pc-corrigir"][data-v="u01-diagnostico:vejo"]');
    let r = await reg(p);
    assert.equal(r.respostas['u01-diagnostico:vejo'].original.texto, 'FICTICIO-VEJO', 'a original não muda');
    assert.equal(r.respostas['u01-diagnostico:vejo'].correcoes[0].texto, 'FICTICIO-VEJO-CORRIGIDO');
    await p.locator('summary').filter({ hasText: 'Recebi ajuda' }).click();
    await p.selectOption('#pc-aj-o-u01-diagnostico', 'Pessoa');
    await p.fill('#pc-aj-t-u01-diagnostico', 'FICTICIO-AJUDA');
    await p.click('[data-es="pc-ajuda"][data-v="u01-diagnostico"]');
    r = await reg(p);
    assert.equal(r.ajudas[0].texto, 'FICTICIO-AJUDA'); assert.equal(r.ajudas[0].origem, 'Pessoa');
    await p.click('[data-es="pc-feito"]');
    assert.match(await idPasso(p), /u01-aula/, 'abre a próxima etapa');
    assert.equal(await p.textContent('.pc-passo .es-tag'), 'Etapa 2 de 7');
    assert.match(await p.textContent('.tl-barra'), /1 de 7 concluídas/, 'posição ≠ concluídas');

    // Retomada: fechar e abrir de novo volta ao mesmo ponto
    await p.reload();
    assert.match(await idPasso(p), /u01-aula/);

    // Exercício relato × causa com um erro → recuperação recomendada aparece na trilha
    await p.click('[data-es="pc-voltar"]');
    await p.click('[data-es="pc-abrir"][data-p="u01-relato-causa"]');
    const certo = { f1: 'relato', f2: 'interpretacao', f3: 'relato', f4: 'interpretacao', f5: 'relato', f6: 'interpretacao' };
    await p.click('[data-es="pc-escolher"][data-v="u01-relato-causa:f1"][data-o="interpretacao"]');
    for (const f of ['f2', 'f3', 'f4', 'f5', 'f6']) await p.click(`[data-es="pc-escolher"][data-v="u01-relato-causa:${f}"][data-o="${certo[f]}"]`);
    assert.ok(await p.locator('[data-es="pc-escolher"][data-v="u01-relato-causa:f1"]').first().isDisabled(), 'a primeira escolha fica guardada');
    await p.click('[data-es="pc-feito"]');
    assert.match(await p.textContent('.pc-rec'), /Recuperação recomendada/);
    assert.equal((await reg(p)).escolhas['u01-relato-causa:f1'].primeira, 'interpretacao');

    // Materiais: pendentes não podem ser concluídos; o essencial do catálogo pode, e o status é o mesmo da Biblioteca
    await p.click('[data-es="pc-abrir"][data-p="u01-fontes"]');
    assert.equal(await p.locator('.pc-pend').count(), 3);
    assert.equal(await p.locator('.pc-pend [data-es="pc-mat"]').count(), 0);
    await p.click('[data-es="pc-mat"][data-id="pc-ilusoes"][data-v="Concluído"]');
    assert.equal((await estado(p)).mat['pc-ilusoes'].status, 'Concluído');
    await p.click('[data-es="pc-feito"]');
    assert.equal((await reg(p)).passos?.['u01-fontes'], undefined, 'precisa da previsão antes da consulta');

    // Laboratório: sem IA, resposta-modelo só depois de registrar tudo
    await p.click('[data-es="pc-voltar"]');
    await p.click('.pc-lab [data-es="pc-abrir"][data-p="u01-laboratorio"]');
    assert.match(await p.textContent('.pc-passo'), /sem IA/);
    assert.equal(await p.locator('summary', { hasText: 'Conferir com uma resposta-modelo' }).count(), 0);
    await p.click('[data-es="pc-feito"]');
    assert.equal((await reg(p)).passos?.['u01-laboratorio'], undefined);
    for (const c of ['condicoes', 'previsao', 'observacao', 'hipotese', 'teste', 'limites']) await guardar(p, 'u01-laboratorio', c, 'FICTICIO-LAB-' + c);
    assert.equal(await p.locator('summary', { hasText: 'Conferir com uma resposta-modelo' }).count(), 1);
    await p.click('[data-es="pc-feito"]');
    assert.ok((await reg(p)).passos['u01-laboratorio'].feito);

    await preservados(p);
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Acompanhamento separado, resumo sem segredos, devolutiva; o piloto não avança a unidade ativa', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros, externos } = await abrir(nav, srv);
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    await p.click('[data-es="pc-abrir"][data-p="u01-diagnostico"]');
    await guardar(p, 'u01-diagnostico', 'vejo', 'FICTICIO-RESUMO-VEJO');
    await p.click('[data-es="pc-voltar"]');

    // Domínio: D3 sem evidência de tarefa inédita independente é recusado
    await abrirDetalhes(p, '.pc-acomp');
    await p.selectOption('#pc-av-n-o1', 'D3');
    await p.fill('#pc-av-e-o1', 'FICTICIO-EVIDENCIA');
    await p.click('[data-es="pc-avaliar"][data-v="o1"]');
    assert.equal(((await reg(p)).aval || {}).o1, undefined);
    await p.check('#pc-av-i-o1');
    await p.click('[data-es="pc-avaliar"][data-v="o1"]');
    const av = (await reg(p)).aval.o1;
    assert.deepEqual((await estado(p)).un['M01.U01'].aval, {}, 'o domínio do piloto não vai para o registro da unidade');
    assert.equal(av.length, 1); assert.equal(av[0].nivel, 'D3'); assert.equal(av[0].independente, true);

    // Intervalos ajustáveis e transferência (registro à parte)
    await abrirDetalhes(p, '.pc-acomp');
    for (const [k, v] of [[0, '2'], [1, '10'], [2, '40'], [3, '120']]) await p.fill('#pc-iv-' + k, v);
    await p.click('[data-es="pc-intervalos"]');
    assert.deepEqual((await reg(p)).intervalos, [2, 10, 40, 120]);
    await abrirDetalhes(p, '.pc-acomp');
    await p.fill('#pc-tr-t', 'FICTICIO-TAREFA-NOVA'); await p.selectOption('#pc-tr-n', 'T2');
    await p.click('[data-es="pc-transfer"]');
    assert.equal((await reg(p)).transferencia[0].nivel, 'T2');
    const u = (await estado(p)).un['M01.U01'];
    assert.equal(u.revisoes[0].nota, 'FICTICIO-REV', 'revisões anteriores preservadas');

    // Resumo para avaliação: sem segredos nem anotações livres; copiar funciona
    await p.click('[data-es="pc-abrir"][data-p="u01-avaliacao"]');
    const resumo = await p.inputValue('.pc-resumo');
    for (const x of ['M01.U01', 'FICTICIO-RESUMO-VEJO', 'D3', 'FICTICIO-TAREFA-NOVA', 'Pronto, estudei.']) assert.ok(resumo.includes(x), 'resumo sem ' + x);
    for (const x of ['SEGREDO-FICTICIO', 'FICTICIO-NOTA-ARQ', 'FICTICIO-MAT', 'FICTICIO-CONTRIB']) assert.ok(!resumo.includes(x), 'resumo vazou ' + x);
    await p.click('[data-es="pc-copiar"]');
    await p.waitForFunction(() => /Resumo copiado/.test(document.getElementById('toast-msg').textContent));
    assert.equal(await p.evaluate(() => navigator.clipboard.readText()), resumo);

    assert.match(resumo, /PILOTO v1/, 'o resumo diz que é piloto');
    // Devolutiva registrada no piloto; o piloto não avança a unidade ativa
    await p.fill('#pc-dv-t', 'FICTICIO-DEVOLUTIVA');
    await p.click('[data-es="pc-devolutiva"]');
    const r = await reg(p);
    assert.equal(r.devolutivas[0].texto, 'FICTICIO-DEVOLUTIVA'); assert.ok(r.passos['u01-avaliacao'].feito);
    assert.equal(await p.locator('[data-es="pc-seguir"]').count(), 0);
    assert.match(await p.textContent('#main-content'), /unidade ativa não avança com registros de teste/);
    const fim = await estado(p);
    assert.equal(fim.trilhaAtiva, 'M01.U01'); assert.equal(fim.percurso['M01.U01'], undefined, 'nada no percurso oficial');
    await preservados(p);
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Biblioteca: grupos aprovados, Próximas, Arquivo reversível com busca própria e anotações preservadas', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros, externos } = await abrir(nav, srv);
    await p.evaluate(() => window.__universidade.irPara('materiais'));
    assert.match(await p.locator('[data-es="matfiltro"] option').first().textContent(), /Tipos \(30\)/, '29 do catálogo + 1 material próprio fictício');
    assert.equal(await p.locator('#up-arquivo [data-arq]').count(), 1);
    assert.equal(await p.locator('[data-obra][data-id-mat="pc-kriterion-hume"]').count(), 0);
    // Busca principal não mostra o arquivo; busca do arquivo encontra
    await p.fill('[data-es="procurar-obra"]', 'novos estudos humeanos');
    assert.equal(await p.locator('[data-obra]:visible').count(), 0);
    await p.locator('#up-arquivo > summary').click();
    await p.fill('[data-es="procurar-arquivo"]', 'humeanos');
    assert.equal(await p.locator('[data-arq]:visible').count(), 1);
    assert.equal(await p.inputValue('[data-arq] textarea[data-es="notas"]'), 'FICTICIO-NOTA-ARQ');
    await p.click('[data-es="bib-restaurar"][data-id="pc-kriterion-hume"]');
    assert.equal((await estado(p)).bibRestaurados['pc-kriterion-hume'], true);
    assert.equal(await p.locator('[data-obra][data-id-mat="pc-kriterion-hume"]').count(), 1);
    await p.click('[data-es="bib-arquivar"][data-id="pc-kriterion-hume"]');
    assert.equal(await p.locator('#up-arquivo [data-arq]').count(), 1);
    assert.equal((await estado(p)).mat['pc-kriterion-hume'].notas, 'FICTICIO-NOTA-ARQ');
    // Busca abre Próximas quando o item está lá
    await p.fill('[data-es="procurar-obra"]', 'Causalidade');
    assert.ok(await p.locator('#up-proximas').evaluate(d => d.open));
    // Unidade ativa: só M01.U01; Gettier (M01.U02) em Próximas, com as duas traduções e leitura única
    assert.match(await p.textContent('#main-content'), /Unidade em estudo: M01\.U01\./);
    await p.fill('[data-es="procurar-obra"]', 'Gettier');
    assert.ok(await p.locator('#up-proximas').evaluate(d => d.open));
    for (const id of ['m-gettier-pt', 'pc-gettier-teixeira']) assert.equal(await p.locator(`#up-proximas [data-id-mat="${id}"]`).count(), 1, id);
    assert.match(await p.textContent('#up-proximas [data-id-mat="m-gettier-pt"]'), /basta ler uma \(esta é a preferida\)/);
    assert.match(await p.textContent('#up-proximas [data-id-mat="pc-gettier-teixeira"]'), /esta é a alternativa/);
    // Filtro por unidade
    await p.fill('[data-es="procurar-obra"]', '');
    await p.selectOption('[data-es="matun"]', 'M01.U01');
    const ids = await p.locator('[data-obra]').evaluateAll(l => l.map(x => x.dataset.idMat));
    assert.ok(ids.includes('pc-ilusoes') && ids.includes('m-ime-metodo')); assert.ok(!ids.includes('pc-andrade'));
    // Atividades: Wason com solução oculta até a primeira resposta; Seeing Theory em Próximas
    await p.evaluate(() => window.__universidade.irPara('exercicios')); await p.click('[data-es="exsub"][data-v="atividades"]');
    // Wason é da M01.U03: fica em Próximas enquanto a unidade ativa é M01.U01
    assert.equal(await p.locator('details [data-ativ="pc-wason"]').count(), 1);
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => { if (d.querySelector('[data-ativ="pc-wason"]')) d.open = true; }));
    const w = p.locator('[data-ativ="pc-wason"]');
    assert.doesNotMatch(await w.textContent(), /modus tollens/);
    await p.fill('#at-r-pc-wason', 'FICTICIO-WASON');
    await p.click('[data-es="ativ-resposta"][data-id="pc-wason"]');
    assert.match(await p.locator('[data-ativ="pc-wason"]').textContent(), /modus tollens/);
    assert.equal((await estado(p)).mat['pc-wason'].resposta.texto, 'FICTICIO-WASON');
    assert.equal(await p.locator('details [data-ativ="pc-seeing-theory"]').count(), 1);
    // Aulas: os vídeos mostram o estado da reconferência
    await p.evaluate(() => window.__universidade.irPara('aulas'));
    assert.ok(await p.locator('text=reconferência pendente').count() > 0);
    // Notas de auditoria no Caderno
    await p.click('#mode-switch [data-mode="estudos"]');
    assert.equal(await p.locator('summary', { hasText: 'Notas de auditoria (1)' }).count(), 1);
    await preservados(p);
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Backup e restauração levam a trilha; juntar não apaga respostas do aparelho', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const ini = iniciais();
    ini.up_universidade_v1.percursoPiloto = { 'M01.U01@v1': { passos: { 'u01-diagnostico': { feito: '2000-01-02' } }, respostas: { 'u01-diagnostico:vejo': { original: { texto: 'FICTICIO-BACKUP', em: '2000-01-02T10:00:00.000Z' } } }, escolhas: {}, ajudas: [], devolutivas: [], transferencia: [] } };
    const { p, erros } = await abrir(nav, srv, { ini });
    const copia = await p.evaluate(async () => JSON.stringify(await window.UPBackup.criar()));
    // Aparelho novo com outra resposta: juntar mantém as duas
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('up_universidade_v1')); s.percursoPiloto['M01.U01@v1'].respostas['u01-aula:explique'] = { original: { texto: 'FICTICIO-APARELHO', em: '2000-01-03T10:00:00.000Z' } }; delete s.percursoPiloto['M01.U01@v1'].respostas['u01-diagnostico:vejo']; localStorage.setItem('up_universidade_v1', JSON.stringify(s)); });
    const ok = await p.evaluate(async t => { const B = window.UPBackup; const a = await B.analisar(t); if (!a.ok) return a.erros; return B.aplicar(B.planejar(a, 'mesclar', localStorage), localStorage).ok; }, copia);
    assert.equal(ok, true);
    const r = (await estado(p)).percursoPiloto['M01.U01@v1'];
    assert.equal(r.respostas['u01-diagnostico:vejo'].original.texto, 'FICTICIO-BACKUP');
    assert.equal(r.respostas['u01-aula:explique'].original.texto, 'FICTICIO-APARELHO');
    // Restaurar substituindo, depois abrir a trilha: a resposta original aparece
    await p.evaluate(async t => { const B = window.UPBackup; localStorage.removeItem('up_universidade_v1'); B.aplicar(B.planejar(await B.analisar(t), 'substituir', localStorage), localStorage); }, copia);
    await p.reload();
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    await p.click('[data-es="pc-abrir"][data-p="u01-diagnostico"]');
    assert.match(await p.textContent('.pc-orig'), /FICTICIO-BACKUP/);
    // Registro de trilha inválido num backup é recusado
    const ruim = await p.evaluate(async t => { const o = JSON.parse(t); o.registros.up_universidade_v1.percursoPiloto = { 'M01.U01@v1': { ajudas: 'x' } }; delete o.integridade; return (await window.UPBackup.analisar(JSON.stringify(o))).erros.join(' '); }, copia);
    assert.match(ruim, /ajudas do piloto M01\.U01@v1 deveria ser uma lista|integridade|alterado/);
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Sem IA a trilha funciona; Idiomas continua igual; telas sem corte em 320, 390 e 1280 px', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros, externos } = await abrir(nav, srv, { semQ: true });
    assert.equal(await p.locator('#up-q').count(), 0, 'botão Q ausente (sem IA)');
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    await p.click('[data-es="pc-abrir"][data-p="u01-sintese"]');
    assert.match(await p.textContent('#main-content'), /O QUANTUM não está disponível/);
    await guardar(p, 'u01-sintese', 'sintese', 'FICTICIO-SINTESE');
    await guardar(p, 'u01-sintese', 'objecao', 'FICTICIO-OBJECAO');
    await p.click('[data-es="pc-feito"]');
    assert.ok((await reg(p)).passos['u01-sintese'].feito);
    // Idiomas: trilha de idiomas abre e os registros fictícios continuam
    await p.click('#mode-switch [data-mode="idiomas"]');
    await p.waitForSelector('.tl-no');
    assert.ok(await p.locator('.tl-no').count() > 0);
    await p.click('#mode-switch [data-mode="estudos"]');
    assert.equal((await estado(p)).tab, 'percurso'); // P2: a trilha interativa é uma tela interna da Trilha
    await preservados(p);
    for (const largura of [320, 390, 1280]) {
      await p.setViewportSize({ width: largura, height: 800 });
      for (const tela of ['trilha', 'passo', 'materiais']) {
        if (tela === 'trilha') { await p.evaluate(() => window.__universidade.irPara('percurso')); if (await p.locator('[data-es="pc-voltar"]').count()) await p.click('[data-es="pc-voltar"]'); }
        else if (tela === 'passo') await p.click('[data-es="pc-abrir"][data-p="u01-laboratorio"]');
        else await p.evaluate(() => window.__universidade.irPara('materiais'));
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `sem corte lateral em ${largura}px (${tela})`);
        if (process.env.CAPTURAS) await p.screenshot({ path: `${process.env.CAPTURAS}/${tela}-${largura}.png` });
      }
      const pequenos = await p.evaluate(() => [...document.querySelectorAll('#areas button')].filter(b => b.getBoundingClientRect().height < 44).length);
      assert.equal(pequenos, 0, 'botões da navegação com pelo menos 44 px');
    }
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Reversão parcial: sem o arquivo de decisões, a Biblioteca volta a ser montada como antes (30 + materiais próprios)', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros } = await abrir(nav, srv, { semDecisoes: true });
    await p.evaluate(() => window.__universidade.irPara('materiais'));
    assert.match(await p.locator('[data-es="matfiltro"] option').first().textContent(), /Tipos \(31\)/);
    assert.equal(await p.locator('#up-arquivo').count(), 0);
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    assert.match(await p.textContent('.pc-topo'), /M01\.U01/);
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

// ---------------------------------------------------------------- isolamento do piloto e transição (ajustes de 19/12)
function comPiloto() {
  const ini = iniciais();
  ini.up_universidade_v1.percursoPiloto = { 'M01.U01@v1': {
    passos: { 'u01-diagnostico': { feito: '2000-01-02' }, 'u01-aula': { feito: '2000-01-02' } },
    respostas: { 'u01-diagnostico:vejo': { original: { texto: 'FICTICIO-PILOTO-RESP', em: '2000-01-02T10:00:00.000Z' } } },
    escolhas: {}, ajudas: [{ id: 'aj-1', passo: 'u01-aula', origem: 'Pessoa', texto: 'FICTICIO-PILOTO-AJUDA', em: '2000-01-02T10:00:00.000Z' }],
    devolutivas: [{ id: 'dv-1', data: '2000-01-03', texto: 'FICTICIO-PILOTO-DEV' }], transferencia: [{ id: 'tr-1', data: '2000-01-03', tarefa: 'FICTICIO-PILOTO-TR', nivel: 'T1' }],
    aval: { o1: [{ data: '2000-01-03', nivel: 'D3', modalidade: 'Domínio', evidencia: 'FICTICIO-PILOTO-EV', independente: true }] },
    conclusao: { data: '2000-01-03' }, revisoes: [], passoRev: 0, proxima: '2000-01-04' } };
  return ini;
}

test('Isolamento: registros do piloto não contam para o percurso oficial nem para a agenda de revisões', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const ini = comPiloto(), antes = JSON.stringify(ini.up_universidade_v1.percursoPiloto);
    const { p, erros, externos } = await abrir(nav, srv, { ini });
    // A revisão do piloto (vencida em 2000) não entra na agenda; a do Caderno antigo continua lá
    assert.doesNotMatch(await p.textContent('#main-content'), /\(trilha\)/);
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    assert.match(await p.textContent('.pc-topo'), /Etapa 3 de 7 · 2 concluídas/);
    await abrirDetalhes(p, '.pc-acomp');
    assert.match(await p.textContent('.pc-acomp'), /registros são de teste e ficam separados/);
    // Nada foi copiado para o percurso oficial nem para o registro antigo da unidade
    const s = await estado(p);
    assert.equal(s.percurso['M01.U01'], undefined);
    assert.deepEqual(s.un['M01.U01'].aval, {}); assert.equal(s.un['M01.U01'].conclusao.data, '2000-01-02');
    assert.equal(JSON.stringify(s.percursoPiloto), antes, 'piloto preservado sem mudança');
    await preservados(p);
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Transição: conteúdo aprovado começa do zero, piloto fica guardado à parte; só o oficial avança a unidade ativa', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const ini = comPiloto(), antes = JSON.stringify(ini.up_universidade_v1.percursoPiloto);
    const { p, erros, externos } = await abrir(nav, srv, { ini, percurso: { estado: 'aprovado', versao: 1 } });
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    const topo = await p.textContent('.pc-topo');
    assert.match(topo, /Etapa 1 de 7 · 0 concluídas/, 'oficial começa vazio');
    assert.doesNotMatch(await p.textContent('.pc-banner'), /PILOTO/);
    await abrirDetalhes(p, '.pc-acomp');
    const ac = await p.textContent('.pc-acomp');
    assert.match(ac, /Registros de piloto guardados \(1\)/);
    assert.match(ac, /Piloto v1.*2 etapa\(s\) feita\(s\).*1 resposta\(s\).*1 avaliação\(ões\).*1 devolutiva\(s\).*1 transferência\(s\)/s);
    assert.match(ac, /Sem conclusão registrada/, 'a conclusão do piloto não vale para o oficial');
    assert.doesNotMatch(ac, /FICTICIO-PILOTO-EV/);
    // Primeira resposta oficial vai para percurso['M01.U01']; o piloto não muda
    await p.click('[data-es="pc-continuar"]');
    await guardar(p, 'u01-diagnostico', 'vejo', 'FICTICIO-OFICIAL');
    const s = await estado(p);
    assert.equal(s.percurso['M01.U01'].respostas['u01-diagnostico:vejo'].original.texto, 'FICTICIO-OFICIAL');
    assert.equal(JSON.stringify(s.percursoPiloto), antes);
    // Resumo do oficial não leva nada do piloto
    await p.click('[data-es="pc-voltar"]');
    await p.click('[data-es="pc-abrir"][data-p="u01-avaliacao"]');
    const resumo = await p.inputValue('.pc-resumo');
    assert.ok(resumo.includes('FICTICIO-OFICIAL')); assert.ok(!/FICTICIO-PILOTO|PILOTO v/.test(resumo), 'resumo oficial sem piloto');
    // Devolutiva oficial + seguir → unidade ativa passa a M01.U02; a Biblioteca acompanha
    await p.fill('#pc-dv-t', 'FICTICIO-DEV-OFICIAL');
    await p.click('[data-es="pc-devolutiva"]');
    await p.click('[data-es="pc-seguir"][data-v="M01.U02"]');
    assert.equal((await estado(p)).trilhaAtiva, 'M01.U02');
    assert.match(await p.textContent('.pc-topo'), /M01\.U02[\s\S]*em preparação/);
    await p.evaluate(() => window.__universidade.irPara('materiais'));
    assert.match(await p.textContent('#main-content'), /Unidade em estudo: M01\.U02\./);
    assert.equal(await p.locator('#up-proximas [data-id-mat="m-gettier-pt"]').count(), 0, 'Gettier sai de Próximas');
    assert.equal(await p.locator('[data-obra][data-id-mat="m-gettier-pt"]').count(), 1);
    // Conclusão oficial entra na agenda de revisões do dia
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('up_universidade_v1')); s.percurso['M01.U01'].conclusao = { data: '2000-02-01' }; s.percurso['M01.U01'].proxima = '2000-02-02'; localStorage.setItem('up_universidade_v1', JSON.stringify(s)); });
    await p.reload();
    await p.click('#mode-switch [data-mode="estudos"]');
    assert.match(await p.textContent('#main-content'), /M01\.U01 \(trilha\)/);
    await preservados(p);
    assert.deepEqual(erros, []); assert.deepEqual(externos, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Nova versão do piloto (v2) começa vazia e mantém a v1 guardada', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros } = await abrir(nav, srv, { ini: comPiloto(), percurso: { estado: 'piloto', versao: 2 } });
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    assert.match(await p.textContent('.pc-topo'), /Etapa 1 de 7 · 0 concluídas/);
    await abrirDetalhes(p, '.pc-acomp');
    assert.match(await p.textContent('.pc-acomp'), /Registros de piloto guardados \(1\)[\s\S]*Piloto v1/);
    await p.click('[data-es="pc-continuar"]');
    await guardar(p, 'u01-diagnostico', 'vejo', 'FICTICIO-V2');
    const s = await estado(p);
    assert.equal(s.percursoPiloto['M01.U01@v2'].respostas['u01-diagnostico:vejo'].original.texto, 'FICTICIO-V2');
    assert.equal(s.percursoPiloto['M01.U01@v1'].respostas['u01-diagnostico:vejo'].original.texto, 'FICTICIO-PILOTO-RESP');
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});

test('Aviso (toast) ocupa a faixa da navegação e não cobre o conteúdo', async () => {
  const srv = await servidor(); let nav;
  try {
    nav = await chromium.launch();
    const { p, erros } = await abrir(nav, srv, { largura: 320 });
    await p.evaluate(() => window.__universidade.irPara('percurso'));
    await p.click('[data-es="pc-continuar"]');
    await guardar(p, 'u01-diagnostico', 'vejo', 'FICTICIO-TOAST');
    const [t, nav2] = await p.evaluate(() => [document.getElementById('toast'), document.getElementById('areas')].map(e => e.getBoundingClientRect().toJSON()));
    assert.ok(t.top >= nav2.top - 1 && t.bottom <= nav2.bottom + 1, 'o aviso fica dentro da faixa da navegação, sem cobrir conteúdo');
    assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('toast')).pointerEvents), 'none', 'toques passam para a navegação');
    assert.deepEqual(erros, []);
  } finally { await nav?.close(); await srv.fechar(); }
});
