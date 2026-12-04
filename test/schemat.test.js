import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));

test('przykłady są zgodne ze schematem JSON', async () => {
  const ajv = new Ajv2020({ allErrors: true });
  addFormats(ajv);
  const waliduj = ajv.compile(await json('../schemat/pismo.schema.json'));
  for (const nazwa of ['apelacja', 'pozew', 'odpowiedz-na-pozew']) {
    assert.equal(waliduj(await json(`../przyklady/${nazwa}.json`)), true, `${nazwa}: ${JSON.stringify(waliduj.errors)}`);
  }
});

test('schemat odrzuca nieznane pole i zły rodzaj węzła', async () => {
  const ajv = new Ajv2020({ allErrors: true });
  addFormats(ajv);
  const waliduj = ajv.compile(await json('../schemat/pismo.schema.json'));
  const pozew = await json('../przyklady/pozew.json');
  assert.equal(waliduj({ ...pozew, wezly: [{ id: 'x', rodzaj: 'twierdzenie', tresc: 'a', nieznane: 1 }] }), false);
  assert.equal(waliduj({ ...pozew, wezly: [{ id: 'x', rodzaj: 'dowolny', tresc: 'a' }] }), false);
});

test('schemat przyjmuje nowe pola opcjonalne i odrzuca złe wartości', async () => {
  const ajv = new Ajv2020({ allErrors: true });
  addFormats(ajv);
  const waliduj = ajv.compile(await json('../schemat/pismo.schema.json'));
  const pozew = await json('../przyklady/pozew.json');
  const wezel = (w) => ({ ...pozew, wezly: [...pozew.wezly, w] });
  const ok = [
    { id: 'x1', rodzaj: 'zadanie', tresc: 'a', wniosek: 'uchylenie_i_przekazanie', od_kogo: ['pozwany'], odsetki_od: '2026-01-02', data_wymagalnosci: '2026-01-01' },
    { id: 'x2', rodzaj: 'atak', typ: 'uchybienie', cel: 'p-t1', tresc: 'a', uzasadnia: ['zmiana'], podstawa_uchylenia: 'nierozpoznanie_istoty_sprawy' },
    { id: 'x3', rodzaj: 'twierdzenie', tresc: 'a', uprzedza: ['przedawnienie'], zobowiazany: ['pozwany'], data_oddania: '2026-01-01', data_wymagalnosci: '2026-01-01' },
    { id: 'x4', rodzaj: 'przeslanka', tresc: 'a', odpowiada: ['umowa'] },
    { id: 'x5', rodzaj: 'regula', tresc: 'a', skutek: 'p-z1', wzorzec: 'zaplata_z_umowy', zobowiazany: ['pozwany'] },
  ];
  for (const w of ok) assert.equal(waliduj(wezel(w)), true, `${w.id}: ${JSON.stringify(waliduj.errors)}`);
  const zle = [
    { id: 'y1', rodzaj: 'zadanie', tresc: 'a', wniosek: 'kasacja' },
    { id: 'y2', rodzaj: 'atak', typ: 'zarzut', cel: 'p-t1', tresc: 'a', podstawa_uchylenia: 'inna' },
    { id: 'y3', rodzaj: 'twierdzenie', tresc: 'a', data_oddania: '1 stycznia' },
    { id: 'y4', rodzaj: 'przeslanka', tresc: 'a', odpowiada: 'umowa' },
  ];
  for (const w of zle) assert.equal(waliduj(wezel(w)), false, w.id);
  assert.equal(waliduj({ ...pozew, osoby: [{ id: 'a' }] }), false);
  assert.equal(waliduj({ ...pozew, pismo: { ...pozew.pismo, data_wniesienia: '2026-13-01' } }), false);
});
