// Porównanie RaportRundy (docs/notatki/kontrakty-pojedynek.md) z oczekiwaniami z przyklady/sprawa/*/oczekiwania.json.
// Zwraca różnice jako czytelne napisy: { twarde: [...], miekkie: [...] }.
// Twarde przerywają test; miękkie test tylko wypisuje (szczegółowość, której kontrakt nie przesądza).

export const STRONY = ['moja', 'przeciwnik'];

const lista = (v) => (Array.isArray(v) ? v : []);
const cyt = (s) => (s === null || s === undefined ? '(brak)' : `„${s}”`);

/** Kod silnika dla kodu z oczekiwań (aliasy_kodow; klucze z „_” są opisami). */
export function kodSilnika(kod, aliasy = {}) {
  const a = aliasy?.[kod];
  return typeof a === 'string' && !kod.startsWith('_') ? a : kod;
}

/** Czy usterka silnika pasuje do wzorca usterki z oczekiwań (kod po aliasach, strona, węzły jako podzbiór). */
export function pasuje(usterka, wzor, aliasy) {
  if (usterka?.kod !== kodSilnika(wzor.kod, aliasy)) return false;
  if (wzor.strona && usterka.strona !== wzor.strona) return false;
  if (wzor.waga && usterka.waga !== undefined && usterka.waga !== wzor.waga) return false;
  const wezly = new Set(lista(usterka.wezly));
  return lista(wzor.wezly).every((w) => wezly.has(w));
}

const opisUsterki = (u) => `${u.kod}${u.strona ? ` [${u.strona}]` : ''}${lista(u.wezly).length ? ` (${lista(u.wezly).join(', ')})` : ''}`;

/** Wszystkie napisy w obiekcie (do kontroli słów zakazanych), z adresem pola. */
export function napisy(obj, sciezka = '') {
  if (typeof obj === 'string') return [{ sciezka, tekst: obj }];
  if (Array.isArray(obj)) return obj.flatMap((x, i) => napisy(x, `${sciezka}[${i}]`));
  if (obj && typeof obj === 'object') return Object.entries(obj).flatMap(([k, v]) => napisy(v, sciezka ? `${sciezka}.${k}` : k));
  return [];
}

function porownajListe({ nazwa, oczekiwane, otrzymane, klucz, twarde, sprawdz }) {
  const mapa = new Map();
  for (const x of lista(otrzymane)) {
    if (mapa.has(x?.[klucz])) twarde.push(`${nazwa}: element ${x?.[klucz]} występuje więcej niż raz`);
    mapa.set(x?.[klucz], x);
  }
  for (const e of lista(oczekiwane)) {
    const a = mapa.get(e[klucz]);
    mapa.delete(e[klucz]);
    if (!a) {
      if (!lista(e.akceptowane).includes('brak')) twarde.push(`${nazwa} ${e[klucz]}: brak elementu; oczekiwano stanu ${cyt(e.stan)} (${e.uzasadnienie})`);
      continue;
    }
    sprawdz(e, a);
  }
  for (const [k, a] of mapa) twarde.push(`${nazwa} ${k}: element, którego wzorzec nie przewiduje (stan ${cyt(a?.stan)})`);
}

