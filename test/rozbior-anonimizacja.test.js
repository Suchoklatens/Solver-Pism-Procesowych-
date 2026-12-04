import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  znajdzDane, kandydaciNaNazwy, anonimizuj, anonimizujWiele, przywroc,
  poprawnyPesel, poprawnyNip, poprawnyRegon, poprawnyDowod,
} from '../rozbior/anonimizacja.js';

const APELACJA = await readFile(new URL('./fixtures/rozbior/apelacja.txt', import.meta.url), 'utf8');
const rodzaje = (t) => znajdzDane(t).map((d) => `${d.rodzaj}:${d.wartosc}`);

test('anonimizacja: PESEL tylko z poprawną sumą kontrolną i datą', () => {
  assert.equal(poprawnyPesel('44051401359'), true);
  assert.equal(poprawnyPesel('44051401358'), false); // zła cyfra kontrolna
  assert.equal(poprawnyPesel('02270803624'), true); // urodzony w XXI w. (miesiąc + 20)
  assert.equal(poprawnyPesel('44131401356'), false); // miesiąc 13
  assert.deepEqual(rodzaje('PESEL 44051401359, a błędny 44051401358.'), ['pesel:44051401359']);
  assert.deepEqual(rodzaje('numer 440514013591 jest za długi'), []);
});

test('anonimizacja: NIP, REGON, KRS, dowód, rachunek, e-mail, telefon, księga wieczysta, sygnatura, adres', () => {
  assert.equal(poprawnyNip('123-456-32-18'), true);
  assert.equal(poprawnyNip('1234563219'), false);
  assert.equal(poprawnyRegon('123456785'), true);
  assert.equal(poprawnyRegon('12345678512347'), true);
  assert.equal(poprawnyDowod('ABA300000'), true);
  assert.equal(poprawnyDowod('ABA300001'), false);
  const t = [
    'NIP 123-456-32-18, NIP PL1234563218, REGON 123456785, REGON 12345678512347, KRS 0000123456.',
    'Dowód osobisty ABA 300000. Rachunek PL61 1090 1014 0000 0712 1981 2874 oraz 61109010140000071219812874.',
    'E-mail: biuro@kancelaria-przyklad.pl, tel. 71 123 45 67, kom. +48 600 100 200, 501234567.',
    'KW WR1K/00012345/6, sygn. akt II Ca 456/26 i II SA/Wa 123/24.',
    'Adres: ul. Jana Pawła II 12/4, 50-001 Wrocław; al. Niepodległości 5 m. 3, 00-950 Warszawa.',
  ].join('\n');
  assert.deepEqual(rodzaje(t), [
    'nip:123-456-32-18', 'nip:PL1234563218', 'regon:123456785', 'regon:12345678512347', 'krs:0000123456',
    'dowod:ABA 300000', 'rachunek:PL61 1090 1014 0000 0712 1981 2874', 'rachunek:61109010140000071219812874',
    'email:biuro@kancelaria-przyklad.pl', 'telefon:71 123 45 67', 'telefon:+48 600 100 200', 'telefon:501234567',
    'ksiega_wieczysta:WR1K/00012345/6', 'sygnatura:II Ca 456/26', 'sygnatura:II SA/Wa 123/24',
    'adres:ul. Jana Pawła II 12/4', 'adres:50-001 Wrocław', 'adres:al. Niepodległości 5 m. 3', 'adres:00-950 Warszawa',
  ]);
  const { od, do: d, wartosc } = znajdzDane(t)[0];
  assert.equal(t.slice(od, d), wartosc);
});

test('anonimizacja: kwoty, daty i numery artykułów nie są brane za dane', () => {
  const t = 'Kwota 100 000 000 zł i 600 100 200 zł, odsetki od 1 stycznia 2026 r., art. 647 § 1, faktura 123456789/2026, sygnatura z 2025 r., 9 osób.';
  assert.deepEqual(rodzaje(t), []);
  assert.deepEqual(znajdzDane(''), []);
});

test('anonimizacja: tekst bez danych zostaje bez zmian', () => {
  const t = 'Sąd pominął protokół odbioru złożony do akt. Wnoszę o zmianę wyroku.';
  assert.deepEqual(anonimizuj(t), { tekst: t, mapa: [] });
  assert.deepEqual(anonimizuj(t, { nazwy: ['Jan Kowalski'] }), { tekst: t, mapa: [] });
});

test('anonimizacja: nazwiska w odmianie, powtórzenia dostają ten sam znacznik, wersaliki', () => {
  const t = 'Jan Kowalski zawarł umowę. Umowę z Janem Kowalskim podpisano, a Jana Kowalskiego wezwano. '
    + 'Kowalskiemu doręczono pismo, Kowalski je odebrał. JAN KOWALSKI. Anna Nowak-Wiśniewska potwierdziła, '
    + 'pani Nowak-Wiśniewskiej to doręczono. Jan Kowalski raz jeszcze.';
  const { tekst, mapa } = anonimizuj(t, { nazwy: ['Jan Kowalski', 'Anna Nowak-Wiśniewska'] });
  assert.equal(tekst,
    '[OSOBA_1] zawarł umowę. Umowę z [OSOBA_1/2] podpisano, a [OSOBA_1/3] wezwano. '
    + '[OSOBA_1/4] doręczono pismo, [OSOBA_1/5] je odebrał. [OSOBA_1/6]. [OSOBA_2] potwierdziła, '
    + 'pani [OSOBA_2/2] to doręczono. [OSOBA_1] raz jeszcze.');
  assert.deepEqual(mapa.find((m) => m.znacznik === '[OSOBA_1/3]'), { znacznik: '[OSOBA_1/3]', wartosc: 'Jana Kowalskiego', rodzaj: 'osoba' });
  assert.equal(przywroc(tekst, mapa), t);
});

