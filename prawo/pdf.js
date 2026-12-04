// Odczyt artykułu z tekstu jednolitego opublikowanego tylko jako PDF.
// Tak publikowane są m.in. bieżące teksty jednolite KC i KPC.
//
// Funkcje od `podzielStrone` w dół to port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py
// (commit b420e6e), licencja MIT, Copyright (c) 2026 Applied AI sp. z o.o.
// Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// `stronyPdf` jest nowe: oryginał czyta PDF biblioteką pypdf, tu robi to pdf.js (Mozilla, Apache-2.0).
// Tekst z PDF jest odczytem maszynowym. Przed zacytowaniem trzeba go porównać ze stroną źródła.

import { etykietaArtykulu } from './adresy.js';

// ---------------------------------------------------------------- pdf.js -> tekst stron

/**
 * Tekst każdej strony w układzie zbliżonym do pypdf: linia po linii, z pustą linią
 * przed blokiem przypisów u dołu strony. `pdfjs` to załadowany moduł pdfjs-dist.
 */
export async function stronyPdf(dane, pdfjs, opcje = {}) {
  const dokument = await pdfjs.getDocument({ data: dane, useSystemFonts: true, isEvalSupported: false, ...opcje }).promise;
  const strony = [];
  for (let nr = 1; nr <= dokument.numPages; nr += 1) {
    const strona = await dokument.getPage(nr);
    const tresc = await strona.getTextContent();
    strony.push(ulozLinie(tresc.items));
  }
  await dokument.destroy?.();
  return strony;
}

export function ulozLinie(elementy) {
  const el = elementy
    .filter((e) => typeof e.str === 'string' && e.str.length)
    .map((e) => ({ str: e.str, x: e.transform[4], y: e.transform[5], w: e.width ?? 0, h: e.height || Math.abs(e.transform[3]) || 0 }));
  if (!el.length) return '';

  // rozmiar pisma treści: najczęstszy, ważony liczbą znaków
  const wagi = new Map();
  for (const e of el) if (e.str.trim()) wagi.set(Math.round(e.h * 2) / 2, (wagi.get(Math.round(e.h * 2) / 2) ?? 0) + e.str.length);
  const tresc = [...wagi.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;

  // linie: elementy o zbliżonej wysokości na stronie; indeks górny zostaje w swojej linii
  const linie = [];
  for (const e of [...el].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const linia = linie.find((l) => Math.abs(l.y - e.y) <= tresc * 0.45);
    if (linia) { linia.el.push(e); if (e.h >= linia.h) { linia.h = e.h; linia.y = e.y; } }
    else linie.push({ y: e.y, h: e.h, el: [e] });
  }
  linie.sort((a, b) => b.y - a.y);

  const out = [];
  let poprzedniaMala = false;
  for (const l of linie) {
    l.el.sort((a, b) => a.x - b.x);
    let tekst = '';
    let koniec = null;
    for (const e of l.el) {
      if (koniec !== null && e.x - koniec > tresc * 0.15 && !tekst.endsWith(' ') && !e.str.startsWith(' ')) tekst += ' ';
      tekst += e.str;
      koniec = e.x + e.w;
    }
    if (!tekst.trim()) continue;
    const mala = l.h < tresc * 0.92;
    if (mala && !poprzedniaMala && /^\s*\d+\)\s/.test(tekst)) out.push(' ');
    poprzedniaMala = mala;
    out.push(tekst);
  }
  return out.join('\n');
}

// ---------------------------------------------------------------- tekst stron -> artykuł (port)

const NAGLOWEK = /^\s*(Dziennik Ustaw|Monitor Polski)\s*[–-]\s*\d+\s*[–-]\s*Poz\.\s*\d+\s*$/;
const POCZATEK_PRZYPISU = /^\s*(\d+)\)\s/;
const NAGLOWEK_ART = /^Art\.\s*(\d+[a-z]*)\s*(?:\[(\d+)\])?\.(?:(\d+)\))?(?=\s|$|\()/;
const STRUKTURA = /^(KSIĘGA|CZĘŚĆ|TYTUŁ|DZIAŁ)(?![\p{L}\p{N}_])|^(Rozdział|Oddział)\s+[0-9IVXLCDM]+[a-z]?(?![\p{L}\p{N}_])/u;
const POCZATEK_JEDNOSTKI = /^(Art\.\s|§\s*\d|\d+[a-z]*(\[\d+\])?\.\s|\d+[a-z]*(\[\d+\])?\)\s|[a-z]{1,3}(\[\d+\])?\)\s|[–-]\s)/;
// Odnośnik przypisu stoi tuż po kropce, nawiasie albo literze, bez spacji: „§ 1.7)”, „(utracił moc)2)”, „cywilny1)”.
const ODNOSNIK = /(?<=[.)\]A-Za-ząćęłńóśźżĄĆĘŁŃÓŚŹŻ])(\d{1,3})\)/g;
const JEDNOSTKA = /^(?:Art\.\s*\d+[a-z]*\s*(?:\[\d+\])?\.\s*)?(§\s*\d+[a-z]*(?:\[\d+\])?|\d+[a-z]*(?:\[\d+\])?(?=[.)]))/;

