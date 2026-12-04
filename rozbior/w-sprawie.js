// Rozbiór kolejnego pisma w sprawie (kontrakt: docs/notatki/kontrakty-pojedynek.md, „Rozbiór w sprawie”).
// Model dostaje listę węzłów wcześniejszych pism i faktów (identyfikator globalny, rodzaj, strona, treść),
// bez pełnych tekstów, i rozkłada wyłącznie nowe pismo. Do wcześniejszych węzłów i faktów odwołuje się
// identyfikatorem globalnym (`p1__t3`, `fakt__sf1`) w polach dozwolonych przez kontrakt.
//
// Kod sprawdza: kształt, odwołania zewnętrzne (cel jest na liście, ma rodzaj dozwolony dla pola, pochodzi
// z pisma wcześniejszego, a przy powtarza/zmienia z pisma tej samej strony), resztę przez `waliduj` z silnika,
// pola biblioteki i cytaty z nowego pisma. Błędy wracają do modelu jak w rozbierzPismo.
//
// `waliduj(rozbior, { zewnetrzne })` dopisuje strumień silnika. Do tego czasu (i dla starszego silnika)
// walidacja idzie na kopii rozbioru z zaślepkami węzłów zewnętrznych; patrz walidujWSprawie.
//
// UWAGA: sprawdzone wyłącznie na atrapie modelu (test/rozbior-sprawa.test.js).

import { waliduj as walidujSilnika } from '../silnik/walidacja.js';
import { sprawdzKsztalt, uporzadkuj } from './ksztalt.js';
import { przypnijCytaty } from './cytaty.js';
import { sprawdzWzorce } from './wzorce.js';
import { petlaNaprawy } from './rozbierz.js';
import { zbudujPolecenie, zbudujWiadomoscWSprawie, POLA_ZEWNETRZNE } from './prompt.js';

const ID = /^[a-z][a-z0-9_-]*$/;
const STRONY = ['moja', 'przeciwnik', 'sad'];
export const SEPARATOR = '__';
export const jestZewnetrzny = (id) => typeof id === 'string' && id.includes(SEPARATOR);
const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** Pola węzłów, które wskazują inne węzły (bez osób i identyfikatorów biblioteki). */
const POLA_ODWOLAN = {
  zadanie: ['przeciw', 'ewentualne_wobec'],
  regula: ['przeslanki', 'skutek'],
  twierdzenie: ['spelnia', 'wyklucza', 'powtarza', 'zmienia'],
  oparcie: ['wspiera'],
  atak: ['cel'],
  ocena: ['dotyczy'],
  odeslanie: ['cel'],
};

const idFaktu = (id) => (jestZewnetrzny(id) ? id : `fakt${SEPARATOR}${id}`);

/** Kontekst z identyfikatorami faktów w postaci globalnej (`fakt__sf1`), tak jak widzi go model. */
export function kontekstGlobalny(kontekst) {
  return {
    wezly: [...(kontekst?.wezly ?? [])],
    fakty: (kontekst?.fakty ?? []).map((f) => ({ ...f, id: idFaktu(f.id) })),
  };
}

/** Map<id globalne, { rodzaj, pismo, strona }>; fakty mają rodzaj 'fakt'. */
export function mapaKontekstu(kontekst) {
  const m = new Map();
  for (const w of kontekst?.wezly ?? []) m.set(w.id, { rodzaj: w.rodzaj, pismo: w.pismo ?? w.id.split(SEPARATOR)[0], strona: w.strona });
  for (const f of kontekst?.fakty ?? []) m.set(idFaktu(f.id), { rodzaj: 'fakt', pismo: null, strona: null });
  return m;
}

const numerPisma = (id) => (/^p(\d+)$/.exec(id ?? '') ? Number(/^p(\d+)$/.exec(id)[1]) : null);

