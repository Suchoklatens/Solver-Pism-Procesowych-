// Ekran „Stan faktyczny”: dokumenty w aktach i fakty do zatwierdzenia. Fakty wyciąga z dokumentów model
// (wyciagnijFakty), prawnik je zatwierdza i nadaje status. Stan faktyczny jest wersją użytkownika, nie prawdą.
import { $, el, przycisk, pole, wybor, komunikat, rosnace, odmiana } from '../dom.js';
import { A } from '../kontekst.js';
import { MODULY, Niedostepny, wyciagnijFaktyZDokumentow, dostawcaZUstawien } from '../moduly.js';
import { nowyFakt, nastepneId } from '../stan.js';
import { STATUSY_FAKTU, sprawaDlaSilnika } from '../pojedynek.js';
import { renderDokumenty, dodajDokument, wejscieModelu, pokazCel } from './pismo.js';

let trwa = false;

const tenSamNapis = (a, b) => typeof a === 'string' && typeof b === 'string' && a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
let filtr = 'wszystkie';

export function render() {
  const s = A.sprawa;
  renderDokumenty($('fakty-dokumenty'));
  const k = $('fakty-tresc');
  k.replaceChildren();
  const fakty = s.fakty;
  const zatw = fakty.filter((f) => f.zatwierdzony).length;

  // wyciąganie modelem
  const model = el('div', 'karta');
  model.append(el('h3', null, 'Wyciągnij fakty z dokumentów'));
  const status = el('p', 'status');
  status.id = 'status-faktow';
  status.setAttribute('role', 'status');
  const b = przycisk('Wyciągnij fakty modelem', () => wyciagnij(status));
  b.id = 'wyciagnij-fakty';
  const zTekstem = s.dokumenty.filter((d) => d.tekst?.trim());
  if (!A.dostepne.fakty || !A.dostepne.klientModelu) {
    b.disabled = true;
    model.append(el('p', 'niedostepne', A.dostepne.klientModelu ? MODULY.fakty.niedostepny : MODULY.klientModelu.niedostepny));
  } else if (!zTekstem.length) {
    b.disabled = true;
    model.append(el('p', 'opis', 'Dodaj dokument z tekstem (umowę, protokół, korespondencję), a model wypisze z niego fakty do Twojego zatwierdzenia.'));
  } else {
    const d = dostawcaZUstawien(A.ustawienia);
    if (d.wymagaKlucza && !A.ustawienia.klucz) {
      b.disabled = true;
      const p = el('p', 'opis', `Dostawca „${d.nazwa ?? d.host}” wymaga klucza. `);
      p.append(przycisk('Dodaj klucz w ustawieniach', () => A.idz('ustawienia'), 'przycisk-link'));
      model.append(p);
    }
    const cel = el('p');
    pokazCel(cel);
    model.append(el('p', 'opis', `Model przeczyta ${zTekstem.length} ${odmiana(zTekstem.length, ['dokument', 'dokumenty', 'dokumentów'])} i wypisze fakty z cytatem; kod sprawdzi, czy cytat jest w dokumencie. Fakty z modelu czekają na zatwierdzenie.`), cel);
  }
  model.append(b, status);
  const log = el('ol', 'log');
  log.id = 'log-faktow';
  model.append(log);
  k.append(model);

  // lista faktów
  const naglowek = el('div', 'pasek-narzedzi');
  const licznik = el('div', 'licznik-zatwierdzen');
  licznik.id = 'licznik-faktow';
  licznik.append(el('strong', null, `Fakty: ${fakty.length}, zatwierdzone: ${zatw}`));
  const segmenty = el('div', 'segmenty');
  segmenty.setAttribute('role', 'group');
  segmenty.setAttribute('aria-label', 'Które fakty pokazać');
  for (const [v, e] of [['wszystkie', 'Wszystkie'], ['do_zatwierdzenia', `Do zatwierdzenia (${fakty.length - zatw})`]]) {
    const sb = przycisk(e, () => { filtr = v; render(); }, 'segment');
    sb.setAttribute('aria-pressed', String(filtr === v));
    segmenty.append(sb);
  }
  naglowek.append(licznik, segmenty);
  k.append(naglowek);
  k.append(el('p', 'podpowiedz', 'Status: „wynika z dokumentu” (fakt stwierdzony w dokumencie z akt), „bezsporny” (obie strony go przyznają), „sporny”, „nieustalony”. Do mapy sporu trafiają tylko fakty zatwierdzone.'));
  const lista = el('div', 'lista-faktow');
  lista.id = 'lista-faktow';
  for (const f of fakty.filter((x) => filtr === 'wszystkie' || !x.zatwierdzony)) lista.append(kartaFaktu(f));
  if (!fakty.length) lista.append(el('p', 'pusto', 'Brak faktów. Wyciągnij je modelem albo dodaj ręcznie.'));
  k.append(lista, formularzFaktu());
}

