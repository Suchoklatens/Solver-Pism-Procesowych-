// Ekran „Raport rundy”: stan sporu po wybranym piśmie z dwóch perspektyw (moja i przeciwnika), w pięciu częściach,
// z różnicą względem poprzedniej rundy. Raport liczy silnik pojedynku (sprawdzMape) z mapy sporu (zbudujMape).
import { $, el, przycisk, komunikat, pobierzPlik, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, Niedostepny, ETYKIETY_WAGI } from '../moduly.js';
import {
  obliczRunde, odciskRundy, raportRundyMarkdown, wierszeCzesci, opisElementuRoznicy, CZESCI, NAZWY_STRON, STRONY_PISMA,
  ZASTRZEZENIE_PRZEMILCZANIA,
} from '../pojedynek.js';
import { nazwaTypu } from '../typy.js';

let wybrane = null; // id pisma, po którym pokazujemy stan
let perspektywa = 'moja'; // na telefonie: która perspektywa jest widoczna
let trwa = false;
const szeroki = matchMedia('(min-width: 1000px)');

export async function render(opcje = {}) {
  const k = $('runda-tresc');
  k.replaceChildren();
  const d = A.sprawa.dane;
  const zRozbiorem = d.pisma.filter((p) => p.rozbior?.wezly?.length);
  if (opcje.pismo) wybrane = opcje.pismo;
  // wejście na ekran z nawigacji: runda po piśmie bieżącym
  else if (!opcje.wewnetrzne && zRozbiorem.some((p) => p.id === d.biezace)) wybrane = d.biezace;
  if (!zRozbiorem.some((p) => p.id === wybrane)) wybrane = (zRozbiorem.find((p) => p.id === d.biezace) ?? zRozbiorem.at(-1))?.id ?? null;

  if (!A.dostepne.sprawa || !A.dostepne.pojedynek) {
    k.append(el('p', 'niedostepne', !A.dostepne.sprawa ? MODULY.sprawa.niedostepny : MODULY.pojedynek.niedostepny));
  }
  if (!wybrane) {
    k.append(el('p', 'pusto', 'Żadne pismo sprawy nie ma jeszcze rozbioru.'), przycisk('Przejdź do sprawy', () => A.idz('sprawa')));
    return;
  }

  // oś rund
  const os = el('div', 'os-rund-przyciski');
  os.setAttribute('role', 'group');
  os.setAttribute('aria-label', 'Runda');
  d.pisma.forEach((p, i) => {
    if (!p.rozbior?.wezly?.length) return;
    const b = przycisk('', () => { wybrane = p.id; render({ wewnetrzne: true }); }, `segment runda-przycisk strona-${p.strona}`);
    b.id = `runda-przycisk-${p.id}`;
    b.setAttribute('aria-pressed', String(p.id === wybrane));
    b.append(el('span', 'runda-nr', `Runda ${i + 1}`), el('span', 'runda-opis', `${p.id} · ${STRONY_PISMA[p.strona] ?? p.strona}`));
    os.append(b);
  });
  k.append(os);

  const pismo = d.pisma.find((p) => p.id === wybrane);
  const pasek = el('div', 'pasek-narzedzi');
  const status = el('p', 'status');
  status.id = 'status-rundy';
  status.setAttribute('role', 'status');
  const przelicz = przycisk('Przelicz raport', () => policz(pismo, status));
  przelicz.id = 'przelicz-runde';
  przelicz.disabled = !A.dostepne.pojedynek || !A.dostepne.sprawa;
  pasek.append(przelicz, status);
  k.append(el('h3', null, `Stan po piśmie ${pismo.id}: ${nazwaTypu(pismo.typ) || 'pismo'} (${STRONY_PISMA[pismo.strona] ?? pismo.strona})`), pasek);

  const aktualny = pismo.raportRundy && pismo.odciskRundy === odciskRundy(d, pismo.id);
  if (!pismo.raportRundy) {
    status.textContent = 'Raportu jeszcze nie liczono.';
    if (!przelicz.disabled && !opcje.bezLiczenia) { await policz(pismo, status); return; }
    return;
  }
  if (!aktualny) {
    status.textContent = 'Sprawa zmieniła się od policzenia raportu (pisma, zatwierdzenia albo fakty). Przelicz, żeby był aktualny.';
    status.classList.add('ostrzezenie-tekst');
  } else {
    status.textContent = `Policzono ${new Date(pismo.raportRundy.kiedy ?? Date.now()).toLocaleString('pl-PL')}.`;
  }
  k.append(widokRaportu(pismo));
}

