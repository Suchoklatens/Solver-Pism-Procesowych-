# Sprawa wzorcowa, sprawa z orzeczenia i testy od plików do raportu (agent 5)

Notatka gałęzi `agent/wzorcowa`, 4 grudnia 2026 r. Kontrakt: [kontrakty-pojedynek.md](kontrakty-pojedynek.md).

## Co jest

| Plik | Zawartość |
| --- | --- |
| `przyklady/sprawa/wzorcowa/` | Zmyślona sprawa: podwykonawca przeciw generalnemu wykonawcy o 102 000 zł. 3 dokumenty, 11 faktów (1 niezatwierdzony), pozew, odpowiedź, replika z pełnym tekstem i ręcznym rozbiorem, `oczekiwania.json` dla trzech rund i obu perspektyw, README z listą 8 wad |
| `przyklady/sprawa/z-orzeczenia/` | Sprawa odtworzona z wyroku SR w Bydgoszczy z 31.01.2022 r., VIII GC 1396/21 (SAOS 461561). Pisma to dosłowne fragmenty uzasadnienia, oznaczone jako odtworzone. 12 faktów z ustaleń, oczekiwania z listą `ocena_sadu` (gdzie sąd ocenił inaczej niż logika pism) |
| `przyklady/sprawa/generatory/` | Generatory `sprawa.json` (pozycje cytatów liczy kod; cytat musi wystąpić w tekście dokładnie raz) i `oczekiwania.json` sprawy z orzeczenia |
| `test/fixtures/pojedynek-wzorcowa/wyrok-viii-gc-1396-21.txt` | Tekst wyroku z SAOS bez składu sądu i podpisu |
| `test/fixtures/pojedynek-wzorcowa/porownaj.js` | Porównanie `RaportRundy` z oczekiwaniami: różnice twarde i miękkie, czytelne („element: oczekiwano X, otrzymano Y; dlaczego: …”) |
| `test/pojedynek-wzorcowa.test.js` | 22 testy, niżej |
| `narzedzia/jakosc-powiazan.js` | Precyzja, czułość, F1 i lista różnic odwołań zewnętrznych: rozbiór modelu wobec wzorcowego, pismo po piśmie i łącznie; CLI |

Przepisy w pismach sprawdzone w API Sejmu 2026-12-04: KC art. 6, 483 § 1, 484, 498 § 1, 499, 647 (Dz.U. 2026 poz. 795); ustawa o prawie autorskim art. 4 (Dz.U. 2025 poz. 24; nowelizacja DU/2026/1296 zmienia w niej tylko art. 22^1 ust. 3, sprawdzone w tekście nowelizacji; DU/2026/1477 nie wymienia artykułu, treści nie czytano).

Sprawę z orzeczenia wybrałem spośród kilkunastu wyroków z SAOS (profil: długość, czy uzasadnienie streszcza odpowiedź i replikę, czy ustalenia mają dowody). Odrzucone m.in.: VI GC 301/20 SO w Rzeszowie (replika tylko „podtrzymali stanowisko”), VII GC 57/25 SO w Kielcach (nadzór inwestorski), VIII GC 174/20 SO w Szczecinie (odstąpienie od umowy, bardzo długi). Szczegóły w `przyklady/sprawa/z-orzeczenia/README.md`.

## Testy

Bez modułów innych agentów (stan tej gałęzi): 15 przechodzi, 7 pominiętych przez `t.skip` z komunikatem:

- schemat sprawy (2; brak `schemat/sprawa.schema.json`),
- `waliduj(…, { zewnetrzne })` (2; opcja wykrywana próbą, nie po liczbie parametrów),
- `walidujSprawe` → `zbudujMape` → `sprawdzMape` dla każdej rundy i porównanie z oczekiwaniami (2),
- `rozbierzWSprawie` (z `rozbior/w-sprawie.js`) z atrapą modelu zwracającą ręczne rozbiory, dla obu spraw (1).

