// Test „solver kontra sam model”: ten sam model szuka usterek w piśmie bez solvera, a tabela kładzie obie listy
// obok siebie. Kod niczego nie rozstrzyga: prawnik oznacza każdy wiersz, a wynik da się wyeksportować do Markdown.
import { el, przycisk, wybor, komunikat, pobierzPlik } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, Niedostepny, porownajZSamymModelem, dostawcaZUstawien, ETYKIETY_WAGI } from '../moduly.js';
import { wejscieModelu, pokazCel } from './pismo.js';

const ZRODLA = { solver: 'tylko solver', model: 'tylko model', oba: 'oba' };
const OCENY = [['', 'nie oceniono'], ['tak', 'potwierdzam'], ['nie', 'nie potwierdzam'], ['sporne', 'sporne']];
const ETYKIETA_OCENY = Object.fromEntries(OCENY);

let trwa = false;

const ile = (wiersze, zrodlo, ocena) => wiersze.filter((w) => w.zrodlo === zrodlo && (ocena === undefined || (w.potwierdzona ?? '') === ocena)).length;

/** Zestawienie z ocenami prawnika jako Markdown (ten sam układ kolumn co rozbior/sam-model.js). */
export function doMarkdown(p) {
  const komorka = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ').trim();
  const w = p.wiersze;
  const linie = [
    '# Solver kontra sam model',
    '',
    `Porównanie z dnia ${new Date(p.kiedy).toLocaleString('pl-PL')}. Model: ${p.model ?? 'nieznany'}${p.anonimizowane ? ' (tekst po anonimizacji)' : ''}.`,
    '',
    `Tylko solver: ${ile(w, 'solver')} (potwierdzone: ${ile(w, 'solver', 'tak')}). Tylko model: ${ile(w, 'model')} (potwierdzone: ${ile(w, 'model', 'tak')}). Oba: ${ile(w, 'oba')} (potwierdzone: ${ile(w, 'oba', 'tak')}).`,
    'Dopasowanie „oba” jest mechaniczne (wspólny cytat). Kolumnę „Potwierdzona” wypełnił prawnik; puste pole znaczy: nie oceniono.',
    '',
    '| Nr | Źródło | Waga | Opis | Cytat | Dopasowanie | Potwierdzona |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...w.map((x, k) => `| ${k + 1} | ${x.zrodlo} | ${komorka(x.waga)} | ${komorka(x.opis)} | ${komorka(x.cytat)} | ${komorka(x.dopasowanie)} | ${komorka(x.potwierdzona)} |`),
  ];
  return `${linie.join('\n')}\n`;
}

export function render(k) {
  const s = A.sprawa;
  k.replaceChildren();
  k.append(el('p', 'opis', 'To jest test, czy solver daje coś ponad sam model. Ten sam model dostaje ten sam tekst i listę rodzajów usterek, a potem obie listy stają obok siebie. Każdy wiersz oceniasz sam: czy usterka jest prawdziwa.'));

  const status = el('p', 'status');
  status.id = 'status-porownania';
  status.setAttribute('role', 'status');
  const d = dostawcaZUstawien(A.ustawienia);
  const b = przycisk(s.porownanie ? 'Zapytaj model ponownie' : 'Zapytaj sam model', () => uruchom(k, status));
  b.id = 'porownaj';

  if (!A.dostepne.samModel || !A.dostepne.klientModelu) {
    b.disabled = true;
    k.append(el('p', 'niedostepne', A.dostepne.klientModelu ? MODULY.samModel.niedostepny : MODULY.klientModelu.niedostepny));
  } else if (!s.wynik?.poprawny) {
    b.disabled = true;
    k.append(el('p', 'opis', 'Najpierw przelicz wynik solvera dla poprawnego rozbioru.'));
  } else if (!s.tekst.trim()) {
    b.disabled = true;
    k.append(el('p', 'opis', 'Porównanie wymaga tekstu pisma z kroku 1 (model czyta tekst, nie rozbiór). Przykłady schematyczne tekstu nie mają.'));
  } else if (d.wymagaKlucza && !A.ustawienia.klucz) {
    b.disabled = true;
    const p = el('p', 'opis', `Dostawca „${d.nazwa ?? d.host}” wymaga klucza. `);
    p.append(przycisk('Dodaj klucz w ustawieniach', () => A.idz('ustawienia'), 'przycisk-link'));
    k.append(p);
  } else {
    const cel = el('p');
    pokazCel(cel);
    k.append(cel);
  }
  k.append(b, status);

  if (s.porownanie) k.append(tabela(s.porownanie));
}

