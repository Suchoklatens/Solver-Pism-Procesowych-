// Krok 1: tekst pisma, typ, dokumenty powiązane i anonimizacja.
import { $, el, przycisk, pole, wybor, komunikat, rosnace, odmiana, skroc } from '../dom.js';
import { A } from '../kontekst.js';
import {
  MODULY, ROLE, ETYKIETY_ROL, typyPism, tekstZPliku, anonimizacja, przygotujTeksty, Niedostepny, dostawcaZUstawien,
} from '../moduly.js';
import { PROCEDURY, nazwaProcedury, nazwaTypu } from '../typy.js';
import { nowyDokument, ROLA_Z_ZLOZYL, ZLOZYL_Z_ROLI } from '../stan.js';
import { STRONY_PISMA } from '../pojedynek.js';
import { rozlozModelem, przeszkodaModelu } from './rozbior.js';
import { sprawdzWTle } from './przepisy.js';

let odlozonaAnonimizacja = null;

export async function render() {
  const s = A.sprawa;
  const typ = $('typ-pisma');
  typ.replaceChildren(new Option('— wybierz typ pisma —', ''));
  const typy = await typyPism();
  const procedury = [...PROCEDURY.map(([id]) => id), ...new Set(typy.map((t) => t.procedura).filter((p) => !PROCEDURY.some(([id]) => id === p)))];
  for (const p of procedury) {
    const tej = typy.filter((t) => t.procedura === p);
    if (!tej.length) continue;
    const grupa = document.createElement('optgroup');
    grupa.label = nazwaProcedury(p);
    for (const t of tej) grupa.append(new Option(t.nazwa, t.id));
    typ.append(grupa);
  }
  typ.append(new Option('Własne (wpisz, jakie to pismo)…', WLASNE));
  // typ spoza listy (wpisany własnymi słowami albo z rozbioru modelu) pokazujemy jako „Własne” z polem tekstowym
  const znany = !s.typ || [...typ.options].some((o) => o.value === s.typ && o.value !== WLASNE);
  const wlasne = !znany || (wlasneWybrane && !s.typ);
  typ.value = wlasne ? WLASNE : s.typ ?? '';
  $('pole-typ-wlasny').hidden = !wlasne;
  const pw = $('typ-wlasny');
  if (wlasne && document.activeElement !== pw) pw.value = !s.typ ? '' : /^[a-z0-9_]+$/.test(s.typ) ? nazwaTypu(s.typ) : s.typ;

  const tekst = $('tekst-pisma');
  if (tekst.value !== s.tekst) tekst.value = s.tekst;
  rosnace(tekst);
  licznik();
  renderDokumenty();
  pokazCel($('dokad-pismo'));
  naglowekPisma();
  await renderAnonimizacja();
}

/** Czy przed wysłaniem do modelu tekst ma być anonimizowany (przy zewnętrznym domyślnie tak). */
export function anonimizowac() {
  const an = A.sprawa.anonimizacja;
  return dostawcaZUstawien(A.ustawienia).lokalny ? !!an.lokalnieTez : !an.bezAnonimizacji;
}

/** Jedno zdanie o tym, dokąd trafi tekst po kliknięciu „Rozłóż modelem”. */
export function opisCelu() {
  const d = dostawcaZUstawien(A.ustawienia);
  if (d.lokalny) {
    return {
      lokalny: true,
      tekst: 'Pismo zostaje na tym urządzeniu (model lokalny; na telefonie nie działa).',
    };
  }
  const anon = anonimizowac() && A.dostepne.anonimizacja;
  return {
    lokalny: false,
    tekst: anon
      ? `Tekst po anonimizacji trafi do: ${(d.nazwa ?? d.host).split(' (')[0]}.`
      : `Uwaga: tekst trafi do ${(d.nazwa ?? d.host).split(' (')[0]} bez anonimizacji.`,
    ostrzezenie: !anon,
  };
}

/** Wpisuje opis celu do elementu (krok „Pismo”, krok „Rozbiór”). */
export function pokazCel(element) {
  if (!element) return;
  const c = opisCelu();
  element.replaceChildren(c.tekst);
  element.className = `dokad ${c.lokalny ? 'dokad-lokalnie' : c.ostrzezenie ? 'dokad-ostrzezenie' : 'dokad-zewnetrznie'}`;
}

