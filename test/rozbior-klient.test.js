// Klient modelu na atrapie fetch. Prawdziwego dostawcy tu nie ma: sprawdzamy kształt zapytania
// (zgodny z OpenAI chat/completions) i obsługę odpowiedzi oraz błędów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzKlientaModelu, czasZKomunikatu, adresBezpieczny, BladModelu } from '../rozbior/klient-modelu.js';

/** Atrapa fetch: kolejka odpowiedzi { status, json, naglowki } albo Error (błąd sieci). */
function atrapa(kolejka) {
  const wywolania = [];
  const fetch = async (url, init) => {
    wywolania.push({ url, init, cialo: JSON.parse(init.body) });
    const o = kolejka.shift();
    if (!o) throw new Error('atrapa: brak kolejnej odpowiedzi');
    if (o instanceof Error) throw o;
    const status = o.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers(o.naglowki ?? {}),
      json: async () => { if (o.json === undefined) throw new SyntaxError('brak treści'); return o.json; },
    };
  };
  return { fetch, wywolania };
}
const odpowiedz = (tresc, extra = {}) => ({ json: { choices: [{ message: { content: tresc }, finish_reason: 'stop', ...extra }] } });

function klient(kolejka, opcje = {}) {
  const a = atrapa(kolejka);
  const czekania = [];
  const k = utworzKlientaModelu({ klucz: 'k-test', fetch: a.fetch, spij: async (ms) => { czekania.push(ms); }, ...opcje });
  return { k, ...a, czekania };
}

test('klient: zapytanie zgodne z OpenAI, domyślny Groq i model z S-ucham, tryb JSON', async () => {
  const { k, wywolania } = klient([odpowiedz('{"a":1}')]);
  const t = await k.zapytaj({ system: 'SYS', wiadomosci: [{ rola: 'user', tresc: 'pytanie' }, { rola: 'assistant', tresc: 'stara' }, { rola: 'user', tresc: 'popraw' }], json: true });
  assert.equal(t, '{"a":1}');
  const [w] = wywolania;
  assert.equal(w.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.equal(w.init.method, 'POST');
  assert.equal(w.init.headers.Authorization, 'Bearer k-test');
  assert.equal(w.cialo.model, 'openai/gpt-oss-120b');
  assert.equal(w.cialo.reasoning_effort, 'low');
  assert.equal(w.cialo.temperature, 0);
  assert.deepEqual(w.cialo.response_format, { type: 'json_object' });
  assert.deepEqual(w.cialo.messages.map((m) => [m.role, m.content]), [['system', 'SYS'], ['user', 'pytanie'], ['assistant', 'stara'], ['user', 'popraw']]);
});

test('klient: inny dostawca i model, bez trybu JSON; blok <think> jest usuwany', async () => {
  const { k, wywolania } = klient([odpowiedz('<think>rozważania</think>\nGotowe.')], { adres: 'https://example.org/v1/', model: 'gpt-4o-mini' });
  assert.equal(await k.zapytaj({ system: 'S', wiadomosci: [{ rola: 'user', tresc: 'x' }] }), 'Gotowe.');
  assert.equal(wywolania[0].url, 'https://example.org/v1/chat/completions');
  assert.equal(wywolania[0].cialo.response_format, undefined);
  assert.equal(wywolania[0].cialo.reasoning_effort, undefined);
});

test('klient: 401 daje polski komunikat o kluczu i nie ponawia', async () => {
  const { k, wywolania } = klient([{ status: 401, json: { error: { message: 'Invalid API Key' } } }]);
  await assert.rejects(k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e instanceof BladModelu && e.kod === 'klucz' && /odrzucił klucz API \(401\)/.test(e.message));
  assert.equal(wywolania.length, 1);
});

test('klient: 429 czeka według retry-after i ponawia, potem się udaje', async () => {
  const { k, wywolania, czekania } = klient([
    { status: 429, json: { error: { message: 'Rate limit reached' } }, naglowki: { 'retry-after': '7' } },
    { status: 429, json: { error: { message: 'Rate limit reached. Please try again in 1m2.5s' } } },
    odpowiedz('ok'),
  ]);
  const t = await k.zapytaj({ system: 'S', wiadomosci: [] });
  assert.equal(t, 'ok');
  assert.equal(wywolania.length, 3);
  assert.deepEqual(czekania, [8000, 63500]); // retry-after 7 s + 1; „1m2.5s” = 62,5 s + 1
});

test('klient: dzienny limit 429 i uparty limit 429 dają różne komunikaty', async () => {
  const dzienny = klient([{ status: 429, json: { error: { message: 'Rate limit reached for model on tokens per day (TPD)' } } }]);
  await assert.rejects(dzienny.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'limit_dzienny' && /dzienny limit/.test(e.message));
  assert.equal(dzienny.wywolania.length, 1);

  const uparty = klient(Array.from({ length: 3 }, () => ({ status: 429, json: {} })), { ponowienia429: 2 });
  await assert.rejects(uparty.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'limit' && /429/.test(e.message));
  assert.equal(uparty.wywolania.length, 3);
});

test('klient: błąd serwera jest ponawiany, a gdy trwa, kończy się komunikatem', async () => {
  const raz = klient([{ status: 503, json: {} }, odpowiedz('po awarii')]);
  assert.equal(await raz.k.zapytaj({ system: 'S', wiadomosci: [] }), 'po awarii');
  const zawsze = klient([{ status: 500 }, { status: 502 }, { status: 500 }]);
  await assert.rejects(zawsze.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'serwer' && /błąd 500/.test(e.message));
  assert.equal(zawsze.wywolania.length, 3);
});

test('klient: pusta i ucięta odpowiedź, brak sieci, nieznany model', async () => {
  await assert.rejects(klient([odpowiedz('   ')]).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'pusta' && /pustą odpowiedź/.test(e.message));
  await assert.rejects(klient([{ json: { choices: [] } }]).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'pusta');
  await assert.rejects(klient([odpowiedz('{"wersja":', { finish_reason: 'length' })]).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'ucieta');
  await assert.rejects(klient([new TypeError('fetch failed')]).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'siec' && /Brak połączenia/.test(e.message));
  await assert.rejects(klient([{ status: 404, json: { error: { message: 'model not found' } } }]).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'model');
});

test('klient: 400 na parametrach ponawia bez temperatury, reasoning_effort i trybu JSON', async () => {
  const { k, wywolania } = klient([{ status: 400, json: { error: { message: 'response_format is not supported' } } }, odpowiedz('{}')]);
  await k.zapytaj({ system: 'S', wiadomosci: [], json: true });
  assert.equal(wywolania.length, 2);
  assert.deepEqual(Object.keys(wywolania[1].cialo).sort(), ['messages', 'model']);
});

test('klient: klucz nie idzie pod adres http poza tym komputerem; brak klucza', async () => {
  await assert.rejects(klient([], { adres: 'http://example.org/v1' }).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'adres');
  await assert.rejects(klient([], { klucz: '' }).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'klucz' && /Brak klucza/.test(e.message));
  const lokalny = klient([odpowiedz('lokalnie')], { klucz: '', adres: 'http://localhost:11434/v1' });
  assert.equal(await lokalny.k.zapytaj({ system: 'S', wiadomosci: [] }), 'lokalnie');
  assert.equal(lokalny.wywolania[0].init.headers.Authorization, undefined);
  assert.equal(adresBezpieczny('https://user:pass@example.org'), false);
  assert.equal(czasZKomunikatu('Please try again in 2h3m'), 7380);
});
