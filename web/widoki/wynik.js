// Krok 4: wynik solvera: stan żądań, usterki, pismo z podkreśleniami, drzewo, założenia, scenariusze.
import { $, el, przycisk, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import {
  ETYKIETY_WAG, ETYKIETY_WAGI, ETYKIETY_STANU, ETYKIETY_RODZAJOW, ETYKIETY_SKUTKOW, ETYKIETY_CIEZARU,
} from '../moduly.js';
import { blokZrodel } from '../zrodla.js';
import * as porownanie from './porownanie.js';
import { cytatZOtoczeniem, dlaCzlowieka, stanWezla, dokumentDla } from '../fragmenty.js';
import { zbudujDrzewo } from '../drzewo.js';
import { podgladPisma, pokazWezel } from '../podglad.js';
import { odciskRundy } from '../pojedynek.js';
import { przepisyWToku } from './przepisy.js';

// kontrola przepisów idzie w tle: gdy skończy, odświeżamy wynik, jeśli jest na ekranie
document.addEventListener('przepisy', () => { if (!$('krok-wynik').hidden) render(); });

let zakladka = 'usterki';
let wyroznij = null;

const KOLEJNOSC_WAG = ['usterka', 'ostrzezenie', 'uwaga'];

/** Odcisk tego, od czego zależy wynik: rozbioru i podstaw zatwierdzonych lokalnie w bibliotece. */
// zależy też od wcześniejszych pism, faktów i zatwierdzonych odwołań, bo pismo w sprawie jest sprawdzane razem z nimi
export const odciskStanu = () => odciskRundy(A.sprawa.dane, A.sprawa.id);

export const nieaktualny = () => !!A.sprawa.wynik && A.sprawa.odciskWyniku !== odciskStanu();

export function ustawZakladke(z, id) {
  zakladka = z;
  wyroznij = id ?? null;
}

export function render() {
  const k = $('wynik-tresc');
  k.replaceChildren();
  const s = A.sprawa;
  const r = s.rozbior;
  if (!r) {
    k.append(el('p', 'pusto', 'Pismo nie było jeszcze sprawdzane.'), przycisk('Przejdź do pisma', () => A.idz('pismo')));
    return;
  }

  const pasek = el('div', 'pasek-narzedzi');
  const b = przycisk('Przelicz', async () => { await A.przelicz(); render(); }, 'przycisk drugorzedny');
  b.id = 'przelicz';
  const st = el('p', 'status');
  st.id = 'status-wyniku';
  st.setAttribute('role', 'status');
  const w = s.wynik;
  if (!w) st.textContent = 'Wynik nie był jeszcze liczony.';
  else if (nieaktualny()) { st.textContent = 'Rozbiór albo zatwierdzenia w bibliotece zmieniły się od ostatniego przeliczenia. Przelicz, żeby zobaczyć aktualny wynik.'; st.classList.add('ostrzezenie-tekst'); }
  else st.textContent = `Przeliczono ${new Date(w.kiedy ?? Date.now()).toLocaleString('pl-PL')}${w.ms !== undefined ? ` w ${w.ms} ms` : ''}${w.poprawny ? `; poziomy: ${(w.poziomy ?? [1]).join(', ')}` : ''}.`;
  const ile = r.wezly.length;
  const zatw = r.wezly.filter((x) => s.zatwierdzone[x.id]).length;
  pasek.append(b, st);
  k.append(pasek);
  if (zatw < ile) {
    const p = el('p', 'informacja');
    p.append(el('strong', null, 'Wynik wstępny. '), `Opiera się na rozbiorze z modelu (zatwierdzono ${zatw} z ${ile} ${odmiana(ile, ['węzła', 'węzłów', 'węzłów'])}). `);
    p.append(przycisk('Popraw rozbiór', () => A.idz('zatwierdzanie'), 'przycisk-link'));
    k.append(p);
  }
  if (!w) return;

  if (!w.poprawny) {
    const box = el('div', 'karta karta-bledow');
    box.append(el('h3', null, 'Rozbiór zawiera błędy, solver nie został uruchomiony'));
    const ul = el('ul', 'lista');
    for (const bl of w.bledy) {
      const li = el('li', 'usterka', `${bl.wezel ? `${bl.wezel}: ` : ''}${bl.opis}`);
      if (bl.wezel) li.append(' ', przycisk('Popraw węzeł', () => A.idz('zatwierdzanie', { wezel: bl.wezel }), 'przycisk-link'));
      ul.append(li);
    }
    box.append(ul);
    k.append(box);
    return;
  }

  // żądania
  // węzły pisma i węzły spoza pisma (wcześniejsze pisma, fakty), na które wskazują usterki
  const wezly = new Map([...(w.zewnetrzne ?? []), ...r.wezly].map((x) => [x.id, x]));
  const zadania = el('section', 'zadania-wynik');
  zadania.append(el('h3', null, 'Żądania'));
  const ul = el('ul', 'lista-zadan');
  for (const [id, stan] of Object.entries(w.stany ?? {})) {
    const li = el('li');
    const przyc = el('button', 'zadanie-wiersz');
    przyc.type = 'button';
    przyc.append(el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan), el('span', 'tekst-prawniczy', dlaCzlowieka(s, wezly.get(id)?.tresc ?? id)));
    przyc.addEventListener('click', () => pokazWezel(id));
    li.append(przyc);
    ul.append(li);
  }
  if (!ul.children.length) ul.append(el('li', 'cichy', 'Pismo nie ma żądań.'));
  zadania.append(ul);
  k.append(zadania, kartaPrzepisow());

  // zakładki
  const szeroki = matchMedia('(min-width: 1180px)').matches;
  const scen = w.scenariusze ?? [];
  const zakladki = [
    ['usterki', `Problemy (${w.usterki.length})`],
    ...(szeroki ? [] : [['pismo', 'Pismo']]),
    ['drzewo', 'Drzewo'],
    ['zalozenia', `Założenia (${w.zalozenia.length})`],
    ...(scen.length || (w.poziomy ?? []).includes(3) ? [['scenariusze', `Scenariusze (${scen.length})`]] : []),
    ['porownanie', 'Solver a model'],
  ];
  if (!zakladki.some(([z]) => z === zakladka)) zakladka = 'usterki';
  const lista = el('div', 'zakladki');
  lista.setAttribute('role', 'tablist');
  lista.setAttribute('aria-label', 'Widoki wyniku');
  const panel = el('div', 'panel-zakladki');
  panel.setAttribute('role', 'tabpanel');
  panel.id = 'panel-wyniku';
  for (const [z, e] of zakladki) {
    const t = przycisk(e, () => { zakladka = z; wyroznij = null; render(); }, 'zakladka');
    t.setAttribute('role', 'tab');
    t.id = `zakladka-${z}`;
    t.setAttribute('aria-selected', String(zakladka === z));
    t.setAttribute('aria-controls', 'panel-wyniku');
    t.tabIndex = zakladka === z ? 0 : -1;
    lista.append(t);
  }
  lista.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const i = zakladki.findIndex(([z]) => z === zakladka);
    const n = (i + (e.key === 'ArrowRight' ? 1 : -1) + zakladki.length) % zakladki.length;
    zakladka = zakladki[n][0];
    render();
    document.getElementById(`zakladka-${zakladka}`)?.focus();
  });
  panel.setAttribute('aria-labelledby', `zakladka-${zakladka}`);
  k.append(lista, panel);

  if (zakladka === 'usterki') panel.append(widokUsterek(w, wezly));
  if (zakladka === 'pismo') panel.append(podgladPisma({ wyroznij }));
  if (zakladka === 'drzewo') panel.append(zbudujDrzewo(r, w, { tekst: (t) => dlaCzlowieka(s, t), naWezel: pokazWezel }));
  if (zakladka === 'zalozenia') panel.append(widokZalozen(w));
  if (zakladka === 'scenariusze') panel.append(widokScenariuszy(scen, wezly));
  if (zakladka === 'porownanie') porownanie.render(panel);
}

