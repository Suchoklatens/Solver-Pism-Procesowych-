% Solverito, poziom 1: poprawność wewnętrzna pisma.
% Wejście: fakty wygenerowane przez silnik/fakty.js z rozbioru pisma (schemat/pismo.schema.json).
% Program jest stratyfikowany (walidacja w JS odrzuca cykle), więc ma dokładnie jeden model.
%
%   pismo(D)               dokument, który sprawdzamy
%   rola(D,R)              rola innego dokumentu: sad, przeciwnik, wlasne, zalacznik
%   wezel(N,Rodzaj,D)      węzeł i dokument, do którego należy
%   regula_skutek(R,C)     reguła R prowadzi do C (teza, przesłanka albo atak)
%   regula_przeslanka(R,P) P jest warunkiem reguły R
%   spelnia(T,X)           twierdzenie T spełnia przesłankę X albo uzasadnia atak X
%   wspiera(O,T)           oparcie O wspiera twierdzenie T
%   atak_cel(A,N)          atak A jest wymierzony w węzeł N
%   atak_typ(A,Typ)        zaprzeczenie, zarzut, uchybienie, wykladnia
%   bez_wplywu(A)          uchybienie procesowe bez wskazanego wpływu na wynik
%   ocena_dot(O,N)         węzeł N zależy od oceny O
%   odeslanie_cel(X,N)     odesłanie X wskazuje węzeł N
%   przeciw(Z,C)           żądanie Z zwalcza tezę C z innego dokumentu
%   ewentualne(Z1,Z2)      żądanie Z1 jest ewentualne wobec Z2
%   wyklucza(T1,T2)        twierdzenia nie mogą być jednocześnie prawdziwe
%   niezweryfikowana(R)    reguła sformalizowana z przepisu, jeszcze niezatwierdzona

% ---------------------------------------------------------------- rodzaje węzłów

teza(N)        :- wezel(N,zadanie,_).
teza(N)        :- wezel(N,rozstrzygniecie,_).
regula(N)      :- wezel(N,regula,_).
przeslanka(N)  :- wezel(N,przeslanka,_).
twierdzenie(N) :- wezel(N,twierdzenie,_).
oparcie(N)     :- wezel(N,oparcie,_).
atak(N)        :- wezel(N,atak,_).
ocena(N)       :- wezel(N,ocena,_).

w_pismie(N)      :- wezel(N,_,D), pismo(D).
zadanie_pisma(Z) :- wezel(Z,zadanie,D), pismo(D).

% ---------------------------------------------------------------- co leży pod czym

pod(R,C) :- regula_skutek(R,C).
pod(P,R) :- regula_przeslanka(R,P).
pod(T,X) :- spelnia(T,X).
pod(O,T) :- wspiera(O,T).
% atak pisma służy żądaniu, jeśli trafia w zwalczaną tezę albo w coś, na czym ona stoi
pod(A,Z) :- przeciw(Z,C), atak_cel(A,C), w_pismie(A).
pod(A,Z) :- przeciw(Z,C), atak_cel(A,N), w_pismie(A), nizej(N,C).

nizej(N,M) :- pod(N,M).
nizej(N,M) :- pod(N,K), nizej(K,M).

% ---------------------------------------------------------------- światy
% baza: rozbiór taki, jak jest. bez(O): ocena O wypada na niekorzyść autora.

swiat(baza).
swiat(bez(O))    :- ocena_dot(O,_).
odpada(N,bez(O)) :- ocena_dot(O,N).

% ---------------------------------------------------------------- ataki pisma
% Założenie najkorzystniejsze dla autora: każdy jego atak jest skuteczny,
% chyba że upadła podstawa, którą sam dla niego wskazał.

ma_podstawe(A)        :- atak(A), spelnia(_,A).
ma_podstawe(A)        :- atak(A), regula_skutek(_,A).
podstawa_trzyma(A,W)  :- atak(A), spelnia(T,A), trzyma(T,W).
podstawa_trzyma(A,W)  :- atak(A), regula_skutek(R,A), trzyma(R,W).
upadla_podstawa(A,W)  :- ma_podstawe(A), swiat(W), not podstawa_trzyma(A,W).
czynny(A,W)           :- atak(A), w_pismie(A), swiat(W), not odpada(A,W), not upadla_podstawa(A,W).
podwazony(N,W)        :- atak_cel(A,N), czynny(A,W).

% ---------------------------------------------------------------- co się trzyma
% Czysto strukturalnie: dowody są sprawdzane osobno jako luki.

wypada(N,W) :- odpada(N,W).
wypada(N,W) :- podwazony(N,W).

trzyma(T,W) :- twierdzenie(T), swiat(W), not wypada(T,W).
trzyma(P,W) :- przeslanka(P), spelnia(T,P), trzyma(T,W), not wypada(P,W).
trzyma(P,W) :- przeslanka(P), regula_skutek(R,P), trzyma(R,W), not wypada(P,W).
brak_przeslanki(R,W) :- regula_przeslanka(R,P), swiat(W), not trzyma(P,W).
trzyma(R,W) :- regula(R), swiat(W), not wypada(R,W), not brak_przeslanki(R,W).
trzyma(C,W) :- teza(C), regula_skutek(R,C), trzyma(R,W), not wypada(C,W).

% ---------------------------------------------------------------- czy żądanie wynika

rozlozona(C) :- regula_skutek(_,C).
ma_atak(Z)   :- zadanie_pisma(Z), pod(A,Z), atak(A).

wynika(Z,W) :- zadanie_pisma(Z), trzyma(Z,W).
wynika(Z,W) :- zadanie_pisma(Z), przeciw(Z,C), rozlozona(C), ma_atak(Z), swiat(W), not trzyma(C,W).

