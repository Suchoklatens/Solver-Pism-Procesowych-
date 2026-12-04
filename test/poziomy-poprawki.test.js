// Każdy kod usterki, który może zwrócić silnik, ma poprawkę: zbudowaną z kodu,
// odwołującą się do węzłów rozbioru albo do konkretnych liczb i dat.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sprawdzPismo } from '../silnik/node.js';
import { KODY_USTEREK } from '../silnik/wynik.js';

const wczytaj = async (nazwa) => JSON.parse(await readFile(new URL(`../przyklady/${nazwa}.json`, import.meta.url), 'utf8'));
const bez = (rozbior, ...ids) => ({ ...rozbior, wezly: rozbior.wezly.filter((w) => !ids.includes(w.id)) });
const zmien = (rozbior, id, zmiana) => ({ ...rozbior, wezly: rozbior.wezly.map((w) => (w.id === id ? { ...w, ...zmiana } : w)) });
const dodaj = (rozbior, ...nowe) => ({ ...rozbior, wezly: [...rozbior.wezly, ...nowe] });

async function rozbiory() {
  const apelacja = await wczytaj('apelacja');
  const pozew = await wczytaj('pozew');
  const odpowiedz = await wczytaj('odpowiedz-na-pozew');
  const zInwestorem = { ...pozew, osoby: [...pozew.osoby, { id: 'inwestor', nazwa: 'Inwestor' }] };
  const z1 = pozew.wezly.find((w) => w.id === 'p-z1');
  return [
    apelacja, pozew, odpowiedz,
    bez(apelacja, 'w-r1', 'w-p1', 'w-t1', 'w-r2', 'w-p2', 'w-t2', 'a-a1', 'a-t1', 'a-o1', 'a-oc1'),
    bez(apelacja, 'a-t1', 'a-o1', 'a-oc1'),
    dodaj(apelacja,
      { id: 'w-t9', rodzaj: 'twierdzenie', dokument: 'wyrok', tresc: 'Strony prowadziły korespondencję mailową' },
      { id: 'a-a9', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'w-t9', tresc: 'Strony nie prowadziły korespondencji mailowej' }),
    zmien(zmien(apelacja, 'a-z1', { wniosek: 'uchylenie_i_przekazanie' }), 'a-a1', { uzasadnia: ['zmiana', 'uchylenie_i_odrzucenie_lub_umorzenie'] }),
    zmien(apelacja, 'a-a1', { uzasadnia: ['uchylenie_i_przekazanie'] }),
    zmien(pozew, 'p-z2', { ewentualne_wobec: undefined }),
    zmien({ ...pozew, dokumenty: [{ id: 'stare', rola: 'wlasne' }] }, 'p-t1', { wyklucza: ['s-t1'] }),
    zmien(pozew, 'p-r2', { status: 'niezweryfikowana' }),
    zmien(pozew, 'p-z1', { skladniki: [{ ...z1.skladniki[0], odsetki_od: '2026-03-01' }, { ...z1.skladniki[1], odsetki_od: '2026-04-30' }] }),
    zmien(zInwestorem, 'p-z1', { od_kogo: ['inwestor'] }),
    zmien(zInwestorem, 'p-z1', { od_kogo: ['pozwany', 'inwestor'] }),
    dodaj(zmien(pozew, 'p-r1', { przeslanki: ['p-p1', 'p-p2', 'p-p3', 'p-p4', 'p-p8', 'p-p9'] }),
      { id: 'p-p8', rodzaj: 'przeslanka', tresc: 'Pozwany nie zapłacił', odpowiada: ['brak_zaplaty'] },
      { id: 'p-t8', rodzaj: 'twierdzenie', tresc: 'Pozwany nie zapłacił żadnej z faktur', spelnia: ['p-p8'] },
      { id: 'p-p9', rodzaj: 'przeslanka', tresc: 'Pozwany jest przedsiębiorcą' },
      { id: 'p-t9', rodzaj: 'twierdzenie', tresc: 'Pozwany prowadzi działalność gospodarczą', spelnia: ['p-p9'] },
      { id: 'p-t22', rodzaj: 'twierdzenie', tresc: 'Pozwany nie zgłaszał wad', uprzedza: ['wady_ukryte'] }),
    zmien(pozew, 'p-r1', { wzorzec: 'nie_ma_takiej' }),
    zmien(pozew, 'p-o2', { typ: 'brak_zaprzeczenia' }),
    zmien(pozew, 'p-o2', { typ: 'domniemanie' }),
    { ...pozew, pismo: { ...pozew.pismo, data_wniesienia: '2033-02-01' } },
    { ...pozew, pismo: { ...pozew.pismo, data_wniesienia: '2029-06-01' } },
    // obrona orzeczenia: zarzut apelacji bez odpowiedzi (nie_odpiera)
    {
      wersja: '0.1', pismo: { id: 'odp' },
      dokumenty: [{ id: 'wyrok', rola: 'sad' }, { id: 'apel', rola: 'przeciwnik' }],
      wezly: [
        { id: 'w-roz', rodzaj: 'rozstrzygniecie', dokument: 'wyrok', tresc: 'Zasądzono wynagrodzenie' },
        { id: 'w-r', rodzaj: 'regula', dokument: 'wyrok', tresc: 'Wynagrodzenie należy się za odebrane roboty', przeslanki: ['w-p'], skutek: 'w-roz' },
        { id: 'w-p', rodzaj: 'przeslanka', dokument: 'wyrok', tresc: 'Roboty odebrano' },
        { id: 'ap-z', rodzaj: 'zadanie', dokument: 'apel', tresc: 'Zmiana wyroku', przeciw: 'w-roz' },
        { id: 'ap-a', rodzaj: 'atak', dokument: 'apel', typ: 'zarzut', cel: 'w-p', tresc: 'Odbiór był częściowy' },
        { id: 'ap-a2', rodzaj: 'atak', dokument: 'apel', typ: 'zarzut', cel: 'w-r', tresc: 'Umowa przewidywała płatność po odbiorze końcowym' },
        { id: 'o-z', rodzaj: 'zadanie', tresc: 'Oddalenie apelacji', przeciw: 'ap-z' },
        { id: 'o-a', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'ap-a', tresc: 'Odbiór był końcowy' },
      ],
    },
    // warunek dopuszczalności bez faktu (warunek_niespelniony)
    dodaj(apelacja,
      { id: 'x-r', rodzaj: 'regula', rola: 'dopuszczalnosc', tresc: 'Apelacja jest dopuszczalna, gdy wniesiono ją w terminie', przeslanki: ['x-p'], skutek: 'a-z1' },
      { id: 'x-p', rodzaj: 'przeslanka', tresc: 'Apelację wniesiono w terminie' }),
  ].map((r) => (r.dokumenty?.some((d) => d.id === 'stare')
    ? dodaj(r, { id: 's-t1', rodzaj: 'twierdzenie', dokument: 'stare', tresc: 'Strony nie zawarły pisemnej umowy' })
    : r));
}

