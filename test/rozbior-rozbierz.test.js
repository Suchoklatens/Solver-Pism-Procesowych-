// Pętla rozbioru na atrapie modelu (kolejka gotowych odpowiedzi). Prawdziwego modelu tu nie ma:
// atrapa zwraca to, co mógłby zwrócić model, a test sprawdza, co z tym robi kod: wyjmowanie JSON,
// walidację, kontrolę cytatów, odsyłanie błędów i wybór najlepszej wersji. Na końcu rozbiór idzie do solvera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rozbierzPismo, wyjmijJson } from '../rozbior/rozbierz.js';
import { przypnijCytaty, normalizujNapis } from '../rozbior/cytaty.js';
import { utworzKlientaModelu, BladModelu } from '../rozbior/klient-modelu.js';
import { anonimizujWiele, przywroc } from '../rozbior/anonimizacja.js';
import { sprawdzPismo } from '../silnik/node.js';

const plik = (n) => readFile(new URL(`./fixtures/rozbior/${n}`, import.meta.url), 'utf8');
const APELACJA = await plik('apelacja.txt');
const WYROK = await plik('wyrok.txt');
const PRZYKLAD = JSON.parse(await readFile(new URL('../przyklady/apelacja.json', import.meta.url), 'utf8'));
const DOKUMENTY = [{ id: 'wyrok', rola: 'sad', tytul: 'Wyrok sądu pierwszej instancji z uzasadnieniem', tekst: WYROK }];

// Cytaty, którymi model przypiąłby węzły z przyklady/apelacja.json do tekstów z test/fixtures/rozbior.
const CYTATY = {
  'w-roz': 'Sąd Rejonowy oddala powództwo',
  'w-r1': 'Wynagrodzenie za roboty nie jest wymagalne przed ich odbiorem',
  'w-p1': 'roboty nie zostały odebrane',
  'w-t1': 'strony nie podpisały protokołu odbioru robót',
  'w-r2': 'powód musi wykazać wysokość dochodzonego wynagrodzenia',
  'w-p2': 'wysokość roszczenia nie została wykazana',
  'w-t2': 'Powód nie przedstawił kosztorysu powykonawczego',
  'a-z1': 'wnoszę o zmianę wyroku i zasądzenie od pozwanego dochodzonej kwoty',
  'a-a1': 'sąd pominął protokół odbioru złożony do akt',
  'a-t1': 'Protokół odbioru podpisany przez Jana Kowalskiego i prezesa Budex sp. z o.o. został złożony jako załącznik do pozwu',
  'a-o1': 'Dowód: załącznik nr 4 do pozwu',
  'a-oc1': 'Pozwany kwestionował, że dokument ten jest protokołem odbioru końcowego',
};

/** Rozbiór, jaki zwróciłby model: przykład z repozytorium z cytatami; `zmiany` podmienia pola węzłów. */
function rozbiorModelu(zmiany = {}, cytaty = CYTATY) {
  const r = structuredClone(PRZYKLAD);
  r.pismo.id = 'pismo';
  r.wezly = r.wezly.map((w) => ({ ...w, fragment: { cytat: cytaty[w.id] }, ...(zmiany[w.id] ?? {}) }));
  return r;
}

/** Atrapa klienta modelu: kolejka odpowiedzi (napis albo Error), zapamiętuje zapytania. */
function atrapaModelu(odpowiedzi) {
  const zapytania = [];
  return {
    zapytania,
    async zapytaj(z) {
      zapytania.push(structuredClone(z));
      const o = odpowiedzi.shift();
      if (o === undefined) throw new Error('atrapa: model zapytany więcej razy, niż przewiduje test');
      if (o instanceof Error) throw o;
      return o;
    },
  };
}

const kody = (wynik) => wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();

// ---------------------------------------------------------------- wyjmowanie JSON

