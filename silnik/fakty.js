// Przekład rozbioru pisma (JSON) na fakty clingo.
import { dokumentWezla } from './walidacja.js';

const q = (id) => `"${id}"`;
const lista = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function fakty(rozbior) {
  const out = [];
  const f = (nazwa, ...arg) => out.push(`${nazwa}(${arg.join(',')}).`);

  f('pismo', q(rozbior.pismo.id));
  for (const d of rozbior.dokumenty ?? []) f('rola', q(d.id), d.rola);

  for (const w of rozbior.wezly) {
    f('wezel', q(w.id), w.rodzaj, q(dokumentWezla(rozbior, w)));
    switch (w.rodzaj) {
      case 'zadanie':
        if (w.przeciw !== undefined) f('przeciw', q(w.id), q(w.przeciw));
        if (w.ewentualne_wobec !== undefined) f('ewentualne', q(w.id), q(w.ewentualne_wobec));
        for (const o of lista(w.od_kogo)) f('od_kogo', q(w.id), q(o));
        if (w.wniosek !== undefined) f('wniosek', q(w.id), w.wniosek);
        break;
      case 'regula':
        f('regula_skutek', q(w.id), q(w.skutek));
        for (const p of lista(w.przeslanki)) f('regula_przeslanka', q(w.id), q(p));
        if (w.status === 'niezweryfikowana') f('niezweryfikowana', q(w.id));
        for (const o of lista(w.zobowiazany)) f('zobowiazany', q(w.id), q(o));
        if (w.rola === 'dopuszczalnosc') f('dopuszczalnosc', q(w.id));
        break;
      case 'przeslanka':
        for (const p of lista(w.odpowiada)) f('odpowiada', q(w.id), q(p));
        break;
      case 'twierdzenie':
        for (const p of lista(w.spelnia)) f('spelnia', q(w.id), q(p));
        for (const t of lista(w.wyklucza)) f('wyklucza', q(w.id), q(t));
        for (const o of lista(w.zobowiazany)) f('zobowiazany', q(w.id), q(o));
        for (const x of lista(w.uprzedza)) f('uprzedza', q(w.id), q(x));
        if (w.powtarza !== undefined) f('powtarza', q(w.id), q(w.powtarza));
        if (w.zmienia !== undefined) f('zmienia', q(w.id), q(w.zmienia));
        break;
      case 'oparcie':
        for (const t of lista(w.wspiera)) f('wspiera', q(w.id), q(t));
        f('oparcie_typ', q(w.id), w.typ);
        for (const d of lista(w.wskazuje)) f('wskazuje', q(w.id), q(d));
        break;
      case 'atak':
        f('atak_cel', q(w.id), q(w.cel));
        f('atak_typ', q(w.id), w.typ);
        if (w.typ === 'uchybienie' && w.prawo === 'procesowe' && w.wplyw_na_wynik !== true) f('bez_wplywu', q(w.id));
        for (const x of lista(w.uzasadnia)) f('uzasadnia', q(w.id), x);
        if (w.podstawa_uchylenia !== undefined) f('podstawa_uchylenia', q(w.id), w.podstawa_uchylenia);
        break;
      case 'ocena':
        f('ocena_dot', q(w.id), q(w.dotyczy));
        break;
      case 'odeslanie':
        f('odeslanie_cel', q(w.id), q(w.cel));
        if (w.typ !== undefined) f('odeslanie_typ', q(w.id), w.typ);
        break;
      default:
        break;
    }
  }
  return out.join('\n') + '\n';
}
