// Percurso interativo de M01.U01 — PILOTO (Etapa 03, 19/12/2026).
// Base: Currículo v1.3 ("M01.U01 • Roteiro de estudo"), Metodologias v1.3 (três caminhos, curadoria multimídia,
// avaliação na conversa) e Guia v1.3 ("Percurso de uma unidade"). Parecer da Biblioteca aprovado em 19/12/2026.
// É estrutura para testes: os textos marcados "provisório" serão trocados pelo conteúdo final depois da curadoria.
// Nenhuma referência foi inventada: materiais ainda não verificados ficam como "pendente" e não podem ser concluídos.
// Formato e regras: dados/percursos/LEIA-ME.md. O bloco entre PERCURSO-INICIO e PERCURSO-FIM precisa ser JSON.
(window.UP_PERCURSOS = window.UP_PERCURSOS || []).push(
/* PERCURSO-INICIO */
{
  "codigo": "M01.U01",
  "versao": 1,
  "estado": "piloto",
  "atualizado": "2026-12-19",
  "fonte": "Currículo v1.3 (roteiro de M01.U01), Metodologias v1.3 e Guia v1.3",
  "aviso": "Piloto para testes. Os textos marcados como provisórios serão substituídos depois da curadoria. Nada aqui é avaliação definitiva.",
  "pergunta": "O que podemos concluir a partir do que percebemos?",
  "metaDominio": "D3",
  "objetivos": [
    { "id": "o1", "texto": "Distinguir estímulo, percepção e inferência.", "meta": "D3" },
    { "id": "o2", "texto": "Explicar como a atenção e a experiência prévia afetam o relato.", "meta": "D3" },
    { "id": "o3", "texto": "Planejar uma verificação com um instrumento, reconhecendo seus limites.", "meta": "D3" }
  ],
  "passos": [
    {
      "id": "u01-diagnostico", "camada": "principal", "tipo": "registro", "icone": "?",
      "titulo": "Diagnóstico: o lápis que parece torto",
      "objetivo": "Mostrar o que você já pensa sobre percepção antes da aula (diagnóstico, sem nota).",
      "objetivos": ["o1", "o3"], "duracao": 5,
      "instrucao": "Um lápis parcialmente mergulhado num copo com água parece torto. Responda sem consultar nada: o que você vê, uma explicação possível e como testaria essa explicação.",
      "recurso": "Copo transparente com água e um lápis, ou a imaginação da cena.",
      "ferramenta": "Papel ou os campos abaixo. Não precisa de internet nem de IA.",
      "evidencia": "Três respostas curtas guardadas como originais. Domínio continua NA: o diagnóstico não é avaliação.",
      "campos": [
        { "id": "vejo", "rotulo": "O que eu vejo" },
        { "id": "explicacao", "rotulo": "Uma explicação possível" },
        { "id": "teste", "rotulo": "Como eu testaria" }
      ]
    },
    {
      "id": "u01-aula", "camada": "principal", "tipo": "registro", "icone": "📖",
      "titulo": "Aula: do estímulo à inferência",
      "objetivo": "Diferenciar estímulo, percepção, atenção, experiência prévia e inferência.",
      "objetivos": ["o1", "o2"], "duracao": 10,
      "instrucao": "Leia um ponto por vez. Depois feche a aula e explique com suas palavras, com um exemplo seu.",
      "recurso": "Texto provisório abaixo (será substituído pelo texto final depois da curadoria).",
      "ferramenta": "Leitura ativa (PELA): antes, durante e depois.",
      "evidencia": "Explicação com suas palavras, guardada como original.",
      "provisorio": true,
      "pontos": [
        "Estímulo é o que chega aos sentidos: luz, som, pressão, temperatura. No copo, é a luz que vem do lápis até os seus olhos.",
        "Percepção é a organização desses sinais pelo cérebro. Ela é rápida e útil, mas pode errar, como nas ilusões.",
        "Atenção seleciona uma parte dos sinais. O que não recebe atenção pode passar sem ser percebido.",
        "Experiência prévia e expectativas influenciam o que percebemos e como contamos o que vimos.",
        "Inferência é o que concluímos a partir do que percebemos, por exemplo \"o lápis entortou\". Uma inferência pode ser testada.",
        "Observar é registrar o que aparece, em condições descritas. Interpretar é propor o que isso significa. Separar os dois evita confundir aparência com causa."
      ],
      "campos": [
        { "id": "explique", "rotulo": "Explique com suas palavras a diferença entre percepção e inferência, com um exemplo seu" }
      ]
    },
    {
      "id": "u01-relato-causa", "camada": "principal", "tipo": "classificar", "icone": "✎",
      "titulo": "Exercício: relato ou causa?",
      "objetivo": "Separar o relato do que aparece da causa ou interpretação proposta.",
      "objetivos": ["o1"], "duracao": 10,
      "instrucao": "Para cada frase, escolha se ela descreve o que aparece (relato) ou propõe uma causa ou interpretação. Pense antes de tocar.",
      "recurso": "Seis frases sobre o lápis na água (provisório).",
      "ferramenta": "Os botões abaixo. A primeira escolha fica guardada.",
      "evidencia": "Primeira escolha em cada frase e a correção. Errou alguma? A recuperação aparece na trilha.",
      "provisorio": true,
      "opcoes": [["relato", "Relato do que aparece"], ["interpretacao", "Causa ou interpretação"]],
      "itens": [
        { "id": "f1", "texto": "Com o copo cheio, o lápis parece dobrado na linha da água.", "certo": "relato", "exp": "Descreve a aparência e a condição (copo cheio), sem dizer por quê." },
        { "id": "f2", "texto": "O lápis entortou ao entrar na água.", "certo": "interpretacao", "exp": "Afirma uma causa (o lápis mudou de forma). Pode ser testada tirando o lápis da água." },
        { "id": "f3", "texto": "Olhando de cima, a dobra parece menor.", "certo": "relato", "exp": "Registra o que aparece em outra condição (ângulo de visão)." },
        { "id": "f4", "texto": "A água deforma objetos de madeira.", "certo": "interpretacao", "exp": "Generaliza uma causa para todos os objetos de madeira." },
        { "id": "f5", "texto": "Na foto tirada do mesmo lugar, a dobra também aparece.", "certo": "relato", "exp": "Registra o que outro instrumento (a câmera) mostra." },
        { "id": "f6", "texto": "A dobra aparece porque a luz muda de direção entre a água e o ar.", "certo": "interpretacao", "exp": "Propõe uma explicação (hipótese causal), mesmo que seja a aceita pela física." }
      ]
    },
    {
      "id": "u01-fontes", "camada": "principal", "tipo": "fontes", "icone": "📚",
      "titulo": "Materiais selecionados",
      "objetivo": "Estudar um texto e uma demonstração acessíveis e registrar o que a fonte acrescentou.",
      "objetivos": ["o1", "o2"], "duracao": 25,
      "instrucao": "Antes de consultar, preveja o efeito de mudar o ângulo de visão. Depois estude os materiais na ordem, compare a previsão com o observado e registre o que a fonte acrescentou.",
      "recurso": "Materiais essenciais aprovados na Biblioteca e, quando chegarem verificados, os materiais da pesquisa do Gemini.",
      "ferramenta": "Roteiro antes/durante/depois de cada material. A demonstração tem alternativa em papel.",
      "evidencia": "Previsão guardada antes da consulta, registro do que a fonte acrescentou e status de cada material.",
      "campos": [
        { "id": "previsao", "rotulo": "Antes: o que acontece com a dobra se eu mudar o ângulo de visão?" },
        { "id": "acrescentou", "rotulo": "Depois: o que a fonte acrescentou ao que eu pensava?" }
      ],
      "materiais": [
        { "ref": "pc-ilusoes", "funcao": "Texto do núcleo: percepção como construção ativa e tipos de ilusão.", "minutos": "30–40", "extensao": "Auditoria: metadados e primeira frase do resumo (V1). Leia o texto inteiro.",
          "roteiro": { "antes": "Anote o que você chama de ilusão e um exemplo seu.", "durante": "Marque onde o texto separa ilusões ópticas, sensoriais e cognitivas.", "depois": "Sem olhar, explique por que uma ilusão não é um defeito dos olhos." } },
        { "ref": "pc-v-sensacao", "funcao": "Vídeo curto: do estímulo físico à percepção.", "minutos": "6", "extensao": "Não reconferido nesta auditoria (V1 herdado de 11/12).",
          "roteiro": { "antes": "Escreva a diferença que você imagina entre sensação e percepção.", "durante": "Anote as etapas na ordem em que aparecem.", "depois": "Aplique as etapas ao lápis na água." } },
        { "ref": "pc-muller-lyer", "funcao": "Demonstração: medir o próprio erro numa ilusão.", "minutos": "15", "extensao": "Auditoria: instruções e texto explicativo (V2).",
          "roteiro": { "antes": "Preveja se saber como a ilusão funciona vai fazer o erro sumir.", "durante": "Faça 5 tentativas e anote o erro de cada uma.", "depois": "Repita sabendo da ilusão. Compare os erros: saber apagou a ilusão?" } },
        { "pendente": true, "funcao": "Texto introdutório sobre atenção (lacuna da Biblioteca).", "tipos": ["Artigo", "Livro", "Vídeo", "Áudio"] },
        { "pendente": true, "funcao": "Material sobre a influência do conhecimento prévio na percepção, em nível introdutório (lacuna da Biblioteca).", "tipos": ["Artigo", "Vídeo", "Áudio", "Filme", "Série", "Música"] },
        { "pendente": true, "funcao": "Inferência perceptiva em nível introdutório (lacuna da Biblioteca).", "tipos": ["Artigo", "Livro", "Vídeo"] }
      ]
    },
    {
      "id": "u01-laboratorio", "camada": "principal", "tipo": "laboratorio", "icone": "🔬",
      "titulo": "Laboratório: lápis com e sem água",
      "objetivo": "Planejar e fazer uma verificação simples, registrando condições, previsão, observação, hipótese, teste e limites do instrumento.",
      "objetivos": ["o3", "o1"], "duracao": 25,
      "instrucao": "Coloque o lápis no copo vazio e depois com água, sem mudar a posição do lápis nem a sua. Se puder, fotografe do mesmo lugar nas duas situações. Registre cada parte antes de passar à próxima.",
      "recurso": "Copo transparente, água, lápis. Demonstração equivalente: colher ou canudo num copo.",
      "ferramenta": "Seus olhos e, se quiser, a câmera do celular. A foto fica no seu aparelho; o app guarda só o que você escrever.",
      "evidencia": "Registro completo do experimento, guardado como original, e a revisão depois de conferir.",
      "origem": "criar",
      "semIA": "Funciona sem IA e sem internet: basta copo, água, lápis e papel. Se preferir, faça tudo no caderno e copie depois.",
      "campos": [
        { "id": "condicoes", "rotulo": "Condições (copo, água, posição, luz, de onde olhei)" },
        { "id": "previsao", "rotulo": "Previsão: o que vai acontecer com e sem água" },
        { "id": "observacao", "rotulo": "Observação: o que apareceu em cada situação" },
        { "id": "hipotese", "rotulo": "Hipótese: o que explica a diferença" },
        { "id": "teste", "rotulo": "Teste: como conferir a hipótese (por exemplo, tirar o lápis, olhar de cima, mudar o ângulo)" },
        { "id": "limites", "rotulo": "Limites do instrumento: o que o olho e a câmera não mostram; a foto também depende do ponto de vista" }
      ],
      "modelo": "Para conferir depois de registrar: sem água, o lápis aparece reto. Com água, a parte mergulhada parece deslocada na linha da água. Ao tirar o lápis, ele continua reto: a aparência mudou, o lápis não. Hipótese aceita pela física: a luz muda de direção ao passar da água para o ar (refração). A câmera também registra a dobra, porque recebe a mesma luz; ela confirma a aparência, não a causa."
    },
    {
      "id": "u01-sintese", "camada": "principal", "tipo": "registro", "icone": "✍",
      "titulo": "Síntese, dúvida e debate",
      "objetivo": "Explicar sem consulta o que mudou e o que ainda está em aberto.",
      "objetivos": ["o1", "o2", "o3"], "duracao": 15,
      "instrucao": "Sem consultar, escreva a sua síntese. Registre uma dúvida. O debate com o Q é opcional: se usar, registre como ajuda.",
      "recurso": "Suas respostas anteriores (só depois de escrever a síntese).",
      "ferramenta": "Campos abaixo. Debate opcional com o botão Q; sem IA, escreva você mesmo uma objeção à sua síntese.",
      "evidencia": "Síntese autoral e dúvida guardadas como originais; ajudas registradas à parte.",
      "debate": true,
      "campos": [
        { "id": "sintese", "rotulo": "Síntese: o que mudou no que eu pensava e o que ainda está em aberto" },
        { "id": "duvida", "rotulo": "Minha dúvida" },
        { "id": "objecao", "rotulo": "Opcional: uma objeção à minha própria síntese (alternativa sem IA ao debate)" }
      ]
    },
    {
      "id": "u01-avaliacao", "camada": "principal", "tipo": "avaliacao", "icone": "✓",
      "titulo": "Pronto, estudei: resumo e devolutiva",
      "objetivo": "Levar à conversa de avaliação um resumo fiel do que foi feito e registrar a devolutiva antes de seguir.",
      "objetivos": ["o1", "o2", "o3"], "duracao": 5,
      "instrucao": "Copie o resumo, volte ao ChatGPT e escreva \"Pronto, estudei\". Depois registre aqui a devolutiva recebida.",
      "recurso": "Resumo gerado a partir dos seus registros, sem chaves, senhas ou configurações.",
      "ferramenta": "Botão \"Copiar resumo para avaliação\".",
      "evidencia": "Devolutiva registrada com data. Domínio só muda com tarefa inédita e evidência (abaixo, em Acompanhamento)."
    }
  ],
  "aprofundamento": [
    {
      "id": "u01-ap-relatos", "camada": "aprofundamento", "tipo": "registro", "icone": "🎬",
      "titulo": "Comparar dois relatos de uma cena",
      "objetivo": "Ver como atenção e experiência prévia mudam relatos da mesma cena.",
      "objetivos": ["o2"], "duracao": 20,
      "instrucao": "Compare dois relatos da mesma cena e anote onde divergem e uma hipótese para cada divergência. Uma cena pode motivar uma hipótese, mas não a prova.",
      "recurso": "Opcional: o filme Rashomon (pc-f-rashomon; acesso no Brasil e legendas não confirmados). Alternativa em texto: duas notícias sobre o mesmo fato.",
      "ferramenta": "Tabela simples: trecho, relato 1, relato 2, hipótese.",
      "evidencia": "Lista de divergências com hipóteses, guardada como original.",
      "campos": [{ "id": "divergencias", "rotulo": "Divergências entre os relatos e uma hipótese para cada uma" }]
    },
    {
      "id": "u01-ap-idiomas", "camada": "aprofundamento", "tipo": "registro", "icone": "文",
      "titulo": "Percepção, perception, 知觉 (zhījué)",
      "objetivo": "Relacionar o conceito nas três línguas.",
      "objetivos": ["o1"], "duracao": 10,
      "instrucao": "Escreva uma frase curta com percepção, uma com perception e copie 知觉 (zhījué). Se quiser, pratique na área Idiomas.",
      "recurso": "Área Idiomas (vocabulário da unidade).",
      "ferramenta": "Campo abaixo e a área Idiomas.",
      "evidencia": "Frases guardadas como originais.",
      "campos": [{ "id": "frases", "rotulo": "Minhas frases" }]
    },
    {
      "id": "u01-ap-abath", "camada": "aprofundamento", "tipo": "registro", "icone": "📘",
      "titulo": "Leitura avançada: crença e percepção",
      "objetivo": "Ligar percepção e crença (ponte para M01.U02).",
      "objetivos": ["o2"], "duracao": 30,
      "instrucao": "Leia o resumo e uma seção do verbete. Anote uma ideia que liga o que percebemos ao que passamos a acreditar.",
      "recurso": "pc-abath, Crença e Percepção (Compêndio em Linha; nível alto para o início).",
      "ferramenta": "Biblioteca.",
      "evidencia": "Uma ideia anotada, com a seção lida.",
      "campos": [{ "id": "ideia", "rotulo": "A ideia e a seção lida" }]
    }
  ],
  "recuperacao": [
    {
      "id": "u01-rec-relato", "camada": "recuperacao", "tipo": "registro", "icone": "↺",
      "titulo": "Recuperação: aparência e causa em duas frases",
      "objetivo": "Corrigir a confusão entre aparência e causa.",
      "objetivos": ["o1"], "duracao": 5,
      "aparecequando": "erros:u01-relato-causa",
      "instrucao": "Reescreva o seu relato do diagnóstico em duas frases: a primeira diz o que aparece e em que condições; a segunda propõe uma causa, marcada como hipótese. Depois volte ao percurso principal.",
      "recurso": "Sua resposta original do diagnóstico.",
      "ferramenta": "Campo abaixo.",
      "evidencia": "Relato reescrito, guardado como original desta etapa.",
      "campos": [{ "id": "duas-frases", "rotulo": "Minhas duas frases" }]
    }
  ]
}
/* PERCURSO-FIM */
);
