// Krok 2: skąd bierze się rozbiór: model językowy, wklejony JSON albo przykład.
import { $, el, przycisk, komunikat, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import {
  MODULY, Niedostepny, rozbierzSprawe, opisPostepu, liczbaProb, listaPrzykladow, wczytajPrzyklad, nazwaTypu, dostawcaZUstawien,
} from '../moduly.js';
import { PROCEDURY, nazwaProcedury } from '../typy.js';
import { adresBezpieczny } from '../stan.js';
import { wejscieModelu, pokazCel, anonimizowac } from './pismo.js';
import { kontekstPisma, sprawaDlaSilnika } from '../pojedynek.js';
import { rozbierzPismoWSprawie } from '../moduly.js';

/** Czy pismo bieżące rozkładamy w kontekście sprawy: są wcześniejsze pisma z zatwierdzonymi węzłami i moduł rozbioru w sprawie. */
function trybSprawy() {
  const d = A.sprawa.dane;
  const i = d.pisma.findIndex((p) => p.id === d.biezace);
  const wczesniejsze = d.pisma.slice(0, Math.max(0, i)).some((p) => (p.rozbior?.wezly ?? []).some((w) => p.zatwierdzenia?.[w.id]));
  return i > 0 && wczesniejsze && A.dostepne.wSprawie && A.dostepne.sprawa;
}

let trwa = false;

export async function render() {
  renderBiezacy();
  renderModel();
  await renderPrzyklady();
}

export function podlacz() {
  $('wczytaj-json').addEventListener('click', () => wczytajJson($('json-rozbioru').value));
  $('plik-json').addEventListener('change', async (e) => {
    const plik = e.target.files?.[0];
    e.target.value = '';
    if (!plik) return;
    const t = await plik.text();
    $('json-rozbioru').value = t;
    wczytajJson(t);
  });
}

function renderBiezacy() {
  const k = $('biezacy-rozbior');
  k.replaceChildren();
  const r = A.sprawa.rozbior;
  if (!r) { k.hidden = true; return; }
  k.hidden = false;
  const n = r.wezly?.length ?? 0;
  const zrodlo = { model: 'z modelu', wklejony: 'wklejony', przyklad: 'przykład' }[A.sprawa.zrodloRozbioru] ?? '';
  k.append(
    el('h3', null, 'Bieżący rozbiór'),
    el('p', null, `${r.pismo?.tytul || nazwaTypu(r.pismo?.typ) || r.pismo?.id}: ${n} ${odmiana(n, ['węzeł', 'węzły', 'węzłów'])}${zrodlo ? `, ${zrodlo}` : ''}.`),
  );
  const rap = A.sprawa.raportModelu;
  if (rap && A.sprawa.zrodloRozbioru === 'model') k.append(raportModelu(rap));
  const rzad = el('div', 'grupa-przyciskow');
  rzad.append(przycisk('Przejdź do zatwierdzania', () => A.idz('zatwierdzanie')));
  k.append(rzad);
}

function raportModelu(rap) {
  const w = el('div', 'raport-modelu');
  const ile = liczbaProb(rap.proby);
  if (ile !== null) w.append(el('p', 'cichy', `Liczba prób modelu: ${ile}.`));
  if (rap.bledy?.length) {
    w.append(el('p', 'blad', `Rozbiór z modelu ma ${rap.bledy.length} ${odmiana(rap.bledy.length, ['błąd', 'błędy', 'błędów'])}, które trzeba poprawić przy zatwierdzaniu:`));
    const ul = el('ul', 'lista');
    for (const b of rap.bledy) ul.append(el('li', 'usterka', `${b.wezel ? `${b.wezel}: ` : ''}${b.opis}`));
    w.append(ul);
  }
  if (rap.ostrzezenia?.length) {
    const ul = el('ul', 'lista');
    for (const o of rap.ostrzezenia) ul.append(el('li', 'ostrzezenie', typeof o === 'string' ? o : o.opis ?? JSON.stringify(o)));
    w.append(el('p', null, 'Ostrzeżenia modułu rozbioru:'), ul);
  }
  return w;
}

function renderModel() {
  const k = $('panel-modelu');
  k.replaceChildren();
  const u = A.ustawienia;
  const s = A.sprawa;
  const d = dostawcaZUstawien(u);
  const przyciskModelu = przycisk('Rozłóż modelem', rozloz);
  przyciskModelu.id = 'rozloz';
  const cel = el('p');
  cel.id = 'dokad-rozbior';
  pokazCel(cel);
  const zmien = przycisk(`Model: ${d.nazwa ?? d.host}. Zmień w ustawieniach`, () => A.idz('ustawienia'), 'przycisk-link');
  if (!A.dostepne.model) {
    przyciskModelu.disabled = true;
    k.append(el('p', 'niedostepne', A.dostepne.klientModelu ? MODULY.rozbierz.niedostepny : MODULY.klientModelu.niedostepny), cel, przyciskModelu);
    return;
  }
  if (d.wymagaKlucza && !u.klucz) {
    k.append(el('p', 'opis', `„${d.nazwa ?? d.host}” wymaga klucza API.`));
    const b = przycisk('Dodaj klucz w ustawieniach', () => A.idz('ustawienia'));
    b.id = 'rozloz';
    k.append(b);
    return;
  }
  if (!adresBezpieczny(d.adres)) {
    k.append(el('p', 'blad', 'Adres API modelu nie jest szyfrowany (https) i nie wskazuje tego komputera. Popraw go w ustawieniach.'), przycisk('Ustawienia', () => A.idz('ustawienia'), 'przycisk drugorzedny'));
    return;
  }
  if (!s.tekst.trim()) {
    k.append(cel, el('p', 'opis', 'Najpierw wklej tekst pisma w kroku 1.'), przycisk('Przejdź do pisma', () => A.idz('pismo'), 'przycisk drugorzedny'));
    return;
  }
  if (!d.lokalny && anonimizowac() && !A.dostepne.anonimizacja) {
    k.append(
      el('p', 'niedostepne', `${MODULY.anonimizacja.niedostepny} Model jest zewnętrzny, więc bez anonimizacji tekst nie zostanie wysłany. Wybierz model lokalny albo świadomie pozwól na wysłanie w kroku 1.`),
      przycisk('Przejdź do anonimizacji', () => A.idz('pismo'), 'przycisk drugorzedny'), zmien,
    );
    return;
  }
  const ile = s.powiazane.length;
  const opis = trybSprawy()
    ? 'Model rozłoży pismo w kontekście sprawy (wcześniejsze pisma i fakty).'
    : `Model rozłoży pismo${ile ? ` i ${ile} ${odmiana(ile, ['dokument', 'dokumenty', 'dokumentów'])}` : ''} na węzły.`;
  k.append(el('p', 'opis', opis), cel, przyciskModelu, zmien);
}

/** Co blokuje rozbiór modelem (brak tekstu, klucza, modułu, bezpiecznego adresu); null, gdy można działać. */
export function przeszkodaModelu() {
  const u = A.ustawienia;
  const s = A.sprawa;
  const d = dostawcaZUstawien(u);
  if (!A.dostepne.model) return { tekst: A.dostepne.klientModelu ? MODULY.rozbierz.niedostepny : MODULY.klientModelu.niedostepny };
  if (!s.tekst.trim()) return { tekst: 'Wklej tekst pisma albo wstaw przykład.' };
  if (d.wymagaKlucza && !u.klucz) return { tekst: `„${d.nazwa ?? d.host}” wymaga klucza API.`, etykieta: 'Dodaj klucz w ustawieniach', krok: 'ustawienia' };
  if (!adresBezpieczny(d.adres)) return { tekst: 'Adres API modelu nie jest szyfrowany (https).', etykieta: 'Popraw w ustawieniach', krok: 'ustawienia' };
  if (!d.lokalny && anonimizowac() && !A.dostepne.anonimizacja) return { tekst: MODULY.anonimizacja.niedostepny, etykieta: 'Ustawienia', krok: 'ustawienia' };
  return null;
}

function rozloz() {
  return rozlozModelem();
}

/**
 * Rozbiór modelem z postępem w podanych elementach. Domyślnie elementy ekranu „Rozbiór” i przejście do zatwierdzania;
 * ekran „Pismo” podaje swoje elementy i `potem` (przejście do wyniku). Zwraca true, gdy rozbiór się udał.
 */
export async function rozlozModelem({ ui = {}, potem = () => A.idz('zatwierdzanie') } = {}) {
  if (trwa) return false;
  const s = A.sprawa;
  if (s.rozbior && !confirm('Zastąpić bieżący rozbiór i jego zatwierdzenia nowym rozbiorem z modelu?')) return false;
  const status = ui.status ?? $('status-rozbioru');
  const postepBox = ui.postep ?? $('postep-modelu');
  const log = ui.log ?? $('log-postepu');
  const napis = ui.napis ?? $('tekst-postepu');
  const przyciskId = ui.przycisk ?? 'rozloz';
  trwa = true;
  if ($(przyciskId)) $(przyciskId).disabled = true;
  postepBox.hidden = false;
  log.replaceChildren();
  komunikat(napis, 'Przygotowuję tekst…');
  komunikat(status, '');
  try {
    const wejscie = await wejscieModelu();
    const maxProb = Number(A.ustawienia.maxProb) || 3;
    let proba = 1;
    komunikat(napis, `${wejscie.anonimizuj ? 'Wysyłam tekst po anonimizacji.' : 'Wysyłam tekst.'} Próba 1 z ${maxProb}.`);
    const wSprawie = trybSprawy();
    const kontekst = wSprawie ? await kontekstPisma(s.dane, s.id) : null;
    if (wSprawie) log.append(el('li', null, `Kontekst sprawy: ${kontekst.wezly.length} ${odmiana(kontekst.wezly.length, ['węzeł', 'węzły', 'węzłów'])} wcześniejszych pism, ${kontekst.fakty.length} ${odmiana(kontekst.fakty.length, ['fakt', 'fakty', 'faktów'])}.`));
    const postep = (p) => {
      const o = opisPostepu(p);
      if (o.proba) proba = o.proba;
      komunikat(napis, `${o.tekst} (próba ${proba} z ${o.z ?? maxProb})`);
      log.append(el('li', null, o.tekst));
    };
    const wynik = wSprawie ? await rozbierzPismoWSprawie({
      ustawienia: A.ustawienia,
      sprawa: sprawaDlaSilnika(s.dane),
      pismo: { id: s.id, strona: s.strona, typ: s.typ || undefined },
      nazwy: wejscie.nazwy,
      anonimizuj: wejscie.anonimizuj,
      postep,
    }) : await rozbierzSprawe({
      ustawienia: A.ustawienia,
      tekst: wejscie.tekst,
      typ: s.typ || undefined,
      dokumenty: wejscie.dokumenty,
      nazwy: wejscie.nazwy,
      anonimizuj: wejscie.anonimizuj,
      postep: (p) => {
        const o = opisPostepu(p);
        if (o.proba) proba = o.proba;
        komunikat(napis, `${o.tekst} (próba ${proba} z ${o.z ?? maxProb})`);
        log.append(el('li', null, o.tekst));
      },
    });
    if (!wynik?.rozbior) throw new Error(wynik?.bledy?.[0]?.opis ?? 'Model nie zwrócił rozbioru.');
    s.rozbior = wynik.rozbior;
    s.zrodloRozbioru = 'model';
    // rozbiór ma już przywrócone dane, a fragmenty wskazują teksty oryginalne
    s.odniesienie = { pismo: wejscie.tekst, dokumenty: wSprawie ? {} : Object.fromEntries(wejscie.dokumenty.map((d) => [d.id, d.tekst])), mapa: [], anonimizowane: wynik.anonimizowane };
    s.odwolania = {};
    s.raportRundy = null;
    s.raportModelu = { poprawny: !!wynik.poprawny, bledy: wynik.bledy ?? [], ostrzezenia: wynik.ostrzezenia ?? [], proby: liczbaProb(wynik.proby) };
    s.zatwierdzone = {};
    s.wynik = null;
    s.odciskWyniku = null;
    s.porownanie = null;
    if (!s.typ && wynik.rozbior.pismo?.typ) s.typ = wynik.rozbior.pismo.typ;
    A.zmiana({ rozbior: true, natychmiast: true });
    const ile = liczbaProb(wynik.proby);
    komunikat(napis, `Gotowe${ile ? ` po ${ile} ${odmiana(ile, ['próbie', 'próbach', 'próbach'])}` : ''}.`);
    komunikat(status, wynik.poprawny ? 'Rozbiór gotowy. Sprawdź go i zatwierdź węzeł po węźle.' : 'Rozbiór ma błędy; popraw je przy zatwierdzaniu.', !wynik.poprawny);
    postepBox.hidden = true;
    await potem();
    return true;
  } catch (e) {
    const tresc = e instanceof Niedostepny ? e.message
      : e.name === 'BladModelu' ? e.message // klient modelu podaje gotowy polski komunikat (klucz, limit, Ollama i OLLAMA_ORIGINS)
        : `Rozbiór się nie udał: ${e.message}`;
    komunikat(napis, '');
    komunikat(status, tresc, true);
    return false;
  } finally {
    trwa = false;
    const b = $(przyciskId);
    if (b) b.disabled = false;
  }
}

function przyjmij(rozbior, zrodlo, { odniesienie }) {
  const s = A.sprawa;
  s.rozbior = rozbior;
  s.zrodloRozbioru = zrodlo;
  s.odniesienie = odniesienie;
  s.raportModelu = null;
  s.zatwierdzone = {};
  s.wynik = null;
  s.odciskWyniku = null;
  s.porownanie = null;
  s.odwolania = {};
  s.raportRundy = null;
  if (rozbior.pismo?.typ) s.typ = rozbior.pismo.typ;
  A.zmiana({ rozbior: true, natychmiast: true });
}

function wczytajJson(tekst) {
  const status = $('status-json');
  let r;
  try {
    r = JSON.parse(tekst);
  } catch (e) {
    komunikat(status, `To nie jest poprawny JSON: ${e.message}`, true);
    return;
  }
  if (!r || typeof r !== 'object' || !Array.isArray(r.wezly) || !r.pismo) {
    komunikat(status, 'JSON nie wygląda na rozbiór: brak pól „pismo” albo „wezly”.', true);
    return;
  }
  if (A.sprawa.rozbior && !confirm('Zastąpić bieżący rozbiór i jego zatwierdzenia?')) return;
  const s = A.sprawa;
  // fragmenty wklejonego rozbioru odnoszą się do tekstów wpisanych w kroku 1
  przyjmij(r, 'wklejony', { odniesienie: { pismo: s.tekst, dokumenty: Object.fromEntries(s.powiazane.map((d) => [d.id, d.tekst])), mapa: [] } });
  komunikat(status, 'Rozbiór wczytany.');
  A.idz('zatwierdzanie');
}

async function renderPrzyklady() {
  const k = $('lista-przykladow');
  k.replaceChildren();
  const przyklady = await listaPrzykladow();
  const procedury = [...PROCEDURY.map(([id]) => id), ...new Set(przyklady.map((p) => p.procedura ?? null).filter((p) => !PROCEDURY.some(([id]) => id === p)))];
  for (const procedura of procedury) {
    const tej = przyklady.filter((p) => (p.procedura ?? null) === procedura);
    if (!tej.length) continue;
    const grupa = el('section', 'grupa-przykladow');
    grupa.append(el('h4', null, `${nazwaProcedury(procedura)} (${tej.length})`));
    for (const p of tej) grupa.append(przyciskPrzykladu(p));
    k.append(grupa);
  }
}

function przyciskPrzykladu(p) {
  const b = przycisk('', async () => {
    if (A.sprawa.rozbior && !confirm('Zastąpić bieżący rozbiór i jego zatwierdzenia przykładem?')) return;
    try {
      const r = await wczytajPrzyklad(p.plik);
      // przykład nie ma tekstu pisma, więc fragmenty nie wskazują tekstu z kroku 1
      przyjmij(r, 'przyklad', { odniesienie: { pismo: '', dokumenty: {}, mapa: [] } });
      komunikat($('status-rozbioru'), `Wczytano przykład: ${p.tytul}.`);
      A.idz('zatwierdzanie');
    } catch (e) {
      komunikat($('status-rozbioru'), e.message, true);
    }
  }, 'przycisk drugorzedny przyklad');
  b.dataset.plik = p.plik;
  b.append(
    el('span', 'przyklad-tytul', p.tytul.replace(/\s*\(przykład schematyczny\)\s*$/, '')),
    el('span', 'przyklad-opis', [nazwaTypu(p.typ), ...(p.schematy ?? []).map((x) => x.replace(/_/g, ' '))].filter(Boolean).join(' · ')),
  );
  return b;
}
