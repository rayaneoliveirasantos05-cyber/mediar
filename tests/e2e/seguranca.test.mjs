import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste } from '../helpers/navegador.mjs';

// Conteúdo "hostil": quem edita a planilha ou o conteudo.json não pode, sem querer ou de propósito, rodar código no navegador de ninguém.
const hostil = c => {
  c.arquivo[0].link = 'javascript:window.__xss="arquivo"';
  c.arquivo[1].link = 'data:text/html,<script>window.__xss="data"</script>';
  c.arquivo[2].link = 'HTTPS://exemplo.gov.br/documento.pdf';
  c.arquivo[3].titulo = '<img src=x onerror="window.__xss=\'titulo\'">Título com HTML';
  c.avisos[0].link = 'javascript:window.__xss="aviso"';
  c.avisos[1].link = 'https://exemplo.gov.br/aviso';
  c.avisos[2].titulo = '<script>window.__xss="script"</script>Aviso com script';
  c.faq[0].resposta = '<b onmouseover="window.__xss=\'faq\'">resposta</b>';
  c.config.formPerguntas = 'javascript:window.__xss="formulario"';
  c.config.formEscuta = 'ftp://exemplo.gov.br/escuta';
  return c;
};

describe('segurança do conteúdo (links e HTML vindos do conteudo.json ou da planilha)', () => {
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste(hostil) } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  test('endereços que não são https:// não viram link; https:// continua funcionando (com noopener noreferrer)', async () => {
    const { ctx, page, erros } = await novaPagina(nav);
    for (const rota of ['inicio', 'arquivo', 'duvidas', 'perguntar', 'escuta']) {
      await page.goto(`${srv.url}/index.html#${rota}`); await page.waitForSelector('#app h1');
      await page.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
      const hrefs = await page.$$eval('a[href]', as => as.map(a => a.getAttribute('href').trim().toLowerCase()));
      for (const h of hrefs) assert.ok(!/^(javascript|data|vbscript|ftp|file):/.test(h), `#${rota}: link perigoso na página: ${h}`);
    }
    assert.equal(await page.evaluate(() => window.__xss), undefined, 'algum código do conteúdo rodou');
    await page.goto(`${srv.url}/index.html#arquivo`); await page.waitForSelector('#app h1'); await page.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
    const bom = page.locator('a[href^="HTTPS://exemplo.gov.br/documento.pdf" i]');
    assert.equal(await bom.count(), 1, 'o link https:// (mesmo em maiúsculas) deveria aparecer');
    assert.match(await bom.getAttribute('rel'), /noopener/); assert.match(await bom.getAttribute('rel'), /noreferrer/); assert.equal(await bom.getAttribute('target'), '_blank');
    assert.ok(await page.locator('text=Link do documento oficial indisponível ou inválido').count() >= 2, 'documentos com link inválido deveriam avisar');
    assert.deepEqual(erros, [], erros.join('\n'));
    await ctx.close();
  });

  test('os formulários configurados com endereço inválido são ignorados (aparece o formulário de demonstração)', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#perguntar`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('form[data-form="perguntar"]').count(), 1);
    await page.goto(`${srv.url}/index.html#escuta`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('form[data-form="escuta"]').count(), 1);
    await ctx.close();
  });

  test('HTML dentro de títulos e respostas aparece como texto, sem criar elementos', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('#app img[src="x"]').count(), 0);
    assert.equal(await page.locator('#app script').count(), 0);
    assert.ok(await page.locator('text=Aviso com script').count() >= 1);
    assert.ok((await page.locator('#app').innerText()).includes('<script>'), 'o texto <script> deveria aparecer escrito, não executado');
    await page.goto(`${srv.url}/index.html#duvidas`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('#app b[onmouseover]').count(), 0);
    await ctx.close();
  });
});
