// Sprawa wzorcowa i sprawa z orzeczenia: od plików sprawy do raportów rund.
//
// 1. Zgodność plików z kontraktem (docs/notatki/kontrakty-pojedynek.md): kształt sprawy, cytaty i pozycje,
//    odwołania zewnętrzne, schemat pisma, silnik/walidacja.js z zaślepkami węzłów zewnętrznych.
// 2. Gdy są moduły sprawa/sprawa.js i silnik/pojedynek.js: zbudujMape → sprawdzMape dla każdej rundy
//    i porównanie z oczekiwania.json. Do scalenia te testy są pomijane (t.skip z komunikatem).
// 3. Porównanie raportu (test/fixtures/pojedynek-wzorcowa/porownaj.js) i narzędzie jakości powiązań na danych zmyślonych.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { waliduj, poprawnaData } from '../silnik/walidacja.js';
import { porownajRunde, raportZOczekiwan, kodSilnika } from './fixtures/pojedynek-wzorcowa/porownaj.js';
import { porownajPowiazania, porownajSprawe, powiazaniaZewnetrzne, zgodnoscZrodel, raportTekstowy } from '../narzedzia/jakosc-powiazan.js';

const url = (s) => new URL(s, import.meta.url);
const json = async (s) => JSON.parse(await readFile(url(s), 'utf8'));
const istnieje = async (s) => access(url(s)).then(() => true, () => false);

const SPRAWY = ['wzorcowa', 'z-orzeczenia'];
const dane = Object.fromEntries(await Promise.all(SPRAWY.map(async (n) => [n, {
  sprawa: await json(`../przyklady/sprawa/${n}/sprawa.json`),
  oczekiwania: await json(`../przyklady/sprawa/${n}/oczekiwania.json`),
}])));

// ------------------------------------------------------------------ kontrakt: stałe

const ROLE_STRON = ['powod', 'pozwany', 'wnioskodawca', 'uczestnik', 'oskarzyciel', 'oskarzony', 'skarzacy', 'organ', 'inna'];
const SKLADAJACY = ['moja', 'przeciwnik', 'sad', 'nieznany'];
const ROLE_DOKUMENTOW = ['sad', 'przeciwnik', 'wlasne', 'zalacznik'];
const STATUSY_FAKTU = ['z_dokumentu', 'bezsporny', 'sporny', 'nieustalony'];
const STRONY_PISMA = ['moja', 'przeciwnik', 'sad'];
const TEZY = ['zadanie', 'rozstrzygniecie'];
// pola, w których wolno odwołać się do wcześniejszego pisma albo faktu, i dozwolone rodzaje celu (fakt = twierdzenie)
const ZEWNETRZNE = {
  atak: { cel: null },
  odeslanie: { cel: null },
  zadanie: { przeciw: TEZY },
  twierdzenie: { wyklucza: ['twierdzenie'], powtarza: ['twierdzenie'], zmienia: ['twierdzenie'], spelnia: ['przeslanka'] },
};
const POLA_ODWOLAN = ['cel', 'przeciw', 'ewentualne_wobec', 'spelnia', 'wyklucza', 'powtarza', 'zmienia', 'wspiera', 'skutek', 'przeslanki', 'dotyczy'];
const lista = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Węzły i fakty sprawy pod identyfikatorami globalnymi: id -> { rodzaj, pismo, strona, kolejnosc, wezel } */
function indeksGlobalny(sprawa) {
  const idx = new Map();
  sprawa.pisma.forEach((p, k) => {
    for (const w of p.rozbior.wezly) idx.set(`${p.id}__${w.id}`, { rodzaj: w.rodzaj, pismo: p.id, strona: p.strona, kolejnosc: k, wezel: w });
  });
  for (const f of sprawa.stanFaktyczny.fakty) idx.set(`fakt__${f.id}`, { rodzaj: 'twierdzenie', fakt: f });
  return idx;
}

