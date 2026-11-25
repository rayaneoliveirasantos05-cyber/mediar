<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-horizontal-branco.png">
    <img src="assets/logo-horizontal.png" alt="MEDIAR: Educação Permanente e Saúde Digital na Atenção Primária à Saúde" width="460">
  </picture>
</p>

<p align="center"><img src="assets/faixa.svg" alt="" width="100%" height="8"></p>

# MEDIAR

Portal de educação permanente e saúde digital na Atenção Primária à Saúde. Protótipo funcional, versão 2.

**Título formal:** Metodologias Educacionais Digitais Integradas à Aprendizagem Ativa e Reflexiva para a Educação Permanente e a Saúde Digital na Atenção Primária à Saúde.

> Uma porta entre a prática que conhecemos e o cuidado que podemos construir.

## Situação

- Protótipo para demonstração e piloto. A Sala de Vacina foi escrita a partir do Manual de Rede de Frio do PNI (Ministério da Saúde, 2025), com a página de cada informação, e **ainda aguarda a conferência técnica** da CAF ou da imunização.
- As salas Registro e Procedimentos estão em elaboração.
- Material educativo baseado em fontes oficiais. Não substitui protocolo municipal nem supervisão do enfermeiro.
- Enquanto o conteúdo não for validado, as páginas pedem aos buscadores que não as indexem (`noindex` e `robots.txt`).

## Como o conteúdo é atualizado

- **Avisos, dúvidas frequentes e Arquivo:** vêm de uma planilha Google (abas `avisos`, `faq`, `arquivo` e `config`). Só aparecem as linhas com `SIM` na coluna `publicar`.
- **Estações, cartões e jogo:** ficam em `conteudo.json`. No portal, rodapé > "Ligar modo edição" > "Abrir editor" > "Baixar conteudo.json", e depois enviar o arquivo para este repositório no lugar do antigo.
- O portal funciona sem internet depois da primeira visita (service worker) e usa a fonte Lato guardada na própria pasta.

## Autoria e direitos

Idealização e autoria: **Enfa. Esp. Rayane Oliveira dos Santos**

Vínculos acadêmicos: Dados e Sistemas de Informação para o SUS (ICICT / Fiocruz); Saúde Coletiva com Área de Concentração em Monitoramento e Avaliação em Saúde (ISC / UFBA); Saúde Digital no SUS (UNASUS / UFMA); Tecnologias Educacionais (IFCE).

Contato: rayoliveira@aluno.fiocruz.br · rayane.santos07@aluno.ifce.edu.br

Desenvolvido com apoio de IA (Claude), com conferência da autora.

© 2026 Enfa. Esp. Rayane Oliveira dos Santos. Todos os direitos reservados. O código está visível para consulta, mas a reutilização depende de autorização da autora. O texto do Manual de Rede de Frio do PNI é do Ministério da Saúde. Esta marca não é uma marca oficial do SUS, do Ministério da Saúde ou de prefeitura.

A fonte Lato é de Łukasz Dziedzic, licença SIL Open Font License 1.1.
