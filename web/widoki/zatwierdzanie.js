// Krok 3: prawnik sprawdza rozbiór węzeł po węźle. Zatwierdzenia leżą w stanie sprawy, poza rozbiorem.
import { $, el, przycisk, pole, wybor, skroc, lista, rosnace, odmiana, komunikat } from '../dom.js';
import { A } from '../kontekst.js';
import {
  RODZAJE, TYPY_ATAKU, TYPY_OPARCIA, WNIOSKI, PODSTAWY_UCHYLENIA, AKTY, waliduj, ETYKIETY_RODZAJOW, ETYKIETY_RODZAJOW_MN, ETYKIETY_ROL,
  ETYKIETY_TYPOW_ATAKU, ETYKIETY_TYPOW_OPARCIA, ETYKIETY_STATUSU_REGULY, ETYKIETY_STANU, ETYKIETY_WNIOSKOW, ETYKIETY_PODSTAW_UCHYLENIA,
} from '../moduly.js';
import { cytatZOtoczeniem, dokumentDla, dlaCzlowieka, stanWezla, zakres } from '../fragmenty.js';
import { polaZewnetrzne, odwolaniaZewnetrzne, kluczOdwolania, jestZewnetrzne, ETYKIETY_POL, STRONY_PISMA, STATUSY_FAKTU } from '../pojedynek.js';

const zwiniete = new Set(); // grupy zwinięte przez użytkownika
const otwarteListy = new Set(); // rozwinięte listy wyboru wielu węzłów
let filtr = 'wszystkie';

const PREFIKSY = { zadanie: 'z', rozstrzygniecie: 'r', regula: 'reg', przeslanka: 'p', twierdzenie: 't', oparcie: 'o', atak: 'a', ocena: 'oc', odeslanie: 'x' };

const tytulWezla = (w) => skroc(dlaCzlowieka(A.sprawa, w.tresc), 80);

function dokumentyRozbioru(r) {
  const dok = [{ id: r.pismo.id, etykieta: `Pismo: ${r.pismo.tytul || r.pismo.id}` }];
  for (const d of r.dokumenty ?? []) dok.push({ id: d.id, etykieta: `${ETYKIETY_ROL[d.rola] ?? d.rola}: ${d.tytul || d.id}` });
  return dok;
}

/** Opcje listy wyboru węzła: „Rodzaj: treść [dokument]”. */
function opcjeWezlow(r, filtrWezla) {
  return r.wezly.filter(filtrWezla).map((w) => {
    const dok = dokumentDla(r, w) === r.pismo.id ? '' : ` [${w.dokument}]`;
    return [w.id, `${ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj}: ${tytulWezla(w)}${dok}`];
  });
}

// ---------------------------------------------------------------- odwołania do wcześniejszych pism i faktów

/** Węzły wcześniejszych pism i fakty (Map id globalne -> węzeł), ustawiane przez app.js przed renderem. */
const cele = () => A.celeZewnetrzne ?? new Map();

/** Opcje celu spoza pisma dla pola: węzły wcześniejszych pism dozwolonego rodzaju i fakty. */
function opcjeZewnetrzne(w, pole) {
  const opis = polaZewnetrzne(w.rodzaj).find((p) => p.pole === pole);
  if (!opis) return [];
  const strona = A.sprawa.strona;
  const opcje = [];
  for (const c of cele().values()) {
    if (opis.zewnetrzne !== true && !opis.zewnetrzne.includes(c.rodzaj)) continue;
    if (opis.wlasne && (c.fakt || c.strona !== strona)) continue;
    if (c.fakt && !['cel', 'wyklucza'].includes(pole)) continue;
    const skad = c.fakt ? 'fakt' : `${c.pismo} · ${STRONY_PISMA[c.strona] ?? c.strona}`;
    opcje.push([c.id, `${skad} · ${c.fakt ? 'Fakt' : ETYKIETY_RODZAJOW[c.rodzaj] ?? c.rodzaj}: ${skroc(c.tresc, 70)}${c.zatwierdzony ? '' : ' (niezatwierdzony)'}`]);
  }
  return opcje;
}

/** Walidacja rozbioru pisma w sprawie: cele zewnętrzne dostają zaślepki, żeby silnik ich nie zgłaszał jako brakujących. */
function walidujWSprawie(r) {
  const zewn = new Set();
  for (const w of r.wezly) for (const { pole } of polaZewnetrzne(w.rodzaj)) for (const c of lista(w[pole])) if (jestZewnetrzne(c)) zewn.add(c);
  if (!zewn.size) return waliduj(r);
  const kopia = structuredClone(r);
  const dok = 'zaslepka-sprawy';
  kopia.dokumenty = [...(kopia.dokumenty ?? []), { id: dok, rola: 'przeciwnik' }];
  const zaslepki = new Set();
  for (const id of zewn) {
    const c = cele().get(id);
    if (!c) continue; // brak celu zgłosi silnik jako odwołanie do nieistniejącego węzła
    kopia.wezly.push({ id, rodzaj: c.rodzaj, tresc: c.tresc || id, dokument: dok, ...(c.rodzaj === 'regula' ? { skutek: id } : {}), ...(['atak', 'odeslanie'].includes(c.rodzaj) ? { cel: id, typ: c.typ ?? 'zarzut' } : {}), ...(c.rodzaj === 'oparcie' ? { typ: 'dowod' } : {}), ...(c.rodzaj === 'ocena' ? { dotyczy: id } : {}) });
    zaslepki.add(id);
  }
  return waliduj(kopia).filter((b) => !zaslepki.has(b.wezel) && b.kod !== 'cykl');
}

