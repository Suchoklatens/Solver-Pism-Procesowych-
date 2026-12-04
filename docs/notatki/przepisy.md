# Przepisy: brzmienie na dzień, akty po tytule, kontrola powołań

Notatki strumienia `agent/przepisy` z 4 grudnia 2026 r. Wszystkie dane o aktach pochodzą z API ELI Sejmu
z tego dnia; odpowiedzi potrzebne testom leżą w `test/fixtures/` (`akty-api.json`, `eli/`).

## Co jest w kodzie

- `prawo/na-dzien.js`: `utworzBrzmienieNaDzien({ klient, sprawdzStan })` zwraca
  `brzmienieNaDzien(akt, numer, 'RRRR-MM-DD')` → `{ status, dzien, artykul, tekst, zrodlo, regula, podstawa, teksty, nowelizacje, uwagi }`.
  Statusy: `potwierdzone`, `niepotwierdzone`, `brak_artykulu`, `blad`. Przy `niepotwierdzone` pole `tekst` jest puste,
  a brzmienia z rozważanych tekstów są w `teksty[].tekst`.
- `prawo/eli.js`: nowe funkcje klienta `aktPierwotny`, `opisTekstu`, `tekstyJednolite`, `granicaTekstu`, `szukaj`,
  opcja `artykul(akt, numer, { dokladnie: true })` i opcja klienta `odstepMs`. Stare wywołania działają jak dotąd.
- `prawo/akty.js`: 38 aktów (było 13), każdy z datą aktu; `ustalAktZTytulu` dla „ustawy z dnia … o …” spoza listy.
- `prawo/cytowania.js`: skróty z listy aktów, sprawdzane od najdłuższego; nazwy „Prawo …”, „Ordynacja podatkowa”,
  „Konstytucja”, „Kodeks postępowania w sprawach o wykroczenia”, „ustawa o …”.
- `prawo/kontrola-powolan.js`: opcja `naDzienZdarzenia`, pole `p.brzmienie`, usterki `brzmienie_niepotwierdzone`
  (ostrzeżenie) i `brzmienie_inne_niz_dzis` (uwaga); akt ustalany po tytule.
- `prawo/stan-tekstu.js`: poprawka (patrz niżej, „Błędy znalezione po drodze”).
- `prawo/cli.js`: `na-dzien <akt> <numer> <RRRR-MM-DD>`, trzeci argument `powolania` (data zdarzenia),
  zmienna `ELI_ODSTEP_MS`.

## Jak działa brzmienie na dzień

Metoda z legal-cite-pl (`legal_cite/na_dzien.py`). Brane są dwa teksty: „przed” (ostatni tekst jednolity ze stanem prawnym
nie późniejszym niż dzień; gdy go nie ma, tekst pierwotny aktu) i „po” (następny).

1. Reguła 1: tekst „przed” obejmuje tylko zmiany obowiązujące już w tym dniu, a żadna zmiana, której nie obejmuje,
   nie weszła w życie do tego dnia.
2. Reguła 2: artykuł brzmi tak samo w „przed” i w „po” (porównanie bez odstępów, nagłówka i różnic w cudzysłowach),
   a „przed” nie drukuje zmian z wyprzedzeniem.
3. Reguła 3: ten sam warunek co w regule 1, ale dla tekstu „po”.

O tym, które zmiany tekst obejmuje, decyduje odwołanie „Nowelizacje po tekście jednolitym” w metadanych tego tekstu
oraz kolejność pozycji w dzienniku (nowelizacja ogłoszona po tekście nigdy nie jest w nim uwzględniona; tak jest
z KPC i Dz.U. 2026 poz. 1608, której ELI nie wpisało na tę listę). Daty: z wykazu „Akty zmieniające” aktu
oraz, dla nowelizacji po tekście „przed”, z przepisów końcowych (`stan-tekstu.js`). Przy rozbieżności brana jest data
mniej korzystna dla potwierdzenia.

Uwaga do opisu reguły 3 w zleceniu: zlecenie opisywało ją jako „data po najnowszym tekście jednolitym i żadna nowelizacja
jeszcze nie weszła w życie”. W `na_dzien.py` reguła 3 brzmi inaczej: „wszystkie nowelizacje z okresu między przed a po
weszły w życie najpóźniej we wskazanym dniu → brzmienie z po”. Przeniesiona jest wersja z kodu. Przypadek ze zlecenia
mieści się w regule 1 (tekst „przed” jest wtedy najnowszy).

## Próby na żywo (4 grudnia 2026 r.)

Odstęp między zapytaniami 2 s. KPC, tekst jednolity Dz.U. 2026 poz. 468.

