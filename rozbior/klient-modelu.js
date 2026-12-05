// Klient czatu w API zgodnym z OpenAI (POST {adres}/chat/completions): Groq, OpenAI, OpenRouter,
// lokalny serwer (Ollama, LM Studio) i każdy inny dostawca o tym samym kształcie zapytań.
//
// Pochodzenie: sposób wywołania, obsługa błędów i limitów oraz domyślny model są przeniesione z aplikacji
// właściciela projektu, Suchoklatens/S-ucham, app.js (funkcje api, waitFromMsg, baseOk, tuneBody, chatInner),
// licencja MIT, Copyright (c) 2026 Damian Bronowicki. Zmiany: moduł bez stanu globalnego, komunikaty pod
// rozbiór pisma, tryb JSON, podmienialne fetch i usypianie (testy), dostawca Gemini. Pominięte: łańcuch modeli zapasowych,
// własne odmierzanie tokenów na minutę i zrzuty ekranu.
//
// UWAGA: ten moduł był sprawdzany wyłącznie na atrapie fetch (test/rozbior-klient.test.js).
// Nie był uruchomiony przeciw prawdziwemu dostawcy ani przeciw działającej Ollama: przy pisaniu nie było
// klucza do żadnego modelu ani zainstalowanej Ollama.

export const ADRES_DOMYSLNY = 'https://api.groq.com/openai/v1';
export const MODEL_DOMYSLNY = 'openai/gpt-oss-120b';

// Ollama: API zgodne z OpenAI pod http://localhost:11434/v1, klucz niepotrzebny (Ollama go ignoruje).
// Domyślny model lokalny: polski Bielik 11B v3.1 (SpeakLeash), wybór właściciela projektu. Tag i rozmiar
// sprawdzone na https://ollama.com/SpeakLeash/bielik-11b-v3.1-instruct 4 grudnia 2026 r.: Q4_K_M, 6,7 GB, okno 32K.
export const MODEL_OLLAMA = 'SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M';

// Mistral z przetwarzaniem w UE: endpoint regionalny z docs.mistral.ai/inference/regional-inference (4 grudnia 2026 r.).
// Model z przykładu curl dla api.eu.mistral.ai w tej dokumentacji; dostępność modeli różni się między regionami,
// a listy modeli w UE (GET /v1/models) nie sprawdziłem, bo wymaga klucza.
export const ADRES_MISTRAL_EU = 'https://api.eu.mistral.ai/v1';
export const MODEL_MISTRAL_EU = 'mistral-large-latest';

// Gemini (Google AI Studio) przez warstwę zgodną z OpenAI: adres i model z ai.google.dev/gemini-api/docs/openai (5 grudnia 2026 r.).
// Sprawdzone 5 grudnia 2026 r.: zapytanie wstępne (OPTIONS) z adresu strony aplikacji dostaje zgodę CORS.
// NIE sprawdzone: prawdziwe zapytanie z kluczem (przy pisaniu nie było klucza), więc także nazwy modeli na liście konta.
export const ADRES_GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai';
export const MODEL_GEMINI = 'gemini-3.8-flash';

