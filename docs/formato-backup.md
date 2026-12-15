# Formato do backup integral (`up-backup/1`)

Fase 1 · PR 3 (11/12/2026). Código em `app/backup.js`; testes em `testes/unidade/backup.test.js` e
`testes/navegador/backup.test.js`.

O arquivo `universidade-pessoal-backup-AAAA-MM-DD.json` guarda **tudo o que o app salva neste aparelho**.
Ele contém registros pessoais (avaliações, anotações, explicações, conflitos) **em texto legível**.
Guarde-o em local privado e não o publique nem o envie para o repositório.

## Estrutura

```json
{
  "formato": "up-backup/1",
  "app": "universidade-pessoal",
  "criadoEm": "2026-12-11T20:00:00.000Z",
  "aviso": "Este arquivo contém registros pessoais...",
  "registros": {
    "up_universidade_v1": { "esquema": 2, "srs": {}, "un": {}, "contrib": {}, "migracoes": [] },
    "up_idiomas_v2": { "version": 2, "xp": 0, "srs": {}, "customWords": [] },
    "up_trilha_v1": {}, "up_libras_v1": {}, "up_recomendacoes_v1": {},
    "up_conflitos_restauracao": { "versao": 1, "itens": [] }
  },
  "copias": {
    "up_quarentena:<chave>:<data>": "texto exato",
    "up_pre_migracao:up_universidade_v1:<data>": "texto exato",
    "up_pre_restauracao:<data>": "texto exato",
    "trilingua_state_v2": "texto exato"
  },
  "ilegiveis": [],
  "bancos": {},
  "resumo": { "up_universidade_v1": { "cartões de revisão": 0 } },
  "integridade": { "algoritmo": "SHA-256", "sobre": "JSON canônico de {registros, copias}", "valor": "<64 hex>" }
}
```

| Campo | Conteúdo |
|---|---|
| `registros` | Um objeto por área, igual ao que está no aparelho. Inglês e mandarim estão juntos em `up_idiomas_v2`. |
| `copias` | Texto exato das cópias de segurança: quarentenas, cópias pré-migração, cópias pré-restauração e chaves antigas do TriLingua (`trilingua_state_v2`, `trilingua_state_v1`, `trilingua_teste_estudos_v2`). |
| `ilegiveis` | Registros principais que estavam ilegíveis no aparelho. Vão em `copias` com o próprio nome e, ao restaurar, voltam como quarentena, nunca como registro ativo. |
| `bancos` | Reservado para o IndexedDB da Fase 2 (tentativas, evidências). Nesta versão fica vazio; um backup com bancos é recusado até o app saber restaurá-los. |
| `resumo` | Contagens para leitura humana. Não é usado na restauração. |
| `integridade` | SHA-256 do JSON canônico (chaves em ordem) de `registros` e `copias`. |

Conflitos de IDs (`srsConflitos`) e históricos de migração (`migracoes`) ficam dentro de `up_universidade_v1`.
Chaves do navegador que não são do app não entram no backup.

**SHA-256 não é criptografia.** Ele só detecta arquivo corrompido ou alterado depois de salvo. Qualquer pessoa
que abrir o arquivo consegue ler o conteúdo. Editar o arquivo à mão faz a verificação falhar e a restauração ser recusada.

## Backups antigos aceitos

| Arquivo | Como é reconhecido | O que acontece |
|---|---|---|
| `universidade-backup-*.json` (antes do PR 3) | `app: "universidade-pessoal"` e `srs` | Vira `up_universidade_v1`. Passa por Aula 001 → M01.U01–U03 e IDs permanentes antes de entrar, com validação. |
| `idiomas-backup-*.json` / `trilingua-backup-*.json` | `srs` com `savedAt`, `xp`, `targetLang` ou `customWords` | Vira `up_idiomas_v2`. Formato v1 do TriLingua (cartões com `level`) é recusado com explicação. |
| `up-backup/2` ou mais novo | `formato` | Recusado: "feito por versão mais nova do app". |

## Restauração

