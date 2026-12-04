// Krok „Raport”: wynik do pliku Markdown i do wydruku.
import { $, el, przycisk, pobierzPlik } from '../dom.js';
import { A } from '../kontekst.js';
import {
  ETYKIETY_WAGI, ETYKIETY_STANU, ETYKIETY_STATUSU_REGULY, ETYKIETY_RODZAJOW, ETYKIETY_SKUTKOW, nazwaTypu, dokumentWezla, zatwierdzonePodstawy,
} from '../moduly.js';
import { listaZrodel, zrodloTekstem } from '../zrodla.js';
import { opisWyliczen } from './formalne.js';
import { dlaCzlowieka } from '../fragmenty.js';
import { nieaktualny } from './wynik.js';

export const ZASTRZEZENIE = 'Raport jest pomocą dla prawnika, a nie poradą prawną. „Zamknięte” znaczy: w przyjętym rozbiorze żądanie wynika z powołanych reguł i faktów. Nie znaczy, że pismo jest zasadne ani że sąd je uwzględni. Rozbiór pisma mógł przygotować model językowy; wiążące są tylko węzły sprawdzone przez prawnika.';

/** Treść raportu jako lista sekcji: { tytul, elementy: [{ typ: 'p' | 'li', tekst }] }. */
export function zbierzRaport(s) {
  const t = (x) => dlaCzlowieka(s, x ?? '');
  const r = s.rozbior;
  const w = s.wynik;
  const sekcje = [];
  const sekcja = (tytul) => { const x = { tytul, elementy: [] }; sekcje.push(x); return x; };
  const p = (x, tekst) => x.elementy.push({ typ: 'p', tekst });
  const li = (x, tekst, pod) => x.elementy.push({ typ: 'li', tekst, ...(pod ? { pod } : {}) });

  const naglowek = sekcja(null);
  p(naglowek, `Pismo: ${r?.pismo?.tytul ? t(r.pismo.tytul) : nazwaTypu(s.typ) || 'bez tytułu'}`);
  if (s.typ) p(naglowek, `Typ pisma: ${nazwaTypu(s.typ)}`);
  p(naglowek, `Raport z dnia: ${new Date().toLocaleString('pl-PL')}`);

  const zastrz = sekcja('Zastrzeżenie');
  p(zastrz, ZASTRZEZENIE);

  if (!r) {
    p(sekcja('Rozbiór'), 'Sprawa nie ma rozbioru, więc solver niczego nie sprawdzał.');
  } else {
    const ile = r.wezly.length;
    const zatw = r.wezly.filter((x) => s.zatwierdzone[x.id]).length;
    const rozb = sekcja('Rozbiór');
    const zrodlo = { model: s.odniesienie?.anonimizowane === false ? 'model językowy (tekst bez anonimizacji)' : 'model językowy (tekst po anonimizacji)', wklejony: 'rozbiór wklejony ręcznie', przyklad: 'przykład' }[s.zrodloRozbioru] ?? 'nieznane';
    p(rozb, `Źródło rozbioru: ${zrodlo}.`);
    p(rozb, `Węzłów: ${ile}, zatwierdzonych przez prawnika: ${zatw}.`);
    if (zatw < ile) p(rozb, `Niezatwierdzone węzły (${ile - zatw}) zostały uwzględnione w wyniku bez sprawdzenia.`);

    const wyn = sekcja('Wynik solvera');
    if (!w) p(wyn, 'Wynik nie był liczony.');
    else {
      if (nieaktualny()) p(wyn, 'Uwaga: rozbiór zmienił się po ostatnim przeliczeniu; wynik może być nieaktualny.');
      if (w.kiedy) p(wyn, `Przeliczono: ${new Date(w.kiedy).toLocaleString('pl-PL')}.${w.poprawny ? ` Sprawdzone poziomy: ${(w.poziomy ?? [1]).join(', ')}.` : ''}`);
      if (!w.poprawny) {
        p(wyn, 'Rozbiór zawiera błędy, solver nie został uruchomiony:');
        for (const b of w.bledy) li(wyn, `${b.wezel ? `${b.wezel}: ` : ''}${b.opis}`);
      } else {
        const wezly = new Map(r.wezly.map((x) => [x.id, x]));
        const zad = sekcja('Żądania');
        for (const [id, stan] of Object.entries(w.stany ?? {})) li(zad, `${ETYKIETY_STANU[stan] ?? stan}: ${t(wezly.get(id)?.tresc ?? id)}`);
        if (!Object.keys(w.stany ?? {}).length) p(zad, 'Pismo nie ma żądań.');

        const ust = sekcja(`Usterki (${w.usterki.length})`);
        if (!w.usterki.length) p(ust, 'Nie znaleziono usterek.');
        const wagi = [...new Set(['usterka', 'ostrzezenie', 'uwaga', ...w.usterki.map((u) => u.waga)])];
        for (const waga of wagi) {
          for (const u of w.usterki.filter((x) => x.waga === waga)) {
            const zr = listaZrodel(u.zrodlo).map((z) => zrodloTekstem(z)).join('; ');
            const niezatw = u.oparte_na_niezweryfikowanej ? ' [oparte na niezatwierdzonej regule]' : '';
            li(ust, `[${ETYKIETY_WAGI[waga] ?? waga}, poziom ${u.poziom ?? 1}]${niezatw} ${t(u.opis)} (${u.kod}${zr ? `; źródło: ${zr}` : ''})`,
              u.poprawka ? `Propozycja poprawki: ${t(String(u.poprawka))}` : null);
          }
        }

        const zal = sekcja('Założenia (oceny sądu)');
        if (!w.zalozenia.length) p(zal, 'Wynik nie zależy od żadnej oceny sądu.');
        for (const z of w.zalozenia) li(zal, `${t(z.opis)}${z.rozstrzyga ? ' [rozstrzygające]' : ''}`);

        if (w.scenariusze?.length) {
          const sc = sekcja('Scenariusze');
          for (const x of w.scenariusze) {
            const zr = listaZrodel(x.zrodlo).map((z) => zrodloTekstem(z)).join('; ');
            li(sc, `${x.nazwa ?? 'Scenariusz'} [${ETYKIETY_SKUTKOW[x.skutek] ?? x.skutek ?? 'skutek nieokreślony'}; ${x.uprzedzony ? 'pismo uprzedza' : 'pismo nie uprzedza'}${x.oparte_na_niezweryfikowanej ? '; oparte na niezatwierdzonej regule' : ''}]: ${t(x.opis ?? '')}${zr ? ` Źródło: ${zr}.` : ''}`);
          }
        }
      }
    }

    const reg = sekcja('Reguły niezweryfikowane z przepisem');
    const niezw = r.wezly.filter((x) => x.rodzaj === 'regula' && dokumentWezla(r, x) === r.pismo.id && x.status !== 'zweryfikowana');
    if (!niezw.length) p(reg, 'Wszystkie reguły pisma mają status „zweryfikowana”.');
    for (const x of niezw) {
      const zr = x.zrodlo ? ` (${[x.zrodlo.jednostka, x.zrodlo.akt].filter(Boolean).join(' ')})` : '';
      li(reg, `${t(x.tresc)}${zr}: ${ETYKIETY_STATUSU_REGULY[x.status ?? 'z_pisma']}`);
    }

    // biblioteka: z których podstaw korzysta rozbiór i które prawnik zatwierdził na tym urządzeniu
    const uzyte = [...new Set(r.wezly.filter((x) => x.rodzaj === 'regula' && x.wzorzec).map((x) => x.wzorzec))];
    const lokalne = zatwierdzonePodstawy();
    if (uzyte.length || Object.keys(lokalne).length) {
      const bib = sekcja('Biblioteka podstaw prawnych');
      for (const id of uzyte) {
        const pod = A.biblioteka?.podstawy?.[id];
        const stan = !pod ? 'nie ma jej w bibliotece'
          : lokalne[id] ? `zatwierdzona przez prawnika na tym urządzeniu ${new Date(lokalne[id].kiedy).toLocaleString('pl-PL')}`
            : pod.status === 'zweryfikowana' ? 'zatwierdzona w bibliotece' : 'NIEZATWIERDZONA: wyniki poziomu 2 i 3 oparte na niej są niezweryfikowane';
        li(bib, `${pod?.nazwa ?? id}: ${stan}`);
      }
      const inne = Object.keys(lokalne).filter((id) => !uzyte.includes(id));
      for (const id of inne) li(bib, `${A.biblioteka?.podstawy?.[id]?.nazwa ?? id}: zatwierdzona przez prawnika na tym urządzeniu ${new Date(lokalne[id].kiedy).toLocaleString('pl-PL')} (to pismo z niej nie korzysta)`);
      if (!uzyte.length) p(bib, 'Żadna reguła pisma nie wskazuje podstawy z biblioteki, więc poziomy 2 i 3 nie miały czego porównać.');
    }

    const niezatw = r.wezly.filter((x) => !s.zatwierdzone[x.id]);
    if (niezatw.length && niezatw.length <= 40) {
      const nz = sekcja('Węzły niezatwierdzone');
      for (const x of niezatw) li(nz, `${ETYKIETY_RODZAJOW[x.rodzaj] ?? x.rodzaj}: ${t(x.tresc)}`);
    }
  }

  const pw = s.przepisy.wynik;
  if (pw) {
    const x = sekcja('Kontrola powołań przepisów');
    p(x, `Sprawdzono ${new Date(pw.kiedy).toLocaleString('pl-PL')}, stan na dzień ${pw.naDzien ?? 'dzisiejszy'}${pw.naDzienZdarzenia ? `, data zdarzenia ${pw.naDzienZdarzenia}` : ''}. Powołań: ${pw.powolania.length}.`);
    if (!pw.usterki.length && pw.powolania.length) p(x, 'Wszystkie powołane artykuły istnieją i obowiązują.');
    for (const u of pw.usterki) li(x, `[${ETYKIETY_WAGI[u.waga] ?? u.waga}] ${u.opis}`);
  }
  const fw = s.formalne.wynik;
  if (fw) {
    const x = sekcja('Kontrola formalna');
    if (!fw.usterki.length) p(x, 'Nie znaleziono usterek formalnych.');
    for (const u of fw.usterki) {
      const zr = listaZrodel(u.zrodlo).map((z) => zrodloTekstem(z)).join('; ');
      li(x, `[${ETYKIETY_WAGI[u.waga] ?? u.waga}] ${u.opis}${zr ? ` (${zr})` : ''}`);
    }
    for (const [etykieta, wartosc] of opisWyliczen(fw.wyliczenia)) li(x, `${etykieta}: ${wartosc}`);
  }
  const por = s.porownanie;
  if (por?.wiersze) {
    const x = sekcja('Solver kontra sam model');
    const ile = (z, o) => por.wiersze.filter((v) => v.zrodlo === z && (o === undefined || v.potwierdzona === o)).length;
    p(x, `Porównanie z ${new Date(por.kiedy).toLocaleString('pl-PL')}. Tylko solver: ${ile('solver')} (potwierdzone przez prawnika: ${ile('solver', 'tak')}). Tylko model: ${ile('model')} (potwierdzone: ${ile('model', 'tak')}). Oba: ${ile('oba')} (potwierdzone: ${ile('oba', 'tak')}).`);
  }
  return sekcje;
}

