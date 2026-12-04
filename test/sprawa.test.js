// Moduł sprawy: tworzenie i dodawanie bez mutacji, przeniesienie zapisu wersji 1 i 2, plik sprawy, zgodność ze schematem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  nowaSprawa, dodajPismo, dodajDokument, dodajFakt, migruj, walidujSprawe, sprawdzKsztaltSprawy,
  zapiszDoPliku, wczytajZPliku, zbudujMape,
} from '../sprawa/sprawa.js';
import { nowaSprawa as nowaSprawaV2, nowePismo } from '../web/stan.js';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));
const tekst = async (sciezka) => readFile(new URL(sciezka, import.meta.url), 'utf8');

const zamroz = (o) => {
  if (o && typeof o === 'object') { Object.values(o).forEach(zamroz); Object.freeze(o); }
  return o;
};

async function walidatorSchematu() {
  const ajv = new Ajv2020({ allErrors: true });
  addFormats(ajv);
  ajv.addSchema(await json('../schemat/pismo.schema.json'));
  return ajv.compile(await json('../schemat/sprawa.schema.json'));
}

test('nowa sprawa ma wersję 3, puste pisma i stan faktyczny i jest poprawna', async () => {
  const s = nowaSprawa({ nazwa: 'Test' });
  assert.equal(s.wersja, 3);
  assert.equal(s.nazwa, 'Test');
  assert.deepEqual(s.pisma, []);
  assert.deepEqual(s.stanFaktyczny, { tekst: '', dokumenty: [], fakty: [] });
  assert.equal(s.biezace, null);
  assert.deepEqual(walidujSprawe(s), []);
  const schemat = await walidatorSchematu();
  assert.equal(schemat(s), true, JSON.stringify(schemat.errors));
});

test('dodajPismo, dodajDokument i dodajFakt zwracają nową sprawę i nie zmieniają starej', async () => {
  const s0 = zamroz(nowaSprawa());
  const s1 = zamroz(dodajPismo(s0, { strona: 'moja', typ: 'pozew', data: '2026-09-01', tekst: 'Wnoszę o…' }));
  const s2 = zamroz(dodajPismo(s1, { strona: 'przeciwnik', typ: 'odpowiedz_na_pozew' }));
  const s3 = zamroz(dodajDokument(s2, { tytul: 'Umowa', tekst: 'Umowa zawarta 10 marca 2026 r.', zlozyl: 'moja' }));
  const s4 = zamroz(dodajFakt(s3, { tresc: 'Umowa zawarta 10 marca 2026 r.', data: '2026-03-10', status: 'z_dokumentu', fragment: { dokument: 'd1', cytat: 'zawarta 10 marca' }, zrodlo: 'model' }));
  const s5 = dodajFakt(s4, { tresc: 'Pozwany nie zapłacił.', status: 'sporny' });

  assert.equal(s0.pisma.length, 0);
  assert.equal(s1.pisma.length, 1);
  assert.deepEqual(s2.pisma.map((p) => [p.id, p.strona]), [['p1', 'moja'], ['p2', 'przeciwnik']]);
  assert.equal(s2.biezace, 'p2', 'nowe pismo staje się bieżące');
  assert.equal(s1.biezace, 'p1');
  assert.deepEqual(s2.pisma[1], { id: 'p2', strona: 'przeciwnik', typ: 'odpowiedz_na_pozew', data: '', tekst: '', rozbior: null, zatwierdzenia: {} });
  assert.equal(s2.stanFaktyczny.dokumenty.length, 0);

  assert.deepEqual(s3.stanFaktyczny.dokumenty, [{ id: 'd1', rola: 'wlasne', tytul: 'Umowa', tekst: 'Umowa zawarta 10 marca 2026 r.', data: null, zlozyl: 'moja' }]);
  assert.equal(s3.pisma, s2.pisma, 'pisma bez zmian są współdzielone');

  const [f1] = s4.stanFaktyczny.fakty;
  assert.equal(f1.id, 'sf1');
  assert.deepEqual(f1.dokumenty, ['d1'], 'dokument fragmentu trafia na listę dokumentów faktu');
  assert.equal(f1.zatwierdzony, false, 'fakt od modelu czeka na zatwierdzenie');
  const f2 = s5.stanFaktyczny.fakty[1];
  assert.equal(f2.id, 'sf2');
  assert.equal(f2.zrodlo, 'uzytkownik');
  assert.equal(f2.zatwierdzony, true, 'fakt wpisany przez użytkownika jest zatwierdzony');
  assert.equal(s4.stanFaktyczny.fakty.length, 1);

  assert.deepEqual(walidujSprawe(s5), []);
  const schemat = await walidatorSchematu();
  assert.equal(schemat(s5), true, JSON.stringify(schemat.errors));
});

