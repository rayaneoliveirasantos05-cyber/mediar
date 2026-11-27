// Servidor estático mínimo para os testes: serve a pasta do site e permite trocar arquivos (conteudo.json, sw.js...)
// durante o teste, para simular edições, conteúdo malicioso ou uma versão nova do site.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

/** substituicoes: { '/conteudo.json': { corpo: string | () => string, tipo?: string } } */
export async function iniciarServidor({ substituicoes = {} } = {}) {
  const sub = new Map(Object.entries(substituicoes));
  // “teste do teste”: MEDIAR_INDEX_ALT=arquivo.html serve outra versão do index.html (por exemplo, a anterior à correção) para provar que o teste detecta o defeito
  if (process.env.MEDIAR_INDEX_ALT) sub.set('/index.html', { corpo: readFileSync(process.env.MEDIAR_INDEX_ALT, 'utf8') });
  const pedidos = [];
  const servidor = createServer(async (req, res) => {
    let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    pedidos.push(caminho);
    if (sub.has(caminho)) {
      const s = sub.get(caminho);
      res.writeHead(200, { 'content-type': s.tipo || TIPOS[extname(caminho)] || 'application/octet-stream', 'cache-control': 'no-store' });
      return res.end(typeof s.corpo === 'function' ? s.corpo() : s.corpo);
    }
    if (caminho.endsWith('/')) caminho += 'index.html';
    const arquivo = normalize(join(RAIZ, caminho));
    if (!arquivo.startsWith(RAIZ) || /node_modules|\.git\//.test(arquivo)) { res.writeHead(403); return res.end('proibido'); }
    try {
      const dados = await readFile(arquivo);
      res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(dados);
    } catch { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('não encontrado'); }
  });
  await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
  const { port } = servidor.address();
  return {
    url: `http://127.0.0.1:${port}`,
    pedidos,
    substituir: (caminho, item) => sub.set(caminho, item),
    fechar: () => new Promise(ok => { servidor.closeAllConnections?.(); servidor.close(ok); })
  };
}
