# Aplikacja (PWA): notatki

Strumień „aplikacja”, gałąź `agent/aplikacja`. Interfejs prowadzi od wklejenia pisma do raportu:
Pismo, Rozbiór, Zatwierdzanie, Wynik (dolny pasek na telefonie), a obok Przepisy, Formalne, Raport, Ustawienia.

## Pliki

| Plik | Co robi |
| --- | --- |
| `index.html` | szkielet wszystkich kroków, nawigacja, panel na dole ekranu |
| `web/app.js` | start, nawigacja (adres `#krok`), zapis sprawy, przeliczanie, service worker i baner nowej wersji |
| `web/moduly.js` | **cała wiedza o modułach i kontraktach**, także tych, których jeszcze nie ma; lista plików offline |
| `web/stan.js` | kształt danych sprawy, zapis w IndexedDB (zapasowo localStorage), ustawienia w localStorage |
| `web/kontekst.js` | wspólny obiekt `A` (sprawa, ustawienia, dostępne moduły, funkcje nawigacji) |
| `web/fragmenty.js` | cytat z otoczeniem, pismo z podkreśleniami według stanu węzła |
| `web/podglad.js` | podgląd pisma (zakładka na telefonie, panel boczny od 1180 px), panel węzła |
| `web/drzewo.js` | drzewo argumentu |
| `web/widoki/*.js` | po jednym pliku na krok |
| `web/ikony/` | ikona SVG (zwykła i maskowalna) i PNG 180, 192, 512 (wytworzone `rsvg-convert`) |
| `manifest.webmanifest`, `sw.js` | PWA |
| `narzedzia/test-aplikacji.py` | test w Chromium (Playwright) |

## Gdzie podpiąć prawdziwe moduły

Nic nie trzeba zmieniać w widokach. `web/moduly.js` ładuje je dynamicznie spod ścieżek z `MODULY`
i sprawdza obecność eksportów z kontraktu. Gdy moduł się pojawi, funkcja w interfejsie sama staje się dostępna.

- Jeśli moduł ma inną ścieżkę albo nazwę eksportu, poprawić tylko `MODULY` i adapter w `web/moduly.js`.
- `rozbior/klient-modelu.js`: jeśli eksportuje `DOSTAWCY` i `czyLokalny(adres)`, aplikacja ich używa; do tego czasu
  `DOSTAWCY_AWARYJNI` w `web/moduly.js` (Ollama lokalnie jako pierwszy i domyślny, Groq, własny adres).
- `postep` z `rozbierzPismo` może być napisem albo obiektem `{ opis | komunikat | etap, proba, maxProb }` (`opisPostepu`).
- `proby` może być liczbą albo tablicą (`liczbaProb`).
- Wyliczenia z `sprawdzFormalne` są pokazywane ogólnie (tablica albo obiekt; pola `etykieta`, `wartosc`, `podstawa`).
- Nowe kody usterek są pokazywane ogólnie: waga, opis, `poziom` (domyślnie 1), `zrodlo`, `poprawka` („Propozycja poprawki”).
- `przyklady/indeks.json`: gdy go nie ma, lista trzech znanych przykładów (`PRZYKLADY_ZNANE`).
- Service worker: nowe pliki modułów dopisać do `PLIKI_OPCJONALNE` w `web/moduly.js` (aplikacja przekazuje listę do `sw.js`,
  brakujące pliki są pomijane). Pliki, których nazw nie da się wymienić z góry (np. `biblioteka/*.json`), trafiają do pamięci
  przy pierwszym użyciu, bo `sw.js` zapamiętuje każdą udaną odpowiedź z własnego adresu. Przy każdym wydaniu zmienić `WERSJA` w `sw.js`.
  Jeśli dojdą nowe pliki ładowane statycznie z `web/app.js`, dopisać je do `PLIKI_POWLOKI` w `sw.js`.

## Kształt danych sprawy (pod przyszły tryb „pojedynku”)

```js
sprawa = {
  wersja: 2, id, nazwa, utworzono, zmieniono,
  stanFaktyczny: { tekst, dokumenty: [{ id, rola, tytul, tekst, data? }] },
  pisma: [{
    id, strona: 'moja' | 'przeciwnik' | 'sad', typ, data, tekst, rozbior, zatwierdzenia,
    // pola robocze aplikacji dla tego pisma:
    zrodloRozbioru, odniesienie, raportModelu, wynik, odciskWyniku, metryka, przepisy, formalne,
  }],
  biezace: 'id pisma sprawdzanego teraz',
  anonimizacja: { nazwy, odznaczone, wlasne, bezAnonimizacji, lokalnieTez }, // wspólna dla całej sprawy
}
```

