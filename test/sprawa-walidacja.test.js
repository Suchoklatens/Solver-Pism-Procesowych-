// walidujSprawe: unikalność, fakty, odwołania zewnętrzne między pismami i rozbiory przez silnik.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { wczytajZPliku, walidujSprawe, dodajPismo } from '../sprawa/sprawa.js';

const wzor = wczytajZPliku(await readFile(new URL('./fixtures/sprawa/dwa-pisma.json', import.meta.url), 'utf8'));
const sprawa = (f = () => {}) => { const k = structuredClone(wzor); f(k); return k; };
const wezel = (s, pismo, id) => s.pisma.find((p) => p.id === pismo).rozbior.wezly.find((w) => w.id === id);
const dodajWezel = (s, pismo, w) => { const p = s.pisma.find((x) => x.id === pismo); p.rozbior.wezly.push(w); p.zatwierdzenia[w.id] = true; };
// tryb zaślepek daje dokładną listę niezależnie od tego, czy silnik ma już opcję zewnetrzne
const bledy = (s) => walidujSprawe(s, { tryb: 'zaslepki' }).map((b) => [b.kod, b.pismo ?? null, b.wezel ?? b.fakt ?? null]);

test('sprawa testowa z dwoma pismami jest poprawna w obu trybach', () => {
  assert.deepEqual(walidujSprawe(wzor, { tryb: 'zaslepki' }), []);
  assert.deepEqual(walidujSprawe(wzor), []);
});

test('odwołanie do pisma późniejszego i do własnego pisma', () => {
  const s = sprawa((k) => {
    dodajWezel(k, 'p1', { id: 'x9', rodzaj: 'odeslanie', typ: 'powolanie', cel: 'p2__t1', tresc: 'Odwołanie w przód' });
    dodajWezel(k, 'p2', { id: 'x8', rodzaj: 'odeslanie', typ: 'powolanie', cel: 'p2__t1', tresc: 'Odwołanie do siebie' });
  });
  assert.deepEqual(bledy(s), [['zewnetrzne_pozniejsze', 'p1', 'x9'], ['zewnetrzne_pozniejsze', 'p2', 'x8']]);
  assert.ok(walidujSprawe(s).some((b) => b.kod === 'zewnetrzne_pozniejsze' && b.wezel === 'x9'));
});

test('odwołanie do nieistniejącego węzła, pisma i faktu', () => {
  const s = sprawa((k) => {
    wezel(k, 'p2', 'a1').cel = 'p1__t99';
    wezel(k, 'p2', 'x1').cel = 'p7__t1';
    wezel(k, 'p2', 'x2').cel = 'fakt__sf9';
    wezel(k, 'p2', 't1').wyklucza = ['p1__t2', 'p1__brak'];
  });
  assert.deepEqual(bledy(s), [
    ['zewnetrzne_nieistniejace', 'p2', 'x1'],
    ['zewnetrzne_nieistniejace', 'p2', 'a1'],
    ['zewnetrzne_nieistniejace', 'p2', 't1'],
    ['zewnetrzne_nieistniejace', 'p2', 'x2'],
  ]);
  assert.ok(walidujSprawe(s).filter((b) => b.wezel === 'a1').every((b) => b.kod === 'zewnetrzne_nieistniejace'));
});

test('odwołanie do węzła złego rodzaju i w polu, które nie przyjmuje odwołań zewnętrznych', () => {
  const s = sprawa((k) => {
    wezel(k, 'p2', 'z1').przeciw = 'p1__t1'; // przeciw: zadanie albo rozstrzygniecie
    wezel(k, 'p2', 't1').wyklucza = ['p1__pr1']; // wyklucza: twierdzenie
    wezel(k, 'p2', 'o1').wspiera = ['t1', 'p1__t1']; // wspiera: nie przyjmuje zewnętrznych
    wezel(k, 'p2', 'oc1').dotyczy = 'p1__t2'; // dotyczy: nie przyjmuje zewnętrznych
  });
  assert.deepEqual(bledy(s), [
    ['zewnetrzne_zly_rodzaj', 'p2', 'z1'],
    ['zewnetrzne_zly_rodzaj', 'p2', 't1'],
    ['zewnetrzne_niedozwolone', 'p2', 'o1'],
    ['zewnetrzne_niedozwolone', 'p2', 'oc1'],
  ]);
  const opis = walidujSprawe(s, { tryb: 'zaslepki' })[0].opis;
  assert.match(opis, /przeciw/);
  assert.match(opis, /rozstrzygniecie/);
});

