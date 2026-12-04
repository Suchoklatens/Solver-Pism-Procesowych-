#!/usr/bin/env node
// Prosty serwer plików do pracy lokalnej: npm start, potem http://localhost:8080
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const korzen = fileURLToPath(new URL('../', import.meta.url));
const TYPY = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.lp': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};
const port = Number(process.env.PORT ?? 8080);

createServer(async (zadanie, odpowiedz) => {
  const sciezka = normalize(decodeURIComponent(new URL(zadanie.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  const plik = join(korzen, sciezka.endsWith('/') ? `${sciezka}index.html` : sciezka);
  if (!plik.startsWith(korzen)) { odpowiedz.writeHead(403).end(); return; }
  try {
    const dane = await readFile(plik);
    odpowiedz.writeHead(200, { 'content-type': TYPY[extname(plik)] ?? 'application/octet-stream' }).end(dane);
  } catch {
    odpowiedz.writeHead(404).end('Nie ma takiego pliku.');
  }
}).listen(port, () => console.log(`Solverito: http://localhost:${port}`));
