import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normalizar, limparPagina, palavrasDeConteudo, numerosComUnidade, referenciasDeNorma, paginasDe, paginaTemNorma, prepararManual, avaliarTrecho, classificar, qualificadoresDe, chaveNumero } from '../../tools/lib/texto.mjs';

const chaves = t => numerosComUnidade(t).map(chaveNumero).sort();

describe('normalização e números', () => {
  test('normalizar tira acento, unifica grau e menos', () => {
    assert.equal(normalizar('Câmara −0,5 ºC'), 'camara -0,5 °c');
    assert.equal(normalizar('2 °C'), '2 °c');
  });
  test('limparPagina junta palavra partida no fim da linha', () => {
    assert.equal(limparPagina('monitora-\nmento da  temperatura'), 'monitoramento da temperatura');
  });
  test('números com unidade: faixa, decimal, extenso e unidades equivalentes', () => {
    assert.deepEqual(chaves('entre 2 a 8 °C'), ['2|°c', '8|°c']);
    assert.deepEqual(chaves('3 °C e 7 °C'), ['3|°c', '7|°c']);
    assert.deepEqual(chaves('abaixo de −0,5 °C'), ['0.5|°c']);
    assert.deepEqual(chaves('2× por dia'), ['2|vez']);
    assert.deepEqual(chaves('no mínimo duas vezes ao dia'), ['2|vez']);
    assert.deepEqual(chaves('por dois anos'), ['2|ano']);
    assert.deepEqual(chaves('capacidade de 12 litros'), chaves('capacidade mínima de 12 L'));
    assert.deepEqual(chaves('a cada 12 meses'), ['12|mes']);
    assert.deepEqual(chaves('15 cm de espaço'), ['15|cm']);
  });
  test('referências de norma', () => {
    assert.deepEqual(referenciasDeNorma('RDC nº 197/2017 e NT 351/2025'), ['197/2017', '351/2025']);
    assert.deepEqual(referenciasDeNorma('lote 12/05/2026'), []);   // data não é norma
  });
  test('“197/2017” vale também a forma escrita por extenso', () => {
    assert.equal(paginaTemNorma(normalizar('conforme a RDC n.º 197, de 26 de dezembro de 2017, que dispõe'), '197/2017'), true);
    assert.equal(paginaTemNorma(normalizar('a RDC n.º 430, de 8 de outubro de 2020'), '197/2017'), false);
  });
  test('páginas: lista, intervalo e lixo', () => {
    assert.deepEqual(paginasDe('57, 80'), [57, 80]);
    assert.deepEqual(paginasDe('29-31'), [29, 30, 31]);
    assert.deepEqual(paginasDe(''), []); assert.deepEqual(paginasDe('abc'), []);
  });
  test('palavras de conteúdo ignoram as comuns e aproximam plural e gênero', () => {
    const a = palavrasDeConteudo('Refrigeradores domésticos são proibidos'), b = palavrasDeConteudo('É proibido o refrigerador doméstico');
    for (const w of ['refrig', 'domest', 'proibi']) { assert.ok(a.has(w), w); assert.ok(b.has(w), w); }
  });
  test('qualificadores de frequência', () => {
    assert.deepEqual(qualificadoresDe('revisados no mínimo anualmente e diariamente'), ['anual', 'diari']);
    assert.deepEqual(qualificadoresDe('mantenha a porta fechada'), []);
  });
});

// manual de mentira (não é o texto do Ministério): duas páginas parecidas com o formato real
const manual = prepararManual([
  'Capa',
  'A câmara científica refrigerada armazena imunobiológicos entre 2°C e 8°C. O alarme deve ser programado entre 3°C e 7°C para dar margem de segurança. Mantenha 15 cm de espaço ao redor da câmara, longe da luz solar direta. Conforme a RDC n.º 197, de 26 de dezembro de 2017, a câmara é de uso exclusivo. '.repeat(6),
  'Registrar a temperatura no mapa de monitoramento no mínimo duas vezes ao dia, no início e ao final da jornada. Os registros ficam arquivados por no mínimo dois anos. O plano de contingência deve ser revisado anualmente. '.repeat(6),
  'Figura 12'
].join('\f'));
const avaliar = (texto, paginas) => { const a = avaliarTrecho(texto, paginas, manual); return { a, c: classificar(a) }; };

describe('conferência de um trecho contra a página citada (manual de mentira)', () => {
  test('trecho fiel é confirmado', () => assert.equal(avaliar('A câmara armazena imunobiológicos entre 2 °C e 8 °C, com alarme entre 3 °C e 7 °C.', [1]).c.nivel, 'confirmado'));
  test('número trocado é divergente', () => assert.equal(avaliar('Mantenha 25 cm de espaço ao redor da câmara.', [1]).c.nivel, 'divergente'));
  test('norma errada é divergente', () => assert.equal(avaliar('A câmara é de uso exclusivo (RDC nº 430/2020).', [1]).c.nivel, 'divergente'));
  test('frequência por extenso confere com “2×”', () => assert.equal(avaliar('Registrar 2× por dia, início e final da jornada.', [2]).c.nivel, 'confirmado'));
  test('número que está na página vizinha vira “rever” com a página sugerida', () => {
    const { a, c } = avaliar('Os registros ficam guardados por 2 anos no mínimo.', [1]);
    assert.equal(c.nivel, 'rever'); assert.deepEqual(a.onde['2|ano'], [2]);
  });
  test('palavra de frequência que a página não tem derruba o “confirmado”', () => {
    const { c } = avaliar('A câmara armazena imunobiológicos entre 2 °C e 8 °C e o plano de contingência é revisado anualmente.', [1]);
    assert.equal(c.nivel, 'rever'); assert.match(c.motivo, /anual/);
  });
  test('resumo só precisa dos números nas páginas reunidas', () => {
    const a = avaliarTrecho('Entre 2 °C e 8 °C, com alarme entre 3 °C e 7 °C, e registro duas vezes ao dia.', [1, 2], manual, { resumo: true });
    assert.equal(classificar(a, { resumo: true }).nivel, 'confirmado');
  });
  test('página que não existe no manual', () => assert.equal(avaliar('Qualquer coisa sobre a câmara refrigerada.', [99]).c.nivel, 'sem-pagina'));
  test('página quase só figura, com palavras que não batem, pede conferência no manual', () => assert.equal(avaliar('A câmara refrigerada armazena imunobiológicos com alarme de segurança.', [3]).c.nivel, 'figura'));
});