/** Fragment węzła wcześniejszego pisma (albo faktu) z otoczeniem, w tekście tamtego pisma albo dokumentu. */
function cytatCelu(c) {
  const d = A.sprawa.dane;
  let tekst = '';
  if (c.fakt) tekst = d.stanFaktyczny.dokumenty.find((x) => x.id === c.fragment?.dokument)?.tekst ?? '';
  else tekst = d.pisma.find((p) => p.id === c.pismo)?.tekst ?? '';
  const z = tekst && c.fragment ? zakres(tekst, c.fragment) : null;
  if (!z) return c.fragment?.cytat ? el('blockquote', 'cytat tekst-prawniczy', c.fragment.cytat) : el('p', 'cichy maly', 'Węzeł nie wskazuje fragmentu tekstu.');
  const [od, koniec] = z;
  const p = Math.max(0, od - 90);
  const k = Math.min(tekst.length, koniec + 90);
  const b = el('blockquote', 'cytat tekst-prawniczy');
  b.append(el('span', 'cytat-otoczenie', `${p > 0 ? '…' : ''}${tekst.slice(p, od)}`), el('mark', 'cytat-znak', tekst.slice(od, koniec)), el('span', 'cytat-otoczenie', `${tekst.slice(koniec, k)}${k < tekst.length ? '…' : ''}`));
  return b;
}

/** Odwołania węzła do wcześniejszych pism: cytat z tego pisma obok wskazanego węzła, zatwierdzenie i usunięcie. */
function blokOdwolan(r, w) {
  const odw = odwolaniaZewnetrzne(A.sprawa.dane.pisma.find((p) => p.id === A.sprawa.id)).filter((o) => o.wezel === w.id);
  if (!odw.length) return null;
  const k = el('div', 'odwolania');
  k.append(el('p', 'etykieta-pola', `Odwołania do wcześniejszych pism (${odw.filter((o) => o.zatwierdzone).length} z ${odw.length} zatwierdzonych)`));
  for (const o of odw) {
    const c = cele().get(o.cel);
    const wiersz = el('div', `odwolanie${o.zatwierdzone ? ' zatwierdzone' : ''}`);
    wiersz.id = `odw-${w.id}-${o.pole}-${o.cel}`;
    const tu = el('div', 'odwolanie-strona');
    tu.append(el('p', 'cichy maly', 'W tym piśmie'), w.fragment?.cytat ? (cytatZOtoczeniem(A.sprawa, w, 60) ?? el('p', null, w.fragment.cytat)) : el('p', 'tekst-prawniczy', dlaCzlowieka(A.sprawa, w.tresc)));
    const tam = el('div', 'odwolanie-strona');
    if (!c) {
      tam.append(el('p', 'cichy maly', ETYKIETY_POL[o.pole] ?? o.pole), el('p', 'blad', `Nie ma takiego węzła we wcześniejszych pismach ani faktu: ${o.cel}.`));
    } else {
      const skad = c.fakt ? `fakt ${c.id.split('__')[1]} (${STATUSY_FAKTU[c.status] ?? c.status})` : `pismo ${c.pismo} (${STRONY_PISMA[c.strona] ?? c.strona}), ${ETYKIETY_RODZAJOW[c.rodzaj] ?? c.rodzaj}`;
      tam.append(el('p', 'cichy maly', `${ETYKIETY_POL[o.pole] ?? o.pole}: ${skad}${c.zatwierdzony ? '' : ', niezatwierdzony'}`), el('p', 'tekst-prawniczy', c.tresc), cytatCelu(c));
    }
    wiersz.append(tu, tam);
    const akcje = el('div', 'rzad');
    const z = przycisk(o.zatwierdzone ? 'Cofnij zatwierdzenie odwołania' : 'Zatwierdź odwołanie', () => {
      const odwolania = A.sprawa.odwolania ?? {};
      if (o.zatwierdzone) delete odwolania[o.klucz]; else odwolania[o.klucz] = true;
      A.sprawa.odwolania = odwolania;
      zmienione({ odswiez: true });
    }, o.zatwierdzone ? 'przycisk drugorzedny maly' : 'przycisk maly');
    z.id = `odw-${w.id}-${o.pole}-${o.cel}-zatwierdz`;
    z.disabled = !c;
    const u = przycisk('Usuń odwołanie', () => {
      if (Array.isArray(w[o.pole])) {
        w[o.pole] = w[o.pole].filter((x) => x !== o.cel);
        if (!w[o.pole].length) delete w[o.pole];
      } else delete w[o.pole];
      delete A.sprawa.odwolania?.[o.klucz];
      zmienione({ odswiez: true });
    }, 'przycisk drugorzedny maly niebezpieczny');
    akcje.append(z, u);
    wiersz.append(akcje);
    k.append(wiersz);
  }
  return k;
}

// ---------------------------------------------------------------- listy wyboru spoza węzłów

const osobyRozbioru = (r) => (r.osoby ?? []).map((o) => [o.id, `${o.nazwa}${o.rola ? ` (${o.rola})` : ''}`]);
const podstawyBiblioteki = () => Object.values(A.biblioteka?.podstawy ?? {});
const WNIOSKI_OPCJE = WNIOSKI.map((x) => [x, ETYKIETY_WNIOSKOW[x] ?? x]);

/** Przesłanki wzorców tych reguł, do których należy przesłanka `w`. */
function przeslankiWzorcow(r, w) {
  const opcje = [];
  for (const reg of r.wezly.filter((x) => x.rodzaj === 'regula' && x.wzorzec && lista(x.przeslanki).includes(w.id))) {
    const p = A.biblioteka?.podstawy?.[reg.wzorzec];
    for (const x of p?.przeslanki ?? []) if (!opcje.some(([id]) => id === x.id)) opcje.push([x.id, `${skroc(x.tresc, 90)}${x.obowiazkowa === false ? ' (nieobowiązkowa)' : ''}`]);
  }
  return opcje;
}

/** Zarzuty z podstaw, na które powołują się reguły rozbioru (gdy żadna nie ma wzorca: ze wszystkich podstaw). */
function zarzutyBiblioteki(r) {
  const uzyte = new Set(r.wezly.filter((x) => x.rodzaj === 'regula' && x.wzorzec).map((x) => x.wzorzec));
  const podstawy = podstawyBiblioteki().filter((p) => !uzyte.size || uzyte.has(p.id));
  const opcje = [];
  for (const p of podstawy) for (const z of p.zarzuty ?? []) if (!opcje.some(([id]) => id === z.id)) opcje.push([z.id, z.nazwa ?? z.id]);
  return opcje;
}

