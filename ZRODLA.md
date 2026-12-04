# Źródła: co pochodzi z innych repozytoriów

Stan na 4 grudnia 2026. Każde repozytorium zostało pobrane i jego plik licencji przeczytany. Commit to wersja, z której korzystano.

## Używane przez kod

| Repozytorium | Wersja | Licencja | Co z nim zrobiono |
| --- | --- | --- | --- |
| [domoritz/clingo-wasm](https://github.com/domoritz/clingo-wasm) | npm 0.6.0 | Apache-2.0 | Solver. Zależność npm (testy, wiersz poleceń) i kopia w `vendor/clingo-wasm/` (przeglądarka). Bez zmian. |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | npm pdfjs-dist 6.5.438 | Apache-2.0 | Odczyt tekstów jednolitych publikowanych tylko w PDF. Zależność npm i kopia w `vendor/pdfjs/`. Bez zmian. |
| [IBM Plex Sans, IBM Plex Mono](https://github.com/IBM/plex), [Newsreader](https://github.com/productiontype/Newsreader) | npm @fontsource/ibm-plex-sans, @fontsource/ibm-plex-mono, @fontsource/newsreader 5.3.0 | OFL-1.1 | Fonty aplikacji (tylko zestawy łacińskie), kopia w `vendor/fonty/` z licencjami, żeby strona działała bez sieci. Bez zmian. |
| [appliedai-pl/polish-law-checker](https://github.com/appliedai-pl/polish-law-checker) | b420e6e | MIT | Przeniesione z Pythona na JavaScript, patrz niżej. Oryginał w `third_party/polish-law-checker/`. |
| [pawelkwaczynski/stillaw](https://github.com/pawelkwaczynski/stillaw) | 1633823 | MIT | Przeniesione z Pythona na JavaScript, patrz niżej. Oryginał i dane testowe w `third_party/stillaw/`. |
| [apiotrowski-afk/legal-cite-pl](https://github.com/apiotrowski-afk/legal-cite-pl) | b6113a5 | Apache-2.0 | Metoda brzmienia na dzień przeniesiona z Pythona na JavaScript, patrz niżej. Oryginał w `third_party/legal-cite-pl/`. |
| [alphagov/govuk-frontend](https://github.com/alphagov/govuk-frontend) | a280430 | MIT | Wzorzec grupy przycisków i zasady ich rozmieszczenia (jeden główny przycisk, wyrównany do lewej, na telefonie jeden pod drugim, „Usuń” odsunięte od głównego) przeniesione do `web/styl.css` (`.grupa-przyciskow`). Bez SCSS i bez wyglądu GOV.UK. Oryginał w `third_party/govuk-frontend/`. Copyright (C) 2017 Crown Copyright (Government Digital Service). |
| [Suchoklatens/S-ucham](https://github.com/Suchoklatens/S-ucham) | 66b9f87 | MIT | Klient czatu zgodnego z OpenAI z `app.js` (funkcje `api`, `waitFromMsg`, `baseOk`, `tuneBody`, `chatInner`) przeniesiony do `rozbior/klient-modelu.js`, bez stanu globalnego i z polskimi komunikatami. Copyright (c) 2026 Damian Bronowicki. |

pdf.js nie było w briefie. Doszło, bo bieżące teksty jednolite KC (Dz. U. z 2026 r. poz. 795) i KPC (poz. 468) są w API Sejmu tylko w PDF.

### Port polish-law-checker

Plik źródłowy: `scripts/eli.py` (829 linii). Autor: Applied AI sp. z o.o., licencja MIT.

| Część oryginału | Gdzie jest teraz | Stan |
| --- | --- | --- |
| Adresy aktów, numery artykułów, daty z obwieszczeń | `prawo/adresy.js` | Przeniesione, testy przeniesione |
| Wyszukiwanie powołań w tekście (`cites`) | `prawo/cytowania.js` | Przeniesione dla tekstu; odczyt DOCX pominięty |
| Odczyt artykułu z HTML | `prawo/html.js` | Przeniesione z własnym parserem HTML; sprawdzone na prawdziwym tekście jednolitym |
| Odczyt artykułu z PDF | `prawo/pdf.js` | Logika przeniesiona; odczyt PDF przez pdf.js zamiast pypdf; sprawdzone na PDF Kodeksu cywilnego |
| Polecenie `article` | `prawo/eli.js` | Przeniesione |
| Polecenie `act` (zmiany po tekście jednolitym, wyroki TK) | brak | Do przeniesienia |
| Polecenia `find`, `text --grep`, pamięć podręczna na dysku | brak | Pominięte |

Testy przeniesione z `tests/test_eli.py` są w `test/prawo.test.js` i `test/pdf.test.js`. Dane testowe w `test/fixtures/` pochodzą z tego samego repozytorium.

### Port stillaw

Pliki źródłowe: `src/stillaw/core.py`, `pl.py`, `eli.py` (664 linie). Autor: Paweł Kwaczyński, licencja MIT.

| Część oryginału | Gdzie jest teraz | Stan |
| --- | --- | --- |
| Odczyt przepisu o wejściu w życie, wyjątki dla artykułów i rozdziałów, klasyfikacja stanu | `prawo/wejscie-w-zycie.js` | Przeniesione; wszystkie tabele dat z testów oryginału przechodzą, w tym 11 pełnych tekstów ustaw zmieniających |
| Polecenie `check` (ustalenie aktu, nowelizacje po tekście, porównanie z datą z ELI) | `prawo/stan-tekstu.js` | Przeniesione |
| Odczyt ustaw zmieniających z PDF | `prawo/pdf.js` | Zamiast programu `pdftotext` czyta pdf.js |
| Suma kontrolna wyniku, przegląd wielu ustaw, wyjście dla ludzi po angielsku | brak | Pominięte |

Sprawdzenie na żywych danych 4 grudnia 2026 r.: dla Kodeksu pracy (Dz.U. 2025 poz. 277) na dzień 18 września 2026 r. port daje ten sam wynik, który autor podaje w README (wyprzedzony od 13 grudnia 2025 r. przez Dz.U. 2025 poz. 1661). Dla sześciu nowelizacji Kodeksu pracy i trzech z czterech nowelizacji KPC data odczytana przez parser zgadza się z datą w ELI. Czwarta różni się zasadnie: artykuł zmieniający KPC jest odroczony wyjątkiem.

Opisy sposobu odczytania daty (pole `how`) zostały po angielsku, tak jak w oryginale.

### Port legal-cite-pl

Plik źródłowy: `legal_cite/na_dzien.py` (578 linii), commit b6113a5 z 12 listopada 2026 r. Autor: Adam Piotrowski, licencja Apache-2.0.
Kopia pliku i licencji: `third_party/legal-cite-pl/`.

| Część oryginału | Gdzie jest teraz | Stan |
| --- | --- | --- |
| Trzy reguły potwierdzania brzmienia (`verify_article_na_dzien`) | `prawo/na-dzien.js` | Przeniesione; reguły 1 i 3 jako jeden warunek na tekście „przed” albo „po”; to, które nowelizacje tekst obejmuje, wynika z odwołania „Nowelizacje po tekście jednolitym” i kolejności pozycji, a nie z okna dat ogłoszenia |
| Wybór tekstów „przed” i „po” (`_teksty`) | `prawo/na-dzien.js`, `prawo/eli.js` | Przeniesione; granica stanu prawnego z pola `legalStatusDate` i z obwieszczenia (wcześniejsza z dwóch), a nie z daty ogłoszenia |
| Tekst drukujący zmianę z wyprzedzeniem (`_jeszcze_nie`, odnośniki w PDF) | `prawo/na-dzien.js` | Zastąpione: z dat w wykazie zmian i z przypisów artykułu |
| Wzmianki o artykule w nowelizacji (`_segment`, `_wymienia`, `_uchyla`, `_calosciowa`) | `prawo/na-dzien.js` | Przeniesione jako wskazówki w liście nowelizacji; nie zmieniają statusu |
| Stan „ustalone z treści nowelizacji” | brak | Pominięte celowo: narzędzie mówi tylko „potwierdzone” albo „niepotwierdzone” |
| Akty UE, odczyt PDF przez eli2md, kontrola wierności PDF, pamięć na dysku, serwer MCP | brak | Pominięte; PDF czyta `prawo/pdf.js` |

Testy oryginału (`testy/na_dzien.py`) wymagają sieci i nie zostały przeniesione. Testy portu: `test/na-dzien.test.js` (bez sieci, z prawdziwymi metadanymi KPC w `test/fixtures/eli/`).

### Połączenie portów

`prawo/kontrola-powolan.js` jest nowy. Łączy wyszukiwanie powołań i odczyt artykułu z polish-law-checker ze stanem tekstu ze stillaw. Lista aktów w `prawo/akty.js` też jest nowa; każdy adres został porównany z tytułem w API.

W wyszukiwaniu powołań jest jedna zmiana wobec oryginału: adres Dziennika Ustaw jest rozpoznawany także bez „r.” po roku.

Późniejsze poprawki: `prawo/stan-tekstu.js` nie pomija już nowelizacji ogłoszonej tego samego dnia co tekst jednolity (ten sam błąd jest w oryginale; KPC: tekst poz. 468 i nowelizacja poz. 473, obie z 7 kwietnia 2026 r.); `prawo/cytowania.js` sprawdza skróty aktów od najdłuższego, bo inaczej „k.p.k.” dawało „k.p.”. Lista aktów w `prawo/akty.js` ma 38 pozycji.

## Skopiowane jako materiał źródłowy

Te pliki leżą w `third_party/` bez zmian, z licencją i plikiem `ZRODLO.txt`. Kod projektu ich nie wczytuje.

| Repozytorium | Commit | Licencja | Co skopiowano | Po co |
| --- | --- | --- | --- | --- |
| [crankshift/lawpowers](https://github.com/crankshift/lawpowers) | 36188da | MIT | Pięć opisów: odsetki, opłata sądowa, przedawnienie, wartość przedmiotu sporu, cytowanie prawa | Punkt wyjścia do kontroli formalnych. Stawki i progi w tych plikach nie były weryfikowane i nie trafiły do kodu. Co najmniej jeden jest nieaktualny: maksymalna opłata stosunkowa to od 2025-09-23 100 000 zł, nie 200 000 zł (art. 13 ust. 2 u.k.s.c. w brzmieniu Dz.U. 2025 poz. 1157). Kod bierze parametry z `formalne/parametry.js`, sprawdzone w API Sejmu. |
| [edu-ap/legal-lean](https://github.com/edu-ap/legal-lean) | 629d404 | MIT | `Core.lean`, `Defeasible.lean`, `IR/Legal.lean` | Słownik pojęć: norma, reguła obalalna, granica formalizacji |
| [marekkowalczyk/polish-law-lean](https://github.com/marekkowalczyk/polish-law-lean) | d23d5dd | MIT | `KPC/Art598_15.lean`, README | Jedyna znaleziona formalizacja polskiej procedury; wzorzec podziału na warunki rozstrzygalne i wymagające oceny |
| [jamarpl21/prawo-pl-eli](https://github.com/jamarpl21/prawo-pl-eli) | b21efea | MIT | `references/api.md` | Opis API ELI |

## Pobrane i niewykorzystane

| Repozytorium | Commit | Licencja | Dlaczego nie |
| --- | --- | --- | --- |
| [e-sad/dokumentacja](https://github.com/e-sad/dokumentacja) | 249de11 | GPL-3.0 | Oparcie własnego schematu na tych plikach mogłoby wymagać objęcia go tą samą licencją. To decyzja właściciela, więc jest tylko odnośnik. |
| [mTylewski/dora](https://github.com/mTylewski/dora) | 8d7e412 | Wszelkie prawa zastrzeżone | Repozytorium jest udostępnione wyłącznie do wglądu. Niczego nie skopiowano. |
| [gzuidhof/coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) | 7b1d2a0 | MIT | Potrzebny tylko dla Z3. Jednowątkowy clingo działa bez niego. |

## Sprawdzone w drugiej turze

Pobrane 4 grudnia 2026 r. i ocenione pod kątem tego, czy da się je uruchomić w projekcie bez pisania od zera. Projekt działa w przeglądarce i w Node, więc kod w Prologu, Javie, Go i Swifcie nie da się wpiąć wprost.

| Repozytorium | Commit | Licencja | Co to jest | Wniosek |
| --- | --- | --- | --- | --- |
| [LogicalContracts/LogicalEnglish](https://github.com/LogicalContracts/LogicalEnglish) | 1b31805 | Apache-2.0 | Prolog; kontrolowany angielski kompilowany do Prologu | Wymaga SWI-Prologu. Wzorzec na pokazywanie reguł prawnikowi, nie kod do skopiowania. |
| [SWI-Prolog/sCASP](https://github.com/SWI-Prolog/sCASP) | fbd0b2a | Apache-2.0 | Prolog; wnioskowanie z uzasadnieniami | Wymaga SWI-Prologu. Do rozważenia przy poziomie 3. |
| [teacherpeterpan/Logic-LLM](https://github.com/teacherpeterpan/Logic-LLM) | d29f1e5 | MIT | Python i prompty do zadań testowych; tłumaczenie, solver, pętla naprawy | Prompty są pod zadania logiczne po angielsku. Wzięty sam pomysł pętli naprawy (`rozbior/rozbierz.js`: błędy rozbioru wracają do modelu), bez kodu. |
| [borchuluun/section121-inconsistency-detection](https://github.com/borchuluun/section121-inconsistency-detection) | 501cf03 | MIT | Trzy pliki Prologu dla jednego przepisu podatkowego USA | Materiał porównawczy. |
| [sen-uni-kn/ContractCheck](https://github.com/sen-uni-kn/ContractCheck) | 860b5b6 | MIT | Java, Z3 | Inny język i inna dziedzina. |
| [carneades/carneades-4](https://github.com/carneades/carneades-4) | d19d543 | MPL-2.0 | Go; argumentacja z ciężarem dowodu | Wzorzec dla poziomu 3. |
| [Lexpedite/blawx](https://github.com/Lexpedite/blawx) | 6a717b1 | MIT | Aplikacja w Django nad s(CASP) | Wzorzec interfejsu. |
| [tau-prolog/tau-prolog](https://github.com/tau-prolog/tau-prolog) | 5bd606a | BSD-3-Clause | Prolog w JavaScripcie | Niepotrzebny przy clingo. |
| [LK-Technology/prawnik-mcp](https://github.com/LK-Technology/prawnik-mcp) | d1e0f31 | MIT | Serwer MCP w Pythonie | Nie działa w przeglądarce. |
| [apiotrowski-afk/commercial-legal-pl](https://github.com/apiotrowski-afk/commercial-legal-pl) | 050f6f1 | Apache-2.0 | Opisy dla agentów do analizy umów | Poza zakresem pism procesowych. |
| [GSkuza/AI-Legal-SkillsPL](https://github.com/GSkuza/AI-Legal-SkillsPL) | 821f687 | MIT | Sześć pakietów opisów dla agentów, m.in. analiza kontradyktoryjna | Do użycia jako punkt odniesienia w teście „solver kontra sam model”. Niczego nie skopiowano. |
| [PrzemoPle/zalaczniki](https://github.com/PrzemoPle/zalaczniki) | 4dbd989 | MIT | Aplikacja w Swifcie | Inna platforma. |
| [apiotrowski-afk/lawbenchmark](https://github.com/apiotrowski-afk/lawbenchmark) | c16ae2e | MIT | Zbiór testowy dla modeli na polskim prawie | Przyda się do oceny rozbioru. |
| [apiotrowski-afk/awesome-legaltech-pl](https://github.com/apiotrowski-afk/awesome-legaltech-pl) | 81d4442 | CC-BY-4.0 | Katalog narzędzi | Lista do dalszych poszukiwań. |
| [elconcept/grounding-prawo](https://github.com/elconcept/grounding-prawo) | 6ac3a9a | Brak pliku licencji | Opisy dla agentów | Bez licencji nie wolno kopiować. |
| [michaleiatrak-star/Lex-Machina](https://github.com/michaleiatrak-star/Lex-Machina) | 9a958c6 | GPL-3.0 | Opisy dla agentów | Ta sama decyzja co przy e-sad. |

Z3, Catala, L4, OpenFisca, Nemo, Symboleo i duże zbiory tekstów ustaw nie były pobierane. Poziom 1 i kontrola powołań ich nie potrzebują.

## Źródła danych

- API ELI Sejmu: `https://api.sejm.gov.pl/eli`. Odsyła nagłówek CORS (sprawdzone 4 grudnia 2026 dla dwóch różnych adresów strony), więc strona może pytać je wprost z przeglądarki. Przy kilku zapytaniach z rzędu bywa chwilowo niedostępne (503), dlatego klient ponawia zapytania.
