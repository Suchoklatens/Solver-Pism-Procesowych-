// Testy portu części PDF z polish-law-checker (MIT). Strony testowe pochodzą z tests/test_eli.py
// tamtego repozytorium; patrz ZRODLA.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { podzielStrone, artykulZPdf, obwieszczenieZPdf, naglowkiZPdf, ulozLinie } from '../prawo/pdf.js';
import { pobliskie } from '../prawo/html.js';

// Cztery strony tekstu jednolitego: obwieszczenie cytuje „Art. 3.” ustawy zmieniającej, załącznik zaczyna się
// na stronie 2, przypis stoi u dołu strony 2, strona 3 otwiera się żywą paginą i pustą linią.
const STRONY = [
  'DZIENNIK USTAW\nPoz. 795\nOBWIESZCZENIE\n'
  + '1. ogłasza się jednolity tekst ustawy, z uwzględnieniem stanu prawnego na dzień 19 maja 2026 r.\n'
  + '2. Tekst jednolity nie obejmuje:\n'
  + '„Art. 3. Ustawa wchodzi w życie po upływie miesiąca od dnia ogłoszenia.”\n',
  'Dziennik Ustaw – 2 – Poz. 795\n \n'
  + 'Załącznik do obwieszczenia Marszałka Sejmu\n'
  + 'USTAWA\n'
  + 'Art. 1. Ustawa reguluje sprawy przykładowe.\n'
  + 'Art. 2. (utracił moc)1)\n'
  + 'Art. 3. § 1. Kto z winy swej wyrządził drugiemu szkodę, obowiązany jest do jej na-\n'
  + 'prawienia.\n'
  + '§ 2. Przepis § 1 stosuje się odpowiednio.\n'
  + 'TYTUŁ II\n'
  + 'Przepisy końcowe\n'
  + 'Art. 647 [1]. § 1.2) Inwestor odpowiada solidarnie z wykonawcą.\n'
  + ' \n'
  + '1) Z dniem 15 lipca 2006 r. na podstawie wyroku Trybunału Konstytucyjnego\n'
  + 'z dnia 15 marca 2005 r. sygn. akt K 9/04.\n'
  + '2) W brzmieniu ustalonym przez art. 1 pkt 1 ustawy z dnia 9 października 2025 r.\n',
  'Dziennik Ustaw – 3 – Poz. 795\n \n'
  + '§ 2. Zgłoszenie nie jest wymagane.\n'
  + 'Art. 648. Przez umowę o roboty budowlane:\n'
  + '1) wykonawca zobowiązuje się do oddania obiektu;\n',
  'Dziennik Ustaw – 4 – Poz. 795\n \n'
  + '2) inwestor zobowiązuje się do zapłaty wynagrodzenia.\n',
];

test('PDF: podział strony na treść i przypisy', () => {
  let [linie, przypisy] = podzielStrone(STRONY[1]);
  assert.ok(!linie.includes('Dziennik Ustaw – 2 – Poz. 795'));
  assert.deepEqual(Object.keys(przypisy), ['1', '2']);
  assert.ok(przypisy['1'].endsWith('sygn. akt K 9/04.'));
  [linie, przypisy] = podzielStrone(STRONY[3]);
  assert.deepEqual(przypisy, {}); // pusta linia po paginie to nie blok przypisów
  assert.deepEqual(linie, ['2) inwestor zobowiązuje się do zapłaty wynagrodzenia.']);
});

test('PDF: artykuł, którego punkty przechodzą na następną stronę', () => {
  const { linie, strony } = artykulZPdf(STRONY, '648', null);
  assert.deepEqual(linie, [
    'Art. 648. Przez umowę o roboty budowlane:',
    '1) wykonawca zobowiązuje się do oddania obiektu;',
    '2) inwestor zobowiązuje się do zapłaty wynagrodzenia.',
  ]);
  assert.deepEqual(strony, [3, 4]);
});

test('PDF: artykuł nie jest brany z obwieszczenia, a nagłówek tytułu nie należy do artykułu', () => {
  const { linie, strony } = artykulZPdf(STRONY, '3', null);
  assert.equal(linie[0], 'Art. 3. § 1. Kto z winy swej wyrządził drugiemu szkodę, obowiązany jest do jej naprawienia.');
  assert.equal(linie[1], '§ 2. Przepis § 1 stosuje się odpowiednio.');
  assert.equal(linie.length, 2);
  assert.deepEqual(strony, [2]);
});

test('PDF: artykuł przez granicę stron, z przypisem', () => {
  const { linie, przypisy, strony } = artykulZPdf(STRONY, '647', '1');
  assert.equal(linie[0], 'Art. 647[1]. § 1. Inwestor odpowiada solidarnie z wykonawcą.');
  assert.equal(linie[1], '§ 2. Zgłoszenie nie jest wymagane.');
  assert.deepEqual(strony, [2, 3]);
  assert.deepEqual(przypisy, [['§ 1: 2)', 'W brzmieniu ustalonym przez art. 1 pkt 1 ustawy z dnia 9 października 2025 r.']]);
});

test('PDF: artykuł, który utracił moc, zachowuje przypis', () => {
  const { linie, przypisy } = artykulZPdf(STRONY, '2', null);
  assert.deepEqual(linie, ['Art. 2. (utracił moc)']);
  assert.match(przypisy[0][1], /Trybunału Konstytucyjnego/);
});

test('PDF: brak artykułu i zgubiony indeks górny', () => {
  assert.equal(artykulZPdf(STRONY, '6471', null), null);
  assert.deepEqual(pobliskie(naglowkiZPdf(STRONY), '6471', null)[1], ['Art. 647[1]']);
});

test('PDF: obwieszczenie', () => {
  const obwieszczenie = obwieszczenieZPdf(STRONY).join(' ');
  assert.match(obwieszczenie, /stanu prawnego na dzień 19 maja 2026 r\./);
  assert.doesNotMatch(obwieszczenie, /Załącznik/);
});

test('pdf.js: elementy tekstu są składane w linie, a blok przypisów dostaje pustą linię', () => {
  const el = (str, x, y, h = 10) => ({ str, transform: [h, 0, 0, h, x, y], width: str.length * h * 0.5, height: h });
  const tekst = ulozLinie([
    el('Art. 2. (utracił moc)', 50, 700), el('1)', 156, 704, 6.5),
    el('Art. 3. Przepis stosuje się', 50, 686), el('odpowiednio.', 190, 686),
    el('1)', 50, 100, 8), el('Z dniem 15 lipca 2006 r.', 62, 100, 8),
  ]);
  assert.deepEqual(tekst.split('\n'), [
    'Art. 2. (utracił moc)1)',
    'Art. 3. Przepis stosuje się odpowiednio.',
    ' ',
    '1) Z dniem 15 lipca 2006 r.',
  ]);
});
