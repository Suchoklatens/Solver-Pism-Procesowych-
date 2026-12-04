# Solverito

Sprawdzarka pism procesowych. Pismo jest traktowane jak dowód: żądanie to teza, przepisy to reguły wnioskowania, a fakty i dowody to założenia. Solver (clingo) sprawdza, czy teza wynika z tego, co pismo powołuje, i wskazuje każde miejsce, w którym nie wynika.

To jest szkic. Działa poziom 1 projektu, czyli poprawność wewnętrzna pisma, na rozbiorach wpisanych ręcznie. Opis projektu: [docs/projekt.md](docs/projekt.md).

## Co działa

- **Silnik poziomu 1** (`silnik/`). Przyjmuje rozbiór pisma w JSON, sprawdza go regułami clingo i zwraca stan każdego żądania, listę usterek oraz listę założeń.
- **Trzy przykłady** (`przyklady/`): apelacja, pozew, odpowiedź na pozew. Każdy pokazuje inny schemat argumentu. Przykłady są schematyczne i nie cytują przepisów.
- **Strona** (`index.html`). Solver działa w przeglądarce, bez serwera. Trzy widoki: usterki, drzewo argumentu, założenia.
- **Kontrola powołań** (`prawo/`). Dla każdego artykułu powołanego w tekście pisma sprawdza w API Sejmu, czy artykuł istnieje, czy nie został uchylony, czy pismo nie powołuje starego tekstu jednolitego i czy tekst jednolity nie został zmieniony nowelizacją przed wskazanym dniem. Działa także dla aktów publikowanych tylko w PDF (tak są dziś publikowane KC i KPC).
- **Stan tekstu jednolitego** (`prawo/stan-tekstu.js`). Dla każdej nowelizacji ogłoszonej po tekście jednolitym odczytuje z jej przepisu końcowego, od kiedy zmienia naszą ustawę, i porównuje tę datę z datą podaną w ELI.

Testy: `npm test` (53 testy, wszystkie przechodzą).

## Uruchomienie

```bash
npm install
npm test
npm run sprawdz -- przyklady/apelacja.json   # wynik w terminalu
npm start                                     # strona pod http://localhost:8080

node prawo/cli.js artykul DU/1964/93 647^1              # artykuł słowo w słowo
node prawo/cli.js stan "Dz.U. 2025 poz. 277" 2026-09-18  # czy tekst jednolity nadal jest prawem
node prawo/cli.js powolania pismo.txt 2026-12-04        # kontrola powołań w tekście pisma
```

Strona jest statyczna. Biblioteki przeglądarkowe leżą w `vendor/`, więc wystarczy dowolny hosting plików. Po zmianie wersji bibliotek: `npm run vendor`.

## Przykład wyniku

```
$ npm run sprawdz -- przyklady/apelacja.json

Żądania:
  otwarte          Zmiana wyroku i zasądzenie dochodzonej kwoty

Usterki (2):
  usterka      Żądanie „Zmiana wyroku i zasądzenie dochodzonej kwoty” nie wynika z zarzutów.
               „Powództwo oddalone” nadal wynika z podstawy „Powód musi wykazać wysokość
               dochodzonego wynagrodzenia”, której pismo nie podważa.
  ostrzezenie  Zarzut „Sąd pominął protokół odbioru złożony do akt” nie wskazuje, jak
               uchybienie wpłynęło na wynik sprawy.

Założenia:
  „Czy dokument powołany w apelacji jest protokołem odbioru końcowego.”
```

## Przykład kontroli powołań

Wynik z 4 grudnia 2026 r. dla tekstu próbnego z siedmioma powołaniami:

```
usterka      Linia 3: Art. 6471 nie występuje w akcie „Kodeks cywilny” (Dz. U. z 2026 r. poz. 795).
             Być może zgubił się indeks górny i chodzi o Art. 647[1].
usterka      Linia 6: Art. 1088 aktu „Kodeks cywilny” nie obowiązuje według Dz. U. z 2026 r. poz. 795.
ostrzezenie  Tekst jednolity aktu „Kodeks postępowania cywilnego” (Dz.U. 2026 poz. 468) został zmieniony
             po ogłoszeniu: na dzień 2026-12-04 obowiązują 4 nowelizacje, pierwsza od 2026-07-08.
ostrzezenie  Linia 4: pismo powołuje Dz. U. z 2025 r. poz. 1071, a najnowszy tekst jednolity aktu
             „Kodeks cywilny” to Dz. U. z 2026 r. poz. 795.
```

Kontrola rozpoznaje akt po skrócie albo nazwie stojącej tuż za artykułem (lista w `prawo/akty.js`, 13 aktów) albo po adresie Dziennika Ustaw. Powołanie bez aktu w tej samej linii jest zgłaszane jako niesprawdzone.

## Rozbiór pisma

Rozbiór to graf węzłów. Schemat: [schemat/pismo.schema.json](schemat/pismo.schema.json).

