// Generator sprawy wzorcowej: przyklady/sprawa/wzorcowa/sprawa.json.
// Teksty i rozbiory są pisane ręcznie; pozycje `fragment.od`/`fragment.do` liczy ten skrypt
// (tekst.slice(od, do) === cytat, cytat występuje w tekście dokładnie raz).
//
//   node test/fixtures/pojedynek-wzorcowa/zbuduj-wzorcowa.js
//
// Sprawa jest zmyślona; nazwy stron są zastępcze. Przepisy cytowane w pismach sprawdzono
// w API Sejmu 2026-12-04 (KC, Dz.U. 2026 poz. 795): art. 6, 483 § 1, 498 § 1, 647.
//
// `oparcie.wskazuje` (pole silnika pojedynku, gałąź agent/pojedynek-silnik; spoza kontraktu): dokumenty, na które
// powołuje się dowód. Dokument w aktach ma id d1–d3; dokument, którego w aktach nie ma, dostaje opisowy identyfikator
// (np. „oswiadczenie-o-potraceniu”), bo rozbiór nie ma innego sposobu, by go wskazać. Zeznania świadka nie wskazują dokumentu.
import { writeFile } from 'node:fs/promises';

const WYJSCIE = new URL('../../../przyklady/sprawa/wzorcowa/sprawa.json', import.meta.url);

// ------------------------------------------------------------------ dokumenty

const D1 = `UMOWA PODWYKONAWCZA nr 7/2026

zawarta w dniu 2 lutego 2026 r. pomiędzy Generalny Wykonawca S.A. (dalej: Wykonawca) a Podwykonawca sp. z o.o. (dalej: Podwykonawca).

§ 1. Przedmiot umowy
1. Wykonawca zleca, a Podwykonawca przyjmuje do wykonania roboty budowlane polegające na wykonaniu kanalizacji deszczowej wraz z przykanalikami na odcinku od km 0+000 do km 1+200 w ramach zadania „Przebudowa drogi gminnej w Przykładowie”.
2. Zakres robót określa przedmiar stanowiący załącznik nr 1 do umowy.

§ 2. Termin
Podwykonawca wykona roboty w terminie do dnia 31 marca 2026 r.

§ 3. Wynagrodzenie
1. Za wykonanie przedmiotu umowy strony ustalają wynagrodzenie ryczałtowe w kwocie 90 000 zł brutto.
2. Roboty dodatkowe, nieobjęte przedmiarem, Podwykonawca wykona wyłącznie na podstawie pisemnego zlecenia Wykonawcy; wynagrodzenie za nie strony ustalą w protokole konieczności.

§ 4. Odbiór
Odbiór końcowy następuje protokołem podpisanym przez obie strony w ciągu 7 dni od zgłoszenia zakończenia robót.

§ 5. Płatność
Wynagrodzenie zostanie zapłacone na podstawie faktury końcowej wystawionej po podpisaniu protokołu odbioru końcowego, w terminie 30 dni od dnia jej doręczenia Wykonawcy.

§ 6. Kary umowne
Podwykonawca zapłaci Wykonawcy karę umowną za zwłokę w zakończeniu robót w wysokości 0,2% wynagrodzenia ryczałtowego za każdy dzień zwłoki.

§ 7. Postanowienia końcowe
Zmiany umowy wymagają formy pisemnej pod rygorem nieważności.

(podpisy stron)
`;

const D2 = `PROTOKÓŁ ODBIORU KOŃCOWEGO ROBÓT

sporządzony w dniu 14 kwietnia 2026 r. na budowie „Przebudowa drogi gminnej w Przykładowie”.
Umowa: umowa podwykonawcza nr 7/2026 z dnia 2 lutego 2026 r.
Komisja: kierownik budowy (za Wykonawcę), kierownik robót (za Podwykonawcę).

1. Podwykonawca zgłosił zakończenie robót pismem z dnia 10 kwietnia 2026 r.
2. Komisja stwierdza, że roboty objęte umową wykonano zgodnie z umową i zasadami wiedzy technicznej.
3. Roboty odebrano bez zastrzeżeń.
Uwagi: brak.

(podpisy członków komisji)
`;

const D3 = `KORESPONDENCJA STRON (wydruki)

1. Pismo Podwykonawcy z dnia 10 kwietnia 2026 r. do Wykonawcy:
„Zgłaszamy zakończenie robót objętych umową nr 7/2026 i wnosimy o wyznaczenie terminu odbioru końcowego.”

2. Pismo Podwykonawcy z dnia 17 kwietnia 2026 r. do Wykonawcy:
„W załączeniu przesyłamy fakturę końcową nr 14/2026 na kwotę 90 000 zł oraz fakturę nr 15/2026 na kwotę 12 000 zł za roboty dodatkowe przy przełożeniu kolizji wodociągowej.”
Na piśmie pieczęć Wykonawcy: „Wpłynęło 20.04.2026”.

3. Wezwanie do zapłaty z dnia 1 czerwca 2026 r.:
„Wzywamy do zapłaty kwoty 102 000 zł w terminie 7 dni od otrzymania wezwania.”

4. Odpowiedź Wykonawcy z dnia 8 czerwca 2026 r.:
„Faktura nr 14/2026 zostanie zapłacona po otrzymaniu środków od Inwestora. Faktury nr 15/2026 nie akceptujemy, ponieważ nie zlecaliśmy robót dodatkowych.”
`;

