// Testy portu stillaw (MIT). Tabele dat i teksty ustaw pochodzą z tests/test_core.py, tests/test_cli.py
// i tests/fixtures tamtego repozytorium (kopia w third_party/stillaw/). Daty po prawej autor odczytał
// ręcznie z przepisów końcowych ustaw zmieniających; jeśli tabela i parser się różnią, jedno z nich myli się co do prawa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ustalDate, dodajMiesiace, artykulyZListy, rozdzialyZListy, wejscieWZycie, klasyfikuj,
  nazwaUstawy, POCZATEK_WYJATKOW, GRUPA, NIEROZPOZNANE,
} from '../prawo/wejscie-w-zycie.js';
import { utworzSprawdzanieStanu, parsujPowolanie } from '../prawo/stan-tekstu.js';

const DANE = new URL('../third_party/stillaw/tests/fixtures/', import.meta.url);
const tekst = (eli) => readFile(new URL(`texts/${eli.replaceAll('/', '_')}.txt`, DANE), 'utf8');

const PRZEPISY = [
  ['po upływie 14 dni od dnia ogłoszenia.', '2026-01-12', '2026-01-27'],
  ['z dniem 1 stycznia 2026 r.', '2025-10-21', '2026-01-01'],
  ['po upływie 3 miesięcy od dnia ogłoszenia', '2026-04-07', '2026-07-08'],
  ['po upływie 14 dni od dnia ogłoszenia', '2025-11-28', '2025-12-13'],
  ['po upływie 3 miesięcy od dnia ogłoszenia.', '2026-08-04', '2026-11-05'],
  ['po upływie 6 miesięcy od dnia ogłoszenia.', '2025-06-23', '2025-12-24'],
  ['po upływie miesiąca od dnia ogłoszenia.', '2026-03-02', '2026-04-03'],
  ['z dniem 1 października 2026 r.', '2026-06-25', '2026-10-01'],
  ['pierwszego dnia miesiąca następującego po upływie 6 miesięcy od dnia ogłoszenia', '2026-06-30', '2027-01-01'],
  ['po upływie 3 miesięcy od dnia ogłoszenia.', '2026-06-23', '2026-09-24'],
  ['z dniem 1 stycznia 2027 r.', '2026-08-18', '2027-01-01'],
  ['po upływie 14 dni od dnia ogłoszenia.', '2026-06-19', '2026-07-04'],
  ['z dniem następującym po dniu ogłoszenia', '2026-04-07', '2026-04-08'],
  ['z dniem ogłoszenia', '2026-04-07', '2026-04-07'],
  ['po upływie roku od dnia ogłoszenia', '2025-01-15', '2026-01-16'],
  ['po upływie 2 lat i 3 miesięcy od dnia ogłoszenia', '2026-02-18', '2028-05-19'],
  ['po upływie 1 roku i 6 miesięcy od dnia ogłoszenia', '2025-01-10', '2026-07-11'],
];

test('przepis o wejściu w życie daje właściwą datę', () => {
  for (const [przepis, ogloszono, oczekiwana] of PRZEPISY) assert.equal(ustalDate(przepis, ogloszono)[0], oczekiwana, przepis);
});

test('nierozpoznany przepis nie jest zgadywany', () => {
  for (const przepis of ['w terminie określonym w przepisach wykonawczych', 'z dniem wejścia w życie ustawy o osobistych kontach inwestycyjnych']) {
    assert.deepEqual(ustalDate(przepis, '2026-01-01'), [null, NIEROZPOZNANE]);
  }
});

test('dodawanie miesięcy przycina do końca miesiąca', () => {
  assert.equal(dodajMiesiace('2026-01-31', 1), '2026-02-28');
  assert.equal(dodajMiesiace('2024-01-31', 1), '2024-02-29');
  assert.equal(dodajMiesiace('2026-12-15', 1), '2027-01-15');
  assert.equal(dodajMiesiace('2026-03-02', 12), '2027-03-02');
});

test('listy artykułów i rozdziałów w wyjątkach', () => {
  assert.deepEqual([...artykulyZListy('art. 1 pkt 6 lit. b i pkt 17, art. 9–12 oraz art. 17')].sort((a, b) => a - b), [1, 9, 10, 11, 12, 17]);
  assert.deepEqual([...artykulyZListy('art. 41 pkt 2')], [41]);
  assert.deepEqual([...artykulyZListy('art. 3 i art. 5')], [3, 5]);
  assert.deepEqual([...rozdzialyZListy('rozdziałów 3–5, 8 i 9')], [3, 4, 5, 8, 9]);
  assert.deepEqual([...rozdzialyZListy('rozdziału 2')], [2]);
  assert.deepEqual([...rozdzialyZListy('rozdziałach 1 i 4')], [1, 4]);
  assert.deepEqual([...rozdzialyZListy('art. 8–18 oraz rozdziałów 3–5, 8 i 9')], [3, 4, 5, 8, 9]);
});