/** Które pismo sprawy jest bieżące (gdy sprawa ma ich kilka) i skrót do ekranu sprawy. */
function naglowekPisma() {
  const k = $('naglowek-pisma');
  if (!k) return;
  k.replaceChildren();
  const d = A.sprawa.dane;
  const p = d.pisma.find((x) => x.id === d.biezace);
  if (!p) return;
  k.append(el('span', `znacznik-strony strona-${p.strona}`, STRONY_PISMA[p.strona] ?? p.strona));
  k.append(el('span', null, d.pisma.length > 1 ? ` Pismo ${p.id} z ${d.pisma.length} w sprawie. ` : ' Pierwsze pismo sprawy. '));
  k.append(przycisk(d.pisma.length > 1 ? 'Wszystkie pisma sprawy' : 'Dodaj pismo przeciwnika albo sądu', () => A.idz('sprawa'), 'przycisk-link'));
}

function licznik() {
  const n = A.sprawa.tekst.trim() ? A.sprawa.tekst.trim().split(/\s+/).length : 0;
  $('info-pisma').textContent = n ? `${n} ${odmiana(n, ['słowo', 'słowa', 'słów'])}` : 'Brak tekstu';
  $('wstaw-przyklad').hidden = n > 0;
  $('zobacz-wynik').hidden = !A.sprawa.wynik;
}

export function podlacz() {
  $('typ-pisma').addEventListener('change', (e) => {
    wlasneWybrane = e.target.value === WLASNE;
    $('pole-typ-wlasny').hidden = !wlasneWybrane;
    A.sprawa.typ = wlasneWybrane ? $('typ-wlasny').value.trim() : e.target.value;
    A.zmiana();
    if (wlasneWybrane) $('typ-wlasny').focus();
  });
  $('typ-wlasny').addEventListener('input', (e) => { A.sprawa.typ = e.target.value.trim(); A.zmiana(); });
  $('tekst-pisma').addEventListener('input', (e) => {
    A.sprawa.tekst = e.target.value;
    A.zmiana();
    licznik();
    clearTimeout(odlozonaAnonimizacja);
    odlozonaAnonimizacja = setTimeout(() => renderAnonimizacja(), 900);
  });
  $('plik-pisma').addEventListener('change', async (e) => {
    const plik = e.target.files?.[0];
    e.target.value = '';
    if (!plik) return;
    const t = await czytajPlik(plik, $('status-pliku'));
    if (t === null) return;
    if (A.sprawa.tekst.trim() && !confirm('Zastąpić obecny tekst pisma treścią pliku?')) return;
    A.sprawa.tekst = t;
    $('tekst-pisma').value = t;
    $('tekst-pisma').dispatchEvent(new Event('input'));
  });
  $('dodaj-dokument').addEventListener('click', () => dodajDokument($('lista-dokumentow')));
  $('wstaw-przyklad').addEventListener('click', wstawPrzyklad);
  $('sprawdz-pismo').addEventListener('click', sprawdzPismo);
}

const WLASNE = '__wlasne';
let wlasneWybrane = false;

/** Jeden przycisk zamiast kroków: rozbiór modelem, w tle kontrola przepisów, potem solver i ekran wyniku. */
async function sprawdzPismo() {
  const status = $('status-sprawdzania');
  const p = przeszkodaModelu();
  if (p) {
    status.replaceChildren(p.tekst, ...(p.krok ? [' ', przycisk(p.etykieta, () => A.idz(p.krok), 'przycisk-link')] : []));
    status.classList.add('blad');
    return;
  }
  status.classList.remove('blad');
  await rozlozModelem({
    ui: { status, postep: $('postep-sprawdzania'), log: $('log-sprawdzania'), napis: $('tekst-sprawdzania'), przycisk: 'sprawdz-pismo' },
    potem: async () => {
      komunikat(status, '');
      sprawdzWTle(); // bez await: przepisy dochodzą do wyniku, gdy API Sejmu odpowie
      A.idz('wynik', { przelicz: true });
    },
  });
}

/** Fikcyjna apelacja z wyrokiem (przyklady/teksty/): do wypróbowania modelu bez własnego pisma, także na telefonie. */
async function wstawPrzyklad() {
  const status = $('status-pliku');
  try {
    const p = await (await fetch('przyklady/teksty/apelacja-z-wyrokiem.json')).json();
    A.sprawa.typ = p.typ;
    A.sprawa.tekst = p.tekst;
    for (const d of p.dokumenty ?? []) A.sprawa.dokumenty.push(nowyDokument(A.sprawa.dane, d));
    A.zmiana();
    await render();
    komunikat(status, 'Wstawiono przykładową apelację z wyrokiem (dane fikcyjne). Teraz „Sprawdź pismo”.');
  } catch (e) {
    komunikat(status, `Nie udało się wczytać przykładu: ${e.message}`, true);
  }
}

