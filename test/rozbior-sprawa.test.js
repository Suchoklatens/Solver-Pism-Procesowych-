// Rozbiór w sprawie, wyciąganie faktów i anonimizacja sprawy (kontrakt: docs/notatki/kontrakty-pojedynek.md).
// Wszystko na atrapie modelu: atrapa zwraca to, co mógłby zwrócić model, a test sprawdza, co z tym robi kod.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  rozbierzWSprawie, sprawdzRozbiorWSprawie, kontekstZastepczy, kontekstGlobalny, walidujWSprawie, obslugujeZewnetrzne,
} from '../rozbior/w-sprawie.js';
import { wyciagnijFakty, podzielNaKawalki, datyWTekscie, przypnijFakty } from '../rozbior/fakty.js';
import { anonimizujSprawe, przywroc } from '../rozbior/anonimizacja.js';
import { przypnijCytaty, normalizujNapis } from '../rozbior/cytaty.js';
import { PRZYKLAD_SPRAWY, zbudujPolecenie } from '../rozbior/prompt.js';
import { waliduj } from '../silnik/walidacja.js';
import { wczytajZasoby } from '../silnik/node.js';

const SPRAWA = JSON.parse(await readFile(new URL('./fixtures/rozbior/sprawa/sprawa.json', import.meta.url), 'utf8'));
const pismo = (id) => SPRAWA.pisma.find((p) => p.id === id);
const P2 = pismo('p2');
const P3 = pismo('p3');
const KONTEKST_P2 = kontekstZastepczy(SPRAWA, 'p2');
const KONTEKST_P3 = kontekstZastepczy(SPRAWA, 'p3');

/** Atrapa klienta modelu: kolejka odpowiedzi (napis, obiekt do JSON albo funkcja zapytania). */
function atrapaModelu(odpowiedzi) {
  const zapytania = [];
  return {
    zapytania,
    async zapytaj(z) {
      zapytania.push(structuredClone(z));
      const o = Array.isArray(odpowiedzi) ? odpowiedzi.shift() : odpowiedzi;
      if (o === undefined) throw new Error('atrapa: model zapytany więcej razy, niż przewiduje test');
      if (typeof o === 'function') return JSON.stringify(o(z));
      return typeof o === 'string' ? o : JSON.stringify(o);
    },
  };
}

/** Rozbiór p2, jaki zwróciłby model (z pliku sprawy, bez pozycji); `zmiany` podmienia pola węzłów, `dodatkowe` dopisuje węzły. */
function rozbiorP2(zmiany = {}, dodatkowe = []) {
  const r = structuredClone(P2.rozbior);
  r.wezly = [...r.wezly.map((w) => ({ ...w, ...(zmiany[w.id] ?? {}) })), ...dodatkowe];
  return r;
}

const ROZBIOR_P3 = {
  wersja: '0.1',
  pismo: { id: 'p3', typ: 'replika', procedura: 'cywilna', schematy: ['obrona'] },
  wezly: [
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Pozwany odebrał roboty bez zastrzeżeń', powtarza: 'p1__t3', fragment: { cytat: 'Powód podtrzymuje, że pozwany odebrał roboty bez zastrzeżeń' } },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Roboty zakończono z tygodniowym opóźnieniem za zgodą pozwanego', zmienia: 'p1__t2', fragment: { cytat: 'roboty zakończył z tygodniowym opóźnieniem, za zgodą pozwanego' } },
    { id: 'a1', rodzaj: 'atak', typ: 'zarzut', cel: 'p2__o1', tresc: 'Operat nie opisuje stanu robót w dniu odbioru', fragment: { cytat: 'nie opisuje stanu robót w dniu odbioru' } },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Operat sporządzono po odbiorze', spelnia: ['a1'], fragment: { cytat: 'Operat geodezyjny sporządzono po odbiorze' } },
  ],
};

const kody = (wynik) => wynik.bledy.map((b) => `${b.wezel}:${b.kod}`).sort();

// ---------------------------------------------------------------- kontekst i polecenie

