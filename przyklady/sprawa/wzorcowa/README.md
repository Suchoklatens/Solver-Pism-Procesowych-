# Sprawa wzorcowa (zmyślona)

Wzorzec do sprawdzania pojedynku pism: sprawa w kształcie z `docs/notatki/kontrakty-pojedynek.md` (wersja 3), z ręcznymi rozbiorami i oczekiwanym raportem po każdej rundzie. Wszystko jest zmyślone; nazwy stron („Podwykonawca sp. z o.o.”, „Generalny Wykonawca S.A.”, „Sąd Rejonowy w Przykładowie”) są zastępcze.

| Plik | Zawartość |
| --- | --- |
| `sprawa.json` | Sprawa: strony, 3 dokumenty, 11 faktów (10 zatwierdzonych), 3 pisma z tekstem, rozbiorem i zatwierdzeniami |
| `oczekiwania.json` | Oczekiwany raport rundy po p1, p2, p3 z obu perspektyw, z uzasadnieniem każdej pozycji |
| `../generatory/zbuduj-wzorcowa.js` | Generator `sprawa.json`; teksty i rozbiory pisane ręcznie, pozycje cytatów liczy kod |

Zmiana tekstu albo rozbioru: popraw generator, uruchom `node przyklady/sprawa/generatory/zbuduj-wzorcowa.js`, potem `node --test test/pojedynek-wzorcowa.test.js`.

## Sprawa

Podwykonawca (powód, „moja” strona) wykonał dla generalnego wykonawcy (pozwany, przeciwnik) kanalizację deszczową na podstawie umowy podwykonawczej nr 7/2026 z 2 lutego 2026 r.: ryczałt 90 000 zł, termin do 31 marca 2026 r., roboty dodatkowe tylko na pisemne zlecenie, zapłata 30 dni od doręczenia faktury końcowej, kara umowna 0,2% ryczałtu za dzień zwłoki. Zakończenie robót zgłoszono 10 kwietnia, odbiór bez zastrzeżeń 14 kwietnia, faktury (90 000 zł i 12 000 zł za roboty dodatkowe) wpłynęły 20 kwietnia 2026 r.

| Id | Dokument |
| --- | --- |
| d1 | Umowa podwykonawcza nr 7/2026 (wyciąg) |
| d2 | Protokół odbioru końcowego z 14 kwietnia 2026 r. |
| d3 | Korespondencja stron (zgłoszenie zakończenia, pismo przewodnie z pieczęcią wpływu faktur, wezwanie do zapłaty, odpowiedź pozwanego) |

| Id | Pismo | Strona | Data |
| --- | --- | --- | --- |
| p1 | Pozew o zapłatę 102 000 zł (art. 647 KC) | moja | 2026-07-15 |
| p2 | Odpowiedź na pozew: oddalenie; zaprzeczenie odbioru bez zastrzeżeń i zlecenia robót dodatkowych, zarzut potrącenia kary umownej (art. 483 § 1, 498 § 1 KC), zarzut wad | przeciwnik | 2026-09-10 |
| p3 | Replika | moja | 2026-10-20 |

Fakt `sf10` (wezwanie do zapłaty) jest wyciągnięty przez model i niezatwierdzony: nie powinien trafić do mapy. Nic się do niego nie odwołuje.

Przepisy cytowane w pismach (art. 6, 483 § 1, 498 § 1, 647 KC) sprawdzono 4 grudnia 2026 r. poleceniem `node prawo/cli.js artykul DU/1964/93 <nr>` (tekst jednolity Dz.U. 2026 poz. 795). Pisma przytaczają art. 647 KC w skrócie, a art. 498 § 1 KC omówieniem.

Rozbiory pominęły wnioski o koszty procesu (wniosek akcesoryjny bez reguły dałby tylko `zadanie_bez_podstawy`) i zdanie pozwu o braku zapłaty (pkt 8): to świadome uproszczenie, więc kontrola „przemilczane” nie dotyczy tych zdań.

## Wady wpisane celowo

