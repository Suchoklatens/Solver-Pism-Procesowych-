// Różnica rund i zastrzeżenia raportu rundy w aplikacji (web/pojedynek.js) na kształcie z silnik/pojedynek.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pozycjeRoznicy, zastrzezeniaRundy, raportRundyMarkdown, ZASTRZEZENIE_PRZEMILCZANIA } from '../web/pojedynek.js';

const raport = {
  pismo: 'p3', autor: 'moja', kolejnosc: 3,
  perspektywy: {
    moja: { odpowiedzi: [{ wezel: 'p2__t1', tresc: 'Protokół zawiera uwagi', stan: 'przemilczane', przez: [] }], zarzuty: [{ wezel: 'p2__a2', tresc: 'Roboty wykonano wadliwie', stan: 'odparty' }], wady: [], stanSporu: [], doOdpowiedzi: [] },
    przeciwnik: { odpowiedzi: [], zarzuty: [], wady: [], stanSporu: [{ zadanie: 'p2__z1', tresc: 'Oddalenie powództwa', stan: 'otwarte' }], doOdpowiedzi: [] },
  },
  roznica: {
    pojawilo: [
      { rodzaj: 'stan', wezel: 'p2__t1', jest: 'przemilczane' },
      { rodzaj: 'wezel', wezel: 'p3__t2', tresc: 'Uwagi usunięto w lipcu' },
      { rodzaj: 'stan', wezel: 'p3__t2', jest: 'bez_odpowiedzi' },
      { rodzaj: 'usterka', kod: 'zbedny', wezly: ['p3__t2'], strona: 'moja', opis: 'Element niczego nie wspiera: „Uwagi usunięto w lipcu”.' },
      { rodzaj: 'usterka', kod: 'fakt_bez_oparcia', wezly: ['p2__t2'], strona: 'przeciwnik', opis: 'Twierdzenie bez oparcia. Brak dowodu.' },
    ],
    zniknelo: [{ rodzaj: 'stan', wezel: 'p1__t9', bylo: 'przemilczane' }],
    zmienilo: [{ wezel: 'p2__a2', bylo: 'bez_podstawy', jest: 'odparty' }],
  },
  zalozenia: [],
  zastrzezenia: ['Stan „przemilczane” jest prawdziwy tylko wtedy, gdy rozbiór pisma drugiej strony jest kompletny.'],
};

test('różnica rund: treści zamiast samych id, nowy węzeł razem ze stanem, usterka skrótem', () => {
  const p = pozycjeRoznicy(raport);
  assert.deepEqual(p.map((x) => x.jak), ['nowy stan', 'nowe', 'nowa usterka', 'nowa usterka', 'zmiana', 'zniknęło']);
  assert.equal(p[0].tekst, '„Protokół zawiera uwagi” (p2__t1): przemilczane');
  assert.equal(p[1].tekst, '„Uwagi usunięto w lipcu” (p3__t2): bez odpowiedzi');
  assert.equal(p[2].tekst, 'Element niczego nie wspiera: „Uwagi usunięto w lipcu” (moja strona)');
  assert.equal(p[3].tekst, 'Twierdzenie bez oparcia (przeciwnik)');
  assert.equal(p[4].tekst, '„Roboty wykonano wadliwie” (p2__a2): bez podstawy → odparty');
  assert.equal(p[5].tekst, 'p1__t9: przemilczane');
  assert.ok(!p.some((x) => /undefined|\?/.test(x.tekst)));
});

test('zastrzeżenie o „przemilczanych” tylko raz', () => {
  assert.deepEqual(zastrzezeniaRundy(raport), raport.zastrzezenia);
  assert.deepEqual(zastrzezeniaRundy({ zastrzezenia: ['Inne.'] }), [ZASTRZEZENIE_PRZEMILCZANIA, 'Inne.']);
  const md = raportRundyMarkdown(raport, { id: 's', pisma: [{ id: 'p3', strona: 'moja' }], strony: {} });
  assert.equal(md.match(/przemilczane” jest prawdziwy/g).length, 1);
  assert.match(md, /- Nowe: „Uwagi usunięto w lipcu” \(p3__t2\): bez odpowiedzi/);
});
