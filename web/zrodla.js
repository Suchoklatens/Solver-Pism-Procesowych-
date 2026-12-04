// Źródła przepisów przy usterkach, scenariuszach i w bibliotece: jednostka, akt, tekst jednolity, strona, cytat.
// Kształty: źródło biblioteki (biblioteka/README.md), źródło usterki formalnej (formalne/parametry.js, zrodloUsterki),
// napis albo tablica takich wartości.
import { el } from './dom.js';
import { AKTY } from '../prawo/akty.js';

const SKROTY = { 'DU/1964/93': 'KC', 'DU/1964/296': 'KPC' };

export function nazwaAktu(akt) {
  if (!akt) return '';
  if (SKROTY[akt]) return SKROTY[akt];
  const znany = AKTY.find((a) => a.eli === akt);
  return znany ? (znany.skroty?.[0] ?? znany.nazwa) : akt;
}

export const listaZrodel = (zrodlo) => (zrodlo === undefined || zrodlo === null || zrodlo === '' ? [] : Array.isArray(zrodlo) ? zrodlo : [zrodlo]);

/** Źródło jednym zdaniem (raport, etykiety): „art. 647 KC (Dz.U. 2026 poz. 795, s. 68)”. */
export function zrodloTekstem(z, { zCytatem = false } = {}) {
  if (typeof z === 'string') return z;
  if (!z || typeof z !== 'object') return String(z ?? '');
  const tj = z.tekst_jednolity ?? z.tekstJednolity;
  const dodatki = [tj, z.strona ? `s. ${z.strona}` : null, z.status && z.status !== 'sprawdzony' ? `status: ${z.status}` : null].filter(Boolean);
  let t = [z.jednostka, nazwaAktu(z.akt)].filter(Boolean).join(' ') || z.parametr || JSON.stringify(z);
  if (dodatki.length) t += ` (${dodatki.join(', ')})`;
  if (zCytatem && z.fragment) t += `: „${z.fragment}”`;
  return t;
}

const adresBezpieczny = (a) => typeof a === 'string' && /^https:\/\//.test(a);

/** Jedno źródło jako element: nagłówek, cytat przepisu, adres tekstu jednolitego. */
export function elementZrodla(z) {
  const k = el('div', 'zrodlo-przepisu');
  if (typeof z === 'string' || !z || typeof z !== 'object') {
    k.append(el('p', 'zrodlo-naglowek', zrodloTekstem(z)));
    return k;
  }
  k.append(el('p', 'zrodlo-naglowek', [z.jednostka, nazwaAktu(z.akt)].filter(Boolean).join(' ') || z.parametr || 'źródło'));
  if (z.fragment) k.append(el('blockquote', 'cytat tekst-prawniczy', z.fragment));
  const tj = z.tekst_jednolity ?? z.tekstJednolity;
  const meta = [tj, z.strona ? `strona ${z.strona}` : null, z.sprawdzono ? `sprawdzono ${z.sprawdzono}` : null, z.status ? `status: ${z.status}` : null].filter(Boolean);
  if (meta.length || adresBezpieczny(z.adres)) {
    const p = el('p', 'cichy maly', meta.join(', '));
    if (adresBezpieczny(z.adres)) {
      const a = el('a', null, 'tekst u źródła');
      a.href = z.adres;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      if (meta.length) p.append(' · ');
      p.append(a);
    }
    k.append(p);
  }
  if (z.zmiany) k.append(el('p', 'cichy maly', `Zmiany po tekście jednolitym: ${z.zmiany}`));
  return k;
}

/** Wszystkie źródła jako rozwijany blok; null, gdy źródeł nie ma. */
export function blokZrodel(zrodlo, { etykieta = 'Źródło przepisu', otwarty = false } = {}) {
  const lista = listaZrodel(zrodlo);
  if (!lista.length) return null;
  const d = el('details', 'zrodla');
  d.open = otwarty;
  d.append(el('summary', null, `${etykieta}: ${lista.map((z) => (typeof z === 'object' && z ? [z.jednostka, nazwaAktu(z.akt)].filter(Boolean).join(' ') || z.parametr : String(z))).join('; ')}`));
  for (const z of lista) d.append(elementZrodla(z));
  return d;
}
