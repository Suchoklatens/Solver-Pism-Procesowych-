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
    const zapisano = ok ? 'Zapisano na tym urządzeniu.' : 'Nie udało się zapisać (pamięć przeglądarki niedostępna, np. tryb prywatny). Ustawienia działają do zamknięcia karty.';
    komunikat($('status-ustawien'), `${zapisano} Sprawdzam połączenie…`, !ok);
    A.zmiana();
    render();
    sprawdzPolaczenie(nowe, d).then(({ tekst, blad, ids, wybrany }) => {
      // lista modeli do podpowiedzi w polu „Model”; gdy pole puste, a domyślnego nie ma, zapisujemy wybrany
      if (ids?.length) $('modele-dostawcy').replaceChildren(...ids.map((id) => new Option(id, id)));
      if (wybrany) {
        A.ustawienia = { ...A.ustawienia, model: wybrany };
        zapiszUstawienia(A.ustawienia);
        $('nazwa-modelu').value = wybrany;
      }
      komunikat($('status-ustawien'), `${zapisano} ${tekst}`, blad || !ok);
    });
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

/**
 * Najmocniejszy model ogólny z listy dostawcy.
 * Gemini: najnowszy Flash (darmowy limit obejmuje modele Flash), bez odmian lite, obrazu, dźwięku i wersji próbnych.
 * Mistral: large, potem medium, potem small; „-latest”, a bez niego najnowsza wersja.
 */
export function najlepszyModel(ids) {
  const flash = ids
    .map((id) => ({ id, m: id.match(/^gemini-(\d+(?:\.\d+)?)-flash$/) }))
    .filter((x) => x.m)
    .sort((a, b) => parseFloat(b.m[1]) - parseFloat(a.m[1]));
  if (flash.length) return flash[0].id;
  for (const rodzina of ['mistral-large', 'mistral-medium', 'mistral-small', 'ministral']) {
    const tej = ids.filter((id) => id.startsWith(rodzina) && !/vision|pixtral|code|ocr|embed|moderation/.test(id));
    if (!tej.length) continue;
    return tej.find((id) => id.endsWith('-latest')) ?? tej.sort().at(-1);
  }
  return null;
}

/** Jak „Zapisz i sprawdź” w S-ucham: GET {adres}/models z kluczem. Mówi, czy klucz działa i czy model jest u dostawcy. */
async function sprawdzPolaczenie(u, d) {
  const nazwa = d?.nazwa?.split(' (')[0] ?? 'dostawca';
  const model = u.model || d?.model;
  let r;
  try {
    r = await fetch(`${u.adres}/models`, {
      headers: u.klucz ? { Authorization: `Bearer ${u.klucz}` } : {},
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    return czyLokalny(u.adres)
      ? { tekst: 'Brak połączenia z modelem lokalnym: czy Ollama jest uruchomiona na tym komputerze (z OLLAMA_ORIGINS dla tej strony)?', blad: true }
      : { tekst: `Brak połączenia z ${nazwa}. Sprawdź internet i adres API.`, blad: true };
  }
  if (r.status === 401 || r.status === 403) return { tekst: 'Klucz jest nieprawidłowy.', blad: true };
  // Gemini odpowiada na zły klucz kodem 400 z opisem „API key”
  if (r.status === 400 && /api key/i.test(await r.clone().text().catch(() => ''))) return { tekst: 'Klucz jest nieprawidłowy.', blad: true };
  if (!r.ok) return { tekst: `${nazwa} odpowiada błędem ${r.status}.`, blad: true };
  let ids = [];
  // Gemini podaje nazwy z przedrostkiem „models/”; w zapytaniu działa nazwa bez niego
  try { ids = ((await r.json()).data ?? []).map((x) => String(x.id).replace(/^models\//, '')); } catch { /* lista modeli nieczytelna: klucz i tak działa */ }
  if (model && ids.length && !ids.includes(model)) {
    // pole „Model” puste, a domyślnego modelu nie ma (inna wersja Gemini na koncie, region UE Mistrala): bierzemy najlepszy z listy
    const zastepczy = !u.model && najlepszyModel(ids);
    if (zastepczy) return { tekst: `Działa. Ustawiono model „${zastepczy}” (domyślnego „${model}” ten dostawca nie ma).`, blad: false, ids, wybrany: zastepczy };
    return { tekst: `Klucz działa, ale modelu „${model}” nie ma u dostawcy. Wybierz inny z podpowiedzi w polu „Model”.`, blad: true, ids };
  }
  return { tekst: 'Działa. Klucz i model są w porządku.', blad: false, ids };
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
