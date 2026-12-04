// Zgodność żądania z uzasadnieniem w części liczbowej. Liczy kod, nie model i nie solver.
// Kwoty w rozbiorze są w złotych (liczba albo napis "12 345,67"); liczymy w groszach.

export function grosze(kwota) {
  if (typeof kwota === 'number') return Math.round(kwota * 100);
  const s = String(kwota).replace(/\s|zł/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(s)) throw new Error(`Nie rozumiem kwoty: ${kwota}`);
  const [calosc, ulamek = ''] = s.replace('-', '').split('.');
  const g = Number(calosc) * 100 + Number((ulamek + '00').slice(0, 2));
  return s.startsWith('-') ? -g : g;
}

export function zlote(g) {
  const znak = g < 0 ? '-' : '';
  const abs = Math.abs(g);
  const calosc = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${znak}${calosc},${String(abs % 100).padStart(2, '0')} zł`;
}

export function sprawdzKwoty(rozbior) {
  const usterki = [];
  for (const w of rozbior.wezly) {
    if (w.rodzaj !== 'zadanie' || w.kwota === undefined || !Array.isArray(w.skladniki)) continue;
    const zadane = grosze(w.kwota);
    const suma = w.skladniki.reduce((s, x) => s + grosze(x.kwota), 0);
    if (zadane !== suma) {
      usterki.push({
        waga: 'usterka',
        kod: 'kwota_niezgodna',
        wezly: [w.id],
        poziom: 1,
        opis: `Żądanie opiewa na ${zlote(zadane)}, a składniki wskazane w uzasadnieniu dają ${zlote(suma)}. Różnica: ${zlote(zadane - suma)}.`,
        poprawka: `Ujednolić kwotę żądania (${zlote(zadane)}) z sumą składników (${zlote(suma)}): popraw kwotę żądania albo dopisz lub popraw składnik odpowiadający różnicy ${zlote(zadane - suma)}.`,
      });
    }
  }
  return usterki;
}
