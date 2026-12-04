# Sprawa odtworzona z opublikowanego wyroku

**Pisma w tej sprawie nie są oryginalnymi pismami stron.** To dosłowne fragmenty uzasadnienia wyroku, w których sąd streszcza stanowiska stron, z nagłówkiem „ODTWORZONE z uzasadnienia wyroku…”. Tak samo oznaczone są tytuły rozbiorów i nazwa sprawy.

## Źródło

| | |
| --- | --- |
| Sąd | Sąd Rejonowy w Bydgoszczy, VIII Wydział Gospodarczy |
| Sygnatura | VIII GC 1396/21 |
| Data wyroku | 31 stycznia 2022 r. (uzasadnienie z 17 marca 2022 r., publikacja 5 kwietnia 2022 r.) |
| Rozstrzygnięcie | Oddalenie powództwa podwykonawcy o 21 762,57 zł wynagrodzenia za roboty dodatkowe |
| SAOS | https://www.saos.org.pl/judgments/461561 (API: https://www.saos.org.pl/api/judgments/461561) |
| Portal Orzeczeń Sądów Powszechnych | https://orzeczenia.ms.gov.pl/details/$N/151005050004027_VIII_GC_001396_2021_Uz_2022-03-17_001 |
| Pobrano | 4 grudnia 2026 r. |

Wyrok jest zanonimizowany w źródle (inicjały, „(...)”). Niczego nie odtwarzano ani nie uzupełniano. W zapisanym tekście (`test/fixtures/pojedynek-wzorcowa/wyrok-viii-gc-1396-21.txt`, dokument `d1` w sprawie) pominięto skład sądu i podpis; resztę tekstu przepisano bez zmian, łącząc tylko wiersze przerwane w środku zdania.

## Dlaczego ten wyrok

Przejrzałem w SAOS kilkanaście wyroków sądów powszechnych w sprawach o wynagrodzenie za roboty budowlane z lat 2019–2026 (m.in. VI GC 301/20 SO w Rzeszowie, VII GC 57/25 SO w Kielcach, VIII GC 174/20 SO w Szczecinie, VIII GC 312/19 SO w Bydgoszczy, I C 139/24 SO w Warszawie). Ten wybrałem, bo:

- spór podwykonawcy z wykonawcą o wynagrodzenie za roboty dodatkowe, czyli ten sam typ co sprawa wzorcowa;
- uzasadnienie streszcza osobno pozew i odpowiedź na pozew, a replikę wspomina w dwóch miejscach z treścią (dowód nadania; argumenty o wymagalności);
- odpowiedź na pozew ma zaprzeczenia i cztery różne zarzuty (wygaśnięcie, przedawnienie, zrzeczenie się, wymagalność), w tym jeden bez żadnej podstawy w streszczeniu;
- ustalenia faktyczne mają wskazane dowody z numerami kart, a sąd mówi wprost, co było bezsporne;
- sąd w kilku miejscach ocenia inaczej, niż wynikałoby z samej logiki pism, w tym rozstrzyga kwestię, której żadna strona nie podniosła (nieważność warunku zapłaty).

Słabsze strony: replika jest znana tylko z dwóch wzmianek, nie ma dat pism, a dowody przypisane do pozwu to wniosek z numeracji kart (k. 17–32 przed odpowiedzią na pozew z k. 62), co pismo p1 mówi wprost.

## Status prawnoautorski

Art. 4 ustawy z dnia 4 lutego 1994 r. o prawie autorskim i prawach pokrewnych, sprawdzony 4 grudnia 2026 r. w API Sejmu (`node prawo/cli.js artykul DU/1994/83 4`; tekst jednolity Dz.U. 2025 poz. 24, s. 3), brzmi: „Nie stanowią przedmiotu prawa autorskiego: 1) akty normatywne lub ich urzędowe projekty; 2) urzędowe dokumenty, materiały, znaki i symbole; 3) opublikowane opisy patentowe lub ochronne; 4) proste informacje prasowe.” Po tym tekście jednolitym weszły dwie nowelizacje: DU/2026/1296 zmienia w tej ustawie tylko art. 22^1 ust. 3 (sprawdzone w tekście nowelizacji), DU/2026/1477 nie wymienia art. 4 (jej treści nie czytano).

Przepis nie wymienia wyroków z nazwy. To, że uzasadnienie wyroku jest „urzędowym dokumentem” w rozumieniu pkt 2, jest oceną; prawnik powinien ją potwierdzić, zanim plik trafi do publicznego repozytorium.

## Zawartość

| Plik | Zawartość |
| --- | --- |
| `sprawa.json` | Sprawa w wersji 3: d1 (wyrok z uzasadnieniem), 12 faktów z ustaleń faktycznych (11 zatwierdzonych; `sf1` niezatwierdzony celowo), p1 pozew, p2 odpowiedź na pozew, p3 replika, każde jako fragmenty uzasadnienia, z ręcznym rozbiorem |
| `oczekiwania.json` | Oczekiwany raport po każdej rundzie z obu perspektyw i lista `ocena_sadu`: gdzie sąd ocenił inaczej niż logika pism |
| `../generatory/zbuduj-z-orzeczenia.js`, `../generatory/oczekiwania-z-orzeczenia.js` | Generatory `sprawa.json` (z tekstu wyroku) i `oczekiwania.json` (lista twierdzeń kodem, stany i uzasadnienia ręcznie) |

Strony: moja = powód (podwykonawca), przeciwnik = pozwany (wykonawca).

## Co wynika z logiki pism, a co ocenił sąd

| Element | Logika pism | Sąd |
| --- | --- | --- |
| Zarzut przedawnienia (p2__a4) | odparty przez kontrzarzut repliki, bez odpowiedzi pozwanego | zasadny; rozważania repliki „nie mogły mieć … żadnego znaczenia” |
| Wywołanie błędu przez pozwanego (p1__t9) | przemilczane | niewykazane: twierdzenie lakoniczne, bez dowodu |
| Błąd powoda (p1__t7, przesłanka p1__pr6) | zaprzeczone, bez dowodu powoda; przesłanka zależy od oceny | błąd dotyczył skutków, nie treści czynności; uchylenie się bezskuteczne |
| Warunek zapłaty (p1__t5) | obie strony traktują go jako wiążący | z urzędu nieważny (art. 58 § 3 KC); żadne pismo tego nie podniosło |
| Nieotrzymanie oświadczenia (p2__a2, p2__t2) | zaprzeczone dowodem nadania; sprzeczne z faktem sf12 | tak samo: doręczenie 21 kwietnia 2021 r. |
| Zrzeczenie się roszczenia (p2__a5) | zarzut bez odpowiedzi w replice | tak samo: powód go nie dostrzegł |

Fakt `sf12` (doręczenie 21 kwietnia 2021 r.) pochodzi z rozważań sądu po replice. W prawdziwej sprawie przy odpowiedzi na pozew mógł nie być jeszcze znany; wzorzec traktuje stan faktyczny jako wersję użytkownika z całych akt.

Wiele twierdzeń w odtworzonych pismach nie ma oparcia, bo streszczenie sądu nie podaje dowodów. Usterki `fakt_bez_oparcia` przy takich twierdzeniach są w oczekiwaniach oznaczone jako artefakt odtworzenia; wyjątkiem są p1__t7 i p1__t9, przy których sąd wprost stwierdził brak dowodów.