/** Kontrola odwołań zewnętrznych i zasad rozbioru w sprawie. Zwraca [{ kod, opis, wezel }]. */
export function sprawdzOdwolaniaZewnetrzne(rozbior, { pismo, kontekst }) {
  const bledy = [];
  const ctx = mapaKontekstu(kontekst);
  const nr = numerPisma(pismo.id);
  for (const w of rozbior?.wezly ?? []) {
    if (!w || typeof w !== 'object') continue;
    const blad = (kod, opis) => bledy.push({ kod, opis, wezel: w.id });
    if (w.dokument !== undefined) {
      blad('wezel_cudzy', `Węzeł ma pole dokument („${w.dokument}”). W sprawie rozkładasz wyłącznie nowe pismo; do węzłów wcześniejszych pism i faktów odwołuj się identyfikatorem globalnym z listy, bez tworzenia ich od nowa.`);
    }
    if (jestZewnetrzny(w.id)) {
      blad('zly_identyfikator_lokalny', `Identyfikator nowego węzła „${w.id}” zawiera „__”, a tak wyglądają identyfikatory węzłów wcześniejszych pism. Nie twórz węzła wcześniejszego pisma; nadaj nowemu węzłowi identyfikator bez „__” albo wskaż istniejący węzeł w polu odwołania.`);
    }
    for (const pole of POLA_ODWOLAN[w.rodzaj] ?? []) {
      for (const cel of lista(w[pole])) {
        if (!jestZewnetrzny(cel)) continue;
        const klucz = `${w.rodzaj}.${pole}`;
        const regula = POLA_ZEWNETRZNE[klucz];
        const dozwolone = Object.keys(POLA_ZEWNETRZNE).join(', ');
        if (!regula) {
          blad('odwolanie_zewnetrzne_niedozwolone', `Pole ${klucz} nie może wskazywać węzła wcześniejszego pisma ani faktu („${cel}”). Identyfikatory globalne wolno wpisać tylko w polach: ${dozwolone}.`);
          continue;
        }
        const przedrostek = cel.split(SEPARATOR)[0];
        const e = ctx.get(cel);
        if (przedrostek === pismo.id) {
          blad('odwolanie_do_tego_pisma', `Pole ${pole} wskazuje „${cel}”, czyli węzeł tego samego pisma zapisany identyfikatorem globalnym. Węzły nowego pisma wskazuj identyfikatorem lokalnym, bez „${pismo.id}__”.`);
        } else if (!e) {
          const k = numerPisma(przedrostek);
          if (k !== null && nr !== null && k > nr) {
            blad('odwolanie_do_pozniejszego', `Pole ${pole} wskazuje „${cel}” z pisma ${przedrostek}, które jest późniejsze niż to pismo (${pismo.id}). Pismo może odnosić się tylko do pism wcześniejszych.`);
          } else if (przedrostek === 'fakt') {
            blad('odwolanie_nieznane', `Pole ${pole} wskazuje fakt „${cel}”, którego nie ma na liście faktów. Wskaż fakt z listy albo usuń odwołanie.`);
          } else {
            blad('odwolanie_nieznane', `Pole ${pole} wskazuje „${cel}”, którego nie ma na liście węzłów wcześniejszych pism. Wskaż identyfikator z listy albo usuń odwołanie; nie twórz go od nowa.`);
          }
        } else if (e.rodzaj === 'fakt' ? !regula.fakt : (regula.rodzaje && !regula.rodzaje.includes(e.rodzaj))) {
          blad('zly_rodzaj_celu', `Pole ${klucz} wskazuje „${cel}” rodzaju ${e.rodzaj}, a może wskazywać tylko: ${regula.opis}.`);
        } else if (e.pismo && numerPisma(e.pismo) !== null && nr !== null && numerPisma(e.pismo) >= nr) {
          blad('odwolanie_do_pozniejszego', `Pole ${pole} wskazuje „${cel}” z pisma ${e.pismo}, które nie jest wcześniejsze niż to pismo (${pismo.id}).`);
        } else if (regula.wlasne && e.strona !== pismo.strona) {
          blad('nie_wlasne_twierdzenie', `Pole ${pole} wskazuje „${cel}”, twierdzenie strony ${e.strona ?? 'nieznanej'}, a powtórzyć albo zmienić można tylko własne twierdzenie (strona ${pismo.strona}). Twierdzeniu przeciwnika odpowiada przyznanie (odeslanie) albo zaprzeczenie (atak).`);
        } else if (klucz === 'atak.cel' && e.strona && e.strona === pismo.strona) {
          blad('atak_na_wlasne', `Atak wskazuje „${cel}”, węzeł wcześniejszego pisma tej samej strony. Odejście od własnego twierdzenia zapisz jako twierdzenie z polem zmienia.`);
        } else if (klucz === 'zadanie.przeciw' && e.strona && e.strona === pismo.strona) {
          blad('przeciw_wlasnemu', `Pole przeciw wskazuje „${cel}”, żądanie tej samej strony. Pole przeciw wskazuje żądanie przeciwnika albo rozstrzygnięcie sądu.`);
        }
      }
    }
  }
  return bledy;
}

// ---------------------------------------------------------------- waliduj z silnika: z opcją zewnetrzne albo bez

const PROBA = new WeakMap();

