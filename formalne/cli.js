#!/usr/bin/env node
// Kontrole formalne z wiersza poleceń.
//
//   node formalne/cli.js parametry                                 zapisuje formalne/parametry.json z formalne/parametry.js
//   node formalne/cli.js sprawdz metryka.json [RRRR-MM-DD] [pismo.txt]   kontrole formalne dla metryki
//   node formalne/cli.js termin RRRR-MM-DD <ile> <dni|tygodnie|miesiace|lata>   koniec terminu
import { readFile, writeFile } from 'node:fs/promises';
import { PARAMETRY } from './parametry.js';
import { sprawdzFormalne } from './sprawdz.js';
import { koniecTerminu } from './terminy.js';

const [polecenie, ...arg] = process.argv.slice(2);

if (polecenie === 'parametry') {
  const plik = new URL('./parametry.json', import.meta.url);
  await writeFile(plik, `${JSON.stringify(PARAMETRY, null, 2)}\n`);
  console.log(`Zapisano ${plik.pathname} (${Object.keys(PARAMETRY.parametry).length} parametrów).`);
} else if (polecenie === 'sprawdz' && arg.length >= 1) {
  const metryka = JSON.parse(await readFile(arg[0], 'utf8'));
  const tekst = arg[2] ? await readFile(arg[2], 'utf8') : undefined;
  const { usterki, wyliczenia } = sprawdzFormalne({ metryka, tekst, naDzien: arg[1] });
  if (wyliczenia.oplata) console.log(`Opłata należna: ${wyliczenia.oplata.nalezna} (${wyliczenia.oplata.opis})`);
  if (wyliczenia.termin) console.log(`Termin: od ${wyliczenia.termin.od}, koniec ${wyliczenia.termin.koniec}${wyliczenia.termin.przesuniecie.length ? ` (nominalnie ${wyliczenia.termin.koniecNominalny})` : ''}`);
  console.log(`\nUsterki (${usterki.length}):`);
  for (const u of usterki) console.log(`  ${u.waga.padEnd(12)} ${u.opis}${u.zrodlo ? `  [${u.zrodlo.jednostka}, ${u.zrodlo.status}]` : ''}`);
  process.exitCode = usterki.some((u) => u.waga === 'usterka') ? 1 : 0;
} else if (polecenie === 'termin' && arg.length === 3) {
  const k = koniecTerminu({ od: arg[0], ile: Number(arg[1]), jednostka: arg[2] });
  console.log(`Koniec nominalny: ${k.koniecNominalny}`);
  for (const p of k.przesuniecie) console.log(`  ${p.data}: ${p.powod}`);
  console.log(`Koniec terminu:   ${k.koniec}`);
  for (const u of k.uwagi) console.log(`Uwaga: ${u}`);
} else {
  console.log('Użycie:\n  node formalne/cli.js parametry\n  node formalne/cli.js sprawdz metryka.json [RRRR-MM-DD] [pismo.txt]\n  node formalne/cli.js termin RRRR-MM-DD <ile> <dni|tygodnie|miesiace|lata>');
  process.exitCode = 2;
}