export function podlacz() {
  $('fakty-dodaj-dokument').addEventListener('click', () => dodajDokument($('fakty-dokumenty'), 'moja'));
}

/** Cytat faktu z otoczeniem z tekstu dokumentu. */
function cytatFaktu(f) {
  const fr = f.fragment;
  if (!fr?.cytat) return null;
  const dok = A.sprawa.dokumenty.find((d) => d.id === fr.dokument);
  const blok = el('blockquote', 'cytat tekst-prawniczy');
  const tekst = dok?.tekst ?? '';
  let od = Number.isInteger(fr.od) && tekst.slice(fr.od, fr.do) === fr.cytat ? fr.od : tekst.indexOf(fr.cytat);
  if (od < 0) {
    blok.append(el('mark', 'cytat-znak', fr.cytat), el('span', 'cytat-uwaga', ' (nie odnaleziono tego miejsca w dokumencie)'));
  } else {
    const koniec = od + fr.cytat.length;
    const p = Math.max(0, od - 100);
    const k = Math.min(tekst.length, koniec + 100);
    blok.append(el('span', 'cytat-otoczenie', `${p > 0 ? '…' : ''}${tekst.slice(p, od)}`), el('mark', 'cytat-znak', tekst.slice(od, koniec)), el('span', 'cytat-otoczenie', `${tekst.slice(koniec, k)}${k < tekst.length ? '…' : ''}`));
  }
  const zrodlo = el('p', 'cichy maly', `Z dokumentu: ${dok ? dok.tytul || dok.id : fr.dokument}`);
  const w = el('div');
  w.append(blok, zrodlo);
  return w;
}

function kartaFaktu(f) {
  const k = el('article', `wezel-karta fakt${f.zatwierdzony ? ' zatwierdzony' : ''}`);
  k.id = `fakt-${f.id}`;
  const glowa = el('div', 'wezel-naglowek');
  glowa.append(el('span', 'wezel-rodzaj', 'Fakt'), el('code', 'wezel-id', f.id), el('span', 'poziom', f.zrodlo === 'model' ? 'z modelu' : 'wpisany'));
  glowa.append(el('span', `znacznik-zatw${f.zatwierdzony ? ' tak' : ''}`, f.zatwierdzony ? 'zatwierdzony' : 'do sprawdzenia'));
  k.append(glowa);
  const c = cytatFaktu(f);
  if (c) k.append(c);
  const tresc = rosnace(el('textarea', 'tekst-prawniczy'));
  tresc.id = `fakt-${f.id}-tresc`;
  tresc.rows = 2;
  tresc.value = f.tresc;
  tresc.addEventListener('input', () => { f.tresc = tresc.value; A.zmiana(); });
  const data = el('input');
  data.type = 'date';
  data.id = `fakt-${f.id}-data`;
  data.value = f.data ?? '';
  data.addEventListener('change', () => { f.data = data.value || null; A.zmiana(); });
  const status = wybor(Object.entries(STATUSY_FAKTU), f.status, (v) => { f.status = v; A.zmiana(); });
  status.id = `fakt-${f.id}-status`;
  k.append(pole('Treść', tresc), pole('Data zdarzenia', data, 'Data zasila brzmienie przepisu na dzień zdarzenia.'), pole('Status', status));
  // dokumenty, które fakt wspierają
  if (A.sprawa.dokumenty.length) {
    const fs = el('fieldset', 'lista-wyboru');
    fs.append(el('legend', null, 'Dokumenty, które go wspierają'));
    for (const d of A.sprawa.dokumenty) {
      const l = el('label', 'wybor-pole');
      const ch = el('input');
      ch.type = 'checkbox';
      ch.id = `fakt-${f.id}-dok-${d.id}`;
      ch.checked = (f.dokumenty ?? []).includes(d.id);
      ch.addEventListener('change', () => {
        f.dokumenty = (f.dokumenty ?? []).filter((x) => x !== d.id);
        if (ch.checked) f.dokumenty.push(d.id);
        A.zmiana();
      });
      l.append(ch, el('span', null, d.tytul || d.id));
      fs.append(l);
    }
    k.append(fs);
  }
  const rzad = el('div', 'rzad akcje-wezla');
  const z = przycisk(f.zatwierdzony ? 'Cofnij zatwierdzenie' : 'Zatwierdź', () => { f.zatwierdzony = !f.zatwierdzony; A.zmiana(); render(); }, f.zatwierdzony ? 'przycisk drugorzedny' : 'przycisk');
  z.id = `fakt-${f.id}-zatwierdz`;
  z.setAttribute('aria-pressed', String(!!f.zatwierdzony));
  const u = przycisk('Usuń', () => {
    if (!confirm(`Usunąć fakt „${f.tresc.slice(0, 60)}”? Odwołania pism do niego przestaną działać.`)) return;
    A.sprawa.fakty = A.sprawa.fakty.filter((x) => x !== f);
    A.zmiana();
    render();
  }, 'przycisk drugorzedny niebezpieczny');
  u.id = `fakt-${f.id}-usun`;
  rzad.append(z, u);
  k.append(rzad);
  return k;
}

