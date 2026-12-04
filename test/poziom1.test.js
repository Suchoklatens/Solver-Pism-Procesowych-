import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sprawdzPismo as sprawdzZBiblioteka } from '../silnik/node.js';
import { waliduj } from '../silnik/walidacja.js';

// Te testy dotyczą poziomu 1, więc sprawdzają rozbiór bez biblioteki podstaw prawnych.
// Poziomy 2 i 3 na tych samych przykładach: test/poziom2.test.js i test/poziom3.test.js.
const sprawdzPismo = (rozbior) => sprawdzZBiblioteka(rozbior, { biblioteka: null });

const wczytaj = async (nazwa) => JSON.parse(await readFile(new URL(`../przyklady/${nazwa}.json`, import.meta.url), 'utf8'));
const kody = (wynik) => wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();
const bez = (rozbior, ...ids) => ({ ...rozbior, wezly: rozbior.wezly.filter((w) => !ids.includes(w.id)) });
const zmien = (rozbior, id, zmiana) => ({ ...rozbior, wezly: rozbior.wezly.map((w) => (w.id === id ? { ...w, ...zmiana } : w)) });
const dodaj = (rozbior, ...nowe) => ({ ...rozbior, wezly: [...rozbior.wezly, ...nowe] });

// ---------------------------------------------------------------- kontrola (apelacja)

test('apelacja: wyrok ostaje się na podstawie, której apelacja nie podważa', async () => {
  const wynik = await sprawdzPismo(await wczytaj('apelacja'));
  assert.equal(wynik.poprawny, true);
  assert.deepEqual(wynik.stany, { 'a-z1': 'otwarte' });
  assert.deepEqual(kody(wynik), ['brak_wplywu:a-a1', 'nie_obala:a-z1,w-roz,w-r2']);
  assert.deepEqual(wynik.zalozenia.map((z) => [z.ocena, z.zadanie, z.rozstrzyga]), [['a-oc1', 'a-z1', false]]);
  assert.equal(wynik.stanyWezlow['w-t1'], 'podwazony');
  assert.equal(wynik.stanyWezlow['w-r2'], 'stoi');
  assert.equal(wynik.stanyWezlow['w-r1'], 'upada');
});

const DRUGI_ZARZUT = [
  { id: 'a-a2', rodzaj: 'atak', typ: 'uchybienie', prawo: 'procesowe', wplyw_na_wynik: true, cel: 'w-t2', tresc: 'Sąd pominął kosztorys powykonawczy złożony na rozprawie' },
  { id: 'a-t2', rodzaj: 'twierdzenie', tresc: 'Kosztorys powykonawczy został złożony na rozprawie', spelnia: ['a-a2'] },
  { id: 'a-o2', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół rozprawy', wspiera: ['a-t2'] },
];

test('apelacja: po dodaniu zarzutu przeciw drugiej podstawie żądanie wynika, ale zależy od oceny', async () => {
  const rozbior = zmien(dodaj(await wczytaj('apelacja'), ...DRUGI_ZARZUT), 'a-a1', { wplyw_na_wynik: true });
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'a-z1': 'zalezy_od_oceny' });
  assert.deepEqual(kody(wynik), []);
  assert.deepEqual(wynik.zalozenia.map((z) => z.rozstrzyga), [true]);
});

test('apelacja: bez oceny i z kompletem zarzutów żądanie jest zamknięte', async () => {
  const rozbior = bez(zmien(dodaj(await wczytaj('apelacja'), ...DRUGI_ZARZUT), 'a-a1', { wplyw_na_wynik: true }), 'a-oc1');
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'a-z1': 'zamkniete' });
  assert.deepEqual(wynik.usterki, []);
});

test('apelacja: nierozłożone uzasadnienie wyroku jest zgłaszane, a nie przemilczane', async () => {
  const rozbior = bez(await wczytaj('apelacja'), 'w-r1', 'w-p1', 'w-t1', 'w-r2', 'w-p2', 'w-t2', 'a-a1', 'a-t1', 'a-o1', 'a-oc1');
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'a-z1': 'otwarte' });
  assert.deepEqual(kody(wynik), ['cel_nierozlozony:a-z1', 'zadanie_bez_podstawy:a-z1']);
});

