// Kontrola kształtu z rozbior/ksztalt.js ma się zgadzać z walidatorem JSON Schema (ajv) na schemacie z repozytorium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { sprawdzKsztalt, uporzadkuj, POLA_WEZLOW, POLA_WSPOLNE, POLA_POJEDYNKU } from '../rozbior/ksztalt.js';

const json = async (s) => JSON.parse(await readFile(new URL(s, import.meta.url), 'utf8'));
const SCHEMAT = await json('../schemat/pismo.schema.json');
const ajv = new Ajv2020({ allErrors: true });
addFormats(ajv);
const ajvWaliduj = ajv.compile(SCHEMAT);

const PRZYKLADY = await Promise.all(['apelacja', 'pozew', 'odpowiedz-na-pozew'].map((n) => json(`../przyklady/${n}.json`)));

test('kształt: tabela pól odpowiada schematowi', () => {
  const rodzajeSchematu = SCHEMAT.properties.wezly.items.oneOf.map((r) => r.$ref.split('/').pop());
  assert.deepEqual(Object.keys(POLA_WEZLOW).sort(), [...rodzajeSchematu].sort());
  assert.deepEqual(Object.keys(POLA_WSPOLNE).sort(), Object.keys(SCHEMAT.$defs.wspolne.properties).concat('rodzaj').sort());
  for (const rodzaj of rodzajeSchematu) {
    const def = SCHEMAT.$defs[rodzaj];
    const pola = Object.keys(def.properties).filter((p) => p !== 'rodzaj');
    // tabela może mieć ponad schemat tylko pola z kontraktu pojedynku, których schemat jeszcze nie dostał
    const ponad = POLA_POJEDYNKU.filter(([r, p]) => r === rodzaj && !pola.includes(p)).map(([, p]) => p);
    assert.deepEqual(Object.keys(POLA_WEZLOW[rodzaj].pola).sort(), [...pola, ...ponad].sort(), rodzaj);
    assert.deepEqual([...POLA_WEZLOW[rodzaj].wymagane].sort(), [...(def.required ?? [])].sort(), rodzaj);
  }
});

test('kształt: każde pole schematu poza węzłami (korzeń, pismo, dokumenty, osoby, składniki, źródło, fragment) jest przyjmowane', () => {
  // Rozbiór, który wypełnia wszystkie pola opcjonalne schematu; gdyby tabela w ksztalt.js nie znała któregoś, zgłosiłaby „pole nieznane”.
  const pelny = {
    wersja: '0.1',
    pismo: { id: 'pismo', typ: 'pozew', procedura: 'cywilna', schematy: ['roszczenie'], tytul: 't', data_wniesienia: '2026-12-04' },
    dokumenty: [{ id: 'wyrok', rola: 'sad', tytul: 't' }],
    osoby: [{ id: 'pozwany', nazwa: 'Budex sp. z o.o.', rola: 'pozwany' }],
    wezly: [
      { id: 'z', rodzaj: 'zadanie', tresc: 'x', kwota: 10, od_kogo: ['pozwany'], odsetki_od: '2026-01-02', data_wymagalnosci: '2026-01-01', wniosek: 'zmiana',
        skladniki: [{ opis: 'a', kwota: 10, odsetki_od: '2026-01-02', data_wymagalnosci: '2026-01-01' }], fragment: { cytat: 'c', od: 0, do: 1 } },
      { id: 'r', rodzaj: 'regula', tresc: 'x', skutek: 'z', przeslanki: ['p'], status: 'z_pisma', zobowiazany: ['pozwany'], wzorzec: 'zaplata_z_umowy',
        zrodlo: { akt: 'DU/1964/93', jednostka: 'art. 1', na_dzien: '2026-12-04' } },
      { id: 'p', rodzaj: 'przeslanka', tresc: 'x', odpowiada: ['zobowiazanie'] },
      { id: 't', rodzaj: 'twierdzenie', tresc: 'x', spelnia: ['p'], zobowiazany: ['pozwany'], data_wymagalnosci: '2026-01-01', data_oddania: '2025-12-01', uprzedza: ['przedawnienie'] },
    ],
  };
  assert.equal(ajvWaliduj(pelny), true, JSON.stringify(ajvWaliduj.errors));
  assert.deepEqual(sprawdzKsztalt(pelny), []);
  // i odwrotnie: wszystkie pola schematu w tych miejscach są w rozbiorze „pelny”, więc test obejmuje cały schemat
  const maPola = (obiekt, def, gdzie) => assert.deepEqual(Object.keys(obiekt).sort(), Object.keys(def.properties).sort(), gdzie);
  maPola(pelny, SCHEMAT, 'korzeń');
  maPola(pelny.pismo, SCHEMAT.properties.pismo, 'pismo');
  maPola(pelny.dokumenty[0], SCHEMAT.properties.dokumenty.items, 'dokumenty');
  maPola(pelny.osoby[0], SCHEMAT.properties.osoby.items, 'osoby');
  maPola(pelny.wezly[0].skladniki[0], SCHEMAT.$defs.zadanie.properties.skladniki.items, 'skladniki');
  maPola(pelny.wezly[0].fragment, SCHEMAT.$defs.fragment, 'fragment');
  maPola(pelny.wezly[1].zrodlo, SCHEMAT.$defs.regula.properties.zrodlo, 'zrodlo');
});