/** Dostawcy do wyboru w ustawieniach. Pismo nie wychodzi z komputera tylko przy dostawcy lokalnym. */
export const DOSTAWCY = [
  {
    id: 'ollama',
    nazwa: 'Lokalnie (Ollama, na tym komputerze)',
    adres: 'http://localhost:11434/v1',
    wymagaKlucza: false,
    lokalny: true,
    model: MODEL_OLLAMA,
    uwagi: `Pismo nie wychodzi z komputera. Domyślny model to polski Bielik 11B v3.1 (${MODEL_OLLAMA}): ok. 6,7 GB do pobrania, `
      + `potrzebny komputer z ok. 16 GB pamięci. Wymaga zainstalowanej Ollama i pobranego modelu (ollama pull ${MODEL_OLLAMA}); na telefonie nie zadziała. `
      + 'Okno modelu to 32 tys. tokenów, więc bardzo długie pismo z wyrokiem może się nie zmieścić. '
      + 'Model lokalny tej wielkości może gorzej niż duże modele w chmurze trzymać się schematu i dosłownych cytatów; pętla poprawek to wyłapuje, ale kosztuje czas.',
  },
  {
    id: 'gemini',
    nazwa: 'Gemini, Google (serwer zewnętrzny, darmowy limit)',
    adres: ADRES_GEMINI,
    wymagaKlucza: true,
    lokalny: false,
    model: MODEL_GEMINI,
    uwagi: 'Pismo po anonimizacji trafia na serwery Google. Klucz API jest darmowy i bez karty: aistudio.google.com → „Get API key”. '
      + 'Darmowy limit obejmuje modele Flash i jest ustalany dla konta (widać go w AI Studio, zakładka limitów); zwykle to od kilkunastu do kilkuset zapytań dziennie, '
      + 'a jedno pismo to 1 do 3 zapytań. Dane: według regulaminu Gemini API dla kont z EOG, Szwajcarii i Wielkiej Brytanii obowiązują zasady usługi płatnej '
      + 'także przy darmowym limicie, czyli Google nie używa treści do ulepszania modeli; przechowuje je przez ograniczony czas do wykrywania nadużyć. '
      + 'Ten sam regulamin wymaga usługi płatnej, gdy aplikację udostępnia się innym użytkownikom w EOG.',
  },
  {
    id: 'groq',
    nazwa: 'Groq (serwer zewnętrzny)',
    adres: ADRES_DOMYSLNY,
    wymagaKlucza: true,
    lokalny: false,
    model: MODEL_DOMYSLNY,
    uwagi: 'Pismo po anonimizacji trafia na serwer Groq. Potrzebny klucz API z konsoli Groq. Darmowe konto ma limit 8 tys. tokenów na minutę, '
      + 'a samo polecenie rozbioru zajmuje ok. 5 tys., więc na darmowym koncie przejdzie tylko bardzo krótkie pismo.',
  },
  {
    id: 'mistral-eu',
    nazwa: 'Mistral, przetwarzanie w UE (serwer zewnętrzny, płatny)',
    adres: ADRES_MISTRAL_EU,
    wymagaKlucza: true,
    lokalny: false,
    model: MODEL_MISTRAL_EU,
    uwagi: 'Płatny: od listopada 2026 r. darmowy plan Mistrala nie obejmuje API (błąd 402 bez doładowania albo planu z API). '
      + 'Pismo po anonimizacji trafia na serwer Mistrala; endpoint api.eu.mistral.ai przetwarza zapytania w centrach danych w UE i EFTA '
      + '(dane konta, klucze i rozliczenia mogą być przetwarzane poza UE), za 1,1 ceny standardowej. Potrzebny klucz API Mistrala. '
      + 'Trenowanie: dane z API mogą służyć do ulepszania modeli Mistrala, dopóki administrator nie wyłączy tego w panelu (Admin → Privacy); '
      + 'wyłącz to przed użyciem. Brak przechowywania (zero data retention) jest na wniosek do Mistrala, który go rozpatruje i może odmówić.',
  },
  {
    id: 'wlasny',
    nazwa: 'Inny dostawca zgodny z OpenAI',
    adres: '',
    wymagaKlucza: false,
    lokalny: false,
    model: '',
    uwagi: 'Adres kończący się na /v1 (https://, a http:// tylko dla serwera na tym komputerze) i nazwa modelu u tego dostawcy. '
      + 'Klucz, jeśli dostawca go wymaga. Przy serwerze zewnętrznym pismo po anonimizacji trafia na ten serwer.',
  },
];

export class BladModelu extends Error {
  constructor(komunikat, { kod, status } = {}) {
    super(komunikat);
    this.name = 'BladModelu';
    this.kod = kod;
    this.status = status;
  }
}

