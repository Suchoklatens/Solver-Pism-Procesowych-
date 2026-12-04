import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sprawdzPismo, wczytajZasoby, uruchom } from '../silnik/node.js';
import { sprawdz, atomyZModelu } from '../silnik/sprawdz.js';
import { policzPrzedawnienie, konceTerminu } from '../silnik/przedawnienie.js';
import { dodajLata } from '../silnik/daty.js';
import { modeleZWyniku } from '../silnik/poziom3.js';

const wczytaj = async (nazwa) => JSON.parse(await readFile(new URL(`../przyklady/${nazwa}.json`, import.meta.url), 'utf8'));
const kody = (wynik) => wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();
const zmien = (rozbior, id, zmiana) => ({ ...rozbior, wezly: rozbior.wezly.map((w) => (w.id === id ? { ...w, ...zmiana } : w)) });
const dodaj = (rozbior, ...nowe) => ({ ...rozbior, wezly: [...rozbior.wezly, ...nowe] });
const wniesiony = (rozbior, data) => ({ ...rozbior, pismo: { ...rozbior.pismo, data_wniesienia: data } });
const scen = (wynik, zarzut) => wynik.scenariusze.find((s) => s.zarzut === zarzut);

const UZNANIE = [
  { id: 'p-t20', rodzaj: 'twierdzenie', tresc: 'Pozwany uznał dług w piśmie z 10 stycznia 2028 r.', uprzedza: ['przedawnienie'] },
  { id: 'p-o20', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Pismo pozwanego z 10 stycznia 2028 r.', wspiera: ['p-t20'] },
];

// ---------------------------------------------------------------- scenariusze

test('pozew: scenariusz dla każdego zarzutu z biblioteki, z clingo (wiele modeli)', async () => {
  const wynik = await sprawdzPismo(await wczytaj('pozew'));
  assert.deepEqual(wynik.scenariusze.map((s) => [s.zadanie, s.zarzut, s.skutek, s.uprzedzony]), [
    ['p-z1', 'przedawnienie', 'nie_upada', false],
    ['p-z1', 'potracenie', 'upada_w_czesci', false],
    ['p-z1', 'kara_umowna', 'upada_w_czesci', false],
    ['p-z1', 'obnizenie_wynagrodzenia', 'upada_w_czesci', false],
  ]);
  const s = scen(wynik, 'potracenie');
  assert.equal(s.nazwa, 'Potrącenie wzajemnej wierzytelności');
  assert.equal(s.ciezar_dowodu, 'zobowiazany');
  assert.equal(s.oparte_na_niezweryfikowanej, true);
  assert.ok(s.zrodlo.some((z) => z.jednostka === 'art. 498 § 1'));
  assert.match(s.opis, /nie uprzedza/);
  // żądanie ewentualne nie ma reguły z wzorcem, więc nie ma scenariuszy
  assert.ok(!wynik.scenariusze.some((x) => x.zadanie === 'p-z2'));
});

test('zarzut uprzedzony twierdzeniem z dowodem: scenariusz nie obala żądania', async () => {
  const r = dodaj(
    await wczytaj('pozew'),
    { id: 'p-t21', rodzaj: 'twierdzenie', tresc: 'Pozwany nie ma wobec powoda żadnych wymagalnych wierzytelności', uprzedza: ['potracenie'] },
    { id: 'p-o21', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Potwierdzenie salda', wspiera: ['p-t21'] },
  );
  const wynik = await sprawdzPismo(r);
  const s = scen(wynik, 'potracenie');
  assert.equal(s.uprzedzony, true);
  assert.equal(s.skutek, 'nie_upada');
  assert.deepEqual(s.uprzedzajace, ['p-t21']);
  assert.equal(scen(wynik, 'kara_umowna').uprzedzony, false);
  // twierdzenie uprzedzające nie jest zbędne
  assert.ok(!kody(wynik).includes('zbedny:p-t21'));
});

test('twierdzenie uprzedzające bez dowodu jest luką i otwiera żądanie', async () => {
  const r = dodaj(
    await wczytaj('pozew'),
    { id: 'p-t21', rodzaj: 'twierdzenie', tresc: 'Pozwany nie ma wobec powoda żadnych wymagalnych wierzytelności', uprzedza: ['potracenie'] },
  );
  const wynik = await sprawdzPismo(r);
  assert.ok(kody(wynik).includes('fakt_bez_oparcia:p-t21'));
  assert.equal(wynik.stanyWezlow['p-z1'], 'otwarty');
});

test('twierdzenie uprzedzające, któremu przeciwnik zaprzecza, uprzedza zarzut tylko spornie', async () => {
  let r = dodaj(
    await wczytaj('pozew'),
    { id: 'p-t21', rodzaj: 'twierdzenie', tresc: 'Pozwany nie ma wobec powoda żadnych wymagalnych wierzytelności', uprzedza: ['potracenie'] },
    { id: 'p-o21', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Potwierdzenie salda', wspiera: ['p-t21'] },
    { id: 'x-a1', rodzaj: 'atak', typ: 'zaprzeczenie', dokument: 'odp', cel: 'p-t21', tresc: 'Pozwany ma wierzytelność z tytułu kary umownej' },
  );
  r = { ...r, dokumenty: [{ id: 'odp', rola: 'przeciwnik' }] };
  const wynik = await sprawdzPismo(r);
  const s = scen(wynik, 'potracenie');
  assert.equal(s.uprzedzony, false);
  assert.deepEqual(s.uprzedzajace_sporne, ['p-t21']);
  assert.equal(s.skutek, 'zalezy_od_oceny');
  assert.match(s.opis, /przeciwnik podważa/);
});

test('uprzedzenie zarzutu, którego wzorzec nie zna, jest ostrzeżeniem', async () => {
  const r = dodaj(
    await wczytaj('pozew'),
    { id: 'p-t22', rodzaj: 'twierdzenie', tresc: 'Pozwany nie zgłaszał wad', uprzedza: ['wady_ukryte'] },
    { id: 'p-o22', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Korespondencja', wspiera: ['p-t22'] },
  );
  const wynik = await sprawdzPismo(r);
  assert.ok(kody(wynik).includes('zarzut_nieznany:p-t22'));
});

// ---------------------------------------------------------------- przedawnienie

test('przedawnienie: warianty terminu dają różny wynik (art. 646 a art. 118 KC), rozstrzyga ocena', async () => {
  // oddanie 2026-02-27: dwa lata mijają 2028-02-27 (albo 2028-12-31); art. 118: koniec 2029-12-31
  const wynik = await sprawdzPismo(wniesiony(await wczytaj('pozew'), '2029-06-01'));
  const s = scen(wynik, 'przedawnienie');
  assert.equal(s.skutek, 'zalezy_od_oceny');
  assert.deepEqual(s.przedawnienie.warianty.map((w) => [w.id, w.wynik]), [
    ['art118_dzialalnosc', 'nie_uplynal'],
    ['art118_ogolny', 'nie_uplynal'],
    ['art646', 'uplynal'],
  ]);
  assert.match(s.opis, /umowa \(także podwykonawcza\) jest umową o roboty budowlane, czy umową o dzieło/);
  const u = wynik.usterki.find((x) => x.kod === 'przedawnienie_zalezy_od_oceny');
  assert.equal(u.waga, 'ostrzezenie');
  assert.equal(u.poziom, 3);
  assert.ok(u.zrodlo.some((z) => z.jednostka === 'art. 118'));
  assert.ok(!kody(wynik).some((k) => k.startsWith('przedawnienie_uplynelo')));
});

test('przedawnienie: sporny koniec roku przy art. 646 KC daje wynik zależny od oceny także w tym wariancie', async () => {
  const wynik = await sprawdzPismo(wniesiony(await wczytaj('pozew'), '2028-06-01'));
  const w646 = scen(wynik, 'przedawnienie').przedawnienie.warianty.find((w) => w.id === 'art646');
  assert.equal(w646.wynik, 'zalezy');
  assert.deepEqual(w646.czesci[0].konce, ['2028-02-27', '2028-12-31']);
});

test('przedawnienie: termin upłynął w każdym wariancie, pismo nie uprzedza zarzutu', async () => {
  const wynik = await sprawdzPismo(wniesiony(await wczytaj('pozew'), '2033-02-01'));
  assert.equal(scen(wynik, 'przedawnienie').skutek, 'upada');
  const u = wynik.usterki.find((x) => x.kod === 'przedawnienie_uplynelo');
  assert.equal(u.waga, 'usterka');
  assert.match(u.poprawka, /art\. 123 § 1 KC/);
});

test('przedawnienie: twierdzenie o uznaniu długu uprzedza zarzut', async () => {
  const wynik = await sprawdzPismo(dodaj(wniesiony(await wczytaj('pozew'), '2033-02-01'), ...UZNANIE));
  const s = scen(wynik, 'przedawnienie');
  assert.equal(s.uprzedzony, true);
  assert.equal(s.skutek, 'nie_upada');
  assert.ok(!kody(wynik).some((k) => k.startsWith('przedawnienie_')));
});

test('przedawnienie: bez dnia wniesienia nie da się policzyć; scenariusz jak dla każdego zarzutu', async () => {
  const r = await wczytaj('pozew');
  const wynik = await sprawdzPismo({ ...r, pismo: { ...r.pismo, data_wniesienia: undefined } });
  const s = scen(wynik, 'przedawnienie');
  assert.equal(s.przedawnienie.wynik, 'brak_danych');
  assert.equal(s.skutek, 'upada');
  assert.ok(!kody(wynik).some((k) => k.startsWith('przedawnienie_')));
});

test('przedawnienie: liczenie końca terminu (art. 112 i art. 118 zd. 2 KC)', async () => {
  assert.equal(dodajLata('2024-02-29', 1), '2025-02-28');
  assert.equal(dodajLata('2026-03-15', 3), '2029-03-15');
  assert.deepEqual(konceTerminu('2026-03-15', { lata: 3, koniec_roku: 'tak' }), ['2029-12-31']);
  assert.deepEqual(konceTerminu('2026-03-15', { lata: 2, koniec_roku: 'nie' }), ['2028-03-15']);
  const { biblioteka } = await wczytajZasoby();
  const parametry = biblioteka.podstawy.wynagrodzenie_roboty_budowlane.zarzuty.find((z) => z.id === 'przedawnienie').przedawnienie;
  const tylko118 = { warianty: parametry.warianty.filter((w) => w.id === 'art118_dzialalnosc') };
  // pismo wniesione w ostatnim dniu terminu: termin nie upłynął
  assert.equal(policzPrzedawnienie({ wymagalnosc: ['2026-03-15'], oddanie: [], wniesienie: '2029-12-31' }, tylko118).wynik, 'nie_uplynal');
  assert.equal(policzPrzedawnienie({ wymagalnosc: ['2026-03-15'], oddanie: [], wniesienie: '2030-01-02' }, tylko118).wynik, 'uplynal');
  // dwie części roszczenia, tylko jedna przedawniona
  assert.equal(policzPrzedawnienie({ wymagalnosc: ['2025-12-20', '2026-01-10'], oddanie: [], wniesienie: '2029-01-05' }, tylko118).wynik, 'zalezy');
  // roszczenie sprzed reformy z 2018 r.: silnik nie liczy
  const stare = policzPrzedawnienie({ wymagalnosc: ['2017-05-01'], oddanie: [], wniesienie: '2021-01-05' }, tylko118);
  assert.equal(stare.wynik, 'brak_danych');
  assert.match(stare.warianty[0].opis, /przepisy przejściowe/);
});

// ---------------------------------------------------------------- ciężar dowodu

test('ciężar dowodu po stronie autora: samo niezaprzeczenie nie wystarcza (usterka)', async () => {
  const r = zmien(await wczytaj('pozew'), 'p-o2', { typ: 'brak_zaprzeczenia' });
  const wynik = await sprawdzPismo(r);
  assert.ok(kody(wynik).includes('brak_dowodu:p-t2'));
  const u = wynik.usterki.find((x) => x.kod === 'brak_dowodu');
  assert.equal(u.poziom, 3);
  assert.ok(u.zrodlo.some((z) => z.jednostka === 'art. 6'));
  assert.equal(wynik.stany['p-z1'], 'otwarte');
  // bez biblioteki poziom 3 nie działa i oparcie typu brak_zaprzeczenia nie jest kwestionowane
  const bez = await sprawdzPismo(r, { biblioteka: null });
  assert.ok(!kody(bez).some((k) => k.startsWith('brak_dowodu')));
});

test('ciężar dowodu po stronie autora: przyznanie wystarcza, domniemanie daje ostrzeżenie', async () => {
  let wynik = await sprawdzPismo(zmien(await wczytaj('pozew'), 'p-o2', { typ: 'przyznanie' }));
  assert.ok(!kody(wynik).some((k) => k.startsWith('brak_dowodu') || k.startsWith('dowod_')));
  wynik = await sprawdzPismo(zmien(await wczytaj('pozew'), 'p-o2', { typ: 'domniemanie' }));
  assert.ok(kody(wynik).includes('dowod_przez_domniemanie:p-t2'));
});

test('ciężar dowodu po stronie przeciwnika: brak dowodu autora to uwaga, nie usterka', async () => {
  let r = zmien(await wczytaj('pozew'), 'p-r1', { przeslanki: ['p-p1', 'p-p2', 'p-p3', 'p-p4', 'p-p8'] });
  r = dodaj(
    r,
    { id: 'p-p8', rodzaj: 'przeslanka', tresc: 'Pozwany nie zapłacił', odpowiada: ['brak_zaplaty'] },
    { id: 'p-t8', rodzaj: 'twierdzenie', tresc: 'Pozwany nie zapłacił żadnej z faktur', spelnia: ['p-p8'] },
  );
  const wynik = await sprawdzPismo(r);
  assert.ok(kody(wynik).includes('dowod_po_stronie_przeciwnika:p-t8'));
  assert.ok(!kody(wynik).includes('fakt_bez_oparcia:p-t8'));
  assert.equal(wynik.usterki.find((u) => u.kod === 'dowod_po_stronie_przeciwnika').waga, 'uwaga');
  // bez biblioteki to samo twierdzenie jest luką poziomu 1
  const bez = await sprawdzPismo(r, { biblioteka: null });
  assert.ok(kody(bez).includes('fakt_bez_oparcia:p-t8'));
});

// ---------------------------------------------------------------- uruchamianie

test('atomyZModelu: jeden model jak dawniej, wiele modeli w polu modele', async () => {
  const jeden = atomyZModelu({ Result: 'SATISFIABLE', Call: [{ Witnesses: [{ Value: ['a'] }] }] });
  assert.deepEqual(jeden, ['a']);
  assert.equal(jeden.modele, undefined);
  const wiele = atomyZModelu({ Result: 'SATISFIABLE', Call: [{ Witnesses: [{ Value: ['a'] }, { Value: ['b'] }] }] });
  assert.deepEqual(wiele.modele, [['a'], ['b']]);
  assert.deepEqual(modeleZWyniku([['a'], ['b']]), [['a'], ['b']]);
});

test('uruchom zwracające tablicę modeli (inna platforma) daje te same scenariusze', async () => {
  const { reguly, biblioteka } = await wczytajZasoby();
  const pozew = await wczytaj('pozew');
  const wlasne = async (program, liczba) => {
    const wynik = await uruchom(program, liczba);
    return wynik.modele ?? (liczba === 0 ? [wynik] : wynik);
  };
  const a = await sprawdz(pozew, { reguly, biblioteka, uruchom: wlasne });
  const b = await sprawdzPismo(pozew);
  assert.deepEqual(a.scenariusze, b.scenariusze);
});
