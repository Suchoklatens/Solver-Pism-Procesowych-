// Solverito: aplikacja w przeglądarce, bez serwera. Ten plik składa kroki, nawigację, zapis sprawy
// i service worker. Wiedza o modułach (także tych, których jeszcze nie ma) jest w web/moduly.js.
import { zastosujMotyw, przelacz } from './motyw.js';
import { $, el, przycisk, skroc } from './dom.js';
import { A } from './kontekst.js';
import { wczytajSprawe, zapiszSprawe, usunSprawe, zalozSprawe, widokBiezacego, czytajUstawienia, bladZapisu } from './stan.js';
import { sprawdzPismoWSprawie, celeOdwolan, STRONY_PISMA } from './pojedynek.js';
import { dostepnosc, biblioteka, nazwaTypu, zaladuj } from './moduly.js';
import { dlaCzlowieka, tekstDokumentu } from './fragmenty.js';
import { podgladPisma } from './podglad.js';
import * as pismo from './widoki/pismo.js';
import * as rozbior from './widoki/rozbior.js';
import * as zatwierdzanie from './widoki/zatwierdzanie.js';
import * as wynik from './widoki/wynik.js';
import * as przepisy from './widoki/przepisy.js';
import * as formalne from './widoki/formalne.js';
import * as widokBiblioteki from './widoki/biblioteka.js';
import * as widokSprawy from './widoki/sprawa.js';
import * as widokFaktow from './widoki/fakty.js';
import * as widokRundy from './widoki/runda.js';
import * as raport from './widoki/raport.js';
import * as ustawienia from './widoki/ustawienia.js';

const KROKI = {
  sprawa: { widok: widokSprawy, tytul: 'Sprawa' },
  fakty: { widok: widokFaktow, tytul: 'Stan faktyczny' },
  runda: { widok: widokRundy, tytul: 'Raport rundy' },
  pismo: { widok: pismo, tytul: 'Pismo' },
  rozbior: { widok: rozbior, tytul: 'Rozbiór' },
  zatwierdzanie: { widok: zatwierdzanie, tytul: 'Zatwierdzanie' },
  wynik: { widok: wynik, tytul: 'Wynik' },
  przepisy: { widok: przepisy, tytul: 'Przepisy' },
  formalne: { widok: formalne, tytul: 'Formalne' },
  biblioteka: { widok: widokBiblioteki, tytul: 'Biblioteka' },
  raport: { widok: raport, tytul: 'Raport' },
  ustawienia: { widok: ustawienia, tytul: 'Ustawienia' },
};
const Z_PODGLADEM = new Set(['zatwierdzanie', 'wynik']);
const szeroki = matchMedia('(min-width: 1180px)');

let biezacy = null;
let opcjePrzejscia = {};

// ---------------------------------------------------------------- stan i zapis

A.zmiana = (opcje = {}) => {
  if (opcje.rozbior) A.sprawa.zmieniono = new Date().toISOString();
  zapiszSprawe(A.sprawa, { natychmiast: !!opcje.natychmiast }).then(() => {
    const blad = bladZapisu();
    $('blad-zapisu').hidden = !blad;
  });
  odswiezNawigacje();
  if (opcje.rozbior && Z_PODGLADEM.has(biezacy)) odswiezPodglad();
  if (opcje.odswiez && biezacy) KROKI[biezacy].widok.render();
};

A.przelicz = async () => {
  const s = A.sprawa;
  if (!s.rozbior) return;
  const b = $('przelicz');
  if (b) b.disabled = true;
  const st = $('status-wyniku');
  if (st) st.textContent = 'Liczę…';
  try {
    const start = performance.now();
    const w = await sprawdzPismoWSprawie(s.dane, s.id);
    s.wynik = { ...w, kiedy: new Date().toISOString(), ms: Math.round(performance.now() - start) };
    s.odciskWyniku = wynik.odciskStanu();
  } catch (e) {
    s.wynik = { poprawny: false, bledy: [{ kod: 'blad_solvera', opis: `Solver zgłosił błąd: ${e.message}` }], stany: {}, usterki: [], zalozenia: [], stanyWezlow: {}, kiedy: new Date().toISOString() };
    s.odciskWyniku = wynik.odciskStanu();
  }
  A.zmiana({ natychmiast: true });
  odswiezPodglad();
};

A.nowaSprawa = async () => {
  if (!confirm('Zacząć nową sprawę? Tekst pisma, dokumenty, rozbiór, zatwierdzenia i metryka zostaną usunięte z tego urządzenia. Ustawienia modelu zostają.')) return;
  await usunSprawe();
  A.sprawa = widokBiezacego(zalozSprawe(await zaladuj('sprawa')));
  await zapiszSprawe(A.sprawa, { natychmiast: true });
  for (const id of ['tekst-pisma', 'tekst-powolan', 'json-rozbioru']) $(id).value = '';
  for (const id of ['usterki-powolan', 'cytowania', 'przepis', 'brzmienie']) $(id).replaceChildren();
  odswiezNawigacje();
  if (location.hash === '#pismo') pokaz('pismo'); else location.hash = '#pismo';
};

