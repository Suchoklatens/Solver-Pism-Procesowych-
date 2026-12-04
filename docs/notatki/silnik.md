# Silnik: poziom 1 (uzupełnienia), poziom 2, poziom 3

Notatka strumienia `agent/silnik` (2026-12-04). Pliki tego strumienia: `silnik/`, `schemat/pismo.schema.json`, `biblioteka/`, `przyklady/*.json`, `test/poziom*.test.js`, `test/schemat.test.js`, `test/biblioteka.test.js`.

## Nowe pola rozbioru (wszystkie opcjonalne)

| Gdzie | Pole | Znaczenie |
| --- | --- | --- |
| `pismo` | `data_wniesienia` | Dzień wniesienia pisma (RRRR-MM-DD); od niego poziom 3 liczy przedawnienie |
| korzeń | `osoby` | `[{ id, nazwa, rola? }]`; jeśli jest, `od_kogo` i `zobowiazany` muszą wskazywać osoby z listy |
| `zadanie` | `od_kogo` | Osoby, od których żądanie jest dochodzone |
| `zadanie` | `odsetki_od` | Dzień, od którego pismo żąda odsetek (od całości i od składników bez własnej daty) |
| `zadanie` | `data_wymagalnosci` | Dzień wymagalności wskazany w piśmie; ma pierwszeństwo przed datami z twierdzeń |
| `zadanie` | `wniosek` | `zmiana`, `uchylenie_i_przekazanie`, `uchylenie_i_odrzucenie_lub_umorzenie` |
| `zadanie.skladniki[]` | `odsetki_od`, `data_wymagalnosci` | To samo dla składnika |
| `regula` | `zobowiazany` | Osoby, które reguła czyni zobowiązanymi |
| `regula` | `wzorzec` | Id podstawy z `biblioteka/indeks.json` |
| `przeslanka` | `odpowiada` | Id przesłanek wzorca (tablica) |
| `twierdzenie` | `zobowiazany` | Osoby, które twierdzenie wskazuje jako zobowiązane |
| `twierdzenie` | `data_wymagalnosci` | Dzień wymagalności wynikający z twierdzenia |
| `twierdzenie` | `data_oddania` | Dzień oddania dzieła albo obiektu (początek terminu z art. 646 KC) |
| `twierdzenie` | `uprzedza` | Id zarzutów z biblioteki, które twierdzenie uprzedza |
| `atak` | `uzasadnia` | Rodzaje wniosku, które zarzut uzasadnia (wartości jak `wniosek`) |
| `atak` | `podstawa_uchylenia` | `niewaznosc_postepowania`, `nierozpoznanie_istoty_sprawy`, `postepowanie_dowodowe_w_calosci` (art. 386 § 2 i 4 KPC), `odrzucenie_pozwu`, `umorzenie_postepowania` (art. 386 § 3 KPC) |

Daty muszą być istniejącymi dniami; inaczej walidacja zwraca błąd `zla_data`.

## Nowe kody usterek

| Kod | Poziom | Waga | Znaczenie |
| --- | --- | --- | --- |
| `wniosek_bez_zarzutu` | 1 | usterka | Wniosek rodzaju X, a żaden zarzut służący żądaniu nie ma X w `uzasadnia` (tylko gdy pismo ma jakiś zarzut) |
| `uchylenie_bez_przeslanki` | 1 | ostrzeżenie | Zarzut uzasadnia uchylenie, ale nie wskazuje sytuacji z art. 386 § 2–4 KPC właściwej dla tego wniosku |
| `osoba_niezgodna` | 1 | usterka | Reguła albo twierdzenie pod żądaniem wskazuje zobowiązanych i żaden nie jest w `od_kogo` |
| `osoba_bez_podstawy` | 1 | usterka | Osoba z `od_kogo`, której nie wskazuje żadna reguła ani twierdzenie pod żądaniem |
| `odsetki_przed_wymagalnoscia` | 1 | usterka | `odsetki_od` wcześniejsze niż data wymagalności (liczy JS) |
| `odsetki_od_dnia_wymagalnosci` | 1 | uwaga | Odsetki od samego dnia wymagalności |
| `przeslanka_pominieta` | 2 | usterka (uwaga dla reguły przeciwnika) | Reguła z wzorcem nie ma przesłanki odpowiadającej obowiązkowej przesłance wzorca; opis cytuje przepis |
| `przeslanka_spoza_wzorca` | 2 | uwaga | Przesłanka reguły nie odpowiada żadnej przesłance wzorca |
| `wzorzec_nieznany` | 2 | ostrzeżenie | `wzorzec` wskazuje podstawę spoza biblioteki |
| `niepewny_wzorzec` | 2 | uwaga | Żądanie sprawdzone wzorcem niezatwierdzonym przez prawnika (stan `niezweryfikowane`) |
| `zarzut_nieznany` | 3 | ostrzeżenie | `uprzedza` wskazuje zarzut, którego nie zna podstawa reguły żądania |
| `brak_dowodu` | 3 | usterka | Dowód obciąża autora, a twierdzenie ma tylko oparcie `brak_zaprzeczenia` |
| `dowod_przez_domniemanie` | 3 | ostrzeżenie | Dowód obciąża autora, a twierdzenie ma tylko `domniemanie` |
| `dowod_po_stronie_przeciwnika` | 3 | uwaga | Dowód obciąża przeciwnika; zastępuje `fakt_bez_oparcia` |
| `przedawnienie_uplynelo` | 3 | usterka | Termin upłynął w każdym wariancie, pismo nie uprzedza zarzutu |
| `przedawnienie_zalezy_od_oceny` | 3 | ostrzeżenie | Warianty terminu dają różny wynik |