// ------------------------------------------------------------------ pisma

const P1 = `Sąd Rejonowy w Przykładowie
Wydział Gospodarczy

Powód: Podwykonawca sp. z o.o.
Pozwany: Generalny Wykonawca S.A.
Wartość przedmiotu sporu: 102 000 zł

POZEW O ZAPŁATĘ

Działając w imieniu powoda, wnoszę o:
1. zasądzenie od pozwanego na rzecz powoda kwoty 102 000 zł wraz z odsetkami ustawowymi za opóźnienie w transakcjach handlowych od dnia 21 maja 2026 r. do dnia zapłaty;
2. zasądzenie od pozwanego na rzecz powoda kosztów procesu.

UZASADNIENIE

1. Strony zawarły w dniu 2 lutego 2026 r. umowę podwykonawczą nr 7/2026, na podstawie której powód zobowiązał się wykonać kanalizację deszczową na odcinku drogi gminnej w Przykładowie. Pozwany zobowiązał się zapłacić powodowi wynagrodzenie ryczałtowe w kwocie 90 000 zł brutto.
Dowód: umowa podwykonawcza nr 7/2026.

2. Zgodnie z art. 647 k.c. przez umowę o roboty budowlane wykonawca zobowiązuje się do oddania przewidzianego w umowie obiektu, a inwestor zobowiązuje się do odebrania obiektu i zapłaty umówionego wynagrodzenia. Umowa stron jest umową o roboty budowlane, a pozwany ma w niej wobec powoda pozycję inwestora.

3. Powód zakończył roboty w dniu 10 kwietnia 2026 r. i tego samego dnia zgłosił je do odbioru.
Dowód: pismo powoda z dnia 10 kwietnia 2026 r.

4. W dniu 14 kwietnia 2026 r. strony podpisały protokół odbioru końcowego, w którym pozwany odebrał roboty bez zastrzeżeń.
Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r.

5. W toku robót kierownik budowy pozwanego polecił ustnie powodowi przełożenie kolizji wodociągowej, nieobjętej przedmiarem. Powód wykonał te roboty dodatkowe, a ich wartość wynosi 12 000 zł.
Dowód: zeznania świadka – kierownika robót powoda.

6. Powód wystawił fakturę końcową nr 14/2026 na kwotę 90 000 zł oraz fakturę nr 15/2026 na kwotę 12 000 zł za roboty dodatkowe. Pozwany otrzymał obie faktury w dniu 20 kwietnia 2026 r.
Dowód: pismo przewodnie powoda z dnia 17 kwietnia 2026 r. z pieczęcią wpływu.

7. Zgodnie z § 5 umowy termin zapłaty wynosił 30 dni od doręczenia faktury, a więc upłynął w dniu 20 maja 2026 r.
Dowód: umowa podwykonawcza nr 7/2026 (§ 5).

8. Pozwany nie zapłacił wynagrodzenia, mimo wezwania do zapłaty z dnia 1 czerwca 2026 r.

Wobec powyższego wnoszę jak na wstępie.

(podpis pełnomocnika powoda)

Załączniki: umowa podwykonawcza nr 7/2026, protokół odbioru końcowego z dnia 14 kwietnia 2026 r., korespondencja stron.
`;