test('sprawa: kontekst zastępczy ma zatwierdzone węzły pism wcześniejszych i zatwierdzone fakty', () => {
  assert.deepEqual(KONTEKST_P2.wezly.map((w) => w.id), ['p1__z1', 'p1__r1', 'p1__pr1', 'p1__pr2', 'p1__pr3', 'p1__t1', 'p1__o1', 'p1__t2', 'p1__t3', 'p1__t4']);
  assert.ok(!KONTEKST_P2.wezly.some((w) => w.id === 'p1__o2'), 'niezatwierdzony węzeł nie trafia do kontekstu');
  assert.deepEqual(KONTEKST_P2.fakty.map((f) => f.id), ['sf1', 'sf2']);
  assert.ok(KONTEKST_P3.wezly.some((w) => w.id === 'p2__o1' && w.strona === 'przeciwnik'));
  assert.deepEqual(kontekstGlobalny(KONTEKST_P2).fakty.map((f) => f.id), ['fakt__sf1', 'fakt__sf2']);
  assert.throws(() => kontekstZastepczy(SPRAWA, 'p9'), /nie ma pisma „p9”/);
});

test('sprawa: polecenie uczy pięciu rozróżnień i tego, że milczenie nie tworzy węzła; przykład przechodzi kontrole', () => {
  const p = zbudujPolecenie({ wSprawie: { idPisma: 'p2', strona: 'przeciwnik' } });
  assert.match(p, /zaprzeczenie: .*atak typu "zaprzeczenie"/);
  assert.match(p, /przyznanie: .*odeslanie typu "przyznanie"/);
  assert.match(p, /zarzut: .*atak typu "zarzut"/);
  assert.match(p, /powtórzenie: .*polem powtarza/);
  assert.match(p, /zmiana stanowiska: .*polem zmienia/);
  assert.match(p, /Milczenie nie tworzy węzła/);
  assert.match(p, /- dokument: nie używaj/);
  assert.ok(!p.includes('rozkładasz tymi samymi węzłami z polem dokument. Jeśli tekst'), 'zasada o cudzym dokumencie jest zastąpiona');
  assert.match(zbudujPolecenie(), /Pól powtarza i zmienia nie wypełniaj/);

  const r = structuredClone(PRZYKLAD_SPRAWY.rozbior);
  const { bledy } = sprawdzRozbiorWSprawie(r, { tekst: PRZYKLAD_SPRAWY.tekst, pismo: PRZYKLAD_SPRAWY.pismo, kontekst: kontekstGlobalny(PRZYKLAD_SPRAWY.kontekst) });
  assert.deepEqual(bledy, []);
});

// ---------------------------------------------------------------- rozbiór w sprawie

test('sprawa: udany rozbiór odpowiedzi na pozew z odwołaniami zewnętrznymi; model nie dostaje tekstów wcześniejszych pism', async () => {
  const model = atrapaModelu([rozbiorP2()]);
  const wynik = await rozbierzWSprawie({ tekst: P2.tekst, pismo: { id: 'p2', strona: 'przeciwnik', typ: P2.typ }, kontekst: KONTEKST_P2, klientModelu: model });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.proby, 1);
  const wiadomosc = model.zapytania[0].wiadomosci[0].tresc;
  assert.match(wiadomosc, /- p1__t3 \[twierdzenie, strona: moja, pismo: p1\] Pozwany odebrał roboty bez zastrzeżeń/);
  assert.match(wiadomosc, /- fakt__sf2 \[fakt, z_dokumentu, 2025-04-10\]/);
  assert.match(wiadomosc, /<<< TEKST NOWEGO PISMA \(id: p2\)\nODPOWIEDŹ NA POZEW/);
  for (const zTekstu of ['Pozew jest w pełni uzasadniony', 'PROTOKÓŁ ODBIORU KOŃCOWEGO', 'Wynagrodzenie wynosi 50 000 zł']) {
    assert.ok(!JSON.stringify(model.zapytania).includes(zTekstu), `do modelu poszedł tekst spoza listy: ${zTekstu}`);
  }
  assert.ok(!wiadomosc.includes('p1__o2'), 'niezatwierdzony węzeł nie jest na liście');
  assert.match(model.zapytania[0].system, /PISMO W SPRAWIE[\s\S]*id pisma: "p2", strona: przeciwnik/);

  const r = wynik.rozbior;
  assert.equal(r.pismo.id, 'p2');
  assert.ok(r.wezly.every((w) => w.dokument === undefined));
  assert.equal(r.wezly.find((w) => w.id === 'a1').cel, 'p1__t3');
  for (const w of r.wezly) assert.equal(normalizujNapis(P2.tekst.slice(w.fragment.od, w.fragment.do)), normalizujNapis(w.fragment.cytat), w.id);
});