Każda usterka ma teraz `poziom` (1, 2, 3) i `poprawka` (co uzupełnić, z odwołaniem do węzłów); usterki oparte na przepisie mają `zrodlo` (tablica źródeł w kształcie z `biblioteka/README.md`), a oparte na niezatwierdzonym wzorcu `oparte_na_niezweryfikowanej: true`.

## Interfejs

- `sprawdz(rozbior, { reguly, biblioteka, uruchom })`: `reguly` napis (sam poziom 1, jak dawniej) albo `{ 'poziom1.lp', 'poziom2.lp', 'poziom3.lp' }`. Wynik: dotychczasowe pola oraz `scenariusze`, `poziomy` (np. `[1, 2, 3]`).
- `scenariusze[]`: `{ zadanie, zarzut, nazwa, opis, uprzedzony, zrodlo, skutek, podstawa, ciezar_dowodu, przeslanki, uprzedzajace, uprzedzajace_sporne, oparte_na_niezweryfikowanej, przedawnienie? }`, `skutek`: `upada`, `upada_w_czesci`, `zalezy_od_oceny`, `nie_upada`.
- `atomyZModelu(odpowiedz)`: jeden model jak dawniej; przy wielu modelach tablica wszystkich atomów z polem `modele`. Dzięki temu obecne `uruchom` z `web/app.js` działa także dla poziomu 3.
- `silnik/przegladarka.js`: `wczytajZasoby({ fetch, baza })` zwraca `{ reguly, biblioteka }`. `silnik/node.js`: to samo z dysku, `sprawdzPismo(rozbior, { biblioteka: null })` wyłącza poziomy 2 i 3.

## Propozycje zmian w plikach innych strumieni

- `web/app.js`: zamiast `fetch('silnik/poziom1.lp')` użyć `wczytajZasoby()` z `silnik/przegladarka.js` i przekazać `biblioteka`; pokazać `poprawka` pod opisem usterki, `poziom` jako znaczek, listę `scenariusze` (np. czwarty widok), `oparte_na_niezweryfikowanej` jako dopisek.
- `README.md`: tabela kodów usterek (dopisać kody z tabeli wyżej), sekcja „Czego jeszcze nie ma” (poziom 2 i 3 są dla dwóch podstaw; kontrola wniosku i osoby/odsetek jest), liczba testów (100), przykład wyniku CLI (format się zmienił: poziom, poprawka, scenariusze), układ repozytorium (`biblioteka/`).
- `docs/projekt.md`: tabela trzech poziomów i jedenastu kontroli (zgodność żądania z uzasadnieniem: kwoty, osoba, odsetki; skuteczność zaskarżenia: wniosek a zarzuty; wierność przepisu i zakres normy: poziom 2 dla dwóch podstaw; ciężar dowodu; odporność).
- `prawo/stan-tekstu.js` albo jego dane: `node prawo/cli.js stan DU/1964/296 2026-12-04` wymienia 4 nowelizacje KPC po tekście jednolitym Dz.U. 2026 poz. 468 (830, 1003, 1046, 1296), a pominął Dz.U. 2026 poz. 473 (ustawa z 11 marca 2026 r. o zmianie ustawy o Państwowej Inspekcji Pracy, art. 2 zmienia KPC: art. 63^1, 63^2, 398^2, 460, 461, 465, 476 i in.; w mocy od 2026-07-08). Kolejne ustawy zmieniające powołują KPC jako „Dz. U. z 2026 r. poz. 468, 473”.

