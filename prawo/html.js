// Odczyt artykułu z tekstu HTML publikowanego przez API ELI Sejmu.
//
// Port z Pythona: appliedai-pl/polish-law-checker, scripts/eli.py (commit b420e6e), licencja MIT,
// Copyright (c) 2026 Applied AI sp. z o.o. Pełna treść licencji: third_party/polish-law-checker/LICENSE.
//
// Własny, mały parser HTML zamiast DOMParser, żeby ten sam kod działał w przeglądarce i w testach Node.

import { etykietaArtykulu } from './adresy.js';

const PUSTE = new Set(['br', 'img', 'hr', 'meta', 'link', 'input', 'col', 'area', 'base', 'wbr', 'source']);
const BLOKOWE = new Set(['div', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'tr', 'table', 'br', 'section', 'article', 'body']);
const SUROWE = new Set(['script', 'style']);
const ENCJE = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', sect: '§', ndash: '–', mdash: '—',
  hellip: '…', bdquo: '„', rdquo: '”', ldquo: '“', laquo: '«', raquo: '»', oacute: 'ó', Oacute: 'Ó', deg: '°',
};

function odkoduj(s) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (calosc, kod) => {
    if (kod[0] === '#') {
      const n = kod[1].toLowerCase() === 'x' ? parseInt(kod.slice(2), 16) : parseInt(kod.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : calosc;
    }
    return ENCJE[kod] ?? calosc;
  });
}

class Wezel {
  constructor(tag, atrybuty, rodzic) {
    this.tag = tag;
    this.atrybuty = atrybuty;
    this.dzieci = [];
    this.rodzic = rodzic;
  }

  klasy() {
    return new Set((this.atrybuty.class ?? '').split(/\s+/).filter(Boolean));
  }
}

const ATRYBUT = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

export function drzewoHtml(html) {
  const korzen = new Wezel('#root', {}, null);
  let biezacy = korzen;
  let i = 0;
  const tekst = (s) => { if (s) biezacy.dzieci.push(odkoduj(s)); };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) { tekst(html.slice(i)); break; }
    tekst(html.slice(i, lt));

    if (html.startsWith('<!--', lt)) {
      const koniec = html.indexOf('-->', lt + 4);
      i = koniec < 0 ? html.length : koniec + 3;
      continue;
    }
    if (html[lt + 1] === '!' || html[lt + 1] === '?') {
      const koniec = html.indexOf('>', lt);
      i = koniec < 0 ? html.length : koniec + 1;
      continue;
    }

    const gt = html.indexOf('>', lt);
    if (gt < 0) { tekst(html.slice(lt)); break; }
    const wnetrze = html.slice(lt + 1, gt);

    if (wnetrze[0] === '/') {
      const tag = wnetrze.slice(1).trim().toLowerCase();
      let n = biezacy;
      while (n && n.tag !== tag) n = n.rodzic;
      if (n && n.rodzic) biezacy = n.rodzic;
      i = gt + 1;
      continue;
    }

    const m = /^([a-zA-Z][^\s/>]*)/.exec(wnetrze);
    if (!m) { tekst('<'); i = lt + 1; continue; }
    const tag = m[1].toLowerCase();
    const samozamykajacy = wnetrze.endsWith('/');
    const atrybuty = {};
    for (const a of wnetrze.slice(m[0].length).matchAll(ATRYBUT)) {
      atrybuty[a[1].toLowerCase()] = odkoduj(a[2] ?? a[3] ?? a[4] ?? '');
    }
    const wezel = new Wezel(tag, atrybuty, biezacy);
    biezacy.dzieci.push(wezel);
    i = gt + 1;

    if (SUROWE.has(tag) && !samozamykajacy) {
      const koniec = html.toLowerCase().indexOf(`</${tag}`, i);
      const stop = koniec < 0 ? html.length : koniec;
      wezel.dzieci.push(html.slice(i, stop));
      const zamkniecie = html.indexOf('>', stop);
      i = zamkniecie < 0 ? html.length : zamkniecie + 1;
      continue;
    }
    if (!PUSTE.has(tag) && !samozamykajacy) biezacy = wezel;
  }
  return korzen;
}

export function* przejdz(wezel) {
  yield wezel;
  for (const d of wezel.dzieci) if (d instanceof Wezel) yield* przejdz(d);
}

export function tekstWezla(wezel) {
  return wezel.dzieci.map((d) => (typeof d === 'string' ? d : tekstWezla(d))).join('');
}

const SAM_TYTUL = /^(Art\.\s*\d+[a-z]*(\[\d+\])?\.|§\s*\d+[a-z]*(\[\d+\])?\.|\d+[a-z]*(\[\d+\])?[.)]|[a-z]{1,3}(\[\d+\])?\)|[–-])$/;

/** '1.' w osobnej linii, a po nim treść -> '1. treść'. */
export function scalTytuly(linie) {
  const out = [];
  for (const ln of linie) {
    if (out.length && SAM_TYTUL.test(out.at(-1)) && !SAM_TYTUL.test(ln)) out[out.length - 1] = `${out.at(-1)} ${ln}`;
    else out.push(ln);
  }
  return out;
}