/** Czy ta wersja `waliduj` obsługuje opcję `zewnetrzne` (sprawdzane raz, na małym rozbiorze próbnym). */
export function obslugujeZewnetrzne(waliduj) {
  if (!PROBA.has(waliduj)) {
    let wynik = false;
    try {
      const proba = { wersja: '0.1', pismo: { id: 'p2' }, wezly: [{ id: 'x1', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t1', tresc: 'próba' }] };
      wynik = waliduj(proba, { zewnetrzne: new Map([['p1__t1', 'twierdzenie']]) }).length === 0;
    } catch { wynik = false; }
    PROBA.set(waliduj, wynik);
  }
  return PROBA.get(waliduj);
}

const DOKUMENT_ZASLEPEK = 'zaslepki-wczesniejszych-pism';
const WZMIANKA_ZEWNETRZNA = /[a-z][a-z0-9_-]*__[a-z0-9_-]+/;

/**
 * `waliduj` z silnika dla rozbioru w sprawie. Z opcją `zewnetrzne` (gdy silnik ją zna) woła ją wprost;
 * bez niej waliduje kopię rozbioru z zaślepkami: każdy wskazany węzeł zewnętrzny z kontekstu dostaje węzeł
 * tego rodzaju (fakt jako twierdzenie) w osobnym dokumencie. Błędy dotyczące zaślepek i odwołań
 * zewnętrznych są pomijane, bo te odwołania sprawdza sprawdzOdwolaniaZewnetrzne.
 */
export function walidujWSprawie(rozbior, kontekst, { waliduj = walidujSilnika } = {}) {
  const ctx = mapaKontekstu(kontekst);
  const zewnetrzne = new Map([...ctx].map(([id, e]) => [id, e.rodzaj]));
  const odwolanie = (b) => b.kod === 'zle_odwolanie' && WZMIANKA_ZEWNETRZNA.test(b.opis ?? '');
  if (obslugujeZewnetrzne(waliduj)) {
    return waliduj(rozbior, { zewnetrzne }).filter((b) => !odwolanie(b));
  }
  const kopia = structuredClone(rozbior);
  const wskazane = new Set();
  for (const w of kopia.wezly) for (const pole of POLA_ODWOLAN[w?.rodzaj] ?? []) for (const c of lista(w[pole])) if (jestZewnetrzny(c) && ctx.has(c)) wskazane.add(c);
  const zaslepki = new Set();
  for (const id of wskazane) {
    if (kopia.wezly.some((w) => w?.id === id)) continue; // model sam utworzył taki węzeł; zgłasza to sprawdzOdwolaniaZewnetrzne
    const rodzaj = ctx.get(id).rodzaj === 'fakt' ? 'twierdzenie' : ctx.get(id).rodzaj;
    kopia.wezly.push({ id, rodzaj, tresc: '(węzeł wcześniejszego pisma)', dokument: DOKUMENT_ZASLEPEK });
    zaslepki.add(id);
  }
  if (zaslepki.size) kopia.dokumenty = [...(Array.isArray(kopia.dokumenty) ? kopia.dokumenty : []), { id: DOKUMENT_ZASLEPEK, rola: 'przeciwnik' }];
  return waliduj(kopia).filter((b) => !zaslepki.has(b.wezel) && !odwolanie(b));
}

// ---------------------------------------------------------------- jedna wersja rozbioru i pętla

/** Wszystkie kontrole rozbioru pisma w sprawie. Zmienia rozbiór (porządki, pozycje cytatów). */
export function sprawdzRozbiorWSprawie(rozbior, { tekst, pismo, kontekst, biblioteka = null, waliduj = walidujSilnika }) {
  const ostrzezenia = uporzadkuj(rozbior, { typ: pismo.typ });
  if (rozbior && typeof rozbior === 'object' && rozbior.pismo && typeof rozbior.pismo === 'object' && rozbior.pismo.id !== pismo.id) {
    if (rozbior.pismo.id !== undefined) ostrzezenia.push(`Model nadał pismu identyfikator „${rozbior.pismo.id}”; ustawiono „${pismo.id}” ze sprawy.`);
    rozbior.pismo.id = pismo.id;
  }
  const bledy = sprawdzKsztalt(rozbior);
  const czytelna = rozbior?.pismo && typeof rozbior.pismo === 'object' && Array.isArray(rozbior.wezly) && rozbior.wezly.every((w) => w && typeof w === 'object')
    && (rozbior.dokumenty === undefined || (Array.isArray(rozbior.dokumenty) && rozbior.dokumenty.every((d) => d && typeof d === 'object')));
  if (!czytelna) return { bledy, ostrzezenia };
  if (rozbior.dokumenty?.length) {
    bledy.push({ kod: 'dokumenty_w_sprawie', opis: 'Rozbiór pisma w sprawie nie ma listy dokumentów: wcześniejsze pisma i dokumenty wskazujesz identyfikatorami z listy. Usuń pole dokumenty.' });
  }
  bledy.push(...sprawdzOdwolaniaZewnetrzne(rozbior, { pismo, kontekst }));
  try {
    const juz = new Set(bledy.map((b) => `${b.wezel}|${b.kod}`));
    for (const b of walidujWSprawie(rozbior, kontekst, { waliduj })) if (!juz.has(`${b.wezel}|${b.kod}`)) bledy.push(b);
  } catch (e) {
    bledy.push({ kod: 'zly_ksztalt', opis: `Walidacja nie mogła odczytać rozbioru: ${e.message}` });
  }
  bledy.push(...sprawdzWzorce(rozbior, biblioteka));
  const cytaty = przypnijCytaty(rozbior, { [pismo.id]: tekst });
  bledy.push(...cytaty.bledy);
  ostrzezenia.push(...cytaty.ostrzezenia);
  return { bledy, ostrzezenia };
}

function sprawdzWejscie({ tekst, pismo, kontekst, klientModelu, maxProb }) {
  if (typeof tekst !== 'string' || !tekst.trim()) throw new Error('Brak tekstu pisma do rozbioru.');
  if (!pismo || !ID.test(pismo.id ?? '') || jestZewnetrzny(pismo.id)) throw new Error(`Pismo w sprawie musi mieć identyfikator w rodzaju „p2” (bez „__”), jest: „${pismo?.id}”.`);
  if (!STRONY.includes(pismo.strona)) throw new Error(`Strona pisma musi być jedną z: ${STRONY.join(', ')}; jest: „${pismo.strona}”.`);
  if (kontekst !== undefined && (typeof kontekst !== 'object' || kontekst === null)) throw new Error('Kontekst musi być obiektem { wezly, fakty } z kontekstDlaPisma.');
  if (!klientModelu || typeof klientModelu.zapytaj !== 'function') throw new Error('Brak klienta modelu (utworzKlientaModelu).');
  if (!Number.isInteger(maxProb) || maxProb < 1) throw new Error('maxProb musi być liczbą całkowitą nie mniejszą niż 1.');
}

/**
 * Rozbiór kolejnego pisma w sprawie.
 * @param {object} o
 * @param {string} o.tekst                 tekst nowego pisma
 * @param {{ id: string, strona: 'moja'|'przeciwnik'|'sad', typ?: string }} o.pismo
 * @param {{ wezly: object[], fakty: object[] }} [o.kontekst]  z kontekstDlaPisma (sprawa/sprawa.js)
 * @param {object} o.klientModelu          z utworzKlientaModelu
 * @param {object} [o.biblioteka]          z wczytajZasoby, jak w rozbierzPismo
 * @param {number} [o.maxProb]             łączna liczba zapytań do modelu
 * @param {Function} [o.postep]
 * @returns {Promise<{ rozbior: object|null, poprawny: boolean, bledy: object[], proby: number, ostrzezenia: string[] }>}
 */
export async function rozbierzWSprawie({ tekst, pismo, kontekst = { wezly: [], fakty: [] }, klientModelu, biblioteka = null, maxProb = 3, postep, waliduj = walidujSilnika }) {
  sprawdzWejscie({ tekst, pismo, kontekst, klientModelu, maxProb });
  const ctx = kontekstGlobalny(kontekst);
  return petlaNaprawy({
    system: zbudujPolecenie({ biblioteka, wSprawie: { idPisma: pismo.id, strona: pismo.strona } }),
    pierwsza: zbudujWiadomoscWSprawie({ tekst, pismo, kontekst: ctx }),
    sprawdz: (rozbior) => sprawdzRozbiorWSprawie(rozbior, { tekst, pismo, kontekst: ctx, biblioteka, waliduj }),
    klientModelu,
    maxProb,
    postep,
  });
}

/**
 * Kontekst pisma, gdy nie ma jeszcze sprawa/sprawa.js (kontekstDlaPisma, strumień sprawy): zatwierdzone węzły pism
 * dodanych wcześniej i zatwierdzone fakty, w kształcie z kontraktu. Używane przez cli.js i testy; aplikacja
 * powinna wołać kontekstDlaPisma.
 */
export function kontekstZastepczy(sprawa, pismoId) {
  const pisma = sprawa?.pisma ?? [];
  const k = pisma.findIndex((p) => p.id === pismoId);
  if (k < 0) throw new Error(`W sprawie nie ma pisma „${pismoId}”.`);
  const wezly = [];
  for (const p of pisma.slice(0, k)) {
    for (const w of p.rozbior?.wezly ?? []) {
      if (p.zatwierdzenia?.[w.id] !== true) continue;
      wezly.push({ id: `${p.id}${SEPARATOR}${w.id}`, rodzaj: w.rodzaj, tresc: w.tresc, pismo: p.id, strona: p.strona });
    }
  }
  const fakty = (sprawa?.stanFaktyczny?.fakty ?? [])
    .filter((f) => f.zatwierdzony === true)
    .map((f) => ({ id: f.id, tresc: f.tresc, data: f.data ?? null, status: f.status }));
  return { wezly, fakty };
}
