# Moduł sprawy i mapa sporu (agent 1)

Stan na 4 grudnia 2026. Kontrakt: `docs/notatki/kontrakty-pojedynek.md`.

## Pliki

| Plik | Co robi |
| --- | --- |
| `schemat/sprawa.schema.json` | sprawa w wersji 3; rozbiór pisma przez `$ref` do `pismo.schema.json` |
| `sprawa/sprawa.js` | punkt wejścia: `nowaSprawa`, `dodajPismo`, `dodajDokument`, `dodajFakt`, `migruj`, `zapiszDoPliku`, `wczytajZPliku`; przekazuje dalej funkcje z pozostałych plików |
| `sprawa/stale.js` | listy wartości (strony, role, statusy faktu), wzorzec identyfikatora, nazwy zarezerwowane |
| `sprawa/odwolania.js` | identyfikatory globalne, tabela pól odwołań (`POLA_ODWOLAN`) |
| `sprawa/walidacja.js` | `walidujSprawe`, `sprawdzKsztaltSprawy` (kształt bez ajv, działa w przeglądarce) |
| `sprawa/mapa.js` | `zbudujMape`, `kontekstDlaPisma` |
| `sprawa/cli.js` | `waliduj`, `mapa [--do p2] [--wszystkie]`, `kontekst <pismo>`; przyjmuje plik sprawy albo surowy zapis aplikacji |
| `test/fixtures/sprawa/dwa-pisma.json` | zmyślona sprawa: pozew (p1) i odpowiedź (p2) z odwołaniami `p1__…` i `fakt__sf2`, 2 dokumenty, 3 fakty (sf3 niezatwierdzony) |

Moduły w `sprawa/` (poza `cli.js`) nie importują nic z `node:`; jedyna zależność to `silnik/walidacja.js`.

## Decyzje w ramach kontraktu

- **Identyfikator pisma, dokumentu i faktu**: `^[a-z][a-z0-9-]*(_[a-z0-9-]+)*$`, czyli jak w schemacie pisma, ale bez `__` i bez `_` na końcu. Dzięki temu `p1__t3` rozkłada się jednoznacznie. Lokalne id węzła z `__` jest błędem (`zly_identyfikator`), bo czytałoby się je jako odwołanie zewnętrzne.
- **Pisma i dokumenty mają wspólną przestrzeń nazw**: w rozbiorze (`rozbiorDlaPisma`) jedne i drugie stają się dokumentami. Zarezerwowane: `fakt` i `stan-faktyczny`, czyli id dokumentu z opisem stanu faktycznego w `web/stan.js`.
- `nowaSprawa()` zaczyna z pustą listą pism i `biezace: null` (w wersji 2 było jedno puste pismo). `dodajPismo` ustawia nowe pismo jako bieżące. Przyjmuje opcjonalnie `rozbior` i `zatwierdzenia`, a pól roboczych aplikacji nie dodaje (uzupełnia je aplikacja).
- `dodajDokument`: `rola` (rola w schemacie pisma) wyliczana z `zlozyl` (moja → wlasne, przeciwnik → przeciwnik, sad → sad, nieznany → zalacznik), chyba że podano ją wprost.
- `dodajFakt`: fakt od użytkownika (`zrodlo: 'uzytkownik'`, domyślnie) jest od razu zatwierdzony, fakt od modelu nie. Dokument z `fragment` trafia też do listy `dokumenty`. Identyfikator nadaje zawsze funkcja: podany `id` jest pomijany.
- Funkcje dodające rzucają `Error` przy złej stronie, statusie, źródle i przy pustej treści faktu.
- Fakt jako cel odwołania ma rodzaj `twierdzenie`, zarówno w zaślepkach, jak i w mapie `zewnetrzne`. Wolno go wskazać w `atak.cel`, `odeslanie.cel` i `twierdzenie.wyklucza`. Nie wolno w `spelnia` (tam z zewnątrz tylko `przeslanka`) ani w `powtarza`/`zmienia`.
- `powtarza` i `zmienia` muszą wskazywać twierdzenie **wcześniejszego pisma tej samej strony** (`zewnetrzne_cudze`). Kontrakt mówi o „własnym wcześniejszym twierdzeniu”, a silnik nie zna stron, więc pilnuje tego sprawa.
- `walidujSprawe` sprawdza też fakty: czy dokumenty z listy i z fragmentu są w aktach i czy cytat występuje w tekście dokumentu (białe znaki są normalizowane; `cytat_poza_dokumentem`).
- **Kody błędów odwołań zewnętrznych**: `zewnetrzne_nieistniejace` (pismo, węzeł, fakt albo zły kształt id), `zewnetrzne_pozniejsze` (pismo późniejsze albo to samo), `zewnetrzne_zly_rodzaj`, `zewnetrzne_niedozwolone` (pole nie przyjmuje odwołań zewnętrznych: `ewentualne_wobec`, `skutek`, `przeslanki`, `wspiera`, `dotyczy`), `zewnetrzne_cudze`. Oprócz nich: `wezel_spoza_pisma`, `zarezerwowany_identyfikator`, `powtorzony_identyfikator`, `zle_odwolanie`, `cytat_poza_dokumentem`, `zly_ksztalt`, a także kody silnika z polem `pismo`. Błędy faktów mają dodatkowe pole `fakt`.
- **Mapa**: `kolejnosc` liczona od 1. `pominiete[]` ma oprócz `{ id, powod }` pole `opis`, a przy utracie celu także `pole` i `cel`. `powod` przyjmuje wartości `niezatwierdzony`, `brak_wymaganego_odwolania` albo `spoza_pisma` (węzeł z polem `dokument` innym niż pismo, np. z rozbioru wersji 2). Puste listy odwołań po filtrze zostają jako `[]`. Odwołanie zewnętrzne do pisma, które nie jest wcześniejsze, mapa traktuje jak brak celu. Węzły są kopiowane głęboko (`structuredClone`), więc zmiana mapy nie zmienia sprawy. Pole `dokument` jest usuwane, a `pismo` i `strona` dopisywane.
- `kontekstDlaPisma` korzysta z `zbudujMape(..., { doPisma: poprzednie })`, więc węzły, które straciły wymagane odwołanie, też do niego nie trafiają. `pismoId = null` daje kontekst po wszystkich pismach (dla pisma, którego jeszcze nie dodano).
- **Plik sprawy** jest płaski: `{ format: 'solverito-sprawa', ...sprawa }`. `wczytajZPliku` wymaga pola `format`, zdejmuje je i przepuszcza dane przez `migruj` (plik ze starszym zapisem też się wczyta). `cli.js` przyjmuje dodatkowo surowy zapis bez `format`.

