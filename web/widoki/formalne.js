// Krok „Formalne”: metryka pisma (formularz z POLA_METRYKI) i wynik kontroli formalnych.
// Zasada metryki (formalne/pola.js): pole pominięte znaczy „nie wiem, nie sprawdzaj”;
// „nie” albo pusty napis znaczy „pismo tego nie zawiera”.
import { $, el, przycisk, pole, wybor, komunikat, dzisiaj } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, formalne, polaDlaTypu, nazwaTypu, typFormalny, ETYKIETY_WAGI } from '../moduly.js';
import { proceduraTypu, nazwaProcedury, znanyTyp } from '../typy.js';
import { blokZrodel } from '../zrodla.js';

const ETYKIETY_OPCJI = {
  cywilna: 'cywilna', administracyjna: 'administracyjna', sadowoadministracyjna: 'sądowoadministracyjna', karna: 'karna',
  papierowa: 'papierowa', elektroniczna: 'elektroniczna', calosc: 'w całości', czesc: 'w części', nie_wskazano: 'pismo nie wskazuje zakresu',
  ogolna: 'ogólna', czynnosci_bankowe_konsument: 'czynności bankowe, konsument (art. 13a)', inna_szczegolna: 'inna z opłatą szczególną',
};

export async function render() {
  const k = $('formalne-tresc');
  k.replaceChildren();
  const s = A.sprawa;
  const { pola, typyFormalne, sprawdzFormalne } = await formalne();
  if (!pola) {
    k.append(el('p', 'niedostepne', MODULY.pola.niedostepny));
    if (!sprawdzFormalne) return;
  }
  if (!s.typ) {
    k.append(el('p', 'opis', 'Wybierz typ pisma w kroku 1; od niego zależy, które dane są potrzebne.'), przycisk('Przejdź do pisma', () => A.idz('pismo'), 'przycisk drugorzedny'));
    return;
  }
  // typ wpisany własnymi słowami: kontrole formalne biorą typ, który model ustalił w rozbiorze (gdy jest na liście)
  const typSprawdzany = znanyTyp(s.typ) ? s.typ : znanyTyp(s.rozbior?.pismo?.typ) ? s.rozbior.pismo.typ : s.typ;
  const procedura = s.rozbior?.pismo?.procedura ?? proceduraTypu(typSprawdzany) ?? 'cywilna';
  const tf = !znanyTyp(typSprawdzany) && procedura !== 'cywilna' ? null : typFormalny(typSprawdzany, typyFormalne);
  if (s.metryka.procedura === undefined && procedura) s.metryka.procedura = procedura;
  const nazwa = typSprawdzany !== s.typ ? `${nazwaTypu(s.typ)} (sprawdzane jako: ${nazwaTypu(typSprawdzany).toLowerCase()})` : nazwaTypu(s.typ);
  k.append(el('p', 'opis', tf && tf !== typSprawdzany
    ? `Typ pisma: ${nazwa}. Kontrole formalne nie mają reguł szczególnych dla tego typu, więc sprawdzają wymogi ogólne pisma procesowego (art. 126 KPC).`
    : tf ? `Typ pisma: ${nazwa}. Uzupełnij dane, od których zależą elementy pisma, opłata i termin.`
      : `Typ pisma: ${nazwa} (${nazwaProcedury(procedura).toLowerCase()}). Kontrole formalne liczone kodem obejmują dziś tylko postępowanie cywilne.`));
  k.append(el('p', 'podpowiedz', 'Pole zostawione bez odpowiedzi znaczy „nie wiem” i nie jest sprawdzane. „Nie” znaczy, że pismo tego nie zawiera.'));

  const formularz = el('form', 'formularz-metryki');
  formularz.addEventListener('submit', (e) => e.preventDefault());
  const tego = polaDlaTypu(pola, tf ?? 'pismo_procesowe').filter((p) => p.id !== 'typ');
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
        const w = await sprawdzFormalne({ typ: tf ?? s.typ, metryka: s.metryka, tekst: s.tekst, naDzien: s.przepisy.naDzien || dzisiaj() });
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
    : [String(o), ETYKIETY_OPCJI[o] ?? String(o).replace(/_/g, ' ')]));
}

