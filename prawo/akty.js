// Najczęściej powoływane akty i ich adresy w Dzienniku Ustaw (akt pierwotny).
// Każdy adres został 4 grudnia 2026 r. porównany z tytułem zwracanym przez API ELI Sejmu; `data` to data aktu
// („z dnia”, pole announcementDate). Kopia tytułów i dat z API: test/fixtures/akty-api.json (sprawdza ją test).
//
// Akty spoza listy, powołane w postaci „ustawy z dnia D miesiąca RRRR r. o …”, ustala `ustalAktZTytulu`
// przez wyszukiwarkę ELI: wynik jest przyjmowany tylko wtedy, gdy zgadza się data aktu i tytuł.

import { dataPolska } from './adresy.js';

export const AKTY = [
  { eli: 'DU/1964/93', data: '1964-04-23', nazwa: 'Kodeks cywilny', skroty: ['k.c.'], wzorzec: /^kodeks\S*\s+cywiln/i },
  { eli: 'DU/1964/296', data: '1964-11-17', nazwa: 'Kodeks postępowania cywilnego', skroty: ['k.p.c.'], wzorzec: /^kodeks\S*\s+postępowania\s+cywiln/i },
  { eli: 'DU/1960/168', data: '1960-06-14', nazwa: 'Kodeks postępowania administracyjnego', skroty: ['k.p.a.'], wzorzec: /^kodeks\S*\s+postępowania\s+administracyjn/i },
  { eli: 'DU/2002/1270', data: '2002-08-30', nazwa: 'Prawo o postępowaniu przed sądami administracyjnymi', skroty: ['p.p.s.a.'], wzorzec: /^praw\S*\s+o\s+postępowaniu\s+przed\s+sądami\s+administracyjnymi/i },
  { eli: 'DU/1997/553', data: '1997-06-06', nazwa: 'Kodeks karny', skroty: ['k.k.'], wzorzec: /^kodeks\S*\s+karn\S*$/i },
  { eli: 'DU/1997/555', data: '1997-06-06', nazwa: 'Kodeks postępowania karnego', skroty: ['k.p.k.'], wzorzec: /^kodeks\S*\s+postępowania\s+karn/i },
  { eli: 'DU/1997/557', data: '1997-06-06', nazwa: 'Kodeks karny wykonawczy', skroty: ['k.k.w.'], wzorzec: /^kodeks\S*\s+karn\S*\s+wykonawcz/i },
  { eli: 'DU/1999/930', data: '1999-09-10', nazwa: 'Kodeks karny skarbowy', skroty: ['k.k.s.'], wzorzec: /^kodeks\S*\s+karn\S*\s+skarbow/i },
  { eli: 'DU/1971/114', data: '1971-05-20', nazwa: 'Kodeks wykroczeń', skroty: ['k.w.'], wzorzec: /^kodeks\S*\s+wykroczeń/i },
  { eli: 'DU/2001/1148', data: '2001-08-24', nazwa: 'Kodeks postępowania w sprawach o wykroczenia', skroty: ['k.p.w.'], wzorzec: /^kodeks\S*\s+postępowania\s+w\s+sprawach\s+o\s+wykroczenia/i },
  { eli: 'DU/1974/141', data: '1974-06-26', nazwa: 'Kodeks pracy', skroty: ['k.p.'], wzorzec: /^kodeks\S*\s+pracy/i },
  { eli: 'DU/2000/1037', data: '2000-09-15', nazwa: 'Kodeks spółek handlowych', skroty: ['k.s.h.'], wzorzec: /^kodeks\S*\s+spółek\s+handlow/i },
  { eli: 'DU/1964/59', data: '1964-02-25', nazwa: 'Kodeks rodzinny i opiekuńczy', skroty: ['k.r.o.'], wzorzec: /^kodeks\S*\s+rodzinn/i },
  { eli: 'DU/1997/926', data: '1997-08-29', nazwa: 'Ordynacja podatkowa', skroty: ['o.p.'], wzorzec: /^ordynacj\S*\s+podatkow/i },
  { eli: 'DU/2004/535', data: '2004-03-11', nazwa: 'Ustawa o podatku od towarów i usług', skroty: ['u.p.t.u.'], wzorzec: /^ustaw\S*\s+o\s+podatku\s+od\s+towarów\s+i\s+usług/i },
  { eli: 'DU/1997/483', data: '1997-04-02', nazwa: 'Konstytucja Rzeczypospolitej Polskiej', skroty: [], wzorzec: /^konstytucj\S*(?:\s+RP|\s+Rzeczypospolitej\s+Polskiej)?$/i },
  { eli: 'DU/2005/1398', data: '2005-07-28', nazwa: 'Ustawa o kosztach sądowych w sprawach cywilnych', skroty: ['u.k.s.c.'], wzorzec: /^ustaw\S*\s+o\s+kosztach\s+sądowych\s+w\s+sprawach\s+cywilnych/i },
  { eli: 'DU/2003/535', data: '2003-02-28', nazwa: 'Prawo upadłościowe', skroty: ['p.u.'], wzorzec: /^praw\S*\s+upadłościow/i },
  { eli: 'DU/2015/978', data: '2015-05-15', nazwa: 'Prawo restrukturyzacyjne', skroty: [], wzorzec: /^praw\S*\s+restrukturyzacyjn/i },
  { eli: 'DU/2014/827', data: '2014-05-30', nazwa: 'Ustawa o prawach konsumenta', skroty: ['u.p.k.'], wzorzec: /^ustaw\S*\s+o\s+prawach\s+konsumenta/i },
  { eli: 'DU/2011/715', data: '2011-05-12', nazwa: 'Ustawa o kredycie konsumenckim', skroty: ['u.k.k.'], wzorzec: /^ustaw\S*\s+o\s+kredycie\s+konsumenckim/i },
  { eli: 'DU/2013/403', data: '2013-03-08', nazwa: 'Ustawa o przeciwdziałaniu nadmiernym opóźnieniom w transakcjach handlowych', skroty: [], wzorzec: /^ustaw\S*\s+o\s+przeciwdziałaniu\s+nadmiernym\s+opóźnieniom\s+w\s+transakcjach\s+handlowych/i },
  { eli: 'DU/1982/147', data: '1982-07-06', nazwa: 'Ustawa o księgach wieczystych i hipotece', skroty: ['u.k.w.h.'], wzorzec: /^ustaw\S*\s+o\s+księgach\s+wieczystych/i },
  { eli: 'DU/2001/733', data: '2001-06-21', nazwa: 'Ustawa o ochronie praw lokatorów, mieszkaniowym zasobie gminy i o zmianie Kodeksu cywilnego', skroty: ['u.o.p.l.'], wzorzec: /^ustaw\S*\s+o\s+ochronie\s+praw\s+lokatorów/i },
  { eli: 'DU/1994/388', data: '1994-06-24', nazwa: 'Ustawa o własności lokali', skroty: ['u.w.l.'], wzorzec: /^ustaw\S*\s+o\s+własności\s+lokali/i },
  { eli: 'DU/2011/432', data: '2011-02-04', nazwa: 'Prawo prywatne międzynarodowe', skroty: ['p.p.m.'], wzorzec: /^praw\S*\s+prywatn\S*\s+międzynarodow/i },
  { eli: 'DU/1994/414', data: '1994-07-07', nazwa: 'Prawo budowlane', skroty: ['p.b.'], wzorzec: /^praw\S*\s+budowlan/i },
  { eli: 'DU/2019/2019', data: '2019-09-11', nazwa: 'Prawo zamówień publicznych', skroty: ['p.z.p.'], wzorzec: /^praw\S*\s+zamówień\s+publicznych/i },
  { eli: 'DU/1990/95', data: '1990-03-08', nazwa: 'Ustawa o samorządzie gminnym', skroty: ['u.s.g.'], wzorzec: /^ustaw\S*\s+o\s+samorządzie\s+gminnym/i },
  { eli: 'DU/2001/1198', data: '2001-09-06', nazwa: 'Ustawa o dostępie do informacji publicznej', skroty: ['u.d.i.p.'], wzorzec: /^ustaw\S*\s+o\s+dostępie\s+do\s+informacji\s+publicznej/i },
  { eli: 'DU/1997/741', data: '1997-08-21', nazwa: 'Ustawa o gospodarce nieruchomościami', skroty: ['u.g.n.'], wzorzec: /^ustaw\S*\s+o\s+gospodarce\s+nieruchomościami/i },
  { eli: 'DU/2003/717', data: '2003-03-27', nazwa: 'Ustawa o planowaniu i zagospodarowaniu przestrzennym', skroty: ['u.p.z.p.'], wzorzec: /^ustaw\S*\s+o\s+planowaniu\s+i\s+zagospodarowaniu\s+przestrzennym/i },
  { eli: 'DU/1966/151', data: '1966-06-17', nazwa: 'Ustawa o postępowaniu egzekucyjnym w administracji', skroty: ['u.p.e.a.'], wzorzec: /^ustaw\S*\s+o\s+postępowaniu\s+egzekucyjnym\s+w\s+administracji/i },
  { eli: 'DU/1997/602', data: '1997-06-20', nazwa: 'Prawo o ruchu drogowym', skroty: ['p.r.d.'], wzorzec: /^praw\S*\s+o\s+ruchu\s+drogowym/i },
  { eli: 'DU/2005/1485', data: '2005-07-29', nazwa: 'Ustawa o przeciwdziałaniu narkomanii', skroty: ['u.p.n.'], wzorzec: /^ustaw\S*\s+o\s+przeciwdziałaniu\s+narkomanii/i },
  { eli: 'DU/1998/887', data: '1998-10-13', nazwa: 'Ustawa o systemie ubezpieczeń społecznych', skroty: ['u.s.u.s.'], wzorzec: /^ustaw\S*\s+o\s+systemie\s+ubezpieczeń\s+społecznych/i },
  { eli: 'DU/1991/350', data: '1991-07-26', nazwa: 'Ustawa o podatku dochodowym od osób fizycznych', skroty: ['u.p.d.o.f.'], wzorzec: /^ustaw\S*\s+o\s+podatku\s+dochodowym\s+od\s+osób\s+fizycznych/i },
  { eli: 'DU/1992/86', data: '1992-02-15', nazwa: 'Ustawa o podatku dochodowym od osób prawnych', skroty: ['u.p.d.o.p.'], wzorzec: /^ustaw\S*\s+o\s+podatku\s+dochodowym\s+od\s+osób\s+prawnych/i },
];

