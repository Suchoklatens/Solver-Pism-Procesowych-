// Logika pojedynku pism po stronie aplikacji (bez DOM): odwołania między pismami i ich zatwierdzanie,
// sprawa w postaci dla silnika, rzut sprawy na jedno pismo, raport rundy i jego eksport do Markdown.
// Kontrakt: docs/notatki/kontrakty-pojedynek.md. Moduły sprawy i silnika pojedynku ładuje web/moduly.js.
import { zaladuj, zasobyPojedynku, sprawdzRozbior, zatwierdzonePodstawy, MODULY, Niedostepny } from './moduly.js';
import { odcisk, pozycjaPisma, ROLA_Z_ZLOZYL } from './stan.js';

export const SEPARATOR = '__';
export const jestZewnetrzne = (id) => typeof id === 'string' && id.includes(SEPARATOR);
const lista = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

// Pola, które mogą wskazywać węzły wcześniejszych pism i fakty (kopia POLA_ODWOLAN z sprawa/odwolania.js
// na wypadek braku modułu; gdy moduł jest, używana jest jego tabela).
const POLA_AWARYJNE = {
  zadanie: [{ pole: 'przeciw', zewnetrzne: ['zadanie', 'rozstrzygniecie'] }],
  twierdzenie: [
    { pole: 'spelnia', zewnetrzne: ['przeslanka'] },
    { pole: 'wyklucza', zewnetrzne: ['twierdzenie'] },
    { pole: 'powtarza', zewnetrzne: ['twierdzenie'], wlasne: true },
    { pole: 'zmienia', zewnetrzne: ['twierdzenie'], wlasne: true },
  ],
  atak: [{ pole: 'cel', zewnetrzne: true, wymagane: true }],
  odeslanie: [{ pole: 'cel', zewnetrzne: true, wymagane: true }],
};

let polaOdwolan = null;
zaladuj('sprawa').then((m) => { if (m?.POLA_ODWOLAN) polaOdwolan = m.POLA_ODWOLAN; });

/** Pola rodzaju węzła przyjmujące odwołania zewnętrzne: [{ pole, zewnetrzne: rodzaje | true, wlasne?, wymagane? }]. */
export function polaZewnetrzne(rodzaj) {
  const tabela = polaOdwolan ?? POLA_AWARYJNE;
  return (tabela[rodzaj] ?? []).filter((p) => p.zewnetrzne).map((p) => ({ ...p, zewnetrzne: Array.isArray(p.zewnetrzne) && p.zewnetrzne.length < 9 ? p.zewnetrzne : true }));
}

export const ETYKIETY_POL = {
  przeciw: 'zwalcza tezę', spelnia: 'spełnia przesłankę', wyklucza: 'wyklucza się z', powtarza: 'powtarza', zmienia: 'zmienia stanowisko wobec', cel: 'wskazuje',
};

export const kluczOdwolania = (wezel, pole, cel) => `${wezel}|${pole}|${cel}`;

/** Odwołania zewnętrzne pisma: [{ wezel, pole, cel, klucz, zatwierdzone }]. */
export function odwolaniaZewnetrzne(pismo) {
  const wynik = [];
  for (const w of pismo?.rozbior?.wezly ?? []) {
    for (const { pole } of polaZewnetrzne(w.rodzaj)) {
      for (const cel of lista(w[pole])) {
        if (!jestZewnetrzne(cel)) continue;
        const klucz = kluczOdwolania(w.id, pole, cel);
        wynik.push({ wezel: w.id, pole, cel, klucz, zatwierdzone: !!pismo.odwolania?.[klucz] });
      }
    }
  }
  return wynik;
}

/** Usuwa z kopii rozbioru odwołania zewnętrzne, których prawnik nie zatwierdził. */
function bezNiezatwierdzonych(rozbior, odwolania) {
  if (!rozbior?.wezly) return rozbior;
  const r = structuredClone(rozbior);
  for (const w of r.wezly) {
    for (const { pole } of polaZewnetrzne(w.rodzaj)) {
      if (w[pole] === undefined) continue;
      const zostaje = (cel) => !jestZewnetrzne(cel) || !!odwolania?.[kluczOdwolania(w.id, pole, cel)];
      if (Array.isArray(w[pole])) w[pole] = w[pole].filter(zostaje);
      else if (!zostaje(w[pole])) delete w[pole];
    }
  }
  return r;
}

