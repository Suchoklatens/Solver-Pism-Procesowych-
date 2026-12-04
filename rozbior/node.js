// Rozbiór w Node: pdf.js z node_modules, odczyt plików z dysku, klient modelu ze zmiennych środowiskowych.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tekstZPliku } from './wczytaj.js';
import { utworzKlientaModelu, DOSTAWCY } from './klient-modelu.js';

/** pdf.js dla Node w kształcie oczekiwanym przez tekstZPliku i prawo/eli.js. */
export const pdfjsNode = async () => ({
  modul: await import('pdfjs-dist/legacy/build/pdf.mjs'),
  opcje: { standardFontDataUrl: fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)), verbosity: 0 },
});

export async function tekstZDysku(sciezka) {
  const bajty = new Uint8Array(await readFile(sciezka));
  return tekstZPliku(basename(sciezka), bajty, { pdfjs: pdfjsNode });
}

/**
 * Klient modelu ze zmiennych środowiskowych: SOLVERITO_DOSTAWCA (ollama, groq, mistral-eu, wlasny; domyślnie groq),
 * SOLVERITO_ADRES i SOLVERITO_MODEL (nadpisują dostawcę), SOLVERITO_KLUCZ.
 */
export function klientZeSrodowiska(env = process.env, opcje = {}) {
  const id = env.SOLVERITO_DOSTAWCA || 'groq';
  const dostawca = DOSTAWCY.find((d) => d.id === id);
  if (!dostawca) throw new Error(`Nieznany dostawca „${id}” w SOLVERITO_DOSTAWCA; dostępni: ${DOSTAWCY.map((d) => d.id).join(', ')}.`);
  const adres = env.SOLVERITO_ADRES || dostawca.adres;
  if (!adres) throw new Error('Dla dostawcy „wlasny” podaj adres API w SOLVERITO_ADRES.');
  return utworzKlientaModelu({
    klucz: env.SOLVERITO_KLUCZ || '',
    adres,
    model: env.SOLVERITO_MODEL || (env.SOLVERITO_ADRES ? undefined : dostawca.model) || undefined,
    ...opcje,
  });
}