test('dodawanie odrzuca złe wartości', () => {
  const s = nowaSprawa();
  assert.throws(() => dodajPismo(s, { strona: 'powod' }), /strona/);
  assert.throws(() => dodajDokument(s, { zlozyl: 'ktos' }), /zlozyl/);
  assert.throws(() => dodajFakt(s, { tresc: '' }), /treść/);
  assert.throws(() => dodajFakt(s, { tresc: 'x', status: 'prawdziwy' }), /status/);
});

test('identyfikatory pism omijają identyfikatory dokumentów i nie powtarzają się', () => {
  let s = nowaSprawa();
  s = { ...s, stanFaktyczny: { ...s.stanFaktyczny, dokumenty: [{ id: 'p1', tytul: 'dziwny' }] } };
  s = dodajPismo(s, { strona: 'moja' });
  assert.equal(s.pisma[0].id, 'p2');
  s = dodajDokument(s, {});
  assert.equal(s.stanFaktyczny.dokumenty[1].id, 'd1');
});

// zapis wersji 2 zbudowany funkcjami aplikacji (web/stan.js), po drodze przez JSON jak w IndexedDB
async function zapisWersji2() {
  const pozew = await json('../przyklady/pozew.json');
  const v2 = nowaSprawaV2();
  const p1 = v2.pisma[0];
  Object.assign(p1, {
    typ: 'pozew', data: '2026-11-20', tekst: 'Treść pozwu', rozbior: pozew, zrodloRozbioru: 'przyklad',
    zatwierdzenia: Object.fromEntries(pozew.wezly.map((w) => [w.id, true])),
    metryka: { czas: 12 },
  });
  const p2 = nowePismo({ strona: 'przeciwnik', typ: 'odpowiedz_na_pozew', tekst: 'Treść odpowiedzi' });
  p2.odniesienie = { pismo: 'Treść odpowiedzi', dokumenty: { [p1.id]: 'Treść pozwu', 'dok-1': 'Umowa' }, mapa: null, anonimizowane: false };
  v2.pisma.push(p2);
  v2.biezace = p2.id;
  v2.nazwa = 'Sprawa z aplikacji';
  v2.stanFaktyczny.dokumenty.push({ id: 'dok-1', rola: 'sad', tytul: 'Postanowienie', tekst: 'Treść postanowienia' });
  v2.stanFaktyczny.tekst = 'Opis od użytkownika';
  return JSON.parse(JSON.stringify(v2));
}

test('zapis wersji 2 z aplikacji przenosi się do wersji 3 i jest poprawną sprawą', async () => {
  const v2 = await zapisWersji2();
  const kopia = structuredClone(v2);
  const s = migruj(v2);
  assert.deepEqual(v2, kopia, 'migruj nie zmienia zapisu');

  assert.equal(s.wersja, 3);
  assert.equal(s.id, v2.id);
  assert.equal(s.nazwa, 'Sprawa z aplikacji');
  assert.deepEqual(s.pisma.map((p) => [p.id, p.strona, p.typ]), [['p1', 'moja', 'pozew'], ['p2', 'przeciwnik', 'odpowiedz_na_pozew']]);
  assert.equal(s.biezace, 'p2');
  assert.deepEqual(s.stanFaktyczny.fakty, []);
  assert.equal(s.stanFaktyczny.tekst, 'Opis od użytkownika');
  assert.deepEqual(s.stanFaktyczny.dokumenty, [{ id: 'dok-1', rola: 'sad', tytul: 'Postanowienie', tekst: 'Treść postanowienia', data: null, zlozyl: 'sad' }]);
  assert.deepEqual(s.strony, { moja: { nazwa: '', rola: null }, przeciwnik: { nazwa: '', rola: null } });
  // pola robocze aplikacji zostają, klucze odniesienia idą za nowymi id pism
  assert.deepEqual(s.pisma[0].metryka, { czas: 12 });
  assert.equal(s.pisma[0].zrodloRozbioru, 'przyklad');
  assert.deepEqual(Object.keys(s.pisma[1].odniesienie.dokumenty), ['p1', 'dok-1']);
  assert.deepEqual(s.anonimizacja, v2.anonimizacja);

  assert.deepEqual(walidujSprawe(s), []);
  const schemat = await walidatorSchematu();
  assert.equal(schemat(s), true, JSON.stringify(schemat.errors));

  // zatwierdzenia przeszły: mapa ma wszystkie węzły pozwu
  const mapa = zbudujMape(s);
  assert.equal(mapa.wezly.length, s.pisma[0].rozbior.wezly.length);
  assert.ok(mapa.wezly.every((w) => w.id.startsWith('p1__')));
});