test('sprawa: replika z powtórzeniem, zmianą stanowiska i zarzutem wobec dowodu przeciwnika', async () => {
  const wynik = await rozbierzWSprawie({ tekst: P3.tekst, pismo: { id: 'p3', strona: 'moja', typ: 'replika' }, kontekst: KONTEKST_P3, klientModelu: atrapaModelu([ROZBIOR_P3]) });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.rozbior.wezly.find((w) => w.id === 't2').zmienia, 'p1__t2');
});

test('sprawa: naprawa po odwołaniu do nieistniejącego węzła, złego rodzaju, pisma późniejszego i własnego pisma', async () => {
  const zly = rozbiorP2(
    { z1: { przeciw: 'p1__t1' }, x1: { cel: 'p1__o2' }, a1: { cel: 'p3__t1' }, t2: { wyklucza: ['fakt__sf3'] } },
    [{ id: 't9', rodzaj: 'twierdzenie', tresc: 'Powtórzenie', powtarza: 'p1__t1', spelnia: ['p2__a2'], fragment: { cytat: 'Roboty wykonano wadliwie' } }],
  );
  const model = atrapaModelu([zly, rozbiorP2()]);
  const wynik = await rozbierzWSprawie({ tekst: P2.tekst, pismo: { id: 'p2', strona: 'przeciwnik' }, kontekst: KONTEKST_P2, klientModelu: model });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.proby, 2);
  const prosba = model.zapytania[1].wiadomosci.at(-1).tresc;
  assert.match(prosba, /\[zly_rodzaj_celu\] węzeł z1: Pole zadanie\.przeciw wskazuje „p1__t1” rodzaju twierdzenie/);
  assert.match(prosba, /\[odwolanie_nieznane\] węzeł x1: Pole cel wskazuje „p1__o2”, którego nie ma na liście/);
  assert.match(prosba, /\[odwolanie_do_pozniejszego\] węzeł a1: .*„p3__t1” z pisma p3, które jest późniejsze/);
  assert.match(prosba, /\[odwolanie_nieznane\] węzeł t2: Pole wyklucza wskazuje fakt „fakt__sf3”/);
  assert.match(prosba, /\[nie_wlasne_twierdzenie\] węzeł t9: Pole powtarza wskazuje „p1__t1”, twierdzenie strony moja/);
  assert.match(prosba, /\[odwolanie_do_tego_pisma\] węzeł t9: .*„p2__a2”/);
  // waliduj z silnika nie dubluje tych błędów własnym „zle_odwolanie”
  assert.ok(!/zle_odwolanie[^\n]*__/.test(prosba), prosba);
});

test('sprawa: model rozkłada od nowa węzeł wcześniejszego pisma zamiast się do niego odwołać (błąd)', async () => {
  const cudzy = rozbiorP2({}, [
    { id: 'p1-t3', rodzaj: 'twierdzenie', dokument: 'p1', tresc: 'Pozwany odebrał roboty bez zastrzeżeń', fragment: { cytat: 'odebrał roboty bez zastrzeżeń' } },
    { id: 'p1__t2', rodzaj: 'twierdzenie', tresc: 'Powód wykonał roboty w terminie', fragment: { cytat: 'Roboty wykonano wadliwie' } },
  ]);
  const wynik = await rozbierzWSprawie({ tekst: P2.tekst, pismo: { id: 'p2', strona: 'przeciwnik' }, kontekst: KONTEKST_P2, klientModelu: atrapaModelu([cudzy]), maxProb: 1 });
  assert.equal(wynik.poprawny, false);
  const k = kody(wynik);
  assert.ok(k.includes('p1-t3:wezel_cudzy'), k.join(' '));
  assert.ok(k.includes('p1__t2:zly_identyfikator_lokalny'), k.join(' '));
  assert.match(wynik.bledy.find((b) => b.kod === 'wezel_cudzy').opis, /odwołuj się identyfikatorem globalnym/);
});

