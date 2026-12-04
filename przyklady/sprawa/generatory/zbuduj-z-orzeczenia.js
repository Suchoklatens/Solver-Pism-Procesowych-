// Generator sprawy odtworzonej z opublikowanego wyroku: przyklady/sprawa/z-orzeczenia/sprawa.json.
//
//   node przyklady/sprawa/generatory/zbuduj-z-orzeczenia.js
//
// Źródło: wyrok Sądu Rejonowego w Bydgoszczy z 31 stycznia 2022 r., VIII GC 1396/21
// (SAOS: https://www.saos.org.pl/judgments/461561). Tekst wyroku bez składu sądu i podpisu:
// test/fixtures/pojedynek-wzorcowa/wyrok-viii-gc-1396-21.txt. Wyrok jest zanonimizowany w źródle; niczego nie uzupełniamy.
//
// Pisma stron NIE są oryginałami: to fragmenty uzasadnienia wyroku, w których sąd streszcza stanowiska stron,
// przepisane dosłownie, z nagłówkiem, który to mówi. Cytaty w rozbiorach pochodzą z tych fragmentów,
// cytaty faktów z tekstu wyroku (dokument d1). Pozycje liczy ten skrypt.
import { readFile, writeFile } from 'node:fs/promises';

const WYROK = await readFile(new URL('../../../test/fixtures/pojedynek-wzorcowa/wyrok-viii-gc-1396-21.txt', import.meta.url), 'utf8');
const WYJSCIE = new URL('../z-orzeczenia/sprawa.json', import.meta.url);
const SYGNATURA = 'VIII GC 1396/21';
const ZRODLO = 'https://www.saos.org.pl/judgments/461561';

/** Fragment tekstu wyroku od `poczatek` do `koniec` włącznie (oba muszą wystąpić dokładnie raz). */
function wycinek(poczatek, koniec) {
  const od = WYROK.indexOf(poczatek);
  if (od < 0 || WYROK.indexOf(poczatek, od + 1) >= 0) throw new Error(`Początek wycinka nie jest jednoznaczny: ${poczatek}`);
  const k = WYROK.indexOf(koniec, od);
  if (k < 0) throw new Error(`Brak końca wycinka: ${koniec}`);
  return WYROK.slice(od, k + koniec.length);
}

function fragment(tekst, cytat, gdzie) {
  const od = tekst.indexOf(cytat);
  if (od < 0) throw new Error(`${gdzie}: cytatu nie ma w tekście: ${cytat}`);
  if (tekst.indexOf(cytat, od + 1) >= 0) throw new Error(`${gdzie}: cytat występuje więcej niż raz: ${cytat}`);
  return { od, do: od + cytat.length, cytat };
}

const wezly = (tekst, pismo, lista) => lista.map(({ c, ...w }) => ({ ...w, fragment: fragment(tekst, c, `${pismo}/${w.id}`) }));
const naglowek = (co) => `${co}
ODTWORZONE z uzasadnienia wyroku Sądu Rejonowego w Bydgoszczy z dnia 31 stycznia 2022 r., sygn. akt ${SYGNATURA} (${ZRODLO}).
To nie jest oryginalne pismo strony. Poniżej są dosłowne fragmenty uzasadnienia, w których sąd streszcza stanowisko strony.
`;

// ------------------------------------------------------------------ teksty pism (fragmenty uzasadnienia)

const P1 = `${naglowek('STRESZCZENIE STANOWISKA POWODA: POZEW')}
${wycinek('Powód M. K., prowadzący uprzednio', 'według norm przepisanych.')}
${wycinek('W uzasadnieniu pozwu wskazano', 'złożonego pod wpływem błędu.')}

Fragmenty pozwu przytoczone przez sąd w dalszej części uzasadnienia:
${wycinek('Warto w tym miejscu przywołać treść uzasadnienia pozwu', 'drugiej umowy na wykonanie robót dodatkowych”.')}
${wycinek('Zgodnie z twierdzeniami pozwu (strona 9)', 'wywołania błędu przez pozwanego')}.

Dowody: dokumenty z kart 17–32 akt, na które sąd powołuje się w ustaleniach. Przypisanie ich do pozwu jest wnioskiem z numeracji kart (odpowiedź na pozew to k. 62), nie treścią pozwu:
umowa z 21.08.2012 r. – k. 17-19
oferta – k. 21
protokół wraz z załącznikiem – k. 24-25
porozumienie z 4.09.2013 r. – k. 27
oświadczenie wraz z pełnomocnictwem – k. 28-29
`;

