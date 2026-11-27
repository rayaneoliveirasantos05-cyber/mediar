#!/usr/bin/env node
// Confere cada trecho do portal contra a página do Manual de Rede de Frio que ele cita.
//
//   node tools/verificar-citacoes.mjs --manual manual.pdf [--md relatorio.md] [--csv itens.csv] [--json itens.json]
//
// O que a ferramenta faz: para cada ponto, atenção, cartão e cadeado com página citada, procura na página (a numeração
// impressa do manual) os números com unidade (2 a 8 °C, 15 cm, 12 L...), as normas (RDC 197/2017...) e as palavras do trecho.
// Mostra o que bate, o que não bate e em qual página o trecho parece estar.
// O que ela NÃO faz: não substitui a conferência técnica. Um trecho "confirmado" tem os números e as palavras na página;
// só uma pessoa da área confere se o sentido está certo.
// O manual não é copiado para o repositório: o relatório traz só números de página e o texto do portal.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerConteudo, coletarItens } from './lib/conteudo.mjs';
import { prepararManual, avaliarTrecho, classificar } from './lib/texto.mjs';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (nome, padrao) => { const i = process.argv.indexOf(nome); return i >= 0 ? process.argv[i + 1] : padrao; };
const tem = nome => process.argv.includes(nome);

async function textoDoManual(caminho) {
  if (/\.pdf$/i.test(caminho)) {
    try { return execFileSync('pdftotext', ['-enc', 'UTF-8', caminho, '-'], { maxBuffer: 400 * 1024 * 1024 }).toString('utf8'); }
    catch (e) { throw new Error('não consegui ler o PDF com pdftotext (instale o poppler-utils): ' + e.message); }
  }
  return readFileSync(caminho, 'utf8');
}

async function baixarManual() {
  const html = readFileSync(resolve(raiz, 'index.html'), 'utf8');
  const url = (html.match(/const MANUAL_RF = "([^"]+)"/) || [])[1];
  if (!url) throw new Error('não achei o endereço do manual em index.html');
  const destino = resolve(raiz, '.cache', 'manual-rf.pdf');
  if (existsSync(destino)) return destino;
  const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (verificador de citações do MEDIAR)' }, signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`o site do manual respondeu ${r.status}; baixe o PDF e use --manual caminho.pdf`);
  mkdirSync(dirname(destino), { recursive: true }); writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  return destino;
}

