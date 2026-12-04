// sprawa/cli.js: waliduj, mapa, kontekst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../sprawa/cli.js', import.meta.url));
const PLIK = fileURLToPath(new URL('./fixtures/sprawa/dwa-pisma.json', import.meta.url));
const uruchom = (...arg) => spawnSync(process.execPath, [CLI, ...arg], { encoding: 'utf8' });

test('waliduj: poprawna sprawa daje kod 0, błędna kod 1 z listą błędów', async () => {
  const ok = uruchom('waliduj', PLIK);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /Sprawa poprawna/);

  const katalog = await mkdtemp(join(tmpdir(), 'sprawa-cli-'));
  try {
    const dane = JSON.parse(await readFile(PLIK, 'utf8'));
    dane.pisma[0].rozbior.wezly.push({ id: 'x9', rodzaj: 'odeslanie', cel: 'p2__t1', tresc: 'W przód' });
    const zly = join(katalog, 'zla.json');
    await writeFile(zly, JSON.stringify(dane));
    const r = uruchom('waliduj', zly);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /zewnetrzne_pozniejsze \[p1 \/ x9\]/);
    // surowy zapis aplikacji bez pola format też się wczytuje
    delete dane.format;
    dane.pisma[0].rozbior.wezly.pop();
    const surowy = join(katalog, 'surowy.json');
    await writeFile(surowy, JSON.stringify(dane));
    assert.equal(uruchom('waliduj', surowy).status, 0);
  } finally {
    await rm(katalog, { recursive: true, force: true });
  }
});

test('mapa wypisuje JSON; --do i --wszystkie działają', () => {
  const r = uruchom('mapa', PLIK, '--do', 'p1');
  assert.equal(r.status, 0, r.stderr);
  const mapa = JSON.parse(r.stdout);
  assert.deepEqual(mapa.pisma.map((p) => p.id), ['p1']);
  const wszystkie = JSON.parse(uruchom('mapa', PLIK, '--wszystkie').stdout);
  assert.equal(wszystkie.fakty.length, 3);
  const zatwierdzone = JSON.parse(uruchom('mapa', PLIK).stdout);
  assert.equal(zatwierdzone.fakty.length, 2);
  assert.equal(uruchom('mapa', PLIK, '--do', 'p9').status, 2);
});

test('kontekst wypisuje węzły pism wcześniejszych', () => {
  const r = uruchom('kontekst', PLIK, 'p2');
  assert.equal(r.status, 0, r.stderr);
  const k = JSON.parse(r.stdout);
  assert.ok(k.wezly.every((w) => w.pismo === 'p1'));
  assert.equal(uruchom('kontekst', PLIK).status, 2);
  assert.equal(uruchom('nieznane', PLIK).status, 2);
});
