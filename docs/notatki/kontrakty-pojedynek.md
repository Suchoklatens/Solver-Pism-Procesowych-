# Kontrakty: pojedynek pism

Stan na 4 grudnia 2026. Wiąże pięciu wykonawców zlecenia `docs/zlecenie-pojedynek.md`. Zmiana kontraktu tylko przez prowadzącego.

## Decyzje użytkownika (4 grudnia 2026)

1. **Stan faktyczny wynika z dokumentów**, które użytkownik przesyła. Model wyciąga z nich fakty, użytkownik je zatwierdza.
2. **Raport ma obie perspektywy naraz**: moją i przeciwnika, w tej samej budowie pięciu części.
3. **Sprawę testową znajdujemy sami.** Użytkownik nie ma sprawy z dwoma pismami i dokumentami. Źródło: opublikowane wyroki (SAOS, Portal Orzeczeń Sądów Powszechnych), których uzasadnienia streszczają stanowiska stron i ustalenia faktyczne.

## Identyfikatory

- Pismo w sprawie: `p1`, `p2`, … (kolejność dodania, nie chronologia).
- Fakt: `sf1`, `sf2`, …; dokument w aktach: `d1`, `d2`, ….
- **Identyfikator globalny węzła** = `<pismo>__<lokalny>` (dwa podkreślenia), np. `p1__t3`. Fakt globalnie: `fakt__sf1`. Spełnia wzorzec `^[a-z][a-z0-9_-]*$` ze schematu pisma.
- Odwołanie w rozbiorze jest **zewnętrzne** wtedy i tylko wtedy, gdy zawiera `__`.

## Sprawa (agent 1, `schemat/sprawa.schema.json`, `sprawa/`)

Zgodna z zapisem aplikacji w wersji 2 (`web/stan.js`); pola nowe są opcjonalne, żeby zapis wersji 2 dalej się wczytywał.

```js
sprawa = {
  wersja: 3, id, nazwa, utworzono, zmieniono,
  strony: { moja: { nazwa, rola }, przeciwnik: { nazwa, rola } },      // rola: powod, pozwany, wnioskodawca, uczestnik, oskarzyciel, oskarzony, skarzacy, organ, inna
  stanFaktyczny: {
    tekst,                                                          // opcjonalny opis od użytkownika
    dokumenty: [{ id, rola, tytul, tekst, data, zlozyl }],          // zlozyl: moja | przeciwnik | sad | nieznany
    fakty: [{
      id, tresc, data,                                              // data RRRR-MM-DD albo null
      status,                                                       // z_dokumentu | bezsporny | sporny | nieustalony
      dokumenty: [id],                                              // dokumenty, które go wspierają
      fragment: { dokument, cytat, od, do },                        // skąd go wyjęto; cytat sprawdzony kodem
      zrodlo,                                                       // model | uzytkownik
      zatwierdzony,                                                 // boolean
    }],
  },
  pisma: [{ id, strona, typ, data, tekst, rozbior, zatwierdzenia, ...pola robocze aplikacji }],   // strona: moja | przeciwnik | sad
  biezace, anonimizacja,
}
```

**Rozbiór pisma w sprawie**: ten sam schemat pisma, z dwiema zasadami:

1. Zawiera wyłącznie węzły tego pisma (bez pola `dokument`). Cudzych dokumentów nie rozkłada się od nowa.
2. Może odwoływać się identyfikatorem globalnym do węzłów **wcześniejszych** pism i do faktów, w polach: `atak.cel`, `odeslanie.cel`, `zadanie.przeciw`, `twierdzenie.wyklucza`, `twierdzenie.powtarza`, `twierdzenie.zmienia`, `twierdzenie.spelnia` (atak z innego pisma: nie), `oparcie.wspiera` (nie).

`pismo.zatwierdzenia`: obiekt `{ <lokalne id>: true }` jak dziś.

Funkcje (`sprawa/sprawa.js`):

