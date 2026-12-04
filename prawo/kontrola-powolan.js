// Kontrola powołań przepisów w tekście pisma: czy artykuł istnieje, czy nie został uchylony
// i czy tekst jednolity, z którego jest czytany, nadal jest obowiązującym prawem w danym dniu.
//
// Składa trzy przeniesione narzędzia: wyszukiwanie powołań i odczyt artykułu (polish-law-checker)
// oraz stan tekstu jednolitego (stillaw). Patrz ZRODLA.md.
//
// Granice: kontrola nie porównuje treści artykułu z tym, co pismo o nim twierdzi (to poziom 2),
// i nie ustala brzmienia na dzień zdarzenia. Mówi tylko, czy tekst mógł się zmienić.

import { cytowania } from './cytowania.js';
import { rozpoznajAkt } from './akty.js';
import { Problem, parseEli, parseArtykul, dzu } from './adresy.js';

const SPOJNIK = /^\s*(?:,|i|oraz|lub|albo|w\s+zw(?:iązku|\.)\s+z)?\s*$/i;
const TUZ_ZA = /^[\s,(]*(?:ww\.|cyt\.|cytowanej|powołanej|wyżej\s+wymienionej)?\s*$/i;
const NUMER = /^art(?:ykuł[\p{L}]*|\.)\s*(\d+[a-z]*(?:\s*(?:\^|\[)\s*\d+\s*\]?|[¹²³⁴⁵⁶⁷⁸⁹⁰]+)?)/iu;

/**
 * Łączy każde powołanie artykułu z aktem. Artykuł dostaje akt wymieniony zaraz po nim w tej samej linii
 * („art. 481 § 1 k.c. oraz art. 187 k.p.c.”). Artykuły połączone spójnikiem dzielą akt
 * („art. 4491 i art. 449¹ Kodeksu cywilnego”).
 * Powołanie bez aktu w tej samej linii („art. 7 ust. 2 tej ustawy”) zostaje z aktem null.
 */
export function sparujPowolania(tekst) {
  const wszystkie = cytowania(tekst);
  const pary = [];
  const linie = tekst.split(/\r?\n/);
  wszystkie.forEach((c, i) => {
    if (c.rodzaj !== 'artykul') return;
    const numer = NUMER.exec(c.tekst)?.[1]?.replace(/\s+/g, '') ?? null;
    let akt = null;
    let wydanie = null;
    let koniec = c.do;
    for (const nastepne of wszystkie.slice(i + 1)) {
      if (nastepne.linia !== c.linia) break;
      // kolejny artykuł dzieli akt z naszym tylko wtedy, gdy stoi tuż obok: „art. 5 i art. 6 k.c.”
      if (nastepne.rodzaj === 'artykul' && !akt) {
        if (!SPOJNIK.test(linie[c.linia - 1].slice(koniec, nastepne.od))) break;
        koniec = nastepne.do;
        continue;
      }
      if (nastepne.rodzaj === 'akt' && !akt) {
        // nazwa aktu musi stać tuż za artykułem; akt wspomniany dalej w zdaniu to już inna myśl
        if (!TUZ_ZA.test(linie[c.linia - 1].slice(koniec, nastepne.od))) break;
        const rozpoznany = rozpoznajAkt(nastepne.tekst);
        akt = rozpoznany ? { eli: rozpoznany.eli, nazwa: rozpoznany.nazwa } : { eli: null, nazwa: nastepne.tekst };
        continue;
      }
      // adres Dziennika Ustaw tuż za aktem: „k.c. (Dz. U. z 2025 r. poz. 1071)”;
      // gdy nazwy aktu nie znamy albo jej nie ma, adres wskazuje akt
      if (nastepne.rodzaj === 'dziennik') {
        try { wydanie = parseEli(nastepne.tekst); } catch { /* nietypowy zapis */ }
        if (wydanie && !akt?.eli) akt = { eli: wydanie, nazwa: akt?.nazwa ?? nastepne.tekst };
        break;
      }
      if (nastepne.rodzaj === 'artykul' && akt) break;
    }
    pary.push({ linia: c.linia, powolanie: c.tekst, numer, akt, wydanie });
  });
  return pary;
}

function ileNowelizacji(n) {
  if (n === 1) return 'obowiązuje 1 nowelizacja';
  const kilka = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return kilka ? `obowiązują ${n} nowelizacje` : `obowiązuje ${n} nowelizacji`;
}

/**
 * `klient` z prawo/eli.js, `sprawdzStan` z prawo/stan-tekstu.js.
 * Zwraca { powolania, usterki }; usterki mają ten sam kształt co usterki silnika.
 */
export function utworzKontrolePowolan({ klient, sprawdzStan }) {
  return async function kontrolujPowolania(tekst, { naDzien } = {}) {
    const powolania = sparujPowolania(tekst);
    const usterki = [];
    const dodaj = (waga, kod, opis, p) => usterki.push({ waga, kod, wezly: [], opis, linia: p?.linia });
    const stany = new Map();

    for (const p of powolania) {
      if (!p.akt) {
        dodaj('uwaga', 'powolanie_bez_aktu', `Linia ${p.linia}: przy „${p.powolanie}” nie ma nazwy aktu w tej samej linii, więc nie zostało sprawdzone.`, p);
        continue;
      }
      if (!p.akt.eli) {
        dodaj('uwaga', 'akt_nieznany', `Linia ${p.linia}: nie znam adresu aktu „${p.akt.nazwa}”, więc „${p.powolanie}” nie zostało sprawdzone.`, p);
        continue;
      }
      try {
        parseArtykul(p.numer ?? '');
      } catch {
        dodaj('uwaga', 'numer_nieczytelny', `Linia ${p.linia}: nie umiem odczytać numeru artykułu w „${p.powolanie}”.`, p);
        continue;
      }

      try {
        const a = await klient.artykul(p.akt.eli, p.numer);
        p.wynik = a;
        if (!a.znaleziony) {
          const podpowiedz = a.mozeChodziloO?.length ? ` Być może zgubił się indeks górny i chodzi o ${a.mozeChodziloO.join(', ')}.` : '';
          dodaj('usterka', 'artykul_nie_istnieje', `Linia ${p.linia}: ${a.artykul} nie występuje w akcie „${p.akt.nazwa}” (${dzu(a.przeczytany)}).${podpowiedz}`, p);
        } else if (a.uchylony) {
          dodaj('usterka', 'artykul_uchylony', `Linia ${p.linia}: ${a.artykul} aktu „${p.akt.nazwa}” nie obowiązuje (uchylony, pominięty albo utracił moc) według ${dzu(a.przeczytany)}.`, p);
        }
        if (p.wydanie && p.wydanie !== a.przeczytany && p.wydanie !== p.akt.eli) {
          dodaj('ostrzezenie', 'tekst_jednolity_nieaktualny', `Linia ${p.linia}: pismo powołuje ${dzu(p.wydanie)}, a najnowszy tekst jednolity aktu „${p.akt.nazwa}” to ${dzu(a.przeczytany)}.`, p);
        }
      } catch (e) {
        if (!(e instanceof Problem)) throw e;
        dodaj('uwaga', 'nie_sprawdzono', `Linia ${p.linia}: „${p.powolanie}” nie zostało sprawdzone. ${e.message}`, p);
        continue;
      }

      if (sprawdzStan && !stany.has(p.akt.eli)) {
        try {
          stany.set(p.akt.eli, await sprawdzStan(p.akt.eli, naDzien));
        } catch (e) {
          stany.set(p.akt.eli, null);
          dodaj('uwaga', 'stan_nieustalony', `Nie udało się ustalić, czy tekst jednolity aktu „${p.akt.nazwa}” jest aktualny: ${e.message}`, p);
        }
      }
      p.stan = stany.get(p.akt.eli) ?? null;
    }

    for (const [eli, stan] of stany) {
      if (!stan) continue;
      const nazwa = powolania.find((p) => p.akt?.eli === eli).akt.nazwa;
      if (stan.status === 'superseded') {
        const ile = stan.amendments.filter((n) => n.in_force && n.in_force <= stan.as_of).length;
        dodaj('ostrzezenie', 'tekst_wyprzedzony', `Tekst jednolity aktu „${nazwa}” (${stan.address}) został zmieniony po ogłoszeniu: na dzień ${stan.as_of} ${ileNowelizacji(ile)}, pierwsza od ${stan.since} (${stan.superseded_by.eli}). Artykuły czytane z tego tekstu mogą mieć już inne brzmienie.`);
      } else if (stan.status === 'vacatio_legis') {
        dodaj('uwaga', 'zmiana_w_drodze', `Akt „${nazwa}” (${stan.address}): ogłoszono nowelizację, która wejdzie w życie ${stan.next_change}. Na dzień ${stan.as_of} tekst jednolity jest aktualny.`);
      } else if (stan.status === 'undetermined') {
        dodaj('ostrzezenie', 'stan_nieustalony', `Akt „${nazwa}” (${stan.address}): jest nowelizacja, której daty wejścia w życie nie udało się odczytać (${stan.undetermined.join(', ')}). Trzeba ją przeczytać.`);
      }
    }

    const WAGI = { usterka: 0, ostrzezenie: 1, uwaga: 2 };
    usterki.sort((a, b) => WAGI[a.waga] - WAGI[b.waga] || (a.linia ?? 0) - (b.linia ?? 0));
    return { powolania, usterki, stany: Object.fromEntries(stany) };
  };
}
