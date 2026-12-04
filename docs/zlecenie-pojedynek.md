# Zlecenie: pojedynek pism

Stan na 4 grudnia 2026. Dokument jest zleceniem dla modelu, który poprowadzi pracę pięciu agentów. Zakłada, że gałąź `aplikacja` jest już złożona z pięciu strumieni (przepisy, rozbiór, silnik, kontrole formalne, aplikacja) i scalona do `main`.

## Cel

Solverito sprawdza dziś jedno pismo. Po tej pracy ma prowadzić całą sprawę: stan faktyczny i kolejne pisma obu stron. Po dodaniu każdego pisma użytkownik dostaje raport: co pismo robi z wcześniejszymi pismami, jakie ma wady i na co trzeba odpowiedzieć.

Użytkownik jest prawnikiem. Wrzuca swój pozew, potem odpowiedź przeciwnika, potem swoją replikę. Nie chce sam zestawiać pism zdanie po zdaniu.

## Co ma dostać użytkownik

Po dodaniu pisma przeciwnika raport ma pięć części:

1. **Odpowiedzi na moje twierdzenia.** Każde moje twierdzenie ma jeden ze stanów: przyznane, zaprzeczone, przemilczane.
2. **Zarzuty przeciwnika.** Każdy zarzut: czy ma podstawę w faktach i dowodach, czy trafia w coś, na czym stoi moje żądanie, czy jest sprzeczny z wcześniejszym pismem przeciwnika albo z dokumentem w aktach.
3. **Wady pisma przeciwnika.** Te same kontrole co dla pojedynczego pisma, uruchomione na jego piśmie.
4. **Stan sporu po tym piśmie.** Każde żądanie obu stron: czy nadal wynika, co się zmieniło względem poprzedniej rundy i dlaczego.
5. **Do odpowiedzi.** Lista punktów do mojego następnego pisma, każdy z propozycją, co uzupełnić.

Po dodaniu mojego pisma raport jest lustrzany: co przeciwnik może z nim zrobić i czego nie domknąłem przed wysłaniem.

## Zasady, które obowiązują

- Podział ról zostaje: model tłumaczy, prawnik zatwierdza, solver rozstrzyga. Usterki i propozycje poprawek buduje kod, nie model.
- Stan faktyczny jest wersją użytkownika, nie prawdą. Aplikacja nie rozstrzyga, kto ma rację co do faktów.
- Stany są strukturalne. Wolno pisać „zaprzeczone”, „przemilczane”, „bez odpowiedzi”, „sprzeczne z dokumentem”. Nie wolno pisać „obalone”, „nieprawdziwe”, „przegrane”.
- Skutki procesowe przemilczenia i ocena dowodów zostają przy sądzie. Raport oznacza je jako ocenę.
- Prawo wyłącznie z API Sejmu, każda nowa reguła ze statusem „niezweryfikowana”.
- Domyślnie model lokalny (Ollama). Przy dostawcy zewnętrznym do modelu trafia tylko tekst po anonimizacji, z jedną mapą znaczników dla całej sprawy.
- Zgodność wstecz: sprawdzanie pojedynczego pisma działa jak dotąd, wszystkie istniejące testy przechodzą.

## Jak to ułożyć

### Sprawa

Nowy plik `schemat/sprawa.schema.json`.

| Pole | Zawartość |
| --- | --- |
| `strony` | Moja strona i przeciwnik, z rolami procesowymi |
| `stanFaktyczny.fakty` | Lista faktów: treść, data, status (`bezsporny`, `moja_wersja`, `sporny`), dokumenty, które go wspierają |
| `dowody` | Dokumenty w aktach: tytuł, tekst, kto je złożył |
| `pisma` | Lista w kolejności: strona (`moja`, `przeciwnik`, `sad`), typ, data, tekst, rozbiór, zatwierdzenia |
| `powiazania` | Relacje między węzłami różnych pism, każda ze statusem zatwierdzenia |

Każde pismo ma własny rozbiór w obecnym schemacie. Identyfikatory węzłów dostają przedrostek pisma, żeby były unikalne w sprawie.

### Mapa sporu

Mapa sporu to jeden graf złożony z zatwierdzonych rozbiorów, faktów i powiązań. Powiązanie ma rodzaj: `zaprzecza`, `przyznaje`, `atakuje`, `odpowiada_na`, `powtarza`, `zmienia`. Powiązania proponuje model, zatwierdza prawnik.