test('rozbiór wersji 2 wskazujący inne pismo jako dokument dostaje nowe id pisma i zgłoszenie węzła spoza pisma', async () => {
  const v2 = await zapisWersji2();
  const stareId = v2.pisma[0].id;
  v2.pisma[1].rozbior = {
    wersja: '0.1',
    pismo: { id: 'odpowiedz' },
    dokumenty: [{ id: stareId, rola: 'przeciwnik' }],
    wezly: [
      { id: 'pz-t1', rodzaj: 'twierdzenie', dokument: stareId, tresc: 'Twierdzenie pozwu rozłożone od nowa' },
      { id: 'o-a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'pz-t1', tresc: 'Zaprzeczenie' },
    ],
  };
  v2.pisma[1].zatwierdzenia = { 'pz-t1': true, 'o-a1': true };
  const s = migruj(v2);
  const r = s.pisma[1].rozbior;
  assert.equal(r.dokumenty[0].id, 'p1');
  assert.equal(r.wezly[0].dokument, 'p1');
  const bledy = walidujSprawe(s);
  assert.deepEqual(bledy.map((b) => [b.kod, b.pismo, b.wezel]), [['wezel_spoza_pisma', 'p2', 'pz-t1']]);
  // w mapie węzeł spoza pisma wypada, a atak na niego traci wymagany cel
  const mapa = zbudujMape(s);
  assert.deepEqual(mapa.pominiete.filter((x) => x.id.startsWith('p2__')).map((x) => [x.id, x.powod]), [
    ['p2__pz-t1', 'spoza_pisma'], ['p2__o-a1', 'brak_wymaganego_odwolania'],
  ]);
});

test('zapis wersji 1 (płaski) przenosi się do wersji 3', () => {
  const v1 = {
    tekst: 'Pozew', typ: 'pozew', utworzono: '2026-01-01T00:00:00.000Z',
    rozbior: { wersja: '0.1', pismo: { id: 'pozew' }, wezly: [{ id: 't1', rodzaj: 'twierdzenie', tresc: 'Fakt' }] },
    zatwierdzone: { t1: true },
    dokumenty: [{ id: 'dok-1', rola: 'przeciwnik', tytul: 'Pismo przeciwnika', tekst: 'x' }],
  };
  const s = migruj(v1);
  assert.equal(s.wersja, 3);
  assert.equal(s.utworzono, '2026-01-01T00:00:00.000Z');
  assert.equal(s.pisma.length, 1);
  assert.deepEqual([s.pisma[0].id, s.pisma[0].strona, s.pisma[0].tekst], ['p1', 'moja', 'Pozew']);
  assert.deepEqual(s.pisma[0].zatwierdzenia, { t1: true });
  assert.equal(s.stanFaktyczny.dokumenty[0].zlozyl, 'przeciwnik');
  assert.equal(s.biezace, 'p1');
  assert.deepEqual(walidujSprawe(s), []);
});

test('migruj: wersja 3 wraca uzupełniona, nowsza wersja i nie-obiekt są odrzucane', () => {
  const s = dodajPismo(nowaSprawa(), { strona: 'moja' });
  const { strony: _s, ...bezStron } = s;
  const m = migruj({ ...bezStron, stanFaktyczny: { dokumenty: [] } });
  assert.deepEqual(m.stanFaktyczny.fakty, []);
  assert.deepEqual(m.strony.moja, { nazwa: '', rola: null });
  assert.deepEqual(migruj(migruj(s)), migruj(s));
  assert.throws(() => migruj({ ...s, wersja: 4 }), /nowszą/);
  assert.throws(() => migruj(null), /obiektem/);
});

test('zapis do pliku i odczyt dają tę samą sprawę; plik bez pola format jest odrzucany', async () => {
  const s = wczytajZPliku(await tekst('./fixtures/sprawa/dwa-pisma.json'));
  const plik = zapiszDoPliku(s);
  assert.equal(JSON.parse(plik).format, 'solverito-sprawa');
  assert.deepEqual(wczytajZPliku(plik), s);
  assert.equal('format' in wczytajZPliku(plik), false);
  assert.throws(() => wczytajZPliku(JSON.stringify(s)), /format/);
  assert.throws(() => wczytajZPliku('{ nie json'), /JSON/);
  // plik ze starszym zapisem przechodzi przez migruj
  const v2 = await zapisWersji2();
  const zPliku = wczytajZPliku(JSON.stringify({ format: 'solverito-sprawa', ...v2 }));
  assert.equal(zPliku.wersja, 3);
  assert.deepEqual(walidujSprawe(zPliku), []);
});

test('kontrola kształtu zgadza się ze schematem JSON', async () => {
  const schemat = await walidatorSchematu();
  const s = wczytajZPliku(await tekst('./fixtures/sprawa/dwa-pisma.json'));
  const zmien = (f) => { const k = structuredClone(s); f(k); return k; };
  const przypadki = [
    ['poprawna', s, true],
    ['wersja 2', zmien((k) => { k.wersja = 2; }), false],
    ['zła strona pisma', zmien((k) => { k.pisma[0].strona = 'powod'; }), false],
    ['id pisma z „__”', zmien((k) => { k.pisma[0].id = 'p__1'; }), false],
    ['id pisma z „_” na końcu', zmien((k) => { k.pisma[0].id = 'p1_'; }), false],
    ['pole robocze pisma', zmien((k) => { k.pisma[0].wynik = { cokolwiek: 1 }; }), true],
    ['pusta data pisma', zmien((k) => { k.pisma[0].data = ''; }), true],
    ['zła data pisma', zmien((k) => { k.pisma[0].data = '2026-02-30'; }), false],
    ['zatwierdzenie nie-boolean', zmien((k) => { k.pisma[0].zatwierdzenia.z1 = 'tak'; }), false],
    ['zły status faktu', zmien((k) => { k.stanFaktyczny.fakty[0].status = 'moja_wersja'; }), false],
    ['nieznane pole faktu', zmien((k) => { k.stanFaktyczny.fakty[0].pewnosc = 1; }), false],
    ['fakt bez treści', zmien((k) => { k.stanFaktyczny.fakty[0].tresc = ''; }), false],
    ['fragment bez cytatu', zmien((k) => { delete k.stanFaktyczny.fakty[0].fragment.cytat; }), false],
    ['fragment null', zmien((k) => { k.stanFaktyczny.fakty[0].fragment = null; }), true],
    ['nieznane pole dokumentu', zmien((k) => { k.stanFaktyczny.dokumenty[0].autor = 'x'; }), false],
    ['zły zlozyl', zmien((k) => { k.stanFaktyczny.dokumenty[0].zlozyl = 'biegly'; }), false],
    ['zła rola strony', zmien((k) => { k.strony.moja.rola = 'wierzyciel'; }), false],
    ['rola strony null', zmien((k) => { k.strony.moja.rola = null; }), true],
    ['brak faktów', zmien((k) => { delete k.stanFaktyczny.fakty; }), false],
    ['rozbiór jako napis', zmien((k) => { k.pisma[0].rozbior = 'x'; }), false],
  ];
  for (const [nazwa, sprawa, oczekiwane] of przypadki) {
    assert.equal(schemat(sprawa), oczekiwane, `ajv, ${nazwa}: ${JSON.stringify(schemat.errors)}`);
    const bledy = sprawdzKsztaltSprawy(sprawa);
    assert.equal(bledy.length === 0, oczekiwane, `kod, ${nazwa}: ${JSON.stringify(bledy)}`);
  }
});