// Pola właściwe dla rodzaju węzła. `cele(r, w)` filtruje węzły, które można wskazać; `opcje(r, w)` daje listę
// spoza węzłów (osoby, biblioteka, wartości zamknięte). Pola z `dodatkowe` (poziomy 2 i 3, daty, osoby)
// są na karcie węzła w rozwijanym bloku, żeby nie zasłaniały podstawowych.
const innyDokument = (r, w) => (c) => dokumentDla(r, c) !== dokumentDla(r, w);
const POLA = {
  zadanie: [
    { pole: 'przeciw', etykieta: 'Zwalcza tezę innego dokumentu', jeden: true, pusty: 'nie zwalcza cudzej tezy', cele: (r, w) => (c) => ['zadanie', 'rozstrzygniecie'].includes(c.rodzaj) && innyDokument(r, w)(c) },
    { pole: 'ewentualne_wobec', etykieta: 'Ewentualne wobec żądania', jeden: true, pusty: 'żądanie główne', cele: (r, w) => (c) => c.rodzaj === 'zadanie' && c.id !== w.id },
    { pole: 'kwota', etykieta: 'Kwota', kwota: true },
    { pole: 'wniosek', etykieta: 'Rodzaj wniosku środka zaskarżenia', enum: [['', 'nie dotyczy'], ...WNIOSKI_OPCJE], dodatkowe: true },
    { pole: 'od_kogo', etykieta: 'Od kogo żądanie jest dochodzone', wiele: true, opcje: osobyRozbioru, pusto: 'Najpierw dodaj osoby w bloku „Dane pisma i osoby”.', dodatkowe: true },
    { pole: 'data_wymagalnosci', etykieta: 'Data wymagalności wskazana w piśmie', data: true, dodatkowe: true },
    { pole: 'odsetki_od', etykieta: 'Odsetki od dnia', data: true, dodatkowe: true },
  ],
  regula: [
    { pole: 'skutek', etykieta: 'Skutek: do czego reguła prowadzi', jeden: true, wymagane: true, cele: (r, w) => (c) => ['zadanie', 'rozstrzygniecie', 'przeslanka', 'atak'].includes(c.rodzaj) && c.id !== w.id },
    { pole: 'przeslanki', etykieta: 'Przesłanki reguły', wiele: true, cele: () => (c) => c.rodzaj === 'przeslanka' },
    { pole: 'wzorzec', etykieta: 'Podstawa prawna z biblioteki (wzorzec)', enum: () => [['', 'bez wzorca'], ...podstawyBiblioteki().map((p) => [p.id, `${p.nazwa}${p.status === 'zweryfikowana' ? '' : ' (niezatwierdzona)'}`])], zachowajNieznane: true, dodatkowe: true },
    { pole: 'zobowiazany', etykieta: 'Kogo reguła czyni zobowiązanym', wiele: true, opcje: osobyRozbioru, pusto: 'Najpierw dodaj osoby w bloku „Dane pisma i osoby”.', dodatkowe: true },
  ],
  przeslanka: [
    { pole: 'odpowiada', etykieta: 'Odpowiada przesłankom wzorca', wiele: true, opcje: przeslankiWzorcow, pusto: 'Reguła tej przesłanki nie ma wzorca z biblioteki.', dodatkowe: true },
  ],
  twierdzenie: [
    { pole: 'spelnia', etykieta: 'Spełnia przesłanki albo uzasadnia ataki', wiele: true, cele: () => (c) => ['przeslanka', 'atak'].includes(c.rodzaj) },
    { pole: 'wyklucza', etykieta: 'Wyklucza się z twierdzeniami', wiele: true, cele: (r, w) => (c) => c.rodzaj === 'twierdzenie' && c.id !== w.id },
    { pole: 'uprzedza', etykieta: 'Uprzedza zarzuty przeciwnika (z biblioteki)', wiele: true, opcje: zarzutyBiblioteki, pusto: 'Biblioteka nie ma zarzutów dla podstaw tego pisma.', dodatkowe: true },
    { pole: 'zobowiazany', etykieta: 'Kogo twierdzenie wskazuje jako zobowiązanego', wiele: true, opcje: osobyRozbioru, pusto: 'Najpierw dodaj osoby w bloku „Dane pisma i osoby”.', dodatkowe: true },
    { pole: 'data_wymagalnosci', etykieta: 'Data wymagalności wynikająca z twierdzenia', data: true, dodatkowe: true },
    { pole: 'data_oddania', etykieta: 'Data oddania dzieła albo obiektu', data: true, dodatkowe: true },
  ],
  oparcie: [
    { pole: 'typ', etykieta: 'Typ oparcia', enum: TYPY_OPARCIA.map((t) => [t, ETYKIETY_TYPOW_OPARCIA[t] ?? t]), wymagane: true },
    { pole: 'wspiera', etykieta: 'Wspiera twierdzenia', wiele: true, cele: () => (c) => c.rodzaj === 'twierdzenie' },
  ],
  atak: [
    { pole: 'typ', etykieta: 'Typ ataku', enum: TYPY_ATAKU.map((t) => [t, ETYKIETY_TYPOW_ATAKU[t] ?? t]), wymagane: true },
    { pole: 'cel', etykieta: 'Cel ataku: co podważa', jeden: true, wymagane: true, cele: (r, w) => (c) => c.id !== w.id },
    { pole: 'prawo', etykieta: 'Prawo', enum: [['', 'nie wskazano'], ['procesowe', 'procesowe'], ['materialne', 'materialne']] },
    { pole: 'wplyw_na_wynik', etykieta: 'Czy pismo wskazuje wpływ uchybienia na wynik', tak_nie: true },
    { pole: 'uzasadnia', etykieta: 'Uzasadnia wniosek o', wiele: true, opcje: () => WNIOSKI_OPCJE, dodatkowe: true },
    { pole: 'podstawa_uchylenia', etykieta: 'Podstawa uchylenia (art. 386 § 2–4 KPC)', enum: [['', 'nie wskazano'], ...PODSTAWY_UCHYLENIA.map((x) => [x, ETYKIETY_PODSTAW_UCHYLENIA[x] ?? x])], dodatkowe: true },
  ],
  ocena: [
    { pole: 'dotyczy', etykieta: 'Czego dotyczy ocena sądu', jeden: true, wymagane: true, cele: (r, w) => (c) => c.id !== w.id },
  ],
  odeslanie: [
    { pole: 'typ', etykieta: 'Typ odesłania', enum: [['', 'nie wskazano'], ['przyznanie', 'przyznanie'], ['powolanie', 'powołanie']] },
    { pole: 'cel', etykieta: 'Wskazany węzeł', jeden: true, wymagane: true, cele: (r, w) => (c) => c.id !== w.id },
  ],
};

