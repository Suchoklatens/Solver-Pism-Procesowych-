// Lista aktów, skróty i ustalanie aktu po tytule. Dane z API ELI zapisane 4 grudnia 2026 r. w test/fixtures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  AKTY, SKROTY, rozpoznajAkt, ustalAktZTytulu, rozbierzPowolanieUstawy, przedmiotTytulu, dopasowanieTytulu,
} from '../prawo/akty.js';
import { sparujPowolania, utworzKontrolePowolan } from '../prawo/kontrola-powolan.js';
import { utworzSprawdzanieStanu } from '../prawo/stan-tekstu.js';

const json = async (nazwa) => JSON.parse(await readFile(new URL(`./fixtures/${nazwa}`, import.meta.url), 'utf8'));

test('każdy akt z listy ma adres, datę i tytuł zgodne z API ELI', async () => {
  const { akty } = await json('akty-api.json');
  const wgEli = new Map(akty.map((a) => [a.ELI, a]));
  for (const akt of AKTY) {
    const api = wgEli.get(akt.eli);
    assert.ok(api, `${akt.eli} nie był sprawdzony w API`);
    assert.equal(api.announcementDate, akt.data, akt.eli);
    assert.equal(api.type, 'Ustawa', akt.eli);
    const nazwa = przedmiotTytulu(akt.nazwa.replace(/^Ustawa\s+/, ''));
    assert.ok(przedmiotTytulu(api.title).includes(nazwa), `${akt.eli}: „${api.title}” a „${akt.nazwa}”`);
  }
  assert.equal(new Set(AKTY.map((a) => a.eli)).size, AKTY.length);
  assert.equal(new Set(SKROTY).size, SKROTY.length, 'skróty muszą być jednoznaczne');
});

test('każdy skrót wskazuje swój akt, także skróty, które zaczynają się tak samo', () => {
  for (const akt of AKTY) for (const s of akt.skroty) assert.equal(rozpoznajAkt(s).eli, akt.eli, s);
  const pary = sparujPowolania('art. 5 k.p.k., art. 7 k.p.a., art. 3 k.k.w., art. 9 k.k.s., art. 24 k.p.w., art. 30 k.p. i art. 1 u.p.z.p. oraz art. 2 p.z.p.');
  assert.deepEqual(pary.map((p) => p.akt.eli), [
    'DU/1997/555', 'DU/1960/168', 'DU/1997/557', 'DU/1999/930', 'DU/2001/1148', 'DU/1974/141', 'DU/2003/717', 'DU/2019/2019',
  ]);
});

test('nazwy aktów w odmianie', () => {
  const pary = sparujPowolania([
    'art. 45 Konstytucji RP', 'art. 48 Prawa budowlanego', 'art. 2 Ordynacji podatkowej', 'art. 11 Prawa upadłościowego',
    'art. 13 ust. 1 ustawy o kosztach sądowych w sprawach cywilnych pozew podlega opłacie',
    'art. 24 Kodeksu postępowania w sprawach o wykroczenia', 'art. 3 Prawa o postępowaniu przed sądami administracyjnymi',
  ].join('\n'));
  assert.deepEqual(pary.map((p) => p.akt?.eli), ['DU/1997/483', 'DU/1994/414', 'DU/1997/926', 'DU/2003/535', 'DU/2005/1398', 'DU/2001/1148', 'DU/2002/1270']);
});

test('powołanie „ustawy z dnia … o …” z listy: data i tytuł muszą się zgadzać', () => {
  assert.deepEqual(rozbierzPowolanieUstawy('ustawy z dnia 28 lipca 2005 r. o kosztach sądowych w sprawach cywilnych'),
    { data: '2005-07-28', przedmiot: 'o kosztach sądowych w sprawach cywilnych' });
  assert.equal(rozpoznajAkt('ustawy z dnia 28 lipca 2005 r. o kosztach sądowych w sprawach cywilnych').eli, 'DU/2005/1398');
  assert.equal(rozpoznajAkt('ustawy z dnia 23 kwietnia 1964 r. – Kodeks cywilny').eli, 'DU/1964/93');
  assert.equal(rozpoznajAkt('ustawy z dnia 21 czerwca 2001 r. o ochronie praw lokatorów').eli, 'DU/2001/733'); // urwane na przecinku
  assert.equal(rozpoznajAkt('ustawy z dnia 29 lipca 2005 r. o kosztach sądowych w sprawach cywilnych'), null); // zła data
  assert.equal(rozpoznajAkt('ustawy z dnia 8 marca 2013 r. o czymś'), null);
  assert.equal(dopasowanieTytulu('o zmianie', 'o zmianie ustawy - kodeks'), null); // za krótki początek
});

