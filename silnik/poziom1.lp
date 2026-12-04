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
%   wniosek(Z,X)           żądanie Z jest wnioskiem środka zaskarżenia rodzaju X
%   uzasadnia(A,X)         zarzut A uzasadnia wniosek rodzaju X
%   podstawa_uchylenia(A,P) zarzut A wskazuje sytuację P z art. 386 § 2–4 KPC
%   od_kogo(Z,O)           żądanie Z jest dochodzone od osoby O
%   zobowiazany(N,O)       reguła albo twierdzenie N wskazuje O jako zobowiązanego
%   uprzedza(T,X)          twierdzenie T uprzedza zarzut X z biblioteki
%   oparcie_typ(O,Typ)     dowod, przyznanie, brak_zaprzeczenia, domniemanie, fakt_powszechnie_znany
%
% Predykaty uzupełniane przez poziom2.lp, gdy jest biblioteka podstaw prawnych:
%   dowod_obciaza_przeciwnika(T)  twierdzenie T dotyczy faktu, którego dowód obciąża przeciwnika
%   niepewny_wzorzec(W,Z)         żądanie Z sprawdzono wzorcem W, którego prawnik nie zatwierdził

#defined dowod_obciaza_przeciwnika/1.
#defined niepewny_wzorzec/2.
#defined odpowiada/2.
#defined oparcie_typ/2.
#defined wniosek/2.
#defined uzasadnia/2.
#defined podstawa_uchylenia/2.
#defined od_kogo/2.
#defined zobowiazany/2.
#defined uprzedza/2.
#defined powtarza/2.
#defined zmienia/2.
#defined odeslanie_typ/2.
#defined wskazuje/2.
#defined dopuszczalnosc/1.
#defined tryb_pojedynek/0.
#defined rola/2.
#defined przeciw/2.
#defined atak_cel/2.
#defined atak_typ/2.
#defined ocena_dot/2.
#defined odeslanie_cel/2.
#defined bez_wplywu/1.
#defined ewentualne/2.
#defined wyklucza/2.
#defined spelnia/2.
#defined wspiera/2.
#defined regula_przeslanka/2.
#defined regula_skutek/2.
#defined niezweryfikowana/1.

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

% ---------------------------------------------------------------- strony
% Pismo i dokumenty z rolą „wlasne” to jedna strona (autor), dokumenty przeciwnika druga.

strona_dok(D,autor)      :- pismo(D).
strona_dok(D,autor)      :- rola(D,wlasne).
strona_dok(D,przeciwnik) :- rola(D,przeciwnik).
strona_dok(D,D)          :- rola(D,sad).
strona_dok(D,D)          :- rola(D,zalacznik).
strona_w(N,S)            :- wezel(N,_,D), strona_dok(D,S).

% ---------------------------------------------------------------- co leży pod czym

pod(R,C) :- regula_skutek(R,C).
pod(P,R) :- regula_przeslanka(R,P).
pod(T,X) :- spelnia(T,X).
pod(O,T) :- wspiera(O,T).
% atak służy żądaniu tej samej strony, jeśli trafia w zwalczaną tezę albo w coś, na czym ona stoi
pod(A,Z) :- przeciw(Z,C), atak_cel(A,C), strona_w(A,S), strona_w(Z,S).
pod(A,Z) :- przeciw(Z,C), atak_cel(A,N), strona_w(A,S), strona_w(Z,S), nizej(N,C).
% obrona: atak na atak drugiej strony (albo na jego podstawę), który trafia w tezę tej strony
celuje_pod(B,Z) :- atak(B), atak_cel(B,Z), teza(Z).
celuje_pod(B,Z) :- atak(B), atak_cel(B,N), nizej(N,Z), teza(Z).
pod(A,Z) :- atak_cel(A,B), celuje_pod(B,Z), strona_w(A,S), strona_w(Z,S), not strona_w(B,S).
pod(A,Z) :- atak_cel(A,X), nizej(X,B), celuje_pod(B,Z), strona_w(A,S), strona_w(Z,S), not strona_w(B,S).

nizej(N,M) :- pod(N,M).
nizej(N,M) :- pod(N,K), nizej(K,M).

% ---------------------------------------------------------------- światy
% baza: rozbiór taki, jak jest. bez(O): ocena O wypada na niekorzyść autora.

swiat(baza).
swiat(bez(O))    :- ocena_dot(O,_).
odpada(N,bez(O)) :- ocena_dot(O,N).

