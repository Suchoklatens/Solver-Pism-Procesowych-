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
  Przy dostawcy zewnętrznym wszystko, co idzie do modelu (tekst i kontekst; przy faktach teksty dokumentów),
  jest anonimizowane jedną mapą (`anonimizujDane`: `anonimizujWiele` na wszystkich napisach danych), a wynik
  przechodzi przez `przywroc` i `przypnijCytaty` (fakty: `przypnijFakty`). `anonimizujSprawe` z modułu rozbioru nie jest
  potrzebny, bo anonimizowane jest dokładnie to, co wychodzi; po scaleniu można go użyć zamiennie.
- **Wynik jednego pisma w sprawie** (krok 4): `rzutNaPismo` składa rozbiór pisma (lokalne id, żeby wynik wskazywał
  karty zatwierdzania) z zatwierdzonymi węzłami wcześniejszych pism jako dokumentami z rolą względem autora i z faktami
  jako dokumentem `stan-faktyczny`. To odpowiednik `rozbiorDlaPisma` z kontraktu, ale bez przepisywania id pisma
  sprawdzanego. Wynik ma pole `zewnetrzne` z węzłami spoza pisma.
- **Raport rundy** jest przechowywany przy piśmie (`raportRundy`) z odciskiem (`odciskRundy`: pisma do tego pisma
  włącznie, fakty, dokumenty, zatwierdzenia w bibliotece); ekran liczy go od nowa, gdy odcisk się zmienił.

Moduły pojedynku w `web/moduly.js`: `sprawa` (`sprawa/sprawa.js`), `pojedynek` (`silnik/pojedynek.js`),
`wSprawie` (`rozbior/w-sprawie.js`), `fakty` (`rozbior/fakty.js`). Na 4 grudnia 2026 r. scalony jest tylko moduł
sprawy; pozostałe aplikacja pokazuje jako niedostępne (raport rundy, rozbiór w kontekście i wyciąganie faktów są
wtedy nieczynne, a rozbiór kolejnego pisma idzie jak dla pojedynczego pisma). Test w przeglądarce podstawia za nie
atrapy zgodne z kontraktem, **tylko gdy pliku nie ma w repozytorium**; po scaleniu sprawdza prawdziwe moduły.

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

Moduły w teście są prawdziwe, poza modułami pojedynku, których jeszcze nie ma w repozytorium (atrapy z kontraktu,
lista w wyjściu testu: „na atrapie”). Podstawiana jest też sieć: odpowiedź modelu pod `localhost:11434` i `api.groq.com`
(zbudowana jak w `test/rozbior-rozbierz.test.js`: rozbiór `przyklady/apelacja.json` z cytatami z
`test/fixtures/rozbior/`; atrapa zwraca tylko pola, które zna `rozbior/ksztalt.js`), a API Sejmu idzie przez curl
z zapamiętywaniem odpowiedzi w `/tmp/solverito-sejm-pamiec`. Wyniki w przeglądarce są porównywane z silnikiem
w Node (`silnik/node.js`, z tą samą biblioteką i tymi samymi zatwierdzeniami).

## Znane niedoróbki

- Przykłady nie mają tekstu pisma, więc dla nich widok pisma z podkreśleniami jest pusty (jest komunikat),
  a porównanie z samym modelem nieczynne (model czyta tekst).
- Atrapa modelu w teście nie zwraca nowych pól schematu (wniosek, uzasadnia itd.), bo `rozbior/ksztalt.js` i polecenie
  ich jeszcze nie znają; gdy moduł rozbioru je dopisze, atrapa zacznie je zwracać sama.
- Raport rundy sprawdzony tylko na atrapie `silnik/pojedynek.js` (atrapa liczy stany po prostu: przyznanie,
  zaprzeczenie, brak odpowiedzi); po scaleniu silnika trzeba obejrzeć raport sprawy wzorcowej.
- Brak testu Node dla `web/pojedynek.js`: moduł importuje `web/moduly.js`, a ten clingo dla przeglądarki.
- Usunąć można tylko ostatnie pismo sprawy (wcześniejsze mogą być celem odwołań).
- Zatwierdzenie podstawy z biblioteki dotyczy urządzenia, nie sprawy: dwie sprawy na tym samym telefonie widzą
  ten sam stan biblioteki.
- Fragmenty wklejonego rozbioru odnoszą się do tekstów z kroku 1 w chwili wklejenia; późniejsza edycja tekstu ich nie przesuwa
  (jeśli pozycje się nie zgadzają, aplikacja szuka cytatu).
- Zapytania do API Sejmu idą prosto z przeglądarki (API odsyła `Access-Control-Allow-Origin` dla dowolnego adresu, sprawdzone curl 4.12.2026); bez sieci kontrola powołań nie działa. W teście odpowiedzi szły przez curl i `page.route`.
- Pola dat pokazują format według języka przeglądarki.
