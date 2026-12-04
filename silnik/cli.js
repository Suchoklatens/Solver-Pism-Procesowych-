#!/usr/bin/env node
// Użycie: node silnik/cli.js przyklady/apelacja.json
import { readFile } from 'node:fs/promises';
import { sprawdzPismo } from './node.js';

const plik = process.argv[2];
if (!plik) { console.error('Podaj plik z rozbiorem pisma, np. przyklady/apelacja.json'); process.exit(2); }

const rozbior = JSON.parse(await readFile(plik, 'utf8'));
const wynik = await sprawdzPismo(rozbior);

if (!wynik.poprawny) {
  console.log('Rozbiór jest niepoprawny:');
  for (const b of wynik.bledy) console.log(`  [${b.kod}] ${b.wezel ?? ''} ${b.opis}`);
  process.exit(2);
}

const tresc = new Map(rozbior.wezly.map((w) => [w.id, w.tresc]));
console.log(`${rozbior.pismo.tytul ?? rozbior.pismo.id}\n`);
console.log('Żądania:');
for (const [id, stan] of Object.entries(wynik.stany)) console.log(`  ${stan.padEnd(16)} ${tresc.get(id)}`);
console.log(`\nUsterki (${wynik.usterki.length}):`);
for (const u of wynik.usterki) console.log(`  ${u.waga.padEnd(12)} ${u.opis}`);
if (wynik.zalozenia.length) {
  console.log('\nZałożenia:');
  for (const z of wynik.zalozenia) console.log(`  ${z.opis}`);
}
process.exit(wynik.usterki.some((u) => u.waga === 'usterka') ? 1 : 0);
