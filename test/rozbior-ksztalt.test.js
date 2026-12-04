// Kontrola kształtu z rozbior/ksztalt.js ma się zgadzać z walidatorem JSON Schema (ajv) na schemacie z repozytorium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { sprawdzKsztalt, uporzadkuj, POLA_WEZLOW, POLA_WSPOLNE } from '../rozbior/ksztalt.js';

const json = async (s) => JSON.parse(await readFile(new URL(s, import.meta.url), 'utf8'));
const SCHEMAT = await json('../schemat/pismo.schema.json');
const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const ajvWaliduj = ajv.compile(SCHEMAT);

const PRZYKLADY = await Promise.all(['apelacja', 'pozew', 'odpowiedz-na-pozew'].map((n) => json(`../przyklady/${n}.json`)));

test('kształt: tabela pól odpowiada schematowi', () => {
  const rodzajeSchematu = SCHEMAT.properties.wezly.items.oneOf.map((r) => r.$ref.split('/').pop());
  assert.deepEqual(Object.keys(POLA_WEZLOW).sort(), [...rodzajeSchematu].sort());
  assert.deepEqual(Object.keys(POLA_WSPOLNE).sort(), Object.keys(SCHEMAT.$defs.wspolne.properties).concat('rodzaj').sort());
  for (const rodzaj of rodzajeSchematu) {
    const def = SCHEMAT.$defs[rodzaj];
    const pola = Object.keys(def.properties).filter((p) => p !== 'rodzaj');
    assert.deepEqual(Object.keys(POLA_WEZLOW[rodzaj].pola).sort(), pola.sort(), rodzaj);
    assert.deepEqual([...POLA_WEZLOW[rodzaj].wymagane].sort(), [...(def.required ?? [])].sort(), rodzaj);
  }
});

