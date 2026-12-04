#!/usr/bin/env node
// Rozbiór pisma przez model językowy z wiersza poleceń.
//
//   node rozbior/cli.js rozbierz <plik> [--typ apelacja] [--dokument wyrok:sad:wyrok.txt]... [--nazwy "Jan Kowalski;Budex sp. z o.o."]
//                                [--bez-anonimizacji] [--bez-biblioteki] [--prob 3] [--wyjscie rozbior.json]
//   node rozbior/cli.js anonimizuj <plik> [--nazwy "..."] [--mapa mapa.json]
//   node rozbior/cli.js tekst <plik.docx|pdf|txt>
//
// Model: SOLVERITO_DOSTAWCA=ollama (lokalnie, bez klucza, pismo nie wychodzi z komputera) albo groq (domyślnie),
// SOLVERITO_KLUCZ (klucz API), SOLVERITO_ADRES i SOLVERITO_MODEL (nadpisują adres i model dostawcy).
// Model dostaje listę wzorców z biblioteka/ i może wskazać podstawę reguły (--bez-biblioteki wyłącza).
// Przed wysłaniem tekst jest anonimizowany (dane rozpoznawalne wzorcem i nazwy z --nazwy); po odpowiedzi dane wracają.
import { writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { tekstZDysku, klientZeSrodowiska } from './node.js';
import { rozbierzPismo } from './rozbierz.js';
import { anonimizuj, anonimizujWiele, przywroc, kandydaciNaNazwy, znajdzDane } from './anonimizacja.js';
import { przypnijCytaty } from './cytaty.js';
import { wczytajZasoby } from '../silnik/node.js';

const UZYCIE = `Użycie:
  node rozbior/cli.js rozbierz <plik> [--typ apelacja] [--dokument id:rola:plik]... [--nazwy "A;B"] [--bez-anonimizacji] [--bez-biblioteki] [--prob 3] [--wyjscie plik.json]
  node rozbior/cli.js anonimizuj <plik> [--nazwy "A;B"] [--mapa mapa.json]
  node rozbior/cli.js tekst <plik>
Role dokumentów: sad, przeciwnik, wlasne, zalacznik.
Model lokalny: SOLVERITO_DOSTAWCA=ollama (bez klucza). Groq: SOLVERITO_KLUCZ=...`;

function argumenty(lista) {
  const wynik = { pozycyjne: [], dokument: [] };
  for (let i = 0; i < lista.length; i += 1) {
    const a = lista[i];
    if (a === '--bez-anonimizacji') wynik.bezAnonimizacji = true;
    else if (a === '--bez-biblioteki') wynik.bezBiblioteki = true;
    else if (['--typ', '--dokument', '--nazwy', '--prob', '--wyjscie', '--mapa'].includes(a)) {
      const v = lista[i += 1];
      if (v === undefined) throw new Error(`Brak wartości po ${a}.`);
      if (a === '--dokument') wynik.dokument.push(v);
      else wynik[a.slice(2)] = v;
    } else if (a.startsWith('--')) throw new Error(`Nieznana opcja ${a}.`);
    else wynik.pozycyjne.push(a);
  }
  return wynik;
}

/** „id:rola:ścieżka”; ścieżka może zawierać dwukropek (np. C:\pisma\wyrok.pdf). */
async function dokumentZArgumentu(v) {
  const m = /^([^:]+):([^:]+):(.+)$/.exec(v);
  if (!m) throw new Error(`Zły zapis dokumentu „${v}”; oczekiwano id:rola:plik, np. wyrok:sad:wyrok.txt.`);
  return { id: m[1], rola: m[2], tytul: basename(m[3]), tekst: await tekstZDysku(m[3]) };
}

const nazwyZArgumentu = (v) => (v ? v.split(';').map((s) => s.trim()).filter(Boolean) : []);
const blad = (s) => process.stderr.write(`${s}\n`);

async function rozbierz(o) {
  const [plik] = o.pozycyjne;
  const tekst = await tekstZDysku(plik);
  const dokumenty = [];
  for (const d of o.dokument) dokumenty.push(await dokumentZArgumentu(d));
  const nazwy = nazwyZArgumentu(o.nazwy);

  let doWyslania = { tekst, dokumenty };
  let mapa = [];
  if (!o.bezAnonimizacji) {
    const wszystkie = [tekst, ...dokumenty.map((d) => d.tekst)];
    const zan = anonimizujWiele(wszystkie, { nazwy });
    mapa = zan.mapa;
    doWyslania = { tekst: zan.teksty[0], dokumenty: dokumenty.map((d, i) => ({ ...d, tekst: zan.teksty[i + 1] })) };
    blad(`Anonimizacja: zamaskowano ${mapa.length} wartości.`);
    if (!nazwy.length) {
      const kandydaci = [...new Set(wszystkie.flatMap(kandydaciNaNazwy))];
      if (kandydaci.length) blad(`Uwaga: nazwisk i firm nie zamaskowano. Kandydaci do --nazwy: ${kandydaci.join('; ')}`);
    }
  } else {
    blad('Uwaga: tekst idzie do modelu bez anonimizacji.');
  }

  const klientModelu = klientZeSrodowiska(process.env, { naCzekanie: (s) => blad(`Czekam ${s} s na limit dostawcy…`) });
  const wynik = await rozbierzPismo({
    ...doWyslania,
    typ: o.typ,
    klientModelu,
    maxProb: o.prob ? Number(o.prob) : 3,
    biblioteka: o.bezBiblioteki ? null : (await wczytajZasoby()).biblioteka,
    postep: (k) => blad(k),
  });

  let { rozbior } = wynik;
  const ostrzezenia = [...wynik.ostrzezenia];
  if (rozbior && mapa.length) {
    // Dane wracają na miejsce, a pozycje cytatów liczymy od nowa w oryginalnym tekście.
    rozbior = przywroc(rozbior, mapa);
    const teksty = new Map(dokumenty.map((d) => [d.id, d.tekst]));
    if (typeof rozbior.pismo?.id === 'string') teksty.set(rozbior.pismo.id, tekst);
    const po = przypnijCytaty(rozbior, teksty);
    for (const b of po.bledy) if (!wynik.bledy.some((x) => x.wezel === b.wezel && x.kod === b.kod)) ostrzezenia.push(`Po przywróceniu danych: węzeł ${b.wezel}: ${b.opis}`);
  }

  const json = `${JSON.stringify(rozbior, null, 2)}\n`;
  if (o.wyjscie) { await writeFile(o.wyjscie, json); blad(`Zapisano ${o.wyjscie}.`); } else process.stdout.write(json);
  blad(`\nPróby: ${wynik.proby}. Rozbiór ${wynik.poprawny ? 'poprawny' : 'NIEPOPRAWNY'}.`);
  for (const b of wynik.bledy) blad(`  błąd [${b.kod}]${b.wezel ? ` ${b.wezel}` : ''}: ${b.opis}`);
  for (const s of ostrzezenia) blad(`  ostrzeżenie: ${s}`);
  return wynik.poprawny ? 0 : 1;
}

async function anonimizujPlik(o) {
  const tekst = await tekstZDysku(o.pozycyjne[0]);
  const nazwy = nazwyZArgumentu(o.nazwy);
  const { tekst: wynik, mapa } = anonimizuj(tekst, { nazwy });
  process.stdout.write(`${wynik}\n`);
  const dane = znajdzDane(tekst);
  blad(`\nDane rozpoznane wzorcem: ${dane.length}${dane.length ? ` (${[...new Set(dane.map((d) => d.rodzaj))].join(', ')})` : ''}.`);
  blad(`Nazwy z listy: ${nazwy.length ? nazwy.join('; ') : 'brak'}.`);
  // pomijamy kandydatów, których lista już łapie (np. odmiana nazwiska z listy)
  const kandydaci = kandydaciNaNazwy(tekst).filter((k) => !anonimizuj(k, { nazwy }).mapa.some((m) => m.wartosc === k));
  if (kandydaci.length) blad(`Kandydaci na nazwy do potwierdzenia (--nazwy): ${kandydaci.join('; ')}`);
  if (o.mapa) { await writeFile(o.mapa, `${JSON.stringify(mapa, null, 2)}\n`); blad(`Mapa znaczników zapisana w ${o.mapa} (zawiera dane osobowe).`); }
  return 0;
}

try {
  const [polecenie, ...reszta] = process.argv.slice(2);
  const o = argumenty(reszta);
  if (o.pozycyjne.length !== 1 || !['rozbierz', 'anonimizuj', 'tekst'].includes(polecenie)) {
    console.log(UZYCIE);
    process.exitCode = 2;
  } else if (polecenie === 'tekst') {
    process.stdout.write(`${await tekstZDysku(o.pozycyjne[0])}\n`);
  } else if (polecenie === 'anonimizuj') {
    process.exitCode = await anonimizujPlik(o);
  } else {
    process.exitCode = await rozbierz(o);
  }
} catch (e) {
  blad(e.message);
  process.exitCode = 2;
}
