#!/usr/bin/env node
// Calcula a versão do cache do service worker (sw.js) a partir do conteúdo dos arquivos que ele guarda.
//   node tools/atualizar-versao.mjs             grava a versão nova em sw.js
//   node tools/atualizar-versao.mjs --verificar só confere (sai com erro se estiver desatualizada)
// O conteudo.json fica de fora de propósito: ele é lido "rede primeiro" e pode mudar sem trocar a versão.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const swPath = resolve(raiz, 'sw.js');
const sw = readFileSync(swPath, 'utf8');

export function listaDeArquivos(texto) {
  const bloco = texto.match(/const ARQUIVOS = \[([\s\S]*?)\];/);
  if (!bloco) throw new Error('não achei a lista ARQUIVOS em sw.js');
  return [...bloco[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
}

export function calcularVersao(texto, base = raiz) {
  const estaticos = listaDeArquivos(texto).filter(f => f !== './' && f !== 'conteudo.json').sort();
  const h = createHash('sha256');
  for (const f of estaticos) { h.update(f + '\0'); h.update(readFileSync(resolve(base, f))); h.update('\0'); }
  h.update(texto.replace(/^const VERSAO = .*$/m, 'const VERSAO = "";'));   // o próprio sw.js, sem o número
  return 'mediar-' + h.digest('hex').slice(0, 10);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const versao = calcularVersao(sw);
  const atual = (sw.match(/^const VERSAO = '([^']*)';/m) || [])[1];
  if (process.argv.includes('--verificar')) {
    if (atual === versao) { console.log(`ok: versão do cache em dia (${versao})`); process.exit(0); }
    console.error(`ERRO: a versão do cache (${atual}) não acompanha os arquivos (deveria ser ${versao}).\nRode: npm run versao`);
    process.exit(1);
  }
  writeFileSync(swPath, sw.replace(/^const VERSAO = .*$/m, `const VERSAO = '${versao}';`));
  console.log(atual === versao ? `versão já estava em dia (${versao})` : `versão do cache: ${atual} -> ${versao}`);
}
