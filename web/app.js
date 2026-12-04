// Strona Solverito: wszystko dzieje się w przeglądarce, bez serwera.
import clingo from '../vendor/clingo-wasm/index.web.js';
import { sprawdz, atomyZModelu } from '../silnik/sprawdz.js';
import { dokumentWezla } from '../silnik/walidacja.js';
import { utworzKlienta } from '../prawo/eli.js';
import { Problem } from '../prawo/adresy.js';
import { utworzSprawdzanieStanu } from '../prawo/stan-tekstu.js';
import { utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';
import { AKTY } from '../prawo/akty.js';

const $ = (id) => document.getElementById(id);
const el = (tag, klasa, tekst) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined) e.textContent = tekst;
  return e;
};

const ETYKIETY_WAG = { usterka: 'USTERKA', ostrzezenie: 'OSTRZEŻENIE', uwaga: 'UWAGA' };
const ETYKIETY_STANU = {
  zamkniete: 'zamknięte', otwarte: 'otwarte', zalezy_od_oceny: 'zależy od oceny', niezweryfikowane: 'niezweryfikowane',
  otwarty: 'otwarty', podwazony: 'podważony', stoi: 'stoi', upada: 'upada',
};

let reguly;

function status(tekst, blad = false) {
  $('status').textContent = tekst;
  $('status').classList.toggle('blad', blad);
}

async function wczytajPrzyklad() {
  const odp = await fetch(`przyklady/${$('przyklad').value}.json`);
  $('rozbior').value = await odp.text();
}

async function uruchom() {
  let rozbior;
  try {
    rozbior = JSON.parse($('rozbior').value);
  } catch (e) {
    status(`Rozbiór nie jest poprawnym JSON-em: ${e.message}`, true);
    return;
  }
  $('sprawdz').disabled = true;
  status('Sprawdzam…');
  try {
    reguly ??= await (await fetch('silnik/poziom1.lp')).text();
    const start = performance.now();
    const wynik = await sprawdz(rozbior, { reguly, uruchom: async (program) => atomyZModelu(await clingo.run(program, 0)) });
    pokaz(rozbior, wynik);
    status(wynik.poprawny ? `Sprawdzono w ${Math.round(performance.now() - start)} ms.` : 'Rozbiór zawiera błędy, solver nie został uruchomiony.', !wynik.poprawny);
  } catch (e) {
    status(`Błąd: ${e.message}`, true);
  } finally {
    $('sprawdz').disabled = false;
  }
}

// ---------------------------------------------------------------- widoki wyniku

function znaczekStanu(stan) {
  return el('span', `stan stan-${stan}`, ETYKIETY_STANU[stan] ?? stan);
}

function pokaz(rozbior, wynik) {
  const usterki = $('widok-usterki');
  const drzewo = $('widok-drzewo');
  const zalozenia = $('widok-zalozenia');
  for (const w of [usterki, drzewo, zalozenia]) w.replaceChildren();

  if (!wynik.poprawny) {
    const lista = el('ul', 'lista');
    for (const b of wynik.bledy) {
      const li = el('li', 'usterka');
      li.append(el('span', 'waga', 'BŁĄD ROZBIORU'), `${b.wezel ? `${b.wezel}: ` : ''}${b.opis}`);
      lista.append(li);
    }
    usterki.append(lista);
    return;
  }

  const tresc = new Map(rozbior.wezly.map((w) => [w.id, w.tresc]));
  const zadania = el('ul', 'zadania');
  for (const [id, stan] of Object.entries(wynik.stany)) {
    const li = el('li');
    li.append(znaczekStanu(stan), el('span', null, tresc.get(id)));
    zadania.append(li);
  }
  usterki.append(zadania);

  const lista = el('ul', 'lista');
  if (!wynik.usterki.length) lista.append(el('li', 'czysto', 'Nie znaleziono usterek na poziomie 1.'));
  for (const u of wynik.usterki) {
    const li = el('li', u.waga);
    li.append(el('span', 'waga', ETYKIETY_WAG[u.waga]), u.opis);
    lista.append(li);
  }
  usterki.append(lista);

  drzewo.append(zbudujDrzewo(rozbior, wynik));

  if (!wynik.zalozenia.length) zalozenia.append(el('p', 'opis', 'Wynik nie zależy od żadnej oceny.'));
  else {
    const lz = el('ul', 'lista');
    for (const z of wynik.zalozenia) lz.append(el('li', z.rozstrzyga ? 'ostrzezenie' : 'uwaga', z.opis));
    zalozenia.append(lz);
  }
}

function zbudujDrzewo(rozbior, wynik) {
  const pismo = rozbior.pismo.id;
  const wezly = new Map(rozbior.wezly.map((w) => [w.id, w]));
  const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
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
    const wiersz = el('div', 'wezel');
    wiersz.append(el('span', 'rodzaj', w.rodzaj === 'atak' ? `atak (${w.typ})` : w.rodzaj === 'oparcie' ? `oparcie (${w.typ})` : w.rodzaj));
    wiersz.append(el('span', null, w.tresc));
    const dok = dokumentWezla(rozbior, w);
    if (dok !== pismo) wiersz.append(el('span', 'dokument', `[${dok}]`));
    const stan = wynik.stany[id] ?? wynik.stanyWezlow[id];
    if (stan) wiersz.append(znaczekStanu(stan));
    if (w.rodzaj === 'atak') wiersz.append(el('span', 'dokument', `→ ${wezly.get(w.cel)?.tresc ?? w.cel}`));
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
  return korzen;
}

