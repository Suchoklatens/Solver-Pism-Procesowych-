// Wartości wspólne dla modułu sprawy (zgodne z schemat/sprawa.schema.json).

export const WERSJA = 3;
export const FORMAT_PLIKU = 'solverito-sprawa';

export const STRONY_PISMA = ['moja', 'przeciwnik', 'sad'];
export const ROLE_STRON = ['powod', 'pozwany', 'wnioskodawca', 'uczestnik', 'oskarzyciel', 'oskarzony', 'skarzacy', 'organ', 'inna'];
export const SKLADAJACY = ['moja', 'przeciwnik', 'sad', 'nieznany'];
export const STATUSY_FAKTU = ['z_dokumentu', 'bezsporny', 'sporny', 'nieustalony'];
export const ZRODLA_FAKTU = ['model', 'uzytkownik'];
export const ROLE_DOKUMENTOW = ['sad', 'przeciwnik', 'wlasne', 'zalacznik'];
/** Identyfikatory zajęte: przedrostek faktów i dokument z opisem stanu faktycznego (web/stan.js, rozbiorDlaPisma). */
export const ZAREZERWOWANE = ['fakt', 'stan-faktyczny'];

/** Identyfikator pisma, dokumentu i faktu: jak w schemacie pisma, ale bez „__” i bez „_” na końcu (separator id globalnych). */
export const ID_SPRAWY = /^[a-z][a-z0-9-]*(_[a-z0-9-]+)*$/;
