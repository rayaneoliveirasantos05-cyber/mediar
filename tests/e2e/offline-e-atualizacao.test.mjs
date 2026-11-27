import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { iniciarServidor, RAIZ } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste } from '../helpers/navegador.mjs';

const swReal = readFileSync(resolve(RAIZ, 'sw.js'), 'utf8');
const arquivosDoSw = [...swReal.match(/const ARQUIVOS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const comVersao = v => swReal.replace(/^const VERSAO = .*$/m, `const VERSAO = '${v}';`);

describe('uso sem internet (PWA) e atualização do site', () => {
  let srv, nav, versao;
  before(async () => {
    versao = 'mediar-teste-A';
    srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() }, '/sw.js': { corpo: () => comVersao(versao), tipo: 'text/javascript; charset=utf-8' } } });
    nav = await abrir();
  });
  after(async () => { await nav.close(); await srv.fechar(); });

  const ativar = async page => { await page.goto(`${srv.url}/index.html`); await page.waitForSelector('#app h1'); await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }); };

  test('depois da primeira visita, o portal abre sem internet, com fontes e conteúdo', async () => {
    const { ctx, page, erros } = await novaPagina(nav, { servicos: 'allow' });
    await ativar(page);
    const guardados = await page.evaluate(async files => { const out = {}; for (const f of files) out[f] = !!(await caches.match(f === './' ? './' : f)); return out; }, arquivosDoSw);
    for (const f of arquivosDoSw) assert.ok(guardados[f], `o service worker não guardou ${f}`);
    await ctx.setOffline(true);
    await page.reload(); await page.waitForSelector('#app h1');
    assert.match(await page.locator('#app').innerText(), /Abra uma porta/);
    await page.goto(`${srv.url}/index.html#vacina-mod-m4`); await page.waitForSelector('.desafio');   // outra tela, ainda sem internet
    assert.equal(await page.evaluate(() => document.fonts.check('16px Lato')), true, 'a fonte Lato deveria estar disponível offline');
    assert.deepEqual(erros.filter(e => !/net::ERR_INTERNET_DISCONNECTED/.test(e)), []);
    await ctx.close();
  });

  test('versão nova do site: aparece o aviso, “Depois” esconde, “Atualizar agora” troca a versão e recarrega', async () => {
    versao = 'mediar-teste-A';
    const { ctx, page } = await novaPagina(nav, { servicos: 'allow' });
    await ativar(page);
    assert.equal(await page.locator('#nova-versao').isHidden(), true, 'sem versão nova, o aviso não aparece');
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['mediar-teste-A']);

    versao = 'mediar-teste-B';   // “publicamos” o site de novo
    await page.evaluate(async () => { (await navigator.serviceWorker.getRegistration()).update(); });
    await page.waitForSelector('#nova-versao:not([hidden])', { timeout: 15000 });
    assert.match(await page.locator('#nova-versao').innerText(), /Há uma versão nova do MEDIAR/);
    assert.equal(await page.getAttribute('#nova-versao', 'role'), 'status');
    await page.click('#nova-versao [data-upd="depois"]'); assert.equal(await page.locator('#nova-versao').isHidden(), true);
    assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), ['mediar-teste-A', 'mediar-teste-B'], 'a versão nova fica guardada, à espera');

    await page.reload(); await page.waitForSelector('#nova-versao:not([hidden])', { timeout: 15000 });   // a versão nova continua esperando: o aviso volta
    await page.evaluate(() => { window.__antes = 'sem recarregar'; });
    await Promise.all([page.waitForEvent('load'), page.click('#nova-versao [data-upd="sim"]')]);
    await page.waitForSelector('#app h1');
    assert.equal(await page.evaluate(() => window.__antes), undefined, 'a página deveria ter recarregado');
    await page.waitForFunction(async () => (await caches.keys()).join() === 'mediar-teste-B', null, { timeout: 15000 });
    assert.equal(await page.locator('#nova-versao').isHidden(), true);
    await ctx.close();
  });
});
