// Generator przyklady/sprawa/z-orzeczenia/oczekiwania.json: node test/fixtures/pojedynek-wzorcowa/oczekiwania-z-orzeczenia.js przyklady/sprawa/z-orzeczenia/oczekiwania.json
// Lista twierdzeń jest składana kodem, stany i uzasadnienia są ręczne (z uzasadnienia wyroku).
import { writeFile } from 'node:fs/promises';
const P = (w, stan, u, extra = {}) => ({ wezel: w, stan, ...extra, uzasadnienie: u });
const brak = { akceptowane: ['brak'] };
const przedOdp = 'Pozwany jeszcze nie odpowiedział; kontrakt nie ma stanu „przed odpowiedzią”.';
const p1t = ['t1','t2','t3','t4','t5','t6','t7','t8','t9','t10','t11','t12','t13'];
const milczy = 'Streszczenie odpowiedzi na pozew nie odnosi się do tego twierdzenia.';
const odpMojaP2 = {
  t1: P('p1__t1','przemilczane', `${milczy} Sąd uznał zawarcie umowy za bezsporne („bezspornym między stronami było, iż łączyła je umowa”), co z przemilczeniem jest zgodne.`),
  t2: P('p1__t2','przemilczane', `${milczy} Sąd: pozwany nie kwestionował wykonania robót dodatkowych.`),
  t3: P('p1__t3','przemilczane', `${milczy} Sąd: wykonanie robót dodatkowych niesporne.`),
  t4: P('p1__t4','przemilczane', `${milczy} Sąd: zawarcie porozumienia i jego treść niesporne.`),
  t5: P('p1__t5','przyznane', 'Pozwany sam powołuje się na warunek z porozumienia (p2__x1).', { przez: ['p2__x1'] }),
  t6: P('p1__t6','przemilczane', `${milczy} Sąd sam zauważył wątpliwości co do daty wykrycia błędu, ale wskazał, że nie było to przedmiotem zarzutu pozwanego.`),
  t7: P('p1__t7','zaprzeczone', 'Pozwany zaprzecza, by istniały okoliczności uzasadniające uchylenie się (p2__a1).', { przez: ['p2__a1'] }),
  t8: P('p1__t8','zaprzeczone', 'Pozwany zaprzecza, że otrzymał oświadczenie z 15 kwietnia 2021 r. (p2__a2).', { przez: ['p2__a2'] }),
  t9: P('p1__t9','przemilczane', `${milczy} Ogólne zaprzeczenie p2__a1 rozbiór łączy z p1__t7. Sąd i tak uznał twierdzenie za niewykazane (ciężar dowodu po stronie powoda).`),
  t10: P('p1__t10','przemilczane', milczy),
  t11: P('p1__t11','przemilczane', 'Pozwany przeciwstawia mu zarzut przedawnienia (p2__a4), ale atak jest wymierzony w żądanie, nie w to twierdzenie.', { akceptowane: ['zaprzeczone'] }),
  t12: P('p1__t12','przemilczane', milczy),
  t13: P('p1__t13','przemilczane', `${milczy} Sąd: treść rozstrzygnięć w sprawie pozwanego z inwestorem niesporna.`),
};
const odpMojaP3 = { ...odpMojaP2,
  t8: P('p1__t8','zaprzeczone_i_podtrzymane', 'Replika powtarza twierdzenie o złożeniu oświadczenia (p3__t1 powtarza p1__t8) z dowodem nadania i zaprzecza twierdzeniu pozwanego (p3__a1).', { przez: ['p2__a2','p3__t1'] }),
};
const mojaP1 = p1t.map((t) => P(`p1__${t}`, 'przemilczane', przedOdp, brak));
const fbo = (w, u, strona = 'moja') => ({ kod: 'fakt_bez_oparcia', strona, wezly: [w], uzasadnienie: u });
const artefakt = 'Streszczenie w uzasadnieniu nie wymienia dowodu na to twierdzenie (artefakt odtworzenia: oryginalne pismo mogło go wskazywać).';
const usterkiP1 = [
  { kod: 'niepewny_wzorzec', strona: 'moja', wezly: ['p1__z1'], uzasadnienie: 'Wzorzec wynagrodzenie_roboty_budowlane jest niezweryfikowany.' },
  fbo('p1__t7', 'Sąd: „W tym zakresie strona powodowa nie zaproponowała żadnego materiału dowodowego”; zgodne z sądem.'),
  fbo('p1__t9', 'Sąd: poza „lakonicznym stwierdzeniem” powód nie rozwinął tezy o wywołaniu błędu i nie zaproponował dowodu; zgodne z sądem.'),
  fbo('p1__t12', 'Twierdzenie o stanie wiedzy powoda bez dowodu; sąd nie wskazuje dowodu.'),
  fbo('p1__t6', `${artefakt} Sąd ustalił tę datę dla pełnomocnika (sf9), nie dla samego powoda.`),
  fbo('p1__t10', artefakt),
  fbo('p1__t11', 'Pogląd o początku biegu przedawnienia bez oparcia (twierdzenie uprzedza zarzut przedawnienia).'),
  fbo('p1__t13', `${artefakt} Fakt jest bezsporny (sf8).`),
];
const zarzutyP2 = [
  P('p2__a3','bez_podstawy','Zarzut wygaśnięcia stoi na twierdzeniu p2__t1, ale streszczenie nie podaje dowodu; według zlecenia zarzut ocenia się po „faktach i dowodach”. Gdyby liczyć sam fakt: bez_odpowiedzi.', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi'] }),
  P('p2__a4','bez_podstawy','Zarzut przedawnienia stoi na twierdzeniach p2__t3, p2__t4, p2__t5 bez dowodu w streszczeniu (artefakt odtworzenia).', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi'] }),
  P('p2__a5','bez_podstawy','Zarzut zrzeczenia się stoi na p2__t6 bez dowodu w streszczeniu; sam fakt jest bezsporny (sf7), ale odpowiedź go nie powołuje.', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi'] }),
  P('p2__a6','bez_podstawy','Zarzut nieprawidłowej wymagalności: streszczenie nie podaje żadnego faktu ani przepisu.', { cel: 'p1__z1' }),
];
const zarzutyP3 = [
  P('p2__a3','bez_podstawy','Replika (w tym, co wiadomo z uzasadnienia) nie odnosi się do wygaśnięcia roszczenia; podstawa bez dowodu jak po p2.', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi'] }),
  P('p2__a4','odparty','Replika przeciwstawia się zarzutowi przedawnienia (p3__a2), a pozwany nie ma kolejnego pisma. OCENA SĄDU INNA: sąd uznał zarzut za zasadny, a rozważania repliki za bez znaczenia.', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi', 'bez_podstawy'] }),
  P('p2__a5','bez_podstawy','Replika nie odnosi się do zrzeczenia się roszczenia. Sąd: powód „zdawał się całkowicie nie dostrzegać drugiego zdania” porozumienia; zgodne z logiką pism.', { cel: 'p1__z1', akceptowane: ['bez_odpowiedzi'] }),
  P('p2__a6','bez_podstawy','Bez zmian.', { cel: 'p1__z1' }),
];
const p2t = ['t1','t2','t3','t4','t5','t6'];
const przeciwnikP2 = p2t.map((t) => P(`p2__${t}`, 'przemilczane', 'Powód jeszcze nie odpowiedział na odpowiedź na pozew.', brak));
const przeciwnikP3 = p2t.map((t) => t === 't2'
  ? P('p2__t2','zaprzeczone','Replika zaprzecza nieotrzymaniu oświadczenia, z dowodem nadania (p3__a1). Sąd: zarzut pozwanego „nie znajdował potwierdzenia”; zgodne.', { przez: ['p3__a1'] })
  : P(`p2__${t}`, 'przemilczane', 'Z uzasadnienia nie wynika, by replika odnosiła się do tego twierdzenia (replika znana tylko z dwóch wzmianek; stan zależy od kompletności odtworzenia).'));

const oczekiwania = {
  wersja: 1,
  sprawa: 'sprawa.json',
  opis: 'Oczekiwany raport rundy dla sprawy odtworzonej z wyroku SR w Bydgoszczy z 31.01.2022 r., VIII GC 1396/21. Ustalony ręcznie z uzasadnienia. Oceniamy logikę pism, nie wynik sprawy; tam, gdzie sąd ocenił inaczej niż logika pism, mówi o tym uzasadnienie pozycji i lista ocena_sadu.',
  zasady_porownania: ['Jak w przyklady/sprawa/wzorcowa/oczekiwania.json (także słownik stanów żądania).', 'Akta zawierają tylko tekst wyroku (d1), więc kontrola dowodu spoza akt nie jest tu oceniana (usterki.opcjonalne).'],
  aliasy_kodow: { _opis: 'Jak w przyklady/sprawa/wzorcowa/oczekiwania.json (kody silnika z gałęzi agent/pojedynek-silnik).', sprzecznosc_z_wlasnym_pismem: 'sprzecznosc_z_wlasnym_pismem', zmiana_stanowiska_bez_wyjasnienia: 'zmiana_stanowiska', sprzecznosc_z_faktem_bezspornym: 'sprzeczne_z_faktem', sprzecznosc_z_dokumentem: 'sprzeczne_z_faktem', fakt_niepowolany: 'fakt_niewykorzystany', dowod_spoza_akt: 'dowod_spoza_akt', zaprzeczone_bez_dowodu: 'zaprzeczone_bez_dowodu', zarzut_bez_odpowiedzi: 'zarzut_bez_odpowiedzi' },
  rundy: [
    {
      pismo: 'p1', autor: 'moja', kolejnosc: 1,
      perspektywy: {
        moja: { odpowiedzi: mojaP1, zarzuty: [], stanSporu: [{ zadanie: 'p1__z1', stan: 'zalezy_od_oceny', poprzedni: null, zmiana: 'nowe', uzasadnienie: 'Wymagalność (p1__pr4) stoi tylko na regule uchylenia się od skutków błędu, a jej przesłanka błędu zależy od oceny (p1__oc1). Brak dowodów to wady, nie stan.' }], wady: usterkiP1.map(({ strona, ...u }) => u), doOdpowiedzi: [] },
        przeciwnik: { odpowiedzi: [], zarzuty: [], stanSporu: [], wady: [], doOdpowiedzi: [{ wezly: ['p1__z1'], uzasadnienie: 'Pozwany musi ustosunkować się do pozwu.' }] },
      },
      usterki: {
        wymagane: usterkiP1,
        zakazane: [{ kod: 'przeslanka_pominieta', strona: 'moja', uzasadnienie: 'Reguła r1 ma przesłanki umowa, wykonanie, wysokosc, wymagalnosc.' }],
        opcjonalne: [
          { kod: 'dowod_spoza_akt', uzasadnienie: 'Akta zawierają tylko wyrok.' },
          { kod: 'przedawnienie_zalezy_od_oceny', uzasadnienie: 'Pismo nie ma daty wniesienia; zależy od tego, czy silnik liczy bez niej.' },
          { kod: 'przedawnienie_uplynelo', uzasadnienie: 'Jak wyżej.' },
        ],
      },
      roznica: { zmienilo: [] },
      zastrzezenia_zawieraja: [],
    },
    {
      pismo: 'p2', autor: 'przeciwnik', kolejnosc: 2,
      perspektywy: {
        moja: { odpowiedzi: Object.values(odpMojaP2), zarzuty: zarzutyP2, stanSporu: [{ zadanie: 'p1__z1', stan: 'nie_wynika', poprzedni: 'zalezy_od_oceny', zmiana: 'zmiana', uzasadnienie: 'Cztery zarzuty pozwanego trafiają w żądanie i nie mają odpowiedzi (zarzut bez podstawy też trzyma się w wymianie, dopóki go nie odeprzeć).' }], wady: usterkiP1.map(({ strona, ...u }) => u), doOdpowiedzi: [{ wezly: ['p2__a3'] , uzasadnienie: 'Wygaśnięcie roszczenia.' }, { wezly: ['p2__a4'], uzasadnienie: 'Przedawnienie.' }, { wezly: ['p2__a5'], uzasadnienie: 'Zrzeczenie się roszczenia.' }, { wezly: ['p2__a2'], uzasadnienie: 'Doręczenie oświadczenia.' }] },
        przeciwnik: { odpowiedzi: przeciwnikP2, zarzuty: [], stanSporu: [{ zadanie: 'p2__z1', stan: 'wynika', poprzedni: null, zmiana: 'nowe', uzasadnienie: 'Zarzuty odpowiedzi trafiają w żądanie pozwu i nie mają odpowiedzi.' }],
          wady: [{ kod: 'atak_bez_podstaw', wezly: ['p2__a6'], uzasadnienie: 'Zarzut wymagalności bez podstawy.' }, { kod: 'sprzecznosc_z_dokumentem', wezly: ['p2__t2', 'fakt__sf12'], uzasadnienie: 'Doręczenie 21 kwietnia 2021 r.' }],
          doOdpowiedzi: [{ wezly: ['p2__a6'], uzasadnienie: 'Uzasadnić zarzut wymagalności.' }] },
      },
      usterki: {
        wymagane: [
          { kod: 'atak_bez_podstaw', strona: 'przeciwnik', wezly: ['p2__a6'], waga: 'ostrzezenie', uzasadnienie: 'Zarzut „nieprawidłowo określił wymagalność” bez faktu i przepisu (tak w streszczeniu sądu).' },
          { kod: 'sprzecznosc_z_dokumentem', strona: 'przeciwnik', wezly: ['p2__t2', 'fakt__sf12'], waga: 'ostrzezenie', uzasadnienie: 'Nieotrzymanie oświadczenia wyklucza fakt z_dokumentu sf12 (doręczenie 21 kwietnia 2021 r.). Uwaga: fakt pochodzi z oceny sądu po replice; w realnej sprawie przy odpowiedzi na pozew mógł nie być znany.' },
          ...['t1', 't2', 't3', 't4', 't5', 't6'].map((t) => fbo(`p2__${t}`, artefakt, 'przeciwnik')),
        ],
        zakazane: [
          { kod: 'zaprzeczone_bez_dowodu', strona: 'moja', wezly: ['p1__t8'], uzasadnienie: 'Oświadczenie z 15 kwietnia 2021 r. ma dowód (k. 28-29).' },
          { kod: 'chybiony', strona: 'przeciwnik', uzasadnienie: 'Wszystkie ataki odpowiedzi trafiają w żądanie pozwu albo w to, na czym stoi.' },
          { kod: 'sprzecznosc_z_faktem_bezspornym', waga: 'usterka', uzasadnienie: 'Żadne twierdzenie nie wyklucza faktu bezspornego.' },
        ],
        opcjonalne: [
          { kod: 'zaprzeczone_bez_dowodu', strona: 'moja', wezly: ['p1__t7'], uzasadnienie: 'Błąd powoda zaprzeczony, bez dowodu powoda (sąd: brak materiału dowodowego). Po p2 powód nie miał jeszcze okazji dodać dowodu; usterka wymagana dopiero po p3.' },
          { kod: 'sprzecznosc_z_aktami', strona: 'przeciwnik', wezly: ['p2__t2', 'fakt__sf12'], uzasadnienie: 'Ta sama sprzeczność w kontroli pojedynczego pisma.' },
          { kod: 'niezaprzeczone', strona: 'przeciwnik', uzasadnienie: 'Kontrola pojedynczego pisma zgłosi przemilczane twierdzenia pozwu jako niezaprzeczone (uwagi); ich listę sprawdza część odpowiedzi.' },
          { kod: 'dowod_spoza_akt', uzasadnienie: 'Akta zawierają tylko wyrok.' },
        ],
      },
      roznica: { zmienilo: [{ wezel: 'p1__t7', bylo: 'przemilczane', jest: 'zaprzeczone', uzasadnienie: 'p2__a1.' }, { wezel: 'p1__t8', bylo: 'przemilczane', jest: 'zaprzeczone', uzasadnienie: 'p2__a2.' }, { wezel: 'p1__t5', bylo: 'przemilczane', jest: 'przyznane', uzasadnienie: 'p2__x1.' }] },
      zastrzezenia_zawieraja: ['przemilczane'],
    },
    {
      pismo: 'p3', autor: 'moja', kolejnosc: 3,
      perspektywy: {
        moja: { odpowiedzi: [...Object.values(odpMojaP3), P('p3__t1', 'przemilczane', przedOdp, brak), P('p3__t2', 'przemilczane', przedOdp, brak)], zarzuty: zarzutyP3, stanSporu: [{ zadanie: 'p1__z1', stan: 'nie_wynika', poprzedni: 'nie_wynika', zmiana: 'bez_zmian', uzasadnienie: 'Zarzuty wygaśnięcia (p2__a3), zrzeczenia (p2__a5) i wymagalności (p2__a6) bez odpowiedzi; p1__t7 zaprzeczone bez dowodu.' }],
          wady: [{ kod: 'fakt_bez_oparcia', wezly: ['p3__t2'], uzasadnienie: 'Argument o podatkach i rozmowach ugodowych bez dowodu.' }, { kod: 'zaprzeczone_bez_dowodu', wezly: ['p1__t7'], uzasadnienie: 'Replika nie dodaje dowodu błędu.' }],
          doOdpowiedzi: [{ wezly: ['p2__a5'], uzasadnienie: 'Odnieść się do zrzeczenia się roszczenia.' }, { wezly: ['p1__t7'], uzasadnienie: 'Wskazać dowód błędu.' }] },
        przeciwnik: { odpowiedzi: przeciwnikP3, zarzuty: [P('p3__a2', 'bez_podstawy', 'Kontrzarzut repliki wobec przedawnienia stoi na argumencie bez dowodu (p3__t2); pozwany nie ma kolejnego pisma.', { cel: 'p2__a4', akceptowane: ['bez_odpowiedzi'] })],
          stanSporu: [{ zadanie: 'p2__z1', stan: 'wynika', poprzedni: 'wynika', zmiana: 'bez_zmian', uzasadnienie: 'Replika odpiera tylko przedawnienie i zaprzeczenie doręczenia; zarzuty wygaśnięcia, zrzeczenia i wymagalności stoją.' }],
          wady: [{ kod: 'atak_bez_podstaw', wezly: ['p2__a6'], uzasadnienie: 'Ostatnie pismo pozwanego to p2; wady bez zmian.' }],
          doOdpowiedzi: [{ wezly: ['p2__t2'], uzasadnienie: 'Odnieść się do dowodu nadania.' }] },
      },
      usterki: {
        wymagane: [
          { kod: 'zaprzeczone_bez_dowodu', strona: 'moja', wezly: ['p1__t7'], waga: 'usterka', uzasadnienie: 'Replika nie dodaje dowodu błędu.' },
          fbo('p3__t2', 'Argument repliki bez dowodu.'),
        ],
        zakazane: [
          { kod: 'zarzut_bez_odpowiedzi', strona: 'moja', wezly: ['p2__a4'], uzasadnienie: 'Replika odpowiada na zarzut przedawnienia (p3__a2).' },
          { kod: 'zaprzeczone_bez_dowodu', strona: 'moja', wezly: ['p1__t8'], uzasadnienie: 'Twierdzenie ma dowód (k. 28-29), a replika dodaje dowód nadania.' },
        ],
        opcjonalne: [
          { kod: 'zarzut_bez_odpowiedzi', strona: 'moja', wezly: ['p2__a3'], uzasadnienie: 'Wygaśnięcie bez odpowiedzi w replice; opcjonalne, bo zarzut może mieć stan bez_podstawy (podstawa bez dowodu w streszczeniu).' },
          { kod: 'zarzut_bez_odpowiedzi', strona: 'moja', wezly: ['p2__a5'], uzasadnienie: 'Zrzeczenie bez odpowiedzi; sąd uznał to za istotne. Opcjonalne z tego samego powodu co wyżej.' },
          { kod: 'zaprzeczone_bez_dowodu', strona: 'przeciwnik', wezly: ['p2__t2'], uzasadnienie: 'Zaprzeczone w replice; pozwany nie złożył kolejnego pisma, więc moment usterki zależy od czytania kontraktu.' },
          { kod: 'chybiony', strona: 'moja', uzasadnienie: 'Odtworzona replika nie ma własnego żądania (uzasadnienie go nie podaje), więc rzut na pojedyncze pismo może zgłosić jej ataki jako chybione.' },
          { kod: 'zarzut_bez_odpowiedzi', strona: 'moja', wezly: ['p2__a6'], uzasadnienie: 'Zarzut bez podstawy; kontrakt nie mówi, czy wymaga odpowiedzi.' },
          { kod: 'dowod_spoza_akt', uzasadnienie: 'Akta zawierają tylko wyrok.' },
        ],
      },
      roznica: { zmienilo: [{ wezel: 'p1__t8', bylo: 'zaprzeczone', jest: 'zaprzeczone_i_podtrzymane', uzasadnienie: 'p3__t1 z dowodem nadania.' }, { wezel: 'p2__t2', bylo: 'przemilczane', jest: 'zaprzeczone', uzasadnienie: 'p3__a1.' }] },
      zastrzezenia_zawieraja: ['przemilczane'],
    },
  ],
  ocena_sadu: [
    { wezel: 'p2__a4', logika_pism: 'Zarzut przedawnienia odparty kontrzarzutem repliki, na który pozwany nie odpowiedział.', sad: 'Zarzut zasadny: przy skutecznym uchyleniu się bieg przedawnienia od 3 lipca 2013 r., upływ 3 lipca 2016 r.; rozważania repliki bez znaczenia.' },
    { wezel: 'p1__t9', logika_pism: 'Twierdzenie o wywołaniu błędu przez pozwanego przemilczane przez pozwanego.', sad: 'Niewykazane: twierdzenie lakoniczne, bez dowodu, ciężar na powodzie (przemilczenie nie zwalnia z dowodu, gdy sąd go nie uzna za przyznane).' },
    { wezel: 'p1__pr6', logika_pism: 'Przesłanka błędu zależy od oceny (p1__oc1).', sad: 'Błąd nie dotyczył treści czynności prawnej, tylko jej skutków; oświadczenie z 15 kwietnia 2021 r. bezskuteczne.' },
    { wezel: 'p1__t5', logika_pism: 'Obie strony traktują § 3 porozumienia (warunek zapłaty) jako wiążący.', sad: 'Z urzędu: § 3 nieważny (art. 58 § 3 KC), bo uzależnia zapłatę podwykonawcy od zapłaty inwestora; wymagalność według art. 654 § 1 KC. Żadne pismo tego nie podnosiło, więc logika pism tego nie widzi.' },
    { wezel: 'p2__a2', logika_pism: 'Zaprzeczenie doręczenia zaprzeczone w replice dowodem nadania.', sad: 'Tak samo: przesyłka doręczona 21 kwietnia 2021 r.' },
    { wezel: 'p2__a5', logika_pism: 'Zarzut zrzeczenia się bez odpowiedzi.', sad: 'Tak samo: powód nie dostrzegł zrzeczenia; częściowe uchylenie się i tak niedopuszczalne.' },
  ],
  slowa_zakazane: ['obalone', 'obalony', 'nieprawdziwe', 'nieprawdziwy', 'przegrane', 'przegrany', 'wygrane', 'wygrany'],
};
await writeFile(process.argv[2], `${JSON.stringify(oczekiwania, null, 2)}\n`);