test('apelacja: zarzut, który nie trafia w nic pod rozstrzygnięciem, jest chybiony', async () => {
  const rozbior = dodaj(
    await wczytaj('apelacja'),
    { id: 'w-t9', rodzaj: 'twierdzenie', dokument: 'wyrok', tresc: 'Strony prowadziły korespondencję mailową' },
    { id: 'a-a9', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'w-t9', tresc: 'Strony nie prowadziły korespondencji mailowej' },
  );
  const wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('chybiony:a-a9'));
});

test('zarzut bez wskazanej podstawy dostaje ostrzeżenie', async () => {
  const wynik = await sprawdzPismo(bez(await wczytaj('apelacja'), 'a-t1', 'a-o1', 'a-oc1'));
  assert.ok(kody(wynik).includes('atak_bez_podstaw:a-a1'));
});

// ---------------------------------------------------------------- roszczenie (pozew)

test('pozew: luki w przesłankach i dowodach, niezgodna kwota, zbędne twierdzenie', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  assert.deepEqual(wynik.stany, { 'p-z1': 'otwarte', 'p-z2': 'zamkniete' });
  assert.deepEqual(kody(wynik), [
    'fakt_bez_oparcia:p-t4',
    'kwota_niezgodna:p-z1',
    'przeslanka_bez_faktu:p-p3',
    'zbedny:p-t5',
  ]);
  assert.equal(wynik.stanyWezlow['p-r1'], 'otwarty');
  assert.equal(wynik.stanyWezlow['p-r2'], undefined);
});

test('pozew: wykluczające się twierdzenia są usterką, gdy żądania nie są ewentualne', async () => {
  const rozbior = zmien(await wczytaj('pozew'), 'p-z2', { ewentualne_wobec: undefined });
  const wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('sprzecznosc:p-t1,p-t6'));
});

test('pozew: po uzupełnieniu luk i kwoty oba żądania są zamknięte', async () => {
  let rozbior = await wczytaj('pozew');
  rozbior = zmien(rozbior, 'p-z1', { kwota: '90 000,00 zł' });
  rozbior = bez(rozbior, 'p-t5');
  rozbior = dodaj(
    rozbior,
    { id: 'p-t3', rodzaj: 'twierdzenie', tresc: 'Strony podpisały protokół odbioru', spelnia: ['p-p3'] },
    { id: 'p-o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół odbioru', wspiera: ['p-t3'] },
    { id: 'p-o4', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Faktury z terminem płatności', wspiera: ['p-t4'] },
  );
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'p-z1': 'zamkniete', 'p-z2': 'zamkniete' });
  assert.deepEqual(wynik.usterki, []);
});

test('reguła niezatwierdzona przez prawnika obniża stan żądania', async () => {
  let rozbior = bez(await wczytaj('pozew'), 'p-z1', 'p-r1', 'p-p1', 'p-p2', 'p-p3', 'p-p4', 'p-t1', 'p-o1', 'p-t2', 'p-o2', 'p-t4', 'p-t5');
  rozbior = zmien(zmien(rozbior, 'p-z2', { ewentualne_wobec: undefined }), 'p-t6', { wyklucza: undefined });
  rozbior = zmien(rozbior, 'p-r2', { status: 'niezweryfikowana' });
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'p-z2': 'niezweryfikowane' });
  assert.deepEqual(kody(wynik), ['niepewna_regula:p-r2,p-z2']);
});

// ---------------------------------------------------------------- obrona (odpowiedź na pozew)

test('odpowiedź na pozew: obrona obala roszczenie, dwa twierdzenia powoda zostają bez odpowiedzi', async () => {
  const wynik = await sprawdzPismo(await wczytaj('odpowiedz-na-pozew'));
  assert.deepEqual(wynik.stany, { 'o-z1': 'zamkniete' });
  assert.deepEqual(kody(wynik), ['niezaprzeczone:pz-t2,pz-z1', 'niezaprzeczone:pz-t4,pz-z1']);
  assert.deepEqual(wynik.zalozenia.map((z) => z.rozstrzyga), [false]);
});

