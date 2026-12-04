// Rozbiór w Node: pdf.js z node_modules, odczyt plików z dysku, klient modelu ze zmiennych środowiskowych.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tekstZPliku } from './wczytaj.js';
import { utworzKlientaModelu, ADRES_DOMYSLNY, MODEL_DOMYSLNY } from './klient-modelu.js';

/** pdf.js dla Node w kształcie oczekiwanym przez tekstZPliku i prawo/eli.js. */
export const pdfjsNode = async () => ({
  modul: await import('pdfjs-dist/legacy/build/pdf.mjs'),
  opcje: { standardFontDataUrl: fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)), verbosity: 0 },
});

export async function tekstZDysku(sciezka) {
  const bajty = new Uint8Array(await readFile(sciezka));
  return tekstZPliku(basename(sciezka), bajty, { pdfjs: pdfjsNode });
}

/** Klient modelu z SOLVERITO_KLUCZ, SOLVERITO_ADRES i SOLVERITO_MODEL. */
export function klientZeSrodowiska(env = process.env, opcje = {}) {
  return utworzKlientaModelu({
    klucz: env.SOLVERITO_KLUCZ ?? '',
    adres: env.SOLVERITO_ADRES || ADRES_DOMYSLNY,
    model: env.SOLVERITO_MODEL || MODEL_DOMYSLNY,
    ...opcje,
  });
}
