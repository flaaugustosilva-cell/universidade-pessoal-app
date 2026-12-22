"""Gera index.html do app Universidade Pessoal.

Uso, na pasta do repositório:  python3 fonte/build_app.py

Entrada:
  fonte/idiomas-base.html   motor de idiomas (antigo TriLingua, publicado até 09/12/2026), sem alterações
  fonte/estudos.css         estilos da área Universidade (herdados da área Estudos de teste)
  fonte/universidade.css    estilos novos (currículo, unidades)
  fonte/visual.css          cores, cabeçalho e barra das áreas (por último)
  fonte/noturno.py          gera as cores do modo escuro a partir do CSS
  dados/curriculo.js        estrutura oficial do Documento 01 (gerada; não editar à mão)
  dados/complementos.js     materiais compartilhados, leitura extensiva e radicais
  dados/caderno.js          caderno virtual: resumos, mapas, autores e pontos de atenção por unidade
  dados/situacao.js         ponto de retomada
  dados/unidades/*.js       uma unidade por arquivo (ver dados/unidades/LEIA-ME.md)
  dados/materiais-decisoes.js       decisões aprovadas da Biblioteca por ID (Etapa 03; validadas aqui)
  dados/percursos/*.js      trilha interativa por unidade (Etapa 03; ver dados/percursos/LEIA-ME.md; validada aqui)
  app/materiais.js            organização da Biblioteca (funções puras)
  app/percurso.js              trilha, Laboratório, acompanhamento e resumo para avaliação
  app/nucleo.js             gravação protegida dos dados do estudante (carregado antes de tudo)
  app/migracoes.js          migrações do registro da Universidade (IDs permanentes)
  app/backup.js             backup integral e restauração segura (desfaz restauração interrompida ao abrir)
  dados/ids-legado.js       tabela congelada IDs antigos → permanentes
  dados/ids-publicados.json IDs já publicados (o build recusa ID removido ou repetido)
  app/consulta-aulas.js     pergunta a todas as aulas, sem rede e sem gravar (usado pelo botão Q)
  app/universidade.js       lógica da área Universidade
Saída:
  index.html
"""
import hashlib
import json
import pathlib
import re

import sys

root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / 'fonte'))
sys.dont_write_bytecode = True  # a versão pública não pode levar __pycache__ (verificar_vazamento.py)
import noturno  # noqa: E402
s = (root / 'fonte' / 'idiomas-base.html').read_text(encoding='utf-8')


def rep(old, new, count=1):
    global s
    assert s.count(old) == count, (old[:70], s.count(old))
    s = s.replace(old, new)


def versao(rel):
    return hashlib.sha256((root / rel).read_bytes()).hexdigest()[:10]


def script(rel):
    return f'  <script src="{rel}?v={versao(rel)}"></script>\n'


# ---------------------------------------------------------------- identidade
# 16/12/2026: o app passa a se chamar Quantum (áreas Universidade e Idiomas e o botão Q continuam). Endereço, chaves e IDs não mudam.
rep('<meta name="apple-mobile-web-app-title" content="TriLingua" />', '<meta name="apple-mobile-web-app-title" content="Quantum" />')
rep('<title>TriLingua — Português → Inglês → Mandarim</title>', '<title>Quantum</title>')
rep('<div class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">TL</div>', '<img src="icon-192.png" alt="" width="36" height="36" class="w-9 h-9 rounded-xl">')
# 22/12/2026: tema claro ou escuro. Vale o escolhido neste aparelho; sem escolha, segue o sistema. Roda antes de desenhar a tela.
rep('<meta name="theme-color" content="#4f46e5" />', '''<meta name="theme-color" content="#ffffff" />
  <script id="tema-inicial">
    (function () {
      var raiz = document.documentElement, guardado = null;
      try { guardado = localStorage.getItem('quantum_tema'); } catch (e) {}
      function aplicar(escuro) {
        raiz.classList.toggle('dark', escuro);
        document.querySelector('meta[name="theme-color"]').content = escuro ? '#1a2038' : '#ffffff';
        var b = document.getElementById('tema');
        if (b) b.setAttribute('aria-label', escuro ? 'Usar modo claro' : 'Usar modo escuro');
      }
      var sistema = matchMedia('(prefers-color-scheme: dark)');
      aplicar(guardado ? guardado === 'escuro' : sistema.matches);
      sistema.addEventListener('change', function () { if (!guardado) aplicar(sistema.matches); });
      document.addEventListener('DOMContentLoaded', function () {
        aplicar(raiz.classList.contains('dark'));
        document.getElementById('tema').addEventListener('click', function () {
          guardado = raiz.classList.contains('dark') ? 'claro' : 'escuro';
          try { localStorage.setItem('quantum_tema', guardado); } catch (e) {}
          aplicar(guardado === 'escuro');
        });
      });
    })();
  </script>''')
