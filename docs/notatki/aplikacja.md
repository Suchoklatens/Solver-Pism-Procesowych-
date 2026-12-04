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

## Moduły (druga tura, po scaleniu)

Wszystkie moduły są prawdziwe i ładowane przez `web/moduly.js` (jedyne miejsce z wiedzą o ich interfejsach;
opis w nagłówku pliku). Gdy modułu brak (np. stara kopia offline), funkcja jest niedostępna z jednym zdaniem.

- **Silnik**: `wczytajZasoby()` z `silnik/przegladarka.js` daje reguły poziomów 1–3 i bibliotekę. Wynik ma
  `poziomy`, `scenariusze`, a usterki `poziom`, `poprawka`, `zrodlo` (tablica źródeł), `oparte_na_niezweryfikowanej`.
- **Biblioteka**: ekran „Biblioteka” (`web/widoki/biblioteka.js`). Zatwierdzenie podstawy jest lokalne
  (`localStorage`, klucz `solverito.biblioteka`), odwracalne; `biblioteka()` w `web/moduly.js` podaje silnikowi
  i modułowi rozbioru kopię, w której zatwierdzona podstawa ma status `zweryfikowana` (silnik traktuje każdy inny
  status jako niezweryfikowany: `silnik/biblioteka.js`, `wynik.js`, `poziom3.js`). Zatwierdzenie zmienia odcisk
  wyniku, więc wynik jest przeliczany; raport wymienia podstawy i ich stan.
- **Rozbiór** (`rozbierzSprawe` w `web/moduly.js`): `anonimizujWiele([pismo, ...dokumenty], { nazwy })` jedną mapą
  → `rozbierzPismo({ …, biblioteka })` → `przywroc(rozbior, mapa)` → `przypnijCytaty` na tekstach oryginalnych.
  Rozbiór w stanie sprawy ma prawdziwe dane i pozycje w oryginałach. Parametr `biblioteka` jest przekazywany
  zawsze (moduł rozbioru może go jeszcze ignorować). Błędy klienta modelu (`BladModelu`) mają gotowe polskie
  komunikaty, także o `OLLAMA_ORIGINS`.
- **Dostawcy**: z `rozbior/klient-modelu.js` (`DOSTAWCY`, `czyLokalny`); lista awaryjna w `web/moduly.js`
  (Ollama z `SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M`, Groq, Mistral UE, własny adres). Pusty model
  w ustawieniach oznacza model dostawcy z listy.
- **Solver kontra sam model** (`web/widoki/porownanie.js`): zakładka w wyniku, `ocenSamymModelem` + `zestawienie`,
  ocena prawnika w każdym wierszu (potwierdzam / nie potwierdzam / sporne), eksport do Markdown, podsumowanie w raporcie.
- **Typy pism**: jedna lista w `web/typy.js` (identyfikatory z `przyklady/indeks.json` i `formalne/pola.js`,
  polskie etykiety, grupy procedur). `typFormalny()` mówi, pod jakim typem pismo idzie do kontroli formalnych
  (inne pisma cywilne: `pismo_procesowe`; poza procedurą cywilną kontrole formalne nie działają).
- **Offline**: `narzedzia/lista-plikow.js` wytwarza `web/pliki.json`; `sw.js` zapamiętuje przy instalacji wszystkie
  pliki z tej listy. `test/web-pliki.test.js` sprawdza, że lista jest aktualna, że każdy import z pliku na liście
  (statyczny i dynamiczny z dosłowną ścieżką) jest na liście, że są na niej moduły z `MODULY`, reguły, biblioteka,
  przykłady i pliki z `index.html` i manifestu, i że nie ma plików tylko dla Node. Po zmianie plików:
  `node narzedzia/lista-plikow.js` (sprawdzenie: `--sprawdz`). Proponowany skrypt w package.json:
  `"pliki": "node narzedzia/lista-plikow.js"`.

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
PORT=8772 node narzedzia/serwer.js &
python3 narzedzia/test-aplikacji.py http://localhost:8772/ --zrzuty /tmp/zrzuty   # --bez-sejmu, --tylko przyklady,model,...
```

Moduły w teście są prawdziwe. Podstawiana jest tylko sieć: odpowiedź modelu pod `localhost:11434` i `api.groq.com`
(zbudowana jak w `test/rozbior-rozbierz.test.js`: rozbiór `przyklady/apelacja.json` z cytatami z
`test/fixtures/rozbior/`; atrapa zwraca tylko pola, które zna `rozbior/ksztalt.js`), a API Sejmu idzie przez curl
z zapamiętywaniem odpowiedzi w `/tmp/solverito-sejm-pamiec`. Wyniki w przeglądarce są porównywane z silnikiem
w Node (`silnik/node.js`, z tą samą biblioteką i tymi samymi zatwierdzeniami).

## Znane niedoróbki

- Przykłady nie mają tekstu pisma, więc dla nich widok pisma z podkreśleniami jest pusty (jest komunikat),
  a porównanie z samym modelem nieczynne (model czyta tekst).
- Atrapa modelu w teście nie zwraca nowych pól schematu (wniosek, uzasadnia itd.), bo `rozbior/ksztalt.js` i polecenie
  ich jeszcze nie znają; gdy moduł rozbioru je dopisze, atrapa zacznie je zwracać sama.
- Zatwierdzenie podstawy z biblioteki dotyczy urządzenia, nie sprawy: dwie sprawy na tym samym telefonie widzą
  ten sam stan biblioteki.
- Fragmenty wklejonego rozbioru odnoszą się do tekstów z kroku 1 w chwili wklejenia; późniejsza edycja tekstu ich nie przesuwa
  (jeśli pozycje się nie zgadzają, aplikacja szuka cytatu).
- Zapytania do API Sejmu idą prosto z przeglądarki (API odsyła `Access-Control-Allow-Origin` dla dowolnego adresu, sprawdzone curl 4.12.2026); bez sieci kontrola powołań nie działa. W teście odpowiedzi szły przez curl i `page.route`.
- Pola dat pokazują format według języka przeglądarki.