/**
 * Tekst węzła jako linie. Indeksy górne stają się [n] (jak w 449[1]); odnośniki przypisów
 * są wyjmowane z tekstu, a ich treść trafia do `przypisy` jako [znak, treść].
 */
export function renderuj(wezel, przypisy) {
  const out = [''];
  const dopisz = (s) => { out[out.length - 1] += s; };

  const odwiedz = (n) => {
    if (typeof n === 'string') { dopisz(n); return; }
    if (['script', 'style', 'head', 'title'].includes(n.tag)) return;
    const klasy = n.klasy();
    if (n.tag === 'a' && klasy.has('gloss-link')) {
      let znak = '';
      let tresc = '';
      for (const d of przejdz(n)) {
        if (d.tag === 'sup') znak = tekstWezla(d).trim();
        if (d.klasy().has('tooltip-text')) tresc = tekstWezla(d);
      }
      przypisy.push([znak, tresc.replace(/\s+/g, ' ').trim()]);
      return;
    }
    if (n.tag === 'sup') {
      const t = tekstWezla(n).trim();
      dopisz(/^\d+[a-z]?$/.test(t) ? `[${t}]` : t);
      return;
    }
    const blok = BLOKOWE.has(n.tag);
    if (blok) out.push('');
    for (const d of n.dzieci) odwiedz(d);
    if (blok) out.push('');
  };

  odwiedz(wezel);
  return scalTytuly(out.map((ln) => ln.replace(/\s+/g, ' ').trim()).filter(Boolean));
}

function artykulyWDrzewie(korzen) {
  const out = [];
  for (const n of przejdz(korzen)) if (n.tag === 'div' && n.klasy().has('unit_arti')) out.push(n);
  return out;
}

const zObwieszczenia = (id) => id.startsWith('pass_') || id.startsWith('pint_');

/**
 * { linie, przypisy, jednostka } dla artykułu albo null. Artykuły cytowane w obwieszczeniu
 * (identyfikatory pod pass_/pint_) są brane tylko wtedy, gdy sam akt takiego artykułu nie ma.
 */
export function artykulZHtml(html, baza, indeks) {
  const szukany = `arti_${baza}${indeks ? `_${indeks}` : ''}`;
  const znalezione = artykulyWDrzewie(drzewoHtml(html))
    .filter((n) => (n.atrybuty.id ?? '').split('-').at(-1).toLowerCase() === szukany);
  if (!znalezione.length) return null;
  const wlasne = znalezione.filter((n) => !zObwieszczenia(n.atrybuty.id ?? ''));
  const wezel = (wlasne.length ? wlasne : znalezione)[0];
  const przypisy = [];
  return { linie: renderuj(wezel, przypisy), przypisy, jednostka: wezel.atrybuty.id ?? '' };
}

/** Treść obwieszczenia poprzedzającego załącznik z tekstem jednolitym. */
export function obwieszczenieZHtml(html) {
  const korzen = drzewoHtml(html);
  for (const n of przejdz(korzen)) {
    if (n.tag === 'section' && n.atrybuty.id === 'part_1') return renderuj(n, []);
  }
  let body = korzen;
  for (const n of przejdz(korzen)) if (n.tag === 'body') { body = n; break; }
  const linie = renderuj(body, []);
  const ciecie = linie.findIndex((ln) => ln.startsWith('Załącznik do obwieszczenia'));
  return ciecie >= 0 ? linie.slice(0, ciecie) : [];
}

/** Numery artykułów aktu: [[baza, indeks|null], ...]. */
export function naglowkiZHtml(html) {
  const out = [];
  for (const n of artykulyWDrzewie(drzewoHtml(html))) {
    const id = n.atrybuty.id ?? '';
    if (zObwieszczenia(id)) continue;
    const m = /^arti_(\d+[a-z]*)(?:_(\d+))?$/i.exec(id.split('-').at(-1));
    if (m) out.push([m[1].toLowerCase(), m[2] ?? null]);
  }
  return out;
}

/**
 * Artykuły o tym samym numerze oraz artykuły z indeksem, który mógł zginąć
 * („4491” wpisane zamiast 449^1, gdy dokument Worda stracił formatowanie).
 */
export function pobliskie(naglowki, baza, indeks) {
  const numer = /^\d+/.exec(baza)[0];
  const teSame = naglowki.filter(([b]) => /^\d+/.exec(b)[0] === numer).map(([b, s]) => etykietaArtykulu(b, s));
  const zgubione = [];
  if (!indeks && /^\d+$/.test(baza)) {
    for (const k of [1, 2]) {
      if (baza.length > k && naglowki.some(([b, s]) => b === baza.slice(0, -k) && s === baza.slice(-k))) {
        zgubione.push(etykietaArtykulu(baza.slice(0, -k), baza.slice(-k)));
      }
    }
  }
  return [teSame, zgubione];
}
