// Obliczanie końca terminu: art. 111, 112 i 115 KC, stosowane do terminów procesowych przez art. 165 § 1 KPC.
// Parametry i cytaty: formalne/parametry.js (kc_111, kc_112, kc_115, kpc_165_1, dni_wolne).
import { dzien, data, dodajDni, dzienTygodnia, dzienWolny, ostatniDzienMiesiaca, KALENDARZ_SPRAWDZONY_OD } from './kalendarz.js';

export const JEDNOSTKI = ['dni', 'tygodnie', 'miesiace', 'lata'];

function przesunMiesiace(d, ile) {
  const [r, m, dz] = d.split('-').map(Number);
  const indeks = (m - 1) + ile;
  const rok = r + Math.floor(indeks / 12);
  const miesiac = (indeks % 12 + 12) % 12 + 1;
  // art. 112: dzień odpowiadający datą początkowemu; gdy go nie ma, ostatni dzień miesiąca
  const dzienM = Math.min(dz, ostatniDzienMiesiaca(rok, miesiac));
  return `${rok}-${String(miesiac).padStart(2, '0')}-${String(dzienM).padStart(2, '0')}`;
}

/**
 * Koniec terminu liczonego od zdarzenia, które nastąpiło w dniu `od` (np. doręczenie).
 * Zwraca { od, ile, jednostka, koniecNominalny, koniec, przesuniecie: [{ data, powod }], podstawa: [...], uwagi: [...] }.
 * `koniec` to ostatni dzień, w którym czynność jest jeszcze w terminie.
 */
export function koniecTerminu({ od, ile, jednostka }) {
  dzien(od);
  if (!Number.isInteger(ile) || ile < 1) throw new Error(`Długość terminu musi być dodatnią liczbą całkowitą: ${ile}`);
  if (!JEDNOSTKI.includes(jednostka)) throw new Error(`Nieznana jednostka terminu: ${jednostka}`);

  let nominalny;
  const podstawa = ['kpc_165_1'];
  if (jednostka === 'dni') {
    // art. 111 § 2: dnia zdarzenia nie wlicza się; § 1: termin kończy się z upływem ostatniego dnia
    nominalny = dodajDni(od, ile);
    podstawa.push('kc_111');
  } else if (jednostka === 'tygodnie') {
    // art. 112: dzień, który nazwą odpowiada początkowemu dniowi terminu
    nominalny = dodajDni(od, 7 * ile);
    podstawa.push('kc_112');
  } else {
    nominalny = przesunMiesiace(od, jednostka === 'miesiace' ? ile : 12 * ile);
    podstawa.push('kc_112');
  }

  // art. 115: koniec w dzień ustawowo wolny od pracy albo w sobotę przesuwa się na następny dzień, który nie jest żadnym z nich
  const przesuniecie = [];
  let koniec = nominalny;
  for (;;) {
    const wolny = dzienWolny(koniec);
    const sobota = dzienTygodnia(koniec) === 6;
    if (!wolny && !sobota) break;
    przesuniecie.push({ data: koniec, powod: wolny ?? 'sobota' });
    koniec = data(dzien(koniec) + 1);
  }
  if (przesuniecie.length) podstawa.push('kc_115', 'dni_wolne');

  const uwagi = [];
  if (nominalny < KALENDARZ_SPRAWDZONY_OD) {
    uwagi.push(`Lista dni wolnych jest sprawdzona w brzmieniu obowiązującym od ${KALENDARZ_SPRAWDZONY_OD}; dla wcześniejszych dat wynik może być błędny.`);
  }
  return { od, ile, jednostka, koniecNominalny: nominalny, koniec, przesuniecie, podstawa, uwagi };
}

/** Czy czynność dokonana w dniu `dnia` mieści się w terminie zakończonym w dniu `koniec`. */
export const wTerminie = (dnia, koniec) => dzien(dnia) <= dzien(koniec);