const P2 = `Sąd Rejonowy w Przykładowie
Wydział Gospodarczy

Powód: Podwykonawca sp. z o.o.
Pozwany: Generalny Wykonawca S.A.

ODPOWIEDŹ NA POZEW

Działając w imieniu pozwanego, wnoszę o:
1. oddalenie powództwa w całości;
2. zasądzenie od powoda na rzecz pozwanego kosztów procesu.

UZASADNIENIE

1. Pozwany przyznaje, że strony zawarły umowę podwykonawczą nr 7/2026 i że wynagrodzenie ryczałtowe wynosiło 90 000 zł brutto.

2. Pozwany zaprzecza, aby odebrał roboty bez zastrzeżeń. Protokół odbioru końcowego podpisano z zastrzeżeniem, że powód usunie usterki studzienek rewizyjnych.
Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r.

3. Pozwany zaprzecza, aby zlecał powodowi jakiekolwiek roboty dodatkowe. Zgodnie z § 3 ust. 2 umowy roboty dodatkowe mogły być wykonane wyłącznie na podstawie pisemnego zlecenia.
Dowód: umowa podwykonawcza nr 7/2026.
Pozwany nie wystawił powodowi pisemnego zlecenia robót dodatkowych.

4. Jak przyznaje sam powód, zakończył on roboty dopiero w dniu 10 kwietnia 2026 r. Umowny termin zakończenia robót upłynął 31 marca 2026 r., wobec czego powód pozostawał w zwłoce przez 10 dni. Zgodnie z § 6 umowy za każdy dzień zwłoki należy się kara umowna w wysokości 0,2% wynagrodzenia ryczałtowego, czyli 180 zł dziennie, łącznie 1 800 zł.
Dowód: umowa podwykonawcza nr 7/2026 (§ 2 i § 6).
Zgodnie z art. 483 § 1 k.c. można zastrzec w umowie, że naprawienie szkody wynikłej z niewykonania lub nienależytego wykonania zobowiązania niepieniężnego nastąpi przez zapłatę określonej sumy (kara umowna), a w myśl art. 498 § 1 k.c. wierzytelności wzajemne można potrącić. Pismem z dnia 15 czerwca 2026 r. pozwany potrącił karę umowną w kwocie 1 800 zł z wierzytelnością powoda o zapłatę wynagrodzenia.
Dowód: oświadczenie o potrąceniu z dnia 15 czerwca 2026 r. wraz z potwierdzeniem nadania.

5. Niezależnie od powyższego roboty powoda są wadliwe, co uzasadnia obniżenie wynagrodzenia.

Z tych względów wnoszę jak na wstępie.

(podpis pełnomocnika pozwanego)
`;

const P3 = `Sąd Rejonowy w Przykładowie
Wydział Gospodarczy

Powód: Podwykonawca sp. z o.o.
Pozwany: Generalny Wykonawca S.A.

REPLIKA NA ODPOWIEDŹ NA POZEW

Działając w imieniu powoda, podtrzymuję powództwo w całości i wnoszę o nieuwzględnienie wniosku pozwanego o oddalenie powództwa.

1. Powód zaprzecza, aby protokół odbioru końcowego zawierał jakiekolwiek zastrzeżenia. Protokół odbioru końcowego z dnia 14 kwietnia 2026 r. stwierdza, że roboty odebrano bez zastrzeżeń, a w rubryce uwag wpisano „brak”.
Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r., w aktach.

2. Na marginesie powód wskazuje, że zakończył roboty w dniu 7 kwietnia 2026 r.

3. Powód zaprzecza twierdzeniu pozwanego, że roboty dodatkowe nie zostały zlecone na piśmie. Roboty dodatkowe przy przełożeniu kolizji wodociągowej zlecił pozwany wiadomością e-mail kierownika budowy z dnia 3 marca 2026 r.
Dowód: wiadomość e-mail kierownika budowy z dnia 3 marca 2026 r.

4. Powód zaprzecza, aby wykonane roboty miały jakiekolwiek wady. Zgodnie z art. 6 k.c. ciężar udowodnienia faktu spoczywa na osobie, która z faktu tego wywodzi skutki prawne, a pozwany nie wskazał żadnej wady ani nie powołał na nią dowodu.

5. Pozwany nie zaprzeczył, że otrzymał obie faktury w dniu 20 kwietnia 2026 r., ani że termin zapłaty upłynął w dniu 20 maja 2026 r.

Wobec powyższego wnoszę jak na wstępie.

(podpis pełnomocnika powoda)
`;

// ------------------------------------------------------------------ pozycje

function fragment(tekst, cytat, gdzie) {
  const od = tekst.indexOf(cytat);
  if (od < 0) throw new Error(`${gdzie}: cytatu nie ma w tekście: ${cytat}`);
  if (tekst.indexOf(cytat, od + 1) >= 0) throw new Error(`${gdzie}: cytat występuje więcej niż raz: ${cytat}`);
  return { od, do: od + cytat.length, cytat };
}

// węzeł zapisany z polem c (cytat) -> węzeł z fragment
function wezly(tekst, pismo, lista) {
  return lista.map(({ c, ...w }) => {
    if (w.id.includes('__')) throw new Error(`${pismo}: lokalny identyfikator z „__”: ${w.id}`);
    return { ...w, fragment: fragment(tekst, c, `${pismo}/${w.id}`) };
  });
}

const OSOBY = [
  { id: 'powod', nazwa: 'Podwykonawca sp. z o.o.', rola: 'powod' },
  { id: 'pozwany', nazwa: 'Generalny Wykonawca S.A.', rola: 'pozwany' },
];

// ------------------------------------------------------------------ rozbiory

