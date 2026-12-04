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
export const WNIOSKI = ['zmiana', 'uchylenie_i_przekazanie', 'uchylenie_i_odrzucenie_lub_umorzenie'];
export const PODSTAWY_UCHYLENIA = [
  'niewaznosc_postepowania', 'nierozpoznanie_istoty_sprawy', 'postepowanie_dowodowe_w_calosci',
  'odrzucenie_pozwu', 'umorzenie_postepowania',
];

const ID = /^[a-z][a-z0-9_-]*$/;
const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const TEZY = ['zadanie', 'rozstrzygniecie'];

const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/** Czy napis jest istniejącym dniem w zapisie RRRR-MM-DD. */
export function poprawnaData(s) {
  const m = DATA.exec(s ?? '');
  if (!m) return false;
  const [r, mc, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(r, mc - 1, d));
  return dt.getUTCFullYear() === r && dt.getUTCMonth() === mc - 1 && dt.getUTCDate() === d;
}

export function dokumentWezla(rozbior, wezel) {
  return wezel.dokument ?? rozbior.pismo.id;
}

// Pola, które w rozbiorze pisma w sprawie mogą wskazywać węzeł wcześniejszego pisma albo fakt
// (identyfikator globalny z „__”, docs/notatki/kontrakty-pojedynek.md), i dozwolone rodzaje celu.
export const ODWOLANIA_ZEWNETRZNE = {
  'zadanie.przeciw': TEZY,
  'twierdzenie.spelnia': ['przeslanka'],
  'twierdzenie.wyklucza': ['twierdzenie'],
  'twierdzenie.powtarza': ['twierdzenie'],
  'twierdzenie.zmienia': ['twierdzenie'],
  'atak.cel': RODZAJE,
  'odeslanie.cel': RODZAJE,
};
export const ROLE_REGULY = ['dopuszczalnosc'];

/**
 * Walidacja rozbioru. `zewnetrzne`: opcjonalna Map<id globalne, rodzaj> węzłów wcześniejszych pism i faktów
 * (fakt ma rodzaj „twierdzenie”). Odwołanie do takiego id jest poprawne, jeśli pole przyjmuje odwołania
 * zewnętrzne (ODWOLANIA_ZEWNETRZNE) i rodzaj celu jest dla niego dozwolony. Bez opcji zachowanie jak dawniej.
 */
