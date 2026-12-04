// Narzędzia do porównania „solver kontra sam model”, na atrapie modelu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ocenSamymModelem, zestawienie, wspolnyCytat, POLECENIE_SAM_MODEL } from '../rozbior/sam-model.js';

const APELACJA = await readFile(new URL('./fixtures/rozbior/apelacja.txt', import.meta.url), 'utf8');
const WYROK = await readFile(new URL('./fixtures/rozbior/wyrok.txt', import.meta.url), 'utf8');

function atrapaModelu(odpowiedzi) {
  const zapytania = [];
  return { zapytania, async zapytaj(z) { zapytania.push(z); return odpowiedzi.shift(); } };
}

test('sam model: usterki z cytatami; cytat spoza tekstu jest odrzucany, nie poprawiany', async () => {
  const model = atrapaModelu([
    'Nieczytelne',
    `\`\`\`json\n${JSON.stringify({ usterki: [
      { opis: 'Zarzut nie wskazuje wpływu uchybienia na wynik.', waga: 'ostrzezenie', cytat: 'sąd pominął protokół odbioru złożony do akt' },
      { opis: 'Wyrok stoi także na braku kosztorysu.', waga: 'usterka', cytat: 'Powód nie przedstawił kosztorysu powykonawczego' },
      { opis: 'Pismo jest za krótkie.', waga: 'krytyczna', cytat: 'Tego zdania nie ma w piśmie' },
      { opis: '', waga: 'uwaga' },
    ] })}\n\`\`\``,
  ]);
  const usterki = await ocenSamymModelem({ tekst: APELACJA, dokumenty: [{ id: 'wyrok', rola: 'sad', tekst: WYROK }], klientModelu: model });
  assert.deepEqual(usterki, [
    { opis: 'Zarzut nie wskazuje wpływu uchybienia na wynik.', waga: 'ostrzezenie', cytat: 'sąd pominął protokół odbioru złożony do akt' },
    { opis: 'Wyrok stoi także na braku kosztorysu.', waga: 'usterka', cytat: 'Powód nie przedstawił kosztorysu powykonawczego' },
    { opis: 'Pismo jest za krótkie.', waga: 'uwaga', cytat: null, cytatModelu: 'Tego zdania nie ma w piśmie' },
  ]);
  assert.equal(model.zapytania.length, 2);
  assert.equal(model.zapytania[0].system, POLECENIE_SAM_MODEL);
  assert.match(model.zapytania[0].wiadomosci[0].tresc, /TEKST DOKUMENTU \(id: wyrok/);
  assert.match(POLECENIE_SAM_MODEL, /wpływu na wynik/);
});

test('sam model: dwie nieczytelne odpowiedzi kończą się błędem', async () => {
  await assert.rejects(ocenSamymModelem({ tekst: APELACJA, klientModelu: atrapaModelu(['x', '{"inne": 1}']) }), /nie zwrócił czytelnej listy usterek/);
});

const ROZBIOR = {
  wezly: [
    { id: 'a-a1', fragment: { cytat: 'sąd pominął protokół odbioru złożony do akt' } },
    { id: 'a-z1', fragment: { cytat: 'wnoszę o zmianę wyroku i zasądzenie od pozwanego dochodzonej kwoty' } },
    { id: 'w-r2', fragment: { cytat: 'powód musi wykazać wysokość dochodzonego wynagrodzenia' } },
    { id: 'w-roz', fragment: { cytat: 'Sąd Rejonowy oddala powództwo' } },
  ],
};
const SOLVER = [
  { waga: 'ostrzezenie', kod: 'brak_wplywu', wezly: ['a-a1'], opis: 'Zarzut „Sąd pominął protokół” nie wskazuje wpływu.' },
  { waga: 'usterka', kod: 'nie_obala', wezly: ['a-z1', 'w-roz', 'w-r2'], opis: 'Żądanie nie wynika z zarzutów.' },
];

test('zestawienie: „oba” tylko przy jednoznacznym wspólnym cytacie; reszta osobno; markdown do oznaczenia', () => {
  const model = [
    { opis: 'Brak wskazania wpływu uchybienia.', waga: 'ostrzezenie', cytat: 'pominął protokół odbioru złożony do akt' },
    { opis: 'Brak wniosku dowodowego o biegłego.', waga: 'uwaga', cytat: null, cytatModelu: 'wnoszę o biegłego' },
  ];
  const { wiersze, markdown } = zestawienie(SOLVER, model, { rozbior: ROZBIOR });
  assert.deepEqual(wiersze.map((w) => [w.zrodlo, w.potwierdzona]), [['oba', null], ['solver', null], ['model', null]]);
  assert.match(wiersze[0].opis, /^Solver: .* Model: Brak wskazania/);
  assert.match(wiersze[0].dopasowanie, /wspólny cytat/);
  assert.match(wiersze[2].dopasowanie, /cytatu modelu nie ma w tekście/);
  assert.match(markdown, /Tylko solver: 1\. Tylko model: 1\. Oba \(wspólny cytat\): 1\./);
  assert.match(markdown, /\| Nr \| Źródło \| Waga \| Opis \| Cytat \| Dopasowanie \| Potwierdzona \|/);
  assert.equal(markdown.trim().split('\n').filter((l) => /^\| \d+ \|/.test(l)).length, 3);
});

test('zestawienie: w razie wątpliwości osobne wiersze (dwie usterki modelu, ten sam cytat; za krótki cytat)', () => {
  const model = [
    { opis: 'Pierwsza.', waga: 'uwaga', cytat: 'sąd pominął protokół odbioru' },
    { opis: 'Druga | z kreską\ni nową linią.', waga: 'uwaga', cytat: 'protokół odbioru złożony do akt' },
    { opis: 'Za krótki cytat.', waga: 'uwaga', cytat: 'Sąd Rejonowy' },
  ];
  const { wiersze, markdown } = zestawienie(SOLVER, model, { rozbior: ROZBIOR });
  assert.deepEqual(wiersze.map((w) => w.zrodlo), ['solver', 'solver', 'model', 'model', 'model']);
  assert.match(wiersze[0].dopasowanie, /niejednoznaczne/);
  assert.match(wiersze[2].dopasowanie, /niejednoznaczne/);
  assert.ok(markdown.includes('Druga \\| z kreską i nową linią.'));
  assert.equal(wspolnyCytat('Sąd Rejonowy', 'Sąd Rejonowy oddala powództwo'), false);
  assert.equal(wspolnyCytat('Sąd  Rejonowy oddala\npowództwo', 'Sąd Rejonowy oddala powództwo.'), true);
});

test('zestawienie: bez rozbioru dopasowuje po polu cytaty usterki solvera; puste listy', () => {
  const { wiersze } = zestawienie([{ waga: 'usterka', kod: 'x', wezly: [], opis: 'A', cytaty: ['Powód nie przedstawił kosztorysu powykonawczego'] }], [{ opis: 'B', waga: 'usterka', cytat: 'nie przedstawił kosztorysu powykonawczego' }]);
  assert.deepEqual(wiersze.map((w) => w.zrodlo), ['oba']);
  assert.deepEqual(zestawienie([], []).wiersze, []);
});
