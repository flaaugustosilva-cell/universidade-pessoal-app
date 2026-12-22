# Histórico de mudanças

## Só a Trilha, bordas integradas e sem o botão Q (22/12/2026)

- **Universidade e Idiomas têm só a Trilha.** As abas Revisar, Biblioteca e Aulas saíram. Nada foi apagado: a Trilha avisa
  quando há algo para revisar, cada unidade abre as aulas e os materiais dela, e toda tela tem "← Trilha".
- Tocar de novo em Universidade ou Idiomas, na barra de baixo, volta à Trilha.
- **O botão Q flutuante saiu.** Para perguntar, use Conversa ou o botão "Perguntar sobre esta aula" (etapa ou unidade).
- **Bordas do Android**: o App não pinta mais de roxo a faixa de baixo do sistema; ela segue o modo claro ou escuro do
  aparelho. O Android aplica essa parte quando atualiza a instalação do App, o que pode levar um ou mais dias.

## Atualização do App sem misturar versões (22/12/2026)

- **Correção**: logo depois de uma publicação, o celular podia abrir a página antiga com a conversa nova, e o visual saía quebrado.
- Agora a página e os arquivos dela vêm sempre da mesma versão, guardada inteira e conferida no aparelho. Abre mais rápido.
- A versão nova é buscada ao abrir o app ou ao voltar para ele, e entra sozinha. Se você já tocou na tela, ela espera a
  próxima abertura, para não apagar a conversa.
- Seus estudos não mudam.

## Novo visual do App (22/12/2026)

- **Barra de baixo com as três áreas**: Conversa, Universidade e Idiomas, sempre no mesmo lugar (no computador, fica à esquerda).
  As seções de cada área (Trilha, Revisar, Biblioteca...) subiram para o cabeçalho.
- **Modo claro e escuro**: segue o aparelho até você escolher no botão do cabeçalho. A escolha fica só neste aparelho
  (`quantum_tema`) e não entra na cópia dos estudos.
- **Conversa mais limpa**: um campo só, com um botão que troca entre "Minhas aulas" e "IA online". Nova conversa, conversa
  livre e configuração ficam no menu. A tela inicial mostra a aula para continuar.
- **Quando as aulas não respondem**, aparece "Perguntar à IA online". O toque só abre a autorização; não envia nada.
- **Autorização mais clara**: separa "Vai sair do aparelho" de "Fica só com você". "Não perguntar de novo nesta conversa"
  continua valendo só para a conversa aberta.
- O QUANTUM aparece mesmo se nenhuma aula carregar.
- Aulas, progresso, cópias e o que é enviado para a IA não mudaram.

## QUANTUM na frente (22/12/2026)

- **O app abre no QUANTUM**, já pronto para conversar. **Universidade** e **Idiomas** são áreas dentro dele, nos botões de baixo.
- Dentro do estudo, a seta ao lado do símbolo (ou o Voltar do Android) leva de volta ao QUANTUM. O botão Q continua lá.
- A tela inicial e o botão Q das aulas guardam conversas separadas enquanto o app está aberto.
- Com a IA ligada, a tela inicial começa na conversa livre; sem ela, na consulta às aulas, que funciona sem internet.
- Atalho novo no ícone: **Estudar** (`./#estudar`), que abre direto na última área. `./#quantum` continua valendo.
- Aulas, progresso, cópias e a prévia antes de enviar não mudaram.

## Botão Q · conversa livre e atalho no ícone (22/12/2026)

- **IA online → Conversa livre**: pergunte sobre qualquer assunto, sem escolher aula. Vai só a pergunta (até 2.000 letras),
  a conversa em curso e a imagem, se houver. Trocar entre aula e conversa livre começa uma conversa nova.
- **Atalho no Android**: segure o ícone do app e toque em "Conversar com o QUANTUM" (endereço `./#quantum`).
- A prévia antes de enviar e a pausa durante "Revisar (sem consultar)" continuam iguais. A ponte não mudou.

## Botão Q · pergunte a todas as aulas (21/12/2026)

- No modo **Minhas aulas**, a tela fica só com a pergunta e **Enviar**. Resumo, "Me pergunte" e pistas continuam, atrás de
  **Revisar uma aula**.
- A resposta usa todo o conteúdo do app: unidades, caderno e currículo. Mostra o trecho principal, complementos e
  ligações com outras unidades, sempre com a origem. Os trechos são copiados; nada é gerado. Sem rede e sem gravar nada.
