// Sprawa: stan faktyczny z dokumentów i kolejne pisma obu stron (zapis w wersji 3).
// Kontrakt: docs/notatki/kontrakty-pojedynek.md. Schemat: schemat/sprawa.schema.json. Opis: docs/notatki/sprawa.md.
// Funkcje nie zmieniają przekazanej sprawy; zwracają nową (pisma, dokumenty i fakty bez zmian są współdzielone).

export { walidujSprawe, sprawdzKsztaltSprawy } from './walidacja.js';
export { zbudujMape, kontekstDlaPisma } from './mapa.js';
export { idGlobalne, idFaktu, rozbierzId, jestZewnetrzne, POLA_ODWOLAN } from './odwolania.js';

import {
  WERSJA, FORMAT_PLIKU, STRONY_PISMA, SKLADAJACY, STATUSY_FAKTU, ZRODLA_FAKTU, ROLE_DOKUMENTOW, ZAREZERWOWANE,
} from './stale.js';

export * from './stale.js';

// rola dokumentu w rozbiorze (pismo.schema.json) <-> kto go złożył
const ROLA_Z_SKLADAJACEGO = { moja: 'wlasne', przeciwnik: 'przeciwnik', sad: 'sad', nieznany: 'zalacznik' };
const SKLADAJACY_Z_ROLI = { wlasne: 'moja', przeciwnik: 'przeciwnik', sad: 'sad', zalacznik: 'nieznany' };