test('każda usterka ma poprawkę, a każdy kod usterki pojawia się w zestawie rozbiorów', async () => {
  const widziane = new Set();
  for (const r of await rozbiory()) {
    const wynik = await sprawdzPismo(r);
    assert.equal(wynik.poprawny, true, JSON.stringify(wynik.bledy));
    for (const u of wynik.usterki) {
      widziane.add(u.kod);
      assert.equal(typeof u.poprawka, 'string', u.kod);
      assert.ok(u.poprawka.length > 20, `${u.kod}: ${u.poprawka}`);
      assert.ok(u.poprawka !== u.opis, u.kod);
      assert.ok(KODY_USTEREK.includes(u.kod), `kod spoza listy KODY_USTEREK: ${u.kod}`);
    }
  }
  assert.deepEqual(KODY_USTEREK.filter((k) => !widziane.has(k)), []);
});

test('poprawki odwołują się do węzłów i liczb', async () => {
  const pozew = await wczytaj('pozew');
  const wynik = await sprawdzPismo(pozew);
  const p = (kod) => wynik.usterki.find((u) => u.kod === kod).poprawka;
  assert.match(p('przeslanka_bez_faktu'), /przesłankę „Roboty zostały odebrane”/);
  assert.match(p('fakt_bez_oparcia'), /„Termin płatności faktur upłynął”/);
  assert.match(p('kwota_niezgodna'), /100 000,00 zł.*90 000,00 zł.*10 000,00 zł/);
  const apel = await sprawdzPismo(await wczytaj('apelacja'));
  assert.match(apel.usterki.find((u) => u.kod === 'nie_obala').poprawka, /podstawie „Powód musi wykazać wysokość dochodzonego wynagrodzenia”/);
});