% ---------------------------------------------------------------- ataki
% Semantyka ugruntowana: atak (każdego dokumentu) jest skuteczny, chyba że upadła podstawa,
% którą dla niego wskazano, albo trafił go skuteczny atak. Węzeł trzyma się tylko wtedy,
% gdy każdy atak na niego jest odparty. Walidacja odrzuca cykle ataków, więc model jest jeden.
% Ataki sprawdzanego pisma nie mają odpowiedzi (pismo jest ostatnie), więc dla nich wychodzi
% dawne założenie najkorzystniejsze dla autora.
%
% Zaprzeczenie twierdzenia, które ma dowód, nie rozstrzyga sporu: o dowodach rozstrzyga sąd.
% W świecie baza twierdzenie stoi, w świecie dowod(A) zaprzeczenie A jest skuteczne.
% Dotyczy zaprzeczeń z innych dokumentów, a w pojedynku (tryb_pojedynek) wszystkich.

ma_podstawe(A)        :- atak(A), spelnia(_,A).
ma_podstawe(A)        :- atak(A), regula_skutek(_,A).
podstawa_trzyma(A,W)  :- atak(A), spelnia(T,A), trzyma(T,W).
podstawa_trzyma(A,W)  :- atak(A), regula_skutek(R,A), trzyma(R,W).
upadla_podstawa(A,W)  :- ma_podstawe(A), swiat(W), not podstawa_trzyma(A,W).

ocenia_sie(A)  :- atak(A), not w_pismie(A).
ocenia_sie(A)  :- atak(A), tryb_pojedynek.
dowodowy(dowod).
dowodowy(przyznanie).
dowodowy(fakt_powszechnie_znany).
dowodowy(domniemanie).
oparte_dowodem(T) :- twierdzenie(T), wspiera(O,T), oparcie_typ(O,Typ), dowodowy(Typ).
oparte_dowodem(T) :- twierdzenie(T), powtarza(T2,T), oparte_dowodem(T2).
sporne(A)       :- ocenia_sie(A), atak_typ(A,zaprzeczenie), atak_cel(A,T), twierdzenie(T), oparte_dowodem(T).
swiat(dowod(A)) :- sporne(A).
wstrzymany(A,W) :- sporne(A), swiat(W), W != dowod(A).

czynny(A,W)    :- atak(A), swiat(W), not odpada(A,W), not upadla_podstawa(A,W), not podwazony(A,W), not wstrzymany(A,W).
podwazony(N,W) :- atak_cel(A,N), czynny(A,W).

% ---------------------------------------------------------------- co się trzyma
% Czysto strukturalnie: dowody są sprawdzane osobno jako luki.

wypada(N,W) :- odpada(N,W).
wypada(N,W) :- podwazony(N,W).
% twierdzenie, od którego autor odstąpił (zmienia), już się nie liczy
wypada(N,W) :- zmienia(_,N), swiat(W).

trzyma(T,W) :- twierdzenie(T), swiat(W), not wypada(T,W).
trzyma(P,W) :- przeslanka(P), spelnia(T,P), trzyma(T,W), not wypada(P,W).
trzyma(P,W) :- przeslanka(P), regula_skutek(R,P), trzyma(R,W), not wypada(P,W).
brak_przeslanki(R,W) :- regula_przeslanka(R,P), swiat(W), not trzyma(P,W).
trzyma(R,W) :- regula(R), swiat(W), not wypada(R,W), not brak_przeslanki(R,W).
% Reguła z rolą dopuszczalnosc jest warunkiem tezy: łączy się z jej podstawą przez „i”.
warunek(R,Z)         :- regula_skutek(R,Z), dopuszczalnosc(R), teza(Z).
podstawa_reguly(R,C) :- regula_skutek(R,C), teza(C), not warunek(R,C).
brak_warunku(Z,W)    :- warunek(R,Z), swiat(W), not trzyma(R,W).
trzyma(C,W) :- teza(C), podstawa_reguly(R,C), trzyma(R,W), not wypada(C,W), not brak_warunku(C,W).

% ---------------------------------------------------------------- czy żądanie wynika

rozlozona(C) :- podstawa_reguly(_,C).
rozlozona(C) :- przeciw(C,_), ma_atak_z(C).
ma_atak_z(Z) :- teza(Z), pod(A,Z), atak(A).
ma_atak(Z)   :- zadanie_pisma(Z), ma_atak_z(Z).

% żądanie innego dokumentu, które zwalcza cudzą tezę (np. apelacja przeciwnika), trzyma się,
% gdy jego ataki obalają tę tezę; pismo może je odeprzeć (obrona orzeczenia)
trzyma(C,W) :- teza(C), not w_pismie(C), przeciw(C,D), rozlozona(D), ma_atak_z(C), swiat(W),
               not trzyma(D,W), not wypada(C,W), not brak_warunku(C,W).

wynika(Z,W) :- zadanie_pisma(Z), trzyma(Z,W).
wynika(Z,W) :- zadanie_pisma(Z), przeciw(Z,C), rozlozona(C), ma_atak(Z), swiat(W), not trzyma(C,W), not brak_warunku(Z,W).

