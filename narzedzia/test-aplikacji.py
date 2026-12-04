#!/usr/bin/env python3
"""Test aplikacji Solverito w prawdziwej przeglądarce (Playwright, Chromium).

Użycie:
  cd <repozytorium> && PORT=8771 node narzedzia/serwer.js &
  python3 narzedzia/test-aplikacji.py http://localhost:8771/ [--zrzuty KATALOG] [--bez-sejmu] [--pamiec-sejmu KATALOG]

Co sprawdza:
  1. Trzy przykłady przy oknie 390x844 i 1280x800: wczytanie, zatwierdzanie, wynik, dotknięcie usterki,
     przejście do węzła, drzewo, założenia, raport. Wynik porównany z silnikiem uruchomionym w Node.
  2. Ścieżkę „wklej tekst, rozłóż modelem” na atrapach: modułów rozbior/*.js, formalne/*.js, prawo/na-dzien.js
     (podstawianych przez page.route, nie zapisanych w repozytorium) i odpowiedzi modelu (api.groq.com).
     Sprawdza, że do modelu nie trafiają nazwisko ani PESEL. Gdy prawdziwe moduły już istnieją, atrapy
     i tak je zastępują: ten test sprawdza interfejs, nie moduły.
  3. Kontrolę powołań na żywym API Sejmu (zapytania przechodzą przez curl, odpowiedzi są zapamiętywane na dysku).
  4. Instalowalność: manifest, ikony, service worker; potem odcięcie sieci i działanie strony oraz solvera offline.
  5. Cele dotyku (co najmniej 44 px) i kontrast tekstu (AA) w trybie jasnym i ciemnym.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

KORZEN = Path(__file__).resolve().parent.parent
BLEDY = []
ZRZUTY = None
TELEFON = {'width': 390, 'height': 844}
EKRAN = {'width': 1280, 'height': 800}


def sprawdz(warunek, opis):
    if warunek:
        print(f'  ok    {opis}')
    else:
        print(f'  BŁĄD  {opis}')
        BLEDY.append(opis)


def zrzut(page, nazwa, caly=False):
    if ZRZUTY:
        page.screenshot(path=str(ZRZUTY / f'{nazwa}.png'), full_page=caly)


def sluchaj_konsoli(page, dziennik):
    def na_konsole(m):
        if m.type == 'error':
            # brakujące moduły opcjonalne i indeks przykładów to oczekiwane 404
            if 'Failed to load resource' in m.text and '404' in m.text:
                return
            dziennik.append(m.text)
    page.on('console', na_konsole)
    page.on('pageerror', lambda e: dziennik.append(f'pageerror: {e}'))


def czekaj_na_start(page):
    page.wait_for_selector('body.gotowe', timeout=20000)


def stan_sprawy(page):
    return page.evaluate('''() => new Promise((ok) => {
        const z = indexedDB.open('solverito', 1);
        z.onsuccess = () => {
            const t = z.result.transaction('sprawy', 'readonly').objectStore('sprawy').get('biezaca');
            // zapis: sprawa z pismami; test patrzy na pismo bieżące, całość w polu _sprawa
            t.onsuccess = () => {
                const s = t.result;
                if (!s) { ok(null); return; }
                const p = s.pisma.find((x) => x.id === s.biezace) ?? s.pisma[0];
                ok({ ...p, _sprawa: s });
            };
            t.onerror = () => ok(null);
        };
        z.onerror = () => ok(null);
    })''')


def wynik_z_node(rozbior):
    """Wynik silnika poziomu 1 w Node dla rozbioru (słownik albo nazwa pliku z przyklady/)."""
    if isinstance(rozbior, str):
        rozbior = json.loads((KORZEN / 'przyklady' / rozbior).read_text(encoding='utf-8'))
    import tempfile
    kod = (
        f"import {{ sprawdzPismo }} from {json.dumps((KORZEN / 'silnik' / 'node.js').as_uri())};"
        "let dane = ''; for await (const k of process.stdin) dane += k;"
        "const w = await sprawdzPismo(JSON.parse(dane));"
        "console.log(JSON.stringify({ stany: w.stany, usterki: w.usterki.length, zalozenia: w.zalozenia.length }));"
    )
    # plik zamiast --input-type: wątek clingo dziedziczy flagi node
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as f:
        f.write(kod)
    try:
        wyj = subprocess.run(['node', f.name], input=json.dumps(rozbior), capture_output=True, text=True, check=True)
    finally:
        Path(f.name).unlink(missing_ok=True)
    return json.loads(wyj.stdout)


# ---------------------------------------------------------------- 1. przykłady

PRZYKLADY = ['apelacja.json', 'pozew.json', 'odpowiedz-na-pozew.json']


def test_przyklady(przegladarka, url, okno, nazwa_okna):
    print(f'\nPrzykłady, okno {nazwa_okna}')
    for plik in PRZYKLADY:
        ctx = przegladarka.new_context(viewport=okno, service_workers='block')
        page = ctx.new_page()
        dziennik = []
        sluchaj_konsoli(page, dziennik)
        page.goto(url + '#rozbior')
        czekaj_na_start(page)
        rozbior = json.loads((KORZEN / 'przyklady' / plik).read_text())
        n = len(rozbior['wezly'])
        page.click(f'button[data-plik="{plik}"]')
        page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta')
        karty = page.locator('.wezel-karta')
        sprawdz(karty.count() == n, f'{plik}: {n} kart węzłów na ekranie zatwierdzania (jest {karty.count()})')
        # zatwierdzenie dwóch węzłów
        for _ in range(2):
            page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').first.click()
        tekst = page.locator('#licznik-zatwierdzen').inner_text()
        sprawdz(f'Zatwierdzone: 2 z {n}' in tekst, f'{plik}: licznik pokazuje 2 z {n}')
        # zmiana statusu pierwszej reguły pisma, jeśli jest
        radio = page.locator('.segmenty-radio input[value="zweryfikowana"]')
        if radio.count():
            radio.first.check()
            page.wait_for_timeout(100)
            sprawdz(page.locator('.segmenty-radio input[value="zweryfikowana"]').first.is_checked(), f'{plik}: przełącznik statusu reguły działa')
        if nazwa_okna == 'telefon' and plik == 'apelacja.json':
            zrzut(page, f'{nazwa_okna}-zatwierdzanie')
        page.click('button:has-text("Przelicz wynik")')
        page.wait_for_selector('#krok-wynik:not([hidden]) .lista-zadan li')
        page.wait_for_function('document.querySelector("#status-wyniku")?.textContent.startsWith("Przeliczono")')
        stan = stan_sprawy(page)
        oczekiwany = wynik_z_node(stan['rozbior'])
        w = stan['wynik']
        sprawdz(w['poprawny'], f'{plik}: solver w przeglądarce przyjął rozbiór')
        if not w.get('rozszerzony'):
            sprawdz(w['stany'] == oczekiwany['stany'], f'{plik}: stany żądań jak w Node {oczekiwany["stany"]}')
            sprawdz(len(w['usterki']) == oczekiwany['usterki'], f'{plik}: {oczekiwany["usterki"]} usterek jak w Node')
        sprawdz(page.locator('.lista-zadan .stan').count() == len(w['stany']), f'{plik}: każde żądanie ma znaczek stanu')
        sprawdz(page.locator('.usterka-karta').count() == len(w['usterki']), f'{plik}: wszystkie usterki na liście')
        sprawdz(page.locator('.usterka-karta .poziom').count() == len(w['usterki']), f'{plik}: usterki mają oznaczenie poziomu')
        # dotknięcie usterki pokazuje węzeł
        if w['usterki']:
            page.locator('.usterka-karta summary').first.click()
            page.wait_for_selector('.usterka-karta[open] .wezel-w-usterce')
            sprawdz(page.locator('.usterka-karta[open] .wezel-w-usterce').count() >= 1, f'{plik}: rozwinięta usterka pokazuje węzeł')
            if nazwa_okna == 'telefon' and plik == 'apelacja.json':
                zrzut(page, f'{nazwa_okna}-wynik-usterka')
            id_wezla = w['usterki'][0]['wezly'][0]
            page.locator('.usterka-karta[open] button:has-text("Przejdź do węzła")').first.click()
            page.wait_for_selector(f'#krok-zatwierdzanie:not([hidden]) #wezel-{id_wezla}')
            page.wait_for_timeout(700)
            widoczny = page.evaluate(f'''() => {{ const r = document.getElementById('wezel-{id_wezla}').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }}''')
            sprawdz(widoczny, f'{plik}: „Przejdź do węzła” przewija do węzła {id_wezla}')
            page.go_back()
            page.wait_for_selector('#krok-wynik:not([hidden]) .lista-zadan li')
        # drzewo i założenia
        page.click('#zakladka-drzewo')
        sprawdz(page.locator('.drzewo .wezel-drzewa').count() >= 1, f'{plik}: drzewo argumentu')
        page.locator('.drzewo .wezel-drzewa').first.click()
        sprawdz(page.locator('#arkusz:not([hidden]) button:has-text("Przejdź do węzła")').count() == 1, f'{plik}: dotknięcie węzła w drzewie otwiera panel')
        page.click('#arkusz-zamknij')
        page.click('#zakladka-zalozenia')
        sprawdz(page.locator('#panel-wyniku').inner_text().strip() != '', f'{plik}: zakładka założeń')
        if plik == 'apelacja.json':
            zrzut(page, f'{nazwa_okna}-wynik-zalozenia')
        # raport
        page.goto(url + '#raport')
        page.wait_for_selector('#raport-dokument')
        raport = page.locator('#raport-dokument').inner_text()
        sprawdz('pomocą dla prawnika' in raport and 'Reguły niezweryfikowane' in raport and 'Założenia' in raport, f'{plik}: raport ma zastrzeżenie, reguły niezweryfikowane i założenia')
        sprawdz(not dziennik, f'{plik}: brak błędów w konsoli {dziennik[:3]}')
        ctx.close()


# ---------------------------------------------------------------- 2. atrapy modułów i modelu

ATRAPA_ANONIMIZACJI = r'''
export function znajdzDane(tekst) {
  const wynik = [];
  for (const m of tekst.matchAll(/\b\d{11}\b/g)) wynik.push({ rodzaj: 'pesel', wartosc: m[0], od: m.index, do: m.index + m[0].length });
  return wynik;
}
export function kandydaciNaNazwy(tekst) {
  const z = new Set();
  for (const m of tekst.matchAll(/\b([A-ZŁŚŻŹĆ][a-ząćęłńóśźż]+ [A-ZŁŚŻŹĆ][a-ząćęłńóśźż]+ski)\b/g)) z.add(m[1]);
  for (const m of tekst.matchAll(/\b(Budimex)\b/g)) z.add(m[1]);
  return [...z];
}
export function anonimizuj(tekst, { nazwy = [] } = {}) {
  const mapa = [];
  let t = tekst;
  [...nazwy].sort((a, b) => b.length - a.length).forEach((n, i) => {
    const znacznik = `[OSOBA_${i + 1}]`;
    if (t.includes(n)) { t = t.split(n).join(znacznik); mapa.push({ znacznik, wartosc: n, rodzaj: 'nazwa' }); }
  });
  let k = 0;
  t = t.replace(/\b\d{11}\b/g, (w) => { k += 1; const znacznik = `[PESEL_${k}]`; mapa.push({ znacznik, wartosc: w, rodzaj: 'pesel' }); return znacznik; });
  return { tekst: t, mapa };
}
export function przywroc(wartosc, mapa) {
  let w = wartosc;
  for (const z of mapa) w = w.split(z.znacznik).join(z.wartosc);
  return w;
}
'''

ATRAPA_KLIENTA = r'''
export function utworzKlientaModelu({ klucz, adres = 'https://api.groq.com/openai/v1', model = 'atrapa', fetch }) {
  return {
    async zapytaj({ tekst, dokumenty }) {
      const odp = await fetch(`${adres}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${klucz}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: JSON.stringify({ tekst, dokumenty }) }] }),
      });
      if (!odp.ok) { const e = new Error(`odpowiedź ${odp.status}`); e.status = odp.status; throw e; }
      return (await odp.json()).choices[0].message.content;
    },
  };
}
'''

ATRAPA_ROZBIORU = r'''
export async function rozbierzPismo({ tekst, typ, dokumenty, klientModelu, maxProb = 3, postep }) {
  postep?.({ opis: 'Wysyłam pismo do modelu.', proba: 1, maxProb });
  const r = JSON.parse(await klientModelu.zapytaj({ tekst, typ, dokumenty }));
  for (const w of r.wezly) {
    if (!w.fragment?.cytat) continue;
    const zrodlo = w.dokument ? dokumenty.find((d) => d.id === w.dokument)?.tekst ?? '' : tekst;
    const i = zrodlo.indexOf(w.fragment.cytat);
    if (i >= 0) { w.fragment.od = i; w.fragment.do = i + w.fragment.cytat.length; }
  }
  postep?.({ opis: 'Sprawdzam rozbiór.', proba: 1, maxProb });
  return { rozbior: r, poprawny: true, bledy: [], proby: 1, ostrzezenia: ['Atrapa modułu rozbioru (test).'] };
}
'''

ATRAPA_POL = r'''
export const POLA_METRYKI = [
  { id: 'wps', etykieta: 'Wartość przedmiotu sporu', rodzaj: 'kwota', dotyczy: ['pozew'], podpowiedz: 'W złotych.' },
  { id: 'data_doreczenia', etykieta: 'Data doręczenia wyroku', rodzaj: 'data', dotyczy: ['apelacja'] },
  { id: 'pelnomocnik', etykieta: 'Czy działa profesjonalny pełnomocnik', rodzaj: 'tak_nie', dotyczy: ['pozew', 'apelacja'] },
  { id: 'tryb', etykieta: 'Tryb postępowania', rodzaj: 'wybor', opcje: ['zwykły', 'uproszczony'], dotyczy: ['pozew'] },
];
'''

ATRAPA_FORMALNYCH = r'''
export function sprawdzFormalne({ typ, metryka }) {
  const usterki = [];
  const wps = Number(String(metryka.wps ?? '').replace(/\s/g, '').replace(',', '.'));
  if (!wps) usterki.push({ waga: 'usterka', kod: 'brak_wps', opis: 'Pozew nie wskazuje wartości przedmiotu sporu.', zrodlo: 'art. 187 § 1 pkt 1 k.p.c.' });
  return { usterki, wyliczenia: wps ? { oplata: { etykieta: 'Opłata od pozwu', wartosc: `${Math.round(wps * 0.05)} zł`, podstawa: 'atrapa' } } : {} };
}
'''

ATRAPA_NA_DZIEN = r'''
export function utworzBrzmienieNaDzien() {
  return async (akt, numer, dzien) => ({
    status: 'potwierdzone', tekst: `Art. ${numer}. Brzmienie z atrapy na dzień ${dzien}.`, zrodlo: 'atrapa', podstawa: akt,
    nowelizacje: [{ eli: 'DU/2020/1', od: '2020-01-01' }], uwagi: ['Atrapa modułu na-dzien.'],
  });
}
'''

TEKST_PISMA = '''Sąd Okręgowy we Wrocławiu
Powód: Jan Kowalski, PESEL 85010112345
Pozwany: Budimex Polska sp. z o.o.

POZEW O ZAPŁATĘ
Wnoszę o zasądzenie od pozwanego na rzecz powoda kwoty 100 000 zł wraz z odsetkami ustawowymi za opóźnienie.

Uzasadnienie
Strony zawarły umowę o roboty budowlane w dniu 3 marca 2026 r. Dowód: umowa z 3 marca 2026 r.
Jan Kowalski wykonał roboty w całości. Dowód: protokół odbioru częściowego.
Roboty zostały odebrane bez zastrzeżeń.
Termin zapłaty faktury upłynął 30 kwietnia 2026 r.
Podstawą żądania jest art. 647 k.c.
'''

TEKST_PRZECIWNIKA = 'Pozwany zaprzecza, aby roboty zostały odebrane. Budimex podnosi, że roboty mają wady.'


def rozbior_atrapy(tekst):
    znacznik = re.search(r'(\[[A-Z_]+\d+\]) wykonał roboty', tekst)
    kto = znacznik.group(1) if znacznik else 'Jan Kowalski'
    f = lambda c: {'cytat': c}
    return {
        'wersja': '0.1',
        'pismo': {'id': 'pozew', 'typ': 'pozew', 'procedura': 'cywilna', 'schematy': ['roszczenie'], 'tytul': 'Pozew o zapłatę (atrapa modelu)'},
        'dokumenty': [{'id': 'dok-1', 'rola': 'przeciwnik', 'tytul': 'Odpowiedź na wezwanie'}],
        'wezly': [
            {'id': 'z1', 'rodzaj': 'zadanie', 'tresc': 'Zasądzenie 100 000 zł z odsetkami', 'kwota': 100000, 'fragment': f('Wnoszę o zasądzenie od pozwanego na rzecz powoda kwoty 100 000 zł')},
            {'id': 'r1', 'rodzaj': 'regula', 'tresc': 'Wykonawcy należy się wynagrodzenie za wykonane i odebrane roboty', 'status': 'z_pisma',
             'przeslanki': ['p1', 'p2', 'p3', 'p4'], 'skutek': 'z1', 'zrodlo': {'akt': 'DU/1964/93', 'jednostka': 'art. 647'}, 'fragment': f('Podstawą żądania jest art. 647 k.c.')},
            {'id': 'p1', 'rodzaj': 'przeslanka', 'tresc': 'Strony łączyła umowa o roboty budowlane'},
            {'id': 'p2', 'rodzaj': 'przeslanka', 'tresc': 'Wykonawca wykonał roboty'},
            {'id': 'p3', 'rodzaj': 'przeslanka', 'tresc': 'Roboty zostały odebrane'},
            {'id': 'p4', 'rodzaj': 'przeslanka', 'tresc': 'Termin zapłaty upłynął'},
            {'id': 't1', 'rodzaj': 'twierdzenie', 'tresc': 'Strony zawarły umowę 3 marca 2026 r.', 'spelnia': ['p1'], 'fragment': f('Strony zawarły umowę o roboty budowlane w dniu 3 marca 2026 r.')},
            {'id': 'o1', 'rodzaj': 'oparcie', 'typ': 'dowod', 'tresc': 'Umowa z 3 marca 2026 r.', 'wspiera': ['t1'], 'fragment': f('umowa z 3 marca 2026 r.')},
            {'id': 't2', 'rodzaj': 'twierdzenie', 'tresc': f'{kto} wykonał roboty w całości', 'spelnia': ['p2'], 'fragment': f(f'{kto} wykonał roboty w całości')},
            {'id': 'o2', 'rodzaj': 'oparcie', 'typ': 'dowod', 'tresc': 'Protokół odbioru częściowego', 'wspiera': ['t2'], 'fragment': f('protokół odbioru częściowego')},
            {'id': 't3', 'rodzaj': 'twierdzenie', 'tresc': 'Roboty odebrano bez zastrzeżeń', 'spelnia': ['p3'], 'fragment': f('Roboty zostały odebrane bez zastrzeżeń')},
            {'id': 't4', 'rodzaj': 'twierdzenie', 'tresc': 'Termin zapłaty upłynął 30 kwietnia 2026 r.', 'spelnia': ['p4'], 'fragment': f('Termin zapłaty faktury upłynął 30 kwietnia 2026 r.')},
            {'id': 'd1', 'rodzaj': 'twierdzenie', 'dokument': 'dok-1', 'tresc': 'Pozwany zaprzecza odbiorowi robót', 'fragment': f('Pozwany zaprzecza, aby roboty zostały odebrane')},
        ],
    }


def test_model(przegladarka, url, okno, nazwa_okna):
    print(f'\nŚcieżka z modelem na atrapach, okno {nazwa_okna}')
    ctx = przegladarka.new_context(viewport=okno, service_workers='block', accept_downloads=True)
    atrapy = {
        'rozbior/anonimizacja.js': ATRAPA_ANONIMIZACJI,
        'rozbior/klient-modelu.js': ATRAPA_KLIENTA,
        'rozbior/rozbierz.js': ATRAPA_ROZBIORU,
        'formalne/pola.js': ATRAPA_POL,
        'formalne/sprawdz.js': ATRAPA_FORMALNYCH,
        'prawo/na-dzien.js': ATRAPA_NA_DZIEN,
    }
    def podaj(kod):
        return lambda route: route.fulfill(status=200, content_type='text/javascript; charset=utf-8', body=kod)
    for sciezka, kod in atrapy.items():
        ctx.route(f'**/{sciezka}', podaj(kod))
    # poprawki z silnika: dopóki silnik ich nie zwraca, dopisujemy jedną w kopii silnik/wynik.js (tylko w tym teście)
    wynik_js = (KORZEN / 'silnik' / 'wynik.js').read_text(encoding='utf-8')
    wiersz = 'usterki.push({ waga, kod, wezly: ids, opis });'
    if wiersz in wynik_js and 'poprawka' not in wynik_js:
        wynik_js = wynik_js.replace(wiersz, "usterki.push({ waga, kod, wezly: ids, opis, ...(kod === 'fakt_bez_oparcia' ? { poprawka: 'Wskaż dowód tego twierdzenia (atrapa poprawki).' } : {}) });")
        ctx.route('**/silnik/wynik.js', lambda route: route.fulfill(status=200, content_type='text/javascript; charset=utf-8', body=wynik_js))
    wyslane = []

    def model(route, request):
        if request.method == 'OPTIONS':
            route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST'})
            return
        cialo = request.post_data or ''
        wyslane.append({'adres': request.url, 'cialo': cialo, 'naglowki': request.headers})
        tresc = json.loads(json.loads(cialo)['messages'][0]['content'])
        odp = {'choices': [{'message': {'role': 'assistant', 'content': json.dumps(rozbior_atrapy(tresc['tekst']), ensure_ascii=False)}}]}
        route.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps(odp))
    ctx.route('https://api.groq.com/**', model)
    ctx.route('http://localhost:11434/**', model)

    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)

    # krok 1: tekst, typ, dokument; domyślnie model lokalny
    page.goto(url + '#pismo')
    czekaj_na_start(page)
    dokad = page.locator('#dokad-pismo').inner_text()
    sprawdz('zostaje na tym urządzeniu' in dokad and 'na telefonie nie działa' in dokad, 'domyślnie model lokalny: „Pismo zostaje na tym urządzeniu”, uczciwie o telefonie')
    page.select_option('#typ-pisma', 'pozew')
    page.fill('#tekst-pisma', TEKST_PISMA)
    page.click('#dodaj-dokument')
    karta = page.locator('#dokument-dok-1')
    karta.locator('input').first.fill('Odpowiedź na wezwanie do zapłaty')
    karta.locator('select').select_option('przeciwnik')
    karta.locator('textarea').fill(TEKST_PRZECIWNIKA)
    page.wait_for_timeout(1300)
    sprawdz(page.locator('#anonimizacja-lokalnieTez').count() == 1 and not page.locator('#anonimizacja-lokalnieTez').is_checked(), 'przy modelu lokalnym anonimizacja domyślnie wyłączona, do włączenia')
    zrzut(page, f'{nazwa_okna}-pismo-lokalnie')

    # rozbiór modelem lokalnym: bez klucza, zapytanie na localhost
    page.goto(url + '#rozbior')
    page.wait_for_selector('#rozloz:has-text("Rozłóż modelem")')
    sprawdz('zostaje na tym urządzeniu' in page.locator('#dokad-rozbior').inner_text(), 'przy przycisku „Rozłóż modelem”: pismo zostaje na urządzeniu')
    zrzut(page, f'{nazwa_okna}-rozbior-lokalnie')
    page.click('#rozloz')
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta', timeout=15000)
    sprawdz(len(wyslane) == 1 and wyslane[0]['adres'].startswith('http://localhost:11434/v1/'), 'model lokalny: zapytanie poszło tylko na localhost:11434, bez klucza')

    # model zewnętrzny: wymaga klucza
    page.goto(url + '#ustawienia')
    page.wait_for_selector('#krok-ustawienia:not([hidden])')
    sprawdz(page.locator('#dostawca-modelu option').first.inner_text().startswith('Lokalnie (Ollama'), 'pierwsza opcja dostawcy: Lokalnie (Ollama)')
    page.select_option('#dostawca-modelu', 'groq')
    sprawdz(page.locator('#adres-modelu').input_value() == 'https://api.groq.com/openai/v1', 'wybór Groq podstawia adres')
    page.click('#formularz-ustawien button[type="submit"]')
    page.goto(url + '#rozbior')
    przycisk = page.locator('#rozloz')
    sprawdz('ustawieniach' in przycisk.inner_text(), 'zewnętrzny dostawca bez klucza: przycisk prowadzi do ustawień')
    przycisk.click()
    page.wait_for_selector('#krok-ustawienia:not([hidden])')
    page.fill('#klucz-modelu', 'gsk_test_atrapa')
    page.click('#formularz-ustawien button[type="submit"]')
    sprawdz('Zapisano' in page.locator('#status-ustawien').inner_text(), 'klucz zapisany lokalnie')
    sprawdz(page.evaluate("JSON.parse(localStorage.getItem('solverito.ustawienia')).klucz") == 'gsk_test_atrapa', 'klucz w localStorage urządzenia')
    zrzut(page, f'{nazwa_okna}-ustawienia', caly=True)

    page.goto(url + '#pismo')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    page.wait_for_timeout(500)
    dokad = page.locator('#dokad-pismo').inner_text()
    sprawdz('Groq' in dokad and 'po anonimizacji' in dokad, 'model zewnętrzny: nazwa dostawcy i „tekst po anonimizacji”')
    panel = page.locator('#panel-anonimizacji')
    sprawdz(not page.locator('#anonimizacja-bezAnonimizacji').is_checked(), 'przy modelu zewnętrznym anonimizacja domyślnie włączona')
    sprawdz('85010112345' in panel.inner_text(), 'panel anonimizacji pokazuje wykryty PESEL')
    sprawdz(panel.locator('label:has-text("Jan Kowalski") input').is_checked(), 'kandydat „Jan Kowalski” zaznaczony do ukrycia')
    panel.locator('summary:has-text("Podgląd tekstu po anonimizacji")').click()
    page.wait_for_selector('.podglad-tresc pre')
    podglad = page.locator('.podglad-tresc').inner_text()
    sprawdz('Kowalski' not in page.locator('.podglad-tresc pre').first.inner_text() and '[OSOBA_' in podglad and '[PESEL_1]' in podglad, 'podgląd po anonimizacji bez nazwiska i PESEL')
    zrzut(page, f'{nazwa_okna}-pismo-anonimizacja', caly=True)

    # krok 2: rozbiór modelem
    page.goto(url + '#rozbior')
    page.wait_for_selector('#rozloz:has-text("Rozłóż modelem")')
    sprawdz('Groq' in page.locator('#dokad-rozbior').inner_text(), 'przy przycisku „Rozłóż modelem”: nazwa dostawcy zewnętrznego')
    page.once('dialog', lambda d: d.accept())
    page.click('#rozloz')
    for _ in range(60):
        st = stan_sprawy(page)
        if st and (st.get('odniesienie') or {}).get('anonimizowane'):
            break
        page.wait_for_timeout(250)
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) #wezel-t2')
    sprawdz(len(wyslane) == 2 and wyslane[1]['adres'].startswith('https://api.groq.com/'), 'drugie zapytanie poszło do dostawcy zewnętrznego')
    if len(wyslane) == 2:
        cialo = wyslane[1]['cialo']
        sprawdz('Kowalski' not in cialo and '85010112345' not in cialo and 'Budimex' not in cialo, 'do modelu zewnętrznego nie trafiły nazwisko, nazwa firmy ani PESEL')
        sprawdz(wyslane[1]['naglowki'].get('authorization') == 'Bearer gsk_test_atrapa', 'klucz wysłany tylko w nagłówku do adresu modelu')
    sprawdz(page.locator('.wezel-karta').count() == 13, 'zatwierdzanie: 13 węzłów z modelu')
    sprawdz(page.locator('.wezel-karta .cytat mark').count() == 9, 'zatwierdzanie: przy węzłach cytaty z zaznaczonym fragmentem')
    sprawdz('Jan Kowalski wykonał roboty' in page.locator('#wezel-t2').inner_text() or 'Jan Kowalski wykonał roboty' in page.locator('#wezel-t2 textarea').input_value(), 'nazwisko przywrócone w widoku prawnika')
    sprawdz(page.locator('h3:has-text("Pismo przeciwnika")').count() == 1, 'węzły pogrupowane według dokumentu')
    # edycja: cel nowego ataku przez wybór z listy
    page.click('summary:has-text("Dodaj węzeł")')
    page.select_option('#nowy-rodzaj', 'atak')
    page.fill('#nowy-tresc', 'Zaprzeczenie twierdzeniu przeciwnika o braku odbioru')
    page.click('#dodaj-wezel')
    page.wait_for_selector('#wezel-n-a1')
    sprawdz(page.locator('.karta-bledow').count() == 1, 'nowy atak bez celu: walidacja zgłasza błąd')
    page.select_option('#f-n-a1-cel', 'd1')
    page.select_option('#f-n-a1-typ', 'zaprzeczenie')
    page.wait_for_timeout(200)
    sprawdz(page.locator('.karta-bledow').count() == 0, 'po wskazaniu celu z listy błąd znika')
    # usunięcie węzła
    page.once('dialog', lambda d: d.accept())
    page.click('#f-n-a1-usun')
    page.wait_for_timeout(200)
    sprawdz(page.locator('#wezel-n-a1').count() == 0, 'usunięcie węzła')
    # zatwierdzenie wszystkich
    while page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').count():
        page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').first.click()
    sprawdz('Zatwierdzone: 13 z 13' in page.locator('#licznik-zatwierdzen').inner_text(), 'wszystkie węzły zatwierdzone')
    page.locator('summary:has-text("Podgląd rozbioru (JSON)")').click()
    sprawdz('"wezly"' in page.locator('.podglad-json pre').inner_text(), 'podgląd JSON dostępny')
    stan = stan_sprawy(page)
    sprawdz(all('zatwierdz' not in json.dumps(w) for w in stan['rozbior']['wezly']), 'zatwierdzenia trzymane poza rozbiorem')
    zrzut(page, f'{nazwa_okna}-zatwierdzanie-model')

    # krok 4: wynik i pismo z podkreśleniami
    page.click('button:has-text("Przelicz wynik")')
    page.wait_for_selector('#krok-wynik:not([hidden]) .usterka-karta')
    stan = stan_sprawy(page)
    kody = sorted(u['kod'] for u in stan['wynik']['usterki'])
    sprawdz('fakt_bez_oparcia' in kody, f'wynik z modelu ma usterkę „fakt bez oparcia” ({kody})')
    sprawdz(page.locator('.usterka-karta .poprawka:has-text("Propozycja poprawki")').count() >= 1, 'propozycja poprawki pod opisem usterki')
    sprawdz(page.locator('.usterka-karta .poprawka').count() == sum(1 for u in stan['wynik']['usterki'] if u.get('poprawka')), 'bez pola poprawka nic się nie pokazuje')
    if nazwa_okna == 'telefon':
        page.click('#zakladka-pismo')
        podglad = page.locator('#panel-wyniku .pismo-tekst')
    else:
        podglad = page.locator('#boczny-podglad .pismo-tekst')
        sprawdz(page.locator('#boczny-podglad').is_visible(), 'szeroki ekran: pismo w panelu obok wyniku')
    page.wait_for_timeout(200)
    sprawdz(podglad.locator('mark.pk').count() >= 8, 'pismo z podkreśleniami fragmentów')
    sprawdz('Jan Kowalski' in podglad.inner_text(), 'tekst pisma z przywróconym nazwiskiem')
    sprawdz(podglad.locator('mark.pk-otwarty, mark.pk-upada').count() >= 1, 'kolor podkreślenia według stanu węzła')
    zrzut(page, f'{nazwa_okna}-wynik-pismo')
    podglad.locator('mark.pk').first.click()
    page.wait_for_selector('#arkusz:not([hidden])')
    zrzut(page, f'{nazwa_okna}-wynik-arkusz')
    page.locator('#arkusz button:has-text("Przejdź do węzła")').first.click()
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta.wyrozniony')
    sprawdz(True, 'dotknięcie podkreślenia prowadzi do węzła')

    # formalne na atrapie
    page.goto(url + '#formalne')
    page.wait_for_selector('#metryka-wps')
    sprawdz(page.locator('#metryka-data_doreczenia').count() == 0, 'formularz metryki tylko z polami dla typu „pozew”')
    page.click('#sprawdz-formalne')
    page.wait_for_selector('#wynik-formalny li.usterka')
    page.fill('#metryka-wps', '100000')
    page.select_option('#metryka-tryb', 'zwykły')
    page.click('#sprawdz-formalne')
    page.wait_for_selector('#wynik-formalny dl.wyliczenia')
    sprawdz('5000 zł' in page.locator('#wynik-formalny').inner_text(), 'wynik kontroli formalnej z wyliczeniem')
    zrzut(page, f'{nazwa_okna}-formalne', caly=True)

    # brzmienie na dzień na atrapie
    page.goto(url + '#przepisy')
    page.wait_for_selector('#krok-przepisy:not([hidden])')
    sprawdz(page.locator('#na-dzien-zdarzenia').is_enabled(), 'data zdarzenia dostępna z modułem na-dzien')
    sprawdz(page.locator('#tekst-powolan').input_value().startswith('Sąd Okręgowy'), 'kontrola powołań startuje z tekstem pisma')
    page.fill('#artykul', '647')
    page.click('#pobierz-brzmienie')
    page.wait_for_selector('#brzmienie .tekst-przepisu')
    sprawdz('Brzmienie z atrapy' in page.locator('#brzmienie').inner_text(), 'brzmienie na dzień (atrapa)')

    # raport: plik Markdown
    page.goto(url + '#raport')
    page.wait_for_selector('#raport-dokument')
    with page.expect_download() as pobranie:
        page.click('#pobierz-raport')
    sciezka = pobranie.value.path()
    md = Path(sciezka).read_text(encoding='utf-8')
    sprawdz(md.startswith('# Raport Solverito') and 'nie poradą prawną' in md, 'raport Markdown z zastrzeżeniem')
    sprawdz('## Reguły niezweryfikowane z przepisem' in md and 'Wykonawcy należy się wynagrodzenie' in md, 'raport wymienia regułę niezweryfikowaną')
    sprawdz('## Założenia' in md and '## Kontrola formalna' in md, 'raport ma założenia i kontrolę formalną')
    sprawdz('  Propozycja poprawki: Wskaż dowód' in md, 'raport Markdown: „Propozycja poprawki”')
    zrzut(page, f'{nazwa_okna}-raport', caly=True)

    # nowa sprawa czyści dane
    page.goto(url + '#ustawienia')
    page.once('dialog', lambda d: d.accept())
    page.click('#usun-dane')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    page.wait_for_timeout(300)
    stan = stan_sprawy(page)
    sprawdz(stan and not stan['tekst'] and not stan['rozbior'], '„Nowa sprawa” czyści dane sprawy')
    sprawdz(page.evaluate("JSON.parse(localStorage.getItem('solverito.ustawienia')).klucz") == 'gsk_test_atrapa', 'klucz zostaje po nowej sprawie')
    sprawdz(not dziennik, f'brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 3. API Sejmu na żywo

def obsluga_sejmu(pamiec):
    pamiec.mkdir(parents=True, exist_ok=True)

    def obsluz(route, request):
        klucz = hashlib.sha1(request.url.encode()).hexdigest()
        plik = pamiec / klucz
        meta = pamiec / f'{klucz}.json'
        if not meta.exists():
            kod, typ = '000', 'application/octet-stream'
            for proba in range(4):
                time.sleep(0.8 + 3 * proba)
                wyj = subprocess.run(['curl', '-s', '-L', '--max-time', '90', '-o', str(plik), '-w', '%{http_code} %{content_type}', request.url], capture_output=True, text=True)
                kod, _, typ = wyj.stdout.partition(' ')
                if kod not in ('503', '429', '000'):
                    break
            meta.write_text(json.dumps({'kod': int(kod or 0), 'typ': typ or 'application/octet-stream'}))
        m = json.loads(meta.read_text())
        if m['kod'] in (0, 503, 429):
            meta.unlink()  # nie zapamiętujemy chwilowych błędów
        route.fulfill(status=m['kod'] or 503, headers={'content-type': m['typ'], 'access-control-allow-origin': '*'}, body=plik.read_bytes() if plik.exists() else b'')
    return obsluz


def test_sejm(przegladarka, url, pamiec):
    print('\nKontrola powołań, API Sejmu na żywo (przez curl, z pamięcią na dysku)')
    ctx = przegladarka.new_context(viewport=TELEFON, service_workers='block')
    ctx.route('https://api.sejm.gov.pl/**', obsluga_sejmu(pamiec))
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)
    page.goto(url + '#przepisy')
    czekaj_na_start(page)
    page.fill('#tekst-powolan', 'Na podstawie art. 647 k.c. oraz art. 6471 k.c. wnoszę o zapłatę.')
    page.fill('#na-dzien', '2026-12-04')
    page.click('#sprawdz-powolania')
    page.wait_for_function('document.querySelector("#status-powolan").textContent.startsWith("Powołań") || document.querySelector("#status-powolan").classList.contains("blad")', timeout=300000)
    status = page.locator('#status-powolan').inner_text()
    print(f'        {status}')
    sprawdz(status.startswith('Powołań artykułów: 2'), 'kontrola powołań znalazła 2 powołania')
    tekst = page.locator('#usterki-powolan').inner_text()
    sprawdz('6471' in tekst, 'zgłoszony artykuł 6471 (zgubiony indeks górny)')
    zrzut(page, 'telefon-przepisy', caly=True)
    page.select_option('#akt', 'DU/1964/93')
    page.fill('#artykul', '647')
    page.click('#pobierz-artykul')
    page.wait_for_selector('#przepis .tekst-przepisu, #przepis .blad', timeout=120000)
    sprawdz('roboty budowlane' in page.locator('#przepis').inner_text(), 'jeden artykuł: art. 647 k.c. z API Sejmu')
    sprawdz(not dziennik, f'brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 4. PWA i offline

def test_pwa(przegladarka, url):
    print('\nInstalowalność i praca offline')
    ctx = przegladarka.new_context(viewport=TELEFON)
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)
    page.goto(url)
    czekaj_na_start(page)
    manifest = page.evaluate('''async () => {
        const href = document.querySelector('link[rel=manifest]').href;
        const m = await (await fetch(href)).json();
        const ikony = await Promise.all(m.icons.map(async (i) => ({ ...i, status: (await fetch(new URL(i.src, href))).status })));
        return { ...m, ikony };
    }''')
    sprawdz(manifest['name'] == 'Solverito' and manifest['lang'] == 'pl' and manifest['display'] == 'standalone', 'manifest: nazwa, język, tryb samodzielny')
    sprawdz(manifest['start_url'] == './' and manifest['scope'] == './', 'manifest: ścieżki względne')
    sprawdz(all(i['status'] == 200 for i in manifest['ikony']), 'manifest: wszystkie ikony się ładują')
    sprawdz(any(i.get('purpose') == 'maskable' for i in manifest['ikony']) and any(i['sizes'] == '512x512' for i in manifest['ikony']), 'manifest: ikona maskowalna i 512 px')
    page.evaluate('navigator.serviceWorker.ready')
    page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=15000)
    sprawdz(True, 'service worker zarejestrowany i kontroluje stronę')
    page.wait_for_function('''async () => !!(await caches.match('vendor/clingo-wasm/clingo.wasm')) && !!(await caches.match('przyklady/pozew.json'))''', timeout=30000)
    sprawdz(True, 'pamięć: solver (clingo.wasm) i przykłady zapamiętane')
    wersja = page.evaluate('''() => new Promise((ok) => { const k = new MessageChannel(); k.port1.onmessage = (e) => ok(e.data.wersja); navigator.serviceWorker.controller.postMessage({ typ: 'wersja' }, [k.port2]); })''')
    sprawdz(bool(wersja), f'service worker odpowiada wersją {wersja}')

    ctx.set_offline(True)
    page.reload()
    czekaj_na_start(page)
    sprawdz(page.locator('#offline').is_visible(), 'offline: strona się ładuje i pokazuje pasek braku sieci')
    page.goto(url + '#rozbior')
    page.click('button[data-plik="pozew.json"]')
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta')
    page.goto(url + '#wynik')
    page.wait_for_selector('#krok-wynik:not([hidden]) .lista-zadan .stan', timeout=20000)
    stan = stan_sprawy(page)
    sprawdz(stan['wynik']['poprawny'] and stan['wynik']['stany'] == wynik_z_node('pozew.json')['stany'], 'offline: solver liczy wynik w przeglądarce')
    zrzut(page, 'telefon-offline-wynik')
    ctx.set_offline(False)
    # offline brakujące moduły opcjonalne kończą się ERR_FAILED (nie ma ich ani w sieci, ani w pamięci)
    bledy = [d for d in dziennik if 'ERR_INTERNET_DISCONNECTED' not in d and 'ERR_FAILED' not in d and 'Failed to fetch' not in d]
    sprawdz(not bledy, f'brak błędów w konsoli {bledy[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 5. dostępność

SKRYPT_DOSTEPNOSCI = '''() => {
  const widoczny = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden'; };
  const male = [];
  for (const e of document.querySelectorAll('button, a.przycisk, .nawigacja a, select, input:not([type=checkbox]):not([type=radio]):not([type=file]), summary, .wybor-pole, .segment-radio')) {
    if (!widoczny(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5) male.push(`${e.tagName.toLowerCase()}.${e.className} "${(e.textContent || '').trim().slice(0, 30)}" ${Math.round(r.height)}px`);
  }
  const rgb = (s) => {
    const m = s.match(/[\\d.]+/g).map(Number);
    if (s.startsWith('color(')) return { r: m[0] * 255, g: m[1] * 255, b: m[2] * 255, a: m[3] ?? 1 };  // color-mix daje color(srgb 0..1)
    return { r: m[0], g: m[1], b: m[2], a: m[3] ?? 1 };
  };
  const lum = ({ r, g, b }) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const tlo = (e) => { while (e) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.a > 0.9) return c; e = e.parentElement; } return { r: 255, g: 255, b: 255 }; };
  const slabe = [];
  for (const e of document.querySelectorAll('main *, .nawigacja *, .naglowek *')) {
    if (!widoczny(e) || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const s = getComputedStyle(e);
    if (parseFloat(s.opacity) < 1 || e.closest('[disabled], :disabled')) continue;
    const a = lum(rgb(s.color)); const b = lum(tlo(e));
    const k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const duzy = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    if (k < (duzy ? 3 : 4.5)) slabe.push(`${e.tagName.toLowerCase()}.${e.className} "${e.textContent.trim().slice(0, 30)}" ${k.toFixed(2)}`);
  }
  return { male: [...new Set(male)].slice(0, 12), slabe: [...new Set(slabe)].slice(0, 12) };
}'''


def test_dostepnosci(przegladarka, url):
    print('\nCele dotyku i kontrast')
    for schemat in ('light', 'dark'):
        ctx = przegladarka.new_context(viewport=TELEFON, service_workers='block', color_scheme=schemat)
        page = ctx.new_page()
        page.goto(url + '#rozbior')
        czekaj_na_start(page)
        page.click('button[data-plik="apelacja.json"]')
        page.wait_for_selector('.wezel-karta')
        for krok in ('zatwierdzanie', 'wynik', 'pismo', 'ustawienia'):
            page.goto(url + f'#{krok}')
            page.wait_for_timeout(400)
            if krok == 'wynik':
                page.wait_for_selector('.usterka-karta')
                page.locator('.usterka-karta summary').first.click()
            w = page.evaluate(SKRYPT_DOSTEPNOSCI)
            sprawdz(not w['male'], f'{schemat}, {krok}: cele dotyku co najmniej 44 px {w["male"]}')
            sprawdz(not w['slabe'], f'{schemat}, {krok}: kontrast tekstu AA {w["slabe"]}')
            if krok == 'wynik' and schemat == 'dark':
                zrzut(page, 'telefon-ciemny-wynik')
        ctx.close()


def main():
    global ZRZUTY
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('adres', nargs='?', default='http://localhost:8771/')
    p.add_argument('--zrzuty', help='katalog na zrzuty ekranu')
    p.add_argument('--bez-sejmu', action='store_true', help='pomiń test na żywym API Sejmu')
    p.add_argument('--pamiec-sejmu', default='/tmp/solverito-sejm-pamiec', help='katalog na zapamiętane odpowiedzi API Sejmu')
    a = p.parse_args()
    url = a.adres if a.adres.endswith('/') else a.adres + '/'
    if a.zrzuty:
        ZRZUTY = Path(a.zrzuty)
        ZRZUTY.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        przegladarka = pw.chromium.launch()
        for okno, nazwa in ((TELEFON, 'telefon'), (EKRAN, 'ekran')):
            test_przyklady(przegladarka, url, okno, nazwa)
            test_model(przegladarka, url, okno, nazwa)
        test_dostepnosci(przegladarka, url)
        test_pwa(przegladarka, url)
        if not a.bez_sejmu:
            test_sejm(przegladarka, url, Path(a.pamiec_sejmu))
        przegladarka.close()
    print(f'\n{"Wszystko w porządku." if not BLEDY else f"Błędów: {len(BLEDY)}"}')
    for b in BLEDY:
        print(f'  - {b}')
    sys.exit(1 if BLEDY else 0)


if __name__ == '__main__':
    main()
