// Normalização e comparação de textos. Usada pelo verificador de citações (tools/verificar-citacoes.mjs)
// e testada em tests/unit/texto.test.mjs.

export const semAcento = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Minúsculas, sem acento, com os sinais de grau, menos e espaço unificados. */
export function normalizar(s) {
  return semAcento(String(s ?? '')
    .replace(/[º˚]/g, '°').replace(/[−–—‑]/g, '-').replace(/­/g, '').replace(/[   ]/g, ' '))
    .toLowerCase();
}

/** Junta palavras partidas no fim da linha ("monitora-\nmento") e colapsa os espaços. */
export function limparPagina(texto) {
  return String(texto ?? '').replace(/(\p{L})-\s*\n\s*(\p{L})/gu, '$1$2').replace(/\s+/g, ' ').trim();
}

const PARADAS = new Set(('para como quando onde cada todo toda todos todas seus suas este esta estes estas esse essa isso isto aqui deve devem '
  + 'pode podem tenha forem sendo foram sera serao ainda apos antes apenas tambem entre sobre pelo pela pelos pelas desde ate com sem sob '
  + 'mais menos muito muita qualquer outro outra outros outras seja sejam essas esses deles delas nele nela esta estao').split(' '));

const raiz = p => (p.length >= 7 ? p.slice(0, 6) : (p.length > 4 && p.endsWith('s') ? p.slice(0, -1) : p));

/** Palavras de conteúdo (4 letras ou mais, sem as muito comuns) e siglas, já sem plural. */
export function palavrasDeConteudo(texto) {
  const siglas = (String(texto ?? '').match(/\b[A-ZÀ-Ý]{2,}\b/g) || []).map(x => normalizar(x));
  const palavras = normalizar(texto).match(/[a-z]+/g) || [];
  const out = new Set();
  for (const p of palavras) if (p.length >= 4 && !PARADAS.has(p)) out.add(raiz(p));
  for (const s of siglas) out.add(s);
  return out;
}

// --- números com unidade ---------------------------------------------------------------------
const CLASSES = [
  ['°c', ['°c', 'graus', 'grau']], ['%', ['%', 'por cento']], ['cm', ['cm']], ['mm', ['mm']], ['l', ['l', 'litros', 'litro']],
  ['ml', ['ml']], ['kg', ['kg']], ['g', ['g']], ['min', ['min', 'minuto', 'minutos']], ['h', ['h', 'hora', 'horas']],
  ['dia', ['dia', 'dias']], ['mes', ['mes', 'meses']], ['ano', ['ano', 'anos']], ['vez', ['vez', 'vezes', 'x', '×']]
];
const CLASSE_DE = new Map(); for (const [c, vs] of CLASSES) for (const v of vs) CLASSE_DE.set(v, c);
const UNI = '(°\\s*c|por cento|%|cm|mm|ml|kg|litros?|l|g|minutos?|min|horas?|h|dias?|meses|mes|anos?|vezes|vez|x|×)';
const NUM = '[+-]?\\d+(?:[.,]\\d+)?';
const valorNorm = v => String(v).replace(/^[+-]/, '').replace(',', '.').replace(/^0+(?=\d)/, '');
const unidadeNorm = u => CLASSE_DE.get(u.replace(/\s+/g, '')) || CLASSE_DE.get(u) || u;

/** Números com unidade ("7 °C", "2 a 8 °C", "15 cm", "12 L", "2× por dia"), como {valor, unidade}. */
const EXTENSO = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30 };
const comDigitos = t => t.replace(/\b(um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta)\s+(?=(?:vezes|vez|dias?|meses|mes|anos?|horas?|minutos?|litros?)\b)/g, (_, w) => EXTENSO[w] + ' ');

export function numerosComUnidade(texto) {
  const t = comDigitos(normalizar(texto)), achados = new Map();
  const add = (v, u) => achados.set(valorNorm(v) + '|' + unidadeNorm(u), { valor: valorNorm(v), unidade: unidadeNorm(u) });
  const faixa = new RegExp(`(?<![\\p{L}\\d.,])(${NUM})\\s*(?:a|e|ate|-)\\s*(${NUM})\\s*${UNI}(?![\\p{L}])`, 'gu');
  for (const m of t.matchAll(faixa)) { add(m[1], m[3]); add(m[2], m[3]); }
  const simples = new RegExp(`(?<![\\p{L}\\d.,])(${NUM})\\s*${UNI}(?![\\p{L}])`, 'gu');
  for (const m of t.matchAll(simples)) add(m[1], m[2]);
  return [...achados.values()];
}

/** Referências do tipo 197/2017 ou 351/2025 (norma/ano). */
export function referenciasDeNorma(texto) {
  return [...new Set((normalizar(texto).match(/(?<![\d/])\d{1,4}\/\d{4}(?![\d/])/g) || []))];
}