export function render(opcje = {}) {
  const k = $('zatwierdzanie-tresc');
  const przewiniecie = window.scrollY;
  const fokus = document.activeElement?.id;
  k.replaceChildren();
  const r = A.sprawa.rozbior;
  if (!r) {
    k.append(el('p', 'pusto', 'Nie ma jeszcze rozbioru. Przygotuj go w kroku 2: modelem, z JSON albo z przykładu.'), przycisk('Przejdź do rozbioru', () => A.idz('rozbior')));
    return;
  }
  if (!Array.isArray(r.wezly) || !r.pismo?.id) {
    k.append(el('p', 'blad', 'Rozbiór nie ma pól „pismo.id” albo „wezly”. Wczytaj go ponownie.'));
    return;
  }

  const bledy = walidujWSprawie(r);
  const bledyWezlow = new Map();
  for (const b of bledy) if (b.wezel) bledyWezlow.set(b.wezel, [...(bledyWezlow.get(b.wezel) ?? []), b]);

  k.append(pasek(r), danePisma(r));

  if (bledy.length) {
    const box = el('div', 'karta karta-bledow');
    box.append(el('h3', null, `Rozbiór ma ${bledy.length} ${odmiana(bledy.length, ['błąd', 'błędy', 'błędów'])}; solver ruszy po ich poprawieniu`));
    const ul = el('ul', 'lista');
    for (const b of bledy) {
      const li = el('li', 'usterka');
      li.append(el('span', null, b.opis));
      if (b.wezel && r.wezly.some((w) => w.id === b.wezel)) li.append(' ', przycisk(`Pokaż węzeł ${b.wezel}`, () => pokazWezel(b.wezel), 'przycisk-link'));
      ul.append(li);
    }
    box.append(ul);
    k.append(box);
  }

  for (const dok of dokumentyRozbioru(r)) {
    const wezly = r.wezly.filter((w) => dokumentDla(r, w) === dok.id);
    if (!wezly.length) continue;
    const sekcja = el('section', 'grupa-dokumentu');
    sekcja.append(el('h3', null, dok.etykieta));
    for (const rodzaj of RODZAJE) {
      const tego = wezly.filter((w) => w.rodzaj === rodzaj && (filtr === 'wszystkie' || !A.sprawa.zatwierdzone[w.id] || w.id === opcje.wezel));
      if (!tego.length) continue;
      const klucz = `${dok.id}|${rodzaj}`;
      const grupa = el('details', 'grupa-rodzaju');
      grupa.open = !zwiniete.has(klucz) || tego.some((w) => w.id === opcje.wezel);
      grupa.addEventListener('toggle', () => { if (grupa.open) zwiniete.delete(klucz); else zwiniete.add(klucz); });
      const zatw = tego.filter((w) => A.sprawa.zatwierdzone[w.id]).length;
      grupa.append(el('summary', null, `${ETYKIETY_RODZAJOW_MN[rodzaj]} (${zatw}/${tego.length})`));
      for (const w of tego) grupa.append(karta(r, w, bledyWezlow.get(w.id) ?? []));
      sekcja.append(grupa);
    }
    // węzły nieznanego rodzaju też muszą być widoczne
    const inne = wezly.filter((w) => !RODZAJE.includes(w.rodzaj));
    for (const w of inne) sekcja.append(karta(r, w, bledyWezlow.get(w.id) ?? []));
    k.append(sekcja);
  }
  const osierocone = r.wezly.filter((w) => !dokumentyRozbioru(r).some((d) => d.id === dokumentDla(r, w)));
  if (osierocone.length) {
    const sekcja = el('section', 'grupa-dokumentu');
    sekcja.append(el('h3', null, 'Węzły nieznanego dokumentu'));
    for (const w of osierocone) sekcja.append(karta(r, w, bledyWezlow.get(w.id) ?? []));
    k.append(sekcja);
  }

  k.append(formularzDodawania(r), podgladJson(r));

  if (opcje.wezel) requestAnimationFrame(() => pokazWezel(opcje.wezel));
  else {
    window.scrollTo(0, przewiniecie);
    if (fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
  }
}

function pasek(r) {
  const p = el('div', 'pasek-narzedzi');
  const ile = r.wezly.length;
  const zatw = r.wezly.filter((w) => A.sprawa.zatwierdzone[w.id]).length;
  const licznik = el('div', 'licznik-zatwierdzen');
  licznik.id = 'licznik-zatwierdzen';
  licznik.append(el('strong', null, `Zatwierdzone: ${zatw} z ${ile}`));
  const odw = odwolaniaZewnetrzne(A.sprawa.dane.pisma.find((x) => x.id === A.sprawa.id));
  if (odw.length) {
    const o = el('span', 'cichy maly');
    o.id = 'licznik-odwolan';
    o.textContent = `Odwołania do wcześniejszych pism: zatwierdzone ${odw.filter((x) => x.zatwierdzone).length} z ${odw.length}`;
    licznik.append(o);
  }
  const postep = el('progress');
  postep.max = ile || 1;
  postep.value = zatw;
  postep.setAttribute('aria-label', 'Postęp zatwierdzania');
  licznik.append(postep);
  const filtry = el('div', 'segmenty');
  filtry.setAttribute('role', 'group');
  filtry.setAttribute('aria-label', 'Które węzły pokazać');
  for (const [v, e] of [['wszystkie', 'Wszystkie'], ['do_zatwierdzenia', `Do zatwierdzenia (${ile - zatw})`]]) {
    const b = przycisk(e, () => { filtr = v; render(); }, 'segment');
    b.setAttribute('aria-pressed', String(filtr === v));
    filtry.append(b);
  }
  const dalej = przycisk('Przelicz wynik', () => A.idz('wynik', { przelicz: true }));
  p.append(licznik, filtry, dalej);
  return p;
}

export function pokazWezel(id) {
  let karta = document.getElementById(`wezel-${id}`);
  if (!karta && filtr !== 'wszystkie') { filtr = 'wszystkie'; render({ wezel: id }); return; }
  if (!karta) return;
  const grupa = karta.closest('details');
  if (grupa && !grupa.open) grupa.open = true;
  karta = document.getElementById(`wezel-${id}`);
  karta.scrollIntoView({ block: 'start' });
  karta.classList.add('wyrozniony');
  setTimeout(() => karta.classList.remove('wyrozniony'), 2200);
  karta.querySelector('textarea')?.focus({ preventScroll: true });
}

function zmienione(opcje = {}) {
  A.zmiana({ rozbior: true });
  if (opcje.odswiez) render();
}

function karta(r, w, bledy) {
  const zatwierdzony = !!A.sprawa.zatwierdzone[w.id];
  const k = el('article', `wezel-karta${zatwierdzony ? ' zatwierdzony' : ''}`);
  k.id = `wezel-${w.id}`;
  k.dataset.id = w.id;
  k.setAttribute('aria-label', `${ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj} ${w.id}`);

  const naglowek = el('div', 'wezel-naglowek');
  let rodzaj = ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj;
  if (w.rodzaj === 'atak' && w.typ) rodzaj += `: ${ETYKIETY_TYPOW_ATAKU[w.typ] ?? w.typ}`;
  if (w.rodzaj === 'oparcie' && w.typ) rodzaj += `: ${ETYKIETY_TYPOW_OPARCIA[w.typ] ?? w.typ}`;
  naglowek.append(el('span', 'wezel-rodzaj', rodzaj), el('code', 'wezel-id', w.id));
  const stan = stanWezla(A.sprawa.wynik, w.id);
  if (stan) naglowek.append(el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan));
  naglowek.append(el('span', `znacznik-zatw${zatwierdzony ? ' tak' : ''}`, zatwierdzony ? 'zatwierdzony' : 'do sprawdzenia'));
  k.append(naglowek);

  const cytat = cytatZOtoczeniem(A.sprawa, w);
  if (cytat) k.append(cytat);
  else k.append(el('p', 'cichy maly', 'Węzeł nie wskazuje fragmentu tekstu.'));

  const tresc = rosnace(el('textarea', 'tekst-prawniczy'));
  tresc.id = `f-${w.id}-tresc`;
  tresc.rows = 2;
  tresc.value = dlaCzlowieka(A.sprawa, w.tresc ?? '');
  tresc.addEventListener('input', () => { w.tresc = tresc.value; zmienione(); });
  k.append(pole('Treść', tresc));

  if (w.rodzaj === 'przeslanka') {
    const reguly = r.wezly.filter((x) => x.rodzaj === 'regula' && lista(x.przeslanki).includes(w.id));
    k.append(el('p', 'cichy maly', reguly.length ? `Przesłanka reguły: ${reguly.map(tytulWezla).join('; ')}` : 'Ta przesłanka nie należy jeszcze do żadnej reguły; wskaż ją w regule.'));
  }

  const pola = POLA[w.rodzaj] ?? [];
  for (const def of pola.filter((d) => !d.dodatkowe)) k.append(edytorPola(r, w, def));
  if (w.rodzaj === 'regula') k.append(statusReguly(w), zrodloReguly(w));
  if (w.rodzaj === 'zadanie') k.append(skladniki(w));
  const dodatkowe = pola.filter((d) => d.dodatkowe);
  if (dodatkowe.length) {
    const wypelnione = dodatkowe.filter((d) => w[d.pole] !== undefined).length;
    const blok = el('details', 'pola-dodatkowe');
    const idBloku = `f-${w.id}-dodatkowe`;
    blok.id = idBloku;
    blok.open = otwarteListy.has(idBloku);
    blok.addEventListener('toggle', () => { if (blok.open) otwarteListy.add(idBloku); else otwarteListy.delete(idBloku); });
    const sum = el('summary');
    sum.append(el('span', 'etykieta-pola', 'Osoby, daty, biblioteka'), el('span', 'wybrane', wypelnione ? `wypełnione: ${wypelnione} z ${dodatkowe.length}` : 'puste'));
    blok.append(sum);
    for (const def of dodatkowe) blok.append(edytorPola(r, w, def));
    k.append(blok);
  }

  const dokumenty = dokumentyRozbioru(r);
  if (dokumenty.length > 1) {
    const s = wybor(dokumenty.map((d) => [d.id, d.etykieta]), dokumentDla(r, w), (v) => {
      if (v === r.pismo.id) delete w.dokument; else w.dokument = v;
      zmienione({ odswiez: true });
    });
    s.id = `f-${w.id}-dokument`;
    k.append(pole('Dokument', s));
  }

  if (bledy.length) {
    const ul = el('ul', 'lista bledy-wezla');
    for (const b of bledy) ul.append(el('li', 'usterka', b.opis));
    k.append(ul);
  }

  const odwolaniaWezla = blokOdwolan(r, w);
  if (odwolaniaWezla) k.append(odwolaniaWezla);
  const czekajace = odwolaniaZewnetrzne(A.sprawa.dane.pisma.find((x) => x.id === A.sprawa.id)).filter((o) => o.wezel === w.id && !o.zatwierdzone).length;

  const akcje = el('div', 'rzad akcje-wezla');
  const zatw = przycisk(zatwierdzony ? 'Cofnij zatwierdzenie' : 'Zatwierdź', () => {
    if (zatwierdzony) delete A.sprawa.zatwierdzone[w.id]; else A.sprawa.zatwierdzone[w.id] = true;
    A.zmiana();
    render();
  }, zatwierdzony ? 'przycisk drugorzedny' : 'przycisk');
  zatw.id = `f-${w.id}-zatwierdz`;
  zatw.setAttribute('aria-pressed', String(zatwierdzony));
  if (!zatwierdzony && czekajace) {
    // węzeł z niezatwierdzonym odwołaniem do wcześniejszego pisma nie trafi do mapy sporu z tym odwołaniem
    zatw.disabled = true;
    zatw.title = 'Najpierw zatwierdź albo usuń odwołania do wcześniejszych pism.';
    k.append(el('p', 'cichy maly', `Najpierw zatwierdź albo usuń ${czekajace} ${odmiana(czekajace, ['odwołanie', 'odwołania', 'odwołań'])} do wcześniejszych pism.`));
  }
  const usun = przycisk('Usuń', () => usunWezel(r, w), 'przycisk drugorzedny niebezpieczny');
  usun.id = `f-${w.id}-usun`;
  akcje.append(zatw, usun);
  if (A.pokazWPismie && w.fragment) akcje.append(przycisk('Pokaż w piśmie', () => A.pokazWPismie(w.id), 'przycisk drugorzedny'));
  k.append(akcje);
  return k;
}

