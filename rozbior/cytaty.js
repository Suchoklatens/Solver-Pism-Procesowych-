// Przypięcie węzłów rozbioru do tekstu: każdy `fragment.cytat` musi wystąpić w tekście dokumentu,
// z którego węzeł pochodzi. Pozycje `fragment.od` i `fragment.do` liczy kod, nie model.
//
// Normalizacja przed porównaniem (zmienia wygląd, nie słowa):
// - ciągi białych znaków (także twarda spacja i podział linii) liczą się jak jedna spacja,
// - cudzysłowy drukarskie („ ” » « ‘ ’ ‚) liczą się jak proste, półpauza i pauza jak dywiz,
// - miękki dywiz (U+00AD) jest pomijany.
// Wielkość liter, interpunkcja i odmiana muszą się zgadzać co do znaku.

import { dokumentWezla } from '../silnik/walidacja.js';

const ZAMIANY = new Map([
  ['„', '"'], ['”', '"'], ['“', '"'], ['»', '"'], ['«', '"'], ['″', '"'],
  ['‘', "'"], ['’', "'"], ['‚', "'"], ['′', "'"],
  ['–', '-'], ['—', '-'], ['‑', '-'], ['−', '-'],
]);

export const MIN_DLUGOSC_CYTATU = 8;

/** { tekst, pozycje }: tekst znormalizowany i dla każdego jego znaku pozycja w oryginale. */
export function normalizuj(oryginal) {
  let tekst = '';
  const pozycje = [];
  let bialy = false;
  for (let i = 0; i < oryginal.length; i += 1) {
    const z = oryginal[i];
    if (z === '­') continue;
    if (/\s/u.test(z)) { bialy = true; continue; }
    if (bialy && tekst.length) { tekst += ' '; pozycje.push(i - 1); }
    bialy = false;
    tekst += ZAMIANY.get(z) ?? z;
    pozycje.push(i);
  }
  return { tekst, pozycje };
}

export const normalizujNapis = (s) => normalizuj(String(s ?? '')).tekst;

/** Wszystkie wystąpienia cytatu w tekście: [{ od, do }] w pozycjach oryginału (do: pierwszy znak za cytatem). */
export function znajdzCytat(cytat, tekstLubNormalny) {
  const n = typeof tekstLubNormalny === 'string' ? normalizuj(tekstLubNormalny) : tekstLubNormalny;
  const szukany = normalizujNapis(cytat);
  if (!szukany) return [];
  const out = [];
  for (let k = n.tekst.indexOf(szukany); k >= 0; k = n.tekst.indexOf(szukany, k + 1)) {
    out.push({ od: n.pozycje[k], do: n.pozycje[k + szukany.length - 1] + 1 });
  }
  return out;
}

/**
 * Sprawdza cytaty wszystkich węzłów i wpisuje `fragment.od`/`fragment.do` (zmienia przekazany rozbiór).
 * `teksty`: Map albo obiekt { idDokumentu: tekst }; tekst pisma pod kluczem rozbior.pismo.id.
 * Węzeł dokumentu, którego tekstu nie podano (np. wyrok znany tylko z opisu w apelacji), musi cytować pismo;
 * dostaje wtedy sam cytat, bez pozycji, bo pozycje w piśmie byłyby mylone z pozycjami w tamtym dokumencie.
 * Zwraca { bledy: [{ kod, opis, wezel }], ostrzezenia: string[] }.
 */
export function przypnijCytaty(rozbior, teksty) {
  const mapa = teksty instanceof Map ? teksty : new Map(Object.entries(teksty ?? {}));
  const normalne = new Map();
  const norm = (id) => {
    if (!normalne.has(id)) normalne.set(id, normalizuj(mapa.get(id)));
    return normalne.get(id);
  };
  const bledy = [];
  const ostrzezenia = [];
  const idPisma = rozbior?.pismo?.id;
  if (!Array.isArray(rozbior?.wezly)) return { bledy, ostrzezenia };

  for (const w of rozbior.wezly) {
    if (!w || typeof w !== 'object') continue;
    const blad = (kod, opis) => bledy.push({ kod, opis, wezel: w.id });
    const cytat = w.fragment?.cytat;
    if (w.fragment && typeof w.fragment === 'object') { delete w.fragment.od; delete w.fragment.do; }
    if (typeof cytat !== 'string' || !cytat.trim()) {
      blad('brak_cytatu', 'Węzeł nie ma pola fragment.cytat z dosłownym fragmentem tekstu, z którego powstał.');
      continue;
    }
    const dlugosc = normalizujNapis(cytat).length;
    if (dlugosc < MIN_DLUGOSC_CYTATU) {
      blad('cytat_za_krotki', `Cytat „${cytat}” jest za krótki, żeby wskazać miejsce w tekście (najmniej ${MIN_DLUGOSC_CYTATU} znaków). Zacytuj całe zdanie albo jego część.`);
      continue;
    }
    const dokument = dokumentWezla(rozbior, w);
    const maTekst = typeof mapa.get(dokument) === 'string';
    const gdzie = maTekst ? dokument : idPisma;
    const trafienia = typeof mapa.get(gdzie) === 'string' ? znajdzCytat(cytat, norm(gdzie)) : [];
    if (!trafienia.length) {
      const zrodlo = gdzie === idPisma ? 'tekście pisma' : `tekście dokumentu „${gdzie}”`;
      const dopisek = /\.\.\.|…|\[\s*\.\.\.\s*\]/.test(cytat) ? ' Cytat zawiera wielokropek; cytuj ciągły fragment bez opuszczeń.' : '';
      blad('cytat_nieznaleziony', `Cytatu „${cytat}” nie ma w ${zrodlo}. Cytat musi być przepisany słowo w słowo z tego tekstu.${dopisek}`);
      continue;
    }
    if (!maTekst && dokument !== idPisma) {
      ostrzezenia.push(`Węzeł ${w.id} należy do dokumentu „${dokument}”, którego tekstu nie podano; jego cytat pochodzi z pisma i nie ma pozycji.`);
      continue;
    }
    w.fragment.od = trafienia[0].od;
    w.fragment.do = trafienia[0].do;
    if (trafienia.length > 1) ostrzezenia.push(`Cytat węzła ${w.id} występuje w tekście ${trafienia.length} razy; zaznaczono pierwsze wystąpienie.`);
  }
  return { bledy, ostrzezenia };
}
