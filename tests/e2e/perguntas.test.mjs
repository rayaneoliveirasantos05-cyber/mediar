import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste } from '../helpers/navegador.mjs';

describe('canal “Fazer uma pergunta” e escuta', () => {
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  const enviar = async (page, texto) => { await page.fill('textarea[name="texto"]', texto); await page.check('input[name="ok"]'); await page.click('form[data-form="perguntar"] button[type="submit"], form[data-form="perguntar"] button:not([type])'); };

  test('bloqueia CPF, cartão do SUS e telefone no texto; aceita pergunta normal', async () => {
    const { ctx, page, erros } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#perguntar`); await page.waitForSelector('form[data-form="perguntar"]');
    const proibidos = [['CPF com pontos', 'A paciente de CPF 123.456.789-09 tem uma dúvida sobre a vacina'], ['CPF sem pontos', 'Meu cpf é 12345678909 e preciso de ajuda com o registro'], ['cartão do SUS (15 dígitos)', 'Cartão do SUS 898001234567890 não aparece no sistema'], ['telefone com DDD', 'Podem ligar para (88) 99999-9999 para explicar a dúvida?'], ['telefone sem pontuação', 'Meu telefone 88999999999 caso precisem falar comigo sobre isto']];
    for (const [nome, texto] of proibidos) {
      await enviar(page, texto);
      await page.waitForSelector('#form-msg:not([hidden])');
      assert.match(await page.locator('#form-msg').innerText(), /CPF, cartão do SUS ou telefone/, `${nome}: deveria bloquear`);
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mediar.proto.v2') || '{}').perguntas?.length || 0), 0, `${nome}: não deveria guardar a pergunta`);
    }
    await enviar(page, 'Qual é a faixa de temperatura para guardar as vacinas na câmara refrigerada?');
    await page.waitForSelector('text=Pergunta enviada');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mediar.proto.v2')).perguntas.length), 1);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('pergunta curta demais pede mais detalhe', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#perguntar`); await page.waitForSelector('form[data-form="perguntar"]');
    await page.fill('textarea[name="texto"]', 'Ajuda?'); await page.check('input[name="ok"]');
    await page.evaluate(() => document.querySelector('form[data-form="perguntar"]').requestSubmit());
    await page.waitForSelector('#form-msg:not([hidden])');
    assert.match(await page.locator('#form-msg').innerText(), /mais de detalhe/);
    await ctx.close();
  });

  test('a escuta guarda a resposta só no navegador e agradece', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#escuta`); await page.waitForSelector('form[data-form="escuta"]');
    await page.locator('form[data-form="escuta"] input[name="tema"]').first().check();
    await page.evaluate(() => document.querySelector('form[data-form="escuta"]').requestSubmit());
    await page.waitForSelector('text=Obrigada por responder');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('mediar.proto.v2')).escuta.length), 1);
    await ctx.close();
  });
});
