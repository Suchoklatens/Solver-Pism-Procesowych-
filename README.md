# §olver (wcześniej Solverito)

Sprawdzarka pism procesowych. Pismo jest traktowane jak dowód: żądanie to teza, przepisy to reguły wnioskowania, a fakty i dowody to założenia. Model językowy tłumaczy tekst pisma na rozbiór (graf argumentu), prawnik ten rozbiór zatwierdza, a solver (clingo) sprawdza, czy teza wynika z tego, co pismo powołuje, i wskazuje każde miejsce, w którym nie wynika. Każda usterka ma propozycję poprawki.

Opis projektu: [docs/projekt.md](docs/projekt.md). Wszystko działa lokalnie, w przeglądarce albo w Node. Tekst pisma wychodzi z urządzenia tylko wtedy, gdy w ustawieniach wybierze się zewnętrznego dostawcę modelu, i wtedy najpierw przechodzi przez anonimizację.

## Co działa

- **Aplikacja** (`index.html`, `web/`). Instalowalna strona (PWA), działa bez sieci po pierwszym otwarciu. Kroki: pismo, rozbiór, zatwierdzanie, wynik, a obok przepisy, kontrole formalne, raport, biblioteka podstaw, ustawienia. Sprawa jest zapisywana na urządzeniu (IndexedDB).
- **Rozbiór przez model** (`rozbior/`). Klient zgodny z OpenAI: Ollama na własnym komputerze (domyślnie, model Bielik 11B), Gemini (darmowy limit, domyślnie na telefonie), Groq, Mistral (serwery w UE, płatny) albo własny adres. Każdy węzeł rozbioru musi cytować fragment pisma; rozbiór z błędami wraca do modelu do poprawki. Anonimizacja zamienia dane osób, adresy i numery na znaczniki i przywraca je po rozbiorze.
- **Silnik** (`silnik/`). Trzy poziomy:
  - poziom 1: czy żądanie wynika z tego, co pismo samo twierdzi (kompletność, spójność, kwoty, odsetki, osoba zobowiązana, wniosek apelacyjny a zarzuty);
  - poziom 2: czy reguła w piśmie ma wszystkie przesłanki przepisu, dla podstaw z biblioteki (`biblioteka/`);
  - poziom 3: ciężar dowodu, zarzuty, których można się spodziewać, przedawnienie.
- **Pojedynek** (`sprawa/`, `silnik/pojedynek.js`). Sprawa to stan faktyczny z dokumentów i kolejne pisma obu stron. Po każdym piśmie raport z dwóch perspektyw (moja i przeciwnika): na co druga strona odpowiedziała, które zarzuty się trzymają, wady ostatniego pisma, stan sporu i lista rzeczy, na które trzeba odpowiedzieć, oraz różnica względem poprzedniej rundy.
- **Kontrola powołań** (`prawo/`). Dla każdego artykułu powołanego w piśmie sprawdza w API Sejmu, czy istnieje, czy nie został uchylony, czy pismo nie powołuje starego tekstu jednolitego, czy tekst jednolity nie został zmieniony nowelizacją i jak artykuł brzmiał w dniu zdarzenia (potwierdzone albo niepotwierdzone). Działa także dla aktów publikowanych tylko w PDF (tak są dziś publikowane KC i KPC).
- **Kontrole formalne** (`formalne/`). Elementy pisma (art. 126, 187, 368 KPC), opłata od pozwu i apelacji, terminy z kalendarzem dni wolnych.
- **Porównanie z samym modelem** (`rozbior/sam-model.js`, zakładka w wyniku). Ten sam tekst ocenia sam model, a prawnik zaznacza, która usterka jest prawdziwa. To jest kryterium, czy solver coś wnosi.
- **Przykłady** (`przyklady/`). Trzy rozbiory bazowe, dwanaście typów pism (`przyklady/typy/`) i dwie sprawy do pojedynku: wzorcowa (zmyślona, z ręcznie ustalonymi oczekiwaniami) i oparta na prawdziwym wyroku (VIII GC 1396/21, SR w Bydgoszczy).

Testy: `npm test` (369 testów, wszystkie przechodzą). Test aplikacji w przeglądarce: `python3 narzedzia/test-aplikacji.py http://localhost:8080/` (Playwright, 553 sprawdzenia, w tym porównanie raportu rundy z wierszem poleceń).

## Uruchomienie

```bash
npm install
npm test
npm start                                     # aplikacja pod http://localhost:8080
```