/** Błędy kontraktu sprawy, sprawdzane własnym kodem (bez schemat/sprawa.schema.json). */
function bledyKontraktu(sprawa) {
  const b = [];
  if (sprawa.wersja !== 3) b.push(`wersja: ${sprawa.wersja}, oczekiwano 3`);
  for (const pole of ['id', 'nazwa', 'utworzono', 'zmieniono']) if (typeof sprawa[pole] !== 'string' || !sprawa[pole]) b.push(`brak pola ${pole}`);
  for (const s of ['moja', 'przeciwnik']) {
    const st = sprawa.strony?.[s];
    if (!st?.nazwa || !ROLE_STRON.includes(st.rola)) b.push(`strony.${s}: nazwa i rola z listy ${ROLE_STRON.join(', ')}`);
  }
  const dok = new Map();
  for (const d of sprawa.stanFaktyczny?.dokumenty ?? []) {
    if (!/^d\d+$/.test(d.id)) b.push(`dokument ${d.id}: identyfikator d1, d2, …`);
    if (dok.has(d.id)) b.push(`dokument ${d.id}: powtórzony`);
    dok.set(d.id, d);
    if (!ROLE_DOKUMENTOW.includes(d.rola)) b.push(`dokument ${d.id}: rola ${d.rola}`);
    if (!SKLADAJACY.includes(d.zlozyl)) b.push(`dokument ${d.id}: zlozyl ${d.zlozyl}`);
    if (typeof d.tekst !== 'string' || !d.tekst) b.push(`dokument ${d.id}: brak tekstu`);
    if (d.data !== null && !poprawnaData(d.data)) b.push(`dokument ${d.id}: data ${d.data}`);
  }
  const fakty = new Set();
  for (const f of sprawa.stanFaktyczny?.fakty ?? []) {
    if (!/^sf\d+$/.test(f.id) || fakty.has(f.id)) b.push(`fakt ${f.id}: identyfikator sf1, sf2, … bez powtórzeń`);
    fakty.add(f.id);
    if (!f.tresc) b.push(`fakt ${f.id}: brak treści`);
    if (f.data !== null && !poprawnaData(f.data)) b.push(`fakt ${f.id}: data ${f.data} (RRRR-MM-DD albo null)`);
    if (!STATUSY_FAKTU.includes(f.status)) b.push(`fakt ${f.id}: status ${f.status}`);
    if (!['model', 'uzytkownik'].includes(f.zrodlo)) b.push(`fakt ${f.id}: zrodlo ${f.zrodlo}`);
    if (typeof f.zatwierdzony !== 'boolean') b.push(`fakt ${f.id}: zatwierdzony nie jest wartością logiczną`);
    for (const d of lista(f.dokumenty)) if (!dok.has(d)) b.push(`fakt ${f.id}: nieznany dokument ${d}`);
    const fr = f.fragment;
    if (!fr || !dok.has(fr.dokument) || !lista(f.dokumenty).includes(fr.dokument)) b.push(`fakt ${f.id}: fragment.dokument musi być dokumentem faktu`);
    else if (dok.get(fr.dokument).tekst.slice(fr.od, fr.do) !== fr.cytat) b.push(`fakt ${f.id}: cytat nie zgadza się z pozycjami ${fr.od}–${fr.do} w ${fr.dokument}`);
  }
  const idx = indeksGlobalny(sprawa);
  sprawa.pisma.forEach((p, k) => {
    if (p.id !== `p${k + 1}`) b.push(`pismo ${p.id}: oczekiwano p${k + 1}`);
    if (!STRONY_PISMA.includes(p.strona)) b.push(`pismo ${p.id}: strona ${p.strona}`);
    if (typeof p.tekst !== 'string' || !p.tekst) b.push(`pismo ${p.id}: brak tekstu`);
    if (p.rozbior?.pismo?.id !== p.id) b.push(`pismo ${p.id}: rozbior.pismo.id = ${p.rozbior?.pismo?.id}`);
    for (const w of p.rozbior.wezly) {
      const g = `${p.id}__${w.id}`;
      if (w.id.includes('__')) b.push(`${g}: identyfikator lokalny z „__”`);
      if ('dokument' in w) b.push(`${g}: pole dokument (rozbiór w sprawie ma tylko węzły pisma)`);
      if (p.zatwierdzenia?.[w.id] !== true) b.push(`${g}: niezatwierdzony`);
      const fr = w.fragment;
      if (!fr?.cytat) b.push(`${g}: brak fragment.cytat`);
      else if (p.tekst.slice(fr.od, fr.do) !== fr.cytat) b.push(`${g}: cytat nie zgadza się z pozycjami ${fr.od}–${fr.do}`);
      for (const pole of POLA_ODWOLAN) {
        for (const cel of lista(w[pole])) {
          if (typeof cel !== 'string' || !cel.includes('__')) continue;
          const dozwolone = ZEWNETRZNE[w.rodzaj];
          if (!dozwolone || !(pole in dozwolone)) { b.push(`${g}.${pole} → ${cel}: pole nie przyjmuje odwołań zewnętrznych`); continue; }
          const c = idx.get(cel);
          if (!c) { b.push(`${g}.${pole} → ${cel}: cel nie istnieje`); continue; }
          if (c.fakt && !c.fakt.zatwierdzony) b.push(`${g}.${pole} → ${cel}: fakt niezatwierdzony`);
          if (c.pismo && c.kolejnosc >= k) b.push(`${g}.${pole} → ${cel}: cel nie jest we wcześniejszym piśmie`);
          if (dozwolone[pole] && !dozwolone[pole].includes(c.rodzaj)) b.push(`${g}.${pole} → ${cel}: rodzaj celu ${c.rodzaj}`);
          if (['powtarza', 'zmienia'].includes(pole) && c.strona !== p.strona) b.push(`${g}.${pole} → ${cel}: cel musi być pismem tej samej strony`);
        }
      }
    }
  });
  if (sprawa.biezace !== null && !sprawa.pisma.some((p) => p.id === sprawa.biezace)) b.push(`biezace: ${sprawa.biezace}`);
  return b;
}