/** Różnice między raportem rundy a oczekiwaniami tej rundy. */
export function porownajRunde(raport, runda, { aliasy = {}, slowaZakazane = [] } = {}) {
  const twarde = [];
  const miekkie = [];
  const p = `[${runda.pismo}]`;
  if (!raport || typeof raport !== 'object') return { twarde: [`${p} brak raportu rundy`], miekkie };

  for (const pole of ['pismo', 'autor', 'kolejnosc']) {
    if (raport[pole] !== runda[pole]) twarde.push(`${p} ${pole}: oczekiwano ${cyt(runda[pole])}, otrzymano ${cyt(raport[pole])}`);
  }

  for (const s of STRONY) {
    const e = runda.perspektywy?.[s] ?? {};
    const a = raport.perspektywy?.[s];
    if (!a) { twarde.push(`${p} brak perspektywy ${s}`); continue; }
    const stan = (nazwa) => (ocz, otrz) => {
      if (otrz.stan !== ocz.stan && !lista(ocz.akceptowane).includes(otrz.stan)) {
        twarde.push(`${p} ${s}.${nazwa} ${ocz.wezel ?? ocz.zadanie}: oczekiwano ${cyt(ocz.stan)}${lista(ocz.akceptowane).length ? ` (albo ${ocz.akceptowane.join(', ')})` : ''}, otrzymano ${cyt(otrz.stan)}; dlaczego: ${ocz.uzasadnienie}`);
      }
    };
    porownajListe({ nazwa: `${p} ${s}.odpowiedzi`, oczekiwane: e.odpowiedzi, otrzymane: a.odpowiedzi, klucz: 'wezel', twarde, sprawdz: stan('odpowiedzi') });
    porownajListe({
      nazwa: `${p} ${s}.zarzuty`, oczekiwane: e.zarzuty, otrzymane: a.zarzuty, klucz: 'wezel', twarde,
      sprawdz: (ocz, otrz) => {
        stan('zarzuty')(ocz, otrz);
        if (ocz.cel && otrz.cel !== ocz.cel) twarde.push(`${p} ${s}.zarzuty ${ocz.wezel}: cel ${cyt(otrz.cel)}, oczekiwano ${cyt(ocz.cel)}`);
      },
    });
    porownajListe({
      nazwa: `${p} ${s}.stanSporu`, oczekiwane: e.stanSporu, otrzymane: a.stanSporu, klucz: 'zadanie', twarde,
      sprawdz: (ocz, otrz) => {
        stan('stanSporu')(ocz, otrz);
        if ('poprzedni' in ocz && (otrz.poprzedni ?? null) !== ocz.poprzedni) miekkie.push(`${p} ${s}.stanSporu ${ocz.zadanie}: poprzedni ${cyt(otrz.poprzedni)}, oczekiwano ${cyt(ocz.poprzedni)}`);
        if ('zmiana' in ocz && Boolean(otrz.zmiana) !== ocz.zmiana) miekkie.push(`${p} ${s}.stanSporu ${ocz.zadanie}: zmiana ${cyt(String(Boolean(otrz.zmiana)))}, oczekiwano ${cyt(String(ocz.zmiana))}`);
      },
    });
    for (const w of lista(e.wady)) {
      if (!lista(a.wady).some((u) => pasuje(u, w, aliasy))) miekkie.push(`${p} ${s}.wady: brak ${opisUsterki(w)} (${w.uzasadnienie})`);
    }
    for (const d of lista(e.doOdpowiedzi)) {
      const ok = lista(a.doOdpowiedzi).some((x) => lista(d.wezly).every((w) => lista(x.wezly).includes(w)));
      if (!ok) miekkie.push(`${p} ${s}.doOdpowiedzi: żaden punkt nie obejmuje ${lista(d.wezly).join(', ')} (${d.uzasadnienie})`);
    }
  }

  const usterki = lista(raport.usterki);
  for (const w of lista(runda.usterki?.wymagane)) {
    if (!usterki.some((u) => pasuje(u, w, aliasy))) {
      const ten = usterki.filter((u) => u.kod === kodSilnika(w.kod, aliasy));
      twarde.push(`${p} usterki: brak ${opisUsterki(w)}; ${ten.length ? `są usterki tego kodu: ${ten.map(opisUsterki).join('; ')}` : 'brak usterek tego kodu'} (${w.uzasadnienie})`);
    }
  }
  for (const w of lista(runda.usterki?.zakazane)) {
    const zle = usterki.filter((u) => pasuje(u, w, aliasy));
    if (zle.length) twarde.push(`${p} usterki: jest ${zle.map(opisUsterki).join('; ')}, a wzorzec jej nie dopuszcza (${w.uzasadnienie})`);
  }
  for (const u of lista(raport.usterki)) {
    if (!u?.poprawka) twarde.push(`${p} usterki: ${opisUsterki(u ?? {})} nie ma pola poprawka (kontrakt: każda usterka ma poprawkę)`);
  }

  const tekstZastrzezen = [...lista(raport.zastrzezenia), ...lista(raport.zalozenia).map((z) => (typeof z === 'string' ? z : JSON.stringify(z)))].join('\n').toLowerCase();
  for (const slowo of lista(runda.zastrzezenia_zawieraja)) {
    if (!tekstZastrzezen.includes(slowo.toLowerCase())) twarde.push(`${p} zastrzeżenia nie wspominają ${cyt(slowo)} (kontrakt: „przemilczane” zależy od kompletności rozbioru)`);
  }

  for (const { sciezka, tekst } of napisy(raport)) {
    for (const slowo of slowaZakazane) {
      if (new RegExp(`(^|[^\\p{L}])${slowo}($|[^\\p{L}])`, 'iu').test(tekst)) twarde.push(`${p} słowo zakazane ${cyt(slowo)} w ${sciezka}: ${cyt(tekst.slice(0, 120))}`);
    }
  }

  for (const z of lista(runda.roznica?.zmienilo)) {
    const ok = lista(raport.roznica?.zmienilo).some((x) => x.wezel === z.wezel && x.jest === z.jest);
    if (!ok) miekkie.push(`${p} roznica.zmienilo: brak ${z.wezel} ${cyt(z.bylo)} → ${cyt(z.jest)}`);
  }
  return { twarde, miekkie };
}