/** Sprawa w kształcie kontraktu (bez pól roboczych aplikacji), z usuniętymi niezatwierdzonymi odwołaniami zewnętrznymi. */
export function sprawaDlaSilnika(dane) {
  return {
    wersja: 3,
    id: dane.id,
    nazwa: dane.nazwa,
    utworzono: dane.utworzono,
    zmieniono: dane.zmieniono,
    strony: structuredClone(dane.strony),
    stanFaktyczny: structuredClone(dane.stanFaktyczny),
    pisma: dane.pisma.map((p) => ({
      id: p.id, strona: p.strona, typ: p.typ ?? '', data: p.data ?? '', tekst: p.tekst ?? '',
      rozbior: bezNiezatwierdzonych(p.rozbior, p.odwolania), zatwierdzenia: { ...p.zatwierdzenia },
    })),
    biezace: dane.biezace,
    anonimizacja: structuredClone(dane.anonimizacja),
  };
}

async function modulSprawy() {
  const m = await zaladuj('sprawa');
  if (!m?.zbudujMape) throw new Niedostepny(MODULY.sprawa.niedostepny);
  return m;
}

/** Mapa sporu do wskazanego pisma włącznie (domyślnie tylko zatwierdzone węzły i fakty). */
export async function mapaSporu(dane, { doPisma, tylkoZatwierdzone = true } = {}) {
  const m = await modulSprawy();
  return m.zbudujMape(sprawaDlaSilnika(dane), { tylkoZatwierdzone, ...(doPisma ? { doPisma } : {}) });
}

/** Zatwierdzone węzły pism wcześniejszych i zatwierdzone fakty: to, co model dostaje przy rozbiorze pisma w sprawie. */
export async function kontekstPisma(dane, pismoId) {
  const m = await modulSprawy();
  return m.kontekstDlaPisma(sprawaDlaSilnika(dane), pismoId);
}

/** Wszystkie węzły wcześniejszych pism (także niezatwierdzone) i fakty, do pokazania celu odwołania. */
export async function celeOdwolan(dane, pismoId) {
  const i = pozycjaPisma(dane, pismoId);
  const wynik = new Map();
  if (i > 0) {
    try {
      const mapa = await mapaSporu(dane, { doPisma: dane.pisma[i - 1].id, tylkoZatwierdzone: false });
      for (const w of mapa.wezly) wynik.set(w.id, w);
    } catch { /* bez modułu sprawy: tylko to, co da się złożyć niżej */ }
  }
  for (const p of dane.pisma.slice(0, Math.max(0, i))) {
    for (const w of p.rozbior?.wezly ?? []) {
      const id = `${p.id}${SEPARATOR}${w.id}`;
      if (!wynik.has(id)) wynik.set(id, { ...w, id, pismo: p.id, strona: p.strona });
      const zw = wynik.get(id);
      zw.zatwierdzony = !!p.zatwierdzenia?.[w.id];
      zw.lokalne = w.id;
      zw.fragment ??= w.fragment;
    }
  }
  for (const f of dane.stanFaktyczny.fakty) {
    wynik.set(`fakt${SEPARATOR}${f.id}`, { id: `fakt${SEPARATOR}${f.id}`, rodzaj: 'twierdzenie', tresc: f.tresc, fakt: true, status: f.status, zatwierdzony: !!f.zatwierdzony, fragment: f.fragment, data: f.data });
  }
  return wynik;
}

/**
 * Rozbiór do kontroli jednego pisma w sprawie: węzły pisma z lokalnymi identyfikatorami (żeby wynik wskazywał
 * karty na ekranie zatwierdzania), zatwierdzone węzły wcześniejszych pism z identyfikatorami globalnymi jako
 * dokumenty z rolą względem autora i zatwierdzone fakty jako dokument „stan-faktyczny”. Odpowiada
 * rozbiorDlaPisma z kontraktu (silnik/pojedynek.js), ale nie przepisuje identyfikatorów pisma sprawdzanego.
 * Zwraca null, gdy pismo nie ma wcześniejszych pism ani faktów (wtedy wystarczy sam rozbiór).
 */