const losoweId = (przedrostek) => `${przedrostek}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const teraz = () => new Date().toISOString();
const jestObiektem = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Następny wolny identyfikator z przedrostkiem: p3, d2, sf7. */
function nastepneId(przedrostek, zajete) {
  const uzyte = new Set(zajete);
  let n = 0;
  for (const id of uzyte) {
    const m = new RegExp(`^${przedrostek}(\\d+)$`).exec(id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  do n += 1; while (uzyte.has(`${przedrostek}${n}`));
  return `${przedrostek}${n}`;
}

const idPismIDokumentow = (s) => [...(s.pisma ?? []).map((p) => p.id), ...(s.stanFaktyczny?.dokumenty ?? []).map((d) => d.id)];

export const domyslneStrony = () => ({ moja: { nazwa: '', rola: null }, przeciwnik: { nazwa: '', rola: null } });

export function nowaSprawa({ nazwa = '', strony } = {}) {
  const czas = teraz();
  return {
    wersja: WERSJA,
    id: losoweId('sprawa'),
    nazwa,
    utworzono: czas,
    zmieniono: czas,
    strony: { ...domyslneStrony(), ...strony },
    stanFaktyczny: { tekst: '', dokumenty: [], fakty: [] },
    pisma: [],
    biezace: null,
    anonimizacja: { nazwy: [], odznaczone: [], wlasne: [], bezAnonimizacji: false, lokalnieTez: false },
  };
}

/**
 * Dodaje pismo na koniec sprawy (id p1, p2, …) i ustawia je jako bieżące.
 * rozbior i zatwierdzenia są opcjonalne (np. przy wczytaniu gotowego rozbioru).
 */
export function dodajPismo(sprawa, { strona, typ = '', data = '', tekst = '', rozbior = null, zatwierdzenia = {} } = {}) {
  if (!STRONY_PISMA.includes(strona)) throw new Error(`Nieznana strona pisma: ${strona}. Dozwolone: ${STRONY_PISMA.join(', ')}.`);
  const pismo = { id: nastepneId('p', [...idPismIDokumentow(sprawa), ...ZAREZERWOWANE]), strona, typ, data: data ?? '', tekst, rozbior, zatwierdzenia: { ...zatwierdzenia } };
  return { ...sprawa, pisma: [...sprawa.pisma, pismo], biezace: pismo.id, zmieniono: teraz() };
}

/** Dodaje dokument do akt (id d1, d2, …). Rola w rozbiorze wynika z tego, kto dokument złożył, chyba że ją podano. */
export function dodajDokument(sprawa, { rola, tytul = '', tekst = '', data = null, zlozyl = 'nieznany' } = {}) {
  if (!SKLADAJACY.includes(zlozyl)) throw new Error(`Nieznane pole zlozyl: ${zlozyl}. Dozwolone: ${SKLADAJACY.join(', ')}.`);
  if (rola !== undefined && !ROLE_DOKUMENTOW.includes(rola)) throw new Error(`Nieznana rola dokumentu: ${rola}.`);
  const sf = sprawa.stanFaktyczny;
  const dokument = { id: nastepneId('d', [...idPismIDokumentow(sprawa), ...ZAREZERWOWANE]), rola: rola ?? ROLA_Z_SKLADAJACEGO[zlozyl], tytul, tekst, data, zlozyl };
  return { ...sprawa, stanFaktyczny: { ...sf, dokumenty: [...sf.dokumenty, dokument] }, zmieniono: teraz() };
}

/**
 * Dodaje fakt do stanu faktycznego (id sf1, sf2, …). Fakt wpisany przez użytkownika jest domyślnie zatwierdzony,
 * fakt od modelu nie. Gdy jest fragment, jego dokument trafia też do listy dokumentów faktu.
 */
export function dodajFakt(sprawa, { tresc, data = null, status = 'nieustalony', dokumenty = [], fragment = null, zrodlo = 'uzytkownik', zatwierdzony } = {}) {
  if (typeof tresc !== 'string' || !tresc.trim()) throw new Error('Fakt musi mieć treść.');
  if (!STATUSY_FAKTU.includes(status)) throw new Error(`Nieznany status faktu: ${status}. Dozwolone: ${STATUSY_FAKTU.join(', ')}.`);
  if (!ZRODLA_FAKTU.includes(zrodlo)) throw new Error(`Nieznane źródło faktu: ${zrodlo}.`);
  const sf = sprawa.stanFaktyczny;
  const docs = [...dokumenty];
  if (fragment?.dokument && !docs.includes(fragment.dokument)) docs.push(fragment.dokument);
  const fakt = {
    id: nastepneId('sf', sf.fakty.map((f) => f.id)),
    tresc, data, status, dokumenty: docs, fragment: fragment ? { ...fragment } : null, zrodlo,
    zatwierdzony: zatwierdzony ?? zrodlo === 'uzytkownik',
  };
  return { ...sprawa, stanFaktyczny: { ...sf, fakty: [...sf.fakty, fakt] }, zmieniono: teraz() };
}

// ------------------------------------------------------------------ przeniesienie zapisu

// pola płaskiego zapisu wersji 1 -> pola pisma (jak w web/stan.js)
const POLA_PISMA_V1 = {
  tekst: 'tekst', typ: 'typ', data: 'data', rozbior: 'rozbior', zatwierdzone: 'zatwierdzenia', zrodloRozbioru: 'zrodloRozbioru',
  odniesienie: 'odniesienie', raportModelu: 'raportModelu', wynik: 'wynik', odciskWyniku: 'odciskWyniku', metryka: 'metryka',
  przepisy: 'przepisy', formalne: 'formalne',
};

function zWersji1(s) {
  const pismo = { id: 'pismo-1', strona: 'moja', typ: '', data: '', tekst: '', rozbior: null, zatwierdzenia: {} };
  for (const [klucz, pole] of Object.entries(POLA_PISMA_V1)) if (s[klucz] !== undefined) pismo[pole] = s[klucz];
  const wynik = { wersja: 2, stanFaktyczny: { tekst: '', dokumenty: s.dokumenty ?? [] }, pisma: [pismo], biezace: pismo.id };
  for (const pole of ['id', 'nazwa', 'utworzono', 'zmieniono', 'anonimizacja']) if (s[pole] !== undefined) wynik[pole] = s[pole];
  return wynik;
}

// rozbiór wersji 2 mógł wskazywać inne pisma sprawy jako dokumenty (id pisma = id dokumentu); po zmianie id pism trzeba je przepisać
function przepiszIdPismWRozbiorze(rozbior, zmiany) {
  if (!jestObiektem(rozbior)) return rozbior;
  const z = (id) => (zmiany.has(id) ? zmiany.get(id) : id);
  const wynik = { ...rozbior };
  if (jestObiektem(rozbior.pismo) && zmiany.has(rozbior.pismo.id)) wynik.pismo = { ...rozbior.pismo, id: z(rozbior.pismo.id) };
  if (Array.isArray(rozbior.dokumenty)) wynik.dokumenty = rozbior.dokumenty.map((d) => (jestObiektem(d) && zmiany.has(d.id) ? { ...d, id: z(d.id) } : d));
  if (Array.isArray(rozbior.wezly)) wynik.wezly = rozbior.wezly.map((w) => (jestObiektem(w) && zmiany.has(w.dokument) ? { ...w, dokument: z(w.dokument) } : w));
  return wynik;
}

function zWersji2(s) {
  const d = nowaSprawa();
  const sf = jestObiektem(s.stanFaktyczny) ? s.stanFaktyczny : {};
  const dokumenty = (Array.isArray(sf.dokumenty) ? sf.dokumenty : []).map((x) => {
    const dok = { id: x.id, rola: x.rola, tytul: x.tytul ?? '', tekst: x.tekst ?? '', data: x.data || null, zlozyl: x.zlozyl ?? SKLADAJACY_Z_ROLI[x.rola] ?? 'nieznany' };
    if (dok.rola === undefined) delete dok.rola;
    return dok;
  });
  // pisma dostają identyfikatory p1, p2, … w kolejności zapisu
  const pismaZrodlowe = Array.isArray(s.pisma) ? s.pisma : [];
  const zajete = [...dokumenty.map((x) => x.id), ...ZAREZERWOWANE];
  const zmiany = new Map();
  for (const p of pismaZrodlowe) {
    const nowe = nastepneId('p', [...zajete, ...zmiany.values()]);
    zmiany.set(p.id, nowe);
  }
  const pisma = pismaZrodlowe.map((p) => {
    const pismo = { ...p, id: zmiany.get(p.id), strona: STRONY_PISMA.includes(p.strona) ? p.strona : 'moja', typ: p.typ ?? '', data: p.data ?? '', tekst: p.tekst ?? '', rozbior: przepiszIdPismWRozbiorze(p.rozbior ?? null, zmiany), zatwierdzenia: { ...p.zatwierdzenia } };
    if (jestObiektem(p.odniesienie?.dokumenty)) {
      pismo.odniesienie = { ...p.odniesienie, dokumenty: Object.fromEntries(Object.entries(p.odniesienie.dokumenty).map(([k, v]) => [zmiany.get(k) ?? k, v])) };
    }
    return pismo;
  });
  const wynik = {
    ...s,
    wersja: WERSJA,
    id: s.id ?? d.id,
    nazwa: s.nazwa ?? '',
    utworzono: s.utworzono ?? d.utworzono,
    zmieniono: s.zmieniono ?? d.zmieniono,
    strony: d.strony,
    stanFaktyczny: { tekst: sf.tekst ?? '', dokumenty, fakty: [] },
    pisma,
    biezace: zmiany.get(s.biezace) ?? pisma[0]?.id ?? null,
    anonimizacja: { ...d.anonimizacja, ...s.anonimizacja },
  };
  return wynik;
}

function uzupelnijWersje3(s) {
  const d = nowaSprawa();
  const sf = jestObiektem(s.stanFaktyczny) ? s.stanFaktyczny : {};
  return {
    ...d, ...s,
    strony: { ...d.strony, ...s.strony },
    stanFaktyczny: { tekst: '', ...sf, dokumenty: sf.dokumenty ?? [], fakty: sf.fakty ?? [] },
    pisma: (s.pisma ?? []).map((p) => ({ ...p, zatwierdzenia: p.zatwierdzenia ?? {} })),
    biezace: s.biezace ?? null,
    anonimizacja: { ...d.anonimizacja, ...s.anonimizacja },
  };
}

/**
 * Zapis aplikacji w wersji 1 (płaski, jedno pismo) albo 2 (web/stan.js) -> sprawa w wersji 3.
 * Pisma dostają identyfikatory p1, p2, … (z przepisaniem odwołań do nich w rozbiorach i w polu biezace);
 * dokumenty zachowują identyfikatory i dostają pole zlozyl wyliczone z roli. Fakty i strony: puste.
 * Zapis w wersji 3 wraca uzupełniony o brakujące pola opcjonalne.
 */
export function migruj(zapis) {
  if (!jestObiektem(zapis)) throw new Error('Zapis sprawy nie jest obiektem.');
  if (typeof zapis.wersja === 'number' && zapis.wersja > WERSJA) {
    throw new Error(`Zapis sprawy ma wersję ${zapis.wersja}, nowszą niż obsługiwana (${WERSJA}). Zaktualizuj aplikację.`);
  }
  if (zapis.wersja === WERSJA) return uzupelnijWersje3(zapis);
  const v2 = Array.isArray(zapis.pisma) ? zapis : zWersji1(zapis);
  return zWersji2(v2);
}

// ------------------------------------------------------------------ plik

export function zapiszDoPliku(sprawa) {
  const { format: _pominiety, ...reszta } = sprawa;
  return `${JSON.stringify({ format: FORMAT_PLIKU, ...reszta }, null, 2)}\n`;
}

export function wczytajZPliku(tekst) {
  let dane;
  try {
    dane = JSON.parse(tekst);
  } catch (e) {
    throw new Error(`Plik sprawy nie jest poprawnym JSON-em: ${e.message}`);
  }
  if (!jestObiektem(dane) || dane.format !== FORMAT_PLIKU) {
    throw new Error(`To nie jest plik sprawy Solverito (brak pola format: "${FORMAT_PLIKU}").`);
  }
  const { format: _pominiety, ...sprawa } = dane;
  return migruj(sprawa);
}
