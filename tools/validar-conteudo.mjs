#!/usr/bin/env node
// Confere se o conteudo.json está completo e coerente com o que o portal espera.
//   node tools/validar-conteudo.mjs [conteudo.json]
// Sai com erro (código 1) se houver ERRO. AVISO não barra a publicação.
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paginasDe } from './lib/texto.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORES = ['teal', 'blue', 'purple', 'orange', 'magenta', 'green'];
const SALAS = ['geral', 'vacina', 'registro', 'esavi', 'boas-praticas'];
const STATUS = ['a confirmar', 'vigente', 'substituído'];
const okUrl = u => /^https:\/\/[^\s]+$/i.test(String(u ?? '').trim());
const texto = v => typeof v === 'string' && v.trim().length > 0;
const pagina = p => typeof p === 'string' && p.trim() !== '' && paginasDe(p).length > 0 && String(p).split(/[;,]/).every(x => paginasDe(x).length > 0);

/** Chaves que o index.html conhece (ícones, visualizações). */
export function conhecidoDoSite(html) {
  const icones = [...((html.match(/const ICON = \{([\s\S]*?)\n\};/) || [])[1] || '').matchAll(/^ ([a-z0-9_]+):/gm)].map(m => m[1]);
  const viz = [...((html.match(/const VIZ=\{([^}]*)\}/) || [])[1] || '').matchAll(/([a-z0-9_]+):/g)].map(m => m[1]);
  return { icones, viz };
}

