// Brzmienie artykułu na dzień: reguły potwierdzania (metoda z legal-cite-pl, Apache-2.0; patrz prawo/na-dzien.js).
// Bez sieci: prawdziwy klient z prawo/eli.js dostaje fałszywy fetch z wymyśloną ustawą, dwoma tekstami jednolitymi
// i kilkoma nowelizacjami. Daty i treści są fikcyjne; sprawdzają logikę, nie prawo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzKlienta, listaTekstowJednolitych } from '../prawo/eli.js';
import {
  utworzBrzmienieNaDzien, takiSamTekst, zapowiedziPoDniu, fragmentNowelizacji, wymienia, uchyla, calosciowa,
} from '../prawo/na-dzien.js';

const API = 'https://api.sejm.gov.pl/eli';

function html(obwieszczenie, artykuly) {
  const czesc1 = obwieszczenie ? `<section id="part_1"><div class="part"><div>${obwieszczenie}</div></div></section>` : '';
  const arty = Object.entries(artykuly).map(([nr, tresc]) => {
    const [b, i] = nr.split('^');
    const id = `arti_${b}${i ? `_${i}` : ''}`;
    return `<div class="unit unit_arti pro-text false" id="${id}" data-id="${id}"><h3><B>Art.&nbsp;${b}${i ? `<sup>${i}</sup>` : ''}.</B></h3>`
      + `<div class="unit-inner"><div data-template="xText">${tresc}</div></div></div>`;
  }).join('\n');
  return `<!DOCTYPE html><html><body>${czesc1}<section id="part_2">${arty}</section></body></html>`;
}

/**
 * Ustawa DU/2000/10 (w życie 2000-06-01). Teksty jednolite: DU/2020/100 (stan na 2020-01-10)
 * i DU/2023/200 (stan na 2023-03-01 według ELI, 28 lutego 2023 według obwieszczenia).
 * Nowelizacje: 2019/50 (od 2019-06-01, w obu tekstach), 2021/30 (od 2021-07-01, zmienia art. 5),
 * 2022/40 (od 2022-02-01, dodaje art. 12), 2024/10 (od 2024-05-01, po obu tekstach).
 * `zWyprzedzeniem`: dodatkowo 2023/150, ogłoszona przed DU/2023/200, wchodzi w życie 2023-06-01, a tekst ją drukuje.
 */
function swiat({ zWyprzedzeniem = false } = {}) {
  const wykaz = [
    { id: 'DU/2019/50', date: '2019-06-01' }, { id: 'DU/2021/30', date: '2021-07-01' },
    { id: 'DU/2022/40', date: '2022-02-01' }, { id: 'DU/2024/10', date: '2024-05-01' },
  ];
  if (zWyprzedzeniem) wykaz.push({ id: 'DU/2023/150', date: '2023-06-01' });
  const meta = {
    'DU/2000/10': {
      ELI: 'DU/2000/10', title: 'Ustawa z dnia 1 marca 2000 r. o przykładach', entryIntoForce: '2000-06-01', promulgation: '2000-03-20',
      textHTML: true, status: 'akt posiada tekst jednolity', inForce: 'IN_FORCE',
      references: { 'Akty zmieniające': wykaz, 'Inf. o tekście jednolitym': [{ id: 'DU/2023/200' }, { id: 'DU/2020/100' }] },
    },
    'DU/2020/100': {
      ELI: 'DU/2020/100', title: 'Obwieszczenie Marszałka Sejmu w sprawie ogłoszenia jednolitego tekstu ustawy o przykładach',
      announcementDate: '2020-01-15', promulgation: '2020-02-01', legalStatusDate: '2020-01-10', textHTML: true,
      references: {
        'Tekst jednolity dla aktu': [{ id: 'DU/2000/10' }],
        'Nowelizacje po tekście jednolitym': [{ id: 'DU/2021/30', date: '2021-05-01' }, { id: 'DU/2022/40', date: '2021-12-01' }, { id: 'DU/2024/10', date: '2024-02-01' }],
      },
    },
    'DU/2023/200': {
      ELI: 'DU/2023/200', title: 'Obwieszczenie Marszałka Sejmu w sprawie ogłoszenia jednolitego tekstu ustawy o przykładach',
      announcementDate: '2023-03-05', promulgation: '2023-03-20', legalStatusDate: '2023-03-01', textHTML: true,
      references: { 'Tekst jednolity dla aktu': [{ id: 'DU/2000/10' }], 'Nowelizacje po tekście jednolitym': [{ id: 'DU/2024/10', date: '2024-02-01' }] },
    },
  };
  const teksty = {
    'DU/2000/10': html(null, { 3: 'Przepis trzeci.', 5: 'Termin wynosi 7 dni.', 7: 'Przepis bez zmian.' }),
    'DU/2020/100': html('ogłasza się jednolity tekst ustawy z uwzględnieniem stanu prawnego na dzień 10 stycznia 2020 r.',
      { 3: 'Przepis trzeci.', 5: 'Termin wynosi 14 dni.', 7: 'Przepis bez zmian.' }),
    'DU/2023/200': html('ogłasza się jednolity tekst ustawy z uwzględnieniem stanu prawnego na dzień 28 lutego 2023 r.',
      { 3: 'Przepis trzeci.', 5: 'Termin wynosi 30 dni.', 7: 'Przepis  bez zmian.', 12: 'Przepis dodany.' }),
  };
  const zadania = [];
  const fetch = async (url) => {
    const sciezka = url.replace(`${API}/acts/`, '');
    zadania.push(sciezka);
    const tekst = /^(.*)\/text\.html$/.exec(sciezka);
    if (tekst && teksty[tekst[1]]) return { ok: true, status: 200, text: async () => teksty[tekst[1]] };
    if (meta[sciezka]) return { ok: true, status: 200, json: async () => meta[sciezka] };
    return { ok: false, status: 404 };
  };
  const klient = utworzKlienta({ fetch, przerwaMs: 1 });
  return { klient, zadania, meta };
}

