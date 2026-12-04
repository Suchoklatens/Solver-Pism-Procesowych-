# Rozbiór pisma przez model językowy: notatki

Stan na 4 grudnia 2026 r., gałąź `agent/rozbior`.

## Najważniejsze zastrzeżenie

Nic w `rozbior/` nie było uruchomione przeciw prawdziwemu modelowi językowemu, bo przy pisaniu nie było klucza do żadnego dostawcy ani zainstalowanej Ollama. Wywołania modelu są sprawdzone na atrapie fetch, na atrapie klienta (kolejka gotowych odpowiedzi) i na lokalnym serwerze HTTP, który udaje API zgodne z OpenAI. Testy sprawdzają więc kod wokół modelu: zapytanie, obsługę błędów, wyjmowanie JSON, walidację, cytaty, pętlę naprawy, anonimizację. Nie mówią nic o tym, jak dobrze prawdziwy model rozkłada pisma, jak często trafia w schemat i w cytaty ani ile prób potrzebuje.

Moduły nie były też uruchomione w prawdziwej przeglądarce. Nie używają API Node (pilnuje tego test), a `DecompressionStream`, `Blob`, `Response` i `TextDecoder('windows-1250')` są w przeglądarkach i w Node 22, ale strona ich jeszcze nie woła.

## Model lokalny (Ollama) a dostawca zewnętrzny

Właściciel chce, żeby pismo nie wychodziło z jego komputera. Klient obsługuje więc na równi model uruchomiony lokalnie przez Ollama: `DOSTAWCY` w `rozbior/klient-modelu.js` ma pozycje `ollama` (`http://localhost:11434/v1`, bez klucza, domyślnie polski Bielik `SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M`), `groq`, `mistral-eu` i `wlasny`. W CLI: `SOLVERITO_DOSTAWCA=ollama` albo `mistral-eu`. Klucz jest opcjonalny: bez niego zapytanie idzie bez nagłówka `Authorization`; brak klucza jest błędem tylko dla dostawcy, który go wymaga (Groq, Mistral).

Uczciwie, krótko:
- **Model lokalny wymaga komputera** z zainstalowaną Ollama i pobranym modelem (`ollama pull SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M`, ok. 6,7 GB, komputer z ok. 16 GB pamięci). Na telefonie to nie zadziała, a strona otwarta na telefonie nie dosięgnie Ollamy na komputerze.
- **Bielik** to wybór właściciela projektu. Tag `Q4_K_M`, rozmiar 6,7 GB i okno 32 tys. tokenów sprawdziłem na https://ollama.com/SpeakLeash/bielik-11b-v3.1-instruct (4 grudnia 2026 r.); strona podaje też większe wersje (Q5_K_M 7,9 GB, Q6_K 9,2 GB, Q8_0 ok. 11–12 GB). Wymóg ok. 16 GB pamięci pochodzi od właściciela, nie ze strony modelu. Bielika nie uruchomiłem. Okno 32 tys. tokenów to ograniczenie dla długich pism; w sprawie model dostaje tylko listę węzłów wcześniejszych pism, nie ich teksty, a długie dokumenty czyta po kawałku.
- **Model lokalny tej wielkości może gorzej niż duże modele w chmurze** trzymać się schematu i dosłownych cytatów w polskim tekście prawniczym. Spodziewam się więcej prób poprawek. Pętla naprawy wyłapie błędy formalne, ale nie złe zrozumienie pisma.
- **Przy dostawcy zewnętrznym pismo trafia na jego serwer**, po anonimizacji. Anonimizacja nie łapie wszystkiego (lista niżej), więc przy Groq, Mistralu albo innym zewnętrznym dostawcy część danych może tam trafić.
- **Strona w przeglądarce a Ollama**: według dokumentacji (docs.ollama.com/faq) Ollama domyślnie przyjmuje zapytania ze stron z 127.0.0.1 i 0.0.0.0; inne adresy trzeba dopisać w `OLLAMA_ORIGINS` (lista po przecinku, `*` jako wieloznacznik) i uruchomić Ollama ponownie. Klient przy błędzie połączenia albo 403 z adresu lokalnego podaje to w komunikacie, razem ze sposobem ustawienia zmiennej na macOS, Linuksie i Windows. Nie sprawdziłem, czy przeglądarka wpuści zapytanie ze strony https do `http://localhost` (blokada treści mieszanej bywa różna w różnych przeglądarkach); to trzeba sprawdzić przy integracji ze stroną.

### Gemini (`gemini`), darmowe zastępstwo Mistrala (5 grudnia 2026 r.)

