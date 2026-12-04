// Daty w rozbiorze: zgodność odsetek z wymagalnością. Liczy kod, nie model i nie solver.
// Daty są napisami RRRR-MM-DD (sprawdza je walidacja), więc porównanie napisów porównuje dni.
import { dokumentWezla } from './walidacja.js';
import { zrodla } from './zrodla.js';

const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

const czesci = (d) => d.split('-').map(Number);
const zapisz = (r, m, d) => `${String(r).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dniWMiesiacu = (r, m) => new Date(Date.UTC(r, m, 0)).getUTCDate();

/**
 * Koniec terminu oznaczonego w latach według art. 112 zd. 1 KC: dzień, który datą odpowiada
 * początkowemu dniowi terminu, a gdyby takiego dnia w ostatnim miesiącu nie było, ostatni dzień miesiąca.
 */
export function dodajLata(poczatek, lata) {
  const [r, m, d] = czesci(poczatek);
  return zapisz(r + lata, m, Math.min(d, dniWMiesiacu(r + lata, m)));
}

export const ostatniDzienRoku = (data) => `${data.slice(0, 4)}-12-31`;

const DNI_TYGODNIA = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
export function dzienTygodnia(data) {
  const [r, m, d] = czesci(data);
  return DNI_TYGODNIA[new Date(Date.UTC(r, m - 1, d)).getUTCDay()];
}

export function roznicaDni(od, do_) {
  const [r1, m1, d1] = czesci(od);
  const [r2, m2, d2] = czesci(do_);
  return Math.round((Date.UTC(r2, m2 - 1, d2) - Date.UTC(r1, m1 - 1, d1)) / 86400000);
}

export const najpozniejsza = (daty) => daty.reduce((a, b) => (b > a ? b : a));
export const najwczesniejsza = (daty) => daty.reduce((a, b) => (b < a ? b : a));

/** Węzły, które leżą pod węzłem `id` (te same krawędzie co `pod` w poziom1.lp, bez ataków). */
export function wezlyPod(rozbior, id) {
  const dzieci = new Map();
  const dodaj = (rodzic, dziecko) => {
    if (!dzieci.has(rodzic)) dzieci.set(rodzic, []);
    dzieci.get(rodzic).push(dziecko);
  };
  for (const w of rozbior.wezly) {
    if (w.rodzaj === 'regula') {
      if (w.skutek !== undefined) dodaj(w.skutek, w.id);
      for (const p of lista(w.przeslanki)) dodaj(w.id, p);
    } else if (w.rodzaj === 'twierdzenie') {
      for (const p of lista(w.spelnia)) dodaj(p, w.id);
    } else if (w.rodzaj === 'oparcie') {
      for (const t of lista(w.wspiera)) dodaj(t, w.id);
    }
  }
  const wynik = new Set();
  const stos = [id];
  while (stos.length) {
    for (const d of dzieci.get(stos.pop()) ?? []) if (!wynik.has(d)) { wynik.add(d); stos.push(d); }
  }
  return wynik;
}

/** Twierdzenia sprawdzanego pisma leżące pod żądaniem, które mają podane pole. */
export function twierdzeniaZPolem(rozbior, idZadania, pole) {
  const pod = wezlyPod(rozbior, idZadania);
  return rozbior.wezly.filter((w) => w.rodzaj === 'twierdzenie' && pod.has(w.id) && w[pole] !== undefined
    && dokumentWezla(rozbior, w) === rozbior.pismo.id);
}

/** Data wymagalności całego żądania: pole żądania albo najpóźniejsza data z twierdzeń pod nim. */
export function wymagalnoscZadania(rozbior, z) {
  if (z.data_wymagalnosci !== undefined) return { data: z.data_wymagalnosci, wezly: [z.id] };
  const t = twierdzeniaZPolem(rozbior, z.id, 'data_wymagalnosci');
  if (!t.length) return null;
  const data = najpozniejsza(t.map((x) => x.data_wymagalnosci));
  return { data, wezly: t.filter((x) => x.data_wymagalnosci === data).map((x) => x.id) };
}

/** Części żądania z własną datą wymagalności i odsetek: składniki albo całe żądanie. */
export function czesciZadania(rozbior, z) {
  const cale = wymagalnoscZadania(rozbior, z);
  const skl = Array.isArray(z.skladniki) ? z.skladniki : [];
  const maDaty = skl.some((s) => s.odsetki_od !== undefined || s.data_wymagalnosci !== undefined);
  if (!maDaty) return [{ opis: null, odsetki_od: z.odsetki_od, wymagalnosc: cale }];
  return skl.map((s, i) => ({
    opis: s.opis ?? `składnik nr ${i + 1}`,
    odsetki_od: s.odsetki_od ?? z.odsetki_od,
    wymagalnosc: s.data_wymagalnosci !== undefined ? { data: s.data_wymagalnosci, wezly: [z.id] } : cale,
  }));
}

export function sprawdzOdsetki(rozbior) {
  const usterki = [];
  const zrodlo = zrodla('kc_481_1');
  for (const z of rozbior.wezly) {
    if (z.rodzaj !== 'zadanie' || dokumentWezla(rozbior, z) !== rozbior.pismo.id) continue;
    for (const c of czesciZadania(rozbior, z)) {
      if (c.odsetki_od === undefined || !c.wymagalnosc) continue;
      const wezly = [...new Set([z.id, ...c.wymagalnosc.wezly])];
      const czego = c.opis ? ` (${c.opis})` : '';
      if (c.odsetki_od < c.wymagalnosc.data) {
        usterki.push({
          waga: 'usterka', kod: 'odsetki_przed_wymagalnoscia', wezly, poziom: 1, zrodlo,
          opis: `Pismo żąda odsetek${czego} od ${c.odsetki_od}, a według rozbioru roszczenie stało się wymagalne ${c.wymagalnosc.data}. Odsetki należą się za czas opóźnienia (art. 481 § 1 KC), więc nie wcześniej niż od wymagalności.`,
          poprawka: `Przesuń początek odsetek${czego} na dzień nie wcześniejszy niż ${c.wymagalnosc.data} albo wskaż w uzasadnieniu, z czego wynika wcześniejsza wymagalność.`,
        });
      } else if (c.odsetki_od === c.wymagalnosc.data) {
        usterki.push({
          waga: 'uwaga', kod: 'odsetki_od_dnia_wymagalnosci', wezly, poziom: 1, zrodlo,
          opis: `Pismo żąda odsetek${czego} od samego dnia wymagalności (${c.odsetki_od}). Odsetki należą się za czas opóźnienia (art. 481 § 1 KC).`,
          poprawka: `Sprawdź, czy ${c.odsetki_od} dłużnik był już w opóźnieniu; jeśli opóźnienie zaczyna się dopiero następnego dnia, przesuń początek odsetek${czego}.`,
        });
      }
    }
  }
  return usterki;
}
