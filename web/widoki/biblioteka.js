// Ekran „Biblioteka”: podstawy prawne, z których korzystają poziomy 2 i 3, z przesłankami, zarzutami i źródłami.
// Sformalizowanie przepisu jest interpretacją, więc każda podstawa czeka na zatwierdzenie przez prawnika.
// Zatwierdzenie jest lokalne (to urządzenie), odwracalne i zmienia status w kopii biblioteki przekazywanej silnikowi.
import { $, el, przycisk, komunikat } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, biblioteka, zatwierdzPodstawe, ETYKIETY_CIEZARU, ETYKIETY_SKUTKOW_ZARZUTU } from '../moduly.js';
import { blokZrodel, elementZrodla, zrodloTekstem } from '../zrodla.js';

const otwarte = new Set();

const zrodlaZKluczy = (podstawa, klucze) => (klucze ?? []).map((k) => podstawa.zrodla?.[k]).filter(Boolean);

function trwale(details, klucz) {
  details.open = otwarte.has(klucz);
  details.addEventListener('toggle', () => { if (details.open) otwarte.add(klucz); else otwarte.delete(klucz); });
  return details;
}

export async function render() {
  const k = $('biblioteka-tresc');
  k.replaceChildren();
  let bib = null;
  try { bib = await biblioteka(); } catch (e) { k.append(el('p', 'blad', `Nie udało się wczytać biblioteki: ${e.message}`)); return; }
  A.biblioteka = bib;
  if (!bib) {
    k.append(el('p', 'niedostepne', MODULY.przegladarka.niedostepny));
    return;
  }
  const podstawy = Object.values(bib.podstawy);
  const zatw = podstawy.filter((p) => p.status === 'zweryfikowana').length;
  const licznik = el('p', 'informacja', `Podstaw: ${podstawy.length}, zatwierdzonych: ${zatw}. Wynik oparty na niezatwierdzonej podstawie jest w aplikacji i w raporcie oznaczony jako niezweryfikowany.`);
  licznik.id = 'licznik-biblioteki';
  k.append(licznik);
  for (const p of podstawy) k.append(kartaPodstawy(p));
}

