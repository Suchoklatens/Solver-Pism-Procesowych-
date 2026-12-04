// Wczytanie reguł clingo i biblioteki podstaw prawnych, niezależne od platformy.
// `czytaj(sciezka)` dostaje ścieżkę względem katalogu silnik/ i zwraca Promise z tekstem pliku.
import { PLIKI_REGUL } from './sprawdz.js';

export async function wczytajZasobyZ(czytaj) {
  const reguly = {};
  for (const plik of PLIKI_REGUL) reguly[plik] = await czytaj(plik);
  const indeks = JSON.parse(await czytaj('../biblioteka/indeks.json'));
  const podstawy = {};
  for (const wpis of indeks.podstawy) {
    const podstawa = JSON.parse(await czytaj(`../biblioteka/${wpis.plik}`));
    if (podstawa.id !== wpis.id) throw new Error(`biblioteka/${wpis.plik}: identyfikator ${podstawa.id} nie zgadza się z indeksem (${wpis.id}).`);
    podstawy[podstawa.id] = podstawa;
  }
  return { reguly, biblioteka: { indeks, podstawy } };
}