async function policz(pismo, status) {
  if (trwa) return;
  trwa = true;
  komunikat(status, 'Liczę raport rundy…');
  const b = $('przelicz-runde');
  if (b) b.disabled = true;
  try {
    const d = A.sprawa.dane;
    const { raport, pominiete } = await obliczRunde(d, pismo.id);
    pismo.raportRundy = { ...raport, kiedy: new Date().toISOString(), pominiete };
    pismo.odciskRundy = odciskRundy(d, pismo.id);
    A.zmiana({ natychmiast: true });
    trwa = false;
    await render({ bezLiczenia: true, wewnetrzne: true });
  } catch (e) {
    trwa = false;
    console.warn(e);
    komunikat(status, e instanceof Niedostepny ? e.message : `Nie udało się policzyć raportu: ${e.message}`, true);
    if (b) b.disabled = false;
  }
}

function widokRaportu(pismo) {
  const d = A.sprawa.dane;
  const r = pismo.raportRundy;
  const k = el('div', 'raport-rundy');
  k.id = 'raport-rundy';

  const zastrz = el('div', 'informacja zastrzezenia-rundy');
  const ul = el('ul', 'lista-zwykla');
  for (const z of [ZASTRZEZENIE_PRZEMILCZANIA, ...(r.zastrzezenia ?? []).filter((x) => x !== ZASTRZEZENIE_PRZEMILCZANIA)]) ul.append(el('li', null, z));
  zastrz.append(el('strong', null, 'Zastrzeżenia'), ul);
  k.append(zastrz);
  if (r.pominiete?.length) {
    const p = el('p', 'cichy maly', `Do mapy sporu nie trafiło ${r.pominiete.length} ${odmiana(r.pominiete.length, ['węzeł', 'węzły', 'węzłów'])} (niezatwierdzone albo bez wymaganego odwołania). `);
    p.append(przycisk('Zatwierdzanie', () => A.idz('zatwierdzanie'), 'przycisk-link'));
    k.append(p);
  }

  // różnica względem poprzedniej rundy
  const roz = r.roznica ?? {};
  const blok = el('details', 'karta roznica');
  blok.id = 'roznica-rundy';
  const pozycje = [...(roz.pojawilo ?? []).map((z) => ['pojawiło się', z]), ...(roz.zniknelo ?? []).map((z) => ['zniknęło', z]), ...(roz.zmienilo ?? []).map((z) => ['zmieniło się', z])];
  blok.open = pozycje.length > 0;
  blok.append(el('summary', null, `Różnica względem poprzedniej rundy (${pozycje.length})`));
  if (!pozycje.length) blok.append(el('p', 'opis', 'Bez zmian albo to pierwsza runda.'));
  const lr = el('ul', 'lista-zwykla');
  for (const [jak, z] of pozycje) {
    const li = el('li');
    li.append(el('span', 'poziom', jak), ` ${opisElementuRoznicy(z)}`);
    lr.append(li);
  }
  blok.append(lr);
  k.append(blok);

  // przełącznik perspektyw (telefon) i dwie kolumny (szeroki ekran)
  if (!szeroki.matches) {
    const przelacznik = el('div', 'segmenty przelacznik-perspektyw');
    przelacznik.setAttribute('role', 'group');
    przelacznik.setAttribute('aria-label', 'Perspektywa raportu');
    for (const strona of ['moja', 'przeciwnik']) {
      const b = przycisk(NAZWY_STRON[strona], () => { perspektywa = strona; render({ bezLiczenia: true, wewnetrzne: true }); }, 'segment');
      b.id = `perspektywa-${strona}`;
      b.setAttribute('aria-pressed', String(perspektywa === strona));
      przelacznik.append(b);
    }
    k.append(przelacznik);
  }
  const kolumny = el('div', 'perspektywy');
  for (const strona of szeroki.matches ? ['moja', 'przeciwnik'] : [perspektywa]) kolumny.append(kolumnaPerspektywy(strona, r.perspektywy?.[strona], d));
  k.append(kolumny);

  if (r.zalozenia?.length) {
    const z = el('details', 'karta');
    z.append(el('summary', null, `Założenia: oceny, o których rozstrzyga sąd (${r.zalozenia.length})`));
    const lz = el('ul', 'lista');
    for (const x of r.zalozenia) lz.append(el('li', x.rozstrzyga ? 'ostrzezenie' : 'uwaga', x.opis ?? String(x)));
    z.append(lz);
    k.append(z);
  }

  const eksport = przycisk('Pobierz raport rundy (Markdown)', () => {
    pobierzPlik(`raport-rundy-${pismo.id}-${new Date().toISOString().slice(0, 10)}.md`, raportRundyMarkdown(pismo.raportRundy, A.sprawa.dane));
  }, 'przycisk drugorzedny');
  eksport.id = 'pobierz-raport-rundy';
  k.append(eksport);
  return k;
}

