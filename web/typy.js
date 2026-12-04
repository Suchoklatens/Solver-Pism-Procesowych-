// Jedna lista typów pism dla całej aplikacji. Identyfikatory są te same co w przyklady/indeks.json (pole typ)
// i w formalne/pola.js (TYPY_PISM, pole dotyczy). Plik nie importuje niczego z przeglądarki, więc test Node
// (test/web-typy.test.js) pilnuje, żeby każdy typ z obu źródeł był tutaj dokładnie raz, z polską etykietą.

export const PROCEDURY = [
  ['cywilna', 'Postępowanie cywilne'],
  ['administracyjna', 'Postępowanie administracyjne'],
  ['sadowoadministracyjna', 'Postępowanie sądowoadministracyjne'],
  ['karna', 'Postępowanie karne'],
];

export const TYPY_PISM = [
  { id: 'pozew', nazwa: 'Pozew', procedura: 'cywilna' },
  { id: 'odpowiedz_na_pozew', nazwa: 'Odpowiedź na pozew', procedura: 'cywilna' },
  { id: 'sprzeciw_od_nakazu_zaplaty', nazwa: 'Sprzeciw od nakazu zapłaty', procedura: 'cywilna' },
  { id: 'apelacja', nazwa: 'Apelacja', procedura: 'cywilna' },
  { id: 'odpowiedz_na_apelacje', nazwa: 'Odpowiedź na apelację', procedura: 'cywilna' },
  { id: 'zazalenie', nazwa: 'Zażalenie', procedura: 'cywilna' },
  { id: 'skarga_kasacyjna', nazwa: 'Skarga kasacyjna', procedura: 'cywilna' },
  { id: 'wniosek_o_zabezpieczenie', nazwa: 'Wniosek o zabezpieczenie', procedura: 'cywilna' },
  { id: 'wniosek_o_przywrocenie_terminu', nazwa: 'Wniosek o przywrócenie terminu', procedura: 'cywilna' },
  { id: 'wniosek_dowodowy', nazwa: 'Wniosek dowodowy', procedura: 'cywilna' },
  { id: 'cofniecie_pozwu', nazwa: 'Cofnięcie pozwu', procedura: 'cywilna' },
  { id: 'pismo_procesowe', nazwa: 'Inne pismo procesowe (cywilne)', procedura: 'cywilna' },
  { id: 'odwolanie_od_decyzji', nazwa: 'Odwołanie od decyzji', procedura: 'administracyjna' },
  { id: 'skarga_do_wsa', nazwa: 'Skarga do wojewódzkiego sądu administracyjnego', procedura: 'sadowoadministracyjna' },
  { id: 'apelacja_karna', nazwa: 'Apelacja od wyroku karnego', procedura: 'karna' },
  { id: 'akt_oskarzenia', nazwa: 'Akt oskarżenia', procedura: 'karna' },
];

const PO_ID = new Map(TYPY_PISM.map((t) => [t.id, t]));

/** Polska nazwa typu; dla typu spoza listy czytelna wersja identyfikatora. */
export function nazwaTypu(typ) {
  const znany = PO_ID.get(typ);
  if (znany) return znany.nazwa;
  const t = String(typ ?? '').replace(/_/g, ' ').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

export const proceduraTypu = (typ) => PO_ID.get(typ)?.procedura ?? null;
/** Czy typ jest na liście (a nie wpisany własnymi słowami). */
export const znanyTyp = (typ) => PO_ID.has(typ);

export const nazwaProcedury = (p) => PROCEDURY.find(([id]) => id === p)?.[1] ?? (p ? `Procedura: ${p}` : 'Inne');

/**
 * Typ, pod którym kontrole formalne znają to pismo: jeden z `typyFormalne` (formalne/pola.js, TYPY_PISM)
 * albo „pismo_procesowe” dla pozostałych pism cywilnych; null poza postępowaniem cywilnym.
 */
export function typFormalny(typ, typyFormalne = ['pozew', 'apelacja', 'zazalenie', 'pismo_procesowe']) {
  if (!typ) return null;
  if (typyFormalne.includes(typ)) return typ;
  const procedura = proceduraTypu(typ);
  if (procedura && procedura !== 'cywilna') return null;
  return typyFormalne.includes('pismo_procesowe') ? 'pismo_procesowe' : null;
}

/**
 * Lista do pola wyboru: typy znane, a po nich typy `dodatkowe` (np. z nowego przykładu), których tu jeszcze nie ma.
 * Zwraca [{ id, nazwa, procedura }] bez powtórzeń.
 */
export function listaTypow(dodatkowe = []) {
  const wynik = [...TYPY_PISM];
  const ids = new Set(wynik.map((t) => t.id));
  for (const d of dodatkowe) {
    const id = typeof d === 'string' ? d : d?.id;
    if (!id || ids.has(id)) continue;
    ids.add(id);
    wynik.push({ id, nazwa: nazwaTypu(id), procedura: (typeof d === 'object' && d.procedura) || null });
  }
  return wynik;
}
