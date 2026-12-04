#!/usr/bin/env python3
"""Test aplikacji Solverito w prawdziwej przeglądarce (Playwright, Chromium), na prawdziwych modułach.

Użycie:
  cd <repozytorium> && PORT=8772 node narzedzia/serwer.js &
  python3 narzedzia/test-aplikacji.py http://localhost:8772/ [--zrzuty KATALOG] [--bez-sejmu] [--pamiec-sejmu KATALOG]

Podstawiana jest wyłącznie sieć:
  - odpowiedź modelu językowego pod http://localhost:11434 (Ollama) i https://api.groq.com (prawdziwego modelu
    w teście nie ma); odpowiedź jest zbudowana tak jak w test/rozbior-rozbierz.test.js: rozbiór z
    przyklady/apelacja.json z cytatami z test/fixtures/rozbior/;
  - API Sejmu: zapytania przeglądarki idą przez curl do prawdziwego API, odpowiedzi są zapamiętywane na dysku.
Wszystkie moduły (silnik, biblioteka, rozbior/, formalne/, prawo/) są prawdziwe.

Co sprawdza:
  1. Przykłady z przyklady/indeks.json przy oknie 390x844 i 1280x800: wczytanie, zatwierdzanie, wynik zgodny
     z silnikiem w Node (poziomy 1-3), dotknięcie usterki, źródło przepisu, scenariusze, drzewo, raport.
  2. Bibliotekę: lista podstaw ze źródłami, zatwierdzenie lokalne, jego wpływ na wynik i raport, cofnięcie.
  3. Ścieżkę „tekst -> model -> zatwierdzanie -> wynik” przez prawdziwe rozbierzPismo: model lokalny bez klucza,
     model zewnętrzny z kluczem i anonimizacją całej sprawy jedną mapą (do modelu nie trafia nazwisko, PESEL itd.),
     przywrócenie danych, cytaty przypięte do oryginałów, wynik jak w Node; porównanie „solver kontra sam model”;
     kontrole formalne; raport Markdown.
  4. Cele dotyku (44 px) i kontrast (AA) w trybie jasnym i ciemnym; typy pism bez powtórzeń.
  5. Instalowalność i pracę offline: manifest, service worker, wszystkie pliki z web/pliki.json w pamięci,
     po odcięciu sieci strona, solver z biblioteką i przykłady działają.
  6. Kontrolę powołań, jeden artykuł i brzmienie na dzień na żywym API Sejmu.
"""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

KORZEN = Path(__file__).resolve().parent.parent
BLEDY = []
ZRZUTY = None
TELEFON = {'width': 390, 'height': 844}
EKRAN = {'width': 1280, 'height': 800}

MODELE_ATRAPY = ['openai/gpt-oss-120b', 'SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M', 'mistral-large-latest']
APELACJA = (KORZEN / 'test/fixtures/rozbior/apelacja.txt').read_text(encoding='utf-8')
WYROK = (KORZEN / 'test/fixtures/rozbior/wyrok.txt').read_text(encoding='utf-8')
# dane z fixture, które nie mogą trafić do modelu zewnętrznego (jak w test/rozbior-rozbierz.test.js)
DANE_WRAZLIWE = ['Kowalski', 'Budex', '44051401359', '123-456-32-18', 'Długa 12', '50-001', 'I C 1234/25']
# cytaty, którymi model przypiąłby węzły przyklady/apelacja.json do tekstów fixture (z test/rozbior-rozbierz.test.js)
CYTATY = {
    'w-roz': 'Sąd Rejonowy oddala powództwo',
    'w-r1': 'Wynagrodzenie za roboty nie jest wymagalne przed ich odbiorem',
    'w-p1': 'roboty nie zostały odebrane',
    'w-t1': 'strony nie podpisały protokołu odbioru robót',
    'w-r2': 'powód musi wykazać wysokość dochodzonego wynagrodzenia',
    'w-p2': 'wysokość roszczenia nie została wykazana',
    'w-t2': 'Powód nie przedstawił kosztorysu powykonawczego',
    'a-z1': 'wnoszę o zmianę wyroku i zasądzenie od pozwanego dochodzonej kwoty',
    'a-a1': 'sąd pominął protokół odbioru złożony do akt',
    'a-t1': 'Protokół odbioru podpisany przez Jana Kowalskiego i prezesa Budex sp. z o.o. został złożony jako załącznik do pozwu',
    'a-o1': 'Dowód: załącznik nr 4 do pozwu',
    'a-oc1': 'Pozwany kwestionował, że dokument ten jest protokołem odbioru końcowego',
}
ZNACZNIK = r'\[[A-Z][A-Z_]*_\d+(?:/\d+)?\]'


def sprawdz(warunek, opis):
    if warunek:
        print(f'  ok    {opis}')
    else:
        print(f'  BŁĄD  {opis}')
        BLEDY.append(opis)


def zrzut(page, nazwa, caly=False):
    if ZRZUTY:
        page.screenshot(path=str(ZRZUTY / f'{nazwa}.png'), full_page=caly)


# Moduły ładowane przez web/moduly.js, których plików jeszcze nie ma w repozytorium (powstają równolegle).
# Aplikacja pokazuje je jako niedostępne; ich 404 w konsoli jest oczekiwane.
SCIEZKI_MODULOW = re.findall(r"sciezka:\s*'([^']+)'", (KORZEN / 'web/moduly.js').read_text(encoding='utf-8'))
BRAKUJACE_MODULY = [p for p in SCIEZKI_MODULOW if not (KORZEN / p).exists()]


def sluchaj_konsoli(page, dziennik):
    # okna potwierdzeń przyjmujemy zawsze (zastąpienie rozbioru, usunięcie węzła, nowa sprawa)
    page.on('dialog', lambda d: d.accept())
    oczekiwane = [0]

    def na_odpowiedz(r):
        if r.status == 404 and any(r.url.endswith('/' + m) for m in BRAKUJACE_MODULY):
            oczekiwane[0] += 1
    page.on('response', na_odpowiedz)
    # offline brakujący moduł kończy się błędem sieci (nie ma go ani w sieci, ani w pamięci)
    page.on('requestfailed', lambda r: oczekiwane.__setitem__(0, oczekiwane[0] + 1) if any(r.url.endswith('/' + m) for m in BRAKUJACE_MODULY) else None)

    def na_konsole(m):
        if m.type == 'error':
            if ('404' in m.text or 'ERR_FAILED' in m.text) and oczekiwane[0] > 0:
                oczekiwane[0] -= 1
                return
            dziennik.append(m.text)
    page.on('console', na_konsole)
    page.on('pageerror', lambda e: dziennik.append(f'pageerror: {e}'))


def czekaj_na_start(page):
    page.wait_for_selector('body.gotowe', timeout=20000)


