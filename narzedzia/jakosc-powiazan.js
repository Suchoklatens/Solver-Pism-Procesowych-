// Jakość powiązań między pismami: porównanie odwołań zewnętrznych z rozbioru zrobionego przez model
// z rozbiorem wzorcowym (ręcznym). Odwołanie jest zewnętrzne, gdy wskazuje identyfikator globalny
// (zawiera „__”: węzeł wcześniejszego pisma `p1__t3` albo fakt `fakt__sf2`), zob. docs/notatki/kontrakty-pojedynek.md.
//
// Węzły modelu i wzorca mają różne identyfikatory lokalne, więc węzeł źródłowy dopasowuje się po miejscu
// w tekście pisma: nakładanie się fragmentów (od/do), a gdy pozycji brak, zawieranie się cytatów po normalizacji.
// Powiązanie modelu jest zgodne z powiązaniem wzorca, gdy: źródła się dopasowują, cel jest ten sam
// i (domyślnie) pole jest to samo. Dopasowanie jest jeden do jednego, zachłanne od największego nakładania.
//
//   porownajPowiazania(rozbiorModelu, rozbiorWzorcowy, opcje) -> { precyzja, czulosc, f1, zgodne, brakujace, nadmiarowe, innyCel, innePole }
//   porownajSprawe(sprawaModelu, sprawaWzorcowa, opcje)       -> { pisma: { p1: wynik, … }, razem }
//   raportTekstowy(wynik)                                     -> napis dla człowieka
//
// Wiersz poleceń: node narzedzia/jakosc-powiazan.js <model.json> <wzorzec.json> [--json] [--bez-pola]
// Każdy plik może być rozbiorem jednego pisma albo plikiem sprawy (z polem `pisma`).

/** Pola węzła, które mogą wskazywać inne węzły (wg schemat/pismo.schema.json i kontraktu pojedynku). */
export const POLA_ODWOLAN = ['cel', 'przeciw', 'ewentualne_wobec', 'spelnia', 'wyklucza', 'powtarza', 'zmienia', 'wspiera', 'skutek', 'przeslanki', 'dotyczy'];

const lista = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
export const jestZewnetrzne = (id) => typeof id === 'string' && id.includes('__');

