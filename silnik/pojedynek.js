// Pojedynek pism: raport rundy dla mapy sporu (docs/notatki/kontrakty-pojedynek.md, „Silnik pojedynku”).
//
//   rozbiorDlaPisma(mapa, pismoId) -> rozbior      rzut mapy na jedno pismo w schemacie pisma
//   sprawdzMape(mapa, { reguly, biblioteka, uruchom, doPisma }) -> RaportRundy
//
// Mapę buduje sprawa/sprawa.js (zbudujMape). Raport ma dwie perspektywy w tej samej budowie:
// moja i przeciwnik. Opisy i poprawki powstają w kodzie; stany są strukturalne.
import { sprawdz } from './sprawdz.js';
import { fakty } from './fakty.js';
import { waliduj, poprawnaData } from './walidacja.js';
import { rozbierzAtom, posortujUsterki } from './wynik.js';
import { zrodla } from './zrodla.js';

export const DOKUMENT_FAKTOW = 'stan-faktyczny';
export const STRONY = ['moja', 'przeciwnik'];
const STRONY_PISM = ['moja', 'przeciwnik', 'sad'];
const STATUSY_FAKTOW = ['z_dokumentu', 'bezsporny', 'sporny', 'nieustalony'];

/** Kody usterek z kontroli między pismami (każda ma poprawkę). */
export const KODY_POJEDYNKU = [
  'sprzecznosc_z_wlasnym_pismem', 'zmiana_stanowiska', 'sprzeczne_z_faktem', 'dowod_spoza_akt',
  'zaprzeczone_bez_dowodu', 'zarzut_bez_odpowiedzi', 'fakt_niewykorzystany', 'rozbior_niepoprawny',
];

const q = (id) => `"${id}"`;
const druga = (s) => (s === 'moja' ? 'przeciwnik' : 'moja');

const posortowanePisma = (mapa) => [...(mapa.pisma ?? [])].sort((a, b) => a.kolejnosc - b.kolejnosc);

/** Mapa obcięta do pism do `pismoId` włącznie. */
function mapaDo(mapa, pismoId) {
  const pismo = mapa.pisma.find((p) => p.id === pismoId);
  if (!pismo) throw new Error(`Mapa nie ma pisma ${pismoId}.`);
  const pisma = posortowanePisma(mapa).filter((p) => p.kolejnosc <= pismo.kolejnosc);
  const ids = new Set(pisma.map((p) => p.id));
  return { ...mapa, pisma, wezly: (mapa.wezly ?? []).filter((w) => ids.has(w.pismo)) };
}

/**
 * Rzut mapy na jedno pismo: pismo sprawdzane, wcześniejsze pisma jako dokumenty z rolą względem autora
 * (ta sama strona: wlasne, druga: przeciwnik, sąd: sad), fakty jako twierdzenia dokumentu „stan-faktyczny”
 * z rolą zalacznik. Węzły zachowują identyfikatory globalne.
 */
export function rozbiorDlaPisma(mapa, pismoId) {
  const pismo = (mapa.pisma ?? []).find((p) => p.id === pismoId);
  if (!pismo) throw new Error(`Mapa nie ma pisma ${pismoId}.`);
  const wczesniejsze = posortowanePisma(mapa).filter((p) => p.kolejnosc < pismo.kolejnosc);
  const rola = (p) => (p.strona === 'sad' ? 'sad' : pismo.strona === 'sad' || p.strona !== pismo.strona ? 'przeciwnik' : 'wlasne');
  const faktyMapy = mapa.fakty ?? [];
  const dokumenty = wczesniejsze.map((p) => ({ id: p.id, rola: rola(p), tytul: `${p.typ || 'pismo'} (${p.id})` }));
  if (faktyMapy.length) dokumenty.push({ id: DOKUMENT_FAKTOW, rola: 'zalacznik', tytul: 'Stan faktyczny sprawy' });
  const wRzucie = new Set([pismoId, ...wczesniejsze.map((p) => p.id)]);
  const wezly = (mapa.wezly ?? []).filter((w) => wRzucie.has(w.pismo)).map((w) => {
    const { pismo: zPisma, strona, dokument, ...reszta } = w;
    return zPisma === pismoId ? reszta : { ...reszta, dokument: zPisma };
  });
  for (const f of faktyMapy) wezly.push({ id: f.id, rodzaj: 'twierdzenie', dokument: DOKUMENT_FAKTOW, tresc: f.tresc });
  const opisPisma = { id: pismoId, tytul: `${pismo.typ || 'pismo'} (${pismoId}, strona: ${pismo.strona})` };
  if (pismo.typ) opisPisma.typ = pismo.typ;
  if (poprawnaData(pismo.data)) opisPisma.data_wniesienia = pismo.data;
  const rozbior = { wersja: '0.1', pismo: opisPisma, dokumenty, wezly };
  if ((mapa.osoby ?? []).length) rozbior.osoby = mapa.osoby;
  return rozbior;
}

