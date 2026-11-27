import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { RAIZ } from '../helpers/servidor.mjs';

const node = (args, opcoes = {}) => spawnSync(process.execPath, args, { cwd: RAIZ, encoding: 'utf8', ...opcoes });

describe('ferramentas de linha de comando', () => {
  test('validar-conteudo: sai com 0 no conteudo.json real e com 1 num arquivo quebrado', () => {
    assert.equal(node(['tools/validar-conteudo.mjs']).status, 0);
    const pasta = mkdtempSync(join(tmpdir(), 'mediar-')); const quebrado = join(pasta, 'quebrado.json');
    const c = JSON.parse(readFileSync(resolve(RAIZ, 'conteudo.json'), 'utf8')); c.enigmas[0].correta = 99; writeFileSync(quebrado, JSON.stringify(c));
    const r = node(['tools/validar-conteudo.mjs', quebrado]); assert.equal(r.status, 1); assert.match(r.stdout, /correta/);
    writeFileSync(quebrado, '{ não é json'); assert.equal(node(['tools/validar-conteudo.mjs', quebrado]).status, 1);
  });
  test('atualizar-versao --verificar: sai com 0 quando a versão está em dia', () => {
    const r = node(['tools/atualizar-versao.mjs', '--verificar']); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /em dia/);
  });
  test('verificar-citacoes: gera o relatório em Markdown e CSV a partir de um manual (de mentira) em texto', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'mediar-')), manual = join(pasta, 'manual.txt');
    writeFileSync(manual, Array.from({ length: 224 }, (_, i) => `Página ${i}. A câmara refrigerada deve manter de 2°C a 8°C. `.repeat(20)).join('\f'));
    const r = node(['tools/verificar-citacoes.mjs', '--manual', manual, '--md', join(pasta, 'r.md'), '--csv', join(pasta, 'r.csv'), '--json', join(pasta, 'r.json')]);
    assert.equal(r.status, 0, r.stderr); assert.match(r.stderr, /citações: \d+ trechos/);
    assert.match(readFileSync(join(pasta, 'r.md'), 'utf8'), /Conferência automática das citações/);
    assert.ok(readFileSync(join(pasta, 'r.csv'), 'utf8').startsWith('﻿"id";'));
    assert.ok(JSON.parse(readFileSync(join(pasta, 'r.json'), 'utf8')).length >= 120);
    assert.equal(node(['tools/verificar-citacoes.mjs']).status, 2, 'sem manual, deve orientar e sair com 2');
  });
});
