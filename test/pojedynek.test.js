// Silnik pojedynku pism (silnik/pojedynek.js, silnik/pojedynek.lp) według docs/notatki/kontrakty-pojedynek.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { sprawdzPojedynek, wczytajZasoby, uruchom } from '../silnik/node.js';
import { rozbiorDlaPisma, sprawdzMape, KODY_POJEDYNKU, DOKUMENT_FAKTOW } from '../silnik/pojedynek.js';
import { waliduj } from '../silnik/walidacja.js';
import { zbudujMape, wczytajZPliku } from '../sprawa/sprawa.js';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));
const mapa = (nazwa) => json(`./fixtures/pojedynek/${nazwa}.json`);
const stany = (lista) => Object.fromEntries(lista.map((x) => [x.wezel ?? x.zadanie, x.stan]));
const kody = (usterki) => usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();
const bez = (m, ...ids) => ({ ...m, wezly: m.wezly.filter((w) => !ids.includes(w.id)) });
async function mapaZeSprawy() {
  return zbudujMape(wczytajZPliku(await readFile(new URL('./fixtures/sprawa/dwa-pisma.json', import.meta.url), 'utf8')));
}

// ---------------------------------------------------------------- walidacja z odwołaniami zewnętrznymi

const ROZBIOR_W_SPRAWIE = {
  wersja: '0.1',
  pismo: { id: 'p2' },
  wezly: [
    { id: 'z1', rodzaj: 'zadanie', tresc: 'Oddalenie powództwa', przeciw: 'p1__z1' },
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t2', tresc: 'Zaprzeczam' },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Umowy nie zawarto na piśmie', wyklucza: ['fakt__sf1'], spelnia: ['a1'] },
  ],
};
const ZEWNETRZNE = new Map([['p1__z1', 'zadanie'], ['p1__t2', 'twierdzenie'], ['fakt__sf1', 'twierdzenie'], ['p1__o1', 'oparcie']]);

test('waliduj z opcją zewnetrzne przyjmuje poprawne odwołania do wcześniejszych pism i faktów', () => {
  assert.deepEqual(waliduj(ROZBIOR_W_SPRAWIE, { zewnetrzne: ZEWNETRZNE }), []);
});

test('waliduj bez opcji działa jak dawniej: odwołania z „__” to nieistniejące węzły', () => {
  const bledy = waliduj(ROZBIOR_W_SPRAWIE);
  assert.equal(bledy.length, 3);
  assert.ok(bledy.every((b) => b.kod === 'zle_odwolanie'));
});