// Prawdziwy przepis z Dz.U. 2026 poz. 644: trzy grupy wyjątków, a artykuł ze zmianami KSH (art. 6)
// jest w trzeciej, odroczonej do 2030 r.
const PRZEPIS_644 = 'po upływie 14 dni od dnia ogłoszenia, z wyjątkiem: 1) art. 9 pkt 1 i pkt 2 w zakresie '
  + 'art. 92a, art. 92e i art. 92f, które wchodzą w życie z dniem 10 lipca 2026 r.; '
  + '2) przepisów: a) art. 1 pkt 3, b) art. 2, c) art. 7: – pkt 1, 4 i 5, e) art. 18 '
  + '– które wchodzą w życie z dniem 10 stycznia 2028 r.; 3) przepisów: a) art. 3–6, '
  + 'b) art. 7: – pkt 2 i 3, c) art. 8, h) art. 13–17 – które wchodzą w życie z dniem '
  + '10 stycznia 2030 r.';
const PRZEPIS_473 = 'po upływie 3 miesięcy od dnia ogłoszenia, z wyjątkiem art. 1 pkt 6 lit. b i pkt 17, '
  + 'art. 9–12 oraz art. 17, które wchodzą w życie z dniem następującym po dniu ogłoszenia.';
const WYJATKI = [
  [PRZEPIS_644, '2026-05-14', 6, '2030-01-10'],
  [PRZEPIS_644, '2026-05-14', 9, '2026-07-10'],
  [PRZEPIS_644, '2026-05-14', 2, '2028-01-10'],
  [PRZEPIS_644, '2026-05-14', 15, '2030-01-10'],
  [PRZEPIS_644, '2026-05-14', 5, '2030-01-10'],
  [PRZEPIS_644, '2026-05-14', 20, '2026-05-29'],
  ['po upływie 14 dni od dnia ogłoszenia, z wyjątkiem art. 41 pkt 2, który wchodzi w życie z dniem 29 listopada 2025 r.', '2025-11-28', 40, '2025-12-13'],
  [PRZEPIS_473, '2026-04-07', 3, '2026-07-08'],
  [PRZEPIS_473, '2026-04-07', 11, '2026-04-08'],
];

test('grupy wyjątków: każdy artykuł dostaje datę swojej grupy', () => {
  for (const [przepis, ogloszono, artykul, oczekiwana] of WYJATKI) {
    let wynik = null;
    const start = POCZATEK_WYJATKOW.exec(przepis);
    if (start) {
      for (const grupa of przepis.slice(start.index + start[0].length).matchAll(GRUPA)) {
        if (artykulyZListy(grupa[1]).has(artykul)) { [wynik] = ustalDate(grupa[2], ogloszono); break; }
      }
    }
    wynik ??= ustalDate(przepis, ogloszono)[0];
    assert.equal(wynik, oczekiwana, `art. ${artykul}`);
  }
});

const Z_TEKSTOW = [
  ['DU/2026/644', '2026-05-14', 'Kodeks spółek handlowych', 6, '2030-01-10'],
  ['DU/2026/25', '2026-01-12', 'Kodeks pracy', 1, '2026-01-27'],
  ['DU/2025/1661', '2025-11-28', 'Kodeks pracy', 40, '2025-12-13'],
  ['DU/2025/807', '2025-06-23', 'Kodeks pracy', 1, '2025-12-24'],
  ['DU/2026/473', '2026-04-07', 'o systemie ubezpieczeń społecznych', 5, '2026-07-08'],
  ['DU/2026/473', '2026-04-07', 'Kodeks pracy', 3, '2026-07-08'],
  ['DU/2026/252', '2026-03-02', 'o krajowym systemie cyberbezpieczeństwa', 1, '2026-04-03'],
  ['DU/2026/846', '2026-06-25', 'Ordynacja podatkowa', 1, '2026-10-01'],
  ['DU/2026/875', '2026-06-30', 'Ordynacja podatkowa', 6, '2027-01-01'],
  // Wyjątek na poziomie rozdziału: art. 115 i 124 ustawy o AI leżą w rozdziale 9, odroczonym o trzy miesiące.
  ['DU/2026/1003', '2026-07-27', 'Kodeks postępowania cywilnego', 115, '2026-10-28'],
  ['DU/2026/1003', '2026-07-27', 'o krajowym systemie cyberbezpieczeństwa', 124, '2026-10-28'],
];