export async function rzutNaPismo(dane, pismoId) {
  const i = pozycjaPisma(dane, pismoId);
  const pismo = dane.pisma[i];
  if (!pismo?.rozbior?.wezly) return null;
  const maFakty = dane.stanFaktyczny.fakty.some((f) => f.zatwierdzony);
  if (i <= 0 && !maFakty) return null;
  let mapa;
  try {
    mapa = i > 0 ? await mapaSporu(dane, { doPisma: dane.pisma[i - 1].id }) : await mapaSporu({ ...dane, pisma: [] });
  } catch {
    return null;
  }
  if (!mapa.wezly.length && !mapa.fakty.length) return null;
  const r = bezNiezatwierdzonych(pismo.rozbior, pismo.odwolania);
  const idPisma = r.pismo?.id ?? 'pismo';
  const role = new Map();
  for (const p of mapa.pisma) role.set(p.id, p.strona === 'sad' ? 'sad' : p.strona === pismo.strona ? 'wlasne' : 'przeciwnik');
  const dokumenty = (r.dokumenty ?? []).filter((d) => !role.has(d.id) && d.id !== 'stan-faktyczny');
  for (const p of mapa.pisma) if (mapa.wezly.some((w) => w.pismo === p.id)) dokumenty.push({ id: p.id, rola: role.get(p.id), tytul: [p.typ, p.data].filter(Boolean).join(' z ') || p.id });
  const wezly = [...r.wezly];
  for (const w of mapa.wezly) {
    const { pismo: zPisma, strona: _strona, ...reszta } = w;
    wezly.push({ ...reszta, dokument: zPisma });
  }
  if (mapa.fakty.length) {
    dokumenty.push({ id: 'stan-faktyczny', rola: 'zalacznik', tytul: 'Stan faktyczny' });
    for (const f of mapa.fakty) wezly.push({ id: f.id, rodzaj: 'twierdzenie', tresc: f.tresc, dokument: 'stan-faktyczny' });
  }
  return { ...r, pismo: { ...r.pismo, id: idPisma }, dokumenty, wezly };
}

/** Kontrola jednego pisma w sprawie: rzut na pismo, gdy są wcześniejsze pisma albo fakty, a bez nich sam rozbiór. */
export async function sprawdzPismoWSprawie(dane, pismoId) {
  const pismo = dane.pisma[pozycjaPisma(dane, pismoId)];
  const rzut = await rzutNaPismo(dane, pismoId);
  const wynik = await sprawdzRozbior(rzut ?? bezNiezatwierdzonych(pismo.rozbior, pismo.odwolania));
  if (rzut) {
    // węzły spoza pisma (wcześniejsze pisma, fakty), żeby ekran wyniku mógł je pokazać
    wynik.zewnetrzne = rzut.wezly.filter((w) => jestZewnetrzne(w.id)).map((w) => ({ id: w.id, rodzaj: w.rodzaj, tresc: w.tresc, dokument: w.dokument }));
  }
  return wynik;
}

// ---------------------------------------------------------------- raport rundy

/** Odcisk tego, od czego zależy raport po danym piśmie: pisma do niego włącznie, fakty, zatwierdzenia w bibliotece. */
export function odciskRundy(dane, pismoId) {
  const s = sprawaDlaSilnika(dane);
  const i = pozycjaPisma(dane, pismoId);
  return odcisk([s.strony, s.stanFaktyczny.fakty, s.stanFaktyczny.dokumenty.map((d) => d.id), s.pisma.slice(0, i + 1), Object.keys(zatwierdzonePodstawy()).sort()]);
}

