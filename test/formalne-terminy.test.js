// Obliczanie terminów (art. 111, 112, 115 KC przez art. 165 § 1 KPC) i kalendarz dni wolnych.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { koniecTerminu, wTerminie } from '../formalne/terminy.js';
import { wielkanoc, swieta, dzienWolny, KALENDARZ_SPRAWDZONY_OD } from '../formalne/kalendarz.js';

const koniec = (od, ile, jednostka) => koniecTerminu({ od, ile, jednostka }).koniec;

test('Wielkanoc: algorytm daje znane daty i zawsze niedzielę między 22 marca a 25 kwietnia', () => {
  assert.equal(wielkanoc(2024), '2024-03-31');
  assert.equal(wielkanoc(2025), '2025-04-20');
  assert.equal(wielkanoc(2026), '2026-04-05');
  assert.equal(wielkanoc(2027), '2027-03-28');
  assert.equal(wielkanoc(2038), '2038-04-25'); // najpóźniejsza możliwa data
  assert.equal(wielkanoc(2285), '2285-03-22'); // najwcześniejsza możliwa data
  for (let r = 1900; r <= 2200; r += 1) {
    const d = wielkanoc(r);
    assert.equal(new Date(`${d}T00:00:00Z`).getUTCDay(), 0, d);
    assert.ok(d.slice(5) >= '03-22' && d.slice(5) <= '04-25', d);
  }
});

test('dni wolne 2026: święta stałe, ruchome, niedziele; sobota nie jest dniem wolnym w rozumieniu ustawy', () => {
  const s = swieta(2026);
  assert.equal(s.size, 14);
  assert.equal(dzienWolny('2026-04-06'), 'drugi dzień Wielkiej Nocy');
  assert.equal(dzienWolny('2026-05-24'), 'pierwszy dzień Zielonych Świątek');
  assert.equal(dzienWolny('2026-06-04'), 'dzień Bożego Ciała');
  assert.equal(dzienWolny('2026-12-24'), 'Wigilia Bożego Narodzenia');
  assert.equal(dzienWolny('2026-12-06'), 'niedziela');
  assert.equal(dzienWolny('2026-12-05'), null); // sobota
  assert.equal(dzienWolny('2026-12-04'), null);
});

test('Wigilia jest dniem wolnym dopiero od 2025-02-01', () => {
  assert.equal(dzienWolny('2024-12-24'), null);
  assert.equal(dzienWolny('2025-12-24'), 'Wigilia Bożego Narodzenia');
  assert.equal(KALENDARZ_SPRAWDZONY_OD, '2025-02-01');
});

test('dni: dnia zdarzenia nie wlicza się (art. 111 § 2 KC)', () => {
  const k = koniecTerminu({ od: '2026-03-02', ile: 7, jednostka: 'dni' });
  assert.equal(k.koniecNominalny, '2026-03-09');
  assert.equal(k.koniec, '2026-03-09');
  assert.deepEqual(k.przesuniecie, []);
  assert.deepEqual(k.podstawa, ['kpc_165_1', 'kc_111']);
});

test('tygodnie: dzień tej samej nazwy (art. 112 KC)', () => {
  assert.equal(koniec('2026-12-01', 1, 'tygodnie'), '2026-12-08');
  assert.equal(koniec('2026-11-24', 2, 'tygodnie'), '2026-12-08');
});

test('miesiące: koniec miesiąca, rok przestępny, przejście przez koniec roku (art. 112 KC)', () => {
  assert.equal(koniecTerminu({ od: '2026-01-31', ile: 1, jednostka: 'miesiace' }).koniecNominalny, '2026-02-28');
  assert.equal(koniec('2028-01-31', 1, 'miesiace'), '2028-02-29');
  assert.equal(koniec('2026-03-31', 1, 'miesiace'), '2026-04-30');
  assert.equal(koniecTerminu({ od: '2026-11-30', ile: 2, jednostka: 'miesiace' }).koniecNominalny, '2027-01-30');
  assert.equal(koniec('2026-10-15', 2, 'miesiace'), '2026-12-15');
});

test('lata: 29 lutego przechodzi na 28 lutego (art. 112 KC)', () => {
  assert.equal(koniec('2028-02-29', 1, 'lata'), '2029-02-28');
});

test('koniec w sobotę przesuwa się na poniedziałek (art. 115 KC)', () => {
  const k = koniecTerminu({ od: '2026-11-21', ile: 2, jednostka: 'tygodnie' });
  assert.equal(k.koniecNominalny, '2026-12-05');
  assert.equal(k.koniec, '2026-12-07');
  assert.deepEqual(k.przesuniecie, [{ data: '2026-12-05', powod: 'sobota' }, { data: '2026-12-06', powod: 'niedziela' }]);
});

test('koniec w miesiącu lutym w sobotę: 31 stycznia + miesiąc', () => {
  assert.equal(koniec('2026-01-31', 1, 'miesiace'), '2026-03-02');
});

test('święto w środku tygodnia przesuwa koniec o jeden dzień', () => {
  assert.equal(koniec('2026-11-04', 1, 'tygodnie'), '2026-11-12'); // 11 listopada
  assert.equal(koniec('2026-03-30', 1, 'tygodnie'), '2026-04-07'); // poniedziałek wielkanocny
  assert.equal(koniec('2026-05-21', 2, 'tygodnie'), '2026-06-05'); // Boże Ciało
});

test('ciąg dni wolnych: 1 maja, sobota, 3 maja w niedzielę', () => {
  const k = koniecTerminu({ od: '2026-04-17', ile: 2, jednostka: 'tygodnie' });
  assert.equal(k.koniec, '2026-05-04');
  assert.deepEqual(k.przesuniecie.map((p) => p.powod), ['Święto Państwowe', 'sobota', 'Święto Narodowe Trzeciego Maja']);
});

test('Boże Narodzenie: Wigilia, dwa dni świąt i niedziela', () => {
  const k = koniecTerminu({ od: '2026-12-10', ile: 2, jednostka: 'tygodnie' });
  assert.equal(k.koniecNominalny, '2026-12-24');
  assert.equal(k.koniec, '2026-12-28');
  assert.deepEqual(k.przesuniecie.map((p) => p.data), ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.deepEqual(k.podstawa, ['kpc_165_1', 'kc_112', 'kc_115', 'dni_wolne']);
});

test('Nowy Rok: termin przechodzi na następny rok i przesuwa się do poniedziałku', () => {
  assert.equal(koniec('2026-12-18', 2, 'tygodnie'), '2027-01-04');
});

test('data sprzed sprawdzonego kalendarza dostaje uwagę', () => {
  const k = koniecTerminu({ od: '2024-12-10', ile: 2, jednostka: 'tygodnie' });
  assert.equal(k.koniec, '2024-12-24');
  assert.equal(k.uwagi.length, 1);
});

test('wTerminie i błędne dane wejściowe', () => {
  assert.equal(wTerminie('2026-12-28', '2026-12-28'), true);
  assert.equal(wTerminie('2026-12-29', '2026-12-28'), false);
  assert.throws(() => koniecTerminu({ od: '2026-02-30', ile: 1, jednostka: 'dni' }), /Nie ma takiego dnia/);
  assert.throws(() => koniecTerminu({ od: '2026-02-01', ile: 0, jednostka: 'dni' }), /dodatnią/);
  assert.throws(() => koniecTerminu({ od: '2026-02-01', ile: 1, jednostka: 'kwartały' }), /jednostka/);
});
