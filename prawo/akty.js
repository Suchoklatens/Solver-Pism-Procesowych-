// Najczęściej powoływane akty i ich adresy w Dzienniku Ustaw (akt pierwotny).
// Każdy adres został 4 grudnia 2026 r. porównany z tytułem zwracanym przez API ELI Sejmu.

export const AKTY = [
  { eli: 'DU/1964/93', nazwa: 'Kodeks cywilny', skroty: ['k.c.'], wzorzec: /^kodeks\S*\s+cywiln/i },
  { eli: 'DU/1964/296', nazwa: 'Kodeks postępowania cywilnego', skroty: ['k.p.c.'], wzorzec: /^kodeks\S*\s+postępowania\s+cywiln/i },
  { eli: 'DU/1960/168', nazwa: 'Kodeks postępowania administracyjnego', skroty: ['k.p.a.'], wzorzec: /^kodeks\S*\s+postępowania\s+administracyjn/i },
  { eli: 'DU/2002/1270', nazwa: 'Prawo o postępowaniu przed sądami administracyjnymi', skroty: ['p.p.s.a.'], wzorzec: null },
  { eli: 'DU/1997/553', nazwa: 'Kodeks karny', skroty: ['k.k.'], wzorzec: /^kodeks\S*\s+karn\S*$/i },
  { eli: 'DU/1997/555', nazwa: 'Kodeks postępowania karnego', skroty: ['k.p.k.'], wzorzec: /^kodeks\S*\s+postępowania\s+karn/i },
  { eli: 'DU/1997/557', nazwa: 'Kodeks karny wykonawczy', skroty: ['k.k.w.'], wzorzec: /^kodeks\S*\s+karn\S*\s+wykonawcz/i },
  { eli: 'DU/1971/114', nazwa: 'Kodeks wykroczeń', skroty: ['k.w.'], wzorzec: /^kodeks\S*\s+wykroczeń/i },
  { eli: 'DU/1974/141', nazwa: 'Kodeks pracy', skroty: ['k.p.'], wzorzec: /^kodeks\S*\s+pracy/i },
  { eli: 'DU/2000/1037', nazwa: 'Kodeks spółek handlowych', skroty: ['k.s.h.'], wzorzec: /^kodeks\S*\s+spółek\s+handlow/i },
  { eli: 'DU/1964/59', nazwa: 'Kodeks rodzinny i opiekuńczy', skroty: ['k.r.o.'], wzorzec: /^kodeks\S*\s+rodzinn/i },
  { eli: 'DU/1997/926', nazwa: 'Ordynacja podatkowa', skroty: ['o.p.'], wzorzec: null },
  { eli: 'DU/2004/535', nazwa: 'Ustawa o podatku od towarów i usług', skroty: ['u.p.t.u.'], wzorzec: null },
];

/** Adres aktu dla powołania nazwy albo skrótu („k.c.”, „Kodeksu postępowania cywilnego”); null, gdy nieznany. */
export function rozpoznajAkt(tekst) {
  const t = tekst.trim().replace(/\s+/g, ' ');
  const maly = t.toLowerCase();
  for (const akt of AKTY) {
    if (akt.skroty.includes(maly)) return akt;
  }
  // „Kodeks karny” musi być sprawdzany po „Kodeks karny wykonawczy”, więc najpierw dłuższe wzorce.
  const kandydaci = AKTY.filter((a) => a.wzorzec && a.wzorzec.test(t));
  if (!kandydaci.length) return null;
  return kandydaci.sort((a, b) => b.nazwa.length - a.nazwa.length)[0];
}
