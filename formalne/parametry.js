// Parametry prawne kontroli formalnych. To jest jedyne miejsce, w którym kod bierze liczby i listy z prawa.
//
// Plik źródłowy to ten moduł (działa w przeglądarce i w Node bez kroku budowania i bez importu JSON).
// formalne/parametry.json jest jego kopią do czytania i dla innych narzędzi; odświeża ją
// `node formalne/cli.js parametry`, a test/formalne.test.js pilnuje, żeby obie wersje były równe.
//
// Każdy parametr: wartosc, zrodlo { akt, jednostka, tekstJednolity, sprawdzono, cytat }, status, opcjonalnie uwagi.
// Cytat jest dosłowny, odczytany z PDF tekstu jednolitego przez prawo/pdf.js (indeks górny zapisany jako [1]).
// Status „sprawdzony_u_zrodla” znaczy: przeczytany w tekście jednolitym w dniu `sprawdzono`, a nowelizacje
// ogłoszone po tym tekście (lista w AKTY) przejrzane pod kątem tej jednostki. Nie znaczy: zatwierdzony przez prawnika.

const SPRAWDZONO = '2026-12-04';
const TJ = {
  kpc: 'https://api.sejm.gov.pl/eli/acts/DU/2026/468/text.pdf',
  kc: 'https://api.sejm.gov.pl/eli/acts/DU/2026/795/text.pdf',
  uksc: 'https://api.sejm.gov.pl/eli/acts/DU/2025/1228/text.pdf',
  dniWolne: 'https://api.sejm.gov.pl/eli/acts/DU/2025/296/text.pdf',
};

const kpc = (jednostka, cytat) => ({ akt: 'DU/1964/296', jednostka, tekstJednolity: TJ.kpc, sprawdzono: SPRAWDZONO, cytat });
const kc = (jednostka, cytat) => ({ akt: 'DU/1964/93', jednostka, tekstJednolity: TJ.kc, sprawdzono: SPRAWDZONO, cytat });
const uksc = (jednostka, cytat) => ({ akt: 'DU/2005/1398', jednostka, tekstJednolity: TJ.uksc, sprawdzono: SPRAWDZONO, cytat });
const dw = (jednostka, cytat) => ({ akt: 'DU/1951/28', jednostka, tekstJednolity: TJ.dniWolne, sprawdzono: SPRAWDZONO, cytat });
const OK = 'sprawdzony_u_zrodla';

