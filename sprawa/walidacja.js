// Walidacja sprawy: kształt (wg schemat/sprawa.schema.json, bez biblioteki JSON Schema, żeby działała w przeglądarce),
// unikalność identyfikatorów, fakty, odwołania zewnętrzne rozbiorów i każdy rozbiór przez silnik (waliduj).

import { waliduj, poprawnaData } from '../silnik/walidacja.js';
import {
  RODZAJ_FAKTU, SEPARATOR, jestZewnetrzne, odwolaniaWezla, rozbierzId, wlasnyWezel,
} from './odwolania.js';
import {
  WERSJA, STRONY_PISMA, ROLE_STRON, SKLADAJACY, STATUSY_FAKTU, ZRODLA_FAKTU, ROLE_DOKUMENTOW, ZAREZERWOWANE, ID_SPRAWY,
} from './stale.js';

const jestObiektem = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const tablicaObiektow = (v) => Array.isArray(v) && v.every(jestObiektem);
const dataLubPusta = (v) => v === null || v === '' || (typeof v === 'string' && poprawnaData(v));

// ------------------------------------------------------------------ kształt

/** Błędy kształtu sprawy: [{ kod: 'zly_ksztalt', opis }]. Rozbiór sprawdza tu tylko to, że jest obiektem albo null. */
export function sprawdzKsztaltSprawy(s) {
  const bledy = [];
  const blad = (sciezka, oczekiwane, extra = {}) => bledy.push({ kod: 'zly_ksztalt', opis: `${sciezka}: ${oczekiwane}.`, ...extra });
  const pola = (obj, sciezka, dozwolone, wymagane = [], extra = {}) => {
    for (const p of wymagane) if (!(p in obj)) blad(`${sciezka}.${p}`, 'pole wymagane', extra);
    if (dozwolone) for (const k of Object.keys(obj)) if (!dozwolone.includes(k)) blad(`${sciezka}.${k}`, 'pole nieznane w schemacie', extra);
  };
  const napis = (v, sciezka, extra) => { if (typeof v !== 'string') blad(sciezka, 'napis', extra); };
  const jedenZ = (v, sciezka, lista, extra) => { if (!lista.includes(v)) blad(sciezka, `jedna z wartości: ${lista.join(', ')}`, extra); };
  const id = (v, sciezka, extra) => { if (typeof v !== 'string' || !ID_SPRAWY.test(v)) blad(sciezka, 'identyfikator (małe litery, cyfry, „-”, pojedyncze „_”, zaczyna się literą)', extra); };

  if (!jestObiektem(s)) return [{ kod: 'zly_ksztalt', opis: 'Sprawa musi być obiektem.' }];
  pola(s, 'sprawa', null, ['wersja', 'id', 'stanFaktyczny', 'pisma']);
  if ('wersja' in s && s.wersja !== WERSJA) blad('wersja', `musi mieć wartość ${WERSJA} (starszy zapis przenieś funkcją migruj)`);
  if ('id' in s) napis(s.id, 'id');
  for (const p of ['nazwa', 'utworzono', 'zmieniono']) if (p in s) napis(s[p], p);
  if ('biezace' in s && s.biezace !== null) napis(s.biezace, 'biezace');
  if ('anonimizacja' in s && !jestObiektem(s.anonimizacja)) blad('anonimizacja', 'obiekt');

  if ('strony' in s) {
    if (!jestObiektem(s.strony)) blad('strony', 'obiekt');
    else {
      pola(s.strony, 'strony', ['moja', 'przeciwnik']);
      for (const k of ['moja', 'przeciwnik']) {
        const st = s.strony[k];
        if (st === undefined) continue;
        if (!jestObiektem(st)) { blad(`strony.${k}`, 'obiekt'); continue; }
        pola(st, `strony.${k}`, ['nazwa', 'rola']);
        if ('nazwa' in st) napis(st.nazwa, `strony.${k}.nazwa`);
        if ('rola' in st && st.rola !== null) jedenZ(st.rola, `strony.${k}.rola`, ROLE_STRON);
      }
    }
  }

  const sf = s.stanFaktyczny;
  if ('stanFaktyczny' in s) {
    if (!jestObiektem(sf)) blad('stanFaktyczny', 'obiekt');
    else {
      pola(sf, 'stanFaktyczny', ['tekst', 'dokumenty', 'fakty'], ['dokumenty', 'fakty']);
      if ('tekst' in sf) napis(sf.tekst, 'stanFaktyczny.tekst');
      if ('dokumenty' in sf && !tablicaObiektow(sf.dokumenty)) blad('stanFaktyczny.dokumenty', 'tablica obiektów');
      else (sf.dokumenty ?? []).forEach((d, i) => {
        const sc = `stanFaktyczny.dokumenty[${i}]`;
        pola(d, sc, ['id', 'rola', 'tytul', 'tekst', 'data', 'zlozyl'], ['id']);
        id(d.id, `${sc}.id`);
        if ('rola' in d) jedenZ(d.rola, `${sc}.rola`, ROLE_DOKUMENTOW);
        if ('tytul' in d) napis(d.tytul, `${sc}.tytul`);
        if ('tekst' in d) napis(d.tekst, `${sc}.tekst`);
        if ('data' in d && !dataLubPusta(d.data)) blad(`${sc}.data`, 'dzień RRRR-MM-DD, pusty napis albo null');
        if ('zlozyl' in d) jedenZ(d.zlozyl, `${sc}.zlozyl`, SKLADAJACY);
      });
      if ('fakty' in sf && !tablicaObiektow(sf.fakty)) blad('stanFaktyczny.fakty', 'tablica obiektów');
      else (sf.fakty ?? []).forEach((f, i) => {
        const sc = `stanFaktyczny.fakty[${i}]`;
        const ex = typeof f.id === 'string' ? { fakt: f.id } : {};
        pola(f, sc, ['id', 'tresc', 'data', 'status', 'dokumenty', 'fragment', 'zrodlo', 'zatwierdzony'], ['id', 'tresc', 'status'], ex);
        id(f.id, `${sc}.id`, ex);
        if ('tresc' in f && (typeof f.tresc !== 'string' || !f.tresc)) blad(`${sc}.tresc`, 'niepusty napis', ex);
        if ('data' in f && f.data !== null && !(typeof f.data === 'string' && poprawnaData(f.data))) blad(`${sc}.data`, 'dzień RRRR-MM-DD albo null', ex);
        if ('status' in f) jedenZ(f.status, `${sc}.status`, STATUSY_FAKTU, ex);
        if ('dokumenty' in f) {
          if (!Array.isArray(f.dokumenty)) blad(`${sc}.dokumenty`, 'tablica identyfikatorów', ex);
          else f.dokumenty.forEach((x, j) => id(x, `${sc}.dokumenty[${j}]`, ex));
        }
        if ('fragment' in f && f.fragment !== null) {
          const fr = f.fragment;
          if (!jestObiektem(fr)) blad(`${sc}.fragment`, 'obiekt albo null', ex);
          else {
            pola(fr, `${sc}.fragment`, ['dokument', 'cytat', 'od', 'do'], ['dokument', 'cytat'], ex);
            if ('dokument' in fr) id(fr.dokument, `${sc}.fragment.dokument`, ex);
            if ('cytat' in fr) napis(fr.cytat, `${sc}.fragment.cytat`, ex);
            for (const p of ['od', 'do']) if (p in fr && !(Number.isInteger(fr[p]) && fr[p] >= 0)) blad(`${sc}.fragment.${p}`, 'nieujemna liczba całkowita', ex);
          }
        }
        if ('zrodlo' in f) jedenZ(f.zrodlo, `${sc}.zrodlo`, ZRODLA_FAKTU, ex);
        if ('zatwierdzony' in f && typeof f.zatwierdzony !== 'boolean') blad(`${sc}.zatwierdzony`, 'true albo false', ex);
      });
    }
  }

  if ('pisma' in s) {
    if (!tablicaObiektow(s.pisma)) blad('pisma', 'tablica obiektów');
    else s.pisma.forEach((p, i) => {
      const sc = `pisma[${i}]`;
      const ex = typeof p.id === 'string' ? { pismo: p.id } : {};
      pola(p, sc, null, ['id', 'strona'], ex); // pola robocze aplikacji są dozwolone
      id(p.id, `${sc}.id`, ex);
      if ('strona' in p) jedenZ(p.strona, `${sc}.strona`, STRONY_PISMA, ex);
      for (const k of ['typ', 'tekst']) if (k in p) napis(p[k], `${sc}.${k}`, ex);
      if ('data' in p && !dataLubPusta(p.data)) blad(`${sc}.data`, 'dzień RRRR-MM-DD, pusty napis albo null', ex);
      if ('rozbior' in p && p.rozbior !== null && !jestObiektem(p.rozbior)) blad(`${sc}.rozbior`, 'obiekt albo null', ex);
      if ('zatwierdzenia' in p) {
        if (!jestObiektem(p.zatwierdzenia)) blad(`${sc}.zatwierdzenia`, 'obiekt { id węzła: true }', ex);
        else for (const [k, v] of Object.entries(p.zatwierdzenia)) if (typeof v !== 'boolean') blad(`${sc}.zatwierdzenia.${k}`, 'true albo false', ex);
      }
    });
  }
  return bledy;
}

