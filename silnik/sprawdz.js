// Sprawdzenie pisma, niezależne od platformy.
//
//   sprawdz(rozbior, { reguly, biblioteka, uruchom })
//
// `reguly`: napis z programem poziomu 1 (jak dawniej) albo obiekt z plikami reguł
//   { 'poziom1.lp': ..., 'poziom2.lp': ..., 'poziom3.lp': ... } (klucze także bez „.lp”).
// `biblioteka`: opcjonalna biblioteka podstaw prawnych (silnik/biblioteka.js, przygotujBiblioteke).
//   Bez niej, albo bez plików poziomu 2 i 3, działa sam poziom 1, dokładnie jak dawniej.
// `uruchom(program, liczbaModeli?)`: Promise z atomami. Bez drugiego argumentu program ma jeden model.
//   Poziom 3 woła uruchom(program, 0) i potrzebuje wszystkich modeli: atomyZModelu zwraca je
//   w polu `modele` (patrz niżej), więc wystarczy `async (p) => atomyZModelu(await clingo.run(p, 0))`.
import { waliduj } from './walidacja.js';
import { fakty } from './fakty.js';
import { sprawdzKwoty } from './kwoty.js';
import { sprawdzOdsetki } from './daty.js';
import { zbudujWynik, posortujUsterki } from './wynik.js';
import { przygotujBiblioteke, faktyBiblioteki } from './biblioteka.js';
import { sprawdzOdpornosc } from './poziom3.js';

export const PLIKI_REGUL = ['poziom1.lp', 'poziom2.lp', 'poziom3.lp', 'pojedynek.lp'];

function plikiRegul(reguly) {
  if (typeof reguly === 'string') return { 'poziom1.lp': reguly };
  const pliki = {};
  for (const nazwa of PLIKI_REGUL) {
    const tresc = reguly?.[nazwa] ?? reguly?.[nazwa.replace('.lp', '')];
    if (typeof tresc === 'string') pliki[nazwa] = tresc;
  }
  if (!pliki['poziom1.lp']) throw new Error('Brak reguł poziomu 1 (poziom1.lp).');
  return pliki;
}

export async function sprawdz(rozbior, { reguly, biblioteka = null, uruchom }) {
  const bledy = waliduj(rozbior);
  if (bledy.length) {
    return { poprawny: false, bledy, stany: {}, usterki: [], zalozenia: [], stanyWezlow: {}, scenariusze: [], poziomy: [] };
  }

  const pliki = plikiRegul(reguly);
  const bib = przygotujBiblioteke(biblioteka);
  const zPoziomem2 = Boolean(bib && pliki['poziom2.lp']);
  const zPoziomem3 = Boolean(zPoziomem2 && pliki['poziom3.lp']);

  let program = `${fakty(rozbior)}\n${pliki['poziom1.lp']}`;
  if (zPoziomem2) program += `\n${faktyBiblioteki(rozbior, bib)}\n${pliki['poziom2.lp']}`;
  const atomy = await uruchom(program);
  if (Array.isArray(atomy?.modele) && atomy.modele.length !== 1) {
    throw new Error(`clingo: oczekiwano jednego modelu, jest ${atomy.modele.length}.`);
  }

  const wynik = zbudujWynik(rozbior, atomy, { biblioteka: zPoziomem2 ? bib : null });
  wynik.usterki.push(...sprawdzKwoty(rozbior), ...sprawdzOdsetki(rozbior));

  let scenariusze = [];
  if (zPoziomem3) {
    const tresc = new Map(rozbior.wezly.map((w) => [w.id, w.tresc]));
    const odpornosc = await sprawdzOdpornosc(rozbior, bib, {
      program: pliki['poziom3.lp'],
      uruchom,
      stanyWezlow: wynik.stanyWezlow,
      t: (id) => `„${tresc.get(id) ?? id}”`,
    });
    scenariusze = odpornosc.scenariusze;
    wynik.usterki.push(...odpornosc.usterki);
  }
  posortujUsterki(wynik.usterki);
  return {
    poprawny: true,
    bledy: [],
    ...wynik,
    scenariusze,
    poziomy: zPoziomem3 ? [1, 2, 3] : zPoziomem2 ? [1, 2] : [1],
    atomy,
  };
}

/** Wszystkie modele z odpowiedzi clingo-wasm jako tablice atomów. */
export function modeleZOdpowiedzi(odpowiedz) {
  if (odpowiedz.Result === 'ERROR') throw new Error(`clingo: ${odpowiedz.Error}`);
  if (odpowiedz.Result === 'UNSATISFIABLE') throw new Error('clingo: program sprzeczny; rozbiór zawiera cykl, którego walidacja nie wykryła.');
  return (odpowiedz.Call?.[0]?.Witnesses ?? []).map((m) => m.Value);
}

// Wspólna obsługa odpowiedzi clingo-wasm (Node i przeglądarka mają to samo API).
// Jeden model: tablica jego atomów (jak dawniej). Wiele modeli: tablica wszystkich atomów
// z polem `modele` (tablica tablic), z którego korzysta poziom 3. Poziom 1 i 2 mają jeden model;
// sprawdz() zgłasza błąd, gdyby było inaczej.
export function atomyZModelu(odpowiedz) {
  const modele = modeleZOdpowiedzi(odpowiedz);
  if (modele.length === 0) throw new Error('clingo: oczekiwano co najmniej jednego modelu, nie ma żadnego.');
  if (modele.length === 1) return modele[0];
  const wszystkie = modele.flat();
  wszystkie.modele = modele;
  return wszystkie;
}