% ---------------------------------------------------------------- kontrola: kompletność

uzyte(T) :- spelnia(T,_).
uzyte(T) :- uprzedza(T,_).
uzyte(T) :- powtarza(T,_).
uzyte(T) :- zmienia(T,_).

luka(zadanie_bez_podstawy,Z)  :- zadanie_pisma(Z), not podstawa_reguly(_,Z), not ma_atak(Z).
luka(przeslanka_bez_faktu,P)  :- przeslanka(P), w_pismie(P), not spelnia(_,P), not regula_skutek(_,P).
luka(fakt_bez_oparcia,T)      :- twierdzenie(T), w_pismie(T), uzyte(T), not wspiera(_,T), not dowod_obciaza_przeciwnika(T).
luka(atak_bez_podstaw,A)      :- atak(A), w_pismie(A), not atak_typ(A,zaprzeczenie), not ma_podstawe(A).
luka(cel_nierozlozony,Z)      :- zadanie_pisma(Z), przeciw(Z,C), not rozlozona(C).

% ---------------------------------------------------------------- kontrola: skuteczność zaskarżenia i obrony
% Po uwzględnieniu wszystkich ataków pisma zwalczana teza nadal wynika z reguły R.

nie_obala(Z,C,R) :- zadanie_pisma(Z), przeciw(Z,C), ma_atak(Z), podstawa_reguly(R,C), trzyma(R,baza),
                    not podwazony(C,baza).
% zwalczana teza stoi, bo trzyma się atak jej strony, na który pismo nie odpowiedziało skutecznie
nie_odpiera(Z,C,A) :- zadanie_pisma(Z), przeciw(Z,C), ma_atak(Z), trzyma(C,baza), pod(A,C), atak(A), czynny(A,baza).
% warunek dopuszczalności żądania nie jest spełniony
warunek_niespelniony(Z,R) :- zadanie_pisma(Z), warunek(R,Z), not trzyma(R,baza).
chybiony(A)      :- atak(A), w_pismie(A), not sluzy(A).
sluzy(A)         :- atak(A), pod(A,Z), wezel(Z,zadanie,_).
brak_wplywu(A)   :- bez_wplywu(A), w_pismie(A).

% ---------------------------------------------------------------- kontrola: wniosek a zarzuty
% Kontrola strukturalna: wniosek rodzaju X wymaga zarzutu, który służy żądaniu i jest oznaczony
% jako uzasadniający X. Czy zarzut rzeczywiście mieści się w art. 386 KPC, ocenia sąd;
% silnik sprawdza tylko, czy pismo wskazało jedną z sytuacji wymienionych w tym przepisie.

dopuszcza(uchylenie_i_przekazanie,niewaznosc_postepowania).               % art. 386 § 2 KPC
dopuszcza(uchylenie_i_przekazanie,nierozpoznanie_istoty_sprawy).          % art. 386 § 4 KPC
dopuszcza(uchylenie_i_przekazanie,postepowanie_dowodowe_w_calosci).       % art. 386 § 4 KPC
dopuszcza(uchylenie_i_odrzucenie_lub_umorzenie,odrzucenie_pozwu).         % art. 386 § 3 KPC
dopuszcza(uchylenie_i_odrzucenie_lub_umorzenie,umorzenie_postepowania).   % art. 386 § 3 KPC
wymaga_podstawy(X) :- dopuszcza(X,_).

uzasadniony(Z,X) :- wniosek(Z,X), pod(A,Z), atak(A), w_pismie(A), uzasadnia(A,X).
% żądanie bez żadnego zarzutu zgłasza już zadanie_bez_podstawy
wniosek_bez_zarzutu(Z,X)    :- wniosek(Z,X), zadanie_pisma(Z), ma_atak(Z), not uzasadniony(Z,X).
luka(wniosek_bez_zarzutu,Z) :- wniosek_bez_zarzutu(Z,_).

ma_podstawe_uchylenia(A,X) :- uzasadnia(A,X), podstawa_uchylenia(A,P), dopuszcza(X,P).
uchylenie_bez_przeslanki(A,X) :- uzasadnia(A,X), atak(A), w_pismie(A), wymaga_podstawy(X), not ma_podstawe_uchylenia(A,X).

% ---------------------------------------------------------------- kontrola: zgodność żądania z uzasadnieniem co do osoby
% Żądanie dochodzone od O, a reguły i twierdzenia pod nim wskazują zobowiązanych i żaden z nich to nie O.

