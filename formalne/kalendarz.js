// Daty i dni ustawowo wolne od pracy. Daty są napisami RRRR-MM-DD i liczone w UTC, bez stref czasowych.
// Lista dni wolnych pochodzi z parametrów (ustawa o dniach wolnych od pracy, art. 1); kod nie zna jej z pamięci.
import { parametr } from './parametry.js';

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;
const DZIEN_MS = 86400000;

/** Napis RRRR-MM-DD -> liczba dni od 1970-01-01. Rzuca błąd przy niepoprawnej dacie. */
export function dzien(data) {
  const m = DATA.exec(data ?? '');
  if (!m) throw new Error(`Niepoprawna data (oczekiwano RRRR-MM-DD): ${data}`);
  const [r, mies, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(r, mies - 1, d);
  const spr = new Date(t);
  if (spr.getUTCFullYear() !== r || spr.getUTCMonth() !== mies - 1 || spr.getUTCDate() !== d) {
    throw new Error(`Nie ma takiego dnia: ${data}`);
  }
  return t / DZIEN_MS;
}

export function data(numerDnia) {
  return new Date(numerDnia * DZIEN_MS).toISOString().slice(0, 10);
}

export const czyData = (s) => { try { dzien(s); return true; } catch { return false; } };
export const dodajDni = (d, n) => data(dzien(d) + n);
export const ostatniDzienMiesiaca = (rok, miesiac) => new Date(Date.UTC(rok, miesiac, 0)).getUTCDate();

/** 0 = niedziela … 6 = sobota. */
export const dzienTygodnia = (d) => new Date(dzien(d) * DZIEN_MS).getUTCDay();

const NAZWY_DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
export const nazwaDnia = (d) => NAZWY_DNI[dzienTygodnia(d)];

/**
 * Pierwszy dzień Wielkiej Nocy w kalendarzu gregoriańskim (algorytm anonimowy, tzw. Meeus/Jones/Butcher).
 * To rachunek kalendarzowy, nie parametr prawny.
 */
export function wielkanoc(rok) {
  const a = rok % 19;
  const b = Math.floor(rok / 100);
  const c = rok % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const miesiac = Math.floor((h + l - 7 * m + 114) / 31);
  const dzienM = ((h + l - 7 * m + 114) % 31) + 1;
  return `${rok}-${String(miesiac).padStart(2, '0')}-${String(dzienM).padStart(2, '0')}`;
}

/** Od kiedy lista dni wolnych jest sprawdzona u źródła (najpóźniejsza zmiana listy: Wigilia od 2025-02-01). */
export const KALENDARZ_SPRAWDZONY_OD = '2025-02-01';

const pamiec = new Map();

/** Święta (bez niedziel) w danym roku: Map(data -> nazwa). */
export function swieta(rok) {
  if (pamiec.has(rok)) return pamiec.get(rok);
  const { stale, ruchome } = parametr('dni_wolne').wartosc;
  const przesuniecia = parametr('swieta_ruchome_daty').wartosc;
  const wynik = new Map();
  for (const s of stale) {
    const d = `${rok}-${s.data}`;
    if (s.od && d < s.od) continue;
    wynik.set(d, s.nazwa);
  }
  const w = wielkanoc(rok);
  for (const nazwa of ruchome) {
    if (przesuniecia[nazwa] === undefined && nazwa !== 'pierwszy dzień Wielkiej Nocy') throw new Error(`Nie wiem, kiedy wypada: ${nazwa}`);
    const d = nazwa === 'pierwszy dzień Wielkiej Nocy' ? w : dodajDni(w, przesuniecia[nazwa]);
    wynik.set(d, wynik.has(d) ? `${wynik.get(d)}; ${nazwa}` : nazwa);
  }
  pamiec.set(rok, wynik);
  return wynik;
}

/** Dlaczego dzień jest wolny od pracy (święto albo niedziela); null, gdy nie jest. Sobota nie jest tu liczona. */
export function dzienWolny(d) {
  const swieto = swieta(Number(d.slice(0, 4))).get(d);
  if (swieto) return swieto;
  if (dzienTygodnia(d) === 0 && parametr('dni_wolne').wartosc.niedziele) return 'niedziela';
  return null;
}
