// Dwanaście typów pism (przyklady/typy/) i indeks przykładów (przyklady/indeks.json).
// Oczekiwane wyniki solvera są zapisane tutaj; ich omówienie jest w docs/typy-pism.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { sprawdzPismo } from '../silnik/node.js';
import { waliduj } from '../silnik/walidacja.js';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));
const kody = (wynik) => wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();

const OCZEKIWANE = {
  'typy/zazalenie.json': {
    stany: { 'z-z1': 'otwarte' },
    usterki: ['atak_bez_podstaw:z-a2', 'brak_wplywu:z-a2'],
  },
  'typy/sprzeciw-od-nakazu.json': {
    stany: { 's-z0': 'otwarte', 's-z1': 'otwarte' },
    usterki: ['fakt_bez_oparcia:s-t0', 'fakt_bez_oparcia:s-t2', 'niepewna_regula:s-r0,s-z0', 'niezaprzeczone:pz-t2,pz-z1', 'niezaprzeczone:pz-t3,pz-z1'],
  },
  'typy/wniosek-o-zabezpieczenie.json': {
    stany: { 'z-z1': 'otwarte' },
    usterki: ['fakt_bez_oparcia:z-t2', 'kwota_niezgodna:z-z1', 'niepewna_regula:z-r1,z-z1', 'niepewna_regula:z-r2,z-z1', 'zbedny:z-t3'],
  },
  'typy/wniosek-o-przywrocenie-terminu.json': {
    stany: { 'z-z1': 'otwarte' },
    usterki: ['niepewna_regula:z-r1,z-z1', 'przeslanka_bez_faktu:z-p5'],
  },
  'typy/wniosek-dowodowy.json': {
    stany: { 'd-z1': 'otwarte' },
    usterki: ['niepewna_regula:d-r1,d-z1', 'przeslanka_bez_faktu:d-p2', 'zbedny:d-t5'],
  },
  'typy/odpowiedz-na-apelacje.json': {
    stany: { 'o-z1': 'otwarte' },
    usterki: ['nie_obala:o-z1,ap-z1,ap-r2', 'niezaprzeczone:ap-t2,ap-z1'],
  },
  'typy/skarga-kasacyjna.json': {
    stany: { 's-z1': 'otwarte', 's-z2': 'otwarte' },
    usterki: ['brak_wplywu:s-a2', 'nie_obala:s-z1,w-roz,w-r2', 'niepewna_regula:s-r1,s-z1', 'niepewna_regula:s-r2,s-z1', 'niepewna_regula:s-r3,s-z2', 'przeslanka_bez_faktu:s-p3', 'przeslanka_bez_faktu:s-p4'],
  },
  'typy/cofniecie-pozwu.json': {
    stany: { 'c-z1': 'otwarte' },
    usterki: ['niepewna_regula:c-r1,c-z1', 'niepewna_regula:c-r2,c-z1', 'niepewna_regula:c-r3,c-z1', 'przeslanka_bez_faktu:c-p1', 'przeslanka_bez_faktu:c-p2', 'przeslanka_bez_faktu:c-p4', 'zbedny:c-t1'],
  },
  'typy/odwolanie-kpa.json': {
    stany: { 'o-z1': 'otwarte' },
    usterki: ['nie_obala:o-z1,d-roz,d-r2', 'niepewna_regula:o-r1,o-z1'],
  },
  'typy/skarga-wsa.json': {
    stany: { 's-z1': 'otwarte' },
    usterki: ['atak_bez_podstaw:s-a2', 'brak_wplywu:s-a2', 'niepewna_regula:s-r1,s-z1', 'przeslanka_bez_faktu:s-p2'],
  },
  'typy/apelacja-karna.json': {
    stany: { 'a-z1': 'zalezy_od_oceny', 'a-z2': 'otwarte' },
    usterki: ['niepewna_regula:a-r1,a-z1', 'niepewna_regula:a-r2,a-z2', 'przeslanka_bez_faktu:a-p3'],
  },
  'typy/akt-oskarzenia.json': {
    stany: { 'k-z1': 'otwarte' },
    usterki: ['przeslanka_bez_faktu:k-p3', 'zbedny:k-t4'],
  },
};

