// Kontrole formalne: sprawdzFormalne, pola metryki, schemat metryki, parametry prawne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { sprawdzFormalne } from '../formalne/sprawdz.js';
import { POLA_METRYKI, TYPY_PISM } from '../formalne/pola.js';
import { PARAMETRY } from '../formalne/parametry.js';

const json = async (sciezka) => JSON.parse(await readFile(new URL(sciezka, import.meta.url), 'utf8'));
const kody = (w) => w.usterki.map((u) => `${u.waga}:${u.kod}`).sort();
const tylkoWazne = (w) => w.usterki.filter((u) => u.waga !== 'uwaga').map((u) => u.kod).sort();

const POZEW = {
  typ: 'pozew', procedura: 'cywilna', sad: 'Sąd Okręgowy (przykład)',
  oznaczenie_stron: true, oznaczenie_rodzaju_pisma: true, osnowa: true, fakty_i_dowody: true, podpis: true,
  zalaczniki_wymienione: true, zalaczniki_dolaczone: true,
  oznaczenie_przedmiotu_sporu: true, adresy_stron: true, identyfikator_powoda: true,
  pelnomocnik: true, pelnomocnictwo_dolaczone: true, pelnomocnik_zawodowy: true, numer_wpisu_pelnomocnika: true, adresy_przedstawicieli: true,
  forma_wniesienia: 'papierowa', odpisy: true,
  sprawa_majatkowa: true, przedmiot_kwota_pieniezna: true, wartosc_przedmiotu_sporu: 100000, rodzaj_sprawy: 'ogolna',
  mediacja_przed_pozwem: false, zwolnienie_od_kosztow: false, oplata_uiszczona: 5000,
  zadanie_okreslone: true, sprawa_o_zasadzenie: true, data_wymagalnosci: '2026-06-30', informacja_o_mediacji: true,
  data_wniesienia: '2026-12-04',
};

const APELACJA = {
  typ: 'apelacja', procedura: 'cywilna', sad: 'Sąd Okręgowy (przykład)', sygnatura: 'I C 1/26 (przykład)',
  oznaczenie_stron: true, oznaczenie_rodzaju_pisma: true, osnowa: true, fakty_i_dowody: true, podpis: true,
  zalaczniki_wymienione: true, zalaczniki_dolaczone: true,
  pelnomocnik: false, forma_wniesienia: 'elektroniczna',
  sprawa_majatkowa: true, przedmiot_kwota_pieniezna: true, wartosc_przedmiotu_zaskarzenia: 30000, rodzaj_sprawy: 'ogolna',
  zwolnienie_od_kosztow: false, oplata_uiszczona: 1500,
  oznaczenie_zaskarzonego_orzeczenia: true, zakres_zaskarzenia: 'calosc', zarzuty: true, uzasadnienie_zarzutow: true, wniosek_co_do_orzeczenia: true,
  data_doreczenia: '2026-12-10', przedluzony_termin_uzasadnienia: false, data_wniesienia: '2026-12-28',
};

// ---------------------------------------------------------------- a) elementy pisma

test('kompletny pozew: bez usterek, opłata 5% policzona', () => {
  const w = sprawdzFormalne({ metryka: POZEW });
  assert.deepEqual(w.usterki, []);
  assert.equal(w.wyliczenia.oplata.naleznaGrosze, 500000);
  assert.equal(w.wyliczenia.oplata.nalezna, '5 000,00 zł');
});

test('pozew bez podpisu i bez informacji o mediacji: dwie usterki z podstawą', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, podpis: false, informacja_o_mediacji: false } });
  assert.deepEqual(tylkoWazne(w), ['brak_informacja_o_mediacji', 'brak_podpis']);
  const podpis = w.usterki.find((u) => u.kod === 'brak_podpis');
  assert.equal(podpis.waga, 'usterka');
  assert.equal(podpis.zrodlo.jednostka, 'art. 126 § 1');
  assert.equal(podpis.zrodlo.status, 'sprawdzony_u_zrodla');
  assert.match(podpis.opis, /art\. 130 § 1/);
});

test('warunkowe wymogi dają ostrzeżenie, nie usterkę', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, identyfikator_powoda: false } });
  assert.deepEqual(kody(w), ['ostrzezenie:brak_identyfikator_powoda']);
  const p = sprawdzFormalne({ metryka: { typ: 'pismo_procesowe', pierwsze_pismo: false, sygnatura: 'X', fakty_i_dowody: false } });
  assert.ok(kody(p).includes('ostrzezenie:brak_fakty_i_dowody'));
});