/** Normalizacja cytatu do porównań: białe znaki, cudzysłowy, myślniki, wielkość liter. */
export function normalizuj(s) {
  return String(s ?? '')
    .replace(/­/g, '')
    .replace(/[„”“»«″]/g, '"')
    .replace(/[‘’‚′]/g, "'")
    .replace(/[–—‑−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Odwołania zewnętrzne rozbioru: [{ wezel, rodzaj, pole, cel, cytat, od, do }]. */
export function powiazaniaZewnetrzne(rozbior) {
  const wynik = [];
  for (const w of rozbior?.wezly ?? []) {
    if (!w || typeof w !== 'object') continue;
    for (const pole of POLA_ODWOLAN) {
      for (const cel of lista(w[pole])) {
        if (!jestZewnetrzne(cel)) continue;
        wynik.push({
          wezel: w.id, rodzaj: w.rodzaj, pole, cel,
          cytat: w.fragment?.cytat ?? '', od: w.fragment?.od, do: w.fragment?.do,
        });
      }
    }
  }
  return wynik;
}

/**
 * Stopień zgodności miejsc w tekście dwóch węzłów, od 0 do 1.
 * Z pozycjami: długość części wspólnej przez długość krótszego fragmentu.
 * Bez pozycji: 1, gdy znormalizowany cytat jednego zawiera cytat drugiego (krótszy co najmniej `minCytat` znaków), inaczej 0.
 */
export function zgodnoscZrodel(a, b, { minCytat = 8 } = {}) {
  const maPozycje = (x) => Number.isInteger(x.od) && Number.isInteger(x.do) && x.do > x.od;
  if (maPozycje(a) && maPozycje(b)) {
    const wspolne = Math.min(a.do, b.do) - Math.max(a.od, b.od);
    if (wspolne <= 0) return 0;
    return wspolne / Math.min(a.do - a.od, b.do - b.od);
  }
  const x = normalizuj(a.cytat);
  const y = normalizuj(b.cytat);
  if (!x || !y) return 0;
  const [krotszy, dluzszy] = x.length <= y.length ? [x, y] : [y, x];
  return krotszy.length >= minCytat && dluzszy.includes(krotszy) ? 1 : 0;
}

const iloraz = (a, b) => (b === 0 ? null : a / b);
const f1 = (p, r) => (p === null || r === null || p + r === 0 ? null : (2 * p * r) / (p + r));

/**
 * Porównuje odwołania zewnętrzne dwóch rozbiorów tego samego pisma.
 * opcje.prog: najmniejsza zgodność źródeł (domyślnie 0.5); opcje.scislePole: czy pole musi się zgadzać (domyślnie tak).
 * Precyzja = zgodne / powiązania modelu (null, gdy model nie podał żadnego); czułość = zgodne / powiązania wzorca (null, gdy wzorzec nie ma żadnego).
 */
export function porownajPowiazania(model, wzorzec, { prog = 0.5, scislePole = true, minCytat = 8 } = {}) {
  const M = powiazaniaZewnetrzne(model);
  const W = powiazaniaZewnetrzne(wzorzec);
  const pary = [];
  M.forEach((m, i) => W.forEach((w, j) => {
    const z = zgodnoscZrodel(m, w, { minCytat });
    if (z >= prog) pary.push({ i, j, z });
  }));
  pary.sort((a, b) => b.z - a.z || a.i - b.i || a.j - b.j);

  const wolneM = new Set(M.keys());
  const wolneW = new Set(W.keys());
  const zgodne = [];
  for (const { i, j, z } of pary) {
    if (!wolneM.has(i) || !wolneW.has(j)) continue;
    const m = M[i];
    const w = W[j];
    if (m.cel !== w.cel || (scislePole && m.pole !== w.pole)) continue;
    wolneM.delete(i);
    wolneW.delete(j);
    zgodne.push({ model: m, wzorzec: w, zgodnosc: Number(z.toFixed(3)) });
  }

  // wśród pozostałych: to samo źródło, inny cel albo inne pole (do listy różnic, nie do miar)
  const innyCel = [];
  const innePole = [];
  for (const { i, j } of pary) {
    if (!wolneM.has(i) || !wolneW.has(j)) continue;
    const m = M[i];
    const w = W[j];
    if (m.pole === w.pole && m.cel !== w.cel) innyCel.push({ model: m, wzorzec: w });
    else if (m.cel === w.cel && m.pole !== w.pole) innePole.push({ model: m, wzorzec: w });
  }

  const precyzja = iloraz(zgodne.length, M.length);
  const czulosc = iloraz(zgodne.length, W.length);
  return {
    liczby: { model: M.length, wzorzec: W.length, zgodne: zgodne.length },
    precyzja, czulosc, f1: f1(precyzja, czulosc),
    zgodne,
    brakujace: [...wolneW].map((j) => W[j]),
    nadmiarowe: [...wolneM].map((i) => M[i]),
    innyCel, innePole,
  };
}

/** Porównanie pismo po piśmie (po identyfikatorze pisma) i łącznie (sumy, nie średnia z pism). */
export function porownajSprawe(sprawaModelu, sprawaWzorcowa, opcje = {}) {
  const pismaModelu = new Map((sprawaModelu?.pisma ?? []).map((p) => [p.id, p]));
  const pisma = {};
  let model = 0;
  let wzorzec = 0;
  let zgodne = 0;
  for (const p of sprawaWzorcowa?.pisma ?? []) {
    const m = pismaModelu.get(p.id);
    const wynik = porownajPowiazania(m?.rozbior ?? { wezly: [] }, p.rozbior ?? { wezly: [] }, opcje);
    if (!m) wynik.uwaga = `Model nie ma pisma ${p.id}.`;
    pisma[p.id] = wynik;
    model += wynik.liczby.model;
    wzorzec += wynik.liczby.wzorzec;
    zgodne += wynik.liczby.zgodne;
  }
  const precyzja = iloraz(zgodne, model);
  const czulosc = iloraz(zgodne, wzorzec);
  return { pisma, razem: { liczby: { model, wzorzec, zgodne }, precyzja, czulosc, f1: f1(precyzja, czulosc) } };
}

const procent = (x) => (x === null ? '—' : `${(x * 100).toFixed(1)}%`);
const opis = (p) => `${p.wezel} (${p.rodzaj}).${p.pole} → ${p.cel}${p.cytat ? ` „${p.cytat.length > 70 ? `${p.cytat.slice(0, 67)}…` : p.cytat}”` : ''}`;

/** Raport dla człowieka z wyniku porownajPowiazania albo porownajSprawe. */
export function raportTekstowy(wynik) {
  const linie = [];
  const jedno = (nazwa, w) => {
    linie.push(`${nazwa}: precyzja ${procent(w.precyzja)}, czułość ${procent(w.czulosc)}, F1 ${procent(w.f1)} (zgodne ${w.liczby.zgodne}, model ${w.liczby.model}, wzorzec ${w.liczby.wzorzec})`);
    if (w.uwaga) linie.push(`  uwaga: ${w.uwaga}`);
    for (const x of w.brakujace ?? []) linie.push(`  brakuje (jest we wzorcu): ${opis(x)}`);
    for (const x of w.nadmiarowe ?? []) linie.push(`  nadmiarowe (tylko u modelu): ${opis(x)}`);
    for (const x of w.innyCel ?? []) linie.push(`  inny cel: model ${opis(x.model)}; wzorzec → ${x.wzorzec.cel}`);
    for (const x of w.innePole ?? []) linie.push(`  inne pole: model ${x.model.pole}, wzorzec ${x.wzorzec.pole} (${x.wzorzec.wezel} → ${x.wzorzec.cel})`);
  };
  if (wynik.pisma) {
    for (const [id, w] of Object.entries(wynik.pisma)) jedno(`Pismo ${id}`, w);
    jedno('Razem', wynik.razem);
  } else {
    jedno('Pismo', wynik);
  }
  return linie.join('\n');
}

// ------------------------------------------------------------------ wiersz poleceń

async function cli(argv) {
  const { readFile } = await import('node:fs/promises');
  const pliki = argv.filter((a) => !a.startsWith('--'));
  if (pliki.length !== 2) {
    console.error('Użycie: node narzedzia/jakosc-powiazan.js <model.json> <wzorzec.json> [--json] [--bez-pola]');
    process.exit(2);
  }
  const [model, wzorzec] = await Promise.all(pliki.map(async (p) => JSON.parse(await readFile(p, 'utf8'))));
  const opcje = { scislePole: !argv.includes('--bez-pola') };
  const wynik = Array.isArray(model.pisma) || Array.isArray(wzorzec.pisma)
    ? porownajSprawe(model, wzorzec, opcje)
    : porownajPowiazania(model, wzorzec, opcje);
  console.log(argv.includes('--json') ? JSON.stringify(wynik, null, 2) : raportTekstowy(wynik));
}

if (import.meta.url === `file://${process.argv[1]}`) await cli(process.argv.slice(2));
