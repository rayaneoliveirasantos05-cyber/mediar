import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ } from '../helpers/servidor.mjs';
import { validar, conhecidoDoSite } from '../../tools/validar-conteudo.mjs';
import { coletarItens } from '../../tools/lib/conteudo.mjs';

const html = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
const site = conhecidoDoSite(html);
const real = () => JSON.parse(readFileSync(resolve(RAIZ, 'conteudo.json'), 'utf8'));
const erros = c => validar(c, site).filter(x => x.nivel === 'ERRO').map(x => `${x.onde}: ${x.msg}`);
const comMudanca = fn => { const c = real(); fn(c); return erros(c); };

describe('validação do conteudo.json', () => {
  test('o site conhece os ícones e as visualizações', () => { assert.ok(site.icones.includes('termometro') && site.icones.includes('energia')); assert.deepEqual(site.viz.sort(), ['caixa', 'camara', 'energia', 'excursao', 'faixa', 'perdas', 'registro']); });
  test('o conteudo.json publicado não tem nenhum erro', () => assert.deepEqual(erros(real()), []));
  test('detecta opção correta fora do intervalo', () => assert.match(comMudanca(c => { c.enigmas[0].correta = 9; }).join(), /correta/));
  test('detecta link sem https', () => { assert.match(comMudanca(c => { c.arquivo[0].link = 'http://x.gov.br/a'; }).join(), /https/); assert.match(comMudanca(c => { c.avisos[0].link = 'javascript:alert(1)'; }).join(), /https/); });
  test('detecta id repetido', () => assert.match(comMudanca(c => { c.arquivo[1].id = c.arquivo[0].id; }).join(), /id repetido/));
  test('detecta status e sala inválidos', () => { assert.match(comMudanca(c => { c.arquivo[0].status = 'ok'; }).join(), /status/); assert.match(comMudanca(c => { c.arquivo[0].sala = 'cozinha'; }).join(), /sala/); });
  test('documento “vigente” exige a data da conferência', () => assert.match(comMudanca(c => { c.arquivo[0].status = 'vigente'; c.arquivo[0].conferencia = ''; }).join(), /conferência/));
  test('detecta página inválida e cartão com partes faltando', () => {
    assert.match(comMudanca(c => { c.mods[0].pontos[0].p = 'sessenta'; }).join(), /página inválida/);
    assert.match(comMudanca(c => { c.cartoes[0].itens[0] = '2 a 8 °C || faixa'; }).join(), /3 partes/);
  });
  test('detecta cor, ícone e visualização desconhecidos', () => { assert.match(comMudanca(c => { c.mods[0].cor = 'rosa'; }).join(), /cor inválida/); assert.match(comMudanca(c => { c.mods[0].icone = 'foguete'; }).join(), /ícone/); assert.match(comMudanca(c => { c.mods[0].viz = 'mapa'; }).join(), /visualização/); });
  test('detecta configuração inválida', () => { assert.match(comMudanca(c => { c.config.planilha = 'curto'; }).join(), /planilha/); assert.match(comMudanca(c => { c.config.formEscuta = 'http://forms.gle/x'; }).join(), /https/); });
  test('seção ausente', () => assert.match(comMudanca(c => { delete c.faq; }).join(), /faq/));
  test('a lista de trechos com página cobre estações, cartões, jogo e visualizações', () => {
    const itens = coletarItens(real(), html); const secoes = new Set(itens.map(i => i.secao));
    assert.deepEqual([...secoes].sort(), ['Cartão', 'Estação', 'Jogo', 'Visualização']);
    assert.ok(itens.length >= 120, `esperava ao menos 120 trechos, achei ${itens.length}`);
    assert.ok(itens.every(i => i.paginas.length > 0), 'todo trecho deveria citar página: ' + itens.filter(i => !i.paginas.length).map(i => i.id));
  });
});
