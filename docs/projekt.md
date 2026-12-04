# Projekt

Pełny opis projektu: [Solverito: projekt sprawdzarki pism procesowych](https://claude.ai/artifact/BH1akJePoCtCraN1UQvtes). Ten plik streszcza go i mówi, co z niego jest już w kodzie.

## Pomysł

Pismo procesowe jest dowodem. Żądanie jest tezą, przepisy są regułami wnioskowania, a fakty i dowody założeniami. Narzędzie sprawdza, czy teza wynika z tego, co pismo powołuje.

Podział ról jest stały: model językowy tłumaczy tekst na rozbiór, prawnik zatwierdza tłumaczenie, solver rozstrzyga. Usterki idą na ekran prosto z kodu.

Analogia do sprawdzarek dowodów matematycznych ma granicę. Argument prawny da się obalić zarzutem, a część przesłanek wymaga oceny sądu. „Sprawdzone” znaczy więc „kompletne i bez znanych dziur”, a nie „wygrane”.

## Pięć schematów

Każde pismo sprowadza się do jednego albo kilku układów tych samych węzłów.

| Schemat | Budowa argumentu | Przykład w repozytorium |
| --- | --- | --- |
| Roszczenie | Norma, fakty i dowody dają skutek | `przyklady/pozew.json` |
| Obrona | Atak na cudzy argument | `przyklady/odpowiedz-na-pozew.json` |
| Kontrola | Uchybienie w konkretnym kroku orzeczenia, wpływ na wynik, żądanie zmiany | `przyklady/apelacja.json` |
| Wniosek procesowy | Przesłanki normy procesowej dają czynność sądu | `przyklady/typy/wniosek-o-zabezpieczenie.json`, `wniosek-dowodowy.json` |
| Oświadczenie | Czynność strony skuteczna sama przez się | `przyklady/typy/cofniecie-pozwu.json` |

Solver nie ma osobnego kodu dla schematów. Roszczenie i wniosek procesowy to żądanie z regułą. Obrona i kontrola to żądanie z polem `przeciw` i atakami. Dzięki temu pismo dowolnego typu da się sprawdzić, jeśli da się je rozłożyć na węzły.

## Trzy poziomy

| Poziom | Pytanie | Stan |
| --- | --- | --- |
| 1. Poprawność wewnętrzna | Czy żądanie wynika z tego, co pismo samo twierdzi? | Jest (`silnik/poziom1.lp`) |
| 2. Zgodność z przepisem | Czy powołane przepisy mówią to, co pismo im przypisuje? | Kontrola powołań i brzmienia na dzień w API Sejmu; porównanie przesłanek reguły z przepisem dla dwóch podstaw z biblioteki (`silnik/poziom2.lp`); porównania treści artykułu z tekstem pisma nie ma |
| 3. Odporność | Co zrobi przeciwnik albo sąd, gdy wszystkie twierdzenia są prawdziwe? | Ciężar dowodu, zarzuty przewidziane w bibliotece, przedawnienie (`silnik/poziom3.lp`); w pojedynku na prawdziwych pismach przeciwnika |

## Jedenaście kontroli a kod

| Kontrola | Stan |
| --- | --- |
| Kompletność | Jest |
| Zgodność żądania z uzasadnieniem | Kwoty, osoba zobowiązana, początek odsetek |
| Spójność | Jest, ale sprzeczne twierdzenia trzeba oznaczyć w rozbiorze |
| Zbędne elementy | Jest |
| Spójność z aktami | Niezaprzeczone twierdzenia przeciwnika, sprzeczność z własnym pismem lub załącznikiem; w pojedynku także zmiana stanowiska, sprzeczność z faktem bezspornym, dowód spoza akt |
| Skuteczność zaskarżenia | Jest, z kontrolą, czy wniosek (zmiana, uchylenie) odpowiada zarzutom |
| Wierność przepisu | Poziom 2 dla dwóch podstaw z biblioteki |
| Zakres normy | Poziom 2 dla dwóch podstaw z biblioteki |
| Ciężar dowodu | Poziom 3 dla dwóch podstaw; w pojedynku zaprzeczone twierdzenie bez dowodu |
| Odporność | Poziom 3: zarzuty z biblioteki i przedawnienie; w pojedynku zarzuty przeciwnika bez odpowiedzi |
| Wymogi formalne | Kontrola powołań: czy artykuł istnieje, czy obowiązuje, czy tekst jednolity jest aktualny na dany dzień i jak artykuł brzmiał w dniu zdarzenia (potwierdzone albo niepotwierdzone). Elementy pisma, opłaty i terminy w `formalne/` dla pozwu, apelacji, zażalenia i ogólnego pisma procesowego |

## Jak działa solver

Reguły są w `silnik/poziom1.lp`, `poziom2.lp`, `poziom3.lp` i `pojedynek.lp`. Programy są stratyfikowane, więc mają jeden model.

- **Co się trzyma.** Twierdzenie trzyma się, jeśli nikt go nie podważył. Przesłanka, jeśli spełnia ją trzymające się twierdzenie albo reguła. Reguła, jeśli trzymają się wszystkie jej przesłanki. Teza, jeśli prowadzi do niej trzymająca się reguła.
- **Ataki.** Każdy atak sprawdzanego pisma jest uznawany za skuteczny, chyba że upadła podstawa, którą pismo samo dla niego wskazało. To założenie najkorzystniejsze dla autora.
- **Żądanie wynika**, jeśli prowadzi do niego trzymająca się reguła albo jeśli po atakach zwalczana teza już się nie trzyma.
- **Światy.** Dla każdej oceny solver liczy osobny świat, w którym ta ocena wypada na niekorzyść autora. Jeśli w takim świecie żądanie przestaje wynikać, ocena jest oznaczona jako rozstrzygająca.
- **Dowody** nie wpływają na to, co się trzyma. Brak oparcia jest zgłaszany jako luka i otwiera żądanie.
- **Pojedynek.** Sprawa ma stan faktyczny (fakty z dokumentów, zatwierdzone przez prawnika) i pisma obu stron w kolejności. Pismo może wskazywać węzły wcześniejszych pism i fakty (`p1__t3`, `fakt__sf2`). Ataki są oceniane semantyką ugruntowaną: zarzut, na który druga strona odpowiedziała skutecznym kontratakiem, przestaje się trzymać. Raport rundy ma dwie perspektywy i pięć części: odpowiedzi na twierdzenia, zarzuty drugiej strony, wady ostatniego pisma, stan sporu, co trzeba odpowiedzieć. Raport nie używa słów „wygrane”, „przegrane”, „obalone”, bo solver nie ocenia dowodów.

## Różnice wobec dokumentu projektowego

- Dokument wymienia osiem rodzajów węzłów. Kod ma dziewiąty, `rozstrzygniecie`, bo teza wyroku nie jest żądaniem.
- Odesłanie w kodzie służy tylko do wskazania cudzego węzła bez ataku. Atak wskazuje cel wprost.

- Rozbiór ma dwa pola spoza dokumentu: `regula.rola` (`dopuszczalnosc`: warunek, który musi być spełniony obok podstawy żądania, a nie zamiast niej) i `oparcie.wskazuje` (dokument z akt, na który powołuje się dowód).

## Następne kroki

1. Uruchomić rozbiór na prawdziwym modelu (Bielik lokalnie, potem dostawca zewnętrzny) na trzech prawdziwych pismach i porównać wynik solvera z tym, co znajdzie sam model. Narzędzia są gotowe (`rozbior/sam-model.js`, zakładka „Solver kontra model”); brakuje przebiegu. To jest kryterium, czy projekt ma sens.
2. Zatwierdzić przez prawnika obie podstawy w bibliotece i decyzje z notatek modułów (`docs/notatki/`).
3. Przetestować pojedynek na sprawie z prawdziwymi pismami obu stron (dziś: sprawa wzorcowa i sprawa odtworzona z uzasadnienia wyroku VIII GC 1396/21).
4. Kolejne podstawy w bibliotece, zaczynając od tych, które najczęściej pojawiają się w sprawach użytkownika.
