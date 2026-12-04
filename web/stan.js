// Stan sprawy i ustawienia, zapisywane wyłącznie na tym urządzeniu.
// Sprawa trafia do IndexedDB (a gdy jej brak, do localStorage), ustawienia do localStorage.
// Każdy zapis jest w try/catch: tryb prywatny albo pełna pamięć nie mogą zatrzymać aplikacji.

const BAZA = 'solverito';
const MAGAZYN = 'sprawy';
const KLUCZ_SPRAWY = 'biezaca';
const KLUCZ_LS_SPRAWY = 'solverito.sprawa';
const KLUCZ_USTAWIEN = 'solverito.ustawienia';

// domyślnie model lokalny (Ollama): pismo nie wychodzi z komputera; lista dostawców jest w web/moduly.js
export const DOMYSLNY_ADRES_MODELU = 'http://localhost:11434/v1';
export const DOMYSLNE_USTAWIENIA = { dostawca: 'ollama', klucz: '', adres: DOMYSLNY_ADRES_MODELU, model: '', maxProb: 3 };

// Kształt danych (wersja 3, docs/notatki/kontrakty-pojedynek.md): sprawa = strony, stan faktyczny (dokumenty i fakty)
// i ciąg pism obu stron z jednym pismem bieżącym. Część wspólna z modułem sprawy (sprawa/sprawa.js) to pola
// z kontraktu; pola robocze pisma (wynik, metryka, raport rundy itd.) dokłada aplikacja.
// Po odczycie zapis przechodzi przez `migruj` z modułu sprawy (gdy jest), a dopiero potem dostaje pola robocze.

export const WERSJA_ZAPISU = 3;
export const ROLA_STRONY = { moja: 'wlasne', przeciwnik: 'przeciwnik', sad: 'sad' };
export const ZLOZYL_Z_ROLI = { wlasne: 'moja', przeciwnik: 'przeciwnik', sad: 'sad', zalacznik: 'nieznany' };
export const ROLA_Z_ZLOZYL = { moja: 'wlasne', przeciwnik: 'przeciwnik', sad: 'sad', nieznany: 'zalacznik' };

/** Następny wolny identyfikator z przedrostkiem: p3, d2, sf7. */
export function nastepneId(przedrostek, zajete) {
  const uzyte = new Set(zajete);
  let n = 0;
  for (const id of uzyte) {
    const m = new RegExp(`^${przedrostek}(\\d+)$`).exec(id);
    if (m) n = Math.max(n, Number(m[1]));
  }
  do n += 1; while (uzyte.has(`${przedrostek}${n}`));
  return `${przedrostek}${n}`;
}

const ZAREZERWOWANE = ['fakt', 'stan-faktyczny'];
const zajeteId = (dane) => [...dane.pisma.map((p) => p.id), ...dane.stanFaktyczny.dokumenty.map((d) => d.id), ...ZAREZERWOWANE];

/** Pola robocze aplikacji przy każdym piśmie (poza kontraktem sprawy). */
export function polaRobocze() {
  return {
    zrodloRozbioru: null, // 'model' | 'wklejony' | 'przyklad'
    // teksty, do których odnoszą się fragmenty węzłów, i czy do modelu poszedł tekst po anonimizacji
    odniesienie: null, // { pismo, dokumenty: { id: tekst }, mapa, anonimizowane }
    raportModelu: null, // { bledy, ostrzezenia, proby }
    wynik: null,
    odciskWyniku: null,
    metryka: {},
    przepisy: { naDzien: '', naDzienZdarzenia: '', tekst: null, wynik: null },
    formalne: { wynik: null },
    porownanie: null, // test „solver kontra sam model”
    // odwołania do węzłów wcześniejszych pism i faktów zatwierdzone przez prawnika: { "węzeł|pole|cel": true };
    // odwołanie niezatwierdzone nie trafia do silnika
    odwolania: {},
    raportRundy: null, // RaportRundy z silnik/pojedynek.js (sprawdzMape) po tym piśmie
    odciskRundy: null,
  };
}

/**
 * Nowe pismo z polami roboczymi. nowePismo(dane, opcje): pismo do sprawy w wersji 3 (id p1, p2, …).
 * nowePismo(opcje): pismo zapisu w wersji 2 (id „pismo-…”), jak przed pojedynkiem; używa go test migracji
 * w test/sprawa.test.js do zbudowania starego zapisu.
 */
