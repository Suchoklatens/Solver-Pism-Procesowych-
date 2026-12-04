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

## Dwa ekrany: Pismo → Wynik (4 grudnia 2026)

- Decyzja właściciela: zamiast czterech kroków dwa ekrany. „Sprawdź pismo” (`web/widoki/pismo.js`) woła
  `rozlozModelem` z `rozbior.js` z własnymi elementami postępu, potem `sprawdzWTle` z `przepisy.js` (kontrola
  powołań w tle, stan na dziś) i przejście do wyniku z przeliczeniem.
- Zatwierdzanie jest opcjonalne („Popraw rozbiór” w menu i w wyniku); wynik bez zatwierdzeń jest oznaczony jako wstępny.
- Ekrany Rozbiór (przykłady, JSON) i Zatwierdzanie zostają pod tymi samymi adresami (`#rozbior`, `#zatwierdzanie`);
  przycisk „Rozłóż modelem” na ekranie Rozbiór nadal prowadzi do zatwierdzania (testy w Chromium na tym stoją).

## Przyciski i teksty (4 grudnia 2026)

- Rzędy przycisków to `.grupa-przyciskow` (wzorzec „button group” z GOV.UK Frontend, MIT, `third_party/govuk-frontend/`):
  główny przycisk pierwszy i wyrównany do lewej, na telefonie przyciski jeden pod drugim na całą szerokość,
  „Usuń…” jako czerwony odnośnik na końcu grupy (na szerokim ekranie odsunięty w prawo). `.rzad` zostaje dla pól.
- „Nowa sprawa” tylko w menu (nie w górnym pasku). Opisy pod nagłówkami kroków i „Krok X z 4” usunięte;
  lista modułów i wersja w zwiniętych „Informacjach technicznych” w ustawieniach.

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

## Kształt danych sprawy (wersja 3, pojedynek)

Zapis na urządzeniu (IndexedDB) ma kształt z `docs/notatki/kontrakty-pojedynek.md`:

```js
sprawa = {
  wersja: 3, id, nazwa, utworzono, zmieniono,
  strony: { moja: { nazwa, rola }, przeciwnik: { nazwa, rola } },
  stanFaktyczny: { tekst, dokumenty: [{ id, rola, tytul, tekst, data, zlozyl }], fakty: [{ id, tresc, data, status, dokumenty, fragment, zrodlo, zatwierdzony }] },
  pisma: [{ id: 'p1', strona, typ, data, tekst, rozbior, zatwierdzenia, ...pola robocze }],
  biezace, anonimizacja,
}
```

- **Odczyt**: `wczytajSprawe({ migruj })` przepuszcza zapis przez `migruj` z `sprawa/sprawa.js` (wersje 1 i 2 → 3;
  pisma dostają id `p1`, `p2`, …), a dopiero potem `uzupelnij` dokłada pola robocze pism (`polaRobocze()`).
  Bez modułu sprawy działa migracja awaryjna w `web/stan.js` (bez przenumerowania pism).
- **Pola robocze pisma** (poza kontraktem): `zrodloRozbioru`, `odniesienie`, `raportModelu`, `wynik`, `odciskWyniku`,
  `metryka`, `przepisy`, `formalne`, `porownanie`, `odwolania` (zatwierdzone odwołania zewnętrzne,
  `{ "węzeł|pole|cel": true }`), `raportRundy`, `odciskRundy`. Plik sprawy (`zapiszDoPliku`) zawiera je też.
- Sprawa ma zawsze co najmniej jedno pismo (pierwsze: moje), żeby dało się od razu wkleić tekst: `zalozSprawe(modul)`
  woła `nowaSprawa` + `dodajPismo` z modułu sprawy.
- `nowaSprawa()` i `nowePismo(opcje)` w `web/stan.js` budują nadal zapis **wersji 2**: używa ich test migracji
  agenta 1 (`test/sprawa.test.js`). Aplikacja zakłada sprawy przez `zalozSprawe` i `nowePismo(dane, opcje)`.
- Widoki pracują na `widokBiezacego(dane)`: `A.sprawa.tekst`, `.rozbior`, `.zatwierdzone`, `.odwolania` itd. to pola
  pisma bieżącego, `A.sprawa.dokumenty` i `.fakty` to stan faktyczny, `A.sprawa.dane` to cały zapis.

## Pojedynek pism (ekrany)