function kartaPodstawy(p) {
  const zatwierdzona = p.status === 'zweryfikowana';
  const k = el('article', `karta podstawa${zatwierdzona ? ' zatwierdzona' : ''}`);
  k.id = `podstawa-${p.id}`;
  const glowa = el('div', 'wezel-naglowek');
  glowa.append(el('h3', null, p.nazwa ?? p.id), el('span', `stan ${zatwierdzona ? 'stan-zamkniete' : 'stan-niezweryfikowane'}`, zatwierdzona ? 'zatwierdzona' : 'niezatwierdzona'));
  k.append(glowa);
  if (p.opis) k.append(el('p', 'tekst-prawniczy', p.opis));
  if (p.strony) k.append(el('p', 'cichy maly', `Dochodzący: ${p.strony.dochodzacy ?? '?'}. Zobowiązany: ${p.strony.zobowiazany ?? '?'}.`));

  // zatwierdzenie
  const status = el('p', 'status');
  status.setAttribute('role', 'status');
  const opisStatusu = el('p', 'cichy maly');
  if (p.zatwierdzonaLokalnie) opisStatusu.textContent = `Zatwierdzona przez Ciebie na tym urządzeniu ${new Date(p.zatwierdzonaLokalnie).toLocaleString('pl-PL')}. W pliku biblioteki ma status „${p.statusZPliku}”.`;
  else if (zatwierdzona) opisStatusu.textContent = 'Zatwierdzona w pliku biblioteki.';
  else opisStatusu.textContent = 'Przeczytaj przesłanki, zarzuty i cytaty przepisów. Jeśli formalizacja jest poprawna, zatwierdź podstawę; zatwierdzenie zostaje na tym urządzeniu i można je cofnąć.';
  const rzad = el('div', 'rzad');
  if (p.statusZPliku !== 'zweryfikowana') {
    const b = przycisk(p.zatwierdzonaLokalnie ? 'Cofnij zatwierdzenie' : 'Zatwierdzam tę podstawę', async () => {
      const ok = zatwierdzPodstawe(p.id, !p.zatwierdzonaLokalnie);
      if (!ok) { komunikat(status, 'Nie udało się zapisać zatwierdzenia (pamięć przeglądarki niedostępna).', true); return; }
      A.zmiana();
      await render();
      document.getElementById(`zatwierdz-${p.id}`)?.focus();
    }, p.zatwierdzonaLokalnie ? 'przycisk drugorzedny' : 'przycisk');
    b.id = `zatwierdz-${p.id}`;
    b.setAttribute('aria-pressed', String(!!p.zatwierdzonaLokalnie));
    rzad.append(b);
  }
  k.append(opisStatusu, rzad, status);

  // przesłanki
  const prz = trwale(el('details', 'sekcja-podstawy'), `${p.id}|przeslanki`);
  prz.append(el('summary', null, `Przesłanki (${p.przeslanki?.length ?? 0})`));
  for (const x of p.przeslanki ?? []) {
    const b = el('div', 'pozycja-podstawy');
    const znaczki = el('p', 'wezel-naglowek');
    znaczki.append(el('span', 'poziom', x.obowiazkowa === false ? 'nieobowiązkowa' : 'obowiązkowa'), el('span', 'poziom', ETYKIETY_CIEZARU[x.ciezar_dowodu] ?? x.ciezar_dowodu ?? ''), el('code', 'wezel-id', x.id));
    b.append(el('p', 'tekst-prawniczy', x.tresc), znaczki);
    const z = blokZrodel(zrodlaZKluczy(p, x.zrodla));
    if (z) b.append(z);
    prz.append(b);
  }
  k.append(prz);

  // zarzuty
  const zarz = trwale(el('details', 'sekcja-podstawy'), `${p.id}|zarzuty`);
  zarz.append(el('summary', null, `Zarzuty przeciwnika (${p.zarzuty?.length ?? 0})`));
  for (const x of p.zarzuty ?? []) {
    const b = el('div', 'pozycja-podstawy');
    b.append(el('h4', null, x.nazwa ?? x.id));
    const znaczki = el('p', 'wezel-naglowek');
    znaczki.append(el('span', 'poziom', `skutek: ${ETYKIETY_SKUTKOW_ZARZUTU[x.skutek] ?? x.skutek}`), el('span', 'poziom', ETYKIETY_CIEZARU[x.ciezar_dowodu] ?? x.ciezar_dowodu ?? ''), el('code', 'wezel-id', x.id));
    b.append(znaczki);
    if (x.opis) b.append(el('p', 'tekst-prawniczy', x.opis));
    if (x.przeslanki?.length) {
      const ul = el('ul', 'lista-zwykla');
      for (const y of x.przeslanki) ul.append(el('li', null, `${y.tresc} (${zrodlaZKluczy(p, y.zrodla).map((z) => zrodloTekstem(z)).join('; ') || 'bez źródła'})`));
      b.append(el('p', 'etykieta-pola', 'Przesłanki zarzutu'), ul);
    }
    if (x.uprzedzenie?.tresc) b.append(el('p', 'etykieta-pola', 'Jak pismo może zarzut uprzedzić'), el('p', 'tekst-prawniczy', x.uprzedzenie.tresc));
    if (x.przedawnienie) {
      const pr = x.przedawnienie;
      const d = el('details', 'zrodla');
      d.append(el('summary', null, `Obliczenie przedawnienia: ${pr.warianty?.length ?? 0} wariantów`));
      if (pr.liczenie?.tresc) d.append(el('p', 'tekst-prawniczy', pr.liczenie.tresc));
      const ul = el('ul', 'lista-zwykla');
      for (const w of pr.warianty ?? []) {
        ul.append(el('li', null, `${w.nazwa}: ${w.lata} ${w.lata === 1 ? 'rok' : w.lata < 5 ? 'lata' : 'lat'} od ${w.poczatek === 'oddanie' ? 'oddania' : 'wymagalności'}, koniec roku: ${w.koniec_roku}. ${w.kwalifikacja ?? ''}`));
      }
      d.append(ul);
      for (const y of pr.poza_obliczeniem ?? []) d.append(el('p', 'cichy maly', `Poza obliczeniem: ${y.tresc}`));
      b.append(d);
    }
    const z = blokZrodel([...zrodlaZKluczy(p, x.zrodla), ...zrodlaZKluczy(p, x.uprzedzenie?.zrodla)].filter((v, i, a) => a.indexOf(v) === i));
    if (z) b.append(z);
    zarz.append(b);
  }
  k.append(zarz);

  // oceny
  if (p.oceny?.length) {
    const oc = trwale(el('details', 'sekcja-podstawy'), `${p.id}|oceny`);
    oc.append(el('summary', null, `Oceny i spory wykładnicze (${p.oceny.length})`));
    for (const x of p.oceny) {
      const b = el('div', 'pozycja-podstawy');
      b.append(el('p', 'tekst-prawniczy', x.tresc));
      if (x.dotyczy?.length) b.append(el('p', 'cichy maly', `Dotyczy: ${x.dotyczy.join(', ')}`));
      const z = blokZrodel(zrodlaZKluczy(p, x.zrodla));
      if (z) b.append(z);
      oc.append(b);
    }
    k.append(oc);
  }

  // wszystkie źródła
  const zr = trwale(el('details', 'sekcja-podstawy'), `${p.id}|zrodla`);
  const wszystkie = Object.entries(p.zrodla ?? {});
  zr.append(el('summary', null, `Źródła: cytaty przepisów (${wszystkie.length})`));
  zr.append(el('p', 'cichy maly', 'Tekst odczytany maszynowo z tekstu jednolitego (KC i KPC są w API Sejmu tylko jako PDF). Numer strony pozwala porównać cytat ze źródłem.'));
  for (const [, z] of wszystkie) zr.append(elementZrodla(z));
  k.append(zr);
  return k;
}