## Przeniesienie zapisu (migruj)

- Wersja 1 (płaska) → wersja 2 tak jak `uzupelnij` w `web/stan.js`, potem → 3.
- Wersja 2 → 3: pisma dostają id `p1`, `p2`, … w kolejności zapisu (z pominięciem id dokumentów). Stare id pism są przepisywane w `biezace`, w rozbiorach (`pismo.id`, `dokumenty[].id`, `wezly[].dokument`) i w kluczach `odniesienie.dokumenty`. Dokumenty zachowują id i dostają `zlozyl` wyliczone z roli. Puste `data` dokumentu zamienia się na `null`. Dochodzą `fakty: []` i `strony` z pustymi nazwami oraz `rola: null`. Pola robocze pism i `anonimizacja` zostają bez zmian.
- Rozbiór wersji 2 zawierający węzły innych dokumentów (model rozkładał je od nowa) **nie jest obcinany**, bo nic nie ginie. `walidujSprawe` zgłasza wtedy `wezel_spoza_pisma`, a mapa pomija te węzły (i kaskadowo ataki na nie). Aplikacja może zaproponować ponowny rozbiór w trybie sprawy.
- Zapis wersji 3 wraca uzupełniony o brakujące pola opcjonalne; `migruj` jest idempotentne. Zapis z wersją > 3 jest odrzucany.

## Walidacja rozbiorów: zaślepki do czasu opcji `zewnetrzne` w silniku

`walidujSprawe(sprawa, { tryb = 'auto' })`:

1. Własny kod w `sprawa/walidacja.js` zawsze sprawdza każde odwołanie zewnętrzne: czy istnieje, czy jest wcześniejsze, czy rodzaj celu jest dozwolony dla pola i czy pole w ogóle przyjmuje odwołania zewnętrzne (tabela `POLA_ODWOLAN` w `sprawa/odwolania.js`).
2. Potem każdy rozbiór idzie do `waliduj` z silnika:
   - **tryb `opcja`**: `waliduj(rozbior, { zewnetrzne })`, gdzie `zewnetrzne` to `Map<id globalne, rodzaj>` celów, które istnieją we wcześniejszych pismach, i faktów;
   - **tryb `zaslepki`**: `waliduj` na kopii rozbioru, w której te same cele dodano jako węzły-zaślepki odpowiedniego rodzaju w osobnym dokumencie (`zaslepka__dokument`, rola `przeciwnik`). Dzięki temu nie zadziała `atak_na_wlasny_wezel`, a `przeciw` widzi tezę „z innego dokumentu”. Błędy dotyczące samych zaślepek (np. `przeslanka_bez_reguly`, reguła bez skutku) są pomijane;
   - **tryb `auto`** (domyślny) sam sprawdza raz, na małym rozbiorze próbnym, czy `waliduj` przyjmuje opcję `zewnetrzne` (`silnikObslugujeZewnetrzne()`), i wybiera `opcja` albo `zaslepki`. **Po scaleniu gałęzi silnika przełączenie nastąpi samo**; nie trzeba niczego zmieniać. Gdyby prowadzący wolał przełącznik jawny, wystarczy w `walidujSprawe` zastąpić `tryb = 'auto'` przez `'opcja'`.
