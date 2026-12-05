// Klient modelu na atrapie fetch. Prawdziwego dostawcy tu nie ma: sprawdzamy kształt zapytania
// (zgodny z OpenAI chat/completions) i obsługę odpowiedzi oraz błędów.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { utworzKlientaModelu, czasZKomunikatu, adresBezpieczny, BladModelu, DOSTAWCY, czyLokalny, MODEL_OLLAMA } from '../rozbior/klient-modelu.js';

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
      body: o.strumien ? new Blob(o.strumien).stream() : null,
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

// ---------------------------------------------------------------- model lokalny (Ollama) i ścieżka bez klucza

test('dostawcy: Ollama lokalnie bez klucza, Groq z kluczem, własny; czyLokalny', () => {
  assert.deepEqual(DOSTAWCY.map((d) => [d.id, d.lokalny, d.wymagaKlucza]), [['ollama', true, false], ['gemini', false, true], ['groq', false, true], ['mistral-eu', false, true], ['wlasny', false, false]]);
  const ollama = DOSTAWCY[0];
  assert.equal(ollama.nazwa, 'Lokalnie (Ollama, na tym komputerze)');
  assert.equal(ollama.adres, 'http://localhost:11434/v1');
  assert.equal(ollama.model, 'SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M');
  assert.equal(MODEL_OLLAMA, ollama.model);
  assert.match(ollama.uwagi, /6,7 GB/);
  assert.match(ollama.uwagi, /16 GB pamięci/);
  const mistral = DOSTAWCY.find((d) => d.id === 'mistral-eu');
  assert.equal(mistral.adres, 'https://api.eu.mistral.ai/v1');
  assert.equal(mistral.model, 'mistral-large-latest');
  assert.match(mistral.uwagi, /Admin → Privacy/);
  assert.match(mistral.uwagi, /na wniosek/);
  assert.match(mistral.uwagi, /^Płatny/);
  const gemini = DOSTAWCY.find((d) => d.id === 'gemini');
  assert.equal(gemini.adres, 'https://generativelanguage.googleapis.com/v1beta/openai');
  assert.equal(gemini.model, 'gemini-3.8-flash');
  assert.match(gemini.uwagi, /aistudio\.google\.com/);
  for (const d of DOSTAWCY) assert.ok(d.uwagi.length > 20, d.id);
  for (const a of ['http://localhost:11434/v1', 'http://127.0.0.1:8080', 'http://[::1]:11434/v1']) assert.equal(czyLokalny(a), true, a);
  for (const a of ['https://api.groq.com/openai/v1', 'http://192.168.1.5:11434/v1', 'http://localhost.example.org', 'nie adres', '']) assert.equal(czyLokalny(a), false, a);
});

test('klient: Ollama bez klucza; zapytanie bez nagłówka Authorization i z domyślnym modelem lokalnym', async () => {
  const { k, wywolania } = klient([odpowiedz('{"wersja":"0.1"}')], { klucz: undefined, adres: DOSTAWCY[0].adres });
  assert.equal(k.model, MODEL_OLLAMA);
  assert.equal(await k.zapytaj({ system: 'S', wiadomosci: [{ rola: 'user', tresc: 'pismo' }], json: true }), '{"wersja":"0.1"}');
  const [w] = wywolania;
  assert.equal(w.url, 'http://localhost:11434/v1/chat/completions');
  assert.ok(!('Authorization' in w.init.headers));
  assert.equal(w.cialo.model, MODEL_OLLAMA);
  assert.deepEqual(w.cialo.response_format, { type: 'json_object' });
});

test('klient: brak połączenia z Ollama, 403 spoza OLLAMA_ORIGINS i niepobrany model dają polskie wskazówki', async () => {
  const brak = klient([new TypeError('fetch failed')], { klucz: '', adres: 'http://127.0.0.1:11434/v1' });
  await assert.rejects(brak.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'lokalny'
    && /Ollama nie działa albo blokuje zapytania ze strony/.test(e.message) && /OLLAMA_ORIGINS=/.test(e.message) && e.message.includes(`ollama pull ${MODEL_OLLAMA}`));
  const zakaz = klient([{ status: 403 }], { klucz: '', adres: 'http://localhost:11434/v1' });
  await assert.rejects(zakaz.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'lokalny' && /OLLAMA_ORIGINS/.test(e.message));
  const bezModelu = klient([{ status: 404, json: { error: { message: 'model "gemma" not found, try pulling it first' } } }], { klucz: '', adres: 'http://localhost:11434/v1', model: 'gemma' });
  await assert.rejects(bezModelu.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'model' && /ollama pull gemma/.test(e.message));
});

test('klient: własny dostawca bez klucza działa, a gdy odpowie 401, komunikat mówi o brakującym kluczu', async () => {
  const ok = klient([odpowiedz('tak')], { klucz: '', adres: 'https://llm.example.org/v1', model: 'm' });
  assert.equal(await ok.k.zapytaj({ system: 'S', wiadomosci: [] }), 'tak');
  assert.ok(!('Authorization' in ok.wywolania[0].init.headers));
  const nie = klient([{ status: 401, json: {} }], { klucz: '', adres: 'https://llm.example.org/v1', model: 'm' });
  await assert.rejects(nie.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'klucz' && /wymaga klucza API \(401\)/.test(e.message));
});