- Dziś interfejs obsługuje jedno pismo bieżące i dołączone dokumenty (to `stanFaktyczny.dokumenty`).
- Widoki pracują na `widokBiezacego(dane)` z `web/stan.js`: `A.sprawa.tekst`, `.rozbior`, `.zatwierdzone` itd. czytają
  i zapisują pola pisma bieżącego, `A.sprawa.dokumenty` to dokumenty stanu faktycznego, `A.sprawa.dane` to surowy zapis.
- `dokumentyPowiazane(dane)` składa to, co trafia do modelu i silnika jako `dokumenty` z rolą: dokumenty stanu faktycznego,
  opis stanu faktycznego (rola `zalacznik`, id `stan-faktyczny`, gdy niepusty) i **wszystkie pozostałe pisma sprawy**
  (strona `moja` → rola `wlasne`, `przeciwnik` → `przeciwnik`, `sad` → `sad`, id = id pisma).
- Tryb pojedynku to więc tylko interfejs: lista pism sprawy, „dodaj pismo” (`nowePismo({ strona })`) i przełączanie `biezace`.
  Zapis się nie zmienia. Rozbiory wcześniejszych pism można później podawać silnikowi jako węzły dokumentów (dziś model
  rozkłada dokumenty od nowa przy każdym rozbiorze).
- Zapis w wersji 1 (płaski, jedno pismo) jest przenoszony do wersji 2 przy odczycie (`uzupelnij`).

## Prywatność i model

- Domyślny dostawca: Ollama na tym komputerze (`http://localhost:11434/v1`, bez klucza). Przy adresie lokalnym krok „Pismo”
  i przycisk „Rozłóż modelem” mówią „Pismo zostaje na tym urządzeniu” i uczciwie, że na telefonie to nie działa.
- Przy dostawcy zewnętrznym: nazwa dostawcy i informacja, że trafia tam tekst po anonimizacji. Anonimizacja jest wtedy włączona;
  wyłączyć ją można tylko świadomym zaznaczeniem. Bez modułu anonimizacji tekst do modelu zewnętrznego nie wychodzi bez tej zgody.
- Klucz: tylko dla dostawców nielokalnych, w localStorage, wysyłany tylko pod adres z ustawień; adres musi być https albo localhost.
- Ollama a CORS: gdy aplikacja jest otwarta spod innego adresu niż localhost (np. GitHub Pages), Ollama musi go dopuszczać
  (`OLLAMA_ORIGINS`). Aplikacja podaje to w komunikacie o błędzie połączenia.

## Test

```bash
PORT=8771 node narzedzia/serwer.js &
python3 narzedzia/test-aplikacji.py http://localhost:8771/ --zrzuty /tmp/zrzuty   # --bez-sejmu, żeby pominąć API Sejmu
```

Atrapy (tylko w teście, przez `page.route`): `rozbior/klient-modelu.js`, `rozbior/rozbierz.js`, `rozbior/anonimizacja.js`,
`formalne/pola.js`, `formalne/sprawdz.js`, `prawo/na-dzien.js`, odpowiedź modelu (localhost:11434 i api.groq.com)
oraz kopia `silnik/wynik.js` dopisująca `poprawka` do jednej usterki. Po scaleniu atrapy nadal zastępują prawdziwe moduły:
test sprawdza interfejs, a nie moduły.

## Znane niedoróbki

- Przykłady nie mają tekstu pisma, więc dla nich widok pisma z podkreśleniami jest pusty (jest komunikat).
- Fragmenty wklejonego rozbioru odnoszą się do tekstów z kroku 1 w chwili wklejenia; późniejsza edycja tekstu ich nie przesuwa
  (jeśli pozycje się nie zgadzają, aplikacja szuka cytatu).
- Edycja treści węzła z modelu zapisuje tekst z przywróconymi nazwiskami (rozbiór zostaje na urządzeniu, ale nie jest już anonimowy).
- Zapytania do API Sejmu idą prosto z przeglądarki (API odsyła `Access-Control-Allow-Origin` dla dowolnego adresu, sprawdzone curl 4.12.2026); bez sieci kontrola powołań nie działa. W teście odpowiedzi szły przez curl i `page.route`.
- Pola dat pokazują format według języka przeglądarki.