function edytorPola(r, w, def) {
  const id = `f-${w.id}-${def.pole}`;
  if (def.enum) {
    const wartosci = typeof def.enum === 'function' ? def.enum(r, w) : def.enum;
    const opcje = def.wymagane && !w[def.pole] ? [['', '— wybierz —'], ...wartosci] : [...wartosci];
    if (w[def.pole] && !opcje.some(([v]) => v === w[def.pole])) opcje.push([w[def.pole], `${w[def.pole]} (spoza listy)`]);
    const s = wybor(opcje, w[def.pole] ?? '', (v) => {
      if (v) w[def.pole] = v; else delete w[def.pole];
      zmienione({ odswiez: true });
    });
    s.id = id;
    return pole(def.etykieta, s);
  }
  if (def.tak_nie) {
    const wart = w[def.pole] === true ? 'tak' : w[def.pole] === false ? 'nie' : '';
    const s = wybor([['', 'nie oznaczono'], ['tak', 'tak, wskazuje'], ['nie', 'nie wskazuje']], wart, (v) => {
      if (v === 'tak') w[def.pole] = true; else if (v === 'nie') w[def.pole] = false; else delete w[def.pole];
      zmienione({ odswiez: true });
    });
    s.id = id;
    return pole(def.etykieta, s);
  }
  if (def.data) {
    const i = el('input');
    i.id = id;
    i.type = 'date';
    i.value = w[def.pole] ?? '';
    i.addEventListener('change', () => {
      if (i.value) w[def.pole] = i.value; else delete w[def.pole];
      zmienione({ odswiez: true });
    });
    return pole(def.etykieta, i);
  }
  if (def.kwota) {
    const i = el('input');
    i.id = id;
    i.inputMode = 'decimal';
    i.value = w.kwota ?? '';
    i.placeholder = 'np. 100000 albo 12 345,67 zł';
    i.addEventListener('input', () => {
      const v = i.value.trim();
      if (!v) delete w.kwota;
      else w.kwota = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
      zmienione();
    });
    return pole(def.etykieta, i);
  }
  const filtrWezla = def.cele?.(r, w);
  if (def.jeden) {
    const opcje = [...opcjeWezlow(r, filtrWezla), ...opcjeZewnetrzne(w, def.pole)];
    const wartosc = w[def.pole] ?? '';
    if (wartosc && !opcje.some(([v]) => v === wartosc)) opcje.unshift([wartosc, `${wartosc} (węzeł nie istnieje albo nie pasuje)`]);
    const s = wybor([['', def.wymagane ? '— wybierz —' : def.pusty], ...opcje], wartosc, (v) => {
      if (v) w[def.pole] = v; else delete w[def.pole];
      zmienione({ odswiez: true });
    });
    s.id = id;
    return pole(def.etykieta, s);
  }
  // wiele: lista pól wyboru w rozwijanym bloku
  const wybrane = lista(w[def.pole]);
  const blok = el('details', 'wiele');
  blok.id = id;
  blok.open = otwarteListy.has(id);
  blok.addEventListener('toggle', () => { if (blok.open) otwarteListy.add(id); else otwarteListy.delete(id); });
  // opcje: węzły rozbioru albo lista spoza węzłów (osoby, biblioteka, wartości zamknięte)
  const opcje = def.opcje ? def.opcje(r, w) : [...opcjeWezlow(r, filtrWezla), ...opcjeZewnetrzne(w, def.pole)];
  for (const v of wybrane) if (!opcje.some(([o]) => o === v)) opcje.push([v, `${v} (nie ma na liście)`]);
  const nazwy = wybrane.map((v) => opcje.find(([o]) => o === v)?.[1] ?? v);
  const sum = el('summary');
  sum.append(el('span', 'etykieta-pola', def.etykieta), el('span', 'wybrane', wybrane.length ? nazwy.join('; ') : 'nic nie wybrano'));
  blok.append(sum);
  const fs = el('fieldset', 'lista-wyboru');
  fs.append(el('legend', 'sr', def.etykieta));
  if (!opcje.length) fs.append(el('p', 'cichy maly', def.pusto ?? 'Brak węzłów, które można tu wskazać.'));
  for (const [v, e] of opcje) {
    const l = el('label', 'wybor-pole');
    const c = el('input');
    c.type = 'checkbox';
    c.id = `${id}-${v}`;
    c.checked = wybrane.includes(v);
    c.addEventListener('change', () => {
      const teraz = lista(w[def.pole]).filter((x) => x !== v);
      if (c.checked) teraz.push(v);
      if (teraz.length) w[def.pole] = teraz; else delete w[def.pole];
      zmienione({ odswiez: true });
    });
    l.append(c, el('span', null, e));
    fs.append(l);
  }
  blok.append(fs);
  return blok;
}

