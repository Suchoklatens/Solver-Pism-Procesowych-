// Anonimizacja tekstu przed wysłaniem do modelu językowego i przywracanie danych w odpowiedzi.
//
// Co łapie samo (znajdzDane): PESEL i NIP z sumą kontrolną, REGON (9 cyfr tylko przy słowie „REGON”,
// 14 cyfr z sumą kontrolną), KRS przy słowie „KRS”, numer rachunku (26 cyfr, z „PL” albo bez), e-mail,
// telefon (+48, numery komórkowe po prefiksie, inne przy słowie „tel.”), numer dowodu osobistego z sumą
// kontrolną, numer księgi wieczystej, sygnaturę akt sądu powszechnego i administracyjnego, kod pocztowy
// z miejscowością oraz ulicę z numerem po „ul.”, „al.”, „pl.”, „os.”.
//
// Osoby i firmy maskuje tylko z listy potwierdzonej przez użytkownika (anonimizuj(..., { nazwy })).
// kandydaciNaNazwy podsuwa listę do potwierdzenia, sama niczego nie maskuje.
//
// Czego NIE łapie (trzeba to powiedzieć użytkownikowi):
// - osób i firm, których użytkownik nie potwierdził, pseudonimów, imion bez nazwisk spoza listy;
// - odmiany z obocznością w temacie (Piotr → Piotrze, Paweł → Pawła, Wiśniewska → Wiśniewskiej łapie,
//   ale Kozieł → Kozła nie), nazwisk zapisanych z błędem albo bez polskich znaków;
// - dat urodzenia, wieku, numerów rejestracyjnych pojazdów, VIN, numerów paszportu, polis, faktur, umów,
//   numerów działek, adresów bez „ul.” (np. „Rynek 5”), nazw miejscowości bez kodu pocztowego;
// - opisu, który identyfikuje osobę bez nazwiska („prezes zarządu jedynej piekarni w gminie”);
// - nazw sądów i organów (zostają, bo są potrzebne do rozbioru, a zdradzają miejsce);
// - danych w nagłówkach i stopkach DOCX oraz w skanach, bo wczytaj.js ich nie odczytuje.
// Znacznik zapisany w tekście źródłowym dosłownie (np. „[OSOBA_1]”) zostanie przy przywracaniu zamieniony.

// ---------------------------------------------------------------- sumy kontrolne

const cyfry = (s) => s.replace(/\D/g, '');

export function poprawnyPesel(s) {
  const c = cyfry(s);
  if (c.length !== 11) return false;
  const w = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
  const suma = w.reduce((a, x, i) => a + x * Number(c[i]), 0);
  if ((10 - (suma % 10)) % 10 !== Number(c[10])) return false;
  const mies = Number(c.slice(2, 4)) % 20;
  const dzien = Number(c.slice(4, 6));
  return mies >= 1 && mies <= 12 && dzien >= 1 && dzien <= 31;
}

export function poprawnyNip(s) {
  const c = cyfry(s);
  if (c.length !== 10) return false;
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const r = w.reduce((a, x, i) => a + x * Number(c[i]), 0) % 11;
  return r !== 10 && r === Number(c[9]);
}

export function poprawnyRegon(s) {
  const c = cyfry(s);
  const w = c.length === 9 ? [8, 9, 2, 3, 4, 5, 6, 7] : c.length === 14 ? [2, 4, 8, 5, 0, 9, 7, 3, 6, 1, 2, 4, 8] : null;
  if (!w) return false;
  const r = (w.reduce((a, x, i) => a + x * Number(c[i]), 0) % 11) % 10;
  return r === Number(c.at(-1));
}

export function poprawnyDowod(s) {
  const t = s.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{3}\d{6}$/.test(t)) return false;
  const wartosc = (z) => (/\d/.test(z) ? Number(z) : z.charCodeAt(0) - 55);
  const w = [7, 3, 1, 0, 7, 3, 1, 7, 3];
  const suma = [...t].reduce((a, z, i) => a + w[i] * wartosc(z), 0);
  return suma % 10 === Number(t[3]);
}

