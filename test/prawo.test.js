// Testy portu polish-law-checker (MIT). Przypadki i dane testowe pochodzą z tests/test_eli.py
// oraz tests/fixtures tamtego repozytorium; patrz ZRODLA.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Problem, parseEli, parseArtykul, dataPolska, granicaObwieszczenia, dzu } from '../prawo/adresy.js';
import { cytowania } from '../prawo/cytowania.js';
import { artykulZHtml, obwieszczenieZHtml, naglowkiZHtml, pobliskie } from '../prawo/html.js';
import { utworzKlienta, najnowszyTj, jestTekstemJednolitym } from '../prawo/eli.js';

const plik = (nazwa) => readFile(new URL(`./fixtures/${nazwa}`, import.meta.url), 'utf8');

test('adresy aktów w różnych zapisach', () => {
  for (const zapis of ['DU/2026/795', 'du/2026/0795', '2026/795', 'Dz. U. z 2026 r. poz. 795',
    'Dz.U. 2026 poz. 795', '(t.j. Dz. U. z 2026 r., poz. 795 z późn. zm.)']) {
    assert.equal(parseEli(zapis), 'DU/2026/795', zapis);
  }
  assert.equal(parseEli('M.P. z 2024 r. poz. 12'), 'MP/2024/12');
  assert.throws(() => parseEli('art. 415 k.c.'), Problem);
  assert.equal(dzu('DU/2026/795'), 'Dz. U. z 2026 r. poz. 795');
});

test('numery artykułów, także z indeksem górnym', () => {
  assert.deepEqual(parseArtykul('415'), ['415', null]);
  assert.deepEqual(parseArtykul('art. 13b'), ['13b', null]);
  for (const zapis of ['449^1', '449¹', '449[1]', '449_1', 'Art. 449^1.']) assert.deepEqual(parseArtykul(zapis), ['449', '1'], zapis);
  assert.deepEqual(parseArtykul('647¹'), ['647', '1']);
  assert.deepEqual(parseArtykul('4491'), ['4491', null]); // zgubiony indeks zostaje tak, jak wpisano
  assert.throws(() => parseArtykul('§ 2'), Problem);
});

test('daty z obwieszczeń', () => {
  assert.equal(dataPolska('na dzień 19 maja 2026 r.'), '2026-05-19');
  assert.deepEqual(granicaObwieszczenia('z uwzględnieniem stanu prawnego na dzień 19 maja 2026 r. oraz'), ['2026-05-19', null]);
  assert.deepEqual(granicaObwieszczenia('oraz zmian wynikających z przepisów ogłoszonych przed dniem 5 grudnia 2023 r.'), [null, '2023-12-05']);
});

test('HTML: artykuł z ustępami i przypisem', async () => {
  const { linie, przypisy, jednostka } = artykulZHtml(await plik('consolidated.html'), '7', null);
  assert.equal(jednostka, 'arti_7');
  assert.equal(linie[0], 'Art. 7.');
  assert.equal(linie[1], '1. W transakcjach handlowych wierzycielowi przysługują odsetki, jeżeli:');
  assert.equal(linie[2], '1) wierzyciel spełnił swoje świadczenie;');
  assert.equal(linie.at(-1), '2. Termin zapłaty nie może przekraczać 60 dni.');
  assert.deepEqual(przypisy, [['1)', 'W brzmieniu ustalonym przez art. 2 ustawy przykładowej.']]);
});

test('HTML: artykuł cytowany w obwieszczeniu nie jest artykułem aktu', async () => {
  const { linie, jednostka } = artykulZHtml(await plik('consolidated.html'), '13', null);
  assert.equal(jednostka, 'titl_I-arti_13');
  assert.match(linie[1], /Postanowienia umowy/);
});

test('HTML: artykuł z indeksem górnym', async () => {
  const { linie } = artykulZHtml(await plik('consolidated.html'), '300', '1');
  assert.deepEqual(linie, ['Art. 300[1]. Spółka, o której mowa w art. 300[2], może być utworzona przez jedną osobę.']);
});

test('HTML: treść obwieszczenia i podpowiedź zgubionego indeksu', async () => {
  const html = await plik('consolidated.html');
  const obwieszczenie = obwieszczenieZHtml(html).join(' ');
  assert.match(obwieszczenie, /ogłoszonych przed dniem 5 grudnia 2023 r\./);
  assert.doesNotMatch(obwieszczenie, /Postanowienia umowy/);
  assert.equal(artykulZHtml(html, '3001', null), null);
  assert.deepEqual(pobliskie(naglowkiZHtml(html), '3001', null)[1], ['Art. 300[1]']);
});

test('powołania przepisów w projekcie pisma', async () => {
  const znalezione = cytowania(await plik('draft.md')).map((c) => `${c.rodzaj}|${c.tekst}`);
  for (const oczekiwane of [
    'artykul|art. 7 ust. 1', 'dziennik|Dz. U. z 2022 r. poz. 893', 'artykul|art. 481 § 1', 'akt|k.c.',
    'artykul|art. 4491', 'artykul|art. 449¹ § 2', 'paragraf|§ 3 ust. 2',
  ]) assert.ok(znalezione.includes(oczekiwane), oczekiwane);
  assert.ok(!znalezione.some((z) => z.startsWith('paragraf|§ 1'))); // to część „art. 481 § 1”
});

test('klient ELI: wybiera najnowszy tekst jednolity i czyta z niego artykuł', async () => {
  const html = await plik('consolidated.html');
  const odpowiedzi = {
    '/acts/DU/2013/403': { title: 'Ustawa przykładowa', status: 'akt posiada tekst jednolity', inForce: 'IN_FORCE', textHTML: true,
      references: { 'Inf. o tekście jednolitym': [{ id: 'DU/2019/118' }, { id: 'DU/2023/1790' }, { id: 'DU/2021/424' }] } },
    '/acts/DU/2023/1790': { title: 'Obwieszczenie w sprawie ogłoszenia jednolitego tekstu ustawy przykładowej', textHTML: true },
  };
  const zadania = [];
  const fetch = async (url) => {
    const sciezka = url.replace('https://api.sejm.gov.pl/eli', '');
    zadania.push(sciezka);
    if (sciezka === '/acts/DU/2023/1790/text.html') return { ok: true, status: 200, text: async () => html };
    if (odpowiedzi[sciezka]) return { ok: true, status: 200, json: async () => odpowiedzi[sciezka] };
    return { ok: false, status: 404 };
  };
  const klient = utworzKlienta({ fetch, przerwaMs: 1 });

  assert.equal(najnowszyTj(odpowiedzi['/acts/DU/2013/403']), 'DU/2023/1790');
  assert.equal(jestTekstemJednolitym(odpowiedzi['/acts/DU/2023/1790']), true);

  const art = await klient.artykul('Dz. U. z 2013 r. poz. 403', 'art. 7');
  assert.equal(art.przeczytany, 'DU/2023/1790');
  assert.equal(art.znaleziony, true);
  assert.equal(art.tekst.at(-1), '2. Termin zapłaty nie może przekraczać 60 dni.');

  const brak = await klient.artykul('DU/2013/403', '3001');
  assert.equal(brak.znaleziony, false);
  assert.deepEqual(brak.mozeChodziloO, ['Art. 300[1]']);
  assert.equal(zadania.filter((z) => z.endsWith('text.html')).length, 1); // tekst pobrany raz

  await assert.rejects(klient.artykul('DU/1999/1', '1'), Problem);
});
