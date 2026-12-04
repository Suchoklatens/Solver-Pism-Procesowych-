// Kontrole formalne pisma liczone kodem: elementy pisma, opłata, termin na środek zaskarżenia.
// Wejście to metryka (schemat/metryka.schema.json), niezależna od rozbioru. Każda usterka wskazuje parametr prawny,
// z którego wynika (formalne/parametry.js), więc wiadomo, skąd jest wymóg i czy sprawdzono go u źródła.
import { grosze, zlote } from '../silnik/kwoty.js';
import { zrodloUsterki, parametr } from './parametry.js';
import { POLE, TYPY_PISM } from './pola.js';
import { oplataOdPisma } from './oplaty.js';
import { koniecTerminu, wTerminie } from './terminy.js';
import { czyData, nazwaDnia } from './kalendarz.js';

const WAGI = { usterka: 0, ostrzezenie: 1, uwaga: 2 };
const etykieta = (id) => POLE.get(id)?.etykieta ?? id;
const brakTekstu = (v) => v === false || (typeof v === 'string' && !v.trim());

/**
 * sprawdzFormalne({ typ, metryka, tekst, naDzien }) -> { usterki: [{ waga, kod, opis, zrodlo }], wyliczenia }
 * `typ` ma pierwszeństwo przed metryka.typ. `tekst` (opcjonalny) daje tylko podpowiedzi o wadze „uwaga”.
 * `naDzien` (RRRR-MM-DD) służy do oceny, czy termin już upłynął, gdy metryka nie podaje daty wniesienia.
 */