async function czytajPlik(plik, status) {
  komunikat(status, `Czytam plik ${plik.name}…`);
  try {
    const t = await tekstZPliku(plik);
    komunikat(status, `Wczytano ${plik.name}.`);
    return t;
  } catch (e) {
    komunikat(status, e instanceof Niedostepny ? e.message : `Nie udało się odczytać pliku: ${e.message}`, true);
    return null;
  }
}

// ---------------------------------------------------------------- dokumenty powiązane

/** Dodaje pusty dokument stanu faktycznego i przerysowuje listę w `kontener`. */
export function dodajDokument(kontener, zlozyl = 'sad') {
  const dok = nowyDokument(A.sprawa.dane, { zlozyl });
  A.sprawa.dokumenty.push(dok);
  A.zmiana();
  renderDokumenty(kontener);
  document.querySelector(`#dokument-${dok.id} input`)?.focus();
  return dok;
}

/** Lista dokumentów stanu faktycznego z edycją (krok „Pismo” i ekran „Stan faktyczny”). */
export function renderDokumenty(kontener = $('lista-dokumentow')) {
  if (!kontener) return;
  kontener.replaceChildren();
  if (!A.sprawa.dokumenty.length) return;
  for (const d of A.sprawa.dokumenty) {
    const karta = el('div', 'karta dokument');
    karta.id = `dokument-${d.id}`;
    const tytul = el('input');
    tytul.value = d.tytul;
    tytul.placeholder = 'np. Wyrok Sądu Rejonowego z 12 marca 2026 r.';
    tytul.addEventListener('input', () => { d.tytul = tytul.value; A.zmiana(); });
    const rola = wybor(ROLE.map((r) => [r, ETYKIETY_ROL[r] ?? r]), d.rola ?? ROLA_Z_ZLOZYL[d.zlozyl] ?? 'zalacznik', (v) => { d.rola = v; d.zlozyl = ZLOZYL_Z_ROLI[v] ?? 'nieznany'; A.zmiana(); });
    const data = el('input');
    data.type = 'date';
    data.value = d.data ?? '';
    data.addEventListener('change', () => { d.data = data.value || null; A.zmiana(); });
    const tekst = rosnace(el('textarea', 'tekst-prawniczy'));
    tekst.rows = 5;
    tekst.value = d.tekst;
    tekst.addEventListener('input', () => {
      d.tekst = tekst.value;
      A.zmiana();
      clearTimeout(odlozonaAnonimizacja);
      odlozonaAnonimizacja = setTimeout(() => renderAnonimizacja(), 900);
    });
    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const plik = el('input');
    plik.type = 'file';
    plik.accept = '.txt,.md,.docx,.pdf,text/plain';
    plik.className = 'ukryty-plik';
    plik.addEventListener('change', async () => {
      const f = plik.files?.[0];
      plik.value = '';
      if (!f) return;
      const t = await czytajPlik(f, status);
      if (t === null) return;
      d.tekst = t;
      tekst.value = t;
      tekst.dispatchEvent(new Event('input'));
    });
    const etPliku = el('label', 'przycisk drugorzedny plik', 'Wczytaj plik');
    etPliku.append(plik);

    karta.append(
      pole('Tytuł dokumentu', tytul),
      pole('Rola (kto złożył)', rola),
      pole('Data dokumentu', data),
      pole('Tekst dokumentu', tekst),
    );
    const rzad = el('div', 'grupa-przyciskow');
    rzad.append(etPliku, przycisk('Usuń dokument', () => {
      if (!confirm(`Usunąć dokument „${d.tytul || d.id}”?`)) return;
      A.sprawa.dokumenty = A.sprawa.dokumenty.filter((x) => x !== d);
      A.zmiana();
      renderDokumenty(kontener);
      renderAnonimizacja();
    }, 'przycisk drugorzedny niebezpieczny'));
    karta.append(rzad, status);
    kontener.append(karta);
  }
}

// ---------------------------------------------------------------- anonimizacja

const RODZAJE_DANYCH = {
  pesel: 'PESEL', nip: 'NIP', regon: 'REGON', krs: 'KRS', email: 'adres e-mail', telefon: 'telefon', iban: 'numer rachunku',
  rachunek: 'numer rachunku', ksiega_wieczysta: 'księga wieczysta', adres: 'adres', kod_pocztowy: 'kod pocztowy', dowod: 'dowód osobisty', sygnatura: 'sygnatura',
  data_urodzenia: 'data urodzenia', nazwisko: 'nazwisko', osoba: 'osoba', firma: 'firma',
};

function teksty() {
  return [A.sprawa.tekst, ...A.sprawa.powiazane.map((d) => d.tekst)];
}

