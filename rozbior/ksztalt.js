// Kontrola kształtu rozbioru według schemat/pismo.schema.json, bez biblioteki do JSON Schema,
// żeby działała w przeglądarce. silnik/walidacja.js sprawdza odwołania i cykle, ale przepuszcza
// nieznane pola i złe typy; model językowy produkuje takie rzeczy, więc łapiemy je tutaj.
// Tabela pól odpowiada schematowi; test/rozbior-ksztalt.test.js porównuje wynik z walidatorem ajv.

import { poprawnaData, WNIOSKI, PODSTAWY_UCHYLENIA } from '../silnik/walidacja.js';

const ID = /^[a-z][a-z0-9_-]*$/;

const jestObiektem = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const id = (v) => (typeof v === 'string' && ID.test(v) ? null : 'identyfikator (małe litery, cyfry, „-” i „_”, zaczyna się literą)');
const ids = (v) => (Array.isArray(v) && v.every((x) => !id(x)) ? null : 'tablica identyfikatorów');
const napis = (v) => (typeof v === 'string' ? null : 'napis');
const niepusty = (v) => (typeof v === 'string' && v.length > 0 ? null : 'niepusty napis');
const logiczna = (v) => (typeof v === 'boolean' ? null : 'true albo false');
const jedenZ = (...wartosci) => (v) => (wartosci.includes(v) ? null : `jedna z wartości: ${wartosci.join(', ')}`);
const kwota = (v) => (typeof v === 'number' || typeof v === 'string' ? null : 'liczba albo napis z kwotą');
const calkowita = (v) => (Number.isInteger(v) && v >= 0 ? null : 'nieujemna liczba całkowita');
const data = (v) => (typeof v === 'string' && poprawnaData(v) ? null : 'istniejący dzień w zapisie RRRR-MM-DD');

const obiekt = (pola, wymagane = []) => (v, sciezka, blad) => {
  if (!jestObiektem(v)) { blad(sciezka, 'obiekt'); return; }
  for (const p of wymagane) if (!(p in v)) blad(`${sciezka}.${p}`, 'pole wymagane');
  for (const [k, w] of Object.entries(v)) {
    if (!(k in pola)) { blad(`${sciezka}.${k}`, 'pole nieznane w schemacie; usuń je'); continue; }
    sprawdzWartosc(pola[k], w, `${sciezka}.${k}`, blad);
  }
};

function sprawdzWartosc(regula, v, sciezka, blad) {
  if (regula.length === 3) { regula(v, sciezka, blad); return; }
  const oczekiwane = regula(v);
  if (oczekiwane) blad(sciezka, oczekiwane);
}

const FRAGMENT = obiekt({ od: calkowita, do: calkowita, cytat: napis });
const SKLADNIK = obiekt({ opis: napis, kwota, odsetki_od: data, data_wymagalnosci: data }, ['kwota']);
const tablicaZ = (element) => (v, sciezka, blad) => {
  if (!Array.isArray(v)) { blad(sciezka, 'tablica'); return; }
  v.forEach((x, i) => sprawdzWartosc(element, x, `${sciezka}[${i}]`, blad));
};

export const POLA_WSPOLNE = { id, rodzaj: napis, tresc: niepusty, dokument: id, fragment: FRAGMENT };

/** Pola z kontraktu pojedynku, których schemat może jeszcze nie mieć: [rodzaj, pole]. */
export const POLA_POJEDYNKU = [['twierdzenie', 'powtarza'], ['twierdzenie', 'zmienia']];

/** Pola każdego rodzaju węzła (poza wspólnymi) i pola wymagane. */
export const POLA_WEZLOW = {
  zadanie: {
    pola: {
      przeciw: id,
      ewentualne_wobec: id,
      kwota,
      skladniki: tablicaZ(SKLADNIK),
      od_kogo: ids,
      odsetki_od: data,
      data_wymagalnosci: data,
      wniosek: jedenZ(...WNIOSKI),
    },
    wymagane: [],
  },
  rozstrzygniecie: { pola: {}, wymagane: [] },
  regula: {
    pola: {
      przeslanki: ids,
      skutek: id,
      status: jedenZ('z_pisma', 'niezweryfikowana', 'zweryfikowana'),
      zrodlo: obiekt({
        akt: napis,
        jednostka: napis,
        na_dzien: data,
      }),
      zobowiazany: ids,
      wzorzec: id,
      rola: jedenZ('dopuszczalnosc'),
    },
    wymagane: ['skutek'],
  },
  przeslanka: { pola: { odpowiada: ids }, wymagane: [] },
  twierdzenie: {
    // powtarza i zmienia: pola z kontraktu pojedynku (docs/notatki/kontrakty-pojedynek.md), które schemat dostaje od strumienia silnika
    pola: { spelnia: ids, wyklucza: ids, zobowiazany: ids, data_wymagalnosci: data, data_oddania: data, uprzedza: ids, powtarza: id, zmienia: id },
    wymagane: [],
  },
  oparcie: {
    pola: { typ: jedenZ('dowod', 'przyznanie', 'brak_zaprzeczenia', 'domniemanie', 'fakt_powszechnie_znany'), wspiera: ids, wskazuje: ids },
    wymagane: ['typ'],
  },
  atak: {
    pola: {
      typ: jedenZ('zaprzeczenie', 'zarzut', 'uchybienie', 'wykladnia'),
      cel: id,
      prawo: jedenZ('procesowe', 'materialne'),
      wplyw_na_wynik: logiczna,
      uzasadnia: tablicaZ(jedenZ(...WNIOSKI)),
      podstawa_uchylenia: jedenZ(...PODSTAWY_UCHYLENIA),
    },
    wymagane: ['typ', 'cel'],
  },
  ocena: { pola: { dotyczy: id }, wymagane: ['dotyczy'] },
  odeslanie: { pola: { typ: jedenZ('przyznanie', 'powolanie'), cel: id }, wymagane: ['cel'] },
};