/** Raport rundy po piśmie: zbudujMape → sprawdzMape. Rzuca Niedostepny, gdy brakuje modułów. */
export async function obliczRunde(dane, pismoId) {
  const pj = await zaladuj('pojedynek');
  if (!pj?.sprawdzMape) throw new Niedostepny(MODULY.pojedynek.niedostepny);
  const mapa = await mapaSporu(dane, { doPisma: pismoId });
  const zasoby = await zasobyPojedynku();
  const raport = await pj.sprawdzMape(mapa, { ...zasoby, doPisma: pismoId });
  return { raport, pominiete: mapa.pominiete ?? [] };
}

export const STANY_ODPOWIEDZI = { przyznane: 'przyznane', przemilczane: 'przemilczane', zaprzeczone: 'zaprzeczone', zaprzeczone_i_podtrzymane: 'zaprzeczone i podtrzymane' };
export const STANY_ZARZUTU = { bez_podstawy: 'bez podstawy', chybiony: 'chybiony', bez_odpowiedzi: 'bez odpowiedzi', odparty: 'odparty' };
export const STATUSY_FAKTU = { z_dokumentu: 'wynika z dokumentu', bezsporny: 'bezsporny', sporny: 'sporny', nieustalony: 'nieustalony' };
export const STRONY_PISMA = { moja: 'moje', przeciwnik: 'przeciwnika', sad: 'sądu' };
export const NAZWY_STRON = { moja: 'Moja strona', przeciwnik: 'Przeciwnik' };
export const CZESCI = [
  ['odpowiedzi', 'Odpowiedzi na twierdzenia'],
  ['zarzuty', 'Zarzuty drugiej strony'],
  ['wady', 'Wady pism tej strony'],
  ['stanSporu', 'Stan sporu'],
  ['doOdpowiedzi', 'Do odpowiedzi'],
];
export const ZASTRZEZENIE_PRZEMILCZANIA = '„Przemilczane” znaczy tylko, że rozbiór pisma drugiej strony nie zawiera odpowiedzi na to twierdzenie. Jest to prawdziwe wtedy, gdy rozbiór jest kompletny; skutki przemilczenia i ocena dowodów należą do sądu.';
export const ROLA_DOKUMENTU = ROLA_Z_ZLOZYL;

const tekstStanu = (stan, tabela) => tabela[stan] ?? String(stan ?? '').replace(/_/g, ' ');

/** Pozycje jednej części perspektywy jako wiersze tekstu (wspólne dla ekranu i Markdown). */
export function wierszeCzesci(czesc, pozycje) {
  return (pozycje ?? []).map((x) => {
    switch (czesc) {
      case 'odpowiedzi':
        return { stan: tekstStanu(x.stan, STANY_ODPOWIEDZI), klasa: x.stan, tekst: x.tresc ?? x.wezel, dopisek: x.przez?.length ? `przez: ${x.przez.join(', ')}` : '', poprawka: x.poprawka, wezel: x.wezel };
      case 'zarzuty':
        return { stan: tekstStanu(x.stan, STANY_ZARZUTU), klasa: x.stan, tekst: x.tresc ?? x.wezel, dopisek: [x.cel ? `cel: ${x.cel}` : '', x.uzasadnienie ?? ''].filter(Boolean).join(' · '), poprawka: x.poprawka, wezel: x.wezel };
      case 'wady':
        return { stan: x.waga ?? '', klasa: x.waga, tekst: x.opis, dopisek: [x.poziom ? `poziom ${x.poziom}` : '', x.kod ?? ''].filter(Boolean).join(' · '), poprawka: x.poprawka, wezel: x.wezly?.[0] };
      case 'stanSporu':
        return { stan: String(x.stan ?? '').replace(/_/g, ' '), klasa: x.stan, tekst: x.tresc ?? x.zadanie, dopisek: [x.poprzedni ? `wcześniej: ${String(x.poprzedni).replace(/_/g, ' ')}` : '', x.zmiana ? String(x.zmiana).replace(/_/g, ' ') : '', x.dlaczego ?? ''].filter(Boolean).join(' · '), wezel: x.zadanie };
      case 'doOdpowiedzi':
        return { stan: x.waga ?? '', klasa: x.waga, tekst: x.opis, dopisek: '', poprawka: x.poprawka, wezel: x.wezly?.[0] };
      default:
        return { stan: '', tekst: JSON.stringify(x), dopisek: '' };
    }
  });
}

