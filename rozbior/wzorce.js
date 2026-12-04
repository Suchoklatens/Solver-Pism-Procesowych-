// Biblioteka podstaw prawnych (katalog biblioteka/, format w biblioteka/README.md) w rozbiorze przez model:
// lista wzorców do polecenia i kontrola, że model wskazał wyłącznie identyfikatory, które w bibliotece są.
// Bez tej kontroli model mógłby wpisać wzorzec albo zarzut, którego nie ma, a solver zgłosiłby to dopiero
// jako ostrzeżenie (wzorzec_nieznany, zarzut_nieznany) albo po cichu pominął (odpowiada).
//
// `biblioteka` to obiekt zwracany przez wczytajZasoby z silnik/przegladarka.js albo silnik/node.js
// ({ indeks, podstawy: { id: podstawa } }); przyjmujemy też inne kształty, które zna przygotujBiblioteke.

import { przygotujBiblioteke } from '../silnik/biblioteka.js';

const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const jednaLinia = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/** Podstawy jako tablica; pusta, gdy biblioteki nie ma. */
export function podstawyBiblioteki(biblioteka) {
  const b = przygotujBiblioteke(biblioteka);
  return b ? [...b.podstawy.values()].filter((p) => p && typeof p.id === 'string') : [];
}

/** Lista wzorców do polecenia dla modelu: id i nazwa, przesłanki (id, treść), zarzuty (id, nazwa). */
export function opisBiblioteki(biblioteka) {
  return podstawyBiblioteki(biblioteka).map((p) => {
    const przeslanki = (p.przeslanki ?? []).map((x) => `    - "${x.id}": ${jednaLinia(x.tresc)}`);
    const zarzuty = (p.zarzuty ?? []).map((z) => `    - "${z.id}": ${jednaLinia(z.nazwa)}`);
    return [
      `- wzorzec "${p.id}": ${jednaLinia(p.nazwa)}`,
      '  przesłanki (do pola odpowiada):',
      ...(przeslanki.length ? przeslanki : ['    (brak)']),
      '  zarzuty (do pola uprzedza):',
      ...(zarzuty.length ? zarzuty : ['    (brak)']),
    ].join('\n');
  }).join('\n');
}

/**
 * Kontrola pól wzorzec, odpowiada i uprzedza. Zwraca [{ kod, opis, wezel }].
 * Z biblioteką: wzorzec musi być podstawą z biblioteki; odpowiada musi wskazywać przesłanki wzorca reguły,
 * do której przesłanka należy; uprzedza musi wskazywać zarzut wzorca użytego w rozbiorze (a gdy żadna reguła
 * nie ma wzorca, zarzut dowolnej podstawy z biblioteki).
 * Bez biblioteki: tych pól nie da się sprawdzić, więc ich wypełnienie jest błędem.
 */
export function sprawdzWzorce(rozbior, biblioteka) {
  const bledy = [];
  const blad = (kod, opis, wezel) => bledy.push({ kod, opis, wezel });
  const wezly = (Array.isArray(rozbior?.wezly) ? rozbior.wezly : []).filter((w) => w && typeof w === 'object');
  const podstawy = new Map(podstawyBiblioteki(biblioteka).map((p) => [p.id, p]));

  if (!podstawy.size) {
    for (const w of wezly) {
      for (const pole of ['wzorzec', 'odpowiada', 'uprzedza']) {
        if (w[pole] !== undefined && lista(w[pole]).length) {
          blad('pole_bez_biblioteki', `Pole ${pole} wskazuje bibliotekę podstaw prawnych, której nie podano. Usuń to pole.`, w.id);
        }
      }
    }
    return bledy;
  }

  const znane = [...podstawy.keys()].map((x) => `"${x}"`).join(', ');
  const wzorceRegul = new Map(); // id przesłanki -> podstawy reguł, do których należy
  const uzyte = new Set();
  for (const w of wezly) {
    if (w.rodzaj !== 'regula') continue;
    let podstawa = null;
    if (w.wzorzec !== undefined) {
      podstawa = podstawy.get(w.wzorzec) ?? null;
      if (!podstawa) blad('wzorzec_nieznany', `Pole wzorzec wskazuje podstawę „${w.wzorzec}”, której nie ma w bibliotece. Dostępne: ${znane}. Jeśli żadna nie pasuje, usuń pole.`, w.id);
      else uzyte.add(podstawa.id);
    }
    for (const p of lista(w.przeslanki)) {
      if (!wzorceRegul.has(p)) wzorceRegul.set(p, []);
      wzorceRegul.get(p).push({ regula: w.id, maWzorzec: w.wzorzec !== undefined, podstawa });
    }
  }

  const zarzuty = new Map(); // id zarzutu -> podstawy, które go znają
  for (const p of podstawy.values()) {
    if (uzyte.size && !uzyte.has(p.id)) continue;
    for (const z of p.zarzuty ?? []) zarzuty.set(z.id, [...(zarzuty.get(z.id) ?? []), p.id]);
  }

  for (const w of wezly) {
    if (w.rodzaj === 'przeslanka' && lista(w.odpowiada).length) {
      const reguly = wzorceRegul.get(w.id) ?? [];
      const zWzorcem = reguly.filter((r) => r.podstawa);
      if (!reguly.some((r) => r.maWzorzec)) {
        blad('odpowiada_bez_wzorca', 'Przesłanka ma pole odpowiada, ale reguła, do której należy, nie ma pola wzorzec. Wskaż wzorzec reguły albo usuń pole odpowiada.', w.id);
      } else if (zWzorcem.length) {
        const dozwolone = new Set(zWzorcem.flatMap((r) => (r.podstawa.przeslanki ?? []).map((x) => x.id)));
        for (const x of lista(w.odpowiada)) {
          if (!dozwolone.has(x)) {
            blad('przeslanka_wzorca_nieznana', `Pole odpowiada wskazuje „${x}”, a wzorzec „${zWzorcem.map((r) => r.podstawa.id).join(', ')}” nie ma takiej przesłanki. Dostępne: ${[...dozwolone].map((y) => `"${y}"`).join(', ')}.`, w.id);
          }
        }
      }
    }
    if (w.rodzaj === 'twierdzenie') {
      for (const x of lista(w.uprzedza)) {
        if (!zarzuty.has(x)) {
          const gdzie = uzyte.size ? `we wzorcach użytych w rozbiorze (${[...uzyte].join(', ')})` : 'w bibliotece';
          blad('zarzut_wzorca_nieznany', `Pole uprzedza wskazuje zarzut „${x}”, którego nie ma ${gdzie}. Dostępne: ${[...zarzuty.keys()].map((y) => `"${y}"`).join(', ') || 'brak'}.`, w.id);
        }
      }
    }
  }
  return bledy;
}
