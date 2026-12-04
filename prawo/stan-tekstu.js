// Czy tekst jednolity nadal jest obowiązującym prawem w danym dniu.
//
// Port z Pythona: pawelkwaczynski/stillaw, src/stillaw/pl.py i eli.py (commit 1633823), licencja MIT,
// Copyright (c) 2026 Paweł Kwaczyński. Pełna treść licencji: third_party/stillaw/LICENSE.
//
// Różnice wobec oryginału: ustawy zmieniające są czytane z PDF przez pdf.js (oryginał: pdftotext -layout),
// wynik nie ma sumy kontrolnej sha256, nie ma trybu przeglądu wielu ustaw; nowelizacja ogłoszona tego samego dnia
// co tekst jednolity, na dalszej pozycji, nie jest pomijana (oryginał porównuje tylko daty).
//
// Dla każdej nowelizacji podawane są dwie daty: odczytana przez parser dla artykułu zmieniającego
// naszą ustawę oraz data z pola entryIntoForce w ELI dla aktu jako całości. Różnią się zasadnie,
// gdy artykuł zmieniający jest odroczony wyjątkiem. Różnica bez wyjątku oznacza błąd i jest zgłaszana.

import { nazwaUstawy, wejscieWZycie, klasyfikuj } from './wejscie-w-zycie.js';

const TJ = 'jednolitego tekstu';
const NOWELIZACJE_PO_TJ = 'Nowelizacje po tekście jednolitym';
const AKTY_ZMIENIAJACE = 'Akty zmieniające';
const TJ_DLA_AKTU = 'Tekst jednolity dla aktu';
const TEKSTY_JEDNOLITE = 'Inf. o tekście jednolitym';
const ELI_ID = /^DU\/\d{4}\/\d+$/;
const POWOLANIE = /(?:Dz\.?\s*U\.?|DU)\s*\/?\s*(?:z\s+)?(\d{4})\s*(?:r\.?)?\s*(?:poz\.?|\/|\.)\s*(\d+)/i;

/** Identyfikator ELI z powołania Dziennika Ustaw albo null, gdy tekst jest tytułem. */
export function parsujPowolanie(tekst) {
  const m = POWOLANIE.exec(tekst.trim());
  return m ? `DU/${Number(m[1])}/${Number(m[2])}` : null;
}

export const adres = (eli) => { const [w, rok, poz] = eli.split('/'); return `${{ DU: 'Dz.U.', MP: 'M.P.' }[w] ?? w} ${rok} poz. ${poz}`; };
const klucz = (eli) => { const [, rok, poz] = eli.split('/'); return Number(rok) * 1e6 + Number(poz); };
const dzis = () => new Date().toISOString().slice(0, 10);

/**
 * `klient` to obiekt z prawo/eli.js (meta, szukajTytulu, tekstAktuZPdf).
 * `tekstNowelizacji(eli)` można podmienić, np. w testach.
 */
