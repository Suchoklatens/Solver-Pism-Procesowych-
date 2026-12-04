# Silnik pojedynku (agent 3)

Notatka gałęzi `agent/pojedynek-silnik` (2026-12-04). Kontrakt: [kontrakty-pojedynek.md](kontrakty-pojedynek.md). Pliki: `silnik/pojedynek.js`, `silnik/pojedynek.lp`, zmiany w `silnik/poziom1.lp`, `silnik/walidacja.js`, `silnik/fakty.js`, `silnik/wynik.js`, `silnik/cli.js`, `silnik/node.js`, `silnik/sprawdz.js` (lista plików reguł), `schemat/pismo.schema.json`, `test/pojedynek.test.js`, `test/fixtures/pojedynek/`, oczekiwania w `test/typy.test.js` i `test/poziomy-poprawki.test.js`.

## Interfejs

- `waliduj(rozbior, { zewnetrzne })`: `zewnetrzne` to `Map<id globalne, rodzaj>`. Pola przyjmujące odwołania zewnętrzne i dozwolone rodzaje: `ODWOLANIA_ZEWNETRZNE` w `silnik/walidacja.js` (tak samo jak `POLA_ODWOLAN` w `sprawa/odwolania.js`). Fakt ma rodzaj `twierdzenie`; rodzaj `fakt` (moduł rozbioru) jest traktowany tak samo. Błędy odwołań zewnętrznych: kod `zle_odwolanie`, opis zaczyna się od „Pole <nazwa>” i zawiera identyfikator z „__” (moduły sprawy i rozbioru po tym deduplikują). Bez opcji walidacja działa jak dawniej. Wykrywanie cykli obejmuje teraz ataki i `przeciw` (kod `cykl`).
- `rozbiorDlaPisma(mapa, pismoId)`, `sprawdzMape(mapa, { reguly, biblioteka, uruchom, doPisma })` w `silnik/pojedynek.js`; w Node `sprawdzPojedynek(mapa, { doPisma, biblioteka })` w `silnik/node.js`. `reguly` musi być obiektem plików z `pojedynek.lp` (`wczytajZasoby` ładuje go już w Node i w przeglądarce).
- Wiersz poleceń: `node silnik/cli.js pojedynek <mapa.json> [--do pN] [--bez-biblioteki]`.

## Nowe pola schematu pisma (opcjonalne)

| Pole | Znaczenie | W kontrakcie |
| --- | --- | --- |
| `twierdzenie.powtarza` | id własnego wcześniejszego twierdzenia, które to twierdzenie podtrzymuje | tak |
| `twierdzenie.zmienia` | id własnego wcześniejszego twierdzenia, od którego autor odstępuje (to wypada z wymiany) | tak |
| `oparcie.wskazuje` | dokumenty w aktach (`d1`, `d2`, …), na które powołuje się dowód | **nie** (odstępstwo, niżej) |
| `regula.rola: "dopuszczalnosc"` | reguła jest warunkiem żądania, łączonym z podstawą przez „i” | **nie** (odstępstwo, niżej) |

## Semantyka (silnik/poziom1.lp i silnik/pojedynek.lp)

