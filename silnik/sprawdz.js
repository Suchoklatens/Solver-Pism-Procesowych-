// Sprawdzenie pisma, niezależne od platformy.
// `uruchom(program)` ma zwrócić Promise z tablicą atomów jedynego modelu.
import { waliduj } from './walidacja.js';
import { fakty } from './fakty.js';
import { sprawdzKwoty } from './kwoty.js';
import { zbudujWynik } from './wynik.js';

export async function sprawdz(rozbior, { reguly, uruchom }) {
  const bledy = waliduj(rozbior);
  if (bledy.length) return { poprawny: false, bledy, stany: {}, usterki: [], zalozenia: [], stanyWezlow: {} };

  const program = `${fakty(rozbior)}\n${reguly}`;
  const atomy = await uruchom(program);
  const wynik = zbudujWynik(rozbior, atomy);
  wynik.usterki.unshift(...sprawdzKwoty(rozbior));
  return { poprawny: true, bledy: [], ...wynik, atomy };
}

// Wspólna obsługa odpowiedzi clingo-wasm (Node i przeglądarka mają to samo API).
export function atomyZModelu(odpowiedz) {
  if (odpowiedz.Result === 'ERROR') throw new Error(`clingo: ${odpowiedz.Error}`);
  if (odpowiedz.Result === 'UNSATISFIABLE') throw new Error('clingo: program sprzeczny; rozbiór zawiera cykl, którego walidacja nie wykryła.');
  const modele = odpowiedz.Call?.[0]?.Witnesses ?? [];
  if (modele.length !== 1) throw new Error(`clingo: oczekiwano jednego modelu, jest ${modele.length}.`);
  return modele[0].Value;
}