export function nowePismo(daneAlboOpcje, opcje = {}) {
  const v3 = Array.isArray(daneAlboOpcje?.pisma);
  const { strona = 'moja', typ = '', data = '', tekst = '' } = v3 ? opcje : (daneAlboOpcje ?? {});
  const id = v3 ? nastepneId('p', zajeteId(daneAlboOpcje)) : `pismo-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const robocze = polaRobocze();
  if (!v3) { delete robocze.odwolania; delete robocze.raportRundy; delete robocze.odciskRundy; }
  return { id, strona, typ, data, tekst, rozbior: null, zatwierdzenia: {}, ...robocze };
}

const pusteStrony = () => ({ moja: { nazwa: '', rola: null }, przeciwnik: { nazwa: '', rola: null } });
const pustaAnonimizacja = () => ({ nazwy: [], odznaczone: [], wlasne: [], bezAnonimizacji: false, lokalnieTez: false });

/**
 * Zapis w wersji 2 (sprzed pojedynku: jedno puste pismo „pismo-…”, bez stron i faktów). Aplikacja go już nie
 * tworzy; zostaje dla testu migracji w test/sprawa.test.js, który buduje nim stary zapis.
 */
export function nowaSprawa() {
  const pismo = nowePismo();
  const teraz = new Date().toISOString();
  return {
    wersja: 2,
    id: `sprawa-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    nazwa: '',
    utworzono: teraz,
    zmieniono: teraz,
    stanFaktyczny: { tekst: '', dokumenty: [] },
    pisma: [pismo],
    biezace: pismo.id,
    anonimizacja: pustaAnonimizacja(),
  };
}

/**
 * Nowa sprawa w wersji 3 z jednym pustym pismem (moim), żeby od razu dało się wkleić tekst. `modul`: sprawa/sprawa.js;
 * gdy jest, sprawę i pismo zakłada moduł (nowaSprawa, dodajPismo), a aplikacja dokłada pola robocze.
 */
