// Krok „Ustawienia”: dostawca modelu (domyślnie lokalny), klucz, prywatność, moduły, dane na urządzeniu.
import { $, el, komunikat } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, dostawcy, dostawcaZUstawien, czyLokalny } from '../moduly.js';
import { czytajMotyw, ustawMotyw } from '../motyw.js';
import { zapiszUstawienia, usunUstawienia, czytajUstawienia, adresBezpieczny } from '../stan.js';

export function render() {
  const u = A.ustawienia;
  const d = dostawcaZUstawien(u);
  const wybor = $('dostawca-modelu');
  wybor.replaceChildren();
  for (const x of dostawcy()) wybor.append(new Option(x.nazwa, x.id));
  wybor.value = d.id ?? '';
  $('adres-modelu').value = d.adres;
  $('klucz-modelu').value = u.klucz;
  $('nazwa-modelu').value = u.model;
  $('nazwa-modelu').placeholder = d.model ? `puste: ${d.model}` : 'puste: domyślny model dostawcy';
  $('max-prob').value = String(u.maxProb ?? 3);
  $('motyw').value = czytajMotyw();
  pokazDostawce();
  renderModuly();
}

/** Uwagi dostawcy i widoczność klucza dla tego, co jest teraz w formularzu. */
function pokazDostawce() {
  const d = dostawcy().find((x) => x.id === $('dostawca-modelu').value);
  const adres = $('adres-modelu').value.trim();
  const lokalny = czyLokalny(adres);
  const wymaga = !lokalny && (d?.wymagaKlucza ?? true);
  // pierwsze zdanie widać od razu, resztę (wymagania sprzętu, limity) po rozwinięciu
  const zdania = (d?.uwagi ?? '').split(/(?<=\.)\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ])/).filter(Boolean);
  const uwagi = $('uwagi-dostawcy');
  uwagi.replaceChildren(zdania[0] ?? '');
  if (zdania.length > 1) {
    const wiecej = el('details', 'uwagi-wiecej');
    wiecej.append(el('summary', null, 'Szczegóły'), el('p', null, zdania.slice(1).join(' ')));
    uwagi.append(wiecej);
  }
  $('pole-klucza').hidden = lokalny && !$('klucz-modelu').value;
  $('status-klucza').textContent = lokalny ? 'Przy modelu lokalnym klucz nie jest potrzebny.'
    : A.ustawienia.klucz ? 'Klucz jest zapisany na tym urządzeniu.'
      : wymaga ? 'Ten dostawca wymaga klucza.' : 'Wpisz klucz, jeśli dostawca go wymaga.';
}

export function podlacz() {
  $('dostawca-modelu').addEventListener('change', () => {
    const d = dostawcy().find((x) => x.id === $('dostawca-modelu').value);
    $('adres-modelu').value = d?.adres ?? '';
    $('nazwa-modelu').placeholder = d?.model ? `puste: ${d.model}` : 'puste: domyślny model dostawcy';
    pokazDostawce();
  });
  $('adres-modelu').addEventListener('input', pokazDostawce);
  $('formularz-ustawien').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = dostawcy().find((x) => x.id === $('dostawca-modelu').value);
    const adres = ($('adres-modelu').value.trim() || d?.adres || '').replace(/\/+$/, '');
    if (!adresBezpieczny(adres)) {
      komunikat($('status-ustawien'), 'Adres API musi zaczynać się od https:// albo wskazywać ten komputer (localhost). Aplikacja nie wyśle pisma ani klucza bez szyfrowania.', true);
      return;
    }
    const nowe = {
      ...A.ustawienia,
      dostawca: d?.id ?? '',
      klucz: $('klucz-modelu').value.trim(),
      adres,
      model: $('nazwa-modelu').value.trim(),
      maxProb: Math.min(5, Math.max(1, Number($('max-prob').value) || 3)),
    };
    const ok = zapiszUstawienia(nowe);
    A.ustawienia = nowe;
    komunikat($('status-ustawien'), ok ? 'Zapisano na tym urządzeniu.' : 'Nie udało się zapisać (pamięć przeglądarki niedostępna, np. tryb prywatny). Ustawienia działają do zamknięcia karty.', !ok);
    A.zmiana();
    render();
  });
  $('pokaz-klucz').addEventListener('click', () => {
    const p = $('klucz-modelu');
    const pokaz = p.type === 'password';
    p.type = pokaz ? 'text' : 'password';
    $('pokaz-klucz').textContent = pokaz ? 'Ukryj' : 'Pokaż';
    $('pokaz-klucz').setAttribute('aria-pressed', String(pokaz));
  });
  $('usun-klucz').addEventListener('click', () => {
    if (!confirm('Usunąć klucz i ustawienia modelu z tego urządzenia? Wrócą ustawienia domyślne (model lokalny).')) return;
    usunUstawienia();
    A.ustawienia = czytajUstawienia();
    komunikat($('status-ustawien'), 'Klucz i ustawienia usunięte z tego urządzenia.');
    A.zmiana();
    render();
  });
  $('usun-dane').addEventListener('click', () => A.nowaSprawa?.());
  $('motyw').addEventListener('change', (e) => ustawMotyw(e.target.value));
  document.addEventListener('motyw', (e) => { $('motyw').value = e.detail; });
}

function renderModuly() {
  const ul = $('lista-modulow');
  ul.replaceChildren();
  const wiersz = (nazwa, jest, opis) => {
    const li = el('li');
    li.append(el('span', `stan ${jest ? 'stan-zamkniete' : 'stan-niezweryfikowane'}`, jest ? 'dostępny' : 'niedostępny'), el('span', null, nazwa));
    if (!jest && opis) li.append(el('span', 'cichy maly blok', opis));
    ul.append(li);
  };
  wiersz('Solver poziomu 1 (działa także offline)', true);
  wiersz('Kontrola powołań przez API Sejmu', true);
  for (const [klucz, m] of Object.entries(MODULY)) wiersz(m.nazwa, !!A.dostepne[klucz], m.niedostepny);
}