| Wywołanie | Wynik |
| --- | --- |
| `na-dzien DU/1964/296 460 2026-08-01` | `niepotwierdzone`: poz. 830 i poz. 473 weszły w życie 2026-07-08, a tekst 468 ich nie obejmuje; nowszego tekstu nie ma. Wskazówka: poz. 473 „wymienia artykuł”, poz. 830 nie. |
| `na-dzien DU/1964/296 460 2026-06-01` | `potwierdzone`, reguła 1, brzmienie z PDF tekstu 468 |
| `na-dzien DU/1964/296 460 2025-06-01` | `potwierdzone`, reguła 2: to samo brzmienie w Dz.U. 2024 poz. 1568 (HTML, stan 2024-10-09) i 2026 poz. 468 (PDF) |
| `ustalAktZTytulu('ustawy z dnia 14 czerwca 2024 r. o ochronie sygnalistów')` | DU/2024/928, „data i tytuł zgodne” |
| `powolania` z „art. 460 § 1 k.p.c.”, zdarzenie 2026-08-01 | `tekst_wyprzedzony` (teraz 5 nowelizacji, pierwsza od 2026-07-08, DU/2026/473) i `brzmienie_niepotwierdzone` z listą poz. 473 i 830 |

Treść art. 460 KPC po zmianie z poz. 473 jest w kopii tej ustawy w `third_party/stillaw/tests/fixtures/texts/DU_2026_473.txt`
(art. 2 pkt 3). Tekst 468 ma brzmienie sprzed tej zmiany, co zgadza się z wynikiem.

Daty z wykazu „Akty zmieniające” KPC i daty odczytane z przepisów końcowych zgadzają się dla wszystkich pięciu nowelizacji
po tekście 468 (473, 830, 1003, 1046, 1296). Dla poz. 1003 pole `entryIntoForce` całej ustawy (2026-08-11) jest inne
niż data w wykazie (2026-10-28). To potwierdza, że data w wykazie dotyczy zmian w tej ustawie, a nie całej nowelizacji.

## Wyszukiwarka ELI

Specyfikacja OpenAPI: `https://api.sejm.gov.pl/eli/openapi/`. Parametry `/acts/search` według niej: `date` (data aktu,
czyli „z dnia”), `dateFrom`/`dateTo`, `dateEffect`/`dateEffectFrom`/`dateEffectTo`, `pubDate`/`pubDateFrom`/`pubDateTo`
(data ogłoszenia), `title`, `type`, `year`, `publisher`, `position`, `volume`, `keyword`, `inForce`, `limit`, `offset`,
`sortBy`, `sortDir`, `exile`. Sprawdzone: `date=2005-07-28&type=Ustawa` zwraca 21 ustaw z tego dnia. Parametry
`announcementDateFrom`/`announcementDateTo` (opisane w `third_party/prawo-pl-eli`) są ignorowane, a `dateFrom=dateTo=2005-07-28`
razem z `title` dało 0 wyników, więc kod używa `date`.

Metadane tekstu jednolitego mają pole `legalStatusDate` (stan prawny). Dla Dz.U. 2026 poz. 468 jest to 2026-03-25,
a z obwieszczenia odczytanego z PDF wychodzi 24 marca 2026 r. Kod bierze wcześniejszą datę i dopisuje uwagę.

## Błędy znalezione po drodze (poprawione)

1. `prawo/cytowania.js`: „k.p.k.” i „k.p.a.” były rozpoznawane jako „k.p.” (Kodeks pracy), a „k.k.w.” jako „k.k.”,
   bo alternatywa w wyrażeniu regularnym zatrzymywała się na krótszym skrócie. Kontrola sprawdzała więc art. z k.p.k.
   w Kodeksie pracy. Teraz skróty są sprawdzane od najdłuższego; test w `test/akty.test.js`.
2. `prawo/stan-tekstu.js` (port stillaw, ten sam błąd jest w oryginale): nowelizacja ogłoszona tego samego dnia co tekst
   jednolity była pomijana. KPC: tekst poz. 468 i nowelizacja poz. 473, obie z 7 kwietnia 2026 r. Wynik dla KPC na
   2026-12-04 zmienia się z „4 nowelizacje” na „5 nowelizacji, pierwsza od 2026-07-08 (DU/2026/473)”.
3. Gdy przy „ustawie z dnia … o …” stał adres tekstu jednolitego, kontrola czytała artykuł z tego (być może starego) tekstu.
   Teraz akt ustalony z tytułu ma pierwszeństwo, a adres trafia do porównania z najnowszym tekstem.

## Propozycje zmian w plikach innych strumieni

### README.md

