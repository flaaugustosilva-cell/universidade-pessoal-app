# Diretrizes permanentes de desenvolvimento

Valem para todas as implementações da Universidade Pessoal. Em caso de dúvida, a regra de proteção dos dados prevalece.

## 1. Simplicidade na experiência do estudante (Flavio, 11/12/2026)

Preservar integralmente a robustez técnica, a segurança, a arquitetura e as funcionalidades. A experiência de uso
prioriza **simplicidade, facilidade de compreensão e facilidade de utilização**.

1. **Linguagem simples e acessível.** Frases curtas, palavras do dia a dia ("cópia", "recuperar", "juntar"),
   sem jargão técnico na tela principal (nada de "JSON", "esquema", "SHA-256", "chave", "migração").
2. **Processos curtos.** O caminho comum deve ter o menor número de passos possível: um botão para começar,
   uma confirmação clara para terminar.
3. **Automatizar o que for seguro.** Toda decisão técnica que pode ser tomada sem risco de perda é tomada pelo app
   (exemplo: recuperar uma cópia junta os dados por padrão, sem apagar nada).
4. **Mostrar só as decisões do estudante.** Pedir escolha apenas quando o resultado depende da vontade dele
   e não pode ser decidido com segurança pelo app.
5. **Detalhes técnicos em seção avançada.** Contagens, nomes internos, motivos técnicos de erro e opções avançadas
   ficam numa área expansível ("Detalhes"), fechada por padrão.
6. **Nenhuma proteção a menos.** Simplificar a tela nunca remove validação, cópia prévia, reversão, quarentena ou aviso.
   Mensagens de erro dizem, em linguagem simples, o que aconteceu e se algo foi alterado.
7. **Computador e celular.** Toda tela nova é verificada nos dois tamanhos (ex.: 390 px e 1280 px): botões com
   área de toque de pelo menos 44 px, texto legível sem zoom, nada cortado. Capturas acompanham o PR.

## 2. Princípios já em vigor (Docs v1.1 e deliberações de 11/12/2026)

- Não reconstruir o app; mudanças incrementais em PRs pequenos e reversíveis; nenhum merge sem autorização.
- Nenhuma alteração pode apagar ou comprometer registros existentes.
- XP nunca é domínio (D0–D5); domínio exige evidência.
- Repositório público: nunca publicar registros pessoais; testes só com dados fictícios.
- Não declarar testes que não foram executados; separar testes automatizados, manuais e limitações.
- SHA-256 não é criptografia.
- Só soluções gratuitas, sem servidor, salvo deliberação específica.

## Como aplicar num PR

Na descrição do PR, incluir: o que o estudante vê (capturas no celular e no computador), quais decisões foram
automatizadas, o que ficou em "Detalhes" e quais proteções continuam ativas.