| Ekran | Plik | Co robi |
| --- | --- | --- |
| Sprawa | `web/widoki/sprawa.js` | nazwa, strony z rolami, oś pism (dodaj pismo moje, przeciwnika, sądu; pismo bieżące; usunięcie tylko ostatniego), oś rund z różnicą, zapis i wczytanie pliku sprawy |
| Stan faktyczny | `web/widoki/fakty.js` | dokumenty (data, kto złożył) i fakty: cytat z dokumentu, status (`z_dokumentu`, `bezsporny`, `sporny`, `nieustalony`), dokumenty wspierające, zatwierdzenie; „Wyciągnij fakty modelem” |
| Zatwierdzanie | `web/widoki/zatwierdzanie.js` | odwołania do węzłów wcześniejszych pism i faktów: cytat z nowego pisma obok wskazanego węzła i jego fragmentu w tamtym piśmie; zatwierdzenie i usunięcie; cele zewnętrzne do wyboru w listach pól |
| Raport rundy | `web/widoki/runda.js` | `zbudujMape` → `sprawdzMape`; dwie perspektywy obok siebie od 1000 px, na telefonie przełącznik; pięć części; różnica względem poprzedniej rundy; zastrzeżenie o „przemilczanych”; założenia; eksport do Markdown |

Logika bez DOM jest w `web/pojedynek.js`:

- **Zatwierdzanie odwołań.** Model proponuje odwołania (pola `przeciw`, `spelnia`, `wyklucza`, `powtarza`, `zmienia`,
  `cel` z identyfikatorem globalnym). Prawnik zatwierdza każde osobno; węzła z niezatwierdzonym odwołaniem nie da się
  zatwierdzić. `sprawaDlaSilnika` usuwa niezatwierdzone odwołania z kopii sprawy, zanim trafi ona do `zbudujMape`,
  więc żadne odwołanie nie dochodzi do silnika bez zatwierdzenia. Pismo spoza aplikacji (plik sprawy, sprawa wzorcowa)
  nie ma pola `odwolania`: wtedy zatwierdzenie węzła obejmuje jego odwołania, jak w kontrakcie sprawy.
- **Rozbiór kolejnego pisma** (`rozbierzPismoWSprawie` w `web/moduly.js`): gdy wcześniejsze pisma mają zatwierdzone
  węzły, model dostaje `kontekstDlaPisma` (lista węzłów i faktów, bez pełnych tekstów) przez `rozbierzWSprawie`.
  Przy dostawcy zewnętrznym całą sprawę anonimizuje `anonimizujSprawe` z `rozbior/anonimizacja.js` (jedna mapa
  znaczników dla pism, rozbiorów, dokumentów, faktów i nazw stron; `anonimizujCalaSprawe` w `web/moduly.js`).
  Dopiero z zanonimizowanej sprawy brane są tekst nowego pisma i `kontekstDlaPisma` (przy faktach: teksty
  wybranych dokumentów), więc ta sama osoba ma ten sam znacznik w tekście, w liście węzłów i w dokumentach, a nazwy
  stron nie wychodzą. Wynik przechodzi przez `przywroc` i `przypnijCytaty` (fakty: `przypnijFakty`). Własne
  `anonimizujDane` z drugiej tury zostało usunięte.
- **Fakty z modelu** idą przez `wyciagnijFakty` po kolei z każdego dokumentu z tekstem. Fakt, który sprawa już ma
  (ten sam cytat z tego samego dokumentu albo ta sama treść), nie jest dodawany drugi raz; status mówi, ile pominięto.
- **Rzut na pismo** (wynik jednego pisma w sprawie, krok 4): aplikacja zostaje przy własnym `rzutNaPismo`
  zamiast `rozbiorDlaPisma` z `silnik/pojedynek.js`. Powody:
  1. węzły pisma sprawdzanego mają w rzucie lokalne id (`t1`, nie `p3__t1`), więc usterki i stany wyniku wskazują
     wprost karty zatwierdzania, podkreślenia w tekście i węzły do poprawki; `rozbiorDlaPisma` nadaje id globalne;
  2. krok „Wynik” sprawdza pismo w całości, także węzły jeszcze niezatwierdzone (prawnik widzi wynik przed
     zatwierdzeniem), a `rozbiorDlaPisma` pracuje na mapie, która ma tylko zatwierdzone;
  3. pismo zachowuje swoje dokumenty (załączniki z rolami), pole `dokument` węzłów i metadane pisma (`procedura`,
     `schematy`, `osoby`), które `rozbiorDlaPisma` zastępuje (`dokument` usuwa, z metadanych zostają id, tytuł, typ i data).
  Wcześniejsze pisma (tylko zatwierdzone węzły z mapy, id globalne, rola względem autora) i fakty (dokument
  `stan-faktyczny`, rola `zalacznik`) rzut składa tak samo jak silnik. Zgodność pilnuje `test/web-rzut.test.js`:
  przy w pełni zatwierdzonym piśmie wynik silnika z obu rzutów ma te same stany żądań i te same kody usterek z węzłami
  (dwa pliki spraw, cztery pisma). Test w przeglądarce porównuje tak samo wynik p3 z ekranu z `rozbiorDlaPisma`.
  Wynik ma pole `zewnetrzne` z węzłami spoza pisma.
