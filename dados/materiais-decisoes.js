// Universidade Pessoal — organização aprovada da Biblioteca (Etapa 03, 19/12/2026).
// Fonte: "Biblioteca • Parecer para aprovação | Ensino v1.3", aprovado pelo Flavio em 19/12/2026 (a coluna à direita da
// seta prevalece sobre a auditoria de 19/12), e correções da seção 6 da auditoria (docs/etapa03-biblioteca.md).
//
// Esta camada NÃO altera dados/complementos.js: IDs, vínculos antigos ("etapas"), status e anotações continuam
// onde estavam. Aqui ficam só a decisão por ID e o novo destino no Currículo v1.3. Para desfazer, basta remover este
// arquivo do build (a Biblioteca volta a ser montada como antes).
//
// Campos de cada item (todos opcionais, exceto "cat"):
//   cat        A essencial · B complementar · C realocar · D revisar · E arquivar (F excluir: nenhum)
//   destinos   [[código, papel], ...] — o primeiro é o preferencial. Papel: principal, secundario, aprofundamento,
//              alternativa, opcional, consulta, complementar. Um item pode servir a várias unidades sem ser duplicado.
//   estado     "ativo" (padrão) · "arquivado" (sai da lista, fica no Arquivo com busca própria, reversível)
//   pendencias o que ainda precisa ser resolvido antes de considerar o item pronto (nada é inventado para cobrir lacunas)
//   correcoes  campos corrigidos na exibição (o original fica em complementos.js e aparece em "Detalhes")
//   nota, aviso, alternativaManual, enunciado, solucao, notaCaderno, verificacao, trecho
//   reconferencia (todo Vídeo) { estado: "pendente" | "feita", motivo, data? } — situação da reconferência do vídeo
//   leituraUnica  nome do grupo de itens equivalentes (ex.: traduções): todos ficam, basta ler um
window.UP_BIBLIOTECA = {
  "versao": 1,
  "aprovado": "2026-12-19",
  "fonte": "Parecer da Biblioteca v1.3 (aprovado em 19/12/2026) e seção 6 da auditoria de 19/12/2026",
  "unidadeInicial": "M01.U01",
  "_unidadeAtiva": "A unidade ativa (em estudo) começa em M01.U01 e avança com a trilha oficial; as demais ficam em Próximas.",
  "categorias": {
    "A": "Essencial",
    "B": "Complementar",
    "C": "Realocado",
    "D": "Em revisão",
    "E": "Arquivo"
  },
  "itens": {
    "m-ime-metodo": { "cat": "C", "destinos": [["M01.U05", "principal"], ["M01.U01", "secundario"]], "verificacao": "V2" },
    "m-usp-teeteto": { "cat": "D", "destinos": [["M01.U02", "aprofundamento"], ["M01.U07", "aprofundamento"]], "verificacao": "V1",
      "correcoes": { "autor": "Luciano Ferreira de Souza (tese de doutorado, FFLCH-USP)", "ano": "2016 (publicada em 2017)" },
      "pendencias": ["Indicar o trecho exato do diálogo (201c–210d).", "Confirmar o link do PDF na página da tese."] },
    "m-gettier-pt": { "cat": "A", "leituraUnica": "gettier-1963", "destinos": [["M01.U02", "principal"]], "verificacao": "V1",
      "nota": "Leia uma só tradução do artigo de Gettier. Esta (tradução de André Nascimento Pontes) é a preferida." },
    "m-pucrio-gettier": { "cat": "D", "destinos": [["M01.U02", "aprofundamento"]], "verificacao": "V2",
      "correcoes": { "autor": "Rogério Soares da Costa (dissertação, PUC-Rio; orient. Danilo Marcondes)", "ano": "2011" },
      "pendencias": ["Revisar a função: redundante com outros itens sobre Gettier."] },
    "m-unesp-falsif": { "cat": "C", "destinos": [["M01.U06", "principal"]], "verificacao": "V2",
      "correcoes": { "autor": "Ricardo P. Tassinari e Jézio H. B. Gutierre (Unesp/Redefor)", "ano": "2011" },
      "nota": "Capítulo avulso usado em M01.U06. O volume m-unesp-ebook fica só para consulta, sem repetir a tarefa." },
    "m-unesp-ebook": { "cat": "D", "destinos": [["M01.U03", "consulta"], ["M01.U06", "consulta"], ["M01.U02", "consulta"], ["M01.U04", "consulta"]], "verificacao": "V1",
      "correcoes": { "ano": "[2013] (a confirmar: o nome do arquivo indica 2014)" },
      "nota": "Livro para consulta: cap. 29 → M01.U03; caps. 30 e 31 → M01.U06; Parte II → M01.U02 e M01.U04. O cap. 30 trata do mesmo tema do capítulo avulso m-unesp-falsif: não repita a tarefa.",
      "pendencias": ["Apontar os capítulos e páginas exatos.", "Confirmar a data ([2013] ou 2014)."] },
    "pc-ilusoes": { "cat": "A", "destinos": [["M01.U01", "principal"]], "verificacao": "V1" },
    "pc-sober-conhecimento": { "cat": "A", "destinos": [["M01.U02", "principal"]], "verificacao": "V2",
      "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-validade-verdade": { "cat": "A", "destinos": [["M01.U03", "principal"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-swartz-condicoes": { "cat": "A", "destinos": [["M01.U03", "principal"]], "verificacao": "V2", "correcoes": { "idioma": "PT (misto Brasil e Portugal)" } },
    "pc-ruas-condicoes": { "cat": "B", "destinos": [["M01.U03", "alternativa"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)" },
      "nota": "Versão curta: alternativa ao texto de Swartz." },
    "pc-ufmg-logica": { "cat": "B", "destinos": [["M01.U03", "consulta"], ["M02.U08", "consulta"]], "verificacao": "V2" },
    "pc-sober-hume": { "cat": "A", "destinos": [["M01.U03", "principal"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-law-inducao": { "cat": "C", "destinos": [["M01.U06", "principal"], ["M01.U03", "secundario"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-abath": { "cat": "B", "destinos": [["M01.U01", "aprofundamento"], ["M01.U02", "aprofundamento"]], "verificacao": "V1" },
    "pc-andrade": { "cat": "C", "destinos": [["M01.U04", "principal"], ["M01.U08", "principal"]], "verificacao": "V1",
      "nota": "O resumo trata de viés e de poluentes epistêmicos; não cita Müller-Lyer nem Sistemas 1 e 2. O vínculo com percepção (M01.U01) não se confirmou." },
    "pc-rodrigues-conhecimento": { "cat": "B", "destinos": [["M01.U02", "aprofundamento"]], "verificacao": "V1", "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-etcheverry": { "cat": "B", "destinos": [["M01.U02", "opcional"]], "verificacao": "V1" },
    "pc-silveira-naturalismo": { "cat": "C", "destinos": [["M09", "principal"]], "verificacao": "V2",
      "nota": "Leitura seletiva. Também pode servir a um percurso de Filosofia." },
    "pc-semmelweis": { "cat": "C", "destinos": [["M01.U05", "principal"], ["M01.U08", "secundario"]], "verificacao": "V1" },
    "pc-chibeni": { "cat": "B", "destinos": [["M01.U03", "aprofundamento"], ["M01.U06", "secundario"]], "verificacao": "V1" },
    "pc-castro-causalidade": { "cat": "C", "destinos": [["M01.U04", "principal"]], "verificacao": "V1", "correcoes": { "idioma": "PT (Portugal)" } },
    "pc-comciencia-galileu": { "cat": "B", "destinos": [["M01.U01", "complementar"], ["M01.U03", "complementar"], ["M01.U07", "complementar"]], "verificacao": "V2" },
    "pc-ensaio-erros": { "cat": "C", "destinos": [["M01.U08", "principal"], ["M01.U05", "secundario"]], "verificacao": "V1" },
    "pc-physis-risco": { "cat": "C", "destinos": [["M01.U04", "opcional"], ["M10", "opcional"], ["M12", "opcional"]], "verificacao": "V1" },
    "pc-v-sensacao": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U01", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-platao": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U02", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo e a atribuição à aula original antes de uso obrigatório."] },
    "pc-v-gettier": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U02", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-univesp-logica": { "cat": "B", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "complementar"], ["M02.U08", "complementar"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-univesp-tabela": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-univesp-intro": { "cat": "E", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "complementar"], ["M02.U08", "complementar"]], "verificacao": "V1",
      "nota": "Arquivamento aprovado, mas só depois de comparar com os outros dois vídeos da UNIVESP. Até lá continua disponível.",
      "pendencias": ["Confirmar a sobreposição com os outros dois vídeos da UNIVESP antes de arquivar."] },
    "pc-v-cortiz": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-ruffino-ep2": { "cat": "A", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "principal"]], "verificacao": "V1",
      "pendencias": ["Reconferir o vídeo antes de uso obrigatório (V1 herdado de 11/12)."] },
    "pc-v-ruffino-ep6": { "cat": "B", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U03", "complementar"], ["M01.U08", "complementar"]], "verificacao": "V1" },
    "pc-v-carnielli": { "cat": "C", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U04", "principal"], ["M02.U07", "alternativa"]], "verificacao": "V1" },
    "pc-v-popper": { "cat": "C", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U06", "principal"]], "verificacao": "V1" },
    "pc-v-naruhodo": { "cat": "C", "reconferencia": { "estado": "pendente", "motivo": "Não reconferido em 19/12/2026: o YouTube bloqueia o acesso automático. Verificação herdada de 11/12/2026 (V1)." }, "destinos": [["M01.U04", "principal"]], "verificacao": "V1" },
    "pc-f-rashomon": { "cat": "B", "destinos": [["M01.U01", "opcional"], ["M01.U04", "opcional"]], "verificacao": "V1",
      "correcoes": { "porque": "Opcional · 87 min. Quatro testemunhas contam o mesmo crime de formas incompatíveis. Pergunta: as divergências vêm dos sentidos ou de distorções motivadas? E a falta de acordo prova que não houve um fato? Ficção: motiva hipóteses sobre percepção e testemunho, não serve de prova." },
      "aviso": "Acesso no Brasil e legendas em português não confirmados. Confira antes de planejar; se não abrir, use a alternativa em texto.",
      "alternativaManual": "Alternativa sem o filme: compare dois relatos escritos da mesma cena (por exemplo, duas notícias sobre o mesmo fato) e anote onde divergem e por quê.",
      "pendencias": ["Confirmar acesso no Brasil e legendas em português."] },
    "pc-wason": { "cat": "A", "destinos": [["M01.U03", "principal"], ["M01.U04", "secundario"]], "verificacao": "V2",
      "enunciado": "Escreva A, B, 4 e 7 em quatro cartões. Regra: se um cartão tem vogal de um lado, tem número par do outro. Quais dois cartões você precisa virar para testar a regra? Decida e escreva sua resposta antes de ver a solução.",
      "solucao": "A (se houver ímpar atrás, a regra falha: modus ponens) e 7 (se houver vogal atrás, a regra falha: modus tollens). Virar o 4 é o erro clássico: qualquer coisa atrás dele é compatível com a regra. O artigo usa a versão A, B, 3, 4.",
      "correcoes": { "porque": "Essencial · 15 min. Atividade de previsão: decida antes de conferir. A solução fica oculta até você registrar a primeira resposta." } },
    "pc-gettier-teixeira": { "cat": "B", "leituraUnica": "gettier-1963", "destinos": [["M01.U02", "alternativa"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)" },
      "nota": "Segunda tradução do mesmo artigo (Célia Teixeira, português de Portugal). Serve como alternativa de acesso ou para comparar traduções. Leia só uma: a preferida é m-gettier-pt." },
    "pc-nunes-hume": { "cat": "B", "destinos": [["M01.U03", "aprofundamento"], ["M01.U07", "aprofundamento"]], "verificacao": "V2", "correcoes": { "idioma": "PT (Portugal)",
      "porque": "Opcional · cerca de 45 min (tempo indicado pela página). Guia em português para as Seções IV e V da Investigação sobre o entendimento humano. Ler junto com o texto de Sober." } },
    "pc-kriterion-hume": { "cat": "E", "estado": "arquivado", "destinos": [], "verificacao": "V1",
      "notaCaderno": "Resenha de João Paulo Monteiro por Anice Lima de Araújo: Hume trata da inferência causal; a expressão \"problema da indução\" veio depois. Guardada como nota de auditoria do caderno, fora da lista de estudo." },
    "pc-peirce": { "cat": "B", "destinos": [["M01.U03", "aprofundamento"]], "verificacao": "V1" },
    "pc-muller-lyer": { "cat": "A", "destinos": [["M01.U01", "principal"]], "verificacao": "V2",
      "nota": "A página de Michael Bach menciona Amir e Firestone (2025).",
      "alternativaManual": "Sem internet ou se a página não funcionar no celular: desenhe duas linhas iguais (10 cm), uma com pontas de seta para fora e outra para dentro. Estime qual é maior, depois meça com a régua e anote a diferença.",
      "pendencias": ["Conferir a interação da página em tela de celular."] },
    "pc-tabela-verdade": { "cat": "A", "destinos": [["M01.U03", "principal"]], "verificacao": "V1" },
    "pc-seeing-theory": { "cat": "C", "destinos": [["M01.U04", "principal"], ["M02.U07", "alternativa"]], "verificacao": "V1",
      "correcoes": { "idioma": "EN, 中文, ES (sem português)" },
      "nota": "A versão em mandarim pode servir à integração de idiomas." }
  }
};