const STRONA_USTERKI = { moja: 'moja strona', przeciwnik: 'przeciwnik', sad: 'sąd' };
const tekstDowolnegoStanu = (stan) => (stan === undefined || stan === null ? 'brak' : STANY_ODPOWIEDZI[stan] ?? STANY_ZARZUTU[stan] ?? String(stan).replace(/_/g, ' '));

/** Treści węzłów, które zna raport (odpowiedzi, zarzuty, żądania, nowe węzły z różnicy): id → treść. */
function tresciRaportu(raport) {
  const t = new Map();
  for (const strona of ['moja', 'przeciwnik']) {
    const c = raport?.perspektywy?.[strona] ?? {};
    for (const x of [...(c.odpowiedzi ?? []), ...(c.zarzuty ?? [])]) if (x.wezel && x.tresc) t.set(x.wezel, x.tresc);
    for (const x of c.stanSporu ?? []) if (x.zadanie && x.tresc) t.set(x.zadanie, x.tresc);
  }
  for (const pole of ['pojawilo', 'zniknelo']) for (const x of raport?.roznica?.[pole] ?? []) if (x?.rodzaj === 'wezel' && x.tresc) t.set(x.wezel, x.tresc);
  return t;
}

function opisZmiany(z, tresci = new Map()) {
  if (typeof z === 'string') return z;
  const nazwa = (id) => (tresci.get(id) ? `„${tresci.get(id)}” (${id})` : id);
  if (z?.rodzaj === 'usterka') {
    // opis usterki skrócony do pierwszego zdania albo dwukropka; pełny jest w „Wadach pism tej strony”
    const krotki = String(z.opis ?? '').split(/(?<=[^.]{12})[:.](?=\s|$)/)[0].trim();
    const opis = krotki ? (krotki.length > 160 ? `${krotki.slice(0, 157)}…` : krotki) : String(z.kod ?? 'usterka').replace(/_/g, ' ');
    const gdzie = opis.includes('„') ? null : (z.wezly ?? []).filter((w) => tresci.has(w)).map((w) => `„${tresci.get(w)}”`)[0];
    return `${opis}${gdzie ? `: ${gdzie}` : ''} (${STRONA_USTERKI[z.strona] ?? z.strona ?? '?'})`;
  }
  if (z?.rodzaj === 'wezel') return `nowy węzeł ${nazwa(z.wezel)}`;
  if (z?.wezel) {
    if (z.bylo === undefined && z.jest === undefined) return nazwa(z.wezel);
    if (z.rodzaj === 'stan') return `${nazwa(z.wezel)}: ${tekstDowolnegoStanu(z.jest ?? z.bylo)}`;
    return `${nazwa(z.wezel)}: ${tekstDowolnegoStanu(z.bylo)} → ${tekstDowolnegoStanu(z.jest)}`;
  }
  return z?.opis ?? z?.tresc ?? z?.kod ?? JSON.stringify(z);
}
export const opisElementuRoznicy = opisZmiany;

/**
 * Różnica rundy jako pozycje do pokazania: [{ jak, tekst }]. Węzły nazwane treścią (identyfikator w nawiasie),
 * nowy węzeł i jego stan w jednej pozycji, usterka skrótem kodu i stroną (pełny opis jest w „Wadach”).
 */
