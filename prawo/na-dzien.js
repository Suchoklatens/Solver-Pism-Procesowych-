// Brzmienie artykułu na dzień zdarzenia, z tekstów jednolitych i wykazu zmian w API ELI Sejmu.
//
// Metoda przeniesiona z Pythona: apiotrowski-afk/legal-cite-pl, legal_cite/na_dzien.py (commit b6113a5),
// licencja Apache-2.0, autor: Adam Piotrowski. Pełna treść licencji: third_party/legal-cite-pl/LICENSE,
// kopia oryginału: third_party/legal-cite-pl/legal_cite/na_dzien.py.
//
// Zasada z oryginału: brzmienie jest POTWIERDZONE tylko wtedy, gdy wynika z dat i z porównania tekstów.
// Pod uwagę idą dwa teksty: ostatni ze stanem prawnym nie późniejszym niż dzień („przed”) i pierwszy po nim („po”).
//   reguła 1: od tekstu „przed” do dnia nie weszła w życie żadna zmiana aktu → brzmienie z „przed”;
//   reguła 2: artykuł brzmi tak samo w „przed” i w „po” → to brzmienie;
//   reguła 3: wszystkie zmiany z okresu między „przed” i „po” weszły w życie najpóźniej w tym dniu → brzmienie z „po”.
// W pozostałych przypadkach wynik jest „niepotwierdzone”: oba brzmienia i lista nowelizacji z datami, bez zgadywania.
//
// Zmiany wobec oryginału:
// - O tym, które nowelizacje tekst jednolity obejmuje, decyduje odwołanie „Nowelizacje po tekście jednolitym”
//   z metadanych tego tekstu oraz kolejność adresów w dzienniku, a nie okno dat ogłoszenia. Reguły 1 i 3 są więc
//   jednym warunkiem: tekst obejmuje tylko zmiany, które w tym dniu już obowiązywały, i żadna zmiana, której nie obejmuje,
//   jeszcze nie weszła w życie. Reguła 1 stosuje go do tekstu „przed”, reguła 3 do tekstu „po”.
// - Tekst drukujący zmianę z wyprzedzeniem (uwzględnia nowelizację, która w tym dniu jeszcze nie obowiązywała)
//   jest wykrywany z dat w wykazie zmian i z przypisów artykułu, a nie z odnośników w odczycie PDF.
// - Daty wejścia w życie: z wykazu „Akty zmieniające” aktu (data zmian w tej ustawie według ELI), a dla nowelizacji
//   po tekście „przed” także z prawo/stan-tekstu.js (przepis końcowy nowelizacji, port stillaw). Gdy daty się różnią,
//   bierzemy tę, która mniej sprzyja potwierdzeniu.
// - Nie ma stanu „ustalone z treści nowelizacji”. Wzmianka o artykule w nowelizacji (`wymienia`, `uchyla`, `calosciowa`)
//   jest tylko wskazówką w liście nowelizacji i nigdy nie zmienia statusu.
// - Fragment nowelizacji dotyczący naszej ustawy zaczyna się od „Art. N. W ustawie z dnia …”, a dopiero gdy takiego
//   nie ma, od pierwszej wzmianki „w ustawie z dnia …” (oryginał bierze pierwszą wzmiankę, która bywa w zmianach innej ustawy).
// - Nie ma aktów UE, pamięci podręcznej na dysku ani kontroli wierności odczytu PDF z oryginału.

import { Problem, parseArtykul, etykietaArtykulu, porownajEli, dzu, dataPolska } from './adresy.js';
import { listaTekstowJednolitych } from './eli.js';

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const ELI_ID = /^(DU|MP)\/\d{4}\/\d+$/;
const AKTY_ZMIENIAJACE = 'Akty zmieniające';
const DATA_W_TRESCI = /\d{1,2}\s+[a-ząćęłńóśźż]+\s+\d{4}\s*r\./g;
const ZAPOWIEDZ = /w\s*chodzi\s+w\s+życie|wejdzie\s+w\s+życie|wchodzą\s+w\s+życie/i;
const PAMIEC_MS = 60 * 60 * 1000;

const najmniejsza = (daty) => daty.filter(Boolean).sort()[0] ?? null;
const najwieksza = (daty) => daty.filter(Boolean).sort().at(-1) ?? null;