- **Powód**: od ok. 5 listopada 2026 r. darmowy plan Mistrala nie obejmuje API (zapytania kończą się błędem 402). Wcześniejsza informacja w tym projekcie, że plan Experiment jest darmowy, była nieaktualna.
- **Adres** `https://generativelanguage.googleapis.com/v1beta/openai`, model domyślny `gemini-3.8-flash` (oba z ai.google.dev/gemini-api/docs/openai). Przy pustym polu „Model” ustawienia biorą najnowszy `gemini-N-flash` z listy konta.
- **Sprawdzone**: zapytanie wstępne CORS z adresu strony aplikacji (zgoda), testy na atrapie. **Nie sprawdzone**: prawdziwe zapytanie z kluczem, limity konta, jakość rozbioru.
- **Limity**: Google nie publikuje ich w tabeli; są widoczne w AI Studio dla konta. Doniesienia z jesieni 2026 r. mówią o 20 do 1500 zapytań dziennie na model Flash.
- **Dane**: regulamin Gemini API stosuje zasady usługi płatnej do kont z EOG także przy darmowym limicie (bez ulepszania modeli na treści). Ten sam regulamin wymaga usługi płatnej, gdy aplikacja jest udostępniana użytkownikom w EOG; to ocenia właściciel.
- **Groq na darmowym koncie**: limit 8 tys. tokenów na minutę, a samo polecenie rozbioru ma ok. 14 tys. znaków, więc dłuższe pismo się nie zmieści (wyliczenie, bez próby).

### Mistral z przetwarzaniem w UE (`mistral-eu`)

Sprawdzone 4 grudnia 2026 r. w dokumentacji Mistrala i jednym zapytaniem bez klucza:

- **Adres** `https://api.eu.mistral.ai/v1` (docs.mistral.ai/inference/regional-inference): przetwarzanie zapytań w centrach danych w UE i EFTA, za 1,1 ceny standardowej. Dokumentacja zastrzega, że dane konta, klucze, rozliczenia i inne metadane mogą być przetwarzane poza UE, a endpoint regionalny nie obsługuje m.in. Agents, Batch i Files (rozbiór ich nie używa).
- **Zgodność z chat/completions**: dokumentacja pokazuje `POST https://api.eu.mistral.ai/v1/chat/completions` z nagłówkiem `Authorization: Bearer` i ciałem `{ model, messages }`, czyli kształt, którego używa klient. Opis endpointu (docs.mistral.ai/api/endpoint/chat) wymienia `response_format` z `{ "type": "json_object" }` (wymaga polecenia JSON w treści, które mamy), `temperature` i `reasoning_effort`. Klient nie wysyła `reasoning_effort` do modeli Mistrala.
- **Model domyślny** `mistral-large-latest` z przykładu curl dla endpointu UE w tej dokumentacji. Dokumentacja mówi, że dostępność modeli różni się między regionami; listy modeli w UE (`GET /v1/models`) nie sprawdziłem, bo wymaga klucza.
- **Trenowanie**: właściciel prosił o wpis „brak trenowania na danych z API”, ale pomoc Mistrala (help.mistral.ai, „Can I opt out of my input or output data being used for training?”) mówi, że dane z API i Studia mogą służyć do ulepszania modeli, a klient ma prawo to wyłączyć w panelu administracyjnym (Admin → Privacy, przełącznik „Data usage for improving our services”). Nie znalazłem, czy dla płatnego API jest to domyślnie wyłączone. W `uwagi` napisałem więc, że trzeba to wyłączyć przed użyciem, a nie że trenowania nie ma. **Do potwierdzenia przez właściciela w jego umowie i panelu.**
- **Brak przechowywania**: zero data retention (docs.mistral.ai/admin/monitor-comply/zero-data-retention) obejmuje m.in. `/v1/chat/completions`, jest dostępne w planie pay-as-you-go i włączane na wniosek do pomocy technicznej; Mistral rozpatruje wniosek i może odmówić. Bez ZDR treści zapytań mogą być przechowywane.
- **CORS (zapytanie prosto ze strony w przeglądarce)**: dokumentacja tego nie opisuje, więc sprawdziłem to wprost. Zapytanie wstępne `OPTIONS https://api.eu.mistral.ai/v1/chat/completions` z nagłówkiem `Origin` (strona https i `http://localhost:8080`) dostało 200 z `access-control-allow-origin: *`, `access-control-allow-headers: Authorization,Content-Type,…` i `access-control-allow-methods: …POST…`; `POST` bez klucza dostał 401 także z `access-control-allow-origin: *`. Z tych nagłówków wynika, że przeglądarka przepuści zapytanie ze strony z kluczem w nagłówku. Nie sprawdziłem tego w prawdziwej przeglądarce ani z prawdziwym kluczem, a Mistral może to zmienić bez zapowiedzi, bo nie jest to udokumentowane. Klucz trzymany w przeglądarce jest widoczny dla każdego, kto ma dostęp do tej przeglądarki.