// ---------------------------------------------------------------- wzorce

const L = '\\p{L}';
const PRZED = `(?<![${L}\\d])`;
const PO = `(?![${L}\\d])`;
const DUZA = '[A-ZĄĆĘŁŃÓŚŹŻ]';
const kontekst = (tekst, od, slowa, zasieg = 20) => new RegExp(`(?:${slowa})[^\\n]{0,${zasieg}}$`, 'iu').test(tekst.slice(Math.max(0, od - zasieg - 12), od));

const WZORCE = [
  { rodzaj: 'email', re: /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.\p{L}{2,}/gu },
  { rodzaj: 'rachunek', re: new RegExp(`${PRZED}(?:PL ?)?\\d{2}(?: ?\\d{4}){6}${PO}`, 'gu') },
  { rodzaj: 'pesel', re: new RegExp(`${PRZED}\\d{11}${PO}`, 'gu'), test: (w) => poprawnyPesel(w) },
  { rodzaj: 'regon', re: new RegExp(`${PRZED}\\d{14}${PO}`, 'gu'), test: (w) => poprawnyRegon(w) },
  { rodzaj: 'regon', re: new RegExp(`${PRZED}\\d{9}${PO}`, 'gu'), test: (w, t, od) => kontekst(t, od, 'REGON') },
  { rodzaj: 'krs', re: new RegExp(`${PRZED}\\d{10}${PO}`, 'gu'), test: (w, t, od) => kontekst(t, od, 'KRS') },
  { rodzaj: 'nip', re: new RegExp(`${PRZED}(?:PL ?)?(?:\\d{3}-\\d{3}-\\d{2}-\\d{2}|\\d{3}-\\d{2}-\\d{2}-\\d{3}|\\d{10})${PO}`, 'gu'), test: (w) => poprawnyNip(w) },
  { rodzaj: 'dowod', re: new RegExp(`${PRZED}[A-Z]{3} ?\\d{6}${PO}`, 'gu'), test: (w) => poprawnyDowod(w) },
  { rodzaj: 'ksiega_wieczysta', re: new RegExp(`${PRZED}[A-Z]{2}\\d[A-Z]\\/\\d{8}\\/\\d${PO}`, 'gu') },
  {
    rodzaj: 'telefon',
    re: new RegExp(`(?:\\+48|0048)[ -]?\\d{3}[ -]?\\d{3}[ -]?\\d{3}${PO}|${PRZED}(?:\\d{3}[ -]\\d{3}[ -]\\d{3}|\\d{9}|\\(?\\d{2}\\)? ?\\d{3}[ -]\\d{2}[ -]\\d{2})${PO}`, 'gu'),
    test: (w, t, od, d) => {
      if (/^(\+48|0048)/.test(w)) return true;
      const po = t.slice(d, d + 6);
      if (/^\s*(zł|pln|,\d|\.\d)/i.test(po)) return false; // kwota, nie telefon
      if (kontekst(t, od, 'tel\\.|telefon\\w*|kom\\.|komórk\\w*|fax|faks')) return true;
      const c = cyfry(w);
      return c.length === 9 && /^(45|5[0137]|6[069]|7[2389]|88)/.test(c);
    },
  },
  {
    rodzaj: 'sygnatura',
    re: new RegExp(`${PRZED}[IVXL]{1,6} (?:[A-Z][A-Za-z]{0,4})(?:\\/[A-Z][a-z]{1,2})? \\d{1,6}\\/\\d{2,4}${PO}`, 'gu'),
  },
  {
    rodzaj: 'adres',
    re: new RegExp(`${PRZED}\\d{2}-\\d{3} ${DUZA}[${L}]+(?:[ -]${DUZA}[${L}]+)?`, 'gu'),
  },
  {
    rodzaj: 'adres',
    re: new RegExp(`${PRZED}(?:ul\\.|ulica|ulicy|al\\.|aleja|alei|pl\\.|plac|placu|os\\.|osiedle|osiedlu) ?(?:\\d{1,2} )?[${L}][${L}.'-]*(?: [${L}][${L}.'-]*){0,4}? \\d{1,4}[a-zA-Z]?(?: ?\\/ ?\\d{1,4}[a-zA-Z]?)?(?: (?:m\\.|lok\\.) ?\\d{1,4})?${PO}`, 'gu'),
  },
];

