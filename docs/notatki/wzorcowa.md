# Sprawa wzorcowa i sprawa z orzeczenia (agent 5): notatki

Stan na 4 grudnia 2026 r., gałąź `agent/wzorcowa`. Notatka robocza; uzupełniana w miarę pracy.

## Plan sprawy wzorcowej (ustalony przed zapisaniem danych)

- Strony: moja = powód (podwykonawca, „Podwykonawca sp. z o.o.”), przeciwnik = pozwany (generalny wykonawca, „Generalny Wykonawca S.A.”). Nazwy są zastępcze.
- Dokumenty: d1 umowa podwykonawcza nr 7/2026 (ryczałt 90 000 zł, termin 31 marca 2026, roboty dodatkowe tylko na pisemne zlecenie, zapłata 30 dni od doręczenia faktury po odbiorze, kara 0,2% za dzień zwłoki), d2 protokół odbioru końcowego z 14 kwietnia 2026 (bez zastrzeżeń), d3 korespondencja (zgłoszenie zakończenia 10 kwietnia, faktury wpłynęły 20 kwietnia, wezwanie 1 czerwca, odpowiedź pozwanego 8 czerwca).
- Pisma: p1 pozew (102 000 zł = 90 000 + 12 000 robót dodatkowych), p2 odpowiedź na pozew, p3 replika.
- Przepisy sprawdzone w API Sejmu 2026-12-04 (KC, Dz.U. 2026 poz. 795): art. 6, 483, 484, 498, 499, 647.

Wady wpisane celowo:

| Wada | Gdzie |
| --- | --- |
| przemilczane twierdzenie | p2 nie odnosi się do p1__t7 (faktury otrzymane 20 kwietnia) i p1__t8 (termin zapłaty upłynął) |
| zarzut bez podstawy | p2__a4 (wady i obniżenie wynagrodzenia, bez faktu i dowodu) |
| sprzeczność z własnym wcześniejszym pismem | p3__t4 (zakończenie 7 kwietnia) wyklucza p1__t3 (zakończenie 10 kwietnia) |
| twierdzenie sprzeczne z dokumentem | p2__t2 (protokół z zastrzeżeniami) wyklucza fakt__sf8 (odbiór bez zastrzeżeń) |
| własna: zarzut bez odpowiedzi | p3 nie odpowiada na zarzut potrącenia kary umownej p2__a3 |
| własna: zmiana stanowiska bez wyjaśnienia | p3__t5 (zlecenie e-mailem) zmienia p1__t5 (polecenie ustne) |
| własna: dowód spoza akt | p2 (oświadczenie o potrąceniu z 15 czerwca) i p3 (e-mail z 3 marca) |
| własna: zaprzeczone twierdzenie bez dowodu | p2__t5 (brak pisemnego zlecenia) zaprzeczone przez p3, bez dowodu pozwanego |