- **Ataki wszystkich dokumentów są oceniane.** Atak jest skuteczny, chyba że upadła wskazana dla niego podstawa albo trafił go skuteczny atak. Węzeł trzyma się tylko wtedy, gdy każdy atak na niego jest odparty. Na grafie bez cykli to jest semantyka ugruntowana i ma jeden model; cykle odrzuca walidacja. Ataki sprawdzanego pisma nie mają odpowiedzi, więc w trybie jednego pisma zostaje dawne założenie najkorzystniejsze dla autora.
- **Atak służy żądaniu tej samej strony** (pismo i dokumenty `wlasne` to jedna strona). Atak na atak drugiej strony, który trafia w tezę strony albo w to, na czym ona stoi, też jej służy (obrona). Dzięki temu replika bez własnego żądania nie ma fałszywych `chybiony`.
- **Żądanie innego dokumentu z `przeciw`** (np. apelacja przeciwnika) trzyma się, gdy jego ataki obalają zwalczaną tezę. Pismo, które chce oddalenia apelacji, ma `przeciw` = żądanie apelacji i atakuje zarzuty apelacji.
- **Zaprzeczenie twierdzenia z dowodem** (typy oparcia `dowod`, `przyznanie`, `fakt_powszechnie_znany`, `domniemanie`; także przez twierdzenie, które je `powtarza`) nie rozstrzyga sporu: w świecie `baza` twierdzenie stoi, w świecie `dowod(A)` zaprzeczenie A jest skuteczne. Od tego świata może zależeć żądanie (stan `zalezy_od_oceny`, założenie „Ocena dowodów”). Dotyczy zaprzeczeń z innych dokumentów, a w pojedynku wszystkich.
- **Stany twierdzeń** strony S: przyznane (odesłanie typu przyznanie drugiej strony), zaprzeczone (atak albo `wyklucza` drugiej strony), zaprzeczone_i_podtrzymane (po zaprzeczeniu S powtarza twierdzenie albo atakuje zaprzeczenie), przemilczane (brak stanowiska, a druga strona napisała coś później). Liczy się stanowisko z najpóźniejszego pisma. Twierdzenia, na które druga strona nie miała jeszcze okazji odpowiedzieć, nie mają stanu.
- **Stany zarzutów** drugiej strony (ataki inne niż zaprzeczenie twierdzenia): odparty (nie trzyma się), bez_podstawy (bez faktu i reguły albo fakty bez oparcia), chybiony (nie trafia w żądanie strony ani w nic pod nim i nie służy żądaniu strony, która go podnosi), bez_odpowiedzi (trzyma się).
- **Stan żądania** w pojedynku: `wynika`, `nie_wynika`, `zalezy_od_oceny` (ocena albo ocena dowodów może je odebrać albo dać). Stan jest strukturalny (poziom 1 i wymiana); usterki poziomu 2 są w wadach.
- **Dopuszczalność**: reguła z `rola: "dopuszczalnosc"` jest warunkiem tezy. Żądanie wynika, gdy trzymają się wszystkie warunki i (reguła albo obalenie zwalczanej tezy). Reguła bez roli działa jak dawniej („lub”).

## Nowe kody

Pojedyncze pismo (`silnik/wynik.js`): `nie_odpiera` (zwalczana teza stoi, bo trzyma się atak jej strony), `warunek_niespelniony` (warunek dopuszczalności nie jest spełniony). Założenie nowego rodzaju: ocena dowodów (`krytyczny_dowod`).

Między pismami (`KODY_POJEDYNKU`): `sprzecznosc_z_wlasnym_pismem` (usterka), `zmiana_stanowiska` (ostrzeżenie: `zmienia` bez oparcia), `sprzeczne_z_faktem` (usterka przy fakcie bezspornym, ostrzeżenie przy fakcie z dokumentu; przez `wyklucza` albo zaprzeczenie faktu), `dowod_spoza_akt` (ostrzeżenie; pole `oparcie.wskazuje`), `zaprzeczone_bez_dowodu` (usterka, poziom 3, gdy strona napisała coś po zaprzeczeniu), `zarzut_bez_odpowiedzi` (ostrzeżenie), `fakt_niewykorzystany` (uwaga), `rozbior_niepoprawny`. W wadach pojedyncze `sprzecznosc_z_aktami` jest pomijana, bo zastępują ją `sprzecznosc_z_wlasnym_pismem` i `sprzeczne_z_faktem` (rozróżniają status faktu).

## Dwa braki z docs/typy-pism.md

1. **Ataki przeciwnika nieoceniane**: usunięty bez zmiany kontraktu i bez nowego pola. Odpowiedź na apelację zapisana wprost (atak apelacji na wyrok, kontratak odpowiedzi) daje `zamkniete` zamiast `chybiony`, `zadanie_bez_podstawy`, `cel_nierozlozony`. Test „ograniczenie: kontratak…” w `test/typy.test.js` zastąpiły dwa testy obrony orzeczenia. Pozostałe oczekiwania dla dwunastu typów są bez zmian (żaden przykład nie ma ataków w cudzych dokumentach).
2. **Dopuszczalność przez „i”**: usunięty, ale **wymaga nowego pola** `regula.rola` (bez znacznika nie da się odróżnić warunku dopuszczalności od alternatywnej podstawy żądania). Pole jest opcjonalne i nie jest odwołaniem, więc `zbudujMape` przenosi je bez zmian. Test „ograniczenie: … przez lub” zostaje (opisuje regułę bez roli); doszedł test koniunkcji.

## Odstępstwa i rzeczy do decyzji prowadzącego

