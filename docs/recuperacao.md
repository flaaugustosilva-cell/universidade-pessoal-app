# Recuperação: código e dados

**Reverter o código não restaura dados.** O código vem do repositório; os dados do estudante ficam só no aparelho
(`localStorage`) e nos backups que ele baixar. São duas operações diferentes.

## 1. Reverter o código

`git revert <commit do PR>` numa branch nova, PR e merge. O Pages publica a versão anterior em alguns minutos.
Nada no aparelho é apagado por isso.

O que acontece com os dados depois de reverter o PR de IDs permanentes (testado):

- a versão anterior lê o registro normalmente, mas não reconhece os IDs novos (`q:M01.U01:b1:p01`, `g:M01.U01:ceticismo`).
  O progresso desses cartões **continua guardado**, mas aparece como "não visto";
- o que for estudado na versão anterior é gravado com os IDs antigos;
- ao voltar para a versão nova, esses IDs antigos são convertidos de novo. Se o mesmo cartão tiver progresso nos dois,
  o do ID novo é mantido e o outro vai para `srsConflitos` (lista por ID antigo, com data e origem). Reversões
  repetidas acumulam versões diferentes, sem duplicar as iguais.

## 2. Onde estão as cópias de segurança no aparelho

| Chave | Quando é criada | Conteúdo |
|---|---|---|
| `up_quarentena:<chave>:<data>` | Registro ilegível ao abrir o app | Texto exato do registro ilegível |
| `up_pre_migracao:up_universidade_v1:<data>` | Antes de cada migração de formato | Texto exato do registro antes da migração |
| `srsConflitos` (dentro de `up_universidade_v1`) | Conflito na conversão de IDs | Progresso que não pôde ocupar o ID novo |
| `migracoes` (dentro de `up_universidade_v1`) | Toda migração | Data, tipo, quantos convertidos e conflitos, nome da cópia prévia |
| `trilingua_state_v2`, `trilingua_teste_estudos_v2` | Versões antigas | Registros do TriLingua, nunca apagados |
| `up_pre_restauracao:<data>` | Antes de cada restauração de backup | Texto de cada registro que ia mudar (`anteriores`) |
| `up_conflitos_restauracao` | Mescla com divergências | Valor do aparelho e do backup para cada divergência |
| `up_restauracao_pendente` | Durante uma restauração (apagado no fim) | Diário: cópia usada e chaves gravadas/criadas |

Nenhuma dessas cópias é apagada pelo app.

## 3. Como recuperar um registro

**Pela tela (a partir do PR 3):** Universidade › Caderno › *Backup completo do app* (ou Idiomas › Aulas) ›
*Restaurar backup*. O app valida o arquivo, mostra a prévia e pede *Substituir* ou *Mesclar*. Antes de gravar, guarda o
estado atual em `up_pre_restauracao:<data>`. Formato e regras em `docs/formato-backup.md`.

**Pelo console**, para cópias que ainda não têm tela (quarentena, pré-migração, pré-restauração):

1. Quando o app mostra o aviso vermelho, use **Baixar cópia**: o arquivo é o texto exato do registro.
2. Para ver as cópias guardadas: abra o app no navegador do computador, abra o console (F12) e rode
   `Object.keys(localStorage).filter(k => k.startsWith('up_'))`.
3. Para salvar uma cópia em arquivo: `copy(localStorage.getItem('<nome da cópia>'))` e cole num arquivo de texto.
4. Para pôr uma cópia de volta (substitui o registro atual; salve o atual antes, do mesmo jeito):
   `localStorage.setItem('up_universidade_v1', localStorage.getItem('<nome da cópia>'))` e recarregue a página.
   Um registro no formato antigo é migrado de novo automaticamente, com nova cópia prévia.
5. Uma cópia `up_pre_restauracao:<data>` guarda, em `anteriores`, o texto de cada registro antes da restauração
   (`null` = não existia). Para desfazer uma restauração concluída, ponha cada um de volta como no passo 4.

## 4. Restauração interrompida

Se o app fechar no meio de uma restauração, ao reabrir ele confere o diário `up_restauracao_pendente`: se todas as
gravações tinham terminado, só limpa o diário; se não, desfaz pela cópia `up_pre_restauracao:<data>`, confere e avisa.
Se não conseguir desfazer, ou não conseguir apagar o diário, todas as áreas ficam bloqueadas para gravação, para nada
ser perdido. Nesse caso:

1. Baixe a cópia pelo aviso e faça um backup completo, se possível.
2. No console: `JSON.parse(localStorage.getItem('up_restauracao_pendente'))` mostra a cópia e as chaves envolvidas.
3. Ponha de volta os valores de `anteriores` da cópia (passo 5 da seção 3), remova as chaves listadas em `criadas` e, por
   fim, `localStorage.removeItem('up_restauracao_pendente')`. Recarregue.
