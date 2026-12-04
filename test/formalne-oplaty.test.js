// Opłata od pozwu i apelacji w sprawach o prawa majątkowe (art. 13, 13a, 18, 21 u.k.s.c., art. 126[1] § 3 KPC).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oplataOdPisma } from '../formalne/oplaty.js';
import { grosze } from '../silnik/kwoty.js';

const oplata = (kwota, rodzajSprawy) => {
  const o = oplataOdPisma({ wartoscGrosze: grosze(kwota), rodzajSprawy });
  return o.oplataGrosze === null ? null : o.oplataGrosze / 100;
};

test('progi opłaty stałej: granice przedziałów (art. 13 ust. 1)', () => {
  assert.equal(oplata(1), 30);
  assert.equal(oplata(500), 30);
  assert.equal(oplata(501), 100);
  assert.equal(oplata(1500), 100);
  assert.equal(oplata(1501), 200);
  assert.equal(oplata(4000), 200);
  assert.equal(oplata(7500), 400);
  assert.equal(oplata(10000), 500);
  assert.equal(oplata(15000), 750);
  assert.equal(oplata(15001), 1000);
  assert.equal(oplata(20000), 1000);
});

test('grosze w wartości: zaokrąglenie wartości w górę do pełnego złotego (art. 126[1] § 3 KPC)', () => {
  assert.equal(oplata('500,01'), 100);
  assert.equal(oplata('1500,50'), 200);
  assert.equal(oplata('20000,01'), 1001);
  const o = oplataOdPisma({ wartoscGrosze: grosze('20000,01') });
  assert.equal(o.wartoscZl, 20001);
});

test('opłata stosunkowa 5% z zaokrągleniem końcówki w górę (art. 13 ust. 2, art. 21)', () => {
  assert.equal(oplata(20001), 1001); // 1000,05 zł
  assert.equal(oplata(20020), 1001); // dokładnie 1001 zł
  assert.equal(oplata(20021), 1002); // 1001,05 zł
  assert.equal(oplata(100000), 5000);
  assert.equal(oplata('123 456,78'), 6173); // wartość 123 457 zł, 5% = 6172,85 zł
  const o = oplataOdPisma({ wartoscGrosze: grosze(100000) });
  assert.deepEqual(o.podstawa, ['kpc_126_1_wps', 'uksc_18', 'uksc_13_2', 'uksc_21']);
});

test('maksimum opłaty stosunkowej 100 000 zł (art. 13 ust. 2 w brzmieniu od 2025-09-23)', () => {
  assert.equal(oplata(2000000), 100000);
  assert.equal(oplata(2000020), 100000);
  assert.equal(oplata(50000000), 100000);
  assert.match(oplataOdPisma({ wartoscGrosze: grosze(3000000) }).opis, /ograniczona/);
});

test('sprawa z czynności bankowej przeciwko konsumentowi: 1000 zł ponad 20 000 zł (art. 13a)', () => {
  assert.equal(oplata(20000, 'czynnosci_bankowe_konsument'), 1000);
  assert.equal(oplata(20001, 'czynnosci_bankowe_konsument'), 1000);
  assert.equal(oplata(900000, 'czynnosci_bankowe_konsument'), 1000);
  assert.equal(oplata(10000, 'czynnosci_bankowe_konsument'), 500);
});

test('opłaty szczególnej i wartości zerowej kod nie liczy', () => {
  assert.equal(oplata(50000, 'inna_szczegolna'), null);
  assert.equal(oplataOdPisma({ wartoscGrosze: 0 }).oplataGrosze, null);
  assert.equal(oplataOdPisma({ wartoscGrosze: undefined }).oplataGrosze, null);
});
