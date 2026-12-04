# Źródła: co pochodzi z innych repozytoriów

Stan na 4 grudnia 2026. Każde repozytorium zostało pobrane i jego plik licencji przeczytany. Commit to wersja, z której korzystano.

## Używane przez kod

| Repozytorium | Wersja | Licencja | Co z nim zrobiono |
| --- | --- | --- | --- |
| [domoritz/clingo-wasm](https://github.com/domoritz/clingo-wasm) | npm 0.6.0 | Apache-2.0 | Solver. Zależność npm (testy, wiersz poleceń) i kopia w `vendor/clingo-wasm/` (przeglądarka). Bez zmian. |
| [mozilla/pdf.js](https://github.com/mozilla/pdf.js) | npm pdfjs-dist 6.5.438 | Apache-2.0 | Odczyt tekstów jednolitych publikowanych tylko w PDF. Zależność npm i kopia w `vendor/pdfjs/`. Bez zmian. |
| [appliedai-pl/polish-law-checker](https://github.com/appliedai-pl/polish-law-checker) | b420e6e | MIT | Przeniesione z Pythona na JavaScript, patrz niżej. Oryginał w `third_party/polish-law-checker/`. |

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

## Skopiowane jako materiał źródłowy

Te pliki leżą w `third_party/` bez zmian, z licencją i plikiem `ZRODLO.txt`. Kod projektu ich nie wczytuje.

| Repozytorium | Commit | Licencja | Co skopiowano | Po co |
| --- | --- | --- | --- | --- |
| [crankshift/lawpowers](https://github.com/crankshift/lawpowers) | 36188da | MIT | Pięć opisów: odsetki, opłata sądowa, przedawnienie, wartość przedmiotu sporu, cytowanie prawa | Punkt wyjścia do kontroli formalnych. Stawki i progi w tych plikach nie były weryfikowane i nie trafiły do kodu. |
| [edu-ap/legal-lean](https://github.com/edu-ap/legal-lean) | 629d404 | MIT | `Core.lean`, `Defeasible.lean`, `IR/Legal.lean` | Słownik pojęć: norma, reguła obalalna, granica formalizacji |
| [marekkowalczyk/polish-law-lean](https://github.com/marekkowalczyk/polish-law-lean) | d23d5dd | MIT | `KPC/Art598_15.lean`, README | Jedyna znaleziona formalizacja polskiej procedury; wzorzec podziału na warunki rozstrzygalne i wymagające oceny |
| [jamarpl21/prawo-pl-eli](https://github.com/jamarpl21/prawo-pl-eli) | b21efea | MIT | `references/api.md` | Opis API ELI |

## Pobrane i niewykorzystane

| Repozytorium | Commit | Licencja | Dlaczego nie |
| --- | --- | --- | --- |
| [e-sad/dokumentacja](https://github.com/e-sad/dokumentacja) | 249de11 | GPL-3.0 | Skopiowanie schematów objęłoby projekt licencją GPL. To decyzja właściciela, więc jest tylko odnośnik. |
| [mTylewski/dora](https://github.com/mTylewski/dora) | 8d7e412 | Wszelkie prawa zastrzeżone | Repozytorium jest udostępnione wyłącznie do wglądu. Niczego nie skopiowano. |
| [apiotrowski-afk/legal-cite-pl](https://github.com/apiotrowski-afk/legal-cite-pl) | b6113a5 | Apache-2.0 | Brzmienie przepisu na dzień. Około 3800 linii Pythona; kandydat na następny port. |
| [pawelkwaczynski/stillaw](https://github.com/pawelkwaczynski/stillaw) | 1633823 | MIT | Sprawdzanie, czy przepis obowiązuje. Do przeniesienia razem z poleceniem `act`. |
| [LK-Technology/prawnik-mcp](https://github.com/LK-Technology/prawnik-mcp) | d1e0f31 | MIT | Serwer MCP w Pythonie; nie działa w przeglądarce. |
| [gzuidhof/coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker) | 7b1d2a0 | MIT | Potrzebny tylko dla Z3. Jednowątkowy clingo działa bez niego. |

Pozostałe repozytoria z briefu (Z3, Catala, s(CASP), Logical English, L4, Carneades i inne) nie były pobierane. Szkic poziomu 1 ich nie potrzebuje.

## Źródła danych

- API ELI Sejmu: `https://api.sejm.gov.pl/eli`. Odsyła nagłówek CORS (sprawdzone 4 grudnia 2026 dla dwóch różnych adresów strony), więc strona może pytać je wprost z przeglądarki. Przy kilku zapytaniach z rzędu bywa chwilowo niedostępne (503), dlatego klient ponawia zapytania.
