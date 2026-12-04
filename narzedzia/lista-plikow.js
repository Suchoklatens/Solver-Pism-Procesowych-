#!/usr/bin/env node
// Lista plików, których aplikacja potrzebuje w przeglądarce. Wynik trafia do web/pliki.json; z tego pliku
// service worker (sw.js) bierze listę do zapamiętania, żeby strona i solver działały bez sieci.
//
//   node narzedzia/lista-plikow.js             zapisuje web/pliki.json
//   node narzedzia/lista-plikow.js --sprawdz   kończy błędem, gdy web/pliki.json jest nieaktualny
//
// Uruchom po dodaniu, usunięciu albo przeniesieniu pliku w web/, silnik/, prawo/, rozbior/, formalne/, sprawa/,
// biblioteka/, przyklady/ albo vendor/. Pilnuje tego test/web-pliki.test.js.
//
// Zasady:
// - web/: wszystko; index.html i manifest.webmanifest;
// - silnik/, prawo/, rozbior/, formalne/, sprawa/: pliki .js i .lp, poza tymi, które działają tylko w Node
//   (zaczynają się od „#!”, importują „node:…” albo pakiet npm po nazwie);
// - biblioteka/*.json, przyklady/**/*.json;
// - vendor/: solver w wersji jednowątkowej (bez clingo-mt.*, bo strona nie jest izolowana), pdf.js i fonty.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';

export const KORZEN = fileURLToPath(new URL('../', import.meta.url));
export const PLIK_LISTY = 'web/pliki.json';

const KATALOGI_KODU = ['silnik', 'prawo', 'rozbior', 'formalne', 'sprawa'];
const KATALOGI_DANYCH = ['biblioteka', 'przyklady'];

async function pliki(katalog, korzen) {
  const wynik = [];
  let wpisy;
  try { wpisy = await readdir(join(korzen, katalog), { withFileTypes: true }); } catch { return wynik; }
  for (const w of wpisy) {
    if (w.name.startsWith('.')) continue;
    const sciezka = `${katalog}/${w.name}`;
    if (w.isDirectory()) wynik.push(...await pliki(sciezka, korzen));
    else if (w.isFile()) wynik.push(sciezka);
  }
  return wynik;
}

/** Importy statyczne i dynamiczne z dosłowną ścieżką: [specyfikator, …]. */
export function importy(kod) {
  const bezKomentarzy = kod.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
  const znalezione = new Set();
  for (const m of bezKomentarzy.matchAll(/(?:^|[\s;])(?:import|export)\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]/g)) znalezione.add(m[1]);
  for (const m of bezKomentarzy.matchAll(/\bimport\(\s*['"]([^'"]+)['"]\s*\)/g)) znalezione.add(m[1]);
  return [...znalezione];
}

/** Plik działa tylko w Node: skrypt wiersza poleceń, import „node:…” albo pakietu npm po nazwie. */
export function tylkoNode(kod) {
  if (kod.startsWith('#!')) return true;
  return importy(kod).some((s) => s.startsWith('node:') || !/^(\.{0,2}\/|https?:)/.test(s));
}

export async function zbierzPliki(korzen = KORZEN) {
  const powloka = new Set(['index.html', 'manifest.webmanifest', PLIK_LISTY]);
  for (const p of await pliki('web', korzen)) powloka.add(p);
  for (const katalog of KATALOGI_KODU) {
    for (const p of await pliki(katalog, korzen)) {
      if (p.endsWith('.lp')) { powloka.add(p); continue; }
      if (!p.endsWith('.js')) continue;
      if (!tylkoNode(await readFile(join(korzen, p), 'utf8'))) powloka.add(p);
    }
  }
  for (const katalog of KATALOGI_DANYCH) for (const p of await pliki(katalog, korzen)) if (p.endsWith('.json')) powloka.add(p);

  const biblioteki = new Set();
  for (const p of await pliki('vendor', korzen)) {
    const nazwa = p.split('/').at(-1);
    if (p.startsWith('vendor/clingo-wasm/') && (/\.js$/.test(nazwa) || nazwa === 'clingo.wasm') && !nazwa.startsWith('clingo-mt')) biblioteki.add(p);
    if (p.startsWith('vendor/pdfjs/') && /\.mjs$/.test(nazwa)) biblioteki.add(p);
    if (p.startsWith('vendor/fonty/') && /\.(woff2|css)$/.test(nazwa)) biblioteki.add(p);
  }
  const porzadek = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return { powloka: [...powloka].sort(porzadek), biblioteki: [...biblioteki].sort(porzadek) };
}

export const jakoJson = (lista) => `${JSON.stringify({
  opis: 'Pliki aplikacji do pracy offline. Plik wytwarza narzedzia/lista-plikow.js; nie zmieniaj go ręcznie.',
  ...lista,
}, null, 2)}\n`;

const uruchomionyWprost = process.argv[1] && relative(fileURLToPath(import.meta.url), process.argv[1]) === '';
if (uruchomionyWprost) {
  const nowy = jakoJson(await zbierzPliki());
  const cel = join(KORZEN, ...PLIK_LISTY.split('/'));
  if (process.argv.includes('--sprawdz')) {
    const stary = await readFile(cel, 'utf8').catch(() => '');
    if (stary !== nowy) {
      console.error(`${PLIK_LISTY} jest nieaktualny. Uruchom: node narzedzia/lista-plikow.js`);
      process.exit(1);
    }
    console.log(`${PLIK_LISTY} jest aktualny.`);
  } else {
    await writeFile(cel, nowy);
    const lista = JSON.parse(nowy);
    console.log(`Zapisano ${PLIK_LISTY.split('/').join(sep)}: ${lista.powloka.length} plików aplikacji, ${lista.biblioteki.length} plików bibliotek.`);
  }
}