Silnik już przyjmuje jedno pismo sprawdzane i dokumenty z rolą `wlasne`, `przeciwnik`, `sad`, `zalacznik`. Sprawdzenie pisma numer N z perspektywy jego autora da się więc zbudować z mapy bez zmiany silnika: pismo N jako sprawdzane, wcześniejsze pisma jako dokumenty z rolą liczoną względem autora.

### Nowe w silniku

Jedna rzecz wymaga nowej logiki. Dzisiejszy silnik zakłada, że każdy atak sprawdzanego pisma jest skuteczny. W pojedynku atak może dostać odpowiedź w następnym piśmie, więc potrzebna jest ocena całej wymiany.

- Nowy plik `silnik/pojedynek.lp`: ataki na ataki i przywracanie węzła po odparciu ataku. Semantyka ostrożna (ugruntowana): węzeł trzyma się tylko wtedy, gdy każdy atak na niego został odparty.
- Stan twierdzenia: `przyznane`, `przemilczane`, `zaprzeczone`, `zaprzeczone_i_podtrzymane`.
- Stan zarzutu: `bez_podstawy`, `chybiony`, `bez_odpowiedzi`, `odparty`.
- Kontrole między pismami: sprzeczność z własnym wcześniejszym pismem, zmiana stanowiska, twierdzenie sprzeczne z faktem bezspornym, fakt ze stanu faktycznego, który wspiera moje żądanie, a nie został użyty, dowód powołany, którego nie ma w aktach.
- Ciężar dowodu po zaprzeczeniu: zaprzeczone twierdzenie bez dowodu autora to usterka autora.
- Różnica między rundami: co zmieniło się po ostatnim piśmie.
- Każda usterka ma pole `poprawka`.
- Test dwunastu typów pism (`docs/typy-pism.md`) wskazał dwa braki, które ta sama logika ma usunąć: silnik nie ocenia ataków przeciwnika, więc odpowiedź na apelację wychodzi jako zarzuty chybione, oraz warunków dopuszczalności środka zaskarżenia nie da się połączyć z zasadnością przez „i”.

### Rozbiór z kontekstem

- Model rozkłada nowe pismo, mając listę zatwierdzonych węzłów wcześniejszych pism (identyfikator i treść). Ma wskazywać istniejące węzły zamiast tworzyć je drugi raz.
- Osobny krok proponuje powiązania. Każde ma cytat z nowego pisma i identyfikator węzła, do którego się odnosi. Kod sprawdza cytat i istnienie węzła, tak jak dziś sprawdza cytaty w rozbiorze.
- Stan faktyczny: użytkownik wpisuje go albo model wyciąga fakty z opisu i dokumentów, a użytkownik je zatwierdza i nadaje status.
- Anonimizacja całej sprawy przez `anonimizujWiele`, z jedną mapą znaczników.

### Stan prawny

- Daty faktów ze stanu faktycznego zasilają `brzmienieNaDzien`: artykuł jest sprawdzany w brzmieniu z dnia zdarzenia.
- Reguła powołana przez przeciwnika jest porównywana z wzorcem z `biblioteka/`, tak samo jak reguła autora.

## Podział na pięciu agentów

| Agent | Zakres | Główne pliki |
| --- | --- | --- |
| 1. Sprawa | Schemat sprawy, składanie mapy sporu, identyfikatory, zapis i odczyt pliku sprawy, przeniesienie dotychczasowego stanu jednej sprawy | `sprawa/`, `schemat/sprawa.schema.json` |
| 2. Rozbiór | Rozbiór z kontekstem, proponowanie i sprawdzanie powiązań, wyciąganie faktów, anonimizacja całej sprawy | `rozbior/` |
| 3. Silnik | `pojedynek.lp`, stany, kontrole między pismami, różnica między rundami, poprawki | `silnik/` |
| 4. Aplikacja | Ekran sprawy z osią pism, stan faktyczny, zatwierdzanie powiązań, raport pojedynku, eksport | `web/`, `index.html`, `sw.js` |
| 5. Sprawa wzorcowa | Pełna zmyślona sprawa, testy od tekstu do raportu, pomiar jakości powiązań, dokumentacja | `przyklady/sprawa/`, `test/`, `docs/` |

Kolejność:

1. Prowadzący sam ustala i zapisuje w `docs/notatki/kontrakty-pojedynek.md` kształt sprawy, mapy, powiązań i wyniku. Dopiero potem uruchamia agentów.
2. Agenci 1, 2, 3 i 5 pracują równolegle według kontraktów. Agent 4 buduje ekran na danych sprawy wzorcowej.
3. Prowadzący scala, podpina moduły w `web/moduly.js`, uruchamia całość.