/** Wszystkie skróty, od najdłuższego: „k.p.k.” musi być sprawdzone przed „k.p.”. */
export const SKROTY = AKTY.flatMap((a) => a.skroty).sort((a, b) => b.length - a.length);

const Z_DNIA = /^ustaw\S*\s+z\s+dnia\s+(\d{1,2}\s+[a-ząćęłńóśźż]+\s+\d{4})\s*r\.?\s*(.*)$/is;

/** Przedmiot tytułu do porównań: „– Kodeks cywilny.” i „Kodeks cywilny” dają to samo. */
export function przedmiotTytulu(tekst) {
  return (tekst ?? '').toLowerCase().replace(/[–—‑]/g, '-').replace(/^[\s-]+/, '').replace(/[\s.]+$/, '').replace(/\s+/g, ' ');
}

/** „ustawy z dnia 28 lipca 2005 r. o kosztach…” -> { data: '2005-07-28', przedmiot: 'o kosztach…' } albo null. */
export function rozbierzPowolanieUstawy(tekst) {
  const m = Z_DNIA.exec(tekst.trim().replace(/\s+/g, ' '));
  if (!m) return null;
  const data = dataPolska(m[1].toLowerCase());
  return data ? { data, przedmiot: przedmiotTytulu(m[2]) } : null;
}

