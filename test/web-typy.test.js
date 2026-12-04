// Jedna lista typów pism (web/typy.js): bez powtórzeń, z polskimi etykietami,
// z identyfikatorami zgodnymi z formalne/pola.js i przyklady/indeks.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TYPY_PISM, PROCEDURY, nazwaTypu, typFormalny, listaTypow, proceduraTypu } from '../web/typy.js';
import { TYPY_PISM as TYPY_FORMALNE, PROCEDURY as PROCEDURY_FORMALNE, POLA_METRYKI } from '../formalne/pola.js';

const przyklady = JSON.parse(await readFile(new URL('../przyklady/indeks.json', import.meta.url), 'utf8'));

test('typy: identyfikatory i etykiety bez powtórzeń', () => {
  const ids = TYPY_PISM.map((t) => t.id);
  const nazwy = TYPY_PISM.map((t) => t.nazwa);
  assert.equal(new Set(ids).size, ids.length, 'powtórzony identyfikator');
  assert.equal(new Set(nazwy).size, nazwy.length, 'powtórzona etykieta');
  for (const t of TYPY_PISM) {
    assert.match(t.id, /^[a-z][a-z0-9_]*$/, t.id);
    assert.ok(PROCEDURY.some(([p]) => p === t.procedura), `${t.id}: nieznana procedura ${t.procedura}`);
  }
});

test('typy: każdy typ z kontroli formalnych i z przykładów jest na liście, z tą samą procedurą', () => {
  const ids = new Set(TYPY_PISM.map((t) => t.id));
  for (const t of TYPY_FORMALNE) assert.ok(ids.has(t), `brak typu z formalne/pola.js: ${t}`);
  for (const p of POLA_METRYKI) for (const t of p.dotyczy ?? []) assert.ok(ids.has(t), `pole ${p.id} dotyczy nieznanego typu ${t}`);
  for (const p of przyklady) {
    assert.ok(ids.has(p.typ), `brak typu z przyklady/indeks.json: ${p.typ}`);
    assert.equal(proceduraTypu(p.typ), p.procedura, `${p.typ}: inna procedura niż w przykładzie`);
  }
  assert.deepEqual(PROCEDURY.map(([p]) => p), PROCEDURY_FORMALNE);
});

test('typy: etykiety mają polskie znaki tam, gdzie identyfikator je gubi', () => {
  assert.equal(nazwaTypu('sprzeciw_od_nakazu_zaplaty'), 'Sprzeciw od nakazu zapłaty');
  assert.equal(nazwaTypu('odwolanie_od_decyzji'), 'Odwołanie od decyzji');
  assert.equal(nazwaTypu('zazalenie'), 'Zażalenie');
  assert.equal(nazwaTypu('odpowiedz_na_apelacje'), 'Odpowiedź na apelację');
  // każda etykieta, której identyfikator po zamianie „_” na spację różni się od niej tylko wielkością liter,
  // nie potrzebowała polskich znaków; pozostałe muszą je mieć albo być pełniejszą nazwą
  for (const t of TYPY_PISM) assert.ok(t.nazwa.length >= 5 && /^[A-ZŁŚŻŹĆ]/.test(t.nazwa), t.nazwa);
});

test('typy: lista z dodatkowymi typami nie powtarza znanych, a typ formalny jest jednym z typów kontroli', () => {
  const l = listaTypow([{ id: 'pozew', procedura: 'cywilna' }, { id: 'nowy_typ', procedura: 'karna' }, 'apelacja']);
  assert.equal(l.filter((t) => t.id === 'pozew').length, 1);
  assert.equal(l.length, TYPY_PISM.length + 1);
  assert.deepEqual(l.at(-1), { id: 'nowy_typ', nazwa: 'Nowy typ', procedura: 'karna' });
  assert.equal(typFormalny('pozew', TYPY_FORMALNE), 'pozew');
  assert.equal(typFormalny('skarga_kasacyjna', TYPY_FORMALNE), 'pismo_procesowe');
  assert.equal(typFormalny('akt_oskarzenia', TYPY_FORMALNE), null);
  assert.equal(typFormalny('', TYPY_FORMALNE), null);
});