/** Kandydaci na nazwy i nazwy wybrane do anonimizacji. */
async function nazwy(m) {
  const an = A.sprawa.anonimizacja;
  const kandydaci = new Set();
  if (m?.kandydaciNaNazwy) {
    for (const t of teksty()) {
      if (!t.trim()) continue;
      try { for (const k of m.kandydaciNaNazwy(t)) kandydaci.add(k); } catch (e) { console.warn(e); }
    }
  }
  const wybrane = [...kandydaci].filter((k) => !an.odznaczone.includes(k));
  return { kandydaci: [...kandydaci], wybrane: [...new Set([...wybrane, ...an.wlasne])] };
}

/**
 * Wejście do modelu dla pisma bieżącego: oryginalne teksty, potwierdzone nazwy i decyzja o anonimizacji.
 * Rzuca błąd z wyjaśnieniem, gdy wysłanie nie jest dozwolone (model zewnętrzny bez modułu anonimizacji i bez zgody).
 * Zwraca { tekst, dokumenty: [{ id, rola, tytul, tekst }], nazwy, anonimizuj }.
 */
export async function wejscieModelu() {
  const s = A.sprawa;
  const lokalny = dostawcaZUstawien(A.ustawienia).lokalny;
  const m = await anonimizacja();
  let anonimizuj = anonimizowac();
  if (anonimizuj && !m?.anonimizuj) {
    if (!lokalny) throw new Error('Brak modułu anonimizacji, a model jest zewnętrzny. Wybierz model lokalny albo zaznacz w kroku „Pismo”, że świadomie wysyłasz tekst bez anonimizacji.');
    anonimizuj = false; // tekst i tak nie opuszcza urządzenia
  }
  const { wybrane } = anonimizuj ? await nazwy(m) : { wybrane: [] };
  return { tekst: s.tekst, dokumenty: s.powiazane, nazwy: wybrane, anonimizuj };
}

/** Teksty dokładnie w tej postaci, w jakiej trafią do modelu (podgląd przed wysłaniem). */
export async function przygotujDoModelu() {
  return przygotujTeksty(await wejscieModelu());
}

