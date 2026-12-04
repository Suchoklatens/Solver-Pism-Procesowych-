// Biblioteka podstaw prawnych (katalog biblioteka/): przygotowanie, sprawdzenie formatu i przekład na fakty clingo.
// Format opisuje biblioteka/README.md.

const ID = /^[a-z][a-z0-9_-]*$/;
const q = (id) => `"${id}"`;
const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export const STRONY_CIEZARU = ['dochodzacy', 'zobowiazany'];
export const SKUTKI_ZARZUTU = ['oddalenie', 'czesciowe_oddalenie', 'zalezy_od_oceny'];
export const KONIEC_ROKU = ['tak', 'nie', 'sporne'];

/**
 * Przyjmuje bibliotekę jako tablicę podstaw, obiekt { podstawy: [...] } albo { podstawy: { id: podstawa } }
 * (tak zwracają ją wczytajZasoby w silnik/node.js i silnik/przegladarka.js). Zwraca null, gdy biblioteki nie ma.
 */
export function przygotujBiblioteke(biblioteka) {
  if (!biblioteka) return null;
  const surowe = Array.isArray(biblioteka) ? biblioteka
    : Array.isArray(biblioteka.podstawy) ? biblioteka.podstawy
      : Object.values(biblioteka.podstawy ?? {});
  return { podstawy: new Map(surowe.map((p) => [p.id, p])) };
}

/** Źródła podstawy jako pełne obiekty (klucze rozwiązane przez słownik `zrodla` pliku podstawy). */
export function zrodlaPodstawy(podstawa, klucze) {
  return lista(klucze).map((k) => podstawa.zrodla?.[k]).filter(Boolean);
}

export const przeslankaWzorca = (podstawa, id) => podstawa.przeslanki.find((p) => p.id === id);
export const zarzutWzorca = (podstawa, id) => podstawa.zarzuty.find((z) => z.id === id);