test('akt spoza listy ustalany wyszukiwarką ELI po dacie aktu i tytule', async () => {
  const { items } = await json('eli/szukaj-2005-07-28-ustawy.json'); // /acts/search?date=2005-07-28&type=Ustawa
  const zapytania = [];
  const klient = { szukaj: async (p) => { zapytania.push(p); return p.date === '2005-07-28' ? items : []; } };

  const ppp = await ustalAktZTytulu('ustawy z dnia 28 lipca 2005 r. o partnerstwie publiczno-prywatnym', klient);
  assert.equal(ppp.akt.eli, 'DU/2005/1420');
  assert.deepEqual(zapytania[0], { date: '2005-07-28', type: 'Ustawa', limit: 500 });

  // dwa tytuły zaczynają się tak samo: wygrywa ten, który powołanie zawiera w całości
  assert.equal((await ustalAktZTytulu('ustawy z dnia 28 lipca 2005 r. o zmianie ustawy – Kodeks postępowania cywilnego', klient)).akt.eli, 'DU/2005/1478');
  assert.equal((await ustalAktZTytulu('ustawy z dnia 28 lipca 2005 r. o zmianie ustawy - Kodeks postępowania cywilnego oraz niektórych innych ustaw', klient)).akt.eli, 'DU/2005/1438');

  const nic = await ustalAktZTytulu('ustawy z dnia 28 lipca 2005 r. o lecznictwie zwierząt', klient);
  assert.equal(nic.akt, null);
  assert.match(nic.powod, /żadna ustawa z tą datą/);
  assert.ok(nic.kandydaci.some((k) => k.eli === 'DU/2005/1399')); // „o lecznictwie uzdrowiskowym…” ma wspólne słowo

  const innyDzien = await ustalAktZTytulu('ustawy z dnia 1 stycznia 2020 r. o przykładach', klient);
  assert.deepEqual([innyDzien.akt, innyDzien.powod], [null, 'wyszukiwarka ELI nie zna ustawy z tą datą']);

  const ileZapytan = zapytania.length;
  assert.equal((await ustalAktZTytulu('ustawy z dnia 28 lipca 2005 r. o kosztach sądowych w sprawach cywilnych', klient)).akt.eli, 'DU/2005/1398');
  assert.equal(zapytania.length, ileZapytan); // akt z listy bez zapytania
});

test('kontrola powołań ustala akt po tytule i podaje kandydatów, gdy wynik nie jest jednoznaczny', async () => {
  const { items } = await json('eli/szukaj-2005-07-28-ustawy.json');
  const dwa = [
    { ELI: 'DU/2030/1', title: 'Ustawa z dnia 1 lutego 2030 r. o przykładach', announcementDate: '2030-02-01' },
    { ELI: 'DU/2030/2', title: 'Ustawa z dnia 1 lutego 2030 r. o przykładach', announcementDate: '2030-02-01' },
  ];
  const klient = {
    szukaj: async (p) => (p.date === '2005-07-28' ? items : p.date === '2030-02-01' ? dwa : []),
    artykul: async (akt, numer) => ({ znaleziony: true, uchylony: false, artykul: `Art. ${numer}`, przeczytany: akt }),
  };
  const kontroluj = utworzKontrolePowolan({ klient, sprawdzStan: null });
  const wynik = await kontroluj([
    'Zgodnie z art. 2 ustawy z dnia 28 lipca 2005 r. o partnerstwie publiczno-prywatnym (Dz. U. z 2023 r. poz. 1637).',
    'Zob. art. 3 ustawy z dnia 1 lutego 2030 r. o przykładach.',
  ].join('\n'));
  assert.deepEqual(wynik.powolania[0].akt, { eli: 'DU/2005/1420', nazwa: 'Ustawa z dnia 28 lipca 2005 r. o partnerstwie publiczno-prywatnym', zTytulu: true });
  assert.deepEqual(wynik.usterki.map((u) => u.kod), ['tekst_jednolity_nieaktualny', 'akt_nieznany']);
  assert.match(wynik.usterki[1].opis, /kilka aktów z tą datą i tytułem; kandydaci: DU\/2030\/1 .*DU\/2030\/2/);
});

test('stan tekstu: nowelizacja ogłoszona tego samego dnia co tekst jednolity, na dalszej pozycji, jest po nim', async () => {
  // Układ z KPC: tekst jednolity Dz.U. 2026 poz. 468 i nowelizacja poz. 473, obie ogłoszone 7 kwietnia 2026 r.
  const meta = {
    'DU/2026/468': { ELI: 'DU/2026/468', title: 'Obwieszczenie … jednolitego tekstu ustawy - Kodeks postępowania cywilnego', promulgation: '2026-04-07',
      references: { 'Nowelizacje po tekście jednolitym': [{ id: 'DU/2026/473' }, { id: 'DU/2026/460' }, { id: 'DU/2026/830' }] } },
    'DU/2026/473': { promulgation: '2026-04-07', title: 'A' },
    'DU/2026/460': { promulgation: '2026-04-07', title: 'B' },
    'DU/2026/830': { promulgation: '2026-06-01', title: 'C' },
  };
  const { nowelizacjePo } = utworzSprawdzanieStanu({ meta: async (eli) => meta[eli] }, { przerwaMs: 0 });
  assert.deepEqual((await nowelizacjePo(meta['DU/2026/468'])).map((n) => n.eli), ['DU/2026/473', 'DU/2026/830']);
});