## Pojedynek pism: rozbiór w sprawie, fakty, anonimizacja sprawy (agent 2)

Według `docs/notatki/kontrakty-pojedynek.md`. Wszystko sprawdzone tylko na atrapie modelu (`test/rozbior-sprawa.test.js`, testy CLI na lokalnym serwerze w `test/rozbior-cli.test.js`) i na własnej małej sprawie `test/fixtures/rozbior/sprawa/` (pozew, odpowiedź, replika, dwa dokumenty, trzy fakty; `zrob-sprawe.py` wytwarza `sprawa.json` i liczy pozycje cytatów faktów).

Funkcje:

- `rozbierzWSprawie({ tekst, pismo: { id, strona, typ }, kontekst, klientModelu, biblioteka, maxProb = 3, postep }) -> { rozbior, poprawny, bledy, proby, ostrzezenia }` (`rozbior/w-sprawie.js`). Model dostaje polecenie z sekcją PISMO W SPRAWIE i wiadomość z listą węzłów i faktów (id globalne, rodzaj, strona, pismo, treść) oraz tekstem nowego pisma; tekstów wcześniejszych pism i dokumentów nie dostaje. Polecenie uczy pięciu rozróżnień (zaprzeczenie, przyznanie, zarzut, powtórzenie, zmiana stanowiska) i mówi, że milczenie nie tworzy węzła; ma też przykład odpowiedzi na pozew, który test przepuszcza przez kontrole.
- `wyciagnijFakty({ dokumenty: [{ id, tytul, tekst }], klientModelu, maxProb = 3, postep }) -> { fakty, bledy, proby, ostrzezenia }` (`rozbior/fakty.js`).
- `anonimizujSprawe(sprawa, { nazwy }) -> { sprawa, mapa }` (`rozbior/anonimizacja.js`); `przywroc` działa na wyniku. Po rozbiorze: `przywroc`, potem `przypnijCytaty(rozbior, { [pismo.id]: oryginał })`; po faktach `przypnijFakty(fakty, dokumenty)`.
- CLI: `node rozbior/cli.js sprawa-rozbierz <sprawa.json> <id pisma> [--wyjscie plik]` i `node rozbior/cli.js fakty <sprawa.json> [--wyjscie plik]`; oba anonimizują sprawę domyślnie.

Co sprawdza kod w rozbiorze pisma w sprawie (błędy idą do pętli naprawy):

| Kod | Kiedy |
| --- | --- |
| `wezel_cudzy` | węzeł ma pole `dokument` (model rozkłada wcześniejsze pismo od nowa) |
| `zly_identyfikator_lokalny` | nowy węzeł ma w id „__” |
| `dokumenty_w_sprawie` | rozbiór ma niepustą listę `dokumenty` |
| `odwolanie_zewnetrzne_niedozwolone` | id globalne w polu spoza listy z kontraktu (np. `oparcie.wspiera`, `regula.skutek`) |
| `odwolanie_nieznane` | celu nie ma na liście (nie istnieje albo nie jest zatwierdzony) |
| `odwolanie_do_pozniejszego` | cel z pisma o numerze nie mniejszym niż to pismo (`p3__…` z `p2`) |
| `odwolanie_do_tego_pisma` | własny węzeł zapisany globalnie (`p2__a2` w `p2`) |
| `zly_rodzaj_celu` | rodzaj celu niedozwolony dla pola (tabela `POLA_ZEWNETRZNE` w `rozbior/prompt.js`) |
| `nie_wlasne_twierdzenie` | `powtarza` albo `zmienia` wskazuje twierdzenie drugiej strony |
| `atak_na_wlasne`, `przeciw_wlasnemu` | atak albo `przeciw` wskazuje węzeł tej samej strony |

Do tego to, co w `rozbierzPismo`: kształt, `waliduj` z silnika, pola biblioteki, cytaty (tylko z tekstu nowego pisma).

**`waliduj` z opcją `zewnetrzne` i bez niej.** Strumień silnika dopisuje `waliduj(rozbior, { zewnetrzne })`; w moim drzewie jej jeszcze nie ma. `walidujWSprawie` raz sprawdza na małym rozbiorze próbnym, czy `waliduj` przyjmuje opcję (odesłanie do `p1__t1` z mapą `{ p1__t1: 'twierdzenie' }` ma dać zero błędów). Jeśli tak, woła ją z mapą `id → rodzaj` całego kontekstu (fakty z rodzajem `fakt`). Jeśli nie, waliduje kopię rozbioru, do której dopisuje zaślepki: dla każdego wskazanego id z kontekstu węzeł tego rodzaju (fakt jako `twierdzenie`) w osobnym dokumencie `zaslepki-wczesniejszych-pism` z rolą `przeciwnik`, żeby `przeciw` i ataki wskazywały „inny dokument”. W obu trybach pomijam błędy dotyczące zaślepek oraz błędy `zle_odwolanie`, których opis zawiera id z „__”, bo odwołania zewnętrzne sprawdza `sprawdzOdwolaniaZewnetrzne` własnymi, dokładniejszymi komunikatami. To filtr po treści komunikatu; jeśli silnik zmieni kod albo treść tego błędu, trzeba go poprawić. Test sprawdza obie ścieżki (prawdziwy `waliduj` bez opcji i atrapa, która ją zna).