- Unidade nova em `dados/unidades/` entra sozinha na consulta.
- Se nenhuma aula explica o assunto, o Q diz isso; se ele está no currículo, mostra onde.
- Durante **Revisar (sem consultar)**, a consulta não mostra respostas de perguntas e exercícios.

## Trilha da Universidade e Biblioteca organizada (Etapa 03, 19/12/2026)

**Ajustes antes do merge (revisão de 19/12):** unidade ativa só M01.U01 (as demais em Próximas, acompanhando o progresso);
registros do piloto separados por versão (`percursoPiloto`), sem contar para o percurso oficial; "Etapa 1 de 7" e
estados Concluída/Disponível/Pendente; aviso sem cobrir o conteúdo; estado de reconferência dos 12 vídeos; as duas
traduções de Gettier com leitura única.

- Nova aba **Trilha**: botão **Continuar**, caminho principal de M01.U01 (piloto), aprofundamento opcional e
  recuperação que aparece quando você erra. Cada etapa mostra objetivo, tempo, instrução, recurso, ferramenta e evidência.
- Sua primeira resposta fica guardada; correções e ajudas ficam à parte, com data.
- **Laboratório** (lápis com e sem água), com alternativa manual sem IA e resposta-modelo só depois do registro.
- **Acompanhamento**: conclusão, domínio (NA, D0–D5), retenção (revisões ajustáveis) e transferência, separados.
- **Copiar resumo para avaliação** e registro da devolutiva antes de seguir para M01.U02.
- **Biblioteca** organizada pelo parecer aprovado: essenciais, complementares, em revisão, realocados, **Próximas**
  unidades e **Arquivo** reversível com busca própria. Nada foi apagado; status e anotações continuam.
- Wason: a solução só aparece depois da sua primeira resposta.

## Botão Q · tutor contextual (Q2.1, 19/12/2026)

- Novo botão **Explicar esta aula** no modo IA. A IA responde primeiro à dúvida, adapta ao nível escolhido, usa
  exemplo e contraexemplo e termina com uma pergunta para você pensar.
- Durante **Revisar (sem consultar)** a IA fica pausada: responda primeiro, para a resposta valer como evidência
  independente. A consulta às aulas continua.
- A prévia diz quando mensagens antigas da conversa não vão ser enviadas, e mostra os títulos das aulas anteriores
  que vão junto (conteúdo do curso, nunca o seu progresso).
- Depois de ativar, o ⚙ mostra só "IA ativa neste aparelho". Endereço e impressão ficam em "Detalhes técnicos".

## Botão Q · IA online: diagnóstico real (Q1.2, 19/12/2026)

- "Testar a ponte" agora confere também a ligação com a Groq (lista os modelos da conta, sem gerar texto e sem mandar
  pergunta) e diz a causa de uma falha: chave recusada, acesso negado, modelo indisponível, sem conexão...
- Quando tudo está certo, a instrução de colar a impressão some ("Este aparelho já está autorizado") e o painel de
  configuração se recolhe sozinho.
- A mensagem de erro de uma pergunta diz a causa vinda da ponte. Nada pessoal, nenhuma chave e nenhuma pergunta aparece.
- A resposta da IA mostra negrito, itálico, listas e títulos (antes aparecia **assim**). Continua sem HTML:
  nada do texto da IA vira código na página.

## Caderno · Plano do dia (estudo diário, 17/12/2026)

- No topo do Caderno: **Continuar meus estudos** (cerca de 3 h, o ciclo diário do Guia) ou **Tenho menos tempo
  hoje** (1 h: revisão 10, aula 20, aplicação 15, idiomas 10, síntese 5). Cada bloco tem um botão que leva ao lugar
  certo: a revisão de unidade devida (ou os cartões), a aula em estudo, Praticar, Atividades, Idiomas.
- Marque cada bloco como feito. A **síntese** (o que aprendi, dúvidas, próxima atividade) fica num diário no próprio
  aparelho e entra na cópia de segurança. No fim aparecem os avanços do dia (revisões e avaliações registradas hoje).
- O plano vale só para o dia: no dia seguinte recomeça do zero, sem atraso acumulado.
- **Lembrete de cópia:** se a última cópia tem 7 dias ou mais (ou nunca foi feita), aparece "Salvar cópia agora".
- Nada é enviado; nenhum registro existente muda (testes em `testes/navegador/plano-dia.test.js`).

## Botão Q · Contexto da aula aberta (Q2.0, 16/12/2026)