## Do zatwierdzenia przez prawnika

Decyzje interpretacyjne, które silnik i biblioteka przyjmują:

1. Przesłanki roszczenia o wynagrodzenie z umowy o roboty budowlane (umowa, wykonanie i oddanie obiektu, wysokość, wymagalność; brak zapłaty jako przesłanka nieobowiązkowa z ciężarem dowodu po stronie zobowiązanego).
2. Brak zapłaty dowodzi zobowiązany, przerwanie biegu przedawnienia dowodzi dochodzący (art. 6 KC).
3. Kwalifikacja umowy (roboty budowlane albo dzieło) wyznacza termin przedawnienia: art. 118 KC (3 albo 6 lat, koniec roku) albo art. 646 KC (2 lata od oddania). Silnik pokazuje oba i nie wybiera. Art. 656 § 1 KC nie wymienia wynagrodzenia ani przedawnienia wśród spraw, w których odsyła do przepisów o dziele.
4. Czy art. 118 zd. 2 KC (koniec roku) dotyczy terminu z art. 646 KC: oznaczone jako sporne, liczone oba końce.
5. Wymagalność wynagrodzenia bez terminu w umowie (art. 455 a art. 642 § 1 KC; odbiór a oddanie) – ocena, nie przesłanka zakodowana.
6. Art. 115 KC a koniec terminu przedawnienia – ocena; silnik tylko zaznacza sobotę/niedzielę, świąt nie zna.
7. Data wymagalności w rozbiorze to dzień, od którego biegnie przedawnienie (art. 120 § 1 KC) i przed którym nie należą się odsetki. Odsetki od samego dnia wymagalności: uwaga, bo zależy, czy dłużnik był już tego dnia w opóźnieniu.
8. Roszczenia wymagalne przed 2018-07-09: silnik nie liczy przedawnienia (art. 5 ustawy Dz.U. 2018 poz. 1104). Roszczenie wymagalne później mogło jednak powstać wcześniej; tego silnik nie sprawdza.
9. Oparcie wystarczające do dowodu: `dowod`, `przyznanie` (art. 229 KPC), `fakt_powszechnie_znany` (art. 228 § 1 KPC). `domniemanie` – ostrzeżenie (prawne wiąże sąd, art. 234 KPC; faktyczne zależy od sądu, art. 231 KPC). `brak_zaprzeczenia` – usterka, bo sąd „może” uznać fakt za przyznany (art. 230 KPC).
10. Wniosek a zarzuty: kontrola strukturalna. Silnik nie ocenia, czy zarzut rzeczywiście wykazuje nieważność postępowania albo nierozpoznanie istoty sprawy; sprawdza tylko, czy pismo wskazało jedną z sytuacji z art. 386 § 2–4 KPC. Uznanie, że art. 386 § 4 („może uchylić … tylko w razie”) wymaga takiego wskazania, jest interpretacją. Brak wskazania to ostrzeżenie, nie usterka.
11. Osoba zobowiązana: porównanie identyfikatorów osób; o solidarnej odpowiedzialności (np. art. 647^1 KC) decyduje to, czy rozbiór ma regułę dla każdej osoby.
12. Zarzuty w bibliotece i ich skutek: przedawnienie (oddalenie), potrącenie i kara umowna (częściowe oddalenie, może objąć całość), obniżenie wynagrodzenia z powodu wad przez art. 656 § 1, 638 § 1, 560 KC (częściowe), powstrzymanie się z art. 488 § 2 KC (skutek zależy od oceny).
13. Twierdzenie uprzedzające, któremu przeciwnik zaprzecza, uprzedza zarzut tylko spornie (scenariusz zależy od oceny).

## Czego nie zrobiono

- Zarzutu zapłaty (spełnienia świadczenia): nie znalazłem przepisu, na którym dałoby się go oprzeć bez interpretacji, poza art. 6 KC; zapłata jest w bibliotece tylko jako przesłanka nieobowiązkowa z ciężarem po stronie zobowiązanego.
- Terminów rękojmi (art. 568 KC i in.) i odpowiedzialności inwestora wobec podwykonawcy (art. 647^1 KC) jako osobnej podstawy – nie czytano/nie zakodowano.
- Zawieszenia biegu przedawnienia, świąt dla art. 115 KC, przepisów przejściowych z 2018 r.
- Wymogu formalnego daty wymagalności w pozwie (art. 187 § 1 pkt 1^1 KPC; przepis przeczytany, kontroli brak).