test('odpowiedź na pozew: gdy zostaje sam zarzut wadliwości, wynik zależy od oceny istotności wady', async () => {
  const wynik = await sprawdzPismo(bez(await wczytaj('odpowiedz-na-pozew'), 'o-a1'));
  assert.deepEqual(wynik.stany, { 'o-z1': 'zalezy_od_oceny' });
  assert.ok(kody(wynik).includes('niezaprzeczone:pz-t3,pz-z1'));
});

test('odpowiedź na pozew bez żadnego zarzutu: żądanie oddalenia nie ma podstawy', async () => {
  const wynik = await sprawdzPismo(bez(await wczytaj('odpowiedz-na-pozew'), 'o-a1', 'o-a2', 'o-t2', 'o-o2', 'o-oc1'));
  assert.deepEqual(wynik.stany, { 'o-z1': 'otwarte' });
  assert.ok(kody(wynik).includes('zadanie_bez_podstawy:o-z1'));
});

test('zarzut wymierzony wprost w roszczenie (np. przedawnienie) obala je bez podważania przesłanek', async () => {
  let rozbior = bez(await wczytaj('odpowiedz-na-pozew'), 'o-a1', 'o-a2', 'o-t2', 'o-o2', 'o-oc1');
  rozbior = dodaj(
    rozbior,
    { id: 'o-a3', rodzaj: 'atak', typ: 'zarzut', cel: 'pz-z1', tresc: 'Roszczenie jest przedawnione' },
    { id: 'o-r3', rodzaj: 'regula', tresc: 'Roszczenie przedawnia się po upływie ustawowego terminu od wymagalności', przeslanki: ['o-p3'], skutek: 'o-a3' },
    { id: 'o-p3', rodzaj: 'przeslanka', tresc: 'Termin przedawnienia upłynął przed wniesieniem pozwu' },
    { id: 'o-t3', rodzaj: 'twierdzenie', tresc: 'Faktury były wymagalne ponad trzy lata przed wniesieniem pozwu', spelnia: ['o-p3'] },
    { id: 'o-o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Faktury i data prezentaty pozwu', wspiera: ['o-t3'] },
  );
  const wynik = await sprawdzPismo(rozbior);
  assert.deepEqual(wynik.stany, { 'o-z1': 'zamkniete' });
  assert.ok(!kody(wynik).some((k) => k.startsWith('nie_obala')));
});

// ---------------------------------------------------------------- walidacja rozbioru

test('walidacja: przykłady są poprawne', async () => {
  for (const nazwa of ['apelacja', 'pozew', 'odpowiedz-na-pozew']) assert.deepEqual(waliduj(await wczytaj(nazwa)), [], nazwa);
});

test('walidacja: nieistniejące odwołanie, powtórzony identyfikator i cykl', async () => {
  const pozew = await wczytaj('pozew');
  assert.ok(waliduj(zmien(pozew, 'p-t1', { spelnia: ['nie-ma'] })).some((b) => b.kod === 'zle_odwolanie'));
  assert.ok(waliduj(dodaj(pozew, { ...pozew.wezly[0] })).some((b) => b.kod === 'powtorzony_identyfikator'));
  const cykl = dodaj(pozew, { id: 'p-r9', rodzaj: 'regula', tresc: 'Reguła zapętlona', przeslanki: ['p-p1'], skutek: 'p-p1' });
  assert.ok(waliduj(cykl).some((b) => b.kod === 'cykl'));
  const wynik = await sprawdzPismo(cykl);
  assert.equal(wynik.poprawny, false);
});

// ---------------------------------------------------------------- wniosek a zarzuty (apelacja)

test('apelacja: wniosek o zmianę jest uzasadniony zarzutem oznaczonym jako uzasadniający zmianę', async () => {
  const wynik = await sprawdzPismo(await wczytaj('apelacja'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('wniosek_bez_zarzutu')));
});

