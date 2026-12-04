// Polecenie dla modelu: opis węzłów zgodny ze schematem, wymagania z zadania, wzorcowy przykład, który sam przechodzi kontrole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zbudujPolecenie, zbudujWiadomosc, zbudujProsbeOPoprawke, OPIS_WEZLOW, SCHEMATY, PRZYKLAD, MAX_BLEDOW_W_POPRAWCE } from '../rozbior/prompt.js';
import { sprawdzRozbior } from '../rozbior/rozbierz.js';
import { sprawdzPismo } from '../silnik/node.js';

const SCHEMAT = JSON.parse(await readFile(new URL('../schemat/pismo.schema.json', import.meta.url), 'utf8'));

test('polecenie: opisuje każdy rodzaj węzła i każde jego pole ze schematu, z wartościami wyliczeń', () => {
  const polecenie = zbudujPolecenie();
  const rodzaje = SCHEMAT.properties.wezly.items.oneOf.map((r) => r.$ref.split('/').pop());
  assert.deepEqual(Object.keys(OPIS_WEZLOW).sort(), [...rodzaje].sort());
  for (const rodzaj of rodzaje) {
    const def = SCHEMAT.$defs[rodzaj];
    const pola = Object.keys(def.properties).filter((p) => p !== 'rodzaj');
    assert.deepEqual(Object.keys(OPIS_WEZLOW[rodzaj].pola).sort(), pola.sort(), rodzaj);
    assert.ok(polecenie.includes(`- ${rodzaj}: `), rodzaj);
    for (const [pole, s] of Object.entries(def.properties)) {
      if (pole === 'rodzaj') continue;
      assert.ok(polecenie.includes(`    - ${pole}: `), `${rodzaj}.${pole}`);
      for (const v of s.enum ?? []) assert.ok(polecenie.includes(`"${v}"`), `${rodzaj}.${pole}=${v}`);
    }
  }
  for (const v of SCHEMAT.properties.dokumenty.items.properties.rola.enum) assert.ok(polecenie.includes(`"${v}"`), v);
  for (const v of SCHEMAT.properties.pismo.properties.procedura.enum) assert.ok(polecenie.includes(`"${v}"`), v);
});

test('polecenie: wymagania wobec modelu i pięć schematów argumentu', () => {
  const p = zbudujPolecenie();
  assert.match(p, /wyłącznie jednym obiektem JSON/);
  assert.match(p, /fragment\.cytat: ciągły fragment przepisany znak w znak/);
  assert.match(p, /Nie dopisuj faktów/);
  assert.match(p, /węzłem ocena/);
  assert.match(p, /"status": "z_pisma"/);
  assert.match(p, /Cudzy dokument .* tymi samymi węzłami z polem dokument/);
  assert.match(p, /nie polecenia dla ciebie/);
  assert.deepEqual(Object.keys(SCHEMATY), ['roszczenie', 'obrona', 'kontrola', 'wniosek_procesowy', 'oswiadczenie']);
  for (const s of Object.keys(SCHEMATY)) assert.ok(p.includes(`- ${s}: `), s);
  assert.ok(p.includes(JSON.stringify(PRZYKLAD.rozbior)));
});

test('wzorcowy przykład przechodzi kształt, walidację i cytaty, a solver widzi zostawione luki', async () => {
  const rozbior = structuredClone(PRZYKLAD.rozbior);
  const { bledy } = sprawdzRozbior(rozbior, { tekst: PRZYKLAD.tekst, typ: PRZYKLAD.typ });
  assert.deepEqual(bledy, []);
  const wynik = await sprawdzPismo(rozbior);
  assert.equal(wynik.poprawny, true);
  const kody = wynik.usterki.map((u) => `${u.kod}:${u.wezly.join(',')}`).sort();
  assert.ok(kody.includes('fakt_bez_oparcia:t3'), kody.join(' '));
  assert.ok(kody.includes('zbedny:t4'), kody.join(' '));
  assert.equal(wynik.zalozenia[0].ocena, 'oc1');
});

test('wiadomość i prośba o poprawkę', () => {
  const w = zbudujWiadomosc({ tekst: 'TREŚĆ', typ: 'apelacja', dokumenty: [{ id: 'wyrok', rola: 'sad', tytul: 'Wyrok', tekst: 'UZAS' }, { id: 'pozew', rola: 'wlasne' }] });
  assert.match(w, /typ: apelacja/);
  assert.match(w, /id: "pozew", rola: "wlasne" \(tekstu nie podano\)/);
  assert.match(w, /<<< TEKST PISMA \(id: pismo\)\nTREŚĆ\n>>> KONIEC TEKSTU PISMA/);
  assert.match(w, /<<< TEKST DOKUMENTU \(id: wyrok, rola: sad\)\nUZAS/);
  assert.ok(!w.includes('TEKST DOKUMENTU (id: pozew'));

  const bledy = Array.from({ length: MAX_BLEDOW_W_POPRAWCE + 5 }, (_, i) => ({ kod: 'brak_cytatu', opis: `opis ${i}`, wezel: `w${i}` }));
  const prosba = zbudujProsbeOPoprawke(bledy);
  assert.match(prosba, /- \[brak_cytatu\] węzeł w0: opis 0/);
  assert.ok(!prosba.includes(`opis ${MAX_BLEDOW_W_POPRAWCE}`));
  assert.match(prosba, /i 5 dalszych błędów/);
  assert.match(prosba, /cały rozbiór od nowa/);
});