const P2 = `${naglowek('STRESZCZENIE STANOWISKA POZWANEGO: ODPOWIEDŹ NA POZEW (k. 62)')}
${wycinek('W odpowiedzi na pozew pozwany wniósł', 'do dnia zapłaty.\nUzasadniając')}`.replace(/\nUzasadniając$/, '') + `
${wycinek('Uzasadniając swoje stanowisko w pierwszej kolejności', 'określił wymagalność swojego roszczenia.')}

Fragment z dalszej części uzasadnienia, odnoszący się do odpowiedzi na pozew:
${wycinek('zakładając (co zostało niejako potwierdzone w treści odpowiedzi na pozew – k. 62)', 'nastąpiło w dniu jego sporządzenia')}.
`;

const P3 = `${naglowek('STRESZCZENIE STANOWISKA POWODA: REPLIKA NA ODPOWIEDŹ NA POZEW')}
Uzasadnienie wyroku nie streszcza repliki osobno; wspomina ją w dwóch miejscach:
${wycinek('W tym zakresie, do pisma stanowiącego replikę', 'kopia strony książki nadawczej pełnomocnika powoda.')}
${wycinek('Jedynie na marginesie należało wskazać', 'biegu terminu ich przedawnienia.')}

Dowód wskazany w ustaleniach sądu (k. 85, dołączony do repliki według uzasadnienia):
dowód nadania – k. 85
`;

// ------------------------------------------------------------------ osoby i rozbiory

const OSOBY = [
  { id: 'powod', nazwa: 'Powód (podwykonawca, osoba fizyczna prowadząca działalność gospodarczą)', rola: 'powod' },
  { id: 'pozwany', nazwa: 'Pozwany (wykonawca, spółka z o.o.)', rola: 'pozwany' },
];

