import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grosze, zlote, sprawdzKwoty } from '../silnik/kwoty.js';

test('kwoty są liczone w groszach, bez błędów zaokrągleń', () => {
  assert.equal(grosze(100000), 10000000);
  assert.equal(grosze('12 345,67 zł'), 1234567);
  assert.equal(grosze('0,1') + grosze('0,2'), grosze('0,3'));
  assert.equal(zlote(1234567), '12 345,67 zł');
  assert.throws(() => grosze('sto złotych'));
});

test('suma składników musi dać żądaną kwotę', () => {
  const rozbior = (kwota) => ({ wezly: [{ id: 'z', rodzaj: 'zadanie', kwota, skladniki: [{ kwota: '60 000,50' }, { kwota: 29999.5 }] }] });
  assert.deepEqual(sprawdzKwoty(rozbior(90000)), []);
  const [usterka] = sprawdzKwoty(rozbior(100000));
  assert.equal(usterka.kod, 'kwota_niezgodna');
  assert.match(usterka.opis, /Różnica: 10 000,00 zł/);
});