test('apelacja: wniosek o uchylenie i przekazanie bez zarzutu, który go uzasadnia, jest usterką', async () => {
  const rozbior = zmien(await wczytaj('apelacja'), 'a-z1', { wniosek: 'uchylenie_i_przekazanie' });
  const wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('wniosek_bez_zarzutu:a-z1'));
  const u = wynik.usterki.find((x) => x.kod === 'wniosek_bez_zarzutu');
  assert.equal(u.poziom, 1);
  assert.ok(u.zrodlo.some((z) => z.jednostka === 'art. 386 § 4' && z.fragment.includes('nierozpoznania przez sąd pierwszej instancji istoty sprawy')));
  assert.deepEqual(wynik.stany, { 'a-z1': 'otwarte' });
});

test('apelacja: zarzut uzasadniający uchylenie musi wskazać sytuację z art. 386 § 2–4 KPC', async () => {
  let rozbior = zmien(await wczytaj('apelacja'), 'a-z1', { wniosek: 'uchylenie_i_przekazanie' });
  rozbior = zmien(rozbior, 'a-a1', { uzasadnia: ['uchylenie_i_przekazanie'] });
  let wynik = await sprawdzPismo(rozbior);
  assert.ok(!kody(wynik).includes('wniosek_bez_zarzutu:a-z1'));
  assert.ok(kody(wynik).includes('uchylenie_bez_przeslanki:a-a1'));
  // podstawa właściwa dla innego wniosku (art. 386 § 3) nie wystarcza
  wynik = await sprawdzPismo(zmien(rozbior, 'a-a1', { podstawa_uchylenia: 'odrzucenie_pozwu' }));
  assert.ok(kody(wynik).includes('uchylenie_bez_przeslanki:a-a1'));
  wynik = await sprawdzPismo(zmien(rozbior, 'a-a1', { podstawa_uchylenia: 'nierozpoznanie_istoty_sprawy' }));
  assert.ok(!kody(wynik).some((k) => k.startsWith('uchylenie_bez_przeslanki')));
});

test('apelacja: zarzut uzasadniający wniosek musi służyć żądaniu; chybiony zarzut go nie uzasadnia', async () => {
  let rozbior = zmien(await wczytaj('apelacja'), 'a-a1', { uzasadnia: undefined });
  rozbior = dodaj(
    rozbior,
    { id: 'w-t9', rodzaj: 'twierdzenie', dokument: 'wyrok', tresc: 'Strony prowadziły korespondencję mailową' },
    { id: 'a-a9', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'w-t9', uzasadnia: ['zmiana'], tresc: 'Strony nie prowadziły korespondencji mailowej' },
  );
  const wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('wniosek_bez_zarzutu:a-z1'));
  assert.ok(kody(wynik).includes('chybiony:a-a9'));
});

test('wpływ uchybienia: brak_wplywu działa także przy zarzucie z nowymi polami', async () => {
  let rozbior = zmien(await wczytaj('apelacja'), 'a-a1', { uzasadnia: ['uchylenie_i_przekazanie'], podstawa_uchylenia: 'postepowanie_dowodowe_w_calosci' });
  rozbior = zmien(rozbior, 'a-z1', { wniosek: 'uchylenie_i_przekazanie' });
  let wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('brak_wplywu:a-a1'));
  wynik = await sprawdzPismo(zmien(rozbior, 'a-a1', { wplyw_na_wynik: true }));
  assert.ok(!kody(wynik).includes('brak_wplywu:a-a1'));
});

// ---------------------------------------------------------------- osoba zobowiązana

test('pozew: żądanie dochodzone od osoby, którą wskazują reguła i twierdzenia, jest zgodne', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('osoba_')));
});

test('pozew: żądanie od innej osoby niż zobowiązana z reguły jest usterką', async () => {
  let rozbior = await wczytaj('pozew');
  rozbior = { ...rozbior, osoby: [...rozbior.osoby, { id: 'inwestor', nazwa: 'Inwestor' }] };
  const wynik = await sprawdzPismo(zmien(rozbior, 'p-z1', { od_kogo: ['inwestor'] }));
  assert.ok(kody(wynik).includes('osoba_niezgodna:p-z1,p-r1'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('osoba_bez_podstawy')));
  assert.equal(wynik.stany['p-z1'], 'otwarte');
});