Fakty:

- Dokument dłuższy niż 12 000 znaków idzie po kawałku z zakładką 1500 znaków; koniec kawałka wypada na końcu akapitu, linii albo zdania, a początek nie w środku słowa. Polecenie każe pomijać fakty z niepełnego zdania na brzegu kawałka.
- Każdy cytat jest szukany w kawałku, a pozycje liczone w całym dokumencie. Fakt z cytatem spoza tekstu wraca do modelu; po wyczerpaniu prób odpada i trafia do `bledy` (z dokumentem i treścią), a nie do wyniku.
- Data zostaje tylko, gdy stoi w cytacie (rozpoznawane zapisy: 2025-04-10, 10.04.2025, 10/04/2025, 10 kwietnia 2025, 10 IV 2025). Inaczej wraca do modelu; po wyczerpaniu prób fakt zostaje bez daty, z ostrzeżeniem.
- Bez powtórzeń: w jednym dokumencie fakt o tej samej treści albo z cytatem nakładającym się co najmniej w połowie to ten sam fakt (zakładka). Ta sama treść z dwóch dokumentów to jeden fakt z dwoma dokumentami w `dokumenty`.

Anonimizacja sprawy maskuje jedną mapą: nazwę sprawy, nazwy stron (dopisywane do `nazwy`), opis stanu faktycznego, tytuły i teksty dokumentów, treści i cytaty faktów, teksty pism i w ich rozbiorach `tytul`, `osoby[].nazwa`, `tresc` i `fragment.cytat` węzłów. Identyfikatorów, dat, statusów i pozycji nie zmienia. Test: do modelu (rozbiór pozwu i fakty z umowy) nie trafia nazwisko w żadnej formie, nazwa firmy ani PESEL; po `przywroc` pozycje cytatów wskazują oryginał.

Odstępstwa i uzupełnienia wobec kontraktu:

1. Kontrakt wymienia pola, w których wolno odwołać się na zewnątrz, ale nie rodzaje celu. Przyjąłem (`POLA_ZEWNETRZNE`): `atak.cel` i `odeslanie.cel` dowolny węzeł albo fakt; `zadanie.przeciw` żądanie albo rozstrzygnięcie; `twierdzenie.wyklucza` twierdzenie albo fakt; `twierdzenie.powtarza` i `zmienia` własne twierdzenie; `twierdzenie.spelnia` przesłanka. Do tego trzy reguły spoza kontraktu: atak i `przeciw` nie wskazują węzła tej samej strony (zmianę stanowiska zapisuje się polem `zmienia`), a `powtarza`/`zmienia` wskazują tylko własne twierdzenie. **Do uzgodnienia z agentem 3**, żeby `waliduj(…, { zewnetrzne })` przyjmował to samo.
2. „Wcześniejsze” rozpoznaję po tym, że cel jest w kontekście, a przy celu spoza kontekstu po numerze pisma (`pN` według kolejności dodania z kontraktu). Inne identyfikatory pism nie dają komunikatu o piśmie późniejszym, tylko „nie ma na liście”.
3. Fakty w kontekście przyjmuję z id `sf1` albo `fakt__sf1`; model zawsze widzi `fakt__sf1`. Zaślepki i mapa dla `waliduj` dają faktom rodzaj `fakt` (kontrakt nie mówi, jaki).
4. `rozbierzWSprawie` ustawia `rozbior.pismo.id` na id pisma ze sprawy (z ostrzeżeniem, gdy model podał inne); ma też opcjonalny parametr `waliduj` do testów.
5. `wyciagnijFakty`: `maxProb` liczy zapytania na jeden kawałek dokumentu, nie na całość; wynik ma dodatkowe `ostrzezenia`; `bledy` mają kształt `{ kod, opis, dokument, fakt? }`; parametry dodatkowe `numerOd` (pierwszy numer `sfN`, gdy sprawa ma już fakty), `maxZnakow`, `zakladka`.
6. `kontekstZastepczy(sprawa, pismoId)` w `rozbior/w-sprawie.js` robi to, co ma robić `kontekstDlaPisma` agenta 1 (zatwierdzone węzły pism dodanych wcześniej i zatwierdzone fakty). CLI woła `kontekstDlaPisma` z `sprawa/sprawa.js`, jeśli ten moduł jest w drzewie, a zastępczą wersję tylko wtedy, gdy go nie ma. Aplikacja powinna wołać `kontekstDlaPisma`.
7. `rozbior/ksztalt.js` przyjmuje `twierdzenie.powtarza` i `zmienia`, zanim schemat je dostanie (`POLA_POJEDYNKU`); test kształtu dopuszcza tylko te dwa pola ponad schemat. W zwykłym `rozbierzPismo` ich wypełnienie jest błędem `pole_bez_sprawy`.
8. „Osobny krok proponujący powiązania” ze zlecenia nie jest osobną funkcją: odwołania zewnętrzne powstają w samym rozbiorze, każde z cytatem z nowego pisma (cytat węzła, który się odwołuje) i sprawdzonym celem. Zatwierdzanie zostaje w aplikacji (`pismo.zatwierdzenia`).

