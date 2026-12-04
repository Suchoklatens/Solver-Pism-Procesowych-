// Wspólny stan aplikacji widoczny dla wszystkich widoków. Funkcje ustawia web/app.js przy starcie.
export const A = {
  /** Widok pisma bieżącego (web/stan.js, widokBiezacego); surowe dane sprawy: A.sprawa.dane. */
  sprawa: null,
  ustawienia: null,
  dostepne: {},
  /** Biblioteka podstaw prawnych z lokalnymi zatwierdzeniami (web/moduly.js, biblioteka()); null, gdy jej nie ma. */
  biblioteka: null,
  /** Zapis sprawy po zmianie; { rozbior: true } oznacza, że wynik trzeba przeliczyć, { odswiez: true } przerysowuje widok. */
  zmiana: () => {},
  /** Przejście do kroku: idz('wynik'), idz('zatwierdzanie', { wezel: 'a-z1' }). */
  idz: () => {},
  /** Panel na dole ekranu (na telefonie) albo w rogu (na szerokim ekranie). */
  arkusz: () => {},
  zamknijArkusz: () => {},
  /** Przeliczenie wyniku solvera dla bieżącego rozbioru. */
  przelicz: async () => {},
};
