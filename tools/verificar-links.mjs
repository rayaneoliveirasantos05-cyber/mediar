#!/usr/bin/env node
// Verifica se os links do portal (Arquivo, avisos e o manual) ainda abrem.
//   node tools/verificar-links.mjs [--json saida.json] [--md saida.md] [--estrito]
// Resultados: ok | redirecionado | bloqueado (o site recusa robôs: conferir à mão) | quebrado (404/410) | instável (erro 5xx) | sem resposta.
// Sai com código 1 se houver link quebrado (com --estrito, também se houver link sem resposta).
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerConteudo } from './lib/conteudo.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (nome, padrao) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : padrao; };
const UA = 'Mozilla/5.0 (compatible; MEDIAR-verificador-de-links; +https://github.com/rayaneoliveirasantos05-cyber/mediar)';

/** Todos os links do portal, sem repetição, com o que aponta para eles. */
export function coletarLinks(c, html = '') {
  const mapa = new Map();
  const add = (url, rotulo) => { if (!url || !/^https?:\/\//i.test(url)) return; const u = url.trim(); mapa.set(u, [...(mapa.get(u) || []), rotulo]); };
  (c.arquivo || []).forEach(a => add(a.link, `Arquivo ${a.id}: ${a.titulo}`));
  (c.avisos || []).forEach(a => add(a.link, `Aviso ${a.id}: ${a.titulo}`));
  const manual = (html.match(/const MANUAL_RF = "([^"]+)"/) || [])[1]; add(manual, 'Manual de Rede de Frio (usado nas estações)');
  return [...mapa].map(([url, usos]) => ({ url, usos }));
}

/** Traduz o código HTTP (ou o erro de rede) em um resultado que a pessoa entende. */
export function classificarResposta({ status, erro, redirecionou }) {
  if (erro) return { resultado: 'sem resposta', nota: String(erro).slice(0, 120) };
  if (status >= 200 && status < 300) return redirecionou ? { resultado: 'redirecionado', nota: 'abre, mas o endereço mudou' } : { resultado: 'ok', nota: '' };
  if ([401, 403, 429, 999].includes(status)) return { resultado: 'bloqueado', nota: `o site respondeu ${status} (costuma recusar robôs): abrir no navegador para conferir` };
  if (status === 404 || status === 410) return { resultado: 'quebrado', nota: `página não encontrada (${status})` };
  if (status >= 500) return { resultado: 'instável', nota: `erro do servidor (${status})` };
  return { resultado: 'sem resposta', nota: `resposta inesperada (${status})` };
}

const esperar = ms => new Promise(r => setTimeout(r, ms));

export async function verificarUm(url, { fetchImpl = fetch, tentativas = 3, tempo = 20000 } = {}) {
  let ultimo = { erro: 'sem tentativa' };
  for (let t = 0; t < tentativas; t++) {
    try {
      let r = await fetchImpl(url, { method: 'HEAD', redirect: 'follow', headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(tempo) });
      if ([403, 404, 405, 501].includes(r.status)) r = await fetchImpl(url, { method: 'GET', redirect: 'follow', headers: { 'user-agent': UA, accept: '*/*', range: 'bytes=0-1023' }, signal: AbortSignal.timeout(tempo) });   // alguns servidores erram no HEAD
      ultimo = { status: r.status, redirecionou: r.redirected && new URL(r.url).pathname !== new URL(url).pathname };
      if (r.status < 500) break;
    } catch (e) { ultimo = { erro: (e.cause && (e.cause.code || e.cause.message)) || e.message }; }
    if (t < tentativas - 1) await esperar(1000 * (t + 1) * (t + 1));
  }
  return { url, ...ultimo, ...classificarResposta(ultimo) };
}

export async function verificarTodos(links, opcoes = {}, simultaneos = 6) {
  const fila = [...links], saida = [], porHost = new Map();
  const trabalhador = async () => {
    while (fila.length) {
      const item = fila.shift(), host = new URL(item.url).host;
      const anterior = porHost.get(host) || Promise.resolve();
      const eu = anterior.then(() => esperar(250));   // educado: 1 pedido por vez em cada site
      porHost.set(host, eu); await eu;
      saida.push({ ...item, ...(await verificarUm(item.url, opcoes)) });
    }
  };
  await Promise.all(Array.from({ length: simultaneos }, trabalhador));
  return links.map(l => saida.find(s => s.url === l.url));
}

export function relatorio(res, quando) {
  const n = k => res.filter(r => r.resultado === k).length;
  const l = ['# Verificação dos links do portal', '', `Gerado em ${quando}. ${res.length} links distintos (Arquivo, avisos e manual).`, '',
    '| Resultado | Links |', '|---|---|', ...['ok', 'redirecionado', 'bloqueado', 'instável', 'sem resposta', 'quebrado'].map(k => `| ${k} | ${n(k)} |`), ''];
  const ruins = res.filter(r => r.resultado !== 'ok');
  if (!ruins.length) l.push('Todos os links abriram.');
  else {
    l.push('## Para olhar', '', '| Resultado | Link | Onde é usado | Observação |', '|---|---|---|---|');
    for (const r of ruins.sort((a, b) => ['quebrado', 'sem resposta', 'instável', 'bloqueado', 'redirecionado'].indexOf(a.resultado) - ['quebrado', 'sem resposta', 'instável', 'bloqueado', 'redirecionado'].indexOf(b.resultado))) l.push(`| ${r.resultado} | ${r.url} | ${r.usos.join('; ')} | ${r.nota} |`);
    l.push('', '“Bloqueado” quase sempre é o site recusando robôs: abra o link no navegador para ter certeza.');
  }
  return l.join('\n') + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const links = coletarLinks(lerConteudo(resolve(raiz, 'conteudo.json')), readFileSync(resolve(raiz, 'index.html'), 'utf8'));
  console.error(`verificando ${links.length} links...`);
  const res = await verificarTodos(links);
  const md = relatorio(res, new Date().toLocaleDateString('pt-BR'));
  if (arg('--md')) writeFileSync(arg('--md'), md); else console.log(md);
  if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(res, null, 1));
  const n = k => res.filter(r => r.resultado === k).length;
  console.error(`links: ok ${n('ok')} | redirecionado ${n('redirecionado')} | bloqueado ${n('bloqueado')} | instável ${n('instável')} | sem resposta ${n('sem resposta')} | quebrado ${n('quebrado')}`);
  process.exit(n('quebrado') || (process.argv.includes('--estrito') && (n('sem resposta') || n('instável'))) ? 1 : 0);
}