/** Rozbiór z węzłami zewnętrznymi dodanymi jako zaślepki (z polem dokument), żeby przeszedł obecną walidację. */
function zZaslepkami(sprawa, pismo, { bezNowychPol = false } = {}) {
  const idx = indeksGlobalny(sprawa);
  const r = structuredClone(pismo.rozbior);
  const zaslepki = new Set();
  for (const w of r.wezly) {
    if (bezNowychPol) { delete w.powtarza; delete w.zmienia; }
    for (const pole of POLA_ODWOLAN) for (const cel of lista(w[pole])) if (typeof cel === 'string' && cel.includes('__')) zaslepki.add(cel);
  }
  r.dokumenty = [...(r.dokumenty ?? [])];
  for (const id of zaslepki) {
    const c = idx.get(id);
    const dokument = id.split('__')[0];
    if (!r.dokumenty.some((d) => d.id === dokument)) {
      const rola = c.fakt ? 'zalacznik' : c.strona === pismo.strona ? 'wlasne' : c.strona === 'sad' ? 'sad' : 'przeciwnik';
      r.dokumenty.push({ id: dokument, rola });
    }
    const z = { id, rodzaj: c.rodzaj, tresc: c.fakt?.tresc ?? c.wezel.tresc, dokument };
    if (c.rodzaj === 'atak') Object.assign(z, { typ: c.wezel.typ, cel: id });
    if (c.rodzaj === 'odeslanie') z.cel = id;
    if (c.rodzaj === 'oparcie') z.typ = c.wezel.typ;
    r.wezly.push(z);
  }
  return { rozbior: r, zaslepki };
}

// ------------------------------------------------------------------ 1. pliki a kontrakt