3. Żeby ten sam problem nie pojawił się dwa razy: odwołania zewnętrzne odrzucone w kroku 1 są usuwane z pól-list kopii przekazywanej do silnika. W polach pojedynczych pomijany jest błąd silnika `zle_odwolanie` tego węzła, którego opis wymienia nazwę pola. Zależy to od tego, czy komunikat silnika zawiera nazwę pola (dziś tak: „Pole cel wskazuje…”). Jeśli agent silnika zmieni format komunikatów, mogą wrócić podwójne błędy, ale tylko w trybie `opcja`.

Testy z dokładnymi listami błędów używają `tryb: 'zaslepki'`, więc nie zależą od tego, czy silnik ma już opcję. Testy w trybie `auto` sprawdzają tylko obecność oczekiwanego kodu i poprawność sprawy testowej.

## Testy

`test/sprawa.test.js`, `test/sprawa-walidacja.test.js`, `test/sprawa-mapa.test.js`, `test/sprawa-cli.test.js`: 35 testów. Migracja jest sprawdzana na zapisie wersji 2 zbudowanym funkcjami `nowaSprawa`/`nowePismo` z `web/stan.js` (z rozbiorem `przyklady/pozew.json`), przepuszczonym przez JSON. Kontrola kształtu w kodzie jest porównana z ajv na 20 przypadkach.

## Propozycje dla innych

- **Silnik (agent 3)**: w `waliduj(..., { zewnetrzne })` zostawić w komunikatach o polu początek „Pole <nazwa> …”; od tego zależy usuwanie podwójnych błędów (wyżej). Dopisać `powtarza` i `zmienia` do schematu pisma i do `walidacja.js` (cel: `twierdzenie`); sprawa sprawdza już, że wskazują twierdzenie własnej strony. W `rozbiorDlaPisma` fakty powinny dostać rodzaj `twierdzenie` (tak traktuje je walidacja sprawy), a ich id w mapie to `fakt__sfN`. `pominiete[].powod` ma wartości `niezatwierdzony`, `brak_wymaganego_odwolania` i `spoza_pisma`.
- **Aplikacja (agent 4)**: w `web/stan.js` `wczytajSprawe` → `uzupelnij` przyjmuje dziś wersję 1 i 2. Proponuję po odczycie wołać `migruj` z `sprawa/sprawa.js` i dopiero potem dokładać pola robocze (`nowePismo` jako wzór). Uwaga: po migracji pisma mają id `p1`, `p2`, …, a nie `pismo-…`, i `nowaSprawa` z modułu sprawy zaczyna bez pism. `dokumentyPowiazane` może zostać na czas przejścia, ale w trybie sprawy rozbiór dostaje `kontekstDlaPisma`, a nie pełne teksty. Nowy plik: `sprawa/*.js` dopisać do `PLIKI_OPCJONALNE` w `web/moduly.js`. Eksport i import pliku sprawy: `zapiszDoPliku` / `wczytajZPliku`.
- **Rozbiór (agent 2)**: `rozbior/ksztalt.js` nie zna nowszych pól schematu pisma (`od_kogo`, `zobowiazany`, `odpowiada`, `uprzedza`, `wzorzec`, `powtarza`, `zmienia` i innych). Moduł sprawy go nie używa. W rozbiorze w sprawie warto ustawiać `pismo.id` równe id pisma w sprawie (`p2`); walidacja tego nie wymaga. `wyciagnijFakty` może podawać fakty bez id, bo `dodajFakt` i tak nadaje własne.

## Do weryfikacji przez prawnika

- Czy fakt może być celem `twierdzenie.wyklucza` (twierdzenie sprzeczne z faktem ze stanu faktycznego), czy tylko `atak.cel` i `odeslanie.cel`.
- Czy `powtarza`/`zmienia` wobec twierdzenia **drugiej** strony mają sens (dziś: błąd `zewnetrzne_cudze`).