// ---------------------------------------------------------------- nawigacja

A.idz = (krok, opcje = {}) => {
  opcjePrzejscia = opcje;
  if (location.hash === `#${krok}`) pokaz(krok);
  else location.hash = `#${krok}`;
};

A.pokazWPismie = (id) => {
  if (szeroki.matches) {
    odswiezPodglad(id);
    return;
  }
  wynik.ustawZakladke('pismo', id);
  if (biezacy === 'wynik') wynik.render(); else A.idz('wynik');
};

async function pokaz(krok, { start = false } = {}) {
  if (!KROKI[krok]) krok = 'pismo';
  const opcje = opcjePrzejscia;
  opcjePrzejscia = {};
  const zmianaKroku = biezacy !== krok;
  biezacy = krok;
  for (const [id] of Object.entries(KROKI)) $(`krok-${id}`).hidden = id !== krok;
  for (const a of document.querySelectorAll('[data-krok]')) {
    if (a.dataset.krok === krok) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  document.title = `${KROKI[krok].tytul} · Solverito`;
  zamknijWiecej();
  A.zamknijArkusz();
  document.body.dataset.widok = krok;

  if (krok === 'wynik' && opcje.przelicz) wynik.ustawZakladke('usterki'); // po przeliczeniu zaczynamy od listy problemów
  if (krok === 'wynik' && A.sprawa.rozbior && (opcje.przelicz || !A.sprawa.wynik || wynik.nieaktualny())) {
    wynik.render();
    await A.przelicz();
  }
  if (krok === 'zatwierdzanie') {
    // węzły wcześniejszych pism i fakty: cele odwołań do pokazania i wyboru
    try { A.celeZewnetrzne = await celeOdwolan(A.sprawa.dane, A.sprawa.id); } catch { A.celeZewnetrzne = new Map(); }
  }
  await KROKI[krok].widok.render(opcje);
  odswiezPodglad();
  if (zmianaKroku && !opcje.wezel && !start) {
    window.scrollTo(0, 0);
    const h = document.querySelector(`#krok-${krok} h2`);
    h?.focus({ preventScroll: true });
  }
}

function odswiezPodglad(wyroznij) {
  const boczny = $('boczny-podglad');
  // panel boczny ma sens tylko wtedy, gdy jest tekst pisma albo któregoś dokumentu (przykłady go nie mają)
  const r = A.sprawa.rozbior;
  const jestTekst = !!r && [r.pismo?.id, ...(r.dokumenty ?? []).map((d) => d.id)].some((id) => tekstDokumentu(A.sprawa, id));
  const widac = szeroki.matches && Z_PODGLADEM.has(biezacy) && jestTekst;
  boczny.hidden = !widac;
  document.body.classList.toggle('z-podgladem', widac);
  if (!widac) return;
  boczny.replaceChildren(el('h2', 'naglowek-boczny', 'Pismo'), podgladPisma({ wyroznij }));
}

function odswiezNawigacje() {
  const s = A.sprawa;
  const r = s.rozbior;
  const znak = (krok, tekst) => {
    for (const z of document.querySelectorAll(`[data-krok="${krok}"] .licznik`)) z.textContent = tekst;
  };
  znak('sprawa', s.dane.pisma.length > 1 ? `${s.dane.pisma.findIndex((p) => p.id === s.dane.biezace) + 1}/${s.dane.pisma.length}` : '');
  znak('pismo', s.tekst.trim() ? 'jest' : '');
  znak('rozbior', r ? `${r.wezly?.length ?? 0}` : '');
  const zatw = r ? r.wezly.filter((w) => s.zatwierdzone[w.id]).length : 0;
  znak('zatwierdzanie', r ? `${zatw}/${r.wezly.length}` : '');
  let w = '';
  if (s.wynik?.poprawny) {
    const u = s.wynik.usterki.filter((x) => x.waga === 'usterka').length;
    w = wynik.nieaktualny() ? 'stary' : `${u}`;
  } else if (s.wynik) w = 'błąd';
  znak('wynik', w);
  const tytul = r?.pismo?.tytul ? dlaCzlowieka(s, r.pismo.tytul) : s.tekst.trim() ? skroc(s.tekst.trim().split('\n')[0], 60) : '';
  $('tytul-sprawy').textContent = tytul || (s.typ ? nazwaTypu(s.typ) : '');
}

function zamknijWiecej() {
  $('wiecej').setAttribute('aria-expanded', 'false');
  $('menu-wiecej').classList.remove('otwarte');
}

// ---------------------------------------------------------------- panel na dole ekranu

let poprzedniFokus = null;
A.arkusz = (zawartosc) => {
  const a = $('arkusz');
  poprzedniFokus = document.activeElement;
  const tresc = $('arkusz-tresc');
  tresc.replaceChildren(zawartosc);
  a.hidden = false;
  $('arkusz-zamknij').focus();
};
A.zamknijArkusz = () => {
  const a = $('arkusz');
  if (a.hidden) return;
  a.hidden = true;
  $('arkusz-tresc').replaceChildren();
  if (poprzedniFokus?.isConnected) poprzedniFokus.focus({ preventScroll: true });
};

// ---------------------------------------------------------------- service worker

let nowyPracownik = null;

function pokazBaner(tekst, akcja, etykieta) {
  const b = $('baner');
  b.replaceChildren(el('span', null, tekst));
  if (akcja) b.append(przycisk(etykieta, akcja, 'przycisk maly'));
  b.append(przycisk('Zamknij', () => { b.hidden = true; }, 'przycisk maly drugorzedny'));
  b.hidden = false;
}

async function zarejestrujPracownika() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const rej = await navigator.serviceWorker.register('sw.js', { scope: './' });
    if (!rej) return;
    const sledz = (sw) => {
      sw.addEventListener('statechange', () => {
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          nowyPracownik = sw;
          pokazBaner('Jest nowa wersja aplikacji.', () => nowyPracownik?.postMessage({ typ: 'pomin-czekanie' }), 'Odśwież');
        }
      });
    };
    if (rej.waiting && navigator.serviceWorker.controller) {
      nowyPracownik = rej.waiting;
      pokazBaner('Jest nowa wersja aplikacji.', () => nowyPracownik?.postMessage({ typ: 'pomin-czekanie' }), 'Odśwież');
    }
    rej.addEventListener('updatefound', () => { if (rej.installing) sledz(rej.installing); });
    let przeladowano = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (przeladowano || !nowyPracownik) return;
      przeladowano = true;
      location.reload();
    });
    await navigator.serviceWorker.ready;
    // sprawdzanie aktualizacji przy powrocie do aplikacji
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') rej.update().catch(() => {}); });
  } catch (e) {
    console.warn('Solverito: service worker niedostępny.', e);
  }
}