1. **Análise** (nada é gravado): JSON válido, formato e versão, integridade, estrutura e conteúdo de cada área
   (por exemplo, `srs` é objeto, históricos são listas, esquema da Universidade não é mais novo que o app).
   Qualquer problema recusa o arquivo inteiro, com a lista dos motivos.
2. **Migração**: backups antigos são levados ao formato atual antes de qualquer comparação.
3. **Prévia**: em linguagem simples, o que a cópia tem e a garantia de que nada será apagado. Em "Detalhes": para cada área, as contagens no aparelho, no backup e como ficará depois; migrações que serão aplicadas;
   cópias novas e repetidas. Botão para baixar antes um backup do estado atual.
4. **Modo** (decisão automática, conforme `docs/diretrizes.md`): por padrão a recuperação **junta** (mescla), porque
   não apaga nada do aparelho. *Trocar* (substituir) fica em "Detalhes e opções avançadas".
   - *Substituir*: as áreas presentes no backup trocam as do aparelho. Áreas ausentes do backup não mudam.
   - *Mesclar*: junta os dois. Listas e históricos são unidos sem repetir; itens com `id` são casados pelo `id`.
     Onde há diferença, **fica o que está no aparelho** e a versão do backup vai para `up_conflitos_restauracao`
     (área, caminho, valor atual, valor do backup, data). Um cartão de revisão é tratado como um todo (não se
     misturam campos de dois históricos). Preferências de tela (aba aberta, filtro, idioma ativo, meta diária) ficam
     as do aparelho, sem gerar conflito.
   - Em ambos: cópias de segurança nunca são apagadas nem sobrescritas. Cópia do backup com nome já usado e conteúdo
     diferente entra com o sufixo `:restaurada:<data>`; com o mesmo conteúdo, não é repetida. Os conflitos de
     restaurações anteriores são sempre acumulados.
5. **Gravação segura**:
   1. cópia conferida do que vai mudar em `up_pre_restauracao:<data>` (sem espaço: nada é alterado). Depois de
      conferida, essa cópia **nunca é apagada** pela restauração;
   2. diário em `up_restauracao_pendente`, conferido, com a *impressão* (tamanho + FNV-1a) de cada gravação prevista.
      Nenhum registro é gravado antes de o diário estar conferido;
   3. cada gravação é conferida; se uma falhar, o app desfaz e confere que tudo voltou;
   4. o diário é apagado **e a remoção é conferida**. O sucesso só aparece depois disso ou, se o diário não sair,
      com os dados já conferidos (a reabertura conclui a limpeza, ver 6). Depois o app recarrega e as áreas abertas
      não gravam mais nada até recarregar.
6. **Reabertura com diário presente** (antes de qualquer área ler seus dados):
   - diário ilegível: nunca foi conferido, então nenhum registro mudou; é descartado;
   - todas as gravações previstas estão no aparelho (pela impressão): a restauração **terminou**; só o diário é apagado.
     Ela **não** é desfeita;
   - senão, parou no meio: o app desfaz pela cópia, confere e só então apaga o diário, com aviso;
   - se não conseguir desfazer, ou não conseguir apagar o diário: todas as áreas ficam **bloqueadas para gravação**
     nesta sessão (bloqueio que nenhuma leitura libera), com aviso simples e a cópia para baixar quando existir
     (ver `docs/recuperacao.md` §4).
   - Na sessão em que a falha acontece, se o resultado for incerto (não desfeito ou diário preso), o app também para
     de gravar até ser reaberto.

Restaurar o mesmo backup de novo não muda nada (nem duplica cópias ou conflitos).

## Limitações conhecidas

- A escolha é por arquivo inteiro (todas as áreas do backup), não por área.
- Os conflitos de mescla ficam guardados, mas ainda não há tela para revê-los e decidir (previsto para a Fase 2/3).
- Cópias `up_pre_restauracao:*` se acumulam; ainda não há botão para excluí-las (exclusão intencional virá com a tela de cópias).
- Lembretes de backup (D10) ainda não foram implementados.
- Sem `crypto.subtle` (por exemplo, abrindo o arquivo `index.html` direto do disco), o backup sai sem integridade e a
  restauração avisa que não conferiu.
