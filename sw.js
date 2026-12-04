// Service worker Solverito: trzyma pliki aplikacji na urządzeniu, żeby strona i solver działały bez sieci.
//
// Pliki aplikacji: najpierw sieć (świeża wersja), a bez sieci kopia z pamięci.
// Biblioteki z vendor/ zmieniają się tylko przy wymianie wersji, więc mają osobną pamięć i idą najpierw z niej.
// Zapytania do innych adresów (model językowy, API Sejmu) nie przechodzą przez service worker i nie są buforowane.
//
// Przy każdym wydaniu zmień WERSJA. Przy wymianie bibliotek w vendor/ zmień BIBLIOTEKI.
// Pliki modułów, które mogą jeszcze nie istnieć, przekazuje aplikacja (web/moduly.js, PLIKI_OPCJONALNE)
// wiadomością { typ: 'zapamietaj', pliki }; brak któregoś z nich niczego nie psuje.

const WERSJA = '2026-12-04.1';
const POWLOKA = `solverito-${WERSJA}`;
const BIBLIOTEKI = 'solverito-vendor-clingo0.6.0-pdfjs6.5.438';
const PRZEDROSTEK = 'solverito-';

const PLIKI_POWLOKI = [
  './',
  'index.html',
  'manifest.webmanifest',
  'web/styl.css',
  'web/app.js',
  'web/dom.js',
  'web/stan.js',
  'web/kontekst.js',
  'web/moduly.js',
  'web/fragmenty.js',
  'web/drzewo.js',
  'web/podglad.js',
  'web/widoki/pismo.js',
  'web/widoki/rozbior.js',
  'web/widoki/zatwierdzanie.js',
  'web/widoki/wynik.js',
  'web/widoki/przepisy.js',
  'web/widoki/formalne.js',
  'web/widoki/raport.js',
  'web/widoki/ustawienia.js',
  'web/ikony/ikona.svg',
  'web/ikony/ikona-192.png',
  'web/ikony/ikona-512.png',
  'web/ikony/ikona-maskowalna-192.png',
  'web/ikony/ikona-maskowalna-512.png',
  'web/ikony/apple-touch-icon.png',
  'silnik/sprawdz.js',
  'silnik/walidacja.js',
  'silnik/fakty.js',
  'silnik/kwoty.js',
  'silnik/wynik.js',
  'silnik/poziom1.lp',
  'prawo/adresy.js',
  'prawo/akty.js',
  'prawo/cytowania.js',
  'prawo/eli.js',
  'prawo/html.js',
  'prawo/kontrola-powolan.js',
  'prawo/pdf.js',
  'prawo/stan-tekstu.js',
  'prawo/wejscie-w-zycie.js',
];

// solver w wersji jednowątkowej (strona nie jest izolowana, więc wersja wielowątkowa się nie ładuje)
const PLIKI_BIBLIOTEK = [
  'vendor/clingo-wasm/index.web.js',
  'vendor/clingo-wasm/client.js',
  'vendor/clingo-wasm/threads.js',
  'vendor/clingo-wasm/stream.js',
  'vendor/clingo-wasm/protocol.js',
  'vendor/clingo-wasm/run.worker.js',
  'vendor/clingo-wasm/worker.js',
  'vendor/clingo-wasm/run.js',
  'vendor/clingo-wasm/witnesses.js',
  'vendor/clingo-wasm/clingo.js',
  'vendor/clingo-wasm/clingo.wasm',
];
// pdf.js przydaje się offline do odczytu PDF pism; brak nie blokuje instalacji
const PLIKI_BIBLIOTEK_OPCJONALNE = ['vendor/pdfjs/pdf.min.mjs', 'vendor/pdfjs/pdf.worker.min.mjs'];

const CZAS_SIECI_MS = 4000;

const jestBiblioteka = (url) => url.pathname.includes('/vendor/');

async function zapamietajPojedynczo(nazwaPamieci, pliki) {
  const pamiec = await caches.open(nazwaPamieci);
  await Promise.all(pliki.map(async (plik) => {
    try {
      const odp = await fetch(new Request(plik, { cache: 'reload' }));
      if (odp.ok) await pamiec.put(plik, odp);
    } catch { /* plik nieobecny albo brak sieci: pomijamy */ }
  }));
}

self.addEventListener('install', (zdarzenie) => {
  zdarzenie.waitUntil((async () => {
    const powloka = await caches.open(POWLOKA);
    await powloka.addAll(PLIKI_POWLOKI.map((f) => new Request(f, { cache: 'reload' })));
    const biblioteki = await caches.open(BIBLIOTEKI);
    const brakujace = [];
    for (const f of PLIKI_BIBLIOTEK) if (!(await biblioteki.match(f))) brakujace.push(f);
    if (brakujace.length) await biblioteki.addAll(brakujace);
    await zapamietajPojedynczo(BIBLIOTEKI, PLIKI_BIBLIOTEK_OPCJONALNE);
  })());
});

self.addEventListener('activate', (zdarzenie) => {
  zdarzenie.waitUntil((async () => {
    const klucze = await caches.keys();
    await Promise.all(klucze
      .filter((k) => k.startsWith(PRZEDROSTEK) && k !== POWLOKA && k !== BIBLIOTEKI)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (zdarzenie) => {
  const dane = zdarzenie.data ?? {};
  if (dane.typ === 'pomin-czekanie') self.skipWaiting();
  if (dane.typ === 'wersja') zdarzenie.ports[0]?.postMessage({ wersja: WERSJA });
  if (dane.typ === 'zapamietaj' && Array.isArray(dane.pliki)) {
    const pliki = dane.pliki.filter((p) => typeof p === 'string' && !p.includes('..') && !/^[a-z]+:/i.test(p));
    zdarzenie.waitUntil(zapamietajPojedynczo(POWLOKA, pliki));
  }
});

async function najpierwSiec(zadanie) {
  const pamiec = await caches.open(POWLOKA);
  const zSieci = fetch(zadanie).then((odp) => {
    if (odp.ok && odp.type === 'basic') pamiec.put(zadanie, odp.clone()).catch(() => {});
    return odp;
  });
  zSieci.catch(() => {});
  const limit = new Promise((ok) => { setTimeout(() => ok(null), CZAS_SIECI_MS); });
  try {
    const odp = await Promise.race([zSieci, limit]);
    if (odp) return odp;
  } catch { /* brak sieci */ }
  const kopia = await pamiec.match(zadanie, { ignoreSearch: true })
    ?? (zadanie.mode === 'navigate' ? await pamiec.match('index.html') ?? await pamiec.match('./') : undefined);
  if (kopia) return kopia;
  try { return await zSieci; } catch { return Response.error(); }
}

async function najpierwPamiec(zadanie) {
  const pamiec = await caches.open(BIBLIOTEKI);
  const kopia = await pamiec.match(zadanie, { ignoreSearch: true });
  if (kopia) return kopia;
  const odp = await fetch(zadanie);
  if (odp.ok) pamiec.put(zadanie, odp.clone()).catch(() => {});
  return odp;
}

self.addEventListener('fetch', (zdarzenie) => {
  const zadanie = zdarzenie.request;
  if (zadanie.method !== 'GET') return;
  const url = new URL(zadanie.url);
  if (url.origin !== self.location.origin) return; // model językowy, API Sejmu: zawsze prosto do sieci
  if (url.pathname.endsWith('/sw.js')) return;
  zdarzenie.respondWith(jestBiblioteka(url) ? najpierwPamiec(zadanie) : najpierwSiec(zadanie));
});
