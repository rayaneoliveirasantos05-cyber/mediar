import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RAIZ } from '../helpers/servidor.mjs';
import { classificarResposta, coletarLinks, verificarUm } from '../../tools/verificar-links.mjs';

const html = readFileSync(resolve(RAIZ, 'index.html'), 'utf8');
const resposta = (status, extra = {}) => ({ status, redirected: false, url: 'https://x.gov.br/a', ...extra });

describe('verificador de links', () => {
  test('classifica os códigos HTTP', () => {
    assert.equal(classificarResposta({ status: 200 }).resultado, 'ok');
    assert.equal(classificarResposta({ status: 206 }).resultado, 'ok');
    assert.equal(classificarResposta({ status: 200, redirecionou: true }).resultado, 'redirecionado');
    assert.equal(classificarResposta({ status: 403 }).resultado, 'bloqueado');
    assert.equal(classificarResposta({ status: 404 }).resultado, 'quebrado');
    assert.equal(classificarResposta({ status: 410 }).resultado, 'quebrado');
    assert.equal(classificarResposta({ status: 503 }).resultado, 'instável');
    assert.equal(classificarResposta({ erro: 'ENOTFOUND' }).resultado, 'sem resposta');
  });
  test('coleta os links do Arquivo, dos avisos e do manual, sem repetir', () => {
    const c = JSON.parse(readFileSync(resolve(RAIZ, 'conteudo.json'), 'utf8')); const links = coletarLinks(c, html);
    assert.equal(new Set(links.map(l => l.url)).size, links.length);
    assert.ok(links.length >= 20);   // 22 em 30/11/2026, depois que 12 documentos de outros temas saíram do Arquivo assert.ok(links.every(l => /^https:\/\//.test(l.url) && l.usos.length));
    assert.ok(links.some(l => /Manual de Rede de Frio/.test(l.usos.join())));
  });
  test('quando o servidor erra no HEAD, tenta o GET antes de dar o link como quebrado', async () => {
    const chamadas = []; const fetchImpl = async (u, o) => { chamadas.push(o.method); return o.method === 'HEAD' ? resposta(405) : resposta(200); };
    assert.equal((await verificarUm('https://x.gov.br/a', { fetchImpl, tentativas: 1 })).resultado, 'ok'); assert.deepEqual(chamadas, ['HEAD', 'GET']);
  });
  test('404 confirmado pelo GET é link quebrado; erro de rede é “sem resposta”', async () => {
    assert.equal((await verificarUm('https://x.gov.br/a', { fetchImpl: async () => resposta(404), tentativas: 1 })).resultado, 'quebrado');
    assert.equal((await verificarUm('https://x.gov.br/a', { fetchImpl: async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }); }, tentativas: 1 })).resultado, 'sem resposta');
  });
  test('erro 5xx é tentado de novo e pode se recuperar', async () => {
    let n = 0; const fetchImpl = async () => (++n < 2 ? resposta(503) : resposta(200));
    const r = await verificarUm('https://x.gov.br/a', { fetchImpl, tentativas: 2 }); assert.equal(r.resultado, 'ok'); assert.equal(n, 2);
  });
});

describe('filtro de dados pessoais do campo de perguntas (expressão do index.html)', () => {
  const PII = new Function('return ' + /const PII=(\/.*\/);/.exec(html)[1])();
  test('barra CPF, cartão do SUS e telefone', () => {
    for (const t of ['CPF 123.456.789-09', 'cpf 12345678909', 'cartão 898001234567890', 'ligue (88) 99999-9999', 'tel 88999999999', 'zap 88 99999-9999']) assert.ok(PII.test(t), `deveria barrar: ${t}`);
  });
  test('deixa passar texto comum e números de norma', () => {
    for (const t of ['A temperatura deve ficar entre 2 °C e 8 °C', 'RDC nº 197/2017, art. 5º', 'No manual, página 118, item 3', 'Preciso de 12 caixas térmicas de 12 litros']) assert.ok(!PII.test(t), `não deveria barrar: ${t}`);
  });
});
