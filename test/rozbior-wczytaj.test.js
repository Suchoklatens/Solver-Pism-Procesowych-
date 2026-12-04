import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tekstZPliku, tekstZDocumentXml, BladWczytania } from '../rozbior/wczytaj.js';
import { katalogZip, plikZZip } from '../rozbior/zip.js';
import { pdfjsNode, tekstZDysku } from '../rozbior/node.js';

const DOCX = new Uint8Array(await readFile(new URL('./fixtures/rozbior/pismo.docx', import.meta.url)));
const bajty = (s) => new TextEncoder().encode(s);

/** Archiwum ZIP bez kompresji (metoda 0), do testów przypadków brzegowych. Suma CRC nie jest sprawdzana przez odczyt. */
function zipBezKompresji(pliki) {
  const czesci = [];
  const katalog = [];
  let poz = 0;
  for (const [nazwa, tresc] of Object.entries(pliki)) {
    const n = bajty(nazwa);
    const d = typeof tresc === 'string' ? bajty(tresc) : tresc;
    const lok = new DataView(new ArrayBuffer(30));
    lok.setUint32(0, 0x04034b50, true); lok.setUint16(4, 20, true); lok.setUint32(18, d.length, true); lok.setUint32(22, d.length, true); lok.setUint16(26, n.length, true);
    const kat = new DataView(new ArrayBuffer(46));
    kat.setUint32(0, 0x02014b50, true); kat.setUint16(6, 20, true); kat.setUint32(20, d.length, true); kat.setUint32(24, d.length, true); kat.setUint16(28, n.length, true); kat.setUint32(42, poz, true);
    czesci.push(new Uint8Array(lok.buffer), n, d);
    katalog.push(new Uint8Array(kat.buffer), n);
    poz += 30 + n.length + d.length;
  }
  const rozmiar = katalog.reduce((a, c) => a + c.length, 0);
  const koniec = new DataView(new ArrayBuffer(22));
  koniec.setUint32(0, 0x06054b50, true); koniec.setUint16(8, Object.keys(pliki).length, true); koniec.setUint16(10, Object.keys(pliki).length, true);
  koniec.setUint32(12, rozmiar, true); koniec.setUint32(16, poz, true);
  const wszystko = [...czesci, ...katalog, new Uint8Array(koniec.buffer)];
  const out = new Uint8Array(wszystko.reduce((a, c) => a + c.length, 0));
  let k = 0;
  for (const c of wszystko) { out.set(c, k); k += c.length; }
  return out;
}