test('pozew w sprawie majątkowej nie o kwotę: brak wartości przedmiotu sporu i daty wymagalności', () => {
  const m = { ...POZEW, przedmiot_kwota_pieniezna: false, data_wymagalnosci: undefined };
  delete m.wartosc_przedmiotu_sporu;
  const w = sprawdzFormalne({ metryka: m });
  assert.deepEqual(tylkoWazne(w), ['brak_daty_wymagalnosci', 'brak_wartosci_przedmiotu_sporu']);
});

test('załączniki wymienione, ale niedołączone; brak odpisów przy formie papierowej', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, zalaczniki_dolaczone: false, odpisy: false } });
  assert.deepEqual(tylkoWazne(w), ['brak_odpisy', 'brak_zalacznikow']);
  const e = sprawdzFormalne({ metryka: { ...POZEW, forma_wniesienia: 'elektroniczna', odpisy: false } });
  assert.deepEqual(tylkoWazne(e), []);
});

test('pełnomocnik: brak pełnomocnictwa i numeru wpisu; pełnomocnictwo złożone wcześniej wystarcza', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, pelnomocnictwo_dolaczone: false, numer_wpisu_pelnomocnika: false } });
  assert.deepEqual(tylkoWazne(w), ['brak_numer_wpisu_pelnomocnika', 'brak_pelnomocnictwa']);
  const ok = sprawdzFormalne({ metryka: { ...POZEW, pelnomocnictwo_dolaczone: false, pelnomocnictwo_wczesniej_zlozone: true } });
  assert.deepEqual(tylkoWazne(ok), []);
});

test('apelacja: dalsze pismo bez sygnatury, bez zakresu zaskarżenia i bez wniosku', () => {
  const w = sprawdzFormalne({ metryka: { ...APELACJA, sygnatura: '', zakres_zaskarzenia: 'nie_wskazano', wniosek_co_do_orzeczenia: false } });
  assert.deepEqual(tylkoWazne(w), ['brak_sygnatura', 'brak_wniosek_co_do_orzeczenia', 'brak_zakres_zaskarzenia']);
  assert.ok(w.usterki.find((u) => u.kod === 'brak_zakres_zaskarzenia').zrodlo.jednostka === 'art. 368 § 1');
});

test('apelacja w sprawie majątkowej bez wartości przedmiotu zaskarżenia', () => {
  const m = { ...APELACJA };
  delete m.wartosc_przedmiotu_zaskarzenia;
  assert.deepEqual(tylkoWazne(sprawdzFormalne({ metryka: m })), ['brak_wartosci_przedmiotu_zaskarzenia']);
});

test('zażalenie: wymogi z art. 394 § 3 KPC', () => {
  const w = sprawdzFormalne({ metryka: { typ: 'zazalenie', sygnatura: 'X', oznaczenie_zaskarzonego_orzeczenia: false, wniosek_co_do_orzeczenia: true, uzasadnienie_zarzutow: false } });
  assert.ok(tylkoWazne(w).includes('brak_oznaczenie_zaskarzonego_orzeczenia'));
  assert.ok(tylkoWazne(w).includes('brak_uzasadnienie_zarzutow'));
  assert.equal(w.usterki.find((u) => u.kod === 'brak_uzasadnienie_zarzutow').zrodlo.jednostka, 'art. 394 § 3');
});

test('pusta metryka: nic nie jest usterką, jest jedna uwaga o tym, czego nie sprawdzono', () => {
  const w = sprawdzFormalne({ typ: 'pozew', metryka: {} });
  assert.deepEqual(tylkoWazne(w), []);
  const u = w.usterki.find((x) => x.kod === 'nie_sprawdzono');
  assert.match(u.opis, /Podpis/);
});

test('procedura inna niż cywilna i nieznany typ', () => {
  assert.deepEqual(kody(sprawdzFormalne({ metryka: { procedura: 'karna', typ: 'pozew', podpis: false } })), ['uwaga:procedura_poza_zakresem']);
  const w = sprawdzFormalne({ typ: 'wniosek_o_zabezpieczenie', metryka: { podpis: false } });
  assert.ok(kody(w).includes('uwaga:typ_nieobslugiwany'));
  assert.ok(kody(w).includes('usterka:brak_podpis'));
});

// ---------------------------------------------------------------- b) opłata

test('opłata za niska: usterka z kwotą brakującą; za wysoka: tylko uwaga', () => {
  const nisko = sprawdzFormalne({ metryka: { ...POZEW, oplata_uiszczona: '4 999,99' } });
  const u = nisko.usterki.find((x) => x.kod === 'oplata_za_niska');
  assert.equal(u.waga, 'usterka');
  assert.match(u.opis, /Brakuje 0,01 zł/);
  assert.equal(u.zrodlo.parametr, 'uksc_13_2');
  const wysoko = sprawdzFormalne({ metryka: { ...POZEW, oplata_uiszczona: 6000 } });
  assert.deepEqual(kody(wysoko), ['uwaga:oplata_za_wysoka']);
});