| # | Wada | Gdzie | Oczekiwany wynik |
| --- | --- | --- | --- |
| 1 | Przemilczane twierdzenie | p2 nie odnosi się do p1__t6 (faktury otrzymane 20 kwietnia) ani p1__t7 (termin zapłaty upłynął 20 maja) | stan `przemilczane` po p2 i p3; `niezaprzeczone` w kontroli pojedynczego pisma p2 |
| 2 | Zarzut bez podstawy | p2__a4: „roboty powoda są wadliwe, co uzasadnia obniżenie wynagrodzenia”, bez faktu, dowodu i przepisu | zarzut `bez_podstawy`; `atak_bez_podstaw` |
| 3 | Sprzeczność z własnym wcześniejszym pismem | p3__t2 (zakończenie 7 kwietnia) wyklucza p1__t3 (zakończenie 10 kwietnia) | `sprzecznosc_z_wlasnym_pismem` (usterka powoda) |
| 4 | Twierdzenie sprzeczne z dokumentem | p2__t1 (protokół z zastrzeżeniem usunięcia usterek) wyklucza fakt__sf8 (protokół: „Roboty odebrano bez zastrzeżeń.”) | `sprzecznosc_z_dokumentem` (ostrzeżenie, bo fakt ma status `z_dokumentu`) |
| 5 | Własna: zarzut bez odpowiedzi | p3 nie odnosi się do zarzutu potrącenia kary umownej p2__a3 | zarzut `bez_odpowiedzi`; `zarzut_bez_odpowiedzi` (usterka powoda) |
| 6 | Własna: zmiana stanowiska bez wyjaśnienia | p3__t3 (zlecenie e-mailem) zmienia p1__t5 (polecenie ustne) | `zmiana_stanowiska_bez_wyjasnienia` |
| 7 | Własna: dowód spoza akt | p2__o6 (oświadczenie o potrąceniu z 15 czerwca) i p3__o3 (e-mail z 3 marca): żadnego nie ma wśród d1–d3; w rozbiorze `oparcie.wskazuje` z opisowym identyfikatorem | `dowod_spoza_akt` dla obu stron; nie dla p1__o5 (zeznania świadka nie wskazują dokumentu) |
| 8 | Własna: zaprzeczone twierdzenie bez dowodu | p2__t3 („nie wystawił pisemnego zlecenia”) bez dowodu, zaprzeczone w p3 | po p3: punkt do odpowiedzi pozwanego; usterka `zaprzeczone_bez_dowodu` opcjonalna, bo kontrakt nie mówi, czy powstaje od razu, czy dopiero gdy pozwany złoży kolejne pismo bez dowodu (tak liczy silnik pojedynku) |

Kody kontroli między pismami (3–8) to nazwy opisowe: kontrakt wymienia kontrole, ale nie ich kody. Tabela `aliasy_kodow` w `oczekiwania.json` mapuje je na kody silnika pojedynku (gałąź `agent/pojedynek-silnik`, np. `sprzecznosc_z_dokumentem` → `sprzeczne_z_faktem`). Słownik stanów żądania (`wynika`, `nie_wynika`, `zalezy_od_oceny`) też pochodzi z notatki silnika, bo kontrakt go nie ustala.

Pole `oparcie.wskazuje` jest spoza kontraktu (dodał je silnik pojedynku). Dokument, którego nie ma w aktach, dostaje w nim identyfikator opisowy (`oswiadczenie-o-potraceniu`, `email-z-3-marca`), bo rozbiór nie ma innego sposobu, by go wskazać.

Oczekiwania obejmują też to, czego być nie powinno (`usterki.zakazane`), m.in. `chybiony` dla kontrataków repliki (zlecenie wymaga usunięcia tego braku) i `dowod_spoza_akt` dla dokumentów, które są w aktach.

## Granice wzorca

- Silnik ocenia żądania strukturalnie, bez kwot: potrącenie 1 800 zł trafia w całe żądanie 102 000 zł. Wzorzec przyjmuje to tak, jak jest (żądanie powoda `nie_wynika` po p2, oddalenie `wynika`), zamiast udawać częściowe oddalenie.
- Stan twierdzenia, na które druga strona jeszcze nie miała okazji odpowiedzieć, nie jest w kontrakcie nazwany; wzorzec przyjmuje `przemilczane` albo brak elementu.
- Gdzie kontrakt nie przesądza wyniku, pozycja ma pole `akceptowane` i uzasadnienie (np. p1__t5 po p3, p2__a4 po p3).
