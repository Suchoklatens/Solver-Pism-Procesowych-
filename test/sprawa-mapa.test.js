// zbudujMape i kontekstDlaPisma: identyfikatory globalne, filtr zatwierdzeń z kaskadą, doPisma, osoby.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { wczytajZPliku, zbudujMape, kontekstDlaPisma } from '../sprawa/sprawa.js';

const wzor = wczytajZPliku(await readFile(new URL('./fixtures/sprawa/dwa-pisma.json', import.meta.url), 'utf8'));
const sprawa = (f = () => {}) => { const k = structuredClone(wzor); f(k); return k; };
const pismo = (s, id) => s.pisma.find((p) => p.id === id);
const odznacz = (s, pismoId, ...ids) => { for (const id of ids) delete pismo(s, pismoId).zatwierdzenia[id]; };
const poId = (mapa) => new Map(mapa.wezly.map((w) => [w.id, w]));

test('mapa sprawy zatwierdzonej: wszystkie węzły z identyfikatorami globalnymi i przepisanymi odwołaniami', () => {
  const kopia = structuredClone(wzor);
  const mapa = zbudujMape(wzor);
  assert.deepEqual(wzor, kopia, 'zbudujMape nie zmienia sprawy');

  assert.equal(mapa.wersja, 1);
  assert.deepEqual(mapa.strony, wzor.strony);
  assert.deepEqual(mapa.pisma, [
    { id: 'p1', strona: 'moja', typ: 'pozew', data: '2026-09-01', kolejnosc: 1 },
    { id: 'p2', strona: 'przeciwnik', typ: 'odpowiedz_na_pozew', data: '2026-10-15', kolejnosc: 2 },
  ]);
  assert.equal(mapa.wezly.length, 17);
  assert.deepEqual(mapa.pominiete, []);
  const w = poId(mapa);
  // te same lokalne id w dwóch pismach nie zderzają się
  assert.equal(w.get('p1__z1').tresc, 'Zasądzenie od pozwanego 120 000 zł wynagrodzenia');
  assert.equal(w.get('p2__z1').tresc, 'Oddalenie powództwa w całości');
  // odwołania lokalne -> globalne, zewnętrzne bez zmian
  assert.deepEqual(w.get('p1__r1').przeslanki, ['p1__pr1', 'p1__pr2']);
  assert.equal(w.get('p1__r1').skutek, 'p1__z1');
  assert.deepEqual(w.get('p1__o1').wspiera, ['p1__t1']);
  assert.equal(w.get('p2__z1').przeciw, 'p1__z1');
  assert.equal(w.get('p2__a1').cel, 'p1__t2');
  assert.deepEqual(w.get('p2__t1').spelnia, ['p2__a1']);
  assert.deepEqual(w.get('p2__t1').wyklucza, ['p1__t2']);
  assert.equal(w.get('p2__oc1').dotyczy, 'p2__a2');
  assert.equal(w.get('p2__x2').cel, 'fakt__sf2');
  // osoby i biblioteka nie są przepisywane
  assert.deepEqual(w.get('p1__z1').od_kogo, ['pozwany']);
  assert.deepEqual(w.get('p1__r1').zobowiazany, ['pozwany']);
  assert.equal(w.get('p1__r1').wzorzec, 'wynagrodzenie_roboty_budowlane');
  assert.deepEqual(w.get('p1__pr1').odpowiada, ['umowa']);
  // pola pisma i strony, bez pola dokument; reszta węzła zostaje
  assert.deepEqual([w.get('p2__a1').pismo, w.get('p2__a1').strona, w.get('p2__a1').typ], ['p2', 'przeciwnik', 'zaprzeczenie']);
  assert.ok(mapa.wezly.every((x) => !('dokument' in x)));
  assert.deepEqual(w.get('p1__t1').fragment, { cytat: 'Strony zawarły umowę podwykonawczą.' });
  // fakty zatwierdzone z id globalnym, dokumenty bez tekstu, osoby bez powtórzeń
  assert.deepEqual(mapa.fakty.map((f) => f.id), ['fakt__sf1', 'fakt__sf2']);
  assert.deepEqual(mapa.fakty[1], { id: 'fakt__sf2', tresc: wzor.stanFaktyczny.fakty[1].tresc, data: '2026-06-30', status: 'z_dokumentu', dokumenty: ['d2'] });
  assert.deepEqual(mapa.dokumenty, [
    { id: 'd1', rola: 'wlasne', tytul: 'Umowa podwykonawcza', zlozyl: 'moja' },
    { id: 'd2', rola: 'wlasne', tytul: 'Protokół odbioru', zlozyl: 'moja' },
  ]);
  assert.deepEqual(mapa.osoby.map((o) => o.id), ['powod', 'pozwany', 'inwestor']);
});

test('węzeł niezatwierdzony wypada, a atak na niego traci wymagany cel', () => {
  const s = sprawa((k) => odznacz(k, 'p1', 't2'));
  const mapa = zbudujMape(s);
  const w = poId(mapa);
  assert.equal(w.has('p1__t2'), false);
  assert.equal(w.has('p2__a1'), false, 'atak.cel jest wymagany');
  assert.deepEqual(mapa.pominiete.map((x) => [x.id, x.powod]), [['p1__t2', 'niezatwierdzony'], ['p2__a1', 'brak_wymaganego_odwolania']]);
  assert.equal(mapa.pominiete[1].pole, 'cel');
  assert.equal(mapa.pominiete[1].cel, 'p1__t2');
  // odwołania niewymagane do węzłów spoza mapy są usuwane, węzeł zostaje
  assert.deepEqual(w.get('p2__t1').spelnia, []);
  assert.deepEqual(w.get('p2__t1').wyklucza, []);
  assert.deepEqual(w.get('p1__o2').wspiera, []);
  assert.equal(w.get('p2__o1').wspiera[0], 'p2__t1');
});

