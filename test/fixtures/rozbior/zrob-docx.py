# Wytwarza pismo.docx do testów rozbior/wczytaj.js: python3 -I zrob-docx.py
# Plik zawiera to, co odczyt musi obsłużyć (przebiegi dzielące słowo, tabulator, podział linii, encje,
# tabelę, wstawkę i usunięcie w trybie śledzenia zmian, kod pola, przypis, pole tekstowe z wersją zapasową)
# oraz jeden plik zapisany bez kompresji.
import zipfile

W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'

document = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document {W}>
<w:body>
<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>APEL</w:t></w:r><w:r><w:t>ACJA POWODA</w:t></w:r></w:p>
<w:p><w:r><w:t>Sygnatura:</w:t></w:r><w:r><w:tab/><w:t>I C 1234/25</w:t></w:r></w:p>
<w:p><w:r><w:t>Zażółć gęślą jaźń &amp; spółka &lt;test&gt;</w:t></w:r><w:r><w:br/><w:t xml:space="preserve">  druga linia akapitu</w:t></w:r></w:p>
<w:p/>
<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Komórka A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Komórka B</w:t></w:r></w:p></w:tc></w:tr></w:tbl>
<w:p><w:r><w:t xml:space="preserve">Wnoszę o </w:t></w:r><w:del w:id="1" w:author="X"><w:r><w:delText>oddalenie </w:delText></w:r></w:del><w:ins w:id="2" w:author="X"><w:r><w:t xml:space="preserve">zmianę </w:t></w:r></w:ins><w:r><w:t>wyroku.</w:t></w:r><w:r><w:footnoteReference w:id="1"/></w:r></w:p>
<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>
<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><w:txbxContent><w:p><w:r><w:t>Tekst w ramce</w:t></w:r></w:p></w:txbxContent></w:drawing></mc:Choice><mc:Fallback><w:pict><w:txbxContent><w:p><w:r><w:t>Tekst w ramce</w:t></w:r></w:p></w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r></w:p>
<w:p><w:r><w:t>Koniec&#160;pisma&#x2026;</w:t></w:r></w:p>
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
</w:body>
</w:document>'''

footnotes = f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:footnotes {W}><w:footnote w:id="1"><w:p><w:r><w:t>Treść przypisu, której nie czytamy.</w:t></w:r></w:p></w:footnote></w:footnotes>'''

content_types = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'''

rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'''

with zipfile.ZipFile('pismo.docx', 'w') as z:
    z.writestr(zipfile.ZipInfo('[Content_Types].xml', (2026, 12, 4, 0, 0, 0)), content_types, compress_type=zipfile.ZIP_STORED)
    for nazwa, tresc in [('_rels/.rels', rels), ('word/document.xml', document), ('word/footnotes.xml', footnotes)]:
        z.writestr(zipfile.ZipInfo(nazwa, (2026, 12, 4, 0, 0, 0)), tresc.encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