test('klient: Gemini wymaga klucza; błąd w tablicy, limit dzienny ze szczegółów i „retry in” z komunikatu', async () => {
  const gemini = DOSTAWCY.find((d) => d.id === 'gemini');
  await assert.rejects(klient([], { klucz: '', adres: gemini.adres }).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'klucz');
  const { k, wywolania } = klient([odpowiedz('{}')], { adres: gemini.adres, model: gemini.model });
  await k.zapytaj({ system: 'S', wiadomosci: [{ rola: 'user', tresc: 'x' }], json: true });
  assert.equal(wywolania[0].url, 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions');
  assert.equal(wywolania[0].cialo.model, 'gemini-3.8-flash');
  const dzienny = [{ error: { code: 429, message: 'You exceeded your current quota. Please retry in 30s.', status: 'RESOURCE_EXHAUSTED',
    details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }];
  await assert.rejects(klient([{ status: 429, json: dzienny }], { adres: gemini.adres, model: gemini.model }).k.zapytaj({ system: 'S', wiadomosci: [] }),
    (e) => e.kod === 'limit_dzienny');
  const minutowy = [{ error: { code: 429, message: 'You exceeded your current quota. Please retry in 30s.', status: 'RESOURCE_EXHAUSTED',
    details: [{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier' }] }] } }];
  const czekania = [];
  const po = klient([{ status: 429, json: minutowy }, odpowiedz('ok')], { adres: gemini.adres, model: gemini.model, naCzekanie: (s) => czekania.push(s) });
  assert.equal(await po.k.zapytaj({ system: 'S', wiadomosci: [] }), 'ok');
  assert.deepEqual(czekania, [31]);
  assert.equal(czasZKomunikatu('Please retry in 34.5s.'), 34.5);
});

test('klient: Gemini idzie strumieniem i składa odpowiedź z kawałków; zły klucz (400) to błąd klucza', async () => {
  const gemini = DOSTAWCY.find((d) => d.id === 'gemini');
  const kawalki = ['data: {"choices":[{"delta":{"role":"assistant","content":"{\\"a\\":"}}]}\n\n', 'data: {"choices":[{"delta":{"content":"1}"},"finish_rea',
    'son":"stop"}]}\n\ndata: [DONE]\n\n'];
  const { k, wywolania } = klient([{ naglowki: { 'content-type': 'text/event-stream' }, strumien: kawalki }], { adres: gemini.adres, model: gemini.model });
  assert.equal(await k.zapytaj({ system: 'S', wiadomosci: [], json: true }), '{"a":1}');
  assert.equal(wywolania[0].cialo.stream, true);
  assert.equal(wywolania[0].cialo.reasoning_effort, 'low');
  // serwer odpowiedział zwykłym JSON mimo prośby o strumień
  assert.equal(await klient([odpowiedz('zwykla')], { adres: gemini.adres }).k.zapytaj({ system: 'S', wiadomosci: [] }), 'zwykla');
  // ucięta odpowiedź w strumieniu
  const uciete = klient([{ naglowki: { 'content-type': 'text/event-stream' }, strumien: ['data: {"choices":[{"delta":{"content":"{"},"finish_reason":"length"}]}\n'] }], { adres: gemini.adres });
  await assert.rejects(uciete.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'ucieta');
  const zly = klient([{ status: 400, json: [{ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }] }], { adres: gemini.adres });
  await assert.rejects(zly.k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'klucz');
  assert.equal(zly.wywolania.length, 1);
  // inni dostawcy bez strumienia
  const groq = klient([odpowiedz('x')]);
  await groq.k.zapytaj({ system: 'S', wiadomosci: [] });
  assert.equal(groq.wywolania[0].cialo.stream, undefined);
});

test('klient: zerwane połączenie mówi, po ilu sekundach i co zgłosiła przeglądarka', async () => {
  const { k } = klient([new TypeError('Load failed')], { adres: 'https://llm.example.org/v1', model: 'm' });
  await assert.rejects(k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'siec' && /po \d+ s \(Load failed\)/.test(e.message));
});

test('klient: Mistral w UE wymaga klucza; zapytanie idzie na api.eu.mistral.ai z modelem i trybem JSON', async () => {
  const mistral = DOSTAWCY.find((d) => d.id === 'mistral-eu');
  await assert.rejects(klient([], { klucz: '', adres: mistral.adres }).k.zapytaj({ system: 'S', wiadomosci: [] }), (e) => e.kod === 'klucz' && /Brak klucza/.test(e.message));
  const { k, wywolania } = klient([odpowiedz('{}')], { adres: mistral.adres, model: mistral.model });
  await k.zapytaj({ system: 'S', wiadomosci: [{ rola: 'user', tresc: 'x' }], json: true });
  const [w] = wywolania;
  assert.equal(w.url, 'https://api.eu.mistral.ai/v1/chat/completions');
  assert.equal(w.init.headers.Authorization, 'Bearer k-test');
  assert.equal(w.cialo.model, 'mistral-large-latest');
  assert.deepEqual(w.cialo.response_format, { type: 'json_object' });
  assert.equal(w.cialo.reasoning_effort, undefined);
});