function faktyPojedynku(mapa) {
  const out = ['tryb_pojedynek.'];
  const k = new Map(mapa.pisma.map((p) => [p.id, p.kolejnosc]));
  for (const p of mapa.pisma) if (STRONY_PISM.includes(p.strona)) out.push(`pismo_s(${q(p.id)},${p.strona},${p.kolejnosc}).`);
  for (const w of mapa.wezly) {
    if (STRONY_PISM.includes(w.strona)) out.push(`strona_n(${q(w.id)},${w.strona}).`);
    out.push(`kolejnosc_n(${q(w.id)},${k.get(w.pismo)}).`);
  }
  for (const f of mapa.fakty ?? []) {
    out.push(`strona_n(${q(f.id)},fakt).`, `kolejnosc_n(${q(f.id)},0).`);
    if (STATUSY_FAKTOW.includes(f.status)) out.push(`fakt_status(${q(f.id)},${f.status}).`);
  }
  for (const d of mapa.dokumenty ?? []) out.push(`dokument_akt(${q(d.id)}).`);
  return out.join('\n') + '\n';
}

function grupuj(atomy) {
  const g = new Map();
  for (const { nazwa, arg } of atomy.map(rozbierzAtom)) {
    if (!g.has(nazwa)) g.set(nazwa, []);
    g.get(nazwa).push(arg);
  }
  return (nazwa) => g.get(nazwa) ?? [];
}

const ZASTRZEZENIA = [
  'Stan „przemilczane” jest prawdziwy tylko wtedy, gdy rozbiór pisma drugiej strony jest kompletny; twierdzenie pominięte w rozbiorze wygląda jak przemilczane.',
  'Skutki przemilczenia twierdzeń (art. 230 KPC: sąd „może” uznać fakty za przyznane) i ocena dowodów należą do sądu; raport oznacza je jako ocenę.',
  'Stan faktyczny jest wersją użytkownika, nie ustaleniem; raport nie rozstrzyga, która strona ma rację co do faktów.',
  'Stany są strukturalne: mówią, co pisma robią z twierdzeniami i zarzutami, a nie jak sprawa się skończy.',
];

