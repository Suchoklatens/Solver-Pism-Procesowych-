// Walidacja rozbioru pisma przed uruchomieniem solvera.
// Zwraca listę błędów; pusta lista oznacza, że rozbiór można przekazać do clingo.

export const RODZAJE = [
  'zadanie', 'rozstrzygniecie', 'regula', 'przeslanka',
  'twierdzenie', 'oparcie', 'atak', 'ocena', 'odeslanie',
];
export const ROLE = ['sad', 'przeciwnik', 'wlasne', 'zalacznik'];
export const TYPY_ATAKU = ['zaprzeczenie', 'zarzut', 'uchybienie', 'wykladnia'];
export const TYPY_OPARCIA = [
  'dowod', 'przyznanie', 'brak_zaprzeczenia', 'domniemanie', 'fakt_powszechnie_znany',
];

const ID = /^[a-z][a-z0-9_-]*$/;
const TEZY = ['zadanie', 'rozstrzygniecie'];

const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function dokumentWezla(rozbior, wezel) {
  return wezel.dokument ?? rozbior.pismo.id;
}

export function waliduj(rozbior) {
  const bledy = [];
  const blad = (kod, opis, wezel) => bledy.push({ kod, opis, wezel });

  if (!rozbior || typeof rozbior !== 'object') return [{ kod: 'brak_rozbioru', opis: 'Rozbiór nie jest obiektem.' }];
  if (!rozbior.pismo || !ID.test(rozbior.pismo.id ?? '')) {
    return [{ kod: 'brak_pisma', opis: 'Brak pola pismo.id albo ma ono niedozwolone znaki.' }];
  }
  if (!Array.isArray(rozbior.wezly)) return [{ kod: 'brak_wezlow', opis: 'Brak tablicy wezly.' }];

  const dokumenty = new Map([[rozbior.pismo.id, { id: rozbior.pismo.id }]]);
  for (const d of rozbior.dokumenty ?? []) {
    if (!ID.test(d.id ?? '')) blad('zly_identyfikator', `Dokument ma niedozwolony identyfikator: ${d.id}`);
    else if (dokumenty.has(d.id)) blad('powtorzony_identyfikator', `Powtórzony dokument: ${d.id}`);
    else dokumenty.set(d.id, d);
    if (!ROLE.includes(d.rola)) blad('zla_rola', `Dokument ${d.id} ma nieznaną rolę: ${d.rola}`);
  }

  const wezly = new Map();
  for (const w of rozbior.wezly) {
    if (!ID.test(w.id ?? '')) { blad('zly_identyfikator', `Węzeł ma niedozwolony identyfikator: ${w.id}`); continue; }
    if (wezly.has(w.id) || dokumenty.has(w.id)) { blad('powtorzony_identyfikator', `Powtórzony identyfikator: ${w.id}`, w.id); continue; }
    wezly.set(w.id, w);
    if (!RODZAJE.includes(w.rodzaj)) blad('zly_rodzaj', `Nieznany rodzaj węzła: ${w.rodzaj}`, w.id);
    if (!dokumenty.has(dokumentWezla(rozbior, w))) blad('zly_dokument', `Węzeł wskazuje nieznany dokument: ${w.dokument}`, w.id);
    if (typeof w.tresc !== 'string' || !w.tresc.trim()) blad('brak_tresci', 'Węzeł nie ma treści.', w.id);
  }

  const wPismie = (w) => dokumentWezla(rozbior, w) === rozbior.pismo.id;
  const cel = (w, pole, id, dozwolone) => {
    const c = wezly.get(id);
    if (!c) { blad('zle_odwolanie', `Pole ${pole} wskazuje nieistniejący węzeł: ${id}`, w.id); return null; }
    if (dozwolone && !dozwolone.includes(c.rodzaj)) {
      blad('zle_odwolanie', `Pole ${pole} wskazuje węzeł rodzaju ${c.rodzaj}; dozwolone: ${dozwolone.join(', ')}`, w.id);
      return null;
    }
    return c;
  };

  const krawedzie = new Map(); // dziecko -> rodzice, do wykrywania cykli
  const pod = (dziecko, rodzic) => {
    if (!krawedzie.has(dziecko)) krawedzie.set(dziecko, []);
    krawedzie.get(dziecko).push(rodzic);
  };
  const przeslankiWRegulach = new Set();

  for (const w of wezly.values()) {
    switch (w.rodzaj) {
      case 'zadanie':
        if (w.przeciw !== undefined) {
          const c = cel(w, 'przeciw', w.przeciw, TEZY);
          if (c && dokumentWezla(rozbior, c) === dokumentWezla(rozbior, w)) {
            blad('zle_odwolanie', 'Pole przeciw musi wskazywać tezę z innego dokumentu.', w.id);
          }
        }
        if (w.ewentualne_wobec !== undefined) cel(w, 'ewentualne_wobec', w.ewentualne_wobec, ['zadanie']);
        break;
      case 'regula':
        if (w.skutek === undefined) blad('brak_pola', 'Reguła nie ma pola skutek.', w.id);
        else if (cel(w, 'skutek', w.skutek, [...TEZY, 'przeslanka', 'atak'])) pod(w.id, w.skutek);
        for (const p of lista(w.przeslanki)) {
          if (cel(w, 'przeslanki', p, ['przeslanka'])) { pod(p, w.id); przeslankiWRegulach.add(p); }
        }
        if (w.status !== undefined && !['z_pisma', 'niezweryfikowana', 'zweryfikowana'].includes(w.status)) {
          blad('zly_status', `Nieznany status reguły: ${w.status}`, w.id);
        }
        break;
      case 'twierdzenie':
        for (const p of lista(w.spelnia)) if (cel(w, 'spelnia', p, ['przeslanka', 'atak'])) pod(w.id, p);
        for (const t of lista(w.wyklucza)) cel(w, 'wyklucza', t, ['twierdzenie']);
        break;
      case 'oparcie':
        if (!TYPY_OPARCIA.includes(w.typ)) blad('zly_typ', `Nieznany typ oparcia: ${w.typ}`, w.id);
        for (const t of lista(w.wspiera)) if (cel(w, 'wspiera', t, ['twierdzenie'])) pod(w.id, t);
        break;
      case 'atak': {
        if (!TYPY_ATAKU.includes(w.typ)) blad('zly_typ', `Nieznany typ ataku: ${w.typ}`, w.id);
        if (w.cel === undefined) { blad('brak_pola', 'Atak nie ma pola cel.', w.id); break; }
        const c = cel(w, 'cel', w.cel);
        if (c && wPismie(w) && wPismie(c)) {
          blad('atak_na_wlasny_wezel', 'Atak pisma trafia we własny węzeł pisma; tego szkic nie obsługuje.', w.id);
        }
        break;
      }
      case 'ocena':
        if (w.dotyczy === undefined) blad('brak_pola', 'Ocena nie ma pola dotyczy.', w.id);
        else cel(w, 'dotyczy', w.dotyczy);
        break;
      case 'odeslanie':
        if (w.cel === undefined) blad('brak_pola', 'Odesłanie nie ma pola cel.', w.id);
        else cel(w, 'cel', w.cel);
        break;
      default:
        break;
    }
  }

  for (const w of wezly.values()) {
    if (w.rodzaj === 'przeslanka' && !przeslankiWRegulach.has(w.id)) {
      blad('przeslanka_bez_reguly', 'Przesłanka nie należy do żadnej reguły.', w.id);
    }
  }

  // cykle: A stoi na B, B stoi na A
  const stan = new Map();
  const odwiedz = (id, sciezka) => {
    if (stan.get(id) === 2) return false;
    if (stan.get(id) === 1) { blad('cykl', `Cykl w rozbiorze: ${[...sciezka, id].join(' → ')}`, id); return true; }
    stan.set(id, 1);
    for (const r of krawedzie.get(id) ?? []) if (odwiedz(r, [...sciezka, id])) { stan.set(id, 2); return true; }
    stan.set(id, 2);
    return false;
  };
  for (const id of wezly.keys()) if (odwiedz(id, [])) break;

  return bledy;
}
