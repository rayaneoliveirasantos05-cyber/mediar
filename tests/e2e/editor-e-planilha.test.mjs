import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { iniciarServidor, RAIZ } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste, respostaGviz } from '../helpers/navegador.mjs';
import { validar, conhecidoDoSite } from '../../tools/validar-conteudo.mjs';

describe('modo edição: edita, mostra e baixa um conteudo.json válido', () => {
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  test('liga o modo edição, muda um aviso, vê no início e baixa o conteudo.json que passa na validação', async () => {
    const { ctx, page, erros } = await novaPagina(nav, { acceptDownloads: true });
    await page.goto(`${srv.url}/index.html#editar`); await page.waitForSelector('[data-act="edit-on"]');
    await page.click('[data-act="edit-on"]'); await page.waitForSelector('text=Editar o conteúdo do portal');
    await page.locator('details.acc summary', { hasText: 'Quadro de avisos' }).click();
    const campo = page.locator('[data-ed="avisos:0:titulo"]');
    await campo.fill('Aviso editado pelo teste automático'); await campo.press('Tab');
    await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('text=Aviso editado pelo teste automático');
    await page.goto(`${srv.url}/index.html#editar`); await page.waitForSelector('[data-act="dl-json"]');
    const [baixado] = await Promise.all([page.waitForEvent('download'), page.click('[data-act="dl-json"]')]);
    assert.equal(baixado.suggestedFilename(), 'conteudo.json');
    const json = JSON.parse(readFileSync(await baixado.path(), 'utf8'));
    assert.equal(json.avisos[0].titulo, 'Aviso editado pelo teste automático');
    const problemas = validar(json, conhecidoDeTeste()).filter(x => x.nivel === 'ERRO');
    assert.deepEqual(problemas, [], 'o arquivo baixado deveria passar na validação:\n' + problemas.map(p => `${p.onde}: ${p.msg}`).join('\n'));
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('endereço de formulário sem https:// é recusado no editor, e com https:// passa a ser usado', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#editar`); await page.click('[data-act="edit-on"]'); await page.waitForSelector('text=Editar o conteúdo do portal');
    await page.locator('details.acc summary', { hasText: 'Endereços dos formulários' }).click();
    let aviso = null; page.removeAllListeners('dialog'); page.once('dialog', d => { aviso = d.message(); d.dismiss(); });
    await page.locator('[data-cfg="formPerguntas"]').fill('javascript:alert(1)'); await page.locator('[data-cfg="formPerguntas"]').press('Tab');
    assert.match(aviso || '', /https:\/\//, 'deveria recusar e orientar');
    await page.locator('[data-cfg="formPerguntas"]').fill('https://forms.gle/exemplo'); await page.locator('[data-cfg="formPerguntas"]').press('Tab');
    await page.goto(`${srv.url}/index.html#perguntar`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('a[href="https://forms.gle/exemplo"]').count(), 1);
    assert.equal(await page.locator('form[data-form="perguntar"]').count(), 0);
    await ctx.close();
  });
});

describe('planilha Google (avisos, dúvidas e Arquivo)', () => {
  const ID = 'PLANILHA_DE_TESTE_0123456789';
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste(c => c, { planilha: ID }) } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  const planilha = abas => async route => {
    const url = route.request().url(), aba = decodeURIComponent(/[?&]sheet=([^&]+)/.exec(url)[1]);
    const corpo = abas === 'falha' ? null : respostaGviz(url, abas[aba]);
    if (corpo === null) return route.fulfill({ status: 500, contentType: 'text/plain', body: 'erro' });
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: corpo });
  };
  const abasDeTeste = {
    avisos: [
      { publicar: 'SIM', etiqueta: 'Norma', titulo: 'Aviso da planilha', texto: 'Texto do aviso.', fonte: 'Portaria X', link: 'https://exemplo.gov.br/portaria-x' },
      { publicar: 'NÃO', etiqueta: 'Norma', titulo: 'Aviso ainda em rascunho', texto: 'Não deve aparecer.', fonte: 'Y', link: 'https://exemplo.gov.br/y' },
      { publicar: 'SIM', etiqueta: 'Norma', titulo: 'Aviso com link perigoso', texto: 'Link inválido.', fonte: 'Z', link: 'javascript:window.__xss=1' }],
    faq: [{ publicar: 'SIM', sala: 'vacina', pergunta: 'Pergunta da planilha?', resposta: 'Resposta da planilha.', fonte: 'Manual p. 66', respondido_por: 'CAF', data: '01/12/2026', exemplo: '' }],
    arquivo: [
      { publicar: 'SIM', titulo: 'Documento da planilha', tipo: 'Portaria', orgao: 'Ministério da Saúde', ano: '2025', sala: 'geral', status: 'a confirmar', link: 'https://exemplo.gov.br/doc.pdf', resumo: 'Resumo.', conferencia: '' },
      { publicar: 'SIM', titulo: 'Documento com link perigoso', tipo: 'Portaria', orgao: 'MS', ano: '2025', sala: 'geral', status: 'a confirmar', link: 'javascript:window.__xss=2', resumo: '', conferencia: '' }],
    config: [{ chave: 'formPerguntas', valor: 'https://forms.gle/da-planilha' }, { chave: 'formEscuta', valor: 'javascript:window.__xss=3' }]
  };

  test('lê as quatro abas: só o que está marcado SIM aparece, links perigosos são ignorados e o formulário vem da aba config', async () => {
    const { ctx, page, erros } = await novaPagina(nav);
    await page.route('https://docs.google.com/**', planilha(abasDeTeste));
    await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('text=Aviso da planilha');
    const inicio = await page.locator('#app').innerText();
    assert.ok(!inicio.includes('Aviso ainda em rascunho'), 'aviso com publicar=NÃO não deve aparecer');
    assert.ok(inicio.includes('Aviso com link perigoso'));
    await page.goto(`${srv.url}/index.html#arquivo`); await page.waitForSelector('text=Documento da planilha');
    assert.match(await page.locator('#app').innerText(), /2 documentos/);
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
    for (const h of await page.$$eval('a[href]', as => as.map(a => a.getAttribute('href').toLowerCase()))) assert.ok(!h.startsWith('javascript:'), 'link perigoso: ' + h);
    await page.goto(`${srv.url}/index.html#perguntar`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('a[href="https://forms.gle/da-planilha"]').count(), 1);
    await page.goto(`${srv.url}/index.html#escuta`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('form[data-form="escuta"]').count(), 1, 'formulário com endereço inválido deve ser ignorado');
    assert.equal(await page.evaluate(() => window.__xss), undefined);
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('se o Google falhar, o portal continua com o conteudo.json e o editor explica o problema', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.route('https://docs.google.com/**', planilha('falha'));
    await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('#app h1');
    assert.ok((await page.locator('#app').innerText()).includes('Teste o plano de contingência da sua sala'), 'deveria mostrar os avisos do conteudo.json');
    await page.goto(`${srv.url}/index.html#editar`); await page.click('[data-act="edit-on"]');
    await page.waitForSelector('text=Não consegui ler a planilha');
    await ctx.close();
  });
});

const conhecidoDeTeste = () => conhecidoDoSite(readFileSync(`${RAIZ}/index.html`, 'utf8'));