/** Usuwa nakładające się trafienia: wygrywa wcześniejsze, przy tym samym początku dłuższe, potem niższy priorytet. */
function bezNakladania(trafienia) {
  const posortowane = [...trafienia].sort((a, b) => a.od - b.od || (b.do - b.od) - (a.do - a.od) || (a.priorytet ?? 0) - (b.priorytet ?? 0));
  const out = [];
  let koniec = -1;
  for (const t of posortowane) {
    if (t.od < koniec) continue;
    out.push(t);
    koniec = t.do;
  }
  return out;
}

/** Dane rozpoznawalne wzorcem: [{ rodzaj, wartosc, od, do }], posortowane po pozycji, bez nakładania. */
export function znajdzDane(tekst) {
  const t = String(tekst ?? '');
  const trafienia = [];
  WZORCE.forEach((w, priorytet) => {
    for (const m of t.matchAll(w.re)) {
      const od = m.index;
      const d = od + m[0].length;
      if (w.test && !w.test(m[0], t, od, d)) continue;
      trafienia.push({ rodzaj: w.rodzaj, wartosc: m[0], od, do: d, priorytet });
    }
  });
  return bezNakladania(trafienia).map(({ rodzaj, wartosc, od, do: d }) => ({ rodzaj, wartosc, od, do: d }));
}

// ---------------------------------------------------------------- osoby i firmy

const FORMY_PRAWNE = /(?:sp(?:ółka|\.) ?z ?o\.? ?o\.?|spółka z ograniczoną odpowiedzialnością|S\.A\.|spółka akcyjna|sp\. ?k\.|spółka komandytowa|sp\. ?j\.|spółka jawna|sp\. ?p\.|spółka partnerska|P\.S\.A\.|prosta spółka akcyjna|S\.K\.A\.|sp\. ?k\.?a\.)(?![\p{L}])/iu;

// Słowa pisane wielką literą, które nie są nazwami osób ani firm (początek zdania, instytucje, tytuły pism).
const NIE_NAZWY = new Set(`
sąd sądu sądowi sądem sądzie rejonowy rejonowego okręgowy okręgowego apelacyjny apelacyjnego najwyższy najwyższego
wysoki wysokiego administracyjny administracyjnego wojewódzki wojewódzkiego naczelny naczelnego trybunał trybunału
powód powoda powodowi powodem pozwany pozwanego pozwanemu pozwana pozwanej pozwaną wnioskodawca wnioskodawcy uczestnik
apelacja apelacji pozew pozwu wyrok wyroku postanowienie uzasadnienie zażalenie skarga wniosek odpowiedź pismo
kodeks kodeksu ustawa ustawy rzeczpospolita rzeczypospolitej polska polskiej dziennik ustaw monitor skarb państwa
dowód dowody załącznik załączniki strona strony sygn akt nr art ust pkt dnia data wrocław warszawa kraków
w we z za na do od o i a oraz lub albo że który która które jako przez dla po pod nad przed
pan pani państwo zarząd prezes sędzia adwokat radca prawny pełnomocnik świadek biegły
styczeń luty marzec kwiecień maj czerwiec lipiec sierpień wrzesień październik listopad grudzień
stycznia lutego marca kwietnia maja czerwca lipca sierpnia września października listopada grudnia
`.split(/\s+/).filter(Boolean));

