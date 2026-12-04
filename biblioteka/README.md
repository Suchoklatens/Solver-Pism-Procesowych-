# Biblioteka podstaw prawnych

Wzorce reguł dla poziomu 2 (czy reguła użyta w piśmie ma przesłanki przepisu) i poziomu 3 (zarzuty przeciwnika, ciężar dowodu, przedawnienie). Jeden plik JSON na podstawę prawną, spis w `indeks.json`.

Sformalizowanie przepisu jest interpretacją. Każda podstawa ma status `niezweryfikowana`, dopóki nie zatwierdzi jej prawnik. Wynik oparty na niezatwierdzonej podstawie jest tak oznaczony (stan żądania `niezweryfikowane`, pole `oparte_na_niezweryfikowanej` przy usterkach i scenariuszach).

| Plik | Podstawa | Status |
| --- | --- | --- |
| `wynagrodzenie-roboty-budowlane.json` | Roszczenie wykonawcy o wynagrodzenie z umowy o roboty budowlane | niezweryfikowana |
| `zaplata-z-umowy.json` | Roszczenie o zapłatę świadczenia pieniężnego z umowy (ogólne) | niezweryfikowana |

## indeks.json

```json
{ "wersja": "0.1", "podstawy": [ { "id": "…", "plik": "….json", "nazwa": "…", "status": "niezweryfikowana" } ] }
```

## Plik podstawy

| Pole | Znaczenie |
| --- | --- |
| `id` | Identyfikator (`^[a-z][a-z0-9_-]*$`), ten sam co w indeksie i w polu `wzorzec` reguły rozbioru |
| `nazwa`, `opis` | Dla człowieka |
| `status` | `niezweryfikowana` albo `zweryfikowana` |
| `strony` | Kto jest stroną dochodzącą, a kto zobowiązaną (opisowo) |
| `przeslanki` | Przesłanki roszczenia, w kolejności |
| `zarzuty` | Zarzuty, które może podnieść zobowiązany |
| `oceny` | Miejsca wymagające oceny sądu albo rozstrzygnięcia sporu wykładniczego |
| `zrodla` | Słownik źródeł; reszta pliku wskazuje źródła kluczami z tego słownika |

### Przesłanka

| Pole | Znaczenie |
| --- | --- |
| `id`, `tresc` | Identyfikator i treść |
| `zrodla` | Klucze źródeł |
| `ciezar_dowodu` | `dochodzacy` albo `zobowiazany` (kto dowodzi faktu, art. 6 KC) |
| `obowiazkowa` | Czy reguła powołująca podstawę musi mieć odpowiadającą przesłankę. `false` np. dla „brak zapłaty”: autor może go twierdzić, ale nie musi |

### Zarzut

| Pole | Znaczenie |
| --- | --- |
| `id`, `nazwa`, `opis` | |
| `skutek` | `oddalenie`, `czesciowe_oddalenie` albo `zalezy_od_oceny` |
| `ciezar_dowodu` | Zwykle `zobowiazany` |
| `zrodla`, `przeslanki` | Jak wyżej; przesłanki zarzutu nie mają pola `obowiazkowa` |
| `uprzedzenie` | `{ tresc, zrodla }`: jakim twierdzeniem pismo może zarzut uprzedzić |
| `przedawnienie` | Tylko zarzut przedawnienia: parametry obliczenia (niżej) |

### Parametry przedawnienia

```json
"przedawnienie": {
  "liczenie": { "tresc": "…", "zrodla": ["kc_112", "kc_118", "kc_120_1"] },
  "warianty": [
    { "id": "art118_dzialalnosc", "nazwa": "…", "kwalifikacja": "…", "lata": 3, "poczatek": "wymagalnosc", "koniec_roku": "tak", "zrodla": ["…"] }
  ],
  "oceny": ["kwalifikacja_umowy", "…"],
  "poza_obliczeniem": [ { "tresc": "…", "zrodla": ["…"] } ]
}
```

- `poczatek`: `wymagalnosc` (pole `data_wymagalnosci` w rozbiorze) albo `oddanie` (pole `data_oddania` w twierdzeniu).
- `koniec_roku`: `tak` (koniec terminu przesuwa się na 31 grudnia, art. 118 zd. 2 KC), `nie` albo `sporne` (silnik liczy oba końce).
- Koniec terminu w latach: art. 112 zd. 1 KC (`silnik/daty.js`, `dodajLata`). Pismo wniesione w ostatnim dniu terminu jest w terminie.
- Każdy wariant to inna kwalifikacja roszczenia. Silnik liczy wszystkie; gdy dają różny wynik, scenariusz i ostrzeżenie mówią, że rozstrzyga ocena.

### Źródło

```json
"kc_647": {
  "akt": "DU/1964/93",
  "tekst_jednolity": "Dz.U. 2026 poz. 795",
  "adres": "https://api.sejm.gov.pl/eli/acts/DU/2026/795/text.pdf",
  "strona": 68,
  "jednostka": "art. 647",
  "sprawdzono": "2026-12-04",
  "fragment": "dosłowny tekst przepisu",
  "zmiany": "opcjonalnie: nowelizacje po tekście jednolitym i czy dotyczą tej jednostki"
}
```

Tekst pobrano poleceniem `node prawo/cli.js artykul <akt> <numer>`. KC i KPC są w API Sejmu tylko jako PDF, odczytany maszynowo; `strona` pozwala porównać fragment ze źródłem. Czego nie dało się sprawdzić u źródła, nie ma w bibliotece.

## Jak rozbiór korzysta z biblioteki

- Reguła: `"wzorzec": "<id podstawy>"`.
- Przesłanka reguły: `"odpowiada": ["<id przesłanki wzorca>", …]`.
- Twierdzenie: `"uprzedza": ["<id zarzutu>", …]`.

Format pliku sprawdza `walidujPodstawe` w `silnik/biblioteka.js` (test: `test/biblioteka.test.js`).

## Jak dodać podstawę

1. Przeczytaj przepisy u źródła (`prawo/cli.js artykul`, `prawo/cli.js stan`), zapisz dosłowne fragmenty w `zrodla`.
2. Spory wykładnicze zapisz jako `oceny` albo jako warianty, nie rozstrzygaj ich w przesłankach.
3. Dopisz plik do `indeks.json` ze statusem `niezweryfikowana`.
4. `npm test`.