test('wyjmijJson: czysty JSON, płotki, tekst przed i po, nawiasy w napisach', () => {
  assert.deepEqual(wyjmijJson('{"a":1}'), { a: 1 });
  assert.deepEqual(wyjmijJson('```json\n{"a":2}\n```'), { a: 2 });
  assert.deepEqual(wyjmijJson('Oto rozbiór:\n```\n{"a":3}\n```\nPozdrawiam.'), { a: 3 });
  assert.deepEqual(wyjmijJson('Proszę: {"t":"nawias } w napisie i \\" cudzysłów","b":{"c":[1]}} i koniec.'), { t: 'nawias } w napisie i " cudzysłów', b: { c: [1] } });
  assert.deepEqual(wyjmijJson('\uFEFF{"a":4}'), { a: 4 });
  assert.throws(() => wyjmijJson('Nie umiem tego rozłożyć.'), /nie ma obiektu JSON/);
  assert.throws(() => wyjmijJson('{"a":1,}'), /nie jest poprawnym JSON/);
  assert.throws(() => wyjmijJson('[1,2]'), /nie ma obiektu JSON/);
});

// ---------------------------------------------------------------- cytaty

test('cytaty: białe znaki i cudzysłowy drukarskie nie przeszkadzają, pozycje wskazują oryginał', () => {
  const tekst = 'Pierwsze zdanie.\nSąd  pominął\nprotokół „odbioru” – złożony do akt.';
  const r = { wersja: '0.1', pismo: { id: 'pismo' }, wezly: [
    { id: 'a', rodzaj: 'twierdzenie', tresc: 'x', fragment: { cytat: 'Sąd pominął protokół "odbioru" - złożony', od: 999 } },
  ] };
  const { bledy } = przypnijCytaty(r, { pismo: tekst });
  assert.deepEqual(bledy, []);
  const { od, do: d } = r.wezly[0].fragment;
  assert.equal(tekst.slice(od, d), 'Sąd  pominął\nprotokół „odbioru” – złożony');
});

test('cytaty: brak, za krótki, nieznaleziony, wielokropek, dokument bez tekstu, powtórzenie', () => {
  const r = { wersja: '0.1', pismo: { id: 'pismo' }, dokumenty: [{ id: 'wyrok', rola: 'sad' }], wezly: [
    { id: 'a', rodzaj: 'twierdzenie', tresc: 'x' },
    { id: 'b', rodzaj: 'twierdzenie', tresc: 'x', fragment: { cytat: 'Sąd' } },
    { id: 'c', rodzaj: 'twierdzenie', tresc: 'x', fragment: { cytat: 'Sąd nie uwzględnił protokołu' } },
    { id: 'd', rodzaj: 'twierdzenie', tresc: 'x', fragment: { cytat: 'Sąd pominął … do akt' } },
    { id: 'e', rodzaj: 'rozstrzygniecie', dokument: 'wyrok', tresc: 'x', fragment: { cytat: 'wyroku oddalającego powództwo' } },
    { id: 'f', rodzaj: 'twierdzenie', tresc: 'x', fragment: { cytat: 'protokół odbioru' } },
  ] };
  const tekst = 'Apelacja od wyroku oddalającego powództwo. Sąd pominął protokół odbioru złożony do akt. Drugi protokół odbioru.';
  const { bledy, ostrzezenia } = przypnijCytaty(r, { pismo: tekst });
  assert.deepEqual(bledy.map((b) => `${b.wezel}:${b.kod}`), ['a:brak_cytatu', 'b:cytat_za_krotki', 'c:cytat_nieznaleziony', 'd:cytat_nieznaleziony']);
  assert.match(bledy[3].opis, /wielokropek/);
  assert.equal(r.wezly[4].fragment.od, undefined, 'węzeł wyroku cytujący pismo nie dostaje pozycji');
  assert.ok(ostrzezenia.some((o) => o.includes('Węzeł e') && o.includes('wyrok')));
  assert.ok(ostrzezenia.some((o) => o.includes('Cytat węzła f występuje w tekście 2 razy')));
  assert.equal(tekst.slice(r.wezly[5].fragment.od, r.wezly[5].fragment.do), 'protokół odbioru');
});

// ---------------------------------------------------------------- pętla

