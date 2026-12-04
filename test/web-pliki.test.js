// Lista plików do pracy offline (web/pliki.json) musi być aktualna i zamknięta: każdy plik, który przeglądarka
// może pobrać z własnego adresu, jest na liście. Listę wytwarza narzedzia/lista-plikow.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { posix } from 'node:path';
import { zbierzPliki, jakoJson, importy, tylkoNode, PLIK_LISTY } from '../narzedzia/lista-plikow.js';

const korzen = new URL('../', import.meta.url);
const czytaj = (sciezka) => readFile(new URL(sciezka, korzen), 'utf8');
const lista = JSON.parse(await czytaj(PLIK_LISTY));
const wszystkie = new Set([...lista.powloka, ...lista.biblioteki]);

test('web/pliki.json jest aktualny (po zmianie plików: node narzedzia/lista-plikow.js)', async () => {
  assert.equal(await czytaj(PLIK_LISTY), jakoJson(await zbierzPliki()));
});

test('każdy import z pliku na liście prowadzi do pliku na liście', async () => {
  const braki = [];
  for (const plik of lista.powloka.filter((p) => p.endsWith('.js'))) {
    for (const spec of importy(await czytaj(plik))) {
      if (!/^\.{1,2}\//.test(spec)) { braki.push(`${plik}: import „${spec}” nie jest ścieżką względną`); continue; }
      const cel = posix.normalize(posix.join(posix.dirname(plik), spec));
      if (!wszystkie.has(cel)) braki.push(`${plik}: importuje ${cel}, którego nie ma na liście`);
    }
  }
  assert.deepEqual(braki, []);
});

test('pliki ładowane dynamicznie i pobierane przez fetch są na liście', async () => {
  const braki = [];
  const wymagany = (sciezka, skad) => { if (!wszystkie.has(sciezka)) braki.push(`${sciezka} (${skad})`); };

  // moduły ładowane przez web/moduly.js
  const moduly = await czytaj('web/moduly.js');
  const sciezki = [...moduly.matchAll(/sciezka:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(sciezki.length >= 8, 'web/moduly.js powinien wymieniać moduły w MODULY');
  // moduł, którego pliku jeszcze nie ma w repozytorium (powstaje równolegle), aplikacja pokazuje jako niedostępny
  const istnieje = (s) => access(new URL(s, korzen)).then(() => true, () => false);
  for (const s of sciezki) if (await istnieje(s)) wymagany(s, 'MODULY w web/moduly.js');
  for (const m of moduly.matchAll(/adres\('([^'`$]+)'\)/g)) wymagany(m[1], 'adres() w web/moduly.js');

  // reguły solvera i biblioteka (silnik/zasoby.js)
  const { PLIKI_REGUL } = await import('../silnik/sprawdz.js');
  for (const p of PLIKI_REGUL) wymagany(`silnik/${p}`, 'PLIKI_REGUL');
  wymagany('biblioteka/indeks.json', 'silnik/zasoby.js');
  for (const p of JSON.parse(await czytaj('biblioteka/indeks.json')).podstawy) wymagany(`biblioteka/${p.plik}`, 'biblioteka/indeks.json');

  // przykłady
  for (const p of JSON.parse(await czytaj('przyklady/indeks.json'))) wymagany(`przyklady/${p.plik}`, 'przyklady/indeks.json');

  // pliki wymienione w index.html i w manifeście
  const html = await czytaj('index.html');
  for (const m of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) wymagany(m[1], 'index.html');
  for (const i of JSON.parse(await czytaj('manifest.webmanifest')).icons) wymagany(i.src, 'manifest.webmanifest');

  // solver jednowątkowy i pdf.js
  for (const p of ['vendor/clingo-wasm/index.web.js', 'vendor/clingo-wasm/run.worker.js', 'vendor/clingo-wasm/clingo.js', 'vendor/clingo-wasm/clingo.wasm', 'vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs']) wymagany(p, 'vendor');
  assert.deepEqual(braki, []);
});

test('na liście nie ma plików działających tylko w Node', async () => {
  for (const plik of lista.powloka.filter((p) => p.endsWith('.js'))) {
    assert.equal(tylkoNode(await czytaj(plik)), false, plik);
  }
  for (const zakazany of ['silnik/node.js', 'silnik/cli.js', 'prawo/node.js', 'prawo/cli.js', 'rozbior/node.js', 'rozbior/cli.js', 'formalne/cli.js']) {
    assert.equal(wszystkie.has(zakazany), false, zakazany);
  }
});

test('sw.js bierze listę z web/pliki.json i nie buforuje cudzych adresów', async () => {
  const sw = await czytaj('sw.js');
  assert.match(sw, /const PLIK_LISTY = 'web\/pliki\.json'/);
  assert.match(sw, /url\.origin !== self\.location\.origin\) return/);
});