test('sprawa: identyfikator globalny w polu, które go nie dopuszcza, i atak na własne wcześniejsze twierdzenie', async () => {
  const zly = structuredClone(ROZBIOR_P3);
  zly.wezly.push(
    { id: 'o9', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół', wspiera: ['p1__t3'], fragment: { cytat: 'Powód podtrzymuje, że pozwany' } },
    { id: 'a9', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t2', tresc: 'Nie w terminie', fragment: { cytat: 'z tygodniowym opóźnieniem' } },
    { id: 't8', rodzaj: 'twierdzenie', tresc: 'Spełnia zarzut przeciwnika', spelnia: ['p2__a2'], fragment: { cytat: 'za zgodą pozwanego' } },
  );
  const wynik = await rozbierzWSprawie({ tekst: P3.tekst, pismo: { id: 'p3', strona: 'moja' }, kontekst: KONTEKST_P3, klientModelu: atrapaModelu([zly]), maxProb: 1 });
  const k = kody(wynik);
  assert.ok(k.includes('o9:odwolanie_zewnetrzne_niedozwolone'), k.join(' '));
  assert.ok(k.includes('a9:atak_na_wlasne'), k.join(' '));
  assert.ok(k.includes('t8:zly_rodzaj_celu'), k.join(' '));
});

test('sprawa: waliduj z silnika z opcją zewnetrzne (gdy ją zna) i bez niej (zaślepki)', () => {
  const kontekst = kontekstGlobalny(KONTEKST_P2);
  // obecny silnik nie zna opcji: walidacja idzie na kopii z zaślepkami i nie zgłasza odwołań zewnętrznych
  assert.equal(obslugujeZewnetrzne(waliduj), false);
  const r = rozbiorP2();
  assert.deepEqual(walidujWSprawie(r, kontekst), []);
  assert.equal(r.wezly.length, P2.rozbior.wezly.length, 'zaślepki nie trafiają do rozbioru');
  assert.ok(walidujWSprawie(rozbiorP2({ t1: { spelnia: ['a7'] } }), kontekst).some((b) => b.kod === 'zle_odwolanie' && b.wezel === 't1'), 'błędy lokalne zostają');

  // silnik, który zna opcję: dostaje mapę id -> rodzaj; jego błędy o odwołaniach zewnętrznych są pomijane, inne zostają
  const wywolania = [];
  const walidujNowy = (rozbior, opcje) => {
    wywolania.push(opcje);
    if (rozbior.pismo.id !== 'p2' || rozbior.wezly.length < 2) return [];
    return [{ kod: 'zle_odwolanie', opis: 'Pole cel wskazuje nieistniejący węzeł: p1__t9', wezel: 'a1' }, { kod: 'cykl', opis: 'Cykl w rozbiorze', wezel: 't1' }];
  };
  assert.equal(obslugujeZewnetrzne(walidujNowy), true);
  const bledy = walidujWSprawie(rozbiorP2(), kontekst, { waliduj: walidujNowy });
  assert.deepEqual(bledy.map((b) => b.kod), ['cykl']);
  const mapa = wywolania.at(-1).zewnetrzne;
  assert.equal(mapa.get('p1__t3'), 'twierdzenie');
  assert.equal(mapa.get('fakt__sf2'), 'fakt');
});

test('sprawa: biblioteka działa jak w rozbierzPismo; złe dane wejściowe są odrzucane przed zapytaniem', async () => {
  const { biblioteka } = await wczytajZasoby();
  const model = atrapaModelu([rozbiorP2({ t1: { uprzedza: ['przedawnienie'] } }), rozbiorP2()]);
  const wynik = await rozbierzWSprawie({ tekst: P2.tekst, pismo: { id: 'p2', strona: 'przeciwnik' }, kontekst: KONTEKST_P2, klientModelu: model, biblioteka });
  assert.equal(wynik.proby, 1, 'twierdzenie może uprzedzać zarzut z biblioteki');
  assert.match(model.zapytania[0].system, /- wzorzec "wynagrodzenie_roboty_budowlane"/);
  const bez = await rozbierzWSprawie({ tekst: P2.tekst, pismo: { id: 'p2', strona: 'przeciwnik' }, kontekst: KONTEKST_P2, klientModelu: atrapaModelu([rozbiorP2({ t1: { uprzedza: ['przedawnienie'] } })]), maxProb: 1 });
  assert.deepEqual(kody(bez), ['t1:pole_bez_biblioteki']);

  const pusty = atrapaModelu([]);
  await assert.rejects(rozbierzWSprawie({ tekst: 'x', pismo: { id: 'p1__x', strona: 'moja' }, klientModelu: pusty }), /identyfikator/);
  await assert.rejects(rozbierzWSprawie({ tekst: 'x', pismo: { id: 'p2', strona: 'sędzia' }, klientModelu: pusty }), /Strona pisma/);
  await assert.rejects(rozbierzWSprawie({ tekst: ' ', pismo: { id: 'p2', strona: 'moja' }, klientModelu: pusty }), /Brak tekstu/);
  assert.equal(pusty.zapytania.length, 0);
});

// ---------------------------------------------------------------- fakty

const D1 = SPRAWA.stanFaktyczny.dokumenty[0];
const D2 = SPRAWA.stanFaktyczny.dokumenty[1];
const DOKUMENTY = [D1, D2].map(({ id, tytul, tekst }) => ({ id, tytul, tekst }));

test('fakty: dwa dokumenty, naprawa po cytacie spoza tekstu i dacie spoza cytatu; kształt faktów ze sprawy', async () => {
  const model = atrapaModelu([
    { fakty: [
      { tresc: 'Strony zawarły umowę 1 lutego 2025 r.', data: '2025-02-01', cytat: 'zawarta w dniu 1 lutego 2025 r. we Wrocławiu' },
      { tresc: 'Umowę zawarto w Krakowie', data: null, cytat: 'umowę podpisano w Krakowie' },
      { tresc: 'Wynagrodzenie wynosi 50 000 zł', data: '2025-02-01', cytat: 'Wynagrodzenie wynosi 50 000 zł' },
    ] },
    { fakty: [
      { tresc: 'Strony zawarły umowę 1 lutego 2025 r.', data: '2025-02-01', cytat: 'zawarta w dniu 1 lutego 2025 r. we Wrocławiu' },
      { tresc: 'Wynagrodzenie wynosi 50 000 zł', data: null, cytat: 'Wynagrodzenie wynosi 50 000 zł' },
    ] },
    { fakty: [{ tresc: 'Odbiór robót bez zastrzeżeń 10 kwietnia 2025 r.', data: '2025-04-10', cytat: 'W dniu 10 kwietnia 2025 r. przedstawiciele obu stron dokonali odbioru robót bez zastrzeżeń' }] },
  ]);
  const wynik = await wyciagnijFakty({ dokumenty: DOKUMENTY, klientModelu: model });
  assert.equal(wynik.proby, 3);
  assert.deepEqual(wynik.bledy, []);
  const prosba = model.zapytania[1].wiadomosci.at(-1).tresc;
  assert.match(prosba, /\[cytat_nieznaleziony\] węzeł fakt\[1\]: Cytatu „umowę podpisano w Krakowie” nie ma w dokumencie „d1”/);
  assert.match(prosba, /\[data_spoza_cytatu\] węzeł fakt\[2\]: Data 2025-02-01 nie stoi w cytacie/);
  assert.match(model.zapytania[2].wiadomosci[0].tresc, /Dokument id "d2": Protokół odbioru końcowego/);

  assert.deepEqual(wynik.fakty.map((f) => [f.id, f.data, f.dokumenty]), [['sf1', '2025-02-01', ['d1']], ['sf2', null, ['d1']], ['sf3', '2025-04-10', ['d2']]]);
  for (const f of wynik.fakty) {
    assert.equal(f.status, 'z_dokumentu');
    assert.equal(f.zrodlo, 'model');
    assert.equal(f.zatwierdzony, false);
    const tekst = DOKUMENTY.find((d) => d.id === f.fragment.dokument).tekst;
    assert.equal(tekst.slice(f.fragment.od, f.fragment.do), f.fragment.cytat);
  }
});

test('fakty: po wyczerpaniu prób fakt z cytatem spoza tekstu odpada, fakt ze złą datą zostaje bez daty', async () => {
  const wynik = await wyciagnijFakty({
    dokumenty: [DOKUMENTY[0]],
    klientModelu: atrapaModelu([{ fakty: [
      { tresc: 'Umowę zawarto w Krakowie', data: null, cytat: 'umowę podpisano w Krakowie' },
      { tresc: 'Wynagrodzenie wynosi 50 000 zł', data: '2025-02-01', cytat: 'Wynagrodzenie wynosi 50 000 zł' },
    ] }]),
    maxProb: 1,
    numerOd: 7,
  });
  assert.deepEqual(wynik.fakty.map((f) => [f.id, f.tresc, f.data]), [['sf7', 'Wynagrodzenie wynosi 50 000 zł', null]]);
  assert.deepEqual(wynik.bledy.map((b) => [b.kod, b.dokument, b.fakt]), [['cytat_nieznaleziony', 'd1', 'Umowę zawarto w Krakowie']]);
  assert.ok(wynik.ostrzezenia.some((o) => /bez daty/.test(o)));
});

test('fakty: długi dokument po kawałku z zakładką, bez powtórzeń faktu z zakładki', async () => {
  const wypelniacz = (i) => `Akapit ${i}. Strony prowadziły korespondencję w sprawach bieżących, bez znaczenia dla sporu, numer ${i}.`;
  const FAKT = 'W dniu 5 maja 2025 r. pozwany uznał dług na piśmie.';
  const akapity = Array.from({ length: 24 }, (_, i) => wypelniacz(i));
  // fakt w miejscu, które trafia do dwóch kawałków (sprawdzone niżej, żeby test coś znaczył)
  akapity.splice(5, 0, FAKT);
  const tekst = akapity.join('\n\n');
  const opcje = { maxZnakow: 700, zakladka: 250 };
  const kawalki = podzielNaKawalki(tekst, opcje);
  assert.ok(kawalki.length >= 3, `kawałków: ${kawalki.length}`);
  assert.ok(kawalki.every((k) => k.tekst.length <= 700 && tekst.slice(k.od, k.do) === k.tekst));
  assert.equal(kawalki.at(-1).do, tekst.length);
  assert.ok(kawalki.filter((k) => k.tekst.includes(FAKT)).length >= 2, 'fakt jest w zakładce dwóch kawałków');

  // „model”: wypisuje fakt z każdego fragmentu, w którym widzi całe zdanie
  const model = atrapaModelu((z) => {
    const fragment = z.wiadomosci[0].tresc;
    return { fakty: fragment.includes(FAKT) ? [{ tresc: 'Pozwany uznał dług na piśmie', data: '2025-05-05', cytat: FAKT }] : [] };
  });
  const wynik = await wyciagnijFakty({ dokumenty: [{ id: 'd9', tytul: 'Korespondencja', tekst }], klientModelu: model, ...opcje });
  assert.equal(model.zapytania.length, kawalki.length);
  assert.equal(wynik.proby, kawalki.length);
  assert.equal(wynik.fakty.length, 1);
  const [f] = wynik.fakty;
  assert.equal(tekst.slice(f.fragment.od, f.fragment.do), FAKT);
  assert.equal(f.data, '2025-05-05');
  assert.match(model.zapytania[0].wiadomosci[0].tresc, new RegExp(`fragment 1 z ${kawalki.length}`));
});

test('fakty: ta sama treść w dwóch dokumentach to jeden fakt z dwoma dokumentami; daty w cytacie', async () => {
  const wynik = await wyciagnijFakty({
    dokumenty: [{ id: 'a', tekst: 'Umowę zawarto dnia 01.02.2025 we Wrocławiu.' }, { id: 'b', tekst: 'Przypominam, że umowę zawarto 1 lutego 2025 r.' }],
    klientModelu: atrapaModelu([
      { fakty: [{ tresc: 'Umowę zawarto 1 lutego 2025 r.', data: '2025-02-01', cytat: 'Umowę zawarto dnia 01.02.2025' }] },
      { fakty: [{ tresc: 'Umowę zawarto 1 lutego 2025 r.', data: '2025-02-01', cytat: 'umowę zawarto 1 lutego 2025 r.' }] },
    ]),
  });
  assert.deepEqual(wynik.fakty.map((f) => [f.id, f.dokumenty]), [['sf1', ['a', 'b']]]);
  assert.deepEqual([...datyWTekscie('10 IV 2025, 2025-04-11 i 30.02.2025')].sort(), ['2025-04-10', '2025-04-11']);
});

// ---------------------------------------------------------------- anonimizacja sprawy

/** To, co widziałby model: wartości z mapy zastąpione znacznikami (najdłuższe najpierw). */
const zamaskuj = (s, mapa) => [...mapa].sort((a, b) => b.wartosc.length - a.wartosc.length).reduce((t, m) => t.split(m.wartosc).join(m.znacznik), s);

test('anonimizacja sprawy: jedna mapa; do modelu nie trafia nazwisko ani PESEL; po przywróceniu pozycje wskazują oryginał', async () => {
  const { sprawa: anon, mapa } = anonimizujSprawe(SPRAWA);
  assert.deepEqual(SPRAWA, JSON.parse(await readFile(new URL('./fixtures/rozbior/sprawa/sprawa.json', import.meta.url), 'utf8')), 'wejście bez zmian');
  const anonJson = JSON.stringify(anon);
  for (const dana of ['Kowalski', 'Budex', '44051401359', 'Długa 12']) assert.ok(!anonJson.includes(dana), dana);
  assert.equal(new Set(mapa.map((m) => m.znacznik)).size, mapa.length);
  assert.deepEqual(przywroc(anon, mapa), SPRAWA);
  // ta sama osoba ma ten sam znacznik w piśmie i w dokumencie
  const kowalski = mapa.find((m) => m.wartosc === 'Jan Kowalski').znacznik;
  assert.ok(anon.pisma[0].tekst.includes(kowalski) && anon.stanFaktyczny.dokumenty[1].tekst.includes(kowalski));

  // rozbiór pozwu (pierwsze pismo, pusty kontekst) na tekście zanonimizowanym
  const p1anon = anon.pisma[0];
  const rozbiorModelu = structuredClone(SPRAWA.pisma[0].rozbior);
  rozbiorModelu.wezly.push({ id: 't9', rodzaj: 'twierdzenie', tresc: 'Powodem jest Jan Kowalski', fragment: { cytat: 'Powód: Jan Kowalski, PESEL 44051401359' } });
  const zamaskowany = przywroc(rozbiorModelu, []); // kopia
  for (const w of zamaskowany.wezly) { w.tresc = zamaskuj(w.tresc, mapa); w.fragment.cytat = zamaskuj(w.fragment.cytat, mapa); }
  const model = atrapaModelu([zamaskowany]);
  const wynik = await rozbierzWSprawie({ tekst: p1anon.tekst, pismo: { id: 'p1', strona: 'moja', typ: 'pozew' }, kontekst: kontekstZastepczy(anon, 'p1'), klientModelu: model });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));

  // fakty z dokumentów zanonimizowanych
  const d1anon = anon.stanFaktyczny.dokumenty[0];
  const modelF = atrapaModelu([
    { fakty: [{ tresc: zamaskuj('Wykonawcą jest Jan Kowalski', mapa), data: null, cytat: zamaskuj('a Janem Kowalskim, PESEL 44051401359', mapa) }] },
  ]);
  const fakty = await wyciagnijFakty({ dokumenty: [{ id: d1anon.id, tytul: d1anon.tytul, tekst: d1anon.tekst }], klientModelu: modelF });
  assert.deepEqual(fakty.bledy, []);

  const wyslane = JSON.stringify([model.zapytania, modelF.zapytania]);
  for (const dana of ['Kowalski', 'Kowalskim', 'Budex', '44051401359']) assert.ok(!wyslane.includes(dana), `do modelu poszło: ${dana}`);

  // po przywróceniu: dane wracają, pozycje liczone od nowa na oryginalnych tekstach
  const rozbior = przywroc(wynik.rozbior, mapa);
  assert.deepEqual(przypnijCytaty(rozbior, { p1: SPRAWA.pisma[0].tekst }).bledy, []);
  const t9 = rozbior.wezly.find((w) => w.id === 't9');
  assert.equal(SPRAWA.pisma[0].tekst.slice(t9.fragment.od, t9.fragment.do), 'Powód: Jan Kowalski, PESEL 44051401359');
  const faktyPo = przywroc(fakty.fakty, mapa);
  assert.deepEqual(przypnijFakty(faktyPo, [D1]), []);
  assert.equal(D1.tekst.slice(faktyPo[0].fragment.od, faktyPo[0].fragment.do), 'a Janem Kowalskim, PESEL 44051401359');
});
