import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { iniciarServidor } from '../helpers/servidor.mjs';
import { abrir, novaPagina, conteudoDeTeste, conteudoReal, escolher, resolverOrdem } from '../helpers/navegador.mjs';

describe('jogo “Plantão na Sala de Vacina” e trilha de sete estações', () => {
  let srv, nav; const c = conteudoReal();
  before(async () => { srv = await iniciarServidor({ substituicoes: { '/conteudo.json': { corpo: conteudoDeTeste() } } }); nav = await abrir(); });
  after(async () => { await nav.close(); await srv.fechar(); });
  const estado = page => page.evaluate(() => JSON.parse(localStorage.getItem('mediar.proto.v2') || '{}'));

  test(`o jogo abre os ${c.enigmas.length} cadeados na ordem, erra e acerta, e o progresso sobrevive a recarregar a página`, async () => {
    const { ctx, page, erros } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#vacina-jogar`); await page.waitForSelector('[data-act="j-start"]');
    await page.click('[data-act="j-start"]');
    for (const [k, e] of c.enigmas.entries()) {
      await page.waitForSelector('[data-act="j-answer"]');
      assert.match(await page.locator('.locks').getAttribute('aria-label'), new RegExp(`Cadeados: ${k} de ${c.enigmas.length} abertos`));
      assert.ok((await page.locator('#app h2').first().innerText()).includes(e.titulo.replace(/^Cadeado \d+ · /, '')) || (await page.locator('#app').innerText()).includes(e.pergunta));
      const errada = e.correta % e.opcoes.length + 1;
      await escolher(page, errada); await page.click('[data-act="j-answer"]');
      await page.waitForSelector('.fb.no'); assert.match(await page.locator('.fb.no').innerText(), /não abriu/);
      await escolher(page, e.correta); await page.click('[data-act="j-answer"]');
      await page.waitForSelector('.fb.ok');
      const fb = await page.locator('.fb.ok').innerText();
      assert.ok(fb.includes(e.feedback.slice(0, 40)), 'o retorno ao jogador deveria trazer o texto do manual');
      assert.ok(fb.includes(`p. ${e.p}`) || fb.includes(e.p.split(',')[0]), 'o retorno deveria indicar a página do manual');
      await page.click('[data-act="j-next"]');
    }
    await page.waitForSelector('text=Plantão encerrado');
    assert.equal((await estado(page)).jogo.done || (await estado(page)).jogo.i >= c.enigmas.length, true);
    await page.reload(); await page.waitForSelector('text=Plantão encerrado');   // o progresso fica no aparelho
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('cada estação mostra todos os pontos do manual com a página, e cada desafio aceita só a resposta certa', async () => {
    const { ctx, page, erros } = await novaPagina(nav);
    for (const m of c.mods) {
      await page.goto(`${srv.url}/index.html#vacina-mod-${m.id}`); await page.waitForSelector('.desafio');
      assert.equal((await page.locator('#app h1').innerText()).trim(), m.titulo);
      const pontos = await page.locator('ul.pontos li').allInnerTexts();
      assert.equal(pontos.length, m.pontos.length, `${m.id}: número de pontos`);
      m.pontos.forEach((p, i) => { assert.ok(pontos[i].includes(p.t.slice(0, 30)), `${m.id}: ponto ${i + 1} fora de ordem ou ausente`); assert.ok(pontos[i].includes('p. ' + p.p.split(',')[0].trim()), `${m.id}: ponto ${i + 1} sem a página ${p.p}`); });
      assert.ok((await page.locator('.callout:not(.info)').first().innerText()).includes(m.atencao.t.slice(0, 30)));
      const d = m.desafio;
      if (d.tipo === 'ordem') {
        await page.click('[data-act="ord-check"]'); await page.waitForSelector('.fb.no');   // a ordem inicial é embaralhada de propósito
        await resolverOrdem(page, m.id, d.passos); await page.click('[data-act="ord-check"]'); await page.waitForSelector('.fb.ok');
      } else {
        await escolher(page, d.correta % d.opcoes.length + 1); await page.click('[data-act="m-answer"]'); await page.waitForSelector('.fb.no');
        await escolher(page, d.correta); await page.click('[data-act="m-answer"]'); await page.waitForSelector('.fb.ok');
      }
      assert.ok((await estado(page)).mods[m.id].ok, `${m.id}: a estação deveria ficar concluída`);
    }
    await page.goto(`${srv.url}/index.html#inicio`); await page.waitForSelector('text=Trilha da Sala de Vacina concluída');
    assert.deepEqual(erros, []);
    await ctx.close();
  });

  test('os cartões de consulta mostram todos os itens com página', async () => {
    const { ctx, page } = await novaPagina(nav);
    await page.goto(`${srv.url}/index.html#consulta`); await page.waitForSelector('details.cart');
    await page.evaluate(() => document.querySelectorAll('details').forEach(d => d.open = true));
    for (const k of c.cartoes) {
      const bloco = page.locator('details.cart', { hasText: k.titulo }).first();
      const texto = await bloco.innerText();
      for (const it of k.itens) { const p = it.split('||').map(x => x.trim()); const pag = (k.tipo === 'passos' ? p[1] : p[2]).split(',')[0].trim(); assert.ok(texto.includes('p. ' + pag), `${k.id}: item sem página ${pag}: ${p[0]}`); }
    }
    await ctx.close();
  });
});