- **Raport rundy** jest przechowywany przy piśmie (`raportRundy`) z odciskiem (`odciskRundy`: pisma do tego pisma
  włącznie, fakty, dokumenty, zatwierdzenia w bibliotece); ekran liczy go od nowa, gdy odcisk się zmienił.

Moduły pojedynku w `web/moduly.js`: `sprawa` (`sprawa/sprawa.js`), `pojedynek` (`silnik/pojedynek.js`),
`wSprawie` (`rozbior/w-sprawie.js`), `fakty` (`rozbior/fakty.js`). Wszystkie są scalone; gdy któregoś brak (kopia
aplikacji bez niego), aplikacja pokazuje go jako niedostępny, a rozbiór kolejnego pisma idzie jak dla pojedynczego pisma.

Raport rundy w przeglądarce jest ten sam co z wiersza poleceń: test zapisuje plik sprawy z aplikacji, buduje z niego
mapę `node sprawa/cli.js mapa <plik> --do <pismo>` (musi być równa mapie, z której liczy przeglądarka), puszcza
`node silnik/cli.js pojedynek <mapa> --do <pismo>` i porównuje wiersz po wierszu z raportem z przeglądarki wypisanym
tak jak CLI (p2 i p3, oba okna); potem sprawdza, że ekran rundy ma po każdej części tyle samo pozycji.
Różnica rund na ekranie nazywa węzły treścią (id w nawiasie), nowy węzeł pokazuje razem z jego stanem, a usterkę
skrótem opisu (pełny jest w „Wadach”). Zastrzeżenie o „przemilczanych” jest jedno: z silnika, a własne tylko wtedy,
gdy silnik go nie poda.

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

Wszystkie moduły w teście są prawdziwe; atrapa jest tylko na poziomie sieci. Odpowiedź modelu pod `localhost:11434`
i `api.groq.com` jest budowana z wiadomości, które dostałby model: dla pojedynczego pisma jak w
`test/rozbior-rozbierz.test.js` (rozbiór `przyklady/apelacja.json` z cytatami z `test/fixtures/rozbior/`, tylko pola,
które zna `rozbior/ksztalt.js`); dla pisma w sprawie po poleceniu „PISMO W SPRAWIE” (id pisma i lista węzłów z
wiadomości, odpowiedź w kształcie `test/fixtures/rozbior/sprawa/p2-rozbior.json`); dla faktów po `POLECENIE_FAKTY`
(fragment dokumentu, odpowiedź `{"fakty":[{tresc,data,cytat}]}`, jeden fakt ze złym cytatem, żeby przeszła pętla
poprawek). API Sejmu idzie przez curl z zapamiętywaniem odpowiedzi w `/tmp/solverito-sejm-pamiec`. Wyniki w
przeglądarce są porównywane z silnikiem w Node (`silnik/node.js`, z tą samą biblioteką i tymi samymi zatwierdzeniami),
raport rundy z `node silnik/cli.js pojedynek`.

## Znane niedoróbki

- Przykłady nie mają tekstu pisma, więc dla nich widok pisma z podkreśleniami jest pusty (jest komunikat),
  a porównanie z samym modelem nieczynne (model czyta tekst).
- Atrapa modelu w teście nie zwraca nowych pól schematu (wniosek, uzasadnia itd.), bo `rozbior/ksztalt.js` i polecenie
  ich jeszcze nie znają; gdy moduł rozbioru je dopisze, atrapa zacznie je zwracać sama.
- Plik sprawy nie niesie zatwierdzeń odwołań osobno od zatwierdzeń węzłów: `sprawa/cli.js mapa` na pliku z
  niezatwierdzonym odwołaniem w zatwierdzonym węźle weźmie to odwołanie, a przeglądarka nie (`sprawaDlaSilnika`).
  W teście wszystkie odwołania są zatwierdzone przed zapisem, więc mapy są równe.
- Model czyta przy „Wyciągnij fakty” wszystkie dokumenty od nowa (powtórzenia odfiltrowuje aplikacja), co przy
  wielu dokumentach kosztuje zapytania.
- Usunąć można tylko ostatnie pismo sprawy (wcześniejsze mogą być celem odwołań).
- Zatwierdzenie podstawy z biblioteki dotyczy urządzenia, nie sprawy: dwie sprawy na tym samym telefonie widzą
  ten sam stan biblioteki.
- Fragmenty wklejonego rozbioru odnoszą się do tekstów z kroku 1 w chwili wklejenia; późniejsza edycja tekstu ich nie przesuwa
  (jeśli pozycje się nie zgadzają, aplikacja szuka cytatu).
- Zapytania do API Sejmu idą prosto z przeglądarki (API odsyła `Access-Control-Allow-Origin` dla dowolnego adresu, sprawdzone curl 4.12.2026); bez sieci kontrola powołań nie działa. W teście odpowiedzi szły przez curl i `page.route`.
- Pola dat pokazują format według języka przeglądarki.