test('indeks: zawiera wszystkie pliki z przyklady/ i przyklady/typy/, a dane zgadzają się z rozbiorami', async () => {
  const indeks = await json('../przyklady/indeks.json');
  const pliki = [
    ...(await readdir(new URL('../przyklady/', import.meta.url))).filter((f) => f.endsWith('.json') && f !== 'indeks.json'),
    ...(await readdir(new URL('../przyklady/typy/', import.meta.url))).filter((f) => f.endsWith('.json')).map((f) => `typy/${f}`),
  ].sort();
  assert.deepEqual(indeks.map((p) => p.plik).sort(), pliki);
  for (const p of indeks) {
    const r = await json(`../przyklady/${p.plik}`);
    assert.deepEqual(Object.keys(p).sort(), ['plik', 'procedura', 'schematy', 'typ', 'tytul'], p.plik);
    assert.equal(p.tytul, r.pismo.tytul, p.plik);
    assert.equal(p.typ, r.pismo.typ, p.plik);
    assert.equal(p.procedura, r.pismo.procedura, p.plik);
    assert.deepEqual(p.schematy, r.pismo.schematy, p.plik);
    assert.match(p.tytul, /przykład schematyczny/, p.plik);
  }
});

test('typy: zestaw pokrywa pięć schematów i cztery procedury', async () => {
  const indeks = await json('../przyklady/indeks.json');
  const typy = indeks.filter((p) => p.plik.startsWith('typy/'));
  assert.equal(typy.length, 12);
  assert.deepEqual([...new Set(typy.flatMap((p) => p.schematy))].sort(), ['kontrola', 'obrona', 'oswiadczenie', 'roszczenie', 'wniosek_procesowy']);
  assert.deepEqual([...new Set(typy.map((p) => p.procedura))].sort(), ['administracyjna', 'cywilna', 'karna', 'sadowoadministracyjna']);
});

test('typy: każdy rozbiór przechodzi schemat JSON i walidację silnika', async () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const schemat = ajv.compile(await json('../schemat/pismo.schema.json'));
  for (const plik of Object.keys(OCZEKIWANE)) {
    const r = await json(`../przyklady/${plik}`);
    assert.equal(schemat(r), true, `${plik}: ${JSON.stringify(schemat.errors)}`);
    assert.deepEqual(waliduj(r), [], plik);
  }
});

test('typy: reguły procesowe mają źródło i status „niezweryfikowana”', async () => {
  for (const plik of Object.keys(OCZEKIWANE)) {
    const r = await json(`../przyklady/${plik}`);
    for (const w of r.wezly.filter((x) => x.rodzaj === 'regula' && x.zrodlo)) {
      assert.equal(w.status, 'niezweryfikowana', `${plik} ${w.id}`);
      assert.match(w.zrodlo.akt, /^DU\/\d{4}\/\d+$/, `${plik} ${w.id}`);
      assert.equal(w.zrodlo.na_dzien, '2026-12-04', `${plik} ${w.id}`);
    }
  }
});

for (const [plik, oczekiwane] of Object.entries(OCZEKIWANE)) {
  test(`typy: wynik solvera dla ${plik}`, async () => {
    const wynik = await sprawdzPismo(await json(`../przyklady/${plik}`));
    assert.equal(wynik.poprawny, true);
    assert.deepEqual(wynik.stany, oczekiwane.stany);
    assert.deepEqual(kody(wynik), [...oczekiwane.usterki].sort());
  });
}

// ---------------------------------------------------------------- granice schematu (docs/typy-pism.md, „Dwa eksperymenty”)
// Test „ograniczenie” utrwala zachowanie bez pola regula.rola: reguła bez roli dalej łączy się z zarzutami przez „lub”.

