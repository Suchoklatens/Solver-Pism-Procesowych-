#!/usr/bin/env node
// Przepisy z wiersza poleceń. Wszystko pochodzi z API ELI Sejmu, bez modelu językowego.
//
//   node prawo/cli.js artykul DU/1964/93 647^1          artykuł słowo w słowo
//   node prawo/cli.js stan "Dz.U. 2025 poz. 277" 2026-09-18   czy tekst jednolity nadal jest prawem
//   node prawo/cli.js powolania pismo.txt 2026-12-04     kontrola powołań w tekście pisma
//   node prawo/cli.js powolania pismo.txt 2026-12-04 2025-03-01   …i brzmienie każdego artykułu na dzień zdarzenia
//   node prawo/cli.js na-dzien DU/1964/296 505^1 2026-06-01   brzmienie artykułu na dzień
//
// ELI_ODSTEP_MS=2000 ustawia najmniejszy odstęp między zapytaniami do API (domyślnie bez odstępu).
import { readFile } from 'node:fs/promises';
import { utworzNarzedzia } from './node.js';
import { Problem, dzu } from './adresy.js';

const [polecenie, ...arg] = process.argv.slice(2);
const odstepMs = Number(process.env.ELI_ODSTEP_MS) || 0;
const { klient, sprawdzStan, brzmienieNaDzien, kontrolujPowolania } = utworzNarzedzia({ odstepMs });

function pokazBrzmienie(b) {
  console.log(`${b.artykul ?? '(numer nieczytelny)'}, brzmienie na dzień ${b.dzien}: ${b.status.toUpperCase()}${b.regula ? ` (reguła ${b.regula})` : ''}`);
  console.log(b.podstawa);
  if (b.tekst) console.log(`\nŹródło: ${b.zrodlo}\n\n${b.tekst.join('\n')}`);
  for (const t of b.teksty) {
    console.log(`\nTekst ${t.pierwotny ? 'pierwotny' : 'jednolity'} ${dzu(t.eli)}: ogłoszony ${t.ogloszony ?? '?'}, stan prawny na ${t.stanNaDzien ?? '?'}`);
    if (t.blad) console.log(`  nie odczytano: ${t.blad}`);
    else if (!t.znaleziony) console.log('  artykułu nie ma w tym tekście');
    else if (b.status !== 'potwierdzone' || t.zrodlo !== b.zrodlo) console.log(t.tekst.map((ln) => `  ${ln}`).join('\n'));
  }
  if (b.nowelizacje.length) {
    console.log(`\nNowelizacje (${b.nowelizacje.length}):`);
    for (const n of b.nowelizacje) {
      const daty = [n.wMocyOdWgWykazu && `wykaz ELI ${n.wMocyOdWgWykazu}`, n.wMocyOdWgPrzepisu && `przepis końcowy ${n.wMocyOdWgPrzepisu}`, n.wMocyOdCalosci && n.wMocyOdCalosci !== n.wMocyOdWgWykazu && `cała ustawa ${n.wMocyOdCalosci}`].filter(Boolean).join(', ');
      const wTekstach = Object.entries(n.wTekscie).map(([eli, jest]) => `${jest ? 'jest' : 'nie ma'} w ${eli}`).join(', ');
      const wsk = [n.wymienia === true && 'wymienia artykuł', n.wymienia === false && 'nie wymienia artykułu wprost', n.uchyla && 'UCHYLA artykuł', n.calosciowa && 'zmiana całej ustawy'].filter(Boolean).join(', ');
      console.log(`  ${n.eli.padEnd(13)} w życie: ${daty || 'nieustalone'}; ${n.weszlaDoDnia === true ? 'weszła do tego dnia' : n.weszlaDoDnia === false ? 'po tym dniu' : 'NIE WIADOMO, czy przed tym dniem'}; ${wTekstach}${wsk ? `; ${wsk}` : ''}`);
    }
  }
  for (const u of b.uwagi) console.log(`\nUwaga: ${u}`);
}

