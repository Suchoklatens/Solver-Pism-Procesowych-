import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sparujPowolania, utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';
import { rozpoznajAkt, AKTY } from '../prawo/akty.js';
import { Problem } from '../prawo/adresy.js';

test('skróty i nazwy aktów', () => {
  assert.equal(rozpoznajAkt('k.c.').eli, 'DU/1964/93');
  assert.equal(rozpoznajAkt('K.P.C.').eli, 'DU/1964/296');
  assert.equal(rozpoznajAkt('Kodeksu cywilnego').eli, 'DU/1964/93');
  assert.equal(rozpoznajAkt('Kodeksu postępowania cywilnego').eli, 'DU/1964/296');
  assert.equal(rozpoznajAkt('Kodeks postępowania administracyjnego').eli, 'DU/1960/168');
  assert.equal(rozpoznajAkt('kodeksu karnego').eli, 'DU/1997/553');
  assert.equal(rozpoznajAkt('Kodeksu karnego wykonawczego').eli, 'DU/1997/557');
  assert.equal(rozpoznajAkt('k.p.').eli, 'DU/1974/141');
  assert.equal(rozpoznajAkt('ustawy z dnia 8 marca 2013 r. o czymś'), null);
  assert.equal(new Set(AKTY.map((a) => a.eli)).size, AKTY.length);
});

test('artykuł dostaje pierwszy akt wymieniony po nim w tej samej linii', () => {
  const pary = sparujPowolania([
    'Na podstawie art. 481 § 1 k.c. (Dz. U. z 2025 r. poz. 1071 z późn. zm.) oraz art. 187 § 1 k.p.c. wnoszę o zapłatę.',
    'Odpowiedzialność producenta regulują art. 4491 i art. 449¹ § 2 Kodeksu cywilnego.',
    'Termin wynika z art. 7 ust. 2 tej ustawy.',
    'Zob. też art. 5 Dz.U. 2024 poz. 1061.',
    'Zgodnie z art. 12 pracownik ma urlop. Inaczej stanowi Kodeks pracy.',
  ].join('\n'));
  assert.deepEqual(pary.map((p) => [p.linia, p.numer, p.akt?.eli ?? null, p.wydanie]), [
    [1, '481', 'DU/1964/93', 'DU/2025/1071'],
    [1, '187', 'DU/1964/296', null],
    [2, '4491', 'DU/1964/93', null],
    [2, '449¹', 'DU/1964/93', null],
    [3, '7', null, null],
    [4, '5', 'DU/2024/1061', 'DU/2024/1061'],
    [5, '12', null, null],
  ]);
});

const artykuly = {
  'DU/1964/93|481': { znaleziony: true, uchylony: false, artykul: 'Art. 481', przeczytany: 'DU/2026/795' },
  'DU/1964/93|4491': { znaleziony: false, artykul: 'Art. 4491', przeczytany: 'DU/2026/795', mozeChodziloO: ['Art. 449[1]'] },
  'DU/1964/93|1088': { znaleziony: true, uchylony: true, artykul: 'Art. 1088', przeczytany: 'DU/2026/795' },
  'DU/1964/296|187': { znaleziony: true, uchylony: false, artykul: 'Art. 187', przeczytany: 'DU/2026/468' },
};
const klient = {
  artykul: async (akt, numer) => {
    const a = artykuly[`${akt}|${numer}`];
    if (!a) throw new Problem(`Nie ma tego u źródła: ${akt}`);
    return a;
  },
};
const stany = {
  'DU/1964/93': { status: 'current', address: 'Dz.U. 2026 poz. 795', as_of: '2026-12-04', amendments: [], undetermined: [] },
  'DU/1964/296': {
    status: 'superseded', since: '2026-07-08', address: 'Dz.U. 2026 poz. 468', as_of: '2026-12-04', superseded_by: { eli: 'DU/2026/830' },
    amendments: [{ in_force: '2026-07-08' }, { in_force: '2026-10-28' }, { in_force: '2027-01-01' }], undetermined: [],
  },
};
let pytanOStan = 0;
const sprawdzStan = async (eli) => { pytanOStan += 1; return stany[eli]; };
const kontroluj = utworzKontrolePowolan({ klient, sprawdzStan });

test('kontrola powołań: nieistniejący i uchylony artykuł, stary tekst jednolity, zmieniony akt', async () => {
  const wynik = await kontroluj([
    'Na podstawie art. 481 § 1 k.c. (Dz. U. z 2025 r. poz. 1071) oraz art. 187 § 1 k.p.c. wnoszę o zapłatę.',
    'Zob. art. 4491 k.c. i art. 1088 k.c.',
    'Termin wynika z art. 7 ust. 2 tej ustawy, a także z art. 3 ustawy z dnia 1 stycznia 2020 r. o przykładach.',
  ].join('\n'), { naDzien: '2026-12-04' });

  assert.deepEqual(wynik.usterki.map((u) => `${u.waga}:${u.kod}`), [
    'usterka:artykul_nie_istnieje',
    'usterka:artykul_uchylony',
    'ostrzezenie:tekst_wyprzedzony',
    'ostrzezenie:tekst_jednolity_nieaktualny',
    'uwaga:powolanie_bez_aktu',
    'uwaga:akt_nieznany',
  ]);
  assert.match(wynik.usterki[0].opis, /zgubił się indeks górny.*Art\. 449\[1\]/);
  assert.match(wynik.usterki[2].opis, /obowiązują 2 nowelizacje, pierwsza od 2026-07-08 \(DU\/2026\/830\)/);
  assert.match(wynik.usterki[3].opis, /Dz\. U\. z 2025 r\. poz\. 1071.*Dz\. U\. z 2026 r\. poz\. 795/);
  assert.equal(pytanOStan, 2); // stan każdego aktu sprawdzany raz
});

test('kontrola powołań: błąd źródła nie udaje, że sprawdzono', async () => {
  const wynik = await kontroluj('Zob. art. 999 k.p.c.');
  assert.deepEqual(wynik.usterki.map((u) => u.kod), ['nie_sprawdzono']);
  assert.match(wynik.usterki[0].opis, /nie zostało sprawdzone/);
});
