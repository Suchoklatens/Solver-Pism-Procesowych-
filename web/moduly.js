// Jedno miejsce z wiedzą o modułach, z których korzysta interfejs.
//
// Moduły spoza web/ są ładowane dynamicznie spod ścieżek z MODULY. Gdy któregoś nie ma (stara kopia offline,
// błąd w module), interfejs pokazuje funkcję jako niedostępną z jednym zdaniem wyjaśnienia i działa dalej.
//
// Interfejsy modułów (stan na 4 grudnia 2026 r., po scaleniu strumieni):
// - silnik/przegladarka.js: wczytajZasoby({ fetch }) -> { reguly: { 'poziom1.lp', … }, biblioteka: { indeks, podstawy } }
//   (ścieżki liczone względem silnik/); sprawdz(rozbior, { reguly, biblioteka, uruchom }) -> wynik z polami
//   scenariusze, poziomy; usterki mają poziom, poprawka, zrodlo (tablica źródeł), oparte_na_niezweryfikowanej.
//   Status podstawy inny niż „zweryfikowana” oznacza wynik jako niezweryfikowany (silnik/biblioteka.js, wynik.js).
// - rozbior/klient-modelu.js: utworzKlientaModelu({ klucz, adres, model, fetch }), DOSTAWCY, czyLokalny(adres).
// - rozbior/rozbierz.js: rozbierzPismo({ tekst, typ, dokumenty, klientModelu, maxProb, postep, biblioteka })
//   -> { rozbior, poprawny, bledy, proby, ostrzezenia }; postep dostaje napis; id pisma to zawsze „pismo”.
// - rozbior/anonimizacja.js: znajdzDane, kandydaciNaNazwy, anonimizuj, anonimizujWiele(teksty, { nazwy }), anonimizujSprawe(sprawa, { nazwy })
//   -> { teksty, mapa }, przywroc(wartosc | obiekt, mapa).
// - rozbior/cytaty.js: przypnijCytaty(rozbior, { idDokumentu: tekst }) -> { bledy, ostrzezenia } (liczy fragment.od/do).
// - rozbior/sam-model.js: ocenSamymModelem({ tekst, dokumenty, klientModelu }), zestawienie(usterkiSolvera, usterkiModelu, { rozbior }).
// - rozbior/wczytaj.js: tekstZPliku(nazwa, bajty, { pdfjs }).
// - prawo/na-dzien.js: utworzBrzmienieNaDzien({ klient, sprawdzStan }) -> brzmienieNaDzien(akt, numer, dzien).
// - formalne/sprawdz.js: sprawdzFormalne({ typ, metryka, tekst, naDzien }); formalne/pola.js: POLA_METRYKI, TYPY_PISM.
// - przyklady/indeks.json: [{ plik, tytul, typ, procedura, schematy }].
//
// Pojedynek (docs/notatki/kontrakty-pojedynek.md):
// - sprawa/sprawa.js: nowaSprawa, dodajPismo, migruj, zbudujMape(sprawa, { tylkoZatwierdzone, doPisma }),
//   kontekstDlaPisma(sprawa, pismoId), zapiszDoPliku(sprawa) -> tekst, wczytajZPliku(tekst) -> sprawa, POLA_ODWOLAN.
// - silnik/pojedynek.js: sprawdzMape(mapa, { reguly, biblioteka, uruchom, doPisma }) -> RaportRundy,
//   rozbiorDlaPisma(mapa, pismoId) -> rozbiór do kontroli jednego pisma (gdy brak: web/pojedynek.js, rzutNaPismo).
// - rozbior/w-sprawie.js: rozbierzWSprawie({ tekst, pismo, kontekst, klientModelu, biblioteka, maxProb, postep }).
// - rozbior/fakty.js: wyciagnijFakty({ dokumenty, klientModelu, maxProb, postep, numerOd }) -> { fakty, bledy, proby },
//   przypnijFakty(fakty, dokumenty).
//
// Lista plików do pracy offline nie jest tutaj: wytwarza ją narzedzia/lista-plikow.js do web/pliki.json,
// a test/web-pliki.test.js pilnuje, żeby ścieżki z MODULY na niej były.