const dzis = () => '2026-12-04';

test('klient: lista tekstów jednolitych z datami i granica z obwieszczenia', async () => {
  const { klient, meta } = swiat();
  assert.deepEqual(listaTekstowJednolitych(meta['DU/2000/10']), ['DU/2020/100', 'DU/2023/200']);
  const { akt, wejscieWZycie, teksty } = await klient.tekstyJednolite('Dz. U. z 2023 r. poz. 200'); // tekst jednolity → akt
  assert.equal(akt, 'DU/2000/10');
  assert.equal(wejscieWZycie, '2000-06-01');
  assert.deepEqual(teksty.map((t) => [t.eli, t.obwieszczony, t.ogloszony, t.stanNaDzien]), [
    ['DU/2020/100', '2020-01-15', '2020-02-01', '2020-01-10'],
    ['DU/2023/200', '2023-03-05', '2023-03-20', '2023-03-01'],
  ]);
  assert.deepEqual(teksty[1].nowelizacjePo, [{ eli: 'DU/2024/10', data: '2024-02-01' }]);
  assert.deepEqual(await klient.granicaTekstu('DU/2023/200'), { stanNaDzien: '2023-02-28', ogloszonePrzed: null });
  // dokładnie wskazana pozycja: akt pierwotny bez przekierowania do najnowszego tekstu
  assert.deepEqual((await klient.artykul('DU/2000/10', '5', { dokladnie: true })).tekst, ['Art. 5. Termin wynosi 7 dni.']);
  assert.deepEqual((await klient.artykul('DU/2000/10', '5')).tekst, ['Art. 5. Termin wynosi 30 dni.']);
});

test('reguła 1: od tekstu jednolitego do dnia nie weszła w życie żadna zmiana', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2021-01-01');
  assert.equal(w.status, 'potwierdzone');
  assert.equal(w.regula, 1);
  assert.deepEqual(w.tekst, ['Art. 5. Termin wynosi 14 dni.']);
  assert.equal(w.zrodlo, `${API}/acts/DU/2020/100/text.html`);
  assert.match(w.podstawa, /Reguła 1/);
  assert.deepEqual(w.teksty.map((t) => [t.eli, t.stanNaDzien]), [['DU/2020/100', '2020-01-10']]);
  assert.ok(w.nowelizacje.every((n) => n.weszlaDoDnia === false));
});

test('reguła 1 na tekście pierwotnym, gdy przed dniem nie ma tekstu jednolitego', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2001-01-01');
  assert.deepEqual([w.status, w.regula, w.zrodlo], ['potwierdzone', 1, `${API}/acts/DU/2000/10/text.html`]);
  assert.deepEqual(w.tekst, ['Art. 5. Termin wynosi 7 dni.']);
  assert.ok(w.uwagi.some((u) => /tekst pierwotny/.test(u)));
});