test('fakt jest celem rodzaju twierdzenie: wolno go przyznać albo wykluczyć, nie wolno go spełniać', () => {
  const ok = sprawa((k) => { wezel(k, 'p2', 't2').wyklucza = ['fakt__sf1']; });
  assert.deepEqual(bledy(ok), []);
  const zle = sprawa((k) => { wezel(k, 'p2', 't2').spelnia = ['a2', 'fakt__sf1']; });
  assert.deepEqual(bledy(zle), [['zewnetrzne_zly_rodzaj', 'p2', 't2']]);
});

test('twierdzenie nie spełnia ataku z innego pisma; atak może trafić w węzeł dowolnego rodzaju', () => {
  const s = sprawa((k) => {
    k.pisma.push({
      id: 'p3', strona: 'moja', typ: 'replika', data: '', tekst: '',
      rozbior: {
        wersja: '0.1', pismo: { id: 'p3' },
        wezly: [
          { id: 't1', rodzaj: 'twierdzenie', tresc: 'Uwagi w protokole usunięto', spelnia: ['p2__a1'] },
          { id: 'a1', rodzaj: 'atak', typ: 'zarzut', cel: 'p2__a2', tresc: 'Zarzut wad jest spóźniony' },
          { id: 'a2', rodzaj: 'atak', typ: 'wykladnia', cel: 'p1__r1', tresc: 'Atak na regułę (cel rodzaju regula)' },
          { id: 'a3', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__pr1', tresc: 'Cel rodzaju przeslanka' },
        ],
      },
      zatwierdzenia: {},
    });
  });
  assert.deepEqual(bledy(s), [['zewnetrzne_zly_rodzaj', 'p3', 't1']]);
});

test('powtarza i zmienia wskazują tylko twierdzenie wcześniejszego pisma tej samej strony', () => {
  const s = sprawa((k) => {
    k.pisma.push({
      id: 'p3', strona: 'moja', typ: 'replika', data: '', tekst: '',
      rozbior: {
        wersja: '0.1', pismo: { id: 'p3' },
        wezly: [
          { id: 't1', rodzaj: 'twierdzenie', tresc: 'Powód podtrzymuje, że odbiór był bez zastrzeżeń', powtarza: 'p1__t2' },
          { id: 't2', rodzaj: 'twierdzenie', tresc: 'Zmiana stanowiska wobec twierdzenia przeciwnika', zmienia: 'p2__t1' },
          { id: 't3', rodzaj: 'twierdzenie', tresc: 'Powtórzenie faktu', powtarza: 'fakt__sf1' },
          { id: 't4', rodzaj: 'twierdzenie', tresc: 'Powtórzenie przesłanki', powtarza: 'p1__pr1' },
        ],
      },
      zatwierdzenia: {},
    });
  });
  assert.deepEqual(bledy(s), [
    ['zewnetrzne_cudze', 'p3', 't2'],
    ['zewnetrzne_cudze', 'p3', 't3'],
    ['zewnetrzne_zly_rodzaj', 'p3', 't4'],
  ]);
});

test('zaślepki: węzły zewnętrzne każdego rodzaju nie wywołują błędów silnika dotyczących samych zaślepek', () => {
  // cel rodzaju regula (zaślepka bez skutku) i przeslanka (zaślepka bez reguły)
  const s = sprawa((k) => {
    dodajWezel(k, 'p2', { id: 'a3', rodzaj: 'atak', typ: 'wykladnia', cel: 'p1__r1', tresc: 'Inna wykładnia' });
    dodajWezel(k, 'p2', { id: 'x3', rodzaj: 'odeslanie', typ: 'powolanie', cel: 'p1__o1', tresc: 'Powołanie dowodu powoda' });
  });
  assert.deepEqual(walidujSprawe(s, { tryb: 'zaslepki' }), []);
});

test('błędy silnika w rozbiorze pisma przechodzą z polem pismo', () => {
  const s = sprawa((k) => {
    wezel(k, 'p2', 't2').spelnia = ['brak'];
    wezel(k, 'p1', 't1').spelnia = ['pr1', 'z1'];
  });
  const b = walidujSprawe(s, { tryb: 'zaslepki' });
  assert.deepEqual(b.map((x) => [x.kod, x.pismo, x.wezel]), [['zle_odwolanie', 'p1', 't1'], ['zle_odwolanie', 'p2', 't2']]);
  assert.match(b[1].opis, /brak/);
});

test('atak wewnątrz pisma na własny węzeł zgłasza silnik, odwołanie zewnętrzne nie', () => {
  const s = sprawa((k) => { dodajWezel(k, 'p2', { id: 'a9', rodzaj: 'atak', typ: 'zarzut', cel: 't1', tresc: 'x' }); });
  assert.deepEqual(bledy(s), [['atak_na_wlasny_wezel', 'p2', 'a9']]);
});

test('lokalny identyfikator z „__” i węzeł innego dokumentu są błędem', () => {
  const s = sprawa((k) => {
    dodajWezel(k, 'p2', { id: 'p1__t1', rodzaj: 'twierdzenie', tresc: 'Węzeł udający cudzy' });
    const r = k.pisma[1].rozbior;
    r.dokumenty = [{ id: 'pozew', rola: 'przeciwnik' }];
    dodajWezel(k, 'p2', { id: 'pz-t1', rodzaj: 'twierdzenie', dokument: 'pozew', tresc: 'Rozłożone od nowa' });
  });
  assert.deepEqual(bledy(s), [['zly_identyfikator', 'p2', 'p1__t1'], ['wezel_spoza_pisma', 'p2', 'pz-t1']]);
});

test('unikalność identyfikatorów pism, dokumentów i faktów; nazwy zarezerwowane; pole biezace', () => {
  const s = sprawa((k) => {
    k.stanFaktyczny.dokumenty.push({ id: 'p1', tytul: 'Dokument o id pisma' });
    k.stanFaktyczny.dokumenty.push({ id: 'stan-faktyczny', tytul: 'x' });
    k.stanFaktyczny.fakty.push({ ...k.stanFaktyczny.fakty[0] });
    k.biezace = 'p9';
  });
  assert.deepEqual(bledy(s), [
    ['powtorzony_identyfikator', null, null],
    ['zarezerwowany_identyfikator', null, null],
    ['powtorzony_identyfikator', null, 'sf1'],
    ['zle_odwolanie', null, null],
  ]);
});

test('fakty: dokument spoza akt i cytat, którego nie ma w dokumencie', () => {
  const s = sprawa((k) => {
    k.stanFaktyczny.fakty[0].dokumenty = ['d1', 'd7'];
    k.stanFaktyczny.fakty[1].fragment.cytat = 'roboty odebrano bez zastrzeżeń';
    k.stanFaktyczny.fakty[2].fragment.dokument = 'd8';
  });
  assert.deepEqual(bledy(s), [
    ['zle_odwolanie', null, 'sf1'],
    ['cytat_poza_dokumentem', null, 'sf2'],
    ['zle_odwolanie', null, 'sf3'],
  ]);
  // różnice w białych znakach nie są błędem
  const ok = sprawa((k) => { k.stanFaktyczny.fakty[1].fragment.cytat = 'profil  warstwy\nkruszywa'; });
  assert.deepEqual(bledy(ok), []);
});

test('zły kształt zatrzymuje się na kontroli kształtu, a sprawa bez rozbiorów jest poprawna', () => {
  assert.equal(walidujSprawe(null)[0].kod, 'zly_ksztalt');
  assert.ok(walidujSprawe({ wersja: 3 }).every((b) => b.kod === 'zly_ksztalt'));
  const s = dodajPismo(sprawa((k) => { k.pisma = []; k.biezace = null; }), { strona: 'sad', typ: 'wyrok' });
  assert.deepEqual(walidujSprawe(s), []);
});