export async function wersjaPracownika() {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return null;
  return new Promise((ok) => {
    const kanal = new MessageChannel();
    kanal.port1.onmessage = (e) => ok(e.data?.wersja ?? null);
    sw.postMessage({ typ: 'wersja' }, [kanal.port2]);
    setTimeout(() => ok(null), 1500);
  });
}

// ---------------------------------------------------------------- start

async function start() {
  // A.sprawa to widok pisma bieżącego; surowe dane sprawy (stan faktyczny, wszystkie pisma) są w A.sprawa.dane
  A.ustawienia = czytajUstawienia();
  A.dostepne = await dostepnosc();
  // po odczycie zapis przechodzi przez migruj z modułu sprawy (wersje 1 i 2 -> 3), potem dostaje pola robocze
  const modulSprawy = await zaladuj('sprawa');
  A.sprawa = widokBiezacego(await wczytajSprawe({ migruj: modulSprawy?.migruj ?? null, modul: modulSprawy }));
  try { A.biblioteka = await biblioteka(); } catch { A.biblioteka = null; }

  for (const k of Object.values(KROKI)) k.widok.podlacz?.();
  $('nowa-sprawa-menu').addEventListener('click', () => A.nowaSprawa());
  zastosujMotyw();
  $('przelacznik-motywu').addEventListener('click', przelacz);
  $('wiecej').addEventListener('click', () => {
    const otwarte = $('menu-wiecej').classList.toggle('otwarte');
    $('wiecej').setAttribute('aria-expanded', String(otwarte));
    if (otwarte) $('menu-wiecej').querySelector('a')?.focus();
  });
  $('arkusz-zamknij').addEventListener('click', () => A.zamknijArkusz());
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('arkusz').hidden) A.zamknijArkusz();
    else zamknijWiecej();
  });
  document.addEventListener('click', (e) => {
    if (!$('menu-wiecej').classList.contains('otwarte')) return;
    if (!e.target.closest('#menu-wiecej') && !e.target.closest('#wiecej')) zamknijWiecej();
  });
  for (const a of document.querySelectorAll('a[href^="#"][data-dalej]')) {
    a.addEventListener('click', (e) => { e.preventDefault(); A.idz(a.getAttribute('href').slice(1)); });
  }
  szeroki.addEventListener('change', () => { if (biezacy) { KROKI[biezacy].widok.render(); odswiezPodglad(); } });
  window.addEventListener('hashchange', () => pokaz(location.hash.slice(1)));
  window.addEventListener('online', () => $('offline').hidden = true);
  window.addEventListener('offline', () => $('offline').hidden = false);
  $('offline').hidden = navigator.onLine;

  odswiezNawigacje();
  const poczatkowy = location.hash.slice(1) || (A.sprawa.rozbior ? 'zatwierdzanie' : 'pismo');
  await pokaz(poczatkowy, { start: true });
  document.body.classList.add('gotowe');
  zarejestrujPracownika();
  const w = await wersjaPracownika();
  if (w) $('wersja-aplikacji').textContent = `Wersja aplikacji: ${w}.`;
}

start().catch((e) => {
  console.error(e);
  const b = $('baner');
  b.textContent = `Aplikacja nie wystartowała: ${e.message}`;
  b.hidden = false;
});