# 22/12/2026: o app abre no QUANTUM (app/consulta.js). Até ele carregar, o estudo fica escondido para não piscar na tela;
# se ele não carregar, o "load" mostra o estudo como antes.
rep('<body class="min-h-screen flex flex-col items-center bg-slate-100">', '<body class="min-h-screen flex flex-col items-center bg-slate-100">\n'
    "  <script>if (location.hash !== '#estudar') { document.body.classList.add('up-abrindo'); addEventListener('load', () => document.body.classList.remove('up-abrindo')); }</script>")
rep('<h1 class="text-base font-bold text-slate-900 leading-tight">TriLingua</h1>', '<h1 id="app-title" class="text-base font-bold text-slate-900 leading-tight">Quantum</h1>')
rep("a.download = 'trilingua-backup-' + today() + '.json';", "a.download = 'idiomas-backup-' + today() + '.json';")

# ---------------------------------------------------------------- progresso de idiomas: nova chave, copiada da antiga sem apagá-la
rep("const STORAGE_KEY = 'trilingua_state_v2';", "const STORAGE_KEY = 'up_idiomas_v2';\n    const TRILINGUA_KEY = 'trilingua_state_v2'; // chave do app TriLingua (mantida como cópia de segurança)")
# Leitura e gravação protegidas (app/nucleo.js, Fase 1): registro ilegível não é sobrescrito e falha de gravação gera aviso.
# Cópias das chaves antigas (TriLingua) também passam pelo núcleo: leitura protegida e gravação verificada.
rep("""        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) applySaved(JSON.parse(raw));
        else {
          const old = localStorage.getItem(OLD_KEY);
          if (old) { migrateOld(JSON.parse(old)); saveState(); }
        }""",
    """        const N = window.UPNucleo;
        const lido = N.ler(STORAGE_KEY);
        if (lido.estado === 'ok') applySaved(lido.valor);
        else if (lido.estado === 'vazio') {
          const tl = N.ler(TRILINGUA_KEY);
          if (tl.estado === 'ok') { applySaved(tl.valor); N.gravar(STORAGE_KEY, tl.valor); }
          else if (tl.estado === 'vazio') {
            const v1 = N.ler(OLD_KEY);
            if (v1.estado === 'ok') { migrateOld(v1.valor); saveState(); }
          }
        }""")
rep("    function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot())); } catch (e) {} }",
    "    function saveState() { return window.UPNucleo.gravar(STORAGE_KEY, snapshot()); }\n"
    "    function toastSalvo(ok, msg) { showToast(ok ? msg : 'Não foi salvo neste aparelho. Veja o aviso no topo da tela.'); }")
# Mensagem de sucesso só quando a gravação funcionou.
rep("saveState(); renderMain(); showToast('Palavra removida.');", "const okS = saveState(); renderMain(); toastSalvo(okS, 'Palavra removida.');")
rep("saveState(); buildVocabQueue(); closeModal(); showToast('Progresso zerado.');", "const okS = saveState(); buildVocabQueue(); closeModal(); toastSalvo(okS, 'Progresso zerado.');")
rep("saveState(); closeModal(); buildVocabQueue(); showToast('“' + w.pt + '” adicionada!');", "const okS = saveState(); closeModal(); buildVocabQueue(); toastSalvo(okS, '“' + w.pt + '” adicionada!');")
rep("saveState(); buildVocabQueue(); closeModal(); showToast('Backup restaurado.');", "const okS = saveState(); buildVocabQueue(); closeModal(); toastSalvo(okS, 'Backup restaurado.');")

# ---------------------------------------------------------------- backup: Idiomas usa o backup integral (app/backup.js, Fase 1 PR 3)
rep("      document.getElementById('export-btn').addEventListener('click', exportBackup);\n      document.getElementById('import-btn').addEventListener('click', () => document.getElementById('import-file').click());",
    "      document.getElementById('export-btn').addEventListener('click', () => window.UPBackup.exportar().then(() => showToast('Arquivo da cópia gerado. Confira se ele está nos seus downloads.'), () => showToast('Não deu para gerar a cópia neste aparelho.')));\n"
    "      document.getElementById('import-btn').addEventListener('click', () => window.UPBackup.escolherArquivo());")
rep("O progresso fica salvo só neste aparelho. Faça backup de vez em quando.<br>",
    "O progresso fica salvo só neste aparelho. Salve uma cópia de vez em quando e guarde em lugar seguro.<br>")

