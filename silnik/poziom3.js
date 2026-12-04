// Poziom 3: scenariusze, w których żądanie upada mimo prawdziwości twierdzeń autora,
// oraz przedawnienie liczone kodem. Wyliczenie scenariuszy robi clingo (silnik/poziom3.lp).
import { dokumentWezla } from './walidacja.js';
import { zrodlaPodstawy } from './biblioteka.js';
import { czesciZadania, twierdzeniaZPolem } from './daty.js';
import { policzPrzedawnienie } from './przedawnienie.js';
import { rozbierzAtom } from './wynik.js';

const q = (id) => `"${id}"`;
const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const unikalne = (t) => [...new Set(t)].sort();

/** Modele zwrócone przez `uruchom`: tablica atomów z polem `modele`, tablica tablic albo jeden model. */
export function modeleZWyniku(wynik) {
  if (Array.isArray(wynik?.modele)) return wynik.modele;
  if (Array.isArray(wynik) && wynik.length && Array.isArray(wynik[0])) return wynik;
  return [wynik ?? []];
}

function datyPrzedawnienia(rozbior, z) {
  const zSkladnikow = z.data_wymagalnosci !== undefined || (z.skladniki ?? []).some((s) => s.data_wymagalnosci !== undefined);
  const wymagalnosc = zSkladnikow
    ? czesciZadania(rozbior, z).map((c) => c.wymagalnosc?.data).filter(Boolean)
    : twierdzeniaZPolem(rozbior, z.id, 'data_wymagalnosci').map((t) => t.data_wymagalnosci);
  return {
    wymagalnosc: unikalne(wymagalnosc),
    oddanie: unikalne(twierdzeniaZPolem(rozbior, z.id, 'data_oddania').map((t) => t.data_oddania)),
    wniesienie: rozbior.pismo.data_wniesienia,
  };
}

/** Pary (żądanie, zarzut) z faktami dla poziom3.lp. */
export function przygotujScenariusze(rozbior, bib, stanyWezlow = {}) {
  const wezly = new Map(rozbior.wezly.map((w) => [w.id, w]));
  const wPismie = (w) => dokumentWezla(rozbior, w) === rozbior.pismo.id;
  const atakowane = new Set(rozbior.wezly.filter((w) => w.rodzaj === 'atak').map((w) => w.cel));
  const rekordy = new Map();
  for (const r of rozbior.wezly) {
    if (r.rodzaj !== 'regula' || !wPismie(r) || r.wzorzec === undefined) continue;
    const z = wezly.get(r.skutek);
    const podstawa = bib.podstawy.get(r.wzorzec);
    if (!z || z.rodzaj !== 'zadanie' || !wPismie(z) || !podstawa) continue;
    for (const zarzut of podstawa.zarzuty ?? []) {
      const klucz = `${z.id}|${zarzut.id}`;
      if (rekordy.has(klucz)) continue;
      const wszystkie = rozbior.wezly
        .filter((t) => t.rodzaj === 'twierdzenie' && wPismie(t) && lista(t.uprzedza).includes(zarzut.id))
        .map((t) => t.id);
      // twierdzenie, które przeciwnik atakuje (albo które upadło), uprzedza zarzut tylko spornie
      const sporne = wszystkie.filter((id) => atakowane.has(id) || stanyWezlow[id] === 'podwazony');
      const uprzedzajace = wszystkie.filter((id) => !sporne.includes(id));
      const przedawnienie = zarzut.przedawnienie ? policzPrzedawnienie(datyPrzedawnienia(rozbior, z), zarzut.przedawnienie) : null;
      rekordy.set(klucz, { zadanie: z.id, regula: r.id, podstawa, zarzut, uprzedzajace, sporne, przedawnienie });
    }
  }
  const out = [];
  for (const { zadanie, zarzut, uprzedzajace, sporne, przedawnienie } of rekordy.values()) {
    const za = [q(zadanie), q(zarzut.id)].join(',');
    out.push(`scen_mozliwy(${za}).`);
    if (uprzedzajace.length) out.push(`scen_uprzedzony(${za}).`);
    if (przedawnienie?.wynik === 'nie_uplynal') out.push(`scen_nie_zachodzi(${za}).`);
    if (przedawnienie?.wynik === 'zalezy' || sporne.length) out.push(`scen_zalezy(${za}).`);
    if (zarzut.skutek === 'czesciowe_oddalenie') out.push(`scen_czesciowy(${q(zarzut.id)}).`);
    if (zarzut.skutek === 'zalezy_od_oceny') out.push(`scen_ocena(${q(zarzut.id)}).`);
  }
  return { rekordy, fakty: [...new Set(out)].join('\n') + '\n' };
}

function opisPrzedawnienia(p) {
  if (!p) return '';
  return ' Obliczenie terminu: ' + p.warianty.map((w) => {
    const wynik = { uplynal: 'upłynął', nie_uplynal: 'nie upłynął', zalezy: 'zależy od oceny', brak_danych: 'nie policzono' }[w.wynik];
    return `${w.nazwa}: ${wynik} (${w.opis})${w.uwagi.length ? ` ${w.uwagi.join(' ')}` : ''}`;
  }).join('; ') + '.';
}

