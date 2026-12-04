# Notatki: kontrole formalne i typy pism (gałąź agent/formalne)

Stan na 2026-12-04. Pliki tego strumienia: `formalne/`, `schemat/metryka.schema.json`, `przyklady/typy/`, `przyklady/indeks.json`, `test/typy.test.js`, `test/formalne*.test.js`, `docs/typy-pism.md`, ta notatka.

## Jak działają kontrole formalne

- Wejście: metryka (`schemat/metryka.schema.json`). Pole pominięte znaczy „nie wiem”, `false` albo pusty napis znaczy „pismo tego nie zawiera”. Metryka nie zawiera danych osób, tylko informację, czy pismo je podaje.
- `formalne/sprawdz.js`: `sprawdzFormalne({ typ, metryka, tekst, naDzien })` zwraca `{ usterki, wyliczenia }`. Każda usterka ma `zrodlo` z identyfikatorem parametru, jednostką, adresem tekstu jednolitego i statusem.
- `formalne/pola.js`: `POLA_METRYKI` (formularz) i `TYPY_PISM` (`pozew`, `apelacja`, `zazalenie`, `pismo_procesowe`).
- `formalne/parametry.js`: wszystkie parametry prawne. **Wybór:** plik źródłowy to moduł JS, bo import JSON w przeglądarce wymaga atrybutów importu, których nie obsługują wszystkie przeglądarki. `formalne/parametry.json` jest kopią do czytania; odświeża ją `node formalne/cli.js parametry`, a test pilnuje równości.
- `formalne/terminy.js` (art. 111, 112, 115 KC przez art. 165 § 1 KPC), `formalne/kalendarz.js` (dni wolne z ustawy, Wielkanoc algorytmem), `formalne/oplaty.js` (art. 13, 13a, 18, 21 u.k.s.c.).
- Wiersz poleceń: `node formalne/cli.js sprawdz metryka.json [RRRR-MM-DD] [pismo.txt]`, `node formalne/cli.js termin 2026-12-10 2 tygodnie`.

## Parametry sprawdzone u źródła i niezweryfikowane

Sprawdzone u źródła 2026-12-04 (cytaty w `formalne/parametry.js`):

- KPC, tekst jednolity Dz.U. 2026 poz. 468: art. 126 § 1, § 1^1, § 2, § 2^1, § 3; art. 126^1 § 1 i 3; art. 126^2 § 1; art. 128 § 1; art. 130 § 1; art. 165 § 1 i 2; art. 167; art. 187 § 1; art. 368 § 1 i 2; art. 369 § 1 i 1^1; art. 373 § 1; art. 394 § 2 i 3. Przejrzane nowelizacje: DU/2026/473, 830, 1003, 1046, 1296 (w mocy) i 1608 (w mocy od 2027-01-03, zmienia tylko art. 477^14 według tekstu z druku nr 3011; tekst ogłoszony nie był dostępny w API). Żadna nie zmienia tych jednostek.
- KC, Dz.U. 2026 poz. 795 (bez nowelizacji): art. 111, 112, 115.
- Ustawa o kosztach sądowych w sprawach cywilnych, Dz.U. 2025 poz. 1228: art. 8 ust. 3, art. 10, art. 13 ust. 1 i 2, art. 13a, art. 13e, art. 18 ust. 1 i 2, art. 21. Przejrzane nowelizacje: DU/2026/346 (w mocy od 2028-09-30), 473, 1003. Żadna nie zmienia tych jednostek.
- Ustawa o dniach wolnych od pracy, Dz.U. 2025 poz. 296 (bez nowelizacji): art. 1, z przypisem o Wigilii od 2025-02-01.

Niezweryfikowane:

- `swieta_ruchome_daty`: drugi dzień Wielkiej Nocy = Wielkanoc + 1, Zielone Świątki = + 49, Boże Ciało = + 60. Ustawa wymienia święta z nazwy; przesunięcia to reguła kalendarza kościelnego, nie przepis.
- Lista dni wolnych przed 2025-02-01 (kod ostrzega dla takich dat).

Przeczytane, ale niewykorzystane w kodzie (kandydaci na następne kontrole): art. 480^2 § 2 i 480^3 KPC (termin i treść środka zaskarżenia od nakazu zapłaty), art. 398^2, 398^4, 398^5 KPC (skarga kasacyjna: dopuszczalność, elementy, termin dwóch miesięcy), art. 373^1 KPC (odpowiedź na apelację w dwa tygodnie), art. 129 § 2 KPA (odwołanie w 14 dni), art. 53 § 1 PPSA (skarga w 30 dni), art. 445 § 1 KPK (apelacja w 14 dni).

## Propozycje zmian w plikach, których nie zmieniam