const QUALIFICADORES = ['anual', 'mensal', 'semanal', 'diari', 'trimestral', 'semestral'];
/** Palavras de frequência ("anualmente", "diariamente"...) que o portal usa e que merecem página própria: errar a frequência muda a conduta. */
export function qualificadoresDe(texto) {
  const w = normalizar(texto).match(/[a-z]+/g) || [];
  return [...new Set(QUALIFICADORES.filter(q => w.some(x => x.startsWith(q))))];
}
/** O qualificador aparece na página, perto de pelo menos 3 palavras do trecho (e não em outro assunto)? */
function temQualificador(norm, q, palavrasDoTrecho) {
  const re = new RegExp(`(?<![a-z])${q}[a-z]*`, 'g');
  let m;
  while ((m = re.exec(norm))) {
    if (!palavrasDoTrecho) return true;
    const janela = norm.slice(Math.max(0, m.index - 220), m.index + 220);
    const palavrasJanela = new Set((janela.match(/[a-z]+/g) || []).map(w => (w.length >= 7 ? w.slice(0, 6) : (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))));
    let comuns = 0; for (const w of palavrasDoTrecho) if (!w.startsWith(q.slice(0, 5)) && palavrasJanela.has(w)) comuns++;
    if (comuns >= 3) return true;
  }
  return false;
}

export const chaveNumero = n => `${n.valor}|${n.unidade}`;

/** A norma "197/2017" está na página? Vale a forma escrita ou o número e o ano na mesma frase. */
export function paginaTemNorma(paginaNorm, ref) {
  if (paginaNorm.includes(ref)) return true;
  const [n, ano] = ref.split('/');
  return new RegExp(`(?<![\\d/])${n}(?![\\d/])[^.;]{0,60}?(?<!\\d)${ano}(?!\\d)`).test(paginaNorm);
}

// --- páginas do manual --------------------------------------------------------------------------
/** Texto do manual com uma página por bloco (separador \f, como o pdftotext). */
const dividirFrases = t => t.split(/(?<=[.!?;:])\s+|\s•\s|\s[-–]\s(?=[A-ZÀ-Ý])/u).map(x => x.trim()).filter(x => x.length > 12);
export function prepararManual(textoComFormFeed) {
  return String(textoComFormFeed).split('\f').map(bruto => {
    const limpo = limparPagina(bruto);
    const frases = dividirFrases(limpo).map(f => palavrasDeConteudo(f));
    const janelas = frases.map((f, i) => (i + 1 < frases.length ? new Set([...f, ...frases[i + 1]]) : f));   // cada frase sozinha ou junto da seguinte
    return { norm: normalizar(limpo), janelas: [...frases, ...janelas], palavras: palavrasDeConteudo(limpo), numeros: new Set(numerosComUnidade(limpo).map(chaveNumero)), refs: new Set(referenciasDeNorma(limpo)) };
  });
}

/** "57, 80" -> [57, 80]; "29-31" -> [29, 30, 31]. */
export function paginasDe(p) {
  const out = [];
  for (const parte of String(p ?? '').split(/[;,]/)) {
    const m = parte.trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = a; i <= b && i - a < 20; i++) out.push(i);
  }
  return [...new Set(out)];
}

const uniao = (paginas, campo) => { const s = new Set(); for (const p of paginas) for (const x of p[campo]) s.add(x); return s; };
const cobertura = (itens, conjunto) => { if (!itens.size) return null; let n = 0; for (const x of itens) if (conjunto.has(x)) n++; return n / itens.size; };

/** Sequências de 3 palavras consecutivas do texto que aparecem, na mesma ordem, no texto das páginas. */
export function sequencias(texto, normPaginas, n = 3) {
  const w = (normalizar(texto).match(/[a-z0-9]+/g) || []);
  const blocos = []; for (let i = 0; i + n <= w.length; i++) blocos.push(w.slice(i, i + n).join(' '));
  if (!blocos.length) return null;
  const alvo = (normPaginas.match(/[a-z0-9]+/g) || []).join(' ');
  return blocos.filter(b => alvo.includes(b)).length / blocos.length;
}

const paginasCitadasMaisVizinhas = ps => [...new Set(ps.flatMap(n => [n - 1, n + 1]))].filter(n => !ps.includes(n));

/** Para cada frase do portal, a melhor semelhança com uma frase (ou duas seguidas) das páginas citadas; vale a pior frase. */
export function melhorFrase(texto, paginas) {
  const frasesPortal = dividirFrases(String(texto).replace(/\s+/g, ' ')).map(f => palavrasDeConteudo(f)).filter(f => f.size >= 5);
  if (!frasesPortal.length) return null;
  const janelas = paginas.flatMap(p => p.janelas);
  let pior = 1;
  for (const f of frasesPortal) {
    let melhor = 0;
    for (const j of janelas) { let c = 0; for (const w of f) if (j.has(w)) c++; melhor = Math.max(melhor, c / f.size); }
    pior = Math.min(pior, melhor);
  }
  return pior;
}