test('rozbiór: ścieżka udana, od tekstu apelacji do usterek solvera', async () => {
  const model = atrapaModelu([JSON.stringify(rozbiorModelu())]);
  const komunikaty = [];
  const wynik = await rozbierzPismo({ tekst: APELACJA, typ: 'apelacja', dokumenty: DOKUMENTY, klientModelu: model, postep: (k) => komunikaty.push(k) });

  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.proby, 1);
  assert.deepEqual(wynik.bledy, []);
  assert.ok(komunikaty.length >= 2);

  // zapytanie: polecenie systemowe, tryb JSON, oba teksty w wiadomości
  const [z] = model.zapytania;
  assert.equal(z.json, true);
  assert.match(z.system, /fragment\.cytat/);
  assert.match(z.wiadomosci[0].tresc, /TEKST PISMA[\s\S]*APELACJA POWODA[\s\S]*TEKST DOKUMENTU \(id: wyrok, rola: sad\)[\s\S]*Sąd Rejonowy oddala powództwo/);

  // każdy węzeł przypięty do właściwego tekstu
  for (const w of wynik.rozbior.wezly) {
    const zrodlo = w.dokument === 'wyrok' ? WYROK : APELACJA;
    assert.equal(normalizujNapis(zrodlo.slice(w.fragment.od, w.fragment.do)), normalizujNapis(w.fragment.cytat), w.id);
  }

  // solver: ten sam wynik co dla rozbioru wpisanego ręcznie (test/poziom1.test.js)
  const s = await sprawdzPismo(wynik.rozbior);
  assert.equal(s.poprawny, true);
  assert.deepEqual(s.stany, { 'a-z1': 'otwarte' });
  assert.deepEqual(kody(s), ['brak_wplywu:a-a1', 'nie_obala:a-z1,w-roz,w-r2']);
  assert.deepEqual(s.zalozenia.map((x) => x.ocena), ['a-oc1']);
});

test('rozbiór: naprawa po błędzie walidacji (złe odwołanie i nieznane pole)', async () => {
  const zly = rozbiorModelu({ 'a-a1': { cel: 'w-t9' }, 'a-t1': { pewnosc: 0.9 } });
  const model = atrapaModelu([JSON.stringify(zly), JSON.stringify(rozbiorModelu())]);
  const wynik = await rozbierzPismo({ tekst: APELACJA, typ: 'apelacja', dokumenty: DOKUMENTY, klientModelu: model });
  assert.equal(wynik.poprawny, true);
  assert.equal(wynik.proby, 2);
  const druga = model.zapytania[1].wiadomosci;
  assert.equal(druga.length, 3);
  assert.equal(druga[1].rola, 'assistant');
  assert.equal(druga[1].tresc, JSON.stringify(zly));
  assert.match(druga[2].tresc, /\[zle_odwolanie\] węzeł a-a1: .*w-t9/);
  assert.match(druga[2].tresc, /\[zly_ksztalt\] węzeł a-t1: .*pewnosc.*nieznane/);
});

test('rozbiór: naprawa po cytacie, którego nie ma w tekście', async () => {
  const zly = rozbiorModelu({ 'a-a1': { fragment: { cytat: 'Sąd nie uwzględnił protokołu odbioru' } } });
  const model = atrapaModelu([JSON.stringify(zly), JSON.stringify(rozbiorModelu())]);
  const wynik = await rozbierzPismo({ tekst: APELACJA, typ: 'apelacja', dokumenty: DOKUMENTY, klientModelu: model });
  assert.equal(wynik.poprawny, true);
  assert.equal(wynik.proby, 2);
  assert.match(model.zapytania[1].wiadomosci[2].tresc, /\[cytat_nieznaleziony\] węzeł a-a1: Cytatu „Sąd nie uwzględnił protokołu odbioru” nie ma w tekście pisma/);
});

test('rozbiór: cytat węzła wyroku musi pochodzić z tekstu wyroku, nie z pisma', async () => {
  const zly = rozbiorModelu({ 'w-roz': { fragment: { cytat: 'od wyroku Sądu Rejonowego oddalającego powództwo' } } });
  const wynik = await rozbierzPismo({ tekst: APELACJA, dokumenty: DOKUMENTY, klientModelu: atrapaModelu([JSON.stringify(zly)]), maxProb: 1 });
  assert.equal(wynik.poprawny, false);
  assert.deepEqual(wynik.bledy.map((b) => `${b.wezel}:${b.kod}`), ['w-roz:cytat_nieznaleziony']);
  assert.match(wynik.bledy[0].opis, /tekście dokumentu „wyrok”/);
});

test('rozbiór: odpowiedź w płotkach z tekstem dookoła przechodzi za pierwszym razem', async () => {
  const odp = `Oto rozbiór pisma:\n\n\`\`\`json\n${JSON.stringify(rozbiorModelu(), null, 2)}\n\`\`\`\n\nDaj znać, jeśli coś poprawić.`;
  const wynik = await rozbierzPismo({ tekst: APELACJA, dokumenty: DOKUMENTY, klientModelu: atrapaModelu([odp]) });
  assert.equal(wynik.poprawny, true);
  assert.equal(wynik.proby, 1);
});