function formularzFaktu() {
  const k = el('details', 'karta');
  k.id = 'nowy-fakt';
  k.append(el('summary', null, 'Dodaj fakt ręcznie'));
  const tresc = rosnace(el('textarea', 'tekst-prawniczy'));
  tresc.id = 'nowy-fakt-tresc';
  tresc.rows = 2;
  const data = el('input');
  data.type = 'date';
  data.id = 'nowy-fakt-data';
  const status = wybor(Object.entries(STATUSY_FAKTU), 'nieustalony');
  status.id = 'nowy-fakt-status';
  const st = el('p', 'status');
  st.setAttribute('role', 'status');
  const b = przycisk('Dodaj fakt', () => {
    if (!tresc.value.trim()) { komunikat(st, 'Wpisz treść faktu.', true); tresc.focus(); return; }
    A.sprawa.fakty.push(nowyFakt(A.sprawa.dane, { tresc: tresc.value.trim(), data: data.value || null, status: status.value }));
    A.zmiana();
    render();
  });
  b.id = 'dodaj-fakt';
  k.append(el('p', 'opis', 'Fakt wpisany ręcznie jest od razu zatwierdzony.'), pole('Treść', tresc), pole('Data', data), pole('Status', status), b, st);
  return k;
}

async function wyciagnij(status) {
  if (trwa) return;
  trwa = true;
  const b = $('wyciagnij-fakty');
  if (b) b.disabled = true;
  const log = $('log-faktow');
  log?.replaceChildren();
  komunikat(status, 'Model czyta dokumenty…');
  try {
    const wejscie = await wejscieModelu();
    const s = A.sprawa;
    const dokumenty = s.dokumenty.filter((d) => d.tekst?.trim());
    const pierwszy = Number(nastepneId('sf', s.fakty.map((f) => f.id)).slice(2));
    const wynik = await wyciagnijFaktyZDokumentow({
      ustawienia: A.ustawienia,
      sprawa: sprawaDlaSilnika(s.dane),
      dokumenty,
      nazwy: wejscie.nazwy,
      anonimizuj: wejscie.anonimizuj,
      numerOd: pierwszy,
      postep: (p) => log?.append(el('li', null, typeof p === 'string' ? p : p?.opis ?? JSON.stringify(p))),
    });
    // identyfikatory nadaje sprawa (sf1, sf2, …); fakty z modelu czekają na zatwierdzenie.
    // Model czyta wszystkie dokumenty od nowa, więc fakt, który sprawa już ma (ten sam cytat z tego samego
    // dokumentu albo ta sama treść), nie wchodzi drugi raz.
    const juz = (f) => s.fakty.some((x) => (f.fragment?.cytat && x.fragment?.dokument === f.fragment.dokument && tenSamNapis(x.fragment?.cytat, f.fragment.cytat))
      || tenSamNapis(x.tresc, f.tresc));
    const nowe = wynik.fakty.filter((f) => !juz(f));
    const pominiete = wynik.fakty.length - nowe.length;
    for (const f of nowe) {
      s.fakty.push(nowyFakt(s.dane, {
        tresc: f.tresc, data: f.data ?? null, status: f.status ?? 'z_dokumentu', dokumenty: f.dokumenty ?? (f.fragment?.dokument ? [f.fragment.dokument] : []),
        fragment: f.fragment ?? null, zrodlo: 'model', zatwierdzony: false,
      }));
    }
    A.zmiana({ natychmiast: true });
    trwa = false;
    render();
    const bl = wynik.bledy?.length ? ` Odrzucone przez kontrolę cytatów: ${wynik.bledy.length}.` : '';
    const pom = pominiete ? ` Pominięte, bo sprawa już je ma: ${pominiete}.` : '';
    komunikat($('status-faktow'), `Model zaproponował ${nowe.length} ${odmiana(nowe.length, ['nowy fakt', 'nowe fakty', 'nowych faktów'])}.${pom}${bl} Sprawdź je i zatwierdź.`);
  } catch (e) {
    komunikat(status, e instanceof Niedostepny || e.name === 'BladModelu' ? e.message : `Nie udało się wyciągnąć faktów: ${e.message}`, true);
  } finally {
    trwa = false;
    const p = $('wyciagnij-fakty');
    if (p) p.disabled = false;
  }
}
