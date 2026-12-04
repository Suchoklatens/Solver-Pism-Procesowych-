// Wczytanie zasobów silnika w przeglądarce: pliki .lp z katalogu silnik/ i biblioteka z ../biblioteka/.
//
//   const { reguly, biblioteka } = await wczytajZasoby();
//   const wynik = await sprawdz(rozbior, { reguly, biblioteka, uruchom: async (p) => atomyZModelu(await clingo.run(p, 0)) });
import { wczytajZasobyZ } from './zasoby.js';

export async function wczytajZasoby({ fetch = globalThis.fetch, baza = new URL('./', import.meta.url) } = {}) {
  return wczytajZasobyZ(async (sciezka) => {
    const adres = new URL(sciezka, baza);
    const odp = await fetch(adres);
    if (!odp.ok) throw new Error(`Nie udało się pobrać ${adres}: odpowiedź ${odp.status}.`);
    return odp.text();
  });
}
