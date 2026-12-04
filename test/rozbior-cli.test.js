// Wiersz poleceń rozbior/cli.js. Polecenie `rozbierz` rozmawia z lokalnym serwerem HTTP, który udaje
// dostawcę API zgodnego z OpenAI (prawdziwy fetch, prawdziwe zapytanie, gotowa odpowiedź). To nie jest test modelu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { execFile } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../rozbior/cli.js', import.meta.url));
const FIX = (n) => fileURLToPath(new URL(`./fixtures/rozbior/${n}`, import.meta.url));
const PRZYKLAD = JSON.parse(await readFile(new URL('../przyklady/apelacja.json', import.meta.url), 'utf8'));

function uruchom(arg, env = {}) {
  return new Promise((resolve) => {
    execFile(process.execPath, [CLI, ...arg], { env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' }, (blad, stdout, stderr) => {
      resolve({ kod: blad ? blad.code : 0, stdout, stderr });
    });
  });
}

test('cli: tekst z DOCX i zła liczba argumentów', async () => {
  const w = await uruchom(['tekst', FIX('pismo.docx')]);
  assert.equal(w.kod, 0);
  assert.match(w.stdout, /^APELACJA POWODA\nSygnatura:\tI C 1234\/25/);
  const u = await uruchom(['tekst']);
  assert.equal(u.kod, 2);
  assert.match(u.stdout, /Użycie:/);
  const n = await uruchom(['tekst', FIX('pismo.docx'), '--cos']);
  assert.equal(n.kod, 2);
  assert.match(n.stderr, /Nieznana opcja --cos/);
});

test('cli: anonimizuj pokazuje kandydatów, których lista jeszcze nie łapie', async () => {
  const w = await uruchom(['anonimizuj', FIX('apelacja.txt'), '--nazwy', 'Jan Kowalski']);
  assert.equal(w.kod, 0);
  assert.match(w.stdout, /Powód: \[OSOBA_1\], PESEL \[PESEL_1\]/);
  assert.match(w.stderr, /Kandydaci na nazwy do potwierdzenia \(--nazwy\): Budex sp\. z o\.o\./);
  assert.ok(!/Jana Kowalskiego/.test(w.stderr), 'odmiana nazwiska z listy nie jest kandydatem');
});

test('cli: rozbierz przez Groq bez klucza kończy się czytelnym błędem', async () => {
  const w = await uruchom(['rozbierz', FIX('apelacja.txt')]);
  assert.equal(w.kod, 2);
  assert.match(w.stderr, /Brak klucza API.*model lokalny \(Ollama\)/);
});

test('cli: SOLVERITO_DOSTAWCA=ollama bez działającej Ollama daje komunikat z OLLAMA_ORIGINS', async () => {
  // wolny port: otwieramy serwer i od razu go zamykamy, więc nikt tam nie słucha
  const s = createServer();
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  const port = s.address().port;
  await new Promise((r) => s.close(r));
  const w = await uruchom(['rozbierz', FIX('apelacja.txt'), '--nazwy', 'Jan Kowalski'], { SOLVERITO_DOSTAWCA: 'ollama', SOLVERITO_ADRES: `http://127.0.0.1:${port}/v1` });
  assert.equal(w.kod, 2);
  assert.match(w.stderr, /Ollama nie działa albo blokuje zapytania ze strony/);
  assert.match(w.stderr, /OLLAMA_ORIGINS/);
  const n = await uruchom(['rozbierz', FIX('apelacja.txt')], { SOLVERITO_DOSTAWCA: 'chmura' });
  assert.match(n.stderr, /Nieznany dostawca „chmura”/);
});