- `nowaSprawa()`, `dodajPismo(sprawa, { strona, typ, data, tekst })`, `dodajDokument(sprawa, {...})`, `dodajFakt(sprawa, {...})` – zwracają nową sprawę (bez mutacji).
- `migruj(zapis)` – wersja 1 i 2 aplikacji → wersja 3.
- `walidujSprawe(sprawa) -> [{ kod, opis, pismo?, wezel? }]` – schemat sprawy, unikalność, odwołania zewnętrzne (istnieją, wskazują pismo wcześniejsze, rodzaj celu dozwolony), każdy rozbiór przez `waliduj` z silnika z opcją `zewnetrzne`.
- `kontekstDlaPisma(sprawa, pismoId) -> { wezly: [{ id, rodzaj, tresc, pismo, strona }], fakty: [{ id, tresc, data, status }] }` – zatwierdzone węzły pism wcześniejszych i zatwierdzone fakty, dla modelu.
- `zbudujMape(sprawa, { tylkoZatwierdzone = true, doPisma } = {}) -> mapa` (niżej).
- `zapiszDoPliku(sprawa) -> string` i `wczytajZPliku(tekst) -> sprawa` (JSON z polem `format: 'solverito-sprawa'`).

## Mapa sporu (agent 1 buduje, agent 3 czyta)

```js
mapa = {
  wersja: 1,
  strony: { moja, przeciwnik },
  pisma: [{ id, strona, typ, data, kolejnosc }],          // tylko do `doPisma` włącznie, w kolejności dodania
  wezly: [{ ...węzeł ze schematu pisma, id: <globalne>, pismo, strona }],   // wszystkie odwołania przepisane na globalne
  fakty: [{ id: 'fakt__sfN', tresc, data, status, dokumenty }],
  dokumenty: [{ id, rola, tytul, zlozyl }],
  osoby: [],                                              // suma pól `osoby` rozbiorów, bez powtórzeń po id
  pominiete: [{ id, powod }],                             // węzły niezatwierdzone i te, które straciły wymagane odwołanie
}
```

Przy `tylkoZatwierdzone` węzeł niezatwierdzony nie trafia do mapy. Odwołanie do węzła spoza mapy jest usuwane; gdy było wymagane (`atak.cel`, `odeslanie.cel`, `regula.skutek`, `ocena.dotyczy`), węzeł też wypada i trafia do `pominiete`. Fakt niezatwierdzony nie trafia do mapy.

## Silnik pojedynku (agent 3, `silnik/pojedynek.js`, `silnik/pojedynek.lp`)

- `waliduj(rozbior, { zewnetrzne })` w `silnik/walidacja.js`: `zewnetrzne` to `Map<id, rodzaj>`; odwołanie do id z tej mapy jest poprawne, jeśli rodzaj celu jest dozwolony dla pola. Bez opcji zachowanie jak dziś.
- Nowe pola opcjonalne schematu pisma: `twierdzenie.powtarza: id`, `twierdzenie.zmienia: id` (zmiana stanowiska wobec własnego wcześniejszego twierdzenia).
- `rozbiorDlaPisma(mapa, pismoId) -> rozbior` – rzut mapy na jedno pismo w obecnym schemacie: pismo sprawdzane, wcześniejsze pisma jako dokumenty z rolą względem autora (pismo tej samej strony → `wlasne`, drugiej → `przeciwnik`, `sad` → `sad`), fakty jako dokument `stan-faktyczny` z rolą `zalacznik`. Dzięki temu kontrole pojedynczego pisma działają bez zmian.
- `sprawdzMape(mapa, { reguly, biblioteka, uruchom, doPisma }) -> RaportRundy`.

```js
RaportRundy = {
  pismo, autor, kolejnosc,                     // pismo, po którym liczony jest stan
  perspektywy: { moja: Czesci, przeciwnik: Czesci },
  roznica: { pojawilo: [...], zniknelo: [...], zmienilo: [{ wezel, bylo, jest }] },   // względem stanu po poprzednim piśmie
  zalozenia, zastrzezenia: [string],           // m.in. „przemilczane” zależy od kompletności rozbioru
  usterki: [...],                              // wszystkie, płasko, w kształcie z silnik/wynik.js, z polem `strona`
}

Czesci = {                                     // dla strony S
  odpowiedzi: [{ wezel, tresc, pismo, stan, przez: [id], poprawka? }],
      // twierdzenia S; stan: przyznane | przemilczane | zaprzeczone | zaprzeczone_i_podtrzymane
  zarzuty:    [{ wezel, tresc, pismo, cel, stan, uzasadnienie, poprawka? }],
      // zarzuty drugiej strony wobec S; stan: bez_podstawy | chybiony | bez_odpowiedzi | odparty
  wady:       [usterka],                       // usterki ostatniego pisma S, kontrole pojedynczego pisma + kontrole między pismami
  stanSporu:  [{ zadanie, tresc, stan, poprzedni, zmiana, dlaczego }],   // żądania S
  doOdpowiedzi: [{ opis, poprawka, waga, wezly }],                       // co S powinna podjąć w następnym piśmie
}
```

