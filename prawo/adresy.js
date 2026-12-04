// Adresy aktów, numery artykułów i daty z obwieszczeń.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.

export class Problem extends Error {}

const MIESIACE = {
  stycznia: 1, lutego: 2, marca: 3, kwietnia: 4, maja: 5, czerwca: 6,
  lipca: 7, sierpnia: 8, września: 9, października: 10, listopada: 11, grudnia: 12,
};
const INDEKSY = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 'DU/2026/795', '2026/795', 'Dz. U. z 2026 r. poz. 795', 'Dz.U. 2026 poz. 795' -> 'DU/2026/795'. */
export function parseEli(tekst) {
  const s = tekst.trim();
  let m = /^(DU|MP)\s*\/\s*(\d{4})\s*\/\s*(\d+)$/i.exec(s);
  if (m) return `${m[1].toUpperCase()}/${m[2]}/${Number(m[3])}`;
  m = /^(\d{4})\s*\/\s*(\d+)$/.exec(s);
  if (m) return `DU/${m[1]}/${Number(m[2])}`;
  m = /\b(Dz\.?\s*U|M\.?\s*P)\.?\s*(?:z\s*)?(\d{4})\s*(?:r\.)?\s*,?\s*(?:Nr\s*\d+\s*,?\s*)?poz\.?\s*(\d+)/i.exec(s);
  if (m) return `${m[1].toUpperCase().startsWith('M') ? 'MP' : 'DU'}/${m[2]}/${Number(m[3])}`;
  throw new Problem(`To nie jest adres aktu: „${tekst}”. Podaj DU/<rok>/<pozycja>, np. DU/1964/93, albo „Dz. U. z 2026 r. poz. 795”.`);
}

export function kluczEli(eli) {
  const [wydawca, rok, poz] = eli.split('/');
  return [wydawca, Number(rok), Number(poz)];
}

export function porownajEli(a, b) {
  const [wa, ra, pa] = kluczEli(a);
  const [wb, rb, pb] = kluczEli(b);
  return wa.localeCompare(wb) || ra - rb || pa - pb;
}

export function dzu(eli) {
  const [wydawca, rok, poz] = eli.split('/');
  return `${wydawca === 'DU' ? 'Dz. U.' : 'M.P.'} z ${rok} r. poz. ${poz}`;
}

/** '449^1', '449¹', '449[1]', '449_1', 'art. 13b' -> ['449', '1'], ['13b', null]. */
export function parseArtykul(tekst) {
  let s = tekst.trim().replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (x) => `^${[...x].map((z) => INDEKSY.indexOf(z)).join('')}`);
  s = s.replace(/^art(ykuł|\.)?\s*/i, '').replace(/\.+$/, '');
  const m = /^(\d+[a-z]*)\s*(?:\^|\[|_|\()?\s*(\d+)?\s*[\])]?$/i.exec(s);
  if (!m || (!m[2] && !/^\d+[a-z]*$/i.test(s))) {
    throw new Problem(`To nie jest numer artykułu: „${tekst}”. Przykłady: 415, 13b, 449^1, 449¹.`);
  }
  return [m[1].toLowerCase(), m[2] ?? null];
}

export function etykietaArtykulu(baza, indeks) {
  return `Art. ${baza}${indeks ? `[${indeks}]` : ''}`;
}

/** 'na dzień 19 maja 2026 r.' -> '2026-05-19' (albo null). */
export function dataPolska(tekst) {
  const m = /(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(\d{4})/.exec(tekst);
  if (m && MIESIACE[m[2]]) {
    return `${m[3]}-${String(MIESIACE[m[2]]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return null;
}

/**
 * Obwieszczenie podaje granicę tekstu jednolitego na dwa sposoby: stan prawny „na dzień”
 * albo zmiany „ogłoszone przed dniem”. Zwraca [stanNaDzien, ogloszonePrzed].
 */
export function granicaObwieszczenia(obwieszczenie) {
  const stan = /stanu prawnego na dzień\s+(\d{1,2}\s+\S+\s+\d{4})/.exec(obwieszczenie);
  const przed = /ogłoszonych przed dniem\s+(\d{1,2}\s+\S+\s+\d{4})/.exec(obwieszczenie);
  return [stan ? dataPolska(stan[1]) : null, przed ? dataPolska(przed[1]) : null];
}