// Zmiany jednego przykładu: każda daje rozbiór, który ajv przyjmuje albo odrzuca; nasza kontrola ma orzec tak samo.
const PRZYPADKI = [
  ['bez zmian', (r) => r],
  ['fragment z cytatem i pozycjami', (r) => { r.wezly[0].fragment = { cytat: 'abc', od: 1, do: 4 }; return r; }],
  ['ujemna pozycja', (r) => { r.wezly[0].fragment = { od: -1 }; return r; }],
  ['nieznane pole we fragmencie', (r) => { r.wezly[0].fragment = { cytat: 'x', strona: 2 }; return r; }],
  ['nieznane pole w węźle', (r) => { r.wezly[1].pewnosc = 0.9; return r; }],
  ['pusta treść', (r) => { r.wezly[1].tresc = ''; return r; }],
  ['zły identyfikator', (r) => { r.wezly[1].id = 'W-1'; return r; }],
  ['przesłanki jako napis', (r) => { r.wezly[1].przeslanki = 'w-p1'; return r; }],
  ['zły status reguły', (r) => { r.wezly[1].status = 'pewna'; return r; }],
  ['reguła bez skutku', (r) => { delete r.wezly[1].skutek; return r; }],
  ['źródło reguły z datą', (r) => { r.wezly[1].zrodlo = { jednostka: 'art. 1', na_dzien: '2026-12-04' }; return r; }],
  ['źródło reguły ze złą datą', (r) => { r.wezly[1].zrodlo = { na_dzien: '4.12.2026' }; return r; }],
  ['atak bez typu', (r) => { delete r.wezly.find((w) => w.rodzaj === 'atak').typ; return r; }],
  ['wpływ na wynik jako napis', (r) => { r.wezly.find((w) => w.rodzaj === 'atak').wplyw_na_wynik = 'tak'; return r; }],
  ['nieznany rodzaj', (r) => { r.wezly[0].rodzaj = 'fakt'; return r; }],
  ['ocena bez dotyczy', (r) => { delete r.wezly.find((w) => w.rodzaj === 'ocena').dotyczy; return r; }],
  ['zła wersja', (r) => { r.wersja = '0.2'; return r; }],
  ['wersja jako liczba', (r) => { r.wersja = 0.1; return r; }],
  ['brak pisma', (r) => { delete r.pismo; return r; }],
  ['nieznane pole pisma', (r) => { r.pismo.autor = 'x'; return r; }],
  ['zła procedura', (r) => { r.pismo.procedura = 'gospodarcza'; return r; }],
  ['nieznany schemat', (r) => { r.pismo.schematy = ['kontrola', 'apelacyjny']; return r; }],
  ['zła rola dokumentu', (r) => { r.dokumenty[0].rola = 'sędzia'; return r; }],
  ['dokument bez roli', (r) => { delete r.dokumenty[0].rola; return r; }],
  ['nieznane pole na górze', (r) => { r.uwagi = 'x'; return r; }],
  ['węzeł nie jest obiektem', (r) => { r.wezly.push('x'); return r; }],
  ['żądanie z kwotą i składnikami', (r) => { Object.assign(r.wezly.find((w) => w.rodzaj === 'zadanie'), { kwota: '1 000 zł', skladniki: [{ opis: 'a', kwota: 1000 }] }); return r; }],
  ['składnik bez kwoty', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').skladniki = [{ opis: 'a' }]; return r; }],
  ['kwota jako obiekt', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').kwota = { zl: 1 }; return r; }],
  ['odesłanie ze złym typem', (r) => { r.wezly.push({ id: 'x1', rodzaj: 'odeslanie', cel: 'w-t1', typ: 'atak', tresc: 'x' }); return r; }],
  ['data wniesienia', (r) => { r.pismo.data_wniesienia = '2026-12-04'; return r; }],
  ['data wniesienia, której nie ma w kalendarzu', (r) => { r.pismo.data_wniesienia = '2026-02-30'; return r; }],
  ['data wniesienia w zapisie polskim', (r) => { r.pismo.data_wniesienia = '4 grudnia 2026 r.'; return r; }],
  ['osoby', (r) => { r.osoby = [{ id: 'powod', nazwa: 'Jan Kowalski', rola: 'powod' }, { id: 'pozwany', nazwa: 'Budex' }]; return r; }],
  ['osoba bez nazwy', (r) => { r.osoby = [{ id: 'powod' }]; return r; }],
  ['osoba z pustą nazwą', (r) => { r.osoby = [{ id: 'powod', nazwa: '' }]; return r; }],
  ['osoba z nieznanym polem', (r) => { r.osoby = [{ id: 'powod', nazwa: 'x', pesel: '1' }]; return r; }],
  ['osoby jako obiekt', (r) => { r.osoby = { powod: 'x' }; return r; }],
  ['żądanie: od kogo, odsetki, wymagalność, wniosek', (r) => { Object.assign(r.wezly.find((w) => w.rodzaj === 'zadanie'), { od_kogo: ['pozwany'], odsetki_od: '2026-03-02', data_wymagalnosci: '2026-03-01', wniosek: 'uchylenie_i_przekazanie' }); return r; }],
  ['żądanie: od kogo jako napis', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').od_kogo = 'pozwany'; return r; }],
  ['żądanie: nieznany wniosek', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').wniosek = 'uchylenie'; return r; }],
  ['żądanie: zła data odsetek', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').odsetki_od = '2026-13-01'; return r; }],
  ['składnik z datami', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').skladniki = [{ kwota: 1, odsetki_od: '2026-03-02', data_wymagalnosci: '2026-03-01' }]; return r; }],
  ['składnik ze złą datą', (r) => { r.wezly.find((w) => w.rodzaj === 'zadanie').skladniki = [{ kwota: 1, data_wymagalnosci: 'marzec' }]; return r; }],
  ['reguła: zobowiązany i wzorzec', (r) => { Object.assign(r.wezly[1], { zobowiazany: ['pozwany'], wzorzec: 'zaplata_z_umowy' }); return r; }],
  ['reguła: wzorzec o złym kształcie', (r) => { r.wezly[1].wzorzec = 'Art. 647 KC'; return r; }],
  ['przesłanka: odpowiada', (r) => { r.wezly.find((w) => w.rodzaj === 'przeslanka').odpowiada = ['umowa', 'wykonanie']; return r; }],
  ['przesłanka: odpowiada jako napis', (r) => { r.wezly.find((w) => w.rodzaj === 'przeslanka').odpowiada = 'umowa'; return r; }],
  ['twierdzenie: daty, zobowiązany, uprzedza', (r) => { Object.assign(r.wezly.find((w) => w.rodzaj === 'twierdzenie'), { zobowiazany: ['pozwany'], data_wymagalnosci: '2024-02-29', data_oddania: '2024-01-31', uprzedza: ['przedawnienie'] }); return r; }],
  ['twierdzenie: 29 lutego w roku zwykłym', (r) => { r.wezly.find((w) => w.rodzaj === 'twierdzenie').data_oddania = '2025-02-29'; return r; }],
  ['atak: uzasadnia i podstawa uchylenia', (r) => { Object.assign(r.wezly.find((w) => w.rodzaj === 'atak'), { uzasadnia: ['zmiana', 'uchylenie_i_przekazanie'], podstawa_uchylenia: 'nierozpoznanie_istoty_sprawy' }); return r; }],
  ['atak: nieznany rodzaj wniosku w uzasadnia', (r) => { r.wezly.find((w) => w.rodzaj === 'atak').uzasadnia = ['kasacja']; return r; }],
  ['atak: uzasadnia jako napis', (r) => { r.wezly.find((w) => w.rodzaj === 'atak').uzasadnia = 'zmiana'; return r; }],
  ['atak: nieznana podstawa uchylenia', (r) => { r.wezly.find((w) => w.rodzaj === 'atak').podstawa_uchylenia = 'razaca_niesprawiedliwosc'; return r; }],
  ['oparcie ze złym typem', (r) => { r.wezly.push({ id: 'x2', rodzaj: 'oparcie', typ: 'swiadek', tresc: 'x' }); return r; }],
];

test('kształt: orzeka tak samo jak ajv na schemacie', () => {
  for (const [opis, zmien] of PRZYPADKI) {
    const r = zmien(structuredClone(PRZYKLADY[0]));
    const ajvOk = ajvWaliduj(r);
    const nasze = sprawdzKsztalt(r);
    assert.equal(nasze.length === 0, ajvOk, `${opis}: ajv=${ajvOk}, nasze=${JSON.stringify(nasze)}`);
  }
  for (const p of PRZYKLADY) assert.deepEqual(sprawdzKsztalt(p), []);
});

test('kształt: błąd wskazuje węzeł i pole', () => {
  const r = structuredClone(PRZYKLADY[0]);
  r.wezly[1].pewnosc = 1;
  const [b] = sprawdzKsztalt(r);
  assert.equal(b.wezel, 'w-r1');
  assert.match(b.opis, /wezly\[1\] \(w-r1\)\.pewnosc: pole nieznane/);
  assert.deepEqual(sprawdzKsztalt(null).map((x) => x.kod), ['zly_ksztalt']);
});

test('porządki: wersja, pojedynczy identyfikator, typ i dokumenty z wejścia; treści nie zmieniają', () => {
  const r = { pismo: { id: 'pismo' }, wezly: [{ id: 'r', rodzaj: 'regula', tresc: 'x', przeslanki: 'p', skutek: 'z', zobowiazany: 'pozwany', fragment: { cytat: 'c', od: 'zero', do: -1 } }] };
  const ostrzezenia = uporzadkuj(r, { typ: 'pozew', dokumenty: [{ id: 'wyrok', rola: 'sad', tekst: 'pominięty' }] });
  assert.deepEqual(r, {
    wersja: '0.1',
    pismo: { id: 'pismo', typ: 'pozew' },
    dokumenty: [{ id: 'wyrok', rola: 'sad' }],
    wezly: [{ id: 'r', rodzaj: 'regula', tresc: 'x', przeslanki: ['p'], skutek: 'z', zobowiazany: ['pozwany'], fragment: { cytat: 'c' } }],
  });
  assert.equal(ostrzezenia.length, 1);
});
