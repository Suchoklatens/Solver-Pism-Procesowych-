// Jedno miejsce z wiedzą o modułach, z których korzysta interfejs.
//
// Część modułów istnieje od początku (silnik poziomu 1, kontrola powołań). Pozostałe powstają równolegle
// i mogą jeszcze nie istnieć: są ładowane dynamicznie, a gdy ich brak, interfejs pokazuje funkcję
// jako niedostępną z jednym zdaniem wyjaśnienia (MODULY[nazwa].niedostepny).
//
// Kontrakty modułów opcjonalnych (stan na 4 grudnia 2026 r.):
// - silnik/przegladarka.js: wczytajZasoby({ fetch, baza }) -> { reguly, biblioteka };
//   potem sprawdz(rozbior, { reguly, biblioteka, uruchom }); wynik może mieć scenariusze,
//   a usterki pola poziom (1, 2, 3) i zrodlo.
// - rozbior/klient-modelu.js: utworzKlientaModelu({ klucz, adres, model, fetch }) -> { zapytaj(...) }.
// - rozbior/rozbierz.js: rozbierzPismo({ tekst, typ, dokumenty: [{ id, rola, tytul, tekst }], klientModelu,
//   maxProb, postep }) -> { rozbior, poprawny, bledy: [{ kod, opis, wezel }], proby, ostrzezenia };
//   węzły mają fragment { od, do, cytat } w tekście swojego dokumentu (tekst przekazany do rozbioru).
// - rozbior/anonimizacja.js: znajdzDane(tekst) -> [{ rodzaj, wartosc, od, do }], kandydaciNaNazwy(tekst) -> string[],
//   anonimizuj(tekst, { nazwy }) -> { tekst, mapa: [{ znacznik, wartosc, rodzaj }] }, przywroc(wartosc, mapa).
// - rozbior/wczytaj.js: tekstZPliku(nazwa, bajty, { pdfjs }) -> Promise<string> (txt, md, docx, pdf).
// - prawo/na-dzien.js: utworzBrzmienieNaDzien({ klient, sprawdzStan }) -> brzmienieNaDzien(akt, numer, dzien)
//   -> { status, tekst, zrodlo, podstawa, nowelizacje, uwagi }; utworzKontrolePowolan przyjmuje wtedy
//   brzmienieNaDzien, a kontrolujPowolania(tekst, { naDzien, naDzienZdarzenia }).
// - formalne/sprawdz.js: sprawdzFormalne({ typ, metryka, tekst, naDzien }) -> { usterki, wyliczenia };
//   formalne/pola.js: POLA_METRYKI = [{ id, etykieta, rodzaj, opcje?, dotyczy, podpowiedz? }].
// - przyklady/indeks.json: [{ plik, tytul, typ, procedura, schematy }].
//
// Lista plików do zapamiętania przez service worker (PLIKI_OPCJONALNE) też jest tutaj:
// aplikacja przekazuje ją do sw.js po rejestracji, a brak pliku nie psuje instalacji.