// ---------------------------------------------------------------- przepisy

const klient = utworzKlienta({
  pdfjs: async () => {
    const modul = await import('../vendor/pdfjs/pdf.min.mjs');
    modul.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
    return { modul, opcje: {} };
  },
});

const { sprawdzStan } = utworzSprawdzanieStanu(klient);
const kontrolujPowolania = utworzKontrolePowolan({ klient, sprawdzStan });

async function sprawdzPowolania() {
  const usterki = $('usterki-powolan');
  const lista = $('cytowania');
  const stan = $('status-powolan');
  usterki.replaceChildren();
  lista.replaceChildren();
  stan.classList.remove('blad');
  stan.textContent = 'Sprawdzam w API Sejmu…';
  $('sprawdz-powolania').disabled = true;
  try {
    const wynik = await kontrolujPowolania($('tekst-pisma').value, { naDzien: $('na-dzien').value || undefined });
    if (!wynik.powolania.length) {
      stan.textContent = 'Nie znaleziono powołań artykułów. Nietypowe formy mogą zostać pominięte, więc sprawdź tekst także wzrokiem.';
      return;
    }
    stan.textContent = `Powołań artykułów: ${wynik.powolania.length}. Usterek i uwag: ${wynik.usterki.length}.`;
    if (!wynik.usterki.length) usterki.append(el('li', 'czysto', 'Wszystkie powołane artykuły istnieją i obowiązują, a teksty jednolite są aktualne.'));
    for (const u of wynik.usterki) {
      const li = el('li', u.waga);
      li.append(el('span', 'waga', ETYKIETY_WAG[u.waga]), u.opis);
      usterki.append(li);
    }
    for (const p of wynik.powolania) {
      const ocena = !p.wynik ? 'nie sprawdzono' : !p.wynik.znaleziony ? 'nie istnieje' : p.wynik.uchylony ? 'nie obowiązuje' : 'istnieje';
      const li = el('li');
      li.append(el('span', 'rodzaj', `linia ${p.linia} `), el('strong', null, p.powolanie), ` ${p.akt?.nazwa ?? ''} `, el('span', `stan stan-${ocena === 'istnieje' ? 'zamkniete' : ocena === 'nie sprawdzono' ? 'niezweryfikowane' : 'otwarte'}`, ocena));
      lista.append(li);
    }
  } catch (e) {
    stan.textContent = e instanceof Problem ? e.message : `Błąd: ${e.message}`;
    stan.classList.add('blad');
  } finally {
    $('sprawdz-powolania').disabled = false;
  }
}

async function pokazArtykul() {
  const pole = $('przepis');
  pole.replaceChildren(el('p', 'opis', 'Pobieram z API Sejmu…'));
  $('pobierz-artykul').disabled = true;
  try {
    const a = await klient.artykul($('akt').value, $('artykul').value);
    pole.replaceChildren();
    pole.append(el('p', 'zrodlo', `${a.tytul}\nCzytane z: ${a.przeczytany} (${a.dlaczego}), format ${a.format}${a.strony ? `, strona ${a.strony.join(', ')}` : ''}`));
    if (!a.znaleziony) {
      pole.append(el('p', 'blad', `${a.artykul} nie występuje w tym tekście.${a.mozeChodziloO.length ? ` Może zgubił się indeks górny: ${a.mozeChodziloO.join(', ')}.` : ''}`));
      return;
    }
    if (a.uchylony) pole.append(el('p', 'blad', 'Ten artykuł nie obowiązuje w tym tekście (uchylony, pominięty albo utracił moc).'));
    if (a.format === 'pdf') pole.append(el('p', 'zrodlo', 'Tekst odczytany maszynowo z PDF. Przed zacytowaniem porównaj go ze stroną źródła.'));
    pole.append(el('div', null, a.tekst.join('\n')));
    for (const [znak, tresc] of a.przypisy) pole.append(el('p', 'zrodlo', `${znak} ${tresc}`));
  } catch (e) {
    pole.replaceChildren(el('p', 'blad', e instanceof Problem ? e.message : `Błąd: ${e.message}`));
  } finally {
    $('pobierz-artykul').disabled = false;
  }
}

// ---------------------------------------------------------------- start

for (const przycisk of document.querySelectorAll('.zakladki button')) {
  przycisk.addEventListener('click', () => {
    for (const b of document.querySelectorAll('.zakladki button')) b.setAttribute('aria-selected', String(b === przycisk));
    for (const w of document.querySelectorAll('.widok')) w.hidden = w.id !== `widok-${przycisk.dataset.widok}`;
  });
}
$('przyklad').addEventListener('change', async () => { await wczytajPrzyklad(); await uruchom(); });
$('sprawdz').addEventListener('click', uruchom);
$('sprawdz-powolania').addEventListener('click', sprawdzPowolania);
$('na-dzien').value = new Date().toISOString().slice(0, 10);
for (const a of AKTY) $('akt').append(new Option(a.nazwa, a.eli));
$('pobierz-artykul').addEventListener('click', pokazArtykul);

await wczytajPrzyklad();
await uruchom();
