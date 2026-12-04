// Ekran „Sprawa”: strony, oś pism (dodawanie, przełączanie pisma bieżącego), oś rund i plik sprawy.
import { $, el, przycisk, pole, wybor, komunikat, pobierzPlik, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, zaladuj, nazwaTypu, typyPism } from '../moduly.js';
import { dodajPismo, uzupelnij } from '../stan.js';
import { odwolaniaZewnetrzne, odciskRundy, STRONY_PISMA, opisElementuRoznicy } from '../pojedynek.js';
import { PROCEDURY, nazwaProcedury } from '../typy.js';

const ROLE_STRON = [
  ['', '— wybierz —'], ['powod', 'powód'], ['pozwany', 'pozwany'], ['wnioskodawca', 'wnioskodawca'], ['uczestnik', 'uczestnik'],
  ['oskarzyciel', 'oskarżyciel'], ['oskarzony', 'oskarżony'], ['skarzacy', 'skarżący'], ['organ', 'organ'], ['inna', 'inna'],
];

export async function render() {
  const k = $('sprawa-tresc');
  k.replaceChildren();
  const d = A.sprawa.dane;
  if (!A.dostepne.sprawa) k.append(el('p', 'niedostepne', MODULY.sprawa.niedostepny));

  // nazwa i strony
  const karta = el('div', 'karta');
  const nazwa = el('input');
  nazwa.id = 'sprawa-nazwa';
  nazwa.value = d.nazwa ?? '';
  nazwa.placeholder = 'np. Podwykonawca przeciwko GW, zapłata za roboty';
  nazwa.addEventListener('input', () => { d.nazwa = nazwa.value; A.zmiana(); });
  karta.append(pole('Nazwa sprawy', nazwa));
  const strony = el('div', 'strony');
  for (const [strona, etykieta] of [['moja', 'Moja strona'], ['przeciwnik', 'Przeciwnik']]) {
    const blok = el('fieldset', 'strona');
    blok.append(el('legend', null, etykieta));
    const n = el('input');
    n.id = `strona-${strona}-nazwa`;
    n.value = d.strony[strona]?.nazwa ?? '';
    n.addEventListener('input', () => { d.strony[strona] = { ...d.strony[strona], nazwa: n.value }; A.zmiana(); });
    const r = wybor(ROLE_STRON, d.strony[strona]?.rola ?? '', (v) => { d.strony[strona] = { ...d.strony[strona], rola: v || null }; A.zmiana(); });
    r.id = `strona-${strona}-rola`;
    blok.append(pole('Nazwa', n), pole('Rola procesowa', r));
    strony.append(blok);
  }
  karta.append(strony);
  k.append(karta);

  // oś pism
  k.append(el('h3', null, `Pisma w sprawie (${d.pisma.length})`));
  k.append(el('p', 'opis', 'Pisma w kolejności dodania. Bieżące pismo to to, które widzisz w krokach 1–4; po zmianie bieżącego pisma kroki pokazują jego tekst, rozbiór i wynik.'));
  const os = el('ol', 'os-pism');
  os.id = 'os-pism';
  d.pisma.forEach((p, i) => os.append(pozycjaPisma(p, i)));
  k.append(os);
  k.append(formularzNowegoPisma());

  // oś rund
  k.append(el('h3', null, 'Rundy'));
  k.append(el('p', 'opis', 'Raport rundy pokazuje stan sporu po każdym piśmie, z obu perspektyw, i co zmieniło się względem poprzedniej rundy.'));
  const rundy = el('ol', 'os-rund');
  rundy.id = 'os-rund';
  d.pisma.forEach((p, i) => rundy.append(pozycjaRundy(p, i)));
  k.append(rundy);

  // plik sprawy
  k.append(plikSprawy());
}

function opisPisma(p) {
  return [nazwaTypu(p.typ) || 'pismo bez typu', p.data].filter(Boolean).join(', ');
}

