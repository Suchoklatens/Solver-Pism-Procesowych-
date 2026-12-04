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