function statusReguly(w) {
  const fs = el('fieldset', 'segmenty-radio');
  fs.append(el('legend', null, 'Status reguły'));
  const obecny = w.status ?? 'z_pisma';
  for (const [v, e] of Object.entries(ETYKIETY_STATUSU_REGULY)) {
    const l = el('label', 'segment-radio');
    const r = el('input');
    r.type = 'radio';
    r.name = `status-${w.id}`;
    r.id = `f-${w.id}-status-${v}`;
    r.value = v;
    r.checked = obecny === v;
    r.addEventListener('change', () => { w.status = v; zmienione({ odswiez: true }); });
    l.append(r, el('span', null, e));
    fs.append(l);
  }
  fs.append(el('p', 'podpowiedz', 'Z pisma: tak, jak przytacza ją pismo. Niezweryfikowana: sformalizowana z przepisu, czeka na prawnika. Zweryfikowana: sprawdzona z przepisem.'));
  return fs;
}

function zrodloReguly(w) {
  const blok = el('details', 'zrodlo-reguly');
  const id = `f-${w.id}-zrodlo`;
  blok.id = id;
  blok.open = otwarteListy.has(id);
  blok.addEventListener('toggle', () => { if (blok.open) otwarteListy.add(id); else otwarteListy.delete(id); });
  const z = w.zrodlo ?? {};
  const opis = [AKTY.find((a) => a.eli === z.akt)?.nazwa ?? z.akt, z.jednostka, z.na_dzien && `na dzień ${z.na_dzien}`].filter(Boolean).join(', ');
  const sum = el('summary');
  sum.append(el('span', 'etykieta-pola', 'Źródło reguły (przepis)'), el('span', 'wybrane', opis || 'nie wskazano'));
  blok.append(sum);
  const ustaw = (klucz, v) => {
    const nowe = { ...(w.zrodlo ?? {}) };
    if (v) nowe[klucz] = v; else delete nowe[klucz];
    if (Object.keys(nowe).length) w.zrodlo = nowe; else delete w.zrodlo;
    zmienione();
  };
  const opcjeAktow = [['', 'nie wskazano'], ...AKTY.map((a) => [a.eli, `${a.nazwa} (${a.skroty[0]})`])];
  if (z.akt && !AKTY.some((a) => a.eli === z.akt)) opcjeAktow.push([z.akt, z.akt]);
  const akt = wybor(opcjeAktow, z.akt ?? '', (v) => ustaw('akt', v));
  akt.id = `${id}-akt`;
  const jedn = el('input');
  jedn.id = `${id}-jednostka`;
  jedn.value = z.jednostka ?? '';
  jedn.placeholder = 'np. art. 647^1 § 1';
  jedn.addEventListener('input', () => ustaw('jednostka', jedn.value.trim()));
  const dzien = el('input');
  dzien.type = 'date';
  dzien.id = `${id}-dzien`;
  dzien.value = z.na_dzien ?? '';
  dzien.addEventListener('change', () => ustaw('na_dzien', dzien.value));
  blok.append(pole('Akt', akt), pole('Jednostka redakcyjna', jedn), pole('Brzmienie na dzień', dzien));
  return blok;
}