/** Ile sekund czekać według komunikatu Groq „try again in 1m2.5s”. */
export function czasZKomunikatu(msg) {
  const m = String(msg || '').match(/(?:try again|retry) in\s*((?:\d+(?:\.\d+)?h)?(?:\d+(?:\.\d+)?m(?!s))?(?:\d+(?:\.\d+)?s)?(?:\d+(?:\.\d+)?ms)?)/i);
  if (!m || !m[1]) return 0;
  let t = 0;
  const g = (re, k) => { const x = m[1].match(re); if (x) t += parseFloat(x[1]) * k; };
  g(/(\d+(?:\.\d+)?)h/, 3600); g(/(\d+(?:\.\d+)?)m(?!s)/, 60); g(/(\d+(?:\.\d+)?)s/, 1); g(/(\d+(?:\.\d+)?)ms/, 0.001);
  return t;
}

/** Klucz idzie tylko pod adres https (zwykłe http tylko do tego komputera, dla lokalnego serwera). */
export function adresBezpieczny(u) {
  try {
    const x = new URL(String(u || ''));
    if (x.username || x.password) return false;
    return x.protocol === 'https:' || (x.protocol === 'http:' && lokalny(x));
  } catch { return false; }
}
const lokalny = (x) => ['localhost', '127.0.0.1', '[::1]'].includes(x.hostname);

/** Czy adres wskazuje ten komputer (localhost, 127.0.0.1, [::1]). */
export function czyLokalny(adres) {
  try { return lokalny(new URL(String(adres || ''))); } catch { return false; }
}

/** Komunikat, gdy nie da się połączyć z serwerem na tym komputerze (zwykle Ollama). Zasady CORS według docs.ollama.com/faq. */
export function komunikatLokalny(baza, model) {
  return `Nie udało się połączyć z modelem na tym komputerze (${baza}). Ollama nie działa albo blokuje zapytania ze strony. `
    + `Sprawdź, czy Ollama jest uruchomiona (aplikacja Ollama albo polecenie „ollama serve”) i czy model jest pobrany („ollama pull ${model}”). `
    + 'Jeśli Ollama działa, a pismo sprawdzasz na stronie w przeglądarce, Ollama mogła odrzucić zapytanie z adresu tej strony: '
    + 'domyślnie przyjmuje zapytania tylko ze stron z adresów 127.0.0.1 i 0.0.0.0. Dopisz adres strony do zmiennej środowiskowej OLLAMA_ORIGINS '
    + '(lista po przecinku, gwiazdka jako wieloznacznik, np. OLLAMA_ORIGINS=http://localhost:8080,https://twoja-strona.pl) i uruchom Ollama ponownie. '
    + 'macOS: launchctl setenv OLLAMA_ORIGINS "http://localhost:8080" i ponowne uruchomienie aplikacji Ollama; '
    + 'Linux: systemctl edit ollama.service, w sekcji [Service] wiersz Environment="OLLAMA_ORIGINS=http://localhost:8080", potem systemctl daemon-reload i systemctl restart ollama; '
    + 'Windows: zamknij Ollama, dodaj zmienną użytkownika OLLAMA_ORIGINS w ustawieniach zmiennych środowiskowych i uruchom Ollama ponownie.';
}

function dostrojCialo(cialo) {
  delete cialo.reasoning_effort;
  // Gemini 3.x nie wyłącza myślenia; „low” skraca czas odpowiedzi (ai.google.dev/gemini-api/docs/openai)
  if (/gpt-oss|^gemini-/i.test(cialo.model)) cialo.reasoning_effort = 'low';
  else if (/qwen3/i.test(cialo.model)) cialo.reasoning_effort = 'none';
}

const spijDomyslnie = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Odpowiedź strumieniowa (text/event-stream, „data: {…}”) złożona w kształt zwykłej odpowiedzi czatu.
 * Po co: Safari na iPhonie zrywa zapytanie, gdy serwer przez ok. 60 s nic nie wysyła, a model z myśleniem
 * nad długim pismem potrafi milczeć dłużej. W strumieniu dane płyną od razu.
 * Gdy serwer jednak odpowie zwykłym JSON, czytamy go jak dawniej.
 */
