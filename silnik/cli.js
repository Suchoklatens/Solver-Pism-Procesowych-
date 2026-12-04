#!/usr/bin/env node
// Użycie: node silnik/cli.js przyklady/apelacja.json [--bez-biblioteki]
import { readFile } from 'node:fs/promises';
import { sprawdzPismo } from './node.js';

const argumenty = process.argv.slice(2);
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