test('rozbiór: po wyczerpaniu prób zwraca najlepszą wersję bez uzupełnień', async () => {
  const dwaBledy = rozbiorModelu({ 'a-a1': { fragment: { cytat: 'parafraza pierwsza zarzutu' } }, 'a-t1': { fragment: { cytat: 'parafraza druga twierdzenia' } } });
  const jedenBlad = rozbiorModelu({ 'a-a1': { fragment: { cytat: 'parafraza pierwsza zarzutu' } } });
  const model = atrapaModelu([JSON.stringify(dwaBledy), JSON.stringify(jedenBlad), 'Przepraszam, nie potrafię.']);
  const wynik = await rozbierzPismo({ tekst: APELACJA, dokumenty: DOKUMENTY, klientModelu: model, maxProb: 3 });
  assert.equal(wynik.poprawny, false);
  assert.equal(wynik.proby, 3);
  assert.equal(model.zapytania.length, 3);
  assert.deepEqual(wynik.bledy.map((b) => `${b.wezel}:${b.kod}`), ['a-a1:cytat_nieznaleziony']);
  const a1 = wynik.rozbior.wezly.find((w) => w.id === 'a-a1');
  assert.deepEqual(a1.fragment, { cytat: 'parafraza pierwsza zarzutu' }, 'cytat modelu zostaje, bez wymyślonych pozycji');
  assert.equal(wynik.rozbior.wezly.length, PRZYKLAD.wezly.length);
  assert.ok(wynik.ostrzezenia.some((o) => /Po 3 próbach.*próba 2/.test(o)));
  assert.match(model.zapytania[2].wiadomosci.at(-1).tresc, /cytat_nieznaleziony/);
});

test('rozbiór: same niepoprawne odpowiedzi dają rozbior null i błąd JSON', async () => {
  const wynik = await rozbierzPismo({ tekst: APELACJA, klientModelu: atrapaModelu(['nie wiem', '{"wersja":']), maxProb: 2 });
  assert.equal(wynik.rozbior, null);
  assert.equal(wynik.poprawny, false);
  assert.equal(wynik.bledy[0].kod, 'zly_json');
});

test('rozbiór: model pominął listę dokumentów i wersję; uzupełnia je kod z danych wejściowych', async () => {
  const r = rozbiorModelu();
  delete r.dokumenty;
  delete r.wersja;
  delete r.pismo.typ;
  const wynik = await rozbierzPismo({ tekst: APELACJA, typ: 'apelacja', dokumenty: DOKUMENTY, klientModelu: atrapaModelu([JSON.stringify(r)]) });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.deepEqual(wynik.rozbior.dokumenty, [{ id: 'wyrok', rola: 'sad', tytul: DOKUMENTY[0].tytul }]);
  assert.equal(wynik.rozbior.pismo.typ, 'apelacja');
  assert.ok(wynik.ostrzezenia.some((o) => o.includes('pominął dokument „wyrok”')));
});

test('rozbiór: błędy klienta (401, 429) przerywają rozbiór czytelnym wyjątkiem', async () => {
  const klientZ = (odpowiedzi) => utworzKlientaModelu({
    klucz: 'zly',
    spij: async () => {},
    ponowienia429: 1,
    fetch: async () => {
      const o = odpowiedzi.shift();
      return { ok: false, status: o.status, headers: new Headers(), json: async () => o.json };
    },
  });
  await assert.rejects(
    rozbierzPismo({ tekst: APELACJA, klientModelu: klientZ([{ status: 401, json: { error: { message: 'Invalid API Key' } } }]) }),
    (e) => e instanceof BladModelu && e.kod === 'klucz' && /klucz API/.test(e.message),
  );
  await assert.rejects(
    rozbierzPismo({ tekst: APELACJA, klientModelu: klientZ([{ status: 429, json: {} }, { status: 429, json: {} }]) }),
    (e) => e instanceof BladModelu && e.kod === 'limit',
  );
});