const R1 = {
  wersja: '0.1',
  pismo: { id: 'p1', typ: 'pozew', procedura: 'cywilna', schematy: ['roszczenie'], tytul: `Pozew – streszczenie stanowiska powoda odtworzone z uzasadnienia wyroku ${SYGNATURA} (nie oryginał)` },
  osoby: OSOBY,
  wezly: wezly(P1, 'p1', [
    { id: 'z1', rodzaj: 'zadanie', tresc: 'Zasądzenie od pozwanego 21 762,57 zł z ustawowymi odsetkami za opóźnienie od 26 sierpnia 2020 r.', c: 'kwoty 21.762,57 zł wraz z ustawowymi odsetkami za opóźnienie liczonymi od 26 sierpnia 2020 r. do dnia zapłaty', kwota: 21762.57, od_kogo: ['pozwany'], odsetki_od: '2020-08-26' },
    { id: 'r1', rodzaj: 'regula', tresc: 'Podwykonawcy należy się od wykonawcy wynagrodzenie za zlecone i wykonane roboty dodatkowe.', c: 'Powód nadto zawarł rozważania na temat charakteru swojej umowy z pozwanym', status: 'z_pisma', wzorzec: 'wynagrodzenie_roboty_budowlane', zobowiazany: ['pozwany'], przeslanki: ['pr1', 'pr2', 'pr3', 'pr4'], skutek: 'z1' },
    { id: 'pr1', rodzaj: 'przeslanka', tresc: 'Strony łączy umowa obejmująca roboty dodatkowe.', c: 'umowę na wykonanie robót wykończeniowych', odpowiada: ['umowa'] },
    { id: 'pr2', rodzaj: 'przeslanka', tresc: 'Powód wykonał i oddał roboty dodatkowe.', c: 'Powyższe prace zostały wykonane', odpowiada: ['wykonanie'] },
    { id: 'pr3', rodzaj: 'przeslanka', tresc: 'Wysokość wynagrodzenia za roboty dodatkowe.', c: 'robót dodatkowych o wartości wskazanej w w/w protokole', odpowiada: ['wysokosc'] },
    { id: 'pr4', rodzaj: 'przeslanka', tresc: 'Wynagrodzenie jest wymagalne: zapłata nie zależy od warunku zapłaty przez inwestora.', c: 'wyraził zgodę na uzależnienie wypłaty wynagrodzenia od faktu otrzymania przez pozwanego zapłaty od inwestora', odpowiada: ['wymagalnosc'] },
    { id: 'r2', rodzaj: 'regula', tresc: 'Skuteczne uchylenie się od skutków oświadczenia woli złożonego pod wpływem błędu sprawia, że zastrzeżenie uzależniające zapłatę od zapłaty inwestora nie wiąże.', c: 'złożył pozwanemu oświadczenie o uchyleniu się od skutków prawnych oświadczenia z dnia 4 września 2013 r. złożonego pod wpływem błędu', status: 'z_pisma', przeslanki: ['pr5', 'pr6', 'pr7', 'pr8', 'pr9'], skutek: 'pr4' },
    { id: 'pr5', rodzaj: 'przeslanka', tresc: 'Powód złożył oświadczenie woli (zgodę na uzależnienie zapłaty od zapłaty inwestora).', c: 'wypłatę wynagrodzenia strony uzależniły' },
    { id: 'pr6', rodzaj: 'przeslanka', tresc: 'Oświadczenie złożono pod wpływem błędu co do treści czynności prawnej.', c: 'Błąd miał polegać na tym' },
    { id: 'pr7', rodzaj: 'przeslanka', tresc: 'Błąd wywołał pozwany.', c: 'miało dojść do wywołania błędu przez pozwanego' },
    { id: 'pr8', rodzaj: 'przeslanka', tresc: 'Oświadczenie o uchyleniu się złożono pozwanemu na piśmie.', c: 'pismem z dnia 15 kwietnia 2021 r.' },
    { id: 'pr9', rodzaj: 'przeslanka', tresc: 'Uchylenie się nastąpiło przed upływem roku od wykrycia błędu.', c: 'O powyższym powód dowiedział się' },

    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Strony zawarły 21 sierpnia 2012 r. umowę na roboty wykończeniowe na inwestycji, której wykonawcą był pozwany.', c: 'strony zawarły w dniu 21 sierpnia 2012 r. umowę na wykonanie robót wykończeniowych na inwestycji, której wykonawcą był pozwany', spelnia: ['pr1'] },
    { id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa z 21.08.2012 r. (k. 17-19)', c: 'umowa z 21.08.2012 r. – k. 17-19', wspiera: ['t1'] },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Zaszła konieczność robót dodatkowych, których zakres wynikał z kosztorysu powoda przedstawionego pozwanemu.', c: 'Po ich wykonaniu zaszła konieczność wykonania szeregu robót dodatkowych, których zakres miał wynikać z kosztorysu sporządzonego przez powoda i przedstawionego drugiej stronie.', spelnia: ['pr1'] },
    { id: 'o2', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Oferta (k. 21)', c: 'oferta – k. 21', wspiera: ['t2'] },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Roboty dodatkowe wykonano; 18 czerwca 2013 r. powód dokonał jednostronnego odbioru.', c: 'Powyższe prace zostały wykonane, jednakże z uwagi na zwlekanie z ich odbiorem i rozliczeniem, w dniu 18 czerwca 2013 r. powód dokonał jednostronnego ich odbioru.', spelnia: ['pr2'], data_oddania: '2013-06-18' },
    { id: 'o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół wraz z załącznikiem (k. 24-25)', c: 'protokół wraz z załącznikiem – k. 24-25', wspiera: ['t3'] },
    { id: 't4', rodzaj: 'twierdzenie', tresc: 'W porozumieniu z 4 września 2013 r. pozwany potwierdził wykonanie robót dodatkowych o wartości z protokołu.', c: 'strony zawały porozumienie, w treści którego pozwany miał potwierdzić fakt wykonania przez powoda robót dodatkowych o wartości wskazanej w w/w protokole', spelnia: ['pr3'] },
    { id: 't5', rodzaj: 'twierdzenie', tresc: 'W porozumieniu strony uzależniły zapłatę od akceptacji robót przez inwestora i zapłaty przez inwestora.', c: 'jednakże wypłatę wynagrodzenia strony uzależniły od zaakceptowania przez inwestora zasadności wykonania tych robót oraz otrzymania przez pozwanego od inwestora zapłaty za rzeczone prace', spelnia: ['pr5'] },
    { id: 'o4', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Porozumienie z 4.09.2013 r. (k. 27)', c: 'porozumienie z 4.09.2013 r. – k. 27', wspiera: ['t4', 't5'] },
    { id: 't13', rodzaj: 'twierdzenie', tresc: 'Prawomocnym wyrokiem z 17 lipca 2020 r. oddalono żądanie pozwanego wobec inwestora o zapłatę za roboty dodatkowe z powodu braku pisemnego aneksu.', c: 'prawomocnym wyrokiem z dnia 17 lipca 2020 r. oddalono żądanie w zakresie zapłaty za roboty dodatkowe z uwagi na brak pisemnego aneksu do umowy głównej', spelnia: ['pr9'] },
    { id: 't6', rodzaj: 'twierdzenie', tresc: 'Powód dowiedział się o tym dopiero w lutym 2021 r.', c: 'O powyższym powód dowiedział się dopiero w lutym 2021 r.', spelnia: ['pr9'] },
    { id: 't8', rodzaj: 'twierdzenie', tresc: 'Pismem z 15 kwietnia 2021 r. powód złożył pozwanemu oświadczenie o częściowym uchyleniu się od skutków porozumienia z 4 września 2013 r.', c: 'pismem z dnia 15 kwietnia 2021 r. złożył pozwanemu oświadczenie o uchyleniu się od skutków prawnych oświadczenia z dnia 4 września 2013 r. złożonego pod wpływem błędu w części, w której wyraził zgodę na uzależnienie wypłaty wynagrodzenia od faktu otrzymania przez pozwanego zapłaty od inwestora', spelnia: ['pr8'] },
    { id: 'o5', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Oświadczenie wraz z pełnomocnictwem (k. 28-29)', c: 'oświadczenie wraz z pełnomocnictwem – k. 28-29', wspiera: ['t8'] },
    { id: 't7', rodzaj: 'twierdzenie', tresc: 'Błąd: powód nie wiedział, że pozwany nie zawarł z inwestorem pisemnego aneksu i nie mógł żądać od niego zapłaty za roboty dodatkowe.', c: 'Błąd miał polegać na tym, iż powód nie miał wiedzy co do tego, iż (...) Sp. z o.o. nie zawarł pisemnego aneksu do umowy z inwestorem, a więc nie był uprawniony do żądania zapłaty za prace dodatkowe.', spelnia: ['pr6'] },
    { id: 't12', rodzaj: 'twierdzenie', tresc: 'Powód nie wiedział i nie mógł wiedzieć, że pozwany nie uzyska zapłaty od inwestora wskutek własnego błędu (braku drugiej umowy).', c: '„powód nie wiedział i nie mógł wiedzieć, że zapłaty tej spółka nie uzyska i uzyskać nie może wskutek popełnionego przez siebie błędu, polegającego na nie zawarciu z inwestorem drugiej umowy na wykonanie robót dodatkowych”', spelnia: ['pr6'] },
    { id: 'oc1', rodzaj: 'ocena', tresc: 'Czy niewiedza powoda dotyczyła treści czynności prawnej (błąd co do treści), czy tylko jej skutków.', c: 'Błąd miał polegać na tym, iż powód nie miał wiedzy', dotyczy: 'pr6' },
    { id: 't9', rodzaj: 'twierdzenie', tresc: 'Błąd wywołał pozwany.', c: 'Zgodnie z twierdzeniami pozwu (strona 9) w niniejszej sprawie miało dojść do wywołania błędu przez pozwanego', spelnia: ['pr7'] },
    { id: 't10', rodzaj: 'twierdzenie', tresc: 'Inwestor nie zaprzeczył, że roboty dodatkowe wykonano zasadnie i prawidłowo.', c: 'inwestor nie zaprzeczyła, a więc potwierdziła, że roboty te zostały wykonane zasadnie i prawidłowo', spelnia: ['pr2'] },
    { id: 't11', rodzaj: 'twierdzenie', tresc: 'Bieg przedawnienia rozpoczął się od dnia skutecznego uchylenia się od skutków oświadczenia złożonego pod wpływem błędu.', c: 'odniósł się do kwestii przedawnienia roszczenia, którego termin w jego ocenie rozpoczął swój bieg od dnia skutecznego uchylenia się od skutków swojego oświadczenia złożonego pod wpływem błędu', uprzedza: ['przedawnienie'] },
  ]),
};

const R2 = {
  wersja: '0.1',
  pismo: { id: 'p2', typ: 'odpowiedz_na_pozew', procedura: 'cywilna', schematy: ['obrona'], tytul: `Odpowiedź na pozew – streszczenie stanowiska pozwanego odtworzone z uzasadnienia wyroku ${SYGNATURA} (nie oryginał)` },
  osoby: OSOBY,
  wezly: wezly(P2, 'p2', [
    { id: 'z1', rodzaj: 'zadanie', tresc: 'Oddalenie powództwa.', c: 'pozwany wniósł o oddalenie powództwa', przeciw: 'p1__z1' },
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t7', tresc: 'Pozwany zaprzecza, by istniały okoliczności uzasadniające uchylenie się od skutków porozumienia (błąd).', c: 'zaprzeczył jakoby istniały okoliczności uzasadniające uchylenie się przez powoda od skutków prawnych porozumienia z 4 września 2013 r.' },
    { id: 'x1', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t5', tresc: 'Pozwany powołuje się na warunek zapłaty z porozumienia.', c: 'warunku przewidzianego w tym dokumencie' },
    { id: 'a3', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Zarzut wygaśnięcia roszczenia wskutek niespełnienia się warunku.', c: 'doszło do wygaśnięcia roszczenia strony powodowej' },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Warunek z porozumienia się nie spełnił.', c: 'z uwagi na brak spełnienia się warunku', spelnia: ['a3'] },
    { id: 'a2', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t8', tresc: 'Pozwany zaprzecza, że otrzymał oświadczenie z 15 kwietnia 2021 r.', c: 'Zaprzeczył również, aby pozwany otrzymał od powoda oświadczenie datowane na 15 kwietnia 2021 r.' },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Pozwany nie otrzymał oświadczenia z 15 kwietnia 2021 r.', c: 'aby pozwany otrzymał od powoda oświadczenie', spelnia: ['a2'], wyklucza: ['fakt__sf12'] },
    { id: 'a4', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Zarzut przedawnienia: bieg terminu rozpoczął się w 2013 r.', c: 'podniósł zarzut przedawnienia' },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Po skutecznym uchyleniu się zastrzeżenie uważa się za niebyłe od początku.', c: 'w przypadku skutecznego uchylenia się takowy zapis uważa się za niebyły od samego początku', spelnia: ['a4'] },
    { id: 't4', rodzaj: 'twierdzenie', tresc: 'Bieg przedawnienia rozpoczął się już w 2013 r.', c: 'rozpoczęcie biegu terminu przedawnienia nastąpiło już w 2013 r.', spelnia: ['a4'] },
    { id: 't5', rodzaj: 'twierdzenie', tresc: 'Dokument (faktura z protokołem z 18 czerwca 2013 r.) dotarł do pozwanego w dniu sporządzenia.', c: 'iż jego dostarczenie do pozwanego nastąpiło w dniu jego sporządzenia', spelnia: ['a4'] },
    { id: 'a5', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Zarzut braku wykazania roszczenia: powód nie uchylił się od zrzeczenia się roszczenia.', c: 'zarzucił brak wykazania istnienia roszczenia' },
    { id: 't6', rodzaj: 'twierdzenie', tresc: 'Powód nie uchylił się od części oświadczenia, w której zrzekł się roszczenia wobec pozwanego.', c: 'powód nie uchylił się od tej części swojego oświadczenia, które przewidywało zrzeczenie się roszczenia wobec pozwanego', spelnia: ['a5'] },
    { id: 'a6', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Zarzut nieprawidłowego określenia wymagalności roszczenia.', c: 'Nadto podniósł, iż powód w sposób nieprawidłowy określił wymagalność swojego roszczenia.' },
  ]),
};

const R3 = {
  wersja: '0.1',
  pismo: { id: 'p3', typ: 'replika', procedura: 'cywilna', schematy: ['obrona'], tytul: `Replika – stanowisko powoda odtworzone z uzasadnienia wyroku ${SYGNATURA} (nie oryginał)` },
  osoby: OSOBY,
  wezly: wezly(P3, 'p3', [
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p2__t2', tresc: 'Powód przeczy, że pozwany nie otrzymał oświadczenia; dołącza dowód nadania.', c: 'do pisma stanowiącego replikę na odpowiedź na pozew została dołączona' },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Oświadczenie z 15 kwietnia 2021 r. nadano do pozwanego (książka nadawcza pełnomocnika).', c: 'kopia strony książki nadawczej pełnomocnika powoda', spelnia: ['a1'], powtarza: 'p1__t8' },
    { id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Dowód nadania (k. 85)', c: 'dowód nadania – k. 85', wspiera: ['t1'] },
    { id: 'a2', rodzaj: 'atak', typ: 'zarzut', cel: 'p2__a4', tresc: 'Powód przeciwstawia się zarzutowi przedawnienia argumentami o wymagalności.', c: 'rozważania w replice na odpowiedź pozew' },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Na wymagalność i bieg przedawnienia wpływają obciążenia podatkowe związane z usługą i rozmowy ugodowe.', c: 'konieczność poniesienia obciążeń podatkowych w związku ze zrealizowaną usługą czy też rozmów ugodowych', spelnia: ['a2'] },
  ]),
};

const zatwierdzone = (r) => Object.fromEntries(r.wezly.map((w) => [w.id, true]));

// ------------------------------------------------------------------ fakty z ustaleń faktycznych (cytaty z d1)

const fakt = (id, tresc, data, status, cytat, { zatwierdzony = true } = {}) => ({
  id, tresc, data, status, dokumenty: ['d1'], fragment: { dokument: 'd1', ...fragment(WYROK, cytat, id) }, zrodlo: 'model', zatwierdzony,
});

const FAKTY = [
  fakt('sf1', 'Pozwany był wykonawcą inwestycji (budowa zakładu opiekuńczo-leczniczego).', null, 'bezsporny', 'pełnił funkcję wykonawcy na inwestycji prowadzonej na zlecenie', { zatwierdzony: false }),
  fakt('sf2', 'Strony zawarły 21 sierpnia 2012 r. umowę na roboty wykończeniowe (szpachlowanie, malowanie, sufity podwieszane).', '2012-08-21', 'bezsporny',
    'umowę na wykonanie robót wykończeniowych w w/w budynku, polegających na: szpachlowaniu ścian i sufitów, robotach malarskich i sufitach podwieszanych'),
  fakt('sf3', 'Powód sporządził 13 lutego 2013 r. ofertę na prace dodatkowe.', '2013-02-13', 'z_dokumentu', 'powód w dniu 13 lutego 2013 r. sporządził ofertę na prace dodatkowe'),
  fakt('sf4', 'Powód wycenił prace dodatkowe na 20 150,53 zł netto.', null, 'bezsporny', 'Prace dodatkowe wykonane przez powoda zostały przez niego wycenione na kwotę 20.150,53 zł netto.'),
  fakt('sf5', 'Powód sporządził 18 czerwca 2013 r. jednostronny protokół odbioru robót dodatkowych.', '2013-06-18', 'z_dokumentu', 'W dniu 18 czerwca 2013 r. powód sporządził jednostronny protokół odbioru wykonanych robót dodatkowych'),
  fakt('sf6', 'W porozumieniu z 4 września 2013 r. pozwany zobowiązał się zapłacić za roboty dodatkowe po akceptacji ich zasadności i zapłacie przez inwestora.', '2013-09-04', 'bezsporny',
    'pozwany zobowiązał się zapłacić w momencie zaakceptowania jej zasadności i zapłaty przez'),
  fakt('sf7', 'W tym samym porozumieniu powód zrzekł się roszczenia o wynagrodzenie za roboty dodatkowe na wypadek braku akceptacji i zapłaty przez inwestora.', '2013-09-04', 'bezsporny',
    'powód zrzeka się roszczenia z tytułu wynagrodzenia za roboty dodatkowe wobec'),
  fakt('sf8', 'Sąd Apelacyjny w Gdańsku wyrokiem z 17 lipca 2020 r. prawomocnie oddalił roszczenie pozwanego wobec inwestora o zapłatę za roboty dodatkowe.', '2020-07-17', 'bezsporny',
    'Wyrokiem z dnia 17 lipca 2020 r. Sąd Apelacyjny w Gdańsku po rozpoznaniu apelacji prawomocnie oddalił roszczenie pozwanego o zapłatę kwoty 41.761,28 zł tytułem robót dodatkowych.'),
  fakt('sf9', 'W lutym 2021 r. pełnomocnik powoda otrzymał odpis uzasadnienia wyroku Sądu Apelacyjnego.', null, 'bezsporny',
    'W lutym 2021 r. pełnomocnik powoda otrzymał z Sądu Okręgowego w Bydgoszczy odpis pisemnego uzasadnienia wyroku Sądu Apelacyjnego w Gdańsku z dnia 17 lipca 2020 r.'),
  fakt('sf10', 'Pismem z 15 kwietnia 2021 r. powód oświadczył, że uchyla się od skutków oświadczenia z 4 września 2013 r. (art. 84 KC).', '2021-04-15', 'z_dokumentu',
    'na podstawie art. 84 k.c. oświadczył, iż powód uchyla się od skutków prawnych swego oświadczenia woli z dnia 4 września 2013 r.'),
  fakt('sf11', 'Oświadczenie nadano na adres pozwanego 16 kwietnia 2021 r.', '2021-04-16', 'z_dokumentu', 'Powyższe zostało nadane dna adres pozwanego w dniu 16 kwietnia 2021 r.'),
  fakt('sf12', 'Przesyłkę z oświadczeniem doręczono pozwanemu 21 kwietnia 2021 r.', '2021-04-21', 'z_dokumentu', 'rzeczona przesyłka została doręczona w dniu 21 kwietnia 2021 r.'),
];

const sprawa = {
  wersja: 3,
  id: 'sprawa-z-orzeczenia-viii-gc-1396-21',
  nazwa: `Sprawa odtworzona z wyroku SR w Bydgoszczy z 31.01.2022 r., ${SYGNATURA} (pisma stron odtworzone z uzasadnienia, nie oryginały)`,
  utworzono: '2026-12-04T00:00:00.000Z',
  zmieniono: '2026-12-04T00:00:00.000Z',
  strony: {
    moja: { nazwa: 'Powód (podwykonawca)', rola: 'powod' },
    przeciwnik: { nazwa: 'Pozwany (wykonawca, spółka z o.o.)', rola: 'pozwany' },
  },
  stanFaktyczny: {
    tekst: '',
    dokumenty: [
      { id: 'd1', rola: 'sad', tytul: `Wyrok SR w Bydgoszczy z 31 stycznia 2022 r., ${SYGNATURA}, z uzasadnieniem (tekst z SAOS, bez składu sądu)`, tekst: WYROK, data: '2022-01-31', zlozyl: 'sad' },
    ],
    fakty: FAKTY,
  },
  pisma: [
    { id: 'p1', strona: 'moja', typ: 'pozew', data: '', tekst: P1, rozbior: R1, zatwierdzenia: zatwierdzone(R1) },
    { id: 'p2', strona: 'przeciwnik', typ: 'odpowiedz_na_pozew', data: '', tekst: P2, rozbior: R2, zatwierdzenia: zatwierdzone(R2) },
    { id: 'p3', strona: 'moja', typ: 'replika', data: '', tekst: P3, rozbior: R3, zatwierdzenia: zatwierdzone(R3) },
  ],
  biezace: 'p3',
  anonimizacja: { nazwy: [], odznaczone: [], wlasne: [], bezAnonimizacji: false, lokalnieTez: false },
};

await writeFile(WYJSCIE, `${JSON.stringify(sprawa, null, 2)}\n`);
console.log(`Zapisano ${WYJSCIE.pathname}: ${FAKTY.length} faktów, węzły: ${[R1, R2, R3].map((r) => r.wezly.length).join(', ')}.`);