/** Przedmiot z tytułu w API: „Ustawa z dnia 7 lipca 1994 r. - Prawo budowlane.” -> „prawo budowlane”. */
function przedmiotZTytuluApi(tytul) {
  const m = /z\s+dnia\s+\d{1,2}\s+\S+\s+\d{4}\s*r\.?\s*(.*)$/is.exec(tytul ?? '');
  return m ? przedmiotTytulu(m[1]) : null;
}

const przedmiotNazwy = (akt) => przedmiotTytulu(akt.nazwa.replace(/^Ustawa\s+/, ''));

/**
 * Czy przedmiot z powołania odpowiada przedmiotowi z tytułu. „pelne”: powołanie zaczyna się całym tytułem
 * (dalej może stać reszta zdania); „poczatek”: powołanie urwało się (np. na przecinku) w środku tytułu,
 * ale ma co najmniej trzy słowa.
 */
export function dopasowanieTytulu(zPowolania, zTytulu) {
  if (!zPowolania || !zTytulu) return null;
  if (zPowolania === zTytulu || zPowolania.startsWith(`${zTytulu} `)) return 'pelne';
  if (zTytulu.startsWith(`${zPowolania} `) || zTytulu.startsWith(`${zPowolania},`)) {
    return zPowolania.split(' ').length >= 3 ? 'poczatek' : null;
  }
  return null;
}