test('reguła 1: artykułu nie było w tym dniu', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '12', '2021-01-01');
  assert.deepEqual([w.status, w.regula, w.tekst], ['brak_artykulu', 1, null]);
});

test('reguła 2: artykuł brzmi tak samo w tekście przed dniem i w następnym', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '7', '2021-09-01');
  assert.deepEqual([w.status, w.regula], ['potwierdzone', 2]);
  assert.deepEqual(w.tekst, ['Art. 7. Przepis bez zmian.']);
  assert.equal(w.zrodlo, `${API}/acts/DU/2020/100/text.html`);
  assert.deepEqual(w.teksty.map((t) => t.eli), ['DU/2020/100', 'DU/2023/200']);
});

test('reguła 3: wszystkie zmiany między tekstami weszły w życie do tego dnia', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2022-06-01');
  assert.deepEqual([w.status, w.regula], ['potwierdzone', 3]);
  assert.deepEqual(w.tekst, ['Art. 5. Termin wynosi 30 dni.']);
  assert.equal(w.zrodlo, `${API}/acts/DU/2023/200/text.html`);
  // obwieszczenie podaje 28 lutego, ELI 1 marca: przyjęta wcześniejsza data i uwaga
  assert.equal(w.teksty[1].stanNaDzien, '2023-02-28');
  assert.ok(w.uwagi.some((u) => /obwieszczenie podaje stan prawny na dzień 2023-02-28/.test(u)));
});

test('niepotwierdzone: zmiana weszła w życie, a nowszego tekstu jednolitego nie ma', async () => {
  const { klient } = swiat();
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2024-06-01');
  assert.equal(w.status, 'niepotwierdzone');
  assert.equal(w.regula, null);
  assert.equal(w.tekst, null);
  assert.equal(w.zrodlo, null);
  assert.match(w.podstawa, /Dz\. U\. z 2024 r\. poz\. 10 \(od 2024-05-01\)/);
  assert.match(w.podstawa, /nowszego tekstu jednolitego jeszcze nie ma/);
  // pokazuje to, co wie: brzmienie z tekstu przed dniem i nowelizację z datą
  assert.deepEqual(w.teksty[0].tekst, ['Art. 5. Termin wynosi 30 dni.']);
  const n = w.nowelizacje.find((x) => x.eli === 'DU/2024/10');
  assert.deepEqual([n.wMocyOd, n.weszlaDoDnia, n.wTekscie['DU/2023/200']], ['2024-05-01', true, false]);
});

test('niepotwierdzone: różne brzmienia przed i po, a zmiany z okresu wchodzą w życie po dniu', async () => {
  const { klient } = swiat();
  // 2021/30 (art. 5) obowiązuje od 2021-07-01, 2022/40 dopiero od 2022-02-01: ani reguła 1, ani 3
  const w = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2021-09-01');
  assert.equal(w.status, 'niepotwierdzone');
  assert.deepEqual(w.teksty.map((t) => t.tekst[0]), ['Art. 5. Termin wynosi 14 dni.', 'Art. 5. Termin wynosi 30 dni.']);
  assert.match(w.podstawa, /inne brzmienie/);
});

test('rozbieżne daty: przepis końcowy nowelizacji wcześniej niż wykaz ELI blokuje potwierdzenie', async () => {
  const { klient } = swiat();
  const sprawdzStan = async (eli) => {
    assert.equal(eli, 'DU/2020/100');
    return { amendments: [{ eli: 'DU/2021/30', in_force: '2021-06-01', eli_entry_into_force: '2021-07-01', title: 'Ustawa zmieniająca', how: 'test' }] };
  };
  const bez = await utworzBrzmienieNaDzien({ klient, dzis })('DU/2000/10', '5', '2021-06-15');
  assert.deepEqual([bez.status, bez.regula], ['potwierdzone', 1]);
  const z = await utworzBrzmienieNaDzien({ klient, sprawdzStan, dzis })('DU/2000/10', '5', '2021-06-15');
  assert.equal(z.status, 'niepotwierdzone');
  const n = z.nowelizacje.find((x) => x.eli === 'DU/2021/30');
  assert.deepEqual([n.wMocyOdWgWykazu, n.wMocyOdWgPrzepisu, n.weszlaDoDnia], ['2021-07-01', '2021-06-01', null]);
});

