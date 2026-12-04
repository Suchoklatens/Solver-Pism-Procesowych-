// Przepisy, na których opierają się kontrole silnika niezależne od biblioteki podstaw prawnych.
// Każdy fragment przepisano dosłownie z tekstu jednolitego pobranego z API Sejmu (prawo/cli.js artykul)
// w dniu podanym w polu `sprawdzono`. KC i KPC są w API tylko jako PDF; tekst odczytano maszynowo,
// stąd numer strony do porównania ze źródłem.
//
// Kształt źródła (ten sam w biblioteka/*.json):
//   { akt, tekst_jednolity, adres, strona, jednostka, sprawdzono, fragment, zmiany? }

const KC = {
  akt: 'DU/1964/93',
  tekst_jednolity: 'Dz.U. 2026 poz. 795',
  adres: 'https://api.sejm.gov.pl/eli/acts/DU/2026/795/text.pdf',
};

const KPC = {
  akt: 'DU/1964/296',
  tekst_jednolity: 'Dz.U. 2026 poz. 468',
  adres: 'https://api.sejm.gov.pl/eli/acts/DU/2026/468/text.pdf',
  zmiany: 'Tekst jednolity zmieniony ustawami Dz.U. 2026 poz. 473, 830, 1003, 1046 i 1296; żadna z nich nie zmienia tej jednostki (przeszukano ich tekst 2026-12-04).',
};

const SPRAWDZONO = '2026-12-04';
const kc = (jednostka, strona, fragment) => ({ ...KC, strona, jednostka, sprawdzono: SPRAWDZONO, fragment });
const kpc = (jednostka, strona, fragment) => ({ ...KPC, strona, jednostka, sprawdzono: SPRAWDZONO, fragment });