% ---------------------------------------------------------------- kontrola: kompletność

uzyte(T) :- spelnia(T,_).

luka(zadanie_bez_podstawy,Z)  :- zadanie_pisma(Z), not regula_skutek(_,Z), not ma_atak(Z).
luka(przeslanka_bez_faktu,P)  :- przeslanka(P), w_pismie(P), not spelnia(_,P), not regula_skutek(_,P).
luka(fakt_bez_oparcia,T)      :- twierdzenie(T), w_pismie(T), uzyte(T), not wspiera(_,T).
luka(atak_bez_podstaw,A)      :- atak(A), w_pismie(A), not atak_typ(A,zaprzeczenie), not ma_podstawe(A).
luka(cel_nierozlozony,Z)      :- zadanie_pisma(Z), przeciw(Z,C), not rozlozona(C).

% ---------------------------------------------------------------- kontrola: skuteczność zaskarżenia i obrony
% Po uwzględnieniu wszystkich ataków pisma zwalczana teza nadal wynika z reguły R.

nie_obala(Z,C,R) :- zadanie_pisma(Z), przeciw(Z,C), ma_atak(Z), regula_skutek(R,C), trzyma(R,baza),
                    not podwazony(C,baza).
chybiony(A)      :- atak(A), w_pismie(A), not sluzy(A).
sluzy(A)         :- atak(A), pod(A,Z), zadanie_pisma(Z).
brak_wplywu(A)   :- bez_wplywu(A), w_pismie(A).

% ---------------------------------------------------------------- kontrola: spójność

sprz(T1,T2) :- wyklucza(T1,T2).
sprz(T1,T2) :- wyklucza(T2,T1).

alternatywne(Z1,Z2) :- ewentualne(Z1,Z2).
alternatywne(Z1,Z2) :- ewentualne(Z2,Z1).

sprzecznosc(T1,T2) :- sprz(T1,T2), T1 < T2, w_pismie(T1), w_pismie(T2),
                      nizej(T1,Z1), nizej(T2,Z2), zadanie_pisma(Z1), zadanie_pisma(Z2),
                      not alternatywne(Z1,Z2).

% pismo przeczy własnemu wcześniejszemu pismu albo załącznikowi
z_akt(T0) :- wezel(T0,_,D), rola(D,wlasne).
z_akt(T0) :- wezel(T0,_,D), rola(D,zalacznik).
sprzecznosc_z_aktami(T,T0) :- sprz(T,T0), w_pismie(T), z_akt(T0), uzyte(T).

% ---------------------------------------------------------------- kontrola: zbędne elementy

zbedny(T) :- twierdzenie(T), w_pismie(T), not spelnia(T,_).
zbedny(O) :- oparcie(O), w_pismie(O), not wspiera(O,_).
zbedny(R) :- regula(R), w_pismie(R), not regula_skutek(R,_).

% ---------------------------------------------------------------- kontrola: spójność z aktami
% Twierdzenie przeciwnika, na którym stoi zwalczana teza, a pismo go nie zaprzecza ani nie przyznaje.

zaadresowane(T)     :- atak_cel(A,T), w_pismie(A).
zaadresowane(T)     :- odeslanie_cel(X,T), w_pismie(X).
niezaprzeczone(T,C) :- twierdzenie(T), wezel(T,_,D), rola(D,przeciwnik), nizej(T,C), przeciw(_,C),
                       not zaadresowane(T).

% ---------------------------------------------------------------- założenia i stan żądań

zalozenie(O,Z) :- ocena_dot(O,N), zadanie_pisma(Z), nizej(N,Z).
zalozenie(O,Z) :- ocena_dot(O,Z), zadanie_pisma(Z).
krytyczne(O,Z) :- zalozenie(O,Z), wynika(Z,baza), not wynika(Z,bez(O)).

niepewna_regula(R,Z) :- niezweryfikowana(R), zadanie_pisma(Z), nizej(R,Z).

luka_pod(Z) :- luka(_,Z), zadanie_pisma(Z).
luka_pod(Z) :- luka(_,N), nizej(N,Z), zadanie_pisma(Z).

otwarte(Z) :- zadanie_pisma(Z), not wynika(Z,baza).
otwarte(Z) :- luka_pod(Z).

stan(Z,otwarte)          :- otwarte(Z).
stan(Z,zalezy_od_oceny)  :- zadanie_pisma(Z), not otwarte(Z), krytyczne(_,Z).
stan(Z,niezweryfikowane) :- zadanie_pisma(Z), not otwarte(Z), not krytyczne(_,Z), niepewna_regula(_,Z).
stan(Z,zamkniete)        :- zadanie_pisma(Z), not otwarte(Z), not krytyczne(_,Z), not niepewna_regula(_,Z).

% stan pojedynczych węzłów, dla widoku drzewa
wezel_otwarty(N)   :- luka(_,N).
wezel_otwarty(N)   :- w_pismie(N), nizej(M,N), luka(_,M).
wezel_podwazony(N) :- podwazony(N,baza).
wezel_stoi(N)      :- trzyma(N,baza), not w_pismie(N).
wezel_upada(N)     :- wezel(N,_,D), not pismo(D), not twierdzenie(N), not trzyma(N,baza), not podwazony(N,baza).

#show luka/2.
#show nie_obala/3.
#show chybiony/1.
#show brak_wplywu/1.
#show sprzecznosc/2.
#show sprzecznosc_z_aktami/2.
#show zbedny/1.
#show niezaprzeczone/2.
#show zalozenie/2.
#show krytyczne/2.
#show niepewna_regula/2.
#show stan/2.
#show wezel_otwarty/1.
#show wezel_podwazony/1.
#show wezel_stoi/1.
#show wezel_upada/1.
