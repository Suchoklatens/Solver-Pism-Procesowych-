// Mapa sporu: jeden graf ze wszystkich rozbiorów sprawy (identyfikatory globalne), faktów i dokumentów.
// Kontrakt: docs/notatki/kontrakty-pojedynek.md, część „Mapa sporu”. Czyta ją silnik pojedynku (silnik/pojedynek.js).

import { POLA_ODWOLAN, idFaktu, idGlobalne, jestZewnetrzne, rozbierzId, wlasnyWezel } from './odwolania.js';

const jestObiektem = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function pozycjaPisma(sprawa, pismoId, pole) {
  const i = sprawa.pisma.findIndex((p) => p.id === pismoId);
  if (i < 0) throw new Error(`${pole}: nie ma w sprawie pisma ${pismoId}.`);
  return i;
}

/**
 * Węzeł pisma z odwołaniami przepisanymi na identyfikatory globalne. Odwołania zewnętrzne (z „__”) zostają,
 * chyba że wskazują pismo, które nie jest wcześniejsze (wtedy jak brak celu: null).
 * Pola z osobami (od_kogo, zobowiazany) i z biblioteką (odpowiada, uprzedza, wzorzec) nie są przepisywane.
 */
function przepiszWezel(w, pismo, pozycja, ja) {
  const { dokument: _dokument, ...reszta } = structuredClone(w);
  const nowy = { ...reszta, id: idGlobalne(pismo.id, w.id), pismo: pismo.id, strona: pismo.strona };
  const globalne = (id) => {
    if (typeof id !== 'string') return null;
    if (!jestZewnetrzne(id)) return idGlobalne(pismo.id, id);
    const cz = rozbierzId(id);
    if (!cz) return null;
    if (cz.pismo !== undefined && !(pozycja.get(cz.pismo) < ja)) return null;
    return id;
  };
  for (const { pole } of POLA_ODWOLAN[w.rodzaj] ?? []) {
    if (w[pole] === undefined) continue;
    nowy[pole] = Array.isArray(w[pole]) ? w[pole].map(globalne) : globalne(w[pole]);
  }
  return nowy;
}

/**
 * mapa = { wersja: 1, strony, pisma, wezly, fakty, dokumenty, osoby, pominiete }.
 * tylkoZatwierdzone (domyślnie true): węzeł bez zatwierdzenia i fakt bez zatwierdzenia nie trafiają do mapy.
 * doPisma: mapa obejmuje pisma do wskazanego włącznie (w kolejności dodania).
 * Odwołanie do węzła spoza mapy jest usuwane; gdy pole było wymagane (atak.cel, odeslanie.cel, regula.skutek,
 * ocena.dotyczy), węzeł też wypada (kaskadowo) i trafia do pominiete.
 */
