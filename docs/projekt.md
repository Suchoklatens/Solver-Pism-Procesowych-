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
| Wniosek procesowy | Przesłanki normy procesowej dają czynność sądu | brak; logicznie to roszczenie z regułą procesową |
| Oświadczenie | Czynność strony skuteczna sama przez się | brak |

Solver nie ma osobnego kodu dla schematów. Roszczenie i wniosek procesowy to żądanie z regułą. Obrona i kontrola to żądanie z polem `przeciw` i atakami. Dzięki temu pismo dowolnego typu da się sprawdzić, jeśli da się je rozłożyć na węzły.

## Trzy poziomy

| Poziom | Pytanie | Stan |
| --- | --- | --- |
| 1. Poprawność wewnętrzna | Czy żądanie wynika z tego, co pismo samo twierdzi? | Zrobione w szkicu |
| 2. Zgodność z przepisem | Czy powołane przepisy mówią to, co pismo im przypisuje? | Jest pobieranie artykułu z API Sejmu i kontrola, czy istnieje i obowiązuje; porównania treści nie ma |
| 3. Odporność | Co zrobi przeciwnik albo sąd, gdy wszystkie twierdzenia są prawdziwe? | Brak |

## Jedenaście kontroli a kod

| Kontrola | Stan |
| --- | --- |
| Kompletność | Jest |
| Zgodność żądania z uzasadnieniem | Tylko kwoty |
| Spójność | Jest, ale sprzeczne twierdzenia trzeba oznaczyć w rozbiorze |
| Zbędne elementy | Jest |
| Spójność z aktami | Niezaprzeczone twierdzenia przeciwnika i sprzeczność z własnym pismem lub załącznikiem |
| Skuteczność zaskarżenia | Jest; brakuje kontroli, czy wniosek odpowiada zarzutom |
| Wierność przepisu | Brak |
| Zakres normy | Brak |
| Ciężar dowodu | Brak |
| Odporność | Brak |
| Wymogi formalne | Jest kontrola powołań: czy artykuł istnieje, czy obowiązuje, czy tekst jednolity jest aktualny na dany dzień |

## Jak działa solver

Reguły są w `silnik/poziom1.lp`. Program jest stratyfikowany, więc ma jeden model.

- **Co się trzyma.** Twierdzenie trzyma się, jeśli nikt go nie podważył. Przesłanka, jeśli spełnia ją trzymające się twierdzenie albo reguła. Reguła, jeśli trzymają się wszystkie jej przesłanki. Teza, jeśli prowadzi do niej trzymająca się reguła.
- **Ataki.** Każdy atak sprawdzanego pisma jest uznawany za skuteczny, chyba że upadła podstawa, którą pismo samo dla niego wskazało. To założenie najkorzystniejsze dla autora.
- **Żądanie wynika**, jeśli prowadzi do niego trzymająca się reguła albo jeśli po atakach zwalczana teza już się nie trzyma.
- **Światy.** Dla każdej oceny solver liczy osobny świat, w którym ta ocena wypada na niekorzyść autora. Jeśli w takim świecie żądanie przestaje wynikać, ocena jest oznaczona jako rozstrzygająca.
- **Dowody** nie wpływają na to, co się trzyma. Brak oparcia jest zgłaszany jako luka i otwiera żądanie.

## Różnice wobec dokumentu projektowego

- Dokument wymienia osiem rodzajów węzłów. Kod ma dziewiąty, `rozstrzygniecie`, bo teza wyroku nie jest żądaniem.
- Odesłanie w kodzie służy tylko do wskazania cudzego węzła bez ataku. Atak wskazuje cel wprost.

## Następne kroki

1. Rozłożyć ręcznie trzy prawdziwe pisma i porównać wynik solvera z tym, co znajdzie sam model językowy. To jest kryterium, czy projekt ma sens.
2. Rozbiór przez model językowy z przypięciem każdego węzła do fragmentu tekstu.
3. Ekran zatwierdzania rozbioru.
4. Poziom 2 dla jednej podstawy prawnej.
