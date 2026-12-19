# Percursos da trilha da Universidade (Etapa 03)

Cada unidade com trilha interativa tem um arquivo `Mxx.Uyy.js` nesta pasta. A tela da Trilha lê os percursos
validados e monta tudo sozinha: **incluir a próxima unidade não exige mudar código**.

## Como incluir a próxima unidade (ex.: M01.U02)

1. Copie `MODELO.js.txt` para `M01.U02.js` (o nome do arquivo precisa ser o código).
2. Troque os textos pelo que saiu da curadoria. Materiais ainda não verificados ficam como `"pendente": true`.
3. Rode `python3 fonte/build_app.py`. O build **recusa** percurso com dado faltando ou inválido e diz o quê.
4. Rode `npm test` (o teste `testes/unidade/etapa03.test.js` confere todos os percursos).
5. Abra o app: a unidade aparece na Trilha como **disponível**. Ela só vira a **unidade ativa** (em estudo, a que a
   Biblioteca mostra em "Agora") quando o estudante chega a ela pelo percurso oficial da unidade anterior, depois da
   devolutiva.

## Piloto → conteúdo aprovado (registros separados)

- Com `"estado": "piloto"`, tudo o que o estudante registra (respostas, ajudas, conclusão, domínio, revisões,
  transferência, devolutivas) fica em `percursoPiloto["Mxx.Uyy@vN"]`, separado por versão. Nada disso entra no
  percurso oficial, na agenda de revisões do dia nem no registro antigo da unidade (`un`).
- Nova versão do piloto: aumente `versao`. A versão nova começa vazia; a anterior fica guardada e aparece em
  "Registros de piloto guardados", no Acompanhamento.
- Conteúdo aprovado: troque para `"estado": "aprovado"`. O percurso oficial (`percurso["Mxx.Uyy"]`) começa do zero;
  os registros do piloto continuam guardados, só para consulta. Nada é apagado nem copiado automaticamente.
- O piloto nunca avança a unidade ativa.

## Formato (o bloco entre `/* PERCURSO-INICIO */` e `/* PERCURSO-FIM */` é JSON)

| Campo | O que é |
|---|---|
| `codigo`, `versao`, `estado` | Código do currículo; versão (aumenta a cada revisão); `piloto` ou `aprovado` |
| `pergunta`, `metaDominio` | Pergunta central; meta definida antes da avaliação (D3 nas unidades introdutórias) |
| `objetivos` | `{ id, texto, meta }`. O domínio é registrado por objetivo (NA, D0–D5) |
| `passos` | Percurso principal, na ordem |
| `aprofundamento` | Opcional (outra disciplina, idioma, obra cultural) |
| `recuperacao` | Aparece quando o estudante erra (`"aparecequando": "erros:<etapa de classificar>"`) |

Toda etapa tem **obrigatoriamente**: `id`, `titulo`, `objetivo`, `duracao` (minutos), `instrucao`, `recurso`,
`ferramenta`, `evidencia`, `camada` (`principal`, `aprofundamento` ou `recuperacao`) e `tipo`:

- `registro`: campos de texto (`campos: [{ id, rotulo }]`). A primeira resposta fica guardada como original; correções
  e ajudas são registradas à parte, com data. Opcional: `pontos` (texto da aula), `provisorio`, `debate` (debate com o Q).
- `classificar`: `opcoes` e `itens` (`{ id, texto, certo, exp }`). A primeira escolha fica guardada.
- `fontes`: `materiais`. Use `ref` (ID do catálogo, sem duplicar a obra) ou os campos de um material novo: `tipo`
  (Artigo, Livro, Texto, Vídeo, Áudio, Filme, Série, Música, Demonstração), `titulo`, `autoria`, `link` (https),
  `paginas` ou `minutos`, `acesso`, `verificacao` (V0–V4), `extensao` (extensão consultada) e `roteiro`
  (`antes`, `durante`, `depois`). Lacuna ainda sem fonte verificada: `{ "pendente": true, "funcao": "..." }`.
  Material pendente **não pode** ser marcado como concluído. **Não invente referências para cobrir lacunas.**
- `laboratorio`: campos do experimento (condições, previsão, observação, hipótese, teste, limites), `semIA` (alternativa
  manual), `origem` (`reusar`, `adaptar`, `integrar` ou `criar`) e `modelo` (resposta-modelo, mostrada só depois que
  todas as partes forem guardadas).
- `avaliacao`: "Copiar resumo para avaliação" e registro da devolutiva antes de seguir.

IDs de etapas, campos e itens não mudam depois de usados: as respostas salvas no aparelho são ligadas a eles.