const PISMO = obiekt({
  id,
  typ: napis,
  procedura: jedenZ('cywilna', 'administracyjna', 'sadowoadministracyjna', 'karna'),
  schematy: tablicaZ(jedenZ('roszczenie', 'obrona', 'kontrola', 'wniosek_procesowy', 'oswiadczenie', 'ogolny')),
  tytul: napis,
  data_wniesienia: data,
}, ['id']);
const OSOBA = obiekt({ id, nazwa: niepusty, rola: napis }, ['id', 'nazwa']);
const DOKUMENT = obiekt({ id, rola: jedenZ('sad', 'przeciwnik', 'wlasne', 'zalacznik'), tytul: napis }, ['id', 'rola']);

/** Lista błędów kształtu: [{ kod: 'zly_ksztalt', opis, wezel }]. Pusta, gdy rozbiór pasuje do schematu. */
export function sprawdzKsztalt(rozbior) {
  const bledy = [];
  let biezacy;
  const blad = (sciezka, oczekiwane) => bledy.push({ kod: 'zly_ksztalt', opis: `${sciezka}: ${oczekiwane}.`, wezel: biezacy });

  if (!jestObiektem(rozbior)) return [{ kod: 'zly_ksztalt', opis: 'Rozbiór musi być obiektem JSON.' }];
  for (const p of ['wersja', 'pismo', 'wezly']) if (!(p in rozbior)) blad(p, 'pole wymagane');
  for (const [k, v] of Object.entries(rozbior)) {
    if (k === 'wersja') { if (v !== '0.1') blad('wersja', 'musi mieć wartość "0.1"'); }
    else if (k === 'pismo') PISMO(v, 'pismo', blad);
    else if (k === 'dokumenty') tablicaZ(DOKUMENT)(v, 'dokumenty', blad);
    else if (k === 'osoby') tablicaZ(OSOBA)(v, 'osoby', blad);
    else if (k === 'wezly') {
      if (!Array.isArray(v)) { blad('wezly', 'tablica'); continue; }
      v.forEach((w, i) => {
        biezacy = jestObiektem(w) && typeof w.id === 'string' ? w.id : undefined;
        const sciezka = `wezly[${i}]${biezacy ? ` (${biezacy})` : ''}`;
        if (!jestObiektem(w)) { blad(sciezka, 'obiekt'); return; }
        const opis = POLA_WEZLOW[w.rodzaj];
        if (!opis) { blad(`${sciezka}.rodzaj`, `jedna z wartości: ${Object.keys(POLA_WEZLOW).join(', ')}`); return; }
        obiekt({ ...POLA_WSPOLNE, ...opis.pola }, ['id', 'rodzaj', 'tresc', ...opis.wymagane])(w, sciezka, blad);
      });
      biezacy = undefined;
    } else blad(k, 'pole nieznane w schemacie; usuń je');
  }
  return bledy;
}

const POLA_LIST = ['przeslanki', 'spelnia', 'wyklucza', 'wspiera', 'od_kogo', 'zobowiazany', 'odpowiada', 'uprzedza', 'uzasadnia'];

/**
 * Poprawki, które niczego nie dopisują do treści: brakująca wersja, pojedynczy identyfikator zamiast tablicy,
 * typ pisma i dokumenty podane przez użytkownika, usunięcie pozycji fragmentu podanych przez model. Zmienia przekazany obiekt; zwraca listę ostrzeżeń.
 */
export function uporzadkuj(rozbior, { typ, dokumenty = [] } = {}) {
  const ostrzezenia = [];
  if (!jestObiektem(rozbior)) return ostrzezenia;
  if (rozbior.wersja === undefined || rozbior.wersja === 0.1) rozbior.wersja = '0.1';
  if (jestObiektem(rozbior.pismo) && typ && rozbior.pismo.typ === undefined) rozbior.pismo.typ = typ;
  if (dokumenty.length) {
    if (rozbior.dokumenty === undefined) rozbior.dokumenty = [];
    if (Array.isArray(rozbior.dokumenty)) {
      for (const d of dokumenty) {
        if (rozbior.dokumenty.some((x) => x?.id === d.id)) continue;
        rozbior.dokumenty.push({ id: d.id, rola: d.rola, ...(d.tytul ? { tytul: d.tytul } : {}) });
        ostrzezenia.push(`Model pominął dokument „${d.id}” na liście dokumentów; dopisano go z danych wejściowych.`);
      }
    }
  }
  if (Array.isArray(rozbior.wezly)) {
    for (const w of rozbior.wezly) {
      if (!jestObiektem(w)) continue;
      for (const p of POLA_LIST) if (typeof w[p] === 'string') w[p] = [w[p]];
      // pozycje w tekście liczy kod (cytaty.js); to, co podał model, nie ma znaczenia
      if (jestObiektem(w.fragment)) { delete w.fragment.od; delete w.fragment.do; }
    }
  }
  return ostrzezenia;
}