// Najczęstsze imiona; wystarczą do podsunięcia kandydatów, nie do pełnego wykrywania.
const IMIONA = new Set(`
Adam Adrian Aleksander Andrzej Antoni Artur Bartosz Bartłomiej Bogdan Bogusław Damian Daniel Dariusz Dawid Dominik
Edward Emil Filip Franciszek Grzegorz Henryk Hubert Igor Jacek Jakub Jan Janusz Jarosław Jerzy Józef Julian Kacper
Kamil Karol Kazimierz Konrad Krystian Krzysztof Leszek Łukasz Maciej Marcin Marek Marian Mariusz Mateusz Michał
Mieczysław Mikołaj Miłosz Norbert Oskar Patryk Paweł Piotr Przemysław Radosław Rafał Robert Roman Ryszard Sebastian
Stanisław Stefan Szymon Sławomir Tadeusz Tomasz Wiesław Wiktor Witold Władysław Wojciech Zbigniew Zdzisław Zenon
Agata Agnieszka Aleksandra Alicja Aneta Angelika Anna Barbara Beata Bożena Danuta Dominika Dorota Edyta Elżbieta Emilia
Ewa Ewelina Gabriela Grażyna Halina Hanna Helena Irena Iwona Izabela Jadwiga Janina Joanna Jolanta Julia Justyna
Karolina Katarzyna Kinga Klaudia Krystyna Lena Lucyna Magdalena Maja Małgorzata Maria Marianna Marta Martyna Monika
Natalia Oliwia Patrycja Paulina Renata Sylwia Teresa Urszula Wanda Weronika Wiktoria Zofia Zuzanna
`.split(/\s+/).filter(Boolean));

const KONCOWKI_IMION = ['a', 'y', 'i', 'ie', 'ę', 'ą', 'o', 'owi', 'em', 'u'];
function jestImieniem(slowo) {
  if (IMIONA.has(slowo)) return true;
  for (const k of KONCOWKI_IMION) {
    if (!slowo.endsWith(k)) continue;
    const temat = slowo.slice(0, -k.length);
    if (IMIONA.has(temat) || IMIONA.has(`${temat}a`)) return true;
  }
  return false;
}

const SLOWO_NAZWY = `${DUZA}[\\p{Ll}]+(?:-${DUZA}[\\p{Ll}]+)?`;
// Tytuły z małej albo wielkiej litery; reszta wzorca rozróżnia wielkość liter, więc bez flagi „i”.
const TYTULY = ['pan', 'pani', 'panu', 'panem', 'powód', 'powoda', 'powódka', 'powódki', 'pozwany', 'pozwanego', 'pozwana', 'pozwanej',
  'świadek', 'świadka', 'wnioskodawca', 'wnioskodawczyni', 'uczestnik', 'uczestniczka', 'dłużnik', 'dłużnika', 'wierzyciel',
  'wierzyciela', 'adw\\.', 'adwokat', 'r\\.pr\\.', 'radca prawny', 'radcy prawnego', 'sędzia', 'SSR', 'SSO', 'SSA', 'prezes',
  'prezesa', 'biegły', 'biegłego']
  .map((x) => (/^\p{Ll}/u.test(x) ? `[${x[0]}${x[0].toUpperCase()}]${x.slice(1)}` : x)).join('|');

/**
 * Osoby i firmy do potwierdzenia przez użytkownika, w formie z tekstu, bez powtórzeń, w kolejności wystąpienia.
 * Heurystyka: imię z listy najczęstszych + słowo wielką literą, tytuł procesowy + nazwisko, nazwa przed formą prawną spółki.
 * Niczego nie maskuje; ma błędy w obie strony.
 */