function skladniki(w) {
  const blok = el('details', 'skladniki');
  const id = `f-${w.id}-skladniki`;
  blok.id = id;
  blok.open = otwarteListy.has(id);
  blok.addEventListener('toggle', () => { if (blok.open) otwarteListy.add(id); else otwarteListy.delete(id); });
  const sum = el('summary');
  const ile = w.skladniki?.length ?? 0;
  sum.append(el('span', 'etykieta-pola', 'Składniki kwoty'), el('span', 'wybrane', ile ? `${ile} ${odmiana(ile, ['pozycja', 'pozycje', 'pozycji'])}` : 'brak'));
  blok.append(sum);
  (w.skladniki ?? []).forEach((s, i) => {
    const rzad = el('div', 'rzad dolem skladnik');
    const opis = el('input');
    opis.id = `${id}-${i}-opis`;
    opis.value = s.opis ?? '';
    opis.addEventListener('input', () => { s.opis = opis.value; zmienione(); });
    const kwota = el('input');
    kwota.id = `${id}-${i}-kwota`;
    kwota.inputMode = 'decimal';
    kwota.value = s.kwota ?? '';
    kwota.addEventListener('input', () => { const v = kwota.value.trim(); s.kwota = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v; zmienione(); });
    const dataPola = (klucz) => {
      const d = el('input');
      d.type = 'date';
      d.id = `${id}-${i}-${klucz}`;
      d.value = s[klucz] ?? '';
      d.addEventListener('change', () => { if (d.value) s[klucz] = d.value; else delete s[klucz]; zmienione(); });
      return d;
    };
    rzad.append(pole('Opis', opis), pole('Kwota', kwota), pole('Wymagalność', dataPola('data_wymagalnosci')), pole('Odsetki od', dataPola('odsetki_od')), przycisk('Usuń', () => {
      w.skladniki.splice(i, 1);
      if (!w.skladniki.length) delete w.skladniki;
      zmienione({ odswiez: true });
    }, 'przycisk maly drugorzedny'));
    blok.append(rzad);
  });
  blok.append(przycisk('Dodaj składnik', () => {
    w.skladniki = [...(w.skladniki ?? []), { opis: '', kwota: 0 }];
    otwarteListy.add(id);
    zmienione({ odswiez: true });
  }, 'przycisk maly drugorzedny'));
  return blok;
}

/** Dane pisma (tytuł, data wniesienia) i lista osób, na które wskazują pola „od kogo” i „zobowiązany”. */
function danePisma(r) {
  const blok = el('details', 'karta dane-pisma');
  const id = 'f-dane-pisma';
  blok.id = id;
  blok.open = otwarteListy.has(id);
  blok.addEventListener('toggle', () => { if (blok.open) otwarteListy.add(id); else otwarteListy.delete(id); });
  const ile = r.osoby?.length ?? 0;
  const sum = el('summary');
  sum.append(el('span', 'etykieta-pola', 'Dane pisma i osoby'), el('span', 'wybrane', [r.pismo.data_wniesienia ? `wniesione ${r.pismo.data_wniesienia}` : 'bez daty wniesienia', ile ? `osób: ${ile}` : 'bez listy osób'].join(', ')));
  blok.append(sum);
  const tytul = el('input');
  tytul.id = 'f-pismo-tytul';
  tytul.value = r.pismo.tytul ?? '';
  tytul.addEventListener('input', () => { if (tytul.value.trim()) r.pismo.tytul = tytul.value; else delete r.pismo.tytul; zmienione(); });
  const data = el('input');
  data.type = 'date';
  data.id = 'f-pismo-data';
  data.value = r.pismo.data_wniesienia ?? '';
  data.addEventListener('change', () => { if (data.value) r.pismo.data_wniesienia = data.value; else delete r.pismo.data_wniesienia; zmienione({ odswiez: true }); });
  blok.append(pole('Tytuł pisma', tytul), pole('Data wniesienia pisma', data, 'Od tego dnia solver liczy, czy upłynął termin przedawnienia.'));

  blok.append(el('h4', null, 'Osoby'));
  (r.osoby ?? []).forEach((o, i) => {
    const rzad = el('div', 'rzad dolem skladnik');
    const nazwa = el('input');
    nazwa.id = `f-osoba-${i}-nazwa`;
    nazwa.value = o.nazwa ?? '';
    nazwa.addEventListener('input', () => { o.nazwa = nazwa.value; zmienione(); });
    const rola = el('input');
    rola.id = `f-osoba-${i}-rola`;
    rola.value = o.rola ?? '';
    rola.placeholder = 'np. powód, pozwany, inwestor';
    rola.addEventListener('input', () => { if (rola.value.trim()) o.rola = rola.value.trim(); else delete o.rola; zmienione(); });
    rzad.append(pole('Nazwa', nazwa), pole('Rola', rola), przycisk('Usuń', () => {
      if (!confirm(`Usunąć osobę „${o.nazwa || o.id}”? Zniknie też z pól „od kogo” i „zobowiązany”.`)) return;
      r.osoby.splice(i, 1);
      if (!r.osoby.length) delete r.osoby;
      for (const w of r.wezly) {
        for (const p of ['od_kogo', 'zobowiazany']) {
          if (w[p] === undefined) continue;
          const nowe = lista(w[p]).filter((v) => v !== o.id);
          if (nowe.length) w[p] = nowe; else delete w[p];
        }
      }
      zmienione({ odswiez: true });
    }, 'przycisk maly drugorzedny'));
    blok.append(rzad);
  });
  blok.append(przycisk('Dodaj osobę', () => {
    const ids = new Set([...(r.osoby ?? []).map((o) => o.id), ...r.wezly.map((w) => w.id), r.pismo.id, ...(r.dokumenty ?? []).map((d) => d.id)]);
    let n = 1;
    while (ids.has(`osoba-${n}`)) n += 1;
    r.osoby = [...(r.osoby ?? []), { id: `osoba-${n}`, nazwa: `Osoba ${n}` }];
    otwarteListy.add(id);
    zmienione({ odswiez: true });
  }, 'przycisk maly drugorzedny'));
  return blok;
}

