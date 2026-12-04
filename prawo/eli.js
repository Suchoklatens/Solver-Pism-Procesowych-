// Klient API ELI Sejmu (https://api.sejm.gov.pl/eli): akt, jego najnowszy tekst jednolity i artykuł słowo w słowo.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// Różnice wobec oryginału: działa w przeglądarce i w Node (fetch), PDF czyta przez pdf.js
// (trzeba go podać w opcji `pdfjs`), pamięć podręczna jest tylko w pamięci procesu.
//
// Uwaga: zwraca NAJNOWSZY tekst jednolity, a nie brzmienie na dzień zdarzenia.
// Brzmienie na dzień jest do zrobienia (patrz ZRODLA.md, legal-cite-pl).

import { Problem, parseEli, parseArtykul, etykietaArtykulu, porownajEli } from './adresy.js';
import { artykulZHtml, naglowkiZHtml, pobliskie } from './html.js';
import { stronyPdf, artykulZPdf, naglowkiZPdf } from './pdf.js';

export const API = 'https://api.sejm.gov.pl/eli';
const TJ = 'Inf. o tekście jednolitym';

const spij = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `pdfjs` (opcjonalne): funkcja zwracająca Promise z { modul, opcje }, gdzie `modul` to załadowany pdfjs-dist,
 * a `opcje` trafiają do getDocument. Bez niej akty dostępne tylko w PDF zgłaszają Problem.
 */
export function utworzKlienta({ fetch: pobierz = globalThis.fetch, api = API, proby = 3, przerwaMs = 1500, pdfjs = null } = {}) {
  const strony = new Map();
  const teksty = new Map(); // tekst ogłoszonej pozycji się nie zmienia; metadane pobieramy zawsze na świeżo

  // API bywa chwilowo niedostępne (503) przy kilku zapytaniach z rzędu, więc ponawiamy z rosnącą przerwą.
  async function zadanie(url) {
    let ostatni = '';
    for (let proba = 0; proba < proby; proba += 1) {
      if (proba) await spij(przerwaMs * proba);
      let odp;
      try {
        odp = await pobierz(url);
      } catch (e) {
        ostatni = e.message;
        continue;
      }
      if (odp.ok) return odp;
      if (odp.status === 404) throw new Problem(`Nie ma tego u źródła: ${url}`);
      ostatni = `odpowiedź ${odp.status}`;
      if (odp.status < 500 && odp.status !== 429) break;
    }
    throw new Problem(`Nie udało się pobrać ${url}: ${ostatni}. Niczego nie zweryfikowano.`);
  }

  const meta = async (eli) => (await zadanie(`${api}/acts/${eli}`)).json();

  async function tekstHtml(eli) {
    if (!teksty.has(eli)) teksty.set(eli, await (await zadanie(`${api}/acts/${eli}/text.html`)).text());
    return teksty.get(eli);
  }

  async function stronyZPdf(eli) {
    if (!strony.has(eli)) {
      const { modul, opcje } = await pdfjs();
      const dane = new Uint8Array(await (await zadanie(`${api}/acts/${eli}/text.pdf`)).arrayBuffer());
      strony.set(eli, await stronyPdf(dane, modul, opcje));
    }
    return strony.get(eli);
  }

  /** Którą pozycję czytać: tekst jednolity podany wprost, najnowszy tekst jednolity aktu albo sam akt. */
  async function ustalTekst(eli) {
    const m = await meta(eli);
    if (jestTekstemJednolitym(m)) return { eli, meta: m, dlaczego: 'tekst jednolity, tak jak podano' };
    const tj = najnowszyTj(m);
    if (tj) return { eli: tj, meta: await meta(tj), dlaczego: `najnowszy tekst jednolity aktu ${eli}` };
    return { eli, meta: m, dlaczego: 'akt w brzmieniu ogłoszonym (nie ma tekstu jednolitego)' };
  }

  /** Jeden artykuł słowo w słowo, z najnowszego tekstu jednolitego. */
  async function artykul(akt, numer) {
    const [baza, indeks] = parseArtykul(numer);
    const podany = parseEli(akt);
    const { eli, meta: m, dlaczego } = await ustalTekst(podany);
    const format = m.textHTML ? 'html' : m.textPDF && pdfjs ? 'pdf' : null;
    if (!format) {
      throw new Problem(m.textPDF
        ? `${eli} jest w API tylko jako PDF, a klient nie dostał biblioteki pdf.js. Niczego nie zweryfikowano.`
        : `${eli} nie ma w API tekstu (textHTML=${m.textHTML}, textPDF=${m.textPDF}). Niczego nie zweryfikowano.`);
    }
    const wynik = {
      podany,
      przeczytany: eli,
      dlaczego,
      tytul: m.title,
      status: m.status,
      obowiazuje: m.inForce,
      artykul: etykietaArtykulu(baza, indeks),
      zrodlo: `${api}/acts/${eli}/text.${format}`,
      format,
      znaleziony: false,
    };
    const zrodlo = format === 'html' ? await tekstHtml(eli) : await stronyZPdf(eli);
    const jest = format === 'html' ? artykulZHtml(zrodlo, baza, indeks) : artykulZPdf(zrodlo, baza, indeks);
    if (!jest) {
      const naglowki = format === 'html' ? naglowkiZHtml(zrodlo) : naglowkiZPdf(zrodlo);
      const [teSame, zgubione] = pobliskie(naglowki, baza, indeks);
      return { ...wynik, pobliskie: teSame, mozeChodziloO: zgubione };
    }
    const uchylony = /^Art\.\s*\S+\s*\((uchylony|uchylona|pominięty|skreślony|utracił moc)\)\.?$/.test(jest.linie.join(' '));
    return {
      ...wynik,
      znaleziony: true,
      tekst: jest.linie,
      przypisy: jest.przypisy,
      uchylony,
      ...(format === 'html' ? { jednostka: jest.jednostka } : { strony: jest.strony }),
    };
  }

  /** Akty, których tytuł zawiera podane słowa (wyszukiwarka ELI). */
  async function szukajTytulu(tytul, limit = 30) {
    const odp = await zadanie(`${api}/acts/search?title=${encodeURIComponent(tytul)}&limit=${limit}`);
    return (await odp.json()).items ?? [];
  }

  /** Cały akt jako tekst odczytany z PDF, strona po stronie. Tak są dostępne ustawy zmieniające. */
  async function tekstAktuZPdf(eli) {
    if (!pdfjs) throw new Problem(`${eli}: do odczytu PDF potrzebna jest biblioteka pdf.js. Niczego nie zweryfikowano.`);
    return (await stronyZPdf(eli)).join('\n');
  }

  return { meta, tekstHtml, ustalTekst, artykul, szukajTytulu, tekstAktuZPdf };
}

export function jestTekstemJednolitym(m) {
  const t = (m.title ?? '').toLowerCase();
  return t.startsWith('obwieszczenie') && t.includes('jednolitego tekstu');
}

export function najnowszyTj(m) {
  const odwolania = m.references?.[TJ] ?? [];
  if (!odwolania.length) return null;
  return odwolania.map((r) => r.id).sort(porownajEli).at(-1);
}