Model lokalny: zainstaluj [Ollama](https://ollama.com), pobierz model (`ollama pull SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M`) i uruchom go z `OLLAMA_ORIGINS` obejmującym adres aplikacji. Bez modelu aplikacja działa na rozbiorach wpisanych ręcznie i na przykładach.

Wiersz poleceń:

```bash
npm run sprawdz -- przyklady/apelacja.json                        # jedno pismo
node rozbior/cli.js rozbierz pismo.txt --typ apelacja              # rozbiór przez model
node sprawa/cli.js mapa sprawa.json > mapa.json                    # sprawa → mapa sporu
node silnik/cli.js pojedynek mapa.json [--do p2]                  # raport rundy
node prawo/cli.js powolania pismo.txt 2026-12-04 2025-03-01       # powołania i brzmienie na dzień zdarzenia
node prawo/cli.js na-dzien DU/1964/296 505^1 2026-06-01           # brzmienie artykułu na dzień
node formalne/cli.js sprawdz metryka.json 2026-12-04 pismo.txt    # kontrole formalne
node formalne/cli.js termin 2026-12-10 2 tygodnie                 # koniec terminu
```

Strona jest statyczna. Biblioteki przeglądarkowe leżą w `vendor/`, więc wystarczy dowolny hosting plików. Po zmianie wersji bibliotek: `npm run vendor`. Po dodaniu albo usunięciu pliku aplikacji: `npm run pliki` (lista plików do pracy bez sieci).

## Przykład raportu pojedynku

Sprawa wzorcowa, runda 3 (replika powoda), perspektywa powoda, skrót:

```
$ node sprawa/cli.js mapa przyklady/sprawa/wzorcowa/sprawa.json > /tmp/mapa.json
$ node silnik/cli.js pojedynek /tmp/mapa.json

1. Odpowiedzi na twierdzenia:
  przyznane                  „Wynagrodzenie ryczałtowe wynosi 90 000 zł brutto.” (p1)
  zaprzeczone_i_podtrzymane  „Pozwany odebrał roboty bez zastrzeżeń protokołem z 14 kwietnia 2026 r.” (p1)
  przemilczane               „Termin zapłaty (30 dni od doręczenia faktury) upłynął 20 maja 2026 r.” (p1)
2. Zarzuty drugiej strony:
  bez_odpowiedzi   „Zarzut potrącenia kary umownej 1 800 zł z wierzytelnością powoda.” (p2)
  odparty          „Roboty są wadliwe, co uzasadnia obniżenie wynagrodzenia.” (p2)
3. Wady ostatniego pisma:
  usterka      Twierdzenie „Powód zakończył roboty 7 kwietnia 2026 r.” przeczy własnemu wcześniejszemu
               twierdzeniu „Powód zakończył roboty 10 kwietnia 2026 r. …” (pismo p1).
               Poprawka: Usuń sprzeczność albo zapowiedz w piśmie zmianę stanowiska i wyjaśnij jej przyczynę.
```

## Rozbiór pisma

Rozbiór to graf węzłów. Schemat: [schemat/pismo.schema.json](schemat/pismo.schema.json).

| Rodzaj | Co to jest | Najważniejsze pola |
| --- | --- | --- |
| `zadanie` | Czynność, o którą pismo wnosi | `przeciw`, `ewentualne_wobec`, `kwota`, `skladniki`, `od_kogo`, `odsetki_od`, `wniosek` |
| `rozstrzygniecie` | Teza cudzego dokumentu, np. wyrok | |
| `regula` | Norma: przesłanki dają skutek | `przeslanki`, `skutek`, `wzorzec`, `rola`, `zobowiazany` |
| `przeslanka` | Warunek reguły | `odpowiada` |
| `twierdzenie` | Fakt podany w dokumencie | `spelnia`, `wyklucza`, `powtarza`, `zmienia` |
| `oparcie` | Dowód, przyznanie, domniemanie | `typ`, `wspiera`, `wskazuje` |
| `atak` | Zaprzeczenie, zarzut, uchybienie, spór o wykładnię | `typ`, `cel`, `prawo`, `wplyw_na_wynik`, `uzasadnia` |
| `ocena` | Znacznik: tu rozstrzyga sąd | `dotyczy` |
| `odeslanie` | Wskazanie węzła innego dokumentu, np. przyznanie faktu | `cel`, `typ` |

W pojedynku węzły wcześniejszych pism i fakty stanu faktycznego wskazuje się identyfikatorem `<pismo>__<węzeł>` (np. `p1__t3`, `fakt__sf2`). Kontrakty: [docs/notatki/kontrakty-pojedynek.md](docs/notatki/kontrakty-pojedynek.md).

## Kody usterek

Pełna lista: `KODY_USTEREK` w `silnik/wynik.js` i `KODY_POJEDYNKU` w `silnik/pojedynek.js`. Najważniejsze:

| Kod | Poziom | Znaczenie |
| --- | --- | --- |
| `zadanie_bez_podstawy` | 1 | Żądanie nie ma reguły ani zarzutu, z którego wynika |
| `przeslanka_bez_faktu` | 1 | Przesłanka powołanej reguły nie ma twierdzenia |
| `fakt_bez_oparcia` | 1 | Twierdzenie nie ma dowodu ani innego oparcia |
| `nie_obala` | 1 | Po uwzględnieniu wszystkich zarzutów zwalczane rozstrzygnięcie nadal stoi |
| `chybiony` | 1 | Zarzut nie trafia w nic, na czym stoi zwalczane rozstrzygnięcie |
| `sprzecznosc` | 1 | Wykluczające się twierdzenia służą żądaniom, które nie są ewentualne |
| `kwota_niezgodna`, `odsetki_przed_wymagalnoscia` | 1 | Kwota albo początek odsetek nie zgadza się z uzasadnieniem (liczy kod) |
| `osoba_niezgodna`, `wniosek_bez_zarzutu` | 1 | Żądanie wobec innej osoby niż wynika z reguły; wniosek apelacji bez zarzutu, który go uzasadnia |
| `przeslanka_pominieta` | 2 | Reguła nie ma przesłanki, którą ma przepis |
| `brak_dowodu`, `dowod_przez_domniemanie` | 3 | Dowód obciąża autora, a pismo go nie wskazuje |
| `przedawnienie_uplynelo` | 3 | Termin przedawnienia upłynął i pismo nie uprzedza zarzutu |
| `sprzecznosc_z_wlasnym_pismem` | pojedynek | Twierdzenie przeczy własnemu wcześniejszemu pismu |
| `zmiana_stanowiska` | pojedynek | Strona zmienia wcześniejsze stanowisko; bez dowodu ostrzeżenie, z dowodem uwaga |
| `sprzeczne_z_faktem` | pojedynek | Twierdzenie przeczy faktowi bezspornemu albo wynikającemu z dokumentu |
| `zarzut_bez_odpowiedzi` | pojedynek | Zarzut trafia w żądanie strony, a jej kolejne pismo na niego nie odpowiada |
| `dowod_spoza_akt` | pojedynek | Dowód wskazuje dokument, którego nie ma w aktach |

Stan żądania: `zamkniete`, `otwarte`, `zalezy_od_oceny`, `niezweryfikowane`. Zarzuty pisma są liczone na korzyść autora: solver zakłada, że każdy jest skuteczny. Usterka `nie_obala` znaczy więc, że żądanie nie wynika nawet przy tym założeniu.

## Czego jeszcze nie ma

- **Próby na prawdziwym modelu.** Rozbiór i porównanie z samym modelem są przetestowane na odpowiedziach zapisanych w testach. Nie było jeszcze przebiegu z Bielikiem ani z modelem zewnętrznym na prawdziwym piśmie.
- **Zatwierdzenia biblioteki przez prawnika.** Obie podstawy (wynagrodzenie za roboty budowlane, zapłata z umowy) mają status „niezweryfikowana”, więc wyniki poziomu 2 i 3 są oznaczone jako oparte na niezatwierdzonym wzorcu.
- Poziomów 2 i 3 dla innych podstaw niż dwie z biblioteki. Pojedynek uruchamia je dla każdego pisma osobno, nie na całej wymianie.
- Porównania treści artykułu z tym, co pismo o nim twierdzi.
- Wykrywania sprzeczności w samym tekście: sprzeczne twierdzenia musi oznaczyć rozbiór polem `wyklucza`.
- Kontroli formalnych poza pozwem, apelacją, zażaleniem i ogólnym pismem procesowym w sprawie cywilnej.
- Dat faktów jako daty zdarzenia dla brzmienia przepisu w pojedynku.

Decyzje i wątpliwości do rozstrzygnięcia przez prawnika są zebrane w notatkach modułów: [docs/notatki/](docs/notatki/).

## Układ repozytorium

```
silnik/        reguły clingo (poziom1–3.lp, pojedynek.lp) i kod, który je uruchamia
biblioteka/    podstawy prawne dla poziomu 2 i 3 (przesłanki, zarzuty, ciężar dowodu)
rozbior/       klient modelu, polecenie, rozbiór z pętlą poprawek, anonimizacja, porównanie z samym modelem
sprawa/        sprawa z pismami i stanem faktycznym, odwołania między pismami, mapa sporu
prawo/         kontrola powołań, stan tekstu jednolitego, brzmienie na dzień, klient API ELI, odczyt HTML i PDF
formalne/      elementy pisma, opłaty, terminy, kalendarz
schemat/       schematy JSON rozbioru i metryki
przyklady/     rozbiory, typy pism, sprawy do pojedynku
web/, index.html, sw.js, manifest.webmanifest   aplikacja
test/          testy (node --test)
vendor/        clingo-wasm i pdf.js dla przeglądarki
third_party/   materiały źródłowe z innych repozytoriów, z licencjami
narzedzia/     serwer lokalny, vendor, lista plików offline, test aplikacji, jakość powiązań
docs/          opis projektu, typy pism, notatki modułów
```

## Kod z innych repozytoriów

Lista tego, co zostało pobrane, przeniesione i pominięte, z licencjami: [ZRODLA.md](ZRODLA.md).

## Zastrzeżenie

Wynik jest pomocą dla prawnika, nie poradą prawną. „Zamknięte” znaczy: w przyjętym rozbiorze żądanie wynika z powołanych reguł i faktów. Nie znaczy, że pismo jest zasadne ani że sąd je uwzględni. Raport pojedynku nie mówi, kto wygra: mówi, co w wymianie pism zostało bez odpowiedzi i bez dowodu.

## Licencja

Wszelkie prawa zastrzeżone: [LICENSE](LICENSE). Repozytorium jest publiczne tylko do wglądu; kopiowanie, używanie, zmienianie i rozpowszechnianie projektu wymaga zgody właściciela. Składniki z innych repozytoriów zachowują swoje licencje ([ZRODLA.md](ZRODLA.md)).
