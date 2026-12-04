// Drobne narzędzia DOM wspólne dla widoków. Dane użytkownika trafiają do strony wyłącznie przez textContent.

export const $ = (id) => document.getElementById(id);

/** Element z klasą i tekstem; dzieci można dopisać przez append. */
export function el(tag, klasa, tekst) {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  if (tekst !== undefined && tekst !== null) e.textContent = String(tekst);
  return e;
}

/** Przycisk z etykietą i obsługą kliknięcia. */
export function przycisk(etykieta, klik, klasa = 'przycisk') {
  const b = el('button', klasa, etykieta);
  b.type = 'button';
  if (klik) b.addEventListener('click', klik);
  return b;
}

/** Pole formularza: etykieta nad kontrolką, opcjonalna podpowiedź pod nią. */
export function pole(etykieta, kontrolka, podpowiedz) {
  const id = kontrolka.id || `p-${Math.random().toString(36).slice(2, 9)}`;
  kontrolka.id = id;
  const w = el('div', 'pole');
  const l = el('label', null, etykieta);
  l.htmlFor = id;
  w.append(l, kontrolka);
  if (podpowiedz) {
    const p = el('p', 'podpowiedz', podpowiedz);
    p.id = `${id}-podp`;
    kontrolka.setAttribute('aria-describedby', p.id);
    w.append(p);
  }
  return w;
}

/** Lista rozwijana; opcje: [[wartosc, etykieta]]. */
export function wybor(opcje, wartosc, zmiana) {
  const s = document.createElement('select');
  for (const [v, e] of opcje) s.append(new Option(e, v));
  s.value = wartosc ?? '';
  if (zmiana) s.addEventListener('change', () => zmiana(s.value));
  return s;
}

export function skroc(tekst, n = 90) {
  const t = String(tekst ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
}

export const lista = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

/** Komunikat w polu statusu: zwykły albo błąd. */
export function komunikat(element, tekst, blad = false) {
  if (!element) return;
  element.textContent = tekst ?? '';
  element.classList.toggle('blad', !!blad);
}

/** Pobranie pliku wygenerowanego w przeglądarce. */
export function pobierzPlik(nazwa, tresc, typ = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([tresc], { type: typ }));
  const a = el('a');
  a.href = url;
  a.download = nazwa;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Pole tekstowe rośnie razem z treścią (wygodniejsze na telefonie niż przewijanie w ramce). */
export function rosnace(textarea) {
  const dopasuj = () => {
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight + 2, 640)}px`;
  };
  textarea.addEventListener('input', dopasuj);
  requestAnimationFrame(dopasuj);
  return textarea;
}

export function dzisiaj() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

/** Polska forma liczebnika: odmiana(5, ['węzeł', 'węzły', 'węzłów']). */
export function odmiana(n, [jeden, kilka, wiele]) {
  if (n === 1) return jeden;
  const k = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return k ? kilka : wiele;
}