export function zalozSprawe(modul = null) {
  if (modul?.nowaSprawa && modul?.dodajPismo) {
    try { return uzupelnij(modul.dodajPismo(modul.nowaSprawa(), { strona: 'moja' })); } catch (e) { console.warn(e); }
  }
  const teraz = new Date().toISOString();
  const dane = {
    wersja: WERSJA_ZAPISU,
    id: `sprawa-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    nazwa: '',
    utworzono: teraz,
    zmieniono: teraz,
    strony: pusteStrony(),
    stanFaktyczny: { tekst: '', dokumenty: [], fakty: [] },
    pisma: [],
    biezace: null,
    anonimizacja: pustaAnonimizacja(),
  };
  const pismo = nowePismo(dane);
  dane.pisma.push(pismo);
  dane.biezace = pismo.id;
  return dane;
}

/** Dodaje pismo na koniec sprawy i ustawia je jako bieżące (moduł sprawy, a bez niego kod awaryjny). */
export function dodajPismo(dane, opcje, modul = null) {
  if (modul?.dodajPismo) {
    const nowa = modul.dodajPismo(dane, opcje);
    return uzupelnij(nowa);
  }
  const pismo = nowePismo(dane, opcje);
  return { ...dane, pisma: [...dane.pisma, pismo], biezace: pismo.id, zmieniono: new Date().toISOString() };
}

/** Nowy dokument stanu faktycznego (id d1, d2, …). */
export function nowyDokument(dane, { zlozyl = 'nieznany', tytul = '', tekst = '', data = null } = {}) {
  return { id: nastepneId('d', zajeteId(dane)), rola: ROLA_Z_ZLOZYL[zlozyl] ?? 'zalacznik', tytul, tekst, data, zlozyl };
}

/** Nowy fakt (id sf1, sf2, …); fakt wpisany przez użytkownika jest od razu zatwierdzony. */
export function nowyFakt(dane, { tresc = '', data = null, status = 'nieustalony', dokumenty = [], fragment = null, zrodlo = 'uzytkownik', zatwierdzony } = {}) {
  return {
    id: nastepneId('sf', dane.stanFaktyczny.fakty.map((f) => f.id)),
    tresc, data, status, dokumenty: [...dokumenty], fragment, zrodlo, zatwierdzony: zatwierdzony ?? zrodlo === 'uzytkownik',
  };
}

export const pismoBiezace = (dane) => dane.pisma.find((p) => p.id === dane.biezace) ?? dane.pisma[0];
export const pozycjaPisma = (dane, id) => dane.pisma.findIndex((p) => p.id === id);

/**
 * Dokumenty, do których odnosi się pismo bieżące, w kształcie oczekiwanym przez silnik i model:
 * [{ id, rola, tytul, tekst }]. Obejmuje dokumenty stanu faktycznego, jego opis i pozostałe pisma sprawy
 * (pismo tej samej strony co bieżące ma rolę „wlasne”, drugiej strony „przeciwnik”, sądu „sad”).
 */
export function dokumentyPowiazane(dane) {
  const biezace = pismoBiezace(dane);
  const wynik = dane.stanFaktyczny.dokumenty.map((d) => ({ id: d.id, rola: d.rola ?? ROLA_Z_ZLOZYL[d.zlozyl] ?? 'zalacznik', tytul: d.tytul, tekst: d.tekst }));
  if (dane.stanFaktyczny.tekst?.trim()) wynik.push({ id: 'stan-faktyczny', rola: 'zalacznik', tytul: 'Opis stanu faktycznego', tekst: dane.stanFaktyczny.tekst });
  for (const p of dane.pisma) {
    if (p === biezace || !p.tekst?.trim()) continue;
    const rola = p.strona === 'sad' ? 'sad' : p.strona === biezace?.strona ? 'wlasne' : 'przeciwnik';
    wynik.push({ id: p.id, rola, tytul: p.rozbior?.pismo?.tytul || [p.typ, p.data].filter(Boolean).join(' z ') || p.id, tekst: p.tekst });
  }
  return wynik;
}

// pola widoku pisma bieżącego -> pola zapisu
const POLA_PISMA = {
  id: 'id', strona: 'strona', tekst: 'tekst', typ: 'typ', data: 'data', rozbior: 'rozbior', zatwierdzone: 'zatwierdzenia',
  zrodloRozbioru: 'zrodloRozbioru', odniesienie: 'odniesienie', raportModelu: 'raportModelu', wynik: 'wynik',
  odciskWyniku: 'odciskWyniku', metryka: 'metryka', przepisy: 'przepisy', formalne: 'formalne', porownanie: 'porownanie',
  odwolania: 'odwolania', raportRundy: 'raportRundy', odciskRundy: 'odciskRundy',
};

/**
 * Widok sprawy z perspektywy pisma bieżącego: sprawa.tekst, sprawa.rozbior, sprawa.zatwierdzone itd.
 * czytają i zapisują pola pisma bieżącego; sprawa.dokumenty to dokumenty stanu faktycznego, sprawa.fakty jego fakty.
 * Widoki pracują na tym obiekcie, a zapisywane są surowe dane (sprawa.dane).
 */
export function widokBiezacego(dane) {
  const w = {};
  for (const [klucz, pole] of Object.entries(POLA_PISMA)) {
    Object.defineProperty(w, klucz, { get: () => pismoBiezace(dane)[pole], set: (v) => { pismoBiezace(dane)[pole] = v; } });
  }
  Object.defineProperty(w, 'dokumenty', { get: () => dane.stanFaktyczny.dokumenty, set: (v) => { dane.stanFaktyczny.dokumenty = v; } });
  Object.defineProperty(w, 'fakty', { get: () => dane.stanFaktyczny.fakty, set: (v) => { dane.stanFaktyczny.fakty = v; } });
  Object.defineProperty(w, 'anonimizacja', { get: () => dane.anonimizacja, set: (v) => { dane.anonimizacja = v; } });
  Object.defineProperty(w, 'zmieniono', { get: () => dane.zmieniono, set: (v) => { dane.zmieniono = v; } });
  Object.defineProperty(w, 'powiazane', { get: () => dokumentyPowiazane(dane) });
  Object.defineProperty(w, 'dane', { get: () => dane });
  return w;
}

// ---------------------------------------------------------------- IndexedDB

let bazaObietnica = null;

function otworzBaze() {
  if (bazaObietnica) return bazaObietnica;
  bazaObietnica = new Promise((ok, zle) => {
    try {
      const z = indexedDB.open(BAZA, 1);
      z.onupgradeneeded = () => z.result.createObjectStore(MAGAZYN);
      z.onsuccess = () => ok(z.result);
      z.onerror = () => zle(z.error);
      z.onblocked = () => zle(new Error('baza zablokowana'));
    } catch (e) {
      zle(e);
    }
  });
  bazaObietnica.catch(() => { bazaObietnica = null; });
  return bazaObietnica;
}

async function idb(tryb, dzialanie) {
  const baza = await otworzBaze();
  return new Promise((ok, zle) => {
    const t = baza.transaction(MAGAZYN, tryb);
    const z = dzialanie(t.objectStore(MAGAZYN));
    t.oncomplete = () => ok(z?.result);
    t.onerror = () => zle(t.error);
    t.onabort = () => zle(t.error);
  });
}

/** Sprawa z urządzenia. `migruj`: z sprawa/sprawa.js; bez niego działa migracja awaryjna. */
export async function wczytajSprawe({ migruj = null, modul = null } = {}) {
  let zapis = null;
  try { zapis = await idb('readonly', (m) => m.get(KLUCZ_SPRAWY)); } catch { /* przechodzimy do localStorage */ }
  if (!zapis) {
    try { zapis = JSON.parse(localStorage.getItem(KLUCZ_LS_SPRAWY) ?? 'null'); } catch { /* uszkodzony zapis */ }
  }
  if (!zapis) return zalozSprawe(modul);
  try {
    return uzupelnij(zapis, migruj);
  } catch (e) {
    console.warn('Solverito: nie udało się odczytać zapisu sprawy, zaczynam nową.', e);
    return zalozSprawe(modul);
  }
}

/** Migracja awaryjna (gdy nie ma modułu sprawy): zapis wersji 1 i 2 aplikacji -> wersja 3. */
function migrujAwaryjnie(s) {
  if (s.wersja === WERSJA_ZAPISU) return s;
  let v2 = s;
  if (!Array.isArray(s.pisma)) {
    // wersja 1: jedno pismo w polach głównych
    const p = { id: 'p1', strona: 'moja', typ: '', data: '', tekst: '', rozbior: null, zatwierdzenia: {} };
    for (const [klucz, pole] of Object.entries(POLA_PISMA)) if (klucz !== 'id' && s[klucz] !== undefined) p[pole] = s[klucz];
    v2 = { ...s, stanFaktyczny: { tekst: '', dokumenty: s.dokumenty ?? [] }, pisma: [p], biezace: 'p1' };
  }
  const sf = v2.stanFaktyczny ?? {};
  return {
    ...v2,
    wersja: WERSJA_ZAPISU,
    strony: v2.strony ?? pusteStrony(),
    stanFaktyczny: {
      tekst: sf.tekst ?? '',
      dokumenty: (sf.dokumenty ?? []).map((d) => ({ ...d, data: d.data || null, zlozyl: d.zlozyl ?? ZLOZYL_Z_ROLI[d.rola] ?? 'nieznany' })),
      fakty: sf.fakty ?? [],
    },
  };
}

// Pola, które mogą wskazywać węzły wcześniejszych pism i fakty (kontrakt pojedynku).
const POLA_ZEWNETRZNE = ['przeciw', 'spelnia', 'wyklucza', 'powtarza', 'zmienia', 'cel'];

/**
 * Pismo spoza aplikacji (plik sprawy, sprawa wzorcowa) nie ma osobnych zatwierdzeń odwołań: zatwierdzenie węzła
 * obejmuje wtedy jego odwołania, tak jak w kontrakcie sprawy. Pismo z aplikacji ma pole `odwolania` zawsze.
 */
function odwolaniaZatwierdzonychWezlow(p) {
  const wynik = {};
  for (const w of p.rozbior?.wezly ?? []) {
    if (!p.zatwierdzenia?.[w.id]) continue;
    for (const pole of POLA_ZEWNETRZNE) {
      for (const cel of Array.isArray(w[pole]) ? w[pole] : w[pole] === undefined ? [] : [w[pole]]) {
        if (typeof cel === 'string' && cel.includes('__')) wynik[`${w.id}|${pole}|${cel}`] = true;
      }
    }
  }
  return wynik;
}

/** Zapis -> sprawa w wersji 3 z polami roboczymi aplikacji przy każdym piśmie i co najmniej jednym pismem. */
export function uzupelnij(zapis, migruj = null) {
  let s = migruj ? migruj(zapis) : migrujAwaryjnie(zapis);
  const sf = s.stanFaktyczny ?? {};
  s = {
    ...s,
    wersja: WERSJA_ZAPISU,
    strony: { ...pusteStrony(), ...s.strony },
    stanFaktyczny: { tekst: sf.tekst ?? '', dokumenty: sf.dokumenty ?? [], fakty: sf.fakty ?? [] },
    anonimizacja: { ...pustaAnonimizacja(), ...s.anonimizacja },
  };
  const wzor = polaRobocze();
  s.pisma = (s.pisma ?? []).map((p) => ({
    ...wzor, ...p,
    zatwierdzenia: p.zatwierdzenia ?? {},
    przepisy: { ...wzor.przepisy, ...p.przepisy },
    formalne: { ...wzor.formalne, ...p.formalne },
    odwolania: p.odwolania ?? odwolaniaZatwierdzonychWezlow(p),
  }));
  if (!s.pisma.length) {
    const p = nowePismo(s);
    s.pisma = [p];
  }
  if (!s.pisma.some((p) => p.id === s.biezace)) s.biezace = s.pisma.at(-1).id;
  return s;
}

let odlozony = null;
let ostatniBlad = null;

/** Zapis z opóźnieniem, żeby pisanie w polu tekstowym nie zapisywało po każdym znaku. */
export function zapiszSprawe(sprawa, { natychmiast = false } = {}) {
  clearTimeout(odlozony);
  const dane = sprawa.dane ?? sprawa; // widok pisma bieżącego albo surowe dane
  const zapisz = async () => {
    const kopia = JSON.parse(JSON.stringify(dane));
    try {
      await idb('readwrite', (m) => m.put(kopia, KLUCZ_SPRAWY));
      ostatniBlad = null;
      return true;
    } catch (e) {
      try {
        localStorage.setItem(KLUCZ_LS_SPRAWY, JSON.stringify(kopia));
        ostatniBlad = null;
        return true;
      } catch (e2) {
        ostatniBlad = e2;
        return false;
      }
    }
  };
  if (natychmiast) return zapisz();
  odlozony = setTimeout(zapisz, 400);
  return Promise.resolve(true);
}

export const bladZapisu = () => ostatniBlad;

export async function usunSprawe() {
  clearTimeout(odlozony);
  try { await idb('readwrite', (m) => m.delete(KLUCZ_SPRAWY)); } catch { /* nic */ }
  try { localStorage.removeItem(KLUCZ_LS_SPRAWY); } catch { /* nic */ }
}

// ---------------------------------------------------------------- ustawienia

export function czytajUstawienia() {
  try {
    const zapisane = JSON.parse(localStorage.getItem(KLUCZ_USTAWIEN) ?? '{}') ?? {};
    // ustawienia sprzed listy dostawców: dostawcę ustali adres
    if (zapisane.adres && !('dostawca' in zapisane)) zapisane.dostawca = '';
    // na telefonie model lokalny (Ollama) nie zadziała: bez zapisanych ustawień domyślny jest Gemini (darmowy limit)
    const telefon = !('dostawca' in zapisane) && globalThis.matchMedia?.('(pointer: coarse) and (hover: none)').matches;
    const domyslne = telefon ? { ...DOMYSLNE_USTAWIENIA, dostawca: 'gemini', adres: 'https://generativelanguage.googleapis.com/v1beta/openai' } : DOMYSLNE_USTAWIENIA;
    return { ...domyslne, ...zapisane };
  } catch {
    return { ...DOMYSLNE_USTAWIENIA };
  }
}

export function zapiszUstawienia(u) {
  try {
    localStorage.setItem(KLUCZ_USTAWIEN, JSON.stringify(u));
    return true;
  } catch {
    return false;
  }
}

export function usunUstawienia() {
  try {
    localStorage.removeItem(KLUCZ_USTAWIEN);
    return true;
  } catch {
    return false;
  }
}

/** Klucz trafia tylko pod adres szyfrowany (albo lokalny, do testów). */
export function adresBezpieczny(adres) {
  try {
    const u = new URL(adres);
    return u.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  } catch {
    return false;
  }
}

/** Odcisk rozbioru: pozwala stwierdzić, że wynik dotyczy innej wersji rozbioru. */
export function odcisk(obiekt) {
  const s = JSON.stringify(obiekt ?? null);
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