## Nowe pola schematu i biblioteka podstaw prawnych

Po scaleniu ze strumieniem silnika schemat ma pola opcjonalne: `pismo.data_wniesienia`, `osoby`, w żądaniu `od_kogo`, `odsetki_od`, `data_wymagalnosci`, `wniosek` (i daty w `skladniki[]`), w regule `zobowiazany` i `wzorzec`, w przesłance `odpowiada`, w twierdzeniu `zobowiazany`, `data_wymagalnosci`, `data_oddania`, `uprzedza`, w ataku `uzasadnia` i `podstawa_uchylenia`. `rozbior/ksztalt.js` i polecenie w `rozbior/prompt.js` znają je wszystkie; testy porównują obie tabele ze schematem, więc następne pole dodane do schematu znów je wywróci, zamiast przejść po cichu.

- **Model wypełnia te pola tylko wtedy, gdy wynikają wprost z tekstu** (zasada 10 polecenia): bez zgadywania i bez wyliczania dat. Datę zapisuje tylko, gdy pismo podaje pełny dzień. Tego, czy prawdziwy model się do tego stosuje, nie sprawdziłem; kod wyłapuje tylko datę, której nie ma w kalendarzu, i osobę spoza listy `osoby`.
- **`pismo.data_wniesienia`**: polecenie każe ją wpisać tylko, gdy tekst wprost podaje dzień wniesienia. Data sporządzenia w nagłówku to nie dzień wniesienia, więc model ma jej nie przepisywać. W praktyce to pole zostanie puste i powinien je uzupełnić prawnik na ekranie zatwierdzania; od niego zależy liczenie przedawnienia.
- **`rozbierzPismo({ ..., biblioteka })`**: nowy parametr opcjonalny, obiekt `biblioteka` z `wczytajZasoby()` (`silnik/przegladarka.js` albo `silnik/node.js`), czyli `{ indeks, podstawy: { id: podstawa } }`. Z nim polecenie zawiera listę wzorców (id, nazwa, przesłanki z id i treścią, zarzuty z id i nazwą), a model może wskazać `regula.wzorzec`, `przeslanka.odpowiada` i `twierdzenie.uprzedza` tylko spośród tych identyfikatorów. `rozbior/wzorce.js` sprawdza to kodem i odsyła błędy do pętli naprawy: `wzorzec_nieznany`, `przeslanka_wzorca_nieznana` (id musi być przesłanką wzorca tej reguły, do której przesłanka należy), `odpowiada_bez_wzorca`, `zarzut_wzorca_nieznany` (zarzut musi należeć do wzorca użytego w rozbiorze).
- **Bez `biblioteka`** polecenie każe tych trzech pól nie wypełniać, a ich wypełnienie jest błędem `pole_bez_biblioteki`, bo identyfikatora nie da się sprawdzić. Reszta działa jak wcześniej.
- **Czego kod nie sprawdza**: czy wskazany wzorzec rzeczywiście pasuje do reguły pisma i czy przesłanka pisma znaczy to samo co przesłanka wzorca. To jest tłumaczenie, które zatwierdza prawnik. Polecenie zabrania dopisywania regule przesłanek z wzorca, żeby brak wykrył solver (`przeslanka_pominieta`).
- Wzorce w bibliotece mają status `niezweryfikowana`; polecenie nie nazywa ich sprawdzonymi.
- CLI podaje bibliotekę domyślnie; `--bez-biblioteki` ją wyłącza. Lista wzorców wydłuża polecenie o około 2400 znaków przy dwóch podstawach i będzie rosła z biblioteką.

## Co jest

