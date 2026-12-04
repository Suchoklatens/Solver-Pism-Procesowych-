import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { wczytajZasoby as zDysku } from '../silnik/node.js';
import { wczytajZasoby as wPrzegladarce } from '../silnik/przegladarka.js';
import { walidujPodstawe } from '../silnik/biblioteka.js';
import { ZRODLA } from '../silnik/zrodla.js';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));

test('biblioteka: każda podstawa z indeksu ma poprawny format i status niezweryfikowana', async () => {
  const indeks = await json('../biblioteka/indeks.json');
  assert.ok(indeks.podstawy.length >= 2);
  for (const wpis of indeks.podstawy) {
    const p = await json(`../biblioteka/${wpis.plik}`);
    assert.equal(p.id, wpis.id);
    assert.equal(p.status, 'niezweryfikowana');
    assert.equal(wpis.status, p.status);
    assert.deepEqual(walidujPodstawe(p), [], wpis.plik);
  }
});

test('biblioteka: źródła wskazują tekst jednolity w API Sejmu, mają datę sprawdzenia i dosłowny fragment', async () => {
  const { biblioteka } = await zDysku();
  const wszystkie = [...Object.values(ZRODLA), ...Object.values(biblioteka.podstawy).flatMap((p) => Object.values(p.zrodla))];
  for (const z of wszystkie) {
    assert.match(z.adres, /^https:\/\/api\.sejm\.gov\.pl\/eli\/acts\/DU\/\d{4}\/\d+\/text\.pdf$/, z.jednostka);
    assert.equal(z.sprawdzono, '2026-12-04', z.jednostka);
    assert.ok(z.fragment.length > 20, z.jednostka);
  }
  // ten sam przepis ma tę samą treść w bibliotece i w silniku
  const kc6 = biblioteka.podstawy.wynagrodzenie_roboty_budowlane.zrodla.kc_6;
  assert.equal(kc6.fragment, ZRODLA.kc_6.fragment);
});

test('biblioteka: każde źródło w słowniku pliku jest gdzieś użyte', async () => {
  const { biblioteka } = await zDysku();
  for (const p of Object.values(biblioteka.podstawy)) {
    const tekst = JSON.stringify({ ...p, zrodla: undefined });
    for (const k of Object.keys(p.zrodla)) assert.ok(tekst.includes(`"${k}"`), `${p.id}: ${k}`);
  }
});

test('biblioteka: walidacja formatu wykrywa nieznane źródło i zły ciężar dowodu', async () => {
  const p = await json('../biblioteka/zaplata-z-umowy.json');
  const zly = { ...p, przeslanki: [{ ...p.przeslanki[0], zrodla: ['nie_ma'], ciezar_dowodu: 'sad' }, ...p.przeslanki.slice(1)] };
  const bledy = walidujPodstawe(zly);
  assert.ok(bledy.some((b) => b.includes('nieznane źródło nie_ma')));
  assert.ok(bledy.some((b) => b.includes('zły ciężar dowodu sad')));
});

test('przeglądarka: wczytajZasoby pobiera te same reguły i bibliotekę co Node', async () => {
  const baza = new URL('../silnik/', import.meta.url);
  const pobrane = [];
  const fetch = async (adres) => {
    pobrane.push(String(adres));
    return { ok: true, status: 200, text: () => readFile(adres, 'utf8') };
  };
  const a = await wPrzegladarce({ fetch, baza });
  const b = await zDysku();
  assert.deepEqual(a, b);
  assert.ok(pobrane.some((x) => x.endsWith('/silnik/poziom3.lp')));
  assert.ok(pobrane.some((x) => x.endsWith('/biblioteka/indeks.json')));
});