/** Łączy dwie zawinięte linie; dywiz na końcu linii między małymi literami pochodzi od składu. */
export function polaczTekst(a, b) {
  const lewa = a.trimEnd();
  if (/[a-ząćęłńóśźż]-$/.test(lewa) && /^[a-ząćęłńóśźż]/.test(b)) return lewa.slice(0, -1) + b;
  return `${lewa} ${b}`;
}

/** Linie treści i przypisy jednej strony. Żywa pagina odpada; przypisy to blok po ostatniej pustej linii, zaczynający się od „n) ”. */
export function podzielStrone(tekst) {
  let linie = tekst.split(/\r?\n/);
  if (linie.length && NAGLOWEK.test(linie[0])) linie = linie.slice(1);
  linie = linie.filter((ln) => !NAGLOWEK.test(ln));
  while (linie.length && !linie[0].trim()) linie.shift();
  while (linie.length && !linie.at(-1).trim()) linie.pop();
  const przypisy = {};
  const puste = linie.map((ln, i) => (ln.trim() ? -1 : i)).filter((i) => i >= 0);
  if (puste.length && puste.at(-1) > 0) {
    const b = puste.at(-1);
    const ogon = linie.slice(b + 1);
    if (ogon.length && POCZATEK_PRZYPISU.test(ogon[0])) {
      linie = linie.slice(0, b);
      let numer = null;
      for (const ln of ogon) {
        const m = POCZATEK_PRZYPISU.exec(ln);
        if (m) { numer = m[1]; przypisy[numer] = ln.slice(m[0].length).trim(); }
        else if (numer) przypisy[numer] = polaczTekst(przypisy[numer], ln.trim());
      }
    }
  }
  return [linie.filter((ln) => ln.trim()).map((ln) => ln.trimEnd()), przypisy];
}

export function akapity(linie) {
  const out = [];
  for (const surowa of linie) {
    const ln = surowa.trim().replace(/[ \t]{2,}/g, ' ');
    if (out.length && !POCZATEK_JEDNOSTKI.test(ln)) out[out.length - 1] = polaczTekst(out.at(-1), ln);
    else out.push(ln);
  }
  return out;
}

/** { tresc: [[strona, linia]], przypisy, zalacznik }: zalacznik to indeks pierwszej linii załącznika (0, gdy go nie ma). */
export function dokumentPdf(strony) {
  const tresc = [];
  const przypisy = {};
  strony.forEach((strona, i) => {
    const [linie, p] = podzielStrone(strona);
    Object.assign(przypisy, p);
    for (const ln of linie) tresc.push([i + 1, ln]);
  });
  const k = tresc.findIndex(([, ln]) => ln.startsWith('Załącznik do obwieszczenia'));
  return { tresc, przypisy, zalacznik: k >= 0 ? k + 1 : 0 };
}

/** { linie, przypisy, strony } dla artykułu albo null. */
export function artykulZPdf(strony, baza, indeks) {
  const { tresc, przypisy, zalacznik } = dokumentPdf(strony);
  const naglowki = [];
  tresc.forEach(([, ln], k) => {
    const m = k >= zalacznik ? NAGLOWEK_ART.exec(ln) : null;
    if (m) naglowki.push([k, m]);
  });
  for (let i = 0; i < naglowki.length; i += 1) {
    const [k, m] = naglowki[i];
    if (m[1].toLowerCase() !== baza || (m[2] ?? null) !== indeks) continue;
    const koniec = i + 1 < naglowki.length ? naglowki[i + 1][0] : tresc.length;
    let kawalek = tresc.slice(k, koniec);
    for (let j = 1; j < kawalek.length; j += 1) {
      if (STRUKTURA.test(kawalek[j][1])) { kawalek = kawalek.slice(0, j); break; }
    }
    const znaki = [];
    const linie = [];
    for (const [, ln] of kawalek) {
      const jednostka = JEDNOSTKA.exec(ln);
      for (const mm of ln.matchAll(ODNOSNIK)) if (mm[1] in przypisy) znaki.push([jednostka ? jednostka[1] : '', mm[1]]);
      linie.push(ln.replace(ODNOSNIK, (calosc, n) => (n in przypisy ? '' : calosc)));
    }
    linie[0] = linie[0].replace(/^(Art\.\s*\d+[a-z]*)\s+\[/, '$1[');
    return {
      linie: akapity(linie),
      przypisy: znaki.map(([u, n]) => [`${u ? `${u}: ` : ''}${n})`, przypisy[n] ?? '(nie znaleziono treści przypisu)']),
      strony: [...new Set(kawalek.map(([s]) => s))].sort((a, b) => a - b),
    };
  }
  return null;
}

export function obwieszczenieZPdf(strony) {
  const { tresc, zalacznik } = dokumentPdf(strony);
  return zalacznik ? akapity(tresc.slice(0, Math.max(zalacznik - 1, 0)).map(([, ln]) => ln)) : [];
}

export function naglowkiZPdf(strony) {
  const { tresc, zalacznik } = dokumentPdf(strony);
  const out = [];
  tresc.forEach(([, ln], k) => {
    const m = k >= zalacznik ? NAGLOWEK_ART.exec(ln) : null;
    if (m) out.push([m[1].toLowerCase(), m[2] ?? null]);
  });
  return out;
}

export { etykietaArtykulu };
