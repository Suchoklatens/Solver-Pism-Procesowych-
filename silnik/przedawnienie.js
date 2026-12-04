// Czy upłynął termin przedawnienia. Liczy kod według parametrów z biblioteki (zarzut.przedawnienie.warianty),
// a nie solver. Każdy wariant to inna kwalifikacja roszczenia; gdy warianty dają różny wynik,
// rozstrzyga ocena, którą biblioteka wskazuje.
import { dodajLata, ostatniDzienRoku, dzienTygodnia, roznicaDni } from './daty.js';
import { REFORMA_PRZEDAWNIENIA } from './zrodla.js';

const NAZWY_POCZATKU = { wymagalnosc: 'wymagalności', oddanie: 'oddania dzieła' };

/** Koniec terminu w jednym wariancie. Zwraca listę możliwych dni końca (dwa, gdy zasada końca roku jest sporna). */
export function konceTerminu(poczatek, wariant) {
  const zArt112 = dodajLata(poczatek, wariant.lata);
  if (wariant.koniec_roku === 'nie') return [zArt112];
  if (wariant.koniec_roku === 'tak') return [ostatniDzienRoku(zArt112)];
  return [...new Set([zArt112, ostatniDzienRoku(zArt112)])];
}

/**
 * daty: { wymagalnosc: [dni], oddanie: [dni], wniesienie: dzień }
 * Zwraca { wynik, warianty } z wynikiem: uplynal, nie_uplynal, zalezy, brak_danych.
 *  - uplynal: w każdym wariancie termin upłynął dla każdej części roszczenia,
 *  - nie_uplynal: w każdym wariancie nie upłynął dla żadnej części,
 *  - zalezy: warianty albo części dają różny wynik albo któregoś wariantu nie da się policzyć,
 *  - brak_danych: nie da się policzyć żadnego wariantu.
 */
export function policzPrzedawnienie(daty, parametry) {
  const warianty = (parametry?.warianty ?? []).map((w) => {
    const baza = { id: w.id, nazwa: w.nazwa, kwalifikacja: w.kwalifikacja, zrodla: w.zrodla, uwagi: [] };
    if (!daty.wniesienie) return { ...baza, wynik: 'brak_danych', opis: 'rozbiór nie podaje dnia wniesienia pisma (pismo.data_wniesienia)' };
    const poczatki = daty[w.poczatek] ?? [];
    if (!poczatki.length) return { ...baza, wynik: 'brak_danych', opis: `rozbiór nie podaje dnia ${NAZWY_POCZATKU[w.poczatek] ?? w.poczatek}` };
    const przedReforma = poczatki.filter((d) => d < REFORMA_PRZEDAWNIENIA);
    if (przedReforma.length) {
      return { ...baza, wynik: 'brak_danych', opis: `bieg od ${przedReforma.join(', ')}, czyli przed ${REFORMA_PRZEDAWNIENIA}; obowiązują przepisy przejściowe (art. 5 ustawy Dz.U. 2018 poz. 1104), których silnik nie liczy` };
    }
    const czesci = poczatki.map((poczatek) => {
      const konce = konceTerminu(poczatek, w);
      const uplyw = konce.map((k) => daty.wniesienie > k);
      for (const k of konce) {
        const dt = dzienTygodnia(k);
        if ((dt === 'sobota' || dt === 'niedziela') && daty.wniesienie > k && roznicaDni(k, daty.wniesienie) <= 2) {
          baza.uwagi.push(`Koniec terminu ${k} przypada w ${dt}, a pismo wniesiono ${daty.wniesienie}: znaczenie może mieć art. 115 KC (ocena).`);
        }
      }
      return { poczatek, konce, uplynal: uplyw.every(Boolean) ? true : uplyw.some(Boolean) ? null : false };
    });
    const wynik = czesci.every((c) => c.uplynal === true) ? 'uplynal'
      : czesci.every((c) => c.uplynal === false) ? 'nie_uplynal' : 'zalezy';
    const opis = czesci.map((c) => `bieg od ${c.poczatek}, koniec ${c.konce.join(' albo ')}`).join('; ');
    return { ...baza, wynik, czesci, opis };
  });
  const policzone = warianty.filter((w) => w.wynik !== 'brak_danych');
  let wynik;
  if (!policzone.length) wynik = 'brak_danych';
  else if (policzone.length === warianty.length && policzone.every((w) => w.wynik === 'uplynal')) wynik = 'uplynal';
  else if (policzone.length === warianty.length && policzone.every((w) => w.wynik === 'nie_uplynal')) wynik = 'nie_uplynal';
  else wynik = 'zalezy';
  return { wynik, warianty };
}
