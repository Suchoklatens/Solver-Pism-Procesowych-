% Solverito, pojedynek: stan całej wymiany pism po ostatnim piśmie rundy.
% Dołączany do poziom1.lp. Rozbiór wejściowy to rzut mapy sporu na ostatnie pismo
% (silnik/pojedynek.js, rozbiorDlaPisma), więc zawiera węzły wszystkich pism do tego pisma
% i fakty ze stanu faktycznego jako twierdzenia dokumentu „stan-faktyczny”.
%
% Wejście z silnik/pojedynek.js:
%   tryb_pojedynek            ataki wszystkich pism oceniane tak samo (poziom1.lp: sporne, czynny)
%   strona_n(N,S)             strona węzła: moja, przeciwnik, sad; fakt ze stanu faktycznego: fakt
%   kolejnosc_n(N,K)          kolejność pisma, w którym jest węzeł (fakty: 0)
%   pismo_s(P,S,K)            pismo P strony S z kolejnością K
%   fakt_status(F,St)         z_dokumentu, bezsporny, sporny, nieustalony
%   dokument_akt(D)           dokument D jest w aktach sprawy
%
% Słownictwo stanów jest strukturalne: przyznane, przemilczane, zaprzeczone, odparty, bez odpowiedzi.
% Skutki przemilczenia i ocena dowodów należą do sądu; silnik oznacza je jako ocenę.

#defined strona_n/2.
#defined kolejnosc_n/2.
#defined pismo_s/3.
#defined fakt_status/2.
#defined dokument_akt/1.

strona_sporu(moja).
strona_sporu(przeciwnik).
druga(moja,przeciwnik).
druga(przeciwnik,moja).

kolejnosc(K) :- kolejnosc_n(_,K).
pisal_po(S,K) :- pismo_s(_,S,K2), strona_sporu(S), kolejnosc(K), K2 > K.

% ---------------------------------------------------------------- twierdzenia stron i stanowisko drugiej strony

wycofane(T) :- zmienia(_,T).
twierdzenie_s(T,S) :- twierdzenie(T), strona_n(T,S), strona_sporu(S), not wycofane(T).
% twierdzenie_o: także twierdzenia zmienione później przez autora; stanowisko drugiej strony wobec nich
% dalej się liczy i jest widoczne w odpowiedziach (kontrola między pismami zgłasza samą zmianę).
twierdzenie_o(T,S) :- twierdzenie(T), strona_n(T,S), strona_sporu(S).

stanowisko(T,zaprzecza,X,K) :- twierdzenie_o(T,S), druga(S,O), strona_n(X,O), atak_cel(X,T), kolejnosc_n(X,K).
stanowisko(T,zaprzecza,X,K) :- twierdzenie_o(T,S), druga(S,O), strona_n(X,O), wyklucza(X,T), kolejnosc_n(X,K).
stanowisko(T,przyznaje,X,K) :- twierdzenie_o(T,S), druga(S,O), strona_n(X,O), odeslanie_cel(X,T), odeslanie_typ(X,przyznanie), kolejnosc_n(X,K).
ma_stanowisko(T) :- stanowisko(T,_,_,_).

% liczy się stanowisko z najpóźniejszego pisma; zaprzeczenie i przyznanie w tym samym piśmie: zaprzeczone
nowsze(T,K)      :- stanowisko(T,_,_,K), stanowisko(T,_,_,K2), K2 > K.
biezace(T,R,X,K) :- stanowisko(T,R,X,K), not nowsze(T,K).
zaprzeczone(T)   :- biezace(T,zaprzecza,_,_).
przyznane(T)     :- biezace(T,przyznaje,_,_), not zaprzeczone(T).

% autor po zaprzeczeniu powtarza twierdzenie albo atakuje zaprzeczenie
podtrzymuje(T,Y) :- biezace(T,zaprzecza,X,K), twierdzenie_o(T,S), strona_n(Y,S), kolejnosc_n(Y,KY), KY > K, powtarza(Y,T).
podtrzymuje(T,Y) :- biezace(T,zaprzecza,X,K), twierdzenie_o(T,S), strona_n(Y,S), kolejnosc_n(Y,KY), KY > K, atak_cel(Y,X).
podtrzymuje(T,Y) :- biezace(T,zaprzecza,X,K), twierdzenie_o(T,S), strona_n(Y,S), kolejnosc_n(Y,KY), KY > K, wyklucza(Y,X).

stan_twierdzenia(T,zaprzeczone_i_podtrzymane) :- zaprzeczone(T), podtrzymuje(T,_).
stan_twierdzenia(T,zaprzeczone)               :- zaprzeczone(T), not podtrzymuje(T,_).
stan_twierdzenia(T,przyznane)                 :- przyznane(T).
% przemilczane tylko wtedy, gdy druga strona napisała coś po tym twierdzeniu
stan_twierdzenia(T,przemilczane) :- twierdzenie_o(T,S), druga(S,O), not ma_stanowisko(T), kolejnosc_n(T,K), pisal_po(O,K).

