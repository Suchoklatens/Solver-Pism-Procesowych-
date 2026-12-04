// Kiedy nowelizacja zaczyna obowiązywać dla NASZEJ ustawy i jaki jest przez to stan tekstu jednolitego.
//
// Port z Pythona: pawelkwaczynski/stillaw, src/stillaw/core.py (commit 1633823), licencja MIT,
// Copyright (c) 2026 Paweł Kwaczyński. Pełna treść licencji: third_party/stillaw/LICENSE.
//
// Stan jest jednym z czterech:
//   current        po tekście jednolitym nie ogłoszono żadnej nowelizacji
//   superseded     co najmniej jedna nowelizacja już obowiązuje
//   vacatio_legis  nowelizacje są, ale żadna jeszcze nie obowiązuje
//   undetermined   jest nowelizacja, której daty nie udało się ustalić
//
// Ustalenie trzeciego stanu wymaga przeczytania przepisu końcowego każdej ustawy zmieniającej
// i policzenia terminu tak, jak ustawa każe, razem z wyjątkami dla wybranych artykułów.
// Gdy sformułowania nie da się rozpoznać, nowelizacja jest „undetermined”, a nie zgadywana.
// Moduł jest czysty: tekst na wejściu, daty na wyjściu.

const MIESIACE = {
  stycznia: 1, lutego: 2, marca: 3, kwietnia: 4, maja: 5, czerwca: 6, lipca: 7, sierpnia: 8,
  wrzesnia: 9, września: 9, pazdziernika: 10, października: 10, listopada: 11, grudnia: 12,
};
const LICZEBNIKI = {
  miesiaca: 1, miesiąca: 1, dwoch: 2, dwóch: 2, trzech: 3, czterech: 4, pieciu: 5, pięciu: 5,
  szesciu: 6, sześciu: 6, roku: 12, dwunastu: 12,
};
const L = '[\\p{L}\\p{N}_]'; // odpowiednik \w z Pythona (z polskimi literami)

