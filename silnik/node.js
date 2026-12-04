// Uruchamianie silnika w Node (testy, wiersz poleceń).
import { readFile } from 'node:fs/promises';
import clingo from 'clingo-wasm';
import { sprawdz, atomyZModelu } from './sprawdz.js';
import { wczytajZasobyZ } from './zasoby.js';
import { sprawdzMape } from './pojedynek.js';

/** Reguły i biblioteka z dysku, względem katalogu silnik/ (biblioteka leży w ../biblioteka/). */
export async function wczytajZasoby({ baza = new URL('./', import.meta.url) } = {}) {
  return wczytajZasobyZ((sciezka) => readFile(new URL(sciezka, baza), 'utf8'));
}

export const uruchom = async (program, liczbaModeli = 0) => atomyZModelu(await clingo.run(program, liczbaModeli));

let zasoby;

/**
 * Sprawdza rozbiór z biblioteką podstaw prawnych (poziomy 1–3).
 * `opcje.biblioteka`: inna biblioteka albo null, żeby sprawdzić sam poziom 1.
 */
export async function sprawdzPismo(rozbior, opcje = {}) {
  zasoby ??= wczytajZasoby();
  const { reguly, biblioteka } = await zasoby;
  return sprawdz(rozbior, { reguly, biblioteka: 'biblioteka' in opcje ? opcje.biblioteka : biblioteka, uruchom });
}

/** Raport rundy pojedynku dla mapy sporu (silnik/pojedynek.js), z reguły i biblioteką z dysku. */
export async function sprawdzPojedynek(mapa, opcje = {}) {
  zasoby ??= wczytajZasoby();
  const { reguly, biblioteka } = await zasoby;
  return sprawdzMape(mapa, { reguly, biblioteka: 'biblioteka' in opcje ? opcje.biblioteka : biblioteka, uruchom, doPisma: opcje.doPisma });
}