test('tekst drukujący zmianę z wyprzedzeniem nie potwierdza brzmienia przed jej wejściem w życie', async () => {
  const { klient } = swiat({ zWyprzedzeniem: true });
  const brzmienie = utworzBrzmienieNaDzien({ klient, dzis });
  const w = await brzmienie('DU/2000/10', '3', '2023-04-01');
  assert.equal(w.status, 'niepotwierdzone');
  assert.match(w.podstawa, /drukuje zmiany wchodzące w życie po tym dniu: Dz\. U\. z 2023 r\. poz\. 150/);
  // po wejściu tej zmiany w życie ten sam tekst już potwierdza
  assert.deepEqual([(await brzmienie('DU/2000/10', '3', '2023-07-01')).regula], [1]);
});

test('przed wejściem aktu w życie i błędy wejścia', async () => {
  const { klient } = swiat();
  const brzmienie = utworzBrzmienieNaDzien({ klient, dzis });
  const przed = await brzmienie('DU/2000/10', '5', '1999-01-01');
  assert.equal(przed.status, 'brak_artykulu');
  assert.match(przed.podstawa, /wszedł w życie 2000-06-01/);
  assert.equal((await brzmienie('DU/2000/10', '5', '01.01.2021')).status, 'blad');
  const nieznany = await brzmienie('DU/1999/1', '5', '2021-01-01');
  assert.equal(nieznany.status, 'blad');
  assert.match(nieznany.podstawa, /Nie ma tego u źródła/);
});

test('metadane i teksty są pobierane raz na wywołanie narzędzia', async () => {
  const { klient, zadania } = swiat();
  const brzmienie = utworzBrzmienieNaDzien({ klient, dzis });
  await brzmienie('DU/2000/10', '5', '2021-01-01');
  await brzmienie('DU/2000/10', '7', '2021-01-01');
  assert.equal(zadania.filter((z) => z === 'DU/2020/100/text.html').length, 1);
  assert.equal(zadania.filter((z) => z === 'DU/2023/200').length, 1);
});

test('porównanie brzmień, zapowiedzi w przypisach i wskazówki z treści nowelizacji', () => {
  assert.ok(takiSamTekst(['Art. 7. Przepis „bez” zmian.'], ['Art. 7.', 'Przepis "bez"  zmian.']));
  assert.ok(!takiSamTekst(['Art. 7. 14 dni.'], ['Art. 7. 30 dni.']));
  assert.deepEqual(zapowiedziPoDniu([['1)', 'Ze zmianą wprowadzoną przez art. 1 ustawy, która wchodzi w życie z dniem 1 stycznia 2027 r.']], '2026-12-04').map((z) => z.data), ['2027-01-01']);
  assert.deepEqual(zapowiedziPoDniu([['1)', 'W brzmieniu ustalonym przez art. 1 ustawy z dnia 5 maja 2020 r.']], '2026-12-04'), []);

  const nowelizacja = 'Art. 1. W ustawie z dnia 17 listopada\n1964 r. – Kodeks postępowania cywilnego wprowadza się następujące zmiany: 1) w art. 187 § 1 otrzymuje brzmienie: „§ 1. Pozew …”; '
    + '2) uchyla się art. 505²; 3) w art. 78 uchyla się § 2; 4) art. 130–132 otrzymują brzmienie: „Art. 5a. Przepis cytowany”. Art. 2. W ustawie z dnia 28 lipca 2005 r. o kosztach zmienia się art. 13.';
  const fragment = fragmentNowelizacji(nowelizacja, '17 listopada 1964 r.');
  assert.ok(fragment.includes('Art. 5a. Przepis cytowany')); // „Art. 5a.” w cudzysłowie nie kończy fragmentu
  assert.ok(!fragment.includes('kosztach'));
  assert.equal(wymienia(fragment, '187', null), true);
  assert.equal(wymienia(fragment, '18', null), false);
  assert.equal(wymienia(fragment, '131', null), true); // zakres art. 130–132
  assert.equal(wymienia(fragment, '13', null), false); // art. 13 należy do innej ustawy
  assert.equal(uchyla(fragment, '505', '2'), true);
  assert.equal(uchyla(fragment, '78', null), false); // uchylony tylko § 2
  assert.equal(calosciowa(fragment), false);
  assert.equal(calosciowa('w całej ustawie wyrazy „sąd” zastępuje się wyrazami'), true);
  assert.equal(fragmentNowelizacji(nowelizacja, '1 stycznia 1990 r.'), null);
});