const R1 = {
  wersja: '0.1',
  pismo: { id: 'p1', typ: 'pozew', procedura: 'cywilna', schematy: ['roszczenie'], tytul: 'Pozew o zapłatę wynagrodzenia za roboty budowlane', data_wniesienia: '2026-07-15' },
  osoby: OSOBY,
  wezly: wezly(P1, 'p1', [
    {
      id: 'z1', rodzaj: 'zadanie', tresc: 'Zasądzenie od pozwanego 102 000 zł z odsetkami ustawowymi za opóźnienie w transakcjach handlowych od 21 maja 2026 r.',
      c: 'zasądzenie od pozwanego na rzecz powoda kwoty 102 000 zł wraz z odsetkami ustawowymi za opóźnienie w transakcjach handlowych od dnia 21 maja 2026 r. do dnia zapłaty',
      kwota: 102000, od_kogo: ['pozwany'],
      skladniki: [
        { opis: 'Reszta wynagrodzenia ryczałtowego (faktura nr 14/2026)', kwota: 90000 },
        { opis: 'Roboty dodatkowe (faktura nr 15/2026)', kwota: 12000 },
      ],
      data_wymagalnosci: '2026-05-20', odsetki_od: '2026-05-21',
    },
    {
      id: 'r1', rodzaj: 'regula', tresc: 'Wykonawca robót budowlanych może żądać od inwestora zapłaty umówionego wynagrodzenia za oddany obiekt.',
      c: 'Zgodnie z art. 647 k.c. przez umowę o roboty budowlane wykonawca zobowiązuje się do oddania przewidzianego w umowie obiektu, a inwestor zobowiązuje się do odebrania obiektu i zapłaty umówionego wynagrodzenia.',
      status: 'z_pisma', wzorzec: 'wynagrodzenie_roboty_budowlane', zrodlo: { akt: 'DU/1964/93', jednostka: 'art. 647' },
      zobowiazany: ['pozwany'], przeslanki: ['pr1', 'pr2', 'pr3', 'pr4'], skutek: 'z1',
    },
    { id: 'pr1', rodzaj: 'przeslanka', tresc: 'Strony łączy umowa o roboty budowlane.', c: 'Umowa stron jest umową o roboty budowlane', odpowiada: ['umowa'] },
    { id: 'pr2', rodzaj: 'przeslanka', tresc: 'Wykonawca wykonał roboty i oddał obiekt.', c: 'wykonawca zobowiązuje się do oddania przewidzianego w umowie obiektu', odpowiada: ['wykonanie'] },
    { id: 'pr3', rodzaj: 'przeslanka', tresc: 'Wysokość umówionego wynagrodzenia.', c: 'zapłaty umówionego wynagrodzenia', odpowiada: ['wysokosc'] },
    { id: 'pr4', rodzaj: 'przeslanka', tresc: 'Termin zapłaty upłynął.', c: 'termin zapłaty wynosił 30 dni od doręczenia faktury', odpowiada: ['wymagalnosc'] },

    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Strony zawarły 2 lutego 2026 r. umowę podwykonawczą nr 7/2026.', c: 'Strony zawarły w dniu 2 lutego 2026 r. umowę podwykonawczą nr 7/2026', spelnia: ['pr1'] },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Wynagrodzenie ryczałtowe wynosi 90 000 zł brutto.', c: 'Pozwany zobowiązał się zapłacić powodowi wynagrodzenie ryczałtowe w kwocie 90 000 zł brutto.', spelnia: ['pr3'] },
    { id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa podwykonawcza nr 7/2026', c: 'Dowód: umowa podwykonawcza nr 7/2026.', wspiera: ['t1', 't2'], wskazuje: ['d1'] },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Powód zakończył roboty 10 kwietnia 2026 r. i tego dnia zgłosił je do odbioru.', c: 'Powód zakończył roboty w dniu 10 kwietnia 2026 r. i tego samego dnia zgłosił je do odbioru.', spelnia: ['pr2'] },
    { id: 'o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Pismo powoda z 10 kwietnia 2026 r.', c: 'Dowód: pismo powoda z dnia 10 kwietnia 2026 r.', wspiera: ['t3'], wskazuje: ['d3'] },
    { id: 't4', rodzaj: 'twierdzenie', tresc: 'Pozwany odebrał roboty bez zastrzeżeń protokołem z 14 kwietnia 2026 r.', c: 'W dniu 14 kwietnia 2026 r. strony podpisały protokół odbioru końcowego, w którym pozwany odebrał roboty bez zastrzeżeń.', spelnia: ['pr2'], data_oddania: '2026-04-14' },
    { id: 'o4', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół odbioru końcowego z 14 kwietnia 2026 r.', c: 'Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r.', wspiera: ['t4'], wskazuje: ['d2'] },
    { id: 't5', rodzaj: 'twierdzenie', tresc: 'Kierownik budowy pozwanego polecił ustnie roboty dodatkowe (przełożenie kolizji wodociągowej); powód je wykonał, wartość 12 000 zł.', c: 'W toku robót kierownik budowy pozwanego polecił ustnie powodowi przełożenie kolizji wodociągowej, nieobjętej przedmiarem. Powód wykonał te roboty dodatkowe, a ich wartość wynosi 12 000 zł.', spelnia: ['pr3'] },
    { id: 'o5', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Zeznania świadka – kierownika robót powoda', c: 'Dowód: zeznania świadka – kierownika robót powoda.', wspiera: ['t5'] },
    { id: 't6', rodzaj: 'twierdzenie', tresc: 'Pozwany otrzymał faktury nr 14/2026 (90 000 zł) i nr 15/2026 (12 000 zł) 20 kwietnia 2026 r.', c: 'Powód wystawił fakturę końcową nr 14/2026 na kwotę 90 000 zł oraz fakturę nr 15/2026 na kwotę 12 000 zł za roboty dodatkowe. Pozwany otrzymał obie faktury w dniu 20 kwietnia 2026 r.', spelnia: ['pr4'] },
    { id: 'o6', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Pismo przewodnie powoda z 17 kwietnia 2026 r. z pieczęcią wpływu', c: 'Dowód: pismo przewodnie powoda z dnia 17 kwietnia 2026 r. z pieczęcią wpływu.', wspiera: ['t6'], wskazuje: ['d3'] },
    { id: 't7', rodzaj: 'twierdzenie', tresc: 'Termin zapłaty (30 dni od doręczenia faktury) upłynął 20 maja 2026 r.', c: 'Zgodnie z § 5 umowy termin zapłaty wynosił 30 dni od doręczenia faktury, a więc upłynął w dniu 20 maja 2026 r.', spelnia: ['pr4'], data_wymagalnosci: '2026-05-20' },
    { id: 'o7', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa podwykonawcza nr 7/2026 (§ 5)', c: 'Dowód: umowa podwykonawcza nr 7/2026 (§ 5).', wspiera: ['t7'], wskazuje: ['d1'] },
  ]),
};

const R2 = {
  wersja: '0.1',
  pismo: { id: 'p2', typ: 'odpowiedz_na_pozew', procedura: 'cywilna', schematy: ['obrona'], tytul: 'Odpowiedź na pozew' },
  osoby: OSOBY,
  wezly: wezly(P2, 'p2', [
    { id: 'z1', rodzaj: 'zadanie', tresc: 'Oddalenie powództwa w całości.', c: 'oddalenie powództwa w całości', przeciw: 'p1__z1' },
    { id: 'x1', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t1', tresc: 'Pozwany przyznaje zawarcie umowy podwykonawczej nr 7/2026.', c: 'Pozwany przyznaje, że strony zawarły umowę podwykonawczą nr 7/2026' },
    { id: 'x2', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t2', tresc: 'Pozwany przyznaje wysokość wynagrodzenia ryczałtowego (90 000 zł).', c: 'wynagrodzenie ryczałtowe wynosiło 90 000 zł brutto' },
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t4', tresc: 'Pozwany zaprzecza, że odebrał roboty bez zastrzeżeń.', c: 'Pozwany zaprzecza, aby odebrał roboty bez zastrzeżeń.' },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Protokół odbioru podpisano z zastrzeżeniem usunięcia usterek studzienek rewizyjnych.', c: 'Protokół odbioru końcowego podpisano z zastrzeżeniem, że powód usunie usterki studzienek rewizyjnych.', spelnia: ['a1'], wyklucza: ['fakt__sf8'] },
    { id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół odbioru końcowego z 14 kwietnia 2026 r.', c: 'Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r.', wspiera: ['t1'], wskazuje: ['d2'] },
    { id: 'a2', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p1__t5', tresc: 'Pozwany zaprzecza, że zlecił roboty dodatkowe.', c: 'Pozwany zaprzecza, aby zlecał powodowi jakiekolwiek roboty dodatkowe.' },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Umowa dopuszcza roboty dodatkowe wyłącznie na podstawie pisemnego zlecenia.', c: 'Zgodnie z § 3 ust. 2 umowy roboty dodatkowe mogły być wykonane wyłącznie na podstawie pisemnego zlecenia.', spelnia: ['a2'] },
    { id: 'o2', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa podwykonawcza nr 7/2026', c: 'Dowód: umowa podwykonawcza nr 7/2026.', wspiera: ['t2'], wskazuje: ['d1'] },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Pozwany nie wystawił powodowi pisemnego zlecenia robót dodatkowych.', c: 'Pozwany nie wystawił powodowi pisemnego zlecenia robót dodatkowych.', spelnia: ['a2'] },
    { id: 'x3', rodzaj: 'odeslanie', typ: 'przyznanie', cel: 'p1__t3', tresc: 'Pozwany przyjmuje twierdzenie powoda, że roboty zakończono 10 kwietnia 2026 r.', c: 'Jak przyznaje sam powód, zakończył on roboty dopiero w dniu 10 kwietnia 2026 r.' },
    { id: 'a3', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Zarzut potrącenia kary umownej 1 800 zł z wierzytelnością powoda.', c: 'pozwany potrącił karę umowną w kwocie 1 800 zł z wierzytelnością powoda o zapłatę wynagrodzenia' },
    {
      id: 'r1', rodzaj: 'regula', tresc: 'Kara umowna zastrzeżona na wypadek nienależytego wykonania zobowiązania niepieniężnego należy się wierzycielowi i może być potrącona z wierzytelnością dłużnika.',
      c: 'Zgodnie z art. 483 § 1 k.c. można zastrzec w umowie, że naprawienie szkody wynikłej z niewykonania lub nienależytego wykonania zobowiązania niepieniężnego nastąpi przez zapłatę określonej sumy (kara umowna), a w myśl art. 498 § 1 k.c. wierzytelności wzajemne można potrącić.',
      status: 'z_pisma', zrodlo: { akt: 'DU/1964/93', jednostka: 'art. 483 § 1' }, przeslanki: ['pr1', 'pr2', 'pr3'], skutek: 'a3',
    },
    { id: 'pr1', rodzaj: 'przeslanka', tresc: 'Umowa zastrzega karę umowną.', c: 'można zastrzec w umowie, że naprawienie szkody' },
    { id: 'pr2', rodzaj: 'przeslanka', tresc: 'Dłużnik nie wykonał albo nienależycie wykonał zobowiązanie niepieniężne.', c: 'z niewykonania lub nienależytego wykonania zobowiązania niepieniężnego' },
    { id: 'pr3', rodzaj: 'przeslanka', tresc: 'Wierzytelność o karę potrącono z wierzytelnością dłużnika.', c: 'wierzytelności wzajemne można potrącić' },
    { id: 't4', rodzaj: 'twierdzenie', tresc: 'Umowa przewiduje karę 0,2% wynagrodzenia ryczałtowego za każdy dzień zwłoki (180 zł dziennie).', c: 'Zgodnie z § 6 umowy za każdy dzień zwłoki należy się kara umowna w wysokości 0,2% wynagrodzenia ryczałtowego, czyli 180 zł dziennie, łącznie 1 800 zł.', spelnia: ['pr1'] },
    { id: 't5', rodzaj: 'twierdzenie', tresc: 'Termin umowny upłynął 31 marca 2026 r.; powód był w zwłoce 10 dni.', c: 'Umowny termin zakończenia robót upłynął 31 marca 2026 r., wobec czego powód pozostawał w zwłoce przez 10 dni.', spelnia: ['pr2'] },
    { id: 'o4', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Umowa podwykonawcza nr 7/2026 (§ 2 i § 6)', c: 'Dowód: umowa podwykonawcza nr 7/2026 (§ 2 i § 6).', wspiera: ['t4', 't5'], wskazuje: ['d1'] },
    { id: 't6', rodzaj: 'twierdzenie', tresc: 'Pozwany potrącił karę 1 800 zł pismem z 15 czerwca 2026 r.', c: 'Pismem z dnia 15 czerwca 2026 r. pozwany potrącił karę umowną w kwocie 1 800 zł z wierzytelnością powoda o zapłatę wynagrodzenia.', spelnia: ['pr3'] },
    { id: 'o6', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Oświadczenie o potrąceniu z 15 czerwca 2026 r. z potwierdzeniem nadania', c: 'Dowód: oświadczenie o potrąceniu z dnia 15 czerwca 2026 r. wraz z potwierdzeniem nadania.', wspiera: ['t6'], wskazuje: ['oswiadczenie-o-potraceniu'] },
    { id: 'a4', rodzaj: 'atak', typ: 'zarzut', cel: 'p1__z1', tresc: 'Roboty są wadliwe, co uzasadnia obniżenie wynagrodzenia.', c: 'Niezależnie od powyższego roboty powoda są wadliwe, co uzasadnia obniżenie wynagrodzenia.' },
  ]),
};

const R3 = {
  wersja: '0.1',
  pismo: { id: 'p3', typ: 'replika', procedura: 'cywilna', schematy: ['obrona'], tytul: 'Replika na odpowiedź na pozew' },
  osoby: OSOBY,
  wezly: wezly(P3, 'p3', [
    { id: 'z1', rodzaj: 'zadanie', tresc: 'Nieuwzględnienie wniosku pozwanego o oddalenie powództwa; podtrzymanie powództwa w całości.', c: 'podtrzymuję powództwo w całości i wnoszę o nieuwzględnienie wniosku pozwanego o oddalenie powództwa', przeciw: 'p2__z1' },
    { id: 'a1', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p2__t1', tresc: 'Powód zaprzecza, że protokół odbioru zawiera zastrzeżenia.', c: 'Powód zaprzecza, aby protokół odbioru końcowego zawierał jakiekolwiek zastrzeżenia.' },
    { id: 't1', rodzaj: 'twierdzenie', tresc: 'Protokół z 14 kwietnia 2026 r. stwierdza odbiór bez zastrzeżeń; w rubryce uwag wpisano „brak”.', c: 'Protokół odbioru końcowego z dnia 14 kwietnia 2026 r. stwierdza, że roboty odebrano bez zastrzeżeń, a w rubryce uwag wpisano „brak”.', spelnia: ['a1'], powtarza: 'p1__t4' },
    { id: 'o1', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Protokół odbioru końcowego z 14 kwietnia 2026 r. (w aktach)', c: 'Dowód: protokół odbioru końcowego z dnia 14 kwietnia 2026 r., w aktach.', wspiera: ['t1'], wskazuje: ['d2'] },
    { id: 't2', rodzaj: 'twierdzenie', tresc: 'Powód zakończył roboty 7 kwietnia 2026 r.', c: 'zakończył roboty w dniu 7 kwietnia 2026 r.', spelnia: ['p1__pr2'], wyklucza: ['p1__t3'] },
    { id: 'a2', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p2__t3', tresc: 'Powód zaprzecza, że roboty dodatkowe nie zostały zlecone na piśmie.', c: 'Powód zaprzecza twierdzeniu pozwanego, że roboty dodatkowe nie zostały zlecone na piśmie.' },
    { id: 't3', rodzaj: 'twierdzenie', tresc: 'Roboty dodatkowe zlecił pozwany e-mailem kierownika budowy z 3 marca 2026 r.', c: 'Roboty dodatkowe przy przełożeniu kolizji wodociągowej zlecił pozwany wiadomością e-mail kierownika budowy z dnia 3 marca 2026 r.', spelnia: ['a2', 'p1__pr3'], zmienia: 'p1__t5' },
    { id: 'o3', rodzaj: 'oparcie', typ: 'dowod', tresc: 'Wiadomość e-mail kierownika budowy z 3 marca 2026 r.', c: 'Dowód: wiadomość e-mail kierownika budowy z dnia 3 marca 2026 r.', wspiera: ['t3'], wskazuje: ['email-z-3-marca'] },
    { id: 'a3', rodzaj: 'atak', typ: 'zaprzeczenie', cel: 'p2__a4', tresc: 'Powód zaprzecza, że roboty mają wady.', c: 'Powód zaprzecza, aby wykonane roboty miały jakiekolwiek wady.' },
    { id: 'x1', rodzaj: 'odeslanie', typ: 'powolanie', cel: 'p1__t6', tresc: 'Pozwany nie zaprzeczył otrzymaniu faktur 20 kwietnia 2026 r.', c: 'Pozwany nie zaprzeczył, że otrzymał obie faktury w dniu 20 kwietnia 2026 r.' },
    { id: 'x2', rodzaj: 'odeslanie', typ: 'powolanie', cel: 'p1__t7', tresc: 'Pozwany nie zaprzeczył, że termin zapłaty upłynął 20 maja 2026 r.', c: 'ani że termin zapłaty upłynął w dniu 20 maja 2026 r.' },
  ]),
};

const zatwierdzone = (r) => Object.fromEntries(r.wezly.map((w) => [w.id, true]));

// ------------------------------------------------------------------ fakty

const DOK = { d1: D1, d2: D2, d3: D3 };
const fakt = (id, tresc, data, status, dokumenty, dokument, cytat, { zrodlo = 'model', zatwierdzony = true } = {}) => ({
  id, tresc, data, status, dokumenty, fragment: { dokument, ...fragment(DOK[dokument], cytat, `${id}/${dokument}`) }, zrodlo, zatwierdzony,
});

const FAKTY = [
  fakt('sf1', 'Strony zawarły 2 lutego 2026 r. umowę podwykonawczą nr 7/2026.', '2026-02-02', 'bezsporny', ['d1'], 'd1',
    'zawarta w dniu 2 lutego 2026 r. pomiędzy Generalny Wykonawca S.A. (dalej: Wykonawca) a Podwykonawca sp. z o.o. (dalej: Podwykonawca)'),
  fakt('sf2', 'Termin wykonania robót: do 31 marca 2026 r.', '2026-03-31', 'z_dokumentu', ['d1'], 'd1', 'Podwykonawca wykona roboty w terminie do dnia 31 marca 2026 r.'),
  fakt('sf3', 'Wynagrodzenie ryczałtowe wynosi 90 000 zł brutto.', null, 'bezsporny', ['d1'], 'd1', 'strony ustalają wynagrodzenie ryczałtowe w kwocie 90 000 zł brutto'),
  fakt('sf4', 'Roboty dodatkowe Podwykonawca wykonuje wyłącznie na podstawie pisemnego zlecenia Wykonawcy.', null, 'z_dokumentu', ['d1'], 'd1',
    'Roboty dodatkowe, nieobjęte przedmiarem, Podwykonawca wykona wyłącznie na podstawie pisemnego zlecenia Wykonawcy'),
  fakt('sf5', 'Wynagrodzenie jest płatne w 30 dni od doręczenia faktury końcowej wystawionej po odbiorze końcowym.', null, 'z_dokumentu', ['d1'], 'd1',
    'Wynagrodzenie zostanie zapłacone na podstawie faktury końcowej wystawionej po podpisaniu protokołu odbioru końcowego, w terminie 30 dni od dnia jej doręczenia Wykonawcy.'),
  fakt('sf6', 'Umowa przewiduje karę umowną 0,2% wynagrodzenia ryczałtowego za każdy dzień zwłoki w zakończeniu robót.', null, 'z_dokumentu', ['d1'], 'd1',
    'karę umowną za zwłokę w zakończeniu robót w wysokości 0,2% wynagrodzenia ryczałtowego za każdy dzień zwłoki'),
  fakt('sf7', 'Podwykonawca zgłosił zakończenie robót 10 kwietnia 2026 r.', '2026-04-10', 'z_dokumentu', ['d3', 'd2'], 'd3',
    'Zgłaszamy zakończenie robót objętych umową nr 7/2026 i wnosimy o wyznaczenie terminu odbioru końcowego.'),
  fakt('sf8', 'Roboty odebrano 14 kwietnia 2026 r. bez zastrzeżeń.', '2026-04-14', 'z_dokumentu', ['d2'], 'd2', 'Roboty odebrano bez zastrzeżeń.'),
  fakt('sf9', 'Faktury nr 14/2026 (90 000 zł) i nr 15/2026 (12 000 zł) wpłynęły do Wykonawcy 20 kwietnia 2026 r.', '2026-04-20', 'z_dokumentu', ['d3'], 'd3',
    'Na piśmie pieczęć Wykonawcy: „Wpłynęło 20.04.2026”.'),
  fakt('sf10', 'Podwykonawca wezwał 1 czerwca 2026 r. do zapłaty 102 000 zł w 7 dni.', '2026-06-01', 'z_dokumentu', ['d3'], 'd3',
    'Wzywamy do zapłaty kwoty 102 000 zł w terminie 7 dni od otrzymania wezwania.', { zatwierdzony: false }),
  fakt('sf11', 'Wykonawca odpisał 8 czerwca 2026 r., że zapłaci fakturę nr 14/2026 po otrzymaniu środków od Inwestora, a faktury nr 15/2026 nie akceptuje, bo nie zlecał robót dodatkowych.', '2026-06-08', 'z_dokumentu', ['d3'], 'd3',
    'Faktura nr 14/2026 zostanie zapłacona po otrzymaniu środków od Inwestora. Faktury nr 15/2026 nie akceptujemy, ponieważ nie zlecaliśmy robót dodatkowych.'),
];

// ------------------------------------------------------------------ sprawa

const sprawa = {
  wersja: 3,
  id: 'sprawa-wzorcowa',
  nazwa: 'Sprawa wzorcowa: podwykonawca przeciw generalnemu wykonawcy o zapłatę wynagrodzenia (zmyślona)',
  utworzono: '2026-12-04T00:00:00.000Z',
  zmieniono: '2026-12-04T00:00:00.000Z',
  strony: {
    moja: { nazwa: 'Podwykonawca sp. z o.o.', rola: 'powod' },
    przeciwnik: { nazwa: 'Generalny Wykonawca S.A.', rola: 'pozwany' },
  },
  stanFaktyczny: {
    tekst: '',
    dokumenty: [
      { id: 'd1', rola: 'zalacznik', tytul: 'Umowa podwykonawcza nr 7/2026 z 2 lutego 2026 r. (wyciąg)', tekst: D1, data: '2026-02-02', zlozyl: 'moja' },
      { id: 'd2', rola: 'zalacznik', tytul: 'Protokół odbioru końcowego z 14 kwietnia 2026 r.', tekst: D2, data: '2026-04-14', zlozyl: 'moja' },
      { id: 'd3', rola: 'zalacznik', tytul: 'Korespondencja stron (kwiecień–czerwiec 2026 r.)', tekst: D3, data: '2026-06-08', zlozyl: 'moja' },
    ],
    fakty: FAKTY,
  },
  pisma: [
    { id: 'p1', strona: 'moja', typ: 'pozew', data: '2026-07-15', tekst: P1, rozbior: R1, zatwierdzenia: zatwierdzone(R1) },
    { id: 'p2', strona: 'przeciwnik', typ: 'odpowiedz_na_pozew', data: '2026-09-10', tekst: P2, rozbior: R2, zatwierdzenia: zatwierdzone(R2) },
    { id: 'p3', strona: 'moja', typ: 'replika', data: '2026-10-20', tekst: P3, rozbior: R3, zatwierdzenia: zatwierdzone(R3) },
  ],
  biezace: 'p3',
  anonimizacja: { nazwy: [], odznaczone: [], wlasne: [], bezAnonimizacji: false, lokalnieTez: false },
};

await writeFile(WYJSCIE, `${JSON.stringify(sprawa, null, 2)}\n`);
console.log(`Zapisano ${WYJSCIE.pathname}: ${FAKTY.length} faktów, węzły: ${[R1, R2, R3].map((r) => r.wezly.length).join(', ')}.`);