export function doMarkdown(sekcje) {
  const linie = ['# Raport Solverito', ''];
  for (const s of sekcje) {
    if (s.tytul) linie.push(`## ${s.tytul}`, '');
    let poprzedni = null;
    for (const e of s.elementy) {
      if (e.typ === 'p' && poprzedni === 'li') linie.push('');
      linie.push(e.typ === 'li' ? `- ${e.tekst.replace(/\n/g, ' ')}` : e.tekst);
      if (e.pod) linie.push(`  ${e.pod.replace(/\n/g, ' ')}`);
      if (e.typ === 'p') linie.push('');
      poprzedni = e.typ;
    }
    if (poprzedni === 'li') linie.push('');
  }
  return `${linie.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

function doDom(sekcje) {
  const k = el('article', 'raport-dokument');
  k.id = 'raport-dokument';
  k.append(el('h2', null, 'Raport Solverito'));
  for (const s of sekcje) {
    if (s.tytul) k.append(el('h3', null, s.tytul));
    let ul = null;
    for (const e of s.elementy) {
      if (e.typ === 'li') {
        if (!ul) { ul = el('ul'); k.append(ul); }
        const pozycja = el('li', null, e.tekst);
        if (e.pod) pozycja.append(el('span', 'poprawka', e.pod));
        ul.append(pozycja);
      } else {
        ul = null;
        k.append(el('p', s.tytul === 'Zastrzeżenie' ? 'zastrzezenie' : null, e.tekst));
      }
    }
  }
  return k;
}

export function render() {
  const k = $('raport-tresc');
  k.replaceChildren();
  const s = A.sprawa;
  if (s.rozbior && (!s.wynik || nieaktualny())) {
    const p = el('p', 'informacja', s.wynik ? 'Rozbiór zmienił się po ostatnim przeliczeniu. ' : 'Wynik nie był jeszcze liczony. ');
    p.append(przycisk('Przelicz teraz', async () => { await A.przelicz(); render(); }, 'przycisk-link'));
    k.append(p);
  }
  const sekcje = zbierzRaport(s);
  const rzad = el('div', 'grupa-przyciskow');
  const pobierz = przycisk('Pobierz raport (Markdown)', () => {
    const data = new Date().toISOString().slice(0, 10);
    pobierzPlik(`raport-solverito-${data}.md`, doMarkdown(zbierzRaport(A.sprawa)));
  });
  pobierz.id = 'pobierz-raport';
  const drukuj = przycisk('Drukuj', () => window.print(), 'przycisk drugorzedny');
  drukuj.id = 'drukuj-raport';
  rzad.append(pobierz, drukuj);
  k.append(rzad, doDom(sekcje));
}