// Prawdziwe metadane KPC z API ELI (zapisane 4 grudnia 2026 r. w test/fixtures/eli): akt DU/1964/296 z wykazem
// zmian i tekst jednolity Dz.U. 2026 poz. 468. Treść artykułu jest zmyślona, bo test sprawdza tylko daty.
// Granica z obwieszczenia (24 marca 2026 r.) to odczyt z PDF tego tekstu z próby na żywo tego samego dnia.
test('KPC na prawdziwych metadanych: przed 2026-07-08 potwierdzone, po niepotwierdzone', async () => {
  const { readFile } = await import('node:fs/promises');
  const { opisTekstuZMeta } = await import('../prawo/eli.js');
  const meta = async (eli) => JSON.parse(await readFile(new URL(`./fixtures/eli/${eli.replaceAll('/', '_')}.json`, import.meta.url), 'utf8'));
  const czytane = [];
  const klient = {
    aktPierwotny: async (akt) => ({ eli: akt, meta: await meta(akt), przekierowanie: null }),
    opisTekstu: async (eli) => opisTekstuZMeta(eli, await meta(eli)),
    artykul: async (eli, numer) => {
      czytane.push(eli);
      if (eli !== 'DU/2026/468') throw new Error(`nieoczekiwany tekst ${eli}`);
      return { znaleziony: true, uchylony: false, tekst: [`Art. ${numer}. Treść.`], przypisy: [], zrodlo: `${API}/acts/${eli}/text.pdf`, format: 'pdf' };
    },
    granicaTekstu: async () => ({ stanNaDzien: '2026-03-24', ogloszonePrzed: null }),
  };
  const brzmienie = utworzBrzmienieNaDzien({ klient, dzis });

  const po = await brzmienie('DU/1964/296', '460', '2026-08-01');
  assert.equal(po.status, 'niepotwierdzone');
  assert.match(po.podstawa, /nie obejmuje: Dz\. U\. z 2026 r\. poz\. 830 \(od 2026-07-08\), Dz\. U\. z 2026 r\. poz\. 473 \(od 2026-07-08\)/);
  assert.deepEqual(po.nowelizacje.filter((n) => n.weszlaDoDnia).map((n) => n.eli), ['DU/2026/26', 'DU/2026/473', 'DU/2026/830']);
  // poz. 1608 nie stoi na liście „Nowelizacje po tekście jednolitym”, ale jest ogłoszona po tekście, więc go nie dotyczy
  assert.equal(po.nowelizacje.find((n) => n.eli === 'DU/2026/1608').wTekscie['DU/2026/468'], false);

  const przed = await brzmienie('DU/1964/296', '460', '2026-06-01');
  assert.deepEqual([przed.status, przed.regula, przed.zrodlo], ['potwierdzone', 1, `${API}/acts/DU/2026/468/text.pdf`]);
  assert.equal(przed.teksty[0].stanNaDzien, '2026-03-24');

  // poz. 26 jest w tekście jednolitym, a wchodzi w życie 2026-04-13: przed tym dniem tekst drukuje ją z wyprzedzeniem
  const wczesniej = await brzmienie('DU/1964/296', '460', '2026-04-01');
  assert.equal(wczesniej.status, 'niepotwierdzone');
  assert.match(wczesniej.podstawa, /drukuje zmiany wchodzące w życie po tym dniu: Dz\. U\. z 2026 r\. poz\. 26 \(od 2026-04-13\)/);
  assert.ok(czytane.every((e) => e === 'DU/2026/468'));
});

test('wskazówka z prawdziwej nowelizacji: Dz.U. 2026 poz. 473 zmienia w KPC art. 460, a nie art. 187', async () => {
  // tekst z danych testowych stillaw (third_party/stillaw/tests/fixtures/texts); KPC wymienia już art. 1 tej ustawy,
  // w zmianach ustawy o Państwowej Inspekcji Pracy, więc fragment musi zaczynać się od „Art. 2. W ustawie z dnia …”
  const { readFile } = await import('node:fs/promises');
  const tekst = await readFile(new URL('../third_party/stillaw/tests/fixtures/texts/DU_2026_473.txt', import.meta.url), 'utf8');
  const fragment = fragmentNowelizacji(tekst, '17 listopada 1964 r.');
  assert.match(fragment, /^Art\. 2\. W ustawie z dnia 17 listopada 1964 r\./);
  assert.equal(wymienia(fragment, '460', null), true);
  assert.equal(wymienia(fragment, '461', null), true);
  assert.equal(wymienia(fragment, '187', null), false);
  assert.equal(uchyla(fragment, '460', null), false);
});