test('wejście w życie odczytane z pełnych tekstów ustaw zmieniających', async () => {
  for (const [eli, ogloszono, ustawa, artykul, oczekiwana] of Z_TEKSTOW) {
    const wynik = wejscieWZycie(await tekst(eli), eli, ogloszono, ustawa);
    assert.deepEqual([wynik.amending_article, wynik.in_force], [artykul, oczekiwana], `${eli} ${ustawa}: ${wynik.how}`);
  }
});

test('nowelizacja bez daty to „undetermined”, a brak nowelizacji to „current”', () => {
  assert.equal(klasyfikuj([null], '2026-08-24')[0], 'undetermined');
  assert.deepEqual(klasyfikuj([], '2026-08-24'), ['current', null, null]);
});

test('nazwa ustawy z tytułu obwieszczenia', () => {
  assert.equal(nazwaUstawy('Obwieszczenie Marszałka Sejmu Rzeczypospolitej Polskiej z dnia 27 maja 2026 r. w sprawie ogłoszenia jednolitego tekstu ustawy - Kodeks cywilny'), 'Kodeks cywilny');
});

test('zapisy powołań Dziennika Ustaw', () => {
  for (const [zapis, oczekiwany] of [
    ['Dz.U. 2024 poz. 1251', 'DU/2024/1251'], ['Dz. U. z 2024 r. poz. 1251', 'DU/2024/1251'], ['Dz.U.2024.1251', 'DU/2024/1251'],
    ['DU/2024/1251', 'DU/2024/1251'], ['du/2024/1251', 'DU/2024/1251'], ['Prawo o ruchu drogowym', null],
  ]) assert.equal(parsujPowolanie(zapis), oczekiwany, zapis);
});

// Jeden prawdziwy akt od początku do końca, bez sieci: Dz.U. 2024 poz. 1796 (ustawa o prawach konsumenta)
// i jego jedyna nowelizacja Dz.U. 2025 poz. 1172. Jej art. 7 i 10 są odroczone wyjątkiem, a akt jako całość
// wchodzi w życie 1 marca 2026 r. Jeden zestaw danych, trzy stany zależnie od dnia.
const klientZPlikow = {
  meta: async (eli) => JSON.parse(await readFile(new URL(`eli/${eli.replaceAll('/', '_')}.json`, DANE), 'utf8')),
  szukajTytulu: async () => [],
};
const { sprawdzStan } = utworzSprawdzanieStanu(klientZPlikow, { tekstNowelizacji: tekst, przerwaMs: 0 });

test('stan tekstu jednolitego: wyprzedzony przez nowelizację', async () => {
  const wynik = await sprawdzStan('Dz.U. 2024 poz. 1796', '2026-08-28');
  assert.equal(wynik.eli, 'DU/2024/1796');
  assert.equal(wynik.statute, 'o prawach konsumenta');
  assert.equal(wynik.status, 'superseded');
  assert.equal(wynik.since, '2025-11-27');
  assert.equal(wynik.superseded_by.eli, 'DU/2025/1172');
  const [nowelizacja] = wynik.amendments;
  assert.equal(nowelizacja.in_force, '2025-11-27');
  assert.equal(nowelizacja.eli_entry_into_force, '2026-03-01');
  assert.match(nowelizacja.how, /exception/);
  assert.ok(nowelizacja.basis.startsWith('wchodzi w życie z dniem 1 marca 2026 r., z wyjątkiem'));
  assert.ok('disagreement' in nowelizacja);
});

test('stan tekstu jednolitego: vacatio legis przed datą wejścia w życie', async () => {
  const wynik = await sprawdzStan('DU/2024/1796', '2025-11-01');
  assert.deepEqual([wynik.status, wynik.next_change], ['vacatio_legis', '2025-11-27']);
  assert.equal((await sprawdzStan('DU/2024/1796', '2025-01-01')).status, 'vacatio_legis');
});

test('zła postać daty jest odrzucana', async () => {
  await assert.rejects(sprawdzStan('DU/2024/1796', '28.08.2026'));
});