| Plik | Co robi |
| --- | --- |
| `rozbior/klient-modelu.js` | `utworzKlientaModelu`: czat w API zgodnym z OpenAI, domyślnie Groq i `openai/gpt-oss-120b`. Przeniesione z S-ucham (MIT, właściciel projektu): wywołanie, `retry-after` i „try again in …”, rozróżnienie limitu dziennego, ponowienie bez temperatury i `reasoning_effort` po błędzie 400, klucz tylko pod https albo localhost. Pominięte: łańcuch modeli zapasowych, własne odmierzanie tokenów na minutę. |
| `rozbior/prompt.js` | Polecenie systemowe: opis dziewięciu rodzajów węzłów pole w pole ze schematem, zasady (sam JSON, dosłowny cytat, bez dopisywania faktów, `ocena`, `status: "z_pisma"`, cudzy dokument z polem `dokument`, tekst jako dane, znaczniki anonimizacji), pięć schematów argumentu i jeden wzorcowy przykład (krótki pozew z celowo pozostawioną luką). |
| `rozbior/rozbierz.js` | `rozbierzPismo`: pętla zapytanie → JSON → kształt → `waliduj` → cytaty → odesłanie błędów. `wyjmijJson` znosi płotki i tekst dookoła. |
| `rozbior/ksztalt.js` | Kontrola kształtu według schematu bez ajv (ajv jest tylko w devDependencies); test porównuje ją z ajv na 55 przypadkach. Do tego porządki, które niczego nie dopisują do treści. |
| `rozbior/w-sprawie.js`, `rozbior/fakty.js` | Rozbiór pisma w sprawie z odwołaniami zewnętrznymi i wyciąganie faktów z dokumentów (pojedynek pism). |
| `rozbior/wzorce.js` | Lista wzorców z biblioteki do polecenia i kontrola, że `wzorzec`, `odpowiada`, `uprzedza` wskazują identyfikatory z biblioteki. |
| `rozbior/cytaty.js` | Przypięcie węzłów do tekstu: szukanie cytatu po normalizacji i wyliczenie `fragment.od`/`fragment.do` w oryginale. |
| `rozbior/anonimizacja.js` | `znajdzDane`, `kandydaciNaNazwy`, `anonimizuj`, `anonimizujWiele`, `przywroc`. |
| `rozbior/wczytaj.js`, `rozbior/zip.js` | `tekstZPliku`: .txt/.md, .docx (własny odczyt ZIP), .pdf (pdf.js z opcji). |
| `rozbior/sam-model.js` | `ocenSamymModelem` i `zestawienie` do testu „solver kontra sam model”. |
| `rozbior/node.js`, `rozbior/cli.js` | Wiersz poleceń: `rozbierz`, `anonimizuj`, `tekst`. |

Testy: `test/rozbior-*.test.js` (86 testów), dane w `test/fixtures/rozbior/` (apelacja i wyrok w wersji tekstowej, `pismo.docx` ze skryptem `zrob-docx.py`, który go wytwarza).

## Decyzje, które warto znać

- **`maxProb` to łączna liczba zapytań** do modelu (pierwsza próba i najwyżej `maxProb - 1` poprawek), a `proby` w wyniku to liczba wykonanych zapytań. Najlepsza wersja to ta, która jest obiektem i ma najmniej błędów; przy remisie późniejsza.
- **Błędy klienta modelu nie są łapane** w `rozbierzPismo`: 401, limit, brak sieci przerywają rozbiór wyjątkiem `BladModelu` z polskim komunikatem. Błędy rozbioru (schemat, odwołania, cytaty) wracają w `bledy`.
- **Normalizacja cytatu**: białe znaki liczą się jak jedna spacja, cudzysłowy drukarskie jak proste, półpauza i pauza jak dywiz, miękki dywiz znika. Odmiana, wielkość liter i interpunkcja muszą się zgadzać. Cytat krótszy niż 8 znaków jest odrzucany, bo nie wskazuje miejsca. Przy kilku wystąpieniach zaznaczane jest pierwsze (z ostrzeżeniem).
- **Węzeł dokumentu bez tekstu** (np. wyrok znany tylko z opisu w apelacji) musi cytować pismo; dostaje sam cytat bez pozycji i ostrzeżenie, bo pozycje w piśmie byłyby mylone z pozycjami w wyroku. Jeśli tekst dokumentu podano, cytat musi pochodzić z niego.
- **Porządki bez zmiany treści**: brakująca `wersja`, `pismo.typ` z parametru, dokumenty z wejścia dopisane do `dokumenty`, pojedynczy identyfikator zamieniony na tablicę, pozycje fragmentu podane przez model usunięte. Wszystko inne (nieznane pola, złe odwołania) wraca do modelu jako błąd.
- **Znaczniki anonimizacji zachowują formę**: ta sama wartość ma zawsze ten sam znacznik, a inna forma tej samej osoby dostaje ten sam numer z dopiskiem (`[OSOBA_1]` = „Jan Kowalski”, `[OSOBA_1/2]` = „Jana Kowalskiego”). Dzięki temu `przywroc` odtwarza tekst znak w znak i cytaty po przywróceniu da się znów znaleźć w oryginale. Model jest o tym uprzedzony w poleceniu.
- **Po anonimizacji pozycje trzeba policzyć od nowa**: `rozbierzPismo` liczy `od`/`do` w tekście zanonimizowanym. Po `przywroc` trzeba wywołać `przypnijCytaty(rozbior, { pismo: oryginał, wyrok: oryginał })`. Tak robi `cli.js` i test w `test/rozbior-rozbierz.test.js`.
- **CLI anonimizuje domyślnie**; `--bez-anonimizacji` wyłącza. Nazwiska i firmy są maskowane tylko z `--nazwy`; bez tej opcji CLI wypisuje kandydatów i ostrzega, że ich nie zamaskowało.
- **`zestawienie`** łączy usterkę solvera i modelu w wiersz „oba” tylko przy jednoznacznym dopasowaniu 1:1: cytat modelu zawiera cytat węzła usterki solvera albo odwrotnie (po normalizacji, krótszy co najmniej 15 znaków) i nic innego nie pasuje. Inaczej zostają osobne wiersze z adnotacją. Kolumna „Potwierdzona” zostaje pusta dla prawnika.
- **Uczciwość porównania**: `ocenSamymModelem` dostaje tę samą listę rodzajów usterek, które sprawdza solver, i te same teksty.