# ---------------------------------------------------------------- unidades do currículo viram aulas na área Idiomas
rep("    ];\n\n    // =========================================================================\n    // 2. ESTADO E SALVAMENTO",
    """    ];

    // Unidades da Universidade com vocabulário PT/EN/ZH (dados/unidades/*.js) entram como aulas de idiomas.
    (window.UP_UNIDADES_LISTA || []).slice().sort((a, b) => a.codigo.localeCompare(b.codigo)).forEach(u => {
      const id = (u.idiomas || {});
      const voc = Array.isArray(id.vocabulario) ? id.vocabulario : [];
      if (!voc.length) return;
      const doc = ((window.UP_CURRICULO || {}).modulos || []).flatMap(m => m.unidades).find(x => x.codigo === u.codigo);
      const titulo = doc ? doc.titulo : u.codigo;
      const ids = voc.filter(v => v && v.pt && v.en && v.zh).map((v, i) => {
        const vid = 'up-' + u.codigo + '-' + (v.id || i + 1);
        VOCAB[vid] = { pt: v.pt, en: v.en, zh: v.zh, pinyin: v.pinyin || '' };
        return vid;
      });
      const pref = p => Object.assign({}, p, { id: 'up-' + u.codigo + '-' + p.id });
      LESSONS.push({
        id: 'up-' + u.codigo, title: u.codigo + ' — ' + titulo, shortTitle: u.codigo + ': ' + titulo,
        description: 'Vocabulário e frases da unidade ' + u.codigo + ' da Universidade.',
        vocab: ids, grammarNotes: id.gramatica || [], tips: id.dicas || [],
        phrases: { en: ((id.frases || {}).en || []).map(pref), zh: ((id.frases || {}).zh || []).map(pref) }
      });
    });

    // =========================================================================
    // 2. ESTADO E SALVAMENTO""")

# ---------------------------------------------------------------- nomenclatura Mxx.Uyy nas aulas de idiomas (decisão de 10/12/2026)
for aid, cod, longo, curto in [('aula-001', 'M01.U01', 'Percepção, observação e interpretação da realidade', 'Percepção e interpretação'),
                               ('aula-002', 'M01.U02', 'Crença, verdade e conhecimento', 'Crença e conhecimento'),
                               ('aula-003', 'M01.U03', 'Lógica e argumentação', 'Lógica e argumentação')]:
    n = aid[-3:]
    velhos = re.findall(r"title: 'Aula " + n + r" — [^']*',\n\s*shortTitle: 'Aula " + n + r": [^']*'", s)
    assert len(velhos) == 1, (aid, velhos)
    s = s.replace(velhos[0], f"title: '{cod} — {longo}',\n        shortTitle: '{cod}: {curto}'")

# ---------------------------------------------------------------- moldura: alternância Universidade | Idiomas
rep('<p class="text-xs font-medium text-slate-500 whitespace-nowrap">PT → EN → 中文</p>',
    '<p id="app-sub" class="text-xs font-medium text-slate-500 whitespace-nowrap">PT → EN → 中文</p>')
rep('        <div class="flex items-center gap-1.5">\n          <div class="flex items-center gap-1 bg-amber-50',
    '        <div id="lang-controls" class="flex items-center gap-1.5">\n          <div class="flex items-center gap-1 bg-amber-50')
rep('      <div class="mt-2.5 flex items-center justify-between gap-2">\n        <select id="lesson-select"',
    '      <div id="lesson-row" class="mt-2.5 flex items-center justify-between gap-2">\n        <select id="lesson-select"')
# Botões do cabeçalho: tema e, na tela inicial, o menu da conversa (app/consulta.js).
rep('            <button id="lang-zh-btn" type="button" class="px-3 py-1.5 rounded-md">中文</button>\n          </div>\n        </div>\n',
    '            <button id="lang-zh-btn" type="button" class="px-3 py-1.5 rounded-md">中文</button>\n          </div>\n        </div>\n'
    '        <div class="up-topo-bts">\n'
    '          <button type="button" id="tema" aria-label="Usar modo escuro"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z"/></svg></button>\n'
    '          <button type="button" id="abrir-menu" aria-label="Menu da conversa" aria-expanded="false"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>\n'
    '        </div>\n')
# 22/12/2026: a barra de baixo passa a ser das áreas; as seções de cada área sobem para o cabeçalho.
_nav = re.search(r'\n    <nav class="fixed bottom-0[^>]*>(.*?)\n    </nav>\n', s, re.S)
s = s.replace(_nav.group(0), '\n')
LANG_NAV = '      <nav id="lang-nav" aria-label="Seções de Idiomas">' + _nav.group(1) + '\n      </nav>\n'

