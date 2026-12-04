// Opłata od pisma w sprawie o prawa majątkowe: art. 13, 13a, 18 i 21 ustawy o kosztach sądowych w sprawach cywilnych,
// wartość przedmiotu sporu zaokrąglona według art. 126[1] § 3 KPC. Liczymy w groszach.
import { parametr } from './parametry.js';

export const RODZAJE_SPRAW = ['ogolna', 'czynnosci_bankowe_konsument', 'inna_szczegolna'];

/**
 * Opłata od pozwu albo apelacji (art. 18 ust. 1 i 2: apelacja jak pozew, od wartości przedmiotu zaskarżenia).
 * `wartoscGrosze` to wartość przedmiotu sporu albo zaskarżenia w groszach.
 * Zwraca { oplataGrosze, wartoscZl, podstawa: [id parametrów], opis } albo { oplataGrosze: null, powod }.
 */
export function oplataOdPisma({ wartoscGrosze, rodzajSprawy = 'ogolna' }) {
  if (!Number.isInteger(wartoscGrosze) || wartoscGrosze <= 0) {
    return { oplataGrosze: null, powod: 'Brak dodatniej wartości przedmiotu sporu albo zaskarżenia.' };
  }
  if (rodzajSprawy === 'inna_szczegolna') {
    return { oplataGrosze: null, powod: 'Dla tej kategorii spraw ustawa przewiduje opłatę szczególną (np. art. 13b, 13c, 13f, 26–37); kod jej nie liczy.' };
  }
  // art. 126[1] § 3 KPC: wartość w złotych, zaokrąglona w górę do pełnego złotego
  const wartoscZl = Math.ceil(wartoscGrosze / 100);
  const podstawa = ['kpc_126_1_wps', 'uksc_18'];

  if (rodzajSprawy === 'czynnosci_bankowe_konsument') {
    const { ponadZl, oplataZl } = parametr('uksc_13a').wartosc;
    if (wartoscZl > ponadZl) {
      return { oplataGrosze: oplataZl * 100, wartoscZl, podstawa: [...podstawa, 'uksc_13a'], opis: `opłata stała ${oplataZl} zł (sprawa z czynności bankowej przeciwko konsumentowi, wartość ponad ${ponadZl} zł)` };
    }
  }

  for (const prog of parametr('uksc_13_1').wartosc) {
    if (wartoscZl <= prog.doZl) {
      return { oplataGrosze: prog.oplataZl * 100, wartoscZl, podstawa: [...podstawa, 'uksc_13_1'], opis: `opłata stała ${prog.oplataZl} zł dla wartości do ${prog.doZl} zł` };
    }
  }

  const { ponadZl, procent, maksZl } = parametr('uksc_13_2').wartosc;
  if (wartoscZl <= ponadZl) throw new Error('Progi art. 13 ust. 1 i 2 się nie stykają; sprawdź parametry.');
  // procent od wartości w groszach; art. 21: końcówkę zaokrągla się w górę do pełnego złotego
  const surowa = wartoscZl * 100 * procent; // grosze * 100
  const oplataZl = Math.min(Math.ceil(surowa / 10000), maksZl);
  return {
    oplataGrosze: oplataZl * 100,
    wartoscZl,
    podstawa: [...podstawa, 'uksc_13_2', 'uksc_21'],
    opis: oplataZl === maksZl ? `opłata stosunkowa ${procent}% ograniczona do ${maksZl} zł` : `opłata stosunkowa ${procent}% wartości, zaokrąglona w górę do pełnego złotego`,
  };
}