| Rodzaj | Co to jest | Najważniejsze pola |
| --- | --- | --- |
| `zadanie` | Czynność, o którą pismo wnosi | `przeciw`, `ewentualne_wobec`, `kwota`, `skladniki` |
| `rozstrzygniecie` | Teza cudzego dokumentu, np. wyrok | |
| `regula` | Norma: przesłanki dają skutek | `przeslanki`, `skutek`, `status`, `zrodlo` |
| `przeslanka` | Warunek reguły | |
| `twierdzenie` | Fakt podany w dokumencie | `spelnia`, `wyklucza` |
| `oparcie` | Dowód, przyznanie, domniemanie | `typ`, `wspiera` |
| `atak` | Zaprzeczenie, zarzut, uchybienie, spór o wykładnię | `typ`, `cel`, `prawo`, `wplyw_na_wynik` |
| `ocena` | Znacznik: tu rozstrzyga sąd | `dotyczy` |
| `odeslanie` | Wskazanie węzła innego dokumentu, np. przyznanie faktu | `cel`, `typ` |

Każdy węzeł należy do dokumentu. Domyślnie jest to sprawdzane pismo. Wyrok albo pismo przeciwnika rozkłada się tymi samymi węzłami i oznacza polem `dokument`.

## Co sprawdza poziom 1

| Kod usterki | Znaczenie |
| --- | --- |
| `zadanie_bez_podstawy` | Żądanie nie ma reguły ani zarzutu, z którego wynika |
| `przeslanka_bez_faktu` | Przesłanka powołanej reguły nie ma twierdzenia |
| `fakt_bez_oparcia` | Twierdzenie nie ma dowodu ani innego oparcia |
| `atak_bez_podstaw` | Zarzut nie wskazuje faktu ani reguły |
| `nie_obala` | Po uwzględnieniu wszystkich zarzutów zwalczane rozstrzygnięcie nadal stoi |
| `chybiony` | Zarzut nie trafia w nic, na czym stoi zwalczane rozstrzygnięcie |
| `brak_wplywu` | Zarzut uchybienia procesowego bez wskazanego wpływu na wynik |
| `sprzecznosc` | Wykluczające się twierdzenia służą żądaniom, które nie są ewentualne |
| `sprzecznosc_z_aktami` | Twierdzenie przeczy własnemu wcześniejszemu pismu albo załącznikowi |
| `zbedny` | Twierdzenie, dowód albo reguła niczego nie wspiera |
| `niezaprzeczone` | Twierdzenie przeciwnika, którego pismo nie zaprzecza ani nie przyznaje |
| `kwota_niezgodna` | Żądana kwota różni się od sumy składników (liczy kod) |
| `cel_nierozlozony` | Uzasadnienie zwalczanego rozstrzygnięcia nie zostało rozłożone |

Stan żądania: `zamkniete`, `otwarte`, `zalezy_od_oceny`, `niezweryfikowane`.

Zarzuty pisma są liczone na korzyść autora: solver zakłada, że każdy jest skuteczny. Usterka `nie_obala` znaczy więc, że żądanie nie wynika nawet przy tym założeniu.

## Czego jeszcze nie ma

- Rozbioru przez model językowy. Rozbiór trzeba dziś wpisać ręcznie.
- Ekranu zatwierdzania rozbioru i reguł przez prawnika, widoku pisma z podkreśleniami, anonimizacji.
- Poziomu 2 (porównanie reguły użytej w piśmie z przepisem) i poziomu 3 (zarzuty przeciwnika, ciężar dowodu).
- Brzmienia przepisu na dzień zdarzenia. Klient czyta najnowszy tekst jednolity i ostrzega, gdy został on zmieniony, ale nie składa brzmienia z nowelizacji.
- Porównania treści artykułu z tym, co pismo o nim twierdzi.
- Pozostałych kontroli formalnych: terminów, opłat, właściwości, kompletności pisma.
- Kontroli, czy wniosek apelacyjny odpowiada zarzutom, oraz zgodności żądania z uzasadnieniem co do osoby i odsetek.
- Wykrywania sprzeczności w tekście. Sprzeczne twierdzenia trzeba oznaczyć w rozbiorze polem `wyklucza`.

## Układ repozytorium

```
silnik/        reguły clingo (poziom1.lp) i kod, który je uruchamia
prawo/         kontrola powołań, stan tekstu jednolitego, klient API ELI, odczyt HTML i PDF
schemat/       schemat JSON rozbioru
przyklady/     trzy rozbiory
web/, index.html   strona
test/          testy (node --test)
vendor/        clingo-wasm i pdf.js dla przeglądarki
third_party/   materiały źródłowe z innych repozytoriów, z licencjami
narzedzia/     serwer lokalny i skrypt odświeżający vendor/
docs/          opis projektu
```

## Kod z innych repozytoriów

Lista tego, co zostało pobrane, przeniesione i pominięte, z licencjami: [ZRODLA.md](ZRODLA.md).

## Zastrzeżenie

Wynik jest pomocą dla prawnika, nie poradą prawną. „Zamknięte” znaczy: w przyjętym rozbiorze żądanie wynika z powołanych reguł i faktów. Nie znaczy, że pismo jest zasadne ani że sąd je uwzględni.

Repozytorium nie ma jeszcze pliku licencji dla własnego kodu. To decyzja właściciela.