async function czytajStrumien(odp) {
  const typ = odp.headers?.get?.('content-type') || '';
  if (!/event-stream/i.test(typ) || !odp.body?.getReader) return odp.json();
  const czytnik = odp.body.getReader();
  const dekoder = new TextDecoder();
  let bufor = '';
  let tresc = '';
  let koniec = null;
  const wiersz = (w) => {
    const t = w.replace(/\r$/, '');
    if (!t.startsWith('data:')) return;
    const dane = t.slice(5).trim();
    if (!dane || dane === '[DONE]') return;
    let j;
    try { j = JSON.parse(dane); } catch { return; }
    if (Array.isArray(j)) j = j[0] ?? {};
    if (j.error) throw new BladModelu(`Dostawca modelu przerwał odpowiedź: ${String(j.error.message || j.error).slice(0, 220)}`, { kod: 'zapytanie' });
    const c = j.choices?.[0];
    if (c?.delta?.content) tresc += c.delta.content;
    if (c?.finish_reason) koniec = c.finish_reason;
  };
  for (;;) {
    const { value, done } = await czytnik.read();
    if (done) break;
    bufor += dekoder.decode(value, { stream: true });
    const wiersze = bufor.split('\n');
    bufor = wiersze.pop();
    wiersze.forEach(wiersz);
  }
  bufor += dekoder.decode();
  if (bufor) wiersz(bufor);
  return { choices: [{ message: { content: tresc }, finish_reason: koniec }] };
}

/**
 * @param {object} o
 * @param {string} [o.klucz]        klucz API; bez niego zapytanie idzie bez nagłówka Authorization (Ollama i inne serwery bez klucza)
 * @param {string} [o.adres]        adres bazowy API, domyślnie Groq; dla Ollama http://localhost:11434/v1
 * @param {string} [o.model]        nazwa modelu; domyślnie openai/gpt-oss-120b (jak w S-ucham), a dla adresu lokalnego Bielik 11B v3.1 (MODEL_OLLAMA)
 * @param {Function} [o.fetch]      podmienialne fetch
 * @param {Function} [o.spij]       podmienialne usypianie (ms) -> Promise
 * @param {Function} [o.naCzekanie] wywoływana z liczbą sekund, gdy klient czeka na limit
 * @param {number} [o.ponowienia429] ile razy ponowić po limicie na minutę
 * @param {number} [o.ponowienia5xx] ile razy ponowić po błędzie serwera
 * @param {number} [o.limitCzasuMs] po ilu ms przerwać jedno zapytanie
 */
