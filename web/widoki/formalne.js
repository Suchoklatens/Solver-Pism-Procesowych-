// Krok „Formalne”: metryka pisma (formularz z POLA_METRYKI) i wynik kontroli formalnych.
import { $, el, przycisk, pole, wybor, komunikat, dzisiaj } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, formalne, polaDlaTypu, nazwaTypu, ETYKIETY_WAGI } from '../moduly.js';

export async function render() {
  const k = $('formalne-tresc');
  k.replaceChildren();
  const s = A.sprawa;
  const { pola, sprawdzFormalne } = await formalne();
  if (!pola) {
    k.append(el('p', 'niedostepne', MODULY.pola.niedostepny));
    if (!sprawdzFormalne) return;
  }
  if (!s.typ) {
    k.append(el('p', 'opis', 'Wybierz typ pisma w kroku 1; od niego zależy, które dane są potrzebne.'), przycisk('Przejdź do pisma', () => A.idz('pismo'), 'przycisk drugorzedny'));
    return;
  }
  k.append(el('p', 'opis', `Typ pisma: ${nazwaTypu(s.typ)}. Uzupełnij dane, od których zależą terminy, opłaty i właściwość.`));

  const formularz = el('form', 'formularz-metryki');
  formularz.addEventListener('submit', (e) => e.preventDefault());
  const tego = polaDlaTypu(pola, s.typ);
  if (pola && !tego.length) formularz.append(el('p', 'opis', 'Dla tego typu pisma formularz nie ma pól.'));
  for (const p of tego) formularz.append(kontrolkaPola(p));
  k.append(formularz);

  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const wynikBox = el('div', 'wynik-formalny');
  wynikBox.id = 'wynik-formalny';
  if (!sprawdzFormalne) {
    k.append(el('p', 'niedostepne', MODULY.formalne.niedostepny));
  } else {
    const b = przycisk('Sprawdź wymogi formalne', async () => {
      komunikat(status, 'Sprawdzam…');
      try {
        const w = await sprawdzFormalne({ typ: s.typ, metryka: s.metryka, tekst: s.tekst, naDzien: s.przepisy.naDzien || dzisiaj() });
        s.formalne.wynik = { kiedy: new Date().toISOString(), usterki: w?.usterki ?? [], wyliczenia: w?.wyliczenia ?? null };
        A.zmiana();
        komunikat(status, '');
        pokazWynik(wynikBox, s.formalne.wynik);
      } catch (e) {
        komunikat(status, `Błąd kontroli formalnej: ${e.message}`, true);
      }
    });
    b.id = 'sprawdz-formalne';
    k.append(b);
  }
  k.append(status, wynikBox);
  if (s.formalne.wynik) pokazWynik(wynikBox, s.formalne.wynik);
}

function opcjePola(p) {
  return (p.opcje ?? []).map((o) => (typeof o === 'object' && o !== null
    ? [String(o.wartosc ?? o.id ?? o.value), String(o.etykieta ?? o.nazwa ?? o.label ?? o.wartosc ?? o.id)]
    : [String(o), String(o)]));
}

function kontrolkaPola(p) {
  const m = A.sprawa.metryka;
  const id = `metryka-${p.id}`;
  const ustaw = (v) => {
    if (v === '' || v === null || v === undefined) delete m[p.id]; else m[p.id] = v;
    A.zmiana();
  };
  let k;
  switch (p.rodzaj) {
    case 'tak_nie':
      k = wybor([['', '—'], ['tak', 'tak'], ['nie', 'nie']], m[p.id] === true ? 'tak' : m[p.id] === false ? 'nie' : '', (v) => ustaw(v === 'tak' ? true : v === 'nie' ? false : ''));
      break;
    case 'wybor':
      k = wybor([['', '— wybierz —'], ...opcjePola(p)], m[p.id] ?? '', ustaw);
      break;
    case 'data':
      k = el('input');
      k.type = 'date';
      k.value = m[p.id] ?? '';
      k.addEventListener('change', () => ustaw(k.value));
      break;
    case 'kwota':
      k = el('input');
      k.inputMode = 'decimal';
      k.value = m[p.id] ?? '';
      k.placeholder = 'np. 12 345,67';
      k.addEventListener('input', () => ustaw(k.value.trim()));
      break;
    default:
      k = el('input');
      k.value = m[p.id] ?? '';
      k.addEventListener('input', () => ustaw(k.value.trim()));
  }
  k.id = id;
  return pole(p.etykieta ?? p.id, k, p.podpowiedz);
}

/** Wyliczenia mają kształt ustalany przez moduł; pokazujemy je ogólnie. */
function wartoscWyliczenia(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return v.wartosc ?? v.wynik ?? v.kwota ?? v.data ?? JSON.stringify(v);
  return String(v);
}

function pokazWynik(k, w) {
  k.replaceChildren();
  const usterki = w.usterki ?? [];
  k.append(el('h3', null, 'Wynik kontroli formalnej'));
  if (!usterki.length) k.append(el('p', 'czysto', 'Nie znaleziono usterek formalnych.'));
  const ul = el('ul', 'lista');
  for (const u of usterki) {
    const li = el('li', u.waga);
    li.append(el('span', 'waga', ETYKIETY_WAGI[u.waga] ?? u.waga), el('span', null, u.opis));
    if (u.zrodlo) li.append(el('span', 'cichy maly blok', `Podstawa: ${typeof u.zrodlo === 'string' ? u.zrodlo : JSON.stringify(u.zrodlo)}`));
    ul.append(li);
  }
  k.append(ul);
  const wyl = w.wyliczenia;
  if (wyl && (Array.isArray(wyl) ? wyl.length : Object.keys(wyl).length)) {
    k.append(el('h4', null, 'Wyliczenia'));
    const dl = el('dl', 'wyliczenia');
    const wpisy = Array.isArray(wyl)
      ? wyl.map((x, i) => [x?.etykieta ?? x?.nazwa ?? x?.opis ?? `Pozycja ${i + 1}`, x, x?.podstawa ?? x?.zrodlo])
      : Object.entries(wyl).map(([klucz, x]) => [x?.etykieta ?? klucz, x, x?.podstawa ?? x?.zrodlo]);
    for (const [etykieta, x, podstawa] of wpisy) {
      dl.append(el('dt', null, etykieta));
      const dd = el('dd', null, wartoscWyliczenia(x));
      if (podstawa) dd.append(el('span', 'cichy maly blok', `Podstawa: ${typeof podstawa === 'string' ? podstawa : JSON.stringify(podstawa)}`));
      dl.append(dd);
    }
    k.append(dl);
  }
}
