// Fragmenty tekstu, z których powstały węzły: cytat z otoczeniem i widok całego pisma z podkreśleniami.
import { el, skroc } from './dom.js';
import { przywroc, dokumentWezla, ETYKIETY_RODZAJOW, ETYKIETY_STANU } from './moduly.js';

/** Identyfikator dokumentu węzła (pismo albo dokument powiązany). */
export function dokumentDla(rozbior, wezel) {
  return dokumentWezla(rozbior, wezel);
}

/** Tekst dokumentu, do którego odnoszą się fragmenty węzłów, albo ''. */
export function tekstDokumentu(sprawa, dokId) {
  const r = sprawa.rozbior;
  const o = sprawa.odniesienie;
  const czyPismo = !r || dokId === r.pismo?.id;
  if (o) return (czyPismo ? o.pismo : o.dokumenty?.[dokId]) ?? '';
  if (czyPismo) return sprawa.tekst ?? '';
  return (sprawa.powiazane ?? sprawa.dokumenty ?? []).find((d) => d.id === dokId)?.tekst ?? '';
}

export const mapaSprawy = (sprawa) => sprawa.odniesienie?.mapa ?? [];

/** Tekst dla człowieka: znaczniki anonimizacji zamienione z powrotem na prawdziwe wartości. */
export const dlaCzlowieka = (sprawa, tekst) => przywroc(tekst ?? '', mapaSprawy(sprawa));

const normuj = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** [od, do] fragmentu w tekście albo null. Gdy pozycje nie zgadzają się z cytatem, szuka cytatu. */
export function zakres(tekst, fragment) {
  if (!fragment || !tekst) return null;
  const { od, do: koniec, cytat } = fragment;
  const pozycjeDobre = Number.isInteger(od) && Number.isInteger(koniec) && od >= 0 && koniec > od && koniec <= tekst.length;
  if (pozycjeDobre && (!cytat || normuj(tekst.slice(od, koniec)) === normuj(cytat))) return [od, koniec];
  if (cytat) {
    let i = tekst.indexOf(cytat);
    if (i < 0) i = tekst.toLowerCase().indexOf(cytat.toLowerCase());
    if (i >= 0) return [i, i + cytat.length];
  }
  return pozycjeDobre ? [od, koniec] : null;
}

/** Cytat z otoczeniem: „…przed [fragment] po…”. Null, gdy węzeł nie wskazuje fragmentu. */
export function cytatZOtoczeniem(sprawa, wezel, otoczenie = 140) {
  const f = wezel.fragment;
  if (!f) return null;
  let tekst = tekstDokumentu(sprawa, dokumentDla(sprawa.rozbior, wezel));
  let zPisma = false;
  if (!tekst && sprawa.rozbior?.pismo?.id) {
    // węzeł dokumentu, którego tekstu nie ma (np. wyrok znany tylko z apelacji), cytuje pismo
    tekst = tekstDokumentu(sprawa, sprawa.rozbior.pismo.id);
    zPisma = true;
  }
  const z = zakres(tekst, zPisma ? { cytat: f.cytat } : f);
  const blok = el('blockquote', 'cytat tekst-prawniczy');
  if (!z) {
    if (!f.cytat) return null;
    blok.append(el('mark', 'cytat-znak', dlaCzlowieka(sprawa, f.cytat)));
    blok.append(el('span', 'cytat-uwaga', ' (nie odnaleziono tego miejsca w tekście)'));
    return blok;
  }
  const [od, koniec] = z;
  let poczatek = Math.max(0, od - otoczenie);
  let kres = Math.min(tekst.length, koniec + otoczenie);
  // zaokrąglenie do granicy słowa
  if (poczatek > 0) { const s = tekst.indexOf(' ', poczatek); if (s >= 0 && s < od) poczatek = s + 1; }
  if (kres < tekst.length) { const s = tekst.lastIndexOf(' ', kres); if (s > koniec) kres = s; }
  blok.append(
    el('span', 'cytat-otoczenie', `${poczatek > 0 ? '…' : ''}${dlaCzlowieka(sprawa, tekst.slice(poczatek, od))}`),
    el('mark', 'cytat-znak', dlaCzlowieka(sprawa, tekst.slice(od, koniec))),
    el('span', 'cytat-otoczenie', `${dlaCzlowieka(sprawa, tekst.slice(koniec, kres))}${kres < tekst.length ? '…' : ''}`),
  );
  return blok;
}

/** Stan węzła z wyniku silnika: stan żądania albo stan węzła. */
export function stanWezla(wynik, id) {
  if (!wynik?.poprawny) return null;
  return wynik.stany?.[id] ?? wynik.stanyWezlow?.[id] ?? null;
}