test('cli: rozbierz przez lokalny serwer API; model dostaje tekst zanonimizowany, wynik ma dane i pozycje', async () => {
  const zapytania = [];
  const serwer = createServer((req, res) => {
    let cialo = '';
    req.on('data', (c) => { cialo += c; });
    req.on('end', () => {
      const z = JSON.parse(cialo);
      zapytania.push({ url: req.url, z });
      // pierwsza wiadomość użytkownika niesie teksty; przy prośbie o poprawkę ostatnia ich nie ma
      const tekst = z.messages.find((m) => m.role === 'user').content;
      // „model”: przykład z repozytorium; cytaty wzięte z tego, co faktycznie przyszło
      const rozbior = structuredClone(PRZYKLAD);
      rozbior.pismo.id = 'pismo';
      const cytaty = {
        'w-roz': 'Sąd Rejonowy oddala powództwo', 'w-r1': 'Wynagrodzenie za roboty nie jest wymagalne przed ich odbiorem',
        'w-p1': 'roboty nie zostały odebrane', 'w-t1': 'strony nie podpisały protokołu odbioru robót',
        'w-r2': 'powód musi wykazać wysokość dochodzonego wynagrodzenia', 'w-p2': 'wysokość roszczenia nie została wykazana',
        'w-t2': 'Powód nie przedstawił kosztorysu powykonawczego', 'a-z1': 'wnoszę o zmianę wyroku i zasądzenie od pozwanego dochodzonej kwoty',
        'a-a1': 'sąd pominął protokół odbioru złożony do akt',
        'a-t1': tekst.match(/Protokół odbioru podpisany przez .*? został złożony jako załącznik do pozwu/)[0],
        'a-o1': 'Dowód: załącznik nr 4 do pozwu', 'a-oc1': 'Pozwany kwestionował, że dokument ten jest protokołem odbioru końcowego',
      };
      rozbior.wezly = rozbior.wezly.map((w) => ({ ...w, fragment: { cytat: cytaty[w.id] } }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(rozbior) }, finish_reason: 'stop' }] }));
    });
  });
  await new Promise((r) => serwer.listen(0, '127.0.0.1', r));
  const katalog = await mkdtemp(join(tmpdir(), 'solverito-cli-'));
  try {
    const wyjscie = join(katalog, 'rozbior.json');
    const w = await uruchom(
      ['rozbierz', FIX('apelacja.txt'), '--typ', 'apelacja', '--dokument', `wyrok:sad:${FIX('wyrok.txt')}`, '--nazwy', 'Jan Kowalski;Budex sp. z o.o.', '--wyjscie', wyjscie],
      { SOLVERITO_ADRES: `http://127.0.0.1:${serwer.address().port}/v1`, SOLVERITO_MODEL: 'atrapa' },
    );
    assert.equal(w.kod, 0, w.stderr);
    assert.match(w.stderr, /Rozbiór poprawny/);
    assert.equal(zapytania.length, 1);
    assert.equal(zapytania[0].url, '/v1/chat/completions');
    assert.equal(zapytania[0].z.model, 'atrapa');
    assert.match(zapytania[0].z.messages[0].content, /- wzorzec "wynagrodzenie_roboty_budowlane"/, 'CLI podaje modelowi bibliotekę');
    const wyslane = JSON.stringify(zapytania[0].z);
    for (const dana of ['Kowalski', 'Budex', '44051401359']) assert.ok(!wyslane.includes(dana), dana);

    const rozbior = JSON.parse(await readFile(wyjscie, 'utf8'));
    const apelacja = await readFile(FIX('apelacja.txt'), 'utf8');
    const t1 = rozbior.wezly.find((x) => x.id === 'a-t1');
    assert.match(t1.fragment.cytat, /przez Jana Kowalskiego i prezesa Budex sp\. z o\.o\. został/);
    assert.equal(apelacja.slice(t1.fragment.od, t1.fragment.do), t1.fragment.cytat);
  } finally {
    serwer.close();
    await rm(katalog, { recursive: true, force: true });
  }
});

test('moduły rozbior/ poza node.js i cli.js nie używają API Node (mają działać w przeglądarce)', async () => {
  const { readdir } = await import('node:fs/promises');
  const katalog = new URL('../rozbior/', import.meta.url);
  const pliki = (await readdir(katalog)).filter((p) => p.endsWith('.js') && !['node.js', 'cli.js'].includes(p));
  assert.ok(pliki.length >= 8, pliki.join(' '));
  for (const p of pliki) {
    const kod = await readFile(new URL(p, katalog), 'utf8');
    assert.ok(!/from ['"]node:|import\(['"]node:|\brequire\(|\bprocess\.|\bBuffer\b|__dirname/.test(kod), p);
    for (const m of kod.matchAll(/from '([^']+)'/g)) assert.match(m[1], /^\.\.?\//, `${p}: ${m[1]}`);
  }
});
