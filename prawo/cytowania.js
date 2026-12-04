// Wyszukiwanie powołań przepisów w tekście pisma.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// Zmiany wobec oryginału: adres Dziennika Ustaw jest rozpoznawany także bez „r.” po roku („Dz.U. 2024 poz. 1061”);
// skróty aktów pochodzą z listy w prawo/akty.js i są sprawdzane od najdłuższego (inaczej „k.p.k.” dawało „k.p.”);
// rozpoznawane są też nazwy „Prawo …”, „Ordynacja podatkowa”, „Konstytucja” i „ustawa o …” bez daty.
//
// Lista jest punktem wyjścia, nie gwarancją: nietypowe formy powołań mogą zostać pominięte.

import { SKROTY } from './akty.js';

const INDEKS = '(?:\\s*(?:\\^|\\[)\\s*\\d+\\s*\\]?|[¹²³⁴⁵⁶⁷⁸⁹⁰]+)?';

const ARTYKUL = new RegExp(
  `\\bart(?:ykuł[\\p{L}\\p{N}_]*|\\.)\\s*\\d+[a-z]*${INDEKS}`
  + `(?:\\s*(?:ust\\.|§|pkt|lit\\.|zd\\.|zdanie|tiret)\\s*\\d*[a-z]*${INDEKS})*`, 'giu');

const DZIENNIK = new RegExp(
  '\\b(?:Dz\\.\\s*U(?:rz)?|M\\.\\s*P)\\.\\s*(?:z\\s*)?(?:\\d{4}\\s*(?:r\\.)?\\s*)?(?:Nr\\s*\\d+\\s*,?\\s*)?poz\\.\\s*\\d+'
  + '(?:\\s*(?:,|i)\\s*\\d+)*(?:\\s*,?\\s*z\\s*późn\\.\\s*zm\\.)?', 'giu');

const PARAGRAF = /§\s*\d+[a-z]*(?:\s*(?:ust\.|pkt)\s*\d+[a-z]*)*/giu;

const SLOWO = '[\\p{L}\\p{N}_]';
const AKT = new RegExp(
  `\\b(?:Kodeks${SLOWO}*\\s+postępowania\\s+w\\s+sprawach\\s+o\\s+wykroczenia`
  + `|Kodeks${SLOWO}*\\s+[a-ząćęłńóśźż]+(?:\\s+[a-ząćęłńóśźż]+)?`
  + `|Praw${SLOWO}{0,2}\\s+(?:o\\s+postępowaniu\\s+przed\\s+sądami\\s+administracyjnymi|o\\s+ruchu\\s+drogowym|zamówień\\s+publicznych`
  + `|upadłościow${SLOWO}*|restrukturyzacyjn${SLOWO}*|budowlan${SLOWO}*|prywatn${SLOWO}*\\s+międzynarodow${SLOWO}*)`
  + `|Ordynacj${SLOWO}*\\s+podatkow${SLOWO}*`
  + `|Konstytucj${SLOWO}*(?:\\s+RP\\b|\\s+Rzeczypospolitej\\s+Polskiej)?`
  + '|ustaw[aąyie]\\s+z\\s+dnia\\s+\\d{1,2}\\s+\\S+\\s+\\d{4}\\s*r\\.[^,;()\\n]{0,120}'
  + `|ustaw[aąyie]\\s+o\\s+${SLOWO}+(?:\\s+${SLOWO}+){0,9}`
  + '|rozporządzeni[aeu]\\s+[^,;()\\n]{0,160}?z\\s+dnia\\s+\\d{1,2}\\s+\\S+\\s+\\d{4}\\s*r\\.)'
  + `|\\b(?:${SKROTY.map((s) => s.slice(0, -1).replace(/\\./g, '\\\\.')).join('|')})\\.`, 'giu');

const WZORCE = [['artykul', ARTYKUL], ['dziennik', DZIENNIK], ['akt', AKT], ['paragraf', PARAGRAF]];

/**
 * Powołania w tekście, w kolejności wystąpienia.
 * Zwraca [{ linia, rodzaj, tekst, kontekst, od, do }]; `od` i `do` to pozycje w linii.
 */
export function cytowania(tekst) {
  const znalezione = [];
  tekst.split(/\r?\n/).forEach((linia, i) => {
    const zajete = [];
    for (const [rodzaj, wzorzec] of WZORCE) {
      for (const m of linia.matchAll(wzorzec)) {
        if (zajete.some(([a, b]) => a <= m.index && m.index < b)) continue;
        zajete.push([m.index, m.index + m[0].length]);
        znalezione.push({
          linia: i + 1,
          rodzaj,
          tekst: m[0].replace(/\s+/g, ' ').trim(),
          kontekst: linia.trim().slice(0, 200),
          od: m.index,
          do: m.index + m[0].length,
        });
      }
    }
  });
  znalezione.sort((a, b) => a.linia - b.linia || a.od - b.od);
  return znalezione;
}
