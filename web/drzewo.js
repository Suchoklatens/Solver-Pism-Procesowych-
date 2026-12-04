// Drzewo argumentu: żądania pisma u góry, pod nimi reguły, przesłanki, twierdzenia, dowody i ataki.
import { el, lista } from './dom.js';
import { dokumentWezla, ETYKIETY_RODZAJOW, ETYKIETY_STANU, ETYKIETY_TYPOW_ATAKU, ETYKIETY_TYPOW_OPARCIA } from './moduly.js';

export function zbudujDrzewo(rozbior, wynik, { tekst = (t) => t, naWezel } = {}) {
  const pismo = rozbior.pismo.id;
  const wezly = new Map(rozbior.wezly.map((w) => [w.id, w]));
  const dzieci = new Map();
  const pod = (dziecko, rodzic) => { if (!dzieci.has(rodzic)) dzieci.set(rodzic, []); dzieci.get(rodzic).push(dziecko); };

  for (const w of rozbior.wezly) {
    if (w.rodzaj === 'regula') { pod(w.id, w.skutek); for (const p of lista(w.przeslanki)) pod(p, w.id); }
    if (w.rodzaj === 'twierdzenie') for (const p of lista(w.spelnia)) pod(w.id, p);
    if (w.rodzaj === 'oparcie') for (const t of lista(w.wspiera)) pod(w.id, t);
    if (w.rodzaj === 'ocena') pod(w.id, w.dotyczy);
  }
  // ataki pisma wiszą pod żądaniem, któremu służą; zwalczana teza także, żeby było widać, co z niej zostaje
  for (const z of rozbior.wezly.filter((w) => w.rodzaj === 'zadanie' && w.przeciw && dokumentWezla(rozbior, w) === pismo)) {
    for (const a of rozbior.wezly.filter((w) => w.rodzaj === 'atak' && dokumentWezla(rozbior, w) === pismo)) pod(a.id, z.id);
    pod(z.przeciw, z.id);
  }

  const galaz = (id, odwiedzone) => {
    const w = wezly.get(id);
    const li = el('li');
    if (!w) { li.append(el('span', 'cichy', `${id} (brak węzła)`)); return li; }
    const wiersz = el('button', 'wezel-drzewa');
    wiersz.type = 'button';
    let rodzaj = ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj;
    if (w.rodzaj === 'atak') rodzaj += ` (${ETYKIETY_TYPOW_ATAKU[w.typ] ?? w.typ})`;
    if (w.rodzaj === 'oparcie') rodzaj += ` (${ETYKIETY_TYPOW_OPARCIA[w.typ] ?? w.typ})`;
    wiersz.append(el('span', 'rodzaj', rodzaj), el('span', 'tresc', tekst(w.tresc)));
    const dok = dokumentWezla(rozbior, w);
    if (dok !== pismo) wiersz.append(el('span', 'dokument', `[${dok}]`));
    const stan = wynik?.stany?.[id] ?? wynik?.stanyWezlow?.[id];
    if (stan) wiersz.append(el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan));
    if (w.rodzaj === 'atak') wiersz.append(el('span', 'dokument', `cel: ${tekst(wezly.get(w.cel)?.tresc ?? w.cel)}`));
    if (naWezel) wiersz.addEventListener('click', () => naWezel(id));
    li.append(wiersz);
    const potomne = (dzieci.get(id) ?? []).filter((d) => !odwiedzone.has(d));
    if (potomne.length) {
      const ul = el('ul');
      for (const d of potomne) ul.append(galaz(d, new Set([...odwiedzone, id])));
      li.append(ul);
    }
    return li;
  };

  const korzen = el('ul', 'drzewo');
  for (const w of rozbior.wezly) {
    if (w.rodzaj === 'zadanie' && dokumentWezla(rozbior, w) === pismo) korzen.append(galaz(w.id, new Set()));
  }
  if (!korzen.children.length) korzen.append(el('li', 'cichy', 'Pismo nie ma żądań, więc drzewo jest puste.'));
  return korzen;
}
