#!/usr/bin/env node
// Wiersz poleceń modułu sprawy.
//   node sprawa/cli.js waliduj <plik>
//   node sprawa/cli.js mapa <plik> [--do p2] [--wszystkie]
//   node sprawa/cli.js kontekst <plik> <pismo>
// <plik>: plik sprawy (pole format: "solverito-sprawa") albo surowy zapis aplikacji w wersji 1–3.

import { readFile } from 'node:fs/promises';
import { FORMAT_PLIKU, kontekstDlaPisma, migruj, walidujSprawe, wczytajZPliku, zbudujMape } from './sprawa.js';

const POMOC = `Użycie:
  node sprawa/cli.js waliduj <plik>
  node sprawa/cli.js mapa <plik> [--do <pismo>] [--wszystkie]
  node sprawa/cli.js kontekst <plik> <pismo>

--do <pismo>   mapa obejmuje pisma do wskazanego włącznie
--wszystkie    także węzły i fakty niezatwierdzone`;

async function wczytaj(sciezka) {
  const tekst = await readFile(sciezka, 'utf8');
  let dane;
  try {
    dane = JSON.parse(tekst);
  } catch (e) {
    throw new Error(`Plik ${sciezka} nie jest poprawnym JSON-em: ${e.message}`);
  }
  return dane?.format === FORMAT_PLIKU ? wczytajZPliku(tekst) : migruj(dane);
}

function opcja(argumenty, nazwa) {
  const i = argumenty.indexOf(nazwa);
  if (i < 0) return undefined;
  const v = argumenty[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`Opcja ${nazwa} wymaga wartości.`);
  return v;
}

async function main(argumenty) {
  const [polecenie, plik, ...reszta] = argumenty;
  if (!polecenie || polecenie === '--pomoc' || polecenie === '-h' || !plik) {
    console.log(POMOC);
    return polecenie && !['--pomoc', '-h'].includes(polecenie) ? 2 : 0;
  }
  const sprawa = await wczytaj(plik);
  switch (polecenie) {
    case 'waliduj': {
      const bledy = walidujSprawe(sprawa);
      if (!bledy.length) {
        console.log(`Sprawa poprawna (pisma: ${sprawa.pisma.length}, dokumenty: ${sprawa.stanFaktyczny.dokumenty.length}, fakty: ${sprawa.stanFaktyczny.fakty.length}).`);
        return 0;
      }
      for (const b of bledy) {
        const gdzie = [b.pismo, b.wezel ?? b.fakt].filter(Boolean).join(' / ');
        console.log(`${b.kod}${gdzie ? ` [${gdzie}]` : ''}: ${b.opis}`);
      }
      console.log(`Błędów: ${bledy.length}.`);
      return 1;
    }
    case 'mapa': {
      const mapa = zbudujMape(sprawa, { doPisma: opcja(reszta, '--do'), tylkoZatwierdzone: !reszta.includes('--wszystkie') });
      console.log(JSON.stringify(mapa, null, 2));
      return 0;
    }
    case 'kontekst': {
      const pismo = reszta[0];
      if (!pismo) throw new Error('Podaj identyfikator pisma, np. p2.');
      console.log(JSON.stringify(kontekstDlaPisma(sprawa, pismo), null, 2));
      return 0;
    }
    default:
      console.error(`Nieznane polecenie: ${polecenie}\n\n${POMOC}`);
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (kod) => { process.exitCode = kod; },
  (e) => { console.error(`Błąd: ${e.message}`); process.exitCode = 2; },
);
