# Wytwarza sprawa.json (sprawa w wersji 3 z kontraktu pojedynku) z tekstów obok: python3 -I zrob-sprawe.py
# Dane osób są zmyślone. Pozycje cytatów faktów liczy skrypt, żeby zgadzały się z tekstami dokumentów.
import json

def czytaj(n):
    with open(n, encoding='utf-8') as f:
        return f.read()

dokumenty = [
    {'id': 'd1', 'rola': 'umowa', 'tytul': 'Umowa o roboty budowlane', 'tekst': czytaj('d1-umowa.txt'), 'data': '2025-02-01', 'zlozyl': 'moja'},
    {'id': 'd2', 'rola': 'protokol', 'tytul': 'Protokół odbioru końcowego', 'tekst': czytaj('d2-protokol.txt'), 'data': '2025-04-10', 'zlozyl': 'moja'},
]

def fakt(id, tresc, data, dok, cytat, zatwierdzony):
    tekst = next(d['tekst'] for d in dokumenty if d['id'] == dok)
    od = tekst.index(cytat)
    return {'id': id, 'tresc': tresc, 'data': data, 'status': 'z_dokumentu', 'dokumenty': [dok],
            'fragment': {'dokument': dok, 'cytat': cytat, 'od': od, 'do': od + len(cytat)}, 'zrodlo': 'model', 'zatwierdzony': zatwierdzony}

fakty = [
    fakt('sf1', 'Strony zawarły umowę o roboty budowlane 1 lutego 2025 r.', '2025-02-01', 'd1', 'zawarta w dniu 1 lutego 2025 r. we Wrocławiu', True),
    fakt('sf2', 'Przedstawiciele obu stron dokonali odbioru robót bez zastrzeżeń 10 kwietnia 2025 r.', '2025-04-10', 'd2',
         'W dniu 10 kwietnia 2025 r. przedstawiciele obu stron dokonali odbioru robót bez zastrzeżeń', True),
    fakt('sf3', 'Wynagrodzenie wynosi 50 000 zł', None, 'd1', 'Wynagrodzenie wynosi 50 000 zł', False),
]

def wezly(plik):
    return json.loads(czytaj(plik))

p1 = wezly('p1-rozbior.json')
p2 = wezly('p2-rozbior.json')
sprawa = {
    'format': 'solverito-sprawa',
    'wersja': 3,
    'id': 'sprawa-testowa',
    'nazwa': 'Jan Kowalski przeciwko Budex sp. z o.o. (sprawa testowa rozbioru)',
    'utworzono': '2026-12-04T10:00:00.000Z',
    'zmieniono': '2026-12-04T10:00:00.000Z',
    'strony': {'moja': {'nazwa': 'Jan Kowalski', 'rola': 'powod'}, 'przeciwnik': {'nazwa': 'Budex sp. z o.o.', 'rola': 'pozwany'}},
    'stanFaktyczny': {'tekst': '', 'dokumenty': dokumenty, 'fakty': fakty},
    'pisma': [
        # p1: zatwierdzone wszystko poza o2, więc p1__o2 nie trafia do kontekstu
        {'id': 'p1', 'strona': 'moja', 'typ': 'pozew', 'data': '2025-06-02', 'tekst': czytaj('p1-pozew.txt'), 'rozbior': p1,
         'zatwierdzenia': {w['id']: True for w in p1['wezly'] if w['id'] != 'o2'}},
        {'id': 'p2', 'strona': 'przeciwnik', 'typ': 'odpowiedz_na_pozew', 'data': '2025-07-15', 'tekst': czytaj('p2-odpowiedz.txt'), 'rozbior': p2,
         'zatwierdzenia': {w['id']: True for w in p2['wezly']}},
        {'id': 'p3', 'strona': 'moja', 'typ': 'replika', 'data': '2025-08-20', 'tekst': czytaj('p3-replika.txt'), 'rozbior': None, 'zatwierdzenia': {}},
    ],
    'biezace': 'p3',
    'anonimizacja': None,
}
with open('sprawa.json', 'w', encoding='utf-8') as f:
    json.dump(sprawa, f, ensure_ascii=False, indent=2)
    f.write('\n')
