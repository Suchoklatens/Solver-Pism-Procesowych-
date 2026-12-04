// Zamiana atomów z modelu clingo na usterki czytelne dla człowieka.
// Opisy i poprawki powstają tutaj, z kodu. Model językowy niczego nie streszcza.
// Poprawka mówi, co uzupełnić albo zmienić; nie pisze za autora treści i nie przesądza, że fakt zaszedł.
import { zrodla } from './zrodla.js';
import { przeslankaWzorca, zrodlaPodstawy } from './biblioteka.js';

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

/** Poziom projektu, z którego pochodzi usterka o danym kodzie (docs/projekt.md, „Trzy poziomy”). */
export const POZIOMY = {
  zadanie_bez_podstawy: 1, przeslanka_bez_faktu: 1, fakt_bez_oparcia: 1, atak_bez_podstaw: 1, cel_nierozlozony: 1,
  nie_obala: 1, nie_odpiera: 1, warunek_niespelniony: 1, chybiony: 1, brak_wplywu: 1, sprzecznosc: 1, sprzecznosc_z_aktami: 1, zbedny: 1, niezaprzeczone: 1,
  niepewna_regula: 1, kwota_niezgodna: 1, odsetki_przed_wymagalnoscia: 1, odsetki_od_dnia_wymagalnosci: 1,
  wniosek_bez_zarzutu: 1, uchylenie_bez_przeslanki: 1, osoba_niezgodna: 1, osoba_bez_podstawy: 1,
  przeslanka_pominieta: 2, przeslanka_spoza_wzorca: 2, wzorzec_nieznany: 2, niepewny_wzorzec: 2,
  zarzut_nieznany: 3, brak_dowodu: 3, dowod_przez_domniemanie: 3, dowod_po_stronie_przeciwnika: 3,
  przedawnienie_uplynelo: 3, przedawnienie_zalezy_od_oceny: 3,
};

/** Wszystkie kody usterek, które silnik może zwrócić. Test sprawdza, że każdy ma poprawkę. */
export const KODY_USTEREK = Object.keys(POZIOMY);

// luki, które mają osobny, dokładniejszy atom (opis i poprawka powstają przy nim)
const LUKI_Z_ATOMEM = new Set(['wniosek_bez_zarzutu', 'osoba_niezgodna', 'przeslanka_pominieta', 'brak_dowodu']);

const NAZWY_WNIOSKOW = {
  zmiana: 'zmianę wyroku',
  uchylenie_i_przekazanie: 'uchylenie wyroku i przekazanie sprawy do ponownego rozpoznania',
  uchylenie_i_odrzucenie_lub_umorzenie: 'uchylenie wyroku i odrzucenie pozwu albo umorzenie postępowania',
};
const ZRODLA_WNIOSKOW = {
  zmiana: ['kpc_368_1_5', 'kpc_386_1'],
  uchylenie_i_przekazanie: ['kpc_368_1_5', 'kpc_386_2', 'kpc_386_4'],
  uchylenie_i_odrzucenie_lub_umorzenie: ['kpc_368_1_5', 'kpc_386_3'],
};
const SKROTY_AKTOW = { 'DU/1964/93': 'KC', 'DU/1964/296': 'KPC' };

export const cytat = (z) => `${z.jednostka} ${SKROTY_AKTOW[z.akt] ?? z.akt}: „${z.fragment}”`;