export function kandydaciNaNazwy(tekst) {
  const t = String(tekst ?? '');
  const znalezione = [];
  const dodaj = (wartosc, od) => {
    let v = wartosc.trim().replace(/\s+/g, ' ').replace(/,$/, '');
    // cudzysłów bez pary na brzegu odpada, para zostaje („Alfa Beta” S.A.)
    if (/^[„«]/.test(v) && !/[”»]/.test(v)) v = v.slice(1);
    if (/[”»]$/.test(v) && !/[„«]/.test(v)) v = v.slice(0, -1);
    if (v.length >= 3) znalezione.push({ v, od });
  };
  const nieNazwa = (s) => NIE_NAZWY.has(s.toLowerCase());

  // imię + nazwisko albo nazwisko + imię
  for (const m of t.matchAll(new RegExp(`${PRZED}(${SLOWO_NAZWY}) (${SLOWO_NAZWY})${PO}`, 'gu'))) {
    const [, a, b] = m;
    if (nieNazwa(a) || nieNazwa(b)) continue;
    if (jestImieniem(a) || jestImieniem(b)) dodaj(m[0], m.index);
  }
  // inicjał i nazwisko: „J. Kowalski”
  for (const m of t.matchAll(new RegExp(`${PRZED}${DUZA}\\. (${SLOWO_NAZWY})${PO}`, 'gu'))) {
    if (!nieNazwa(m[1])) dodaj(m[0], m.index);
  }
  // tytuł procesowy + nazwisko (jedno albo dwa słowa wielką literą)
  for (const m of t.matchAll(new RegExp(`(?<![\\p{L}])(?:${TYTULY}):? (${SLOWO_NAZWY}(?: ${SLOWO_NAZWY})?)${PO}`, 'gu'))) {
    const slowa = m[1].split(' ').filter((s) => !nieNazwa(s));
    if (slowa.length && slowa.length === m[1].split(' ').length && !FORMY_PRAWNE.test(t.slice(m.index + m[0].length, m.index + m[0].length + 40).trimStart().slice(0, 30))) {
      dodaj(m[1], m.index + m[0].length - m[1].length);
    }
  }
  // firma: do czterech słów (wielką literą, wersalikami albo w cudzysłowie) przed formą prawną
  const forma = new RegExp(FORMY_PRAWNE.source, 'giu');
  for (const m of t.matchAll(forma)) {
    const przed = t.slice(Math.max(0, m.index - 80), m.index);
    const n = przed.match(new RegExp(`((?:(?:[„"«][^„"«”»\\n]{1,60}[”"»])|(?:[\\p{Lu}\\d][\\p{L}\\d&.'-]*))(?: (?:[„"«][^„"«”»\\n]{1,60}[”"»]|[\\p{Lu}\\d][\\p{L}\\d&.'-]*|i|&)){0,3}) $`, 'u'));
    if (!n) continue;
    const slowa = n[1].split(' ');
    while (slowa.length && nieNazwa(slowa[0].replace(/[„"«”»]/g, ''))) slowa.shift();
    if (!slowa.length) continue;
    const nazwa = slowa.join(' ');
    dodaj(`${nazwa} ${m[0]}`, m.index - nazwa.length - 1);
  }

  znalezione.sort((a, b) => a.od - b.od);
  return [...new Set(znalezione.map((z) => z.v))];
}

// ---------------------------------------------------------------- odmiana nazw z listy

const KONCOWKI = ['iego', 'iemu', 'owie', 'iej', 'ego', 'emu', 'owi', 'ach', 'ami', 'iem', 'ich', 'ym', 'im', 'ej', 'em', 'om', 'ów', 'ie', 'y', 'i', 'a', 'ą', 'ę', 'u', 'e', 'o'];
const WSZYSTKIE = [...KONCOWKI].sort((a, b) => b.length - a.length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Temat słowa po odcięciu najdłuższej końcówki fleksyjnej (temat ma co najmniej 3 litery). */
function temat(slowo) {
  for (const k of WSZYSTKIE) {
    if (slowo.length - k.length >= 3 && slowo.toLowerCase().endsWith(k)) return slowo.slice(0, -k.length);
  }
  return slowo;
}

function wzorzecSlowa(slowo) {
  if (!/^[\p{L}][\p{L}'-]*$/u.test(slowo) || slowo.length < 3) return esc(slowo);
  const tm = temat(slowo);
  const konc = `(?:${WSZYSTKIE.map(esc).join('|')})?`;
  const konc_duze = `(?:${WSZYSTKIE.map((k) => esc(k.toUpperCase())).join('|')})?`;
  // ten sam zapis albo cały wersalikami (nagłówki pism)
  return `(?:${esc(tm)}${konc}|${esc(tm.toUpperCase())}${konc_duze})`;
}

/** Wyrażenie łapiące nazwę w odmianie; formy prawne i słowa nieodmienne dopasowuje dosłownie. */
function wyrazenieNazwy(nazwa) {
  const forma = nazwa.match(new RegExp(`\\s*${FORMY_PRAWNE.source}\\s*$`, 'iu'));
  const rdzen = forma ? nazwa.slice(0, forma.index) : nazwa;
  const czesci = rdzen.trim().split(/\s+/).filter(Boolean).map((s) => {
    const cudzyslow = s.match(/^([„"«]?)(.*?)([”"»]?)$/u);
    return `${cudzyslow[1] ? '[„"«]' : ''}${wzorzecSlowa(cudzyslow[2])}${cudzyslow[3] ? '[”"»]' : ''}`;
  });
  let zrodlo = czesci.join('\\s+');
  if (forma) zrodlo += `(?:\\s*${FORMY_PRAWNE.source})?`;
  return new RegExp(`(?<![\\p{L}\\d])${zrodlo}(?![\\p{L}\\d])`, 'gu');
}

/** Pojedyncze słowa nazwy, które też maskujemy osobno (nazwisko bez imienia, firma bez formy prawnej). */
function slowaSamodzielne(nazwy) {
  const licznik = new Map();
  const slowa = nazwy.map((n) => {
    const f = n.wartosc.match(new RegExp(`\\s*${FORMY_PRAWNE.source}\\s*$`, 'iu'));
    const rdzen = (f ? n.wartosc.slice(0, f.index) : n.wartosc).replace(/[„"«”»]/g, '');
    const s = [...new Set(rdzen.split(/\s+/).filter((x) => /^\p{Lu}[\p{L}'-]{2,}$/u.test(x) && !NIE_NAZWY.has(x.toLowerCase())))];
    for (const x of s) licznik.set(temat(x), (licznik.get(temat(x)) ?? 0) + 1);
    return s;
  });
  // Osobno maskujemy słowa nazw wielowyrazowych i nazwę firmy bez formy prawnej. Słowo wspólne dla dwóch nazw
  // (np. to samo imię) nie wskazuje jednej osoby, więc go osobno nie maskujemy.
  return slowa.map((s, i) => (s.length < 2 && !maFormePrawna(nazwy[i].wartosc) ? [] : s.filter((x) => licznik.get(temat(x)) === 1)));
}
const maFormePrawna = (s) => new RegExp(`${FORMY_PRAWNE.source}\\s*$`, 'iu').test(s);

// ---------------------------------------------------------------- anonimizacja i przywracanie

const ZNACZNIK = /\[([A-Z][A-Z_]*_\d+(?:\/\d+)?)\]/g;
const kluczDanych = (rodzaj, wartosc) => (['email'].includes(rodzaj) ? wartosc.toLowerCase()
  : ['adres', 'sygnatura', 'ksiega_wieczysta', 'dowod'].includes(rodzaj) ? wartosc.replace(/\s+/g, ' ').toUpperCase()
    : cyfry(wartosc) || wartosc);

/**
 * Zastępuje dane znacznikami. `nazwy`: potwierdzone osoby i firmy (napisy albo { wartosc, rodzaj: 'osoba'|'firma' }).
 * Ta sama wartość dostaje zawsze ten sam znacznik. Inna forma tej samej osoby (odmiana, inny zapis numeru)
 * dostaje ten sam numer z dopiskiem: [OSOBA_1] → „Jan Kowalski”, [OSOBA_1/2] → „Jana Kowalskiego”,
 * dzięki czemu przywrócony tekst jest znak w znak taki jak oryginał.
 * @returns {{ tekst: string, mapa: { znacznik: string, wartosc: string, rodzaj: string }[] }}
 */
export function anonimizuj(tekst, { nazwy = [] } = {}) {
  const t = String(tekst ?? '');
  const listaNazw = nazwy
    .map((n) => (typeof n === 'string' ? { wartosc: n } : n))
    .filter((n) => n && typeof n.wartosc === 'string' && n.wartosc.trim())
    .map((n) => ({ ...n, wartosc: n.wartosc.trim().replace(/\s+/g, ' '), rodzaj: n.rodzaj ?? (maFormePrawna(n.wartosc.trim()) ? 'firma' : 'osoba') }));

  const trafienia = znajdzDane(t).map((d) => ({ ...d, klucz: `${d.rodzaj}|${kluczDanych(d.rodzaj, d.wartosc)}`, priorytet: 1 }));
  const pojedyncze = slowaSamodzielne(listaNazw);
  listaNazw.forEach((n, i) => {
    const klucz = `${n.rodzaj}|nazwa${i}`;
    for (const m of t.matchAll(wyrazenieNazwy(n.wartosc))) {
      trafienia.push({ rodzaj: n.rodzaj, wartosc: m[0], od: m.index, do: m.index + m[0].length, klucz, priorytet: 0 });
    }
    for (const s of pojedyncze[i]) {
      for (const m of t.matchAll(new RegExp(`(?<![\\p{L}\\d])${wzorzecSlowa(s)}(?![\\p{L}\\d])`, 'gu'))) {
        trafienia.push({ rodzaj: n.rodzaj, wartosc: m[0], od: m.index, do: m.index + m[0].length, klucz, priorytet: 2 });
      }
    }
  });

  const wybrane = bezNakladania(trafienia);
  const numery = new Map(); // klucz -> numer w obrębie rodzaju
  const liczniki = new Map(); // rodzaj -> ostatni numer
  const formy = new Map(); // klucz -> Map(wartosc -> znacznik)
  const mapa = [];
  let wynik = '';
  let poz = 0;
  for (const tr of wybrane) {
    const rodzaj = tr.rodzaj.toUpperCase();
    if (!numery.has(tr.klucz)) {
      liczniki.set(rodzaj, (liczniki.get(rodzaj) ?? 0) + 1);
      numery.set(tr.klucz, liczniki.get(rodzaj));
      formy.set(tr.klucz, new Map());
    }
    const f = formy.get(tr.klucz);
    if (!f.has(tr.wartosc)) {
      const znacznik = `[${rodzaj}_${numery.get(tr.klucz)}${f.size ? `/${f.size + 1}` : ''}]`;
      f.set(tr.wartosc, znacznik);
      mapa.push({ znacznik, wartosc: tr.wartosc, rodzaj: tr.rodzaj });
    }
    wynik += t.slice(poz, tr.od) + f.get(tr.wartosc);
    poz = tr.do;
  }
  wynik += t.slice(poz);
  return { tekst: wynik, mapa };
}

/** Przywraca dane w napisie albo w dowolnie zagnieżdżonym obiekcie i tablicy (nie zmienia wejścia). */
export function przywroc(wartosc, mapa = []) {
  const slownik = new Map(mapa.map((m) => [m.znacznik, m.wartosc]));
  const w = (v) => {
    if (typeof v === 'string') return v.replace(ZNACZNIK, (calosc) => slownik.get(calosc) ?? calosc);
    if (Array.isArray(v)) return v.map(w);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, w(x)]));
    return v;
  };
  return w(wartosc);
}

const SEPARATOR = '\n\u0000\n';

/**
 * Anonimizacja kilku tekstów naraz (pismo i dokumenty) ze wspólną numeracją: ta sama osoba ma ten sam
 * znacznik w piśmie i w wyroku. Zwraca { teksty: string[], mapa }.
 */
export function anonimizujWiele(teksty, opcje = {}) {
  if (teksty.some((t) => String(t ?? '').includes('\u0000'))) throw new Error('Tekst zawiera znak NUL; usuń go przed anonimizacją.');
  const { tekst, mapa } = anonimizuj(teksty.map((t) => String(t ?? '')).join(SEPARATOR), opcje);
  return { teksty: tekst.split(SEPARATOR), mapa };
}

// ---------------------------------------------------------------- cała sprawa (kontrakt pojedynku)

/**
 * Pola tekstowe sprawy, które mogą zawierać dane osobowe: [ścieżka do obiektu, nazwa pola].
 * Identyfikatory, daty, statusy i pozycje zostają bez zmian.
 */
function polaTekstoweSprawy(s) {
  const pola = [];
  const dodaj = (obj, klucz) => { if (obj && typeof obj[klucz] === 'string' && obj[klucz]) pola.push([obj, klucz]); };
  dodaj(s, 'nazwa');
  dodaj(s.strony?.moja, 'nazwa');
  dodaj(s.strony?.przeciwnik, 'nazwa');
  dodaj(s.stanFaktyczny, 'tekst');
  for (const d of s.stanFaktyczny?.dokumenty ?? []) { dodaj(d, 'tytul'); dodaj(d, 'tekst'); }
  for (const f of s.stanFaktyczny?.fakty ?? []) { dodaj(f, 'tresc'); dodaj(f.fragment, 'cytat'); }
  for (const p of s.pisma ?? []) {
    dodaj(p, 'tekst');
    const r = p.rozbior;
    if (!r || typeof r !== 'object') continue;
    dodaj(r.pismo, 'tytul');
    for (const o of r.osoby ?? []) dodaj(o, 'nazwa');
    for (const d of r.dokumenty ?? []) dodaj(d, 'tytul');
    for (const w of r.wezly ?? []) { dodaj(w, 'tresc'); dodaj(w.fragment, 'cytat'); }
  }
  return pola;
}

/**
 * Anonimizacja całej sprawy jedną mapą znaczników: pisma (tekst i rozbiór), dokumenty, fakty, nazwy stron.
 * Nazwy stron ze `sprawa.strony` są dopisywane do `nazwy`, bo użytkownik je podał. Wejście się nie zmienia.
 * Pozycje cytatów (`od`, `do`) w kopii wskazują tekst oryginału; po rozbiorze i `przywroc` trzeba je policzyć
 * od nowa (przypnijCytaty, przypnijFakty).
 * @returns {{ sprawa: object, mapa: { znacznik, wartosc, rodzaj }[] }}
 */
export function anonimizujSprawe(sprawa, { nazwy = [] } = {}) {
  const kopia = structuredClone(sprawa);
  const strony = [kopia.strony?.moja?.nazwa, kopia.strony?.przeciwnik?.nazwa].filter((n) => typeof n === 'string' && n.trim());
  const wszystkie = [...nazwy, ...strony.filter((n) => !nazwy.some((x) => (typeof x === 'string' ? x : x?.wartosc) === n))];
  const pola = polaTekstoweSprawy(kopia);
  if (!pola.length) return { sprawa: kopia, mapa: [] };
  const { teksty, mapa } = anonimizujWiele(pola.map(([o, k]) => o[k]), { nazwy: wszystkie });
  pola.forEach(([o, k], i) => { o[k] = teksty[i]; });
  return { sprawa: kopia, mapa };
}