const LEGENDA = [
  ['stoi', 'stoi albo zamknięte'],
  ['otwarty', 'otwarte, wymaga uzupełnienia'],
  ['upada', 'upada albo podważone'],
  ['ocena', 'zależy od oceny albo niezweryfikowane'],
  ['brak', 'bez stanu'],
];

const klasaStanu = (stan) => ({
  stoi: 'stoi', zamkniete: 'stoi',
  otwarty: 'otwarty', otwarte: 'otwarty',
  upada: 'upada', podwazony: 'upada',
  zalezy_od_oceny: 'ocena', niezweryfikowane: 'ocena',
}[stan] ?? 'brak');

/**
 * Cały tekst dokumentu z podkreślonymi fragmentami węzłów.
 * `naWezly(ids)` wywoływane po dotknięciu podkreślenia; `wyroznij` to id węzła do pokazania.
 */
export function widokPisma(sprawa, wynik, { dokument, naWezly, wyroznij } = {}) {
  const r = sprawa.rozbior;
  const kontener = el('div', 'widok-pisma');
  const dokId = dokument ?? r?.pismo?.id;
  const tekst = tekstDokumentu(sprawa, dokId);
  if (!tekst) {
    kontener.append(el('p', 'opis', r
      ? 'Brak tekstu tego dokumentu. Podkreślenia pojawią się, gdy rozbiór powstanie z wklejonego tekstu (np. przez model).'
      : 'Brak rozbioru.'));
    return kontener;
  }

  const zakresy = [];
  const czyPismo = dokId === r?.pismo?.id;
  for (const w of r?.wezly ?? []) {
    const dok = dokumentDla(r, w);
    if (dok === dokId) {
      const z = zakres(tekst, w.fragment);
      if (z) zakresy.push({ od: z[0], do: z[1], id: w.id });
    } else if (czyPismo && w.fragment?.cytat && !tekstDokumentu(sprawa, dok)) {
      // węzeł dokumentu bez tekstu cytuje pismo
      const z = zakres(tekst, { cytat: w.fragment.cytat });
      if (z) zakresy.push({ od: z[0], do: z[1], id: w.id });
    }
  }

  const legenda = el('ul', 'legenda');
  legenda.setAttribute('aria-label', 'Legenda podkreśleń');
  for (const [k, opis] of LEGENDA) {
    const li = el('li');
    li.append(el('span', `probka pk-${k}`, 'abc'), ` ${opis}`);
    legenda.append(li);
  }
  if (zakresy.length) kontener.append(legenda);
  else kontener.append(el('p', 'opis', 'Węzły tego dokumentu nie wskazują fragmentów tekstu.'));

  const granice = new Set([0, tekst.length]);
  for (const z of zakresy) { granice.add(z.od); granice.add(z.do); }
  const punkty = [...granice].sort((a, b) => a - b);
  const wezly = new Map((r?.wezly ?? []).map((w) => [w.id, w]));

  const tresc = el('div', 'pismo-tekst tekst-prawniczy');
  for (let i = 0; i < punkty.length - 1; i += 1) {
    const a = punkty[i];
    const b = punkty[i + 1];
    const kawalek = dlaCzlowieka(sprawa, tekst.slice(a, b));
    const pokryte = zakresy.filter((z) => z.od <= a && z.do >= b);
    if (!pokryte.length) { tresc.append(document.createTextNode(kawalek)); continue; }
    // kolor według najkrótszego (najbardziej szczegółowego) węzła
    pokryte.sort((x, y) => (x.do - x.od) - (y.do - y.od));
    const glowny = pokryte[0].id;
    const m = el('mark', `pk pk-${klasaStanu(stanWezla(wynik, glowny))}`, kawalek);
    const ids = pokryte.map((z) => z.id);
    m.dataset.wezly = ids.join(' ');
    m.tabIndex = 0;
    m.setAttribute('role', 'button');
    const w = wezly.get(glowny);
    const stan = stanWezla(wynik, glowny);
    m.setAttribute('aria-label', `${ETYKIETY_RODZAJOW[w.rodzaj] ?? w.rodzaj}: ${skroc(dlaCzlowieka(sprawa, w.tresc), 80)}${stan ? `, ${ETYKIETY_STANU[stan] ?? stan}` : ''}`);
    if (wyroznij && ids.includes(wyroznij)) m.classList.add('pk-wybrany');
    const akcja = () => naWezly?.(ids);
    m.addEventListener('click', akcja);
    m.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); akcja(); } });
    tresc.append(m);
  }
  kontener.append(tresc);
  return kontener;
}
