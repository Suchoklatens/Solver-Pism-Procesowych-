#!/usr/bin/env node
// Kopiuje biblioteki przeglądarkowe z node_modules do vendor/, żeby strona działała
// na GitHub Pages bez kroku budowania. Uruchom po zmianie wersji: npm run vendor
import { cp, mkdir, readdir, rm, writeFile, readFile } from 'node:fs/promises';

const korzen = new URL('../', import.meta.url);
const z = (sciezka) => new URL(sciezka, korzen);

async function wersja(pakiet) {
  return JSON.parse(await readFile(z(`node_modules/${pakiet}/package.json`), 'utf8')).version;
}

// clingo-wasm: cały katalog dist bez plików typów
await rm(z('vendor/clingo-wasm/'), { recursive: true, force: true });
await mkdir(z('vendor/clingo-wasm/'), { recursive: true });
for (const plik of await readdir(z('node_modules/clingo-wasm/dist/'))) {
  if (plik.endsWith('.d.ts') || plik.includes('.node.')) continue;
  await cp(z(`node_modules/clingo-wasm/dist/${plik}`), z(`vendor/clingo-wasm/${plik}`));
}
await cp(z('node_modules/clingo-wasm/LICENSE'), z('vendor/clingo-wasm/LICENSE'));
await writeFile(z('vendor/clingo-wasm/WERSJA'), `clingo-wasm ${await wersja('clingo-wasm')} (npm), https://github.com/domoritz/clingo-wasm, Apache-2.0\n`);

// pdf.js: biblioteka i jej worker
await rm(z('vendor/pdfjs/'), { recursive: true, force: true });
await mkdir(z('vendor/pdfjs/'), { recursive: true });
for (const plik of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  await cp(z(`node_modules/pdfjs-dist/build/${plik}`), z(`vendor/pdfjs/${plik}`));
}
await cp(z('node_modules/pdfjs-dist/LICENSE'), z('vendor/pdfjs/LICENSE'));
await writeFile(z('vendor/pdfjs/WERSJA'), `pdfjs-dist ${await wersja('pdfjs-dist')} (npm), https://github.com/mozilla/pdf.js, Apache-2.0\n`);

console.log('vendor/ odświeżony.');