const csv = linhas => linhas.map(l => l.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\n') + '\n';
const pct = x => x == null ? '—' : Math.round(x * 100) + '%';

/** Páginas que o relatório sugere citar: onde estão os números que não batem, ou uma página bem melhor no manual. */
export function sugestao(it, a) {
  if (!a) return '';
  const onde = [...new Set(Object.values(a.onde || {}).flat())];
  if (onde.length) return `citar também p. ${onde.sort((x, y) => x - y).join(', ')}`;
  const q = Object.entries(a.qualificadores.onde || {}).filter(([, ps]) => ps.length && ps.length <= 3);
  if (q.length) return q.map(([w, ps]) => `“${w}…” está na p. ${ps.join(', ')}`).join('; ');
  const m = a.melhorPagina;
  if (a.nPalavras >= 7 && m.pagina != null && !it.paginas.includes(m.pagina) && m.cobertura >= 0.65 && (a.palavras ?? 0) < 0.5 && (a.palavras ?? 0) + 0.15 <= m.cobertura) return `o texto parece estar na p. ${m.pagina}`;
  return '';
}

export async function verificar({ manualTexto, conteudo, html = '', deslocamento = 0 }) {
  const manual = prepararManual(manualTexto);
  const itens = coletarItens(conteudo, html).map(it => {
    const a = it.paginas.length ? avaliarTrecho(it.texto, it.paginas, manual, { deslocamento, resumo: it.id.endsWith('.resumo') }) : null;
    const c = a ? classificar(a, { resumo: it.id.endsWith('.resumo') }) : { nivel: 'sem-pagina', motivo: 'o trecho não cita página' };
    return { ...it, avaliacao: a, nivel: c.nivel, motivo: c.motivo, sugestao: sugestao(it, a) };
  });
  return { itens, paginasNoManual: manual.length };
}

const ROTULO = { confirmado: 'confirmado', rever: 'rever', divergente: 'divergente', figura: 'figura', 'sem-pagina': 'sem página' };

export function relatorioMarkdown({ itens, paginasNoManual }, quando) {
  const cont = n => itens.filter(i => i.nivel === n).length;
  const l = [];
  l.push('# Conferência automática das citações do portal');
  l.push('');
  l.push(`Gerado em ${quando}. Manual: Manual de Rede de Frio do PNI, 6ª edição (2025), ${paginasNoManual} páginas lidas, numeração impressa.`);
  l.push('');
  l.push('**Isto não é a conferência técnica.** A ferramenta confere se os números, as normas e as palavras de cada trecho do portal aparecem na página citada. Só a responsável técnica confere o sentido.');
  l.push('');
  l.push(`| Resultado | Trechos |\n|---|---|\n| Confirmado (números e palavras na página citada) | ${cont('confirmado')} |\n| Rever (página incompleta ou texto bem reescrito) | ${cont('rever')} |\n| Divergente (número, norma ou texto não aparece na página citada) | ${cont('divergente')} |\n| Figura (a página citada tem pouco texto: conferir no manual) | ${cont('figura')} |\n| Sem página ou página inexistente | ${cont('sem-pagina')} |\n| **Total** | **${itens.length}** |`);
  const revisar = itens.filter(i => i.nivel !== 'confirmado');
  l.push('');
  if (!revisar.length) l.push('Nenhum trecho para rever.');
  else {
    l.push('## Trechos para olhar');
    l.push('');
    l.push('| Trecho | Página citada | Resultado | Por quê | Sugestão |\n|---|---|---|---|---|');
    for (const i of revisar) {
      const mp = i.sugestao || '—';
      l.push(`| ${i.rotulo}: “${i.texto.length > 110 ? i.texto.slice(0, 110) + '…' : i.texto}” | ${i.citacao || '—'} | ${ROTULO[i.nivel]} | ${i.motivo} | ${mp} |`);
    }
  }
  l.push('');
  return l.join('\n');
}

export function relatorioCsv({ itens }) {
  const cab = ['id', 'tipo', 'trecho', 'texto no portal', 'páginas citadas', 'resultado', 'motivo', 'palavras em comum (página citada)', 'sequências de 3 palavras', 'melhor frase', 'números com unidade faltando', 'normas faltando', 'sugestão', 'melhor página', 'palavras em comum (melhor página)'];
  const linhas = itens.map(i => { const a = i.avaliacao; return [i.id, i.secao, i.rotulo, i.texto, i.citacao, ROTULO[i.nivel], i.motivo, a ? pct(a.palavras) : '', a ? pct(a.sequencias) : '', a ? pct(a.frase) : '', a ? a.numeros.faltando.join(' · ') : '', a ? a.refs.faltando.join(' · ') : '', i.sugestao || '', a && a.melhorPagina.pagina != null ? a.melhorPagina.pagina : '', a ? pct(a.melhorPagina.cobertura) : '']; });
  return '﻿' + csv([cab, ...linhas]);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let caminho = arg('--manual', process.env.MANUAL_RF_PDF);
    if (!caminho && tem('--baixar')) caminho = await baixarManual();
    if (!caminho) { console.error('Informe o manual: --manual caminho.pdf (ou .txt), ou --baixar, ou a variável MANUAL_RF_PDF.'); process.exit(2); }
    const resultado = await verificar({ manualTexto: await textoDoManual(caminho), conteudo: lerConteudo(resolve(raiz, arg('--conteudo', 'conteudo.json'))), html: readFileSync(resolve(raiz, 'index.html'), 'utf8'), deslocamento: Number(arg('--deslocamento', 0)) });
    const quando = new Date().toLocaleDateString('pt-BR');
    const md = relatorioMarkdown(resultado, quando);
    if (arg('--md')) writeFileSync(arg('--md'), md); else console.log(md);
    if (arg('--csv')) writeFileSync(arg('--csv'), relatorioCsv(resultado));
    if (arg('--json')) writeFileSync(arg('--json'), JSON.stringify(resultado.itens.map(({ avaliacao, ...i }) => ({ ...i, avaliacao })), null, 1));
    const c = n => resultado.itens.filter(i => i.nivel === n).length;
    console.error(`citações: ${resultado.itens.length} trechos | confirmados ${c('confirmado')} | rever ${c('rever')} | divergentes ${c('divergente')} | figura ${c('figura')} | sem página ${c('sem-pagina')}`);
    if (tem('--estrito') && (c('divergente') || c('sem-pagina'))) process.exit(1);
  } catch (e) { console.error('ERRO:', e.message); process.exit(2); }
}