test('ograniczenie: reguła dopuszczalności łączy się z zarzutami przez „lub” i maskuje nie_obala', async () => {
  const r = await json('../przyklady/typy/skarga-kasacyjna.json');
  const bezLuk = { ...r, wezly: r.wezly.filter((w) => !['s-z2', 's-r3', 's-p4', 's-a2', 's-r2', 's-p2', 's-p3', 's-t2', 's-o2'].includes(w.id)) };
  const przed = await sprawdzPismo(bezLuk);
  assert.deepEqual(przed.stany, { 's-z1': 'otwarte' });
  const zDopuszczalnoscia = {
    ...bezLuk,
    wezly: [
      ...bezLuk.wezly,
      { id: 'x-r', rodzaj: 'regula', tresc: 'Skarga kasacyjna jest dopuszczalna, gdy wartość przedmiotu zaskarżenia wynosi co najmniej 50 000 zł', przeslanki: ['x-p'], skutek: 's-z1' },
      { id: 'x-p', rodzaj: 'przeslanka', tresc: 'Wartość przedmiotu zaskarżenia wynosi co najmniej 50 000 zł' },
      { id: 'x-t', rodzaj: 'twierdzenie', tresc: 'Wartość przedmiotu zaskarżenia wynosi 60 000 zł', spelnia: ['x-p'] },
      { id: 'x-o', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Zaskarżony wyrok', wspiera: ['x-t'] },
    ],
  };
  const po = await sprawdzPismo(zDopuszczalnoscia);
  assert.deepEqual(po.stany, { 's-z1': 'niezweryfikowane' });
  assert.ok(kody(po).includes('nie_obala:s-z1,w-roz,w-r2'));
});

// Brak 1 z docs/typy-pism.md usunięty (gałąź agent/pojedynek-silnik): silnik ocenia ataki przeciwnika
// semantyką ugruntowaną, więc pismo może bronić orzeczenia, odpierając zarzuty środka zaskarżenia.
const OBRONA_WYROKU = {
  wersja: '0.1',
  pismo: { id: 'odp' },
  dokumenty: [{ id: 'wyrok', rola: 'sad' }, { id: 'apel', rola: 'przeciwnik' }],
  wezly: [
    { id: 'w-roz', rodzaj: 'rozstrzygniecie', dokument: 'wyrok', tresc: 'Zasądzono wynagrodzenie' },
    { id: 'w-r', rodzaj: 'regula', dokument: 'wyrok', tresc: 'Wynagrodzenie należy się za odebrane roboty', przeslanki: ['w-p'], skutek: 'w-roz' },
    { id: 'w-p', rodzaj: 'przeslanka', dokument: 'wyrok', tresc: 'Roboty odebrano' },
    { id: 'w-t', rodzaj: 'twierdzenie', dokument: 'wyrok', tresc: 'Protokół odbioru podpisano', spelnia: ['w-p'] },
    { id: 'ap-z', rodzaj: 'zadanie', dokument: 'apel', tresc: 'Zmiana wyroku', przeciw: 'w-roz' },
    { id: 'ap-a', rodzaj: 'atak', dokument: 'apel', typ: 'zaprzeczenie', cel: 'w-t', tresc: 'Protokół podpisała osoba bez umocowania' },
    { id: 'o-z', rodzaj: 'zadanie', tresc: 'Oddalenie apelacji', przeciw: 'ap-z' },
    { id: 'o-a', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'ap-a', tresc: 'Osoba była umocowana' },
  ],
};

test('obrona orzeczenia: kontratak na zarzut apelacji odpiera go i żądanie oddalenia apelacji wynika', async () => {
  const wynik = await sprawdzPismo(OBRONA_WYROKU);
  assert.deepEqual(wynik.stany, { 'o-z': 'zamkniete' });
  assert.deepEqual(kody(wynik), []);
  assert.equal(wynik.stanyWezlow['w-roz'], 'stoi');
});

test('obrona orzeczenia: bez odpowiedzi na zarzut apelacji żądanie nie wynika, a usterka wskazuje ten zarzut', async () => {
  const drugi = { id: 'ap-a2', rodzaj: 'atak', dokument: 'apel', typ: 'zarzut', cel: 'w-p', tresc: 'Odbiór był częściowy' };
  const wynik = await sprawdzPismo({ ...OBRONA_WYROKU, wezly: [...OBRONA_WYROKU.wezly, drugi] });
  assert.deepEqual(wynik.stany, { 'o-z': 'otwarte' });
  assert.deepEqual(kody(wynik), ['nie_odpiera:o-z,ap-z,ap-a2']);
});

// Brak 2: reguła z rolą „dopuszczalnosc” łączy się z zarzutami przez „i”.
test('dopuszczalność: reguła z rolą dopuszczalnosc nie zastępuje zarzutów (koniunkcja)', async () => {
  const r = await json('../przyklady/typy/skarga-kasacyjna.json');
  const bezLuk = { ...r, wezly: r.wezly.filter((w) => !['s-z2', 's-r3', 's-p4', 's-a2', 's-r2', 's-p2', 's-p3', 's-t2', 's-o2'].includes(w.id)) };
  const warunek = (t) => [
    { id: 'x-r', rodzaj: 'regula', rola: 'dopuszczalnosc', tresc: 'Skarga kasacyjna jest dopuszczalna, gdy wartość przedmiotu zaskarżenia wynosi co najmniej 50 000 zł', przeslanki: ['x-p'], skutek: 's-z1' },
    { id: 'x-p', rodzaj: 'przeslanka', tresc: 'Wartość przedmiotu zaskarżenia wynosi co najmniej 50 000 zł' },
    ...t,
  ];
  const fakt = [
    { id: 'x-t', rodzaj: 'twierdzenie', tresc: 'Wartość przedmiotu zaskarżenia wynosi 60 000 zł', spelnia: ['x-p'] },
    { id: 'x-o', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Zaskarżony wyrok', wspiera: ['x-t'] },
  ];
  // warunek spełniony, ale zarzuty nie obalają wyroku: żądanie nie wynika (wcześniej „lub” dawało niezweryfikowane)
  let wynik = await sprawdzPismo({ ...bezLuk, wezly: [...bezLuk.wezly, ...warunek(fakt)] });
  assert.deepEqual(wynik.stany, { 's-z1': 'otwarte' });
  assert.ok(kody(wynik).includes('nie_obala:s-z1,w-roz,w-r2'));
  // zarzuty obalają wyrok, ale warunek dopuszczalności nie jest spełniony: żądanie nie wynika
  const zarzut = { id: 'x-a', rodzaj: 'atak', typ: 'zarzut', cel: 'w-r2', tresc: 'Druga podstawa wyroku narusza prawo materialne' };
  const zarzutT = { id: 'x-t2', rodzaj: 'twierdzenie', tresc: 'Sąd zastosował przepis nieobowiązujący w dniu zdarzenia', spelnia: ['x-a'] };
  const zarzutO = { id: 'x-o2', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Dziennik Ustaw', wspiera: ['x-t2'] };
  wynik = await sprawdzPismo({ ...bezLuk, wezly: [...bezLuk.wezly, zarzut, zarzutT, zarzutO, ...warunek([])] });
  assert.deepEqual(wynik.stany, { 's-z1': 'otwarte' });
  assert.ok(kody(wynik).includes('warunek_niespelniony:s-z1,x-r'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('nie_obala')));
  // oba spełnione: żądanie wynika, a wynik zależy tylko od zatwierdzenia reguł
  wynik = await sprawdzPismo({ ...bezLuk, wezly: [...bezLuk.wezly, zarzut, zarzutT, zarzutO, ...warunek(fakt)] });
  assert.deepEqual(wynik.stany, { 's-z1': 'niezweryfikowane' });
});
