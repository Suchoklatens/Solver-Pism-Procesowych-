// Krok 4: wynik solvera: stan żądań, usterki, pismo z podkreśleniami, drzewo, założenia, scenariusze.
import { $, el, przycisk, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import { ETYKIETY_WAG, ETYKIETY_WAGI, ETYKIETY_STANU, ETYKIETY_RODZAJOW } from '../moduly.js';
import { cytatZOtoczeniem, dlaCzlowieka, stanWezla, dokumentDla } from '../fragmenty.js';
import { zbudujDrzewo } from '../drzewo.js';
import { podgladPisma, pokazWezel } from '../podglad.js';
import { odcisk } from '../stan.js';

let zakladka = 'usterki';
let wyroznij = null;

const KOLEJNOSC_WAG = ['usterka', 'ostrzezenie', 'uwaga'];

export const nieaktualny = () => !!A.sprawa.wynik && A.sprawa.odciskWyniku !== odcisk(A.sprawa.rozbior);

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
    k.append(el('p', 'pusto', 'Nie ma jeszcze rozbioru, więc nie ma czego sprawdzać.'), przycisk('Przejdź do rozbioru', () => A.idz('rozbior')));
    return;
  }

  const pasek = el('div', 'pasek-narzedzi');
  const b = przycisk('Przelicz', async () => { await A.przelicz(); render(); });
  b.id = 'przelicz';
  const st = el('p', 'status');
  st.id = 'status-wyniku';
  st.setAttribute('role', 'status');
  const w = s.wynik;
  if (!w) st.textContent = 'Wynik nie był jeszcze liczony.';
  else if (nieaktualny()) { st.textContent = 'Rozbiór zmienił się od ostatniego przeliczenia. Przelicz, żeby zobaczyć aktualny wynik.'; st.classList.add('ostrzezenie-tekst'); }
  else st.textContent = `Przeliczono ${new Date(w.kiedy ?? Date.now()).toLocaleString('pl-PL')}${w.ms !== undefined ? ` w ${w.ms} ms` : ''}.`;
  const ile = r.wezly.length;
  const zatw = r.wezly.filter((x) => s.zatwierdzone[x.id]).length;
  pasek.append(b, st);
  k.append(pasek);
  if (zatw < ile) {
    const p = el('p', 'informacja');
    p.append(`Zatwierdzono ${zatw} z ${ile} ${odmiana(ile, ['węzła', 'węzłów', 'węzłów'])}. Wynik dotyczy rozbioru w obecnej postaci, także niezatwierdzonych węzłów. `);
    p.append(przycisk('Wróć do zatwierdzania', () => A.idz('zatwierdzanie'), 'przycisk-link'));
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
  const wezly = new Map(r.wezly.map((x) => [x.id, x]));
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
  k.append(zadania);

  // zakładki
  const szeroki = matchMedia('(min-width: 1180px)').matches;
  const scen = w.scenariusze ?? [];
  const zakladki = [
    ['usterki', `Problemy (${w.usterki.length})`],
    ...(szeroki ? [] : [['pismo', 'Pismo']]),
    ['drzewo', 'Drzewo'],
    ['zalozenia', `Założenia (${w.zalozenia.length})`],
    ...(scen.length ? [['scenariusze', `Scenariusze (${scen.length})`]] : []),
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
}

function widokUsterek(w, wezly) {
  const s = A.sprawa;
  const k = el('div', 'usterki-wynik');
  if (!w.usterki.length) {
    k.append(el('p', 'czysto', w.rozszerzony ? 'Nie znaleziono usterek.' : 'Nie znaleziono usterek na poziomie 1.'));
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
      sum.append(el('span', 'waga', ETYKIETY_WAGI[u.waga] ?? u.waga), el('span', 'poziom', `poziom ${u.poziom ?? 1}`), el('span', 'opis-usterki', dlaCzlowieka(s, u.opis)));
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
  const meta = [`kod: ${u.kod}`];
  if (u.zrodlo) meta.push(`źródło: ${typeof u.zrodlo === 'string' ? u.zrodlo : JSON.stringify(u.zrodlo)}`);
  k.append(el('p', 'cichy maly', meta.join(' · ')));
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
    const rzad = el('div', 'rzad');
    rzad.append(przycisk('Przejdź do węzła', () => A.idz('zatwierdzanie', { wezel: id }), 'przycisk drugorzedny'));
    if (c && A.pokazWPismie) rzad.append(przycisk('Pokaż w piśmie', () => A.pokazWPismie(id), 'przycisk drugorzedny'));
    blok.append(rzad);
    k.append(blok);
  }
  return k;
}

function widokZalozen(w) {
  const k = el('div');
  if (!w.zalozenia.length) {
    k.append(el('p', 'opis', 'Wynik nie zależy od żadnej oceny sądu.'));
    return k;
  }
  k.append(el('p', 'opis', 'Oceny, o których rozstrzyga sąd, a nie logika. Solver liczy dla każdej osobny świat, w którym wypada ona na niekorzyść autora.'));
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
  const k = el('div');
  k.append(el('p', 'opis', 'Co może odpowiedzieć przeciwnik albo sąd, nawet gdy wszystkie twierdzenia pisma są prawdziwe.'));
  for (const sc of scen) {
    const karta = el('div', 'karta scenariusz');
    karta.append(el('h4', null, sc.nazwa ?? 'Scenariusz'));
    if (sc.zadanie) karta.append(el('p', 'cichy maly', `Żądanie: ${dlaCzlowieka(A.sprawa, wezly.get(sc.zadanie)?.tresc ?? sc.zadanie)}`));
    if (sc.zarzut) karta.append(el('p', 'cichy maly', `Zarzut: ${dlaCzlowieka(A.sprawa, wezly.get(sc.zarzut)?.tresc ?? sc.zarzut)}`));
    if (sc.opis) karta.append(el('p', 'tekst-prawniczy', dlaCzlowieka(A.sprawa, sc.opis)));
    karta.append(el('p', `stan ${sc.uprzedzony ? 'stan-zamkniete' : 'stan-otwarte'}`, sc.uprzedzony ? 'pismo uprzedza ten zarzut' : 'pismo nie uprzedza tego zarzutu'));
    if (sc.zrodlo) karta.append(el('p', 'cichy maly', `Źródło: ${typeof sc.zrodlo === 'string' ? sc.zrodlo : JSON.stringify(sc.zrodlo)}`));
    k.append(karta);
  }
  return k;
}
