#!/usr/bin/env node
// Użycie: node silnik/cli.js przyklady/apelacja.json [--bez-biblioteki]
//         node silnik/cli.js pojedynek <mapa.json> [--do p2] [--bez-biblioteki]
import { readFile } from 'node:fs/promises';
import { sprawdzPismo, sprawdzPojedynek } from './node.js';

const argumenty = process.argv.slice(2);

const ETYKIETY_STRON = { moja: 'MOJA STRONA', przeciwnik: 'PRZECIWNIK' };
const wiersz = (wcięcie, tekst) => console.log(`${' '.repeat(wcięcie)}${tekst}`);

async function pojedynek() {
  const plikMapy = argumenty[1];
  if (!plikMapy) { console.error('Podaj plik mapy sporu, np. test/fixtures/pojedynek/trzy-pisma.json'); process.exit(2); }
  const i = argumenty.indexOf('--do');
  const doPisma = i >= 0 ? argumenty[i + 1] : undefined;
  const mapa = JSON.parse(await readFile(plikMapy, 'utf8'));
  const r = await sprawdzPojedynek(mapa, { doPisma, ...(argumenty.includes('--bez-biblioteki') ? { biblioteka: null } : {}) });
  console.log(`Raport po piśmie ${r.pismo} (autor: ${r.autor}, kolejność ${r.kolejnosc})\n`);
  for (const s of ['moja', 'przeciwnik']) {
    const c = r.perspektywy[s];
    console.log(`=== ${ETYKIETY_STRON[s]} ===`);
    console.log('1. Odpowiedzi na twierdzenia:');
    if (!c.odpowiedzi.length) wiersz(2, '(brak twierdzeń, na które druga strona mogła już odpowiedzieć)');
    for (const o of c.odpowiedzi) wiersz(2, `${o.stan.padEnd(26)} „${o.tresc}” (${o.pismo})${o.przez.length ? `  przez: ${o.przez.join(', ')}` : ''}`);
    console.log('2. Zarzuty drugiej strony:');
    if (!c.zarzuty.length) wiersz(2, '(brak)');
    for (const z of c.zarzuty) { wiersz(2, `${z.stan.padEnd(16)} „${z.tresc}” (${z.pismo})`); wiersz(19, z.uzasadnienie); }
    console.log(`3. Wady ostatniego pisma (${c.wady.length}):`);
    for (const u of c.wady) { wiersz(2, `${u.waga.padEnd(12)} ${u.opis}`); wiersz(15, `Poprawka: ${u.poprawka}`); }
    console.log('4. Stan sporu:');
    for (const z of c.stanSporu) wiersz(2, `${z.stan.padEnd(16)} „${z.tresc}”  (${z.zmiana}${z.poprzedni ? `, było: ${z.poprzedni}` : ''})  ${z.dlaczego}`);
    console.log('5. Do odpowiedzi:');
    for (const d of c.doOdpowiedzi) { wiersz(2, `${d.waga.padEnd(12)} ${d.opis}`); wiersz(15, `Poprawka: ${d.poprawka}`); }
    console.log('');
  }
  console.log('Różnica względem poprzedniej rundy:');
  for (const z of r.roznica.zmienilo) wiersz(2, `zmiana  ${z.wezel}: ${z.bylo} → ${z.jest}`);
  for (const p of r.roznica.pojawilo.filter((x) => x.rodzaj !== 'wezel')) wiersz(2, `nowe    ${p.rodzaj === 'stan' ? `${p.wezel}: ${p.jest}` : `${p.kod} (${p.strona})`}`);
  for (const p of r.roznica.zniknelo) wiersz(2, `zniknęło ${p.rodzaj === 'stan' ? `${p.wezel}: ${p.bylo}` : `${p.kod} (${p.strona})`}`);
  if (r.zalozenia.length) { console.log('\nZałożenia:'); for (const z of r.zalozenia) wiersz(2, z.opis); }
  console.log('\nZastrzeżenia:');
  for (const z of r.zastrzezenia) wiersz(2, z);
  process.exit(0);
}

if (argumenty[0] === 'pojedynek') await pojedynek();
const plik = argumenty.find((a) => !a.startsWith('--'));
if (!plik) { console.error('Podaj plik z rozbiorem pisma, np. przyklady/apelacja.json'); process.exit(2); }

const rozbior = JSON.parse(await readFile(plik, 'utf8'));
const wynik = await sprawdzPismo(rozbior, argumenty.includes('--bez-biblioteki') ? { biblioteka: null } : {});

if (!wynik.poprawny) {
  console.log('Rozbiór jest niepoprawny:');
  for (const b of wynik.bledy) console.log(`  [${b.kod}] ${b.wezel ?? ''} ${b.opis}`);
  process.exit(2);
}

const ETYKIETY_SKUTKU = { upada: 'upada', upada_w_czesci: 'upada w części', zalezy_od_oceny: 'zależy od oceny', nie_upada: 'nie upada' };
const tresc = new Map(rozbior.wezly.map((w) => [w.id, w.tresc]));
console.log(`${rozbior.pismo.tytul ?? rozbior.pismo.id}  (poziomy: ${wynik.poziomy.join(', ')})\n`);
console.log('Żądania:');
for (const [id, stan] of Object.entries(wynik.stany)) console.log(`  ${stan.padEnd(16)} ${tresc.get(id)}`);
console.log(`\nUsterki (${wynik.usterki.length}):`);
for (const u of wynik.usterki) {
  console.log(`  ${u.waga.padEnd(12)} [poziom ${u.poziom ?? 1}] ${u.opis}`);
  if (u.poprawka) console.log(`  ${''.padEnd(12)} Poprawka: ${u.poprawka}`);
  if (u.oparte_na_niezweryfikowanej) console.log(`  ${''.padEnd(12)} (oparte na regule niezatwierdzonej przez prawnika)`);
}
if (wynik.zalozenia.length) {
  console.log('\nZałożenia:');
  for (const z of wynik.zalozenia) console.log(`  ${z.opis}`);
}
if (wynik.scenariusze.length) {
  console.log(`\nScenariusze przeciwnika (${wynik.scenariusze.length}):`);
  for (const s of wynik.scenariusze) {
    console.log(`  ${(ETYKIETY_SKUTKU[s.skutek] ?? s.skutek).padEnd(16)} ${s.nazwa}${s.uprzedzony ? ' (uprzedzony)' : ''}  →  ${tresc.get(s.zadanie)}`);
    console.log(`  ${''.padEnd(16)} ${s.opis}`);
  }
}
process.exit(wynik.usterki.some((u) => u.waga === 'usterka') ? 1 : 0);