/** Stan sporu po piśmie `pismoId` (bez różnicy względem poprzedniej rundy). */
async function policzRunde(mapa, pismoId, { reguly, biblioteka, uruchom, pamiec }) {
  const m = mapaDo(mapa, pismoId);
  const pismo = m.pisma.find((p) => p.id === pismoId);
  const wezly = new Map(m.wezly.map((w) => [w.id, w]));
  for (const f of m.fakty ?? []) wezly.set(f.id, { ...f, rodzaj: 'twierdzenie', pismo: DOKUMENT_FAKTOW, strona: 'fakt' });
  const t = (id) => `„${wezly.get(id)?.tresc ?? id}”`;
  const gdzie = (id) => wezly.get(id)?.pismo;
  const ostatnie = Object.fromEntries(STRONY.map((s) => [s, [...m.pisma].reverse().find((p) => p.strona === s)?.id ?? null]));

  const rzut = rozbiorDlaPisma(m, pismoId);
  const bledy = waliduj(rzut);
  if (bledy.length) {
    const usterki = bledy.map((b) => ({
      waga: 'usterka', kod: 'rozbior_niepoprawny', wezly: b.wezel ? [b.wezel] : [], poziom: 1, strona: pismo.strona, pismo: pismoId,
      opis: `Mapa sporu po piśmie ${pismoId} jest niepoprawna: ${b.opis}`,
      poprawka: 'Popraw rozbiór wskazanego pisma albo jego odwołania do wcześniejszych pism i zatwierdź go ponownie.',
    }));
    return { m, pismo, bledy, usterki, czesci: { moja: pusteCzesci(), przeciwnik: pusteCzesci() }, zalozenia: [], stany: new Map(), wezly, t };
  }

  // ------------------------------------------------------------ cała wymiana
  const program = `${fakty(rzut)}\n${faktyPojedynku(m)}\n${reguly['poziom1.lp']}\n${reguly['pojedynek.lp']}`;
  const atomy = grupuj(await uruchom(program));
  const stanTw = new Map(atomy('stan_twierdzenia').map(([x, s]) => [x, s]));
  const przez = new Map();
  for (const [x, y] of atomy('przez')) przez.set(x, [...(przez.get(x) ?? []), y].sort());
  const zarzutWobec = new Map(atomy('zarzut_wobec').map(([a, s]) => [a, s]));
  const stanZa = new Map(atomy('stan_zarzutu').map(([a, s]) => [a, s]));
  const odpowiedzi = new Map();
  for (const [a, y] of atomy('odpowiedz_na')) odpowiedzi.set(a, [...new Set([...(odpowiedzi.get(a) ?? []), y])].sort());
  const stanZd = new Map(atomy('stan_zadania').map(([z, s]) => [z, s]));
  const przyczyny = new Map();
  for (const [z, r, x] of atomy('przyczyna')) przyczyny.set(z, [...(przyczyny.get(z) ?? []), { rodzaj: r, id: x }]);
  const oparte = new Set(atomy('oparte_dowodem').map(([x]) => x));
  const bezDowodu = new Set(atomy('zaprzeczone_bez_dowodu').map(([x]) => x));
  const poZaprzeczeniu = new Set(atomy('po_zaprzeczeniu').map(([x]) => x));
  const faktyUzyte = new Set(atomy('fakt_uzyty').map(([x]) => x));
  const kolej = (id) => m.pisma.find((p) => p.id === gdzie(id))?.kolejnosc ?? 0;
  const wgKolejnosci = (a, b) => kolej(a) - kolej(b) || a.localeCompare(b);

  // ------------------------------------------------------------ kontrole między pismami
  const usterkiMiedzy = [];
  const dodaj = (waga, kod, ids, strona, pismoUsterki, opis, poprawka, dodatki = {}) => usterkiMiedzy.push({
    waga, kod, wezly: ids, opis, poprawka, poziom: 1, strona, pismo: pismoUsterki, ...dodatki,
  });
  for (const [x, x0] of atomy('sprzecznosc_wlasna')) {
    dodaj('usterka', 'sprzecznosc_z_wlasnym_pismem', [x, x0], wezly.get(x).strona, gdzie(x),
      `Twierdzenie ${t(x)} przeczy własnemu wcześniejszemu twierdzeniu ${t(x0)} (pismo ${gdzie(x0)}).`,
      `Usuń sprzeczność z twierdzeniem ${t(x0)} albo zapowiedz w piśmie zmianę stanowiska i wyjaśnij jej przyczynę.`);
  }
  for (const [x, x0] of atomy('zmiana_bez_wyjasnienia')) {
    dodaj('ostrzezenie', 'zmiana_stanowiska', [x, x0], wezly.get(x).strona, gdzie(x),
      `Twierdzenie ${t(x)} zmienia wcześniejsze stanowisko ${t(x0)} (pismo ${gdzie(x0)}), a pismo nie wskazuje dowodu ani okoliczności, która zmianę wyjaśnia.`,
      `Wskaż, dlaczego stanowisko wobec ${t(x0)} się zmieniło (np. nowy dokument albo okoliczność), i powołaj na to dowód.`);
  }
  for (const [x, x0] of atomy('zmiana_z_dowodem')) {
    dodaj('uwaga', 'zmiana_stanowiska', [x, x0], wezly.get(x).strona, gdzie(x),
      `Twierdzenie ${t(x)} zmienia wcześniejsze stanowisko ${t(x0)} (pismo ${gdzie(x0)}). Pismo wskazuje dowód nowej wersji, ale solver nie widzi, czy wyjaśnia, skąd zmiana.`,
      `Sprawdź, czy pismo wyjaśnia, dlaczego stanowisko wobec ${t(x0)} się zmieniło; jeśli nie, dopisz to wyjaśnienie, bo druga strona może wykorzystać rozbieżność.`);
  }
  for (const [x, f, status] of atomy('sprzeczne_z_faktem')) {
    const bezsporny = status === 'bezsporny';
    dodaj(bezsporny ? 'usterka' : 'ostrzezenie', 'sprzeczne_z_faktem', [x, f], wezly.get(x).strona, gdzie(x),
      `Twierdzenie ${t(x)} jest sprzeczne z faktem ze stanu faktycznego ${t(f)} (${bezsporny ? 'fakt bezsporny' : 'fakt wynikający z dokumentu'}).`,
      `Porównaj twierdzenie ${t(x)} z faktem ${t(f)} i dokumentami, z których on wynika; popraw twierdzenie albo wyjaśnij rozbieżność.`);
  }
  for (const [o, d] of atomy('dowod_spoza_akt')) {
    dodaj('ostrzezenie', 'dowod_spoza_akt', [o], wezly.get(o).strona, gdzie(o),
      `Dowód ${t(o)} wskazuje dokument ${d}, którego nie ma w aktach sprawy.`,
      `Dołącz dokument ${d} do akt (dodaj go do dokumentów sprawy) albo popraw wskazanie dowodu ${t(o)}.`);
  }
  for (const [x, s] of atomy('zaprzeczone_bez_dowodu')) {
    if (!poZaprzeczeniu.has(x) || !ostatnie[s]) continue;
    dodaj('usterka', 'zaprzeczone_bez_dowodu', [x, ...(przez.get(x) ?? [])], s, ostatnie[s],
      `Twierdzeniu ${t(x)} druga strona zaprzeczyła (${(przez.get(x) ?? []).map(t).join(', ')}), a strona nie wskazała na nie dowodu.`,
      `Wskaż dowód twierdzenia ${t(x)}; dowód obciąża stronę, która z faktu wywodzi skutki prawne.`,
      { poziom: 3, zrodlo: zrodla('kc_6', 'kpc_232') });
  }
  for (const [a, s] of atomy('zarzut_bez_odpowiedzi')) {
    if (!ostatnie[s]) continue;
    dodaj('ostrzezenie', 'zarzut_bez_odpowiedzi', [a], s, ostatnie[s],
      `Zarzut ${t(a)} (pismo ${gdzie(a)}) trafia w żądanie strony, a jej kolejne pismo na niego nie odpowiada.`,
      `Odpowiedz na zarzut ${t(a)}: zaprzecz faktom, na których stoi, wskaż dowód przeciwny albo podnieś kontrzarzut.`);
  }
  const wolneFakty = (m.fakty ?? []).filter((f) => ['bezsporny', 'z_dokumentu'].includes(f.status) && !faktyUzyte.has(f.id));
  const kandydaci = new Map(STRONY.map((s) => [s, []]));
  for (const [p, s] of atomy('przeslanka_bez_faktu_s')) {
    if (!wolneFakty.length) continue;
    kandydaci.get(s).push(p);
    dodaj('uwaga', 'fakt_niewykorzystany', [p, ...wolneFakty.map((f) => f.id)], s, gdzie(p),
      `Przesłanka ${t(p)} nie ma faktu, a stan faktyczny zawiera fakty, których żadne pismo nie powołało: ${wolneFakty.map((f) => t(f.id)).join(', ')}. Czy któryś z nich ją spełnia, wymaga oceny.`,
      `Sprawdź, czy któryś z tych faktów spełnia przesłankę ${t(p)}; jeśli tak, powołaj go w piśmie i wskaż dokument, z którego wynika.`);
  }

  // ------------------------------------------------------------ wady: kontrole pojedynczego pisma
  // każde pismo stron sprawdzane w swoim kontekście (tylko wcześniejsze pisma); wady to usterki ostatniego pisma strony
  const usterkiPism = [];
  for (const p of m.pisma) {
    const s = p.strona;
    const id = p.id;
    if (!STRONY.includes(s)) continue;
    if (!pamiec.has(id)) {
      pamiec.set(id, sprawdz(rozbiorDlaPisma(m, id), { reguly, biblioteka, uruchom }));
    }
    const wynik = await pamiec.get(id);
    // sprzeczności z wcześniejszymi pismami i faktami sprawdzają kontrole między pismami (rozróżniają status faktu)
    for (const u of wynik.usterki ?? []) if (u.kod !== 'sprzecznosc_z_aktami') usterkiPism.push({ ...u, strona: s, pismo: id });
    for (const b of wynik.bledy ?? []) {
      usterkiPism.push({ waga: 'usterka', kod: 'rozbior_niepoprawny', wezly: b.wezel ? [b.wezel] : [], poziom: 1, strona: s, pismo: id,
        opis: `Rozbiór pisma ${id} jest niepoprawny: ${b.opis}`, poprawka: 'Popraw rozbiór tego pisma i zatwierdź go ponownie.' });
    }
  }
  const usterki = posortujUsterki([...usterkiPism, ...usterkiMiedzy]);

  // ------------------------------------------------------------ części raportu dla każdej strony
  const czesci = {};
  for (const s of STRONY) {
    const odp = [...stanTw].filter(([x]) => wezly.get(x)?.strona === s).map(([x]) => x).sort(wgKolejnosci).map((x) => {
      const stan = stanTw.get(x);
      const pozycja = { wezel: x, tresc: wezly.get(x).tresc, pismo: gdzie(x), stan, przez: przez.get(x) ?? [] };
      if (stan.startsWith('zaprzeczone')) {
        pozycja.poprawka = oparte.has(x)
          ? `Twierdzenie ${t(x)} jest sporne, a ocena dowodów należy do sądu; rozważ odniesienie się do zaprzeczenia i wskazanie dodatkowego dowodu.`
          : `Wskaż dowód twierdzenia ${t(x)}, któremu druga strona zaprzeczyła.`;
      }
      return pozycja;
    });

    const zarzuty = [...zarzutWobec].filter(([, sw]) => sw === s).map(([a]) => a).filter((a) => stanZa.has(a)).sort(wgKolejnosci).map((a) => {
      const stan = stanZa.get(a);
      const ods = odpowiedzi.get(a) ?? [];
      const uzasadnienie = {
        odparty: ods.length ? `Strona odpowiedziała (${ods.map(t).join(', ')}) i zarzut się nie trzyma.` : 'Zarzut się nie trzyma, bo jego podstawa została podważona.',
        bez_podstawy: 'Zarzut nie wskazuje faktu ani reguły, na których się opiera, albo wskazane fakty nie mają oparcia w dowodach.',
        chybiony: 'Zarzut nie trafia w żądanie strony ani w nic, na czym ono stoi, i nie służy żądaniu strony, która go podnosi.',
        bez_odpowiedzi: ods.length
          ? `Strona odpowiedziała (${ods.map(t).join(', ')}), ale zarzut nadal się trzyma: odpowiedź została podważona albo dotyczy faktu, który ma dowód, a ocena dowodów należy do sądu.`
          : 'Zarzut trafia w żądanie strony i nie ma na niego odpowiedzi.',
      }[stan];
      const pozycja = { wezel: a, tresc: wezly.get(a).tresc, pismo: gdzie(a), cel: wezly.get(a).cel, stan, uzasadnienie };
      if (stan === 'bez_odpowiedzi') pozycja.poprawka = `Odpowiedz na zarzut ${t(a)}: zaprzecz faktom, na których stoi, wskaż dowód przeciwny albo podnieś kontrzarzut.`;
      if (stan === 'bez_podstawy') pozycja.poprawka = `Możesz wskazać w piśmie, że zarzut ${t(a)} nie ma oparcia w faktach ani dowodach.`;
      if (stan === 'chybiony') pozycja.poprawka = `Możesz wskazać w piśmie, że zarzut ${t(a)} nie dotyczy niczego, na czym stoi żądanie.`;
      return pozycja;
    });

    const stanSporu = [...stanZd].filter(([z]) => wezly.get(z)?.strona === s).map(([z]) => z).sort(wgKolejnosci).map((z) => ({
      zadanie: z, tresc: wezly.get(z).tresc, stan: stanZd.get(z), poprzedni: null, zmiana: null,
      dlaczego: dlaczego(stanZd.get(z), przyczyny.get(z) ?? [], t, wezly),
    }));

    const doOdpowiedzi = [];
    for (const z of zarzuty) {
      if (z.stan === 'bez_odpowiedzi') doOdpowiedzi.push({ waga: 'usterka', wezly: [z.wezel], opis: `Zarzut ${t(z.wezel)} (pismo ${z.pismo}) trzyma się i nie ma skutecznej odpowiedzi.`, poprawka: z.poprawka });
      else if ((z.stan === 'bez_podstawy' || z.stan === 'chybiony') && !(odpowiedzi.get(z.wezel) ?? []).length) {
        doOdpowiedzi.push({ waga: 'uwaga', wezly: [z.wezel], opis: `Zarzut ${t(z.wezel)} (pismo ${z.pismo}) jest ${z.stan === 'chybiony' ? 'chybiony' : 'bez podstawy'} i nie ma odpowiedzi.`, poprawka: z.poprawka });
      }
    }
    for (const p of odp) {
      if (bezDowodu.has(p.wezel)) {
        doOdpowiedzi.push({ waga: 'usterka', wezly: [p.wezel, ...p.przez], opis: `Twierdzenie ${t(p.wezel)} jest zaprzeczone i nie ma dowodu strony.`, poprawka: p.poprawka });
      }
    }
    for (const [x, sx] of atomy('bez_stanowiska')) {
      if (sx !== s) continue;
      doOdpowiedzi.push({
        waga: 'ostrzezenie', wezly: [x],
        opis: `Twierdzenie drugiej strony ${t(x)} (pismo ${gdzie(x)}) pozostaje bez stanowiska.`,
        poprawka: `Ustosunkuj się do twierdzenia ${t(x)}: zaprzecz mu, przyznaj je albo wyjaśnij, dlaczego jest bez znaczenia; skutki milczenia ocenia sąd (art. 230 KPC).`,
      });
    }
    for (const z of stanSporu) {
      if (z.stan === 'wynika') continue;
      doOdpowiedzi.push({
        waga: z.stan === 'nie_wynika' ? 'usterka' : 'uwaga', wezly: [z.zadanie],
        opis: `Żądanie ${t(z.zadanie)} ${z.stan === 'nie_wynika' ? 'nie wynika' : 'zależy od oceny'} po tym piśmie. ${z.dlaczego}`,
        poprawka: poprawkaZadania(z.stan, przyczyny.get(z.zadanie) ?? [], t),
      });
    }
    for (const p of kandydaci.get(s)) {
      doOdpowiedzi.push({
        waga: 'uwaga', wezly: [p, ...wolneFakty.map((f) => f.id)],
        opis: `Przesłanka ${t(p)} nie ma faktu; stan faktyczny ma fakty, których żadne pismo nie powołało.`,
        poprawka: `Sprawdź, czy któryś z faktów ${wolneFakty.map((f) => t(f.id)).join(', ')} spełnia przesłankę ${t(p)}; jeśli tak, powołaj go z dowodem.`,
      });
    }
    const WAGI = { usterka: 0, ostrzezenie: 1, uwaga: 2 };
    doOdpowiedzi.sort((a, b) => WAGI[a.waga] - WAGI[b.waga]);

    czesci[s] = {
      odpowiedzi: odp,
      zarzuty,
      wady: usterki.filter((u) => u.strona === s && u.pismo === ostatnie[s]),
      stanSporu,
      doOdpowiedzi,
    };
  }

  // ------------------------------------------------------------ założenia
  const zalozenia = [];
  const krytyczne = new Set();
  for (const [z, lst] of przyczyny) {
    for (const p of lst) {
      if (p.rodzaj === 'ocena') { krytyczne.add(p.id); zalozenia.push({ ocena: p.id, zadanie: z, rozstrzyga: true, opis: `Ocena ${t(p.id)}: od niej zależy, czy żądanie ${t(z)} wynika.` }); }
      if (p.rodzaj === 'dowod') {
        zalozenia.push({ ocena: p.id, zadanie: z, rozstrzyga: true,
          opis: `Ocena dowodów: twierdzenie ${t(wezly.get(p.id)?.cel)} ma dowód, a ${t(p.id)} mu zaprzecza. Od tego zależy, czy żądanie ${t(z)} wynika.` });
      }
    }
  }
  for (const w of m.wezly) {
    if (w.rodzaj === 'ocena' && !krytyczne.has(w.id)) zalozenia.push({ ocena: w.id, zadanie: null, rozstrzyga: false, opis: t(w.id) });
  }

  const stany = new Map([
    ...[...stanTw].map(([x, s]) => [x, s]),
    ...[...stanZa].map(([x, s]) => [x, s]),
    ...[...stanZd].map(([x, s]) => [x, s]),
  ]);
  return { m, pismo, bledy: [], usterki, czesci, zalozenia, stany, wezly, t };
}

