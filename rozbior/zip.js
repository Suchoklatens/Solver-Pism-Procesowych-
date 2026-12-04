// Minimalny odczyt archiwum ZIP (wystarcza do DOCX), bez zależności: katalog centralny,
// pliki zapisane bez kompresji (metoda 0) albo deflate (metoda 8) rozpakowywane przez
// wbudowany DecompressionStream('deflate-raw'), który jest w przeglądarkach i w Node 22.
// Nie obsługuje: ZIP64, szyfrowania, archiwów wieloczęściowych, innych metod kompresji.

const SYG_KONIEC = 0x06054b50;
const SYG_KATALOG = 0x02014b50;
const SYG_LOKALNY = 0x04034b50;

export class BladZip extends Error {
  constructor(komunikat) { super(komunikat); this.name = 'BladZip'; }
}

/** Lista plików archiwum: [{ nazwa, metoda, rozmiar, rozmiarSpakowany, przesuniecie, flagi }]. */
export function katalogZip(bajty) {
  const dv = new DataView(bajty.buffer, bajty.byteOffset, bajty.byteLength);
  const n = bajty.byteLength;
  if (n < 22) throw new BladZip('Plik jest za krótki, żeby był archiwum ZIP.');
  let koniec = -1;
  for (let i = n - 22; i >= Math.max(0, n - 22 - 0xffff); i -= 1) {
    if (dv.getUint32(i, true) === SYG_KONIEC) { koniec = i; break; }
  }
  if (koniec < 0) throw new BladZip('To nie jest archiwum ZIP (brak katalogu centralnego). Plik DOCX może być uszkodzony.');
  const liczba = dv.getUint16(koniec + 10, true);
  const rozmiarKatalogu = dv.getUint32(koniec + 12, true);
  let p = dv.getUint32(koniec + 16, true);
  if (liczba === 0xffff || p === 0xffffffff || rozmiarKatalogu === 0xffffffff) throw new BladZip('Archiwum ZIP64 nie jest obsługiwane.');
  const dekoder = new TextDecoder('utf-8');
  const pliki = [];
  for (let k = 0; k < liczba; k += 1) {
    if (p + 46 > n || dv.getUint32(p, true) !== SYG_KATALOG) throw new BladZip('Uszkodzony katalog archiwum ZIP.');
    const flagi = dv.getUint16(p + 8, true);
    const metoda = dv.getUint16(p + 10, true);
    const rozmiarSpakowany = dv.getUint32(p + 20, true);
    const rozmiar = dv.getUint32(p + 24, true);
    const dlNazwy = dv.getUint16(p + 28, true);
    const dlDodatku = dv.getUint16(p + 30, true);
    const dlKomentarza = dv.getUint16(p + 32, true);
    const przesuniecie = dv.getUint32(p + 42, true);
    const nazwa = dekoder.decode(bajty.subarray(p + 46, p + 46 + dlNazwy));
    pliki.push({ nazwa, metoda, rozmiar, rozmiarSpakowany, przesuniecie, flagi });
    p += 46 + dlNazwy + dlDodatku + dlKomentarza;
  }
  return pliki;
}

async function inflate(dane) {
  if (typeof DecompressionStream !== 'function') throw new BladZip('To środowisko nie ma DecompressionStream; potrzebna nowsza przeglądarka albo Node 22.');
  const strumien = new Blob([dane]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(strumien).arrayBuffer());
}

/** Bajty jednego pliku z archiwum albo null, gdy go nie ma. */
export async function plikZZip(bajty, nazwa) {
  const wpis = katalogZip(bajty).find((p) => p.nazwa === nazwa);
  if (!wpis) return null;
  if (wpis.flagi & 1) throw new BladZip(`Plik ${nazwa} w archiwum jest zaszyfrowany.`);
  const dv = new DataView(bajty.buffer, bajty.byteOffset, bajty.byteLength);
  const l = wpis.przesuniecie;
  if (l + 30 > bajty.byteLength || dv.getUint32(l, true) !== SYG_LOKALNY) throw new BladZip(`Uszkodzony nagłówek pliku ${nazwa} w archiwum.`);
  const start = l + 30 + dv.getUint16(l + 26, true) + dv.getUint16(l + 28, true);
  const dane = bajty.subarray(start, start + wpis.rozmiarSpakowany);
  if (wpis.metoda === 0) return dane.slice();
  if (wpis.metoda === 8) {
    try {
      return await inflate(dane);
    } catch (e) {
      if (e instanceof BladZip) throw e;
      throw new BladZip(`Nie udało się rozpakować pliku ${nazwa} z archiwum (${e.message}).`);
    }
  }
  throw new BladZip(`Nieobsługiwana metoda kompresji ${wpis.metoda} dla pliku ${nazwa}.`);
}