export function zbudujWynik(rozbior, atomy, { biblioteka = null } = {}) {
  const wezly = new Map(rozbior.wezly.map((w) => [w.id, w]));
  const osoby = new Map((rozbior.osoby ?? []).map((o) => [o.id, o.nazwa]));
  const t = (id) => `„${wezly.get(id)?.tresc ?? id}”`;
  const os = (id) => osoby.get(id) ?? id;
  const usterki = [];
  const zalozenia = new Map();
  const stany = {};
  const stanyWezlow = {};
  const dodaj = (waga, kod, ids, opis, poprawka, dodatki = {}) => usterki.push({ waga, kod, wezly: ids, opis, poprawka, poziom: POZIOMY[kod] ?? 1, ...dodatki });
  const wPismie = (id) => (wezly.get(id)?.dokument ?? rozbior.pismo.id) === rozbior.pismo.id;
  const rolaDokumentu = (id) => (rozbior.dokumenty ?? []).find((d) => d.id === wezly.get(id)?.dokument)?.rola;
  const podstawa = (idReguly) => biblioteka?.podstawy.get(wezly.get(idReguly)?.wzorzec);
  const oparteNaNiezweryfikowanej = (p) => (p && p.status !== 'zweryfikowana' ? { oparte_na_niezweryfikowanej: true } : {});

  for (const { nazwa, arg } of atomy.map(rozbierzAtom)) {
    switch (nazwa) {
      case 'luka': {
        const [kod, n] = arg;
        if (LUKI_Z_ATOMEM.has(kod)) break;
        if (kod === 'zadanie_bez_podstawy') {
          dodaj('usterka', kod, [n], `Żądanie ${t(n)} nie ma podstawy. Pismo nie wskazuje reguły, z której wynika, ani zarzutu przeciw zwalczanemu rozstrzygnięciu.`,
            `Wskaż przepis (regułę), z którego wynika żądanie ${t(n)}, albo, jeśli pismo zwalcza cudze rozstrzygnięcie, dodaj zarzut przeciw temu rozstrzygnięciu.`);
        } else if (kod === 'przeslanka_bez_faktu') {
          dodaj('usterka', kod, [n], `Przesłanka bez faktu: ${t(n)}. Pismo nie podaje twierdzenia, które ją spełnia.`,
            `Dopisz twierdzenie o fakcie, który spełnia przesłankę ${t(n)}, i wskaż na nie dowód.`);
        } else if (kod === 'fakt_bez_oparcia') {
          dodaj('usterka', kod, [n], `Twierdzenie bez oparcia: ${t(n)}. Brak dowodu, przyznania, domniemania albo innej podstawy.`,
            `Wskaż dowód (np. dokument, świadka, opinię) albo inne oparcie twierdzenia ${t(n)}.`);
        } else if (kod === 'atak_bez_podstaw') {
          dodaj('ostrzezenie', kod, [n], `Zarzut bez uzasadnienia: ${t(n)}. Pismo nie wskazuje faktu ani reguły, na których się opiera.`,
            `Dopisz fakt albo przepis, na którym opiera się zarzut ${t(n)}.`);
        } else if (kod === 'cel_nierozlozony') {
          const c = wezly.get(n)?.przeciw;
          dodaj('uwaga', kod, [n], `Nie rozłożono uzasadnienia rozstrzygnięcia zwalczanego przez ${t(n)}, więc nie da się sprawdzić, czy zarzuty je obalają.`,
            `Rozłóż uzasadnienie rozstrzygnięcia ${t(c)} na reguły, przesłanki i fakty, na których stoi.`);
        } else {
          dodaj('uwaga', kod, [n], `Luka (${kod}): ${t(n)}.`, `Uzupełnij element ${t(n)}.`);
        }
        break;
      }
      case 'nie_obala': {
        const [z, c, r] = arg;
        dodaj('usterka', 'nie_obala', [z, c, r], `Żądanie ${t(z)} nie wynika z zarzutów. ${t(c)} nadal wynika z podstawy ${t(r)}, której pismo nie podważa.`,
          `Dodaj zarzut przeciw podstawie ${t(r)} (albo przeciw jej przesłance lub faktowi, na którym stoi) albo zmień wniosek tak, by odpowiadał zarzutom, które pismo podnosi.`);
        break;
      }
      case 'nie_odpiera': {
        const [z, c, a] = arg;
        dodaj('usterka', 'nie_odpiera', [z, c, a], `Żądanie ${t(z)} nie wynika: ${t(c)} nadal się trzyma, bo pismo nie odpiera zarzutu ${t(a)}.`,
          `Odpowiedz na zarzut ${t(a)}: zaprzecz faktom, na których stoi, wskaż dowód przeciwny albo podnieś kontrzarzut.`);
        break;
      }
      case 'warunek_niespelniony': {
        const [z, r] = arg;
        dodaj('usterka', 'warunek_niespelniony', [z, r], `Warunek dopuszczalności ${t(r)} żądania ${t(z)} nie jest spełniony, więc żądanie nie wynika, nawet jeśli zarzuty są skuteczne.`,
          `Uzupełnij przesłanki warunku ${t(r)} (twierdzenia o faktach z dowodami) albo sprawdź, czy żądanie jest dopuszczalne.`);
        break;
      }
      case 'chybiony':
        dodaj('ostrzezenie', 'chybiony', [arg[0]], `Zarzut ${t(arg[0])} nie trafia w nic, na czym opiera się zwalczane rozstrzygnięcie.`,
          `Skieruj zarzut ${t(arg[0])} przeciw regule, przesłance albo faktowi, na których stoi zwalczane rozstrzygnięcie, albo usuń go.`);
        break;
      case 'brak_wplywu':
        dodaj('ostrzezenie', 'brak_wplywu', [arg[0]], `Zarzut ${t(arg[0])} nie wskazuje, jak uchybienie wpłynęło na wynik sprawy.`,
          `Wskaż, jak uchybienie opisane w zarzucie ${t(arg[0])} mogło wpłynąć na wynik sprawy.`);
        break;
      case 'wniosek_bez_zarzutu': {
        const [z, x] = arg;
        dodaj('usterka', 'wniosek_bez_zarzutu', [z], `Wniosek ${t(z)} dotyczy ${NAZWY_WNIOSKOW[x] ?? x}, ale żaden zarzut pisma nie jest wskazany jako uzasadniający taki wniosek.`,
          `Wskaż zarzut, który uzasadnia wniosek o ${NAZWY_WNIOSKOW[x] ?? x} (w rozbiorze: pole uzasadnia), albo dodaj taki zarzut; inaczej zmień rodzaj wniosku.`,
          { zrodlo: zrodla(...(ZRODLA_WNIOSKOW[x] ?? ['kpc_368_1_5'])) });
        break;
      }
      case 'uchylenie_bez_przeslanki': {
        const [a, x] = arg;
        const zOdrzuceniem = x === 'uchylenie_i_odrzucenie_lub_umorzenie';
        dodaj('ostrzezenie', 'uchylenie_bez_przeslanki', [a],
          `Zarzut ${t(a)} ma uzasadniać ${NAZWY_WNIOSKOW[x]}, ale nie wskazuje żadnej z sytuacji, w których art. 386 KPC na to pozwala.`,
          zOdrzuceniem
            ? `Wskaż w zarzucie ${t(a)}, dlaczego pozew podlegał odrzuceniu albo zachodziła podstawa do umorzenia postępowania (art. 386 § 3 KPC), albo zmień wniosek.`
            : `Wskaż w zarzucie ${t(a)}, czy chodzi o nieważność postępowania, nierozpoznanie istoty sprawy, czy potrzebę przeprowadzenia postępowania dowodowego w całości (art. 386 § 2 i 4 KPC), albo zmień wniosek na wniosek o zmianę wyroku.`,
          { zrodlo: zrodla(...(zOdrzuceniem ? ['kpc_386_3'] : ['kpc_386_2', 'kpc_386_4'])) });
        break;
      }
      case 'osoba_niezgodna': {
        const [z, n] = arg;
        const od = (wezly.get(z)?.od_kogo ?? []).map(os).join(', ');
        const wsk = (wezly.get(n)?.zobowiazany ?? []).map(os).join(', ');
        dodaj('usterka', 'osoba_niezgodna', [z, n], `Żądanie ${t(z)} jest dochodzone od: ${od}, a ${t(n)} wskazuje jako zobowiązanego: ${wsk}.`,
          `Skieruj żądanie ${t(z)} przeciw osobie, którą wskazuje ${t(n)}, albo dopisz regułę lub twierdzenie, z którego wynika odpowiedzialność osoby: ${od}.`);
        break;
      }
      case 'osoba_bez_podstawy': {
        const [z, o] = arg;
        dodaj('usterka', 'osoba_bez_podstawy', [z], `Żądanie ${t(z)} jest dochodzone także od: ${os(o)}, ale żadna reguła ani twierdzenie pod nim nie wskazuje tej osoby jako zobowiązanej.`,
          `Dopisz regułę albo twierdzenie, z którego wynika zobowiązanie osoby: ${os(o)}, albo nie kieruj przeciw niej żądania ${t(z)}.`);
        break;
      }
      case 'sprzecznosc':
        dodaj('usterka', 'sprzecznosc', arg, `Twierdzenia się wykluczają, a oba służą żądaniom, które nie są wobec siebie ewentualne: ${t(arg[0])} oraz ${t(arg[1])}.`,
          `Zgłoś jedno z żądań opartych na ${t(arg[0])} i ${t(arg[1])} jako ewentualne wobec drugiego albo usuń jedno z tych twierdzeń.`);
        break;
      case 'sprzecznosc_z_aktami':
        dodaj('ostrzezenie', 'sprzecznosc_z_aktami', arg, `Twierdzenie ${t(arg[0])} przeczy temu, co wynika z akt: ${t(arg[1])}.`,
          `Wyjaśnij w piśmie rozbieżność między ${t(arg[0])} a ${t(arg[1])} albo popraw twierdzenie.`);
        break;
      case 'zbedny':
        dodaj('uwaga', 'zbedny', [arg[0]], `Element niczego nie wspiera: ${t(arg[0])}.`,
          `Wskaż, której przesłance, twierdzeniu albo żądaniu służy ${t(arg[0])}, albo usuń ten element.`);
        break;
      case 'niezaprzeczone':
        dodaj('uwaga', 'niezaprzeczone', arg, `Twierdzenie przeciwnika bez odpowiedzi: ${t(arg[0])}. Pismo go nie zaprzecza ani nie przyznaje.`,
          `Ustosunkuj się do twierdzenia ${t(arg[0])}: zaprzecz mu, przyznaj je albo wyjaśnij, dlaczego jest bez znaczenia.`);
        break;
      case 'niepewna_regula':
        dodaj('uwaga', 'niepewna_regula', arg, `Żądanie ${t(arg[1])} opiera się na regule, której prawnik jeszcze nie zatwierdził: ${t(arg[0])}.`,
          `Przekaż regułę ${t(arg[0])} prawnikowi do zatwierdzenia; do tego czasu wynik dla żądania ${t(arg[1])} jest warunkowy.`);
        break;

      // ------------------------------------------------------------ poziom 2
      case 'przeslanka_pominieta': {
        const [r, p] = arg;
        const pod = podstawa(r);
        const wz = pod && przeslankaWzorca(pod, p);
        const zr = pod ? zrodlaPodstawy(pod, wz?.zrodla) : [];
        const wlasna = wPismie(r);
        // reguła z wcześniejszego pisma tej samej strony (pojedynek: rola „wlasne”) to nie reguła przeciwnika
        const rola = wlasna ? null : rolaDokumentu(r);
        const kto = wlasna ? 'Reguła' : rola === 'wlasne' ? 'Reguła z wcześniejszego własnego pisma'
          : rola === 'sad' ? 'Reguła z orzeczenia' : rola === 'przeciwnik' ? 'Reguła przeciwnika' : 'Reguła z innego dokumentu';
        dodaj(wlasna ? 'usterka' : 'uwaga', 'przeslanka_pominieta', [r],
          `${kto} ${t(r)} pomija przesłankę podstawy „${pod?.nazwa ?? ''}”: ${wz?.tresc ?? p}${zr[0] ? ` Przepis: ${cytat(zr[0])}` : ''}`,
          wlasna
            ? `Dodaj do reguły ${t(r)} przesłankę odpowiadającą wymaganiu: ${wz?.tresc ?? p} Następnie dopisz twierdzenie o fakcie, który ją spełnia, z dowodem.`
            : rola === 'wlasne'
              ? `Uzupełnij w tym piśmie twierdzenie i dowód co do przesłanki: ${wz?.tresc ?? p}`
              : rola === 'sad'
                ? `Rozważ zarzut, że orzeczenie pominęło przesłankę: ${wz?.tresc ?? p}`
                : `Rozważ zarzut, że przeciwnik nie wykazał przesłanki: ${wz?.tresc ?? p}`,
          { zrodlo: zr, ...oparteNaNiezweryfikowanej(pod) });
        break;
      }
      case 'przeslanka_spoza_wzorca': {
        const [r, pn] = arg;
        const pod = podstawa(r);
        dodaj('uwaga', 'przeslanka_spoza_wzorca', [r, pn], `Przesłanka ${t(pn)} reguły ${t(r)} nie odpowiada żadnej przesłance podstawy „${pod?.nazwa ?? ''}”.`,
          `Sprawdź, czy przesłanka ${t(pn)} jest potrzebna; jeśli odpowiada przesłance podstawy, wskaż którą (pole odpowiada), a jeśli nie, rozważ jej usunięcie.`,
          oparteNaNiezweryfikowanej(pod));
        break;
      }
      case 'wzorzec_nieznany':
        dodaj('ostrzezenie', 'wzorzec_nieznany', [arg[0]], `Reguła ${t(arg[0])} wskazuje podstawę „${arg[1]}”, której nie ma w bibliotece. Poziom 2 i 3 jej nie sprawdził.`,
          `Popraw w regule ${t(arg[0])} identyfikator podstawy na jeden z biblioteka/indeks.json albo usuń pole wzorzec.`);
        break;
      case 'niepewny_wzorzec': {
        const [w, z] = arg;
        const pod = biblioteka?.podstawy.get(w);
        dodaj('uwaga', 'niepewny_wzorzec', [z], `Kontrola żądania ${t(z)} na poziomie 2 i 3 opiera się na podstawie „${pod?.nazwa ?? w}”, której prawnik jeszcze nie zatwierdził.`,
          `Przekaż podstawę „${pod?.nazwa ?? w}” z biblioteki prawnikowi do zatwierdzenia; do tego czasu wynik jest warunkowy.`,
          { oparte_na_niezweryfikowanej: true });
        break;
      }

      // ------------------------------------------------------------ poziom 3
      case 'zarzut_nieznany':
        dodaj('ostrzezenie', 'zarzut_nieznany', [arg[0]], `Twierdzenie ${t(arg[0])} uprzedza zarzut „${arg[1]}”, którego nie zna żadna podstawa powołana przez reguły pisma.`,
          `Popraw w twierdzeniu ${t(arg[0])} identyfikator zarzutu na jeden z zarzutów podstawy powołanej w regule żądania.`);
        break;
      case 'brak_dowodu':
        dodaj('usterka', 'brak_dowodu', [arg[0]], `Dowód twierdzenia ${t(arg[0])} obciąża autora pisma, a twierdzenie ma tylko oparcie w braku zaprzeczenia; sąd może, ale nie musi uznać fakt za przyznany.`,
          `Wskaż dowód twierdzenia ${t(arg[0])} (art. 6 KC, art. 232 KPC).`,
          { zrodlo: zrodla('kc_6', 'kpc_232', 'kpc_230') });
        break;
      case 'dowod_przez_domniemanie':
        dodaj('ostrzezenie', 'dowod_przez_domniemanie', [arg[0]], `Twierdzenie ${t(arg[0])}, którego dowód obciąża autora, opiera się tylko na domniemaniu. Domniemanie prawne wiąże sąd, faktyczne zależy od jego oceny.`,
          `Wskaż przepis ustanawiający domniemanie, na którym opiera się twierdzenie ${t(arg[0])}, albo dodaj dowód.`,
          { zrodlo: zrodla('kpc_234', 'kpc_231') });
        break;
      case 'dowod_po_stronie_przeciwnika':
        dodaj('uwaga', 'dowod_po_stronie_przeciwnika', [arg[0]], `Twierdzenie ${t(arg[0])} dotyczy faktu, którego dowód obciąża przeciwnika; brak dowodu po stronie autora nie jest usterką.`,
          `Dowód nie jest konieczny; jeśli autor ma dowód na ${t(arg[0])}, może go wskazać, żeby uprzedzić spór.`,
          { zrodlo: zrodla('kc_6') });
        break;

      case 'krytyczny_dowod': {
        const [a, z] = arg;
        const cel = wezly.get(a)?.cel;
        zalozenia.set(`${a}|${z}`, {
          ocena: a, zadanie: z, rozstrzyga: true,
          opis: `Ocena dowodów: twierdzenie ${t(cel)} ma dowód, a ${t(a)} mu zaprzecza. Od tego, czy sąd da wiarę dowodom, zależy, czy żądanie wynika.`,
        });
        break;
      }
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

  return {
    stany,
    usterki,
    zalozenia: [...zalozenia.values()].map((z) => ({
      ...z,
      opis: z.opis ?? `${t(z.ocena)}${z.rozstrzyga ? ' Od tej oceny zależy, czy żądanie wynika.' : ''}`,
    })),
    stanyWezlow,
  };
}

export function posortujUsterki(usterki) {
  return usterki.sort((a, b) => WAGI[a.waga] - WAGI[b.waga] || a.kod.localeCompare(b.kod) || a.wezly.join().localeCompare(b.wezly.join()));
}