## Czego anonimizacja nie łapie

To jest pomoc przed wysłaniem tekstu, nie gwarancja. Użytkownik powinien zobaczyć tekst po anonimizacji przed wysłaniem.

- Osób i firm, których użytkownik nie potwierdził. `kandydaciNaNazwy` to heurystyka (najczęstsze imiona, tytuły procesowe, nazwa przed formą prawną spółki) i myli się w obie strony.
- Odmiany z obocznością w temacie: Piotr → Piotrze, Paweł → Pawła, Kozieł → Kozła. Łapie odmianę przez końcówki (Kowalski, Kowalskiego, Kowalskiemu, Kowalską; Nowak, Nowaka; Anna, Annie; Nowak-Wiśniewska, Nowak-Wiśniewskiej). Nie łapie zapisu z błędem ani bez polskich znaków.
- Dat urodzenia, wieku, numerów rejestracyjnych, VIN, paszportów, polis, faktur, umów, numerów działek.
- Adresów bez „ul.”, „al.”, „pl.”, „os.” (np. „Rynek 5”) i miejscowości bez kodu pocztowego. Kod pocztowy łapie z jednym albo dwoma słowami nazwy miejscowości.
- Telefonów stacjonarnych bez słowa „tel.” w pobliżu i numerów zagranicznych. REGON 9-cyfrowy i KRS tylko przy słowie „REGON”/„KRS”.
- Opisu, który identyfikuje bez nazwiska („prezes jedynej piekarni w gminie”), i nazw sądów, które zdradzają miejsce (zostają celowo, bo są potrzebne do rozbioru).
- Danych w nagłówkach i stopkach DOCX, w przypisach i w skanach, bo `wczytaj.js` ich nie czyta. Te dane nie idą do modelu, ale też nie są sprawdzane.
- Znacznik zapisany w tekście źródłowym dosłownie (np. „[OSOBA_1]”) zostanie przy przywracaniu zamieniony.

## Odczyt plików: czego brakuje

- DOCX: pomijane są przypisy i przypisy końcowe, nagłówki i stopki, komentarze, tekst usunięty w trybie zmian, kody pól i automatyczna numeracja akapitów (numer „1)” z listy Worda nie trafia do tekstu, więc cytat z numerem się nie znajdzie). Tekst wstawiony w trybie zmian jest czytany jak zwykły. Nie ma ZIP64 ani szyfrowania.
- PDF: tylko warstwa tekstu, przez `stronyPdf` z `prawo/pdf.js`. Dzielenie wyrazów na końcu linii zostaje, więc cytat przez taki podział się nie znajdzie (normalizacja nie skleja „na-\nprawienia”).
- .doc, .odt, .rtf: czytelny błąd z prośbą o zapis w innym formacie.

## Ryzyka przy prawdziwym modelu (do sprawdzenia)

- Długość: pismo z wyrokiem łatwo przekracza limit tokenów na minutę darmowego konta Groq. Klient zgłasza wtedy 413 albo limit 429; dzielenia długich pism nie ma.
- Tryb JSON (`response_format: json_object`): nie każdy model i dostawca go przyjmuje. Klient ponawia bez niego po błędzie 400, a `wyjmijJson` radzi sobie z płotkami.
- Dosłowne cytaty: modele lubią poprawiać interpunkcję i skracać. Pętla odsyła takie błędy, ale nie wiadomo, ile prób to zajmie.
- Model może „naprawiać” pismo (dopisywać dowody i przesłanki). Polecenie tego zabrania, a przykład pokazuje pozostawioną lukę, ale tylko porównanie z rozbiorem prawnika pokaże, czy to działa.