function pozycjaPisma(p, i) {
  const d = A.sprawa.dane;
  const biezace = p.id === d.biezace;
  const li = el('li', `pismo-osi strona-${p.strona}${biezace ? ' biezace' : ''}`);
  li.id = `pismo-${p.id}`;
  const glowa = el('div', 'wezel-naglowek');
  glowa.append(el('span', `znacznik-strony strona-${p.strona}`, STRONY_PISMA[p.strona] ?? p.strona), el('strong', null, `${p.id}: ${opisPisma(p)}`));
  if (biezace) glowa.append(el('span', 'znacznik-zatw tak', 'bieżące'));
  li.append(glowa);
  const wezly = p.rozbior?.wezly ?? [];
  const zatw = wezly.filter((w) => p.zatwierdzenia?.[w.id]).length;
  const odw = odwolaniaZewnetrzne(p);
  const stan = [];
  stan.push(p.tekst?.trim() ? `${p.tekst.trim().split(/\s+/).length} ${odmiana(p.tekst.trim().split(/\s+/).length, ['słowo', 'słowa', 'słów'])}` : 'bez tekstu');
  stan.push(wezly.length ? `rozbiór: zatwierdzone ${zatw} z ${wezly.length}` : 'bez rozbioru');
  if (odw.length) stan.push(`odwołania do wcześniejszych pism: zatwierdzone ${odw.filter((o) => o.zatwierdzone).length} z ${odw.length}`);
  li.append(el('p', 'cichy maly', stan.join(' · ')));
  const rzad = el('div', 'rzad');
  if (!biezace) {
    const b = przycisk('Pracuj nad tym pismem', () => { d.biezace = p.id; A.zmiana({ natychmiast: true }); A.idz('pismo'); }, 'przycisk drugorzedny');
    b.id = `wybierz-${p.id}`;
    rzad.append(b);
  } else {
    rzad.append(przycisk('Otwórz', () => A.idz(wezly.length ? 'zatwierdzanie' : 'pismo'), 'przycisk drugorzedny'));
  }
  // usunąć można tylko ostatnie pismo: wcześniejsze mogą być celem odwołań
  if (i === d.pisma.length - 1 && d.pisma.length > 1) {
    const u = przycisk('Usuń pismo', () => {
      if (!confirm(`Usunąć pismo ${p.id} (${opisPisma(p)}) razem z jego rozbiorem?`)) return;
      d.pisma = d.pisma.filter((x) => x !== p);
      if (d.biezace === p.id) d.biezace = d.pisma.at(-1).id;
      A.zmiana({ natychmiast: true });
      render();
    }, 'przycisk drugorzedny niebezpieczny');
    u.id = `usun-${p.id}`;
    rzad.append(u);
  }
  li.append(rzad);
  return li;
}

function formularzNowegoPisma() {
  const k = el('details', 'karta nowe-pismo');
  k.id = 'nowe-pismo';
  k.append(el('summary', null, 'Dodaj pismo'));
  const strona = wybor([['przeciwnik', 'pismo przeciwnika'], ['moja', 'moje pismo'], ['sad', 'pismo sądu (wyrok, postanowienie)']], 'przeciwnik');
  strona.id = 'nowe-pismo-strona';
  const typ = document.createElement('select');
  typ.id = 'nowe-pismo-typ';
  typ.append(new Option('— typ pisma —', ''));
  typyPism().then((typy) => {
    for (const [p] of PROCEDURY) {
      const tej = typy.filter((t) => t.procedura === p);
      if (!tej.length) continue;
      const g = document.createElement('optgroup');
      g.label = nazwaProcedury(p);
      for (const t of tej) g.append(new Option(t.nazwa, t.id));
      typ.append(g);
    }
  });
  const data = el('input');
  data.type = 'date';
  data.id = 'nowe-pismo-data';
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const dodaj = przycisk('Dodaj i przejdź do tekstu pisma', async () => {
    const d = A.sprawa.dane;
    try {
      const modul = await zaladuj('sprawa');
      const nowa = dodajPismo(d, { strona: strona.value, typ: typ.value, data: data.value, tekst: '' }, modul);
      zastapDane(nowa);
      A.zmiana({ natychmiast: true });
      A.idz('pismo');
    } catch (e) {
      komunikat(status, `Nie udało się dodać pisma: ${e.message}`, true);
    }
  });
  dodaj.id = 'dodaj-pismo';
  k.append(
    el('p', 'opis', 'Nowe pismo staje się bieżące. Wklej jego tekst w kroku 1, a model rozłoży je, mając listę zatwierdzonych węzłów wcześniejszych pism.'),
    pole('Czyje pismo', strona), pole('Typ', typ), pole('Data pisma', data), dodaj, status,
  );
  return k;
}

/** Podmienia dane sprawy w miejscu (widok pisma bieżącego czyta zawsze A.sprawa.dane). */
export function zastapDane(nowe) {
  const d = A.sprawa.dane;
  for (const k of Object.keys(d)) delete d[k];
  Object.assign(d, nowe);
}