test('anonimizacja: wspólne imię dwóch osób nie jest maskowane osobno, firma bez formy prawnej jest', () => {
  const t = 'Jan Kowalski i Jan Nowak. Jan przyszedł. Nowak odszedł. Budex sp. z o.o. oraz sama nazwa Budex.';
  const { tekst } = anonimizuj(t, { nazwy: ['Jan Kowalski', 'Jan Nowak', 'Budex sp. z o.o.'] });
  assert.equal(tekst, '[OSOBA_1] i [OSOBA_2]. Jan przyszedł. [OSOBA_2/2] odszedł. [FIRMA_1] oraz sama nazwa [FIRMA_1/2].');
});

test('anonimizacja: dane w całej apelacji; ta sama wartość ten sam znacznik; przywrócenie daje oryginał', () => {
  const { tekst, mapa } = anonimizuj(APELACJA, { nazwy: ['Jan Kowalski', 'Budex sp. z o.o.'] });
  for (const dana of ['Kowalski', 'Budex', '44051401359', '123-456-32-18', 'ul. Długa', '50-001', '1234/25']) assert.ok(!tekst.includes(dana), dana);
  assert.equal(tekst.match(/\[OSOBA_1\]/g).length, 2); // „Powód: Jan Kowalski” i podpis
  assert.equal(tekst.match(/\[FIRMA_1\]/g).length, 2);
  assert.equal(new Set(mapa.map((m) => m.znacznik)).size, mapa.length);
  assert.equal(przywroc(tekst, mapa), APELACJA);
});

test('anonimizacja: kilka dokumentów ze wspólną numeracją', () => {
  const { teksty, mapa } = anonimizujWiele(['Powód Jan Kowalski, PESEL 44051401359.', 'Sąd przesłuchał Jana Kowalskiego (PESEL 44051401359).'], { nazwy: ['Jan Kowalski'] });
  assert.deepEqual(teksty, ['Powód [OSOBA_1], PESEL [PESEL_1].', 'Sąd przesłuchał [OSOBA_1/2] (PESEL [PESEL_1]).']);
  assert.equal(mapa.length, 3);
});

test('przywracanie: zagnieżdżony obiekt, tablice i inne typy; wejście bez zmian; nieznany znacznik zostaje', () => {
  const mapa = [{ znacznik: '[OSOBA_1]', wartosc: 'Jan Kowalski', rodzaj: 'osoba' }, { znacznik: '[OSOBA_1/2]', wartosc: 'Jana Kowalskiego', rodzaj: 'osoba' }, { znacznik: '[PESEL_1]', wartosc: '44051401359', rodzaj: 'pesel' }];
  const rozbior = {
    wersja: '0.1',
    wezly: [
      { id: 'a', tresc: '[OSOBA_1] wykonał roboty', fragment: { cytat: 'przez [OSOBA_1/2] ([PESEL_1])', od: 3 }, spelnia: ['p1'] },
      { id: 'b', tresc: 'bez danych', kwota: 100, wplyw_na_wynik: true, x: null, glebiej: [[{ t: '[OSOBA_1]' }]] },
    ],
  };
  const kopia = structuredClone(rozbior);
  const wynik = przywroc(rozbior, mapa);
  assert.deepEqual(rozbior, kopia);
  assert.equal(wynik.wezly[0].tresc, 'Jan Kowalski wykonał roboty');
  assert.equal(wynik.wezly[0].fragment.cytat, 'przez Jana Kowalskiego (44051401359)');
  assert.equal(wynik.wezly[0].fragment.od, 3);
  assert.deepEqual(wynik.wezly[1], { id: 'b', tresc: 'bez danych', kwota: 100, wplyw_na_wynik: true, x: null, glebiej: [[{ t: 'Jan Kowalski' }]] });
  assert.equal(przywroc('[OSOBA_9] i [OSOBA_1]', mapa), '[OSOBA_9] i Jan Kowalski');
  assert.equal(przywroc(42, mapa), 42);
});

test('kandydaci na nazwy: osoby i firmy do potwierdzenia, bez instytucji', () => {
  const k = kandydaciNaNazwy(APELACJA);
  assert.ok(k.includes('Jan Kowalski'), k.join(' | '));
  assert.ok(k.includes('Budex sp. z o.o.'), k.join(' | '));
  assert.ok(!k.some((x) => /Sąd|Wrocław|Rejonow/.test(x)), k.join(' | '));
  const k2 = kandydaciNaNazwy('Świadek Zenobia Kwiatkowska zeznała. Pełnomocnik adw. Marek Lis. Umowa z „Alfa Beta” S.A. i z PRZEDSIĘBIORSTWO XYZ spółka jawna. J. Malinowski podpisał.');
  for (const oczekiwany of ['Zenobia Kwiatkowska', 'Marek Lis', '„Alfa Beta” S.A.', 'PRZEDSIĘBIORSTWO XYZ spółka jawna', 'J. Malinowski']) {
    assert.ok(k2.includes(oczekiwany), `${oczekiwany} w: ${k2.join(' | ')}`);
  }
  assert.deepEqual(kandydaciNaNazwy('Sąd Rejonowy oddalił powództwo. Wysoki Sądzie!'), []);
  // kandydaci niczego nie maskują
  assert.deepEqual(anonimizuj('Świadek Zenobia Kwiatkowska zeznała.').mapa, []);
});