function pokazStan(w) {
  console.log(`${w.address}  ${w.statute}  (ogłoszony ${w.text_published})`);
  console.log(`stan na ${w.as_of}: ${w.status.toUpperCase()}${w.since ? ` od ${w.since}` : ''}`);
  if (w.superseded_by) console.log(`wyprzedzony przez: ${w.superseded_by.eli}  ${w.superseded_by.title}`);
  if (w.next_change) console.log(`następna zmiana: ${w.next_change}`);
  console.log(`nowelizacji po tym tekście: ${w.amendments.length}`);
  for (const n of w.amendments) {
    console.log(`  ${n.eli.padEnd(13)} ogłoszona ${n.promulgated}  w mocy od ${n.in_force ?? 'NIEUSTALONE'}  (${n.how})`);
    if (n.basis) console.log(`      podstawa: ${n.basis}`);
    if (n.disagreement) console.log(`      różnica dat: ${n.disagreement}`);
  }
}

try {
  if (polecenie === 'artykul' && arg.length === 2) {
    const a = await klient.artykul(arg[0], arg[1]);
    console.log(`Czytane z: ${dzu(a.przeczytany)} (${a.dlaczego})\n${a.tytul}\nŹródło: ${a.zrodlo}${a.strony ? `, strona ${a.strony.join(', ')}` : ''}\n`);
    if (!a.znaleziony) {
      console.log(`${a.artykul} nie występuje w tym tekście.${a.mozeChodziloO.length ? ` Może zgubił się indeks górny: ${a.mozeChodziloO.join(', ')}.` : ''}`);
      process.exitCode = 1;
    } else {
      if (a.uchylony) console.log('TEN ARTYKUŁ NIE OBOWIĄZUJE w tym tekście.\n');
      if (a.format === 'pdf') console.log('Uwaga: tekst odczytany maszynowo z PDF. Przed zacytowaniem porównaj go ze stroną źródła.\n');
      console.log(a.tekst.join('\n'));
      for (const [znak, tresc] of a.przypisy) console.log(`\n  ${znak} ${tresc}`);
    }
  } else if (polecenie === 'stan' && arg.length >= 1) {
    pokazStan(await sprawdzStan(arg[0], arg[1]));
  } else if (polecenie === 'na-dzien' && arg.length === 3) {
    const b = await brzmienieNaDzien(arg[0], arg[1], arg[2]);
    pokazBrzmienie(b);
    process.exitCode = b.status === 'blad' ? 2 : b.status === 'potwierdzone' || b.status === 'brak_artykulu' ? 0 : 1;
  } else if (polecenie === 'powolania' && arg.length >= 1) {
    const wynik = await kontrolujPowolania(await readFile(arg[0], 'utf8'), { naDzien: arg[1] || undefined, naDzienZdarzenia: arg[2] });
    console.log(`Powołań artykułów: ${wynik.powolania.length}\n`);
    for (const p of wynik.powolania) {
      const ocena = !p.wynik ? 'nie sprawdzono' : !p.wynik.znaleziony ? 'NIE ISTNIEJE' : p.wynik.uchylony ? 'NIE OBOWIĄZUJE' : 'istnieje';
      const brzmienie = p.brzmienie ? `  na ${p.brzmienie.dzien}: ${p.brzmienie.status}${p.brzmienie.regula ? ` (reguła ${p.brzmienie.regula})` : ''}` : '';
      console.log(`  linia ${String(p.linia).padStart(3)}  ${p.powolanie.padEnd(22)} ${(p.akt?.nazwa ?? '(brak aktu)').slice(0, 60).padEnd(34)} ${ocena}${brzmienie}`);
    }
    console.log(`\nUsterki (${wynik.usterki.length}):`);
    for (const u of wynik.usterki) console.log(`  ${u.waga.padEnd(12)} ${u.opis}`);
    process.exitCode = wynik.usterki.some((u) => u.waga === 'usterka') ? 1 : 0;
  } else {
    console.log('Użycie:\n  node prawo/cli.js artykul <akt> <numer>\n  node prawo/cli.js stan <akt albo tytuł> [RRRR-MM-DD]\n  node prawo/cli.js na-dzien <akt> <numer> <RRRR-MM-DD>\n  node prawo/cli.js powolania <plik.txt> [RRRR-MM-DD] [RRRR-MM-DD zdarzenia]');
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e instanceof Problem ? e.message : `Błąd: ${e.message}`);
  process.exitCode = 2;
}