test('pozew: twierdzenie wskazujące inną osobę zobowiązaną jest usterką', async () => {
  let rozbior = await wczytaj('pozew');
  rozbior = { ...rozbior, osoby: [...rozbior.osoby, { id: 'inwestor', nazwa: 'Inwestor' }] };
  const wynik = await sprawdzPismo(zmien(rozbior, 'p-t1', { zobowiazany: ['inwestor'] }));
  assert.ok(kody(wynik).includes('osoba_niezgodna:p-z1,p-t1'));
});

test('pozew: druga osoba w od_kogo bez podstawy odpowiedzialności', async () => {
  let rozbior = await wczytaj('pozew');
  rozbior = { ...rozbior, osoby: [...rozbior.osoby, { id: 'inwestor', nazwa: 'Inwestor' }] };
  const wynik = await sprawdzPismo(zmien(rozbior, 'p-z1', { od_kogo: ['pozwany', 'inwestor'] }));
  assert.ok(kody(wynik).includes('osoba_bez_podstawy:p-z1'));
  assert.match(wynik.usterki.find((u) => u.kod === 'osoba_bez_podstawy').opis, /Inwestor/);
});

test('walidacja: od_kogo wskazujące osobę spoza listy osoby', async () => {
  const bledy = waliduj(zmien(await wczytaj('pozew'), 'p-z1', { od_kogo: ['nikt'] }));
  assert.ok(bledy.some((b) => b.kod === 'zle_odwolanie' && b.wezel === 'p-z1'));
});

// ---------------------------------------------------------------- odsetki a wymagalność

test('pozew: odsetki od dnia po wymagalności każdego składnika są zgodne', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('odsetki_')));
});

test('pozew: odsetki od dnia wcześniejszego niż wymagalność składnika są usterką', async () => {
  const pozew = await wczytaj('pozew');
  const z1 = pozew.wezly.find((w) => w.id === 'p-z1');
  const skladniki = [{ ...z1.skladniki[0], odsetki_od: '2026-03-01' }, z1.skladniki[1]];
  const wynik = await sprawdzPismo(zmien(pozew, 'p-z1', { skladniki }));
  const u = wynik.usterki.filter((x) => x.kod === 'odsetki_przed_wymagalnoscia');
  assert.equal(u.length, 1);
  assert.match(u[0].opis, /Faktura nr 1.*2026-03-01.*2026-03-15/);
  assert.match(u[0].poprawka, /2026-03-15/);
  assert.equal(u[0].zrodlo[0].jednostka, 'art. 481 § 1');
});

test('odsetki od całego żądania porównywane z datą wymagalności z twierdzenia; ten sam dzień to uwaga', async () => {
  let rozbior = zmien(await wczytaj('pozew'), 'p-z1', { skladniki: undefined, kwota: undefined, odsetki_od: '2026-04-01' });
  let wynik = await sprawdzPismo(rozbior);
  assert.ok(kody(wynik).includes('odsetki_przed_wymagalnoscia:p-z1,p-t4'));
  wynik = await sprawdzPismo(zmien(rozbior, 'p-z1', { odsetki_od: '2026-04-30' }));
  assert.ok(kody(wynik).includes('odsetki_od_dnia_wymagalnosci:p-z1,p-t4'));
  assert.equal(wynik.usterki.find((u) => u.kod === 'odsetki_od_dnia_wymagalnosci').waga, 'uwaga');
  // data wymagalności podana w żądaniu ma pierwszeństwo przed twierdzeniem
  wynik = await sprawdzPismo(zmien(rozbior, 'p-z1', { odsetki_od: '2026-04-01', data_wymagalnosci: '2026-03-20' }));
  assert.ok(!kody(wynik).some((k) => k.startsWith('odsetki_')));
});

test('walidacja: zła data jest błędem rozbioru', async () => {
  const bledy = waliduj(zmien(await wczytaj('pozew'), 'p-z1', { odsetki_od: '2026-02-30' }));
  assert.ok(bledy.some((b) => b.kod === 'zla_data'));
});
