// Krok „Przepisy”: kontrola powołań w tekście pisma, pojedynczy artykuł i brzmienie na dzień.
import { $, el, komunikat, rosnace, dzisiaj } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, AKTY, Problem, przepisy, ETYKIETY_WAGI } from '../moduly.js';

export async function render() {
  const s = A.sprawa;
  const p = s.przepisy;
  const tekst = $('tekst-powolan');
  const wartosc = p.tekst ?? s.tekst;
  if (tekst.value !== wartosc) tekst.value = wartosc;
  rosnace(tekst);
  $('na-dzien').value = p.naDzien || dzisiaj();
  const zd = $('na-dzien-zdarzenia');
  zd.value = p.naDzienZdarzenia || '';
  zd.disabled = !A.dostepne.naDzien;
  $('info-na-dzien').textContent = A.dostepne.naDzien
    ? 'Gdy podasz datę zdarzenia, artykuły zostaną porównane z brzmieniem z tego dnia.'
    : MODULY.naDzien.niedostepny;
  if (p.wynik) pokazWynik(p.wynik);

  const akt = $('akt');
  if (!akt.options.length) for (const a of AKTY) akt.append(new Option(`${a.nazwa} (${a.skroty[0]})`, a.eli));
  const nd = $('panel-na-dzien');
  nd.hidden = !A.dostepne.naDzien;
  $('dzien-brzmienia').value ||= p.naDzienZdarzenia || dzisiaj();
}

export function podlacz() {
  $('tekst-powolan').addEventListener('input', (e) => { A.sprawa.przepisy.tekst = e.target.value; A.zmiana(); });
  $('uzyj-tekstu-pisma').addEventListener('click', () => {
    A.sprawa.przepisy.tekst = null;
    $('tekst-powolan').value = A.sprawa.tekst;
    $('tekst-powolan').dispatchEvent(new Event('input'));
    A.sprawa.przepisy.tekst = null;
    A.zmiana();
  });
  $('na-dzien').addEventListener('change', (e) => { A.sprawa.przepisy.naDzien = e.target.value; A.zmiana(); });
  $('na-dzien-zdarzenia').addEventListener('change', (e) => { A.sprawa.przepisy.naDzienZdarzenia = e.target.value; A.zmiana(); });
  $('sprawdz-powolania').addEventListener('click', sprawdzPowolania);
  $('pobierz-artykul').addEventListener('click', pokazArtykul);
  $('pobierz-brzmienie').addEventListener('click', pokazBrzmienie);
}

function ocenaPowolania(p) {
  if (!p.wynik) return 'nie sprawdzono';
  if (!p.wynik.znaleziony) return 'nie istnieje';
  return p.wynik.uchylony ? 'nie obowiązuje' : 'istnieje';
}

async function sprawdzPowolania() {
  const stan = $('status-powolan');
  const tekst = $('tekst-powolan').value;
  if (!tekst.trim()) { komunikat(stan, 'Brak tekstu do sprawdzenia.', true); return; }
  komunikat(stan, 'Sprawdzam w API Sejmu… Pierwsze sprawdzenie aktu trwa dłużej, bo pobiera jego tekst.');
  $('sprawdz-powolania').disabled = true;
  try {
    const { kontrolujPowolania, naDzien } = await przepisy();
    const opcje = { naDzien: $('na-dzien').value || undefined };
    if (naDzien && $('na-dzien-zdarzenia').value) opcje.naDzienZdarzenia = $('na-dzien-zdarzenia').value;
    const wynik = await kontrolujPowolania(tekst, opcje);
    const zapis = {
      kiedy: new Date().toISOString(),
      naDzien: opcje.naDzien,
      naDzienZdarzenia: opcje.naDzienZdarzenia,
      usterki: wynik.usterki.map((u) => ({ waga: u.waga, kod: u.kod, opis: u.opis, linia: u.linia })),
      powolania: wynik.powolania.map((p) => ({ linia: p.linia, powolanie: p.powolanie, akt: p.akt?.nazwa ?? null, ocena: ocenaPowolania(p) })),
    };
    A.sprawa.przepisy.wynik = zapis;
    A.zmiana();
    pokazWynik(zapis);
    komunikat(stan, zapis.powolania.length
      ? `Powołań artykułów: ${zapis.powolania.length}. Usterek i uwag: ${zapis.usterki.length}.`
      : 'Nie znaleziono powołań artykułów. Nietypowe formy mogą zostać pominięte, więc sprawdź tekst także wzrokiem.');
  } catch (e) {
    komunikat(stan, e instanceof Problem ? e.message : `Błąd: ${e.message}`, true);
  } finally {
    $('sprawdz-powolania').disabled = false;
  }
}

/**
 * Kontrola powołań w tle po „Sprawdź pismo”: tekst pisma, stan na dziś. Wynik trafia do sprawy (ekran „Przepisy”
 * i karta w wyniku); błąd sieci nie przerywa sprawdzania pisma, tylko zostaje zapisany.
 */
let wTle = false;
export const przepisyWToku = () => wTle;

export async function sprawdzWTle() {
  const s = A.sprawa;
  s.przepisy.tekst = null;
  wTle = true;
  s.przepisy.blad = null;
  document.dispatchEvent(new Event('przepisy'));
  try {
    const { kontrolujPowolania } = await przepisy();
    const naDzien = dzisiaj();
    const wynik = await kontrolujPowolania(s.tekst, { naDzien });
    s.przepisy.wynik = {
      kiedy: new Date().toISOString(),
      naDzien,
      usterki: wynik.usterki.map((u) => ({ waga: u.waga, kod: u.kod, opis: u.opis, linia: u.linia })),
      powolania: wynik.powolania.map((p) => ({ linia: p.linia, powolanie: p.powolanie, akt: p.akt?.nazwa ?? null, ocena: ocenaPowolania(p) })),
    };
  } catch (e) {
    s.przepisy.blad = e instanceof Problem ? e.message : `Nie udało się sprawdzić przepisów: ${e.message}`;
  } finally {
    wTle = false;
    A.zmiana();
    document.dispatchEvent(new Event('przepisy'));
  }
}