async function renderAnonimizacja() {
  const panel = $('panel-anonimizacji');
  if (panel.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text') return;
  const an = A.sprawa.anonimizacja;
  const m = await anonimizacja();
  panel.replaceChildren();

  const d = dostawcaZUstawien(A.ustawienia);
  const przelacznik = (pole2, etykieta) => {
    const l = el('label', 'wybor-pole');
    const c = el('input');
    c.type = 'checkbox';
    c.id = `anonimizacja-${pole2}`;
    c.checked = !!an[pole2];
    c.addEventListener('change', () => {
      an[pole2] = c.checked;
      A.zmiana();
      pokazCel($('dokad-pismo'));
      renderAnonimizacja();
    });
    l.append(c, el('span', null, etykieta));
    return l;
  };
  if (d.lokalny) {
    if (m?.anonimizuj) panel.append(przelacznik('lokalnieTez', 'Anonimizuj także przy modelu lokalnym'));
    else panel.append(el('p', 'niedostepne', MODULY.anonimizacja.niedostepny));
  } else {
    if (!m?.anonimizuj) panel.append(el('p', 'niedostepne', `${MODULY.anonimizacja.niedostepny} Bez niej tekst nie zostanie wysłany do modelu zewnętrznego, chyba że świadomie na to pozwolisz.`));
    panel.append(przelacznik('bezAnonimizacji', 'Świadomie wysyłam tekst bez anonimizacji (np. pismo już zanonimizowane ręcznie)'));
  }
  if (!m?.anonimizuj || !anonimizowac()) return;

  if (!teksty().some((t) => t.trim())) {
    panel.append(el('p', 'opis', 'Wklej tekst, a pokażę wykryte dane osobowe i nazwy do ukrycia.'));
    return;
  }

  // dane wykryte automatycznie
  const dane = new Map();
  if (m.znajdzDane) {
    for (const t of teksty()) {
      if (!t.trim()) continue;
      try {
        for (const d of m.znajdzDane(t)) {
          const klucz = `${d.rodzaj}|${d.wartosc}`;
          dane.set(klucz, { ...d, ile: (dane.get(klucz)?.ile ?? 0) + 1 });
        }
      } catch (e) { console.warn(e); }
    }
  }
  const h = el('h4', null, `Wykryte dane (${dane.size})`);
  panel.append(h);
  if (!dane.size) panel.append(el('p', 'opis', 'Nie wykryto numerów, adresów ani innych danych rozpoznawanych automatycznie.'));
  else {
    const ul = el('ul', 'lista-danych');
    for (const d of dane.values()) {
      const li = el('li');
      li.append(el('span', 'znacznik-rodzaju', RODZAJE_DANYCH[d.rodzaj] ?? d.rodzaj), ` ${d.wartosc}`);
      if (d.ile > 1) li.append(el('span', 'cichy', ` (${d.ile}×)`));
      ul.append(li);
    }
    panel.append(ul, el('p', 'podpowiedz', 'Te dane zostaną zastąpione znacznikami automatycznie.'));
  }

  // nazwy do zaznaczenia
  const { kandydaci } = await nazwy(m);
  panel.append(el('h4', null, 'Nazwiska i nazwy do ukrycia'));
  if (!kandydaci.length) panel.append(el('p', 'opis', 'Nie znaleziono kandydatów na nazwiska ani nazwy firm.'));
  const fs = el('fieldset', 'lista-wyboru');
  const legenda = el('legend', 'sr', 'Kandydaci na nazwy do ukrycia');
  fs.append(legenda);
  for (const k of kandydaci) {
    const l = el('label', 'wybor-pole');
    const c = el('input');
    c.type = 'checkbox';
    c.checked = !an.odznaczone.includes(k);
    c.addEventListener('change', () => {
      an.odznaczone = c.checked ? an.odznaczone.filter((x) => x !== k) : [...an.odznaczone, k];
      A.zmiana();
    });
    l.append(c, el('span', null, k));
    fs.append(l);
  }
  for (const w of an.wlasne) {
    const l = el('div', 'wybor-pole');
    l.append(el('span', null, w), przycisk('Usuń', () => {
      an.wlasne = an.wlasne.filter((x) => x !== w);
      A.zmiana();
      renderAnonimizacja();
    }, 'przycisk maly drugorzedny'));
    fs.append(l);
  }
  panel.append(fs);

  const dodaj = el('input');
  dodaj.type = 'text';
  dodaj.placeholder = 'np. Kowalski albo Budimex';
  const dodajNazwe = () => {
    const v = dodaj.value.trim();
    if (!v) return;
    if (!an.wlasne.includes(v)) an.wlasne.push(v);
    A.zmiana();
    dodaj.value = '';
    dodaj.blur();
    renderAnonimizacja();
  };
  dodaj.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); dodajNazwe(); } });
  const rzad = el('div', 'rzad dolem');
  rzad.append(pole('Dodaj nazwę do ukrycia', dodaj), przycisk('Dodaj', dodajNazwe, 'przycisk drugorzedny'));
  panel.append(rzad);

  const granice = el('details', 'granice-anonimizacji');
  granice.append(
    el('summary', null, 'Czego anonimizacja nie łapie'),
    el('p', 'opis', 'Osób i firm spoza listy, odmian (Paweł, Pawła), dat urodzenia, numerów rejestracyjnych, faktur, działek, adresów bez „ul.”. Przeczytaj podgląd.'),
  );
  panel.append(granice);

  // podgląd
  const podglad = el('details', 'podglad-anonimizacji');
  podglad.append(el('summary', null, 'Podgląd tekstu po anonimizacji (to zobaczy model)'));
  podglad.id = 'podglad-anonimizacji';
  podglad.addEventListener('toggle', async () => {
    if (!podglad.open) return;
    const cel = podglad.querySelector('.podglad-tresc') ?? el('div', 'podglad-tresc');
    cel.replaceChildren(el('p', 'opis', 'Przygotowuję podgląd…'));
    podglad.append(cel);
    try {
      const p = await przygotujDoModelu();
      cel.replaceChildren();
      cel.append(el('h5', null, 'Pismo'), el('pre', 'tekst-prawniczy pre-zawijany', p.tekst || '(brak tekstu)'));
      for (const d of p.dokumenty) cel.append(el('h5', null, `${ETYKIETY_ROL[d.rola] ?? d.rola}: ${d.tytul || d.id}`), el('pre', 'tekst-prawniczy pre-zawijany', d.tekst || '(brak tekstu)'));
      if (p.mapa.length) {
        const t = el('details', 'mapa');
        t.append(el('summary', null, `Mapa znaczników (${p.mapa.length}), zostaje na urządzeniu`));
        const ul = el('ul', 'lista-danych');
        for (const z of p.mapa) ul.append(el('li', null, `${z.znacznik} = ${skroc(z.wartosc, 60)}`));
        t.append(ul);
        cel.append(t);
      }
    } catch (e) {
      cel.replaceChildren(el('p', 'blad', e.message));
    }
  });
  panel.append(podglad);
}