- „Co działa”: dopisać punkt „Brzmienie na dzień zdarzenia (`prawo/na-dzien.js`). Brzmienie artykułu w danym dniu
  z tekstów jednolitych sprzed tego dnia i po nim oraz z wykazu zmian w ELI. Potwierdza je tylko trzema regułami
  z legal-cite-pl; w pozostałych przypadkach pokazuje oba brzmienia i nowelizacje z datami.”
- „Uruchomienie”: dopisać `node prawo/cli.js na-dzien DU/1964/296 460 2026-06-01` i
  `node prawo/cli.js powolania pismo.txt 2026-12-04 2026-08-01   # z datą zdarzenia`.
- „Przykład kontroli powołań”: wynik dla KPC zmienia się na „obowiązuje 5 nowelizacji, pierwsza od 2026-07-08”
  (poprawka 2 wyżej); przykład trzeba wygenerować ponownie.
- Akapit o rozpoznawaniu aktów: „lista w `prawo/akty.js`, 38 aktów”, plus „akt powołany jako »ustawy z dnia … o …«
  jest ustalany wyszukiwarką ELI po dacie i tytule”.
- „Czego jeszcze nie ma”: zastąpić punkt o brzmieniu na dzień punktem „Ustalania brzmienia z samej treści nowelizacji,
  gdy nie da się go potwierdzić tekstami jednolitymi (w legal-cite-pl stan »ustalone z treści nowelizacji«).”
- Liczba testów: `npm test` daje teraz 77 testów (było 53).

### ZRODLA.md

Przenieść legal-cite-pl z tabeli „Pobrane i niewykorzystane” do „Używane przez kod” i dopisać sekcję:

> | [apiotrowski-afk/legal-cite-pl](https://github.com/apiotrowski-afk/legal-cite-pl) | b6113a5 | Apache-2.0 | Metoda brzmienia na dzień przeniesiona z Pythona na JavaScript, patrz niżej. Oryginał w `third_party/legal-cite-pl/`. |
>
> ### Port legal-cite-pl
>
> Plik źródłowy: `legal_cite/na_dzien.py` (578 linii), commit b6113a5 z 12 listopada 2026 r. Autor: Adam Piotrowski, licencja Apache-2.0.
> Kopia pliku i licencji: `third_party/legal-cite-pl/`.
>
> | Część oryginału | Gdzie jest teraz | Stan |
> | --- | --- | --- |
> | Trzy reguły potwierdzania brzmienia (`verify_article_na_dzien`) | `prawo/na-dzien.js` | Przeniesione; reguły 1 i 3 jako jeden warunek na tekście „przed” albo „po”; to, które nowelizacje tekst obejmuje, wynika z odwołania „Nowelizacje po tekście jednolitym” i kolejności pozycji, a nie z okna dat ogłoszenia |
> | Wybór tekstów „przed” i „po” (`_teksty`) | `prawo/na-dzien.js`, `prawo/eli.js` | Przeniesione; granica stanu prawnego z pola `legalStatusDate` i z obwieszczenia (wcześniejsza z dwóch), a nie z daty ogłoszenia |
> | Tekst drukujący zmianę z wyprzedzeniem (`_jeszcze_nie`, odnośniki w PDF) | `prawo/na-dzien.js` | Zastąpione: z dat w wykazie zmian i z przypisów artykułu |
> | Wzmianki o artykule w nowelizacji (`_segment`, `_wymienia`, `_uchyla`, `_calosciowa`) | `prawo/na-dzien.js` | Przeniesione jako wskazówki w liście nowelizacji; nie zmieniają statusu. Fragment nowelizacji zaczyna się od „Art. N. W ustawie z dnia …” |
> | Stan „ustalone z treści nowelizacji” | brak | Pominięte celowo: narzędzie mówi tylko „potwierdzone” albo „niepotwierdzone” |
> | Akty UE, odczyt PDF przez eli2md, kontrola wierności PDF, pamięć na dysku, serwer MCP | brak | Pominięte; PDF czyta `prawo/pdf.js` |
>
> Testy oryginału (`testy/na_dzien.py`) wymagają sieci i nie zostały przeniesione. Testy portu: `test/na-dzien.test.js`
> (bez sieci, z prawdziwymi metadanymi KPC w `test/fixtures/eli/`).

Do „Połączenia portów” dopisać zdanie o poprawce w `stan-tekstu.js` (nowelizacja z tego samego dnia co tekst jednolity)
i o skrótach w `cytowania.js` (sprawdzane od najdłuższego).

### docs/projekt.md

Wiersz „Wymogi formalne”: „Jest kontrola powołań: czy artykuł istnieje, czy obowiązuje, czy tekst jednolity jest aktualny
na dany dzień i jak artykuł brzmiał w dniu zdarzenia (potwierdzone albo niepotwierdzone)”.

### web/app.js i index.html

Strona może dostać pole „data zdarzenia” obok „na dzień”. Wpięcie:

```js
import { utworzBrzmienieNaDzien } from '../prawo/na-dzien.js';
const brzmienieNaDzien = utworzBrzmienieNaDzien({ klient, sprawdzStan });
const kontrolujPowolania = utworzKontrolePowolan({ klient, sprawdzStan, brzmienieNaDzien });
// …
await kontrolujPowolania(tekst, { naDzien: $('na-dzien').value || undefined, naDzienZdarzenia: $('data-zdarzenia').value || undefined });
```

Każde powołanie ma wtedy `p.brzmienie` (status, reguła, tekst, źródło, nowelizacje). Brzmienie na dzień pobiera
więcej niż sama kontrola: dla KPC kilkanaście zapytań i jeden PDF na tekst jednolity. W przeglądarce warto podać
klientowi `odstepMs` (np. 500–1000), żeby API nie odpowiadało 503.

## Do weryfikacji przez prawnika

1. Reguła 2 zakłada, że artykuł o tym samym brzmieniu przed dniem i po nim nie był w międzyczasie zmieniony i przywrócony.
   Tak samo zakłada oryginał.
2. Wnioskowanie „nowelizacja ogłoszona przed tekstem jednolitym i nieobecna na liście »Nowelizacje po tekście
   jednolitym« jest w tym tekście uwzględniona” opiera się na tym, jak ELI prowadzi tę listę. Przykład: KPC, poz. 26
   (w życie 2026-04-13) przy tekście 468 ze stanem na 2026-03-24/25. Dla dni przed 13 kwietnia 2026 r. narzędzie
   uznaje, że tekst 468 drukuje tę zmianę z wyprzedzeniem, i nie potwierdza żadnego artykułu KPC, także tych,
   których poz. 26 nie dotyczy.
3. Granica stanu prawnego tekstu 468: ELI podaje 2026-03-25, odczyt obwieszczenia z PDF 24 marca 2026 r. Trzeba
   zajrzeć do obwieszczenia.
4. Wyroki TK, które nie trafiły do wykazu „Akty zmieniające” ani na listę „Nowelizacje po tekście jednolitym”,
   są dla narzędzia niewidoczne.
5. Nowelizacje działające wstecz: przy zmianie bez żadnej daty narzędzie zakłada, że ustawa ogłoszona po dniu zdarzenia
   nie weszła w życie przed nim.
6. Tekst pierwotny jako podstawa (dni sprzed pierwszego tekstu jednolitego w API): poszczególne przepisy aktu mogły
   wejść w życie w innych terminach niż cały akt; narzędzie tego nie sprawdza.
7. Skróty dopisane do `prawo/akty.js` (u.k.s.c., p.u., u.p.k., u.k.k., u.k.w.h., u.o.p.l., u.w.l., p.p.m., p.b., p.z.p.,
   u.s.g., u.d.i.p., u.g.n., u.p.z.p., u.p.e.a., p.r.d., u.p.n., u.s.u.s., u.p.d.o.f., u.p.d.o.p., k.k.s., k.p.w.)
   wybrałem jako powszechnie używane; ich powszechność to moja ocena, nie dane z API. Prawo restrukturyzacyjne,
   ustawa o przeciwdziałaniu nadmiernym opóźnieniom w transakcjach handlowych i Konstytucja są tylko pod nazwą.
   „Konstytucja” bez dopisku jest wiązana z Konstytucją RP.
8. Tytuł DU/2013/403 w ELI to „o przeciwdziałaniu nadmiernym opóźnieniom w transakcjach handlowych”; wcześniejszy tytuł
   tej ustawy nie jest rozpoznawany (nie sprawdzałem go w API).
9. Pola `wymienia`/`uchyla` to wyszukiwanie numeru w tekście nowelizacji odczytanym z PDF. Brak wzmianki nie znaczy
   „bez zmian”.

## Czego nie zrobiłem

- Stanu „ustalone z treści nowelizacji” z oryginału: zlecenie wymagało tylko „potwierdzone” albo „niepotwierdzone”.
- Rozdziału artykułu (oryginał sprawdza też „uchyla się rozdział N”): wymagałoby struktury rozdziałów z HTML i PDF.
- Odczytu dat z przepisów końcowych nowelizacji między tekstami „przed” i „po”, gdy po tekście „przed” jest ponad
  12 nowelizacji (stare teksty jednolite): wtedy są tylko daty z wykazu ELI i jest o tym uwaga.
- Rozporządzeń po tytule: `ustalAktZTytulu` obsługuje tylko „ustawy z dnia …”.
