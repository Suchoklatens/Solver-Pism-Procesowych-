// Odwołania między węzłami w sprawie: identyfikatory globalne i tabela pól, które wskazują węzły.
// Kontrakt: docs/notatki/kontrakty-pojedynek.md (część „Identyfikatory” i „Sprawa”).

export const RODZAJE = [
  'zadanie', 'rozstrzygniecie', 'regula', 'przeslanka',
  'twierdzenie', 'oparcie', 'atak', 'ocena', 'odeslanie',
];

const TEZY = ['zadanie', 'rozstrzygniecie'];

/**
 * Pola węzłów, które wskazują inne węzły (wg schemat/pismo.schema.json i silnik/walidacja.js,
 * plus nowe pola powtarza i zmienia z kontraktu).
 * - cele: rodzaje celu dozwolone w obrębie pisma (tak jak w silniku);
 * - zewnetrzne: rodzaje celu dozwolone dla odwołania do wcześniejszego pisma albo faktu; false = pole nie przyjmuje odwołań zewnętrznych;
 * - wymagane: bez tego pola węzeł nie ma sensu (mapa usuwa węzeł, gdy cel wypadł);
 * - wlasne: cel musi być węzłem pisma tej samej strony (fakt się nie liczy).
 * Pola z identyfikatorami osób (od_kogo, zobowiazany) i biblioteki (odpowiada, uprzedza, wzorzec) nie są odwołaniami do węzłów.
 */
export const POLA_ODWOLAN = {
  zadanie: [
    { pole: 'przeciw', cele: TEZY, zewnetrzne: TEZY },
    { pole: 'ewentualne_wobec', cele: ['zadanie'], zewnetrzne: false },
  ],
  regula: [
    { pole: 'skutek', cele: [...TEZY, 'przeslanka', 'atak'], zewnetrzne: false, wymagane: true },
    { pole: 'przeslanki', cele: ['przeslanka'], zewnetrzne: false },
  ],
  twierdzenie: [
    { pole: 'spelnia', cele: ['przeslanka', 'atak'], zewnetrzne: ['przeslanka'] },
    { pole: 'wyklucza', cele: ['twierdzenie'], zewnetrzne: ['twierdzenie'] },
    { pole: 'powtarza', cele: ['twierdzenie'], zewnetrzne: ['twierdzenie'], wlasne: true },
    { pole: 'zmienia', cele: ['twierdzenie'], zewnetrzne: ['twierdzenie'], wlasne: true },
  ],
  oparcie: [
    { pole: 'wspiera', cele: ['twierdzenie'], zewnetrzne: false },
  ],
  atak: [
    { pole: 'cel', cele: RODZAJE, zewnetrzne: RODZAJE, wymagane: true },
  ],
  ocena: [
    { pole: 'dotyczy', cele: RODZAJE, zewnetrzne: false, wymagane: true },
  ],
  odeslanie: [
    { pole: 'cel', cele: RODZAJE, zewnetrzne: RODZAJE, wymagane: true },
  ],
};

export const POLA_WYMAGANE = Object.fromEntries(
  Object.entries(POLA_ODWOLAN).map(([rodzaj, pola]) => [rodzaj, pola.filter((p) => p.wymagane).map((p) => p.pole)]),
);

export const SEPARATOR = '__';
export const PRZEDROSTEK_FAKTU = 'fakt';
/** Rodzaj, jaki fakt ze stanu faktycznego ma jako cel odwołania: twierdzenie (w mapie i w zaślepkach). */
export const RODZAJ_FAKTU = 'twierdzenie';

export const jestZewnetrzne = (id) => typeof id === 'string' && id.includes(SEPARATOR);
export const idGlobalne = (pismo, lokalne) => `${pismo}${SEPARATOR}${lokalne}`;
export const idFaktu = (fakt) => idGlobalne(PRZEDROSTEK_FAKTU, fakt);

/** 'p1__t3' -> { pismo: 'p1', lokalne: 't3' }; 'fakt__sf1' -> { fakt: 'sf1' }; inne -> null. */
export function rozbierzId(id) {
  if (!jestZewnetrzne(id)) return null;
  const i = id.indexOf(SEPARATOR);
  const przod = id.slice(0, i);
  const reszta = id.slice(i + SEPARATOR.length);
  if (!przod || !reszta) return null;
  return przod === PRZEDROSTEK_FAKTU ? { fakt: reszta } : { pismo: przod, lokalne: reszta };
}

/** Wartość pola jako lista (pole może być napisem albo tablicą, jak w silniku). */
export const wartosci = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Pary [pole, id] wszystkich odwołań węzła do innych węzłów. */
export function odwolaniaWezla(w) {
  const wynik = [];
  for (const opis of POLA_ODWOLAN[w?.rodzaj] ?? []) {
    for (const id of wartosci(w[opis.pole])) wynik.push({ ...opis, id });
  }
  return wynik;
}

/** Czy węzeł należy do pisma (nie ma pola dokument albo wskazuje ono samo pismo). */
export const wlasnyWezel = (rozbior, w) => w.dokument === undefined || w.dokument === rozbior?.pismo?.id;