Słowa w opisach: wolno „zaprzeczone”, „przemilczane”, „bez odpowiedzi”, „sprzeczne z dokumentem”, „odparty”. Nie wolno „obalone”, „nieprawdziwe”, „przegrane”, „wygrane”. Test ma to pilnować.

Kontrole między pismami (każda z `poprawka`): sprzeczność z własnym wcześniejszym pismem; zmiana stanowiska (`zmienia`) bez wyjaśnienia; twierdzenie sprzeczne z faktem `bezsporny` (usterka) albo `z_dokumentu` (ostrzeżenie); fakt `z_dokumentu`/`bezsporny`, który spełniałby przesłankę żądania S, a S go nie powołała (uwaga); oparcie-dowód wskazujące dokument, którego nie ma w aktach; zaprzeczone twierdzenie S bez dowodu S; zarzut drugiej strony bez odpowiedzi S w jej kolejnym piśmie.

## Rozbiór w sprawie (agent 2, `rozbior/`)

- `rozbierzWSprawie({ tekst, pismo: { id, strona, typ }, kontekst, klientModelu, biblioteka, maxProb, postep }) -> { rozbior, poprawny, bledy, proby, ostrzezenia }` – `kontekst` z `kontekstDlaPisma`; model dostaje tylko listę węzłów i faktów (id, rodzaj, tresc), bez pełnych tekstów wcześniejszych pism; odwołania zewnętrzne sprawdza `waliduj(..., { zewnetrzne })` i kontrola, że cel jest wcześniejszy.
- `wyciagnijFakty({ dokumenty: [{ id, tytul, tekst }], klientModelu, maxProb, postep }) -> { fakty, bledy, proby }` – fakty w kształcie ze sprawy (status `z_dokumentu`, `zrodlo: 'model'`, `zatwierdzony: false`), cytat sprawdzony kodem w tekście wskazanego dokumentu; długie dokumenty po kawałku.
- `anonimizujSprawe(sprawa, { nazwy }) -> { sprawa, mapa }` – jedna mapa znaczników dla wszystkich pism, dokumentów i faktów; `przywroc` działa na wyniku.

## Aplikacja (agent 4, `web/`)

Oś pism sprawy (dodaj pismo: moje, przeciwnika, sądu), dokumenty i fakty do zatwierdzenia, zatwierdzanie odwołań między pismami (cytat z nowego pisma obok węzła, do którego się odnosi), raport rundy z dwiema perspektywami obok siebie (na telefonie przełącznik), oś rund z różnicą, eksport raportu i pliku sprawy. Wołanie: `zbudujMape` → `sprawdzMape`.

## Sprawa wzorcowa i test na prawdziwej sprawie (agent 5)

- `przyklady/sprawa/wzorcowa/`: zmyślona sprawa (pozew, odpowiedź, replika, 3 dokumenty, 8–12 faktów), ręczne rozbiory i wzorzec oczekiwanego raportu po każdej rundzie, z wpisanymi wadami (przemilczane twierdzenie, zarzut bez podstawy, sprzeczność z własnym pismem, twierdzenie sprzeczne z dokumentem).
- `przyklady/sprawa/z-orzeczenia/`: sprawa odtworzona z opublikowanego wyroku (źródło, sygnatura, adres; teksty pism jako streszczenia stanowisk z uzasadnienia, wyraźnie oznaczone jako odtworzone).
- Testy od plików sprawy do raportów (atrapa modelu zwraca ręczne rozbiory) i pomiar zgodności powiązań proponowanych przez model z wzorcem (`narzedzia/jakosc-powiazan.js`).
