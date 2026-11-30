// Atalhos de navegador (Chromium via Playwright) e dados de teste.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ } from './servidor.mjs';

export const ROTAS = ['inicio', 'consulta', 'vacina', 'vacina-aprender', 'vacina-jogar', 'vacina-perguntar', 'vacina-mod-m1', 'vacina-mod-m2', 'vacina-mod-m3', 'vacina-mod-m4', 'vacina-mod-m5', 'vacina-mod-m6', 'vacina-mod-m7', 'arquivo', 'duvidas', 'perguntar', 'escuta', 'painel', 'conquistas', 'sobre', 'editar', 'registro', 'esavi', 'boas-praticas'];

export const conteudoReal = () => JSON.parse(readFileSync(resolve(RAIZ, 'conteudo.json'), 'utf8'));

/** Cópia do conteudo.json sem a planilha (o teste não depende do Google) e com os ajustes pedidos. */
export function conteudoDeTeste(ajustar = c => c, { planilha = '' } = {}) {
  const c = conteudoReal(); c.config = { ...c.config, planilha };
  return JSON.stringify(ajustar(c) || c);
}

export const abrir = () => chromium.launch();

/** Página nova, com coleta de erros de JavaScript, de console e de caixas de diálogo (alert) inesperadas. */
export async function novaPagina(navegador, { esquema = 'light', largura = 390, altura = 844, servicos = 'block', ...resto } = {}) {
  const ctx = await navegador.newContext({ viewport: { width: largura, height: altura }, colorScheme: esquema, serviceWorkers: servicos, reducedMotion: 'reduce', ...resto });
  const page = await ctx.newPage();
  const erros = [];
  page.on('pageerror', e => erros.push('erro de JavaScript: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/docs\.google\.com/.test(m.location().url || '')) erros.push('console: ' + m.text()); });
  page.on('dialog', d => { erros.push('caixa de diálogo inesperada: ' + d.message()); d.dismiss().catch(() => {}); });   // quem espera um alert usa page.removeAllListeners('dialog') antes
  return { ctx, page, erros };
}

/** Roda o axe-core (WCAG 2.1 A e AA e boas práticas) na página aberta. */
export async function axe(page) {
  const fonte = readFileSync(resolve(RAIZ, 'node_modules/axe-core/axe.min.js'), 'utf8');
  await page.evaluate(fonte);
  return page.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } }))
    .violations.map(v => ({ regra: v.id, impacto: v.impact, ajuda: v.help, nos: v.nodes.slice(0, 3).map(n => n.target.join(' ') + ' → ' + ((n.any[0] || n.all[0] || {}).message || '')) })));
}

export const resumirViolacoes = v => v.map(x => `${x.impacto} ${x.regra}: ${x.ajuda}\n    ${x.nos.join('\n    ')}`).join('\n');

/** Marca a opção de resposta (número, de 1 em diante) no desafio ou no jogo. */
export const escolher = (page, n) => page.locator(`input[name="opt"][value="${n}"]`).check();

/** Coloca os passos do desafio “em ordem” usando os botões ▲ (como uma pessoa faria). */
export async function resolverOrdem(page, id, passos) {
  const atual = () => page.locator('ol.ord li > span:first-child').allInnerTexts();
  for (let k = 0; k < passos.length; k++) {
    let ordem = await atual(), i = ordem.indexOf(passos[k]);
    if (i < 0) throw new Error('passo não encontrado na tela: ' + passos[k]);
    while (i > k) { await page.locator(`[data-act="ord-up"][data-id="${id}"][data-i="${i}"]`).click(); i--; }
  }
}

/** Corpo de resposta do Google Planilhas (gviz) para o teste: tabela com cabeçalhos e linhas. */
export function respostaGviz(url, linhas) {
  const cb = /responseHandler:(\w+)/.exec(url)[1];
  const cols = Object.keys(linhas[0] || { publicar: '' }).map(label => ({ label }));
  const rows = linhas.map(l => ({ c: cols.map(c => ({ v: l[c.label] ?? '' })) }));
  return `/*O_o*/\n${cb}(${JSON.stringify({ version: '0.6', status: 'ok', table: { cols, rows } })});`;
}