// Zmiany jednego przykładu: każda daje rozbiór, który ajv przyjmuje albo odrzuca; nasza kontrola ma orzec tak samo.
const PRZYPADKI = [
  ['bez zmian', (r) => r],
  ['fragment z cytatem i pozycjami', (r) => { r.wezly[0].fragment = { cytat: 'abc', od: 1, do: 4 }; return r; }],
  ['ujemna pozycja', (r) => { r.wezly[0].fragment = { od: -1 }; return r; }],
  ['nieznane pole we fragmencie', (r) => { r.wezly[0].fragment = { cytat: 'x', strona: 2 }; return r; }],
  ['nieznane pole w węźle', (r) => { r.wezly[1].pewnosc = 0.9; return r; }],
  ['pusta treść', (r) => { r.wezly[1].tresc = ''; return r; }],
  ['zły identyfikator', (r) => { r.wezly[1].id = 'W-1'; return r; }],
  ['przesłanki jako napis', (r) => { r.wezly[1].przeslanki = 'w-p1'; return r; }],
  ['zły status reguły', (r) => { r.wezly[1].status = 'pewna'; return r; }],
  ['reguła bez skutku', (r) => { delete r.wezly[1].skutek; return r; }],
  ['źródło reguły z datą', (r) => { r.wezly[1].zrodlo = { jednostka: 'art. 1', na_dzien: '2026-12-04' }; return r; }],
  ['źródło reguły ze złą datą', (r) => { r.wezly[1].zrodlo = { na_dzien: '4.12.2026' }; return r; }],
  ['atak bez typu', (r) => { delete r.wezly.find((w) => w.rodzaj === 'atak').typ; return r; }],
  ['wpływ na wynik jako napis', (r) => { r.wezly.find((w) => w.rodzaj === 'atak').wplyw_na_wynik = 'tak'; return r; }],
  ['nieznany rodzaj', (r) => { r.wezly[0].rodzaj = 'fakt'; return r; }],
  ['ocena bez dotyczy', (r) => { delete r.wezly.find((w) => w.rodzaj === 'ocena').dotyczy; return r; }],
  ['zła wersja', (r) => { r.wersja = '0.2'; return r; }],
  ['wersja jako liczba', (r) => { r.wersja = 0.1; return r; }],
  ['brak pisma', (r) => { delete r.pismo; return r; }],
  ['nieznane pole pisma', (r) => { r.pismo.autor = 'x'; return r; }],
  ['zła procedura', (r) => { r.pismo.procedura = 'gospodarcza'; return r; }],
  ['nieznany schemat', (r) => { r.pismo.schematy = ['kontrola', 'apelacyjny']; return r; }],
  ['zła rola dokumentu', (r) => { r.dokumenty[0].rola = 'sędzia'; return r; }],
  ['dokument bez roli', (r) => { delete r.dokumenty[0].rola; return r; }],
  ['nieznane pole na górze', (r) => { r.uwagi = 'x'; return r; }],
  ['węzeł nie jest obiektem', (r) => { r.wezly.push('x'); return r; }],
  ['żądanie z kwotą i składnikami', (r) => { Object.assign(r.wezly.find((w) => w.rodzaj === 'zadanie'), { kwota: '1 000 zł', skladniki: [{ opis: 'a', kwota: 1000 }] }); return r; }],
  ['składnik bez kwoty', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').skladniki = [{ opis: 'a' }]; return r; }],
  ['kwota jako obiekt', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').kwota = { zl: 1 }; return r; }],
  ['odesłanie ze złym typem', (r) => { r.wezly.push({ id: 'x1', rodzaj: 'odeslanie', cel: 'w-t1', typ: 'atak', tresc: 'x' }); return r; }],
  ['oparcie ze złym typem', (r) => { r.wezly.push({ id: 'x2', rodzaj: 'oparcie', typ: 'swiadek', tresc: 'x' }); return r; }],
];

test('kształt: orzeka tak samo jak ajv na schemacie', () => {
  for (const [opis, zmien] of PRZYPADKI) {
    const r = zmien(structuredClone(PRZYKLADY[0]));
    const ajvOk = ajvWaliduj(r);
    const nasze = sprawdzKsztalt(r);
    assert.equal(nasze.length === 0, ajvOk, `${opis}: ajv=${ajvOk}, nasze=${JSON.stringify(nasze)}`);
  }
  for (const p of PRZYKLADY) assert.deepEqual(sprawdzKsztalt(p), []);
});

test('kształt: błąd wskazuje węzeł i pole', () => {
  const r = structuredClone(PRZYKLADY[0]);
  r.wezly[1].pewnosc = 1;
  const [b] = sprawdzKsztalt(r);
  assert.equal(b.wezel, 'w-r1');
  assert.match(b.opis, /wezly\[1\] \(w-r1\)\.pewnosc: pole nieznane/);
  assert.deepEqual(sprawdzKsztalt(null).map((x) => x.kod), ['zly_ksztalt']);
});

test('porządki: wersja, pojedynczy identyfikator, typ i dokumenty z wejścia; treści nie zmieniają', () => {
  const r = { pismo: { id: 'pismo' }, wezly: [{ id: 'r', rodzaj: 'regula', tresc: 'x', przeslanki: 'p', skutek: 'z', fragment: { cytat: 'c', od: 'zero', do: -1 } }] };
  const ostrzezenia = uporzadkuj(r, { typ: 'pozew', dokumenty: [{ id: 'wyrok', rola: 'sad', tekst: 'pominięty' }] });
  assert.deepEqual(r, {
    wersja: '0.1',
    pismo: { id: 'pismo', typ: 'pozew' },
    dokumenty: [{ id: 'wyrok', rola: 'sad' }],
    wezly: [{ id: 'r', rodzaj: 'regula', tresc: 'x', przeslanki: ['p'], skutek: 'z', fragment: { cytat: 'c' } }],
  });
  assert.equal(ostrzezenia.length, 1);
});
