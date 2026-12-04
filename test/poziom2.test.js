import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sprawdzPismo, wczytajZasoby, uruchom } from '../silnik/node.js';
import { sprawdz } from '../silnik/sprawdz.js';

const wczytaj = async (nazwa) => JSON.parse(await readFile(new URL(`../przyklady/${nazwa}.json`, import.meta.url), 'utf8'));
const kody = (wynik) => wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();
const bez = (rozbior, ...ids) => ({ ...rozbior, wezly: rozbior.wezly.filter((w) => !ids.includes(w.id)) });
const zmien = (rozbior, id, zmiana) => ({ ...rozbior, wezly: rozbior.wezly.map((w) => (w.id === id ? { ...w, ...zmiana } : w)) });
const dodaj = (rozbior, ...nowe) => ({ ...rozbior, wezly: [...rozbior.wezly, ...nowe] });

// Pozew z uzupełnionymi lukami poziomu 1 i przesłanką wysokości wynagrodzenia.
async function pozewKompletny() {
  let r = await wczytaj('pozew');
  r = zmien(r, 'p-z1', { kwota: '90 000,00 zł' });
  r = bez(r, 'p-t5');
  r = zmien(r, 'p-r1', { przeslanki: ['p-p1', 'p-p2', 'p-p3', 'p-p4', 'p-p7'] });
  return dodaj(
    r,
    { id: 'p-p7', rodzaj: 'przeslanka', tresc: 'Wynagrodzenie umówiono w określonej wysokości', odpowiada: ['wysokosc'] },
    { id: 'p-t8', rodzaj: 'twierdzenie', tresc: 'Strony umówiły wynagrodzenie ryczałtowe', spelnia: ['p-p7'] },
    { id: 'p-o8', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa podwykonawcza, § 5', wspiera: ['p-t8'] },
    { id: 'p-t3', rodzaj: 'twierdzenie', tresc: 'Strony podpisały protokół odbioru', spelnia: ['p-p3'] },
    { id: 'p-o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół odbioru', wspiera: ['p-t3'] },
    { id: 'p-o4', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Faktury z terminem płatności', wspiera: ['p-t4'] },
  );
}

async function zweryfikowanaBiblioteka() {
  const { biblioteka } = await wczytajZasoby();
  const podstawy = Object.fromEntries(Object.entries(biblioteka.podstawy).map(([id, p]) => [id, { ...p, status: 'zweryfikowana' }]));
  return { ...biblioteka, podstawy };
}

test('pozew: reguła pomija przesłankę wzorca (wysokość wynagrodzenia); usterka cytuje przepis', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  assert.deepEqual(wynik.poziomy, [1, 2, 3]);
  assert.deepEqual(wynik.stany, { 'p-z1': 'otwarte', 'p-z2': 'zamkniete' });
  assert.deepEqual(kody(wynik), [
    'fakt_bez_oparcia:p-t4',
    'kwota_niezgodna:p-z1',
    'niepewny_wzorzec:p-z1',
    'przeslanka_bez_faktu:p-p3',
    'przeslanka_pominieta:p-r1',
    'zbedny:p-t5',
  ]);
  const u = wynik.usterki.find((x) => x.kod === 'przeslanka_pominieta');
  assert.equal(u.waga, 'usterka');
  assert.equal(u.poziom, 2);
  assert.equal(u.oparte_na_niezweryfikowanej, true);
  assert.match(u.opis, /Wysokość należnego wynagrodzenia/);
  assert.match(u.opis, /art\. 647 KC: „Przez umowę o roboty budowlane/);
  assert.equal(u.zrodlo[0].adres, 'https://api.sejm.gov.pl/eli/acts/DU/2026/795/text.pdf');
  assert.equal(u.zrodlo[0].sprawdzono, '2026-12-04');
  assert.match(u.poprawka, /Dodaj do reguły „Wykonawcy należy się/);
});

test('pozew kompletny wobec wzorca: stan niezweryfikowane, bo wzorzec czeka na prawnika', async () => {
  const wynik = await sprawdzPismo(await pozewKompletny());
  assert.deepEqual(wynik.stany, { 'p-z1': 'niezweryfikowane', 'p-z2': 'zamkniete' });
  assert.deepEqual(kody(wynik), ['niepewny_wzorzec:p-z1']);
});

test('ten sam pozew z zatwierdzonym wzorcem jest zamknięty', async () => {
  const wynik = await sprawdzPismo(await pozewKompletny(), { biblioteka: await zweryfikowanaBiblioteka() });
  assert.deepEqual(wynik.stany, { 'p-z1': 'zamkniete', 'p-z2': 'zamkniete' });
  assert.deepEqual(wynik.usterki, []);
});

test('przesłanka, której wzorzec nie zna, daje uwagę i nie otwiera żądania', async () => {
  let r = await pozewKompletny();
  r = zmien(r, 'p-r1', { przeslanki: ['p-p1', 'p-p2', 'p-p3', 'p-p4', 'p-p7', 'p-p9'] });
  r = dodaj(
    r,
    { id: 'p-p9', rodzaj: 'przeslanka', tresc: 'Pozwany jest przedsiębiorcą' },
    { id: 'p-t9', rodzaj: 'twierdzenie', tresc: 'Pozwany prowadzi działalność gospodarczą', spelnia: ['p-p9'] },
    { id: 'p-o9', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Wydruk z KRS', wspiera: ['p-t9'] },
  );
  const wynik = await sprawdzPismo(r, { biblioteka: await zweryfikowanaBiblioteka() });
  assert.deepEqual(kody(wynik), ['przeslanka_spoza_wzorca:p-r1,p-p9']);
  assert.equal(wynik.usterki[0].waga, 'uwaga');
  assert.deepEqual(wynik.stany, { 'p-z1': 'zamkniete', 'p-z2': 'zamkniete' });
});

test('nieznany wzorzec: ostrzeżenie, poziom 2 tej reguły nie sprawdza', async () => {
  const r = zmien(await pozewKompletny(), 'p-r1', { wzorzec: 'nie_ma_takiej' });
  const wynik = await sprawdzPismo(r);
  assert.deepEqual(kody(wynik), ['wzorzec_nieznany:p-r1']);
  assert.equal(wynik.stany['p-z1'], 'zamkniete');
  assert.deepEqual(wynik.scenariusze, []);
});

test('odpowiedź na pozew: przesłanka pominięta w regule przeciwnika to uwaga dla autora, nie usterka', async () => {
  const wynik = await sprawdzPismo(await wczytaj('odpowiedz-na-pozew'));
  const u = wynik.usterki.find((x) => x.kod === 'przeslanka_pominieta');
  assert.equal(u.waga, 'uwaga');
  assert.deepEqual(u.wezly, ['pz-r1']);
  assert.match(u.poprawka, /nie wykazał przesłanki/);
  assert.deepEqual(wynik.stany, { 'o-z1': 'zamkniete' });
  assert.deepEqual(wynik.scenariusze, []);
});

test('reguła z wcześniejszego własnego pisma (rola wlasne) nie jest opisana jako reguła przeciwnika', async () => {
  const r = await wczytaj('odpowiedz-na-pozew');
  const wlasne = { ...r, dokumenty: r.dokumenty.map((d) => (d.id === 'pozew' ? { ...d, rola: 'wlasne' } : d)) };
  const u = (await sprawdzPismo(wlasne)).usterki.find((x) => x.kod === 'przeslanka_pominieta');
  assert.equal(u.waga, 'uwaga');
  assert.match(u.opis, /^Reguła z wcześniejszego własnego pisma /);
  assert.match(u.poprawka, /^Uzupełnij w tym piśmie/);
});

test('druga podstawa: ogólne roszczenie o zapłatę z umowy', async () => {
  let r = await pozewKompletny();
  r = zmien(r, 'p-r1', { wzorzec: 'zaplata_z_umowy' });
  r = zmien(r, 'p-p1', { odpowiada: ['zobowiazanie'] });
  r = zmien(r, 'p-p2', { odpowiada: undefined });
  r = zmien(r, 'p-p3', { odpowiada: undefined });
  const wynik = await sprawdzPismo(r);
  assert.deepEqual(kody(wynik), ['niepewny_wzorzec:p-z1', 'przeslanka_spoza_wzorca:p-r1,p-p2', 'przeslanka_spoza_wzorca:p-r1,p-p3']);
  assert.deepEqual(wynik.scenariusze.map((s) => s.zarzut), ['przedawnienie', 'potracenie', 'powstrzymanie_sie']);
});

// ---------------------------------------------------------------- brak biblioteki

test('brak biblioteki: wynik jak dotąd (sam poziom 1), także przy wywołaniu jak w web/app.js', async () => {
  const pozew = await wczytaj('pozew');
  const bezBiblioteki = await sprawdzPismo(pozew, { biblioteka: null });
  assert.deepEqual(bezBiblioteki.poziomy, [1]);
  assert.deepEqual(bezBiblioteki.scenariusze, []);
  assert.deepEqual(kody(bezBiblioteki), ['fakt_bez_oparcia:p-t4', 'kwota_niezgodna:p-z1', 'przeslanka_bez_faktu:p-p3', 'zbedny:p-t5']);

  // reguły jako napis (jedyny plik poziom1.lp) i uruchom z jednym argumentem, jak w web/app.js
  const { reguly, biblioteka } = await wczytajZasoby();
  const jakWAplikacji = await sprawdz(pozew, { reguly: reguly['poziom1.lp'], uruchom: async (program) => uruchom(program, 0) });
  const zBibliotekaAleNapisem = await sprawdz(pozew, { reguly: reguly['poziom1.lp'], biblioteka, uruchom: async (program) => uruchom(program, 0) });
  for (const w of [jakWAplikacji, zBibliotekaAleNapisem]) {
    assert.deepEqual(w.stany, bezBiblioteki.stany);
    assert.deepEqual(w.usterki, bezBiblioteki.usterki);
    assert.deepEqual(w.poziomy, [1]);
  }
});

test('każda usterka ma poziom; usterki z biblioteki mają źródło', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  for (const u of wynik.usterki) {
    assert.ok([1, 2, 3].includes(u.poziom), u.kod);
    if (u.poziom > 1 && u.kod !== 'niepewny_wzorzec') assert.ok(u.zrodlo?.length, u.kod);
  }
});
