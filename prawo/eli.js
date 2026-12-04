// Klient API ELI Sejmu (https://api.sejm.gov.pl/eli): akt, jego najnowszy tekst jednolity i artykuł słowo w słowo.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// Różnice wobec oryginału: działa w przeglądarce i w Node (fetch), PDF czyta przez pdf.js
// (trzeba go podać w opcji `pdfjs`), pamięć podręczna jest tylko w pamięci procesu.
//
// Uwaga: `artykul(akt, numer)` czyta NAJNOWSZY tekst jednolity. Brzmienie na dzień zdarzenia składa
// prawo/na-dzien.js z tego klienta: lista tekstów jednolitych z datami (`tekstyJednolite`, `opisTekstu`),
// granica stanu prawnego z obwieszczenia (`granicaTekstu`) i artykuł ze wskazanej pozycji (`artykul(..., { dokladnie: true })`).

import { Problem, parseEli, parseArtykul, etykietaArtykulu, porownajEli, granicaObwieszczenia } from './adresy.js';
import { artykulZHtml, naglowkiZHtml, pobliskie, obwieszczenieZHtml } from './html.js';
import { stronyPdf, artykulZPdf, naglowkiZPdf, obwieszczenieZPdf } from './pdf.js';

export const API = 'https://api.sejm.gov.pl/eli';
const TJ = 'Inf. o tekście jednolitym';
const NOWELIZACJE_PO_TJ = 'Nowelizacje po tekście jednolitym';
const TJ_DLA_AKTU = 'Tekst jednolity dla aktu';
const ELI_ID = /^(DU|MP)\/\d{4}\/\d+$/;

const spij = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `pdfjs` (opcjonalne): funkcja zwracająca Promise z { modul, opcje }, gdzie `modul` to załadowany pdfjs-dist,
 * a `opcje` trafiają do getDocument. Bez niej akty dostępne tylko w PDF zgłaszają Problem.
 * `odstepMs` (opcjonalne): najmniejszy odstęp między kolejnymi zapytaniami do API, żeby go nie przeciążać.
 */