test('waliduj z opcją zewnetrzne: zły rodzaj celu, pole bez odwołań zewnętrznych, nieznany cel', () => {
  const r = (wezly) => ({ ...ROZBIOR_W_SPRAWIE, wezly });
  const sprawdzaj = (wezly) => waliduj(r(wezly), { zewnetrzne: ZEWNETRZNE });
  // przeciw wskazuje twierdzenie
  let b = sprawdzaj([{ id: 'z1', rodzaj: 'zadanie', tresc: 'x', przeciw: 'p1__t2' }]);
  assert.equal(b.length, 1);
  // oparcie.wspiera nie przyjmuje odwołań zewnętrznych
  b = sprawdzaj([{ id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'x', wspiera: ['p1__t2'] }]);
  assert.equal(b.length, 1);
  // nieznany węzeł innego pisma
  b = sprawdzaj([{ id: 'a1', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__t9', tresc: 'x' }]);
  assert.equal(b.length, 1);
  // powtarza: tylko twierdzenie
  b = sprawdzaj([{ id: 't1', rodzaj: 'twierdzenie', tresc: 'x', powtarza: 'p1__o1' }]);
  assert.equal(b.length, 1);
  // kontrakt z modułami sprawy i rozbioru: kod zle_odwolanie, opis zaczyna się od „Pole <nazwa>” i zawiera id z „__”
  for (const wezly of [
    [{ id: 'z1', rodzaj: 'zadanie', tresc: 'x', przeciw: 'p1__t2' }],
    [{ id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'x', wspiera: ['p1__t2'] }],
    [{ id: 'a1', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__t9', tresc: 'x' }],
  ]) {
    const [blad] = sprawdzaj(wezly);
    assert.equal(blad.kod, 'zle_odwolanie');
    assert.match(blad.opis, /^Pole \S+ .*__/);
  }
});

test('walidacja: cykl ataków (A atakuje B, B atakuje A) jest błędem', () => {
  const r = {
    wersja: '0.1', pismo: { id: 'p' }, dokumenty: [{ id: 'q', rola: 'przeciwnik' }],
    wezly: [
      { id: 'a', rodzaj: 'atak', typ: 'zarzut', cel: 'b', tresc: 'x' },
      { id: 'b', rodzaj: 'atak', typ: 'zarzut', cel: 'a', dokument: 'q', tresc: 'y' },
    ],
  };
  assert.ok(waliduj(r).some((b) => b.kod === 'cykl'));
});

// ---------------------------------------------------------------- rzut mapy na pismo

test('rozbiorDlaPisma: wcześniejsze pisma jako dokumenty z rolą względem autora, fakty jako stan-faktyczny', async () => {
  const m = await mapa('trzy-pisma');
  const r = rozbiorDlaPisma(m, 'p3');
  assert.deepEqual(r.dokumenty.map((d) => [d.id, d.rola]), [['p1', 'wlasne'], ['p2', 'przeciwnik'], [DOKUMENT_FAKTOW, 'zalacznik']]);
  assert.equal(r.pismo.data_wniesienia, '2026-11-20');
  assert.ok(r.wezly.every((w) => !('pismo' in w) && !('strona' in w)));
  assert.ok(r.wezly.filter((w) => w.id.startsWith('p3__')).every((w) => !('dokument' in w)));
  assert.equal(r.wezly.find((w) => w.id === 'fakt__sf1').dokument, DOKUMENT_FAKTOW);
  assert.deepEqual(waliduj(r), []);
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const schemat = ajv.compile(await json('../schemat/pismo.schema.json'));
  assert.equal(schemat(r), true, JSON.stringify(schemat.errors));
  // pismo p2 nie widzi p3; dla p2 pismo p1 jest pismem przeciwnika
  const r2 = rozbiorDlaPisma(m, 'p2');
  assert.ok(!r2.wezly.some((w) => w.id.startsWith('p3__')));
  assert.deepEqual(r2.dokumenty.map((d) => [d.id, d.rola]), [['p1', 'przeciwnik'], [DOKUMENT_FAKTOW, 'zalacznik']]);
});

// ---------------------------------------------------------------- raport rundy: kształt

const STANY_TWIERDZEN = ['przyznane', 'przemilczane', 'zaprzeczone', 'zaprzeczone_i_podtrzymane'];
const STANY_ZARZUTOW = ['bez_podstawy', 'chybiony', 'bez_odpowiedzi', 'odparty'];

function sprawdzKsztalt(r) {
  assert.deepEqual(Object.keys(r).sort(), ['autor', 'kolejnosc', 'perspektywy', 'pismo', 'roznica', 'usterki', 'zalozenia', 'zastrzezenia'].sort());
  assert.deepEqual(Object.keys(r.perspektywy).sort(), ['moja', 'przeciwnik']);
  assert.deepEqual(Object.keys(r.roznica).sort(), ['pojawilo', 'zmienilo', 'zniknelo']);
  for (const c of Object.values(r.perspektywy)) {
    assert.deepEqual(Object.keys(c).sort(), ['doOdpowiedzi', 'odpowiedzi', 'stanSporu', 'wady', 'zarzuty']);
    for (const o of c.odpowiedzi) {
      assert.ok(STANY_TWIERDZEN.includes(o.stan), o.stan);
      for (const k of ['wezel', 'tresc', 'pismo', 'stan', 'przez']) assert.ok(k in o, k);
    }
    for (const z of c.zarzuty) {
      assert.ok(STANY_ZARZUTOW.includes(z.stan), z.stan);
      for (const k of ['wezel', 'tresc', 'pismo', 'cel', 'stan', 'uzasadnienie']) assert.ok(k in z, k);
    }
    for (const z of c.stanSporu) for (const k of ['zadanie', 'tresc', 'stan', 'poprzedni', 'zmiana', 'dlaczego']) assert.ok(k in z, k);
    for (const d of c.doOdpowiedzi) {
      assert.deepEqual(Object.keys(d).sort(), ['opis', 'poprawka', 'waga', 'wezly']);
      assert.ok(d.poprawka.length > 20, d.opis);
    }
  }
  for (const u of r.usterki) {
    assert.ok(['moja', 'przeciwnik'].includes(u.strona), u.kod);
    assert.equal(typeof u.poprawka, 'string', u.kod);
    assert.ok(u.poprawka.length > 20, u.kod);
  }
}

test('raport rundy ma kształt z kontraktu dla każdej rundy obu map', async () => {
  for (const nazwa of ['trzy-pisma', 'apelacja']) {
    const m = await mapa(nazwa);
    for (const p of m.pisma) sprawdzKsztalt(await sprawdzPojedynek(m, { doPisma: p.id }));
  }
  sprawdzKsztalt(await sprawdzPojedynek(await mapaZeSprawy()));
});

// ---------------------------------------------------------------- trzy pisma: stany i kontrole

test('trzy pisma, runda 2 (odpowiedź na pozew): stany moich twierdzeń i zarzutów przeciwnika', async () => {
  const r = await sprawdzPojedynek(await mapa('trzy-pisma'), { doPisma: 'p2' });
  assert.equal(r.pismo, 'p2');
  assert.equal(r.autor, 'przeciwnik');
  const moja = r.perspektywy.moja;
  assert.deepEqual(stany(moja.odpowiedzi), {
    p1__t1: 'przyznane', p1__t2: 'zaprzeczone', p1__t3: 'zaprzeczone', p1__t4: 'przemilczane', p1__t5: 'zaprzeczone',
  });
  assert.deepEqual(stany(moja.zarzuty), {
    p2__a3: 'bez_odpowiedzi', p2__a4: 'bez_podstawy', p2__a5: 'bez_podstawy', p2__a6: 'chybiony', p2__a7: 'bez_odpowiedzi',
  });
  // przeciwnik: moje twierdzenia z p1 to dla niego rzeczy do odpowiedzi dopiero po mojej replice
  assert.deepEqual(r.perspektywy.przeciwnik.odpowiedzi, []);
  // wady pisma przeciwnika: kontrole pojedynczego pisma i między pismami
  assert.deepEqual(kody(r.perspektywy.przeciwnik.wady), [
    'atak_bez_podstaw:p2__a5', 'chybiony:p2__a6', 'dowod_spoza_akt:p2__o5', 'fakt_bez_oparcia:p2__t6', 'fakt_bez_oparcia:p2__t9',
    'niezaprzeczone:p1__t4,p1__z1', 'sprzeczne_z_faktem:p2__t9,fakt__sf1',
  ]);
  assert.equal(r.perspektywy.przeciwnik.wady.find((u) => u.kod === 'sprzeczne_z_faktem').waga, 'usterka');
});

test('trzy pisma, runda 3 (replika): podtrzymanie, odparcie, kontrole między pismami, różnica rund', async () => {
  const r = await sprawdzPojedynek(await mapa('trzy-pisma'));
  const moja = r.perspektywy.moja;
  assert.deepEqual(stany(moja.odpowiedzi), {
    p1__t1: 'przyznane', p1__t2: 'zaprzeczone_i_podtrzymane', p1__t3: 'zaprzeczone', p1__t5: 'zaprzeczone',
    // twierdzenie zmienione w replice (p3__t3 zmienia p1__t4) zostaje w odpowiedziach ze stanowiskiem drugiej strony
    p1__t4: 'przemilczane',
  });
  assert.deepEqual(moja.odpowiedzi.find((o) => o.wezel === 'p1__t2').przez, ['p2__a1', 'p3__t1']);
  assert.deepEqual(stany(moja.zarzuty), {
    p2__a3: 'bez_odpowiedzi', p2__a4: 'odparty', p2__a5: 'bez_podstawy', p2__a6: 'chybiony', p2__a7: 'bez_odpowiedzi',
  });
  // odpowiedź na zarzut kary umownej dotyczy faktu z dowodem: zarzut się trzyma, uzasadnienie mówi o ocenie dowodów
  assert.match(moja.zarzuty.find((z) => z.wezel === 'p2__a3').uzasadnienie, /odpowiedziała.*ocena dowodów/);
  assert.deepEqual(kody(moja.wady), [
    'fakt_bez_oparcia:p3__t2', 'fakt_bez_oparcia:p3__t3',
    'sprzeczne_z_faktem:p3__t2,fakt__sf3', 'sprzecznosc_z_wlasnym_pismem:p3__t2,p1__t3',
    'zaprzeczone_bez_dowodu:p1__t3,p2__a2', 'zarzut_bez_odpowiedzi:p2__a7', 'zmiana_stanowiska:p3__t3,p1__t4',
  ]);
  assert.equal(moja.wady.find((u) => u.kod === 'sprzeczne_z_faktem').waga, 'ostrzezenie');
  assert.equal(moja.wady.find((u) => u.kod === 'zaprzeczone_bez_dowodu').poziom, 3);
  assert.deepEqual(stany(moja.stanSporu), { p1__z1: 'nie_wynika' });
  assert.deepEqual(stany(r.perspektywy.przeciwnik.stanSporu), { p2__z1: 'wynika' });
  assert.deepEqual(stany(r.perspektywy.przeciwnik.odpowiedzi), {
    p2__t5: 'zaprzeczone', p2__t6: 'zaprzeczone', p2__t7: 'przemilczane', p2__t8: 'przemilczane', p2__t9: 'przemilczane',
  });
  // przeciwnik musi dowieść spękań, którym zaprzeczyłem
  assert.ok(r.perspektywy.przeciwnik.doOdpowiedzi.some((d) => d.waga === 'usterka' && d.wezly[0] === 'p2__t6'));
  // różnica względem rundy 2
  assert.deepEqual(r.roznica.zmienilo, [
    { wezel: 'p1__t2', bylo: 'zaprzeczone', jest: 'zaprzeczone_i_podtrzymane' },
    { wezel: 'p2__a4', bylo: 'bez_podstawy', jest: 'odparty' },
  ]);
  assert.ok(r.roznica.pojawilo.some((z) => z.rodzaj === 'wezel' && z.wezel === 'p3__t1'));
  assert.ok(r.roznica.pojawilo.some((z) => z.rodzaj === 'usterka' && z.kod === 'zmiana_stanowiska'));
  // usterki wcześniejszych pism nie znikają przez to, że strona napisała nowe pismo
  assert.ok(!r.roznica.zniknelo.some((z) => z.rodzaj === 'usterka' && z.kod === 'fakt_bez_oparcia'));
  // fakt niewykorzystany: kandydat do przesłanki bez faktu (ocena)
  assert.ok(moja.doOdpowiedzi.some((d) => d.wezly[0] === 'p1__p4' && d.wezly.includes('fakt__sf5')));
});

test('stan żądania: było, jest i dlaczego', async () => {
  const m = await mapaZeSprawy();
  const r = await sprawdzPojedynek(m);
  const [z] = r.perspektywy.moja.stanSporu;
  assert.equal(z.zadanie, 'p1__z1');
  assert.equal(z.poprzedni, 'wynika');
  assert.equal(z.stan, 'zalezy_od_oceny');
  assert.equal(z.zmiana, 'zmiana');
  assert.match(z.dlaczego, /było wynika, jest zalezy_od_oceny/);
  assert.ok(r.zalozenia.some((x) => x.ocena === 'p2__oc1' && x.zadanie === 'p1__z1' && x.rozstrzyga));
});

test('zaprzeczenie twierdzenia z dowodem: żądanie zależy od oceny dowodów, nie przestaje wynikać', async () => {
  const m = bez(await mapaZeSprawy(), 'p2__a2', 'p2__t2', 'p2__oc1');
  const r = await sprawdzPojedynek(m);
  assert.deepEqual(stany(r.perspektywy.moja.stanSporu), { p1__z1: 'zalezy_od_oceny' });
  assert.ok(r.zalozenia.some((x) => x.ocena === 'p2__a1' && /Ocena dowodów/.test(x.opis)));
  // to samo zaprzeczenie wobec twierdzenia bez dowodu: żądanie nie wynika, a strona ma usterkę do usunięcia
  const bezDowodu = bez(m, 'p1__o2');
  const r2 = await sprawdzPojedynek(bezDowodu);
  assert.deepEqual(stany(r2.perspektywy.moja.stanSporu), { p1__z1: 'nie_wynika' });
  assert.ok(r2.perspektywy.moja.doOdpowiedzi.some((d) => d.waga === 'usterka' && d.wezly[0] === 'p1__t2'));
});

// ---------------------------------------------------------------- obrona orzeczenia w pojedynku (brak 1)

test('apelacja: odpowiedź odpiera zarzut apelacji; zarzut bez odpowiedzi nadal przesądza', async () => {
  const m = await mapa('apelacja');
  let r = await sprawdzPojedynek(m);
  assert.deepEqual(stany(r.perspektywy.moja.zarzuty), { p2__a1: 'odparty', p2__a2: 'bez_podstawy' });
  assert.deepEqual(stany(r.perspektywy.moja.stanSporu), { p3__z: 'nie_wynika' });
  assert.ok(kody(r.perspektywy.moja.wady).includes('nie_odpiera:p3__z,p2__z,p2__a2'));
  r = await sprawdzPojedynek(bez(m, 'p2__a2'));
  assert.deepEqual(stany(r.perspektywy.moja.stanSporu), { p3__z: 'wynika' });
  assert.deepEqual(stany(r.perspektywy.przeciwnik.stanSporu), { p2__z: 'nie_wynika' });
  // runda 2: po apelacji wyrok nie stoi, żądanie apelacji wynika
  r = await sprawdzPojedynek(m, { doPisma: 'p2' });
  assert.deepEqual(stany(r.perspektywy.przeciwnik.stanSporu), { p2__z: 'wynika' });
  assert.deepEqual(stany(r.perspektywy.moja.zarzuty), { p2__a1: 'bez_odpowiedzi', p2__a2: 'bez_podstawy' });
});

// ---------------------------------------------------------------- poprawki i słownik

const ZAKAZANE = /obalon|nieprawdziw|przegran|wygran/i;

async function wszystkieRaporty() {
  const raporty = [];
  for (const nazwa of ['trzy-pisma', 'apelacja']) {
    const m = await mapa(nazwa);
    for (const p of m.pisma) raporty.push(await sprawdzPojedynek(m, { doPisma: p.id }));
  }
  raporty.push(await sprawdzPojedynek(await mapaZeSprawy()));
  return raporty;
}

test('słownik: opisy, poprawki, uzasadnienia i założenia nie używają słów zakazanych w kontrakcie', async () => {
  for (const r of await wszystkieRaporty()) {
    const teksty = [
      ...r.usterki.flatMap((u) => [u.opis, u.poprawka]),
      ...r.zalozenia.map((z) => z.opis),
      ...r.zastrzezenia,
      ...Object.values(r.perspektywy).flatMap((c) => [
        ...c.odpowiedzi.map((o) => o.poprawka ?? ''),
        ...c.zarzuty.flatMap((z) => [z.uzasadnienie, z.poprawka ?? '']),
        ...c.stanSporu.map((z) => z.dlaczego),
        ...c.doOdpowiedzi.flatMap((d) => [d.opis, d.poprawka]),
      ]),
    ];
    for (const tekst of teksty) assert.doesNotMatch(tekst, ZAKAZANE, tekst);
  }
  // test słownika sam działa
  assert.match('Twierdzenie zostało obalone', ZAKAZANE);
});

test('każdy kod kontroli między pismami pojawia się z poprawką', async () => {
  const widziane = new Set();
  for (const r of await wszystkieRaporty()) for (const u of r.usterki) if (KODY_POJEDYNKU.includes(u.kod)) widziane.add(u.kod);
  // rozbior_niepoprawny: mapa z odwołaniem do węzła, którego nie ma
  const m = await mapa('apelacja');
  const zepsuta = { ...m, wezly: m.wezly.map((w) => (w.id === 'p3__a1' ? { ...w, cel: 'p2__nie_ma' } : w)) };
  const r = await sprawdzPojedynek(zepsuta);
  assert.ok(r.usterki.every((u) => u.kod === 'rozbior_niepoprawny' && u.poprawka));
  assert.ok(r.zastrzezenia.some((z) => /błędy rozbioru/.test(z)));
  widziane.add('rozbior_niepoprawny');
  assert.deepEqual(KODY_POJEDYNKU.filter((k) => !widziane.has(k)), []);
});

// ---------------------------------------------------------------- brzegi i wiersz poleceń

test('pusta mapa i reguły bez pojedynek.lp', async () => {
  const { reguly } = await wczytajZasoby();
  const r = await sprawdzMape({ wersja: 1, strony: {}, pisma: [], wezly: [], fakty: [], dokumenty: [], osoby: [], pominiete: [] }, { reguly, uruchom });
  assert.equal(r.pismo, null);
  assert.deepEqual(r.usterki, []);
  await assert.rejects(sprawdzMape(await mapa('apelacja'), { reguly: reguly['poziom1.lp'], uruchom }), /pojedynek\.lp/);
  await assert.rejects(sprawdzPojedynek(await mapa('apelacja'), { doPisma: 'p9' }), /p9/);
});

test('pominięte węzły mapy trafiają do zastrzeżeń', async () => {
  const m = { ...(await mapa('apelacja')), pominiete: [{ id: 'p3__x', powod: 'niezatwierdzony' }] };
  const r = await sprawdzPojedynek(m);
  assert.ok(r.zastrzezenia.some((z) => /pominiętych/.test(z)));
});

test('cli: node silnik/cli.js pojedynek wypisuje obie perspektywy', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [
    new URL('../silnik/cli.js', import.meta.url).pathname, 'pojedynek',
    new URL('./fixtures/pojedynek/trzy-pisma.json', import.meta.url).pathname, '--do', 'p2',
  ]);
  assert.match(stdout, /Raport po piśmie p2/);
  assert.match(stdout, /=== MOJA STRONA ===/);
  assert.match(stdout, /=== PRZECIWNIK ===/);
  assert.match(stdout, /5\. Do odpowiedzi:/);
});