// ------------------------------------------------------------------ silnik: opcja zewnetrzne albo zaślepki

let silnikZewnetrzne;

/** Czy waliduj z silnika obsługuje opcję zewnetrzne (sprawdzane raz, na małym rozbiorze próbnym). */
export function silnikObslugujeZewnetrzne() {
  if (silnikZewnetrzne === undefined) {
    const proba = { wersja: '0.1', pismo: { id: 'proba' }, wezly: [{ id: 'a', rodzaj: 'odeslanie', cel: 'x__y', tresc: 'a' }] };
    try {
      silnikZewnetrzne = waliduj(proba, { zewnetrzne: new Map([['x__y', 'twierdzenie']]) }).length === 0;
    } catch {
      silnikZewnetrzne = false;
    }
  }
  return silnikZewnetrzne;
}

/** Kopia rozbioru z węzłami zewnętrznymi dodanymi jako zaślepki (osobny dokument, żeby silnik nie uznał ich za węzły pisma). */
function zZaslepkami(rozbior, zewnetrzne) {
  const zajete = new Set([rozbior.pismo?.id, ...(rozbior.dokumenty ?? []).map((d) => d?.id), ...rozbior.wezly.map((w) => w?.id)]);
  let dok = `zaslepka${SEPARATOR}dokument`;
  for (let n = 1; zajete.has(dok); n += 1) dok = `zaslepka${SEPARATOR}dokument${n}`;
  const zaslepki = [...zewnetrzne].map(([id, rodzaj]) => ({ id, rodzaj, tresc: 'węzeł zewnętrzny (zaślepka)', dokument: dok }));
  return {
    rozbior: { ...rozbior, dokumenty: [...(rozbior.dokumenty ?? []), { id: dok, rola: 'przeciwnik' }], wezly: [...rozbior.wezly, ...zaslepki] },
    zaslepki: new Set(zaslepki.map((z) => z.id)),
  };
}

