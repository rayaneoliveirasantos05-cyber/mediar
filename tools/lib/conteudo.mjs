// Leitura do conteudo.json e lista de trechos do portal que citam página de manual.
import { readFileSync } from 'node:fs';
import { paginasDe } from './texto.mjs';

export const lerConteudo = caminho => JSON.parse(readFileSync(caminho, 'utf8'));
const partes = s => String(s).split('||').map(x => x.trim());

/** Cada trecho do portal com a página (ou páginas) do manual que ele cita. */
export function coletarItens(c, html = '') {
  const itens = [];
  const add = (id, secao, rotulo, texto, p) => itens.push({ id, secao, rotulo, texto: String(texto).trim(), paginas: paginasDe(p), citacao: String(p ?? '') });
  (c.mods || []).forEach((m, i) => {
    const est = `Estação ${i + 1} (${m.titulo})`;
    const todas = [...(m.pontos || []).map(x => x.p), m.atencao && m.atencao.p, m.desafio && m.desafio.p].filter(Boolean).join(',');
    add(`${m.id}.resumo`, 'Estação', `${est} · Em 1 minuto`, m.min, todas);
    (m.pontos || []).forEach((p, k) => add(`${m.id}.p${k + 1}`, 'Estação', `${est} · O que o manual diz, ponto ${k + 1}`, p.t, p.p));
    if (m.atencao) add(`${m.id}.atencao`, 'Estação', `${est} · Atenção`, m.atencao.t, m.atencao.p);
    const d = m.desafio;
    if (d) {
      const certo = d.opcoes ? d.opcoes[(d.correta || 1) - 1] : (d.passos || []).join('. ');
      add(`${m.id}.desafio`, 'Estação', `${est} · Desafio (resposta e retorno)`, `${certo}. ${d.feedback || ''}`, d.p);
    }
  });
  (c.cartoes || []).forEach(card => (card.itens || []).forEach((it, k) => {
    const x = partes(it);
    const texto = card.tipo === 'numeros' ? `${x[0]} ${x[1]}` : card.tipo === 'glossario' ? `${x[0]}: ${x[1]}` : x[0];
    const pag = card.tipo === 'passos' ? x[1] : x[2];
    add(`${card.id}.${k + 1}`, 'Cartão', `Cartão ${card.titulo} · item ${k + 1}`, texto, pag);
  }));
  (c.enigmas || []).forEach((e, i) => {
    const certo = (e.opcoes || [])[(e.correta || 1) - 1] || '';
    add(e.id, 'Jogo', `Cadeado ${i + 1} (${e.titulo.replace(/^Cadeado \d+ · /, '')}) · resposta e retorno`, `${certo}. ${e.feedback || ''}`, e.p);
  });
  // textos escritos direto no index.html (lista "antes da crise", faixas do simulador e problemas da sala)
  const desfazer = t => t.replace(/\\'/g, "'").replace(/\\"/g, '"');
  const bloco = (html.match(/const CHK=\[([\s\S]*?)\n? ?\];/) || [])[1] || '';
  [...bloco.matchAll(/\['((?:[^'\\]|\\.)*)','([^']*)'\]/g)].forEach((m, k) => add(`chk.${k + 1}`, 'Visualização', `Lista “Antes da crise”, item ${k + 1}`, desfazer(m[1]), m[2]));
  [...html.matchAll(/\bh:'((?:[^'\\]|\\.)*)',x:'((?:[^'\\]|\\.)*)',p:'([^']*)'/g)].forEach((m, k) => add(`sim.${k + 1}`, 'Visualização', `Simulador do visor, faixa “${desfazer(m[1])}”`, desfazer(m[2]), m[3]));
  [...html.matchAll(/\bt:'((?:[^'\\]|\\.)*)',d:'((?:[^'\\]|\\.)*)',p:'([^']*)'/g)].forEach((m, k) => add(`hunt.${k + 1}`, 'Visualização', `Problemas da sala, “${desfazer(m[1])}”`, desfazer(m[2]), m[3]));
  return itens;
}
