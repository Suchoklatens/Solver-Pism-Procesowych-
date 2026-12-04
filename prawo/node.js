// Narzędzia do przepisów złożone dla Node: klient API Sejmu z odczytem PDF, stan tekstu, brzmienie na dzień, kontrola powołań.
import { fileURLToPath } from 'node:url';
import { utworzKlienta } from './eli.js';
import { utworzSprawdzanieStanu } from './stan-tekstu.js';
import { utworzKontrolePowolan } from './kontrola-powolan.js';
import { utworzBrzmienieNaDzien } from './na-dzien.js';

export function utworzNarzedzia(opcje = {}) {
  const klient = utworzKlienta({
    pdfjs: async () => ({
      modul: await import('pdfjs-dist/legacy/build/pdf.mjs'),
      opcje: { standardFontDataUrl: fileURLToPath(new URL('../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)), verbosity: 0 },
    }),
    ...opcje,
  });
  const { sprawdzStan } = utworzSprawdzanieStanu(klient);
  const brzmienieNaDzien = utworzBrzmienieNaDzien({ klient, sprawdzStan });
  const kontrolujPowolania = utworzKontrolePowolan({ klient, sprawdzStan, brzmienieNaDzien });
  return { klient, sprawdzStan, brzmienieNaDzien, kontrolujPowolania };
}