// ------------------------------------------------------------------ walidacja sprawy

/**
 * Lista błędów sprawy: [{ kod, opis, pismo?, wezel?, fakt? }]. Pusta, gdy sprawę można przekazać do mapy sporu.
 * opcje.tryb: 'auto' (domyślnie; opcja silnika, gdy jest, inaczej zaślepki), 'opcja', 'zaslepki'.
 */
export function walidujSprawe(sprawa, { tryb = 'auto' } = {}) {
  const ksztalt = sprawdzKsztaltSprawy(sprawa);
  if (!jestObiektem(sprawa) || !Array.isArray(sprawa.pisma) || !jestObiektem(sprawa.stanFaktyczny)) return ksztalt;
  const bledy = [...ksztalt];
  const blad = (kod, opis, extra = {}) => bledy.push({ kod, opis, ...extra });

  const pisma = sprawa.pisma.filter(jestObiektem);
  const dokumenty = Array.isArray(sprawa.stanFaktyczny.dokumenty) ? sprawa.stanFaktyczny.dokumenty.filter(jestObiektem) : [];
  const fakty = Array.isArray(sprawa.stanFaktyczny.fakty) ? sprawa.stanFaktyczny.fakty.filter(jestObiektem) : [];

  // unikalność: pisma i dokumenty dzielą przestrzeń nazw (w rozbiorze pismo i dokument to dokumenty), fakty mają własną
  const pismaIDok = new Map();
  for (const [x, co] of [...pisma.map((p) => [p, 'pismo']), ...dokumenty.map((d) => [d, 'dokument'])]) {
    if (typeof x.id !== 'string') continue;
    const extra = co === 'pismo' ? { pismo: x.id } : {};
    if (ZAREZERWOWANE.includes(x.id)) blad('zarezerwowany_identyfikator', `Identyfikator „${x.id}” jest zarezerwowany (${ZAREZERWOWANE.join(', ')}).`, extra);
    if (pismaIDok.has(x.id)) blad('powtorzony_identyfikator', `Powtórzony identyfikator pisma albo dokumentu: ${x.id}`, extra);
    else pismaIDok.set(x.id, co);
  }
  const faktyPoId = new Map();
  for (const f of fakty) {
    if (typeof f.id !== 'string') continue;
    if (faktyPoId.has(f.id)) blad('powtorzony_identyfikator', `Powtórzony fakt: ${f.id}`, { fakt: f.id });
    else faktyPoId.set(f.id, f);
  }
  if (typeof sprawa.biezace === 'string' && !pisma.some((p) => p.id === sprawa.biezace)) {
    blad('zle_odwolanie', `Pole biezace wskazuje nieistniejące pismo: ${sprawa.biezace}`);
  }

  // fakty: dokumenty istnieją, cytat jest w tekście dokumentu
  const dokPoId = new Map(dokumenty.map((d) => [d.id, d]));
  const bezBialych = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();
  for (const f of faktyPoId.values()) {
    for (const d of Array.isArray(f.dokumenty) ? f.dokumenty : []) {
      if (!dokPoId.has(d)) blad('zle_odwolanie', `Fakt ${f.id} wskazuje dokument, którego nie ma w aktach: ${d}`, { fakt: f.id });
    }
    const fr = f.fragment;
    if (jestObiektem(fr) && typeof fr.dokument === 'string') {
      const dok = dokPoId.get(fr.dokument);
      if (!dok) blad('zle_odwolanie', `Fragment faktu ${f.id} wskazuje dokument, którego nie ma w aktach: ${fr.dokument}`, { fakt: f.id });
      else if (typeof fr.cytat === 'string' && fr.cytat.trim() && !bezBialych(dok.tekst).includes(bezBialych(fr.cytat))) {
        blad('cytat_poza_dokumentem', `Cytat faktu ${f.id} nie występuje w tekście dokumentu ${fr.dokument}.`, { fakt: f.id });
      }
    }
  }

  // węzły pism (tylko węzły własne pisma), do sprawdzania odwołań zewnętrznych
  const pozycja = new Map(pisma.map((p, i) => [p.id, i]));
  const wezlyPism = new Map(); // id pisma -> Map<lokalne id, rodzaj>
  for (const p of pisma) {
    const r = p.rozbior;
    const m = new Map();
    if (jestObiektem(r) && Array.isArray(r.wezly)) {
      for (const w of r.wezly) if (jestObiektem(w) && typeof w.id === 'string' && wlasnyWezel(r, w) && !m.has(w.id)) m.set(w.id, w.rodzaj);
    }
    wezlyPism.set(p.id, m);
  }

  const zOpcja = tryb === 'opcja' || (tryb === 'auto' && silnikObslugujeZewnetrzne());

  for (const p of pisma) {
    const r = p.rozbior;
    if (r === null || r === undefined) continue;
    if (!jestObiektem(r)) continue; // zgłoszone przy kształcie
    const extraP = { pismo: p.id };
    const ja = pozycja.get(p.id);

    // zasada 1: rozbiór zawiera tylko węzły tego pisma; lokalne id bez „__”
    for (const w of Array.isArray(r.wezly) ? r.wezly : []) {
      if (!jestObiektem(w)) continue;
      if (typeof w.id === 'string' && jestZewnetrzne(w.id)) {
        blad('zly_identyfikator', `Identyfikator węzła nie może zawierać „${SEPARATOR}” (to znak odwołania do innego pisma): ${w.id}`, { ...extraP, wezel: w.id });
      }
      if (!wlasnyWezel(r, w)) {
        blad('wezel_spoza_pisma', `Węzeł należy do dokumentu ${w.dokument}; w sprawie rozbiór pisma zawiera tylko własne węzły, a do węzłów wcześniejszych pism odwołuje się identyfikatorem globalnym.`, { ...extraP, wezel: w.id });
      }
    }

    // zasada 2: odwołania zewnętrzne
    const zewnetrzne = new Map(); // id globalne -> rodzaj; cele istniejące we wcześniejszych pismach i fakty
    // odrzucone odwołania zewnętrzne nie trafiają do silnika drugi raz: z pól-list są usuwane z kopii rozbioru,
    // a błędy silnika o polach pojedynczych z odrzuconym odwołaniem są pomijane
    const odrzucone = new Map(); // id węzła -> pola pojedyncze z odrzuconym odwołaniem
    const zList = new Map(); // obiekt węzła -> Map<pole, Set<id>>
    for (const w of Array.isArray(r.wezly) ? r.wezly : []) {
      if (!jestObiektem(w)) continue;
      for (const o of odwolaniaWezla(w)) {
        if (!jestZewnetrzne(o.id)) continue;
        const odrzuc = (kod, opis) => {
          if (Array.isArray(w[o.pole])) {
            if (!zList.has(w)) zList.set(w, new Map());
            const m = zList.get(w);
            if (!m.has(o.pole)) m.set(o.pole, new Set());
            m.get(o.pole).add(o.id);
          } else odrzucone.set(w.id, [...(odrzucone.get(w.id) ?? []), o.pole]);
          blad(kod, opis, { ...extraP, wezel: w.id });
        };
        const cz = rozbierzId(o.id);
        let rodzaj;
        let stronaCelu = null;
        if (!cz) { odrzuc('zewnetrzne_nieistniejace', `Pole ${o.pole} ma niepoprawny identyfikator globalny: ${o.id}`); continue; }
        if (cz.fakt !== undefined) {
          if (!faktyPoId.has(cz.fakt)) { odrzuc('zewnetrzne_nieistniejace', `Pole ${o.pole} wskazuje nieistniejący fakt: ${o.id}`); continue; }
          rodzaj = RODZAJ_FAKTU;
        } else {
          if (!pozycja.has(cz.pismo)) { odrzuc('zewnetrzne_nieistniejace', `Pole ${o.pole} wskazuje nieistniejące pismo: ${o.id}`); continue; }
          if (pozycja.get(cz.pismo) >= ja) {
            odrzuc('zewnetrzne_pozniejsze', `Pole ${o.pole} wskazuje węzeł pisma ${cz.pismo}, które nie jest wcześniejsze niż ${p.id}: ${o.id}`);
            continue;
          }
          rodzaj = wezlyPism.get(cz.pismo).get(cz.lokalne);
          if (rodzaj === undefined) { odrzuc('zewnetrzne_nieistniejace', `Pole ${o.pole} wskazuje nieistniejący węzeł pisma ${cz.pismo}: ${o.id}`); continue; }
          stronaCelu = pisma[pozycja.get(cz.pismo)].strona;
        }
        zewnetrzne.set(o.id, rodzaj);
        if (o.zewnetrzne === false) {
          odrzuc('zewnetrzne_niedozwolone', `Pole ${o.pole} węzła rodzaju ${w.rodzaj} nie może wskazywać węzła innego pisma ani faktu: ${o.id}`);
        } else if (!o.zewnetrzne.includes(rodzaj)) {
          odrzuc('zewnetrzne_zly_rodzaj', `Pole ${o.pole} wskazuje ${cz.fakt !== undefined ? 'fakt' : `węzeł rodzaju ${rodzaj}`} (${o.id}); dozwolone: ${o.zewnetrzne.join(', ')}`);
        } else if (o.wlasne && (cz.fakt !== undefined || stronaCelu !== p.strona)) {
          odrzuc('zewnetrzne_cudze', `Pole ${o.pole} musi wskazywać twierdzenie wcześniejszego pisma tej samej strony (${p.strona}): ${o.id}`);
        }
      }
    }

    // silnik: opcja zewnetrzne albo kopia z zaślepkami
    const doSilnika = !zList.size ? r : {
      ...r,
      wezly: r.wezly.map((w) => {
        const m = zList.get(w);
        if (!m) return w;
        const kopia = { ...w };
        for (const [pole, ids] of m) kopia[pole] = w[pole].filter((id) => !ids.has(id));
        return kopia;
      }),
    };
    let wyniki;
    let zaslepki = new Set();
    if (zOpcja) {
      wyniki = waliduj(doSilnika, { zewnetrzne });
    } else if (Array.isArray(r.wezly)) {
      const z = zZaslepkami(doSilnika, zewnetrzne);
      zaslepki = z.zaslepki;
      wyniki = waliduj(z.rozbior);
    } else {
      wyniki = waliduj(doSilnika);
    }
    for (const b of wyniki) {
      if (b.wezel !== undefined && zaslepki.has(b.wezel)) continue;
      // odwołanie zewnętrzne odrzucone wyżej: silnik zgłosiłby ten sam problem drugi raz
      if (b.kod === 'zle_odwolanie' && (odrzucone.get(b.wezel) ?? []).some((pole) => new RegExp(`(^|[^a-z_])${pole}([^a-z_]|$)`).test(b.opis ?? ''))) continue;
      bledy.push({ ...b, pismo: p.id });
    }
  }
  return bledy;
}