/** Adres aktu dla powołania nazwy albo skrótu („k.c.”, „Kodeksu postępowania cywilnego”); null, gdy nieznany. */
export function rozpoznajAkt(tekst) {
  const t = tekst.trim().replace(/\s+/g, ' ');
  const maly = t.toLowerCase();
  for (const akt of AKTY) {
    if (akt.skroty.includes(maly)) return akt;
  }
  // „ustawy z dnia … r. o …”: tylko gdy zgadza się i data, i tytuł
  const ustawa = rozbierzPowolanieUstawy(t);
  if (ustawa) {
    const zgodne = AKTY.filter((a) => a.data === ustawa.data && dopasowanieTytulu(ustawa.przedmiot, przedmiotNazwy(a)));
    return zgodne.length === 1 ? zgodne[0] : null;
  }
  // „Kodeks karny” musi być sprawdzany po „Kodeks karny wykonawczy”, więc najpierw dłuższe wzorce.
  const kandydaci = AKTY.filter((a) => a.wzorzec && a.wzorzec.test(t));
  if (!kandydaci.length) return null;
  return kandydaci.sort((a, b) => b.nazwa.length - a.nazwa.length)[0];
}

/**
 * Akt spoza listy z powołania „ustawy z dnia D miesiąca RRRR r. o …” przez wyszukiwarkę ELI
 * (parametr `date`: data aktu; `type=Ustawa`). Przyjmuje wynik tylko wtedy, gdy jest jeden akt z tą datą
 * i tym tytułem. Zwraca { akt: { eli, nazwa } | null, kandydaci: [{ eli, tytul }], powod }.
 */
export async function ustalAktZTytulu(tekst, klient) {
  const ustawa = rozbierzPowolanieUstawy(tekst);
  if (!ustawa) return { akt: null, kandydaci: [], powod: 'to nie jest powołanie ustawy z datą' };
  const znane = rozpoznajAkt(tekst);
  if (znane) return { akt: { eli: znane.eli, nazwa: znane.nazwa }, kandydaci: [], powod: 'lista znanych aktów' };
  const trafienia = (await klient.szukaj({ date: ustawa.data, type: 'Ustawa', limit: 500 }))
    .filter((h) => (h.ELI ?? '').startsWith('DU/') && (h.announcementDate ?? ustawa.data).slice(0, 10) === ustawa.data);
  const oceny = trafienia.map((h) => ({ eli: h.ELI, tytul: h.title ?? '', jak: dopasowanieTytulu(ustawa.przedmiot, przedmiotZTytuluApi(h.title)) }));
  const pelne = oceny.filter((o) => o.jak === 'pelne');
  // przy kilku pełnych dopasowaniach wygrywa najdłuższy tytuł („o podatku” i „o podatku od towarów”), jeśli jest jeden
  if (pelne.length) {
    const dlugosc = (o) => przedmiotZTytuluApi(o.tytul).length;
    const najdluzszy = Math.max(...pelne.map(dlugosc));
    const zwyciezcy = pelne.filter((o) => dlugosc(o) === najdluzszy);
    if (zwyciezcy.length === 1) return { akt: { eli: zwyciezcy[0].eli, nazwa: zwyciezcy[0].tytul }, kandydaci: [], powod: 'data i tytuł zgodne' };
    return { akt: null, kandydaci: zwyciezcy.map(({ eli, tytul }) => ({ eli, tytul })), powod: 'kilka aktów z tą datą i tytułem' };
  }
  const poczatek = oceny.filter((o) => o.jak === 'poczatek');
  if (poczatek.length === 1) return { akt: { eli: poczatek[0].eli, nazwa: poczatek[0].tytul }, kandydaci: [], powod: 'data zgodna, powołanie urwane w środku tytułu' };
  if (poczatek.length > 1) return { akt: null, kandydaci: poczatek.map(({ eli, tytul }) => ({ eli, tytul })), powod: 'kilka aktów z tą datą pasuje do początku tytułu' };
  // kandydaci do pokazania: ustawy z tego dnia, które mają wspólne słowa z powołaniem
  const slowa = new Set(ustawa.przedmiot.split(/[^\p{L}\p{N}]+/u).filter((s) => s.length > 3));
  const wspolne = (o) => przedmiotTytulu(o.tytul).split(/[^\p{L}\p{N}]+/u).filter((s) => slowa.has(s)).length;
  const podobne = oceny.filter((o) => wspolne(o) > 0).sort((a, b) => wspolne(b) - wspolne(a)).slice(0, 5);
  return {
    akt: null,
    kandydaci: podobne.map(({ eli, tytul }) => ({ eli, tytul })),
    powod: trafienia.length ? 'żadna ustawa z tą datą nie ma takiego tytułu' : 'wyszukiwarka ELI nie zna ustawy z tą datą',
  };
}