/** Treść artykułu do porównania: bez nagłówka „Art. N.”, odstępów, różnic w cudzysłowach i myślnikach. */
export function normalizujTekst(linie) {
  return (linie ?? []).join(' ')
    .replace(/^\s*Art\.\s*\S+?\.\s*/, '')
    .replace(/[„”“"«»]/g, '"').replace(/[–—‑-]/g, '-')
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function takiSamTekst(a, b) {
  return normalizujTekst(a) === normalizujTekst(b);
}

/** Przypisy artykułu zapowiadające wejście w życie po danym dniu: tekst drukuje zmianę z wyprzedzeniem. */
export function zapowiedziPoDniu(przypisy, dzien) {
  const out = [];
  for (const [znak, tresc] of przypisy ?? []) {
    if (!ZAPOWIEDZ.test(tresc)) continue;
    const daty = [...tresc.matchAll(DATA_W_TRESCI)].map((m) => dataPolska(m[0])).filter(Boolean);
    const pozniejsze = daty.filter((d) => d > dzien);
    if (pozniejsze.length) out.push({ znak, data: pozniejsze[0], tresc });
  }
  return out;
}

// --- Wskazówki z treści nowelizacji (port _segment, _numer, _wymienia, _uchyla, _calosciowa) ---

/** Część nowelizacji zmieniająca naszą ustawę: od „W ustawie z dnia …” do następnego artykułu nowelizacji. */
export function fragmentNowelizacji(tekst, dataUstawy) {
  const t = tekst.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ');
  const data = dataUstawy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*');
  // Najpierw początek artykułu zmieniającego („Art. 2. W ustawie z dnia …”); wzmianka o naszej ustawie
  // wcześniej, w zmianach innej ustawy, nie jest jej fragmentem (zmiana wobec oryginału).
  const m = new RegExp(`Art\\.\\s*\\d+[a-z]*\\.\\s*W ustawie z dnia ${data}`).exec(t)
    ?? new RegExp(`[Ww] ustawie z dnia ${data}`).exec(t);
  if (!m) return null;
  const reszta = t.slice(m.index + m[0].length);
  let koniec = reszta.length;
  // granica to kolejny artykuł nowelizacji, a nie „Art. 5a. …” w cudzysłowie (treść dodawanego artykułu)
  for (const k of reszta.matchAll(/Art\.\s*\d+[a-z]*\.\s+(?:W\s+ustawie|Do\s|Przepis|Ustawa\s+wchodzi|Traci\s+moc)/g)) {
    const przed = reszta.slice(0, k.index);
    if ((przed.match(/„/g) ?? []).length <= (przed.match(/”/g) ?? []).length) { koniec = k.index; break; }
  }
  return t.slice(m.index, m.index + m[0].length + koniec);
}

const INDEKSY = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Wzorzec numeru artykułu w tekście nowelizacji: „118”, „36a”, a dla 117[1] także „117 1” i „117¹”. */
export function wzorzecNumeru(baza, indeks) {
  const [, cyfry, litery] = /^(\d+)([a-z]*)$/.exec(baza) ?? [];
  if (!cyfry) return null;
  const rdzen = litery ? `${cyfry}\\s*${litery}` : cyfry;
  if (!indeks) return `${rdzen}(?![\\p{L}\\p{N}${INDEKSY}])(?!\\s\\d)`;
  const gorny = [...indeks].map((z) => INDEKSY[Number(z)]).join('');
  return `${rdzen}\\s*(?:${indeks}|${gorny}|\\[${indeks}\\])(?![\\p{L}\\p{N}])`;
}

export function wymienia(fragment, baza, indeks) {
  const numer = wzorzecNumeru(baza, indeks);
  if (!numer) return false;
  if (new RegExp(`(?<![\\p{L}\\p{N}_.])art\\.\\s*${numer}`, 'iu').test(fragment)) return true;
  if (indeks || !/^\d+$/.test(baza)) return false;
  const n = Number(baza);
  return [...fragment.matchAll(/art\.\s*(\d+)\s*[–-]\s*(\d+)/giu)].some((m) => Number(m[1]) <= n && n <= Number(m[2]));
}

export function uchyla(fragment, baza, indeks) {
  const numer = wzorzecNumeru(baza, indeks);
  // „w art. 78 uchyla się § 2” uchyla tylko jednostkę artykułu, nie cały artykuł
  const jednostka = '(?!\\s*(?:§|ust\\.|pkt|lit\\.|zdani|część|wyraz))';
  if (numer && new RegExp(`uchyla\\s+się\\s+art\\.\\s*${numer}${jednostka}|(?<![\\p{L}\\p{N}_.])(?<!\\bw\\s)art\\.\\s*${numer}\\s+uchyla\\s+się${jednostka}`, 'u').test(fragment)) return true;
  if (indeks || !/^\d+$/.test(baza)) return false;
  const n = Number(baza);
  return [...fragment.matchAll(/uchyla\s+się\s+art\.\s*(\d+)\s*[–-]\s*(\d+)/gu)].some((m) => Number(m[1]) <= n && n <= Number(m[2]));
}

/** Zmiana bez wskazania artykułów („w całej ustawie wyrazy … zastępuje się”): brak numeru niczego nie dowodzi. */
export function calosciowa(fragment) {
  return /w\s+całej\s+ustawie|użyt\p{L}*\s+w\s+(?:całej\s+)?ustawie|ustawa\s+otrzymuje\s+brzmienie|(?:dział|tytuł|księg\p{L}*)\s+[IVXLC\d]+\p{L}*\s+otrzymuje/iu.test(fragment);
}

// --- Reguły ---

/**
 * `klient` z prawo/eli.js (aktPierwotny, opisTekstu, artykul, granicaTekstu; tekstAktuZPdf dla wskazówek),
 * `sprawdzStan` z prawo/stan-tekstu.js (opcjonalnie: daty wejścia w życie z przepisów końcowych nowelizacji).
 * `limitStanu`: powyżej tylu nowelizacji po tekście „przed” nie pobieramy każdej, zostają daty z wykazu ELI.
 */
export function utworzBrzmienieNaDzien({ klient, sprawdzStan = null, dzis = () => new Date().toISOString().slice(0, 10), limitStanu = 12 }) {
  const pamiec = new Map();
  function zapamietaj(klucz, f) {
    const wpis = pamiec.get(klucz);
    if (wpis && Date.now() - wpis.czas < PAMIEC_MS) return wpis.obietnica;
    const obietnica = f();
    pamiec.set(klucz, { czas: Date.now(), obietnica });
    obietnica.catch(() => pamiec.delete(klucz));
    return obietnica;
  }
  const aktPierwotny = (akt) => zapamietaj(`akt|${akt}`, () => klient.aktPierwotny(akt));
  const opisTekstu = (eli) => zapamietaj(`tj|${eli}`, () => klient.opisTekstu(eli));
  const stanTekstu = (eli, dzien) => zapamietaj(`stan|${eli}|${dzien}`, () => sprawdzStan(eli, dzien));
  const granica = (eli) => zapamietaj(`granica|${eli}`, () => klient.granicaTekstu(eli));

  return async function brzmienieNaDzien(akt, numer, dzien) {
    const wynik = {
      status: 'blad', dzien, artykul: null, tekst: null, zrodlo: null, regula: null, podstawa: '',
      teksty: [], nowelizacje: [], uwagi: [],
    };
    try {
      if (!DATA.test(dzien ?? '')) throw new Problem(`Data musi mieć postać RRRR-MM-DD, jest: ${dzien}.`);
      const [baza, indeks] = parseArtykul(String(numer ?? ''));
      wynik.artykul = etykietaArtykulu(baza, indeks);
      await ustal(wynik, akt, String(numer), baza, indeks, dzien);
    } catch (e) {
      wynik.status = 'blad';
      wynik.regula = null;
      wynik.tekst = null;
      wynik.zrodlo = null;
      wynik.podstawa = `Nie udało się ustalić brzmienia: ${e.message}`;
    }
    return wynik;
  };

  async function ustal(wynik, akt, numer, baza, indeks, dzien) {
    const { uwagi } = wynik;
    const { eli: pierwotny, meta: m, przekierowanie } = await aktPierwotny(akt);
    if (przekierowanie) uwagi.push(`Podano tekst jednolity ${dzu(przekierowanie)}; brzmienie jest ustalane dla aktu ${dzu(pierwotny)} ze wszystkich jego tekstów jednolitych.`);
    const wejscie = (m.entryIntoForce ?? '').slice(0, 10) || null;
    if (wejscie && dzien < wejscie) {
      wynik.status = 'brak_artykulu';
      wynik.podstawa = `Akt ${dzu(pierwotny)} wszedł w życie ${wejscie} (data z ELI), więc w dniu ${dzien} jeszcze nie obowiązywał.`;
      return;
    }
    if (dzien > dzis()) uwagi.push(`Dzień ${dzien} jest w przyszłości: wynik uwzględnia tylko zmiany już ogłoszone.`);

    // Wykaz zmian aktu: data to wejście w życie zmian w tej ustawie według ELI.
    const zmiany = new Map();
    const zmiana = (eli) => {
      if (!zmiany.has(eli)) zmiany.set(eli, { eli, wgWykazu: null, wgPrzepisu: null, calosci: null, ogloszona: null, tytul: null, jak: null });
      return zmiany.get(eli);
    };
    for (const r of m.references?.[AKTY_ZMIENIAJACE] ?? []) {
      if (ELI_ID.test(r.id ?? '')) zmiana(r.id).wgWykazu = (r.date ?? '').slice(0, 10) || null;
    }

    // Tekst „przed”: najnowszy ze stanem prawnym nie późniejszym niż dzień; „po”: następny po nim.
    let przed = null;
    let po = null;
    for (const id of listaTekstowJednolitych(m).reverse()) {
      const o = { ...(await opisTekstu(id)), pierwotny: false };
      o.granica = o.stanNaDzien ?? o.obwieszczony ?? o.ogloszony;
      o.skadGranica = o.stanNaDzien ? 'stan prawny według ELI' : 'data obwieszczenia (ELI nie podaje stanu prawnego)';
      if (!o.granica) { uwagi.push(`${dzu(id)}: ELI nie podaje żadnej daty tego tekstu, więc został pominięty.`); continue; }
      if (o.granica <= dzien) { przed = o; break; }
      po = o;
    }
    if (!przed && (m.textHTML || m.textPDF)) {
      przed = { eli: pierwotny, pierwotny: true, granica: wejscie ?? (m.promulgation ?? '').slice(0, 10), skadGranica: 'wejście w życie aktu', ogloszony: (m.promulgation ?? '').slice(0, 10) || null, stanNaDzien: null, nowelizacjePo: [] };
      uwagi.push('Przed tym dniem nie ma tekstu jednolitego; podstawą jest tekst pierwotny aktu. Poszczególne jego przepisy mogły wejść w życie w innych terminach.');
    }
    for (const t of [przed, po]) {
      for (const n of t?.nowelizacjePo ?? []) zmiana(n.eli).ogloszona = n.data;
    }

    // Daty z przepisów końcowych nowelizacji, których tekst „przed” nie obejmuje.
    const zPrzepisow = new Set();
    if (przed && !przed.pierwotny && sprawdzStan) {
      if (przed.nowelizacjePo.length > limitStanu) {
        uwagi.push(`Po tekście ${dzu(przed.eli)} jest ${przed.nowelizacjePo.length} nowelizacji; daty wejścia w życie pochodzą tylko z wykazu ELI, bez odczytu przepisów końcowych.`);
      } else if (przed.nowelizacjePo.length) {
        try {
          const stan = await stanTekstu(przed.eli, dzien);
          for (const n of stan.amendments) {
            const z = zmiana(n.eli);
            z.wgPrzepisu = n.in_force ?? null;
            z.calosci = n.eli_entry_into_force ?? null;
            z.tytul = n.title || null;
            z.jak = n.how ?? null;
            if (n.disagreement) z.roznica = n.disagreement;
            zPrzepisow.add(n.eli);
          }
        } catch (e) {
          uwagi.push(`Nie udało się odczytać dat z przepisów końcowych nowelizacji (${e.message}); zostają daty z wykazu ELI.`);
        }
      }
    }
    for (const z of zmiany.values()) {
      z.najwczesniej = najmniejsza([z.wgWykazu, z.wgPrzepisu, z.calosci]);
      z.najpozniej = najwieksza([z.wgWykazu, z.wgPrzepisu, z.calosci]);
    }

    const niePo = (t) => new Set((t?.nowelizacjePo ?? []).map((n) => n.eli));
    const nieObejmuje = new Map([przed, po].filter(Boolean).map((t) => [t.eli, niePo(t)]));
    /** Czy tekst uwzględnia zmianę: ogłoszona przed nim i nie stoi na liście „Nowelizacje po tekście jednolitym”. */
    const obejmuje = (t, eli) => !t.pierwotny && porownajEli(eli, t.eli) < 0 && !nieObejmuje.get(t.eli).has(eli);

    /** Reguły 1 i 3: czy tekst odpowiada stanowi prawnemu w tym dniu. Zwraca listę przeszkód (pusta = odpowiada). */
    function przeszkody(t) {
      const out = [];
      for (const z of zmiany.values()) {
        if (obejmuje(t, z.eli)) {
          if (z.najpozniej && z.najpozniej <= dzien) continue;
          out.push({ z, rodzaj: z.najpozniej ? 'z_wyprzedzeniem' : 'bez_daty' });
        } else {
          if (z.najwczesniej && z.najwczesniej > dzien) continue;
          // bez żadnej daty: zmiana ogłoszona po tym dniu nie mogła wejść w życie wcześniej (chyba że działa wstecz)
          if (!z.najwczesniej && z.ogloszona && z.ogloszona > dzien) continue;
          out.push({ z, rodzaj: z.najwczesniej ? 'nieobjeta' : 'bez_daty' });
        }
      }
      return out;
    }

    async function czytaj(t) {
      try {
        const a = await klient.artykul(t.eli, numer, { dokladnie: true });
        return { stan: a.znaleziony ? 'ok' : 'brak', a };
      } catch (e) {
        if (!(e instanceof Problem)) throw e;
        return { stan: 'blad', blad: e.message };
      }
    }

    /** Granica z obwieszczenia (po pobraniu tekstu nic nie kosztuje); przy rozbieżności bierzemy wcześniejszą datę. */
    async function sprawdzGranice(t) {
      if (t.pierwotny || !klient.granicaTekstu) return;
      try {
        const g = await granica(t.eli);
        t.zObwieszczenia = g;
        const data = g.stanNaDzien ?? g.ogloszonePrzed;
        if (!data) { uwagi.push(`${dzu(t.eli)}: z obwieszczenia nie udało się odczytać granicy stanu prawnego; przyjęto ${t.skadGranica} ${t.granica}.`); return; }
        if (data !== t.granica) {
          uwagi.push(`${dzu(t.eli)}: obwieszczenie podaje ${g.stanNaDzien ? 'stan prawny na dzień' : 'zmiany ogłoszone przed dniem'} ${data}, a ELI ${t.granica}; przyjęto wcześniejszą datę.`);
          if (data < t.granica) t.granica = data;
        }
      } catch (e) {
        uwagi.push(`${dzu(t.eli)}: nie odczytano obwieszczenia (${e.message}); przyjęto ${t.skadGranica} ${t.granica}.`);
      }
    }

    const opisz = (t, c) => ({
      eli: t.eli,
      pierwotny: t.pierwotny,
      ogloszony: t.ogloszony ?? null,
      obwieszczony: t.obwieszczony ?? null,
      stanNaDzien: t.granica,
      stanNaDzienWgEli: t.stanNaDzien ?? null,
      zObwieszczenia: t.zObwieszczenia ?? null,
      zrodlo: c.a?.zrodlo ?? null,
      format: c.a?.format ?? null,
      znaleziony: c.stan === 'ok' ? true : c.stan === 'brak' ? false : null,
      uchylony: c.a?.uchylony ?? null,
      tekst: c.a?.tekst ?? null,
      przypisy: c.a?.przypisy ?? [],
      blad: c.blad ?? null,
    });

    const nazwa = (t) => (t.pierwotny ? `tekst pierwotny ${dzu(t.eli)}` : `tekst jednolity ${dzu(t.eli)}`);
    const zapowiedzi = (c) => (c.stan === 'ok' ? zapowiedziPoDniu(c.a.przypisy, dzien) : []);

    function potwierdz(regula, t, c, podstawa) {
      wynik.regula = regula;
      wynik.podstawa = podstawa;
      if (c.stan === 'brak') {
        wynik.status = 'brak_artykulu';
        wynik.podstawa += ` W tym tekście nie ma ${wynik.artykul}, więc w dniu ${dzien} artykuł nie istniał.`;
        return;
      }
      wynik.status = 'potwierdzone';
      wynik.tekst = c.a.tekst;
      wynik.zrodlo = c.a.zrodlo;
      if (c.a.uchylony) uwagi.push(`W tym brzmieniu ${wynik.artykul} jest uchylony (albo pominięty, albo utracił moc).`);
      if (c.a.format === 'pdf') uwagi.push('Tekst odczytany maszynowo z PDF. Przed zacytowaniem porównaj go ze stroną źródła.');
    }

    const powody = [];
    const przeszkodyWszystkie = new Set();
    let cPrzed = null;
    let pPrzed = [];
    if (przed) {
      pPrzed = przeszkody(przed);
      cPrzed = await czytaj(przed);
      await sprawdzGranice(przed);
      wynik.teksty.push(opisz(przed, cPrzed));
      const zap = zapowiedzi(cPrzed);
      if (cPrzed.stan === 'blad') powody.push(`nie udało się odczytać artykułu z tekstu ${dzu(przed.eli)} (${cPrzed.blad})`);
      else if (zap.length) powody.push(`przypis artykułu w tekście ${dzu(przed.eli)} zapowiada zmianę wchodzącą w życie ${zap[0].data}, czyli po tym dniu`);
      else if (!pPrzed.length) {
        potwierdz(1, przed, cPrzed, przed.pierwotny
          ? `Reguła 1: od wejścia aktu w życie (${przed.granica}) do ${dzien} nie weszła w życie żadna jego zmiana, więc obowiązuje brzmienie pierwotne.`
          : `Reguła 1: ${nazwa(przed)} ma stan prawny na ${przed.granica}; do ${dzien} nie weszła w życie żadna zmiana, której ten tekst nie obejmuje, a tekst nie drukuje zmian wchodzących w życie po tym dniu.`);
      }
      if (pPrzed.length) powody.push(opiszPrzeszkody(przed, pPrzed));
      for (const p of pPrzed) przeszkodyWszystkie.add(p.z.eli);
    } else {
      powody.push('w API nie ma tekstu tego aktu ze stanem prawnym sprzed tego dnia');
    }

    if (wynik.status === 'blad') {
      let cPo = null;
      if (po) {
        cPo = await czytaj(po);
        await sprawdzGranice(po);
        wynik.teksty.push(opisz(po, cPo));
        if (cPo.stan === 'blad') powody.push(`nie udało się odczytać artykułu z tekstu ${dzu(po.eli)} (${cPo.blad})`);
      } else if (przed) {
        powody.push('nowszego tekstu jednolitego jeszcze nie ma');
      }

      // Reguła 2: to samo brzmienie przed i po. Tekst „przed” nie może drukować zmian z wyprzedzeniem.
      const wyprzedzenie = pPrzed.some((p) => p.rodzaj !== 'nieobjeta') || zapowiedzi(cPrzed ?? {}).length > 0;
      if (przed && po && cPrzed.stan !== 'blad' && cPo.stan !== 'blad' && po.granica > dzien && !wyprzedzenie) {
        const oba = (cPrzed.stan === 'brak' && cPo.stan === 'brak') || (cPrzed.stan === 'ok' && cPo.stan === 'ok' && takiSamTekst(cPrzed.a.tekst, cPo.a.tekst));
        if (oba) {
          potwierdz(2, przed, cPrzed, `Reguła 2: ${wynik.artykul} brzmi tak samo w tekście ${dzu(przed.eli)} (stan na ${przed.granica}) i w następnym ${dzu(po.eli)} (stan na ${po.granica}), więc zmiany z tego okresu go nie zmieniły.`);
        } else if (cPrzed.stan !== cPo.stan || cPrzed.stan === 'ok') {
          powody.push(`tekst ${dzu(po.eli)} ma inne brzmienie artykułu niż ${dzu(przed.eli)}`);
        }
      }

      // Reguła 3: wszystko, co obejmuje tekst „po”, obowiązywało już w tym dniu, a reszta jeszcze nie.
      if (wynik.status === 'blad' && po && cPo.stan !== 'blad') {
        const pPo = przeszkody(po);
        const zap = zapowiedzi(cPo);
        if (!pPo.length && !zap.length) {
          potwierdz(3, po, cPo, `Reguła 3: wszystkie zmiany, które obejmuje ${nazwa(po)} (stan na ${po.granica}), weszły w życie najpóźniej ${dzien}, a żadna zmiana, której nie obejmuje, nie weszła w życie do tego dnia.`);
        } else if (pPo.length) {
          powody.push(opiszPrzeszkody(po, pPo));
        }
        for (const p of pPo) przeszkodyWszystkie.add(p.z.eli);
      }
    }

    if (wynik.status === 'blad') {
      wynik.status = 'niepotwierdzone';
      wynik.podstawa = `Brzmienia nie da się potwierdzić: ${[...new Set(powody)].join('; ')}. Pokazane są brzmienia z tekstów, które wzięto pod uwagę, i nowelizacje z datami; trzeba ustalić, która zmieniła artykuł.`;
    }

    // Lista nowelizacji: wszystkie, które mogły zmienić brzmienie między tekstem „przed” a dniem (i dalej, do tekstu „po”).
    const od = przed?.granica ?? '0000-00-00';
    const istotne = [...zmiany.values()].filter((z) => !z.najpozniej || z.najpozniej > od || (przed && !obejmuje(przed, z.eli) && porownajEli(z.eli, przed.eli) > 0));
    istotne.sort((a, b) => (a.najwczesniej ?? '9999').localeCompare(b.najwczesniej ?? '9999') || porownajEli(a.eli, b.eli));
    const dataUstawy = /z dnia (\d{1,2}\s+\S+\s+\d{4}\s*r\.)/.exec(m.title ?? '')?.[1] ?? null;
    for (const z of istotne) {
      const n = {
        eli: z.eli,
        adres: dzu(z.eli),
        tytul: z.tytul,
        wMocyOd: z.wgWykazu ?? z.wgPrzepisu ?? z.calosci,
        wMocyOdWgWykazu: z.wgWykazu,
        wMocyOdWgPrzepisu: z.wgPrzepisu,
        wMocyOdCalosci: z.calosci,
        ogloszona: z.ogloszona,
        weszlaDoDnia: z.najpozniej && z.najpozniej <= dzien ? true : z.najwczesniej && z.najwczesniej > dzien ? false : null,
        wTekscie: Object.fromEntries([przed, po].filter(Boolean).map((t) => [t.eli, obejmuje(t, z.eli)])),
        przeszkoda: wynik.status === 'niepotwierdzone' && przeszkodyWszystkie.has(z.eli),
        wymienia: null,
        uchyla: null,
        calosciowa: null,
      };
      if (z.roznica) n.roznicaDat = z.roznica;
      // wskazówki tylko z tekstów, które klient już pobrał dla prawo/stan-tekstu.js (bez nowych zapytań)
      if (dataUstawy && zPrzepisow.has(z.eli) && klient.tekstAktuZPdf && n.weszlaDoDnia !== false) {
        try {
          const fragment = fragmentNowelizacji(await klient.tekstAktuZPdf(z.eli), dataUstawy);
          if (fragment) {
            n.wymienia = wymienia(fragment, baza, indeks);
            n.uchyla = uchyla(fragment, baza, indeks);
            n.calosciowa = calosciowa(fragment);
          }
        } catch { /* wskazówka jest nieobowiązkowa */ }
      }
      wynik.nowelizacje.push(n);
    }
    if (wynik.nowelizacje.some((n) => n.wymienia !== null)) {
      uwagi.push('Pola „wymienia” i „uchyla” są tylko wskazówką: zmiana może dotknąć artykułu pośrednio (np. uchylenie rozdziału, zmiana definicji), więc brak wzmianki nie znaczy „bez zmian”.');
    }
    uwagi.push('Daty z wykazu ELI to wejście w życie zmian w tej ustawie; pojedyncze przepisy zmieniające mogą mieć inne terminy (przepis końcowy nowelizacji).');
  }
}

function opiszPrzeszkody(t, lista) {
  const nazwa = t.pierwotny ? 'tekst pierwotny' : `tekst ${dzu(t.eli)}`;
  const kawalki = [];
  const nieobjete = lista.filter((p) => p.rodzaj === 'nieobjeta').map((p) => `${dzu(p.z.eli)} (od ${p.z.najwczesniej})`);
  const wyprzedzone = lista.filter((p) => p.rodzaj === 'z_wyprzedzeniem').map((p) => `${dzu(p.z.eli)} (od ${p.z.najpozniej})`);
  const bezDaty = lista.filter((p) => p.rodzaj === 'bez_daty').map((p) => dzu(p.z.eli));
  const skrot = (l) => (l.length > 6 ? `${l.slice(0, 6).join(', ')} i ${l.length - 6} innych` : l.join(', '));
  if (nieobjete.length) kawalki.push(`do tego dnia weszły w życie zmiany, których ${nazwa} nie obejmuje: ${skrot(nieobjete)}`);
  if (wyprzedzone.length) kawalki.push(`${nazwa} drukuje zmiany wchodzące w życie po tym dniu: ${skrot(wyprzedzone)}`);
  if (bezDaty.length) kawalki.push(`nie znam daty wejścia w życie zmian: ${skrot(bezDaty)}`);
  return kawalki.join('; ');
}