export function zbudujMape(sprawa, { tylkoZatwierdzone = true, doPisma } = {}) {
  const wszystkie = Array.isArray(sprawa.pisma) ? sprawa.pisma : [];
  const koniec = doPisma === undefined || doPisma === null ? wszystkie.length - 1 : pozycjaPisma(sprawa, doPisma, 'doPisma');
  const pisma = wszystkie.slice(0, koniec + 1);
  const pozycja = new Map(pisma.map((p, i) => [p.id, i]));
  const sf = sprawa.stanFaktyczny ?? {};

  const pominiete = [];
  const fakty = (sf.fakty ?? [])
    .filter((f) => !tylkoZatwierdzone || f.zatwierdzony === true)
    .map((f) => ({ id: idFaktu(f.id), tresc: f.tresc, data: f.data ?? null, status: f.status, dokumenty: [...(f.dokumenty ?? [])] }));

  // kandydaci: węzły własne pism, zatwierdzone (albo wszystkie)
  let wezly = [];
  const osoby = new Map();
  pisma.forEach((p, ja) => {
    const r = p.rozbior;
    if (!jestObiektem(r) || !Array.isArray(r.wezly)) return;
    for (const o of Array.isArray(r.osoby) ? r.osoby : []) if (jestObiektem(o) && !osoby.has(o.id)) osoby.set(o.id, { ...o });
    const zatw = p.zatwierdzenia ?? {};
    for (const w of r.wezly) {
      if (!jestObiektem(w) || typeof w.id !== 'string') continue;
      const id = idGlobalne(p.id, w.id);
      if (!wlasnyWezel(r, w)) {
        pominiete.push({ id, powod: 'spoza_pisma', opis: `Węzeł należy do dokumentu ${w.dokument}, nie do pisma ${p.id}.` });
        continue;
      }
      if (tylkoZatwierdzone && zatw[w.id] !== true) {
        pominiete.push({ id, powod: 'niezatwierdzony', opis: 'Węzeł nie jest zatwierdzony.' });
        continue;
      }
      wezly.push(przepiszWezel(w, p, pozycja, ja));
    }
  });

  // usuwanie odwołań do węzłów spoza mapy, kaskadowo
  const wymagane = (w, pole) => (POLA_ODWOLAN[w.rodzaj] ?? []).some((o) => o.pole === pole && o.wymagane);
  for (let zmiana = true; zmiana;) {
    zmiana = false;
    const obecne = new Set([...wezly.map((w) => w.id), ...fakty.map((f) => f.id)]);
    const zostaja = [];
    for (const w of wezly) {
      let wypada = null;
      for (const { pole } of POLA_ODWOLAN[w.rodzaj] ?? []) {
        if (w[pole] === undefined) continue;
        const brak = (Array.isArray(w[pole]) ? w[pole] : [w[pole]]).filter((id) => !obecne.has(id)); // null = cel odrzucony
        if (!brak.length) continue;
        if (wymagane(w, pole)) { wypada = { pole, cel: brak[0] }; break; }
        if (Array.isArray(w[pole])) w[pole] = w[pole].filter((id) => obecne.has(id));
        else delete w[pole];
      }
      if (wypada) {
        zmiana = true;
        pominiete.push({
          id: w.id, powod: 'brak_wymaganego_odwolania', pole: wypada.pole, cel: wypada.cel,
          opis: `Pole ${wypada.pole} wskazuje węzeł spoza mapy${wypada.cel ? ` (${wypada.cel})` : ''}: niezatwierdzony, pominięty albo z pisma późniejszego.`,
        });
      } else zostaja.push(w);
    }
    wezly = zostaja;
  }

  const strony = sprawa.strony ?? {};
  return {
    wersja: 1,
    strony: { moja: strony.moja ?? { nazwa: '', rola: null }, przeciwnik: strony.przeciwnik ?? { nazwa: '', rola: null } },
    pisma: pisma.map((p, i) => ({ id: p.id, strona: p.strona, typ: p.typ ?? '', data: p.data || null, kolejnosc: i + 1 })),
    wezly,
    fakty,
    dokumenty: (sf.dokumenty ?? []).map((d) => ({ id: d.id, rola: d.rola, tytul: d.tytul ?? '', zlozyl: d.zlozyl ?? 'nieznany' })),
    osoby: [...osoby.values()],
    pominiete,
  };
}

/**
 * Co model dostaje przy rozbiorze pisma: zatwierdzone węzły pism wcześniejszych (po filtrze mapy, więc bez węzłów,
 * które straciły wymagane odwołanie) i zatwierdzone fakty, z identyfikatorami globalnymi.
 * pismoId null: kontekst po wszystkich pismach (dla pisma, którego jeszcze nie dodano).
 */
export function kontekstDlaPisma(sprawa, pismoId) {
  const wszystkie = Array.isArray(sprawa.pisma) ? sprawa.pisma : [];
  const ja = pismoId === null || pismoId === undefined ? wszystkie.length : pozycjaPisma(sprawa, pismoId, 'kontekstDlaPisma');
  const mapa = ja > 0 ? zbudujMape(sprawa, { doPisma: wszystkie[ja - 1].id }) : zbudujMape({ ...sprawa, pisma: [] });
  return {
    wezly: mapa.wezly.map((w) => ({ id: w.id, rodzaj: w.rodzaj, tresc: w.tresc, pismo: w.pismo, strona: w.strona })),
    fakty: mapa.fakty.map((f) => ({ id: f.id, tresc: f.tresc, data: f.data, status: f.status })),
  };
}