export function utworzKlienta({ fetch: pobierz = globalThis.fetch, api = API, proby = 3, przerwaMs = 1500, pdfjs = null, odstepMs = 0 } = {}) {
  const strony = new Map();
  const teksty = new Map(); // tekst ogłoszonej pozycji się nie zmienia; metadane pobieramy zawsze na świeżo
  let kolejka = Promise.resolve();
  let ostatnieZapytanie = 0;

  /** Zapytania idą po kolei, z odstępem co najmniej `odstepMs`. */
  function wKolejce(url) {
    const teraz = kolejka.then(async () => {
      const czekaj = ostatnieZapytanie + odstepMs - Date.now();
      if (czekaj > 0) await spij(czekaj);
      try {
        return await pobierz(url);
      } finally {
        ostatnieZapytanie = Date.now();
      }
    });
    kolejka = teraz.catch(() => {});
    return teraz;
  }

  // API bywa chwilowo niedostępne (503) przy kilku zapytaniach z rzędu, więc ponawiamy z rosnącą przerwą.
  async function zadanie(url) {
    let ostatni = '';
    for (let proba = 0; proba < proby; proba += 1) {
      if (proba) await spij(przerwaMs * proba);
      let odp;
      try {
        odp = odstepMs ? await wKolejce(url) : await pobierz(url);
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

  /**
   * Jeden artykuł słowo w słowo, z najnowszego tekstu jednolitego.
   * Z `{ dokladnie: true }` czyta dokładnie podaną pozycję, także akt pierwotny bez przekierowania
   * do najnowszego tekstu jednolitego (tak czyta prawo/na-dzien.js).
   */
  async function artykul(akt, numer, { dokladnie = false } = {}) {
    const [baza, indeks] = parseArtykul(numer);
    const podany = parseEli(akt);
    const { eli, meta: m, dlaczego } = dokladnie
      ? { eli: podany, meta: await meta(podany), dlaczego: 'pozycja wskazana wprost' }
      : await ustalTekst(podany);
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

  /**
   * Wyszukiwarka ELI z dowolnymi parametrami. Według specyfikacji OpenAPI (api.sejm.gov.pl/eli/openapi/)
   * m.in.: title, type, date (data aktu, czyli „z dnia”), dateFrom/dateTo, pubDate (data ogłoszenia),
   * year, publisher, inForce, limit, offset.
   */
  async function szukaj(parametry = {}) {
    const zapytanie = Object.entries(parametry)
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    const odp = await zadanie(`${api}/acts/search?${zapytanie}`);
    return (await odp.json()).items ?? [];
  }

  /** Metadane aktu pierwotnego: dla tekstu jednolitego przechodzi do aktu, którego dotyczy. */
  async function aktPierwotny(akt) {
    const eli = parseEli(akt);
    const m = await meta(eli);
    if (!jestTekstemJednolitym(m)) return { eli, meta: m, przekierowanie: null };
    const zrodlo = m.references?.[TJ_DLA_AKTU];
    const pierwotny = (Array.isArray(zrodlo) ? zrodlo[0] : zrodlo)?.id;
    if (!pierwotny) throw new Problem(`${eli} jest tekstem jednolitym, ale API nie podaje aktu, którego dotyczy. Niczego nie zweryfikowano.`);
    return { eli: pierwotny, meta: await meta(pierwotny), przekierowanie: eli };
  }

  /** Jeden tekst jednolity z datami z metadanych ELI (jedno zapytanie). */
  async function opisTekstu(eli) {
    return opisTekstuZMeta(eli, await meta(eli));
  }

  /**
   * Wszystkie teksty jednolite aktu od najstarszego, każdy z datami (jedno zapytanie na tekst).
   * Zwraca { akt, tytul, wejscieWZycie, teksty }.
   */
  async function tekstyJednolite(akt) {
    const { eli, meta: m } = await aktPierwotny(akt);
    const teksty = [];
    for (const id of listaTekstowJednolitych(m)) teksty.push(await opisTekstu(id));
    return { akt: eli, tytul: m.title ?? '', wejscieWZycie: m.entryIntoForce || null, teksty };
  }

  /**
   * Granica stanu prawnego odczytana z obwieszczenia, które poprzedza tekst jednolity:
   * { stanNaDzien, ogloszonePrzed } (RRRR-MM-DD albo null). Pobiera tekst (HTML albo PDF), który klient potem pamięta.
   */
  async function granicaTekstu(eli) {
    const m = await meta(eli);
    let linie;
    if (m.textHTML) linie = obwieszczenieZHtml(await tekstHtml(eli));
    else if (m.textPDF && pdfjs) linie = obwieszczenieZPdf(await stronyZPdf(eli));
    else throw new Problem(`${eli}: brak tekstu, z którego można odczytać obwieszczenie. Niczego nie zweryfikowano.`);
    const [stanNaDzien, ogloszonePrzed] = granicaObwieszczenia(linie.join(' ').replace(/\s+/g, ' '));
    return { stanNaDzien, ogloszonePrzed };
  }

  /** Cały akt jako tekst odczytany z PDF, strona po stronie. Tak są dostępne ustawy zmieniające. */
  async function tekstAktuZPdf(eli) {
    if (!pdfjs) throw new Problem(`${eli}: do odczytu PDF potrzebna jest biblioteka pdf.js. Niczego nie zweryfikowano.`);
    return (await stronyZPdf(eli)).join('\n');
  }

  return {
    meta, tekstHtml, ustalTekst, artykul, szukajTytulu, szukaj, tekstAktuZPdf,
    aktPierwotny, opisTekstu, tekstyJednolite, granicaTekstu,
  };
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

/** Adresy wszystkich tekstów jednolitych aktu (z odwołania „Inf. o tekście jednolitym”), od najstarszego. */
export function listaTekstowJednolitych(m) {
  return [...new Set((m.references?.[TJ] ?? []).map((r) => r.id).filter((id) => ELI_ID.test(id ?? '')))].sort(porownajEli);
}

/**
 * Daty tekstu jednolitego z metadanych ELI:
 * obwieszczony – data obwieszczenia („z dnia”), ogloszony – data ogłoszenia w dzienniku,
 * stanNaDzien – pole legalStatusDate (stan prawny), nowelizacjePo – odwołanie „Nowelizacje po tekście jednolitym”,
 * czyli zmiany, których ten tekst nie obejmuje (z datą, którą podaje ELI).
 */
export function opisTekstuZMeta(eli, m) {
  return {
    eli,
    tytul: m.title ?? '',
    obwieszczony: (m.announcementDate ?? '').slice(0, 10) || null,
    ogloszony: (m.promulgation ?? '').slice(0, 10) || null,
    stanNaDzien: (m.legalStatusDate ?? '').slice(0, 10) || null,
    nowelizacjePo: (m.references?.[NOWELIZACJE_PO_TJ] ?? [])
      .filter((r) => ELI_ID.test(r.id ?? ''))
      .map((r) => ({ eli: r.id, data: (r.date ?? '').slice(0, 10) || null })),
    format: m.textHTML ? 'html' : m.textPDF ? 'pdf' : null,
  };
}