function pokazWynik(w) {
  const usterki = $('usterki-powolan');
  const lista = $('cytowania');
  usterki.replaceChildren();
  lista.replaceChildren();
  if (!w.powolania.length) return;
  if (!w.usterki.length) usterki.append(el('li', 'czysto', 'Wszystkie powołane artykuły istnieją i obowiązują, a teksty jednolite są aktualne.'));
  for (const u of w.usterki) {
    const li = el('li', u.waga);
    li.append(el('span', 'waga', ETYKIETY_WAGI[u.waga] ?? u.waga), el('span', null, u.opis));
    usterki.append(li);
  }
  for (const p of w.powolania) {
    const li = el('li', 'powolanie');
    const klasa = p.ocena === 'istnieje' ? 'zamkniete' : p.ocena === 'nie sprawdzono' ? 'niezweryfikowane' : 'otwarte';
    li.append(el('span', 'cichy maly', `linia ${p.linia}`), el('strong', null, p.powolanie), el('span', null, p.akt ?? 'akt nieznany'), el('span', `stan stan-${klasa}`, p.ocena));
    lista.append(li);
  }
}

async function pokazArtykul() {
  const pole2 = $('przepis');
  pole2.replaceChildren(el('p', 'opis', 'Pobieram z API Sejmu…'));
  $('pobierz-artykul').disabled = true;
  try {
    const { klient } = await przepisy();
    const a = await klient.artykul($('akt').value, $('artykul').value);
    pole2.replaceChildren();
    pole2.append(el('p', 'zrodlo', `${a.tytul}\nCzytane z: ${a.przeczytany} (${a.dlaczego}), format ${a.format}${a.strony ? `, strona ${a.strony.join(', ')}` : ''}`));
    if (!a.znaleziony) {
      pole2.append(el('p', 'blad', `${a.artykul} nie występuje w tym tekście.${a.mozeChodziloO?.length ? ` Może zgubił się indeks górny: ${a.mozeChodziloO.join(', ')}.` : ''}`));
      return;
    }
    if (a.uchylony) pole2.append(el('p', 'blad', 'Ten artykuł nie obowiązuje w tym tekście (uchylony, pominięty albo utracił moc).'));
    if (a.format === 'pdf') pole2.append(el('p', 'zrodlo', 'Tekst odczytany maszynowo z PDF. Przed zacytowaniem porównaj go ze stroną źródła.'));
    pole2.append(el('div', 'tekst-przepisu tekst-prawniczy', a.tekst.join('\n')));
    for (const [znak, tresc] of a.przypisy ?? []) pole2.append(el('p', 'zrodlo', `${znak} ${tresc}`));
  } catch (e) {
    pole2.replaceChildren(el('p', 'blad', e instanceof Problem ? e.message : `Błąd: ${e.message}`));
  } finally {
    $('pobierz-artykul').disabled = false;
  }
}

const STATUSY_BRZMIENIA = {
  potwierdzone: 'Brzmienie potwierdzone na ten dzień',
  niepotwierdzone: 'Brzmienia na ten dzień nie udało się potwierdzić',
  brak_artykulu: 'Artykułu nie było w tym dniu',
  blad: 'Błąd przy ustalaniu brzmienia',
};

async function pokazBrzmienie() {
  const cel = $('brzmienie');
  cel.replaceChildren(el('p', 'opis', 'Ustalam brzmienie…'));
  $('pobierz-brzmienie').disabled = true;
  try {
    const { brzmienieNaDzien } = await przepisy();
    if (!brzmienieNaDzien) throw new Error(MODULY.naDzien.niedostepny);
    const b = await brzmienieNaDzien($('akt').value, $('artykul').value, $('dzien-brzmienia').value);
    cel.replaceChildren();
    cel.append(el('p', b.status === 'potwierdzone' ? 'czysto' : b.status === 'niepotwierdzone' ? 'ostrzezenie' : 'blad', STATUSY_BRZMIENIA[b.status] ?? b.status));
    if (b.tekst) cel.append(el('div', 'tekst-przepisu tekst-prawniczy', Array.isArray(b.tekst) ? b.tekst.join('\n') : b.tekst));
    const meta = [];
    if (b.zrodlo) meta.push(`Źródło: ${typeof b.zrodlo === 'string' ? b.zrodlo : JSON.stringify(b.zrodlo)}`);
    if (b.podstawa) meta.push(`Podstawa: ${typeof b.podstawa === 'string' ? b.podstawa : JSON.stringify(b.podstawa)}`);
    if (meta.length) cel.append(el('p', 'zrodlo', meta.join('\n')));
    if (b.nowelizacje?.length) {
      const ul = el('ul', 'lista');
      for (const n of b.nowelizacje) ul.append(el('li', null, typeof n === 'string' ? n : [n.eli ?? n.adres, n.od ?? n.in_force ?? n.wejscie, n.opis].filter(Boolean).join(', ') || JSON.stringify(n)));
      cel.append(el('h4', null, 'Nowelizacje'), ul);
    }
    for (const u of b.uwagi ?? []) cel.append(el('p', 'uwaga', typeof u === 'string' ? u : u.opis ?? JSON.stringify(u)));
  } catch (e) {
    cel.replaceChildren(el('p', 'blad', e instanceof Problem ? e.message : `Błąd: ${e.message}`));
  } finally {
    $('pobierz-brzmienie').disabled = false;
  }
}