function pusteCzesci() {
  return { odpowiedzi: [], zarzuty: [], wady: [], stanSporu: [], doOdpowiedzi: [] };
}

function dlaczego(stan, przyczyny, t, wezly) {
  const zRodzaju = (r) => przyczyny.filter((p) => p.rodzaj === r).map((p) => p.id);
  if (stan === 'wynika') return 'Żądanie wynika z tego, co strona powołała; żaden atak drugiej strony nie trzyma się przeciw temu, na czym stoi.';
  const czesci = [];
  if (zRodzaju('atak').length) czesci.push(`trzyma się atak drugiej strony: ${[...new Set(zRodzaju('atak'))].map(t).join(', ')}`);
  if (zRodzaju('przeslanka').length) czesci.push(`przesłanka bez faktu: ${[...new Set(zRodzaju('przeslanka'))].map(t).join(', ')}`);
  if (zRodzaju('teza').length) czesci.push(`zwalczana teza nadal się trzyma: ${zRodzaju('teza').map(t).join(', ')}`);
  if (zRodzaju('warunek').length) czesci.push(`warunek dopuszczalności niespełniony: ${zRodzaju('warunek').map(t).join(', ')}`);
  if (zRodzaju('ocena').length) czesci.push(`zależy od oceny: ${zRodzaju('ocena').map(t).join(', ')}`);
  if (zRodzaju('dowod').length) czesci.push(`zależy od oceny dowodów co do: ${zRodzaju('dowod').map((a) => t(wezly.get(a)?.cel)).join(', ')}`);
  if (!czesci.length) return stan === 'nie_wynika' ? 'Żądanie nie wynika z tego, co strona powołała.' : 'Wynik zależy od oceny.';
  return `${czesci.join('; ')}.`.replace(/^./, (c) => c.toUpperCase());
}