Zawsze działają: kontrakt sprawy własnym kodem (kształt, identyfikatory, cytaty i pozycje faktów i węzłów, odwołania zewnętrzne: pole dozwolone, cel istnieje, jest wcześniejszy, rodzaj celu, `powtarza` i `zmienia` tylko do własnej strony, brak odwołań do niezatwierdzonych faktów), schemat pisma dla każdego rozbioru (pola silnika pojedynku usuwane, jeśli schemat ich nie ma), `silnik/walidacja.js` z zaślepkami węzłów zewnętrznych, spójność oczekiwań ze sprawą, pokrycie wad celowych, samo porównanie raportu (raport z oczekiwań daje zero różnic; zepsuty raport daje oczekiwane komunikaty) i narzędzie jakości powiązań na danych zmyślonych.

Pliki `.js` w `test/` uruchamia `node --test` (wzorzec `**/test/**/*.js`), dlatego generatory leżą w `przyklady/sprawa/generatory/`. `porownaj.js` w fixtures nie ma efektów ubocznych (liczy się jako jeden pusty plik testowy).

## Próba scalenia (na kopii w /tmp, bez zmian w repozytorium)

Złożyłem `git archive agent/pojedynek-silnik` (zawiera już `sprawa/` i `rozbior/w-sprawie.js`) z plikami tej gałęzi i uruchomiłem `test/pojedynek-wzorcowa.test.js`: 20 przechodzi, 2 nie.

1. **Wzorcowa, runda p3, dwie twarde różnice, obie z `zmienia`:**
   - brak `zmiana_stanowiska` dla p3__t3 → p1__t5. Silnik zgłasza zmianę tylko wtedy, gdy twierdzenie z `zmienia` nie ma oparcia. Replika ma dowód (e-mail), ale nie wyjaśnia, dlaczego pozew mówił o poleceniu ustnym. Kontrakt mówi „bez wyjaśnienia”, nie „bez dowodu”. Wzorzec zostaje przy kontrakcie; decyzja dla prowadzącego.
   - p1__t5 znika z `moja.odpowiedzi` (silnik: „odstąpione twierdzenie nie liczy się dalej”). Wzorzec oczekuje `zaprzeczone_i_podtrzymane` albo `zaprzeczone`: twierdzenie z pozwu nadal jest w aktach i nadal jest zaprzeczone. Razem z poprzednim punktem raport nie pokazuje dziś zmiany stanowiska powoda w ogóle.
2. **`rozbierzWSprawie` z atrapą odrzuca `oparcie.wskazuje`** („pole nieznane w schemacie”): tabela kształtu w `rozbior/ksztalt.js` nie zna pola, które dodał silnik pojedynku (agent 3 opisał to w swojej notatce). Po usunięciu `wskazuje` wszystkie 6 pism obu spraw przechodzi za pierwszą próbą, a odwołania zewnętrzne wychodzą identyczne z wzorcem.

Sprawa z orzeczenia przechodzi w całości. Różnice miękkie (do przejrzenia, nie przerywają testu): punkty `doOdpowiedzi` mają inną szczegółowość niż wzorzec (np. brak osobnego punktu dla zaprzeczeń p2__a1, p2__a2), a `roznica.zmienilo` nie zawiera zmian stanów twierdzeń i żądań w kształcie `{ wezel, bylo, jest }`.

## Niejasności w kontrakcie

