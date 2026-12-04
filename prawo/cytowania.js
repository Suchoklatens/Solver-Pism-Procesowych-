// Wyszukiwanie powołań przepisów w tekście pisma.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// Jedna zmiana wobec oryginału: adres Dziennika Ustaw jest rozpoznawany także bez „r.” po roku („Dz.U. 2024 poz. 1061”).
//
// Lista jest punktem wyjścia, nie gwarancją: nietypowe formy powołań mogą zostać pominięte.

const INDEKS = '(?:\\s*(?:\\^|\\[)\\s*\\d+\\s*\\]?|[¹²³⁴⁵⁶⁷⁸⁹⁰]+)?';

const ARTYKUL = new RegExp(
  `\\bart(?:ykuł[\\p{L}\\p{N}_]*|\\.)\\s*\\d+[a-z]*${INDEKS}`
  + `(?:\\s*(?:ust\\.|§|pkt|lit\\.|zd\\.|zdanie|tiret)\\s*\\d*[a-z]*${INDEKS})*`, 'giu');

const DZIENNIK = new RegExp(
  '\\b(?:Dz\\.\\s*U(?:rz)?|M\\.\\s*P)\\.\\s*(?:z\\s*)?(?:\\d{4}\\s*(?:r\\.)?\\s*)?(?:Nr\\s*\\d+\\s*,?\\s*)?poz\\.\\s*\\d+'
  + '(?:\\s*(?:,|i)\\s*\\d+)*(?:\\s*,?\\s*z\\s*późn\\.\\s*zm\\.)?', 'giu');

const PARAGRAF = /§\s*\d+[a-z]*(?:\s*(?:ust\.|pkt)\s*\d+[a-z]*)*/giu;

const AKT = new RegExp(
  '\\b(?:Kodeks[\\p{L}\\p{N}_]*\\s+[a-ząćęłńóśźż]+(?:\\s+[a-ząćęłńóśźż]+)?'
  + '|ustaw[aąyie]\\s+z\\s+dnia\\s+\\d{1,2}\\s+\\S+\\s+\\d{4}\\s*r\\.[^,;()\\n]{0,120}'
  + '|rozporządzeni[aeu]\\s+[^,;()\\n]{0,160}?z\\s+dnia\\s+\\d{1,2}\\s+\\S+\\s+\\d{4}\\s*r\\.)'
  + '|\\b(?:k\\.c|k\\.p\\.c|k\\.p|k\\.k|k\\.p\\.k|k\\.s\\.h|k\\.r\\.o|k\\.p\\.a|k\\.w|k\\.k\\.w|o\\.p|p\\.p\\.s\\.a|u\\.p\\.t\\.u)\\.', 'giu');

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