export function validar(c, { icones = [], viz = [] } = {}) {
  const r = [];
  const erro = (onde, msg) => r.push({ nivel: 'ERRO', onde, msg });
  const aviso = (onde, msg) => r.push({ nivel: 'AVISO', onde, msg });
  const lista = (nome, minimo = 0) => { if (!Array.isArray(c[nome])) { erro(nome, 'deveria ser uma lista'); return []; } if (c[nome].length < minimo) erro(nome, `precisa de pelo menos ${minimo} item(ns)`); return c[nome]; };
  const unicos = (nome, itens) => { const vistos = new Set(); itens.forEach((x, i) => { if (!texto(x.id)) erro(`${nome}[${i + 1}]`, 'sem id'); else if (vistos.has(x.id)) erro(`${nome}[${i + 1}]`, `id repetido: ${x.id}`); else vistos.add(x.id); }); };
  const obrigatorios = (onde, o, campos) => campos.forEach(k => { if (!texto(o[k])) erro(onde, `falta o campo “${k}”`); });
  const opcoesOk = (onde, o) => {
    if (!Array.isArray(o.opcoes) || o.opcoes.length < 3 || !o.opcoes.every(texto)) return erro(onde, 'precisa de pelo menos 3 opções, todas com texto');
    if (!Number.isInteger(o.correta) || o.correta < 1 || o.correta > o.opcoes.length) erro(onde, `“correta” deve ser o número da opção certa (1 a ${o.opcoes.length}), e está ${JSON.stringify(o.correta)}`);
  };

  for (const k of ['avisos', 'faq', 'cartoes', 'mods', 'enigmas', 'arquivo']) if (!(k in c)) erro(k, 'seção ausente');
  if (!c.config || typeof c.config !== 'object' || Array.isArray(c.config)) erro('config', 'deveria ser um objeto');

  const avisos = lista('avisos'); unicos('avisos', avisos);
  avisos.forEach((a, i) => { const o = `avisos[${i + 1}] ${a.id || ''}`; obrigatorios(o, a, ['tag', 'titulo', 'texto', 'fonte']); if (a.link && !okUrl(a.link)) erro(o, 'o link precisa começar com https://'); if (!a.link) aviso(o, 'sem link da fonte'); });

  const faq = lista('faq'); unicos('faq', faq);
  faq.forEach((f, i) => { const o = `faq[${i + 1}] ${f.id || ''}`; obrigatorios(o, f, ['pergunta', 'resposta', 'fonte']); if (!SALAS.includes(f.sala)) erro(o, `sala inválida: ${f.sala}`); });

  const cartoes = lista('cartoes', 1); unicos('cartoes', cartoes);
  cartoes.forEach((k, i) => {
    const o = `cartoes[${i + 1}] ${k.id || ''}`; obrigatorios(o, k, ['titulo']);
    if (!['numeros', 'glossario', 'passos'].includes(k.tipo)) erro(o, `tipo inválido: ${k.tipo}`);
    if (!CORES.includes(k.cor)) erro(o, `cor inválida: ${k.cor}`);
    if (icones.length && !icones.includes(k.icone)) erro(o, `ícone desconhecido: ${k.icone}`);
    if (!Array.isArray(k.itens) || !k.itens.length) return erro(o, 'sem itens');
    const campos = k.tipo === 'passos' ? 2 : 3;
    k.itens.forEach((it, j) => { const x = String(it).split('||').map(s => s.trim()); if (x.length !== campos || x.slice(0, campos - 1).some(s => !s)) return erro(`${o}, item ${j + 1}`, `deve ter ${campos} partes separadas por || (texto${k.tipo === 'passos' ? '' : ' || descrição'} || página)`); if (!pagina(x[campos - 1])) erro(`${o}, item ${j + 1}`, `página inválida: “${x[campos - 1]}”`); });
  });

  const mods = lista('mods', 1); unicos('mods', mods);
  mods.forEach((m, i) => {
    const o = `mods[${i + 1}] ${m.id || ''}`; obrigatorios(o, m, ['titulo', 'min']);
    if (!CORES.includes(m.cor)) erro(o, `cor inválida: ${m.cor}`);
    if (icones.length && !icones.includes(m.icone)) erro(o, `ícone desconhecido: ${m.icone}`);
    if (viz.length && !viz.includes(m.viz)) erro(o, `visualização desconhecida: ${m.viz}`);
    if (!Array.isArray(m.pontos) || !m.pontos.length) erro(o, 'sem pontos do manual');
    else m.pontos.forEach((p, j) => { if (!texto(p.t)) erro(`${o}, ponto ${j + 1}`, 'sem texto'); if (!pagina(p.p)) erro(`${o}, ponto ${j + 1}`, `página inválida: “${p.p ?? ''}”`); });
    if (!m.atencao || !texto(m.atencao.t) || !pagina(m.atencao.p)) erro(o, 'a caixa Atenção precisa de texto (t) e página (p)');
    const d = m.desafio;
    if (!d) return erro(o, 'sem desafio');
    obrigatorios(`${o}, desafio`, d, ['pergunta', 'feedback']); if (!pagina(d.p)) erro(`${o}, desafio`, `página inválida: “${d.p ?? ''}”`);
    if (d.tipo === 'ordem') { if (!Array.isArray(d.passos) || d.passos.length < 3 || !d.passos.every(texto)) erro(`${o}, desafio`, 'a ordenação precisa de pelo menos 3 passos'); }
    else opcoesOk(`${o}, desafio`, d);
  });

  const enigmas = lista('enigmas', 1); unicos('enigmas', enigmas);
  enigmas.forEach((e, i) => { const o = `enigmas[${i + 1}] ${e.id || ''}`; obrigatorios(o, e, ['titulo', 'texto', 'pergunta', 'feedback']); opcoesOk(o, e); if (!pagina(e.p)) erro(o, `página inválida: “${e.p ?? ''}”`); });

  const arq = lista('arquivo'); unicos('arquivo', arq);
  arq.forEach((a, i) => {
    const o = `arquivo[${i + 1}] ${a.id || ''}`; obrigatorios(o, a, ['titulo', 'tipo', 'orgao']);
    if (a.ano == null) aviso(o, 'sem ano');   // o portal aceita documento sem ano
    else if (!Number.isInteger(a.ano) || a.ano < 1990 || a.ano > 2100) erro(o, `ano inválido: ${a.ano}`);
    if (!SALAS.includes(a.sala)) erro(o, `sala inválida: ${a.sala}`);
    if (!STATUS.includes(a.status)) erro(o, `status inválido: “${a.status}” (use ${STATUS.join(', ')})`);
    if (!okUrl(a.link)) erro(o, 'o link precisa começar com https://');
    if (!texto(a.resumo)) aviso(o, 'sem resumo (“O que muda na prática”)');
    if (a.status === 'vigente' && !texto(a.conferencia)) erro(o, 'documento “vigente” precisa da data da última conferência');
  });

  const cfg = c.config || {};
  if (cfg.planilha && !/^[A-Za-z0-9_-]{20,}$/.test(cfg.planilha)) erro('config.planilha', 'deve ser só o código da planilha (a parte entre /d/ e /edit no endereço)');
  for (const k of ['formPerguntas', 'formEscuta']) if (cfg[k] && !okUrl(cfg[k])) erro(`config.${k}`, 'o endereço precisa começar com https://');
  return r;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arquivo = resolve(raiz, process.argv[2] || 'conteudo.json');
  let c; try { c = JSON.parse(readFileSync(arquivo, 'utf8')); } catch (e) { console.error('ERRO: o conteudo.json não é um JSON válido:', e.message); process.exit(1); }
  const res = validar(c, conhecidoDoSite(readFileSync(resolve(raiz, 'index.html'), 'utf8')));
  for (const x of res.filter(x => x.nivel === 'ERRO')) console.log(`ERRO  ${x.onde}: ${x.msg}`);
  const avisos = new Map(); for (const x of res.filter(x => x.nivel === 'AVISO')) { const l = avisos.get(x.msg) || []; l.push(x.onde.replace(/^[a-z]+\[\d+\] /, '')); avisos.set(x.msg, l); }
  for (const [msg, onde] of avisos) console.log(`aviso ${msg}: ${onde.length} item(ns)${onde.length <= 6 ? ' (' + onde.join(', ') + ')' : ''}`);
  const erros = res.filter(x => x.nivel === 'ERRO').length;
  console.log(erros ? `\n${erros} erro(s). Corrija antes de publicar.` : `ok: conteudo.json válido (${res.length} aviso(s))`);
  process.exit(erros ? 1 : 0);
}