import clingo from '../vendor/clingo-wasm/index.web.js';
import { sprawdz, atomyZModelu } from '../silnik/sprawdz.js';
import { utworzKlienta } from '../prawo/eli.js';
import { utworzSprawdzanieStanu } from '../prawo/stan-tekstu.js';
import { utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';
import { Problem } from '../prawo/adresy.js';
import { AKTY } from '../prawo/akty.js';
import {
  RODZAJE, ROLE, TYPY_ATAKU, TYPY_OPARCIA, WNIOSKI, PODSTAWY_UCHYLENIA, waliduj, dokumentWezla,
} from '../silnik/walidacja.js';
import { listaTypow, nazwaTypu, typFormalny } from './typy.js';

export {
  AKTY, Problem, RODZAJE, ROLE, TYPY_ATAKU, TYPY_OPARCIA, WNIOSKI, PODSTAWY_UCHYLENIA, waliduj, dokumentWezla, nazwaTypu, typFormalny,
};

const BAZA = new URL('../', import.meta.url);
const adres = (sciezka) => new URL(sciezka, BAZA).href;

export const MODULY = {
  przegladarka: {
    sciezka: 'silnik/przegladarka.js',
    nazwa: 'Biblioteka podstaw prawnych (poziomy 2 i 3)',
    niedostepny: 'Biblioteka podstaw prawnych jest niedostępna, więc solver sprawdza tylko poziom 1.',
  },
  klientModelu: {
    sciezka: 'rozbior/klient-modelu.js',
    nazwa: 'Klient modelu językowego',
    niedostepny: 'Klient modelu językowego jest niedostępny w tej kopii aplikacji.',
  },
  rozbierz: {
    sciezka: 'rozbior/rozbierz.js',
    nazwa: 'Rozbiór pisma przez model',
    niedostepny: 'Rozbiór przez model jest niedostępny; wklej rozbiór albo wczytaj przykład.',
  },
  anonimizacja: {
    sciezka: 'rozbior/anonimizacja.js',
    nazwa: 'Anonimizacja',
    niedostepny: 'Moduł anonimizacji jest niedostępny, więc aplikacja nie wykrywa danych osobowych.',
  },
  cytaty: {
    sciezka: 'rozbior/cytaty.js',
    nazwa: 'Przypinanie cytatów do tekstu',
    niedostepny: 'Moduł cytatów jest niedostępny; po anonimizacji pozycje fragmentów mogą się nie zgadzać z tekstem.',
  },
  samModel: {
    sciezka: 'rozbior/sam-model.js',
    nazwa: 'Porównanie „solver kontra sam model”',
    niedostepny: 'Porównanie z samym modelem jest niedostępne w tej kopii aplikacji.',
  },
  wczytaj: {
    sciezka: 'rozbior/wczytaj.js',
    nazwa: 'Odczyt plików DOCX i PDF',
    niedostepny: 'Odczyt plików DOCX i PDF jest niedostępny; pliki TXT i MD działają, resztę wklej jako tekst.',
  },
  naDzien: {
    sciezka: 'prawo/na-dzien.js',
    nazwa: 'Brzmienie przepisu na dzień',
    niedostepny: 'Brzmienie przepisu na dzień zdarzenia jest niedostępne; kontrola czyta najnowszy tekst jednolity.',
  },
  formalne: {
    sciezka: 'formalne/sprawdz.js',
    nazwa: 'Kontrole formalne',
    niedostepny: 'Kontrole formalne (elementy pisma, opłata, termin) są niedostępne w tej kopii aplikacji.',
  },
  pola: {
    sciezka: 'formalne/pola.js',
    nazwa: 'Formularz metryki pisma',
    niedostepny: 'Formularz metryki pisma jest niedostępny w tej kopii aplikacji.',
  },
  sprawa: {
    sciezka: 'sprawa/sprawa.js',
    nazwa: 'Sprawa z wieloma pismami (mapa sporu, plik sprawy)',
    niedostepny: 'Moduł sprawy jest niedostępny: działa sprawdzanie pojedynczego pisma, bez mapy sporu i pliku sprawy.',
  },
  pojedynek: {
    sciezka: 'silnik/pojedynek.js',
    nazwa: 'Raport rundy (pojedynek pism)',
    niedostepny: 'Silnik pojedynku nie jest jeszcze dołączony, więc raportu rundy nie da się policzyć.',
  },
  wSprawie: {
    sciezka: 'rozbior/w-sprawie.js',
    nazwa: 'Rozbiór pisma w kontekście sprawy',
    niedostepny: 'Rozbiór w kontekście sprawy nie jest jeszcze dołączony; model rozkłada pismo jak pojedyncze.',
  },
  fakty: {
    sciezka: 'rozbior/fakty.js',
    nazwa: 'Wyciąganie faktów z dokumentów',
    niedostepny: 'Wyciąganie faktów modelem nie jest jeszcze dołączone; fakty można wpisać ręcznie.',
  },
};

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

/** { nazwa: true/false } dla wszystkich modułów; przy okazji wczytuje dostawców modelu i funkcję przywracania. */
export async function dostepnosc() {
  const wynik = {};
  await Promise.all(Object.keys(MODULY).map(async (n) => { wynik[n] = !!(await zaladuj(n)); }));
  await wczytajDostawcow();
  przywracanie = (await zaladuj('anonimizacja'))?.przywroc ?? null;
  wynik.model = wynik.klientModelu && wynik.rozbierz;
  wynik.formularzFormalny = wynik.formalne && wynik.pola;
  try { wynik.biblioteka = !!(await biblioteka()); } catch { wynik.biblioteka = false; }
  return wynik;
}

// ---------------------------------------------------------------- solver i biblioteka

const KLUCZ_ZATWIERDZEN = 'solverito.biblioteka';
let zasoby = null;

function zasobySilnika() {
  zasoby ??= (async () => {
    const p = await zaladuj('przegladarka');
    if (p?.wczytajZasoby) {
      try {
        const z = await p.wczytajZasoby({ fetch: globalThis.fetch.bind(globalThis) });
        return { reguly: z.reguly, biblioteka: z.biblioteka };
      } catch (e) {
        console.warn('Solverito: nie udało się wczytać biblioteki podstaw prawnych, sprawdzam poziom 1.', e);
      }
    }
    const odp = await fetch(adres('silnik/poziom1.lp'));
    if (!odp.ok) throw new Error(`Nie udało się wczytać reguł solvera (odpowiedź ${odp.status}).`);
    return { reguly: await odp.text(), biblioteka: null };
  })();
  zasoby.catch(() => { zasoby = null; });
  return zasoby;
}

/** Podstawy zatwierdzone przez prawnika na tym urządzeniu: { id: { kiedy } }. */
export function zatwierdzonePodstawy() {
  try {
    const z = JSON.parse(localStorage.getItem(KLUCZ_ZATWIERDZEN) ?? '{}');
    return z && typeof z === 'object' ? z : {};
  } catch {
    return {};
  }
}

/** Zatwierdza podstawę lokalnie albo cofa zatwierdzenie. Zwraca false, gdy zapis się nie udał. */
export function zatwierdzPodstawe(id, zatwierdzona) {
  const z = zatwierdzonePodstawy();
  if (zatwierdzona) z[id] = { kiedy: new Date().toISOString() }; else delete z[id];
  try {
    localStorage.setItem(KLUCZ_ZATWIERDZEN, JSON.stringify(z));
    return true;
  } catch {
    return false;
  }
}

/**
 * Biblioteka w postaci dla interfejsu: kopia plików z biblioteka/, w której podstawy zatwierdzone lokalnie
 * mają status „zweryfikowana” (silnik oznacza wynik jako niezweryfikowany dla każdego innego statusu).
 * Pola `statusZPliku` i `zatwierdzonaLokalnie` są pomocnicze. Null, gdy biblioteki nie ma.
 */
export async function biblioteka() {
  const { biblioteka: surowa } = await zasobySilnika();
  if (!surowa) return null;
  const lokalne = zatwierdzonePodstawy();
  const podstawy = {};
  for (const [id, p] of Object.entries(surowa.podstawy ?? {})) {
    podstawy[id] = { ...p, statusZPliku: p.status, zatwierdzonaLokalnie: lokalne[id]?.kiedy ?? null, status: lokalne[id] ? 'zweryfikowana' : p.status };
  }
  return { indeks: surowa.indeks, podstawy };
}

// pola pomocnicze nie należą do formatu podstawy; silnik i model dostają czystą kopię
function dlaSilnika(bib) {
  if (!bib) return null;
  return { indeks: bib.indeks, podstawy: Object.fromEntries(Object.entries(bib.podstawy).map(([id, { statusZPliku, zatwierdzonaLokalnie, ...p }]) => [id, p])) };
}

const uruchomClingo = async (program, liczbaModeli = 0) => atomyZModelu(await clingo.run(program, liczbaModeli));

/** Reguły, biblioteka (z lokalnymi zatwierdzeniami) i uruchamianie clingo: to, czego potrzebuje sprawdzMape. */
export async function zasobyPojedynku() {
  const { reguly } = await zasobySilnika();
  const bib = dlaSilnika(await biblioteka());
  return { reguly, ...(bib ? { biblioteka: bib } : {}), uruchom: uruchomClingo };
}

/** Wynik silnika dla rozbioru: { poprawny, bledy, stany, usterki, zalozenia, stanyWezlow, scenariusze, poziomy }. */
export async function sprawdzRozbior(rozbior) {
  const { reguly } = await zasobySilnika();
  const bib = dlaSilnika(await biblioteka());
  const wynik = await sprawdz(rozbior, { reguly, ...(bib ? { biblioteka: bib } : {}), uruchom: uruchomClingo });
  delete wynik.atomy; // duże i niepotrzebne w zapisie sprawy
  wynik.poziomy ??= [1];
  return wynik;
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
    // odstęp między zapytaniami: brzmienie na dzień pyta API kilkanaście razy, a API odpowiada 503 przy serii
    const klient = utworzKlienta({ pdfjs: ladujPdfjs, odstepMs: 400 });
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
 * Dostawcy modelu z rozbior/klient-modelu.js (DOSTAWCY, czyLokalny). Lista awaryjna jest używana tylko wtedy,
 * gdy modułu nie da się wczytać. Pierwszy dostawca jest domyślny: model lokalny, żeby pismo nie wychodziło z komputera.
 */
export const DOSTAWCY_AWARYJNI = [
  {
    id: 'ollama',
    nazwa: 'Lokalnie (Ollama, na tym komputerze)',
    adres: 'http://localhost:11434/v1',
    wymagaKlucza: false,
    lokalny: true,
    // polski model Bielik (SpeakLeash); pobranie: ollama pull SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M
    model: 'SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M',
    uwagi: 'Pismo nie wychodzi z komputera. Wymaga zainstalowanej Ollama i pobranego modelu (polski Bielik); na telefonie nie zadziała.',
  },
  {
    id: 'gemini',
    nazwa: 'Gemini, Google (serwer zewnętrzny, darmowy limit)',
    adres: 'https://generativelanguage.googleapis.com/v1beta/openai',
    wymagaKlucza: true,
    lokalny: false,
    model: '',
    uwagi: 'Pismo po anonimizacji trafia na serwery Google. Darmowy klucz API: aistudio.google.com.',
  },
  {
    id: 'groq',
    nazwa: 'Groq (serwer zewnętrzny)',
    adres: 'https://api.groq.com/openai/v1',
    wymagaKlucza: true,
    lokalny: false,
    model: '',
    uwagi: 'Pismo po anonimizacji trafia na serwer Groq. Potrzebny klucz API.',
  },
  {
    id: 'mistral-eu',
    nazwa: 'Mistral (serwer zewnętrzny w UE, płatny)',
    adres: 'https://api.eu.mistral.ai/v1',
    wymagaKlucza: true,
    lokalny: false,
    model: '',
    uwagi: 'Pismo po anonimizacji trafia na serwer Mistral w Unii Europejskiej. Potrzebny klucz API.',
  },
  {
    id: 'wlasny',
    nazwa: 'Inny dostawca zgodny z OpenAI',
    adres: '',
    wymagaKlucza: false,
    lokalny: false,
    model: '',
    uwagi: 'Adres kończący się na /v1 i nazwa modelu u tego dostawcy. Przy serwerze zewnętrznym pismo po anonimizacji trafia na ten serwer.',
  },
];

function czyLokalnyAwaryjnie(a) {
  try {
    const h = new URL(a).hostname.replace(/^\[|\]$/g, '');
    return h === 'localhost' || h === '::1' || /^127\./.test(h) || h.endsWith('.localhost');
  } catch {
    return false;
  }
}

let dostawcyModulu = null;
let czyLokalnyModulu = null;

async function wczytajDostawcow() {
  const km = await zaladuj('klientModelu');
  if (Array.isArray(km?.DOSTAWCY) && km.DOSTAWCY.length) dostawcyModulu = km.DOSTAWCY;
  if (typeof km?.czyLokalny === 'function') czyLokalnyModulu = km.czyLokalny;
}

export const dostawcy = () => dostawcyModulu ?? DOSTAWCY_AWARYJNI;

export function czyLokalny(a) {
  if (czyLokalnyModulu) {
    try { return !!czyLokalnyModulu(a); } catch { /* niżej wersja awaryjna */ }
  }
  return czyLokalnyAwaryjnie(a);
}

/** Dostawca z ustawień: { ...dostawca, adres, host, lokalny, wymagaKlucza } dla bieżącego adresu. */
export function dostawcaZUstawien(u) {
  const lista = dostawcy();
  const d = lista.find((x) => x.id === u.dostawca) ?? lista.find((x) => x.adres && x.adres === u.adres) ?? lista.find((x) => x.id === 'wlasny') ?? lista.at(-1);
  const a = u.adres || d?.adres || '';
  const lokalny = czyLokalny(a);
  let host = '';
  try { host = new URL(a).host; } catch { /* zły adres */ }
  return { ...d, adres: a, host, lokalny, wymagaKlucza: lokalny ? false : !!d?.wymagaKlucza };
}

async function klientModelu(ustawienia) {
  const km = await zaladuj('klientModelu');
  if (!km?.utworzKlientaModelu) throw new Niedostepny(MODULY.klientModelu.niedostepny);
  const d = dostawcaZUstawien(ustawienia);
  const opcje = { fetch: globalThis.fetch.bind(globalThis) };
  if (ustawienia.klucz) opcje.klucz = ustawienia.klucz;
  if (d.adres) opcje.adres = d.adres;
  const model = ustawienia.model || d.model; // puste w ustawieniach: model dostawcy z listy, a bez niego domyślny klienta
  if (model) opcje.model = model;
  return km.utworzKlientaModelu(opcje);
}

/**
 * Teksty sprawy przygotowane dla modelu. Przy anonimizacji wszystkie teksty dostają jedną mapę znaczników
 * (anonimizujWiele), więc ta sama osoba ma ten sam znacznik w piśmie i w dokumentach.
 * @param {{ tekst: string, dokumenty: { id, rola, tytul, tekst }[], nazwy: string[], anonimizuj: boolean }} o
 * @returns {Promise<{ tekst, dokumenty, mapa, anonimizowane }>}
 */
export async function przygotujTeksty({ tekst, dokumenty, nazwy = [], anonimizuj }) {
  const surowe = { tekst, dokumenty: dokumenty.map((d) => ({ ...d })), mapa: [], anonimizowane: false };
  if (!anonimizuj) return surowe;
  const m = await zaladuj('anonimizacja');
  if (!m?.anonimizuj) throw new Niedostepny(MODULY.anonimizacja.niedostepny);
  const teksty = [tekst, ...dokumenty.map((d) => d.tekst ?? '')];
  let wynik;
  if (m.anonimizujWiele) wynik = m.anonimizujWiele(teksty, { nazwy });
  else {
    // starsza wersja modułu: osobno, ze wspólną listą nazw (znaczniki mogą się wtedy różnić między tekstami)
    const mapa = [];
    wynik = { teksty: teksty.map((t) => { const r = m.anonimizuj(t, { nazwy }); mapa.push(...(r.mapa ?? [])); return r.tekst; }), mapa };
  }
  const [pismo, ...reszta] = wynik.teksty;
  return { tekst: pismo, dokumenty: dokumenty.map((d, i) => ({ ...d, tekst: reszta[i] })), mapa: wynik.mapa ?? [], anonimizowane: true };
}

/**
 * Cały obieg rozbioru: (anonimizacja) → model → przywrócenie danych → przypięcie cytatów do oryginalnych tekstów.
 * Zwrócony rozbiór zawiera prawdziwe dane i pozycje fragmentów w tekstach oryginalnych; zostaje na urządzeniu.
 */
export async function rozbierzSprawe({ ustawienia, tekst, typ, dokumenty, nazwy, anonimizuj, postep }) {
  const rz = await zaladuj('rozbierz');
  if (!rz?.rozbierzPismo) throw new Niedostepny(MODULY.rozbierz.niedostepny);
  const klient = await klientModelu(ustawienia);
  const wyslane = await przygotujTeksty({ tekst, dokumenty, nazwy, anonimizuj });
  const bib = dlaSilnika(await biblioteka().catch(() => null));
  const wynik = await rz.rozbierzPismo({
    tekst: wyslane.tekst,
    typ,
    dokumenty: wyslane.dokumenty,
    klientModelu: klient,
    maxProb: Number(ustawienia.maxProb) || 3,
    postep,
    ...(bib ? { biblioteka: bib } : {}),
  });
  let rozbior = wynik.rozbior;
  const bledy = [...(wynik.bledy ?? [])];
  const ostrzezenia = [...(wynik.ostrzezenia ?? [])];
  let bledyPoPrzywroceniu = 0;
  if (rozbior && wyslane.anonimizowane) {
    rozbior = przywroc(rozbior, wyslane.mapa);
    const cytaty = await zaladuj('cytaty');
    if (cytaty?.przypnijCytaty && rozbior?.pismo?.id) {
      // po przywróceniu danych pozycje trzeba policzyć od nowa, w tekstach oryginalnych
      const teksty = { [rozbior.pismo.id]: tekst };
      for (const d of dokumenty) if (typeof d.tekst === 'string' && d.tekst.trim()) teksty[d.id] = d.tekst;
      const po = cytaty.przypnijCytaty(rozbior, teksty);
      const znane = new Set(bledy.map((b) => `${b.wezel}|${b.kod}`));
      for (const b of po.bledy ?? []) {
        if (znane.has(`${b.wezel}|${b.kod}`)) continue;
        bledy.push({ ...b, opis: `Po przywróceniu danych: ${b.opis}` });
        bledyPoPrzywroceniu += 1;
      }
    } else {
      ostrzezenia.push(MODULY.cytaty.niedostepny);
    }
  }
  return {
    rozbior,
    poprawny: !!wynik.poprawny && bledyPoPrzywroceniu === 0,
    bledy: wyslane.anonimizowane ? przywroc(bledy, wyslane.mapa) : bledy,
    ostrzezenia: wyslane.anonimizowane ? przywroc(ostrzezenia, wyslane.mapa) : ostrzezenia,
    proby: wynik.proby,
    anonimizowane: wyslane.anonimizowane,
  };
}

/**
 * Anonimizacja całej sprawy jedną mapą znaczników (anonimizujSprawe z rozbior/anonimizacja.js): pisma, rozbiory,
 * dokumenty, fakty i nazwy stron. Ta sama osoba ma ten sam znacznik w tekście nowego pisma, w liście węzłów
 * wcześniejszych pism i w dokumentach. `sprawa` w kształcie kontraktu (sprawaDlaSilnika). Zwraca { sprawa, mapa }.
 */
export async function anonimizujCalaSprawe(sprawa, nazwy = []) {
  const m = await zaladuj('anonimizacja');
  if (!m?.anonimizujSprawe) throw new Niedostepny(MODULY.anonimizacja.niedostepny);
  return m.anonimizujSprawe(sprawa, { nazwy });
}

/**
 * Rozbiór kolejnego pisma sprawy w kontekście wcześniejszych (rozbierzWSprawie). Model dostaje tekst nowego pisma
 * i listę zatwierdzonych węzłów i faktów (kontekstDlaPisma), po anonimizacji, gdy trzeba. Po rozbiorze dane wracają
 * (przywroc), a cytaty są przypinane do oryginalnego tekstu pisma.
 */
export async function rozbierzPismoWSprawie({ ustawienia, sprawa, pismo, nazwy, anonimizuj, postep }) {
  const ws = await zaladuj('wSprawie');
  if (!ws?.rozbierzWSprawie) throw new Niedostepny(MODULY.wSprawie.niedostepny);
  const ms = await zaladuj('sprawa');
  if (!ms?.kontekstDlaPisma) throw new Niedostepny(MODULY.sprawa.niedostepny);
  const klient = await klientModelu(ustawienia);
  const tekst = sprawa.pisma.find((p) => p.id === pismo.id)?.tekst ?? '';
  let wysylana = sprawa;
  let mapa = [];
  if (anonimizuj) ({ sprawa: wysylana, mapa } = await anonimizujCalaSprawe(sprawa, nazwy));
  const wejscie = { tekst: wysylana.pisma.find((p) => p.id === pismo.id)?.tekst ?? '', kontekst: ms.kontekstDlaPisma(wysylana, pismo.id) };
  const bib = dlaSilnika(await biblioteka().catch(() => null));
  const wynik = await ws.rozbierzWSprawie({
    tekst: wejscie.tekst, pismo, kontekst: wejscie.kontekst, klientModelu: klient,
    maxProb: Number(ustawienia.maxProb) || 3, postep, ...(bib ? { biblioteka: bib } : {}),
  });
  let rozbior = wynik.rozbior;
  const bledy = [...(wynik.bledy ?? [])];
  let bledyPoPrzywroceniu = 0;
  if (rozbior && mapa.length) {
    rozbior = przywroc(rozbior, mapa);
    const cytaty = await zaladuj('cytaty');
    if (cytaty?.przypnijCytaty && rozbior?.pismo?.id) {
      const po = cytaty.przypnijCytaty(rozbior, { [rozbior.pismo.id]: tekst });
      for (const b of po.bledy ?? []) {
        if (bledy.some((x) => x.wezel === b.wezel && x.kod === b.kod)) continue;
        bledy.push({ ...b, opis: `Po przywróceniu danych: ${b.opis}` });
        bledyPoPrzywroceniu += 1;
      }
    }
  }
  return {
    rozbior,
    poprawny: !!wynik.poprawny && bledyPoPrzywroceniu === 0,
    bledy: mapa.length ? przywroc(bledy, mapa) : bledy,
    ostrzezenia: mapa.length ? przywroc(wynik.ostrzezenia ?? [], mapa) : (wynik.ostrzezenia ?? []),
    proby: wynik.proby,
    anonimizowane: mapa.length > 0 || !!anonimizuj,
  };
}

/** Fakty z dokumentów stanu faktycznego (wyciagnijFakty); po anonimizacji dane wracają, cytaty są liczone w oryginałach. */
export async function wyciagnijFaktyZDokumentow({ ustawienia, sprawa, dokumenty, nazwy, anonimizuj, numerOd, postep }) {
  const mf = await zaladuj('fakty');
  if (!mf?.wyciagnijFakty) throw new Niedostepny(MODULY.fakty.niedostepny);
  const klient = await klientModelu(ustawienia);
  const ids = dokumenty.map((d) => d.id);
  const wybierz = (docs) => ids.map((id) => docs.find((d) => d.id === id)).filter(Boolean).map((d) => ({ id: d.id, tytul: d.tytul ?? '', tekst: d.tekst ?? '' }));
  const wejscie = wybierz(dokumenty);
  let wysylane = wejscie;
  let mapa = [];
  if (anonimizuj) {
    // jedna mapa dla całej sprawy: nazwy stron i osoby z pism dostają te same znaczniki co w dokumentach
    const a = await anonimizujCalaSprawe(sprawa ?? { stanFaktyczny: { dokumenty: wejscie, fakty: [] }, pisma: [] }, nazwy);
    wysylane = wybierz(a.sprawa.stanFaktyczny.dokumenty);
    mapa = a.mapa;
  }
  const wynik = await mf.wyciagnijFakty({ dokumenty: wysylane, klientModelu: klient, maxProb: Number(ustawienia.maxProb) || 3, postep, numerOd });
  let fakty = wynik.fakty ?? [];
  const bledy = [...(wynik.bledy ?? [])];
  if (mapa.length) {
    fakty = przywroc(fakty, mapa);
    if (mf.przypnijFakty) bledy.push(...(mf.przypnijFakty(fakty, wejscie) ?? []));
    else {
      // bez przypnijFakty: pozycje cytatów w oryginałach liczone prostym wyszukaniem
      for (const f of fakty) {
        const d = wejscie.find((x) => x.id === f.fragment?.dokument);
        const i = d && f.fragment?.cytat ? d.tekst.indexOf(f.fragment.cytat) : -1;
        if (f.fragment) { if (i >= 0) { f.fragment.od = i; f.fragment.do = i + f.fragment.cytat.length; } else { delete f.fragment.od; delete f.fragment.do; } }
      }
    }
  }
  return { fakty, bledy: mapa.length ? przywroc(bledy, mapa) : bledy, proby: wynik.proby, anonimizowane: mapa.length > 0 || !!anonimizuj };
}

/** Opis kroku postępu: moduł rozbioru przekazuje napis; obiekt też jest przyjmowany. */
export function opisPostepu(p) {
  if (p === null || p === undefined) return { tekst: '' };
  if (typeof p === 'string') {
    const m = /pr[óo]ba (\d+) z (\d+)/i.exec(p);
    return { tekst: p, proba: m ? Number(m[1]) : null, z: m ? Number(m[2]) : null };
  }
  const tekst = p.opis ?? p.komunikat ?? p.etap ?? p.tekst ?? JSON.stringify(p);
  const z = p.maxProb ?? p.z ?? null;
  return { tekst: String(tekst), proba: p.proba ?? null, z: typeof z === 'number' ? z : null };
}

export const liczbaProb = (proby) => (Array.isArray(proby) ? proby.length : typeof proby === 'number' ? proby : null);

/**
 * Test „solver kontra sam model”: ten sam model szuka usterek w tych samych tekstach bez solvera,
 * a zestawienie kładzie obie listy obok siebie. Zwraca { wiersze, usterkiModelu, anonimizowane }.
 */
export async function porownajZSamymModelem({ ustawienia, tekst, dokumenty, nazwy, anonimizuj, usterkiSolvera, rozbior }) {
  const sm = await zaladuj('samModel');
  if (!sm?.ocenSamymModelem || !sm?.zestawienie) throw new Niedostepny(MODULY.samModel.niedostepny);
  const klient = await klientModelu(ustawienia);
  const wyslane = await przygotujTeksty({ tekst, dokumenty, nazwy, anonimizuj });
  let usterkiModelu = await sm.ocenSamymModelem({ tekst: wyslane.tekst, dokumenty: wyslane.dokumenty, klientModelu: klient });
  if (wyslane.anonimizowane) usterkiModelu = przywroc(usterkiModelu, wyslane.mapa);
  const z = sm.zestawienie(usterkiSolvera, usterkiModelu, { rozbior });
  return { wiersze: z.wiersze, usterkiModelu, anonimizowane: wyslane.anonimizowane };
}

// ---------------------------------------------------------------- anonimizacja

export const anonimizacja = () => zaladuj('anonimizacja');

/** Przywrócenie prawdziwych wartości (napis albo zagnieżdżony obiekt); bez modułu prosta zamiana znaczników. */
let przywracanie = null;

export function przywroc(wartosc, mapa) {
  if (!mapa?.length) return wartosc;
  if (przywracanie) {
    try { return przywracanie(wartosc, mapa); } catch { /* niżej prosta zamiana */ }
  }
  if (typeof wartosc !== 'string') return wartosc;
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

/** { pola: POLA_METRYKI | null, typyFormalne: string[], sprawdzFormalne | null }. */
export async function formalne() {
  const [p, s] = await Promise.all([zaladuj('pola'), zaladuj('formalne')]);
  return {
    pola: Array.isArray(p?.POLA_METRYKI) ? p.POLA_METRYKI : null,
    typyFormalne: Array.isArray(p?.TYPY_PISM) ? p.TYPY_PISM : ['pozew', 'apelacja', 'zazalenie', 'pismo_procesowe'],
    sprawdzFormalne: s?.sprawdzFormalne ?? null,
  };
}

/** Pola metryki właściwe dla typu formalnego (pole bez listy `dotyczy` dotyczy wszystkich typów). */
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

/** Typy pism do pola wyboru: jedna lista z web/typy.js, uzupełniona o typy przykładów, których tam jeszcze nie ma. */
export async function typyPism() {
  const przyklady = await listaPrzykladow();
  return listaTypow(przyklady.map((p) => ({ id: p.typ, procedura: p.procedura })));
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
export const ETYKIETY_WNIOSKOW = {
  zmiana: 'zmiana orzeczenia',
  uchylenie_i_przekazanie: 'uchylenie i przekazanie do ponownego rozpoznania',
  uchylenie_i_odrzucenie_lub_umorzenie: 'uchylenie i odrzucenie pozwu albo umorzenie postępowania',
};
export const ETYKIETY_PODSTAW_UCHYLENIA = {
  niewaznosc_postepowania: 'nieważność postępowania',
  nierozpoznanie_istoty_sprawy: 'nierozpoznanie istoty sprawy',
  postepowanie_dowodowe_w_calosci: 'konieczność przeprowadzenia postępowania dowodowego w całości',
  odrzucenie_pozwu: 'podstawa do odrzucenia pozwu',
  umorzenie_postepowania: 'podstawa do umorzenia postępowania',
};
export const ETYKIETY_SKUTKOW = {
  upada: 'żądanie upada',
  upada_w_czesci: 'żądanie upada w części',
  zalezy_od_oceny: 'zależy od oceny',
  nie_upada: 'żądanie nie upada',
};
export const ETYKIETY_SKUTKOW_ZARZUTU = { oddalenie: 'oddalenie', czesciowe_oddalenie: 'częściowe oddalenie', zalezy_od_oceny: 'zależy od oceny' };
export const ETYKIETY_CIEZARU = { dochodzacy: 'dowodzi dochodzący', zobowiazany: 'dowodzi zobowiązany' };
export const ETYKIETY_WAG = { usterka: 'Usterki', ostrzezenie: 'Ostrzeżenia', uwaga: 'Uwagi' };
export const ETYKIETY_WAGI = { usterka: 'usterka', ostrzezenie: 'ostrzeżenie', uwaga: 'uwaga' };
export const ETYKIETY_STANU = {
  zamkniete: 'zamknięte', otwarte: 'otwarte', zalezy_od_oceny: 'zależy od oceny', niezweryfikowane: 'niezweryfikowane',
  otwarty: 'otwarty', podwazony: 'podważony', stoi: 'stoi', upada: 'upada',
};