ES_NAV = '''
    <nav id="es-nav" style="display:none" aria-label="Seções da Universidade">
      <div class="grid grid-cols-3 gap-1">
        <button type="button" data-es-tab="trilha" class="es-nav-btn"><i data-lucide="route" class="w-5 h-5 mb-0.5"></i><span>Trilha</span></button>
        <button type="button" data-es-tab="revisar" class="es-nav-btn"><i data-lucide="layers" class="w-5 h-5 mb-0.5"></i><span>Revisar</span></button>
        <button type="button" data-es-tab="materiais" class="es-nav-btn"><i data-lucide="library" class="w-5 h-5 mb-0.5"></i><span>Biblioteca</span></button>
      </div>
    </nav>
'''
rep('    </header>\n', ES_NAV.lstrip('\n') + LANG_NAV + '    </header>\n')
AREAS = '''
    <nav id="areas" aria-label="Áreas do QUANTUM">
      <button type="button" id="ir-quantum"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h14q3 0 3 3v9q0 3-3 3H9l-6 3V7q0-3 2-3ZM8 9h9M8 14h6"/></svg><span>Conversa</span></button>
      <div id="mode-switch" role="group" aria-label="Áreas de estudo">
        <button type="button" data-mode="estudos"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg><span>Universidade</span></button>
        <button type="button" data-mode="idiomas"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 2c-5 5-5 15 0 20 5-5 5-15 0-20M2 12h20"/></svg><span>Idiomas</span></button>
      </div>
    </nav>
'''
rep('\n    <div id="toast"', AREAS + '\n    <div id="toast"')
# Ícone do currículo (lucide "graduation-cap", licença ISC)
rep('const ICONS = {', 'const ICONS = {"notebook-pen": "<path d=\\"M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4\\" /> <path d=\\"M2 6h4\\" /> <path d=\\"M2 10h4\\" /> <path d=\\"M2 14h4\\" /> <path d=\\"M2 18h4\\" /> <path d=\\"M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z\\" />", "library": "<path d=\\"m16 6 4 14\\" /> <path d=\\"M12 6v14\\" /> <path d=\\"M8 8v12\\" /> <path d=\\"M4 4v16\\" />", ')
rep('const ICONS = {', 'const ICONS = {"graduation-cap": "<path d=\\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\\" /> <path d=\\"M22 10v6\\" /> <path d=\\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\\" />", ')

# ---------------------------------------------------------------- treino de tons com vozes variadas (opção da área Idiomas)
rep("""        const v = pickVoice(lang);
        if (v) { utter.voice = v; utter.lang = v.lang; } else utter.lang = lang === 'zh' ? 'zh-CN' : 'en-US';""",
    """        const varied = lang === 'zh' && window.__esVozVariada;
        const zhVoices = varied ? (speechVoices.length ? speechVoices : (window.speechSynthesis.getVoices() || [])).filter(x => /^(zh|cmn)/i.test(x.lang || '')) : [];
        const v = varied && zhVoices.length ? zhVoices[Math.floor(Math.random() * zhVoices.length)] : pickVoice(lang);
        if (v) { utter.voice = v; utter.lang = v.lang; } else utter.lang = lang === 'zh' ? 'zh-CN' : 'en-US';
        if (varied) utter.pitch = 0.85 + Math.random() * 0.3;""")
rep("""      const r = (rate || 1) * (state.voiceRate || 1);
      if (state.audioEngine === 'online')""",
    """      const r = (rate || 1) * (state.voiceRate || 1);
      if (lang === 'zh' && window.__esVozVariada && state.audioEngine !== 'native' && navigator.onLine && Math.random() < 0.4) return playOnlineTTS(text, lang, r, () => playNativeTTS(text, lang, r, null));
      if (state.audioEngine === 'online')""")

rep('window.__trilingua = { checkAnswer, toneOptions, setTone, pyParse, nextSched, state };',
    'window.__trilingua = { checkAnswer, toneOptions, setTone, pyParse, nextSched, state, renderMain, hydrateIcons, '
    'VOCAB, LESSONS, lessonById, speakText, stopAllAudio, addXP, showToast, '
    'computeSimilarity, SpeechRecognitionAPI, getActiveLesson, rateCard, getSrs, isDue, saveState, newToday, levelOf, NEW_PER_DAY };')

# ---------------------------------------------------------------- Trilha de idiomas (app/trilha.js): aba nova e padrão da área Idiomas
rep('''      <div class="grid grid-cols-5 gap-1">
        <button type="button" data-tab="vocab" class="nav-btn">''',
    '''      <div class="grid gap-1 up-grid6">
        <button type="button" data-tab="trilha" class="nav-btn"><i data-lucide="route" class="w-5 h-5 mb-0.5"></i><span>Trilha</span></button>
        <button type="button" data-tab="vocab" class="nav-btn">''')