function kontrolkaPola(p) {
  const m = A.sprawa.metryka;
  const id = `metryka-${p.id}`;
  const ustaw = (v) => {
    if (v === null || v === undefined) delete m[p.id]; else m[p.id] = v;
    A.zmiana();
  };
  let k;
  switch (p.rodzaj) {
    case 'tak_nie':
      k = wybor([['', 'nie wiem (nie sprawdzaj)'], ['tak', 'tak'], ['nie', 'nie']], m[p.id] === true ? 'tak' : m[p.id] === false ? 'nie' : '', (v) => ustaw(v === 'tak' ? true : v === 'nie' ? false : null));
      break;
    case 'wybor':
      k = wybor([['', 'nie wiem (nie sprawdzaj)'], ...opcjePola(p)], m[p.id] ?? '', (v) => ustaw(v || null));
      break;
    case 'data':
      k = el('input');
      k.type = 'date';
      k.value = m[p.id] ?? '';
      k.addEventListener('change', () => ustaw(k.value || null));
      break;
    case 'kwota':
      k = el('input');
      k.inputMode = 'decimal';
      k.value = m[p.id] ?? '';
      k.placeholder = 'np. 12 345,67';
      k.addEventListener('input', () => ustaw(k.value.trim() || null));
      break;
    default: {
      // tekst: pusty napis ma znaczenie („pismo tego nie podaje”), więc brak odpowiedzi i brak w piśmie to dwa stany
      k = el('input');
      k.value = m[p.id] ?? '';
      const brak = el('input');
      brak.type = 'checkbox';
      brak.id = `${id}-brak`;
      brak.checked = m[p.id] === '';
      k.disabled = brak.checked;
      k.addEventListener('input', () => ustaw(k.value.trim() || null));
      brak.addEventListener('change', () => {
        k.disabled = brak.checked;
        if (brak.checked) { k.value = ''; ustaw(''); } else ustaw(null);
      });
      k.id = id;
      const w = pole(p.etykieta ?? p.id, k, p.podpowiedz);
      const l = el('label', 'wybor-pole');
      l.append(brak, el('span', null, 'Pismo tego nie podaje'));
      w.append(l);
      return w;
    }
  }
  k.id = id;
  return pole(p.etykieta ?? p.id, k, p.podpowiedz);
}

const zl = (v) => (typeof v === 'number' ? `${v.toLocaleString('pl-PL')} zł` : String(v));

/** Wyliczenia jako pary etykieta/wartość; znane (typ, opłata, termin) opisowo, pozostałe ogólnie. */
export function opisWyliczen(wyl) {
  const wynik = [];
  if (!wyl || typeof wyl !== 'object') return wynik;
  for (const [klucz, x] of Object.entries(wyl)) {
    if (klucz === 'typ') wynik.push(['Sprawdzono jako', nazwaTypu(x)]);
    else if (klucz === 'oplata' && x && typeof x === 'object') {
      wynik.push(['Należna opłata', `${x.nalezna ?? zl(x.naleznaGrosze / 100)}${x.wartoscZl !== undefined ? ` (od wartości ${zl(x.wartoscZl)}${x.opis ? `; ${x.opis}` : ''})` : ''}`]);
      if (x.uiszczonaGrosze !== undefined) wynik.push(['Uiszczona opłata', zl(x.uiszczonaGrosze / 100)]);
    } else if (klucz === 'termin' && x && typeof x === 'object') {
      const jedn = { tygodnie: x.ile === 1 ? 'tydzień' : 'tygodnie', dni: 'dni', miesiace: 'miesiące', lata: 'lata' }[x.jednostka] ?? x.jednostka;
      wynik.push(['Termin', `${x.ile} ${jedn} od ${x.od}; koniec ${x.koniec}${x.koniecNominalny && x.koniecNominalny !== x.koniec ? ` (nominalnie ${x.koniecNominalny}, przesunięty przez dzień wolny)` : ''}${x.zachowany ? '; termin zachowany' : ''}`]);
    } else if (Array.isArray(x)) wynik.push([klucz, x.map((v) => (typeof v === 'object' ? JSON.stringify(v) : v)).join(', ')]);
    else if (x && typeof x === 'object') wynik.push([x.etykieta ?? klucz, String(x.wartosc ?? x.wynik ?? x.kwota ?? x.data ?? JSON.stringify(x))]);
    else wynik.push([klucz, String(x)]);
  }
  return wynik;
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
    const z = blokZrodel(u.zrodlo, { etykieta: 'Podstawa' });
    if (z) li.append(z);
    ul.append(li);
  }
  k.append(ul);
  const pary = opisWyliczen(w.wyliczenia);
  if (pary.length) {
    k.append(el('h4', null, 'Wyliczenia'));
    const dl = el('dl', 'wyliczenia');
    for (const [etykieta, wartosc] of pary) dl.append(el('dt', null, etykieta), el('dd', null, wartosc));
    k.append(dl);
  }
}
