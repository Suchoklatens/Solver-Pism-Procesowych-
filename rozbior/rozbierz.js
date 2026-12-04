// Rozbiór pisma przez model językowy z pętlą naprawy: odpowiedź modelu jest sprawdzana kodem
// (kształt według schematu, odwołania i cykle z silnik/walidacja.js, cytaty w tekście dokumentów),
// a błędy wracają do modelu z prośbą o poprawkę. Po wyczerpaniu prób zwracamy najlepszą wersję
// razem z listą błędów; niczego w niej nie dopisujemy.
//
// Pomysł pętli „wygeneruj, uruchom, odeślij błąd” pochodzi z teacherpeterpan/Logic-LLM
// (models/self_refinement.py, licencja MIT); kod jest napisany od nowa.
//
// UWAGA: sprawdzone wyłącznie z atrapą modelu (test/rozbior-rozbierz.test.js). Nie wiadomo jeszcze,
// jak często prawdziwy model trafia w schemat i cytaty za pierwszym razem.

import { waliduj } from '../silnik/walidacja.js';
import { sprawdzKsztalt, uporzadkuj } from './ksztalt.js';
import { przypnijCytaty } from './cytaty.js';
import { sprawdzWzorce } from './wzorce.js';
import { zbudujPolecenie, zbudujWiadomosc, zbudujProsbeOPoprawke, ID_PISMA } from './prompt.js';

const ID = /^[a-z][a-z0-9_-]*$/;
const ROLE = ['sad', 'przeciwnik', 'wlasne', 'zalacznik'];

/**
 * Wyjmuje obiekt JSON z odpowiedzi modelu: sam JSON, blok ```json … ```, albo tekst przed i po obiekcie.
 * Rzuca Error z polskim opisem, gdy obiektu nie ma albo jest nieczytelny.
 */
export function wyjmijJson(odpowiedz) {
  const tekst = String(odpowiedz ?? '').replace(/^﻿/, '').trim();
  const kandydaci = [tekst];
  for (const m of tekst.matchAll(/```[a-zA-Z]*[ \t]*\r?\n?([\s\S]*?)```/g)) kandydaci.push(m[1].trim());
  const obiekt = pierwszyObiekt(tekst);
  if (obiekt) kandydaci.push(obiekt);
  let ostatni;
  for (const k of kandydaci) {
    if (!k.startsWith('{')) continue;
    try {
      const v = JSON.parse(k);
      if (v && typeof v === 'object' && !Array.isArray(v)) return v;
    } catch (e) { ostatni = e; }
  }
  if (ostatni) throw new Error(`Odpowiedź modelu nie jest poprawnym JSON (${ostatni.message}).`);
  throw new Error('W odpowiedzi modelu nie ma obiektu JSON.');
}

/** Pierwszy zrównoważony fragment {…}, z pominięciem nawiasów wewnątrz napisów. */
function pierwszyObiekt(tekst) {
  for (let start = tekst.indexOf('{'); start >= 0; start = tekst.indexOf('{', start + 1)) {
    let glebokosc = 0;
    let wNapisie = false;
    for (let i = start; i < tekst.length; i += 1) {
      const z = tekst[i];
      if (wNapisie) {
        if (z === '\\') i += 1;
        else if (z === '"') wNapisie = false;
      } else if (z === '"') wNapisie = true;
      else if (z === '{') glebokosc += 1;
      else if (z === '}' && --glebokosc === 0) {
        const kawalek = tekst.slice(start, i + 1);
        try { JSON.parse(kawalek); return kawalek; } catch { break; }
      }
    }
  }
  return null;
}

/**
 * Wszystkie kontrole jednej wersji rozbioru. Zmienia rozbiór (porządki, pozycje cytatów).
 * `biblioteka`: gdy podana, pola wzorzec, odpowiada i uprzedza muszą wskazywać jej identyfikatory;
 * gdy jej nie ma, wypełnienie tych pól jest błędem, bo nie da się ich sprawdzić.
 */
export function sprawdzRozbior(rozbior, { tekst, typ, dokumenty = [], biblioteka = null }) {
  const ostrzezenia = uporzadkuj(rozbior, { typ, dokumenty });
  const bledy = sprawdzKsztalt(rozbior);
  const strukturaCzytelna = rozbior && typeof rozbior === 'object' && rozbior.pismo && typeof rozbior.pismo === 'object'
    && Array.isArray(rozbior.wezly) && rozbior.wezly.every((w) => w && typeof w === 'object')
    && (rozbior.dokumenty === undefined || (Array.isArray(rozbior.dokumenty) && rozbior.dokumenty.every((d) => d && typeof d === 'object')));
  if (strukturaCzytelna) {
    try {
      const juz = new Set(bledy.map((b) => `${b.wezel}|${b.opis}`));
      for (const b of waliduj(rozbior)) if (!juz.has(`${b.wezel}|${b.opis}`)) bledy.push(b);
    } catch (e) {
      bledy.push({ kod: 'zly_ksztalt', opis: `Walidacja nie mogła odczytać rozbioru: ${e.message}` });
    }
    bledy.push(...sprawdzWzorce(rozbior, biblioteka));
    const teksty = new Map(dokumenty.filter((d) => typeof d.tekst === 'string').map((d) => [d.id, d.tekst]));
    if (typeof rozbior.pismo.id === 'string') teksty.set(rozbior.pismo.id, tekst);
    const cytaty = przypnijCytaty(rozbior, teksty);
    bledy.push(...cytaty.bledy);
    ostrzezenia.push(...cytaty.ostrzezenia);
  }
  return { bledy, ostrzezenia };
}

