// Uruchamianie silnika w Node (testy, wiersz poleceń).
import { readFile } from 'node:fs/promises';
import clingo from 'clingo-wasm';
import { sprawdz, atomyZModelu } from './sprawdz.js';

let reguly;

export async function sprawdzPismo(rozbior) {
  reguly ??= await readFile(new URL('./poziom1.lp', import.meta.url), 'utf8');
  return sprawdz(rozbior, {
    reguly,
    uruchom: async (program) => atomyZModelu(await clingo.run(program, 0)),
  });
}