Jak sprawdzić z prawdziwym modelem:

```bash
export SOLVERITO_KLUCZ=...          # Groq albo inny dostawca
node rozbior/cli.js rozbierz test/fixtures/rozbior/apelacja.txt --typ apelacja \
  --dokument wyrok:sad:test/fixtures/rozbior/wyrok.txt --nazwy "Jan Kowalski;Budex sp. z o.o." --wyjscie /tmp/r.json
npm run sprawdz -- /tmp/r.json
```

## Propozycje zmian w cudzych plikach

Nie zmieniałem tych plików; to propozycje dla właściciela.

1. **`schemat/pismo.schema.json`**
   - `fragment.zrodlo` (id dokumentu): z którego tekstu pochodzi cytat. Dziś węzeł wyroku bez tekstu wyroku cytuje pismo i musi zostać bez pozycji, bo `od`/`do` byłyby czytane jako pozycje w wyroku. Z tym polem mógłby dostać pozycje w piśmie.
   - `regula.zrodlo.powolanie` (napis): powołanie przepisu tak, jak w piśmie („art. 647 k.c.”). Dziś model wpisuje to w `jednostka`, a `akt` (adres ELI) zostaje pusty, bo modelowi nie należy ufać przy adresach. Kontrola powołań z `prawo/` mogłaby potem uzupełnić `akt`.
   - Opcjonalnie `pismo.anonimizacja` (boolean): czy rozbiór powstał z tekstu zanonimizowanego.
2. **`silnik/walidacja.js`**: rzuca TypeError, gdy węzeł jest `null` albo `dokumenty` nie jest tablicą (sprawdzone; model potrafi coś takiego zwrócić). `rozbierz.js` sprawdza to wcześniej, ale walidacja mogłaby zwracać błąd zamiast wyjątku.
3. **`package.json`**: skrypt `"rozbior": "node rozbior/cli.js"`.
4. **`README.md`**: sekcja o rozbiorze przez model i anonimizacji, usunięcie „Rozbioru przez model językowy” i „anonimizacji” z „Czego jeszcze nie ma” z dopiskiem, że nie było testu z prawdziwym modelem; liczba testów 276 po scaleniu z gałęzią aplikacja i pracy nad pojedynkiem; `rozbior/` w układzie repozytorium.
5. **`ZRODLA.md`**: wpis o S-ucham (Suchoklatens/S-ucham, `app.js`, MIT, Copyright (c) 2026 Damian Bronowicki): przeniesiony klient czatu w `rozbior/klient-modelu.js`; wpis o teacherpeterpan/Logic-LLM (MIT): tylko pomysł pętli naprawy, bez kodu.
6. **`docs/projekt.md`**: w „Następnych krokach” punkt 2 ma kod, ale bez próby na prawdziwym modelu; punkt 1 (porównanie z samym modelem) ma narzędzia w `rozbior/sam-model.js`.
7. **`web/app.js`, `index.html`**: ekran „wczytaj pismo → potwierdź nazwy → podgląd tekstu po anonimizacji → rozbiór → zatwierdzenie”. Wybór dostawcy z `DOSTAWCY` (domyślnie Ollama, jeśli właściciel tak chce), z uwagami z tej listy przy wyborze. Klucz API w `localStorage` jak w S-ucham, z ostrzeżeniem, że trafia do przeglądarki. pdf.js jest już ładowany w `web/app.js` tą samą funkcją, której oczekuje `tekstZPliku`.
8. **`.gitignore`**: mapa znaczników (`node rozbior/cli.js anonimizuj --mapa …`) zawiera dane osobowe; warto dopisać np. `*.mapa.json` obok `prywatne/`.

## Jak aplikacja ma tego użyć

Strona wczytuje plik przez `tekstZPliku(nazwa, bajty, { pdfjs })`, pokazuje `kandydaciNaNazwy` do potwierdzenia i tekst po `anonimizujWiele([pismo, ...dokumenty], { nazwy })`. Potem woła `rozbierzPismo({ tekst, typ, dokumenty, klientModelu: utworzKlientaModelu({ klucz, adres, model }), postep, biblioteka })` z biblioteką z `wczytajZasoby()`, przywraca dane przez `przywroc(rozbior, mapa)` i liczy pozycje od nowa przez `przypnijCytaty` na oryginalnych tekstach. Rozbiór, także niepoprawny razem z listą `bledy`, trafia na ekran zatwierdzania, a dopiero zatwierdzony do `sprawdz` z `silnik/sprawdz.js`.
