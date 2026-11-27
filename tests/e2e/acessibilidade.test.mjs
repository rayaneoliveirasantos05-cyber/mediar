import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste, conteudoReal, axe, resumirViolacoes, escolher, resolverOrdem, ROTAS } from '../helpers/navegador.mjs';

const semViolacoes = async (page, onde) => { const v = await axe(page); assert.equal(v.length, 0, `${onde}: ${v.length} problema(s) de acessibilidade\n${resumirViolacoes(v)}`); };
const abrirAcordeoes = page => page.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));

describe('acessibilidade (axe-core, WCAG 2.1 A e AA)', () => {
  let srv, nav;
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });

  for (const [esquema, largura] of [['light', 390], ['dark', 390], ['light', 1280]]) {
    test(`todas as telas, tema ${esquema === 'light' ? 'claro' : 'escuro'}, ${largura} px, com os acordeões abertos`, async () => {
      const { ctx, page } = await novaPagina(nav, { esquema, largura, altura: largura > 600 ? 800 : 844 });
      for (const r of ROTAS) {
        await page.goto(`${srv.url}/index.html#${r}`); await page.waitForSelector('#app h1');
        await abrirAcordeoes(page); await semViolacoes(page, `#${r}`);
      }
      await ctx.close();
    });
  }

  test('estados do desafio, do jogo e do modo edição (feedback certo e errado, nos dois temas)', async () => {
    const c = conteudoReal();
    for (const esquema of ['light', 'dark']) {
      const { ctx, page } = await novaPagina(nav, { esquema });
      // desafio de múltipla escolha: errar, acertar
      const m = c.mods.find(x => (x.desafio.tipo || 'opcoes') === 'opcoes');
      await page.goto(`${srv.url}/index.html#vacina-mod-${m.id}`); await page.waitForSelector('.desafio');
      await escolher(page, m.desafio.correta % m.desafio.opcoes.length + 1); await page.click('[data-act="m-answer"]');
      await page.waitForSelector('.fb.no'); await semViolacoes(page, `${esquema}: desafio errado`);
      await escolher(page, m.desafio.correta); await page.click('[data-act="m-answer"]');
      await page.waitForSelector('.fb.ok'); await semViolacoes(page, `${esquema}: desafio certo`);
      // desafio de ordenar
      const o = c.mods.find(x => x.desafio.tipo === 'ordem');
      await page.goto(`${srv.url}/index.html#vacina-mod-${o.id}`); await page.waitForSelector('.desafio');
      await page.click('[data-act="ord-check"]'); await page.waitForSelector('.fb.no'); await semViolacoes(page, `${esquema}: ordem errada`);
      await resolverOrdem(page, o.id, o.desafio.passos); await page.click('[data-act="ord-check"]');
      await page.waitForSelector('.fb.ok'); await semViolacoes(page, `${esquema}: ordem certa`);
      // jogo
      await page.goto(`${srv.url}/index.html#vacina-jogar`); await page.waitForSelector('[data-act="j-start"]'); await semViolacoes(page, `${esquema}: jogo, abertura`);
      await page.click('[data-act="j-start"]');
      for (const [k, e] of c.enigmas.entries()) {
        await page.waitForSelector('[data-act="j-answer"]');
        await escolher(page, e.correta % e.opcoes.length + 1); await page.click('[data-act="j-answer"]'); await page.waitForSelector('.fb.no');
        if (k === 0) await semViolacoes(page, `${esquema}: jogo, resposta errada`);
        await escolher(page, e.correta); await page.click('[data-act="j-answer"]'); await page.waitForSelector('.fb.ok');
        if (k === 0) await semViolacoes(page, `${esquema}: jogo, resposta certa`);
        await page.click('[data-act="j-next"]');
      }
      await page.waitForSelector('text=Plantão encerrado'); await semViolacoes(page, `${esquema}: jogo, final`);
      // modo edição ligado
      await page.goto(`${srv.url}/index.html#editar`); await page.click('[data-act="edit-on"]'); await page.waitForSelector('text=Editar o conteúdo do portal');
      await abrirAcordeoes(page); await semViolacoes(page, `${esquema}: modo edição`);
      await ctx.close();
    }
  });
});