function sprawdzWejscie({ tekst, dokumenty, klientModelu, maxProb }) {
  if (typeof tekst !== 'string' || !tekst.trim()) throw new Error('Brak tekstu pisma do rozbioru.');
  if (!klientModelu || typeof klientModelu.zapytaj !== 'function') throw new Error('Brak klienta modelu (utworzKlientaModelu).');
  if (!Number.isInteger(maxProb) || maxProb < 1) throw new Error('maxProb musi być liczbą całkowitą nie mniejszą niż 1.');
  if (!Array.isArray(dokumenty)) throw new Error('dokumenty muszą być tablicą { id, rola, tytul, tekst }.');
  const ids = new Set([ID_PISMA]);
  for (const d of dokumenty) {
    if (!ID.test(d?.id ?? '')) throw new Error(`Dokument ma niedozwolony identyfikator „${d?.id}” (małe litery, cyfry, „-” i „_”, zaczyna się literą).`);
    if (ids.has(d.id)) throw new Error(`Powtórzony albo zastrzeżony identyfikator dokumentu: „${d.id}”.`);
    if (!ROLE.includes(d.rola)) throw new Error(`Dokument „${d.id}” ma nieznaną rolę „${d.rola}”; dozwolone: ${ROLE.join(', ')}.`);
    ids.add(d.id);
  }
}

/**
 * Rozbiór pisma przez model.
 * `maxProb` to łączna liczba zapytań do modelu: pierwsza próba i najwyżej maxProb - 1 poprawek.
 * Błędy klienta modelu (klucz, limit, sieć) nie są łapane: przerywają rozbiór wyjątkiem BladModelu.
 * `biblioteka` (opcjonalna): obiekt `biblioteka` zwracany przez wczytajZasoby z silnik/przegladarka.js albo
 * silnik/node.js, czyli { indeks, podstawy: { id: podstawa } }. Gdy jest, polecenie zawiera listę wzorców
 * (id, nazwa, przesłanki, zarzuty), a model może wskazać regula.wzorzec, przeslanka.odpowiada i twierdzenie.uprzedza
 * wyłącznie spośród jej identyfikatorów; identyfikator spoza biblioteki wraca do modelu jako błąd.
 * Bez niej model ma tych pól nie wypełniać.
 * @returns {Promise<{ rozbior: object|null, poprawny: boolean, bledy: {kod, opis, wezel}[], proby: number, ostrzezenia: string[] }>}
 */
export async function rozbierzPismo({ tekst, typ, dokumenty = [], klientModelu, maxProb = 3, postep, biblioteka = null }) {
  sprawdzWejscie({ tekst, dokumenty, klientModelu, maxProb });
  const system = zbudujPolecenie({ biblioteka });
  const wiadomosci = [{ rola: 'user', tresc: zbudujWiadomosc({ tekst, typ, dokumenty }) }];
  let najlepsza = null;
  let proby = 0;

  while (proby < maxProb) {
    proby += 1;
    postep?.(proby === 1 ? 'Model rozkłada pismo…' : `Model poprawia rozbiór (próba ${proby} z ${maxProb})…`);
    const odpowiedz = await klientModelu.zapytaj({ system, wiadomosci, json: true, temperatura: 0 });

    let rozbior = null;
    let wynik;
    try {
      rozbior = wyjmijJson(odpowiedz);
      postep?.('Sprawdzam rozbiór i cytaty…');
      wynik = sprawdzRozbior(rozbior, { tekst, typ, dokumenty, biblioteka });
    } catch (e) {
      wynik = { bledy: [{ kod: 'zly_json', opis: `${e.message} Zwróć wyłącznie jeden obiekt JSON.` }], ostrzezenia: [] };
    }

    // Lepsza jest wersja, która w ogóle jest obiektem, potem ta z mniejszą liczbą błędów; przy remisie późniejsza.
    const ocena = (w) => (w.rozbior ? 0 : 1e9) + w.bledy.length;
    const ta = { rozbior, ...wynik, proba: proby };
    if (!najlepsza || ocena(ta) <= ocena(najlepsza)) najlepsza = ta;

    if (rozbior && !wynik.bledy.length) break;
    if (proby < maxProb) {
      postep?.(`Rozbiór ma ${wynik.bledy.length} błędów; odsyłam je modelowi.`);
      wiadomosci.push({ rola: 'assistant', tresc: odpowiedz }, { rola: 'user', tresc: zbudujProsbeOPoprawke(wynik.bledy) });
    }
  }

  const poprawny = Boolean(najlepsza.rozbior) && najlepsza.bledy.length === 0;
  const ostrzezenia = [...najlepsza.ostrzezenia];
  if (!poprawny) {
    ostrzezenia.push(`Po ${proby} próbach rozbiór nadal ma błędy (${najlepsza.bledy.length}). Zwrócono najlepszą wersję (próba ${najlepsza.proba}) bez uzupełnień; wymaga poprawienia przez prawnika.`);
  }
  postep?.(poprawny ? 'Rozbiór gotowy.' : 'Rozbiór ma błędy, których model nie poprawił.');
  return { rozbior: najlepsza.rozbior, poprawny, bledy: najlepsza.bledy, proby, ostrzezenia };
}