export function waliduj(rozbior, { zewnetrzne = null } = {}) {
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
  if (rozbior.pismo.data_wniesienia !== undefined && !poprawnaData(rozbior.pismo.data_wniesienia)) {
    blad('zla_data', `Pole pismo.data_wniesienia nie jest dniem RRRR-MM-DD: ${rozbior.pismo.data_wniesienia}`);
  }

  // osoby: lista jest opcjonalna; jeśli jest, od_kogo i zobowiazany muszą na nią wskazywać
  const osoby = rozbior.osoby === undefined ? null : new Set();
  for (const o of rozbior.osoby ?? []) {
    if (!ID.test(o.id ?? '')) blad('zly_identyfikator', `Osoba ma niedozwolony identyfikator: ${o.id}`);
    else if (osoby.has(o.id)) blad('powtorzony_identyfikator', `Powtórzona osoba: ${o.id}`);
    else osoby.add(o.id);
  }
  const sprawdzOsoby = (w, pole) => {
    for (const o of lista(w[pole])) {
      if (!ID.test(o ?? '')) blad('zly_identyfikator', `Pole ${pole} ma niedozwolony identyfikator osoby: ${o}`, w.id);
      else if (osoby && !osoby.has(o)) blad('zle_odwolanie', `Pole ${pole} wskazuje osobę spoza listy osoby: ${o}`, w.id);
    }
  };
  const sprawdzDate = (w, pole, wartosc = w[pole]) => {
    if (wartosc !== undefined && !poprawnaData(wartosc)) blad('zla_data', `Pole ${pole} nie jest dniem RRRR-MM-DD: ${wartosc}`, w.id);
  };
  // identyfikatory z biblioteki trafiają do solvera jako napisy, ale muszą mieć bezpieczny kształt
  const sprawdzIdBiblioteki = (w, pole) => {
    for (const x of lista(w[pole])) if (!ID.test(x ?? '')) blad('zly_identyfikator', `Pole ${pole} ma niedozwolony identyfikator: ${x}`, w.id);
  };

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
    if (!c && zewnetrzne && typeof id === 'string' && id.includes('__')) {
      const zDozwolone = ODWOLANIA_ZEWNETRZNE[`${w.rodzaj}.${pole}`];
      // fakt ze stanu faktycznego jest w walidacji twierdzeniem (moduł rozbioru podaje rodzaj „fakt”)
      const rodzaj = zewnetrzne.get(id) === 'fakt' ? 'twierdzenie' : zewnetrzne.get(id);
      if (!zDozwolone) { blad('zle_odwolanie', `Pole ${pole} nie może wskazywać węzła innego pisma ani faktu: ${id}`, w.id); return null; }
      if (rodzaj === undefined) { blad('zle_odwolanie', `Pole ${pole} wskazuje nieznany węzeł innego pisma: ${id}`, w.id); return null; }
      if (!zDozwolone.includes(rodzaj)) {
        blad('zle_odwolanie', `Pole ${pole} wskazuje węzeł innego pisma rodzaju ${rodzaj} (${id}); dozwolone: ${zDozwolone.join(', ')}`, w.id);
        return null;
      }
      return { id, rodzaj, zewnetrzny: true };
    }
    if (!c) { blad('zle_odwolanie', `Pole ${pole} wskazuje nieistniejący węzeł: ${id}`, w.id); return null; }
    if (dozwolone && !dozwolone.includes(c.rodzaj)) {
      blad('zle_odwolanie', `Pole ${pole} wskazuje węzeł rodzaju ${c.rodzaj}; dozwolone: ${dozwolone.join(', ')}`, w.id);
      return null;
    }
    return c;
  };

  // Zależności do wykrywania cykli: rodzic zależy od dziecka (A stoi na B), cel ataku od ataku,
  // żądanie od zwalczanej tezy. Na grafie bez cykli semantyka ugruntowana ataków ma jeden model.
  const zaleznosci = new Map();
  const zalezy = (od, na) => {
    if (!zaleznosci.has(od)) zaleznosci.set(od, []);
    zaleznosci.get(od).push(na);
  };
  const pod = (dziecko, rodzic) => zalezy(rodzic, dziecko);
  const przeslankiWRegulach = new Set();

  for (const w of wezly.values()) {
    switch (w.rodzaj) {
      case 'zadanie':
        if (w.przeciw !== undefined) {
          const c = cel(w, 'przeciw', w.przeciw, TEZY);
          if (c && !c.zewnetrzny) zalezy(w.id, c.id);
          if (c && !c.zewnetrzny && dokumentWezla(rozbior, c) === dokumentWezla(rozbior, w)) {
            blad('zle_odwolanie', 'Pole przeciw musi wskazywać tezę z innego dokumentu.', w.id);
          }
        }
        if (w.ewentualne_wobec !== undefined) cel(w, 'ewentualne_wobec', w.ewentualne_wobec, ['zadanie']);
        sprawdzOsoby(w, 'od_kogo');
        sprawdzDate(w, 'odsetki_od');
        sprawdzDate(w, 'data_wymagalnosci');
        for (const s of Array.isArray(w.skladniki) ? w.skladniki : []) {
          sprawdzDate(w, 'skladniki[].odsetki_od', s.odsetki_od);
          sprawdzDate(w, 'skladniki[].data_wymagalnosci', s.data_wymagalnosci);
        }
        if (w.wniosek !== undefined && !WNIOSKI.includes(w.wniosek)) blad('zly_typ', `Nieznany rodzaj wniosku: ${w.wniosek}`, w.id);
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
        sprawdzOsoby(w, 'zobowiazany');
        sprawdzIdBiblioteki(w, 'wzorzec');
        if (w.rola !== undefined && !ROLE_REGULY.includes(w.rola)) blad('zly_typ', `Nieznana rola reguły: ${w.rola}`, w.id);
        break;
      case 'przeslanka':
        sprawdzIdBiblioteki(w, 'odpowiada');
        break;
      case 'twierdzenie':
        for (const p of lista(w.spelnia)) if (cel(w, 'spelnia', p, ['przeslanka', 'atak'])) pod(w.id, p);
        for (const t of lista(w.wyklucza)) cel(w, 'wyklucza', t, ['twierdzenie']);
        for (const pole of ['powtarza', 'zmienia']) {
          if (w[pole] === undefined) continue;
          if (typeof w[pole] !== 'string') { blad('zle_odwolanie', `Pole ${pole} ma wskazywać jeden węzeł.`, w.id); continue; }
          if (w[pole] === w.id) { blad('zle_odwolanie', `Pole ${pole} wskazuje ten sam węzeł.`, w.id); continue; }
          cel(w, pole, w[pole], ['twierdzenie']);
        }
        sprawdzOsoby(w, 'zobowiazany');
        sprawdzDate(w, 'data_wymagalnosci');
        sprawdzDate(w, 'data_oddania');
        sprawdzIdBiblioteki(w, 'uprzedza');
        break;
      case 'oparcie':
        if (!TYPY_OPARCIA.includes(w.typ)) blad('zly_typ', `Nieznany typ oparcia: ${w.typ}`, w.id);
        for (const t of lista(w.wspiera)) if (cel(w, 'wspiera', t, ['twierdzenie'])) pod(w.id, t);
        for (const d of lista(w.wskazuje)) if (!ID.test(d ?? '')) blad('zly_identyfikator', `Pole wskazuje ma niedozwolony identyfikator dokumentu: ${d}`, w.id);
        break;
      case 'atak': {
        if (!TYPY_ATAKU.includes(w.typ)) blad('zly_typ', `Nieznany typ ataku: ${w.typ}`, w.id);
        for (const x of lista(w.uzasadnia)) if (!WNIOSKI.includes(x)) blad('zly_typ', `Nieznany rodzaj wniosku w polu uzasadnia: ${x}`, w.id);
        if (w.podstawa_uchylenia !== undefined && !PODSTAWY_UCHYLENIA.includes(w.podstawa_uchylenia)) {
          blad('zly_typ', `Nieznana podstawa uchylenia: ${w.podstawa_uchylenia}`, w.id);
        }
        if (w.cel === undefined) { blad('brak_pola', 'Atak nie ma pola cel.', w.id); break; }
        const c = cel(w, 'cel', w.cel);
        if (c && !c.zewnetrzny) zalezy(c.id, w.id);
        if (c && !c.zewnetrzny && wPismie(w) && wPismie(c)) {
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

  // cykle: A stoi na B, B stoi na A; także przez ataki (A atakuje B, B atakuje A)
  const stan = new Map();
  const odwiedz = (id, sciezka) => {
    if (stan.get(id) === 2) return false;
    if (stan.get(id) === 1) { blad('cykl', `Cykl w rozbiorze: ${[...sciezka, id].reverse().join(' → ')}`, id); return true; }
    stan.set(id, 1);
    for (const r of zaleznosci.get(id) ?? []) if (odwiedz(r, [...sciezka, id])) { stan.set(id, 2); return true; }
    stan.set(id, 2);
    return false;
  };
  for (const id of wezly.keys()) if (odwiedz(id, [])) break;

  return bledy;
}