function kolumnaPerspektywy(strona, czesci, d) {
  const k = el('section', `perspektywa perspektywa-${strona}`);
  k.id = `perspektywa-tresc-${strona}`;
  k.setAttribute('aria-label', NAZWY_STRON[strona]);
  k.append(el('h3', null, `${NAZWY_STRON[strona]}${d.strony?.[strona]?.nazwa ? `: ${d.strony[strona].nazwa}` : ''}`));
  CZESCI.forEach(([czesc, tytul], i) => {
    const w = wierszeCzesci(czesc, czesci?.[czesc]);
    const sekcja = el('details', `czesc-raportu czesc-${czesc}`);
    sekcja.open = w.length > 0 && w.length <= 12;
    sekcja.append(el('summary', null, `${i + 1}. ${tytul} (${w.length})`));
    if (czesc === 'odpowiedzi') sekcja.append(el('p', 'podpowiedz', 'Stan każdego twierdzenia tej strony po piśmie drugiej strony. „Przemilczane” zależy od kompletności rozbioru.'));
    if (!w.length) sekcja.append(el('p', 'cichy maly', 'Brak pozycji.'));
    const ul = el('ul', 'lista-raportu');
    for (const x of w) {
      const li = el('li', `pozycja-raportu poz-${x.klasa ?? 'brak'}`);
      const glowa = el('p', 'wezel-naglowek');
      if (x.stan) glowa.append(el('span', `stan stan-rundy-${x.klasa ?? 'brak'}`, ETYKIETY_WAGI[x.stan] ?? x.stan));
      li.append(glowa, el('p', 'tekst-prawniczy', x.tekst));
      if (x.dopisek) li.append(el('p', 'cichy maly', x.dopisek));
      if (x.poprawka) {
        const p = el('p', 'poprawka');
        p.append(el('strong', null, 'Propozycja poprawki: '), x.poprawka);
        li.append(p);
      }
      ul.append(li);
    }
    sekcja.append(ul);
    k.append(sekcja);
  });
  return k;
}

szeroki.addEventListener('change', () => { if (document.body.dataset.widok === 'runda') render({ bezLiczenia: true, wewnetrzne: true }); });