import clingo from '../vendor/clingo-wasm/index.web.js';
import { sprawdz, atomyZModelu } from '../silnik/sprawdz.js';
import { utworzKlienta } from '../prawo/eli.js';
import { utworzSprawdzanieStanu } from '../prawo/stan-tekstu.js';
import { utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';
import { Problem } from '../prawo/adresy.js';
import { AKTY } from '../prawo/akty.js';
import { RODZAJE, ROLE, TYPY_ATAKU, TYPY_OPARCIA, waliduj, dokumentWezla } from '../silnik/walidacja.js';

export { AKTY, Problem, RODZAJE, ROLE, TYPY_ATAKU, TYPY_OPARCIA, waliduj, dokumentWezla };

const BAZA = new URL('../', import.meta.url);
const adres = (sciezka) => new URL(sciezka, BAZA).href;

export const MODULY = {
  przegladarka: {
    sciezka: 'silnik/przegladarka.js',
    nazwa: 'Biblioteka reguł (poziomy 2 i 3)',
    niedostepny: 'Biblioteka reguł nie jest jeszcze dołączona, więc solver sprawdza tylko poziom 1.',
  },
  klientModelu: {
    sciezka: 'rozbior/klient-modelu.js',
    nazwa: 'Klient modelu językowego',
    niedostepny: 'Klient modelu językowego nie jest jeszcze dołączony do tej wersji aplikacji.',
  },
  rozbierz: {
    sciezka: 'rozbior/rozbierz.js',
    nazwa: 'Rozbiór pisma przez model',
    niedostepny: 'Rozbiór przez model nie jest jeszcze dołączony; wklej rozbiór albo wczytaj przykład.',
  },
  anonimizacja: {
    sciezka: 'rozbior/anonimizacja.js',
    nazwa: 'Anonimizacja',
    niedostepny: 'Moduł anonimizacji nie jest jeszcze dołączony, więc aplikacja nie wykrywa danych osobowych.',
  },
  wczytaj: {
    sciezka: 'rozbior/wczytaj.js',
    nazwa: 'Odczyt plików DOCX i PDF',
    niedostepny: 'Odczyt plików DOCX i PDF nie jest jeszcze dołączony; pliki TXT i MD działają, resztę wklej jako tekst.',
  },
  naDzien: {
    sciezka: 'prawo/na-dzien.js',
    nazwa: 'Brzmienie przepisu na dzień',
    niedostepny: 'Brzmienie przepisu na dzień zdarzenia nie jest jeszcze dołączone; kontrola czyta najnowszy tekst jednolity.',
  },
  formalne: {
    sciezka: 'formalne/sprawdz.js',
    nazwa: 'Kontrole formalne',
    niedostepny: 'Kontrole formalne (terminy, opłaty, właściwość) nie są jeszcze dołączone do tej wersji aplikacji.',
  },
  pola: {
    sciezka: 'formalne/pola.js',
    nazwa: 'Formularz metryki pisma',
    niedostepny: 'Formularz metryki pisma nie jest jeszcze dołączony do tej wersji aplikacji.',
  },
};

/** Pliki, które warto mieć offline, choć mogą jeszcze nie istnieć. Service worker ignoruje brakujące. */
export const PLIKI_OPCJONALNE = [
  ...Object.values(MODULY).map((m) => m.sciezka),
  'przyklady/indeks.json',
  'przyklady/apelacja.json',
  'przyklady/pozew.json',
  'przyklady/odpowiedz-na-pozew.json',
  // moduły pomocnicze, które zapowiedzieli wykonawcy; dopisz tu każdy nowy plik
  // z katalogów rozbior/, formalne/, biblioteka/ i przyklady/typy/
];

export class Niedostepny extends Error {}

const zaladowane = new Map();

/** Moduł albo null, gdy go nie ma (404, offline bez kopii, błąd w module). */
export function zaladuj(nazwa) {
  if (!zaladowane.has(nazwa)) {
    zaladowane.set(nazwa, import(adres(MODULY[nazwa].sciezka)).catch((e) => {
      console.info(`Solverito: moduł ${MODULY[nazwa].sciezka} niedostępny (${e.message}).`);
      return null;
    }));
  }
  return zaladowane.get(nazwa);
}

/** { nazwa: true/false } dla wszystkich modułów opcjonalnych. */
export async function dostepnosc() {
  const wynik = {};
  await Promise.all(Object.keys(MODULY).map(async (n) => { wynik[n] = !!(await zaladuj(n)); }));
  await wczytajDostawcow();
  wynik.model = wynik.klientModelu && wynik.rozbierz;
  wynik.formularzFormalny = wynik.formalne && wynik.pola;
  return wynik;
}

/** Pliki do zapamiętania offline: lista stała plus przykłady wymienione w indeksie. */
export async function plikiDoPamieci() {
  const pliki = new Set(PLIKI_OPCJONALNE);
  for (const p of await listaPrzykladow()) pliki.add(`przyklady/${p.plik}`);
  return [...pliki];
}

// ---------------------------------------------------------------- solver

let zasoby = null;

async function zasobySilnika() {
  zasoby ??= (async () => {
    const p = await zaladuj('przegladarka');
    if (p?.wczytajZasoby) {
      try {
        const z = await p.wczytajZasoby({ fetch: globalThis.fetch.bind(globalThis), baza: BAZA.href });
        return { reguly: z.reguly, biblioteka: z.biblioteka, rozszerzony: true };
      } catch (e) {
        console.warn('Solverito: nie udało się wczytać biblioteki reguł, sprawdzam poziom 1.', e);
      }
    }
    const odp = await fetch(adres('silnik/poziom1.lp'));
    if (!odp.ok) throw new Error(`Nie udało się wczytać reguł solvera (odpowiedź ${odp.status}).`);
    return { reguly: await odp.text(), biblioteka: undefined, rozszerzony: false };
  })();
  zasoby.catch(() => { zasoby = null; });
  return zasoby;
}

/** Wynik silnika dla rozbioru: { poprawny, bledy, stany, usterki, zalozenia, stanyWezlow, scenariusze? }. */
export async function sprawdzRozbior(rozbior) {
  const { reguly, biblioteka, rozszerzony } = await zasobySilnika();
  const opcje = { reguly, uruchom: async (program) => atomyZModelu(await clingo.run(program, 0)) };
  if (biblioteka !== undefined) opcje.biblioteka = biblioteka;
  const wynik = await sprawdz(rozbior, opcje);
  delete wynik.atomy; // duże i niepotrzebne w zapisie sprawy
  return { ...wynik, rozszerzony };
}

// ---------------------------------------------------------------- przepisy

/** Ładowanie pdf.js na żądanie (akty publikowane tylko w PDF, pliki PDF pism). */
export async function ladujPdfjs() {
  const modul = await import(adres('vendor/pdfjs/pdf.min.mjs'));
  modul.GlobalWorkerOptions.workerSrc = adres('vendor/pdfjs/pdf.worker.min.mjs');
  return { modul, opcje: {} };
}

let przepisyObietnica = null;

/** { klient, kontrolujPowolania, brzmienieNaDzien | null, naDzien: boolean }. */
export function przepisy() {
  przepisyObietnica ??= (async () => {
    const klient = utworzKlienta({ pdfjs: ladujPdfjs });
    const { sprawdzStan } = utworzSprawdzanieStanu(klient);
    const nd = await zaladuj('naDzien');
    let brzmienieNaDzien = null;
    if (nd?.utworzBrzmienieNaDzien) {
      try { brzmienieNaDzien = nd.utworzBrzmienieNaDzien({ klient, sprawdzStan }); } catch (e) { console.warn(e); }
    }
    const kontrolujPowolania = utworzKontrolePowolan(brzmienieNaDzien ? { klient, sprawdzStan, brzmienieNaDzien } : { klient, sprawdzStan });
    return { klient, kontrolujPowolania, brzmienieNaDzien, naDzien: !!brzmienieNaDzien };
  })();
  return przepisyObietnica;
}

// ---------------------------------------------------------------- model językowy

/**
 * Dostawcy modelu. Gdy rozbior/klient-modelu.js eksportuje DOSTAWCY i czyLokalny(adres), używamy ich;
 * do tego czasu ta sama lista wpisana awaryjnie. Pierwszy dostawca jest domyślny: model lokalny,
 * żeby pismo nie wychodziło z komputera.
 */
export const DOSTAWCY_AWARYJNI = [
  {
    id: 'ollama',
    nazwa: 'Lokalnie (Ollama, na tym komputerze)',
    adres: 'http://localhost:11434/v1',
    wymagaKlucza: false,
    lokalny: true,
    model: '',
    uwagi: 'Model działa na tym komputerze (Ollama), więc pismo zostaje na urządzeniu. Telefon nie uruchomi takiego modelu: ten tryb działa tylko na komputerze z zainstalowaną Ollamą.',
  },
  {
    id: 'groq',
    nazwa: 'Groq (zewnętrzny serwer)',
    adres: 'https://api.groq.com/openai/v1',
    wymagaKlucza: true,
    lokalny: false,
    model: '',
    uwagi: 'Tekst po anonimizacji trafia na serwery Groq. Klucz tworzysz na console.groq.com/keys.',
  },
  {
    id: 'wlasny',
    nazwa: 'Inny adres zgodny z OpenAI',
    adres: '',
    wymagaKlucza: true,
    lokalny: false,
    model: '',
    uwagi: 'Dowolna usługa z API zgodnym z OpenAI. Adres lokalny (localhost) jest traktowany jak model na tym komputerze.',
  },
];

function czyLokalnyAwaryjnie(adres) {
  try {
    const h = new URL(adres).hostname.replace(/^\[|\]$/g, '');
    return h === 'localhost' || h === '::1' || /^127\./.test(h) || h.endsWith('.localhost');
  } catch {
    return false;
  }
}

let dostawcyModulu = null;
let czyLokalnyModulu = null;

/** Ładuje listę dostawców z modułu klienta modelu (wywoływane przy starcie, w dostepnosc()). */
async function wczytajDostawcow() {
  const km = await zaladuj('klientModelu');
  if (Array.isArray(km?.DOSTAWCY) && km.DOSTAWCY.length) dostawcyModulu = km.DOSTAWCY;
  if (typeof km?.czyLokalny === 'function') czyLokalnyModulu = km.czyLokalny;
}

export const dostawcy = () => dostawcyModulu ?? DOSTAWCY_AWARYJNI;

export function czyLokalny(adres) {
  if (czyLokalnyModulu) {
    try { return !!czyLokalnyModulu(adres); } catch { /* niżej wersja awaryjna */ }
  }
  return czyLokalnyAwaryjnie(adres);
}

/** Dostawca z ustawień: { ...dostawca, adres, lokalny, wymagaKlucza } dla bieżącego adresu. */
export function dostawcaZUstawien(u) {
  const lista = dostawcy();
  const d = lista.find((x) => x.id === u.dostawca) ?? lista.find((x) => x.adres && x.adres === u.adres) ?? lista.find((x) => x.id === 'wlasny') ?? lista.at(-1);
  const adres = u.adres || d?.adres || '';
  const lokalny = czyLokalny(adres);
  let host = '';
  try { host = new URL(adres).host; } catch { /* zły adres */ }
  return { ...d, adres, host, lokalny, wymagaKlucza: lokalny ? false : (d?.wymagaKlucza ?? true) };
}

/**
 * Rozbiór pisma modelem. `ustawienia` z web/stan.js, `dokumenty` po anonimizacji.
 * Rzuca Niedostepny, gdy brakuje modułów.
 */
export async function rozbierzModelem({ ustawienia, tekst, typ, dokumenty, postep }) {
  const [km, rz] = await Promise.all([zaladuj('klientModelu'), zaladuj('rozbierz')]);
  if (!km?.utworzKlientaModelu) throw new Niedostepny(MODULY.klientModelu.niedostepny);
  if (!rz?.rozbierzPismo) throw new Niedostepny(MODULY.rozbierz.niedostepny);
  const d = dostawcaZUstawien(ustawienia);
  const opcje = { klucz: ustawienia.klucz ?? '', fetch: globalThis.fetch.bind(globalThis) };
  if (d.adres) opcje.adres = d.adres;
  const model = ustawienia.model || d.model;
  if (model) opcje.model = model;
  const klientModelu = km.utworzKlientaModelu(opcje);
  return rz.rozbierzPismo({ tekst, typ, dokumenty, klientModelu, maxProb: Number(ustawienia.maxProb) || 3, postep });
}

/** Opis kroku postępu, cokolwiek moduł rozbioru przekaże (napis albo obiekt). */
export function opisPostepu(p) {
  if (p === null || p === undefined) return { tekst: '' };
  if (typeof p === 'string') return { tekst: p };
  const tekst = p.opis ?? p.komunikat ?? p.etap ?? p.tekst ?? JSON.stringify(p);
  const proba = p.proba ?? p.nrProby ?? null;
  const z = p.maxProb ?? p.z ?? p.proby ?? null;
  return { tekst: String(tekst), proba, z: typeof z === 'number' ? z : null };
}

export const liczbaProb = (proby) => (Array.isArray(proby) ? proby.length : typeof proby === 'number' ? proby : null);

// ---------------------------------------------------------------- anonimizacja

const GRANICA = '\n\n=====SOLVERITO-GRANICA-DOKUMENTU=====\n\n';

export const anonimizacja = () => zaladuj('anonimizacja');

/**
 * Anonimizacja kilku tekstów naraz, żeby ta sama osoba miała ten sam znacznik w piśmie i w dokumentach.
 * Zwraca { teksty, mapa }. Gdy modułu nie ma, zwraca null.
 */
export async function anonimizujTeksty(teksty, nazwy) {
  const m = await anonimizacja();
  if (!m?.anonimizuj) return null;
  const razem = m.anonimizuj(teksty.join(GRANICA), { nazwy });
  const czesci = razem.tekst.split(GRANICA);
  if (czesci.length === teksty.length) return { teksty: czesci, mapa: razem.mapa ?? [] };
  // granica uległa zmianie: anonimizujemy osobno i łączymy mapy (znaczniki mogą się wtedy powtarzać)
  const mapa = [];
  const wynik = teksty.map((t) => {
    const r = m.anonimizuj(t, { nazwy });
    mapa.push(...(r.mapa ?? []));
    return r.tekst;
  });
  return { teksty: wynik, mapa };
}

/** Przywrócenie prawdziwych wartości w tekście z modelu (do pokazania prawnikowi i do raportu). */
let przywracanie = null;
anonimizacja().then((m) => { przywracanie = m?.przywroc ?? null; });

export function przywroc(wartosc, mapa) {
  if (!mapa?.length || typeof wartosc !== 'string') return wartosc;
  if (przywracanie) {
    try { return przywracanie(wartosc, mapa); } catch { /* niżej prosta zamiana */ }
  }
  let w = wartosc;
  for (const { znacznik, wartosc: v } of mapa) if (znacznik) w = w.split(znacznik).join(v);
  return w;
}

// ---------------------------------------------------------------- pliki

/** Tekst z pliku wybranego przez użytkownika (File). */
export async function tekstZPliku(plik) {
  const bajty = new Uint8Array(await plik.arrayBuffer());
  const m = await zaladuj('wczytaj');
  if (m?.tekstZPliku) return m.tekstZPliku(plik.name, bajty, { pdfjs: ladujPdfjs });
  if (/\.(txt|md|markdown)$/i.test(plik.name) || (plik.type ?? '').startsWith('text/')) return new TextDecoder('utf-8').decode(bajty);
  throw new Niedostepny(MODULY.wczytaj.niedostepny);
}

// ---------------------------------------------------------------- kontrole formalne

/** { pola: POLA_METRYKI | null, sprawdzFormalne | null }. */
export async function formalne() {
  const [p, s] = await Promise.all([zaladuj('pola'), zaladuj('formalne')]);
  return { pola: Array.isArray(p?.POLA_METRYKI) ? p.POLA_METRYKI : null, sprawdzFormalne: s?.sprawdzFormalne ?? null };
}

/** Pola metryki właściwe dla typu pisma (pole bez listy `dotyczy` dotyczy wszystkich typów). */
export function polaDlaTypu(pola, typ) {
  return (pola ?? []).filter((p) => !p.dotyczy?.length || !typ || p.dotyczy.includes(typ));
}

// ---------------------------------------------------------------- przykłady i typy pism

export const PRZYKLADY_ZNANE = [
  { plik: 'apelacja.json', tytul: 'Apelacja od wyroku oddalającego powództwo', typ: 'apelacja', procedura: 'cywilna', schematy: ['kontrola'] },
  { plik: 'pozew.json', tytul: 'Pozew podwykonawcy o zapłatę', typ: 'pozew', procedura: 'cywilna', schematy: ['roszczenie'] },
  { plik: 'odpowiedz-na-pozew.json', tytul: 'Odpowiedź na pozew o zapłatę', typ: 'odpowiedz_na_pozew', procedura: 'cywilna', schematy: ['obrona', 'roszczenie'] },
];

let przykladyObietnica = null;

export function listaPrzykladow() {
  przykladyObietnica ??= (async () => {
    try {
      const odp = await fetch(adres('przyklady/indeks.json'));
      if (odp.ok) {
        const l = await odp.json();
        if (Array.isArray(l) && l.length && l.every((p) => typeof p.plik === 'string')) return l;
      }
    } catch { /* brak indeksu */ }
    return PRZYKLADY_ZNANE;
  })();
  return przykladyObietnica;
}

export async function wczytajPrzyklad(plik) {
  const odp = await fetch(adres(`przyklady/${plik}`));
  if (!odp.ok) throw new Error(`Nie udało się wczytać przykładu ${plik} (odpowiedź ${odp.status}).`);
  return odp.json();
}

export const TYPY_PISM = [
  ['pozew', 'Pozew'],
  ['odpowiedz_na_pozew', 'Odpowiedź na pozew'],
  ['pismo_przygotowawcze', 'Pismo przygotowawcze'],
  ['apelacja', 'Apelacja'],
  ['zazalenie', 'Zażalenie'],
  ['sprzeciw_od_nakazu', 'Sprzeciw od nakazu zapłaty'],
  ['sprzeciw_od_wyroku_zaocznego', 'Sprzeciw od wyroku zaocznego'],
  ['skarga_kasacyjna', 'Skarga kasacyjna'],
  ['wniosek', 'Wniosek'],
  ['wniosek_o_zabezpieczenie', 'Wniosek o zabezpieczenie'],
  ['odwolanie', 'Odwołanie od decyzji'],
  ['skarga_do_wsa', 'Skarga do sądu administracyjnego'],
  ['inne', 'Inne pismo'],
];

export function nazwaTypu(typ) {
  const znany = TYPY_PISM.find(([id]) => id === typ);
  if (znany) return znany[1];
  const t = String(typ ?? '').replace(/_/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

/** Typy pism: lista podstawowa uzupełniona o typy z przykładów i z formularza metryki. */
export async function typyPism() {
  const ids = new Set(TYPY_PISM.map(([id]) => id));
  const dodatkowe = [];
  const dodaj = (t) => { if (t && !ids.has(t)) { ids.add(t); dodatkowe.push([t, nazwaTypu(t)]); } };
  for (const p of await listaPrzykladow()) dodaj(p.typ);
  const { pola } = await formalne();
  for (const p of pola ?? []) for (const t of p.dotyczy ?? []) dodaj(t);
  const inne = TYPY_PISM.at(-1);
  return [...TYPY_PISM.slice(0, -1), ...dodatkowe, inne];
}

// ---------------------------------------------------------------- słowniki etykiet

export const ETYKIETY_ROL = { sad: 'Orzeczenie sądu lub organu', przeciwnik: 'Pismo przeciwnika', wlasne: 'Własne wcześniejsze pismo', zalacznik: 'Załącznik' };
export const ETYKIETY_RODZAJOW = {
  zadanie: 'Żądanie', rozstrzygniecie: 'Rozstrzygnięcie', regula: 'Reguła', przeslanka: 'Przesłanka', twierdzenie: 'Twierdzenie',
  oparcie: 'Oparcie', atak: 'Atak', ocena: 'Ocena sądu', odeslanie: 'Odesłanie',
};
export const ETYKIETY_RODZAJOW_MN = {
  zadanie: 'Żądania', rozstrzygniecie: 'Rozstrzygnięcia', regula: 'Reguły', przeslanka: 'Przesłanki', twierdzenie: 'Twierdzenia',
  oparcie: 'Oparcia (dowody i inne)', atak: 'Ataki i zarzuty', ocena: 'Oceny sądu', odeslanie: 'Odesłania',
};
export const ETYKIETY_TYPOW_ATAKU = { zaprzeczenie: 'zaprzeczenie', zarzut: 'zarzut', uchybienie: 'zarzut uchybienia', wykladnia: 'spór o wykładnię' };
export const ETYKIETY_TYPOW_OPARCIA = { dowod: 'dowód', przyznanie: 'przyznanie', brak_zaprzeczenia: 'brak zaprzeczenia', domniemanie: 'domniemanie', fakt_powszechnie_znany: 'fakt powszechnie znany' };
export const ETYKIETY_STATUSU_REGULY = { z_pisma: 'z pisma', niezweryfikowana: 'niezweryfikowana', zweryfikowana: 'zweryfikowana' };
export const ETYKIETY_WAG = { usterka: 'Usterki', ostrzezenie: 'Ostrzeżenia', uwaga: 'Uwagi' };
export const ETYKIETY_WAGI = { usterka: 'usterka', ostrzezenie: 'ostrzeżenie', uwaga: 'uwaga' };
export const ETYKIETY_STANU = {
  zamkniete: 'zamknięte', otwarte: 'otwarte', zalezy_od_oceny: 'zależy od oceny', niezweryfikowane: 'niezweryfikowane',
  otwarty: 'otwarty', podwazony: 'podważony', stoi: 'stoi', upada: 'upada',
};
