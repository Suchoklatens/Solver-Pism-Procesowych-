// Polecenie dla modelu: opis węzłów zgodny ze schematem, wymagania z zadania, wzorcowy przykład, który sam przechodzi kontrole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { zbudujPolecenie, zbudujWiadomosc, zbudujProsbeOPoprawke, OPIS_WEZLOW, SCHEMATY, PRZYKLAD, MAX_BLEDOW_W_POPRAWCE } from '../rozbior/prompt.js';
import { sprawdzRozbior } from '../rozbior/rozbierz.js';
import { POLA_POJEDYNKU } from '../rozbior/ksztalt.js';
import { sprawdzPismo, wczytajZasoby } from '../silnik/node.js';

const SCHEMAT = JSON.parse(await readFile(new URL('../schemat/pismo.schema.json', import.meta.url), 'utf8'));

test('polecenie: opisuje każdy rodzaj węzła i każde jego pole ze schematu, z wartościami wyliczeń', () => {
  const polecenie = zbudujPolecenie();
  const rodzaje = SCHEMAT.properties.wezly.items.oneOf.map((r) => r.$ref.split('/').pop());
  assert.deepEqual(Object.keys(OPIS_WEZLOW).sort(), [...rodzaje].sort());
  for (const rodzaj of rodzaje) {
    const def = SCHEMAT.$defs[rodzaj];
    const pola = Object.keys(def.properties).filter((p) => p !== 'rodzaj');
    const ponad = POLA_POJEDYNKU.filter(([r, p]) => r === rodzaj && !pola.includes(p)).map(([, p]) => p);
    assert.deepEqual(Object.keys(OPIS_WEZLOW[rodzaj].pola).sort(), [...pola, ...ponad].sort(), rodzaj);
    assert.ok(polecenie.includes(`- ${rodzaj}: `), rodzaj);
    for (const [pole, s] of Object.entries(def.properties)) {
      if (pole === 'rodzaj') continue;
      assert.ok(polecenie.includes(`    - ${pole}: `), `${rodzaj}.${pole}`);
      for (const v of wyliczenie(s)) assert.ok(opisPola(polecenie, rodzaj, pole).includes(`"${v}"`), `${rodzaj}.${pole}=${v}`);
    }
  }
  // pola poza węzłami: korzeń, pismo, osoby, składniki żądania
  for (const pole of Object.keys(SCHEMAT.properties)) assert.ok(polecenie.includes(`"${pole}"`), `korzeń.${pole}`);
  for (const pole of Object.keys(SCHEMAT.properties.pismo.properties)) assert.ok(polecenie.includes(`"${pole}"`), `pismo.${pole}`);
  for (const pole of Object.keys(SCHEMAT.properties.osoby.items.properties)) assert.ok(polecenie.includes(`"${pole}"`), `osoby.${pole}`);
  const skladniki = opisPola(polecenie, 'zadanie', 'skladniki');
  for (const pole of Object.keys(SCHEMAT.$defs.zadanie.properties.skladniki.items.properties)) assert.ok(skladniki.includes(pole), `skladniki.${pole}`);
  for (const v of SCHEMAT.properties.dokumenty.items.properties.rola.enum) assert.ok(polecenie.includes(`"${v}"`), v);
  for (const v of SCHEMAT.properties.pismo.properties.procedura.enum) assert.ok(polecenie.includes(`"${v}"`), v);
});

/** Wartości wyliczenia pola: wprost, przez $ref albo jako elementy tablicy. */
function wyliczenie(s) {
  const d = s.$ref ? SCHEMAT.$defs[s.$ref.split('/').pop()] : s;
  if (d.enum) return d.enum;
  return d.items ? wyliczenie(d.items) : [];
}

/** Linia polecenia opisująca pole danego rodzaju węzła. */
function opisPola(polecenie, rodzaj, pole) {
  const od = polecenie.indexOf(`- ${rodzaj}: `);
  const sekcja = polecenie.slice(od, polecenie.indexOf('\n- ', od + 1) < 0 ? undefined : polecenie.indexOf('\n- ', od + 1));
  return sekcja.split('\n').find((l) => l.startsWith(`    - ${pole}: `)) ?? '';
}

test('polecenie: nowe pola tylko wprost z tekstu, bez zgadywania', () => {
  const p = zbudujPolecenie();
  const zasada = p.split('\n').find((l) => /^10\. /.test(l));
  for (const pole of ['data_wniesienia', 'odsetki_od', 'data_wymagalnosci', 'data_oddania', 'od_kogo', 'zobowiazany', 'wniosek', 'uzasadnia', 'podstawa_uchylenia']) {
    assert.ok(zasada.includes(pole), pole);
  }
  assert.match(zasada, /tylko wtedy, gdy wynikają wprost z tekstu/);
  assert.match(zasada, /Niczego nie zgaduj/);
  assert.match(p, /data sporządzenia w nagłówku nim nie jest/);
});

test('polecenie bez biblioteki zakazuje pól wzorca, a z biblioteką wymienia wzorce, przesłanki i zarzuty', async () => {
  const bez = zbudujPolecenie();
  assert.match(bez, /Nie podano biblioteki\. Pól wzorzec, odpowiada i uprzedza nie wypełniaj\./);
  assert.ok(!bez.includes('wynagrodzenie_roboty_budowlane'));

  const { biblioteka } = await wczytajZasoby();
  const z = zbudujPolecenie({ biblioteka });
  assert.ok(!z.includes('Nie podano biblioteki'));
  assert.match(z, /Używaj wyłącznie identyfikatorów z tej listy/);
  for (const podstawa of Object.values(biblioteka.podstawy)) {
    assert.ok(z.includes(`- wzorzec "${podstawa.id}": ${podstawa.nazwa}`), podstawa.id);
    for (const x of podstawa.przeslanki) assert.ok(z.includes(`    - "${x.id}": ${x.tresc}`), `${podstawa.id}.${x.id}`);
    for (const x of podstawa.zarzuty) assert.ok(z.includes(`    - "${x.id}": ${x.nazwa}`), `${podstawa.id}.${x.id}`);
  }
  // inne kształty biblioteki, które zna silnik: tablica podstaw i pusta biblioteka
  assert.ok(zbudujPolecenie({ biblioteka: Object.values(biblioteka.podstawy) }).includes('- wzorzec "zaplata_z_umowy"'));
  assert.match(zbudujPolecenie({ biblioteka: { podstawy: {} } }), /Nie podano biblioteki/);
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

test('wiadomość: typ wpisany własnymi słowami trafia do modelu jako opis do dopasowania', () => {
  const w = zbudujWiadomosc({ tekst: 'TREŚĆ', typ: 'wniosek o umorzenie postępowania egzekucyjnego' });
  assert.match(w, /własnymi słowami: „wniosek o umorzenie postępowania egzekucyjnego”/);
  assert.match(w, /procedurę i schematy/);
  assert.doesNotMatch(w, /\(typ: wniosek/);
});