# Ouvir, Falar e Escrever passam para dentro da Trilha: as abas saem da navegação (o código do motor fica, sem uso)
rep('''        <button type="button" data-tab="listen" class="nav-btn"><i data-lucide="headphones" class="w-5 h-5 mb-0.5"></i><span>Ouvir</span></button>
        <button type="button" data-tab="speak" class="nav-btn"><i data-lucide="mic" class="w-5 h-5 mb-0.5"></i><span>Falar</span></button>
        <button type="button" data-tab="write" class="nav-btn"><i data-lucide="pen-tool" class="w-5 h-5 mb-0.5"></i><span>Escrever</span></button>
''', '')
rep('<div class="grid gap-1 up-grid6">', '<div class="grid grid-cols-3 gap-1">')
rep("      activeTab: 'vocab',", "      activeTab: 'trilha',")
rep("        if (state.activeTab === 'vocab') renderVocabView(main);",
    "        const libras = !!(window.__libras && window.__libras.ativo());\n"
    "        const lr = document.getElementById('lesson-row'); if (lr) lr.style.display = state.activeTab === 'vocab' && !libras ? '' : 'none';\n"
    "        if (libras) window.__libras.render(main);\n"
    "        else if (state.activeTab === 'trilha') { if (window.__trilha) window.__trilha.render(main); else main.innerHTML = ''; }\n"
    "        else if (state.activeTab === 'vocab' && window.__revisar) window.__revisar.render(main);\n"
    "        else if (state.activeTab === 'lessons' && window.__recom) window.__recom.render(main);\n"
    "        else if (state.activeTab === 'vocab') renderVocabView(main);")
rep('const ICONS = {', 'const ICONS = {"route": "<circle cx=\\"6\\" cy=\\"19\\" r=\\"3\\" /> <path d=\\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\\" /> <circle cx=\\"18\\" cy=\\"5\\" r=\\"3\\" />", ')

# ---------------------------------------------------------------- estilos e scripts
css = (root / 'fonte' / 'estudos.css').read_text(encoding='utf-8') + (root / 'fonte' / 'universidade.css').read_text(encoding='utf-8') + (root / 'fonte' / 'trilha.css').read_text(encoding='utf-8')
rep('  </style>\n</head>', css + '  </style>\n</head>')
_ini, _fim = s.index('<style>') + 7, s.index('  </style>\n</head>')
# O cinza dos textos pequenos ficava em 4,45:1 sobre fundo tingido; o mínimo de leitura é 4,5:1 (WCAG AA).
_claro = re.sub(r'(?<![-\w])color:\s*#64748b', 'color: #566479', s[_ini:_fim])
_css, _escuro = noturno.aplicar(_claro)
s = s[:_ini] + _css + _escuro + (root / 'fonte' / 'visual.css').read_text(encoding='utf-8') + s[_fim:]

unidades = sorted(p for p in (root / 'dados' / 'unidades').glob('*.js') if re.fullmatch(r'M\d\d\.U\d\d\.js', p.name))


# ---------------------------------------------------------------- IDs permanentes (Fase 1)
ID_VALIDO = re.compile(r'[a-z0-9][a-z0-9-]*')
# Impressão digital da tabela congelada dados/ids-legado.js (gerada de 90aa013). Se a tabela mudar, o build para:
# é ela que converte o progresso antigo, e alterá-la poderia ligar registros ao conteúdo errado.
IDS_LEGADO_SHA256 = 'ef12d016955f73a7b8f97f2567a96f0e12ed8daa964eabdda0b5f6d25fbf6eca'


def bloco_json(src, nome):
    """Devolve o JSON de '<nome>: [...]' de um arquivo de unidade (etapas e objetivos precisam ser JSON)."""
    i = src.find(nome + ': [')
    if i < 0:
        return []
    j = k = i + len(nome + ': ')
    d, dentro, esc = 0, False, False
    while k < len(src):
        c = src[k]
        if dentro:
            if esc: esc = False
            elif c == '\\': esc = True
            elif c == '"': dentro = False
        elif c == '"': dentro = True
        elif c in '[{': d += 1
        elif c in ']}':
            d -= 1
            if d == 0:
                k += 1
                break
        k += 1
    try:
        return json.loads(src[j:k])
    except json.JSONDecodeError as e:
        raise SystemExit(f'{nome}: o bloco precisa ser JSON (aspas duplas, sem comentários): {e}')