export function sprawdzFormalne({ typ, metryka = {}, tekst, naDzien } = {}) {
  const m = metryka ?? {};
  const usterki = [];
  const wyliczenia = {};
  const niesprawdzone = [];
  const dodaj = (waga, kod, opis, zrodlo = null) => usterki.push({ waga, kod, opis, zrodlo: zrodlo && zrodloUsterki(zrodlo) });
  const wynik = () => {
    if (niesprawdzone.length) {
      dodaj('uwaga', 'nie_sprawdzono', `Metryka nie podaje, więc nie sprawdzono: ${[...new Set(niesprawdzone)].join('; ')}.`);
    }
    usterki.sort((a, b) => WAGI[a.waga] - WAGI[b.waga]);
    return { usterki, wyliczenia };
  };

  const procedura = m.procedura ?? 'cywilna';
  if (procedura !== 'cywilna') {
    dodaj('uwaga', 'procedura_poza_zakresem', `Kontrole formalne liczone kodem obejmują tylko postępowanie cywilne; procedura „${procedura}” nie jest sprawdzana.`);
    return wynik();
  }
  let t = typ ?? m.typ;
  if (!t) {
    dodaj('uwaga', 'brak_typu', 'Nie podano typu pisma; sprawdzono tylko wymogi ogólne pisma procesowego.');
    t = 'pismo_procesowe';
  } else if (!TYPY_PISM.includes(t)) {
    dodaj('uwaga', 'typ_nieobslugiwany', `Typ pisma „${t}” nie ma kontroli szczególnych; sprawdzono tylko wymogi ogólne pisma procesowego.`);
    t = 'pismo_procesowe';
  }
  wyliczenia.typ = t;

  // Wymóg z metryki: false -> brak, undefined -> nie sprawdzono.
  const wymog = (pole, idParametru, opis, { waga = 'usterka', kod = `brak_${pole}` } = {}) => {
    const v = m[pole];
    if (v === undefined) { niesprawdzone.push(etykieta(pole)); return; }
    if (brakTekstu(v) || v === 'nie_wskazano') {
      const skutek = waga === 'usterka' ? ' To brak formalny: przewodniczący wzywa do uzupełnienia pod rygorem zwrotu (art. 130 § 1 KPC).' : '';
      dodaj(waga, kod, `Pismo nie zawiera: ${opis}.${skutek}`, idParametru);
    }
  };

  // ---------------------------------------------------------------- a) elementy pisma
  for (const el of parametr('kpc_126_1').wartosc) {
    if (el.id === 'fakty_i_dowody' && t === 'pozew') continue; // w pozwie wymóg bezwarunkowy z art. 187 § 1 pkt 2
    wymog(el.id, 'kpc_126_1', `${el.opis} (art. 126 § 1 pkt ${el.pkt} KPC)`, { waga: el.warunkowy ? 'ostrzezenie' : 'usterka' });
  }
  if (m.zalaczniki_wymienione === true && m.zalaczniki_dolaczone === false) {
    dodaj('usterka', 'brak_zalacznikow', 'Pismo wymienia załączniki, których nie dołączono (art. 126 § 1[1] KPC).', 'kpc_126_1_1');
  }

  const pierwsze = t === 'pozew' ? true : t === 'pismo_procesowe' ? m.pierwsze_pismo : false;
  if (pierwsze === true) {
    for (const el of parametr('kpc_126_2').wartosc) {
      if (el.gdy === 'pelnomocnik' && m.pelnomocnik !== true) continue;
      wymog(el.id, 'kpc_126_2', `${el.opis} (art. 126 § 2 KPC, pierwsze pismo w sprawie)`, { waga: el.warunkowy ? 'ostrzezenie' : 'usterka' });
    }
  } else if (pierwsze === false) {
    wymog('sygnatura', 'kpc_126_2_1', 'sygnatura akt (art. 126 § 2[1] KPC, dalsze pismo w sprawie)');
  } else {
    niesprawdzone.push(etykieta('pierwsze_pismo'));
  }

  if (m.pelnomocnik === true) {
    if (m.pelnomocnictwo_dolaczone === false && m.pelnomocnictwo_wczesniej_zlozone !== true) {
      dodaj('usterka', 'brak_pelnomocnictwa', 'Pismo wnosi pełnomocnik, który nie dołączył pełnomocnictwa, a metryka nie wskazuje, że złożył je wcześniej (art. 126 § 3 KPC).', 'kpc_126_3');
    } else if (m.pelnomocnictwo_dolaczone === undefined && m.pelnomocnictwo_wczesniej_zlozone === undefined) {
      niesprawdzone.push(etykieta('pelnomocnictwo_dolaczone'));
    }
    if (m.pelnomocnik_zawodowy === true) {
      wymog('numer_wpisu_pelnomocnika', 'kpc_126_3', 'numer wpisu pełnomocnika na właściwą listę (art. 126 § 3 zd. 3 KPC)');
    }
  }

  if (m.forma_wniesienia === 'papierowa') wymog('odpisy', 'kpc_128_1', 'odpisy pisma i załączników dla pozostałych uczestników (art. 128 § 1 KPC)');

  const wartoscPole = t === 'pozew' ? 'wartosc_przedmiotu_sporu' : t === 'apelacja' ? 'wartosc_przedmiotu_zaskarzenia' : null;
  let wartoscGr = null;
  if (wartoscPole && m[wartoscPole] !== undefined && m[wartoscPole] !== '') {
    try {
      wartoscGr = grosze(m[wartoscPole]);
    } catch {
      dodaj('ostrzezenie', 'zla_kwota', `Nie rozumiem kwoty w polu „${etykieta(wartoscPole)}”: ${m[wartoscPole]}.`);
    }
    if (wartoscGr !== null && wartoscGr % 100 !== 0) {
      dodaj('ostrzezenie', 'wartosc_niezaokraglona', `${etykieta(wartoscPole)} (${zlote(wartoscGr)}) nie jest zaokrąglona w górę do pełnego złotego (art. 126[1] § 3 KPC); do opłaty przyjęto ${zlote(Math.ceil(wartoscGr / 100) * 100)}.`, 'kpc_126_1_wps');
    }
  }

  if (t === 'pozew') {
    wymog('zadanie_okreslone', 'kpc_187_1', 'dokładnie określone żądanie (art. 187 § 1 pkt 1 KPC)');
    if (m.sprawa_majatkowa === true && m.przedmiot_kwota_pieniezna === false && wartoscGr === null) {
      dodaj('ostrzezenie', 'brak_wartosci_przedmiotu_sporu', 'Metryka nie podaje wartości przedmiotu sporu, a sprawa majątkowa nie dotyczy oznaczonej kwoty pieniężnej. Jeżeli pozew jej nie oznacza, to brak formalny (art. 187 § 1 pkt 1, art. 126[1] § 1 KPC).', 'kpc_187_1');
    }
    if (m.sprawa_o_zasadzenie === true && !m.data_wymagalnosci) {
      dodaj('ostrzezenie', 'brak_daty_wymagalnosci', 'Metryka nie podaje daty wymagalności roszczenia. Jeżeli pozew o zasądzenie jej nie oznacza, to brak formalny (art. 187 § 1 pkt 1[1] KPC).', 'kpc_187_1');
    } else if (m.sprawa_o_zasadzenie === undefined) {
      niesprawdzone.push(etykieta('sprawa_o_zasadzenie'));
    }
    wymog('fakty_i_dowody', 'kpc_187_1', 'wskazanie faktów, na których powód opiera żądanie (art. 187 § 1 pkt 2 KPC)');
    wymog('informacja_o_mediacji', 'kpc_187_1', 'informacja o próbie mediacji albo wyjaśnienie, dlaczego jej nie podjęto (art. 187 § 1 pkt 3 KPC)');
  }

  if (t === 'apelacja') {
    for (const el of parametr('kpc_368_1').wartosc) wymog(el.id, 'kpc_368_1', `${el.opis} (art. 368 § 1 pkt ${el.pkt} KPC)`);
    if (m.sprawa_majatkowa === true && wartoscGr === null) {
      dodaj('ostrzezenie', 'brak_wartosci_przedmiotu_zaskarzenia', 'Metryka nie podaje wartości przedmiotu zaskarżenia. W sprawie o prawa majątkowe apelacja musi ją oznaczać (art. 368 § 2 KPC).', 'kpc_368_2');
    }
  }

  if (t === 'zazalenie') {
    for (const el of parametr('kpc_394_3').wartosc) wymog(el.id, 'kpc_394_3', `${el.opis} (art. 394 § 3 KPC)`);
  }

  // ---------------------------------------------------------------- b) opłata od pozwu i apelacji
  if (t === 'pozew' || t === 'apelacja') {
    if (m.sprawa_majatkowa === false) {
      dodaj('uwaga', 'oplata_nieliczona', 'Opłaty w sprawach o prawa niemajątkowe kod nie liczy.');
    } else if (m.sprawa_majatkowa === undefined) {
      niesprawdzone.push(`${etykieta('sprawa_majatkowa')} (opłata)`);
    } else if (m.zwolnienie_od_kosztow === true) {
      dodaj('uwaga', 'oplata_nieliczona', 'Strona jest zwolniona od kosztów albo wnosi o zwolnienie; opłaty nie porównano.');
    } else if (wartoscGr !== null) {
      const o = oplataOdPisma({ wartoscGrosze: wartoscGr, rodzajSprawy: m.rodzaj_sprawy ?? 'ogolna' });
      if (o.oplataGrosze === null) {
        dodaj('uwaga', 'oplata_nieliczona', o.powod);
      } else {
        wyliczenia.oplata = { naleznaGrosze: o.oplataGrosze, nalezna: zlote(o.oplataGrosze), wartoscZl: o.wartoscZl, opis: o.opis, podstawa: o.podstawa };
        if (t === 'pozew' && m.mediacja_przed_pozwem === true) {
          dodaj('ostrzezenie', 'oplata_obnizona_mediacja', `Opłata od pozwu podlega obniżeniu o dwie trzecie, nie więcej niż o 400 zł (art. 13e ustawy o kosztach sądowych). Kod podaje opłatę bez obniżenia (${zlote(o.oplataGrosze)}); obniżenie policz ręcznie.`, 'uksc_13e');
        }
        if (m.oplata_uiszczona !== undefined && m.oplata_uiszczona !== '') {
          let uiszczona = null;
          try { uiszczona = grosze(m.oplata_uiszczona); } catch { dodaj('ostrzezenie', 'zla_kwota', `Nie rozumiem kwoty uiszczonej opłaty: ${m.oplata_uiszczona}.`); }
          if (uiszczona !== null) {
            wyliczenia.oplata.uiszczonaGrosze = uiszczona;
            const mediacja = t === 'pozew' && m.mediacja_przed_pozwem === true;
            if (uiszczona < o.oplataGrosze && !mediacja) {
              const skutek = t === 'apelacja'
                ? 'Sąd nie podejmie czynności (art. 126[2] § 1 KPC); apelację nieopłaconą sąd odrzuca, jeżeli braku nie usunięto (art. 373 § 1 KPC).'
                : 'Sąd nie podejmie czynności (art. 126[2] § 1 KPC); przewodniczący wzywa do opłacenia pod rygorem zwrotu (art. 130 § 1 KPC).';
              dodaj('usterka', 'oplata_za_niska', `Uiszczono ${zlote(uiszczona)}, a należna opłata to ${zlote(o.oplataGrosze)} (${o.opis}). Brakuje ${zlote(o.oplataGrosze - uiszczona)}. ${skutek}`, o.podstawa.find((id) => id.startsWith('uksc_13')));
            } else if (uiszczona > o.oplataGrosze) {
              dodaj('uwaga', 'oplata_za_wysoka', `Uiszczono ${zlote(uiszczona)}, więcej niż należne ${zlote(o.oplataGrosze)}. Nie powoduje to niekorzystnych skutków procesowych (art. 8 ust. 3 ustawy o kosztach sądowych).`, 'uksc_8_3');
            }
          }
        } else {
          niesprawdzone.push(etykieta('oplata_uiszczona'));
        }
      }
    }
  } else if (t === 'zazalenie') {
    dodaj('uwaga', 'oplata_nieliczona', 'Opłaty od zażalenia kod nie liczy.');
  }

  // ---------------------------------------------------------------- c) termin na środek zaskarżenia
  if (t === 'apelacja' || t === 'zazalenie') {
    const idTerminu = t === 'zazalenie' ? 'kpc_394_2' : m.przedluzony_termin_uzasadnienia === true ? 'kpc_369_1_1' : 'kpc_369_1';
    const zrodloSpoznienia = t === 'apelacja' ? 'kpc_373_1' : 'kpc_167';
    if (!m.data_doreczenia) {
      niesprawdzone.push(`${etykieta('data_doreczenia')} (termin)`);
    } else if (!czyData(m.data_doreczenia)) {
      dodaj('ostrzezenie', 'zla_data', `Niepoprawna data doręczenia: ${m.data_doreczenia}. Termin nie został policzony.`);
    } else {
      const { ile, jednostka } = parametr(idTerminu).wartosc;
      const k = koniecTerminu({ od: m.data_doreczenia, ile, jednostka });
      wyliczenia.termin = { ...k, parametr: idTerminu, podstawa: [idTerminu, ...k.podstawa] };
      const przesuniecie = k.przesuniecie.length
        ? ` Koniec nominalny ${k.koniecNominalny} (${k.przesuniecie.map((p) => p.powod).join(', ')}) przesunięty na ${k.koniec} (art. 115 KC).`
        : '';
      for (const u of k.uwagi) dodaj('ostrzezenie', 'kalendarz_niesprawdzony', u, 'dni_wolne');
      if (t === 'apelacja' && m.przedluzony_termin_uzasadnienia === undefined) niesprawdzone.push(etykieta('przedluzony_termin_uzasadnienia'));

      if (m.data_wniesienia) {
        if (!czyData(m.data_wniesienia)) {
          dodaj('ostrzezenie', 'zla_data', `Niepoprawna data wniesienia: ${m.data_wniesienia}.`);
        } else if (!wTerminie(m.data_wniesienia, k.koniec)) {
          const skutek = t === 'apelacja' ? 'Sąd drugiej instancji odrzuca apelację spóźnioną (art. 373 § 1 KPC).' : 'Czynność po upływie terminu jest bezskuteczna (art. 167 KPC).';
          dodaj('usterka', 'termin_uchybiony', `${t === 'apelacja' ? 'Apelację' : 'Zażalenie'} wniesiono ${m.data_wniesienia}, a termin (${ile} ${jednostka === 'tygodnie' ? (ile === 1 ? 'tydzień' : 'tygodnie') : jednostka} od ${m.data_doreczenia}) upłynął ${k.koniec} (${nazwaDnia(k.koniec)}).${przesuniecie} ${skutek}`, zrodloSpoznienia);
        } else {
          wyliczenia.termin.zachowany = true;
        }
      } else if (naDzien && czyData(naDzien) && !wTerminie(naDzien, k.koniec)) {
        dodaj('ostrzezenie', 'termin_uplynal', `Termin upłynął ${k.koniec} (${nazwaDnia(k.koniec)}), przed dniem ${naDzien}.${przesuniecie}`, idTerminu);
      } else {
        dodaj('uwaga', 'termin_uplywa', `Termin upływa ${k.koniec} (${nazwaDnia(k.koniec)}).${przesuniecie}`, idTerminu);
      }
      if (m.przedluzony_termin_uzasadnienia === true) {
        dodaj('uwaga', 'termin_z_zawiadomienia', 'Jeżeli sąd w zawiadomieniu błędnie wskazał termin, a strona się do niego zastosowała, apelację uważa się za wniesioną w terminie (art. 369 § 1[1] zd. 3 KPC); kod tego nie uwzględnia.', 'kpc_369_1_1');
      }
    }
  }

  // ---------------------------------------------------------------- podpowiedzi z tekstu (tylko „uwaga”)
  if (typeof tekst === 'string' && tekst.trim()) {
    const ma = (re) => re.test(tekst);
    if (t === 'pozew' && m.sprawa_majatkowa === true && m.przedmiot_kwota_pieniezna === false && !ma(/warto[śs][ćc]\s+przedmiotu\s+sporu/i)) {
      dodaj('uwaga', 'tekst_bez_wartosci', 'W tekście nie ma słów „wartość przedmiotu sporu”.', 'kpc_187_1');
    }
    if (t === 'apelacja' && m.sprawa_majatkowa === true && !ma(/warto[śs][ćc]\s+przedmiotu\s+zaskar[żz]enia/i)) {
      dodaj('uwaga', 'tekst_bez_wartosci', 'W tekście nie ma słów „wartość przedmiotu zaskarżenia”.', 'kpc_368_2');
    }
    if (t === 'pozew' && m.sprawa_o_zasadzenie === true && !ma(/wymagaln/i)) {
      dodaj('uwaga', 'tekst_bez_wymagalnosci', 'W tekście nie ma słowa o wymagalności roszczenia.', 'kpc_187_1');
    }
    if (t === 'pozew' && !ma(/mediac|pozasądow|pozasadow/i)) {
      dodaj('uwaga', 'tekst_bez_mediacji', 'W tekście nie ma słowa o mediacji ani pozasądowym rozwiązaniu sporu.', 'kpc_187_1');
    }
    if (pierwsze === false && !ma(/sygn/i)) {
      dodaj('uwaga', 'tekst_bez_sygnatury', 'W tekście nie ma skrótu „sygn.”.', 'kpc_126_2_1');
    }
  }

  return wynik();
}