export const PARAMETRY = {
  wersja: 1,
  sprawdzono: SPRAWDZONO,

  // Akty, z których pochodzą parametry, i nowelizacje przejrzane po ogłoszeniu tekstu jednolitego.
  akty: {
    'DU/1964/296': {
      nazwa: 'Kodeks postępowania cywilnego',
      tekstJednolity: 'Dz.U. 2026 poz. 468',
      nowelizacje: [
        { eli: 'DU/2026/473', wMocyOd: '2026-07-08', zmienia: 'art. 63[1], 63[2], 398[2] § 2 (dodany pkt 4), 460, 461, 465, 476, 477[1c], 477[1d], oddział o odwołaniach od decyzji PIP, 755[6]' },
        { eli: 'DU/2026/830', wMocyOd: '2026-07-08', zmienia: 'art. 4[1]' },
        { eli: 'DU/2026/1003', wMocyOd: '2026-10-28', zmienia: 'dodaje dział IVfa (art. 479[88a]–479[88j])' },
        { eli: 'DU/2026/1046', wMocyOd: '2026-11-05', zmienia: 'art. 47 § 2, 461 § 1[1], dodaje art. 477[6a]' },
        { eli: 'DU/2026/1296', wMocyOd: '2026-11-06', zmienia: 'art. 17 (dodany pkt 4[6])' },
        { eli: 'DU/2026/1608', wMocyOd: '2027-01-03', zmienia: 'art. 477[14] (według tekstu uchwalonego przez Sejm, druk nr 3011; tekst ogłoszony nie był dostępny w API 2026-12-04)' },
      ],
      uwagi: 'Żadna z nowelizacji nie zmienia jednostek użytych w parametrach. DU/2026/473 nie jest wymieniana przez `prawo/cli.js stan` (ogłoszona tego samego dnia co tekst jednolity), a zmienia KPC; znaleziona w odwołaniach ELI.',
    },
    'DU/1964/93': { nazwa: 'Kodeks cywilny', tekstJednolity: 'Dz.U. 2026 poz. 795', nowelizacje: [], uwagi: 'Według ELI brak nowelizacji po tekście jednolitym na 2026-12-04.' },
    'DU/2005/1398': {
      nazwa: 'Ustawa o kosztach sądowych w sprawach cywilnych',
      tekstJednolity: 'Dz.U. 2025 poz. 1228',
      nowelizacje: [
        { eli: 'DU/2026/346', wMocyOd: '2028-09-30', zmienia: 'art. 52 ust. 2, 53 ust. 3, 55 ust. 3' },
        { eli: 'DU/2026/473', wMocyOd: '2026-07-08', zmienia: 'art. 35 ust. 2, dodaje art. 36a, art. 96 ust. 1 pkt 8' },
        { eli: 'DU/2026/1003', wMocyOd: '2026-10-28', zmienia: 'art. 3 ust. 2 pkt 9, art. 32' },
      ],
      uwagi: 'Żadna z nowelizacji nie zmienia art. 8, 10, 13, 13a, 13e, 18 ani 21. DU/2026/346 nie jest wymieniana przez `prawo/cli.js stan`.',
    },
    'DU/1951/28': { nazwa: 'Ustawa o dniach wolnych od pracy', tekstJednolity: 'Dz.U. 2025 poz. 296', nowelizacje: [], uwagi: 'Według ELI brak nowelizacji po tekście jednolitym na 2026-12-04.' },
  },

  parametry: {
    // ---------------------------------------------------------------- elementy pisma (KPC)
    kpc_126_1: {
      wartosc: [
        { id: 'sad', opis: 'oznaczenie sądu, do którego pismo jest skierowane', pkt: 1 },
        { id: 'oznaczenie_stron', opis: 'imiona i nazwiska lub nazwy stron, ich przedstawicieli ustawowych i pełnomocników', pkt: 2 },
        { id: 'oznaczenie_rodzaju_pisma', opis: 'oznaczenie rodzaju pisma', pkt: 3 },
        { id: 'osnowa', opis: 'osnowa wniosku lub oświadczenia', pkt: 4 },
        { id: 'fakty_i_dowody', opis: 'wskazanie faktów i dowodu na każdy z nich (gdy konieczne do rozstrzygnięcia)', pkt: 5, warunkowy: true },
        { id: 'podpis', opis: 'podpis strony albo jej przedstawiciela ustawowego lub pełnomocnika', pkt: 6 },
        { id: 'zalaczniki_wymienione', opis: 'wymienienie załączników', pkt: 7 },
      ],
      zrodlo: kpc('art. 126 § 1', 'Art. 126. § 1. Każde pismo procesowe powinno zawierać: 1) oznaczenie sądu, do którego jest skierowane; 2) imiona i nazwiska lub nazwy stron, ich przedstawicieli ustawowych i pełnomocników; 3) oznaczenie rodzaju pisma; 4) osnowę wniosku lub oświadczenia; 5) w przypadku gdy jest to konieczne do rozstrzygnięcia co do wniosku lub oświadczenia – wskazanie faktów, na których strona opiera swój wniosek lub oświadczenie, oraz wskazanie dowodu na wykazanie każdego z tych faktów; 6) podpis strony albo jej przedstawiciela ustawowego lub pełnomocnika; 7) wymienienie załączników.'),
      status: OK,
    },
    kpc_126_1_1: {
      wartosc: 'załączniki wymienione w piśmie dołącza się do pisma',
      zrodlo: kpc('art. 126 § 1[1]', '§ 1[1]. Do pisma procesowego dołącza się załączniki wymienione w tym piśmie.'),
      status: OK,
    },
    kpc_126_2: {
      wartosc: [
        { id: 'oznaczenie_przedmiotu_sporu', opis: 'oznaczenie przedmiotu sporu' },
        { id: 'adresy_stron', opis: 'miejsce zamieszkania lub siedziba i adresy stron (albo adres do doręczeń z CEIDG)', pkt: '1' },
        { id: 'adresy_przedstawicieli', opis: 'miejsce zamieszkania lub siedziba i adresy przedstawicieli ustawowych i pełnomocników', pkt: '1[1]', gdy: 'pelnomocnik' },
        { id: 'identyfikator_powoda', opis: 'PESEL lub NIP powoda będącego osobą fizyczną albo numer KRS, innego rejestru lub NIP powoda niebędącego osobą fizyczną (jeżeli obowiązany do jego posiadania)', pkt: '2–3', warunkowy: true },
      ],
      zrodlo: kpc('art. 126 § 2', '§ 2. Gdy pismo procesowe jest pierwszym pismem w sprawie, powinno ponadto zawierać oznaczenie przedmiotu sporu oraz: 1) oznaczenie miejsca zamieszkania lub siedziby i adresy stron albo, w przypadku gdy strona jest przedsiębiorcą wpisanym do Centralnej Ewidencji i Informacji o Działalności Gospodarczej – adres do doręczeń wpisany do Centralnej Ewidencji i Informacji o Działalności Gospodarczej; 1[1]) oznaczenie miejsca zamieszkania lub siedziby i adresy przedstawicieli ustawowych i pełnomocników stron; 2) numer Powszechnego Elektronicznego Systemu Ewidencji Ludności (PESEL) lub numer identyfikacji podatkowej (NIP) powoda będącego osobą fizyczną, jeżeli jest on obowiązany do jego posiadania lub posiada go nie mając takiego obowiązku lub 3) numer w Krajowym Rejestrze Sądowym, a w przypadku jego braku – numer w innym właściwym rejestrze, ewidencji lub NIP powoda niebędącego osobą fizyczną, który nie ma obowiązku wpisu we właściwym rejestrze lub ewidencji, jeżeli jest on obowiązany do jego posiadania.'),
      status: OK,
      uwagi: 'Numer identyfikacyjny powoda jest wymagany tylko przy obowiązku posiadania; kod traktuje jego brak jako ostrzeżenie, nie usterkę.',
    },
    kpc_126_2_1: {
      wartosc: 'dalsze pisma procesowe zawierają sygnaturę akt',
      zrodlo: kpc('art. 126 § 2[1]', '§ 2[1]. Dalsze pisma procesowe, poza elementami określonymi w § 1, powinny zawierać sygnaturę akt.'),
      status: OK,
    },
    kpc_126_3: {
      wartosc: { pelnomocnictwo: 'dołącza pełnomocnik, który wcześniej go nie złożył', numerWpisu: 'adwokat, radca prawny, rzecznik patentowy podaje numer wpisu na listę' },
      zrodlo: kpc('art. 126 § 3', '§ 3. Do pisma procesowego należy dołączyć pełnomocnictwo albo jego uwierzytelniony odpis, jeżeli pismo to wnosi pełnomocnik, który wcześniej nie złożył pełnomocnictwa. Jeżeli pełnomocnik wnosi pismo procesowe za pośrednictwem systemu teleinformatycznego albo portalu informacyjnego, pełnomocnictwo udzielone w postaci elektronicznej albo jego elektronicznie uwierzytelniony odpis wnosi się wraz z tym pismem. W piśmie tym podaje się numer wpisu pełnomocnika na właściwą listę, w przypadku gdy pismo to jest wnoszone przez pełnomocnika strony będącego adwokatem, radcą prawnym lub rzecznikiem patentowym.'),
      status: OK,
    },
    kpc_126_1_wps: {
      wartosc: { kiedy: 'gdy od wartości zależy właściwość, opłata lub dopuszczalność środka odwoławczego, a przedmiotem sprawy nie jest oznaczona kwota pieniężna', zaokraglenie: 'w górę do pełnego złotego' },
      zrodlo: kpc('art. 126[1] § 1 i 3', 'Art. 126[1]. § 1. W każdym piśmie należy podać wartość przedmiotu sporu lub wartość przedmiotu zaskarżenia, jeżeli od tej wartości zależy właściwość rzeczowa sądu, wysokość opłaty lub dopuszczalność środka odwoławczego, a przedmiotem sprawy nie jest oznaczona kwota pieniężna. […] § 3. Wartości przedmiotu sporu lub zaskarżenia podaje się w złotych, zaokrąglając w górę do pełnego złotego.'),
      status: OK,
    },
    kpc_126_2_oplata: {
      wartosc: 'sąd nie podejmuje czynności na skutek pisma, od którego nie uiszczono należnej opłaty',
      zrodlo: kpc('art. 126[2] § 1', 'Art. 126[2]. § 1. Sąd nie podejmie żadnej czynności na skutek pisma, od którego nie została uiszczona należna opłata.'),
      status: OK,
    },
    kpc_128_1: {
      wartosc: 'odpisy pisma i załączników dla uczestników oraz odpis każdego załącznika do akt, jeżeli nie złożono oryginału',
      zrodlo: kpc('art. 128 § 1', 'Art. 128. § 1. Do pisma procesowego należy dołączyć jego odpisy i odpisy załączników dla doręczenia ich uczestniczącym w sprawie osobom, a ponadto, jeżeli w sądzie nie złożono załączników w oryginale, po jednym odpisie każdego załącznika do akt sądowych.'),
      status: OK,
      uwagi: 'Kod sprawdza odpisy tylko przy formie papierowej; dla pism wnoszonych elektronicznie (art. 128 § 2) nie stawia wymogu.',
    },
    kpc_130_1: {
      wartosc: { termin: { ile: 1, jednostka: 'tygodnie' }, skutek: 'wezwanie do poprawienia, uzupełnienia lub opłacenia pod rygorem zwrotu' },
      zrodlo: kpc('art. 130 § 1', 'Art. 130. § 1. Jeżeli pismo procesowe nie może otrzymać prawidłowego biegu wskutek niezachowania warunków formalnych lub jeżeli od pisma nie uiszczono należnej opłaty, przewodniczący wzywa stronę, pod rygorem zwrócenia pisma, do poprawienia, uzupełnienia lub opłacenia go w terminie tygodniowym.'),
      status: OK,
    },
    kpc_187_1: {
      wartosc: [
        { id: 'zadanie_okreslone', opis: 'dokładnie określone żądanie', pkt: '1' },
        { id: 'wartosc_przedmiotu_sporu', opis: 'oznaczenie wartości przedmiotu sporu w sprawach o prawa majątkowe, chyba że przedmiotem sprawy jest oznaczona kwota pieniężna', pkt: '1' },
        { id: 'data_wymagalnosci', opis: 'oznaczenie daty wymagalności roszczenia w sprawach o zasądzenie roszczenia', pkt: '1[1]' },
        { id: 'fakty_i_dowody', opis: 'wskazanie faktów, na których powód opiera żądanie', pkt: '2' },
        { id: 'informacja_o_mediacji', opis: 'informacja, czy strony podjęły próbę mediacji lub innego pozasądowego rozwiązania sporu, a jeśli nie – wyjaśnienie przyczyn', pkt: '3' },
      ],
      zrodlo: kpc('art. 187 § 1', 'Art. 187. § 1. Pozew powinien czynić zadość warunkom pisma procesowego, a nadto zawierać: 1) dokładnie określone żądanie, a w sprawach o prawa majątkowe także oznaczenie wartości przedmiotu sporu, chyba że przedmiotem sprawy jest oznaczona kwota pieniężna; 1[1]) oznaczenie daty wymagalności roszczenia w sprawach o zasądzenie roszczenia; 2) wskazanie faktów, na których powód opiera swoje żądanie, a w miarę potrzeby uzasadniających również właściwość sądu; 3) informację, czy strony podjęły próbę mediacji lub innego pozasądowego sposobu rozwiązania sporu, a w przypadku gdy takich prób nie podjęto, wyjaśnienie przyczyn ich niepodjęcia.'),
      status: OK,
    },
    kpc_368_1: {
      wartosc: [
        { id: 'oznaczenie_zaskarzonego_orzeczenia', opis: 'oznaczenie wyroku, od którego apelacja jest wniesiona', pkt: '1' },
        { id: 'zakres_zaskarzenia', opis: 'wskazanie, czy wyrok jest zaskarżony w całości czy w części', pkt: '1' },
        { id: 'zarzuty', opis: 'zwięzłe przedstawienie zarzutów', pkt: '2' },
        { id: 'uzasadnienie_zarzutow', opis: 'uzasadnienie zarzutów', pkt: '3' },
        { id: 'wniosek_co_do_orzeczenia', opis: 'wniosek o zmianę lub o uchylenie wyroku z zaznaczeniem zakresu żądanej zmiany lub uchylenia', pkt: '5' },
      ],
      zrodlo: kpc('art. 368 § 1', 'Art. 368. § 1. Apelacja powinna czynić zadość wymaganiom przewidzianym dla pisma procesowego, a ponadto zawierać: 1) oznaczenie wyroku, od którego jest wniesiona, ze wskazaniem, czy jest on zaskarżony w całości czy w części; 2) zwięzłe przedstawienie zarzutów; 3) uzasadnienie zarzutów; 4) powołanie, w razie potrzeby, nowych faktów lub dowodów; 5) wniosek o zmianę lub o uchylenie wyroku z zaznaczeniem zakresu żądanej zmiany lub uchylenia.'),
      status: OK,
      uwagi: 'Pkt 4 (nowe fakty i dowody „w razie potrzeby”) nie jest sprawdzany.',
    },
    kpc_368_2: {
      wartosc: 'w sprawach o prawa majątkowe apelacja oznacza wartość przedmiotu zaskarżenia',
      zrodlo: kpc('art. 368 § 2', '§ 2. W sprawach o prawa majątkowe należy oznaczyć wartość przedmiotu zaskarżenia. Wartość ta może być oznaczona na kwotę wyższą od wartości przedmiotu sporu wskazanej w pozwie jedynie wtedy, gdy powód rozszerzył powództwo lub sąd orzekł ponad żądanie. Przepisy art. 19–24 i 25 § 1 stosuje się odpowiednio.'),
      status: OK,
    },
    kpc_394_3: {
      wartosc: [
        { id: 'oznaczenie_zaskarzonego_orzeczenia', opis: 'wskazanie zaskarżonego postanowienia' },
        { id: 'wniosek_co_do_orzeczenia', opis: 'wniosek o zmianę lub uchylenie postanowienia' },
        { id: 'uzasadnienie_zarzutow', opis: 'zwięzłe uzasadnienie zażalenia' },
      ],
      zrodlo: kpc('art. 394 § 3', '§ 3. Zażalenie powinno czynić zadość wymaganiom przepisanym dla pisma procesowego oraz zawierać wskazanie zaskarżonego postanowienia i wniosek o jego zmianę lub uchylenie, jak również zwięzłe uzasadnienie zażalenia ze wskazaniem w miarę potrzeby nowych faktów i dowodów.'),
      status: OK,
    },

    // ---------------------------------------------------------------- terminy (KPC, KC, dni wolne)
    kpc_165_1: {
      wartosc: 'terminy procesowe oblicza się według przepisów prawa cywilnego',
      zrodlo: kpc('art. 165 § 1', 'Art. 165. § 1. Terminy oblicza się według przepisów prawa cywilnego.'),
      status: OK,
    },
    kpc_165_2: {
      wartosc: 'oddanie pisma w placówce operatora wyznaczonego (także w UE) jest równoznaczne z wniesieniem do sądu',
      zrodlo: kpc('art. 165 § 2', '§ 2. Oddanie pisma procesowego w polskiej placówce operatora świadczącego pocztowe usługi powszechne na terytorium Rzeczypospolitej Polskiej albo w zagranicznej placówce pocztowej operatora świadczącego pocztowe usługi powszechne na terytorium innego państwa członkowskiego Unii Europejskiej jest równoznaczne z wniesieniem tego pisma do sądu.'),
      status: OK,
    },
    kpc_167: {
      wartosc: 'czynność procesowa strony po upływie terminu jest bezskuteczna',
      zrodlo: kpc('art. 167', 'Art. 167. Czynność procesowa podjęta przez stronę po upływie terminu jest bezskuteczna.'),
      status: OK,
    },
    kpc_369_1: {
      wartosc: { ile: 2, jednostka: 'tygodnie', od: 'doręczenie stronie skarżącej wyroku z uzasadnieniem' },
      zrodlo: kpc('art. 369 § 1', 'Art. 369. § 1. Apelację wnosi się do sądu, który wydał zaskarżony wyrok, w terminie dwutygodniowym od doręczenia stronie skarżącej wyroku z uzasadnieniem.'),
      status: OK,
    },
    kpc_369_1_1: {
      wartosc: { ile: 3, jednostka: 'tygodnie', gdy: 'przedłużono termin do sporządzenia pisemnego uzasadnienia wyroku' },
      zrodlo: kpc('art. 369 § 1[1]', '§ 1[1]. W przypadku przedłużenia terminu do sporządzenia pisemnego uzasadnienia wyroku termin, o którym mowa w § 1, wynosi trzy tygodnie. O terminie tym sąd zawiadamia stronę doręczając jej wyrok z uzasadnieniem. Jeżeli w zawiadomieniu termin ten wskazano błędnie, a strona się do niego zastosowała, apelację uważa się za wniesioną w terminie.'),
      status: OK,
      uwagi: 'Zdanie trzecie (błędne zawiadomienie o terminie) nie jest liczone; kod ostrzega tylko, że taka sytuacja zmienia wynik.',
    },
    kpc_373_1: {
      wartosc: 'sąd drugiej instancji odrzuca apelację spóźnioną',
      zrodlo: kpc('art. 373 § 1', 'Art. 373. § 1. Sąd drugiej instancji odrzuca apelację spóźnioną, nieopłaconą lub z innych przyczyn niedopuszczalną, jak również apelację, której braków strona nie usunęła w wyznaczonym terminie.'),
      status: OK,
    },
    kpc_394_2: {
      wartosc: { ile: 1, jednostka: 'tygodnie', od: 'doręczenie postanowienia z uzasadnieniem (albo ogłoszenie lub doręczenie, gdy sąd odstąpił od uzasadnienia)' },
      zrodlo: kpc('art. 394 § 2', '§ 2. Termin do wniesienia zażalenia wynosi tydzień od dnia doręczenia postanowienia z uzasadnieniem, w tym także w przypadku, gdy doręczenie to nastąpiło z urzędu. Jeżeli przy wydaniu postanowienia sąd odstąpił od jego uzasadnienia, termin liczy się od dnia ogłoszenia postanowienia, a jeżeli podlegało ono doręczeniu – od dnia jego doręczenia.'),
      status: OK,
    },
    kc_111: {
      wartosc: { koniec: 'z upływem ostatniego dnia', dzienZdarzenia: 'nie wlicza się' },
      zrodlo: kc('art. 111', 'Art. 111. § 1. Termin oznaczony w dniach kończy się z upływem ostatniego dnia. § 2. Jeżeli początkiem terminu oznaczonego w dniach jest pewne zdarzenie, nie uwzględnia się przy obliczaniu terminu dnia, w którym to zdarzenie nastąpiło.'),
      status: OK,
    },
    kc_112: {
      wartosc: { koniec: 'dzień odpowiadający nazwą lub datą początkowemu dniowi terminu', brakDnia: 'ostatni dzień miesiąca' },
      zrodlo: kc('art. 112', 'Art. 112. Termin oznaczony w tygodniach, miesiącach lub latach kończy się z upływem dnia, który nazwą lub datą odpowiada początkowemu dniowi terminu, a gdyby takiego dnia w ostatnim miesiącu nie było – w ostatnim dniu tego miesiąca. Jednakże przy obliczaniu wieku osoby fizycznej termin upływa z początkiem ostatniego dnia.'),
      status: OK,
    },
    kc_115: {
      wartosc: { przesuniecie: 'następny dzień, który nie jest dniem wolnym od pracy ani sobotą', dotyczy: ['dzień ustawowo wolny od pracy', 'sobota'] },
      zrodlo: kc('art. 115', 'Art. 115. Jeżeli koniec terminu do wykonania czynności przypada na dzień uznany ustawowo za wolny od pracy lub na sobotę, termin upływa następnego dnia, który nie jest dniem wolnym od pracy ani sobotą.'),
      status: OK,
    },
    dni_wolne: {
      wartosc: {
        stale: [
          { data: '01-01', nazwa: 'Nowy Rok' },
          { data: '01-06', nazwa: 'Święto Trzech Króli' },
          { data: '05-01', nazwa: 'Święto Państwowe' },
          { data: '05-03', nazwa: 'Święto Narodowe Trzeciego Maja' },
          { data: '08-15', nazwa: 'Wniebowzięcie Najświętszej Maryi Panny' },
          { data: '11-01', nazwa: 'Wszystkich Świętych' },
          { data: '11-11', nazwa: 'Narodowe Święto Niepodległości' },
          { data: '12-24', nazwa: 'Wigilia Bożego Narodzenia', od: '2025-02-01' },
          { data: '12-25', nazwa: 'pierwszy dzień Bożego Narodzenia' },
          { data: '12-26', nazwa: 'drugi dzień Bożego Narodzenia' },
        ],
        ruchome: ['pierwszy dzień Wielkiej Nocy', 'drugi dzień Wielkiej Nocy', 'pierwszy dzień Zielonych Świątek', 'dzień Bożego Ciała'],
        niedziele: true,
      },
      zrodlo: dw('art. 1', 'Art. 1. Dniami wolnymi od pracy są: 1) dni niżej wymienione: a) 1 stycznia – Nowy Rok, b) 6 stycznia – Święto Trzech Króli, c) pierwszy dzień Wielkiej Nocy, d) drugi dzień Wielkiej Nocy, e) 1 maja – Święto Państwowe, f) 3 maja – Święto Narodowe Trzeciego Maja, g) pierwszy dzień Zielonych Świątek, h) dzień Bożego Ciała, i) 15 sierpnia – Wniebowzięcie Najświętszej Maryi Panny, j) 1 listopada – Wszystkich Świętych, k) 11 listopada – Narodowe Święto Niepodległości, ka) 24 grudnia – Wigilia Bożego Narodzenia, l) 25 grudnia – pierwszy dzień Bożego Narodzenia, m) 26 grudnia – drugi dzień Bożego Narodzenia; 2) niedziele. [przypis do lit. ka:] Dodana przez art. 1 ustawy z dnia 6 grudnia 2024 r. o zmianie ustawy o dniach wolnych od pracy oraz niektórych innych ustaw (Dz. U. poz. 1965), która weszła w życie z dniem 1 lutego 2025 r.'),
      status: OK,
      uwagi: 'Lista jest sprawdzona w brzmieniu obowiązującym od 2025-02-01. Dla wcześniejszych dat kod ostrzega. Dni wolne ustanowione rozporządzeniem na podstawie art. 1a (stan epidemii) nie są znane kodowi.',
    },
    swieta_ruchome_daty: {
      wartosc: { 'drugi dzień Wielkiej Nocy': 1, 'pierwszy dzień Zielonych Świątek': 49, 'dzień Bożego Ciała': 60 },
      zrodlo: { akt: 'DU/1951/28', jednostka: 'art. 1 pkt 1 lit. d, g, h', tekstJednolity: TJ.dniWolne, sprawdzono: SPRAWDZONO, cytat: 'd) drugi dzień Wielkiej Nocy, […] g) pierwszy dzień Zielonych Świątek, h) dzień Bożego Ciała,' },
      status: 'niezweryfikowany',
      uwagi: 'Ustawa wymienia święta z nazwy. Liczba dni od Wielkanocy to reguła kalendarza kościelnego, a nie przepis; nie ma jej w żadnym tekście prawnym. Datę Wielkanocy kod liczy algorytmem (formalne/kalendarz.js).',
    },

    // ---------------------------------------------------------------- opłaty (ustawa o kosztach sądowych)
    uksc_8_3: {
      wartosc: 'uiszczenie opłaty wyższej niż należna nie powoduje niekorzystnych skutków procesowych',
      zrodlo: uksc('art. 8 ust. 3', '3. Uiszczenie opłaty wyższej niż należna nie powoduje dla strony niekorzystnych skutków procesowych.'),
      status: OK,
    },
    uksc_10: {
      wartosc: 'opłatę uiszcza się przy wniesieniu pisma',
      zrodlo: uksc('art. 10', 'Art. 10. Opłatę należy uiścić przy wniesieniu do sądu pisma podlegającego opłacie.'),
      status: OK,
    },
    uksc_13_1: {
      wartosc: [
        { doZl: 500, oplataZl: 30 },
        { doZl: 1500, oplataZl: 100 },
        { doZl: 4000, oplataZl: 200 },
        { doZl: 7500, oplataZl: 400 },
        { doZl: 10000, oplataZl: 500 },
        { doZl: 15000, oplataZl: 750 },
        { doZl: 20000, oplataZl: 1000 },
      ],
      zrodlo: uksc('art. 13 ust. 1', 'Art. 13. 1. W sprawach o prawa majątkowe pobiera się od pisma opłatę stałą ustaloną według wartości przedmiotu sporu lub wartości przedmiotu zaskarżenia wynoszącej: 1) do 500 złotych – w kwocie 30 złotych; 2) ponad 500 złotych do 1500 złotych – w kwocie 100 złotych; 3) ponad 1500 złotych do 4000 złotych – w kwocie 200 złotych; 4) ponad 4000 złotych do 7500 złotych – w kwocie 400 złotych; 5) ponad 7500 złotych do 10 000 złotych – w kwocie 500 złotych; 6) ponad 10 000 złotych do 15 000 złotych – w kwocie 750 złotych; 7) ponad 15 000 złotych do 20 000 złotych – w kwocie 1000 złotych.'),
      status: OK,
    },
    uksc_13_2: {
      wartosc: { ponadZl: 20000, procent: 5, maksZl: 100000 },
      zrodlo: uksc('art. 13 ust. 2 (brzmienie z przypisu 3)', '2.3) W sprawach o prawa majątkowe przy wartości przedmiotu sporu lub wartości przedmiotu zaskarżenia ponad 20 000 złotych pobiera się od pisma opłatę stosunkową wynoszącą 5 % tej wartości, nie więcej jednak niż 100 000 złotych. [przypis 3:] W brzmieniu ustalonym przez art. 1 pkt 1 ustawy z dnia 25 lipca 2025 r. o zmianie ustawy o kosztach sądowych w sprawach cywilnych (Dz. U. poz. 1157), która wejdzie w życie z dniem 23 września 2025 r.'),
      status: OK,
      uwagi: 'Tekst jednolity podaje dwa brzmienia ust. 2: z maksimum 200 000 zł (przypis 2: „obowiązuje do wejścia w życie zmiany”) i z maksimum 100 000 zł od 2025-09-23. Kod stosuje drugie, bo liczy opłaty od pism wnoszonych po tej dacie. third_party/lawpowers podaje nieaktualne 200 000 zł.',
    },
    uksc_13a: {
      wartosc: { ponadZl: 20000, oplataZl: 1000 },
      zrodlo: uksc('art. 13a', 'Art. 13a. W sprawach o roszczenia wynikające z czynności bankowych od strony będącej konsumentem lub osobą fizyczną prowadzącą gospodarstwo rodzinne przy wartości przedmiotu sporu lub wartości przedmiotu zaskarżenia wynoszącej ponad 20 000 złotych pobiera się opłatę stałą w kwocie 1000 złotych.'),
      status: OK,
    },
    uksc_13e: {
      wartosc: { obnizenie: '2/3', maksZl: 400 },
      zrodlo: uksc('art. 13e', 'Art. 13e. W sprawach, w których powód przed wytoczeniem powództwa wziął udział w mediacji prowadzonej na podstawie umowy o mediację zgodnie z ustawą z dnia 17 listopada 1964 r. – Kodeks postępowania cywilnego lub podjął próbę rozwiązania sporu przez złożenie wniosku o rozpatrzenie sporu przez właściwy sąd polubowny ustanowiony ustawą w celu rozpatrywania sporów konsumenckich albo wniosku o wszczęcie postępowania w sprawie pozasądowego rozwiązania sporu konsumenckiego, opłata stała lub stosunkowa od pozwu podlega obniżeniu o dwie trzecie, nie więcej jednak niż o 400 złotych.'),
      status: OK,
      uwagi: 'Kod nie liczy obniżenia (kolejność obniżenia i zaokrąglenia do ustalenia przez prawnika); zgłasza ostrzeżenie.',
    },
    uksc_18: {
      wartosc: { pozew: 'cała opłata', apelacja: 'jak od pozwu, od wartości przedmiotu zaskarżenia' },
      zrodlo: uksc('art. 18 ust. 1 i 2', 'Art. 18. 1. Całą opłatę pobiera się od pozwu i pozwu wzajemnego oraz wniosku o wszczęcie postępowania nieprocesowego lub samodzielnej jego części, chyba że przepis szczególny stanowi inaczej. 2. Przepisy ustawy przewidujące pobranie opłaty od pozwu lub wniosku wszczynającego postępowanie w sprawie stosuje się również do opłaty od apelacji, skargi kasacyjnej, skargi o stwierdzenie niezgodności z prawem prawomocnego orzeczenia, interwencji głównej, skargi o wznowienie postępowania, skargi o uchylenie wyroku sądu polubownego, chyba że przepis szczególny stanowi inaczej.'),
      status: OK,
    },
    uksc_21: {
      wartosc: 'końcówkę opłaty zaokrągla się w górę do pełnego złotego',
      zrodlo: uksc('art. 21', 'Art. 21. Końcówkę opłaty zaokrągla się w górę do pełnego złotego.'),
      status: OK,
    },
  },
};

/** Parametr po identyfikatorze; brak parametru to błąd programisty, nie użytkownika. */
export function parametr(id) {
  const p = PARAMETRY.parametry[id];
  if (!p) throw new Error(`Nie ma parametru ${id}`);
  return p;
}

/** Krótkie źródło do usterki: skąd jest wymóg i czy sprawdzono go u źródła. */
export function zrodloUsterki(id) {
  const p = parametr(id);
  return { parametr: id, akt: p.zrodlo.akt, jednostka: p.zrodlo.jednostka, tekstJednolity: p.zrodlo.tekstJednolity, status: p.status };
}