const maPoziom = (w, n) => (w.poziomy ?? [1]).includes(n);

/** Znaczek przy wyniku opartym na podstawie z biblioteki, której prawnik jeszcze nie zatwierdził. */
function znaczekNiezatwierdzonej() {
  return el('span', 'znacznik-niezw', 'oparte na niezatwierdzonej regule');
}

function widokUsterek(w, wezly) {
  const s = A.sprawa;
  const k = el('div', 'usterki-wynik');
  if (!w.usterki.length) {
    k.append(el('p', 'czysto', maPoziom(w, 2) ? `Nie znaleziono usterek (poziomy ${w.poziomy.join(', ')}).` : 'Nie znaleziono usterek na poziomie 1.'));
    return k;
  }
  const wagi = [...KOLEJNOSC_WAG, ...new Set(w.usterki.map((u) => u.waga).filter((x) => !KOLEJNOSC_WAG.includes(x)))];
  for (const waga of wagi) {
    const tej = w.usterki.filter((u) => u.waga === waga);
    if (!tej.length) continue;
    const sekcja = el('section', `grupa-wagi waga-${waga}`);
    sekcja.append(el('h3', null, `${ETYKIETY_WAG[waga] ?? waga} (${tej.length})`));
    for (const u of tej) {
      const d = el('details', `usterka-karta ${waga}`);
      const sum = el('summary');
      sum.append(el('span', 'waga', ETYKIETY_WAGI[u.waga] ?? u.waga), el('span', 'poziom', `poziom ${u.poziom ?? 1}`));
      if (u.oparte_na_niezweryfikowanej) sum.append(znaczekNiezatwierdzonej());
      sum.append(el('span', 'opis-usterki', dlaCzlowieka(s, u.opis)));
      if (u.poprawka) {
        const pop = el('span', 'poprawka');
        pop.append(el('strong', null, 'Propozycja poprawki: '), dlaCzlowieka(s, String(u.poprawka)));
        sum.append(pop);
      }
      d.append(sum);
      d.addEventListener('toggle', () => {
        if (!d.open || d.querySelector('.szczegoly')) return;
        d.append(szczegolyUsterki(u, wezly));
      });
      sekcja.append(d);
    }
    k.append(sekcja);
  }
  return k;
}