przez(T,X) :- biezace(T,_,X,_).
przez(T,Y) :- podtrzymuje(T,Y).

% ---------------------------------------------------------------- zarzuty drugiej strony

zaprzeczenie_twierdzenia(A) :- atak_typ(A,zaprzeczenie), atak_cel(A,T), twierdzenie(T).
zarzut_wobec(A,S) :- atak(A), strona_n(A,O), druga(O,S), not zaprzeczenie_twierdzenia(A).

podstawa_z_oparciem(A) :- spelnia(T,A), wspiera(_,T).
bez_podstawy_z(A) :- zarzut_wobec(A,_), not atak_typ(A,zaprzeczenie), not ma_podstawe(A).
bez_podstawy_z(A) :- zarzut_wobec(A,_), ma_podstawe(A), not regula_skutek(_,A), not podstawa_z_oparciem(A).

zadanie_s(Z,S) :- wezel(Z,zadanie,_), strona_n(Z,S), strona_sporu(S).
trafia(A) :- zarzut_wobec(A,S), atak_cel(A,Z), zadanie_s(Z,S).
trafia(A) :- zarzut_wobec(A,S), atak_cel(A,N), nizej(N,Z), zadanie_s(Z,S).
trafia(A) :- zarzut_wobec(A,S), atak_cel(A,N), atak(N), strona_n(N,S).
trafia(A) :- zarzut_wobec(A,S), atak_cel(A,N), nizej(N,B), atak(B), strona_n(B,S).
trafia(A) :- zarzut_wobec(A,_), sluzy(A).
chybiony_z(A) :- zarzut_wobec(A,_), not trafia(A).

odpowiedz_na(A,Y) :- zarzut_wobec(A,S), strona_n(Y,S), atak_cel(Y,A).
odpowiedz_na(A,Y) :- zarzut_wobec(A,S), strona_n(Y,S), odeslanie_cel(Y,A).
odpowiedz_na(A,Y) :- zarzut_wobec(A,S), strona_n(Y,S), atak_cel(Y,X), nizej(X,A).
odpowiedz_na(A,Y) :- zarzut_wobec(A,S), strona_n(Y,S), wyklucza(Y,X), spelnia(X,A).

czynny_b(A) :- czynny(A,baza).
stan_zarzutu(A,odparty)        :- zarzut_wobec(A,_), not czynny_b(A).
stan_zarzutu(A,bez_podstawy)   :- zarzut_wobec(A,_), czynny_b(A), bez_podstawy_z(A).
stan_zarzutu(A,chybiony)       :- zarzut_wobec(A,_), czynny_b(A), not bez_podstawy_z(A), chybiony_z(A).
stan_zarzutu(A,bez_odpowiedzi) :- zarzut_wobec(A,_), czynny_b(A), not bez_podstawy_z(A), not chybiony_z(A).

% ---------------------------------------------------------------- stan żądań obu stron

wynika_m(Z,W) :- zadanie_s(Z,_), w_pismie(Z), wynika(Z,W).
wynika_m(Z,W) :- zadanie_s(Z,_), not w_pismie(Z), trzyma(Z,W).

% ocena (świat bez(O) albo dowod(A)) może żądanie odebrać albo dać
krytyczny_m(X,Z) :- zadanie_s(Z,_), wynika_m(Z,baza), swiat(X), X != baza, not wynika_m(Z,X).
zyskuje(X,Z)     :- zadanie_s(Z,_), not wynika_m(Z,baza), swiat(X), X != baza, wynika_m(Z,X).
zalezy(Z) :- krytyczny_m(_,Z).
zalezy(Z) :- zyskuje(_,Z).

stan_zadania(Z,wynika)          :- zadanie_s(Z,_), wynika_m(Z,baza), not zalezy(Z).
stan_zadania(Z,nie_wynika)      :- zadanie_s(Z,_), not wynika_m(Z,baza), not zalezy(Z).
stan_zadania(Z,zalezy_od_oceny) :- zadanie_s(Z,_), zalezy(Z).

