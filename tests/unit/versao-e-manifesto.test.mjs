import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdtempSync, cpSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { RAIZ } from '../helpers/servidor.mjs';
import { calcularVersao, listaDeArquivos } from '../../tools/atualizar-versao.mjs';

const sw = readFileSync(resolve(RAIZ, 'sw.js'), 'utf8');

describe('service worker', () => {
  test('a versão do cache acompanha o conteúdo dos arquivos (rode npm run versao se este teste falhar)', () => {
    assert.equal((sw.match(/^const VERSAO = '([^']*)';/m) || [])[1], calcularVersao(sw));
  });
  test('todos os arquivos guardados para uso offline existem', () => {
    for (const f of listaDeArquivos(sw)) assert.ok(f === './' || existsSync(resolve(RAIZ, f)), `sw.js guarda ${f}, que não existe`);
  });
  test('a versão muda quando o index.html muda, e não muda quando só o conteudo.json muda', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'mediar-versao-'));
    for (const f of listaDeArquivos(sw).filter(x => x !== './')) { cpSync(resolve(RAIZ, f), join(pasta, f), { recursive: true }); }
    const base = calcularVersao(sw, pasta);
    writeFileSync(join(pasta, 'conteudo.json'), '{"outro":"conteudo"}'); assert.equal(calcularVersao(sw, pasta), base);
    writeFileSync(join(pasta, 'index.html'), readFileSync(join(pasta, 'index.html'), 'utf8') + '\n<!-- mudou -->'); assert.notEqual(calcularVersao(sw, pasta), base);
  });
  test('o service worker só assume a nova versão quando a pessoa pede (mensagem ATUALIZAR)', () => {
    assert.ok(!/addEventListener\('install'[^\n]*skipWaiting/.test(sw), 'não pode haver skipWaiting automático na instalação');
    assert.match(sw, /tipo === 'ATUALIZAR'\) self\.skipWaiting\(\)/);
  });
});

describe('manifesto do aplicativo instalável', () => {
  const m = JSON.parse(readFileSync(resolve(RAIZ, 'manifest.webmanifest'), 'utf8'));
  test('campos necessários para instalar', () => {
    for (const k of ['id', 'name', 'short_name', 'start_url', 'scope', 'display', 'background_color', 'theme_color', 'lang']) assert.ok(m[k], `falta ${k}`);
    assert.equal(m.display, 'standalone'); assert.equal(m.lang, 'pt-BR');
  });
  test('ícones existem, nos tamanhos declarados, e há ícone maskable', () => {
    assert.ok(m.icons.some(i => i.purpose === 'maskable'), 'falta ícone maskable');
    for (const i of m.icons) {
      const arq = resolve(RAIZ, i.src); assert.ok(existsSync(arq), `ícone ${i.src} não existe`);
      const b = readFileSync(arq); const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
      assert.equal(`${w}x${h}`, i.sizes, `${i.src} deveria ter ${i.sizes}`);
    }
    assert.ok(m.icons.some(i => i.sizes === '192x192') && m.icons.some(i => i.sizes === '512x512'));
  });
});
