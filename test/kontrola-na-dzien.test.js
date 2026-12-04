// Kontrola powołań z datą zdarzenia: brzmienie każdego artykułu na ten dzień (prawo/na-dzien.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';

const zrodlo = (eli) => `https://api.sejm.gov.pl/eli/acts/${eli}/text.pdf`;
const artykuly = {
  'DU/1964/93|118': { znaleziony: true, uchylony: false, artykul: 'Art. 118', przeczytany: 'DU/2026/795', zrodlo: zrodlo('DU/2026/795'), tekst: ['Art. 118. Sześć lat.'] },
  'DU/1964/93|481': { znaleziony: true, uchylony: false, artykul: 'Art. 481', przeczytany: 'DU/2026/795', zrodlo: zrodlo('DU/2026/795'), tekst: ['Art. 481. Odsetki.'] },
  'DU/1964/296|460': { znaleziony: true, uchylony: false, artykul: 'Art. 460', przeczytany: 'DU/2026/468', zrodlo: zrodlo('DU/2026/468'), tekst: ['Art. 460. Treść.'] },
  'DU/1964/93|117^1': { znaleziony: true, uchylony: false, artykul: 'Art. 117[1]', przeczytany: 'DU/2026/795', zrodlo: zrodlo('DU/2026/795'), tekst: ['Art. 117[1]. Nowy.'] },
};
const klient = { artykul: async (akt, numer) => artykuly[`${akt}|${numer}`] };
const brzmienia = {
  'DU/1964/93|118': { status: 'potwierdzone', artykul: 'Art. 118', regula: 2, zrodlo: zrodlo('DU/2016/380'), tekst: ['Art. 118. Dziesięć lat.'], podstawa: 'Reguła 2', nowelizacje: [] },
  'DU/1964/93|481': { status: 'potwierdzone', artykul: 'Art. 481', regula: 1, zrodlo: zrodlo('DU/2016/380'), tekst: ['Art. 481.  Odsetki.'], podstawa: 'Reguła 1', nowelizacje: [] },
  'DU/1964/296|460': {
    status: 'niepotwierdzone', artykul: 'Art. 460', regula: null, zrodlo: null, tekst: null, podstawa: 'Brzmienia nie da się potwierdzić: …',
    nowelizacje: [
      { adres: 'Dz. U. z 2026 r. poz. 473', wMocyOd: '2026-07-08', weszlaDoDnia: true, wymienia: true },
      { adres: 'Dz. U. z 2026 r. poz. 1003', wMocyOd: '2026-10-28', weszlaDoDnia: false },
    ],
  },
  'DU/1964/93|117^1': { status: 'brak_artykulu', artykul: 'Art. 117[1]', regula: 1, zrodlo: null, tekst: null, podstawa: 'W tym tekście nie ma Art. 117[1].', nowelizacje: [] },
};
const wywolania = [];
const brzmienieNaDzien = async (akt, numer, dzien) => { wywolania.push(`${akt}|${numer}|${dzien}`); return { dzien, ...brzmienia[`${akt}|${numer}`] }; };
const kontroluj = utworzKontrolePowolan({ klient, sprawdzStan: null, brzmienieNaDzien });
const PISMO = [
  'Roszczenie przedawnia się zgodnie z art. 118 k.c., a odsetki należą się z art. 481 § 1 k.c.',
  'Zdolność sądową pozwanego przesądza art. 460 § 1 k.p.c., zob. też art. 117^1 k.c. i ponownie art. 118 k.c.',
].join('\n');

test('bez daty zdarzenia brzmienie nie jest ustalane', async () => {
  wywolania.length = 0;
  const wynik = await kontroluj(PISMO, { naDzien: '2026-12-04' });
  assert.equal(wywolania.length, 0);
  assert.deepEqual(wynik.usterki, []);
  assert.ok(wynik.powolania.every((p) => !('brzmienie' in p)));
});

test('z datą zdarzenia: brzmienie niepotwierdzone, inne niż dziś i artykuł, którego wtedy nie było', async () => {
  wywolania.length = 0;
  const wynik = await kontroluj(PISMO, { naDzienZdarzenia: '2026-08-01' });
  assert.deepEqual(wynik.usterki.map((u) => `${u.waga}:${u.kod}:${u.linia}`), [
    'ostrzezenie:brzmienie_niepotwierdzone:2',
    'uwaga:brzmienie_inne_niz_dzis:1',
    'uwaga:brzmienie_inne_niz_dzis:2',
    'uwaga:brzmienie_inne_niz_dzis:2',
  ]);
  const [niepotwierdzone, inne118, brak117, inne118ponownie] = wynik.usterki;
  assert.match(niepotwierdzone.opis, /Art\. 460 aktu „Kodeks postępowania cywilnego”, dzień zdarzenia 2026-08-01\. Brzmienia nie da się potwierdzić/);
  assert.match(niepotwierdzone.opis, /Nowelizacje: Dz\. U\. z 2026 r\. poz\. 473 \(w życie od 2026-07-08, wymienia artykuł\)\./);
  assert.doesNotMatch(niepotwierdzone.opis, /poz\. 1003/); // weszła w życie po dniu zdarzenia
  assert.match(inne118.opis, /Art\. 118 aktu „Kodeks cywilny” brzmiał inaczej niż w najnowszym tekście \(Dz\. U\. z 2026 r\. poz\. 795\)/);
  assert.match(brak117.opis, /Art\. 117\[1\] .* nie istniał/);
  assert.match(inne118ponownie.opis, /Art\. 118 /); // każde powołanie dostaje swoją uwagę, jak przy innych usterkach
  // art. 481: inne źródło, ale ta sama treść (różnica tylko w odstępach) — bez uwagi
  assert.equal(wynik.powolania.find((p) => p.numer === '481').brzmienie.status, 'potwierdzone');
  // każdy artykuł raz, mimo dwóch powołań art. 118
  assert.equal(wywolania.length, 4);
  assert.ok(wywolania.every((w) => w.endsWith('|2026-08-01')));
});