function poprawkaZadania(stan, przyczyny, t) {
  const zRodzaju = (r) => [...new Set(przyczyny.filter((p) => p.rodzaj === r).map((p) => p.id))];
  const zdania = [];
  if (zRodzaju('atak').length) zdania.push(`Odpowiedz na ataki: ${zRodzaju('atak').map(t).join(', ')}.`);
  if (zRodzaju('przeslanka').length) zdania.push(`Dopisz twierdzenia o faktach, które spełniają przesłanki ${zRodzaju('przeslanka').map(t).join(', ')}, i wskaż dowody.`);
  if (zRodzaju('teza').length) zdania.push(`Dodaj zarzuty przeciw podstawom tezy ${zRodzaju('teza').map(t).join(', ')}.`);
  if (zRodzaju('warunek').length) zdania.push(`Uzupełnij przesłanki warunku dopuszczalności ${zRodzaju('warunek').map(t).join(', ')}.`);
  if (!zdania.length) {
    return stan === 'zalezy_od_oceny'
      ? 'Wynik zależy od oceny sądu; rozważ dodatkowe dowody albo argumenty co do wskazanej oceny.'
      : 'Uzupełnij reguły, twierdzenia albo zarzuty, z których żądanie ma wynikać.';
  }
  return zdania.join(' ');
}