nie_wynika_b(Z) :- zadanie_s(Z,_), not wynika_m(Z,baza).
przyczyna(Z,atak,A)       :- nie_wynika_b(Z), zadanie_s(Z,S), druga(S,O), strona_n(A,O), czynny_b(A), atak_cel(A,Z).
przyczyna(Z,atak,A)       :- nie_wynika_b(Z), zadanie_s(Z,S), druga(S,O), strona_n(A,O), czynny_b(A), atak_cel(A,N), nizej(N,Z).
przyczyna(Z,przeslanka,P) :- nie_wynika_b(Z), przeslanka(P), nizej(P,Z), not spelnia(_,P), not regula_skutek(_,P).
przyczyna(Z,teza,C)       :- nie_wynika_b(Z), przeciw(Z,C), trzyma(C,baza).
przyczyna(Z,warunek,R)    :- zadanie_s(Z,_), warunek(R,Z), not trzyma(R,baza).
przyczyna(Z,ocena,O)      :- krytyczny_m(bez(O),Z).
przyczyna(Z,ocena,O)      :- zyskuje(bez(O),Z).
przyczyna(Z,dowod,A)      :- krytyczny_m(dowod(A),Z).
przyczyna(Z,dowod,A)      :- zyskuje(dowod(A),Z).

% ---------------------------------------------------------------- kontrole między pismami

% sprzeczność z własnym wcześniejszym pismem (bez zapowiedzianej zmiany stanowiska)
sprzecznosc_wlasna(T,T0) :- wyklucza(T,T0), strona_n(T,S), strona_n(T0,S), strona_sporu(S),
                            kolejnosc_n(T,K), kolejnosc_n(T0,K0), K0 < K, not zmienia(T,T0).
% zmiana stanowiska, której pismo nie popiera żadnym oparciem
zmiana_bez_wyjasnienia(T,T0) :- zmienia(T,T0), strona_n(T,S), strona_sporu(S), not wspiera(_,T).
% zmiana stanowiska z dowodem nowej wersji: solver nie widzi, czy pismo wyjaśnia samą zmianę
zmiana_z_dowodem(T,T0) :- zmienia(T,T0), strona_n(T,S), strona_sporu(S), wspiera(_,T).
% twierdzenie sprzeczne z faktem bezspornym albo wynikającym z dokumentu
istotny_status(bezsporny).
istotny_status(z_dokumentu).
sprzeczne_z_faktem(T,F,St) :- wyklucza(T,F), fakt_status(F,St), istotny_status(St), strona_n(T,S), strona_sporu(S).
sprzeczne_z_faktem(X,F,St) :- atak_cel(X,F), atak_typ(X,zaprzeczenie), fakt_status(F,St), istotny_status(St), strona_n(X,S), strona_sporu(S).
% dowód wskazuje dokument, którego nie ma w aktach
dowod_spoza_akt(O,D) :- wskazuje(O,D), strona_n(O,S), strona_sporu(S), not dokument_akt(D).
% ciężar dowodu po zaprzeczeniu: zaprzeczone twierdzenie strony bez jej dowodu
zaprzeczone_bez_dowodu(T,S) :- zaprzeczone(T), twierdzenie_s(T,S), uzyte(T), not oparte_dowodem(T).
po_zaprzeczeniu(T) :- biezace(T,zaprzecza,_,K), twierdzenie_s(T,S), pisal_po(S,K).
% zarzut drugiej strony bez odpowiedzi w kolejnym piśmie strony
zarzut_bez_odpowiedzi(A,S) :- stan_zarzutu(A,bez_odpowiedzi), zarzut_wobec(A,S), kolejnosc_n(A,K), pisal_po(S,K), not odpowiedz_na(A,_).
% twierdzenia drugiej strony, wobec których strona nie zajęła stanowiska (do następnego pisma)
bez_stanowiska(T,S) :- twierdzenie_s(T,O), druga(O,S), uzyte(T), not ma_stanowisko(T).
% przesłanki żądań strony bez faktu i fakty, których nikt nie powołał (kandydaci; ocena)
przeslanka_bez_faktu_s(P,S) :- przeslanka(P), strona_n(P,S), strona_sporu(S), not spelnia(_,P), not regula_skutek(_,P).
fakt_uzyty(F) :- fakt_status(F,_), wyklucza(_,F).
fakt_uzyty(F) :- fakt_status(F,_), odeslanie_cel(_,F).
fakt_uzyty(F) :- fakt_status(F,_), atak_cel(_,F).
fakt_uzyty(F) :- fakt_status(F,_), powtarza(_,F).

#show stan_twierdzenia/2.
#show przez/2.
#show zarzut_wobec/2.
#show stan_zarzutu/2.
#show odpowiedz_na/2.
#show stan_zadania/2.
#show przyczyna/3.
#show oparte_dowodem/1.
#show sprzecznosc_wlasna/2.
#show zmiana_bez_wyjasnienia/2.
#show zmiana_z_dowodem/2.
#show sprzeczne_z_faktem/3.
#show dowod_spoza_akt/2.
#show zaprzeczone_bez_dowodu/2.
#show po_zaprzeczeniu/1.
#show zarzut_bez_odpowiedzi/2.
#show bez_stanowiska/2.
#show przeslanka_bez_faktu_s/2.
#show fakt_uzyty/1.