function szczegolyUsterki(u, wezly) {
  const s = A.sprawa;
  const r = s.rozbior;
  const k = el('div', 'szczegoly');
  k.append(el('p', 'cichy maly', `kod: ${u.kod}`));
  const zrodla = blokZrodel(u.zrodlo, { otwarty: true });
  if (zrodla) k.append(zrodla);
  if (u.oparte_na_niezweryfikowanej) {
    const p = el('p', 'informacja', 'Ta usterka wynika z podstawy prawnej z biblioteki, której prawnik jeszcze nie zatwierdził. ');
    p.append(przycisk('Otwórz bibliotekę', () => A.idz('biblioteka'), 'przycisk-link'));
    k.append(p);
  }
  for (const id of [...new Set(u.wezly ?? [])]) {
    const w = wezly.get(id);
    if (!w) continue;
    const blok = el('div', 'wezel-w-usterce');
    const glowa = el('p', 'wezel-naglowek');
    glowa.append(el('span', 'wezel-rodzaj', ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj));
    if (dokumentDla(r, w) !== r.pismo.id) glowa.append(el('span', 'dokument', `[${w.dokument}]`));
    const stan = stanWezla(s.wynik, id);
    if (stan) glowa.append(el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan));
    blok.append(glowa, el('p', 'tekst-prawniczy', dlaCzlowieka(s, w.tresc)));
    const c = cytatZOtoczeniem(s, w);
    if (c) blok.append(c);
    const rzad = el('div', 'grupa-przyciskow');
    rzad.append(przycisk('Przejdź do węzła', () => A.idz('zatwierdzanie', { wezel: id }), 'przycisk drugorzedny'));
    if (c && A.pokazWPismie) rzad.append(przycisk('Pokaż w piśmie', () => A.pokazWPismie(id), 'przycisk drugorzedny'));
    blok.append(rzad);
    k.append(blok);
  }
  return k;
}

/** Krótko: wynik kontroli powołań (z „Sprawdź pismo” albo z ekranu „Przepisy”) i odsyłacz do szczegółów. */
function kartaPrzepisow() {
  const p = A.sprawa.przepisy;
  const k = el('section', 'karta-przepisow');
  k.id = 'karta-przepisow';
  k.append(el('h3', null, 'Przepisy'));
  const szczegoly = przycisk('Szczegóły', () => A.idz('przepisy'), 'przycisk-link');
  if (przepisyWToku()) {
    k.append(el('p', 'cichy', 'Sprawdzam powołane artykuły w API Sejmu…'));
  } else if (p.blad && !p.wynik) {
    const e = el('p', 'cichy');
    e.append(`${p.blad} `, szczegoly);
    k.append(e);
  } else if (p.wynik) {
    const n = p.wynik.powolania.length;
    const usterki = p.wynik.usterki;
    const e = el('p', usterki.length ? null : 'cichy');
    e.append(!n ? 'Nie znaleziono powołań artykułów. ' : usterki.length
      ? `${n} ${odmiana(n, ['powołanie', 'powołania', 'powołań'])}, ${usterki.length} ${odmiana(usterki.length, ['uwaga', 'uwagi', 'uwag'])}. `
      : `${n} ${odmiana(n, ['powołanie', 'powołania', 'powołań'])}: wszystkie istnieją i obowiązują. `, szczegoly);
    k.append(e);
    if (usterki.length) {
      const ul = el('ul', 'lista');
      for (const u of usterki.slice(0, 3)) ul.append(el('li', u.waga, u.opis));
      k.append(ul);
    }
  } else {
    const e = el('p', 'cichy');
    e.append('Nie sprawdzano. ', przycisk('Sprawdź przepisy', () => A.idz('przepisy'), 'przycisk-link'));
    k.append(e);
  }
  return k;
}