const POLA_LISTOWE = ['przeslanki', 'spelnia', 'wyklucza', 'wspiera'];
const POLA_OPCJONALNE = ['przeciw', 'ewentualne_wobec'];

function usunWezel(r, w) {
  const odwolania = r.wezly.filter((x) => x !== w && [...POLA_LISTOWE, ...POLA_OPCJONALNE, 'skutek', 'cel', 'dotyczy'].some((p) => lista(x[p]).includes(w.id)));
  const dopisek = odwolania.length ? ` Odwołuje się do niego ${odwolania.length} ${odmiana(odwolania.length, ['węzeł', 'węzły', 'węzłów'])}; odwołania zostaną usunięte.` : '';
  if (!confirm(`Usunąć węzeł „${tytulWezla(w)}”?${dopisek}`)) return;
  r.wezly = r.wezly.filter((x) => x !== w);
  for (const x of r.wezly) {
    for (const p of POLA_LISTOWE) {
      if (x[p] === undefined) continue;
      const nowe = lista(x[p]).filter((v) => v !== w.id);
      if (nowe.length) x[p] = nowe; else delete x[p];
    }
    for (const p of POLA_OPCJONALNE) if (x[p] === w.id) delete x[p];
    // pola wymagane (skutek, cel, dotyczy) zostają: walidacja pokaże, że trzeba wskazać nowy węzeł
  }
  delete A.sprawa.zatwierdzone[w.id];
  zmienione({ odswiez: true });
}

function formularzDodawania(r) {
  const k = el('details', 'karta dodaj-wezel');
  k.append(el('summary', null, 'Dodaj węzeł'));
  const rodzaj = wybor(RODZAJE.map((x) => [x, ETYKIETY_RODZAJOW[x]]), 'twierdzenie');
  rodzaj.id = 'nowy-rodzaj';
  const dokument = wybor(dokumentyRozbioru(r).map((d) => [d.id, d.etykieta]), r.pismo.id);
  dokument.id = 'nowy-dokument';
  const tresc = rosnace(el('textarea', 'tekst-prawniczy'));
  tresc.id = 'nowy-tresc';
  tresc.rows = 2;
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const dodaj = przycisk('Dodaj węzeł', () => {
    if (!tresc.value.trim()) { komunikat(status, 'Wpisz treść węzła.', true); tresc.focus(); return; }
    const ids = new Set(r.wezly.map((w) => w.id));
    let n = 1;
    const prefiks = `n-${PREFIKSY[rodzaj.value] ?? 'w'}`;
    while (ids.has(`${prefiks}${n}`)) n += 1;
    const w = { id: `${prefiks}${n}`, rodzaj: rodzaj.value, tresc: tresc.value.trim() };
    if (dokument.value !== r.pismo.id) w.dokument = dokument.value;
    if (w.rodzaj === 'oparcie') w.typ = 'dowod';
    if (w.rodzaj === 'atak') w.typ = 'zarzut';
    r.wezly.push(w);
    A.zmiana({ rozbior: true });
    render({ wezel: w.id });
  });
  dodaj.id = 'dodaj-wezel';
  k.append(
    el('p', 'opis', 'Nowy węzeł nie ma fragmentu tekstu. Po dodaniu wskaż jego powiązania (np. cel ataku albo przesłanki reguły).'),
    pole('Rodzaj', rodzaj), pole('Dokument', dokument), pole('Treść', tresc), dodaj, status,
  );
  return k;
}

function podgladJson(r) {
  const k = el('details', 'karta podglad-json');
  k.append(el('summary', null, 'Podgląd rozbioru (JSON)'));
  k.addEventListener('toggle', () => {
    if (!k.open) return;
    k.querySelector('.json-tresc')?.remove();
    const blok = el('div', 'json-tresc');
    const pre = el('pre', 'kod', JSON.stringify(r, null, 2));
    const status = el('p', 'status');
    status.setAttribute('role', 'status');
    const kopiuj = przycisk('Kopiuj JSON', async () => {
      try { await navigator.clipboard.writeText(JSON.stringify(r, null, 2)); komunikat(status, 'Skopiowano.'); } catch { komunikat(status, 'Nie udało się skopiować; zaznacz tekst ręcznie.', true); }
    }, 'przycisk drugorzedny');
    blok.append(el('p', 'opis', 'Zatwierdzenia nie są częścią rozbioru; trzyma je aplikacja.'), kopiuj, status, pre);
    k.append(blok);
  });
  return k;
}
