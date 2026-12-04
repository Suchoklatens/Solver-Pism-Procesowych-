% Solverito, poziom 3: odporność żądania na zarzuty przeciwnika.
% Program osobny od poziomu 1 i 2: ma wiele modeli. Każdy model to jeden scenariusz,
% w którym przeciwnik podnosi jeden zarzut z biblioteki przeciw jednemu żądaniu pisma.
% Twierdzenia autora przyjmujemy za prawdziwe; o tym, czy przeciwnik udowodni swój zarzut,
% solver nie przesądza (dowód obciąża przeciwnika, więc scenariusz pokazuje możliwość).
%
% Wejście z silnik/poziom3.js:
%   scen_mozliwy(Z,X)     przeciw żądaniu Z przeciwnik może podnieść zarzut X
%   scen_uprzedzony(Z,X)  pismo uprzedza zarzut X twierdzeniem, którego nic nie podważa
%   scen_nie_zachodzi(Z,X) obliczenie (np. terminu przedawnienia) wyklucza zarzut we wszystkich wariantach
%   scen_zalezy(Z,X)      obliczenie daje różny wynik zależnie od oceny (np. kwalifikacji umowy)
%   scen_czesciowy(X)     zarzut prowadzi najwyżej do częściowego oddalenia (np. potrącenie)
%   scen_ocena(X)         skutek zarzutu zależy od oceny sądu

#defined scen_uprzedzony/2.
#defined scen_nie_zachodzi/2.
#defined scen_zalezy/2.
#defined scen_czesciowy/1.
#defined scen_ocena/1.

% przeciwnik wybiera jeden zarzut przeciw jednemu żądaniu
1 { podnosi(Z,X) : scen_mozliwy(Z,X) } 1.

odparty(Z,X) :- podnosi(Z,X), scen_uprzedzony(Z,X).
odparty(Z,X) :- podnosi(Z,X), scen_nie_zachodzi(Z,X).
skuteczny(Z,X) :- podnosi(Z,X), not odparty(Z,X).

skutek(Z,zalezy_od_oceny) :- skuteczny(Z,X), scen_zalezy(Z,X).
skutek(Z,zalezy_od_oceny) :- skuteczny(Z,X), scen_ocena(X), not scen_zalezy(Z,X).
skutek(Z,upada_w_czesci)  :- skuteczny(Z,X), scen_czesciowy(X), not scen_zalezy(Z,X), not scen_ocena(X).
skutek(Z,upada)           :- skuteczny(Z,X), not scen_czesciowy(X), not scen_zalezy(Z,X), not scen_ocena(X).
skutek(Z,nie_upada)       :- odparty(Z,_).

#show podnosi/2.
#show skutek/2.
