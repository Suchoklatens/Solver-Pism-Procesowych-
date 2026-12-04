#!/usr/bin/env node
// Przepisy z wiersza poleceń. Wszystko pochodzi z API ELI Sejmu, bez modelu językowego.
//
//   node prawo/cli.js artykul DU/1964/93 647^1          artykuł słowo w słowo
//   node prawo/cli.js stan "Dz.U. 2025 poz. 277" 2026-09-18   czy tekst jednolity nadal jest prawem
//   node prawo/cli.js powolania pismo.txt 2026-12-04     kontrola powołań w tekście pisma
import { readFile } from 'node:fs/promises';
import { utworzNarzedzia } from './node.js';
import { Problem, dzu } from './adresy.js';

const [polecenie, ...arg] = process.argv.slice(2);
const { klient, sprawdzStan, kontrolujPowolania } = utworzNarzedzia();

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
  } else if (polecenie === 'powolania' && arg.length >= 1) {
    const wynik = await kontrolujPowolania(await readFile(arg[0], 'utf8'), { naDzien: arg[1] });
    console.log(`Powołań artykułów: ${wynik.powolania.length}\n`);
    for (const p of wynik.powolania) {
      const ocena = !p.wynik ? 'nie sprawdzono' : !p.wynik.znaleziony ? 'NIE ISTNIEJE' : p.wynik.uchylony ? 'NIE OBOWIĄZUJE' : 'istnieje';
      console.log(`  linia ${String(p.linia).padStart(3)}  ${p.powolanie.padEnd(22)} ${(p.akt?.nazwa ?? '(brak aktu)').padEnd(34)} ${ocena}`);
    }
    console.log(`\nUsterki (${wynik.usterki.length}):`);
    for (const u of wynik.usterki) console.log(`  ${u.waga.padEnd(12)} ${u.opis}`);
    process.exitCode = wynik.usterki.some((u) => u.waga === 'usterka') ? 1 : 0;
  } else {
    console.log('Użycie:\n  node prawo/cli.js artykul <akt> <numer>\n  node prawo/cli.js stan <akt albo tytuł> [RRRR-MM-DD]\n  node prawo/cli.js powolania <plik.txt> [RRRR-MM-DD]');
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e instanceof Problem ? e.message : `Błąd: ${e.message}`);
  process.exitCode = 2;
}