function widokZalozen(w) {
  const k = el('div');
  if (!w.zalozenia.length) {
    k.append(el('p', 'opis', 'Wynik nie zależy od żadnej oceny sądu.'));
    return k;
  }
  k.append(el('p', 'opis', 'Oceny, o których rozstrzyga sąd, nie logika.'));
  const ul = el('ul', 'lista');
  for (const z of w.zalozenia) {
    const li = el('li', z.rozstrzyga ? 'ostrzezenie' : 'uwaga');
    li.append(el('span', 'tekst-prawniczy', dlaCzlowieka(A.sprawa, z.opis)));
    if (z.ocena) li.append(' ', przycisk('Pokaż', () => pokazWezel(z.ocena), 'przycisk-link'));
    ul.append(li);
  }
  k.append(ul);
  return k;
}

function widokScenariuszy(scen, wezly) {
  const s = A.sprawa;
  const k = el('div');
  k.append(el('p', 'opis', 'Co może odpowiedzieć przeciwnik, nawet gdy twierdzenia są prawdziwe.'));
  if (!scen.length) {
    k.append(el('p', 'opis', 'Brak scenariuszy: żadna reguła nie wskazuje podstawy z biblioteki.'));
    return k;
  }
  for (const sc of scen) {
    const karta = el('details', `karta scenariusz skutek-${sc.skutek ?? 'brak'}`);
    const sum = el('summary');
    sum.append(el('span', 'nazwa-scenariusza', sc.nazwa ?? 'Scenariusz'));
    if (sc.skutek) sum.append(el('span', `stan ${{ upada: 'stan-upada', upada_w_czesci: 'stan-otwarte', zalezy_od_oceny: 'stan-zalezy_od_oceny', nie_upada: 'stan-zamkniete' }[sc.skutek] ?? ''}`, ETYKIETY_SKUTKOW[sc.skutek] ?? sc.skutek));
    sum.append(el('span', `stan ${sc.uprzedzony ? 'stan-zamkniete' : 'stan-otwarte'}`, sc.uprzedzony ? 'pismo uprzedza' : 'pismo nie uprzedza'));
    if (sc.oparte_na_niezweryfikowanej) sum.append(znaczekNiezatwierdzonej());
    karta.append(sum);
    if (sc.zadanie) {
      const p = el('p', 'cichy maly', 'Żądanie: ');
      p.append(przycisk(dlaCzlowieka(s, wezly.get(sc.zadanie)?.tresc ?? sc.zadanie), () => pokazWezel(sc.zadanie), 'przycisk-link'));
      karta.append(p);
    }
    if (sc.opis) karta.append(el('p', 'tekst-prawniczy', dlaCzlowieka(s, sc.opis)));
    if (sc.ciezar_dowodu) karta.append(el('p', 'cichy maly', `Ciężar dowodu zarzutu: ${ETYKIETY_CIEZARU[sc.ciezar_dowodu] ?? sc.ciezar_dowodu}.`));
    if (sc.przeslanki?.length) {
      const ul = el('ul', 'lista-zwykla');
      for (const p of sc.przeslanki) ul.append(el('li', null, typeof p === 'string' ? p : p.tresc ?? JSON.stringify(p)));
      karta.append(el('p', 'etykieta-pola', 'Co przeciwnik musi wykazać'), ul);
    }
    for (const [pole, etykieta] of [['uprzedzajace', 'Twierdzenia pisma, które uprzedzają zarzut'], ['uprzedzajace_sporne', 'Uprzedzające, ale podważone przez przeciwnika']]) {
      if (!sc[pole]?.length) continue;
      const ul = el('ul', 'lista-zwykla');
      for (const id of sc[pole]) {
        const li = el('li');
        li.append(przycisk(dlaCzlowieka(s, wezly.get(id)?.tresc ?? id), () => pokazWezel(id), 'przycisk-link'));
        ul.append(li);
      }
      karta.append(el('p', 'etykieta-pola', etykieta), ul);
    }
    const zrodla = blokZrodel(sc.zrodlo);
    if (zrodla) karta.append(zrodla);
    k.append(karta);
  }
  return k;
}