export function utworzKlientaModelu({
  klucz,
  adres = ADRES_DOMYSLNY,
  model,
  fetch: pobierz = globalThis.fetch,
  spij = spijDomyslnie,
  naCzekanie,
  ponowienia429 = 8,
  ponowienia5xx = 2,
  limitCzasuMs = 180000,
  strumien,
} = {}) {
  const baza = String(adres || '').replace(/\/+$/, '');
  const naTymKomputerze = czyLokalny(baza);
  // puste pole modelu: model domyślny dostawcy rozpoznanego po adresie (Gemini, Mistral), inaczej lokalny albo Groq
  model ||= DOSTAWCY.find((d) => d.adres && d.adres.replace(/\/+$/, '') === baza)?.model || (naTymKomputerze ? MODEL_OLLAMA : MODEL_DOMYSLNY);
  // Bez klucza nie da się użyć dostawcy, który go wymaga (Groq); inne adresy mogą działać bez klucza.
  const wymagaKlucza = DOSTAWCY.some((d) => d.wymagaKlucza && d.adres.replace(/\/+$/, '') === baza);
  // Strumień domyślnie tylko dla Gemini (tam był zrywany telefon); inni dostawcy bez zmian.
  strumien ??= baza === ADRES_GEMINI;

  async function wyslij(cialo) {
    if (!adresBezpieczny(baza)) {
      throw new BladModelu(`Adres API „${adres}” jest niedozwolony. Musi zaczynać się od https:// (http:// tylko dla serwera na tym komputerze).`, { kod: 'adres' });
    }
    if (!klucz && wymagaKlucza) throw new BladModelu('Brak klucza API do modelu językowego. Wpisz go w ustawieniach albo wybierz model lokalny (Ollama).', { kod: 'klucz' });
    let odp;
    const start = Date.now();
    const zerwane = (e) => {
      if (e?.name === 'TimeoutError' || e?.name === 'AbortError') {
        return new BladModelu(`Model nie odpowiedział w ciągu ${Math.round(limitCzasuMs / 1000)} s. Spróbuj ponownie albo skróć pismo.`, { kod: 'czas' });
      }
      if (naTymKomputerze) return new BladModelu(komunikatLokalny(baza, model), { kod: 'lokalny' });
      // czas i komunikat przeglądarki pomagają odróżnić brak sieci od zerwania długiego zapytania
      const s = Math.round((Date.now() - start) / 1000);
      return new BladModelu(`Brak połączenia z API modelu albo połączenie zostało zerwane po ${s} s (${e?.message || 'bez opisu'}). `
        + 'Sprawdź internet i nie wychodź z aplikacji, dopóki model pracuje.', { kod: 'siec' });
    };
    try {
      odp = await pobierz(`${baza}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(klucz ? { Authorization: `Bearer ${klucz}` } : {}) },
        body: JSON.stringify(cialo),
        ...(limitCzasuMs && typeof AbortSignal?.timeout === 'function' ? { signal: AbortSignal.timeout(limitCzasuMs) } : {}),
      });
    } catch (e) {
      throw zerwane(e);
    }
    if (!odp.ok) {
      let msg = '';
      let caly = '';
      try {
        let j = await odp.json();
        caly = JSON.stringify(j);
        if (Array.isArray(j)) j = j[0] ?? {}; // Gemini zwraca błąd w tablicy
        msg = (j.error && (j.error.message || j.error)) || caly.slice(0, 200);
      } catch { /* treść błędu bywa pusta */ }
      const dlugi = String(msg);
      msg = dlugi.slice(0, 220);
      const e = new BladModelu(`Błąd API ${odp.status}${msg ? `: ${msg}` : ''}`, { status: odp.status });
      e.czekaj = parseFloat(odp.headers?.get?.('retry-after')) || czasZKomunikatu(dlugi);
      // Gemini podaje rodzaj limitu w szczegółach błędu (quotaId …PerDay…), nie w komunikacie
      e.dzienny = /per day|\(TPD\)|\(RPD\)|\(ASD\)/i.test(dlugi) || /PerDay/.test(caly);
      e.msg = msg;
      throw e;
    }
    if (cialo.stream) {
      try { return await czytajStrumien(odp); } catch (e) {
        if (e instanceof BladModelu) throw e;
        if (e instanceof SyntaxError) throw new BladModelu('Odpowiedź API nie jest poprawnym JSON. Sprawdź adres API (czy wskazuje na …/v1).', { kod: 'odpowiedz' });
        throw zerwane(e);
      }
    }
    try { return await odp.json(); } catch {
      throw new BladModelu('Odpowiedź API nie jest poprawnym JSON. Sprawdź adres API (czy wskazuje na …/v1).', { kod: 'odpowiedz' });
    }
  }

  /**
   * Jedno zapytanie czatu. Zwraca sam tekst odpowiedzi (bez bloku <think>).
   * @param {{ system: string, wiadomosci: {rola: 'user'|'assistant', tresc: string}[], json?: boolean, temperatura?: number }} z
   */
  async function zapytaj({ system, wiadomosci = [], json = false, temperatura = 0 }) {
    const messages = [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...wiadomosci.map((w) => ({ role: w.rola, content: w.tresc })),
    ];
    const cialo = { model, messages, temperature: temperatura };
    if (json) cialo.response_format = { type: 'json_object' };
    if (strumien) cialo.stream = true;
    dostrojCialo(cialo);

    let proby429 = 0;
    let proby5xx = 0;
    let j;
    for (;;) {
      try {
        j = await wyslij(cialo);
        break;
      } catch (e) {
        if (!(e instanceof BladModelu) || e.status === undefined) throw e;
        const s = e.status;
        // Ollama odrzuca zapytanie ze strony spoza OLLAMA_ORIGINS kodem 403.
        if (s === 403 && naTymKomputerze) throw new BladModelu(komunikatLokalny(baza, model), { kod: 'lokalny', status: s });
        // Gemini odrzuca zły klucz kodem 400 („API key not valid”), nie 401
        if (s === 400 && /api key/i.test(e.msg)) {
          throw new BladModelu(`Dostawca odrzucił klucz API (${e.msg}). Sprawdź klucz w ustawieniach.`, { kod: 'klucz', status: s });
        }
        if ((s === 401 || s === 403) && !klucz) {
          throw new BladModelu(`Dostawca pod adresem ${baza} wymaga klucza API (${s}). Wpisz klucz w ustawieniach.`, { kod: 'klucz', status: s });
        }
        if (s === 401 || s === 403) {
          throw new BladModelu(`Dostawca odrzucił klucz API (${s}). Sprawdź, czy klucz jest poprawny i ważny dla adresu ${baza}.`, { kod: 'klucz', status: s });
        }
        if (s === 404 && naTymKomputerze) {
          throw new BladModelu(`Model „${model}” nie jest dostępny na tym komputerze. Pobierz go poleceniem „ollama pull ${model}” albo wybierz inny model w ustawieniach.`, { kod: 'model', status: s });
        }
        if (s === 404 || (s === 400 && /decommission|no longer supported|does not exist|model_not_found/i.test(e.msg))) {
          throw new BladModelu(`Model „${model}” nie jest dostępny u dostawcy (${baza}). Wybierz inny model w ustawieniach.`, { kod: 'model', status: s });
        }
        if (s === 413 || (s === 400 && /context|too long|maximum.*tokens/i.test(e.msg))) {
          throw new BladModelu('Pismo jest za długie dla tego modelu albo limitu konta. Podziel je albo wybierz model z większym oknem.', { kod: 'dlugosc', status: s });
        }
        // Część modeli nie przyjmuje temperatury, reasoning_effort albo trybu JSON: ponów bez nich.
        if (s === 400 && (cialo.temperature !== undefined || cialo.reasoning_effort || cialo.response_format)) {
          delete cialo.temperature; delete cialo.reasoning_effort; delete cialo.response_format;
          continue;
        }
        if (s === 429 && e.dzienny) {
          throw new BladModelu(`Wyczerpany dzienny limit modelu „${model}” u dostawcy. Spróbuj po odnowieniu limitu albo wybierz inny model.`, { kod: 'limit_dzienny', status: s });
        }
        if (s === 429) {
          if (++proby429 > ponowienia429) {
            throw new BladModelu(`Dostawca modelu ciągle zgłasza przekroczenie limitu zapytań (429), także po ${ponowienia429} ponowieniach. Spróbuj za kilka minut.`, { kod: 'limit', status: s });
          }
          const w = Math.max(e.czekaj || 0, 5) + 1;
          naCzekanie?.(Math.ceil(w));
          await spij(w * 1000);
          continue;
        }
        if (s >= 500) {
          if (++proby5xx > ponowienia5xx) {
            throw new BladModelu(`Serwer dostawcy modelu ma kłopot (błąd ${s}). Spróbuj ponownie za chwilę.`, { kod: 'serwer', status: s });
          }
          await spij(2000 * proby5xx);
          continue;
        }
        throw new BladModelu(`Dostawca modelu odrzucił zapytanie (błąd ${s})${e.msg ? `: ${e.msg}` : ''}.`, { kod: 'zapytanie', status: s });
      }
    }

    const wybor = j?.choices?.[0];
    let t = wybor?.message?.content ?? '';
    if (Array.isArray(t)) t = t.map((p) => p?.text || '').join('');
    t = String(t).replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*<\/think>/, '').trim();
    if (wybor?.finish_reason === 'length') {
      throw new BladModelu('Odpowiedź modelu została ucięta, bo przekroczyła limit długości. Podziel pismo albo wybierz model z dłuższą odpowiedzią.', { kod: 'ucieta' });
    }
    if (!t) throw new BladModelu('Model zwrócił pustą odpowiedź. Spróbuj ponownie albo wybierz inny model.', { kod: 'pusta' });
    return t;
  }

  return { zapytaj, model, adres: baza };
}
