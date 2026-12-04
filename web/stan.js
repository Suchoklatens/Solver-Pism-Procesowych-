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

// Kształt danych (wersja 2): sprawa składa się z opisu stanu faktycznego i ciągu pism obu stron.
// Dziś interfejs sprawdza jedno pismo bieżące (biezace); pozostałe pisma sprawy i dokumenty stanu faktycznego
// trafiają do silnika i modelu jako `dokumenty` z rolą (dokumentyPowiazane). Dodanie kolejnego pisma
// do tej samej sprawy (tryb „pojedynku”) nie wymaga zmiany zapisu. Opis: docs/notatki/aplikacja.md.

const losoweId = (przedrostek) => `${przedrostek}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const ROLA_STRONY = { moja: 'wlasne', przeciwnik: 'przeciwnik', sad: 'sad' };

export function nowePismo({ strona = 'moja', typ = '', tekst = '' } = {}) {
  return {
    id: losoweId('pismo'),
    strona, // 'moja' | 'przeciwnik' | 'sad'
    typ,
    data: '',
    tekst,
    rozbior: null,
    zatwierdzenia: {}, // id węzła -> true; poza rozbiorem, żeby nie psuć schematu
    // pola robocze aplikacji dla tego pisma
    zrodloRozbioru: null, // 'model' | 'wklejony' | 'przyklad'
    // teksty, do których odnoszą się fragmenty węzłów (dla modelu: po anonimizacji) i mapa znaczników
    odniesienie: null, // { pismo, dokumenty: { id: tekst }, mapa, anonimizowane }
    raportModelu: null, // { bledy, ostrzezenia, proby }
    wynik: null,
    odciskWyniku: null,
    metryka: {},
    przepisy: { naDzien: '', naDzienZdarzenia: '', tekst: null, wynik: null },
    formalne: { wynik: null },
    porownanie: null, // test „solver kontra sam model”: { kiedy, wiersze: [{ zrodlo, opis, waga, cytat, dopasowanie, potwierdzona }] }
  };
}

export function nowaSprawa() {
  const pismo = nowePismo();
  const teraz = new Date().toISOString();
  return {
    wersja: 2,
    id: losoweId('sprawa'),
    nazwa: '',
    utworzono: teraz,
    zmieniono: teraz,
    stanFaktyczny: { tekst: '', dokumenty: [] }, // dokumenty: [{ id, rola, tytul, tekst, data? }]
    pisma: [pismo],
    biezace: pismo.id,
    // przy modelu zewnętrznym anonimizacja jest zawsze włączona, chyba że prawnik świadomie ją wyłączy (bezAnonimizacji);
    // przy lokalnym jest wyłączona, chyba że ją włączy (lokalnieTez); nazwy dotyczą całej sprawy
    anonimizacja: { nazwy: [], odznaczone: [], wlasne: [], bezAnonimizacji: false, lokalnieTez: false },
  };
}

export const pismoBiezace = (dane) => dane.pisma.find((p) => p.id === dane.biezace) ?? dane.pisma[0];

/**
 * Dokumenty, do których odnosi się pismo bieżące, w kształcie oczekiwanym przez silnik i model:
 * [{ id, rola, tytul, tekst }]. Obejmuje dokumenty stanu faktycznego, jego opis i pozostałe pisma sprawy.
 */
export function dokumentyPowiazane(dane) {
  const biezace = pismoBiezace(dane);
  const wynik = dane.stanFaktyczny.dokumenty.map((d) => ({ id: d.id, rola: d.rola, tytul: d.tytul, tekst: d.tekst }));
  if (dane.stanFaktyczny.tekst?.trim()) wynik.push({ id: 'stan-faktyczny', rola: 'zalacznik', tytul: 'Opis stanu faktycznego', tekst: dane.stanFaktyczny.tekst });
  for (const p of dane.pisma) {
    if (p === biezace || !p.tekst?.trim()) continue;
    wynik.push({ id: p.id, rola: ROLA_STRONY[p.strona] ?? 'zalacznik', tytul: p.rozbior?.pismo?.tytul || [p.typ, p.data].filter(Boolean).join(' z ') || p.id, tekst: p.tekst });
  }
  return wynik;
}

// pola widoku pisma bieżącego -> pola zapisu
const POLA_PISMA = {
  tekst: 'tekst', typ: 'typ', data: 'data', rozbior: 'rozbior', zatwierdzone: 'zatwierdzenia', zrodloRozbioru: 'zrodloRozbioru',
  odniesienie: 'odniesienie', raportModelu: 'raportModelu', wynik: 'wynik', odciskWyniku: 'odciskWyniku', metryka: 'metryka',
  przepisy: 'przepisy', formalne: 'formalne', porownanie: 'porownanie',
};

/**
 * Widok sprawy z perspektywy pisma bieżącego: sprawa.tekst, sprawa.rozbior, sprawa.zatwierdzone itd.
 * czytają i zapisują pola pisma bieżącego; sprawa.dokumenty to dokumenty stanu faktycznego.
 * Widoki pracują na tym obiekcie, a zapisywane są surowe dane (sprawa.dane).
 */
export function widokBiezacego(dane) {
  const w = {};
  for (const [klucz, pole] of Object.entries(POLA_PISMA)) {
    Object.defineProperty(w, klucz, { get: () => pismoBiezace(dane)[pole], set: (v) => { pismoBiezace(dane)[pole] = v; } });
  }
  Object.defineProperty(w, 'dokumenty', { get: () => dane.stanFaktyczny.dokumenty, set: (v) => { dane.stanFaktyczny.dokumenty = v; } });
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

export async function wczytajSprawe() {
  try {
    const s = await idb('readonly', (m) => m.get(KLUCZ_SPRAWY));
    if (s) return uzupelnij(s);
  } catch { /* przechodzimy do localStorage */ }
  try {
    const s = JSON.parse(localStorage.getItem(KLUCZ_LS_SPRAWY) ?? 'null');
    if (s) return uzupelnij(s);
  } catch { /* uszkodzony zapis: zaczynamy od nowa */ }
  return nowaSprawa();
}

// sprawa zapisana przez starszą wersję może nie mieć nowszych pól; wersja 1 miała jedno pismo w polach głównych
function uzupelnij(s) {
  const d = nowaSprawa();
  if (!Array.isArray(s.pisma)) {
    const p = nowePismo();
    for (const [klucz, pole] of Object.entries(POLA_PISMA)) if (s[klucz] !== undefined) p[pole] = s[klucz];
    return { ...d, utworzono: s.utworzono ?? d.utworzono, stanFaktyczny: { tekst: '', dokumenty: s.dokumenty ?? [] }, pisma: [p], biezace: p.id, anonimizacja: { ...d.anonimizacja, ...s.anonimizacja } };
  }
  const wzor = nowePismo();
  const pisma = s.pisma.map((p) => ({ ...wzor, ...p, przepisy: { ...wzor.przepisy, ...p.przepisy }, formalne: { ...wzor.formalne, ...p.formalne } }));
  return {
    ...d, ...s, pisma,
    biezace: pisma.some((p) => p.id === s.biezace) ? s.biezace : pisma[0].id,
    stanFaktyczny: { ...d.stanFaktyczny, ...s.stanFaktyczny },
    anonimizacja: { ...d.anonimizacja, ...s.anonimizacja },
  };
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
    return { ...DOMYSLNE_USTAWIENIA, ...zapisane };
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
