// Pola metryki pisma: z tej listy aplikacja buduje formularz, a schemat/metryka.schema.json opisuje te same pola.
// Zasada wypełniania: pole pominięte znaczy „nie wiem, nie sprawdzaj”; tak_nie = false albo pusty napis znaczy
// „pismo tego nie zawiera”. Kontrole formalne liczone kodem działają dziś tylko dla postępowania cywilnego.
import { RODZAJE_SPRAW } from './oplaty.js';

export const TYPY_PISM = ['pozew', 'apelacja', 'zazalenie', 'pismo_procesowe'];
export const PROCEDURY = ['cywilna', 'administracyjna', 'sadowoadministracyjna', 'karna'];

const WSZYSTKIE = TYPY_PISM;
const ZASKARZENIE = ['apelacja', 'zazalenie'];

export const POLA_METRYKI = [
  { id: 'typ', etykieta: 'Typ pisma', rodzaj: 'wybor', opcje: TYPY_PISM, dotyczy: WSZYSTKIE, podpowiedz: 'pismo_procesowe: każde inne pismo w postępowaniu cywilnym (sprawdzane są tylko wymogi ogólne).' },
  { id: 'procedura', etykieta: 'Procedura', rodzaj: 'wybor', opcje: PROCEDURY, dotyczy: WSZYSTKIE, podpowiedz: 'Kontrole liczone kodem są tylko dla postępowania cywilnego.' },

  // art. 126 § 1 KPC
  { id: 'sad', etykieta: 'Oznaczenie sądu', rodzaj: 'tekst', dotyczy: WSZYSTKIE, podpowiedz: 'Np. „Sąd Rejonowy …”. Pusty napis: pismo nie oznacza sądu.' },
  { id: 'oznaczenie_stron', etykieta: 'Oznaczenie stron, przedstawicieli i pełnomocników', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'oznaczenie_rodzaju_pisma', etykieta: 'Oznaczenie rodzaju pisma', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'osnowa', etykieta: 'Osnowa wniosku lub oświadczenia', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'fakty_i_dowody', etykieta: 'Wskazanie faktów i dowodów na każdy z nich', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE, podpowiedz: 'W pozwie wymagane zawsze (art. 187 § 1 pkt 2), w innych pismach, gdy konieczne do rozstrzygnięcia.' },
  { id: 'podpis', etykieta: 'Podpis strony, przedstawiciela albo pełnomocnika', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE, podpowiedz: 'Przy wnoszeniu elektronicznym: kwalifikowany podpis elektroniczny, podpis zaufany albo osobisty (art. 126 § 5).' },
  { id: 'zalaczniki_wymienione', etykieta: 'Wymienienie załączników', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'zalaczniki_dolaczone', etykieta: 'Wymienione załączniki są dołączone', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },

  // art. 126 § 2 i § 2[1] KPC
  { id: 'pierwsze_pismo', etykieta: 'Pierwsze pismo w sprawie', rodzaj: 'tak_nie', dotyczy: ['pismo_procesowe'], podpowiedz: 'Pozew jest zawsze traktowany jako pierwsze pismo, apelacja i zażalenie jako dalsze.' },
  { id: 'oznaczenie_przedmiotu_sporu', etykieta: 'Oznaczenie przedmiotu sporu', rodzaj: 'tak_nie', dotyczy: ['pozew', 'pismo_procesowe'] },
  { id: 'adresy_stron', etykieta: 'Miejsce zamieszkania lub siedziba i adresy stron', rodzaj: 'tak_nie', dotyczy: ['pozew', 'pismo_procesowe'] },
  { id: 'identyfikator_powoda', etykieta: 'PESEL, NIP albo numer KRS powoda', rodzaj: 'tak_nie', dotyczy: ['pozew', 'pismo_procesowe'], podpowiedz: 'Wymagany, jeżeli powód jest obowiązany do posiadania numeru.' },
  { id: 'sygnatura', etykieta: 'Sygnatura akt', rodzaj: 'tekst', dotyczy: ['apelacja', 'zazalenie', 'pismo_procesowe'], podpowiedz: 'Wymagana w dalszych pismach. Pusty napis: pismo nie podaje sygnatury.' },

  // art. 126 § 3 KPC
  { id: 'pelnomocnik', etykieta: 'Pismo wnosi pełnomocnik', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'pelnomocnictwo_wczesniej_zlozone', etykieta: 'Pełnomocnictwo złożono wcześniej w sprawie', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'pelnomocnictwo_dolaczone', etykieta: 'Pełnomocnictwo (albo uwierzytelniony odpis) dołączone', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'pelnomocnik_zawodowy', etykieta: 'Pełnomocnik jest adwokatem, radcą prawnym albo rzecznikiem patentowym', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'numer_wpisu_pelnomocnika', etykieta: 'Podano numer wpisu pełnomocnika na listę', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE },
  { id: 'adresy_przedstawicieli', etykieta: 'Adresy przedstawicieli ustawowych i pełnomocników', rodzaj: 'tak_nie', dotyczy: ['pozew', 'pismo_procesowe'] },

  // art. 128 § 1 KPC
  { id: 'forma_wniesienia', etykieta: 'Forma wniesienia', rodzaj: 'wybor', opcje: ['papierowa', 'elektroniczna'], dotyczy: WSZYSTKIE },
  { id: 'odpisy', etykieta: 'Dołączone odpisy pisma i załączników', rodzaj: 'tak_nie', dotyczy: WSZYSTKIE, podpowiedz: 'Sprawdzane tylko przy formie papierowej.' },

  // wartość, opłata (art. 126[1], 187 § 1 pkt 1, 368 § 2 KPC; art. 13, 13a, 13e, 18, 21 ustawy o kosztach)
  { id: 'sprawa_majatkowa', etykieta: 'Sprawa o prawa majątkowe', rodzaj: 'tak_nie', dotyczy: ['pozew', 'apelacja'] },
  { id: 'przedmiot_kwota_pieniezna', etykieta: 'Przedmiotem sprawy jest oznaczona kwota pieniężna', rodzaj: 'tak_nie', dotyczy: ['pozew', 'apelacja'] },
  { id: 'wartosc_przedmiotu_sporu', etykieta: 'Wartość przedmiotu sporu', rodzaj: 'kwota', dotyczy: ['pozew'], podpowiedz: 'W złotych; przy żądaniu kwoty pieniężnej: ta kwota.' },
  { id: 'wartosc_przedmiotu_zaskarzenia', etykieta: 'Wartość przedmiotu zaskarżenia', rodzaj: 'kwota', dotyczy: ['apelacja'] },
  { id: 'rodzaj_sprawy', etykieta: 'Rodzaj sprawy dla opłaty', rodzaj: 'wybor', opcje: RODZAJE_SPRAW, dotyczy: ['pozew', 'apelacja'], podpowiedz: 'czynnosci_bankowe_konsument: art. 13a; inna_szczegolna: opłata szczególna, kod jej nie liczy.' },
  { id: 'mediacja_przed_pozwem', etykieta: 'Powód przed pozwem wziął udział w mediacji albo w pozasądowym rozwiązywaniu sporu konsumenckiego', rodzaj: 'tak_nie', dotyczy: ['pozew'] },
  { id: 'zwolnienie_od_kosztow', etykieta: 'Strona jest zwolniona od kosztów albo wnosi o zwolnienie', rodzaj: 'tak_nie', dotyczy: ['pozew', 'apelacja'] },
  { id: 'oplata_uiszczona', etykieta: 'Uiszczona opłata', rodzaj: 'kwota', dotyczy: ['pozew', 'apelacja'] },

  // art. 187 § 1 KPC
  { id: 'zadanie_okreslone', etykieta: 'Dokładnie określone żądanie', rodzaj: 'tak_nie', dotyczy: ['pozew'] },
  { id: 'sprawa_o_zasadzenie', etykieta: 'Sprawa o zasądzenie roszczenia', rodzaj: 'tak_nie', dotyczy: ['pozew'] },
  { id: 'data_wymagalnosci', etykieta: 'Data wymagalności roszczenia podana w pozwie', rodzaj: 'data', dotyczy: ['pozew'] },
  { id: 'informacja_o_mediacji', etykieta: 'Informacja o próbie mediacji albo przyczynach jej niepodjęcia', rodzaj: 'tak_nie', dotyczy: ['pozew'] },

  // art. 368 § 1 i art. 394 § 3 KPC
  { id: 'oznaczenie_zaskarzonego_orzeczenia', etykieta: 'Oznaczenie zaskarżonego orzeczenia', rodzaj: 'tak_nie', dotyczy: ZASKARZENIE },
  { id: 'zakres_zaskarzenia', etykieta: 'Zakres zaskarżenia', rodzaj: 'wybor', opcje: ['calosc', 'czesc', 'nie_wskazano'], dotyczy: ['apelacja'] },
  { id: 'zarzuty', etykieta: 'Zwięzłe przedstawienie zarzutów', rodzaj: 'tak_nie', dotyczy: ['apelacja'] },
  { id: 'uzasadnienie_zarzutow', etykieta: 'Uzasadnienie zarzutów (w zażaleniu: zwięzłe uzasadnienie)', rodzaj: 'tak_nie', dotyczy: ZASKARZENIE },
  { id: 'wniosek_co_do_orzeczenia', etykieta: 'Wniosek o zmianę lub uchylenie orzeczenia (z zakresem)', rodzaj: 'tak_nie', dotyczy: ZASKARZENIE },

  // terminy (art. 369, 394 § 2, 165 KPC; art. 111, 112, 115 KC)
  { id: 'data_doreczenia', etykieta: 'Data doręczenia orzeczenia z uzasadnieniem', rodzaj: 'data', dotyczy: ZASKARZENIE, podpowiedz: 'Zażalenie na postanowienie bez uzasadnienia: dzień ogłoszenia, a gdy postanowienie podlegało doręczeniu – dzień doręczenia (art. 394 § 2).' },
  { id: 'przedluzony_termin_uzasadnienia', etykieta: 'Sąd przedłużył termin do sporządzenia uzasadnienia wyroku', rodzaj: 'tak_nie', dotyczy: ['apelacja'], podpowiedz: 'Wtedy termin apelacji wynosi trzy tygodnie (art. 369 § 1[1]).' },
  { id: 'data_wniesienia', etykieta: 'Data wniesienia pisma', rodzaj: 'data', dotyczy: WSZYSTKIE, podpowiedz: 'Dzień złożenia w sądzie, nadania w placówce operatora wyznaczonego (art. 165 § 2) albo wniesienia przez system teleinformatyczny.' },
];

export const POLE = new Map(POLA_METRYKI.map((p) => [p.id, p]));
