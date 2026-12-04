// Tekst pisma z pliku: .txt i .md (UTF-8 z BOM albo bez, UTF-16 z BOM, awaryjnie Windows-1250),
// .docx (własny odczyt ZIP i word/document.xml) oraz .pdf przez pdf.js podany w opcji.
//
// DOCX: czytamy treść główną: akapity (koniec akapitu → nowa linia), tabulatory, podziały linii, tabele
// (każda komórka to akapit). Pomijamy: przypisy i przypisy końcowe (word/footnotes.xml, endnotes.xml),
// nagłówki i stopki, komentarze, tekst usunięty w trybie śledzenia zmian (w:delText), kody pól
// i automatyczną numerację akapitów (numer „1)” z listy numerowanej Worda nie trafia do tekstu).
//
// PDF: tylko warstwa tekstu. Skan bez OCR daje czytelny błąd zamiast pustego tekstu.

import { plikZZip } from './zip.js';
import { stronyPdf } from '../prawo/pdf.js';

export class BladWczytania extends Error {
  constructor(komunikat) { super(komunikat); this.name = 'BladWczytania'; }
}

const rozszerzenie = (nazwa) => (/\.([^./\\]+)$/.exec(String(nazwa ?? ''))?.[1] ?? '').toLowerCase();

/** Dekodowanie tekstu: BOM UTF-8 / UTF-16, potem ścisłe UTF-8, a gdy się nie da, Windows-1250. */
export function dekodujTekst(bajty) {
  if (bajty[0] === 0xef && bajty[1] === 0xbb && bajty[2] === 0xbf) return new TextDecoder('utf-8').decode(bajty.subarray(3));
  if (bajty[0] === 0xff && bajty[1] === 0xfe) return new TextDecoder('utf-16le').decode(bajty.subarray(2));
  if (bajty[0] === 0xfe && bajty[1] === 0xff) return new TextDecoder('utf-16be').decode(bajty.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bajty);
  } catch {
    try { return new TextDecoder('windows-1250').decode(bajty); } catch {
      throw new BladWczytania('Plik tekstowy nie jest w UTF-8 ani w Windows-1250. Zapisz go jako UTF-8.');
    }
  }
}

const ENCJE = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const encje = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (calosc, k) => {
  if (k[0] === '#') {
    const kod = k[1] === 'x' || k[1] === 'X' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    return Number.isFinite(kod) ? String.fromCodePoint(kod) : calosc;
  }
  return ENCJE[k] ?? calosc;
});

// Elementy, których zawartości nie bierzemy: tekst usunięty, kody pól, wersja zapasowa pól tekstowych
// (mc:Fallback powtarza treść z mc:Choice), właściwości akapitu i przebiegu.
const POMIJANE = new Set(['w:delText', 'w:instrText', 'mc:Fallback', 'w:pPr', 'w:rPr', 'w:sectPr']);

/** Tekst z word/document.xml (napis XML). */
export function tekstZDocumentXml(xml) {
  const out = [];
  let pomijaj = 0;
  let wTekscie = false;
  const re = /<(\/?)([A-Za-z_][\w.:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g;
  for (const m of xml.matchAll(re)) {
    const [, zamkniecie, nazwa, , pusty, cdata, tekst] = m;
    if (tekst !== undefined || cdata !== undefined) {
      if (wTekscie && !pomijaj) out.push(cdata ?? encje(tekst));
      continue;
    }
    if (!nazwa) continue;
    if (zamkniecie) {
      if (POMIJANE.has(nazwa) && pomijaj) pomijaj -= 1;
      if (nazwa === 'w:t') wTekscie = false;
      if (nazwa === 'w:p' && !pomijaj) out.push('\n');
      continue;
    }
    if (pusty) {
      if (pomijaj) continue;
      if (nazwa === 'w:tab' || nazwa === 'w:ptab') out.push('\t');
      else if (nazwa === 'w:br' || nazwa === 'w:cr') out.push('\n');
      else if (nazwa === 'w:noBreakHyphen') out.push('-');
      else if (nazwa === 'w:p') out.push('\n');
      continue;
    }
    if (POMIJANE.has(nazwa)) pomijaj += 1;
    if (nazwa === 'w:t') wTekscie = true;
  }
  return out.join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function tekstZDocx(bajty) {
  let xml;
  try {
    xml = await plikZZip(bajty, 'word/document.xml');
  } catch (e) {
    throw new BladWczytania(`Nie udało się odczytać pliku DOCX: ${e.message}`);
  }
  if (!xml) throw new BladWczytania('W pliku DOCX nie ma word/document.xml. To nie jest dokument Worda albo plik jest uszkodzony.');
  return tekstZDocumentXml(new TextDecoder('utf-8').decode(xml));
}

async function tekstZPdf(bajty, pdfjs) {
  if (typeof pdfjs !== 'function') throw new BladWczytania('Do odczytu PDF potrzebny jest pdf.js (opcja pdfjs).');
  const { modul, opcje } = await pdfjs();
  let strony;
  try {
    strony = await stronyPdf(bajty.slice(), modul, opcje);
  } catch (e) {
    throw new BladWczytania(`Nie udało się odczytać PDF: ${e.message}`);
  }
  const tekst = strony.map((s) => s.trim()).join('\n\n').trim();
  const litery = (tekst.match(/\p{L}/gu) ?? []).length;
  if (litery < Math.max(20, strony.length * 10)) {
    throw new BladWczytania('PDF nie ma warstwy tekstu (wygląda na skan). Rozpoznaj tekst programem OCR albo wklej tekst pisma.');
  }
  return tekst;
}

/**
 * Tekst pisma z pliku.
 * @param {string} nazwa nazwa pliku (rozszerzenie decyduje o formacie)
 * @param {Uint8Array} bajty zawartość
 * @param {{ pdfjs?: () => Promise<{ modul: object, opcje?: object }> }} [o] pdf.js jak w prawo/eli.js
 */
export async function tekstZPliku(nazwa, bajty, { pdfjs } = {}) {
  if (!(bajty instanceof Uint8Array)) throw new BladWczytania('Zawartość pliku musi być tablicą bajtów (Uint8Array).');
  const r = rozszerzenie(nazwa);
  if (r === 'txt' || r === 'md') return dekodujTekst(bajty).replace(/\r\n?/g, '\n');
  if (r === 'docx') return tekstZDocx(bajty);
  if (r === 'pdf') return tekstZPdf(bajty, pdfjs);
  if (r === 'doc') throw new BladWczytania('Stary format Worda (.doc) nie jest obsługiwany. Zapisz pismo jako .docx albo .pdf.');
  if (r === 'odt' || r === 'rtf' || r === 'pages') throw new BladWczytania(`Format .${r} nie jest obsługiwany. Zapisz pismo jako .docx, .pdf albo .txt.`);
  throw new BladWczytania(`Nieznany format pliku „${nazwa}”. Obsługiwane: .txt, .md, .docx, .pdf.`);
}