function pozycjaRundy(p, i) {
  const d = A.sprawa.dane;
  const li = el('li', `runda strona-${p.strona}`);
  const glowa = el('div', 'wezel-naglowek');
  glowa.append(el('strong', null, `Runda ${i + 1}: po piśmie ${p.id}`), el('span', `znacznik-strony strona-${p.strona}`, STRONY_PISMA[p.strona] ?? p.strona));
  li.append(glowa);
  const r = p.raportRundy;
  if (!r) li.append(el('p', 'cichy maly', p.rozbior ? 'Raportu jeszcze nie liczono.' : 'Pismo nie ma rozbioru.'));
  else {
    const aktualny = p.odciskRundy === odciskRundy(d, p.id);
    const roz = r.roznica ?? {};
    const zmiany = [...(roz.pojawilo ?? []).map((z) => `+ ${opisElementuRoznicy(z)}`), ...(roz.zniknelo ?? []).map((z) => `− ${opisElementuRoznicy(z)}`), ...(roz.zmienilo ?? []).map((z) => opisElementuRoznicy(z))];
    li.append(el('p', aktualny ? 'cichy maly' : 'ostrzezenie-tekst maly', aktualny ? `Zmian względem poprzedniej rundy: ${zmiany.length}.` : 'Sprawa zmieniła się od policzenia tego raportu.'));
    if (zmiany.length) {
      const ul = el('ul', 'lista-zwykla maly');
      for (const z of zmiany.slice(0, 4)) ul.append(el('li', null, z));
      if (zmiany.length > 4) ul.append(el('li', 'cichy', `… i ${zmiany.length - 4} dalszych`));
      li.append(ul);
    }
  }
  if (p.rozbior) {
    const b = przycisk(r ? 'Pokaż raport rundy' : 'Policz raport rundy', () => A.idz('runda', { pismo: p.id }), 'przycisk drugorzedny');
    b.id = `runda-${p.id}`;
    li.append(b);
  }
  return li;
}

function plikSprawy() {
  const k = el('div', 'karta');
  k.append(el('h3', null, 'Plik sprawy'), el('p', 'opis', 'Cała sprawa (pisma, rozbiory, zatwierdzenia, dokumenty i fakty) w jednym pliku: kopia zapasowa albo przeniesienie na inne urządzenie. Plik zawiera dane klienta.'));
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const zapisz = przycisk('Zapisz sprawę do pliku', async () => {
    const m = await zaladuj('sprawa');
    if (!m?.zapiszDoPliku) { komunikat(status, MODULY.sprawa.niedostepny, true); return; }
    const d = A.sprawa.dane;
    const nazwa = (d.nazwa || 'sprawa').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'sprawa';
    pobierzPlik(`${nazwa}-${new Date().toISOString().slice(0, 10)}.solverito.json`, m.zapiszDoPliku(d), 'application/json;charset=utf-8');
    komunikat(status, 'Plik sprawy przygotowany do pobrania.');
  });
  zapisz.id = 'zapisz-sprawe';
  const plik = el('input');
  plik.type = 'file';
  plik.accept = '.json,application/json';
  plik.className = 'ukryty-plik';
  plik.id = 'plik-sprawy';
  plik.addEventListener('change', async () => {
    const f = plik.files?.[0];
    plik.value = '';
    if (!f) return;
    const m = await zaladuj('sprawa');
    if (!m?.wczytajZPliku) { komunikat(status, MODULY.sprawa.niedostepny, true); return; }
    try {
      const wczytana = uzupelnij(m.wczytajZPliku(await f.text()), m.migruj);
      if (!confirm(`Wczytać sprawę „${wczytana.nazwa || wczytana.id}” (${wczytana.pisma.length} ${odmiana(wczytana.pisma.length, ['pismo', 'pisma', 'pism'])})? Bieżąca sprawa zostanie zastąpiona; zapisz ją najpierw, jeśli jest potrzebna.`)) return;
      zastapDane(wczytana);
      A.zmiana({ natychmiast: true });
      await render();
      komunikat($('sprawa-tresc').querySelector('.karta:last-child .status'), 'Sprawa wczytana z pliku.');
    } catch (e) {
      komunikat(status, e.message, true);
    }
  });
  const etykieta = el('label', 'przycisk drugorzedny plik', 'Wczytaj sprawę z pliku');
  etykieta.append(plik);
  const rzad = el('div', 'rzad');
  rzad.append(zapisz, etykieta);
  k.append(rzad, status);
  return k;
}