- Ao abrir o Q aparece, discreto, "Você está em: Aulas › M01.U03 · Lógica e argumentação › Bloco 1" (ou Caderno,
  Exercícios, Biblioteca). A aula aberta já vem escolhida no seletor do Q.
- Só leitura no próprio aparelho: nada é enviado, nada é gravado, nenhuma permissão nova. Respostas, anotações,
  domínio, revisões e XP não fazem parte do contexto. Testes novos em `testes/navegador/contexto.test.js`.

## Botão Q · Preparar a IA online (Q1.1, 16/12/2026)

- Em "IA online" → ⚙: **Copiar impressão** e **Testar a ponte**. O teste diz em português qual passo da
  configuração falta e não envia pergunta, aula nem dado de estudo.
- O aparelho passa a se identificar por uma chave criada no próprio navegador que **não pode ser copiada** (nem por
  outro site do mesmo endereço). O código antigo da IA, se existir, é apagado: quem já tinha configurado precisa
  configurar de novo e trocar a impressão na ponte.
- A conversa enviada fica menor (até 7 mil caracteres) para caber no limite gratuito do provedor.
- A IA continua desligada até a ponte ser configurada e ligada pelo estudante. Prévia antes de cada envio, Parar,
  resposta como texto puro, consulta offline e cópia dos estudos: tudo igual. Nenhum registro, chave `up_*` ou ID mudou.

## Interface mínima e conferência com os Documentos 01–03 v1.1 (16/12/2026)

- Documentos de referência passam para a versão 1.1 (11/12/2026), com o Protocolo de Estudo e Leitura Ativa (PELA).
  O currículo conferido com a 1.1 é idêntico (12 módulos, 114 unidades, 13 percursos); só mudaram a identificação
  e o ponto de retomada do M01, que agora diz M01.U01–U02 concluídas e M01.U03 em estudo.
- O botão Continuar do Caderno abre a unidade do ponto de retomada (`situacao.js`), sem código fixo na tela.
- Cada aula tem "Como estudar esta aula" (PELA em 4 passos), recolhido por padrão.
- Título "Universidade Pessoal" nas duas áreas; o selo de dias e XP repetido no topo de Idiomas saiu (continua na Trilha).
- Biblioteca: "Adicionar material seu" fica recolhido; a cópia dos estudos fica só no Caderno.
- Ícone novo do app (Q com órbita sobre um livro aberto, ilustração escolhida pelo estudante): `icon-192.png`, `icon-512.png`
  e `icon-maskable-512.png` (arte a 80% do quadro, dentro da área segura do Android).
- O app passa a se chamar **Quantum** (título, aba do navegador e nome na tela inicial); o ícone substitui o "UP" no topo.
  As áreas Universidade e Idiomas e o botão Q continuam. Endereço, chaves do aparelho, IDs e formato da cópia não mudam.
- Nenhum registro, chave do aparelho ou ID mudou. Testes novos: `testes/unidade/documentos.test.js` e mais conferências
  em `testes/navegador/interface.test.js`.

## Interface · Lição de idiomas em modo foco (15/12/2026)

- Durante uma lição da Trilha só a lição fica na tela: a barra de baixo, o seletor Inglês | Mandarim | Libras e o botão Q
  somem e voltam ao sair. Antes, tocar em outro idioma no meio da lição descartava a lição sem aviso.
- O botão Verificar fica fixo embaixo; depois de responder, a tela rola até o Continuar (antes ficava escondido quando
  "Como pronunciar" abria); cada questão nova começa do topo, com a barra de progresso à vista.
- "Começar" não cobre mais a faixa da unidade. Botões de idioma, "Como pronunciar" e o ✕ da lição com 44 px de toque.
- No computador, a janela do Q abre alinhada à coluna do app, e não na borda da tela.
- Nenhum registro, chave do aparelho ou ID mudou. Teste novo em `testes/navegador/interface.test.js`.

## Fase 1 · PR 3 — Backup integral e restauração segura (11/12/2026)

- Novo `app/backup.js`: um arquivo (`up-backup/1`) com Universidade, Idiomas (inglês e mandarim), Trilha, Libras,
  Recomendações, quarentenas, cópias pré-migração e pré-restauração, chaves antigas do TriLingua, conflitos e históricos.
  SHA-256 para detectar corrupção (não é criptografia). Formato em `docs/formato-backup.md`.