test('kaskada wymaganych odwołań przez kilka poziomów', () => {
  const s = sprawa((k) => odznacz(k, 'p1', 'pr2'));
  const mapa = zbudujMape(s);
  const w = poId(mapa);
  // pr2 -> atak a2 (cel) -> ocena oc1 (dotyczy a2)
  assert.deepEqual(mapa.pominiete.map((x) => [x.id, x.powod]), [
    ['p1__pr2', 'niezatwierdzony'], ['p2__a2', 'brak_wymaganego_odwolania'], ['p2__oc1', 'brak_wymaganego_odwolania'],
  ]);
  assert.deepEqual(w.get('p1__r1').przeslanki, ['p1__pr1']);
  assert.deepEqual(w.get('p1__t2').spelnia, []);
  assert.deepEqual(w.get('p2__t2').spelnia, []);
  // skutek reguły też jest wymagany
  const bezZadania = zbudujMape(sprawa((k) => odznacz(k, 'p1', 'z1')));
  assert.deepEqual(bezZadania.pominiete.map((x) => x.id), ['p1__z1', 'p1__r1']);
  assert.equal(poId(bezZadania).get('p2__z1').przeciw, undefined, 'przeciw nie jest wymagane: pole znika, żądanie zostaje');
});

test('fakt niezatwierdzony nie trafia do mapy, a odesłanie do niego wypada', () => {
  const s = sprawa((k) => { k.stanFaktyczny.fakty[1].zatwierdzony = false; });
  const mapa = zbudujMape(s);
  assert.deepEqual(mapa.fakty.map((f) => f.id), ['fakt__sf1']);
  assert.deepEqual(mapa.pominiete.map((x) => [x.id, x.powod, x.cel]), [['p2__x2', 'brak_wymaganego_odwolania', 'fakt__sf2']]);
});

test('tylkoZatwierdzone: false bierze wszystkie węzły i fakty', () => {
  const s = sprawa((k) => { odznacz(k, 'p1', 't2', 'pr2'); k.pisma[1].zatwierdzenia = {}; });
  const mapa = zbudujMape(s, { tylkoZatwierdzone: false });
  assert.equal(mapa.wezly.length, 17);
  assert.deepEqual(mapa.fakty.map((f) => f.id), ['fakt__sf1', 'fakt__sf2', 'fakt__sf3']);
  assert.deepEqual(mapa.pominiete, []);
  assert.equal(zbudujMape(s).wezly.length, 6);
});

test('doPisma obcina mapę do wskazanego pisma włącznie', () => {
  const mapa = zbudujMape(wzor, { doPisma: 'p1' });
  assert.deepEqual(mapa.pisma.map((p) => p.id), ['p1']);
  assert.ok(mapa.wezly.every((w) => w.pismo === 'p1'));
  assert.equal(mapa.wezly.length, 8);
  assert.deepEqual(mapa.osoby.map((o) => o.id), ['powod', 'pozwany']);
  assert.deepEqual(zbudujMape(wzor, { doPisma: 'p2' }), zbudujMape(wzor));
  assert.throws(() => zbudujMape(wzor, { doPisma: 'p9' }), /p9/);
});

test('odwołanie do pisma, które nie jest wcześniejsze, nie przechodzi do mapy', () => {
  const s = sprawa((k) => {
    pismo(k, 'p1').rozbior.wezly.push({ id: 'x9', rodzaj: 'odeslanie', cel: 'p2__t1', tresc: 'W przód' });
    pismo(k, 'p1').zatwierdzenia.x9 = true;
  });
  const mapa = zbudujMape(s);
  assert.deepEqual(mapa.pominiete.map((x) => [x.id, x.powod]), [['p1__x9', 'brak_wymaganego_odwolania']]);
});

test('kontekst dla pisma: tylko zatwierdzone węzły pism wcześniejszych i zatwierdzone fakty', () => {
  const s = sprawa((k) => odznacz(k, 'p1', 'o2'));
  const k2 = kontekstDlaPisma(s, 'p2');
  assert.deepEqual(k2.wezly.map((w) => w.id), ['p1__z1', 'p1__r1', 'p1__pr1', 'p1__pr2', 'p1__t1', 'p1__t2', 'p1__o1']);
  assert.deepEqual(k2.wezly[5], { id: 'p1__t2', rodzaj: 'twierdzenie', tresc: 'Pozwany odebrał roboty bez zastrzeżeń', pismo: 'p1', strona: 'moja' });
  assert.deepEqual(k2.fakty, [
    { id: 'fakt__sf1', tresc: 'Strony zawarły umowę podwykonawczą 10 marca 2026 r.', data: '2026-03-10', status: 'z_dokumentu' },
    { id: 'fakt__sf2', tresc: s.stanFaktyczny.fakty[1].tresc, data: '2026-06-30', status: 'z_dokumentu' },
  ]);
  // pierwsze pismo: bez węzłów, z faktami
  const k1 = kontekstDlaPisma(s, 'p1');
  assert.deepEqual(k1.wezly, []);
  assert.equal(k1.fakty.length, 2);
  // null: po wszystkich pismach (dla pisma, którego jeszcze nie dodano)
  const kn = kontekstDlaPisma(s, null);
  assert.ok(kn.wezly.some((w) => w.id === 'p2__a1'));
  assert.throws(() => kontekstDlaPisma(s, 'p9'), /p9/);
});