export function pozycjeRoznicy(raport) {
  const r = raport?.roznica ?? {};
  const tresci = tresciRaportu(raport);
  const out = [];
  const pojawilo = r.pojawilo ?? [];
  const stanyNowych = new Map(pojawilo.filter((x) => x?.rodzaj === 'stan').map((x) => [x.wezel, x.jest]));
  const noweWezly = new Set(pojawilo.filter((x) => x?.rodzaj === 'wezel').map((x) => x.wezel));
  for (const z of pojawilo) {
    if (z?.rodzaj === 'stan' && noweWezly.has(z.wezel)) continue;
    if (z?.rodzaj === 'wezel') {
      const stan = stanyNowych.get(z.wezel);
      out.push({ jak: 'nowe', tekst: `${opisZmiany(z, tresci).replace(/^nowy węzeł /, '')}${stan !== undefined ? `: ${tekstDowolnegoStanu(stan)}` : ''}` });
    } else out.push({ jak: z?.rodzaj === 'usterka' ? 'nowa usterka' : 'nowy stan', tekst: opisZmiany(z, tresci) });
  }
  for (const z of r.zmienilo ?? []) out.push({ jak: 'zmiana', tekst: opisZmiany(z, tresci) });
  for (const z of r.zniknelo ?? []) out.push({ jak: z?.rodzaj === 'usterka' ? 'usterka zniknęła' : 'zniknęło', tekst: opisZmiany(z, tresci) });
  return out;
}

/** Zastrzeżenia raportu rundy: własne o „przemilczanych” tylko wtedy, gdy silnik nie podał swojego. */
export function zastrzezeniaRundy(raport) {
  const zSilnika = raport?.zastrzezenia ?? [];
  return zSilnika.some((z) => /przemilczan/i.test(z)) ? [...zSilnika] : [ZASTRZEZENIE_PRZEMILCZANIA, ...zSilnika];
}

/** Raport rundy jako Markdown: obie perspektywy, różnica, zastrzeżenia. */
export function raportRundyMarkdown(raport, dane) {
  const pismo = dane.pisma.find((p) => p.id === raport.pismo);
  const komorka = (s) => String(s ?? '').replace(/\n/g, ' ');
  const linie = [
    `# Raport rundy: pismo ${raport.pismo}`,
    '',
    `Sprawa: ${dane.nazwa || dane.id}. Pismo ${raport.pismo} (${STRONY_PISMA[pismo?.strona ?? raport.autor] ?? raport.autor}${pismo?.typ ? `, ${pismo.typ.replace(/_/g, ' ')}` : ''}${pismo?.data ? `, ${pismo.data}` : ''}), runda ${raport.kolejnosc ?? '?'}.`,
    `Raport z dnia ${new Date().toLocaleString('pl-PL')}.`,
    '',
    '## Zastrzeżenia',
    '',
    '- Raport jest pomocą dla prawnika, a nie poradą prawną. Stan faktyczny to wersja użytkownika; aplikacja nie rozstrzyga, kto ma rację co do faktów.',
    ...zastrzezeniaRundy(raport).map((z) => `- ${komorka(z)}`),
    '',
  ];
  for (const strona of ['moja', 'przeciwnik']) {
    const p = raport.perspektywy?.[strona];
    linie.push(`## ${NAZWY_STRON[strona]}${dane.strony?.[strona]?.nazwa ? ` (${dane.strony[strona].nazwa})` : ''}`, '');
    for (const [czesc, tytul] of CZESCI) {
      const w = wierszeCzesci(czesc, p?.[czesc]);
      linie.push(`### ${tytul} (${w.length})`, '');
      if (!w.length) linie.push('Brak pozycji.', '');
      for (const x of w) {
        linie.push(`- ${x.stan ? `[${x.stan}] ` : ''}${komorka(x.tekst)}${x.dopisek ? ` (${komorka(x.dopisek)})` : ''}`);
        if (x.poprawka) linie.push(`  Propozycja poprawki: ${komorka(x.poprawka)}`);
      }
      if (w.length) linie.push('');
    }
  }
  const roznica = pozycjeRoznicy(raport);
  linie.push('## Różnica względem poprzedniej rundy', '');
  if (!roznica.length) linie.push('Bez zmian albo to pierwsza runda.', '');
  for (const z of roznica) linie.push(`- ${z.jak[0].toUpperCase()}${z.jak.slice(1)}: ${komorka(z.tekst)}`);
  if (roznica.length) linie.push('');
  if (raport.zalozenia?.length) {
    linie.push('## Założenia (oceny sądu)', '');
    for (const z of raport.zalozenia) linie.push(`- ${komorka(z.opis ?? z)}`);
    linie.push('');
  }
  return `${linie.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