- `oparcie.wskazuje` i `regula.rola`: pola spoza listy w kontrakcie. Bez `oparcie.wskazuje` kontrola „dowód wskazujący dokument, którego nie ma w aktach” nie ma danych (kontrakt nie przewiduje powiązania oparcia z dokumentem). Moduł rozbioru musi je opisać w poleceniu dla modelu: testy `rozbior-ksztalt` („tabela pól odpowiada schematowi”) i `rozbior-prompt` („opisuje każde pole ze schematu”) nie przechodzą, dopóki tabela w `rozbior/` nie dostanie pól `powtarza`, `zmienia`, `wskazuje`, `rola`.
- `test/rozbior-sprawa.test.js`, wiersz 166: `assert.equal(obslugujeZewnetrzne(waliduj), false)` zakłada silnik bez opcji `zewnetrzne`. Teraz trzeba `true`; sprawdziłem na kopii, że z tą jedną zmianą cały test przechodzi.
- Stan zarzutu `bez_odpowiedzi` obejmuje też zarzut, na który strona odpowiedziała, ale odpowiedź go nie usuwa (została podważona albo dotyczy faktu z dowodem, którego ocena należy do sądu). Rozróżnia to `uzasadnienie`. Czytelniej byłoby mieć piąty stan (np. `sporny`); to zmiana kontraktu.
- „Fakt, który spełniałby przesłankę, a strona go nie powołała”: kontrakt nie przewiduje powiązania faktu z przesłanką (`powtarza` wskazuje tylko własne twierdzenie). Kontrola jest więc heurystyczna i oznaczona jako ocena: przy przesłance bez faktu podaje fakty bezsporne albo z dokumentu, których żadne pismo nie powołało.
- Pola `pojawilo` i `zniknelo` (kontrakt: `[...]`): elementy `{ rodzaj: 'wezel' | 'stan' | 'usterka', … }`.
- `stanSporu[].stan`: `wynika`, `nie_wynika`, `zalezy_od_oceny`; `zmiana`: `nowe`, `bez_zmian`, `zmiana`.
- `wady` to usterki ostatniego pisma strony; `usterki` w raporcie zawierają wszystkie pisma stron (każde sprawdzone w swoim kontekście), żeby różnica rund nie pokazywała usterek starszego pisma jako „zniknęło”.
- Pismo sądu jako ostatnie: rzut traktuje pisma stron jako pisma przeciwnika; raport sądu nie ma perspektywy.

## Do zatwierdzenia przez prawnika

1. Zaprzeczenie twierdzenia, które ma dowód (dowód, przyznanie, fakt powszechnie znany, domniemanie), daje stan „zależy od oceny dowodów”, a nie upadek twierdzenia; zaprzeczenie twierdzenia bez dowodu sprawia, że twierdzenie się nie trzyma (art. 6 KC, art. 232 KPC).
2. Zarzut bez podstawy w faktach (albo z faktami bez dowodu) i bez odpowiedzi trzyma się w wymianie (stan `bez_podstawy`, ale żądanie strony go nie odeprze); raport podpowiada, by to wskazać.
3. Przemilczenie: stan strukturalny, skutek z art. 230 KPC zostawiony sądowi (zastrzeżenie w każdym raporcie, poprawki mówią „skutki milczenia ocenia sąd”).
4. `zmienia` bez oparcia = zmiana stanowiska bez wyjaśnienia (ostrzeżenie); odstąpione twierdzenie nie liczy się dalej w wymianie.
5. Sprzeczność z faktem bezspornym: usterka; z faktem wynikającym z dokumentu: ostrzeżenie; z faktem spornym albo nieustalonym: brak usterki.
6. Ciężar dowodu po zaprzeczeniu bez rozróżnienia według biblioteki (kto dowodzi danej przesłanki); poziom 3 dla pojedynczego pisma rozróżnia, pojedynek jeszcze nie.
7. Reguła z rolą `dopuszczalnosc` jako koniunkcja z podstawą żądania; niespełniony warunek to usterka `warunek_niespelniony`.

Przepisy cytowane w nowych opisach (art. 6 KC, art. 230 i 232 KPC) pochodzą ze źródeł w `silnik/zrodla.js`, sprawdzonych 2026-12-04 w API Sejmu. Nowych reguł w bibliotece nie dodawałem.

## Czego nie zrobiono

- Daty faktów nie zasilają brzmienia przepisu na dzień zdarzenia.
- Pojedynek nie uruchamia poziomu 2 i 3 na całej wymianie (robi to dla każdego pisma osobno, w wadach); reguła przeciwnika jest porównywana z wzorcem w kontroli jego pisma.
- Kwoty w zarzutach (potrącenie do wysokości) i alternatywy reguł z `docs/typy-pism.md` (propozycje 3–12).