async function uruchom(k, status) {
  if (trwa) return;
  const s = A.sprawa;
  trwa = true;
  const b = document.getElementById('porownaj');
  if (b) b.disabled = true;
  komunikat(status, 'Model szuka usterek w piśmie…');
  try {
    const wejscie = await wejscieModelu();
    const wynik = await porownajZSamymModelem({
      ustawienia: A.ustawienia,
      tekst: wejscie.tekst,
      dokumenty: wejscie.dokumenty,
      nazwy: wejscie.nazwy,
      anonimizuj: wejscie.anonimizuj,
      usterkiSolvera: s.wynik.usterki,
      rozbior: s.rozbior,
    });
    const d = dostawcaZUstawien(A.ustawienia);
    s.porownanie = {
      kiedy: new Date().toISOString(),
      model: `${d.nazwa ?? d.host}${A.ustawienia.model ? `, ${A.ustawienia.model}` : ''}`,
      anonimizowane: wynik.anonimizowane,
      odciskWyniku: s.odciskWyniku,
      wiersze: wynik.wiersze.map((w) => ({ ...w, potwierdzona: '' })),
    };
    A.zmiana({ natychmiast: true });
    trwa = false;
    render(k);
    komunikat(document.getElementById('status-porownania'), `Model wskazał ${wynik.usterkiModelu.length}, solver ${s.wynik.usterki.length}.`);
  } catch (e) {
    komunikat(status, e instanceof Niedostepny || e.name === 'BladModelu' ? e.message : `Porównanie się nie udało: ${e.message}`, true);
  } finally {
    trwa = false;
    const p = document.getElementById('porownaj');
    if (p) p.disabled = false;
  }
}

function tabela(p) {
  const s = A.sprawa;
  const k = el('div', 'porownanie');
  const w = p.wiersze;
  const podsumowanie = el('p', 'podsumowanie-porownania');
  podsumowanie.id = 'podsumowanie-porownania';
  const odswiezPodsumowanie = () => {
    podsumowanie.textContent = `Tylko solver: ${ile(w, 'solver')} (potwierdzone ${ile(w, 'solver', 'tak')}). Tylko model: ${ile(w, 'model')} (potwierdzone ${ile(w, 'model', 'tak')}). Oba: ${ile(w, 'oba')} (potwierdzone ${ile(w, 'oba', 'tak')}).`;
  };
  odswiezPodsumowanie();
  k.append(el('h3', null, 'Zestawienie'), el('p', 'cichy maly', `Porównanie z ${new Date(p.kiedy).toLocaleString('pl-PL')}, model: ${p.model ?? 'nieznany'}${p.anonimizowane ? ', tekst po anonimizacji' : ''}.`));
  if (p.odciskWyniku !== s.odciskWyniku) k.append(el('p', 'ostrzezenie', 'Wynik solvera zmienił się od tego porównania. Zapytaj model ponownie, żeby zestawienie było aktualne.'));
  k.append(podsumowanie);
  if (!w.length) {
    k.append(el('p', 'czysto', 'Ani solver, ani model nie wskazały usterek.'));
    return k;
  }

  const obszar = el('div', 'tabela-obszar');
  const t = el('table', 'tabela-porownania');
  t.append(el('caption', 'sr', 'Usterki wskazane przez solver, przez sam model albo przez oba'));
  const glowa = el('tr');
  for (const n of ['Nr', 'Źródło', 'Waga', 'Opis', 'Cytat i dopasowanie', 'Ocena prawnika']) {
    const th = el('th', null, n);
    th.scope = 'col';
    glowa.append(th);
  }
  const thead = el('thead');
  thead.append(glowa);
  const tbody = el('tbody');
  w.forEach((x, i) => {
    const tr = el('tr', `wiersz-${x.zrodlo}`);
    const komorka = (etykieta, ...tresc) => {
      const td = el('td');
      td.dataset.etykieta = etykieta;
      td.append(...tresc);
      return td;
    };
    const cytat = el('div');
    if (x.cytat) cytat.append(el('blockquote', 'cytat tekst-prawniczy', x.cytat));
    if (x.dopasowanie) cytat.append(el('p', 'cichy maly', x.dopasowanie));
    if (!x.cytat && !x.dopasowanie) cytat.append(el('span', 'cichy', 'brak cytatu'));
    const ocena = wybor(OCENY, x.potwierdzona ?? '', (v) => {
      x.potwierdzona = v;
      A.zmiana();
      odswiezPodsumowanie();
    });
    ocena.id = `ocena-${i}`;
    ocena.setAttribute('aria-label', `Ocena wiersza ${i + 1}`);
    tr.append(
      komorka('Nr', String(i + 1)),
      komorka('Źródło', el('span', `zrodlo-wiersza zrodlo-${x.zrodlo}`, ZRODLA[x.zrodlo] ?? x.zrodlo)),
      komorka('Waga', ETYKIETY_WAGI[x.waga] ?? x.waga ?? ''),
      komorka('Opis', el('span', 'tekst-prawniczy', x.opis)),
      komorka('Cytat i dopasowanie', cytat),
      komorka('Ocena prawnika', ocena),
    );
    tbody.append(tr);
  });
  t.append(thead, tbody);
  obszar.append(t);
  k.append(obszar);

  const eksport = przycisk('Pobierz zestawienie (Markdown)', () => {
    pobierzPlik(`solver-kontra-model-${new Date().toISOString().slice(0, 10)}.md`, doMarkdown(A.sprawa.porownanie));
  }, 'przycisk drugorzedny');
  eksport.id = 'pobierz-porownanie';
  k.append(eksport);
  return k;
}

export { ETYKIETA_OCENY };