function scenariusz(rekord, skutek, t) {
  const { zadanie, zarzut, podstawa, uprzedzajace, sporne, przedawnienie } = rekord;
  const oceny = (podstawa.oceny ?? []).filter((o) => lista(o.dotyczy).includes(`zarzut:${zarzut.id}`)).map((o) => o.tresc);
  const nazwa = zarzut.nazwa;
  let opis;
  if (skutek === 'nie_upada' && uprzedzajace.length) {
    opis = `Pismo uprzedza zarzut „${nazwa}” twierdzeniem ${uprzedzajace.map(t).join(', ')}. Jeżeli to twierdzenie się obroni, zarzut nie obali żądania.`;
  } else if (skutek === 'nie_upada') {
    opis = `Zarzut „${nazwa}” nie zachodzi według obliczenia w żadnym wariancie.`;
  } else {
    const jak = { upada: 'żądanie upada', upada_w_czesci: 'żądanie upada w części', zalezy_od_oceny: 'to, czy żądanie upada, zależy od oceny' }[skutek];
    opis = `Jeżeli przeciwnik podniesie i udowodni zarzut „${nazwa}”, ${jak}, choć twierdzenia pisma są prawdziwe. Pismo tego zarzutu nie uprzedza.${zarzut.opis ? ` ${zarzut.opis}` : ''}`;
    if (sporne.length) opis += ` Twierdzenie ${sporne.map(t).join(', ')}, które miało uprzedzić zarzut, przeciwnik podważa; od jego oceny zależy wynik.`;
    if (skutek === 'zalezy_od_oceny' && oceny.length) opis += ` Ocena: ${oceny.join(' ')}`;
  }
  opis += opisPrzedawnienia(przedawnienie);
  return {
    zadanie,
    zarzut: zarzut.id,
    nazwa,
    opis,
    uprzedzony: uprzedzajace.length > 0,
    zrodlo: zrodlaPodstawy(podstawa, zarzut.zrodla),
    skutek,
    podstawa: podstawa.id,
    ciezar_dowodu: zarzut.ciezar_dowodu,
    przeslanki: (zarzut.przeslanki ?? []).map((p) => p.tresc),
    uprzedzajace,
    uprzedzajace_sporne: sporne,
    oparte_na_niezweryfikowanej: podstawa.status !== 'zweryfikowana',
    ...(przedawnienie ? { przedawnienie } : {}),
  };
}

/** Usterki z przedawnienia policzonego kodem (tylko gdy pismo zarzutu nie uprzedza). */
function usterkiPrzedawnienia(rekordy, t) {
  const usterki = [];
  for (const r of rekordy.values()) {
    const p = r.przedawnienie;
    if (!p || r.uprzedzajace.length) continue;
    const zrodlo = zrodlaPodstawy(r.podstawa, r.zarzut.zrodla);
    const wspolne = { wezly: [r.zadanie], poziom: 3, zrodlo, oparte_na_niezweryfikowanej: r.podstawa.status !== 'zweryfikowana' };
    const poprawka = `Sprawdź, czy bieg przedawnienia roszczenia z żądania ${t(r.zadanie)} został przerwany (art. 123 § 1 KC) albo czy zobowiązany zrzekł się zarzutu; jeśli tak, dopisz twierdzenie o tym z dowodem i oznacz je jako uprzedzające zarzut przedawnienia.`;
    if (p.wynik === 'uplynal') {
      usterki.push({ waga: 'usterka', kod: 'przedawnienie_uplynelo', ...wspolne, poprawka,
        opis: `Według dat z rozbioru termin przedawnienia roszczenia z żądania ${t(r.zadanie)} upłynął przed wniesieniem pisma w każdym wariancie.${opisPrzedawnienia(p)}` });
    } else if (p.wynik === 'zalezy' && p.warianty.some((w) => w.wynik === 'uplynal' || w.wynik === 'zalezy')) {
      usterki.push({ waga: 'ostrzezenie', kod: 'przedawnienie_zalezy_od_oceny', ...wspolne, poprawka,
        opis: `Czy roszczenie z żądania ${t(r.zadanie)} jest przedawnione, zależy od kwalifikacji (wybór terminu).${opisPrzedawnienia(p)}` });
    }
  }
  return usterki;
}

export async function sprawdzOdpornosc(rozbior, bib, { program, uruchom, stanyWezlow, t }) {
  const { rekordy, fakty } = przygotujScenariusze(rozbior, bib, stanyWezlow);
  if (!rekordy.size) return { scenariusze: [], usterki: [] };
  const wynik = await uruchom(`${fakty}\n${program}`, 0);
  const scenariusze = [];
  for (const model of modeleZWyniku(wynik)) {
    let para = null;
    let skutek = null;
    for (const { nazwa, arg } of model.map(rozbierzAtom)) {
      if (nazwa === 'podnosi') para = `${arg[0]}|${arg[1]}`;
      if (nazwa === 'skutek') skutek = arg[1];
    }
    if (para && rekordy.has(para)) scenariusze.push(scenariusz(rekordy.get(para), skutek, t));
  }
  const kolej = [...rekordy.keys()];
  scenariusze.sort((a, b) => kolej.indexOf(`${a.zadanie}|${a.zarzut}`) - kolej.indexOf(`${b.zadanie}|${b.zarzut}`));
  return { scenariusze, usterki: usterkiPrzedawnienia(rekordy, t) };
}
