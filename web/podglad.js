// Podgląd pisma z podkreśleniami: w zakładce wyniku na telefonie, w bocznym panelu na szerokim ekranie.
import { el, przycisk, wybor, skroc } from './dom.js';
import { A } from './kontekst.js';
import { ETYKIETY_RODZAJOW, ETYKIETY_STANU, ETYKIETY_ROL } from './moduly.js';
import { widokPisma, tekstDokumentu, dokumentDla, dlaCzlowieka, stanWezla, cytatZOtoczeniem } from './fragmenty.js';

let wybranyDokument = null;

/** Element z wyborem dokumentu i tekstem z podkreśleniami. */
export function podgladPisma({ wyroznij } = {}) {
  const s = A.sprawa;
  const r = s.rozbior;
  const k = el('div', 'podglad-pisma');
  if (!r) {
    k.append(el('p', 'opis', 'Brak rozbioru.'));
    return k;
  }
  const wezel = wyroznij && r.wezly.find((w) => w.id === wyroznij);
  if (wezel) wybranyDokument = dokumentDla(r, wezel);
  const dokumenty = [{ id: r.pismo.id, etykieta: 'Pismo' }, ...(r.dokumenty ?? []).map((d) => ({ id: d.id, etykieta: `${ETYKIETY_ROL[d.rola] ?? d.rola}: ${d.tytul || d.id}` }))];
  if (!dokumenty.some((d) => d.id === wybranyDokument)) wybranyDokument = r.pismo.id;
  const zTekstem = dokumenty.filter((d) => tekstDokumentu(s, d.id));
  if (zTekstem.length > 1 || (zTekstem.length === 1 && zTekstem[0].id !== r.pismo.id)) {
    const s2 = wybor(dokumenty.map((d) => [d.id, d.etykieta]), wybranyDokument, (v) => {
      wybranyDokument = v;
      k.replaceWith(podgladPisma());
    });
    s2.setAttribute('aria-label', 'Dokument do pokazania');
    s2.className = 'wybor-dokumentu';
    k.append(s2);
  }
  k.append(widokPisma(s, s.wynik, { dokument: wybranyDokument, wyroznij, naWezly: pokazWezly }));
  if (wyroznij) {
    requestAnimationFrame(() => {
      const m = k.querySelector('.pk-wybrany');
      m?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      m?.focus({ preventScroll: true });
    });
  }
  return k;
}

/** Panel z węzłami, których fragment dotknięto. */
export function pokazWezly(ids) {
  const s = A.sprawa;
  const r = s.rozbior;
  const k = el('div', 'arkusz-wezly');
  k.append(el('h2', null, ids.length > 1 ? `Węzły w tym miejscu (${ids.length})` : 'Węzeł w tym miejscu'));
  for (const id of ids) {
    const w = r.wezly.find((x) => x.id === id);
    if (!w) continue;
    const blok = el('div', 'arkusz-wezel');
    const glowa = el('p', 'wezel-naglowek');
    glowa.append(el('span', 'wezel-rodzaj', ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj));
    const stan = stanWezla(s.wynik, id);
    if (stan) glowa.append(el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan));
    if (s.zatwierdzone[id]) glowa.append(el('span', 'znacznik-zatw tak', 'zatwierdzony'));
    blok.append(glowa, el('p', 'tekst-prawniczy', dlaCzlowieka(s, w.tresc)));
    const usterki = (s.wynik?.usterki ?? []).filter((u) => (u.wezly ?? []).includes(id));
    if (usterki.length) {
      const ul = el('ul', 'lista');
      for (const u of usterki) {
        const li = el('li', u.waga, skroc(dlaCzlowieka(s, u.opis), 200));
        if (u.poprawka) li.append(el('span', 'poprawka', `Propozycja poprawki: ${dlaCzlowieka(s, String(u.poprawka))}`));
        ul.append(li);
      }
      blok.append(ul);
    }
    blok.append(przycisk('Przejdź do węzła', () => { A.zamknijArkusz(); A.idz('zatwierdzanie', { wezel: id }); }));
    k.append(blok);
  }
  A.arkusz(k);
}

/** Szczegóły węzła w panelu (z listy usterek albo drzewa). */
export function pokazWezel(id) {
  const s = A.sprawa;
  const w = s.rozbior?.wezly.find((x) => x.id === id);
  if (!w) return;
  const k = el('div', 'arkusz-wezly');
  k.append(el('h2', null, ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj), el('p', 'tekst-prawniczy', dlaCzlowieka(s, w.tresc)));
  const c = cytatZOtoczeniem(s, w);
  if (c) k.append(c);
  const rzad = el('div', 'rzad');
  rzad.append(przycisk('Przejdź do węzła', () => { A.zamknijArkusz(); A.idz('zatwierdzanie', { wezel: id }); }));
  if (w.fragment && A.pokazWPismie) rzad.append(przycisk('Pokaż w piśmie', () => { A.zamknijArkusz(); A.pokazWPismie(id); }, 'przycisk drugorzedny'));
  k.append(rzad);
  A.arkusz(k);
}