const PRZEPIS_KONCOWY = /(?:Ustawa|Rozporządzenie)\s+wchodzi\s+w\s+życie/i;
// Przepis kończy się tam, gdzie akt, a nie na pierwszej kropce: lista wyjątków jest pełna dat.
const KONIEC_PRZEPISU = /Prezydent\s+Rzeczypospolitej|Marszałek\s+Sejmu|^\s*Art\.\s*\d+[a-z]?\./im;
const SZUM = /\d+\)\s*Zmian[ay][^.]{0,200}?\.|Dziennik\s+Ustaw\s*[–-]\s*\d+\s*[–-]\s*Poz\.\s*\d+/gi;
export const POCZATEK_WYJATKOW = /z\s+wyjątkiem\b/i;
export const GRUPA = /(.*?)(?:który|które|ktore)\s+(?:wchodzi|wchodzą|wchodza)\s+w\s+życie(.{0,120}?)(?:;|\.\s|$)/gis;
const LISTA_ARTYKULOW = /art\.\s*(\d+)(?:\s*[-–—]\s*(\d+))?/gi;
const LISTA_ROZDZIALOW = new RegExp(`rozdzia[łl]${L}*\\s+((?:\\d+(?:\\s*[-–—]\\s*\\d+)?[,\\s]*(?:i|oraz)?\\s*)+)`, 'giu');
const NAGLOWEK_ROZDZIALU = /^\s*Rozdzia[łl]\s+(\d+)/gim;
const NAGLOWEK_ARTYKULU = /^\s*Art\.\s*(\d+)[a-z]?\./gm;
const POCZATEK_ZMIANY = /W\s+ustawie\s+(.{0,220}?)\(Dz\.\s*U\./is;
const TYTUL_TJ = /jednolitego\s+tekstu\s+(?:ustawy|rozporządzenia)?\s*[-–—]?\s*(.+)$/is;
const OGON_TYTULU = /\s*(?:\(.*|z\s+dnia\s+\d.*)$/s;
const WYROK_TK = /Wyrok\s+Trybunału\s+Konstytucyjnego/i;

export const NIEROZPOZNANE = 'unrecognised clause';

// ---------------------------------------------------------------- daty (bez stref czasowych)

const zIso = (iso) => { const [r, m, d] = iso.split('-').map(Number); return { r, m, d }; };
const doIso = ({ r, m, d }) => `${String(r).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dniMiesiaca = (r, m) => new Date(Date.UTC(r, m, 0)).getUTCDate();

/** Miesiące kalendarzowe z przycięciem: 31 stycznia plus miesiąc to ostatni dzień lutego. */
export function dodajMiesiace(iso, n) {
  const { r, m, d } = zIso(iso);
  const indeks = m - 1 + n;
  const rok = r + Math.floor(indeks / 12);
  const miesiac = ((indeks % 12) + 12) % 12 + 1;
  return doIso({ r: rok, m: miesiac, d: Math.min(d, dniMiesiaca(rok, miesiac)) });
}

export function dodajDni(iso, n) {
  const { r, m, d } = zIso(iso);
  const t = new Date(Date.UTC(r, m - 1, d + n));
  return doIso({ r: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() });
}

function liczba(token) {
  return /^\d+$/.test(token) ? Number(token) : LICZEBNIKI[token.toLowerCase()] ?? null;
}

// ---------------------------------------------------------------- przepis końcowy -> data

/**
 * Data, do której sprowadza się przepis o wejściu w życie, i sposób jej odczytania: [data|null, jak].
 * Termin „po upływie N dni od dnia ogłoszenia” biegnie od dnia po ogłoszeniu, a akt wchodzi w życie
 * dzień po jego końcu, czyli ogłoszenie plus N plus jeden.
 */
export function ustalDate(przepis, ogloszono) {
  let k = przepis.split(/\s+/).filter(Boolean).join(' ');
  // Regułą podstawową jest to, co stoi PRZED wyjątkami.
  const ciecie = POCZATEK_WYJATKOW.exec(k);
  if (ciecie) k = k.slice(0, ciecie.index);

  let m = new RegExp(`z\\s+dniem\\s+(\\d{1,2})\\s+(${L}+)\\s+(\\d{4})`, 'iu').exec(k);
  if (m && MIESIACE[m[2].toLowerCase()]) {
    return [doIso({ r: Number(m[3]), m: MIESIACE[m[2].toLowerCase()], d: Number(m[1]) }), 'explicit date'];
  }
  if (/z\s+dniem\s+następującym\s+po\s+dniu\s+ogłoszenia/i.test(k)) return [dodajDni(ogloszono, 1), 'day after promulgation'];
  if (/z\s+dniem\s+ogłoszenia/i.test(k)) return [ogloszono, 'on promulgation'];

  m = new RegExp(`pierwszego\\s+dnia\\s+miesiąca\\s+następującego\\s+po\\s+upływie\\s+(\\d+|${L}+)\\s+miesi${L}+`, 'iu').exec(k);
  if (m) {
    const n = liczba(m[1]);
    if (n) {
      const koniec = dodajMiesiace(ogloszono, n);
      const nastepny = dodajMiesiace(`${koniec.slice(0, 8)}01`, 1);
      return [nastepny, `first day of the month after ${n} months`];
    }
  }
  // Okres złożony: „po upływie 2 lat i 3 miesięcy od dnia ogłoszenia”.
  m = new RegExp(`po\\s+upływie\\s+(\\d+|${L}+)\\s+(?:lat${L}*|roku)\\s+i\\s+(\\d+|${L}+)\\s+miesi${L}+`, 'iu').exec(k);
  if (m) {
    const lata = liczba(m[1]);
    const miesiace = liczba(m[2]);
    if (lata !== null && miesiace !== null) {
      return [dodajDni(dodajMiesiace(ogloszono, lata * 12 + miesiace), 1), `after ${lata} years and ${miesiace} months`];
    }
  }
  // „po upływie miesiąca” i „po upływie roku” nie mają liczby: jednostka jest liczbą.
  m = new RegExp(`po\\s+upływie\\s+(?:(\\d+|${L}+)\\s+)?(dni|dnia|miesiąca|miesiaca|miesi${L}+|roku|lat${L}*)`, 'iu').exec(k);
  if (m) {
    const ile = (m[1] ?? '').toLowerCase();
    const jednostka = m[2].toLowerCase();
    let n;
    if (!ile) n = jednostka.startsWith('miesiąc') || jednostka.startsWith('miesiac') ? 1 : jednostka === 'roku' ? 12 : null;
    else n = liczba(ile);
    if (n !== null && n !== undefined) {
      if (jednostka.startsWith('dni') || jednostka.startsWith('dnia')) return [dodajDni(ogloszono, n + 1), `after ${n} days`];
      if (jednostka.startsWith('lat')) n *= 12;
      return [dodajDni(dodajMiesiace(ogloszono, n), 1), `after ${n} months`];
    }
  }
  return [null, NIEROZPOZNANE];
}

/** Numery artykułów ustawy ZMIENIAJĄCEJ wymienione w wyjątku, z rozwiniętymi zakresami. */
export function artykulyZListy(tekst) {
  const out = new Set();
  for (const m of tekst.matchAll(LISTA_ARTYKULOW)) {
    const od = Number(m[1]);
    const doo = m[2] ? Number(m[2]) : od;
    for (let i = od; i <= doo; i += 1) out.add(i);
  }
  return out;
}

/** Numery rozdziałów wymienione w wyjątku, z rozwiniętymi zakresami. */
export function rozdzialyZListy(tekst) {
  const out = new Set();
  for (const m of tekst.matchAll(LISTA_ROZDZIALOW)) {
    for (const z of m[1].matchAll(/(\d+)(?:\s*[-–—]\s*(\d+))?/g)) {
      const od = Number(z[1]);
      const doo = z[2] ? Number(z[2]) : od;
      for (let i = od; i <= doo; i += 1) out.add(i);
    }
  }
  return out;
}

/** Do którego rozdziału ustawy zmieniającej należy artykuł, według położenia w tekście. */
export function rozdzialArtykulu(tekst, numer) {
  const naglowki = [...tekst.matchAll(NAGLOWEK_ROZDZIALU)].map((m) => [Number(m[1]), m.index]);
  if (!naglowki.length) return null;
  const art = [...tekst.matchAll(NAGLOWEK_ARTYKULU)].find((m) => Number(m[1]) === numer);
  if (!art) return null;
  let biezacy = null;
  for (const [rozdzial, pozycja] of naglowki) {
    if (pozycja < art.index) biezacy = rozdzial;
    else break;
  }
  return biezacy;
}

/** Który artykuł ustawy zmieniającej niesie zmiany naszej ustawy. */
export function artykulZmieniajacy(tekst, ustawa) {
  for (const m of tekst.matchAll(/Art\.\s*(\d+)\.\s*W\s+ustawie/g)) {
    const otwarcie = POCZATEK_ZMIANY.exec(tekst.slice(m.index, m.index + 600));
    if (otwarcie && otwarcie[1].split(/\s+/).filter(Boolean).join(' ').toLowerCase().includes(ustawa.toLowerCase())) {
      return Number(m[1]);
    }
  }
  return null;
}

/** Nazwa ustawy tak, jak napisałaby ją ustawa zmieniająca: „…jednolitego tekstu ustawy – Kodeks pracy” -> „Kodeks pracy”. */
export function nazwaUstawy(tytul) {
  const t = (tytul ?? '').split(/\s+/).filter(Boolean).join(' ');
  const m = TYTUL_TJ.exec(t);
  return (m ? m[1] : t).replace(OGON_TYTULU, '').replace(/^[ .,\-–—]+|[ .,\-–—]+$/g, '');
}

/**
 * Od kiedy stosuje się zmiany NASZEJ ustawy wprowadzone tą ustawą zmieniającą.
 * `tekst` to ustawa zmieniająca odczytana z PDF, `ogloszono` to data ogłoszenia (ISO),
 * `ustawa` to nazwa, którą ustawa zmieniająca określa naszą ustawę.
 */
export function wejscieWZycie(tekst, eli, ogloszono, ustawa) {
  const wynik = { eli, promulgated: ogloszono, amending_article: null, in_force: null, basis: null, how: 'no entry-into-force clause' };
  // Wyrok TK usuwa przepis bez przepisu o vacatio legis; datę musi przeczytać człowiek.
  if (WYROK_TK.test(tekst.slice(0, 3000))) {
    return { ...wynik, basis: 'Constitutional Court judgment, not an amending act', how: 'judgment: provision loses force on the date in the ruling' };
  }
  const m = PRZEPIS_KONCOWY.exec(tekst);
  if (!m) return wynik;
  const ogon = tekst.slice(m.index + m[0].length, m.index + m[0].length + 4000);
  const koniec = KONIEC_PRZEPISU.exec(ogon);
  const przepis = (koniec ? ogon.slice(0, koniec.index) : ogon).replace(SZUM, ' ').split(/\s+/).filter(Boolean).join(' ');
  wynik.basis = `wchodzi w życie ${przepis}`.slice(0, 300);
  wynik.amending_article = artykulZmieniajacy(tekst, ustawa);
  const [baza, jak] = ustalDate(przepis, ogloszono);
  const start = POCZATEK_WYJATKOW.exec(przepis);
  if (start) {
    const nasz = wynik.amending_article;
    if (nasz === null) {
      return { ...wynik, how: 'exceptions present, but the article amending our statute was not found: needs a human' };
    }
    const naszRozdzial = rozdzialArtykulu(tekst, nasz);
    for (const grupa of przepis.slice(start.index + start[0].length).matchAll(GRUPA)) {
      const objete = artykulyZListy(grupa[1]);
      const rozdzialy = rozdzialyZListy(grupa[1]);
      const przezRozdzial = naszRozdzial !== null && rozdzialy.has(naszRozdzial);
      if (!objete.has(nasz) && !przezRozdzial) continue;
      const [data2, jak2] = ustalDate(grupa[2], ogloszono);
      if (przezRozdzial && !objete.has(nasz)) {
        return { ...wynik, in_force: data2, how: `exception via chapter ${naszRozdzial}: ${jak2}` };
      }
      const czesciowy = new RegExp(`art\\.\\s*${nasz}\\s*:?\\s*(?:–|-|—)?\\s*pkt`, 'i').test(grupa[1]);
      const zakres = grupa[1].split(/\s+/).filter(Boolean).join(' ').replace(/^[: ]+/, '');
      if (czesciowy) {
        // „z wyjątkiem art. 1 pkt 9” odracza JEDNO polecenie naszego bloku, nie blok.
        return {
          ...wynik,
          in_force: baza,
          how: `${jak}; partial exception for art. ${nasz}: ${zakres.slice(0, 120)}`,
          partial_exception: zakres.slice(0, 300),
          partial_exception_date: data2,
        };
      }
      if (data2 === null) return { ...wynik, how: `exception covers art. ${nasz} but its date is unrecognised: needs a human` };
      return { ...wynik, in_force: data2, how: `exception: ${jak2}` };
    }
  }
  return { ...wynik, in_force: baza, how: jak };
}

/**
 * Stan tekstu jednolitego przy danych datach wejścia w życie jego nowelizacji: [stan, od, nastepnaZmiana].
 * Nowelizacji bez daty nie wolno traktować jak braku zmiany: tekst może już być wyprzedzony.
 */
export function klasyfikuj(daty, naDzien) {
  const znane = daty.filter(Boolean);
  const wMocy = znane.filter((d) => d <= naDzien).sort();
  const przed = znane.filter((d) => d > naDzien).sort();
  const nastepna = przed[0] ?? null;
  if (wMocy.length) return ['superseded', wMocy[0], nastepna];
  if (przed.length) return ['vacatio_legis', null, nastepna];
  if (daty.some((d) => d === null || d === undefined)) return ['undetermined', null, null];
  return ['current', null, null];
}
