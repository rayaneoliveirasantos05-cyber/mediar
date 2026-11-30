<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-horizontal-branco.png">
    <img src="assets/logo-horizontal.png" alt="MEDIAR: Educação Permanente e Saúde Digital na Atenção Primária à Saúde" width="460">
  </picture>
</p>

<p align="center"><img src="assets/faixa.svg" alt="" width="100%" height="8"></p>

# MEDIAR

Portal de educação permanente em imunização na Atenção Primária à Saúde. Protótipo funcional, versão 2.

**Título formal:** Metodologias Educacionais Digitais Integradas à Aprendizagem Ativa e Reflexiva para a Educação Permanente e a Saúde Digital na Atenção Primária à Saúde.

> Uma porta entre a prática que conhecemos e o cuidado que podemos construir.

## Situação

- Protótipo para demonstração e piloto. A Sala de Vacina foi escrita a partir do Manual de Rede de Frio do PNI (Ministério da Saúde, 2025), com a página de cada informação, e **ainda aguarda a conferência técnica** da CAF ou da imunização.
- O portal tem seis portas: Arquivo, Registro e sistemas, ESAVI e urgência, Sala de Vacina, Dúvidas e Boas práticas. Só a Sala de Vacina tem trilha e jogo. Registro e sistemas, ESAVI e urgência e Boas práticas estão em obras: ainda sem fichas nem lições.
- Os 12 documentos de outros temas (hipertensão, diabetes, pessoa idosa, financiamento da APS e afins) saíram do Arquivo e estão guardados em `conteudo-arquivado.json`.
- Material educativo baseado em fontes oficiais. Não substitui protocolo municipal nem supervisão do enfermeiro.
- Enquanto o conteúdo não for validado, as páginas pedem aos buscadores que não as indexem (`noindex` e `robots.txt`).

## Como o conteúdo é atualizado

- **Avisos, dúvidas frequentes e Arquivo:** vêm de uma planilha Google (abas `avisos`, `faq`, `arquivo` e `config`). Só aparecem as linhas com `SIM` na coluna `publicar`.
- **Estações, cartões e jogo:** ficam em `conteudo.json`. No portal, rodapé > "Ligar modo edição" > "Abrir editor" > "Baixar conteudo.json", e depois enviar o arquivo para este repositório no lugar do antigo. O GitHub confere o arquivo sozinho (aba Actions).
- O portal funciona sem internet depois da primeira visita (service worker) e usa a fonte Lato guardada na própria pasta.

## Qualidade e testes

O repositório tem verificações automáticas (aba **Actions** no GitHub). Elas rodam a cada alteração enviada e ficam vermelhas se algo quebrar. Para rodar no computador, é preciso o [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install                        # uma vez
npx playwright install chromium    # uma vez (navegador de teste)
npm test                           # tudo: conteúdo, versão do cache, testes unitários e testes no navegador
```

| Comando | O que faz |
|---|---|
| `npm run validar` | Confere o `conteudo.json` (campos, páginas, links `https://`, opção correta dentro do intervalo, ids únicos) e se a versão do cache em `sw.js` acompanha os arquivos. |
| `npm run versao` | Atualiza a versão do cache em `sw.js`. **Rode depois de mudar `index.html`, ícones ou fontes.** Mudar só o `conteudo.json` não exige. |
| `npm run test:unit` | Testes das ferramentas, do filtro de dados pessoais, do manifesto e do service worker. |
| `npm run test:e2e` | Abre o portal em um navegador de verdade: todas as telas em celular e desktop, tema claro e escuro, acessibilidade (axe-core, WCAG 2.1 AA), jogo e trilha do início ao fim, perguntas, modo edição, planilha Google simulada, uso sem internet e aviso de versão nova. |
| `npm run links` | Confere se os links do Arquivo, dos avisos e do manual abrem. Toda segunda-feira o GitHub faz isso sozinho e abre um aviso (Issue) se algum quebrar. |
| `npm run citacoes -- --manual manual.pdf --md relatorio.md --csv itens.csv` | Confere cada trecho do portal contra a página citada do Manual de Rede de Frio (precisa do `pdftotext`, do poppler). |

**Conferência das citações.** A ferramenta confere se os números com unidade (2 a 8 °C, 15 cm, 12 L), as normas (RDC 197/2017), as palavras de frequência (anualmente, diariamente) e as palavras de cada trecho aparecem na página citada, e sugere a página certa quando acha outra. **Não substitui a conferência técnica:** não percebe uma frase com sentido trocado que use as mesmas palavras do assunto, nem um número que apareça em outro ponto da mesma página. O manual não é copiado para o repositório.

**Segurança.** Links vindos da planilha ou do `conteudo.json` só viram link se começarem com `https://`. Todo texto passa por `esc()` antes de entrar na página. Próximo passo possível: tirar o JavaScript do `index.html` para poder usar uma política de segurança de conteúdo (CSP) restritiva.

## Autoria e direitos

Idealização e autoria: **Enfa. Rayane Oliveira dos Santos**

Vínculos acadêmicos: Dados e Sistemas de Informação para o SUS (ICICT / Fiocruz); Saúde Coletiva com Área de Concentração em Monitoramento e Avaliação em Saúde (ISC / UFBA); Saúde Digital no SUS (UNASUS / UFMA); Tecnologias Educacionais (IFCE).

Contato: rayane.os@discente.ufma.br · rayoliveira@aluno.fiocruz.br · rayane.santos07@aluno.ifce.edu.br

Desenvolvido com apoio de IA (Claude), com conferência da autora.

© 2026 Enfa. Rayane Oliveira dos Santos. Todos os direitos reservados. O código está visível para consulta, mas a reutilização depende de autorização da autora. O texto do Manual de Rede de Frio do PNI é do Ministério da Saúde. Esta marca não é uma marca oficial do SUS, do Ministério da Saúde ou de prefeitura.

A fonte Lato é de Łukasz Dziedzic, licença SIL Open Font License 1.1.