/**
 * Compara um trecho do portal com as páginas citadas.
 * Devolve cobertura de palavras, números com unidade conferidos/faltando, referências de norma, e a melhor página do manual inteiro.
 */
export function avaliarTrecho(texto, paginasCitadas, manual, { deslocamento = 0, resumo = false } = {}) {
  const pg = n => manual[n + deslocamento];
  const citadas = paginasCitadas.map(pg).filter(Boolean);
  const vizinhas = [...new Set(paginasCitadas.flatMap(n => [n - 1, n + 1]))].filter(n => !paginasCitadas.includes(n)).map(pg).filter(Boolean);
  const palavras = palavrasDeConteudo(texto);
  const nums = numerosComUnidade(texto), refs = referenciasDeNorma(texto);
  const setP = uniao(citadas, 'palavras'), setN = uniao(citadas, 'numeros');
  const setPv = uniao([...citadas, ...vizinhas], 'palavras'), setNv = uniao([...citadas, ...vizinhas], 'numeros');
  const temRef = (lista, r) => lista.some(p => paginaTemNorma(p.norm, r));
  const faltandoNum = nums.filter(n => !setN.has(chaveNumero(n))), faltandoRef = refs.filter(r => !temRef(citadas, r));
  const normCitadas = citadas.map(p => p.norm).join(' ');
  const quals = resumo ? [] : qualificadoresDe(texto), qualFaltando = quals.filter(q => !temQualificador(normCitadas, q, palavras));
  const qualOnde = Object.fromEntries(qualFaltando.map(q => [q, manual.map((p, i) => (temQualificador(p.norm, q, palavras) ? i - deslocamento : -1)).filter(i => i >= 0)]));
  let melhor = { pagina: null, cobertura: 0 };
  manual.forEach((p, i) => { const c = cobertura(palavras, p.palavras) ?? 0; if (c > melhor.cobertura) melhor = { pagina: i - deslocamento, cobertura: c }; });
  return {
    palavras: cobertura(palavras, setP), palavrasComVizinhas: cobertura(palavras, setPv),
    sequencias: sequencias(texto, normCitadas),
    numeros: { total: nums.length, faltando: faltandoNum.map(chaveNumero), faltandoComVizinhas: faltandoNum.filter(n => !setNv.has(chaveNumero(n))).map(chaveNumero) },
    refs: { total: refs.length, faltando: faltandoRef, faltandoComVizinhas: faltandoRef.filter(r => !temRef([...citadas, ...vizinhas], r)) },
    onde: Object.fromEntries(faltandoNum.map(n => [chaveNumero(n), paginasCitadasMaisVizinhas(paginasCitadas).filter(q => pg(q) && pg(q).numeros.has(chaveNumero(n)))])),
    frase: resumo ? null : melhorFrase(texto, citadas),
    qualificadores: { total: quals.length, faltando: qualFaltando, onde: qualOnde }, nPalavras: palavras.size,
    melhorPagina: melhor, paginasEncontradas: citadas.length, caracteres: citadas.reduce((t, p) => t + p.norm.length, 0)
  };
}

/** Classificação usada no relatório. */
export function classificar(a, { resumo = false } = {}) {
  if (!a.paginasEncontradas) return { nivel: 'sem-pagina', motivo: 'página citada não existe no texto do manual' };
  const nFalta = a.numeros.faltando.length + a.refs.faltando.length, nFaltaViz = a.numeros.faltandoComVizinhas.length + a.refs.faltandoComVizinhas.length;
  const pal = a.palavras ?? 1, seq = a.sequencias ?? 1;
  const temNumero = a.numeros.total + a.refs.total > 0;
  const qf = a.qualificadores.faltando;
  if (nFalta === 0 && qf.length) return { nivel: 'rever', motivo: `a palavra “${qf.join('”, “')}” não aparece na página citada` };
  if (nFalta === 0 && resumo) return { nivel: 'confirmado', motivo: '' };   // o resumo reúne várias páginas: só se conferem os números
  if (nFalta === 0 && (pal >= 0.6 || seq >= 0.4 || (temNumero && pal >= 0.4))) return { nivel: 'confirmado', motivo: '' };
  if (nFalta === 0 && a.caracteres < 900) return { nivel: 'figura', motivo: 'a página citada é quase só figura (pouco texto): conferir olhando o manual' };
  if (nFalta > 0 && nFaltaViz === 0) return { nivel: 'rever', motivo: 'número ou norma só aparece na página vizinha: pode ser erro de página' };
  if (nFalta > 0) return { nivel: 'divergente', motivo: 'número ou norma do portal não aparece nas páginas citadas: ' + [...a.numeros.faltando, ...a.refs.faltando].join(', ') };
  if (pal < 0.3) return { nivel: 'divergente', motivo: 'quase nenhuma palavra em comum com a página citada' };
  return { nivel: 'rever', motivo: 'o texto foi reescrito: poucas palavras em comum com a página citada' };
}
