import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste, ROTAS } from '../helpers/navegador.mjs';

describe('rotas do portal', () => {
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  for (const largura of [320, 390]) {
    test(`todas as ${ROTAS.length} telas abrem, com título, sem erros e sem rolagem lateral (${largura} px)`, async () => {
      const { ctx, page, erros } = await novaPagina(nav, { largura });
      for (const r of ROTAS) {
        await page.goto(`${srv.url}/index.html#${r}`); await page.waitForSelector('#app h1', { timeout: 5000 });
        const h1 = (await page.locator('#app h1').first().innerText()).trim();
        assert.ok(h1.length > 2, `#${r}: sem título principal`);
        const lateral = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(lateral <= 1, `#${r}: a página rola para o lado (${lateral}px a mais que a tela)`);
      }
      assert.equal(await page.getAttribute('html', 'lang'), 'pt-BR');
      assert.match(await page.title(), /MEDIAR/);
      assert.deepEqual(erros, [], 'erros durante a navegação:\n' + erros.join('\n'));
      await ctx.close();
    });
  }

  test('endereço desconhecido volta para o início', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#inexistente`); await page.waitForSelector('#app h1');
    const inicio = await (async () => { await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('#app h1'); return page.locator('#app h1').first().innerText(); })();
    await page.goto(`${srv.url}/index.html#inexistente`); await page.waitForSelector('#app h1');
    assert.equal(await page.locator('#app h1').first().innerText(), inicio);
    await ctx.close();
  });

  test('o menu inferior mostra cada rótulo em uma linha só, de 320 a 430 px (regressão do “Conquistas”)', async () => {
    for (const largura of [320, 340, 360, 375, 390, 414, 430]) {
      const { ctx, page } = await novaPagina(nav, { largura });
      await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('nav.main a');
      const linhas = await page.evaluate(() => [...document.querySelectorAll('nav.main a')].map(a => {
        const alvo = [...a.querySelectorAll('span,small')].filter(e => e.textContent.trim()).pop() || a;
        const r = document.createRange(); r.selectNodeContents(alvo);
        return { texto: alvo.textContent.trim(), linhas: new Set([...r.getClientRects()].map(x => Math.round(x.top))).size, cortado: alvo.scrollWidth > alvo.clientWidth + 1 };
      }));
      for (const l of linhas) { assert.equal(l.linhas, 1, `${largura}px: “${l.texto}” quebrou em ${l.linhas} linhas`); }
      await ctx.close();
    }
  });
});
