# QUANTUM

O app abre no **QUANTUM**, o assistente (`app/consulta.js`). Dentro dele ficam as duas áreas de estudo da
Universidade Pessoal (antigo TriLingua):

- **Universidade**: Currículo Progressivo (12 módulos, 114 unidades, 13 percursos disciplinares),
  registro de domínio por objetivo (NA, D0–D5) com data e evidência, revisões após 1, 7, 30 e 90 dias,
  prática de recuperação, prática orientada, aulas com mapas conceituais, glossário e biblioteca.
- **Idiomas**: inglês e mandarim. A **Trilha** é a tela única e organiza lições curtas por unidade (Mxx.Uyy), liberadas em
  sequência, com exercícios variados (tradução, escuta, pares, montar frases, digitar, tons e caracteres),
  meta diária de XP e treino de pontos fracos (progresso em `up_trilha_v1`). XP e sequência de dias ficam só aqui e não indicam domínio acadêmico.
- **Navegação** (desde 22/12/2026): só a Trilha, sem abas, na Universidade e nos Idiomas; o resto se abre de dentro dela. Ouvir, falar (microfone) e escrever (inclui ditado)
  ficam dentro das lições da Trilha. **Revisar palavras** traz cartões de memorização mistos (som, fala e escrita) na mesma
  agenda de repetição espaçada (`app/revisar.js`). **Aulas, textos e filmes** traz recomendações de aulas, textos, livros, filmes e
  séries (`dados/recomendacoes.js`, sugestões V0; marcas em `up_recomendacoes_v1`) e as notas de gramática.
- **Pronúncia**: em cada unidade da Trilha, "Como pronunciar" mostra palavras e frases com sílaba forte, AFI e dicas
  de articulação (inglês, `dados/pronuncia.js`) ou sílaba por sílaba com tons e mudanças do 3º tom (mandarim, gerado
  do pinyin em `app/pronuncia.js`). Aparece também depois de cada resposta. É aproximação: confirme no áudio.
- **Como escrever os caracteres** (mandarim): botão “✍️ Como escrever” em cada unidade da Trilha e atalho em Aulas. À mão:
  traços básicos, regras da ordem dos traços com animação, cada caractere da unidade animado (radical em cor) e treino
  com o dedo corrigido traço a traço. Pelo teclado: pinyin no Android, iPhone, Windows e Mac. Novas palavras em mandarim
  pedem `python3 fonte/gerar_tracos.py <hanzi-writer-data/package>`.
- **Libras**: terceiro idioma no seletor (Inglês | Mandarim | Libras). O app não descreve nem inventa sinais: cada
  palavra abre o sinal em vídeo no Spread the Sign, o estudante registra a descrição pelos parâmetros da Libras e
  pratica com autoavaliação (`app/libras.js`, dados em `up_libras_v1`).

Segue os documentos de referência, versão 1.1 de 11/12/2026 (com o Protocolo de Estudo e Leitura Ativa, PELA):
01 — Currículo Progressivo · 02 — Modelos e Metodologias (MAPII) · 03 — Guia de Funcionamento.

O progresso fica salvo no aparelho de quem usa (localStorage); nada é enviado para este repositório.
Ao abrir esta versão pela primeira vez, o progresso do TriLingua (`trilingua_state_v2`) e da área Estudos
de teste (`trilingua_teste_estudos_v2`) é copiado para as chaves novas (`up_idiomas_v2`, `up_universidade_v1`).
As chaves antigas não são apagadas.
Se um registro salvo estiver ilegível, o app não grava por cima: guarda uma cópia em `up_quarentena:...` e mostra um aviso
(ver `app/nucleo.js`).

## Nomenclatura

Só códigos do currículo: `Mxx.Uyy` (ex.: M01.U03). O conteúdo antes chamado Aula 001, Etapas 1 a 3, é M01.U01, M01.U02 e M01.U03
(decisão do estudante, 10/12/2026). O progresso salvo é renomeado automaticamente.

## Como adicionar uma unidade

1. Crie `dados/unidades/Mxx.Uyy.js` a partir de `dados/unidades/MODELO.js.txt` (regras em `dados/unidades/LEIA-ME.md`).
2. Rode `python3 fonte/build_app.py` (gera `index.html` e atualiza `sw.js`).
3. Atualize o caderno em `fonte/caderno/mxx.md` e rode `python3 fonte/build_caderno.py`.

## Estrutura

| Caminho | O que é |
|---|---|
| `index.html` | App publicado (gerado; não editar à mão) |
| `fonte/build_app.py` | Gera o app |
| `fonte/idiomas-base.html` | Motor de idiomas do TriLingua, sem alterações |
| `app/nucleo.js` | Gravação protegida dos dados do estudante (quarentena de registro ilegível, aviso de falha de gravação) |
| `app/migracoes.js`, `dados/ids-legado.js`, `dados/ids-publicados.json` | IDs permanentes: migração do progresso antigo e registro de IDs publicados (o build recusa ID removido) |
| `app/universidade.js` | Área Universidade |
| `app/percurso.js`, `dados/percursos/` | Trilha da Universidade: percurso por unidade, Laboratório, acompanhamento e resumo para avaliação (Etapa 03; ver `docs/etapa03-trilha.md`) |
| `app/materiais.js`, `dados/materiais-decisoes.js` | Biblioteca organizada pelas decisões aprovadas por ID (Próximas, Arquivo reversível) |
| `app/trilha.js`, `fonte/trilha.css` | Trilha de lições de idiomas |
| `fonte/visual.css` | Visual do App: cores claras e escuras, cabeçalho e barra das áreas (entra por último) |
| `fonte/noturno.py` | Gera no build as cores do modo escuro a partir do CSS |
| `app/pronuncia.js`, `dados/pronuncia.js` | Guia de pronúncia |
| `app/libras.js` | Libras |
| `app/escrita.js`, `vendor/` | Como escrever os caracteres (ordem dos traços, treino com o dedo, teclado pinyin); ver `vendor/LEIA-ME.md` |
| `app/revisar.js` | Cartões mistos de revisão |
| `app/recomendacoes.js`, `dados/recomendacoes.js` | Aba Aulas (recomendações) |
| `dados/curriculo.js` | Estrutura do Documento 01 |
| `dados/complementos.js` | Materiais da Biblioteca (só fontes grátis e não em inglês; auditoria em `docs/auditoria-2026-12-11.md`), leitura extensiva e radicais |
| `dados/situacao.js` | Ponto de retomada |
| `dados/unidades/` | Uma unidade por arquivo (M01.U01–U03 já têm conteúdo) |
| `caderno/` | Caderno virtual |
| `teste/` | Versão de teste antiga (TriLingua + Estudos), mantida sem alterações |
| `testes/` | Testes automatizados, só com dados fictícios (`npm test`; ver `testes/LEIA-ME.md`) |
| `docs/linha-de-base-90aa013.md` | Linha de base da Fase 1 |
| `CHANGELOG.md` | Histórico de mudanças |
| `app/backup.js` | Backup integral e restauração segura (validação, prévia, substituir × mesclar, cópia prévia, reversão) |
| `docs/diretrizes.md` | **Diretrizes permanentes** (simplicidade na experiência, proteção dos dados) — ler antes de qualquer mudança |
| `docs/formato-backup.md` | Formato `up-backup/1` e regras da restauração |
| `docs/recuperacao.md` | Como reverter o código e como recuperar dados (são coisas diferentes) |