function roznica(poprzednia, biezaca) {
  const pojawilo = [];
  const zniknelo = [];
  const zmienilo = [];
  const prev = poprzednia?.stany ?? new Map();
  for (const [x, jest] of biezaca.stany) {
    if (!prev.has(x)) pojawilo.push({ rodzaj: 'stan', wezel: x, jest });
    else if (prev.get(x) !== jest) zmienilo.push({ wezel: x, bylo: prev.get(x), jest });
  }
  for (const [x, bylo] of prev) if (!biezaca.stany.has(x)) zniknelo.push({ rodzaj: 'stan', wezel: x, bylo });
  for (const w of biezaca.m.wezly) if (w.pismo === biezaca.pismo.id) pojawilo.push({ rodzaj: 'wezel', wezel: w.id, tresc: w.tresc });
  const klucz = (u) => `${u.strona}|${u.kod}|${u.wezly.join(',')}|${u.opis}`;
  const przed = new Map((poprzednia?.usterki ?? []).map((u) => [klucz(u), u]));
  const po = new Map(biezaca.usterki.map((u) => [klucz(u), u]));
  for (const [k, u] of po) if (!przed.has(k)) pojawilo.push({ rodzaj: 'usterka', kod: u.kod, wezly: u.wezly, strona: u.strona, opis: u.opis });
  for (const [k, u] of przed) if (!po.has(k)) zniknelo.push({ rodzaj: 'usterka', kod: u.kod, wezly: u.wezly, strona: u.strona, opis: u.opis });
  return { pojawilo, zniknelo, zmienilo };
}

