// Zamiana atomów z modelu clingo na usterki czytelne dla człowieka.
// Opisy powstają tutaj, z kodu. Model językowy niczego nie streszcza.

export function rozbierzAtom(atom) {
  const m = /^([a-z_]+)\((.*)\)$/.exec(atom);
  if (!m) return { nazwa: atom, arg: [] };
  const arg = [];
  let biezacy = '';
  let wCudzyslowie = false;
  for (const z of m[2]) {
    if (z === '"') { wCudzyslowie = !wCudzyslowie; continue; }
    if (z === ',' && !wCudzyslowie) { arg.push(biezacy); biezacy = ''; continue; }
    biezacy += z;
  }
  arg.push(biezacy);
  return { nazwa: m[1], arg };
}

const WAGI = { usterka: 0, ostrzezenie: 1, uwaga: 2 };

export function zbudujWynik(rozbior, atomy) {
  const wezly = new Map(rozbior.wezly.map((w) => [w.id, w]));
  const t = (id) => `„${wezly.get(id)?.tresc ?? id}”`;
  const usterki = [];
  const zalozenia = new Map();
  const stany = {};
  const stanyWezlow = {};
  const dodaj = (waga, kod, ids, opis) => usterki.push({ waga, kod, wezly: ids, opis });

  for (const { nazwa, arg } of atomy.map(rozbierzAtom)) {
    switch (nazwa) {
      case 'luka': {
        const [kod, n] = arg;
        if (kod === 'zadanie_bez_podstawy') dodaj('usterka', kod, [n], `Żądanie ${t(n)} nie ma podstawy. Pismo nie wskazuje reguły, z której wynika, ani zarzutu przeciw zwalczanemu rozstrzygnięciu.`);
        else if (kod === 'przeslanka_bez_faktu') dodaj('usterka', kod, [n], `Przesłanka bez faktu: ${t(n)}. Pismo nie podaje twierdzenia, które ją spełnia.`);
        else if (kod === 'fakt_bez_oparcia') dodaj('usterka', kod, [n], `Twierdzenie bez oparcia: ${t(n)}. Brak dowodu, przyznania, domniemania albo innej podstawy.`);
        else if (kod === 'atak_bez_podstaw') dodaj('ostrzezenie', kod, [n], `Zarzut bez uzasadnienia: ${t(n)}. Pismo nie wskazuje faktu ani reguły, na których się opiera.`);
        else if (kod === 'cel_nierozlozony') dodaj('uwaga', kod, [n], `Nie rozłożono uzasadnienia rozstrzygnięcia zwalczanego przez ${t(n)}, więc nie da się sprawdzić, czy zarzuty je obalają.`);
        else dodaj('uwaga', kod, [n], `Luka (${kod}): ${t(n)}.`);
        break;
      }
      case 'nie_obala': {
        const [z, c, r] = arg;
        dodaj('usterka', 'nie_obala', [z, c, r], `Żądanie ${t(z)} nie wynika z zarzutów. ${t(c)} nadal wynika z podstawy ${t(r)}, której pismo nie podważa.`);
        break;
      }
      case 'chybiony':
        dodaj('ostrzezenie', 'chybiony', [arg[0]], `Zarzut ${t(arg[0])} nie trafia w nic, na czym opiera się zwalczane rozstrzygnięcie.`);
        break;
      case 'brak_wplywu':
        dodaj('ostrzezenie', 'brak_wplywu', [arg[0]], `Zarzut ${t(arg[0])} nie wskazuje, jak uchybienie wpłynęło na wynik sprawy.`);
        break;
      case 'sprzecznosc':
        dodaj('usterka', 'sprzecznosc', arg, `Twierdzenia się wykluczają, a oba służą żądaniom, które nie są wobec siebie ewentualne: ${t(arg[0])} oraz ${t(arg[1])}.`);
        break;
      case 'sprzecznosc_z_aktami':
        dodaj('ostrzezenie', 'sprzecznosc_z_aktami', arg, `Twierdzenie ${t(arg[0])} przeczy temu, co wynika z akt: ${t(arg[1])}.`);
        break;
      case 'zbedny':
        dodaj('uwaga', 'zbedny', [arg[0]], `Element niczego nie wspiera: ${t(arg[0])}.`);
        break;
      case 'niezaprzeczone':
        dodaj('uwaga', 'niezaprzeczone', arg, `Twierdzenie przeciwnika bez odpowiedzi: ${t(arg[0])}. Pismo go nie zaprzecza ani nie przyznaje.`);
        break;
      case 'niepewna_regula':
        dodaj('uwaga', 'niepewna_regula', arg, `Żądanie ${t(arg[1])} opiera się na regule, której prawnik jeszcze nie zatwierdził: ${t(arg[0])}.`);
        break;
      case 'zalozenie':
      case 'krytyczne': {
        const klucz = arg.join('|');
        const z = zalozenia.get(klucz) ?? { ocena: arg[0], zadanie: arg[1], rozstrzyga: false };
        if (nazwa === 'krytyczne') z.rozstrzyga = true;
        zalozenia.set(klucz, z);
        break;
      }
      case 'stan':
        stany[arg[0]] = arg[1];
        break;
      case 'wezel_otwarty':
        stanyWezlow[arg[0]] = 'otwarty';
        break;
      case 'wezel_podwazony':
        stanyWezlow[arg[0]] = 'podwazony';
        break;
      case 'wezel_stoi':
        stanyWezlow[arg[0]] ??= 'stoi';
        break;
      case 'wezel_upada':
        stanyWezlow[arg[0]] ??= 'upada';
        break;
      default:
        break;
    }
  }

  usterki.sort((a, b) => WAGI[a.waga] - WAGI[b.waga] || a.kod.localeCompare(b.kod) || a.wezly.join().localeCompare(b.wezly.join()));
  return {
    stany,
    usterki,
    zalozenia: [...zalozenia.values()].map((z) => ({
      ...z,
      opis: `${t(z.ocena)}${z.rozstrzyga ? ' Od tej oceny zależy, czy żądanie wynika.' : ''}`,
    })),
    stanyWezlow,
  };
}