/** Sprawdzenie formatu pliku podstawy. Zwraca listę napisów; pusta lista: plik poprawny. */
export function walidujPodstawe(p) {
  const bledy = [];
  const b = (opis) => bledy.push(`${p?.id ?? '?'}: ${opis}`);
  if (!p || typeof p !== 'object') return ['podstawa nie jest obiektem'];
  if (!ID.test(p.id ?? '')) b('niedozwolony identyfikator');
  if (!p.nazwa) b('brak nazwy');
  if (!['niezweryfikowana', 'zweryfikowana'].includes(p.status)) b(`zły status: ${p.status}`);
  const zrodla = p.zrodla ?? {};
  for (const [k, z] of Object.entries(zrodla)) {
    for (const pole of ['akt', 'tekst_jednolity', 'adres', 'jednostka', 'sprawdzono', 'fragment']) if (!z[pole]) b(`źródło ${k} nie ma pola ${pole}`);
  }
  const maZrodla = (gdzie, klucze) => {
    if (!lista(klucze).length) b(`${gdzie}: brak źródeł`);
    for (const k of lista(klucze)) if (!zrodla[k]) b(`${gdzie}: nieznane źródło ${k}`);
  };
  const przeslanki = (gdzie, tab, czyWzorca) => {
    const ids = new Set();
    for (const x of tab ?? []) {
      if (!ID.test(x.id ?? '') || ids.has(x.id)) b(`${gdzie}: zły albo powtórzony identyfikator przesłanki ${x.id}`);
      ids.add(x.id);
      if (!x.tresc) b(`${gdzie}.${x.id}: brak treści`);
      if (!STRONY_CIEZARU.includes(x.ciezar_dowodu)) b(`${gdzie}.${x.id}: zły ciężar dowodu ${x.ciezar_dowodu}`);
      if (czyWzorca && typeof x.obowiazkowa !== 'boolean') b(`${gdzie}.${x.id}: brak pola obowiazkowa`);
      maZrodla(`${gdzie}.${x.id}`, x.zrodla);
    }
  };
  if (!Array.isArray(p.przeslanki) || !p.przeslanki.length) b('brak przesłanek');
  przeslanki('przeslanki', p.przeslanki, true);
  const zarzuty = new Set();
  for (const z of p.zarzuty ?? []) {
    if (!ID.test(z.id ?? '') || zarzuty.has(z.id)) b(`zły albo powtórzony identyfikator zarzutu ${z.id}`);
    zarzuty.add(z.id);
    if (!z.nazwa) b(`zarzut ${z.id}: brak nazwy`);
    if (!SKUTKI_ZARZUTU.includes(z.skutek)) b(`zarzut ${z.id}: zły skutek ${z.skutek}`);
    if (!STRONY_CIEZARU.includes(z.ciezar_dowodu)) b(`zarzut ${z.id}: zły ciężar dowodu ${z.ciezar_dowodu}`);
    maZrodla(`zarzut ${z.id}`, z.zrodla);
    przeslanki(`zarzut ${z.id}`, z.przeslanki, false);
    if (z.uprzedzenie) maZrodla(`zarzut ${z.id}.uprzedzenie`, z.uprzedzenie.zrodla);
    if (z.przedawnienie) {
      for (const w of z.przedawnienie.warianty ?? []) {
        if (!Number.isInteger(w.lata) || w.lata < 1) b(`wariant ${w.id}: zła liczba lat`);
        if (!['wymagalnosc', 'oddanie'].includes(w.poczatek)) b(`wariant ${w.id}: zły początek ${w.poczatek}`);
        if (!KONIEC_ROKU.includes(w.koniec_roku)) b(`wariant ${w.id}: złe koniec_roku ${w.koniec_roku}`);
        maZrodla(`wariant ${w.id}`, w.zrodla);
      }
      for (const o of z.przedawnienie.oceny ?? []) if (!(p.oceny ?? []).some((x) => x.id === o)) b(`zarzut ${z.id}: nieznana ocena ${o}`);
      for (const x of z.przedawnienie.poza_obliczeniem ?? []) maZrodla(`zarzut ${z.id}.poza_obliczeniem`, x.zrodla);
    }
  }
  for (const o of p.oceny ?? []) {
    if (!ID.test(o.id ?? '')) b(`ocena: zły identyfikator ${o.id}`);
    if (!o.tresc) b(`ocena ${o.id}: brak treści`);
    maZrodla(`ocena ${o.id}`, o.zrodla);
  }
  return bledy;
}

/** Fakty clingo dla reguł rozbioru, które wskazują wzorzec (wejście silnik/poziom2.lp). */
export function faktyBiblioteki(rozbior, bib) {
  const out = [];
  const f = (nazwa, ...arg) => out.push(`${nazwa}(${arg.join(',')}).`);
  const uzyte = new Map();
  for (const w of rozbior.wezly) {
    if (w.rodzaj !== 'regula' || w.wzorzec === undefined) continue;
    const p = bib.podstawy.get(w.wzorzec);
    if (!p) { f('wzorzec_nieznany', q(w.id), q(w.wzorzec)); continue; }
    f('wzorzec', q(w.id), q(p.id));
    uzyte.set(p.id, p);
  }
  for (const p of uzyte.values()) {
    if (p.status !== 'zweryfikowana') f('wzorzec_niezweryfikowany', q(p.id));
    for (const x of p.przeslanki) {
      f('wzorzec_przeslanka', q(p.id), q(x.id));
      if (x.obowiazkowa !== false) f('obowiazkowa', q(p.id), q(x.id));
      if (STRONY_CIEZARU.includes(x.ciezar_dowodu)) f('ciezar', q(p.id), q(x.id), x.ciezar_dowodu);
    }
    for (const z of p.zarzuty ?? []) f('zarzut_wzorca', q(p.id), q(z.id));
  }
  return out.join('\n') + '\n';
}