/**
 * Raport rundy zbudowany wprost z oczekiwań (pierwsza wartość stanu, usterki wymagane).
 * Służy do sprawdzenia samego porównania, zanim powstanie silnik pojedynku.
 */
export function raportZOczekiwan(runda, { aliasy = {} } = {}) {
  const czesci = (e) => ({
    odpowiedzi: lista(e.odpowiedzi).map((x) => ({ wezel: x.wezel, tresc: '', pismo: x.wezel.split('__')[0], stan: x.stan, przez: x.przez ?? [] })),
    zarzuty: lista(e.zarzuty).map((x) => ({ wezel: x.wezel, tresc: '', pismo: x.wezel.split('__')[0], cel: x.cel, stan: x.stan, uzasadnienie: '' })),
    wady: lista(e.wady).map((w) => ({ kod: kodSilnika(w.kod, aliasy), wezly: w.wezly, opis: '', poprawka: 'uzupełnij' })),
    stanSporu: lista(e.stanSporu).map((x) => ({ zadanie: x.zadanie, tresc: '', stan: x.stan, poprzedni: x.poprzedni, zmiana: x.zmiana ?? false, dlaczego: '' })),
    doOdpowiedzi: lista(e.doOdpowiedzi).map((d) => ({ opis: '', poprawka: 'uzupełnij', waga: 'uwaga', wezly: d.wezly })),
  });
  return {
    pismo: runda.pismo,
    autor: runda.autor,
    kolejnosc: runda.kolejnosc,
    perspektywy: Object.fromEntries(STRONY.map((s) => [s, czesci(runda.perspektywy?.[s] ?? {})])),
    roznica: { pojawilo: [], zniknelo: [], zmienilo: lista(runda.roznica?.zmienilo).map(({ wezel, bylo, jest }) => ({ wezel, bylo, jest })) },
    zalozenia: [],
    zastrzezenia: lista(runda.zastrzezenia_zawieraja).map((s) => `Stan „${s}” zależy od kompletności rozbioru.`),
    usterki: lista(runda.usterki?.wymagane).map((w) => ({ waga: w.waga ?? 'uwaga', kod: kodSilnika(w.kod, aliasy), wezly: w.wezly ?? [], strona: w.strona, opis: '', poprawka: 'uzupełnij' })),
  };
}