- **`prawo/stan-tekstu.js` pomija nowelizacje.** Dla KPC `node prawo/cli.js stan DU/1964/296` wymienia cztery nowelizacje, ale nie DU/2026/473 (ogłoszona 2026-04-07, tego samego dnia co tekst jednolity, w mocy od 2026-07-08; zmienia m.in. art. 398^2 § 2). Dla u.k.s.c. pomija DU/2026/346. Dla KPK pomija DU/2026/421 (przywoływaną jako „Dz. U. z 2026 r. poz. 490 i 421”). Wszystkie trzy są w `references["Akty zmieniające"]` w ELI. Propozycja: brać nowelizacje z tej listy i porównywać datę wejścia w życie ze „stanem prawnym na dzień” z obwieszczenia, a nie datę ogłoszenia z datą tekstu jednolitego. Do tego ELI zna już DU/2026/1608 (KPC, od 2027-01-03) i DU/2026/1600 (KPK, od 2026-12-18) bez tekstu (`textPDF: false`); warto to zgłaszać jako „nowelizacja bez tekstu, nie da się sprawdzić”. Dla KPK `stan` pomija też DU/2026/187 (od 2028-05-19, zmienia tylko art. 180).
- **Przepisy w przykładach spoza KPC.** KPA (Dz.U. 2025 poz. 1691): ELI nie ma nowelizacji po tekście jednolitym. PPSA (Dz.U. 2026 poz. 143): DU/2026/846 zmienia art. 53 § 1 tylko o odesłanie do art. 3 § 2 pkt 4b; DU/2025/1882 nie została przejrzana. KPK (Dz.U. 2026 poz. 490): DU/2026/421, 638, 760, 882, 901 nie zmieniają art. 7, 17, 425, 427, 437, 438, 444, 445 (zmieniają art. 25, 87, 213, 332, 336, 607k–607zb); **DU/2026/1600 wchodzi w życie 2026-12-18 i jej tekstu nie ma w API**, więc art. 437 i 438 KPK w przykładzie apelacji karnej mogą się zmienić.
- **`schemat/pismo.schema.json` i `silnik/poziom1.lp`**: lista dwunastu propozycji w `docs/typy-pism.md`, sekcja „Proponowane zmiany schematu i solvera”. Najważniejsze: warunki dopuszczalności łączone przez „i”, ataki przeciwnika oceniane przez solver, typ ataku na ustalenia faktyczne i wpływ dla każdego typu ataku, rola `organ`.
- **`test/schemat.test.js`** kompiluje schemat Ajv w trybie ścisłym i wypisuje ostrzeżenia `strict mode`; nowe testy używają `strict: false`.
- **`third_party/lawpowers`** podaje maksymalną opłatę stosunkową 200 000 zł; od 2025-09-23 jest 100 000 zł (art. 13 ust. 2 u.k.s.c. w brzmieniu ustawy Dz.U. 2025 poz. 1157). Warto dopisać to do ZRODLA.md.
- **README.md**: „Pozostałych kontroli formalnych” w sekcji „Czego jeszcze nie ma” można zastąpić odesłaniem do `formalne/` (elementy pisma, opłata od pozwu i apelacji, termin apelacji i zażalenia). Liczba testów wzrosła z 53.
- **Aplikacja**: lista przykładów z `przyklady/indeks.json`; formularz metryki z `POLA_METRYKI` (pole `dotyczy` mówi, które pola pokazać dla danego typu).

## Do weryfikacji przez prawnika

1. Zaokrąglanie wartości przedmiotu sporu w górę do pełnego złotego (art. 126^1 § 3 KPC) także wtedy, gdy przedmiotem sprawy jest oznaczona kwota pieniężna, i liczenie opłaty od tak zaokrąglonej wartości (np. 20 000,01 zł → 20 001 zł → opłata 1001 zł).
2. Opłata stosunkowa z maksimum 100 000 zł dla pism wnoszonych po 2025-09-23; przepisy przejściowe ustawy Dz.U. 2025 poz. 1157 nie zostały przeczytane (czy dotyczą apelacji w sprawach wszczętych wcześniej).
3. Art. 13e u.k.s.c. (mediacja przed pozwem): kod nie liczy obniżenia, bo nie jest jasna kolejność obniżenia o 2/3 i zaokrąglenia z art. 21.
4. Które elementy traktować jako warunkowe (ostrzeżenie zamiast usterki): art. 126 § 1 pkt 5 (fakty i dowody poza pozwem) i § 2 pkt 2–3 (numer identyfikacyjny powoda).
5. Odpisy (art. 128 § 1) sprawdzane tylko przy formie papierowej.
6. Apelacja i zażalenie traktowane zawsze jako dalsze pisma (wymóg sygnatury z art. 126 § 2^1), pozew zawsze jako pierwsze.
7. Termin zażalenia liczony od daty podanej w metryce; wybór początku (doręczenie z uzasadnieniem, ogłoszenie, doręczenie bez uzasadnienia, art. 394 § 2) zostawiony użytkownikowi.
8. Data wniesienia: kod przyjmuje datę z metryki (złożenie, nadanie w placówce operatora wyznaczonego, art. 165 § 2, albo wniesienie elektroniczne, art. 165 § 4); nie sprawdza, czy placówka była placówką operatora wyznaczonego.
9. Przesunięcia świąt ruchomych względem Wielkanocy (+1, +49, +60) i algorytm Wielkanocy.
10. Reguły procesowe w przykładach (status `niezweryfikowana`) to parafrazy: art. 730^1 § 1 i 2, art. 168 i 169, art. 235^1 i 235^2 (uproszczone do przesłanek pozytywnych), art. 398^3 i 398^9, art. 203 § 1 i 3 (droga przez zgodę pozwanego wyprowadzona z § 3), art. 505 § 2 i 3 KPC; art. 77 § 1 KPA; art. 145 § 1 pkt 1 lit. a PPSA; art. 437 § 2 i 438 pkt 2 KPK.