wskazuje_osobe(N)   :- zobowiazany(N,_).
wskazanie_pod(Z,N)  :- zadanie_pisma(Z), od_kogo(Z,_), nizej(N,Z), w_pismie(N), wskazuje_osobe(N).
wspolna_osoba(Z,N)  :- wskazanie_pod(Z,N), od_kogo(Z,O), zobowiazany(N,O).
osoba_niezgodna(Z,N) :- wskazanie_pod(Z,N), not wspolna_osoba(Z,N).
wskazana(Z,O)       :- od_kogo(Z,O), wskazanie_pod(Z,N), zobowiazany(N,O).
osoba_bez_podstawy(Z,O) :- od_kogo(Z,O), wskazanie_pod(Z,_), not wskazana(Z,O), not osoba_niezgodna(Z,_).
luka(osoba_niezgodna,Z) :- osoba_niezgodna(Z,_).
luka(osoba_niezgodna,Z) :- osoba_bez_podstawy(Z,_).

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
sprzecznosc_z_aktami(T,T0) :- sprz(T,T0), w_pismie(T), z_akt(T0), uzyte(T), not zmienia(T,T0).

% ---------------------------------------------------------------- kontrola: zbędne elementy

zbedny(T) :- twierdzenie(T), w_pismie(T), not uzyte(T).
zbedny(O) :- oparcie(O), w_pismie(O), not wspiera(O,_).
zbedny(R) :- regula(R), w_pismie(R), not regula_skutek(R,_).

% ---------------------------------------------------------------- kontrola: spójność z aktami
% Twierdzenie przeciwnika, na którym stoi zwalczana teza, a pismo go nie zaprzecza ani nie przyznaje.

zaadresowane(T)     :- atak_cel(A,T), w_pismie(A).
zaadresowane(T)     :- odeslanie_cel(X,T), w_pismie(X).
zaadresowane(T)     :- wyklucza(X,T), w_pismie(X).
niezaprzeczone(T,C) :- twierdzenie(T), wezel(T,_,D), rola(D,przeciwnik), nizej(T,C), przeciw(_,C),
                       not zaadresowane(T).

% ---------------------------------------------------------------- założenia i stan żądań

zalozenie(O,Z) :- ocena_dot(O,N), zadanie_pisma(Z), nizej(N,Z).
zalozenie(O,Z) :- ocena_dot(O,Z), zadanie_pisma(Z).
krytyczne(O,Z) :- zalozenie(O,Z), wynika(Z,baza), not wynika(Z,bez(O)).
% od oceny dowodów co do zaprzeczonego twierdzenia zależy, czy żądanie wynika
krytyczny_dowod(A,Z) :- sporne(A), zadanie_pisma(Z), wynika(Z,baza), not wynika(Z,dowod(A)).
krytyczne_z(Z) :- krytyczne(_,Z).
krytyczne_z(Z) :- krytyczny_dowod(_,Z).

niepewna_regula(R,Z) :- niezweryfikowana(R), zadanie_pisma(Z), nizej(R,Z).
niepewne(Z) :- niepewna_regula(_,Z).
niepewne(Z) :- niepewny_wzorzec(_,Z).

luka_pod(Z) :- luka(_,Z), zadanie_pisma(Z).
luka_pod(Z) :- luka(_,N), nizej(N,Z), zadanie_pisma(Z).

otwarte(Z) :- zadanie_pisma(Z), not wynika(Z,baza).
otwarte(Z) :- luka_pod(Z).

stan(Z,otwarte)          :- otwarte(Z).
stan(Z,zalezy_od_oceny)  :- zadanie_pisma(Z), not otwarte(Z), krytyczne_z(Z).
stan(Z,niezweryfikowane) :- zadanie_pisma(Z), not otwarte(Z), not krytyczne_z(Z), niepewne(Z).
stan(Z,zamkniete)        :- zadanie_pisma(Z), not otwarte(Z), not krytyczne_z(Z), not niepewne(Z).

% stan pojedynczych węzłów, dla widoku drzewa
wezel_otwarty(N)   :- luka(_,N).
wezel_otwarty(N)   :- w_pismie(N), nizej(M,N), luka(_,M).
wezel_podwazony(N) :- podwazony(N,baza).
wezel_stoi(N)      :- trzyma(N,baza), not w_pismie(N).
wezel_upada(N)     :- wezel(N,_,D), not pismo(D), not twierdzenie(N), not trzyma(N,baza), not podwazony(N,baza).

#show luka/2.
#show nie_obala/3.
#show nie_odpiera/3.
#show warunek_niespelniony/2.
#show krytyczny_dowod/2.
#show chybiony/1.
#show brak_wplywu/1.
#show wniosek_bez_zarzutu/2.
#show uchylenie_bez_przeslanki/2.
#show osoba_niezgodna/2.
#show osoba_bez_podstawy/2.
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