test('apelacja: opłata od wartości przedmiotu zaskarżenia; nieopłacona apelacja wskazuje art. 373', () => {
  const w = sprawdzFormalne({ metryka: { ...APELACJA, oplata_uiszczona: 1000 } });
  assert.equal(w.wyliczenia.oplata.naleznaGrosze, 150000);
  assert.match(w.usterki.find((x) => x.kod === 'oplata_za_niska').opis, /art\. 373 § 1/);
});

test('wartość z groszami: ostrzeżenie i opłata od wartości zaokrąglonej', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, wartosc_przedmiotu_sporu: '20 000,01', oplata_uiszczona: 1001 } });
  assert.deepEqual(kody(w), ['ostrzezenie:wartosc_niezaokraglona']);
  assert.equal(w.wyliczenia.oplata.naleznaGrosze, 100100);
});

test('mediacja przed pozwem: ostrzeżenie o obniżeniu, bez usterki za niską opłatę', () => {
  const w = sprawdzFormalne({ metryka: { ...POZEW, mediacja_przed_pozwem: true, oplata_uiszczona: 4600 } });
  assert.deepEqual(kody(w), ['ostrzezenie:oplata_obnizona_mediacja']);
});

test('zwolnienie od kosztów i sprawa niemajątkowa: opłaty się nie porównuje', () => {
  assert.deepEqual(kody(sprawdzFormalne({ metryka: { ...POZEW, zwolnienie_od_kosztow: true, oplata_uiszczona: 0 } })), ['uwaga:oplata_nieliczona']);
  assert.deepEqual(kody(sprawdzFormalne({ metryka: { ...POZEW, sprawa_majatkowa: false } })), ['uwaga:oplata_nieliczona']);
});

// ---------------------------------------------------------------- c) termin

test('apelacja: koniec terminu po świętach Bożego Narodzenia; ostatni dzień jest w terminie', () => {
  const w = sprawdzFormalne({ metryka: APELACJA });
  assert.deepEqual(tylkoWazne(w), []);
  assert.equal(w.wyliczenia.termin.koniec, '2026-12-28');
  assert.equal(w.wyliczenia.termin.zachowany, true);
  assert.deepEqual(w.wyliczenia.termin.podstawa, ['kpc_369_1', 'kpc_165_1', 'kc_112', 'kc_115', 'dni_wolne']);
});

test('apelacja spóźniona o jeden dzień: usterka z art. 373 § 1', () => {
  const w = sprawdzFormalne({ metryka: { ...APELACJA, data_wniesienia: '2026-12-29' } });
  const u = w.usterki.find((x) => x.kod === 'termin_uchybiony');
  assert.equal(u.waga, 'usterka');
  assert.equal(u.zrodlo.jednostka, 'art. 373 § 1');
  assert.match(u.opis, /upłynął 2026-12-28 \(poniedziałek\)/);
  assert.match(u.opis, /przesunięty na 2026-12-28/);
});

test('apelacja przy przedłużonym terminie uzasadnienia: trzy tygodnie', () => {
  const w = sprawdzFormalne({ metryka: { ...APELACJA, przedluzony_termin_uzasadnienia: true, data_wniesienia: '2026-12-31' } });
  assert.equal(w.wyliczenia.termin.koniec, '2026-12-31');
  assert.equal(w.wyliczenia.termin.parametr, 'kpc_369_1_1');
  assert.deepEqual(tylkoWazne(w), []);
  const spozniona = sprawdzFormalne({ metryka: { ...APELACJA, przedluzony_termin_uzasadnienia: true, data_wniesienia: '2027-01-04' } });
  assert.ok(tylkoWazne(spozniona).includes('termin_uchybiony'));
});

test('zażalenie: tydzień; bez daty wniesienia termin upłynął przed wskazanym dniem albo upływa', () => {
  const m = { typ: 'zazalenie', sygnatura: 'X', data_doreczenia: '2026-12-04' };
  const po = sprawdzFormalne({ metryka: m, naDzien: '2026-12-14' });
  assert.equal(po.wyliczenia.termin.koniec, '2026-12-11');
  assert.ok(kody(po).includes('ostrzezenie:termin_uplynal'));
  const przed = sprawdzFormalne({ metryka: m, naDzien: '2026-12-11' });
  assert.ok(kody(przed).includes('uwaga:termin_uplywa'));
  const spoznione = sprawdzFormalne({ metryka: { ...m, data_wniesienia: '2026-12-14' } });
  assert.equal(spoznione.usterki.find((u) => u.kod === 'termin_uchybiony').zrodlo.jednostka, 'art. 167');
});