test('rozbiór: złe dane wejściowe są odrzucane przed zapytaniem modelu', async () => {
  const model = atrapaModelu([]);
  await assert.rejects(rozbierzPismo({ tekst: '  ', klientModelu: model }), /Brak tekstu/);
  await assert.rejects(rozbierzPismo({ tekst: 'x', dokumenty: [{ id: 'Wyrok', rola: 'sad' }], klientModelu: model }), /niedozwolony identyfikator/);
  await assert.rejects(rozbierzPismo({ tekst: 'x', dokumenty: [{ id: 'pismo', rola: 'sad' }], klientModelu: model }), /zastrzeżony/);
  await assert.rejects(rozbierzPismo({ tekst: 'x', dokumenty: [{ id: 'w', rola: 'sędzia' }], klientModelu: model }), /nieznaną rolę/);
  await assert.rejects(rozbierzPismo({ tekst: 'x', klientModelu: model, maxProb: 0 }), /maxProb/);
  assert.equal(model.zapytania.length, 0);
});

// ---------------------------------------------------------------- anonimizacja w obiegu

/** To, co widziałby model: wartości z mapy zastąpione znacznikami (najdłuższe najpierw). */
const zamaskuj = (s, mapa) => [...mapa].sort((a, b) => b.wartosc.length - a.wartosc.length).reduce((t, m) => t.split(m.wartosc).join(m.znacznik), s);

test('rozbiór z anonimizacją: model nie widzi danych, po przywróceniu cytaty i pozycje wskazują oryginał', async () => {
  const { teksty, mapa } = anonimizujWiele([APELACJA, WYROK], { nazwy: ['Jan Kowalski', 'Budex sp. z o.o.'] });
  const cytatyModelu = Object.fromEntries(Object.entries(CYTATY).map(([k, v]) => [k, zamaskuj(v, mapa)]));
  assert.equal(cytatyModelu['a-t1'], 'Protokół odbioru podpisany przez [OSOBA_1/2] i prezesa [FIRMA_1] został złożony jako załącznik do pozwu');
  const model = atrapaModelu([JSON.stringify(rozbiorModelu({}, cytatyModelu))]);

  const wynik = await rozbierzPismo({ tekst: teksty[0], typ: 'apelacja', dokumenty: [{ ...DOKUMENTY[0], tekst: teksty[1] }], klientModelu: model });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));

  const wyslane = JSON.stringify(model.zapytania);
  for (const dana of ['Kowalski', 'Budex', '44051401359', '123-456-32-18', 'Długa 12', '50-001', 'I C 1234/25']) {
    assert.ok(!wyslane.includes(dana), `do modelu poszło: ${dana}`);
  }

  const rozbior = przywroc(wynik.rozbior, mapa);
  const po = przypnijCytaty(rozbior, { pismo: APELACJA, wyrok: WYROK });
  assert.deepEqual(po.bledy, []);
  const t1 = rozbior.wezly.find((w) => w.id === 'a-t1');
  assert.equal(t1.fragment.cytat, CYTATY['a-t1']);
  assert.equal(APELACJA.slice(t1.fragment.od, t1.fragment.do), CYTATY['a-t1']);
  assert.deepEqual(kody(await sprawdzPismo(rozbior)), ['brak_wplywu:a-a1', 'nie_obala:a-z1,w-roz,w-r2']);
});

test('rozbiór przez model lokalny (Ollama) bez klucza: zapytanie idzie na localhost bez Authorization', async () => {
  const wywolania = [];
  const klientModelu = utworzKlientaModelu({
    adres: 'http://localhost:11434/v1',
    fetch: async (url, init) => {
      wywolania.push({ url, init });
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ choices: [{ message: { content: JSON.stringify(rozbiorModelu()) }, finish_reason: 'stop' }] }) };
    },
  });
  const wynik = await rozbierzPismo({ tekst: APELACJA, typ: 'apelacja', dokumenty: DOKUMENTY, klientModelu });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wywolania.length, 1);
  assert.equal(wywolania[0].url, 'http://localhost:11434/v1/chat/completions');
  assert.ok(!('Authorization' in wywolania[0].init.headers));
  assert.equal(JSON.parse(wywolania[0].init.body).model, 'SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M');
});

// ---------------------------------------------------------------- biblioteka podstaw prawnych i nowe pola

const { wczytajZasoby } = await import('../silnik/node.js');
const { PRZYKLAD: POZEW } = await import('../rozbior/prompt.js');
const { biblioteka: BIBLIOTEKA } = await wczytajZasoby();