for (const nazwa of SPRAWY) {
  const { sprawa, oczekiwania } = dane[nazwa];

  test(`${nazwa}: sprawa zgodna z kontraktem (sprawdzone własnym kodem), cytaty i pozycje z tekstów`, () => {
    const b = bledyKontraktu(sprawa);
    assert.deepEqual(b, [], `Niezgodności z kontraktem:\n${b.join('\n')}`);
    assert.ok(sprawa.stanFaktyczny.fakty.length >= 8 && sprawa.stanFaktyczny.fakty.length <= 12, 'od 8 do 12 faktów');
    assert.ok(sprawa.stanFaktyczny.fakty.some((f) => !f.zatwierdzony), 'jeden fakt niezatwierdzony (sprawdza, że nie trafia do mapy)');
    assert.deepEqual(sprawa.pisma.map((p) => p.strona), ['moja', 'przeciwnik', 'moja']);
  });

  test(`${nazwa}: sprawa zgodna ze schemat/sprawa.schema.json`, async (t) => {
    if (!(await istnieje('../schemat/sprawa.schema.json'))) {
      t.skip('schemat/sprawa.schema.json jeszcze nie istnieje (agent 1); kontrakt sprawdza test wyżej własnym kodem');
      return;
    }
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    ajv.addSchema(await json('../schemat/pismo.schema.json'));
    const sprawdz = ajv.compile(await json('../schemat/sprawa.schema.json'));
    assert.equal(sprawdz(sprawa), true, JSON.stringify(sprawdz.errors, null, 2));
  });

  test(`${nazwa}: każdy rozbiór zgodny ze schematem pisma`, async (t) => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    const schemat = await json('../schemat/pismo.schema.json');
    // pola z silnika pojedynku: z kontraktu (powtarza, zmienia) i spoza niego (oparcie.wskazuje, regula.rola)
    const NOWE = { twierdzenie: ['powtarza', 'zmienia'], oparcie: ['wskazuje'], regula: ['rola'] };
    const brakujace = Object.entries(NOWE).flatMap(([r, pola]) => pola.filter((x) => !schemat.$defs[r].properties[x]).map((x) => `${r}.${x}`));
    if (brakujace.length) t.diagnostic(`Schemat pisma nie ma jeszcze pól ${brakujace.join(', ')} (silnik pojedynku, agent 3); przed sprawdzeniem są usuwane.`);
    const sprawdz = ajv.compile(schemat);
    for (const p of sprawa.pisma) {
      const r = structuredClone(p.rozbior);
      for (const w of r.wezly) for (const x of NOWE[w.rodzaj] ?? []) if (brakujace.includes(`${w.rodzaj}.${x}`)) delete w[x];
      assert.equal(sprawdz(r), true, `${p.id}: ${JSON.stringify(sprawdz.errors, null, 2)}`);
    }
  });

  test(`${nazwa}: każdy rozbiór przechodzi silnik/walidacja.js (węzły zewnętrzne jako zaślepki)`, () => {
    for (const p of sprawa.pisma) {
      const { rozbior, zaslepki } = zZaslepkami(sprawa, p, { bezNowychPol: true });
      const bledy = waliduj(rozbior).filter((e) => !zaslepki.has(e.wezel));
      assert.deepEqual(bledy, [], `${p.id}: ${JSON.stringify(bledy, null, 2)}`);
    }
  });

  test(`${nazwa}: waliduj z opcją zewnetrzne (kontrakt silnika)`, (t) => {
    // próba: odwołanie zewnętrzne podane w opcji przechodzi tylko wtedy, gdy walidacja zna opcję
    const proba = { wersja: '0.1', pismo: { id: 'p2' }, wezly: [{ id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t1', tresc: 'x' }] };
    if (waliduj(proba, { zewnetrzne: new Map([['p1__t1', 'twierdzenie']]) }).length) {
      t.skip('silnik/walidacja.js nie przyjmuje jeszcze opcji { zewnetrzne } (agent 3); rozbiory sprawdza test z zaślepkami');
      return;
    }
    const idx = indeksGlobalny(sprawa);
    sprawa.pisma.forEach((p, k) => {
      const zewnetrzne = new Map([...idx].filter(([, c]) => c.fakt ? c.fakt.zatwierdzony : c.kolejnosc < k).map(([id, c]) => [id, c.rodzaj]));
      const bledy = waliduj(p.rozbior, { zewnetrzne });
      assert.deepEqual(bledy, [], `${p.id}: ${JSON.stringify(bledy, null, 2)}`);
    });
  });

  test(`${nazwa}: oczekiwania wskazują istniejące węzły, pisma i fakty`, () => {
    const idx = indeksGlobalny(sprawa);
    const zle = [];
    const sprawdzId = (id, gdzie) => { if (!idx.has(id)) zle.push(`${gdzie}: ${id}`); };
    assert.deepEqual(oczekiwania.rundy.map((r) => r.pismo), sprawa.pisma.map((p) => p.id));
    for (const r of oczekiwania.rundy) {
      const autor = sprawa.pisma.find((p) => p.id === r.pismo).strona;
      assert.equal(r.autor, autor, `${r.pismo}: autor`);
      for (const [s, cz] of Object.entries(r.perspektywy)) {
        for (const x of [...cz.odpowiedzi, ...cz.zarzuty]) {
          sprawdzId(x.wezel, `${r.pismo}.${s}`);
          for (const id of lista(x.przez)) sprawdzId(id, `${r.pismo}.${s}.przez`);
          if (x.cel) sprawdzId(x.cel, `${r.pismo}.${s}.cel`);
          if (!x.uzasadnienie) zle.push(`${r.pismo}.${s} ${x.wezel}: brak uzasadnienia`);
        }
        for (const x of cz.stanSporu) sprawdzId(x.zadanie, `${r.pismo}.${s}.stanSporu`);
        for (const x of [...cz.wady, ...cz.doOdpowiedzi]) for (const id of lista(x.wezly)) sprawdzId(id, `${r.pismo}.${s}`);
        // odpowiedzi dotyczą twierdzeń tej strony z pism do bieżącego włącznie
        for (const x of cz.odpowiedzi) {
          const c = idx.get(x.wezel);
          if (c?.rodzaj !== 'twierdzenie' || c.strona !== s) zle.push(`${r.pismo}.${s}.odpowiedzi ${x.wezel}: to nie jest twierdzenie strony ${s}`);
        }
      }
      for (const grupa of ['wymagane', 'zakazane', 'opcjonalne']) {
        for (const u of r.usterki[grupa]) {
          for (const id of lista(u.wezly)) sprawdzId(id, `${r.pismo}.usterki.${grupa}`);
          if (!u.uzasadnienie) zle.push(`${r.pismo}.usterki.${grupa} ${u.kod}: brak uzasadnienia`);
        }
      }
    }
    assert.deepEqual(zle, []);
  });
}

test('wzorcowa: każda wada wpisana celowo ma usterkę wymaganą w oczekiwaniach', () => {
  const { oczekiwania } = dane.wzorcowa;
  const wymagane = oczekiwania.rundy.flatMap((r) => r.usterki.wymagane.map((u) => `${u.kod}:${lista(u.wezly).join(',')}`));
  for (const k of [
    'niezaprzeczone:p1__t6', 'niezaprzeczone:p1__t7', // przemilczane twierdzenie (kontrola pojedynczego pisma)
    'atak_bez_podstaw:p2__a4', // zarzut bez podstawy
    'sprzecznosc_z_wlasnym_pismem:p3__t2,p1__t3', // sprzeczność z własnym wcześniejszym pismem
    'sprzecznosc_z_dokumentem:p2__t1,fakt__sf8', // twierdzenie sprzeczne z dokumentem
    'zarzut_bez_odpowiedzi:p2__a3', 'zmiana_stanowiska_bez_wyjasnienia:p3__t3,p1__t5', 'dowod_spoza_akt:p2__o6', 'dowod_spoza_akt:p3__o3',
  ]) assert.ok(wymagane.includes(k), `brak w oczekiwaniach: ${k}`);
  // zaprzeczone bez dowodu: moment zgłoszenia nie jest ustalony w kontrakcie, więc usterka opcjonalna, a punkt do odpowiedzi wymagany
  const p3 = oczekiwania.rundy[2];
  assert.ok(p3.usterki.opcjonalne.some((u) => u.kod === 'zaprzeczone_bez_dowodu' && u.wezly.includes('p2__t3')));
  assert.ok(p3.perspektywy.przeciwnik.doOdpowiedzi.some((d) => d.wezly.includes('p2__t3')));
  const p2 = oczekiwania.rundy[1].perspektywy.moja;
  assert.deepEqual(p2.odpowiedzi.filter((o) => o.stan === 'przemilczane').map((o) => o.wezel), ['p1__t6', 'p1__t7']);
  assert.equal(p2.zarzuty.find((z) => z.wezel === 'p2__a4').stan, 'bez_podstawy');
});

// ------------------------------------------------------------------ 2. od sprawy do raportów (po scaleniu)

const modulySprawy = await istnieje('../sprawa/sprawa.js');
const modulPojedynku = await istnieje('../silnik/pojedynek.js');
const powodPominiecia = [!modulySprawy && 'sprawa/sprawa.js (agent 1)', !modulPojedynku && 'silnik/pojedynek.js (agent 3)'].filter(Boolean);

for (const nazwa of SPRAWY) {
  test(`${nazwa}: walidujSprawe, zbudujMape i sprawdzMape po każdej rundzie zgadzają się z oczekiwaniami`, async (t) => {
    if (powodPominiecia.length) {
      t.skip(`do scalenia: brak modułu ${powodPominiecia.join(' i ')}`);
      return;
    }
    const { walidujSprawe, zbudujMape } = await import('../sprawa/sprawa.js');
    const { sprawdzMape } = await import('../silnik/pojedynek.js');
    const { wczytajZasoby, uruchom } = await import('../silnik/node.js');
    const { reguly, biblioteka } = await wczytajZasoby();
    const { sprawa, oczekiwania } = dane[nazwa];

    assert.deepEqual(walidujSprawe(sprawa), [], 'walidujSprawe: sprawa wzorcowa powinna być bez błędów');
    const twarde = [];
    for (const runda of oczekiwania.rundy) {
      const mapa = zbudujMape(sprawa, { doPisma: runda.pismo });
      const niezatwierdzone = sprawa.stanFaktyczny.fakty.filter((f) => !f.zatwierdzony).map((f) => `fakt__${f.id}`);
      for (const id of niezatwierdzone) assert.ok(!mapa.fakty.some((f) => f.id === id), `${runda.pismo}: niezatwierdzony ${id} w mapie`);
      assert.deepEqual(mapa.pominiete, [], `${runda.pismo}: wszystkie węzły są zatwierdzone, nic nie powinno wypaść`);
      const raport = await sprawdzMape(mapa, { reguly, biblioteka, uruchom, doPisma: runda.pismo });
      const r = porownajRunde(raport, runda, { aliasy: oczekiwania.aliasy_kodow, slowaZakazane: oczekiwania.slowa_zakazane });
      for (const m of r.miekkie) t.diagnostic(`miękka różnica: ${m}`);
      twarde.push(...r.twarde);
    }
    assert.deepEqual(twarde, [], `Raport różni się od wzorca (${nazwa}):\n${twarde.join('\n')}`);
  });
}

test('obie sprawy: rozbiór w sprawie przez atrapę modelu zwracającą ręczne rozbiory', async (t) => {
  const plik = '../rozbior/w-sprawie.js';
  if (!modulySprawy || !(await istnieje(plik))) {
    t.skip(`do scalenia: brak modułu ${!modulySprawy ? 'sprawa/sprawa.js (agent 1)' : 'rozbior/w-sprawie.js z rozbierzWSprawie (agent 2)'}`);
    return;
  }
  const { rozbierzWSprawie } = await import(plik);
  const { kontekstDlaPisma } = await import('../sprawa/sprawa.js');
  const { wczytajZasoby } = await import('../silnik/node.js');
  const { biblioteka } = await wczytajZasoby();
  for (const { p, sprawa } of SPRAWY.flatMap((n) => dane[n].sprawa.pisma.map((x) => ({ p: x, sprawa: dane[n].sprawa })))) {
    const odpowiedz = structuredClone(p.rozbior);
    for (const w of odpowiedz.wezly) { delete w.fragment.od; delete w.fragment.do; }
    const atrapa = { zapytaj: async () => JSON.stringify(odpowiedz) };
    const wynik = await rozbierzWSprawie({ tekst: p.tekst, pismo: { id: p.id, strona: p.strona, typ: p.typ }, kontekst: kontekstDlaPisma(sprawa, p.id), klientModelu: atrapa, biblioteka, maxProb: 1 });
    assert.equal(wynik.poprawny, true, `${sprawa.id} ${p.id}: ${JSON.stringify(wynik.bledy)}`);
    assert.deepEqual(powiazaniaZewnetrzne(wynik.rozbior).map((x) => `${x.wezel}.${x.pole}→${x.cel}`).sort(), powiazaniaZewnetrzne(p.rozbior).map((x) => `${x.wezel}.${x.pole}→${x.cel}`).sort());
  }
});

// ------------------------------------------------------------------ 3. porównanie raportu i jakość powiązań

test('porównanie: raport zbudowany z oczekiwań nie ma różnic (oczekiwania są wewnętrznie spójne)', () => {
  for (const nazwa of SPRAWY) {
    const { oczekiwania } = dane[nazwa];
    for (const runda of oczekiwania.rundy) {
      const r = porownajRunde(raportZOczekiwan(runda, { aliasy: oczekiwania.aliasy_kodow }), runda, { aliasy: oczekiwania.aliasy_kodow, slowaZakazane: oczekiwania.slowa_zakazane });
      assert.deepEqual(r, { twarde: [], miekkie: [] }, `${nazwa} ${runda.pismo}`);
    }
  }
});

test('porównanie: różnice są czytelne (element, oczekiwane, otrzymane)', () => {
  const { oczekiwania } = dane.wzorcowa;
  const runda = oczekiwania.rundy[1];
  const opcje = { aliasy: { sprzecznosc_z_dokumentem: 'sprzeczne_z_dokumentem' }, slowaZakazane: oczekiwania.slowa_zakazane };
  const raport = raportZOczekiwan(runda, opcje);
  raport.perspektywy.moja.odpowiedzi.find((o) => o.wezel === 'p1__t6').stan = 'przyznane';
  raport.perspektywy.moja.zarzuty = raport.perspektywy.moja.zarzuty.filter((z) => z.wezel !== 'p2__a4');
  raport.perspektywy.przeciwnik.stanSporu[0].poprzedni = 'zamkniete';
  raport.usterki = raport.usterki.filter((u) => u.kod !== 'atak_bez_podstaw');
  raport.usterki.push({ kod: 'chybiony', strona: 'przeciwnik', wezly: ['p2__a1'], waga: 'ostrzezenie', opis: 'x', poprawka: 'y' });
  raport.usterki.push({ kod: 'zbedny', strona: 'moja', wezly: ['p1__o1'], waga: 'uwaga', opis: 'x' });
  raport.zastrzezenia = [];
  raport.perspektywy.przeciwnik.wady[0].opis = 'Zarzut obalony przez powoda.';
  const r = porownajRunde(raport, runda, opcje);
  const t = r.twarde.join('\n');
  assert.match(t, /\[p2\] moja\.odpowiedzi p1__t6: oczekiwano „przemilczane”, otrzymano „przyznane”/);
  assert.match(t, /\[p2\] moja\.zarzuty p2__a4: brak elementu; oczekiwano stanu „bez_podstawy”/);
  assert.match(t, /usterki: brak atak_bez_podstaw \[przeciwnik\] \(p2__a4\); brak usterek tego kodu/);
  assert.match(t, /usterki: jest chybiony \[przeciwnik\] \(p2__a1\), a wzorzec jej nie dopuszcza/);
  assert.match(t, /zbedny \[moja\] \(p1__o1\) nie ma pola poprawka/);
  assert.match(t, /zastrzeżenia nie wspominają „przemilczane”/);
  assert.match(t, /słowo zakazane „obalone”|słowo zakazane „obalony”/);
  assert.ok(r.miekkie.some((m) => /przeciwnik\.stanSporu p2__z1: poprzedni „zamkniete”, oczekiwano \(brak\)/.test(m)), r.miekkie.join('\n'));
  // alias: kod silnika inny niż w oczekiwaniach
  assert.equal(kodSilnika('sprzecznosc_z_dokumentem', opcje.aliasy), 'sprzeczne_z_dokumentem');
  assert.ok(!t.includes('sprzecznosc_z_dokumentem'), 'usterka pod kodem z aliasu jest rozpoznana');
});

// dane zmyślone: tekst pisma, rozbiór wzorcowy i trzy wersje „modelu”
const TEKST = 'Pozwany przyznaje zawarcie umowy. Pozwany zaprzecza, aby odebrał roboty. Roboty mają wady. Termin minął dawno.';
const poz = (cytat) => ({ cytat, od: TEKST.indexOf(cytat), do: TEKST.indexOf(cytat) + cytat.length });
const WZOR = {
  wersja: '0.1', pismo: { id: 'p2' },
  wezly: [
    { id: 'x1', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t1', tresc: 'a', fragment: poz('Pozwany przyznaje zawarcie umowy.') },
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t4', tresc: 'a', fragment: poz('Pozwany zaprzecza, aby odebrał roboty.') },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'a', wyklucza: ['fakt__sf8'], fragment: poz('Roboty mają wady.') },
    { id: 'a2', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'a', fragment: poz('Termin minął dawno.') },
  ],
};

test('jakość powiązań: identyczny rozbiór z innymi identyfikatorami daje 100%', () => {
  const model = structuredClone(WZOR);
  model.wezly.forEach((w, i) => { w.id = `m${i}`; });
  const w = porownajPowiazania(model, WZOR);
  assert.deepEqual([w.precyzja, w.czulosc, w.f1], [1, 1, 1]);
  assert.equal(w.zgodne.length, 4);
  assert.deepEqual([w.brakujace, w.nadmiarowe, w.innyCel, w.innePole], [[], [], [], []]);
});

test('jakość powiązań: zły cel, brak powiązania i nadmiarowe powiązanie', () => {
  const model = {
    wersja: '0.1', pismo: { id: 'p2' },
    wezly: [
      // to samo źródło, cytat bez pozycji, ale ten sam cel: zgodne
      { id: 'm1', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t1', tresc: 'a', fragment: { cytat: 'przyznaje zawarcie umowy' } },
      // to samo źródło, inny cel: różnica „inny cel”
      { id: 'm2', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t3', tresc: 'a', fragment: poz('Pozwany zaprzecza, aby odebrał roboty.') },
      // twierdzenie bez wyklucza (brak powiązania z faktem) i atak w tym samym miejscu: nadmiarowy
      { id: 'm3', rodzaj: 'twierdzenie', tresc: 'a', fragment: poz('Roboty mają wady.') },
      { id: 'm4', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'a', fragment: poz('Roboty mają wady.') },
      // ten sam cel co zarzut a2 we wzorcu, ale w innym polu (przeciw zamiast cel): różnica „inne pole”
      { id: 'm5', rodzaj: 'zadanie', tresc: 'a', przeciw: 'p1__z1', fragment: poz('Termin minął dawno.') },
    ],
  };
  const w = porownajPowiazania(model, WZOR);
  assert.equal(w.liczby.model, 4, 'twierdzenie m3 bez odwołań nie jest powiązaniem');
  assert.equal(w.liczby.wzorzec, 4);
  assert.equal(w.liczby.zgodne, 1);
  assert.equal(w.precyzja, 1 / 4);
  assert.equal(w.czulosc, 1 / 4);
  assert.deepEqual(w.innyCel.map((x) => [x.model.cel, x.wzorzec.cel]), [['p1__t3', 'p1__t4']]);
  assert.deepEqual(w.innePole.map((x) => [x.model.pole, x.wzorzec.pole]), [['przeciw', 'cel']]);
  assert.deepEqual(w.brakujace.map((x) => `${x.wezel}.${x.pole}`).sort(), ['a1.cel', 'a2.cel', 't1.wyklucza']);
  assert.deepEqual(w.nadmiarowe.map((x) => `${x.wezel}.${x.pole}`).sort(), ['m2.cel', 'm4.cel', 'm5.przeciw']);
  // bez wymogu zgodności pola przeciw/cel do tego samego celu się liczy
  assert.equal(porownajPowiazania(model, WZOR, { scislePole: false }).liczby.zgodne, 2);
  const tekst = raportTekstowy(w);
  assert.match(tekst, /precyzja 25\.0%, czułość 25\.0%/);
  assert.match(tekst, /brakuje \(jest we wzorcu\): t1 \(twierdzenie\)\.wyklucza → fakt__sf8/);
  assert.match(tekst, /inny cel: model m2 \(atak\)\.cel → p1__t3/);
});

test('jakość powiązań: zgodność źródeł po pozycjach i po cytatach, puste rozbiory', () => {
  assert.equal(zgodnoscZrodel({ od: 0, do: 10 }, { od: 5, do: 20 }), 0.5);
  assert.equal(zgodnoscZrodel({ od: 0, do: 10 }, { od: 10, do: 20 }), 0);
  assert.equal(zgodnoscZrodel({ cytat: 'Roboty  mają „wady”' }, { cytat: 'roboty mają "wady". Termin' }), 1);
  assert.equal(zgodnoscZrodel({ cytat: 'wady' }, { cytat: 'Roboty mają wady.' }), 0, 'za krótki cytat nie wskazuje miejsca');
  const pusty = porownajPowiazania({ wezly: [] }, { wezly: [] });
  assert.deepEqual([pusty.precyzja, pusty.czulosc, pusty.f1], [null, null, null]);
});

test('jakość powiązań: sprawa wzorcowa wobec siebie i wobec zepsutej kopii (porownajSprawe)', () => {
  const { sprawa } = dane.wzorcowa;
  assert.equal(porownajSprawe(sprawa, sprawa).razem.f1, 1);
  const zepsuta = structuredClone(sprawa);
  const p3 = zepsuta.pisma[2].rozbior.wezly;
  p3.find((w) => w.id === 't2').wyklucza = []; // model nie zauważył sprzeczności z pozwem
  p3.find((w) => w.id === 'a1').cel = 'p2__t2'; // zaprzeczenie trafia w złe twierdzenie
  const w = porownajSprawe(zepsuta, sprawa);
  assert.equal(w.pisma.p2.f1, 1);
  assert.deepEqual(w.pisma.p3.brakujace.map((x) => `${x.wezel}.${x.pole}→${x.cel}`).sort(), ['a1.cel→p2__t1', 't2.wyklucza→p1__t3']);
  assert.deepEqual(w.pisma.p3.innyCel.map((x) => x.model.cel), ['p2__t2']);
  assert.equal(w.razem.liczby.wzorzec, 20);
  assert.equal(w.razem.liczby.zgodne, 18);
});
