// Motyw: „auto” (według systemu), „jasny” albo „ciemny”. Wybór w localStorage pod osobnym kluczem,
// żeby „Usuń klucz i ustawienia” go nie kasował. Na <html>: data-motyw (wybór ręczny, brak przy „auto”)
// i data-efektywny (to, co widać), z którego korzysta ikona przełącznika w pasku.
const KLUCZ = 'solverito.motyw';
const ciemnySystem = matchMedia('(prefers-color-scheme: dark)');

export function czytajMotyw() {
  try {
    const m = localStorage.getItem(KLUCZ);
    return m === 'jasny' || m === 'ciemny' ? m : 'auto';
  } catch {
    return 'auto';
  }
}

export function efektywny(m = czytajMotyw()) {
  return m === 'auto' ? (ciemnySystem.matches ? 'ciemny' : 'jasny') : m;
}

export function zastosujMotyw(m = czytajMotyw()) {
  const html = document.documentElement;
  if (m === 'auto') html.removeAttribute('data-motyw'); else html.dataset.motyw = m;
  const e = efektywny(m);
  html.dataset.efektywny = e;
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.removeAttribute('media');
    meta.content = e === 'ciemny' ? '#151112' : '#fbf9f8'; // kolor tła strony, jak w S-ucham
  }
  const b = document.getElementById('przelacznik-motywu');
  if (b) {
    const etykieta = e === 'ciemny' ? 'Włącz tryb jasny' : 'Włącz tryb ciemny';
    b.setAttribute('aria-label', etykieta);
    b.title = etykieta;
  }
}

export function ustawMotyw(m) {
  try {
    if (m === 'auto') localStorage.removeItem(KLUCZ); else localStorage.setItem(KLUCZ, m);
  } catch { /* bez pamięci przeglądarki wybór działa do zamknięcia karty */ }
  zastosujMotyw(m);
  document.dispatchEvent(new CustomEvent('motyw', { detail: m }));
}

/** Przycisk w pasku: przełącza na przeciwny do tego, co widać. */
export function przelacz() {
  ustawMotyw(efektywny() === 'ciemny' ? 'jasny' : 'ciemny');
}

ciemnySystem.addEventListener('change', () => zastosujMotyw());