test('niepoprawna data doręczenia: ostrzeżenie zamiast wyjątku', () => {
  const w = sprawdzFormalne({ metryka: { ...APELACJA, data_doreczenia: '2026-02-30' } });
  assert.ok(kody(w).includes('ostrzezenie:zla_data'));
  assert.equal(w.wyliczenia.termin, undefined);
});

// ---------------------------------------------------------------- podpowiedzi z tekstu

test('tekst pisma daje wyłącznie uwagi', () => {
  const m = { ...POZEW, przedmiot_kwota_pieniezna: false, wartosc_przedmiotu_sporu: 50000, oplata_uiszczona: 2500 };
  const w = sprawdzFormalne({ metryka: m, tekst: 'Pozew o wydanie rzeczy. Wnoszę o …' });
  assert.deepEqual(kody(w), ['uwaga:tekst_bez_mediacji', 'uwaga:tekst_bez_wartosci', 'uwaga:tekst_bez_wymagalnosci']);
  const z = sprawdzFormalne({ metryka: m, tekst: 'Wartość przedmiotu sporu: 50 000 zł. Roszczenie wymagalne od … Strony nie podjęły mediacji, ponieważ …' });
  assert.deepEqual(kody(z), []);
});

// ---------------------------------------------------------------- pola, schemat, parametry

test('pola metryki i schemat metryki opisują te same pola', async () => {
  const schemat = await json('../schemat/metryka.schema.json');
  assert.deepEqual(Object.keys(schemat.properties).sort(), POLA_METRYKI.map((p) => p.id).sort());
  for (const p of POLA_METRYKI) {
    assert.ok(['tekst', 'kwota', 'data', 'tak_nie', 'wybor'].includes(p.rodzaj), p.id);
    assert.ok(p.dotyczy.length && p.dotyczy.every((t) => TYPY_PISM.includes(t)), p.id);
    if (p.rodzaj === 'wybor') assert.deepEqual(schemat.properties[p.id].enum, p.opcje, p.id);
  }
});

test('schemat metryki przyjmuje przykładowe metryki i odrzuca nieznane pole', async () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const waliduj = ajv.compile(await json('../schemat/metryka.schema.json'));
  assert.equal(waliduj(POZEW), true, JSON.stringify(waliduj.errors));
  assert.equal(waliduj(APELACJA), true, JSON.stringify(waliduj.errors));
  assert.equal(waliduj({ ...POZEW, pesel: '00000000000' }), false);
  assert.equal(waliduj({ ...POZEW, data_wniesienia: '04.12.2026' }), false);
});

test('parametry: każdy ma wartość, pełne źródło i dozwolony status; parametry.json jest kopią parametry.js', async () => {
  for (const [id, p] of Object.entries(PARAMETRY.parametry)) {
    assert.ok(p.wartosc !== undefined, id);
    assert.ok(['sprawdzony_u_zrodla', 'niezweryfikowany'].includes(p.status), id);
    assert.match(p.zrodlo.akt, /^DU\/\d{4}\/\d+$/, id);
    assert.ok(p.zrodlo.jednostka, id);
    assert.match(p.zrodlo.tekstJednolity, /^https:\/\/api\.sejm\.gov\.pl\/eli\/acts\/DU\/\d{4}\/\d+\/text\.pdf$/, id);
    assert.equal(p.zrodlo.sprawdzono, '2026-12-04', id);
    assert.ok(p.zrodlo.cytat.length > 20, id);
  }
  assert.deepEqual(await json('../formalne/parametry.json'), JSON.parse(JSON.stringify(PARAMETRY)), 'uruchom: node formalne/cli.js parametry');
});

test('każda usterka wskazuje istniejący parametr', () => {
  const metryki = [
    { ...POZEW, podpis: false, oplata_uiszczona: 1, pelnomocnictwo_dolaczone: false, mediacja_przed_pozwem: true },
    { ...APELACJA, data_wniesienia: '2027-02-01', sygnatura: '', oplata_uiszczona: 1 },
  ];
  for (const metryka of metryki) {
    for (const u of sprawdzFormalne({ metryka }).usterki) {
      if (u.zrodlo) assert.ok(PARAMETRY.parametry[u.zrodlo.parametr], `${u.kod} -> ${u.zrodlo.parametr}`);
      else assert.equal(u.waga === 'usterka' && u.kod !== 'nie_sprawdzono', false, u.kod);
    }
  }
});

test('moduły formalne/ (poza cli.js) nie importują modułów Node, więc działają w przeglądarce', async () => {
  for (const plik of (await readdir(new URL('../formalne/', import.meta.url))).filter((f) => f.endsWith('.js') && f !== 'cli.js')) {
    const kod = await readFile(new URL(`../formalne/${plik}`, import.meta.url), 'utf8');
    assert.doesNotMatch(kod, /from\s+['"]node:/, plik);
  }
});