1. **Kody kontroli między pismami** nie są w kontrakcie. Oczekiwania używają nazw opisowych i tabeli `aliasy_kodow` (wypełnionej kodami z `KODY_POJEDYNKU` agenta 3).
2. **Słownik stanu żądania** (`stanSporu[].stan`) i pola `zmiana` nie jest w kontrakcie. Przyjąłem słownik agenta 3: `wynika`, `nie_wynika`, `zalezy_od_oceny`; `nowe`, `bez_zmian`, `zmiana`.
3. **Stan twierdzenia, na które druga strona nie miała jeszcze okazji odpowiedzieć**: brak w kontrakcie. Wzorzec przyjmuje `przemilczane` albo brak elementu (silnik: brak elementu).
4. **Kiedy powstaje `zaprzeczone_bez_dowodu`**: od razu po zaprzeczeniu czy dopiero, gdy strona napisze kolejne pismo bez dowodu. Wzorzec: usterka opcjonalna przed kolejnym pismem strony, wymagana po nim (z orzeczenia: p1__t7 po p3). Dlatego wada nr 8 sprawy wzorcowej jest po p3 tylko punktem do odpowiedzi pozwanego.
5. **Czy zarzut, którego fakty nie mają dowodu, jest `bez_podstawy`**. Zlecenie mówi o „faktach i dowodach”, więc tak; w sprawie z orzeczenia daje to `bez_podstawy` dla prawie wszystkich zarzutów, bo streszczenie sądu nie podaje dowodów. Wzorzec akceptuje oba stany.
6. **Czy zaprzeczenie zarzutu (atak na atak) jest „zarzutem” w części `zarzuty` drugiej strony** (wzorcowa p3__a3). Wzorzec akceptuje obecność i brak.
7. **Powiązanie oparcia z dokumentem**: kontrakt wymaga kontroli „dowód wskazujący dokument, którego nie ma w aktach”, a schemat nie ma pola. Agent 3 dodał `oparcie.wskazuje`; dokument spoza akt trzeba wtedy nazwać identyfikatorem, którego w aktach nie ma (tak zrobiłem: `oswiadczenie-o-potraceniu`, `email-z-3-marca`).
8. **„Fakt, który spełniałby przesłankę, a strona go nie powołała”**: kontrakt nie mówi, skąd wiadomo, którą przesłankę spełnia fakt. Wzorzec tego nie ocenia (`fakt_niepowolany` opcjonalny).
9. **`rozbior.pismo.id`**: przyjąłem równe identyfikatorowi pisma w sprawie (`p1`); kontrakt tego nie mówi wprost.
10. **Rola dokumentów złożonych przez stronę**: przyjąłem `zalacznik` (`zlozyl: moja`); `sprawa/` domyślnie wylicza `wlasne`. Oba są dozwolone.

## Propozycje dla innych (nie zmieniałem ich plików)

- `rozbior/ksztalt.js`, `rozbior/prompt.js`: dodać `oparcie.wskazuje` i `regula.rola` (inaczej atrapa z rozbiorem wzorcowym nie przechodzi).
- `silnik/pojedynek.js`: `zmiana_stanowiska` także przy zmianie popartej dowodem, ale bez wyjaśnienia (np. pole `twierdzenie.wyjasnienie` albo osobny typ oparcia), oraz pozostawienie odstąpionego twierdzenia w `odpowiedziach` ze stanem i dopiskiem o zmianie.
- `silnik/pojedynek.js`: `roznica.zmienilo` także dla stanów twierdzeń i żądań, w kształcie z kontraktu `{ wezel, bylo, jest }`.
- `docs/notatki/kontrakty-pojedynek.md` (prowadzący): rozstrzygnąć punkty 1–8 z listy niejasności.
- `README.md`: wzmianka o `przyklady/sprawa/` i `narzedzia/jakosc-powiazan.js` w układzie repozytorium.

## Do weryfikacji przez prawnika

1. Teksty pism sprawy wzorcowej (zmyślone): czy wady wpisane celowo są tym, za co je uznaję, i czy w pismach nie ma wad niezamierzonych.
2. Oczekiwane stany w `przyklady/sprawa/wzorcowa/oczekiwania.json`, zwłaszcza potrącenie 1 800 zł jako zarzut odbierający całe żądanie (granica silnika bez kwot) i p1__t5 po replice.
3. Odtworzenie sprawy z orzeczenia: podział uzasadnienia na stanowiska stron, przypisanie dowodów z kart 17–32 do pozwu (wniosek z numeracji), lista `ocena_sadu`.
4. Czy uzasadnienie wyroku jest „urzędowym dokumentem” w rozumieniu art. 4 pkt 2 ustawy o prawie autorskim (to ocena, przepis nie wymienia wyroków) przed publikacją repozytorium z tekstem wyroku.
5. Ogólne zaprzeczenie w odpowiedzi na pozew („zaprzeczył jakoby istniały okoliczności uzasadniające uchylenie się”) rozbiór łączy tylko z twierdzeniem o błędzie (p1__t7); twierdzenie o wywołaniu błędu przez pozwanego (p1__t9) wychodzi jako przemilczane.
