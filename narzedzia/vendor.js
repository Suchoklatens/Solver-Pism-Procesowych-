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

// fonty (OFL-1.1, @fontsource): tylko zestawy łacińskie, żeby strona miała je bez sieci
const FONTY = [
  { pakiet: 'ibm-plex-sans', rodzina: 'IBM Plex Sans', wagi: [400, 500, 600] },
  { pakiet: 'ibm-plex-mono', rodzina: 'IBM Plex Mono', wagi: [400, 500] },
  { pakiet: 'newsreader', rodzina: 'Newsreader', wagi: [400, 500] },
];
const ZAKRESY = {
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
};
await rm(z('vendor/fonty/'), { recursive: true, force: true });
await mkdir(z('vendor/fonty/'), { recursive: true });
let css = '/* Wytwarza narzedzia/vendor.js z pakietów @fontsource (licencja OFL-1.1, pliki LICENSE-* obok). Nie zmieniaj ręcznie. */\n';
const opisy = [];
for (const { pakiet, rodzina, wagi } of FONTY) {
  for (const waga of wagi) {
    for (const [zestaw, zakres] of Object.entries(ZAKRESY)) {
      const plik = `${pakiet}-${zestaw}-${waga}-normal.woff2`;
      await cp(z(`node_modules/@fontsource/${pakiet}/files/${plik}`), z(`vendor/fonty/${plik}`));
      css += `@font-face{font-family:"${rodzina}";font-style:normal;font-display:swap;font-weight:${waga};src:url(${plik}) format("woff2");unicode-range:${zakres}}\n`;
    }
  }
  await cp(z(`node_modules/@fontsource/${pakiet}/LICENSE`), z(`vendor/fonty/LICENSE-${pakiet}`));
  opisy.push(`@fontsource/${pakiet} ${await wersja(`@fontsource/${pakiet}`)} (npm), OFL-1.1`);
}
await writeFile(z('vendor/fonty/fonty.css'), css);
await writeFile(z('vendor/fonty/WERSJA'), `${opisy.join('\n')}\n`);

console.log('vendor/ odświeżony.');