Sprawa wzorcowa (agent 5): pozew podwykonawcy o zapłatę, odpowiedź na pozew, replika, stan faktyczny z ośmioma do dwunastu faktów i trzy dokumenty. Teksty pism po polsku, bez danych osób, z ręcznie zrobionymi rozbiorami i powiązaniami jako wzorcem. W sprawę są wpisane celowe wady: przemilczane twierdzenie, zarzut bez podstawy, sprzeczność z własnym pismem, twierdzenie sprzeczne z dokumentem.

## Po czym poznać, że gotowe

- Sprawa wzorcowa przechodzi od trzech tekstów do trzech raportów, a każda wpisana celowo wada jest w raporcie.
- Raport po odpowiedzi na pozew zawiera wszystkie pięć części.
- Dodanie trzeciego pisma nie wymaga ponownego zatwierdzania dwóch pierwszych.
- Żadne powiązanie nie trafia do silnika bez zatwierdzenia albo bez sprawdzonego cytatu.
- Stan sprawy przeżywa zamknięcie aplikacji; sprawę da się zapisać do pliku i wczytać.
- Aplikacja działa na telefonie (390 px) i offline, poza krokami wymagającymi modelu i API Sejmu.
- `npm test` przechodzi, a testy sprzed tej pracy nie zostały osłabione.
- Dokumentacja mówi wprost, co sprawdzono na atrapie modelu, a co z prawdziwym modelem.

## Poza zakresem

- Ocena wiarygodności dowodów i przewidywanie wyniku sprawy.
- Pisanie pism za użytkownika. Raport mówi, co uzupełnić, nie formułuje treści.
- Więcej niż dwie strony sporu, interwenienci, połączone sprawy.
- Automatyczne pobieranie pism z portalu sądowego.

## Ryzyka

- **Powiązania.** Model najłatwiej pomyli się w tym, które zdanie odpowiada na które. Dlatego powiązania mają cytat, kontrolę kodem i zatwierdzenie.
- **Rozmiar.** Trzy pisma i wyrok mogą nie zmieścić się w oknie małego modelu lokalnego. Agent 2 ma przewidzieć pracę po kawałku: nowe pismo plus sama lista węzłów, bez pełnych tekstów wcześniejszych pism.
- **Zaufanie do stanów.** „Przemilczane” jest prawdziwe tylko wtedy, gdy rozbiór pisma przeciwnika jest kompletny. Raport ma to mówić przy tej części.

## Uwagi techniczne dla prowadzącego

- Parametr izolacji agentów jest w tym środowisku zablokowany. Każdemu agentowi trzeba ręcznie utworzyć kopię roboczą (`git worktree add -b agent/<nazwa> /home/claude/wt/<nazwa> <gałąź>`), uruchomić w niej `npm ci` i podać katalog w zleceniu.
- Agenci nie wypychają niczego. Prowadzący scala gałęzie lokalnie, wypycha jedną gałąź i wystawia pull request przez `gh api repos/.../pulls`.
- Scalenie pull requesta do `main` jest zablokowane dla modelu. Robi je użytkownik przyciskiem na GitHubie.
- API Sejmu zwraca 503 przy częstych zapytaniach: przerwy co najmniej 2 sekundy, odpowiedzi potrzebne do testów zapisywać jako dane testowe.
- Node w tym środowisku ma sieć tylko z `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=$HOME/.ccr/ca-bundle.crt`. Przeglądarka testowa nie ma sieci; zapytania trzeba przechwytywać.
- Każdy agent zapisuje propozycje zmian w cudzych plikach i listę rzeczy do weryfikacji przez prawnika w `docs/notatki/`.

## Decyzje dla użytkownika przed startem

1. Czy stan faktyczny wpisujesz sam, czy model ma go wyciągać z dokumentów do Twojego zatwierdzenia. Zlecenie zakłada obie drogi.
2. Czy raport ma być zawsze z Twojej perspektywy, czy ma dać się przełączyć na perspektywę przeciwnika. Zlecenie zakłada przełącznik.
3. Na której prawdziwej sprawie przetestować pojedynek po sprawie wzorcowej.

## Jak uruchomić

Po scaleniu gałęzi `aplikacja` wystarczy polecenie: „Wykonaj `docs/zlecenie-pojedynek.md`, użyj pięciu agentów”.