def conferir_ids():
    """IDs permanentes (Fase 1). Blocos, objetivos, perguntas, exercícios e termos precisam de 'id' explícito e válido;
    nada repetido; nenhum ID já publicado pode sumir (para aposentar um conteúdo, marque "obsoleto": true e mantenha o
    item no arquivo, assim o ID não é reutilizado e o histórico continua ligado a ele); a tabela congelada não muda."""
    erros, atuais, completos = [], {}, {}

    def novo_id(cod, grupo, campo, n, iid, vistos, completo):
        if not isinstance(iid, str) or not ID_VALIDO.fullmatch(iid):
            erros.append(f'{cod}:{grupo} {campo}[{n}] sem id válido')
            return
        if iid in vistos:
            erros.append(f'{cod}:{grupo} {campo}: id repetido {iid}')
        vistos.add(iid)
        if completo in completos:
            erros.append(f'colisão de identificador completo: {completo}')
        completos[completo] = True
        atuais.setdefault(cod, {}).setdefault(grupo, {}).setdefault(campo, []).append(iid)

    for p in unidades:
        cod = p.stem
        src = p.read_text(encoding='utf-8')
        blocos, objetivos, termos = set(), set(), set()
        for n, o in enumerate(bloco_json(src, 'objetivos')):
            novo_id(cod, '_unidade', 'objetivos', n, o.get('id'), objetivos, f'o:{cod}:{o.get("id")}')
        for n, e in enumerate(bloco_json(src, 'etapas')):
            eid = e.get('id')
            novo_id(cod, '_unidade', 'blocos', n, eid, blocos, f'b:{cod}:{eid}')
            if not isinstance(eid, str) or not ID_VALIDO.fullmatch(eid):
                continue
            for campo, pref in (('perguntas', 'q'), ('praticas', 'x'), ('glossario', 'g')):
                vistos = set()
                for k, item in enumerate(e.get(campo) or []):
                    iid = item.get('id')
                    completo = f'g:{cod}:{iid}' if campo == 'glossario' else f'{pref}:{cod}:{eid}:{iid}'
                    novo_id(cod, eid, campo, k, iid, termos if campo == 'glossario' else vistos, completo)
    reg_path = root / 'dados' / 'ids-publicados.json'
    reg = json.loads(reg_path.read_text(encoding='utf-8')) if reg_path.exists() else {}
    for cod, grupos in reg.items():
        for grupo, campos in grupos.items():
            for campo, ids in campos.items():
                faltam = sorted(set(ids) - set(atuais.get(cod, {}).get(grupo, {}).get(campo, [])))
                if faltam:
                    erros.append(f'{cod}:{grupo} {campo}: IDs publicados removidos {faltam} (o progresso salvo depende deles; use "obsoleto": true)')
    texto_legado = (root / 'dados' / 'ids-legado.js').read_text(encoding='utf-8')
    legado = json.loads(re.search(r'window\.UP_IDS_LEGADO = (\{.*\});', texto_legado, re.S).group(1))
    digital = hashlib.sha256(json.dumps(legado, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode('utf-8')).hexdigest()
    if digital != IDS_LEGADO_SHA256:
        erros.append('dados/ids-legado.js foi alterado: a tabela congelada não pode mudar')
    for velho, novo in legado['mapa'].items():
        if novo not in completos:
            erros.append(f'tabela de IDs antigos aponta para ID inexistente: {velho} → {novo}')
    if erros:
        raise SystemExit('IDs inválidos:\n  ' + '\n  '.join(erros))
    # Registro cumulativo: IDs novos entram; os antigos ficam para sempre.
    for cod, grupos in atuais.items():
        for grupo, campos in grupos.items():
            for campo, ids in campos.items():
                antigos = reg.setdefault(cod, {}).setdefault(grupo, {}).setdefault(campo, [])
                antigos.extend(i for i in ids if i not in antigos)
    reg_path.write_text(json.dumps(reg, ensure_ascii=False, indent=1, sort_keys=True) + '\n', encoding='utf-8', newline='\n')


conferir_ids()


# ---------------------------------------------------------------- Etapa 03: Biblioteca e percursos (dados validados)
def json_de(texto, inicio, fim, nome):
    i, j = texto.find(inicio), texto.rfind(fim)
    if i < 0 or j < 0:
        raise SystemExit(f'{nome}: marcadores {inicio!r}/{fim!r} não encontrados')
    try:
        return json.loads(texto[i + len(inicio):j].strip().rstrip(';'))
    except json.JSONDecodeError as e:
        raise SystemExit(f'{nome}: o bloco precisa ser JSON (aspas duplas, sem comentários): {e}')


def conferir_etapa03():
    """Recusa o build se a Biblioteca ou um percurso tiver dado inválido. O app também valida e deixa de fora o que
    estiver errado, mas aqui o erro aparece antes de publicar."""
    cur = json.loads((root / 'dados' / 'curriculo.js').read_text(encoding='utf-8').split('window.UP_CURRICULO =', 1)[1].strip().rstrip(';'))
    codigos = {m['codigo'] for m in cur['modulos']} | {u['codigo'] for m in cur['modulos'] for u in m['unidades']}
    cmp_txt = (root / 'dados' / 'complementos.js').read_text(encoding='utf-8')
    catalogo = json.loads(cmp_txt[cmp_txt.index('{'):cmp_txt.rindex('}') + 1])['materiais']
    ids = {m['id'] for m in catalogo}
    erros = []
    btxt = (root / 'dados' / 'materiais-decisoes.js').read_text(encoding='utf-8')
    try:
        bib = json.loads(btxt.split('window.UP_BIBLIOTECA =', 1)[1].strip().rstrip(';'))
    except (IndexError, json.JSONDecodeError) as e:
        raise SystemExit(f'dados/materiais-decisoes.js precisa ser JSON depois de "window.UP_BIBLIOTECA =": {e}')
    papeis = {'principal', 'secundario', 'aprofundamento', 'alternativa', 'opcional', 'consulta', 'complementar'}
    for i in sorted(ids - set(bib['itens'])):
        erros.append(f'biblioteca: {i} sem decisão')
    for i, d in bib['itens'].items():
        if i not in ids:
            erros.append(f'biblioteca: decisão para ID inexistente {i}')
        if d.get('cat') not in ('A', 'B', 'C', 'D', 'E'):
            erros.append(f'biblioteca: {i} categoria inválida')
        if d.get('estado', 'ativo') not in ('ativo', 'arquivado'):
            erros.append(f'biblioteca: {i} estado inválido')
        if d.get('estado', 'ativo') == 'ativo' and not d.get('destinos'):
            erros.append(f'biblioteca: {i} ativo sem destino')
        for cod, papel in d.get('destinos', []):
            if cod not in codigos:
                erros.append(f'biblioteca: {i} destino {cod} não existe no currículo')
            if papel not in papeis:
                erros.append(f'biblioteca: {i} papel inválido {papel}')
    if bib.get('unidadeInicial', 'M01.U01') not in codigos:
        erros.append(f"biblioteca: unidade inicial {bib.get('unidadeInicial')} não existe")
    grupos = {}
    for i, d in bib['itens'].items():
        rec = d.get('reconferencia')
        if rec is not None and (not isinstance(rec, dict) or rec.get('estado') not in ('pendente', 'feita') or not rec.get('motivo')):
            erros.append(f'biblioteca: {i} reconferência inválida')
        if d.get('leituraUnica'):
            grupos.setdefault(d['leituraUnica'], []).append(i)
    for m in catalogo:
        if m.get('tipo') == 'Vídeo' and m.get('id') in bib['itens'] and not isinstance(bib['itens'][m['id']].get('reconferencia'), dict):
            erros.append(f"biblioteca: vídeo {m['id']} sem estado de reconferência")
    for k, l in grupos.items():
        if len(l) < 2:
            erros.append(f'biblioteca: leituraUnica {k} com um item só')
    obrig = ('id', 'titulo', 'objetivo', 'instrucao', 'recurso', 'ferramenta', 'evidencia')
    tipos = {'registro', 'classificar', 'fontes', 'laboratorio', 'avaliacao'}
    vistos = set()
    for arq in sorted((root / 'dados' / 'percursos').glob('*.js')):
        p = json_de(arq.read_text(encoding='utf-8'), '/* PERCURSO-INICIO */', '/* PERCURSO-FIM */', arq.name)
        cod = p.get('codigo')
        if arq.stem != cod:
            erros.append(f'{arq.name}: o nome do arquivo precisa ser o código ({cod})')
        if cod not in codigos:
            erros.append(f'{arq.name}: unidade {cod} não existe no currículo')
        if cod in vistos:
            erros.append(f'{arq.name}: percurso repetido')
        vistos.add(cod)
        objs = {o.get('id') for o in p.get('objetivos', [])}
        if not objs or None in objs:
            erros.append(f'{cod}: objetivos sem id')
        if not p.get('passos'):
            erros.append(f'{cod}: percurso principal vazio')
        eids = set()
        for sec, camada in (('passos', 'principal'), ('aprofundamento', 'aprofundamento'), ('recuperacao', 'recuperacao')):
            for s in p.get(sec, []):
                for k in obrig:
                    if not str(s.get(k, '')).strip():
                        erros.append(f'{cod}: {s.get("id", "?")} sem {k}')
                if not ID_VALIDO.fullmatch(str(s.get('id', ''))):
                    erros.append(f'{cod}: id de etapa inválido {s.get("id")}')
                if s.get('id') in eids:
                    erros.append(f'{cod}: etapa repetida {s.get("id")}')
                eids.add(s.get('id'))
                if s.get('camada') != camada or s.get('tipo') not in tipos:
                    erros.append(f'{cod}: {s.get("id")} camada ou tipo inválido')
                if not (isinstance(s.get('duracao'), (int, float)) and s['duracao'] > 0):
                    erros.append(f'{cod}: {s.get("id")} sem duração em minutos')
                for o in s.get('objetivos', []):
                    if o not in objs:
                        erros.append(f'{cod}: {s.get("id")} objetivo inexistente {o}')
                for m in s.get('materiais', []):
                    if m.get('ref') and m['ref'] not in ids:
                        erros.append(f'{cod}: material com ref inexistente {m["ref"]}')
                    if not m.get('pendente') and not all(str((m.get('roteiro') or {}).get(k, '')).strip() for k in ('antes', 'durante', 'depois')):
                        erros.append(f'{cod}: material {m.get("ref") or m.get("titulo")} sem roteiro antes/durante/depois')
    if erros:
        raise SystemExit('Biblioteca ou percurso inválido:\n  ' + '\n  '.join(erros))


conferir_etapa03()
percursos = sorted((root / 'dados' / 'percursos').glob('*.js'))
antes = (script('app/nucleo.js') + script('app/migracoes.js') + script('dados/ids-legado.js') + script('app/backup.js') + script('dados/curriculo.js') + script('dados/documentos.js') + script('dados/situacao.js') + script('dados/complementos.js') + script('dados/caderno.js') + script('dados/unidades/_registro.js')
         + ''.join(script(f'dados/unidades/{p.name}') for p in unidades)
         + script('dados/materiais-decisoes.js') + ''.join(script(f'dados/percursos/{p.name}') for p in percursos))
rep('  <script>\n', antes + '  <script>\n')
rep('  </script>\n</body>',
    '  </script>\n' + script('vendor/hanzi-writer.min.js') + script('dados/pronuncia.js') + script('dados/recomendacoes.js') + script('app/pronuncia.js') + script('app/escrita.js') + script('app/trilha.js') + script('app/revisar.js') + script('app/recomendacoes.js') + script('app/libras.js') + script('app/materiais.js') + script('app/percurso.js') + script('app/conta.js') + script('app/universidade.js')
    + "  <script>window.__trilingua && window.__trilingua.hydrateIcons(document.getElementById('es-nav'));</script>\n</body>")

# 22/12/2026: atualização sozinha. O sw.js serve a página e os scripts da mesma versão; quando uma versão nova fica pronta,
# a página se recarrega só se a pessoa ainda não tocou nem digitou, para não perder uma conversa. Senão, vale na próxima abertura.
rep("      window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });\n", '''      let tocada = false;
      ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, () => { tocada = true; }, { capture: true, passive: true }));
      const havia = !!navigator.serviceWorker.controller; // na primeira visita não há versão anterior para trocar
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (havia && !tocada) location.reload(); });
      window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
        // No Android o app fica dias aberto em segundo plano: ao voltar para ele, procura versão nova.
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      }).catch(() => {}); });
''')

rep('</body>', script('app/consulta-aulas.js') + script('app/consulta.js') + '</body>')
(root / 'index.html').write_text(s, encoding='utf-8', newline='\n')

# Lista de arquivos para o service worker guardar (uso sem internet)
assets = ['./app/consulta-aulas.js', './app/consulta.js', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './app/nucleo.js', './app/migracoes.js', './dados/ids-legado.js', './app/backup.js',
          './dados/curriculo.js', './dados/documentos.js', './dados/situacao.js', './dados/complementos.js', './dados/caderno.js', './dados/unidades/_registro.js', './dados/pronuncia.js', './dados/recomendacoes.js', './app/pronuncia.js', './app/trilha.js', './app/escrita.js', './vendor/hanzi-writer.min.js', './vendor/tracos.json', './app/revisar.js', './app/recomendacoes.js', './app/libras.js', './app/universidade.js',
          './dados/materiais-decisoes.js', './app/materiais.js', './app/percurso.js', './app/conta.js'] \
         + [f'./dados/unidades/{p.name}' for p in unidades] + [f'./dados/percursos/{p.name}' for p in percursos]
sw = (root / 'sw.js').read_text(encoding='utf-8')
# Cada arquivo leva o começo do seu SHA-256, que o sw.js confere ao instalar; o nome do cache resume a lista inteira. Assim,
# qualquer mudança cria uma versão nova, guardada por completo antes de a antiga sair.
lista = json.dumps({a: hashlib.sha256((root / a).read_bytes()).hexdigest()[:16] for a in assets})
versao = hashlib.sha256(lista.encode('utf-8')).hexdigest()[:10]
sw = re.sub(r"const ASSETS = [\[{].*?[\]}];", lambda _: 'const ASSETS = ' + lista + ';', sw, count=1, flags=re.S)
sw = re.sub(r"const CACHE = '[^']*';", f"const CACHE = 'universidade-{versao}';", sw, count=1)
(root / 'sw.js').write_text(sw, encoding='utf-8', newline='\n')
print('ok index.html', len(s), 'bytes ·', len(unidades), 'unidades')