/** Jednostronicowy PDF; `tresc` to strumień rysunku strony. */
function pdf(tresc, zCzcionka = true) {
  const obiekty = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R${zCzcionka ? ' /Resources << /Font << /F1 5 0 R >> >>' : ''} >>`,
    `<< /Length ${tresc.length} >>\nstream\n${tresc}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let s = '%PDF-1.4\n';
  const przesuniecia = [];
  obiekty.forEach((o, i) => { przesuniecia.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = s.length;
  s += `xref\n0 ${obiekty.length + 1}\n0000000000 65535 f \n${przesuniecia.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  s += `trailer\n<< /Size ${obiekty.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return bajty(s);
}

test('wczytywanie: prawdziwy DOCX (akapity, tabulator, podział linii, encje, tabela, zmiany, przypis, ramka)', async () => {
  assert.deepEqual(katalogZip(DOCX).map((p) => [p.nazwa, p.metoda]), [
    ['[Content_Types].xml', 0], ['_rels/.rels', 8], ['word/document.xml', 8], ['word/footnotes.xml', 8],
  ]);
  assert.match(new TextDecoder().decode(await plikZZip(DOCX, '[Content_Types].xml')), /^<\?xml/);
  const tekst = await tekstZPliku('pismo.docx', DOCX);
  assert.equal(tekst, [
    'APELACJA POWODA',
    'Sygnatura:\tI C 1234/25',
    'Zażółć gęślą jaźń & spółka <test>',
    '  druga linia akapitu',
    '',
    'Komórka A',
    'Komórka B',
    'Wnoszę o zmianę wyroku.',
    '1',
    'Tekst w ramce',
    '',
    'Koniec pisma…',
  ].join('\n'));
  assert.ok(!tekst.includes('oddalenie'), 'tekst usunięty w trybie zmian nie wchodzi');
  assert.ok(!tekst.includes('PAGE'), 'kod pola nie wchodzi');
  assert.ok(!tekst.includes('przypisu'), 'przypisy są pomijane');
  assert.equal(tekst.match(/Tekst w ramce/g).length, 1, 'wersja zapasowa ramki nie dubluje tekstu');
  assert.equal(await tekstZDysku(new URL('./fixtures/rozbior/pismo.docx', import.meta.url).pathname), tekst);
});

test('wczytywanie: document.xml z CDATA i komentarzem, DOCX bez treści, uszkodzony ZIP', async () => {
  assert.equal(tekstZDocumentXml('<w:document><!-- k --><w:body><w:p><w:r><w:t><![CDATA[a < b]]></w:t></w:r></w:p></w:body></w:document>'), 'a < b');
  await assert.rejects(tekstZPliku('a.docx', zipBezKompresji({ 'word/inne.xml': '<x/>' })), (e) => e instanceof BladWczytania && /nie ma word\/document\.xml/.test(e.message));
  const zDokumentem = zipBezKompresji({ 'word/document.xml': '<w:document><w:body><w:p><w:r><w:t>Bez kompresji</w:t></w:r></w:p></w:body></w:document>' });
  assert.equal(await tekstZPliku('A.DOCX', zDokumentem), 'Bez kompresji');
  await assert.rejects(tekstZPliku('a.docx', bajty('to nie jest zip, tylko tekst udający dokument')), /nie jest archiwum ZIP/);
  const uciety = DOCX.slice(0, DOCX.length - 10);
  await assert.rejects(tekstZPliku('a.docx', uciety), BladWczytania);
});

test('wczytywanie: .txt z BOM, bez BOM, UTF-16 i Windows-1250; .md wprost', async () => {
  const zBom = new Uint8Array([0xef, 0xbb, 0xbf, ...bajty('Zażółć\r\ngęślą')]);
  assert.equal(await tekstZPliku('pismo.txt', zBom), 'Zażółć\ngęślą');
  assert.equal(await tekstZPliku('notatka.md', bajty('# Apelacja\n')), '# Apelacja\n');
  const utf16 = new Uint8Array([0xff, 0xfe, ...[...'Łódź'].flatMap((z) => [z.charCodeAt(0) & 0xff, z.charCodeAt(0) >> 8])]);
  assert.equal(await tekstZPliku('a.txt', utf16), 'Łódź');
  const cp1250 = new Uint8Array([0xa3, 0xf3, 0x64, 0x9f]); // „Łódź” w Windows-1250
  assert.equal(await tekstZPliku('a.txt', cp1250), 'Łódź');
});

test('wczytywanie: nieznane rozszerzenie, .doc, zły typ danych', async () => {
  await assert.rejects(tekstZPliku('pismo.xlsx', bajty('x')), (e) => e instanceof BladWczytania && /Nieznany format pliku „pismo\.xlsx”/.test(e.message));
  await assert.rejects(tekstZPliku('bez_rozszerzenia', bajty('x')), /Nieznany format/);
  await assert.rejects(tekstZPliku('stare.doc', bajty('x')), /\.doc\) nie jest obsługiwany/);
  await assert.rejects(tekstZPliku('a.txt', 'napis'), /Uint8Array/);
});

test('wczytywanie: PDF z warstwą tekstu przez pdf.js; skan bez tekstu i brak pdf.js dają czytelny błąd', async () => {
  const zTekstem = pdf('BT /F1 12 Tf 72 720 Td (Apelacja powoda od wyroku) Tj 0 -20 Td (Druga linia tekstu pisma) Tj ET');
  const t = await tekstZPliku('pismo.pdf', zTekstem, { pdfjs: pdfjsNode });
  assert.equal(t, 'Apelacja powoda od wyroku\nDruga linia tekstu pisma');
  const skan = pdf('0 0 m 300 300 l S', false);
  await assert.rejects(tekstZPliku('skan.pdf', skan, { pdfjs: pdfjsNode }), (e) => e instanceof BladWczytania && /nie ma warstwy tekstu/.test(e.message));
  await assert.rejects(tekstZPliku('pismo.pdf', zTekstem), /potrzebny jest pdf\.js/);
});