def stan_sprawy(page):
    """Pismo bieżące z zapisu w IndexedDB; cała sprawa w polu _sprawa."""
    return page.evaluate('''() => new Promise((ok) => {
        const z = indexedDB.open('solverito', 1);
        z.onsuccess = () => {
            const t = z.result.transaction('sprawy', 'readonly').objectStore('sprawy').get('biezaca');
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


def wynik_z_node(rozbior, zatwierdzone=()):
    """Wynik silnika (poziomy 1-3, biblioteka z dysku) w Node; `zatwierdzone`: podstawy ze statusem „zweryfikowana”."""
    if isinstance(rozbior, str):
        rozbior = json.loads((KORZEN / 'przyklady' / rozbior).read_text(encoding='utf-8'))
    kod = (
        f"import {{ sprawdzPismo, wczytajZasoby }} from {json.dumps((KORZEN / 'silnik' / 'node.js').as_uri())};"
        "let dane = ''; for await (const k of process.stdin) dane += k;"
        "const { rozbior, zatwierdzone } = JSON.parse(dane);"
        "const { biblioteka } = await wczytajZasoby();"
        "for (const id of zatwierdzone) if (biblioteka.podstawy[id]) biblioteka.podstawy[id].status = 'zweryfikowana';"
        "const w = await sprawdzPismo(rozbior, { biblioteka });"
        "console.log(JSON.stringify({ poprawny: w.poprawny, stany: w.stany, poziomy: w.poziomy,"
        " usterki: w.usterki.map((u) => `${u.kod}:${(u.wezly ?? []).join(',')}`).sort(),"
        " niezatwierdzone: w.usterki.filter((u) => u.oparte_na_niezweryfikowanej).length,"
        " scenariusze: (w.scenariusze ?? []).map((s) => `${s.zarzut}:${s.skutek}:${s.uprzedzony}`).sort(), zalozenia: w.zalozenia.length }));"
    )
    # plik zamiast --input-type: wątek clingo dziedziczy flagi node
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as f:
        f.write(kod)
    try:
        wyj = subprocess.run(['node', f.name], input=json.dumps({'rozbior': rozbior, 'zatwierdzone': list(zatwierdzone)}), capture_output=True, text=True, check=True)
    finally:
        Path(f.name).unlink(missing_ok=True)
    return json.loads(wyj.stdout)


def kody(wynik):
    return sorted(f"{u['kod']}:{','.join(u.get('wezly') or [])}" for u in wynik['usterki'])


def scen(wynik):
    return sorted(f"{s['zarzut']}:{s['skutek']}:{'true' if s['uprzedzony'] else 'false'}" for s in wynik.get('scenariusze') or [])


def porownaj_z_node(nazwa, w, oczekiwany):
    sprawdz(w['poprawny'] == oczekiwany['poprawny'], f'{nazwa}: solver w przeglądarce i w Node zgodni co do poprawności rozbioru')
    if not w['poprawny']:
        return
    sprawdz(w['stany'] == oczekiwany['stany'], f'{nazwa}: stany żądań jak w Node {oczekiwany["stany"]}')
    sprawdz(kody(w) == oczekiwany['usterki'], f'{nazwa}: {len(oczekiwany["usterki"])} usterek jak w Node (jest {len(w["usterki"])})')
    sprawdz(w.get('poziomy') == oczekiwany['poziomy'], f'{nazwa}: poziomy {oczekiwany["poziomy"]}')
    sprawdz(scen(w) == [s.replace('True', 'true').replace('False', 'false') for s in oczekiwany['scenariusze']], f'{nazwa}: {len(oczekiwany["scenariusze"])} scenariuszy jak w Node')


def wczytaj_przyklad(page, url, plik):
    page.goto(url + '#rozbior')
    page.wait_for_selector(f'button[data-plik="{plik}"]')
    page.click(f'button[data-plik="{plik}"]')
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta')


def przelicz(page):
    page.click('button:has-text("Przelicz wynik")')
    page.wait_for_selector('#krok-wynik:not([hidden])')
    page.wait_for_function('document.querySelector("#status-wyniku")?.textContent.startsWith("Przeliczono")', timeout=30000)
    return stan_sprawy(page)


# ---------------------------------------------------------------- 1. przykłady

def test_przyklady(przegladarka, url, okno, nazwa_okna):
    print(f'\nPrzykłady, okno {nazwa_okna}')
    indeks = json.loads((KORZEN / 'przyklady/indeks.json').read_text(encoding='utf-8'))
    ctx = przegladarka.new_context(viewport=okno, service_workers='block')
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)
    page.goto(url + '#rozbior')
    czekaj_na_start(page)
    sprawdz(page.locator('button[data-plik]').count() == len(indeks), f'lista przykładów: {len(indeks)} pozycji z przyklady/indeks.json')
    naglowki = page.locator('.grupa-przykladow > h4').all_inner_texts()
    sprawdz(len(naglowki) == len({p['procedura'] for p in indeks}) and any('cywilne' in n for n in naglowki) and any('karne' in n for n in naglowki), f'przykłady pogrupowane według procedury {naglowki}')
    zrzut(page, f'{nazwa_okna}-przyklady', caly=True)

    szczegolowe = ['apelacja.json', 'pozew.json', 'odpowiedz-na-pozew.json']
    pozostale = [p['plik'] for p in indeks if p['plik'] not in szczegolowe] if nazwa_okna == 'telefon' else []
    for plik in szczegolowe + pozostale:
        rozbior = json.loads((KORZEN / 'przyklady' / plik).read_text(encoding='utf-8'))
        n = len(rozbior['wezly'])
        wczytaj_przyklad(page, url, plik)
        sprawdz(page.locator('.wezel-karta').count() == n, f'{plik}: {n} kart węzłów')
        if plik in szczegolowe:
            for _ in range(2):
                page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').first.click()
            sprawdz(f'Zatwierdzone: 2 z {n}' in page.locator('#licznik-zatwierdzen').inner_text(), f'{plik}: licznik pokazuje 2 z {n}')
        stan = przelicz(page)
        w = stan['wynik']
        porownaj_z_node(plik, w, wynik_z_node(stan['rozbior']))
        if plik not in szczegolowe or not w['poprawny']:
            continue
        sprawdz(page.locator('.lista-zadan .stan').count() == len(w['stany']), f'{plik}: każde żądanie ma znaczek stanu')
        sprawdz(page.locator('.usterka-karta').count() == len(w['usterki']), f'{plik}: wszystkie usterki na liście')
        poziomy_na_ekranie = sorted(page.locator('.usterka-karta .poziom').all_inner_texts())
        sprawdz(poziomy_na_ekranie == sorted(f"poziom {u.get('poziom', 1)}" for u in w['usterki']), f'{plik}: poziom przy każdej usterce {sorted(set(poziomy_na_ekranie))}')
        sprawdz(page.locator('.usterka-karta .poprawka').count() == sum(1 for u in w['usterki'] if u.get('poprawka')), f'{plik}: propozycja poprawki przy usterkach, które ją mają')
        niezatw = sum(1 for u in w['usterki'] if u.get('oparte_na_niezweryfikowanej'))
        sprawdz(page.locator('.usterka-karta .znacznik-niezw').count() == niezatw, f'{plik}: {niezatw} usterek oznaczonych „oparte na niezatwierdzonej regule”')
        # dotknięcie usterki pokazuje węzeł
        page.locator('.usterka-karta summary').first.click()
        page.wait_for_selector('.usterka-karta[open] .szczegoly')
        sprawdz(page.locator('.usterka-karta[open] .wezel-w-usterce').count() >= 1, f'{plik}: rozwinięta usterka pokazuje węzeł')
        id_wezla = w['usterki'][0]['wezly'][0]
        page.locator('.usterka-karta[open] button:has-text("Przejdź do węzła")').first.click()
        page.wait_for_selector(f'#krok-zatwierdzanie:not([hidden]) #wezel-{id_wezla}')
        page.wait_for_timeout(300)
        widoczny = page.evaluate(f'''() => {{ const r = document.getElementById('wezel-{id_wezla}').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }}''')
        sprawdz(widoczny, f'{plik}: „Przejdź do węzła” przewija do węzła {id_wezla}')
        page.go_back()
        page.wait_for_selector('#krok-wynik:not([hidden]) .lista-zadan li')
        # źródło przepisu z cytatem przy usterce, która je ma
        ze_zrodlem = next((i for i, u in enumerate(w['usterki']) if u.get('zrodlo')), None)
        if ze_zrodlem is not None:
            karta = page.locator('.usterka-karta').nth(ze_zrodlem)
            karta.locator('summary').first.click()
            karta.locator('.zrodla').first.wait_for()
            sprawdz(karta.locator('.zrodla .zrodlo-przepisu blockquote').count() >= 1 and 'art.' in karta.locator('.zrodla').inner_text(), f'{plik}: źródło przepisu z cytatem przy usterce')
            sprawdz(karta.locator('.zrodla a[href^="https://api.sejm.gov.pl/"]').count() >= 1, f'{plik}: adres tekstu jednolitego przy źródle')
            if plik == 'pozew.json':
                karta.scroll_into_view_if_needed()
                zrzut(page, f'{nazwa_okna}-wynik-zrodlo')
        # scenariusze
        if w.get('scenariusze'):
            page.click('#zakladka-scenariusze')
            sprawdz(page.locator('.scenariusz').count() == len(w['scenariusze']), f'{plik}: {len(w["scenariusze"])} scenariuszy na ekranie')
            teksty = ' '.join(page.locator('.scenariusz summary').all_inner_texts())
            sprawdz(any(e in teksty for e in ('żądanie upada', 'zależy od oceny', 'żądanie nie upada')) and ('pismo nie uprzedza' in teksty or 'pismo uprzedza' in teksty), f'{plik}: scenariusze pokazują skutek i uprzedzenie')
            page.locator('.scenariusz summary').first.click()
            sprawdz(page.locator('.scenariusz[open] .zrodla').count() >= 1, f'{plik}: scenariusz ma źródło przepisu')
            if plik == 'pozew.json':
                zrzut(page, f'{nazwa_okna}-wynik-scenariusze')
        # drzewo i założenia
        page.click('#zakladka-drzewo')
        sprawdz(page.locator('.drzewo .wezel-drzewa').count() >= 1, f'{plik}: drzewo argumentu')
        page.locator('.drzewo .wezel-drzewa').first.click()
        sprawdz(page.locator('#arkusz:not([hidden]) button:has-text("Przejdź do węzła")').count() == 1, f'{plik}: dotknięcie węzła w drzewie otwiera panel')
        page.click('#arkusz-zamknij')
        page.click('#zakladka-zalozenia')
        sprawdz(page.locator('#panel-wyniku').inner_text().strip() != '', f'{plik}: zakładka założeń')
        # raport
        page.goto(url + '#raport')
        page.wait_for_selector('#raport-dokument')
        raport = page.locator('#raport-dokument').inner_text()
        sprawdz('pomocą dla prawnika' in raport and 'Reguły niezweryfikowane' in raport and 'Założenia' in raport, f'{plik}: raport ma zastrzeżenie, reguły niezweryfikowane i założenia')
        if plik == 'pozew.json':
            sprawdz('Biblioteka podstaw prawnych' in raport and 'NIEZATWIERDZONA' in raport and 'Scenariusze' in raport and 'Propozycja poprawki' in raport, f'{plik}: raport ma bibliotekę (niezatwierdzona), scenariusze i poprawki')
    # nowe pola schematu na ekranie zatwierdzania (pozew ma osoby, daty i wzorzec)
    wczytaj_przyklad(page, url, 'pozew.json')
    page.locator('#f-dane-pisma summary').click()
    sprawdz(page.locator('#f-osoba-0-nazwa').count() == 1 and page.locator('#f-pismo-data').count() == 1, 'zatwierdzanie: dane pisma (data wniesienia) i lista osób')
    page.locator('#f-p-r1-dodatkowe summary').first.click()
    sprawdz(page.locator('#f-p-r1-wzorzec').input_value() == 'wynagrodzenie_roboty_budowlane', 'zatwierdzanie: wzorzec reguły wybierany z listy podstaw biblioteki')
    page.locator('#f-p-r1-zobowiazany > summary').click()
    sprawdz(page.locator('#f-p-r1-zobowiazany input[type=checkbox]:checked').count() >= 1, 'zatwierdzanie: zobowiązany wybierany z listy osób')
    page.locator('#f-p-z1-dodatkowe summary').first.click()
    sprawdz(page.locator('#f-p-z1-wniosek option').count() == 4 and page.locator('#f-p-z1-data_wymagalnosci').get_attribute('type') == 'date', 'zatwierdzanie: wniosek z listy zamkniętej, daty jako pola dat')
    page.locator('#f-p-p1-dodatkowe summary').first.click()
    page.locator('#f-p-p1-odpowiada > summary').click()
    sprawdz(page.locator('#f-p-p1-odpowiada input[type=checkbox]').count() >= 4, 'zatwierdzanie: „odpowiada” z przesłanek wzorca reguły')
    zrzut(page, f'{nazwa_okna}-zatwierdzanie-nowe-pola')
    sprawdz(not dziennik, f'przykłady: brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 2. biblioteka

def test_biblioteka(przegladarka, url, okno, nazwa_okna):
    print(f'\nBiblioteka podstaw prawnych, okno {nazwa_okna}')
    indeks = json.loads((KORZEN / 'biblioteka/indeks.json').read_text(encoding='utf-8'))['podstawy']
    ctx = przegladarka.new_context(viewport=okno, service_workers='block')
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)
    page.goto(url + '#biblioteka')
    czekaj_na_start(page)
    page.wait_for_selector('.podstawa')
    sprawdz(page.locator('.podstawa').count() == len(indeks), f'biblioteka: {len(indeks)} podstawy')
    pid = 'wynagrodzenie_roboty_budowlane'
    karta = page.locator(f'#podstawa-{pid}')
    sprawdz('niezatwierdzona' in karta.locator('.wezel-naglowek').first.inner_text(), 'biblioteka: podstawa ma status „niezatwierdzona”')
    for nazwa in ('Przesłanki', 'Zarzuty przeciwnika', 'Źródła'):
        karta.locator(f'summary:has-text("{nazwa}")').first.click()
    plik = json.loads((KORZEN / 'biblioteka/wynagrodzenie-roboty-budowlane.json').read_text(encoding='utf-8'))
    tekst = karta.inner_text()
    sprawdz(all(p['tresc'][:40] in tekst for p in plik['przeslanki']), 'biblioteka: wszystkie przesłanki podstawy')
    sprawdz(all(z['nazwa'] in tekst for z in plik['zarzuty']), 'biblioteka: wszystkie zarzuty podstawy')
    zr = plik['zrodla']['kc_647']
    sprawdz(zr['fragment'][:60] in tekst and zr['tekst_jednolity'] in tekst and f"strona {zr['strona']}" in tekst, 'biblioteka: źródło z cytatem przepisu, tekstem jednolitym i stroną')
    sprawdz(karta.locator(f'a[href="{zr["adres"]}"]').count() >= 1, 'biblioteka: adres tekstu jednolitego jako odsyłacz')
    zrzut(page, f'{nazwa_okna}-biblioteka', caly=True)

    # wynik przed zatwierdzeniem
    wczytaj_przyklad(page, url, 'pozew.json')
    stan = przelicz(page)
    przed = stan['wynik']
    sprawdz(any(u.get('oparte_na_niezweryfikowanej') for u in przed['usterki']), 'przed zatwierdzeniem: usterki oparte na niezatwierdzonej podstawie')

    # zatwierdzenie lokalne
    page.goto(url + '#biblioteka')
    page.wait_for_selector(f'#zatwierdz-{pid}')
    page.click(f'#zatwierdz-{pid}')
    page.wait_for_selector(f'#podstawa-{pid}.zatwierdzona')
    sprawdz(page.evaluate("Object.keys(JSON.parse(localStorage.getItem('solverito.biblioteka')))") == [pid], 'zatwierdzenie zapisane na urządzeniu')
    page.goto(url + '#wynik')
    page.wait_for_function('document.querySelector("#status-wyniku")?.textContent.startsWith("Przeliczono")', timeout=30000)
    po = stan_sprawy(page)['wynik']
    oczekiwany = wynik_z_node(stan['rozbior'], zatwierdzone=[pid])
    porownaj_z_node('pozew po zatwierdzeniu podstawy', po, oczekiwany)
    sprawdz(sum(1 for u in po['usterki'] if u.get('oparte_na_niezweryfikowanej')) == oczekiwany['niezatwierdzone'] == 0, 'po zatwierdzeniu: żadna usterka nie jest oznaczona jako oparta na niezatwierdzonej regule')
    sprawdz(page.locator('.znacznik-niezw').count() == 0, 'po zatwierdzeniu: znaczek znika z ekranu wyniku')
    page.goto(url + '#raport')
    page.wait_for_selector('#raport-dokument')
    sprawdz('zatwierdzona przez prawnika na tym urządzeniu' in page.locator('#raport-dokument').inner_text(), 'zatwierdzenie podstawy widoczne w raporcie')

    # cofnięcie
    page.goto(url + '#biblioteka')
    page.click(f'#zatwierdz-{pid}')
    page.wait_for_selector(f'#podstawa-{pid}:not(.zatwierdzona)')
    page.goto(url + '#wynik')
    page.wait_for_function('document.querySelector("#status-wyniku")?.textContent.startsWith("Przeliczono")', timeout=30000)
    cofniety = stan_sprawy(page)['wynik']
    sprawdz(kody(cofniety) == kody(przed) and page.locator('.znacznik-niezw').count() > 0, 'cofnięcie zatwierdzenia przywraca poprzedni wynik')
    sprawdz(not dziennik, f'biblioteka: brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 3. model (sieć podstawiona), reszta prawdziwa

def pola_znane_modulowi_rozbioru():
    """Pola węzłów, które zna rozbior/ksztalt.js. Atrapa modelu zwraca tylko takie pola: prawdziwy model
    dostaje opis pól z rozbior/prompt.js, więc nie zwróci pola, którego moduł rozbioru jeszcze nie opisuje."""
    kod = (
        f"import {{ POLA_WSPOLNE, POLA_WEZLOW }} from {json.dumps((KORZEN / 'rozbior' / 'ksztalt.js').as_uri())};"
        "console.log(JSON.stringify(Object.fromEntries(Object.entries(POLA_WEZLOW).map(([r, p]) => [r, [...Object.keys(POLA_WSPOLNE), ...Object.keys(p.pola ?? p)]]))));"
    )
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as f:
        f.write(kod)
    try:
        return json.loads(subprocess.run(['node', f.name], capture_output=True, text=True, check=True).stdout)
    finally:
        Path(f.name).unlink(missing_ok=True)


POLA_ROZBIORU = None


def cytat_w_tekscie(cytat, tekst):
    """Cytat w postaci, w jakiej jest w tekście wysłanym do modelu (dane mogą być zastąpione znacznikami)."""
    if cytat in tekst:
        return cytat
    wzor = re.escape(cytat)
    for dana in ('Jana Kowalskiego', 'Jan Kowalski', 'Budex sp. z o.o.'):
        wzor = wzor.replace(re.escape(dana), ZNACZNIK)
    m = re.search(wzor, tekst)
    return m.group(0) if m else cytat


def odpowiedz_modelu(cialo):
    """Odpowiedź atrapy sieci: rozbiór albo lista usterek „samego modelu”, zależnie od polecenia systemowego."""
    wiadomosci = json.loads(cialo)['messages']
    system = next((m['content'] for m in wiadomosci if m['role'] == 'system'), '')
    uzytkownik = next(m['content'] for m in wiadomosci if m['role'] == 'user')
    if '"usterki"' in system:
        tresc = {'usterki': [
            {'opis': 'Zarzut naruszenia przepisów postępowania nie wskazuje wpływu uchybienia na wynik sprawy.', 'waga': 'ostrzezenie', 'cytat': cytat_w_tekscie(CYTATY['a-a1'], uzytkownik)},
            {'opis': 'Apelacja nie wskazuje wartości przedmiotu zaskarżenia.', 'waga': 'uwaga', 'cytat': 'Zaskarżam wyrok w całości'},
            {'opis': 'Usterka z cytatem, którego w piśmie nie ma.', 'waga': 'uwaga', 'cytat': 'tego zdania nie ma w piśmie ani w wyroku'},
        ]}
    else:
        dok = re.search(r'<<< TEKST DOKUMENTU \(id: ([a-z0-9_-]+), rola: sad\)', uzytkownik).group(1)
        r = json.loads((KORZEN / 'przyklady/apelacja.json').read_text(encoding='utf-8'))
        r['pismo']['id'] = 'pismo'
        r['dokumenty'] = [{**d, 'id': dok} for d in r['dokumenty']]
        global POLA_ROZBIORU
        POLA_ROZBIORU = POLA_ROZBIORU or pola_znane_modulowi_rozbioru()
        wezly = []
        for w in r['wezly']:
            w = {k: v for k, v in w.items() if k in POLA_ROZBIORU.get(w['rodzaj'], w.keys())}
            if w.get('dokument') == 'wyrok':
                w['dokument'] = dok
            w['fragment'] = {'cytat': cytat_w_tekscie(CYTATY[w['id']], uzytkownik)}
            wezly.append(w)
        r['wezly'] = wezly
        tresc = {k: v for k, v in r.items() if k in ('wersja', 'pismo', 'dokumenty', 'wezly')}
    return {'choices': [{'message': {'role': 'assistant', 'content': json.dumps(tresc, ensure_ascii=False)}, 'finish_reason': 'stop'}]}


def test_model(przegladarka, url, okno, nazwa_okna):
    print(f'\nTekst -> model -> zatwierdzanie -> wynik (prawdziwe moduły, sieć modelu podstawiona), okno {nazwa_okna}')
    ctx = przegladarka.new_context(viewport=okno, service_workers='block', accept_downloads=True)
    wyslane = []

    def model(route, request):
        if request.method == 'OPTIONS':
            route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST'})
            return
        if request.method == 'GET' and request.url.endswith('/models'):
            # „Zapisz i sprawdź” w ustawieniach: lista modeli dostawcy, nie liczy się jako zapytanie do modelu
            route.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps({'data': [{'id': m} for m in MODELE_ATRAPY]}))
            return
        cialo = request.post_data or ''
        wyslane.append({'adres': request.url, 'cialo': cialo, 'naglowki': request.headers})
        route.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps(odpowiedz_modelu(cialo)))
    ctx.route('https://api.groq.com/**', model)
    ctx.route('http://localhost:11434/**', model)

    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)

    # krok 1: typy pism, tekst, dokument; domyślnie model lokalny
    page.goto(url + '#pismo')
    czekaj_na_start(page)
    typy = page.locator('#typ-pisma option').all_inner_texts()
    wartosci = page.locator('#typ-pisma option').evaluate_all('(o) => o.map((x) => x.value)')
    sprawdz(len(set(typy)) == len(typy) and len(set(wartosci)) == len(wartosci), f'typy pism bez powtórzeń ({len(typy) - 1} typów)')
    sprawdz('Sprzeciw od nakazu zapłaty' in typy and 'Odwołanie od decyzji' in typy and not any(re.search(r'zaplaty|Odwolanie|Zazalenie', t) for t in typy), 'typy pism z polskimi znakami')
    sprawdz(page.locator('#typ-pisma optgroup').count() == 4, 'typy pism pogrupowane według procedury')
    dokad = page.locator('#dokad-pismo').inner_text()
    sprawdz('zostaje na tym urządzeniu' in dokad and 'na telefonie nie działa' in dokad, 'domyślnie model lokalny: „Pismo zostaje na tym urządzeniu”, uczciwie o telefonie')
    page.select_option('#typ-pisma', 'apelacja')
    page.fill('#tekst-pisma', APELACJA)
    page.click('#dodaj-dokument')
    karta = page.locator('#dokument-d1')
    karta.locator('input').first.fill('Wyrok sądu pierwszej instancji z uzasadnieniem')
    karta.locator('select').select_option('sad')
    karta.locator('textarea').fill(WYROK)
    page.wait_for_timeout(1300)
    sprawdz(page.locator('#anonimizacja-lokalnieTez').count() == 1 and not page.locator('#anonimizacja-lokalnieTez').is_checked(), 'przy modelu lokalnym anonimizacja domyślnie wyłączona, do włączenia')

    # rozbiór modelem lokalnym: bez klucza, zapytanie na localhost
    page.goto(url + '#rozbior')
    page.wait_for_selector('#rozloz:has-text("Rozłóż modelem")')
    sprawdz('zostaje na tym urządzeniu' in page.locator('#dokad-rozbior').inner_text(), 'przy przycisku „Rozłóż modelem”: pismo zostaje na urządzeniu')
    zrzut(page, f'{nazwa_okna}-rozbior-lokalnie')
    page.click('#rozloz')
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta', timeout=20000)
    sprawdz(len(wyslane) == 1 and wyslane[0]['adres'] == 'http://localhost:11434/v1/chat/completions' and 'authorization' not in wyslane[0]['naglowki'], 'model lokalny: jedno zapytanie na localhost:11434, bez klucza')
    model_lokalny = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{ DOSTAWCY }} from {json.dumps((KORZEN / 'rozbior' / 'klient-modelu.js').as_uri())}; console.log(JSON.stringify(DOSTAWCY[0].model))"], capture_output=True, text=True, check=True).stdout)
    sprawdz(json.loads(wyslane[0]['cialo']).get('model') == model_lokalny, f'model lokalny: domyślny model dostawcy z modułu klienta ({model_lokalny})')
    lokalny = stan_sprawy(page)
    sprawdz(lokalny['raportModelu']['poprawny'] and lokalny['raportModelu']['proby'] == 1 and not lokalny['odniesienie']['anonimizowane'], 'prawdziwe rozbierzPismo: rozbiór poprawny w 1 próbie, bez anonimizacji')

    # model zewnętrzny: wymaga klucza
    page.goto(url + '#ustawienia')
    page.wait_for_selector('#krok-ustawienia:not([hidden])')
    opcje = page.locator('#dostawca-modelu option').all_inner_texts()
    sprawdz(opcje[0].startswith('Lokalnie (Ollama') and len(opcje) >= 3, f'dostawcy z modułu klienta, pierwszy lokalny {opcje}')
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

    # krok 1 przy modelu zewnętrznym: anonimizacja
    page.goto(url + '#pismo')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    page.wait_for_timeout(500)
    dokad = page.locator('#dokad-pismo').inner_text()
    sprawdz('Groq' in dokad and 'po anonimizacji' in dokad, 'model zewnętrzny: nazwa dostawcy i „tekst po anonimizacji”')
    panel = page.locator('#panel-anonimizacji')
    sprawdz(not page.locator('#anonimizacja-bezAnonimizacji').is_checked(), 'przy modelu zewnętrznym anonimizacja domyślnie włączona')
    sprawdz('44051401359' in panel.inner_text() and '123-456-32-18' in panel.inner_text(), 'panel anonimizacji pokazuje wykryty PESEL i NIP')
    for nazwa in ('Jan Kowalski', 'Budex sp. z o.o.'):
        sprawdz(panel.locator(f'label:has-text("{nazwa}") input').first.is_checked(), f'kandydat „{nazwa}” zaznaczony do ukrycia')
    panel.locator('summary:has-text("Podgląd tekstu po anonimizacji")').click()
    page.wait_for_selector('.podglad-tresc pre')
    podglad = page.locator('.podglad-tresc').inner_text()
    sprawdz(not any(d in podglad.split('Mapa znaczników')[0] for d in DANE_WRAZLIWE) and '[OSOBA_1]' in podglad and '[PESEL_1]' in podglad, 'podgląd po anonimizacji bez danych z fixture')
    zrzut(page, f'{nazwa_okna}-pismo-anonimizacja', caly=True)

    # krok 2: rozbiór modelem zewnętrznym
    page.goto(url + '#rozbior')
    page.wait_for_selector('#rozloz:has-text("Rozłóż modelem")')
    sprawdz('Groq' in page.locator('#dokad-rozbior').inner_text(), 'przy przycisku „Rozłóż modelem”: nazwa dostawcy zewnętrznego')
    page.click('#rozloz')
    st = None
    for _ in range(80):
        st = stan_sprawy(page)
        if st and (st.get('odniesienie') or {}).get('anonimizowane'):
            break
        page.wait_for_timeout(250)
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) #wezel-a-t1')
    sprawdz(len(wyslane) == 2 and wyslane[1]['adres'] == 'https://api.groq.com/openai/v1/chat/completions', 'drugie zapytanie poszło do dostawcy zewnętrznego')
    if len(wyslane) == 2:
        cialo = wyslane[1]['cialo']
        wycieki = [d for d in DANE_WRAZLIWE if d in cialo]
        sprawdz(not wycieki, f'do modelu zewnętrznego nie trafiło nazwisko, firma, PESEL, NIP, adres ani sygnatura {wycieki}')
        sprawdz('[OSOBA_1]' in cialo and '[FIRMA_1]' in cialo and cialo.count('[OSOBA_1') >= 3, 'jedna mapa znaczników dla pisma i dokumentów (anonimizujWiele)')
        sprawdz(wyslane[1]['naglowki'].get('authorization') == 'Bearer gsk_test_atrapa', 'klucz wysłany tylko w nagłówku do adresu modelu')
    r = st['rozbior']
    sprawdz(st['raportModelu']['poprawny'] and not st['raportModelu']['bledy'], f'rozbiór po przywróceniu danych poprawny {st["raportModelu"]["bledy"][:2]}')
    t1 = next(w for w in r['wezly'] if w['id'] == 'a-t1')
    sprawdz(t1['fragment']['cytat'] == CYTATY['a-t1'] and APELACJA[t1['fragment']['od']:t1['fragment']['do']] == CYTATY['a-t1'], 'przywroc + przypnijCytaty: cytat i pozycje wskazują oryginalny tekst pisma')
    wt = next(w for w in r['wezly'] if w['id'] == 'w-t1')
    sprawdz(WYROK[wt['fragment']['od']:wt['fragment']['do']] == CYTATY['w-t1'], 'pozycje węzła wyroku wskazują oryginalny tekst wyroku')
    sprawdz('[OSOBA' not in json.dumps(r, ensure_ascii=False), 'w rozbiorze nie zostały znaczniki anonimizacji')
    sprawdz(page.locator('.wezel-karta').count() == 12, 'zatwierdzanie: 12 węzłów z modelu')
    sprawdz(page.locator('.wezel-karta .cytat mark').count() == 12, 'zatwierdzanie: przy każdym węźle cytat z zaznaczonym fragmentem')
    sprawdz('Jana Kowalskiego' in page.locator('#wezel-a-t1 .cytat').inner_text(), 'prawnik widzi prawdziwe nazwisko w cytacie')
    sprawdz(page.locator('h3:has-text("Orzeczenie sądu lub organu")').count() == 1, 'węzły pogrupowane według dokumentu')

    # edycja: nowy atak, cel z listy, usunięcie
    page.click('summary:has-text("Dodaj węzeł")')
    page.select_option('#nowy-rodzaj', 'atak')
    page.fill('#nowy-tresc', 'Sąd błędnie przyjął, że wysokość roszczenia nie została wykazana')
    page.click('#dodaj-wezel')
    page.wait_for_selector('#wezel-n-a1')
    sprawdz(page.locator('.karta-bledow').count() == 1, 'nowy atak bez celu: walidacja zgłasza błąd')
    page.select_option('#f-n-a1-cel', 'w-t2')
    page.wait_for_timeout(200)
    sprawdz(page.locator('.karta-bledow').count() == 0, 'po wskazaniu celu z listy błąd znika')
    page.locator('#f-n-a1-dodatkowe summary').first.click()
    page.locator('#f-n-a1-uzasadnia > summary').click()
    sprawdz(page.locator('#f-n-a1-uzasadnia input[type=checkbox]').count() == 3 and page.locator('#f-n-a1-podstawa_uchylenia option').count() == 6, 'atak: „uzasadnia” i „podstawa uchylenia” z list zamkniętych')
    page.click('#f-n-a1-usun')
    page.wait_for_timeout(200)
    sprawdz(page.locator('#wezel-n-a1').count() == 0, 'usunięcie węzła')
    while page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').count():
        page.locator('.wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź")').first.click()
    sprawdz('Zatwierdzone: 12 z 12' in page.locator('#licznik-zatwierdzen').inner_text(), 'wszystkie węzły zatwierdzone')
    page.locator('summary:has-text("Podgląd rozbioru (JSON)")').click()
    sprawdz('"wezly"' in page.locator('.podglad-json pre').inner_text(), 'podgląd JSON dostępny')
    zrzut(page, f'{nazwa_okna}-zatwierdzanie-model')

    # krok 4: wynik jak w Node
    stan = przelicz(page)
    sprawdz('zatwierdz' not in json.dumps(stan['rozbior']), 'zatwierdzenia trzymane poza rozbiorem')
    w = stan['wynik']
    porownaj_z_node('apelacja z modelu', w, wynik_z_node(stan['rozbior']))
    sprawdz(w['stany'] == {'a-z1': 'otwarte'} and {'brak_wplywu:a-a1', 'nie_obala:a-z1,w-roz,w-r2'} <= set(kody(w)), f'wynik jak w test/rozbior-rozbierz.test.js: żądanie otwarte, nie_obala i brak_wplywu {kody(w)}')
    if nazwa_okna == 'telefon':
        page.click('#zakladka-pismo')
        podglad = page.locator('#panel-wyniku .pismo-tekst')
    else:
        podglad = page.locator('#boczny-podglad .pismo-tekst')
        sprawdz(page.locator('#boczny-podglad').is_visible(), 'szeroki ekran: pismo w panelu obok wyniku')
    page.wait_for_timeout(200)
    sprawdz(podglad.locator('mark.pk').count() >= 5, 'pismo z podkreśleniami fragmentów')
    sprawdz(podglad.inner_text().strip() == APELACJA.strip(), 'widok pisma pokazuje oryginalny tekst bez zmian')
    sprawdz(podglad.locator('mark.pk-otwarty, mark.pk-upada, mark.pk-ocena').count() >= 1, 'kolor podkreślenia według stanu węzła')
    zrzut(page, f'{nazwa_okna}-wynik-pismo')
    podglad.locator('mark.pk').first.click()
    page.wait_for_selector('#arkusz:not([hidden])')
    page.locator('#arkusz button:has-text("Przejdź do węzła")').first.click()
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .wezel-karta.wyrozniony')
    sprawdz(True, 'dotknięcie podkreślenia prowadzi do węzła')

    # porównanie „solver kontra sam model”
    page.goto(url + '#wynik')
    page.wait_for_selector('#zakladka-porownanie')
    page.click('#zakladka-porownanie')
    sprawdz('Groq' in page.locator('#panel-wyniku').inner_text(), 'porównanie: informacja, dokąd trafi tekst')
    page.click('#porownaj')
    page.wait_for_selector('.tabela-porownania tbody tr', timeout=20000)
    sprawdz(len(wyslane) == 3 and not [d for d in DANE_WRAZLIWE if d in wyslane[2]['cialo']], 'porównanie: do modelu zewnętrznego znów tylko tekst po anonimizacji')
    wiersze = stan_sprawy(page)['porownanie']['wiersze']
    zrodla = sorted(x['zrodlo'] for x in wiersze)
    sprawdz(zrodla == ['model', 'model', 'oba', 'solver'], f'zestawienie: wiersze solver/model/oba {zrodla}')
    sprawdz(page.locator('.tabela-porownania tbody tr').count() == 4 and page.locator('.tabela-porownania select').count() == 4, 'tabela z oceną prawnika w każdym wierszu')
    page.select_option('#ocena-0', 'tak')
    page.select_option('#ocena-1', 'nie')
    podsumowanie = page.locator('#podsumowanie-porownania').inner_text()
    sprawdz('potwierdzone 1' in podsumowanie, f'oznaczenie „potwierdzam” liczone w podsumowaniu ({podsumowanie})')
    zrzut(page, f'{nazwa_okna}-porownanie', caly=True)
    with page.expect_download() as pobranie:
        page.click('#pobierz-porownanie')
    md = Path(pobranie.value.path()).read_text(encoding='utf-8')
    sprawdz(md.startswith('# Solver kontra sam model') and '| tak |' in md and '| nie |' in md and md.count('\n| ') >= 5, 'eksport zestawienia do Markdown z ocenami prawnika')

    # kontrole formalne na prawdziwym module
    page.goto(url + '#formalne')
    page.wait_for_selector('#metryka-data_doreczenia')
    sprawdz(page.locator('#metryka-wartosc_przedmiotu_sporu').count() == 0 and page.locator('#metryka-wartosc_przedmiotu_zaskarzenia').count() == 1, 'formularz metryki tylko z polami dla apelacji')
    page.fill('#metryka-data_doreczenia', '2026-11-02')
    page.fill('#metryka-data_wniesienia', '2026-12-04')
    page.select_option('#metryka-zarzuty', 'nie')
    page.check('#metryka-sygnatura-brak')
    page.click('#sprawdz-formalne')
    page.wait_for_selector('#wynik-formalny li.usterka')
    page.wait_for_timeout(700)  # zapis sprawy jest odroczony
    formalny = stan_sprawy(page)['formalne']['wynik']
    kody_f = [u['kod'] for u in formalny['usterki']]
    sprawdz('termin_uchybiony' in kody_f and 'brak_zarzuty' in kody_f and 'brak_sygnatura' in kody_f, f'kontrola formalna: termin uchybiony, brak zarzutów, brak sygnatury {kody_f}')
    tekst_f = page.locator('#wynik-formalny').inner_text()
    sprawdz('Termin' in tekst_f and '2026-11-16' in tekst_f, 'wyliczenie terminu apelacji (2 tygodnie od 2026-11-02)')
    sprawdz(page.locator('#wynik-formalny .zrodla').count() >= 1, 'usterki formalne mają podstawę prawną')
    zrzut(page, f'{nazwa_okna}-formalne', caly=True)

    # raport: plik Markdown
    page.goto(url + '#raport')
    page.wait_for_selector('#raport-dokument')
    with page.expect_download() as pobranie:
        page.click('#pobierz-raport')
    md = Path(pobranie.value.path()).read_text(encoding='utf-8')
    sprawdz(md.startswith('# Raport Solverito') and 'nie poradą prawną' in md, 'raport Markdown z zastrzeżeniem')
    sprawdz('## Reguły niezweryfikowane z przepisem' in md and '## Założenia' in md and '## Kontrola formalna' in md and '## Solver kontra sam model' in md, 'raport: reguły niezweryfikowane, założenia, kontrola formalna, porównanie z modelem')
    sprawdz('  Propozycja poprawki: ' in md and 'model językowy (tekst po anonimizacji)' in md, 'raport: propozycje poprawek i źródło rozbioru')
    zrzut(page, f'{nazwa_okna}-raport', caly=True)

    # nowa sprawa czyści dane, klucz zostaje
    page.goto(url + '#ustawienia')
    page.click('#usun-dane')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    page.wait_for_timeout(300)
    stan = stan_sprawy(page)
    sprawdz(stan and not stan['tekst'] and not stan['rozbior'] and not stan['_sprawa']['stanFaktyczny']['dokumenty'], '„Nowa sprawa” czyści dane sprawy')
    sprawdz(page.evaluate("JSON.parse(localStorage.getItem('solverito.ustawienia')).klucz") == 'gsk_test_atrapa', 'klucz zostaje po nowej sprawie')
    sprawdz(not dziennik, f'brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 7. pojedynek pism

# Atrapa jest tylko na poziomie sieci: moduły rozbior/w-sprawie.js, rozbior/fakty.js i silnik/pojedynek.js są
# prawdziwe. Odpowiedzi modelu mają kształt z test/rozbior-sprawa.test.js i test/fixtures/rozbior/sprawa/.

TEKST_REPLIKI = (
    'Replika powoda Podwykonawca sp. z o.o. przeciwko Generalny Wykonawca S.A.\n'
    'Prezes powoda Jan Kowalski (PESEL 44051401359) wyjaśnia, że uwagi w protokole odbioru dotyczyły drobnych poprawek, które usunięto w lipcu 2026 r.\n'
    'Zarzut wadliwego wykonania robót jest chybiony: odchyłki profilu mieszczą się w tolerancji z dokumentacji projektowej.\n'
    'Dowód: protokół pomiarów z 20 lipca 2026 r.\n'
)
TEKST_WEZWANIA = 'Wezwanie do zapłaty z 15 lipca 2026 r. Wierzyciel: Podwykonawca sp. z o.o. Prezes Jan Kowalski, PESEL 44051401359, wzywa pozwanego do zapłaty 120 000 zł. Termin zapłaty upłynął 31 lipca 2026 r.'


ZNACZNIK_ID = re.compile(r'^- ([a-z][a-z0-9_-]*__[a-z0-9_-]+) \[', re.M)


def odpowiedz_pojedynku(cialo):
    """Odpowiedź atrapy sieci dla prawdziwych modułów: wyciagnijFakty (POLECENIE_FAKTY) i rozbierzWSprawie (PISMO W SPRAWIE).

    Atrapa czyta te same wiadomości tekstowe, które dostałby model: fragment dokumentu albo listę węzłów
    wcześniejszych pism i tekst nowego pisma. Na prośbę o poprawkę odpowiada tak samo jak za pierwszym razem."""
    wiadomosci = json.loads(cialo)['messages']
    system = next((m['content'] for m in wiadomosci if m['role'] == 'system'), '')
    pierwsza = next(m['content'] for m in wiadomosci if m['role'] == 'user')
    if 'Z fragmentu dokumentu z akt sprawy wypisujesz fakty' in system:
        fragment = pierwsza.split('<<< FRAGMENT DOKUMENTU\n', 1)[1].rsplit('\n>>> KONIEC FRAGMENTU', 1)[0]
        fakty = []
        if 'Wezwanie do zapłaty' in fragment:
            fakty = [
                {'tresc': 'Powód wezwał pozwanego do zapłaty 120 000 zł.', 'data': None, 'cytat': 'wzywa pozwanego do zapłaty 120 000 zł'},
                {'tresc': 'Termin zapłaty upłynął 31 lipca 2026 r.', 'data': '2026-07-31', 'cytat': 'Termin zapłaty upłynął 31 lipca 2026 r.'},
                {'tresc': 'Fakt z cytatem spoza dokumentu.', 'data': None, 'cytat': 'tego zdania nie ma w wezwaniu'},
            ]
        elif 'Umowa podwykonawcza zawarta w dniu 10 marca 2026 r.' in fragment:
            # ten sam fakt, który sprawa już ma (sf1): aplikacja nie dodaje go drugi raz
            fakty = [{'tresc': 'Strony zawarły umowę podwykonawczą 10 marca 2026 r.', 'data': '2026-03-10', 'cytat': 'Umowa podwykonawcza zawarta w dniu 10 marca 2026 r.'}]
        tresc = {'fakty': fakty}
    elif 'PISMO W SPRAWIE' in system:
        pismo = re.search(r'<<< TEKST NOWEGO PISMA \(id: ([a-z0-9_-]+)\)', pierwsza).group(1)
        tekst = pierwsza.split(f'<<< TEKST NOWEGO PISMA (id: {pismo})\n', 1)[1].rsplit('\n>>> KONIEC TEKSTU NOWEGO PISMA', 1)[0]
        ids = set(ZNACZNIK_ID.findall(pierwsza.split('<<< TEKST NOWEGO PISMA', 1)[0]))
        kto = re.search(r'(?<=Prezes powoda )' + ZNACZNIK, tekst)
        tresc = {
            'wersja': '0.1',
            'pismo': {'id': pismo, 'typ': 'pismo_procesowe', 'procedura': 'cywilna', 'schematy': ['obrona'], 'tytul': 'Replika'},
            'wezly': [
                {'id': 'a1', 'rodzaj': 'atak', 'typ': 'zaprzeczenie', 'cel': 'p2__a2', 'tresc': 'Powód zaprzecza, aby roboty wykonano wadliwie',
                 'fragment': {'cytat': 'Zarzut wadliwego wykonania robót jest chybiony'}},
                {'id': 't1', 'rodzaj': 'twierdzenie', 'tresc': 'Odchyłki profilu mieszczą się w tolerancji', 'spelnia': ['a1'],
                 'fragment': {'cytat': 'odchyłki profilu mieszczą się w tolerancji z dokumentacji projektowej'}},
                {'id': 'o1', 'rodzaj': 'oparcie', 'typ': 'dowod', 'tresc': 'Protokół pomiarów z 20 lipca 2026 r.', 'wspiera': ['t1'],
                 'fragment': {'cytat': 'Dowód: protokół pomiarów z 20 lipca 2026 r.'}},
                {'id': 't2', 'rodzaj': 'twierdzenie', 'tresc': f'Uwagi z protokołu usunięto w lipcu 2026 r. (wyjaśnia {kto.group(0) if kto else "prezes"})',
                 'wyklucza': ['fakt__sf2'] if 'fakt__sf2' in ids else [],
                 'fragment': {'cytat': 'które usunięto w lipcu 2026 r.'}},
            ],
        }
        if 'p2__a2' not in ids:
            tresc['wezly'][0]['cel'] = sorted(ids)[0]
    else:
        raise ValueError(f'nieznane polecenie systemowe: {system[:80]!r}')
    return {'choices': [{'message': {'role': 'assistant', 'content': json.dumps(tresc, ensure_ascii=False)}, 'finish_reason': 'stop'}]}


def raport_jak_cli(r):
    """Raport rundy wypisany tak jak `node silnik/cli.js pojedynek` (te same wiersze, wcięcia i kolejność)."""
    out = []
    w = lambda n, t: out.append(' ' * n + t)
    out.append(f"Raport po piśmie {r['pismo']} (autor: {r['autor']}, kolejność {r['kolejnosc']})")
    out.append('')
    for s, etykieta in (('moja', 'MOJA STRONA'), ('przeciwnik', 'PRZECIWNIK')):
        c = r['perspektywy'][s]
        out.append(f'=== {etykieta} ===')
        out.append('1. Odpowiedzi na twierdzenia:')
        if not c['odpowiedzi']:
            w(2, '(brak twierdzeń, na które druga strona mogła już odpowiedzieć)')
        for o in c['odpowiedzi']:
            w(2, f"{o['stan'].ljust(26)} „{o['tresc']}” ({o['pismo']})" + (f"  przez: {', '.join(o['przez'])}" if o['przez'] else ''))
        out.append('2. Zarzuty drugiej strony:')
        if not c['zarzuty']:
            w(2, '(brak)')
        for z in c['zarzuty']:
            w(2, f"{z['stan'].ljust(16)} „{z['tresc']}” ({z['pismo']})")
            w(19, z['uzasadnienie'])
        out.append(f"3. Wady ostatniego pisma ({len(c['wady'])}):")
        for u in c['wady']:
            w(2, f"{u['waga'].ljust(12)} {u['opis']}")
            w(15, f"Poprawka: {u['poprawka']}")
        out.append('4. Stan sporu:')
        for z in c['stanSporu']:
            w(2, f"{z['stan'].ljust(16)} „{z['tresc']}”  ({z['zmiana']}" + (f", było: {z['poprzedni']}" if z.get('poprzedni') else '') + f")  {z['dlaczego']}")
        out.append('5. Do odpowiedzi:')
        for d in c['doOdpowiedzi']:
            w(2, f"{d['waga'].ljust(12)} {d['opis']}")
            w(15, f"Poprawka: {d['poprawka']}")
        out.append('')
    out.append('Różnica względem poprzedniej rundy:')
    rz = r['roznica']
    for z in rz['zmienilo']:
        w(2, f"zmiana  {z['wezel']}: {z['bylo']} → {z['jest']}")
    for x in rz['pojawilo']:
        if x['rodzaj'] != 'wezel':
            w(2, 'nowe    ' + (f"{x['wezel']}: {x['jest']}" if x['rodzaj'] == 'stan' else f"{x['kod']} ({x['strona']})"))
    for x in rz['zniknelo']:
        w(2, 'zniknęło ' + (f"{x['wezel']}: {x['bylo']}" if x['rodzaj'] == 'stan' else f"{x['kod']} ({x['strona']})"))
    if r['zalozenia']:
        out.append('')
        out.append('Założenia:')
        for z in r['zalozenia']:
            w(2, z['opis'])
    out.append('')
    out.append('Zastrzeżenia:')
    for z in r['zastrzezenia']:
        w(2, z)
    return '\n'.join(out) + '\n'


def porownaj_runde_z_cli(page, plik_sprawy, pismo, nazwa_okna):
    """Raport rundy z przeglądarki kontra `node sprawa/cli.js mapa` + `node silnik/cli.js pojedynek` na tej samej mapie."""
    dane = stan_sprawy(page)['_sprawa']
    raport = next(p for p in dane['pisma'] if p['id'] == pismo)['raportRundy']
    mapa_przegladarki = page.evaluate(
        "async ([d, p]) => (await import(new URL('web/pojedynek.js', location.href).href)).mapaSporu(d, { doPisma: p })", [dane, pismo])
    mapa_przegladarki.pop('pominiete', None)
    wyj = subprocess.run(['node', 'sprawa/cli.js', 'mapa', str(plik_sprawy), '--do', pismo], cwd=KORZEN, capture_output=True, text=True, check=True)
    mapa = json.loads(wyj.stdout)
    mapa.pop('pominiete', None)
    sprawdz(mapa == mapa_przegladarki, f'{pismo}: mapa sporu z pliku sprawy (sprawa/cli.js mapa) = mapa, z której liczy przeglądarka')
    with tempfile.NamedTemporaryFile('w', suffix='.json', delete=False, encoding='utf-8') as f:
        json.dump(mapa, f, ensure_ascii=False)
    try:
        cli = subprocess.run(['node', 'silnik/cli.js', 'pojedynek', f.name, '--do', pismo], cwd=KORZEN, capture_output=True, text=True, check=True).stdout
    finally:
        Path(f.name).unlink(missing_ok=True)
    wynik = next(p for p in dane['pisma'] if p['id'] == pismo).get('wynik')
    if wynik and wynik.get('stany') is not None:
        # wynik pisma z ekranu „Wynik” (rzutNaPismo aplikacji) kontra rozbiorDlaPisma z silnika na tej samej mapie
        lok = lambda i: i[len(pismo) + 2:] if isinstance(i, str) and i.startswith(f'{pismo}__') else i
        kod = (
            f"import {{ rozbiorDlaPisma }} from {json.dumps((KORZEN / 'silnik' / 'pojedynek.js').as_uri())};"
            f"import {{ sprawdzPismo }} from {json.dumps((KORZEN / 'silnik' / 'node.js').as_uri())};"
            "let d = ''; for await (const k of process.stdin) d += k; const { mapa, pismo } = JSON.parse(d);"
            "const w = await sprawdzPismo(rozbiorDlaPisma(mapa, pismo));"
            "console.log(JSON.stringify({ stany: w.stany, usterki: w.usterki.map((u) => [u.kod, u.wezly ?? []]) }));"
        )
        with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as g:
            g.write(kod)
        try:
            silnik = json.loads(subprocess.run(['node', g.name], input=json.dumps({'mapa': mapa, 'pismo': pismo}), capture_output=True, text=True, check=True).stdout)
        finally:
            Path(g.name).unlink(missing_ok=True)
        stany_s = {lok(k): v for k, v in silnik['stany'].items()}
        usterki_s = sorted(f"{k}:{','.join(lok(x) for x in w)}" for k, w in silnik['usterki'])
        usterki_p = sorted(f"{u['kod']}:{','.join(u.get('wezly') or [])}" for u in wynik['usterki'])
        if stany_s != wynik['stany'] or usterki_s != usterki_p:
            print(f'        przeglądarka: {wynik["stany"]} {usterki_p}\n        silnik:       {stany_s} {usterki_s}')
        sprawdz(stany_s == wynik['stany'] and usterki_s == usterki_p, f'{pismo}: wynik pisma z rzutu aplikacji = rozbiorDlaPisma z silnika (stany żądań, kody usterek)')
    moje = raport_jak_cli(raport)
    if moje != cli:
        roznice = [f'{a!r} | {b!r}' for a, b in zip(moje.splitlines(), cli.splitlines()) if a != b][:3]
        print(f'        przeglądarka | cli: {roznice or (len(moje.splitlines()), len(cli.splitlines()))}')
    sprawdz(moje == cli, f'{pismo}: raport rundy w przeglądarce = node silnik/cli.js pojedynek (wszystkie wiersze)')
    if ZRZUTY:
        (ZRZUTY / f'{nazwa_okna}-runda-{pismo}-cli.txt').write_text(cli, encoding='utf-8')
    return raport


def sprawdz_ekran_rundy(page, raport):
    """Na ekranie rundy: po każdej części tyle pozycji, ile w raporcie, i te same stany."""
    for strona in ('moja', 'przeciwnik'):
        sekcja = page.locator(f'#perspektywa-tresc-{strona}')
        if not sekcja.count():
            if page.locator(f'#perspektywa-{strona}').count():
                page.click(f'#perspektywa-{strona}')
                page.wait_for_selector(f'#perspektywa-tresc-{strona}')
            sekcja = page.locator(f'#perspektywa-tresc-{strona}')
        czesci = sekcja.locator('.czesc-raportu')
        zgodne = True
        for i, klucz in enumerate(('odpowiedzi', 'zarzuty', 'wady', 'stanSporu', 'doOdpowiedzi')):
            pozycje = raport['perspektywy'][strona][klucz]
            na_ekranie = czesci.nth(i).locator('.pozycja-raportu')
            if na_ekranie.count() != len(pozycje):
                print(f'        {strona}/{klucz}: na ekranie {na_ekranie.count()}, w raporcie {len(pozycje)}')
                zgodne = False
        tekst = sekcja.text_content()
        for o in raport['perspektywy'][strona]['odpowiedzi'] + raport['perspektywy'][strona]['zarzuty']:
            if o['tresc'] not in tekst:
                print(f'        {strona}: brak na ekranie „{o["tresc"]}”')
                zgodne = False
        sprawdz(zgodne, f'ekran rundy {raport["pismo"]}, perspektywa {strona}: te same pozycje co raport z silnika')


def test_pojedynek(przegladarka, url, okno, nazwa_okna):
    print(f'\nPojedynek pism: sprawa, stan faktyczny, odwołania, raport rundy, plik sprawy, okno {nazwa_okna}')
    ctx = przegladarka.new_context(viewport=okno, service_workers='block', accept_downloads=True)
    wyslane = []

    def model(route, request):
        if request.method == 'OPTIONS':
            route.fulfill(status=204, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST'})
            return
        if request.method == 'GET' and request.url.endswith('/models'):
            # „Zapisz i sprawdź” w ustawieniach: lista modeli dostawcy, nie liczy się jako zapytanie do modelu
            route.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps({'data': [{'id': m} for m in MODELE_ATRAPY]}))
            return
        wyslane.append(request.post_data or '')
        route.fulfill(status=200, headers={'access-control-allow-origin': '*'}, content_type='application/json', body=json.dumps(odpowiedz_pojedynku(request.post_data or '')))
    ctx.route('https://api.groq.com/**', model)
    ctx.route('http://localhost:11434/**', model)
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)

    # model zewnętrzny z kluczem: sprawdzamy anonimizację wszystkiego, co idzie do modelu
    page.goto(url + '#ustawienia')
    czekaj_na_start(page)
    page.select_option('#dostawca-modelu', 'groq')
    page.fill('#klucz-modelu', 'gsk_test_atrapa')
    page.click('#formularz-ustawien button[type="submit"]')

    # wczytanie pliku sprawy
    page.goto(url + '#sprawa')
    page.wait_for_selector('#plik-sprawy', state='attached')
    page.set_input_files('#plik-sprawy', str(KORZEN / 'test/fixtures/sprawa/dwa-pisma.json'))
    page.wait_for_selector('#pismo-p2')
    sprawdz(page.locator('#os-pism > li').count() == 2 and 'bieżące' in page.locator('#pismo-p2').inner_text(), 'plik sprawy wczytany: oś pism p1, p2, bieżące p2')
    sprawdz(page.locator('#strona-moja-nazwa').input_value() == 'Podwykonawca sp. z o.o.' and page.locator('#strona-przeciwnik-rola').input_value() == 'pozwany', 'strony sprawy z pliku')
    sprawdz('odwołania do wcześniejszych pism: zatwierdzone 6 z 6' in page.locator('#pismo-p2').inner_text(), 'odwołania węzłów zatwierdzonych w pliku liczą się jako zatwierdzone')
    st = stan_sprawy(page)['_sprawa']
    sprawdz(st['wersja'] == 3 and [p['id'] for p in st['pisma']] == ['p1', 'p2'] and 'format' not in st, 'zapis na urządzeniu w wersji 3 z kontraktu')
    zrzut(page, f'{nazwa_okna}-sprawa', caly=True)

    # stan faktyczny: dokument, fakty z modelu, status, zatwierdzenie
    page.goto(url + '#fakty')
    page.wait_for_selector('#lista-faktow')
    sprawdz(page.locator('#lista-faktow .fakt').count() == 3 and 'do sprawdzenia' in page.locator('#fakt-sf3').inner_text(), 'trzy fakty, sf3 do zatwierdzenia')
    sprawdz(page.locator('#fakt-sf1 .cytat mark').inner_text() == 'Umowa podwykonawcza zawarta w dniu 10 marca 2026 r.', 'fakt pokazuje cytat z dokumentu')
    page.click('#fakty-dodaj-dokument')
    nowy = page.locator('#fakty-dokumenty .dokument').last
    nowy.locator('input').first.fill('Wezwanie do zapłaty')
    nowy.locator('textarea').fill(TEKST_WEZWANIA)
    page.wait_for_timeout(500)
    page.goto(url + '#pismo')
    page.wait_for_timeout(1300)  # panel anonimizacji wykrywa kandydatów na nazwy także w dokumentach
    page.goto(url + '#fakty')
    page.wait_for_selector('#wyciagnij-fakty:not([disabled])')
    przed = len(wyslane)
    page.click('#wyciagnij-fakty')
    page.wait_for_function('document.querySelector("#status-faktow")?.textContent.startsWith("Model zaproponował")', timeout=20000)
    zapytania = wyslane[przed:]
    # po jednym zapytaniu na dokument (d1, d2, wezwanie); wezwanie ma fakt ze złym cytatem, więc moduł
    # odsyła błąd modelowi, aż wyczerpie próby (maxProb = 3)
    sprawdz(len(zapytania) == 5, f'wyciąganie faktów: zapytanie na każdy dokument i dwie prośby o poprawkę ({len(zapytania)})')
    sprawdz(any('nie ma w dokumencie' in json.loads(c)['messages'][-1]['content'] for c in zapytania), 'kontrola cytatów odsyła błąd modelowi')
    sprawdz(all('Kowalski' not in c and '44051401359' not in c for c in zapytania), 'do modelu nie trafia nazwisko ani PESEL z dokumentów')
    sprawdz(all('Podwykonawca sp. z o.o.' not in c for c in zapytania) and any('Podwykonawca sp. z o.o.' in d['tekst'] for d in stan_sprawy(page)['_sprawa']['stanFaktyczny']['dokumenty']), 'nazwa strony z dokumentów nie trafia do modelu (anonimizujSprawe)')
    status_faktow = page.locator('#status-faktow').inner_text()
    sprawdz('2 nowe fakty' in status_faktow and 'już je ma: 1' in status_faktow and 'Odrzucone przez kontrolę cytatów: 1' in status_faktow, f'dwa nowe fakty, jeden pominięty jako zapisany, jeden odrzucony przez kontrolę cytatów ({status_faktow})')
    fakty = stan_sprawy(page)['_sprawa']['stanFaktyczny']['fakty']
    nowe = [f for f in fakty if f['id'] in ('sf4', 'sf5')]
    sprawdz(len(nowe) == 2 and all(f['zrodlo'] == 'model' and not f['zatwierdzony'] for f in nowe), 'fakty z modelu: sf4, sf5, niezatwierdzone')
    f4 = next((f for f in nowe if f['id'] == 'sf4'), None)
    sprawdz(f4 and TEKST_WEZWANIA[f4['fragment']['od']:f4['fragment']['do']] == 'wzywa pozwanego do zapłaty 120 000 zł', 'cytat faktu wskazuje oryginalny tekst dokumentu')
    page.select_option('#fakt-sf4-status', 'bezsporny')
    page.click('#fakt-sf4-zatwierdz')
    page.wait_for_selector('#fakt-sf4.zatwierdzony')
    page.wait_for_timeout(600)
    f4 = next(f for f in stan_sprawy(page)['_sprawa']['stanFaktyczny']['fakty'] if f['id'] == 'sf4')
    sprawdz(f4['status'] == 'bezsporny' and f4['zatwierdzony'], 'zmiana statusu faktu i zatwierdzenie')
    zrzut(page, f'{nazwa_okna}-fakty', caly=True)

    # odwołania p2 do p1: cytat obok wskazanego węzła, cofnięcie i ponowne zatwierdzenie
    page.goto(url + '#zatwierdzanie')
    page.wait_for_selector('.odwolanie')
    sprawdz(page.locator('.odwolanie').count() == 6, 'zatwierdzanie: 6 odwołań p2 do p1 i do faktów')
    odw = page.locator('[id="odw-a1-cel-p1__t2"]')
    sprawdz('Pozwany odebrał roboty bez zastrzeżeń' in odw.inner_text() and 'pismo p1 (moje)' in odw.inner_text(), 'odwołanie pokazuje wskazany węzeł wcześniejszego pisma')
    page.click('[id="odw-a1-cel-p1__t2-zatwierdz"]')
    page.wait_for_selector('[id="odw-a1-cel-p1__t2"]:not(.zatwierdzone)')
    sprawdz('zatwierdzone 5 z 6' in page.locator('#licznik-odwolan').inner_text(), 'cofnięcie zatwierdzenia odwołania')
    page.click('[id="odw-a1-cel-p1__t2-zatwierdz"]')
    page.wait_for_selector('[id="odw-a1-cel-p1__t2"].zatwierdzone')
    page.locator('[id="odw-a1-cel-p1__t2"]').scroll_into_view_if_needed()
    zrzut(page, f'{nazwa_okna}-odwolania')

    # raport rundy po p2
    page.goto(url + '#runda')
    page.wait_for_selector('#raport-rundy', timeout=30000)
    if nazwa_okna == 'ekran':
        sprawdz(page.locator('.perspektywa').count() == 2 and page.locator('#perspektywa-moja').count() == 0, 'szeroki ekran: dwie perspektywy obok siebie')
    else:
        sprawdz(page.locator('.perspektywa').count() == 1 and page.locator('#perspektywa-przeciwnik').count() == 1, 'telefon: jedna perspektywa i przełącznik')
    moja = page.locator('#perspektywa-tresc-moja')
    sprawdz(moja.locator('.czesc-raportu').count() == 5, 'perspektywa ma pięć części')
    tekst = moja.inner_text()
    sprawdz('zaprzeczone' in tekst and 'przyznane' in tekst and 'Pozwany odebrał roboty bez zastrzeżeń' in tekst, 'odpowiedzi na moje twierdzenia: przyznane i zaprzeczone')
    sprawdz('Propozycja poprawki' in tekst, 'propozycje poprawek w raporcie rundy')
    sprawdz('kompletny' in page.locator('.zastrzezenia-rundy').inner_text(), 'zastrzeżenie: „przemilczane” zależy od kompletności rozbioru')
    if nazwa_okna == 'telefon':
        zrzut(page, f'{nazwa_okna}-runda', caly=True)
        page.click('#perspektywa-przeciwnik')
        page.wait_for_selector('#perspektywa-tresc-przeciwnik')
        sprawdz(page.locator('#perspektywa-tresc-przeciwnik .czesc-raportu').count() == 5, 'przełącznik pokazuje perspektywę przeciwnika')
    else:
        zrzut(page, f'{nazwa_okna}-runda', caly=True)
    with page.expect_download() as pobranie:
        page.click('#pobierz-raport-rundy')
    md = Path(pobranie.value.path()).read_text(encoding='utf-8')
    sprawdz(md.startswith('# Raport rundy: pismo p2') and '## Moja strona' in md and '## Przeciwnik' in md and md.count('\n### ') == 10 and 'przemilczane' in md.lower(), 'eksport raportu rundy do Markdown: obie perspektywy, po pięć części')
    sprawdz(not re.search(r'\b(obalon|nieprawdziw|przegran|wygran)', md, re.I), 'raport rundy bez słów „obalone”, „nieprawdziwe”, „przegrane”, „wygrane”')

    # trzecie pismo: replika, rozbiór w kontekście sprawy, odwołania do zatwierdzenia
    page.goto(url + '#sprawa')
    page.locator('#nowe-pismo summary').click()
    page.select_option('#nowe-pismo-strona', 'moja')
    page.fill('#nowe-pismo-data', '2026-11-05')
    page.click('#dodaj-pismo')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    sprawdz('Pismo p3 z 3' in page.locator('#naglowek-pisma').inner_text(), 'nowe pismo p3 jest bieżące')
    page.fill('#tekst-pisma', TEKST_REPLIKI)
    page.wait_for_timeout(1300)
    page.goto(url + '#rozbior')
    page.wait_for_selector('#rozloz:has-text("Rozłóż modelem")')
    sprawdz('w kontekście sprawy' in page.locator('#panel-modelu').inner_text(), 'rozbiór p3 w kontekście sprawy')
    przed = len(wyslane)
    page.click('#rozloz')
    page.wait_for_selector('#krok-zatwierdzanie:not([hidden]) .odwolanie', timeout=20000)
    cialo = wyslane[przed]
    sprawdz(len(wyslane) == przed + 1, f'rozbiór p3 przeszedł kontrole prawdziwego modułu za pierwszym razem ({len(wyslane) - przed} zapytań)')
    wiad = json.loads(cialo)['messages']
    system = next(m['content'] for m in wiad if m['role'] == 'system')
    pierwsza = next(m['content'] for m in wiad if m['role'] == 'user')
    lista = set(ZNACZNIK_ID.findall(pierwsza.split('<<< TEKST NOWEGO PISMA', 1)[0]))
    sprawdz('id pisma: "p3", strona: moja' in system and '<<< TEKST NOWEGO PISMA (id: p3)' in pierwsza, 'polecenie rozbioru w sprawie dla p3 (strona moja)')
    sprawdz(all('Kowalski' not in c and '44051401359' not in c for c in wyslane[przed:]), 'rozbiór w sprawie: do modelu nie trafia nazwisko ani PESEL')
    sprawdz(all('Podwykonawca sp. z o.o.' not in c and 'Generalny Wykonawca' not in c for c in wyslane[przed:]), 'rozbiór w sprawie: nazwy stron też są zanonimizowane (anonimizujSprawe)')
    sprawdz(lista >= {'p1__t2', 'p2__a2', 'fakt__sf4'} and 'fakt__sf3' not in lista, f'model dostał zatwierdzone węzły p1, p2 i zatwierdzone fakty, bez niezatwierdzonego sf3 ({sorted(lista)})')
    teksty = [p['tekst'] for p in json.loads((KORZEN / 'test/fixtures/sprawa/dwa-pisma.json').read_text(encoding='utf-8'))['pisma']]
    sprawdz(not any(t[:60] in pierwsza or t[-60:] in pierwsza for t in teksty), 'model nie dostał pełnych tekstów wcześniejszych pism')
    st = stan_sprawy(page)
    sprawdz('Kowalski' in json.dumps(st['rozbior'], ensure_ascii=False) and '[OSOBA' not in json.dumps(st['rozbior']), 'rozbiór p3 z przywróconymi danymi')
    sprawdz(page.locator('#krok-zatwierdzanie .odwolanie:not(.zatwierdzone)').count() == 2, 'dwa nowe odwołania czekają na zatwierdzenie')
    sprawdz(page.locator('#f-a1-zatwierdz').is_disabled(), 'węzła z niezatwierdzonym odwołaniem nie da się zatwierdzić')
    page.click('[id="odw-a1-cel-p2__a2-zatwierdz"]')
    page.wait_for_selector('[id="odw-a1-cel-p2__a2"].zatwierdzone')
    page.click('[id="odw-t2-wyklucza-fakt__sf2-zatwierdz"]')
    page.wait_for_selector('[id="odw-t2-wyklucza-fakt__sf2"].zatwierdzone')
    karty = '#krok-zatwierdzanie .wezel-karta:not(.zatwierdzony) button:has-text("Zatwierdź"):not([disabled])'
    while page.locator(karty).count():
        page.locator(karty).first.click()
    sprawdz('Zatwierdzone: 4 z 4' in page.locator('#licznik-zatwierdzen').inner_text(), 'rozbiór p3 zatwierdzony')
    # wynik pisma p3 liczony razem z wcześniejszymi pismami i faktami
    page.click('button:has-text("Przelicz wynik")')
    page.wait_for_function('document.querySelector("#status-wyniku")?.textContent.startsWith("Przeliczono")', timeout=30000)
    w = stan_sprawy(page)['wynik']
    sprawdz(w['poprawny'] and any(z['id'] == 'p2__a2' for z in w.get('zewnetrzne', [])), f'wynik p3: rzut na pismo z węzłami wcześniejszych pism {[b["opis"] for b in w.get("bledy", [])][:2]}')
    page.goto(url + '#runda')
    page.wait_for_selector('[id="runda-przycisk-p3"][aria-pressed="true"]')
    page.wait_for_selector('#raport-rundy', timeout=30000)
    sprawdz('po piśmie p3' in page.locator('#krok-runda h3').first.inner_text(), 'raport rundy po p3')
    sprawdz(page.locator('#roznica-rundy li').count() >= 1, 'różnica względem poprzedniej rundy')
    zrzut(page, f'{nazwa_okna}-runda-p3')
    page.goto(url + '#sprawa')
    page.wait_for_selector('#os-rund')
    sprawdz(page.locator('#os-rund > li').count() == 3 and 'Zmian względem poprzedniej rundy' in page.locator('#os-rund').inner_text(), 'oś rund z różnicą')

    # plik sprawy: zapis, nowa sprawa, wczytanie
    with page.expect_download() as pobranie:
        page.click('#zapisz-sprawe')
    plik = json.loads(Path(pobranie.value.path()).read_text(encoding='utf-8'))
    sprawdz(plik.get('format') == 'solverito-sprawa' and [p['id'] for p in plik['pisma']] == ['p1', 'p2', 'p3'] and len(plik['stanFaktyczny']['fakty']) == 5, 'plik sprawy: format, trzy pisma, pięć faktów')
    sciezka = Path(tempfile.gettempdir()) / f'solverito-test-sprawa-{nazwa_okna}.json'
    sciezka.write_text(json.dumps(plik, ensure_ascii=False), encoding='utf-8')
    # ta sama mapa i ten sam raport w Node (wiersz poleceń) co w przeglądarce, dla obu rund
    for pismo in ('p2', 'p3'):
        raport = porownaj_runde_z_cli(page, sciezka, pismo, nazwa_okna)
        page.goto(url + '#runda')
        page.click(f'#runda-przycisk-{pismo}')
        page.wait_for_selector(f'[id="runda-przycisk-{pismo}"][aria-pressed="true"]')
        page.wait_for_selector('#raport-rundy', timeout=30000)
        sprawdz_ekran_rundy(page, raport)
        zrzut(page, f'{nazwa_okna}-runda-{pismo}-porownanie', caly=True)
    page.goto(url + '#sprawa')
    page.goto(url + '#ustawienia')
    page.click('#usun-dane')
    page.wait_for_selector('#krok-pismo:not([hidden])')
    page.wait_for_timeout(400)
    sprawdz(len(stan_sprawy(page)['_sprawa']['pisma']) == 1, 'nowa sprawa: jedno puste pismo')
    page.goto(url + '#sprawa')
    page.set_input_files('#plik-sprawy', str(sciezka))
    page.wait_for_selector('#pismo-p3')
    st = stan_sprawy(page)['_sprawa']
    sprawdz(len(st['pisma']) == 3 and st['pisma'][2]['odwolania'] and st['pisma'][2]['raportRundy'], 'wczytana sprawa ma trzy pisma, zatwierdzone odwołania i raporty rund')
    sciezka.unlink(missing_ok=True)
    sprawdz(not dziennik, f'pojedynek: brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 6. API Sejmu na żywo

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
            meta.write_text(json.dumps({'kod': int(kod or 0), 'typ': typ or 'application/octet-stream', 'adres': request.url}))
        m = json.loads(meta.read_text())
        if m['kod'] in (0, 503, 429):
            meta.unlink()  # nie zapamiętujemy chwilowych błędów
        route.fulfill(status=m['kod'] or 503, headers={'content-type': m['typ'], 'access-control-allow-origin': '*'}, body=plik.read_bytes() if plik.exists() else b'')
    return obsluz


def test_sejm(przegladarka, url, pamiec):
    print('\nPrzepisy na żywym API Sejmu (przez curl, z pamięcią na dysku)')
    ctx = przegladarka.new_context(viewport=TELEFON, service_workers='block')
    ctx.route('https://api.sejm.gov.pl/**', obsluga_sejmu(pamiec))
    page = ctx.new_page()
    dziennik = []
    sluchaj_konsoli(page, dziennik)
    page.goto(url + '#przepisy')
    czekaj_na_start(page)
    sprawdz(page.locator('#na-dzien-zdarzenia').is_enabled() and page.locator('#panel-na-dzien').is_visible(), 'data zdarzenia i brzmienie na dzień dostępne (prawo/na-dzien.js)')
    page.fill('#tekst-powolan', 'Na podstawie art. 647 k.c. oraz art. 6471 k.c. wnoszę o zapłatę.')
    page.fill('#na-dzien', '2026-12-04')
    page.click('#sprawdz-powolania')
    page.wait_for_function('document.querySelector("#status-powolan").textContent.startsWith("Powołań") || document.querySelector("#status-powolan").classList.contains("blad")', timeout=600000)
    status = page.locator('#status-powolan').inner_text()
    print(f'        {status}')
    sprawdz(status.startswith('Powołań artykułów: 2'), 'kontrola powołań znalazła 2 powołania')
    sprawdz('6471' in page.locator('#usterki-powolan').inner_text(), 'zgłoszony artykuł 6471 (zgubiony indeks górny)')
    zrzut(page, 'telefon-przepisy', caly=True)
    page.select_option('#akt', 'DU/1964/93')
    page.fill('#artykul', '647')
    page.click('#pobierz-artykul')
    page.wait_for_selector('#przepis .tekst-przepisu, #przepis .blad', timeout=300000)
    sprawdz('roboty budowlane' in page.locator('#przepis').inner_text(), 'jeden artykuł: art. 647 k.c. z API Sejmu')
    # brzmienie na dzień: prawdziwy moduł prawo/na-dzien.js
    page.fill('#dzien-brzmienia', '2026-12-01')
    page.click('#pobierz-brzmienie')
    page.wait_for_function('document.querySelector("#brzmienie")?.textContent && !document.querySelector("#brzmienie").textContent.startsWith("Ustalam")', timeout=900000)
    brzmienie = page.locator('#brzmienie').inner_text()
    print(f'        brzmienie na dzień: {brzmienie[:110]!r}')
    sprawdz(any(s in brzmienie for s in ('Brzmienie potwierdzone', 'nie udało się potwierdzić', 'Artykułu nie było')), 'brzmienie na dzień: status z prawdziwego modułu')
    zrzut(page, 'telefon-brzmienie', caly=True)
    sprawdz(not dziennik, f'brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 5. PWA i offline

def test_pwa(przegladarka, url):
    print('\nInstalowalność i praca offline')
    lista = json.loads((KORZEN / 'web/pliki.json').read_text(encoding='utf-8'))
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
    page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=30000)
    sprawdz(True, 'service worker zarejestrowany i kontroluje stronę')
    braki = page.evaluate('''async (pliki) => { const b = []; for (const p of pliki) if (!(await caches.match(p))) b.push(p); return b; }''', lista['powloka'] + lista['biblioteki'])
    sprawdz(not braki, f'pamięć: wszystkie {len(lista["powloka"]) + len(lista["biblioteki"])} plików z web/pliki.json zapamiętane {braki[:5]}')
    wersja = page.evaluate('''() => new Promise((ok) => { const k = new MessageChannel(); k.port1.onmessage = (e) => ok(e.data.wersja); navigator.serviceWorker.controller.postMessage({ typ: 'wersja' }, [k.port2]); })''')
    sprawdz(bool(wersja), f'service worker odpowiada wersją {wersja}')

    ctx.set_offline(True)
    page.reload()
    czekaj_na_start(page)
    sprawdz(page.locator('#offline').is_visible(), 'offline: strona się ładuje i pokazuje pasek braku sieci')
    page.goto(url + '#ustawienia')
    # lista modułów jest w zwiniętych „Informacjach technicznych”: wystarczy, że jest w dokumencie
    page.wait_for_selector('#lista-modulow li', state='attached')
    niedostepne = page.locator('#lista-modulow .stan-niezweryfikowane').count()
    sprawdz(niedostepne == len(BRAKUJACE_MODULY), f'offline: wszystkie moduły z repozytorium dostępne z pamięci (niedostępne tylko te, których pliku nie ma: {BRAKUJACE_MODULY})')
    for plik in ('pozew.json', 'typy/skarga-kasacyjna.json'):
        wczytaj_przyklad(page, url, plik)
        stan = przelicz(page)
        porownaj_z_node(f'offline {plik}', stan['wynik'], wynik_z_node(stan['rozbior']))
    sprawdz(stan_sprawy(page)['wynik']['poziomy'] == [1, 2, 3], 'offline: solver liczy poziomy 1-3 z biblioteką z pamięci')
    page.goto(url + '#biblioteka')
    page.wait_for_selector('.podstawa')
    sprawdz(page.locator('.podstawa').count() >= 2, 'offline: ekran biblioteki')
    page.goto(url + '#formalne')
    page.wait_for_selector('#sprawdz-formalne')
    sprawdz(True, 'offline: kontrole formalne dostępne')
    zrzut(page, 'telefon-offline')
    ctx.set_offline(False)
    sprawdz(not dziennik, f'offline: brak błędów w konsoli {dziennik[:3]}')
    ctx.close()


# ---------------------------------------------------------------- 4. dostępność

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
  const poziomo = document.documentElement.scrollWidth > innerWidth + 1;
  return { male: [...new Set(male)].slice(0, 12), slabe: [...new Set(slabe)].slice(0, 12), poziomo };
}'''


def test_dostepnosci(przegladarka, url):
    print('\nCele dotyku, kontrast i szerokość na telefonie')
    for schemat in ('light', 'dark'):
        ctx = przegladarka.new_context(viewport=TELEFON, service_workers='block', color_scheme=schemat)
        page = ctx.new_page()
        page.on('dialog', lambda d: d.accept())
        page.goto(url + '#rozbior')
        czekaj_na_start(page)
        wczytaj_przyklad(page, url, 'pozew.json')
        for krok in ('zatwierdzanie', 'wynik', 'biblioteka', 'pismo', 'rozbior', 'ustawienia'):
            page.goto(url + f'#{krok}')
            page.wait_for_timeout(400)
            if krok == 'wynik':
                page.wait_for_selector('.usterka-karta')
                page.locator('.usterka-karta summary').first.click()
            if krok == 'biblioteka':
                page.wait_for_selector('.podstawa')
                page.locator('.podstawa summary:has-text("Przesłanki")').first.click()
            w = page.evaluate(SKRYPT_DOSTEPNOSCI)
            sprawdz(not w['male'], f'{schemat}, {krok}: cele dotyku co najmniej 44 px {w["male"]}')
            sprawdz(not w['slabe'], f'{schemat}, {krok}: kontrast tekstu AA {w["slabe"]}')
            sprawdz(not w['poziomo'], f'{schemat}, {krok}: strona nie przewija się w poziomie na telefonie')
            if schemat == 'dark' and krok in ('wynik', 'biblioteka'):
                zrzut(page, f'telefon-ciemny-{krok}')
        ctx.close()


def main():
    global ZRZUTY
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('adres', nargs='?', default='http://localhost:8772/')
    p.add_argument('--zrzuty', help='katalog na zrzuty ekranu')
    p.add_argument('--bez-sejmu', action='store_true', help='pomiń test na żywym API Sejmu')
    p.add_argument('--pamiec-sejmu', default='/tmp/solverito-sejm-pamiec', help='katalog na zapamiętane odpowiedzi API Sejmu')
    p.add_argument('--tylko', help='uruchom tylko wskazane części, po przecinku: przyklady,biblioteka,model,pojedynek,dostepnosc,pwa,sejm')
    a = p.parse_args()
    url = a.adres if a.adres.endswith('/') else a.adres + '/'
    tylko = set(a.tylko.split(',')) if a.tylko else None
    chce = lambda nazwa: tylko is None or nazwa in tylko
    if a.zrzuty:
        ZRZUTY = Path(a.zrzuty)
        ZRZUTY.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        przegladarka = pw.chromium.launch()
        for okno, nazwa in ((TELEFON, 'telefon'), (EKRAN, 'ekran')):
            if chce('przyklady'):
                test_przyklady(przegladarka, url, okno, nazwa)
            if chce('biblioteka'):
                test_biblioteka(przegladarka, url, okno, nazwa)
            if chce('model'):
                test_model(przegladarka, url, okno, nazwa)
            if chce('pojedynek'):
                test_pojedynek(przegladarka, url, okno, nazwa)
        if chce('dostepnosc'):
            test_dostepnosci(przegladarka, url)
        if chce('pwa'):
            test_pwa(przegladarka, url)
        if chce('sejm') and not a.bez_sejmu:
            test_sejm(przegladarka, url, Path(a.pamiec_sejmu))
        przegladarka.close()
    print(f'\n{"Wszystko w porządku." if not BLEDY else f"Błędów: {len(BLEDY)}"}')
    for b in BLEDY:
        print(f'  - {b}')
    sys.exit(1 if BLEDY else 0)


if __name__ == '__main__':
    main()
