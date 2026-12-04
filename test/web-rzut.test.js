// Rzut sprawy na jedno pismo w aplikacji (web/pojedynek.js, rzutNaPismo) kontra rozbiorDlaPisma z silnika.
// Aplikacja zostaje przy własnym rzucie (powody: docs/notatki/aplikacja.md, „Rzut na pismo”), więc ten test
// pilnuje, żeby oba dawały ten sam wynik silnika: stany żądań i kody usterek (z węzłami), gdy wszystkie węzły
// pisma są zatwierdzone. Identyfikatory pisma sprawdzanego są w rzucie aplikacji lokalne (z1), a w rzucie
// silnika globalne (p2__z1); test sprowadza je do jednej postaci.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rzutNaPismo } from '../web/pojedynek.js';
import { uzupelnij } from '../web/stan.js';
import { wczytajZPliku, migruj, zbudujMape } from '../sprawa/sprawa.js';
import { rozbiorDlaPisma } from '../silnik/pojedynek.js';
import { sprawdzPismo } from '../silnik/node.js';

const PLIKI = ['test/fixtures/sprawa/dwa-pisma.json', 'test/fixtures/rozbior/sprawa/sprawa.json'];

function postac(wynik, pismoId) {
  const lokalny = (id) => (typeof id === 'string' && id.startsWith(`${pismoId}__`) ? id.slice(pismoId.length + 2) : id);
  return {
    poprawny: wynik.poprawny,
    stany: Object.fromEntries(Object.entries(wynik.stany ?? {}).map(([k, v]) => [lokalny(k), v]).sort()),
    usterki: wynik.usterki.map((u) => `${u.kod}:${(u.wezly ?? []).map(lokalny).join(',')}`).sort(),
  };
}

/**
 * Plik sprawy z zatwierdzonym całym rozbiorem pisma `pismoId`. Rzut aplikacji bierze pismo sprawdzane w całości
 * (także niezatwierdzone węzły), a mapa silnika tylko zatwierdzone, więc porównanie ma sens przy pełnym zatwierdzeniu.
 */
function zZatwierdzonym(tekst, pismoId) {
  const plik = JSON.parse(tekst);
  const p = plik.pisma.find((x) => x.id === pismoId);
  p.zatwierdzenia = Object.fromEntries(p.rozbior.wezly.map((w) => [w.id, true]));
  return JSON.stringify(plik);
}

for (const plik of PLIKI) {
  const surowy = await readFile(new URL(`../${plik}`, import.meta.url), 'utf8');
  for (const pismo of JSON.parse(surowy).pisma.filter((p) => p.rozbior?.wezly?.length)) {
    test(`rzut aplikacji = rozbiorDlaPisma: ${plik}, ${pismo.id}`, async () => {
      const tekst = zZatwierdzonym(surowy, pismo.id);
      const dane = uzupelnij(wczytajZPliku(tekst), migruj);
      const moj = await rzutNaPismo(dane, pismo.id);
      assert.ok(moj, 'rzut aplikacji istnieje (są wcześniejsze pisma albo zatwierdzone fakty)');
      const silnika = rozbiorDlaPisma(zbudujMape(wczytajZPliku(tekst), { doPisma: pismo.id }), pismo.id);
      const a = postac(await sprawdzPismo(moj), pismo.id);
      const b = postac(await sprawdzPismo(silnika), pismo.id);
      assert.ok(a.poprawny && b.poprawny, 'oba rzuty przechodzą walidację');
      assert.ok(Object.keys(a.stany).length, 'są stany żądań');
      assert.deepEqual(a.stany, b.stany, 'stany żądań');
      assert.deepEqual(a.usterki, b.usterki, 'kody usterek i ich węzły');
    });
  }
}

test('rzut aplikacji: węzły pisma z lokalnymi identyfikatorami, wcześniejsze z globalnymi', async () => {
  const tekst = await readFile(new URL('../test/fixtures/sprawa/dwa-pisma.json', import.meta.url), 'utf8');
  const dane = uzupelnij(wczytajZPliku(tekst), migruj);
  const rzut = await rzutNaPismo(dane, 'p2');
  const ids = rzut.wezly.map((w) => w.id);
  for (const w of dane.pisma[1].rozbior.wezly) assert.ok(ids.includes(w.id), `węzeł p2 ${w.id} pod lokalnym identyfikatorem`);
  assert.ok(ids.includes('p1__t2') && ids.includes('fakt__sf1'), 'węzły p1 i fakty pod identyfikatorami globalnymi');
  assert.equal(rzut.wezly.find((w) => w.id === 'p1__t2').dokument, 'p1');
  assert.equal(rzut.dokumenty.find((d) => d.id === 'p1').rola, 'przeciwnik', 'p1 (moja) względem autora p2 (przeciwnik)');
  // sprawdzPismoWSprawie (rzut + silnik w przeglądarce) sprawdza narzedzia/test-aplikacji.py, część pojedynek
});