export const ZRODLA = {
  // ---------------------------------------------------------------- apelacja: wniosek a zarzuty
  kpc_368_1_5: kpc('art. 368 § 1 pkt 5', 69,
    'Apelacja powinna czynić zadość wymaganiom przewidzianym dla pisma procesowego, a ponadto zawierać: […] 5) wniosek o zmianę lub o uchylenie wyroku z zaznaczeniem zakresu żądanej zmiany lub uchylenia.'),
  kpc_386_1: kpc('art. 386 § 1', 70,
    'W razie uwzględnienia apelacji sąd drugiej instancji zmienia zaskarżony wyrok i orzeka co do istoty sprawy.'),
  kpc_386_2: kpc('art. 386 § 2', 70,
    'W razie stwierdzenia nieważności postępowania sąd drugiej instancji uchyla zaskarżony wyrok, znosi postępowanie w zakresie dotkniętym nieważnością i przekazuje sprawę sądowi pierwszej instancji do ponownego rozpoznania.'),
  kpc_386_3: kpc('art. 386 § 3', 70,
    'Jeżeli pozew ulega odrzuceniu albo zachodzi podstawa do umorzenia postępowania, sąd drugiej instancji uchyla wyrok oraz odrzuca pozew lub umarza postępowanie.'),
  kpc_386_4: kpc('art. 386 § 4', 70,
    'Poza wypadkami określonymi w § 2 i 3 sąd drugiej instancji może uchylić zaskarżony wyrok i przekazać sprawę do ponownego rozpoznania tylko w razie nierozpoznania przez sąd pierwszej instancji istoty sprawy albo gdy wydanie wyroku wymaga przeprowadzenia postępowania dowodowego w całości.'),

  // ---------------------------------------------------------------- odsetki
  kc_481_1: kc('art. 481 § 1', 50,
    'Jeżeli dłużnik opóźnia się ze spełnieniem świadczenia pieniężnego, wierzyciel może żądać odsetek za czas opóźnienia, chociażby nie poniósł żadnej szkody i chociażby opóźnienie było następstwem okoliczności, za które dłużnik odpowiedzialności nie ponosi.'),

  // ---------------------------------------------------------------- ciężar dowodu
  kc_6: kc('art. 6', 3,
    'Ciężar udowodnienia faktu spoczywa na osobie, która z faktu tego wywodzi skutki prawne.'),
  kpc_228_1: kpc('art. 228 § 1', 53,
    'Fakty powszechnie znane nie wymagają dowodu. Sąd bierze je pod rozwagę nawet bez powołania się na nie przez strony.'),
  kpc_229: kpc('art. 229', 53,
    'Nie wymagają również dowodu fakty przyznane w toku postępowania przez stronę przeciwną, jeżeli przyznanie nie budzi wątpliwości.'),
  kpc_230: kpc('art. 230', 53,
    'Gdy strona nie wypowie się co do twierdzeń strony przeciwnej o faktach, sąd, mając na uwadze wyniki całej rozprawy, może fakty te uznać za przyznane.'),
  kpc_231: kpc('art. 231', 54,
    'Sąd może uznać za ustalone fakty mające istotne znaczenie dla rozstrzygnięcia sprawy, jeżeli wniosek taki można wyprowadzić z innych ustalonych faktów (domniemanie faktyczne).'),
  kpc_232: kpc('art. 232', 54,
    'Strony są obowiązane wskazywać dowody dla stwierdzenia faktów, z których wywodzą skutki prawne. Sąd może dopuścić dowód niewskazany przez stronę.'),
  kpc_234: kpc('art. 234', 54,
    'Domniemania ustanowione przez prawo (domniemania prawne) wiążą sąd; mogą być jednak obalone, ilekroć ustawa tego nie wyłącza.'),

  // ---------------------------------------------------------------- liczenie terminów
  kc_112: kc('art. 112 zd. 1', 17,
    'Termin oznaczony w tygodniach, miesiącach lub latach kończy się z upływem dnia, który nazwą lub datą odpowiada początkowemu dniowi terminu, a gdyby takiego dnia w ostatnim miesiącu nie było – w ostatnim dniu tego miesiąca.'),
  kc_115: kc('art. 115', 17,
    'Jeżeli koniec terminu do wykonania czynności przypada na dzień uznany ustawowo za wolny od pracy lub na sobotę, termin upływa następnego dnia, który nie jest dniem wolnym od pracy ani sobotą.'),
  du_2018_1104_5: {
    akt: 'DU/2018/1104',
    tekst_jednolity: 'Dz.U. 2018 poz. 1104 (ustawa z dnia 13 kwietnia 2018 r. o zmianie ustawy - Kodeks cywilny oraz niektórych innych ustaw, tekst ogłoszony)',
    adres: 'https://api.sejm.gov.pl/eli/acts/DU/2018/1104/text.pdf',
    jednostka: 'art. 5 ust. 1 i 2',
    sprawdzono: SPRAWDZONO,
    fragment: '1. Do roszczeń powstałych przed dniem wejścia w życie niniejszej ustawy i w tym dniu jeszcze nieprzedawnionych stosuje się od dnia wejścia w życie niniejszej ustawy przepisy ustawy zmienianej w art. 1, w brzmieniu nadanym niniejszą ustawą. 2. Jeżeli zgodnie z ustawą zmienianą w art. 1, w brzmieniu nadanym niniejszą ustawą, termin przedawnienia jest krótszy niż według przepisów dotychczasowych, bieg terminu przedawnienia rozpoczyna się z dniem wejścia w życie niniejszej ustawy. […]',
  },
};

/** Dzień wejścia w życie ustawy DU/2018/1104 (metadane ELI: entryIntoForce). */
export const REFORMA_PRZEDAWNIENIA = '2018-07-09';

export const zrodla = (...klucze) => klucze.map((k) => {
  if (!ZRODLA[k]) throw new Error(`Brak źródła ${k} w silnik/zrodla.js`);
  return ZRODLA[k];
});