// Pozew z polecenia (remont dachu) z dwoma zdaniami, z których wprost wynikają data i uznanie długu.
const TEKST_POZWU = `${POZEW.tekst}\nTermin zapłaty upłynął dnia 10 kwietnia 2025 r.\nPozwany uznał dług w piśmie z dnia 5 maja 2025 r.`;

/** Rozbiór pozwu, jaki zwróciłby model znający bibliotekę; `zmiany` podmienia pola węzłów. */
function pozewZWzorcem(zmiany = {}) {
  const r = structuredClone(POZEW.rozbior);
  r.osoby = [{ id: 'powod', nazwa: 'Powód', rola: 'powod' }, { id: 'pozwany', nazwa: 'Pozwany', rola: 'pozwany' }];
  r.wezly.push(
    { id: 't5', rodzaj: 'twierdzenie', tresc: 'Termin zapłaty upłynął 10 kwietnia 2025 r.', data_wymagalnosci: '2025-04-10', fragment: { cytat: 'Termin zapłaty upłynął dnia 10 kwietnia 2025 r.' } },
    { id: 't6', rodzaj: 'twierdzenie', tresc: 'Pozwany uznał dług', uprzedza: ['przedawnienie'], fragment: { cytat: 'Pozwany uznał dług w piśmie z dnia 5 maja 2025 r.' } },
  );
  const dodatki = { z1: { od_kogo: ['pozwany'] }, r1: { wzorzec: 'zaplata_z_umowy', zobowiazany: ['pozwany'] }, p1: { odpowiada: ['zobowiazanie'] } };
  r.wezly = r.wezly.map((w) => ({ ...w, ...(dodatki[w.id] ?? {}), ...(zmiany[w.id] ?? {}) }));
  return r;
}

test('rozbiór z biblioteką: polecenie zawiera wzorce, model wskazuje ich id, solver liczy poziom 2 i 3', async () => {
  const model = atrapaModelu([JSON.stringify(pozewZWzorcem())]);
  const wynik = await rozbierzPismo({ tekst: TEKST_POZWU, typ: 'pozew', klientModelu: model, biblioteka: BIBLIOTEKA });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.proby, 1);
  assert.match(model.zapytania[0].system, /- wzorzec "zaplata_z_umowy": Roszczenie o zapłatę/);
  assert.match(model.zapytania[0].system, /- "przedawnienie": Przedawnienie roszczenia/);

  const s = await sprawdzPismo(wynik.rozbior);
  assert.equal(s.poprawny, true, JSON.stringify(s.bledy));
  assert.deepEqual(s.poziomy, [1, 2, 3]);
  const k = kody(s);
  // poziom 2: reguła pisma nie ma przesłanek wysokości i wymagalności, które ma wzorzec
  assert.deepEqual(k.filter((x) => x.startsWith('przeslanka_')), [
    'przeslanka_pominieta:r1', 'przeslanka_pominieta:r1', 'przeslanka_spoza_wzorca:r1,p2', 'przeslanka_spoza_wzorca:r1,p3',
  ]);
  assert.ok(!k.some((x) => x.startsWith('wzorzec_nieznany') || x.startsWith('zarzut_nieznany')), k.join(' '));
  // poziom 3: zarzut przedawnienia jest uprzedzony twierdzeniem o uznaniu długu
  const przedawnienie = s.scenariusze.find((x) => x.zarzut === 'przedawnienie');
  assert.equal(przedawnienie.uprzedzony, true);
  assert.equal(przedawnienie.skutek, 'nie_upada');
  assert.deepEqual(przedawnienie.uprzedzajace, ['t6']);
});

test('rozbiór z biblioteką: id spoza biblioteki wraca do modelu jako błąd i jest naprawiane', async () => {
  const zly = pozewZWzorcem({ r1: { wzorzec: 'umowa_o_dzielo' }, p2: { odpowiada: ['wykonanie_dziela'] }, t6: { uprzedza: ['uznanie_dlugu'] } });
  const pol = pozewZWzorcem({ p2: { odpowiada: ['wykonanie'] } }); // „wykonanie” jest w innym wzorcu niż wzorzec reguły
  const model = atrapaModelu([JSON.stringify(zly), JSON.stringify(pol), JSON.stringify(pozewZWzorcem())]);
  const wynik = await rozbierzPismo({ tekst: TEKST_POZWU, typ: 'pozew', klientModelu: model, biblioteka: BIBLIOTEKA });
  assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
  assert.equal(wynik.proby, 3);
  const pierwsza = model.zapytania[1].wiadomosci.at(-1).tresc;
  assert.match(pierwsza, /\[wzorzec_nieznany\] węzeł r1: .*„umowa_o_dzielo”.*"wynagrodzenie_roboty_budowlane", "zaplata_z_umowy"/);
  assert.match(pierwsza, /\[zarzut_wzorca_nieznany\] węzeł t6: .*„uznanie_dlugu”.*"przedawnienie"/);
  const druga = model.zapytania[2].wiadomosci.at(-1).tresc;
  assert.match(druga, /\[przeslanka_wzorca_nieznana\] węzeł p2: .*„wykonanie”.*„zaplata_z_umowy”.*"zobowiazanie"/);
  assert.ok(!druga.includes('wzorzec_nieznany'));
});