- Restauração: validação estrutural e de conteúdo antes de qualquer gravação; backups antigos (só Universidade ou só
  Idiomas) migrados antes de entrar; prévia por área; escolha entre substituir e mesclar (divergências guardadas em
  `up_conflitos_restauracao`, aparelho prevalece); cópia prévia conferida, diário e reversão automática em falha ou
  interrupção; cópias nunca sobrescritas; restaurar o mesmo arquivo de novo não duplica nada.
- Botões na Universidade (Caderno) e em Idiomas › Aulas. A restauração antiga da Universidade (que mesclava sem
  validar) e a de Idiomas (que trocava sem cópia) saíram.
- Migração Aula 001 → M01 passou para `app/migracoes.js` (mesmo comportamento), para valer também nos backups.
- Núcleo: `congelar()` (nada é gravado depois de restaurar, até recarregar), `aviso()` e bloqueio silencioso.
- Revisão de simplicidade (diretriz de 11/12, `docs/diretrizes.md`): textos simples ("Cópia dos seus estudos",
  "Salvar cópia", "Recuperar de uma cópia"); recuperar **junta** automaticamente (nada do aparelho é apagado);
  "Trocar", tabelas, migrações e motivos técnicos ficam em "Detalhes e opções avançadas"; erros explicados em uma frase;
  janela que sobe de baixo no celular e fica centralizada no computador, botões de 48 px.
- Revisão final (11/12): a remoção do diário de restauração era ignorada se falhasse, e a reabertura desfaria uma
  restauração já concluída. Agora a remoção é conferida; o diário guarda a impressão das gravações previstas e a
  reabertura distingue "terminou" (conclui, não desfaz) de "parou no meio" (desfaz e confere); diário ilegível é
  descartado (nenhum registro tinha mudado); se algo não puder ser resolvido, as áreas ficam bloqueadas para gravação
  com bloqueio que leitura nenhuma libera; a cópia prévia nunca é apagada depois de conferida. Mensagens só afirmam o
  que foi conferido. 9 testes novos (79 no total).

## Fase 1 · PR 2 — IDs permanentes e migração segura (11/12/2026)

- Perguntas (`p01`...), exercícios (`x01`...) e termos do glossário (slug do termo) de M01.U01–U03 ganharam `id` permanente.
- Cartões passam de `q:<unidade>:<bloco>:<posição>` e `g:<termo>` para `q:<unidade>:<bloco>:<id>` e `g:<unidade>:<id>`.
- `dados/ids-legado.js`: tabela congelada (gerada de 90aa013) que converte o progresso antigo. `app/migracoes.js`: migração pura e testada.
- Registro da Universidade ganha `esquema: 2`. Antes de migrar, cópia conferida em `up_pre_migracao:up_universidade_v1:<data>`;
  validação antes de substituir; conflito nunca sobrescreve (fica em `srsConflitos`); relatório em `migracoes`.
- `fonte/build_app.py` recusa ID faltando, repetido ou removido (`dados/ids-publicados.json`, cumulativo).
- Revisão do GPT (11/12): conflitos sucessivos guardados em lista (data, origem, valor existente), sem duplicar; validação
  confere conflitos e histórico anteriores. Build também exige ID de blocos e objetivos, recusa colisão de identificador
  completo, protege a tabela congelada por impressão digital e aceita `"obsoleto": true` para aposentar sem reutilizar ID.
  O app não cria cartão sem ID (sem alternativa posicional). CI confere `dados/ids-publicados.json`.
  Procedimento de recuperação em `docs/recuperacao.md`.

## Fase 1 · PR 1 — Linha de base e proteção imediata dos dados (11/12/2026)

- Linha de base registrada em `docs/linha-de-base-90aa013.md`.
- Novo `app/nucleo.js`, usado por Universidade, Idiomas, Trilha, Libras e Recomendações:
  - registro ilegível não é mais sobrescrito: vai para `up_quarentena:<chave>:<data>` com cópia conferida; se a cópia falhar, a chave fica bloqueada e o original intacto;
  - falha de gravação mostra aviso na tela, com botão para baixar a cópia do registro.
- Testes automatizados (`node --test` + Playwright) e GitHub Actions. Ver `testes/LEIA-ME.md`.
- Revisão do GPT (11/12): leitura que falha também bloqueia a gravação daquela área; a cópia das chaves antigas do
  TriLingua passa pelo núcleo; mensagens de sucesso só aparecem quando a gravação funcionou.
- Formato dos registros não mudou: a versão anterior continua lendo os mesmos dados.