export function utworzSprawdzanieStanu(klient, { tekstNowelizacji = (eli) => klient.tekstAktuZPdf(eli), przerwaMs = 200 } = {}) {
  const spij = (ms) => new Promise((r) => setTimeout(r, ms));

  /** Najnowszy tekst jednolity ustawy nazwanej słowami. */
  async function najnowszyTjWgTytulu(nazwa) {
    const trafienia = await klient.szukajTytulu(`${TJ} ustawy ${nazwa}`);
    const ogon = nazwa.toLowerCase().split(/\s+/).at(-1);
    const kandydaci = trafienia.filter((h) => (h.title ?? '').includes(TJ) && (h.title ?? '').toLowerCase().includes(ogon) && (h.ELI ?? '').startsWith('DU/'));
    if (!kandydaci.length) return null;
    return kandydaci.reduce((a, b) => ((b.promulgation ?? '') > (a.promulgation ?? '') ? b : a));
  }

  /** Rekord ELI, którego dotyczy pytanie, i kroki, które do niego doprowadziły. */
  async function ustal(odwolanie) {
    const kroki = [];
    let eli = parsujPowolanie(odwolanie);
    if (eli === null) {
      const trafienie = await najnowszyTjWgTytulu(odwolanie);
      if (!trafienie) throw new Error(`nie znaleziono tekstu jednolitego dla tytułu „${odwolanie}”`);
      eli = trafienie.ELI;
      kroki.push(`title lookup: ${eli}`);
    }
    let rekord = await klient.meta(eli);
    const nowsze = (rekord.references?.[TEKSTY_JEDNOLITE] ?? []).map((r) => r.id).filter((id) => ELI_ID.test(id ?? ''));
    if (nowsze.length) {
      const cel = nowsze.reduce((a, b) => (klucz(b) > klucz(a) ? b : a));
      kroki.push(`original act, redirected to newest consolidated text ${cel}`);
      rekord = await klient.meta(cel);
    }
    return [rekord, kroki];
  }

  /** Nowelizacje ogłoszone po tym tekście, każda z datami, które podaje samo ELI. */
  async function nowelizacjePo(rekord) {
    let odwolania = rekord.references ?? {};
    const od = (rekord.promulgation ?? '').slice(0, 10);
    let ids;
    if (NOWELIZACJE_PO_TJ in odwolania) ids = (odwolania[NOWELIZACJE_PO_TJ] ?? []).map((r) => r.id);
    else {
      const zrodlo = odwolania[TJ_DLA_AKTU];
      if (zrodlo) {
        const pierwotny = (Array.isArray(zrodlo) ? zrodlo[0] : zrodlo).id ?? '';
        odwolania = (await klient.meta(pierwotny)).references ?? {};
      }
      ids = (odwolania[AKTY_ZMIENIAJACE] ?? []).map((r) => r.id).filter((id) => ((id ?? '').split('/')[1] ?? '') >= od.slice(0, 4));
    }
    const out = [];
    for (const id of ids) {
      if (!ELI_ID.test(id ?? '')) continue;
      const szczegoly = await klient.meta(id);
      const ogloszono = (szczegoly.promulgation ?? '').slice(0, 10);
      // Zmiana wobec oryginału: nowelizacja ogłoszona tego samego dnia co tekst jednolity, ale na dalszej pozycji
      // dziennika (KPC: Dz.U. 2026 poz. 468 i poz. 473, obie z 7 kwietnia 2026 r.), jest po tekście, a nie przed nim.
      if (!ogloszono || ogloszono < od || (ogloszono === od && klucz(id) <= klucz(rekord.ELI ?? ''))) continue;
      out.push({
        eli: id,
        title: szczegoly.title ?? '',
        promulgated: ogloszono,
        eli_entry_into_force: szczegoly.entryIntoForce || null,
        eli_exceptions: (szczegoly.comments ?? '').split(/\s+/).filter(Boolean).join(' ').slice(0, 300),
      });
      if (przerwaMs) await spij(przerwaMs);
    }
    return out.sort((a, b) => a.promulgated.localeCompare(b.promulgated));
  }

  /** Jedna nowelizacja z datą dla naszej ustawy i datą z ELI obok, jako kontrolą. */
  async function datujNowelizacje(nowelizacja, ustawa) {
    let odczyt;
    try {
      odczyt = wejscieWZycie(await tekstNowelizacji(nowelizacja.eli), nowelizacja.eli, nowelizacja.promulgated, ustawa);
    } catch (e) {
      odczyt = { amending_article: null, in_force: null, basis: null, how: `error: ${String(e.message ?? e).slice(0, 120)}` };
    }
    const urzedowa = nowelizacja.eli_entry_into_force;
    const out = { ...nowelizacja, amending_article: odczyt.amending_article, in_force: odczyt.in_force, basis: odczyt.basis, how: odczyt.how };
    for (const k of ['partial_exception', 'partial_exception_date']) if (k in odczyt) out[k] = odczyt[k];
    if (urzedowa && !out.in_force) {
      // Wyrok TK nie ma przepisu do sparsowania, ale ELI podaje datę utraty mocy.
      out.in_force = urzedowa;
      out.how = `${out.how}; date taken from the ELI entryIntoForce field`;
    }
    if (urzedowa && out.in_force && urzedowa !== out.in_force && !('partial_exception' in out)) {
      out.disagreement = `parser: ${out.in_force}, ELI: ${urzedowa}${out.how.includes('exception') ? ' (ours is for the article amending this statute, ELI\'s for the act as a whole)' : ''}`;
    }
    return out;
  }

  /** Jedno odwołanie na wejściu, jeden stan na wyjściu, z każdym krokiem po drodze. */
  async function sprawdzStan(odwolanie, naDzien = dzis()) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(naDzien)) throw new Error(`data musi mieć postać RRRR-MM-DD, jest: ${naDzien}`);
    const [rekord, kroki] = await ustal(odwolanie);
    const eli = rekord.ELI;
    const ustawa = nazwaUstawy(rekord.title ?? '');
    const nowelizacje = [];
    for (const n of await nowelizacjePo(rekord)) nowelizacje.push(await datujNowelizacje(n, ustawa));
    const [status, od, nastepna] = klasyfikuj(nowelizacje.map((n) => n.in_force), naDzien);
    const wMocy = nowelizacje.filter((n) => n.in_force && n.in_force <= naDzien);
    const pierwsza = wMocy.length ? wMocy.reduce((a, b) => (b.in_force < a.in_force ? b : a)) : null;
    return {
      query: odwolanie,
      as_of: naDzien,
      eli,
      address: rekord.displayAddress ?? adres(eli),
      title: rekord.title ?? '',
      statute: ustawa,
      text_published: (rekord.promulgation ?? '').slice(0, 10) || null,
      consolidated_text: (rekord.title ?? '').includes(TJ),
      status,
      since: od,
      superseded_by: pierwsza ? { eli: pierwsza.eli, title: pierwsza.title } : null,
      next_change: nastepna,
      amendments: nowelizacje,
      undetermined: nowelizacje.filter((n) => !n.in_force).map((n) => n.eli),
      resolution: kroki,
    };
  }

  return { sprawdzStan, ustal, nowelizacjePo };
}
