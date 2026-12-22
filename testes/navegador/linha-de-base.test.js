// P1 (20/12/2026): linha de base de IDs e progresso para a reorganização da Trilha (Etapa 1 do plano do ecossistema).
// Um registro fictício "denso" toca todos os IDs publicados (dados/ids-publicados.json). O teste confere que:
// 1. usar TODAS as abas e páginas de estudo das duas áreas (descobertas na tela, não numa lista fixa) não muda nenhum
//    dado de estudo; 2. salvar a cópia e recuperá-la num aparelho vazio devolve exatamente os mesmos dados.
// Enquanto a Trilha muda, este teste não pode mudar: se ele falhar, a mudança perdeu ou alterou progresso.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { servidor, FICTICIOS, RAIZ } = require('./apoio');

const IDS = JSON.parse(fs.readFileSync(path.join(RAIZ, 'dados', 'ids-publicados.json'), 'utf8'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'up-base-'));
let srv, nav;
test.before(async () => { srv = await servidor(); nav = await chromium.launch(); });
test.after(async () => { await nav.close(); await srv.fechar(); fs.rmSync(TMP, { recursive: true, force: true }); });

// Registro denso: progresso em cada unidade, bloco, pergunta e prática publicada.
function denso() {
  const u = JSON.parse(JSON.stringify(FICTICIOS.up_universidade_v1));
  for (const [cod, uni] of Object.entries(IDS)) {
    u.un[cod] = { aval: { 'FICTICIO-OBJ': [{ data: '2000-01-05', nivel: 'D2', modalidade: 'escrita', evidencia: 'FICTICIO-EV-' + cod, erroCritico: false, registradoEm: '2000-01-05T00:00:00.000Z' }] },
      conclusao: { data: '2000-01-02' }, revisoes: [{ data: '2000-01-03', resultado: 'retida', nota: 'FICTICIO-REV-' + cod, etapa: 0 }], passo: 1, proxima: '2000-01-10' };
    u.contrib[cod] = [{ data: '2000-01-01', agente: 'Estudante', contribuicao: 'FICTICIO-CONTRIB-' + cod, estado: 'Pendente', destino: 'Caderno' }];
    for (const b of uni._unidade.blocos) {
      u.mapas[`${cod}:${b}`] = [{ a: 'A', r: 'FICTICIO-LIG-' + cod, b: 'B' }];
      u.pratica[`${cod}:${b}`] = { best: 70, last: 60, date: '2000-01-01' };
      for (const p of (uni[b].perguntas || [])) u.srs[`q:${cod}:${b}:${p}`] = { ivl: 3, due: 4102444800000, reps: 2 };
    }
  }
  return Object.assign({}, FICTICIOS, { up_universidade_v1: u });
}

// Campos de tela e de dia (mudam ao navegar, por desenho) e o diário de migrações do próprio aparelho (um aparelho vazio
// registra a sua ao abrir): ficam fora da comparação. Tudo o mais tem de ser idêntico.
const TELA = { up_universidade_v1: ['mode', 'tab', 'exSub', 'filtro', 'matFiltro', 'matUn', 'unAberta', 'modAberto', 'newByDay', 'hoje', 'pcUn', 'pcPasso', 'trilhaAtiva', 'migracoes'],
  up_idiomas_v2: ['targetLang', 'activeLessonId', 'newByDay', 'savedAt', 'lastDay', 'streak', 'writeSubTab'], up_trilha_v1: ['dia'], up_libras_v1: [], up_recomendacoes_v1: ['filtro'] };
const CHAVES = Object.keys(TELA);
function estudo(st) {
  const out = {};
  for (const k of CHAVES) { const o = JSON.parse(st[k] || '{}'); for (const c of TELA[k]) delete o[c]; out[k] = o; }
  return out;
}

