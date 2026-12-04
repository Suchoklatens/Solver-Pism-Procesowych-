% Solverito, poziom 2 (zgodność reguły z wzorcem z biblioteki) i ciężar dowodu z poziomu 3.
% Dołączany do poziom1.lp tylko wtedy, gdy sprawdzenie dostało bibliotekę podstaw prawnych.
% Wejście z silnik/biblioteka.js:
%
%   wzorzec(R,W)                 reguła R rozbioru powołuje podstawę W z biblioteki
%   wzorzec_nieznany(R,W)        reguła wskazuje podstawę, której biblioteka nie ma
%   wzorzec_przeslanka(W,P)      P jest przesłanką podstawy W
%   obowiazkowa(W,P)             reguła powołująca W musi mieć przesłankę odpowiadającą P
%   ciezar(W,P,S)                dowód przesłanki P obciąża stronę S: dochodzacy albo zobowiazany
%   wzorzec_niezweryfikowany(W)  prawnik nie zatwierdził jeszcze podstawy W
%   zarzut_wzorca(W,X)           przeciwnik może podnieść zarzut X przeciw roszczeniu z podstawy W
%
% Z rozbioru (silnik/fakty.js): odpowiada(Pn,P), oparcie_typ(O,Typ), uprzedza(T,X).

#defined wzorzec/2.
#defined wzorzec_nieznany/2.
#defined wzorzec_przeslanka/2.
#defined obowiazkowa/2.
#defined ciezar/3.
#defined wzorzec_niezweryfikowany/1.
#defined zarzut_wzorca/2.

% ---------------------------------------------------------------- poziom 2: reguła a wzorzec

pokryta(R,P) :- wzorzec(R,W), regula_przeslanka(R,Pn), odpowiada(Pn,P), wzorzec_przeslanka(W,P).
przeslanka_pominieta(R,P) :- wzorzec(R,W), wzorzec_przeslanka(W,P), obowiazkowa(W,P), not pokryta(R,P).
luka(przeslanka_pominieta,R) :- przeslanka_pominieta(R,_), w_pismie(R).

ma_odpowiednik(R,Pn) :- wzorzec(R,W), regula_przeslanka(R,Pn), odpowiada(Pn,P), wzorzec_przeslanka(W,P).
przeslanka_spoza_wzorca(R,Pn) :- wzorzec(R,_), regula_przeslanka(R,Pn), not ma_odpowiednik(R,Pn).

niepewny_wzorzec(W,Z) :- wzorzec(R,W), wzorzec_niezweryfikowany(W), zadanie_pisma(Z), nizej(R,Z).

% ---------------------------------------------------------------- poziom 3: uprzedzenie zarzutów
% Twierdzenie uprzedzające zarzut służy żądaniu, przeciw któremu przeciwnik mógłby ten zarzut podnieść.

pod(T,Z) :- uprzedza(T,X), w_pismie(T), wzorzec(R,W), zarzut_wzorca(W,X), regula_skutek(R,Z), zadanie_pisma(Z).
znany_zarzut(T,X) :- uprzedza(T,X), wzorzec(R,W), zarzut_wzorca(W,X), regula_skutek(R,Z), zadanie_pisma(Z).
zarzut_nieznany(T,X) :- uprzedza(T,X), w_pismie(T), not znany_zarzut(T,X).

% ---------------------------------------------------------------- poziom 3: ciężar dowodu
% Autor pisma dochodzi roszczenia z reguły R (reguła należy do pisma). Dowód przesłanki obciąża
% dochodzącego albo zobowiązanego według biblioteki (art. 6 KC).

ciezar_pn(Pn,S) :- wzorzec(R,W), w_pismie(R), regula_przeslanka(R,Pn), odpowiada(Pn,P), ciezar(W,P,S).
obciaza_autora(T) :- spelnia(T,Pn), w_pismie(T), ciezar_pn(Pn,dochodzacy).
dowod_obciaza_przeciwnika(T) :- spelnia(T,Pn), w_pismie(T), ciezar_pn(Pn,zobowiazany), not obciaza_autora(T).

% fakty niewymagające dowodu albo udowodnione: art. 228 § 1 i art. 229 KPC
wystarcza(dowod).
wystarcza(przyznanie).
wystarcza(fakt_powszechnie_znany).
ma_dowod(T)       :- wspiera(O,T), oparcie_typ(O,Typ), wystarcza(Typ).
ma_domniemanie(T) :- wspiera(O,T), oparcie_typ(O,domniemanie).

% Zostaje tylko brak zaprzeczenia: sąd „może” uznać fakt za przyznany (art. 230 KPC).
% Twierdzenie bez żadnego oparcia zgłasza już poziom 1 (fakt_bez_oparcia).
brak_dowodu(T) :- obciaza_autora(T), wspiera(_,T), not ma_dowod(T), not ma_domniemanie(T).
luka(brak_dowodu,T) :- brak_dowodu(T).
dowod_przez_domniemanie(T) :- obciaza_autora(T), ma_domniemanie(T), not ma_dowod(T).
dowod_po_stronie_przeciwnika(T) :- dowod_obciaza_przeciwnika(T), not ma_dowod(T).

#show przeslanka_pominieta/2.
#show przeslanka_spoza_wzorca/2.
#show wzorzec_nieznany/2.
#show niepewny_wzorzec/2.
#show zarzut_nieznany/2.
#show brak_dowodu/1.
#show dowod_przez_domniemanie/1.
#show dowod_po_stronie_przeciwnika/1.