test('rozbiór z biblioteką: odpowiada bez wzorca reguły jest błędem; po wyczerpaniu prób zostaje w wyniku', async () => {
  const zly = pozewZWzorcem({ r1: { wzorzec: undefined } });
  const wynik = await rozbierzPismo({ tekst: TEKST_POZWU, klientModelu: atrapaModelu([JSON.stringify(zly)]), biblioteka: BIBLIOTEKA, maxProb: 1 });
  assert.equal(wynik.poprawny, false);
  assert.deepEqual(wynik.bledy.map((b) => `${b.wezel}:${b.kod}`), ['p1:odpowiada_bez_wzorca']);
  assert.deepEqual(wynik.rozbior.wezly.find((w) => w.id === 'p1').odpowiada, ['zobowiazanie'], 'kod niczego nie usuwa ani nie dopisuje');
});

test('rozbiór bez biblioteki: zachowanie jak dotąd, a pola wzorca wypełnione przez model są błędem', async () => {
  // bez pól biblioteki: poprawny za pierwszym razem, polecenie każe ich nie wypełniać
  const bezPol = pozewZWzorcem({ r1: { wzorzec: undefined }, p1: { odpowiada: undefined }, t6: { uprzedza: undefined } });
  const model = atrapaModelu([JSON.stringify(bezPol)]);
  const ok = await rozbierzPismo({ tekst: TEKST_POZWU, typ: 'pozew', klientModelu: model });
  assert.equal(ok.poprawny, true, JSON.stringify(ok.bledy));
  assert.match(model.zapytania[0].system, /Nie podano biblioteki/);
  assert.ok(!model.zapytania[0].system.includes('zaplata_z_umowy'));
  assert.equal(ok.rozbior.wezly.find((w) => w.id === 't5').data_wymagalnosci, '2025-04-10');

  // model mimo zakazu wpisał wzorzec: błąd do pętli naprawy
  const model2 = atrapaModelu([JSON.stringify(pozewZWzorcem()), JSON.stringify(bezPol)]);
  const naprawiony = await rozbierzPismo({ tekst: TEKST_POZWU, typ: 'pozew', klientModelu: model2 });
  assert.equal(naprawiony.poprawny, true);
  assert.equal(naprawiony.proby, 2);
  const prosba = model2.zapytania[1].wiadomosci.at(-1).tresc;
  for (const [wezel, pole] of [['r1', 'wzorzec'], ['p1', 'odpowiada'], ['t6', 'uprzedza']]) {
    assert.match(prosba, new RegExp(`\\[pole_bez_biblioteki\\] węzeł ${wezel}: Pole ${pole} `));
  }
});

test('rozbiór: nieistniejąca data i osoba spoza listy wracają do modelu jako błędy', async () => {
  const zly = pozewZWzorcem({ t5: { data_wymagalnosci: '2025-04-31' }, z1: { od_kogo: ['inwestor'] } });
  const model = atrapaModelu([JSON.stringify(zly), JSON.stringify(pozewZWzorcem())]);
  const wynik = await rozbierzPismo({ tekst: TEKST_POZWU, klientModelu: model, biblioteka: BIBLIOTEKA });
  assert.equal(wynik.poprawny, true);
  assert.equal(wynik.proby, 2);
  const prosba = model.zapytania[1].wiadomosci.at(-1).tresc;
  assert.match(prosba, /węzeł t5: .*data_wymagalnosci.*RRRR-MM-DD/);
  assert.match(prosba, /\[zle_odwolanie\] węzeł z1: Pole od_kogo wskazuje osobę spoza listy osoby: inwestor/);
});