/**
 * Raport rundy: stan sporu po piśmie `doPisma` (domyślnie ostatnim w mapie), dwie perspektywy,
 * różnica względem stanu po poprzednim piśmie. `reguly` to obiekt plików (wczytajZasoby), z pojedynek.lp.
 */
export async function sprawdzMape(mapa, { reguly, biblioteka = null, uruchom, doPisma } = {}) {
  if (typeof reguly !== 'object' || !reguly['poziom1.lp'] || !reguly['pojedynek.lp']) {
    throw new Error('sprawdzMape potrzebuje reguł poziom1.lp i pojedynek.lp (wczytajZasoby).');
  }
  const pisma = posortowanePisma(mapa);
  if (!pisma.length) {
    return {
      pismo: null, autor: null, kolejnosc: 0,
      perspektywy: { moja: pusteCzesci(), przeciwnik: pusteCzesci() },
      roznica: { pojawilo: [], zniknelo: [], zmienilo: [] },
      zalozenia: [], zastrzezenia: [...ZASTRZEZENIA], usterki: [],
    };
  }
  const docelowe = doPisma ? pisma.find((p) => p.id === doPisma) : pisma[pisma.length - 1];
  if (!docelowe) throw new Error(`Mapa nie ma pisma ${doPisma}.`);
  const pamiec = new Map();
  const opcje = { reguly, biblioteka, uruchom, pamiec };
  const biezaca = await policzRunde(mapa, docelowe.id, opcje);
  const poprzednie = pisma.filter((p) => p.kolejnosc < docelowe.kolejnosc).pop();
  const poprzednia = poprzednie ? await policzRunde(mapa, poprzednie.id, opcje) : null;

  for (const s of STRONY) {
    for (const z of biezaca.czesci[s].stanSporu) {
      const bylo = poprzednia?.stany.get(z.zadanie) ?? null;
      z.poprzedni = bylo;
      z.zmiana = bylo === null ? 'nowe' : bylo === z.stan ? 'bez_zmian' : 'zmiana';
      if (z.zmiana === 'zmiana') z.dlaczego = `Po piśmie ${docelowe.id}: było ${bylo}, jest ${z.stan}. ${z.dlaczego}`;
    }
  }

  const zastrzezenia = [...ZASTRZEZENIA];
  if ((mapa.pominiete ?? []).length) {
    zastrzezenia.push(`Raport nie uwzględnia ${mapa.pominiete.length} węzłów pominiętych w mapie (niezatwierdzone albo bez wymaganego odwołania).`);
  }
  if (biezaca.bledy.length) zastrzezenia.push('Mapa sporu ma błędy rozbioru; stany nie zostały policzone.');

  return {
    pismo: docelowe.id,
    autor: docelowe.strona,
    kolejnosc: docelowe.kolejnosc,
    perspektywy: { moja: biezaca.czesci.moja, przeciwnik: biezaca.czesci.przeciwnik },
    roznica: roznica(poprzednia, biezaca),
    zalozenia: biezaca.zalozenia,
    zastrzezenia,
    usterki: biezaca.usterki,
  };
}

