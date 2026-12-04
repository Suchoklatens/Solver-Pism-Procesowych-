// Service worker Solverito: trzyma pliki aplikacji na urządzeniu, żeby strona i solver działały bez sieci.
//
// Lista plików jest w web/pliki.json (wytwarza ją narzedzia/lista-plikow.js, pilnuje test/web-pliki.test.js):
// „powloka” to pliki aplikacji, silnika, kontroli przepisów, rozbioru, kontroli formalnych, biblioteka i przykłady;
// „biblioteki” to solver i pdf.js z vendor/.
//
// Pliki aplikacji: najpierw sieć (świeża wersja), a bez sieci kopia z pamięci.
// Biblioteki z vendor/ zmieniają się tylko przy wymianie wersji, więc mają osobną pamięć i idą najpierw z niej.
// Zapytania do innych adresów (model językowy, API Sejmu) nie przechodzą przez service worker i nie są buforowane.
//
// WERSJA zmienia się przy każdym wydaniu sama: skrypt wystawiania strony (.github/workflows/strona.yml) wpisuje
// tu skrót commita. Bez zmiany pliku przeglądarka nie zainstaluje nowego service workera.
// Przy wymianie bibliotek w vendor/ zmień BIBLIOTEKI.

const WERSJA = '2026-12-04.2';
const POWLOKA = `solverito-${WERSJA}`;
const BIBLIOTEKI = 'solverito-vendor-clingo0.6.0-pdfjs6.5.438-fonty5.3.0';
const PRZEDROSTEK = 'solverito-';
const PLIK_LISTY = 'web/pliki.json';
const CZAS_SIECI_MS = 4000;

const jestBiblioteka = (url) => url.pathname.includes('/vendor/');
const swiezy = (plik) => new Request(plik, { cache: 'reload' });

self.addEventListener('install', (zdarzenie) => {
  zdarzenie.waitUntil((async () => {
    const odp = await fetch(swiezy(PLIK_LISTY));
    if (!odp.ok) throw new Error(`Brak listy plików ${PLIK_LISTY} (odpowiedź ${odp.status}).`);
    const lista = await odp.clone().json();
    const powloka = await caches.open(POWLOKA);
    await powloka.put(PLIK_LISTY, odp);
    await powloka.addAll(['./', ...lista.powloka.filter((p) => p !== PLIK_LISTY)].map(swiezy));
    const biblioteki = await caches.open(BIBLIOTEKI);
    const brakujace = [];
    for (const f of lista.biblioteki) if (!(await biblioteki.match(f))) brakujace.push(f);
    if (brakujace.length) await biblioteki.addAll(brakujace);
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
});

async function najpierwSiec(zadanie) {
  const pamiec = await caches.open(POWLOKA);
  // no-cache: przeglądarka pyta serwer o świeżą wersję zamiast brać plik z własnej pamięci HTTP (GitHub Pages: 10 min)
  const zSieci = fetch(zadanie.mode === 'navigate' ? zadanie.url : new Request(zadanie, { cache: 'no-cache' }), { cache: 'no-cache', credentials: 'same-origin' }).then((odp) => {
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