const texto = v => typeof v === 'string' ? v : JSON.stringify(v);
async function abrir(inicial) {
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
  const p = await ctx.newPage();
  const erros = [];
  p.on('pageerror', e => erros.push(e.message));
  p.on('dialog', d => d.dismiss());
  await p.addInitScript(([ini, marcador]) => {
    if (!sessionStorage.getItem(marcador)) { localStorage.clear(); for (const [k, v] of Object.entries(ini)) localStorage.setItem(k, v); sessionStorage.setItem(marcador, '1'); }
  }, [Object.fromEntries(Object.entries(inicial).map(([k, v]) => [k, texto(v)])), 'up-teste-iniciado']);
  await p.goto(srv.url + '#estudar');
  await p.waitForFunction(() => window.__universidade && window.__trilingua && window.UPBackup);
  return { ctx, p, erros };
}
const armazenado = p => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));

// Passa por todas as abas das duas áreas e abre/fecha cada unidade. As abas são lidas da tela.
async function percorrer(p) {
  return p.evaluate(async () => {
    const espera = () => new Promise(r => setTimeout(r, 60));
    const clica = el => { if (el) el.click(); };
    const visitadas = [];
    for (const modo of ['estudos', 'idiomas', 'estudos']) {
      clica(document.querySelector(`#mode-switch [data-mode="${modo}"]`)); await espera();
      const abas = [...document.querySelectorAll('[data-es-tab], #lang-nav [data-tab]')].filter(b => b.offsetParent !== null)
        .map(b => b.dataset.esTab ? `[data-es-tab="${b.dataset.esTab}"]` : `#lang-nav [data-tab="${b.dataset.tab}"]`);
      for (const s of [...new Set(abas)]) {
        clica(document.querySelector(s)); await espera(); visitadas.push(s);
        for (const u of [...document.querySelectorAll('[data-es="abrir-un"]')].map(b => b.dataset.v)) {
          clica(document.querySelector(`[data-es="abrir-un"][data-v="${u}"]`)); await espera();
          clica(document.querySelector('[data-es="fechar-un"]')); await espera();
        }
      }
    }
    // Telas internas (abertas a partir da Trilha desde o P2): também precisam preservar tudo.
    for (const t of ['percurso', 'caderno', 'exercicios', 'aulas']) { if (window.__universidade.irPara) { window.__universidade.irPara(t); await espera(); visitadas.push(t); } }
    return visitadas;
  });
}

test('linha de base: todos os IDs publicados sobrevivem ao uso de todas as páginas e a uma ida e volta pelo backup', async () => {
  const a = await abrir(denso());
  const base = estudo(await armazenado(a.p));
  // O registro denso foi aceito: cada ID publicado está no estado inicial.
  for (const [cod, uni] of Object.entries(IDS)) {
    assert.ok(base.up_universidade_v1.un[cod], 'unidade ' + cod);
    for (const b of uni._unidade.blocos) for (const p of (uni[b].perguntas || [])) assert.ok(base.up_universidade_v1.srs[`q:${cod}:${b}:${p}`], `pergunta ${cod}:${b}:${p}`);
  }
  const visitadas = await percorrer(a.p);
  assert.ok(visitadas.length >= 6, 'abas visitadas: ' + visitadas.join(' '));
  if (process.env.UP_MOSTRAR) console.log(visitadas.join(' '));
  assert.deepEqual(estudo(await armazenado(a.p)), base, 'navegar não pode mudar dados de estudo');

  const [dl] = await Promise.all([a.p.waitForEvent('download'), a.p.evaluate(() => window.UPBackup.exportar())]);
  const caminho = path.join(TMP, 'base.json');
  await dl.saveAs(caminho);
  assert.deepEqual(a.erros, []);
  await a.ctx.close();

  const v = await abrir({});
  const [fc] = await Promise.all([v.p.waitForEvent('filechooser'), v.p.evaluate(() => window.UPBackup.escolherArquivo())]);
  await fc.setFiles(caminho);
  await v.p.waitForSelector('[data-upb="confirmar"]');
  await Promise.all([v.p.waitForEvent('load'), v.p.click('[data-upb="confirmar"]')]);
  await v.p.waitForFunction(() => window.__universidade && window.UPBackup);
  assert.deepEqual(estudo(await armazenado(v.p)), base, 'a cópia recuperada devolve exatamente os mesmos dados');
  assert.deepEqual(v.erros, []);
  await v.ctx.close();
});
