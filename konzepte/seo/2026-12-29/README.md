# SEO-Bestandsaufnahme vom 29. Dezember 2026

[Implementierungsplan](../../SEO-Implementierungsplan.md) · [Vollständiger Bericht je Seite](bericht.json) · [Prüfung wiederholen](../../../README.md#seo-inventory)

**Alle 67 URLs der Sitemap sind über statische Links erreichbar.** Die lokale Vorschau des Projektstands `3af6d87` wurde für 11 Uhr MEZ erzeugt. Die Prüfung fand keine defekten internen Links, fehlenden Sprungziele, abweichenden kanonischen Adressen oder Widersprüche zwischen Sitemap und Indexierungsanweisungen.

## Seiten und Wege

Die Prüfung beginnt auf der Startseite. Sie ermittelt den kürzesten Weg über HTML-Links. Sprungmarken und Parameter führen zur jeweiligen Grundseite. Verzeichnis und zugehörige `index.html` zählen als ein Dokument.

| Seitentyp | Dokumente | Davon in der Sitemap | Ausgehende Links auf `index.html` |
| --- | ---: | ---: | ---: |
| Startseite | 1 | 1 | 2 |
| Orte | 9 | 9 | 18 |
| Objekte | 8 | 8 | 16 |
| Ratgeber | 9 | 9 | 66 |
| Ereignisübersicht | 1 | 1 | 11 |
| Jahre | 4 | 4 | 48 |
| Monate | 16 | 16 | 228 |
| Einzeltermine | 19 | 19 | 190 |
| **Gesamt** | **67** | **67** | **579** |

- Von der Startseite sind 20 Seiten mit einem, 30 mit zwei und 16 mit drei Klicks erreichbar.
- Alle 67 Titel und alle 67 Meta-Beschreibungen sind individuell. Die H1 „Sternenwetter“ erscheint auf 19 Seiten. Die H1 „Partielle Mondfinsternis 2028“ steht auf der Januar- und der Juli-Ausgabe.
- Die 579 Verweise betreffen 22 verschiedene Pfade. Davon führen 299 zur Startseite und 122 zur Ereignisübersicht. Änderungen an gemeinsam verwendeten Vorlagen erreichen daher viele Seiten.
- Alle 19 Einzeltermine enthalten eine Ablauffrist. Ab dem simulierten 4. Januar 2027 um 06:29:02,445 UTC bleiben 67 Dokumente erreichbar. 65 stehen noch in der Sitemap. Die Quadrantiden 2027 und die Januarübersicht haben dann `noindex`.

## Erste mobile Ansicht

Ein Klick auf den Seitennamen öffnet den Screenshot. Die letzte Spalte misst den Abstand des Ratgebers `#guide` vom Dokumentanfang in CSS-Pixeln.

| Seite | Ort | Übertragen in Byte | Entpackt in Byte | Beginn des Ratgebers |
| --- | --- | ---: | ---: | ---: |
| [Berlin](berlin.png) | Berlin | 1.370.393 | 3.413.735 | 14.438 px |
| [Jupiter](jupiter.png) | Hamburg | 1.370.143 | 3.413.251 | 14.416 px |
| [ISS](iss.png) | Hamburg | 1.370.166 | 3.413.428 | 6.478 px |

Berlin und Jupiter beginnen jeweils mit einer Auskunft zu Jupiter. Die ISS-Seite springt um 2.209 Pixel zum Himmelskalender. „ISS-Überflüge“ ist dort im Auswahlfeld am unteren Rand des ersten Bildschirms zu lesen. Der Ereigniskatalog `js/event-data.js` beansprucht bei allen drei Aufrufen 841.876 Byte, rund **61,4 Prozent** der übertragenen Daten.

**Messbedingungen.** Je Seite ein frisches Chrome-Profil mit 390 × 844 CSS-Pixeln, deutscher Sprache und Berliner Zeitzone. Die Aufnahme erfolgt nach dem Laden der Schriftarten und der ersten Kalenderberechnung ohne Benutzereingabe. Die [Browserprüfung](../../../tools/seo-mobile.cjs) verwendet die mitgelieferten Wetterdateien und den [ISS-Testdatensatz](../../../tests/iss.json). Der Wetterstand ist zur Prüfzeit veraltet und die App weist darauf hin. Die Testdaten dienen ausschließlich der Wiederholbarkeit.

Der lokale Server lieferte pro Seite 48 Antworten. Er zählt die Antwortinhalte ohne HTTP-Header. Texte, JSON und SVG werden mit gzip komprimiert. Externe Dienste sind gesperrt, die simulierte ISS-Antwort zählt nicht mit. Die Messwerte hängen von Browser, Kompression und Projektstand ab und können von der öffentlichen Website abweichen. Gemessen wurde mit Node 24.24.0, Playwright 1.66.1 und Chrome 159.0.8154.113.

## Abnahme und Grenzen

Zwei getrennte Vorschauen mit `--at 2026-12-29T10:00:00Z` lieferten bytegleiche JSON-Berichte und drei paarweise identische Screenshots. Die [Regressionstests](../../../tests/seo-audit.py) melden einen eingefügten defekten Link und eine falsche kanonische Adresse jeweils mit Quellseite und Ziel. Sie erkennen auch eine ausschließlich über die Sitemap bekannte Seite.

Für den Zeitraum **1. bis 28. Dezember 2026** standen weder ein Export noch ein zugänglicher Search-Console-Bericht für sternenwetter.de zur Verfügung. Ob Google die Seiten tatsächlich indexiert hat und für welche Suchanfragen sie erscheinen, bleibt offen. Der technische Bericht enthält keine Schätzwerte für Impressionen, Klicks oder Positionen.
