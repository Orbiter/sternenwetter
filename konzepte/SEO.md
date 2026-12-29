# SEO-Konzept für Sternenwetter

**Stand 29. Dezember 2026 · Analyse und Vorschlag für die nächsten Veröffentlichungen**

[Zum Implementierungsplan mit Checkliste und Abnahmekriterien](SEO-Implementierungsplan.md)

Wer über die Suche kommt, soll gleich erkennen, **was sich am gewählten Ort wann beobachten lässt**. Bei der Bestandsaufnahme standen die Erklärungen auf dem Handy oft weit unter der interaktiven Anwendung. Die erste Ausbaustufe kommt mit den bestehenden URLs aus.

Die ersten Beispiele **Berlin, Jupiter und ISS** stehen für drei unterschiedliche Fragen. Wann wird es bei mir dunkel? Wo finde ich einen Planeten? Wann zieht die Raumstation über meinen Standort? Der lokale Stand enthält inzwischen passende Einstiege für alle neun Ortsseiten und acht Objektseiten. Veröffentlichung und Auswertung stehen noch aus.

| Reihenfolge | Entscheidung | Woran wir die Verbesserung erkennen |
| --- | --- | --- |
| 1 | Relative Navigation erhalten und beide ISS-Adressen gleich behandeln | Die gleichen Dateien funktionieren auf der Festplatte und im Web. Beide ISS-Aufrufe im Web aktivieren den ISS-Filter. |
| 2 | Drei Einstiege umgestalten und interne Links prüfen | Die erste Ansicht beantwortet die jeweilige Frage. Interne Links bleiben in der geöffneten Kopie. |
| 3 | Januar und August 2027 als Monatsübersichten ausarbeiten | Besucher können die Beobachtungsnacht auswählen und gelangen direkt zum passenden Termin. |
| 4 | Suchdaten nach der Veröffentlichung für jede überarbeitete Seite auswerten | Für konkrete Suchfragen erscheint die dafür vorgesehene Seite und erhält passende Klicks. |

## 1. Was heute schon funktioniert

Am 29. Dezember habe ich alle Adressen der öffentlich ausgelieferten [Sitemap](../docs/sitemap.xml) ohne Weiterleitungsverfolgung abgerufen, das ausgelieferte HTML mit dem lokalen Stand unter `docs/` verglichen und die internen Links ab der Startseite verfolgt. Hinzu kamen Stichproben in Chrome mit 390 × 844 CSS-Pixeln und zwei isolierte Durchläufe der Ereigniswartung.

| Prüfung | Ergebnis |
| --- | --- |
| Bestand | 1 Startseite, 9 Orte, 8 Objekte, 9 Ratgeber, 19 Einzeltermine und 21 Übersichten. Letztere verteilen sich auf 1 Gesamtübersicht, 4 Jahre und 16 Monate. |
| Erreichbarkeit | Alle 67 Sitemap-URLs lieferten HTTP 200. Jede hatte genau eine passende kanonische URL, einen eigenen Seitentitel und eine eigene Meta-Beschreibung. |
| Interne Wege | Im statischen HTML waren 20 weitere Seiten mit einem, 30 mit zwei und 16 mit drei Klicks erreichbar. Dabei wurden Verzeichnis und zugehörige `index.html` zusammengezählt und Parameter und Sprungmarken ignoriert. Keine verwaiste Sitemap-Seite. |
| Ortsseiten | Alle neun sind über die Fußzeilen der 19 App-Seiten und die Ortsvergleiche der 19 Einzeltermine erreichbar. Der [Stationskatalog](../docs/js/catalog.js) enthält 180 Orte. Eine Wetterstation braucht keine eigene Suchseite. |
| Aktualität | Alle 19 aktiven Einzeltermine enthalten `unavailable_after`. Die acht dauerhaften Ereignisratgeber verlinken auf die nächste bestätigte Ausgabe oder den Kalender. |

Die Struktur und die genannten Zählwerte stimmen lokal und öffentlich überein. Der lokale Stand enthält zusätzlich die neuen Wolkenmodule. Die öffentliche Startseite band sie zum Prüfzeitpunkt noch nicht ein. Die folgenden Suchanfragen sind **Arbeitshypothesen**. Für diese Analyse lagen keine Daten aus der Search Console zu Indexierung, Impressionen, Klickraten oder Positionen vor. Die mobile Stichprobe liefert keine Felddaten zur Ladeleistung.

### Interne Links und öffentliche Adressen

Für die Festplatte, einen Web-Unterpfad und die öffentliche Website verwenden wir dieselben Dateien. Ein Klick bleibt in der jeweils geöffneten Kopie. Weder ein Webserver noch eine Weiterleitung ist für die Navigation erforderlich. HTTPS bleibt beim Hosting.

| Verwendung | Beispiel von der Seite `ereignisse/2027/08/perseiden.html` aus |
| --- | --- |
| Zur Monatsübersicht | `index.html` im selben Ordner |
| Zum Kalender mit Ortswahl | `../../../index.html?ort=berlin#special` |
| Zum Ratgeber | `../../../wissen/perseiden.html` |
| Öffentliche Kennzeichnung des Termins in Canonical, Sitemap und Vorschau | `https://sternenwetter.de/ereignisse/2027/08/perseiden.html` |

Auch nachträglich erzeugte Links, Bilder, Skripte und Stylesheets verwenden dokumentrelative Pfade. Ein führender Schrägstrich würde auf der Festplatte zum Wurzelverzeichnis führen. Die explizite Datei `index.html` funktioniert auch ohne automatische Verzeichnisauflösung. Externe Quellen und Dienste behalten ihre eigenen Adressen. Die Teilen-Funktion erzeugt auf Wunsch eine vollständige Adresse, damit Empfänger den Termin öffnen können und lokale Dateipfade privat bleiben.

## 2. Welcher Inhalt gehört auf welche Seite?

| Beispiel einer Suchanfrage | Dauerhaftes Ziel | Erste Antwort und nächster Schritt |
| --- | --- | --- |
| „Kann ich heute Sterne sehen?“ | [Startseite](../docs/index.html) | Ort mit Herkunft der Auswahl zeigen. Nächstes geeignetes Zeitfenster oder den Grund für fehlende Sicht nennen. Zur Nachtübersicht führen. |
| „Sternenhimmel Berlin heute“ | [Berlin](../docs/orte/berlin.html) | Dunkelheit in Berliner Ortszeit, Mondlicht und Bewölkung getrennt beantworten. Zur Karte für Berlin führen. |
| „Wo steht Jupiter heute Abend?“ | [Jupiter](../docs/objekte/jupiter.html) | Ort, Richtung, Höhe und geeignete Uhrzeit nennen. Bei fehlender Sicht erklären, wann der nächste Versuch sinnvoll ist. Zur passenden Kartenstunde führen. |
| „Wann sehe ich die ISS?“ | [ISS](../docs/objekte/iss.html) | Ort, Filter und Stand der Bahndaten direkt bei der Berechnung zeigen. Einen nicht bestätigbaren Überflug von fehlenden Daten unterscheiden. |
| „Wie beobachte ich die Perseiden?“ | [Perseiden-Ratgeber](../docs/wissen/perseiden.html) | Den Meteorstrom und geeignete Bedingungen erklären. Zur nächsten bestätigten Beobachtungsnacht führen. |
| „Perseiden August 2027 Uhrzeit“ | [Perseiden 2027](../docs/ereignisse/2027/08/perseiden.html) | Datum, Maximum und tatsächlich dunkle Beobachtungszeiten nach Ort unterscheiden. Ort wählen oder den Termin teilen. |
| „Himmelsereignisse August 2027“ | [Monatsübersicht](../docs/ereignisse/2027/08/index.html) | Sonnenfinsternis am 2. August und Perseiden am 13. August gegenüberstellen. Welche Beobachtung braucht Tageslicht, welche eine dunkle Nacht? |

Die [sieben Linkklassen](Ereignislinks.md) bleiben erhalten. Nur veröffentlichte Einzeltermine erhalten ein eigenes datiertes Dokument. Zeitstempel, Stationswahl, Filter, Stundenansicht und einzelne Überflüge bleiben teilbare Zustände der passenden Seite. In Sitemap und kanonischen URLs stehen die jeweiligen Grundadressen. Die [ISS-Berechnung](ISS-Sichtungen.md) bleibt interaktiv. Es werden weder Passagen im Release gespeichert noch Kombinationen wie „ISS × Stadt × Datum“ erzeugt.

## 3. Zuerst den Einstieg in die App verbessern

Bei der [Bestandsaufnahme](seo/2026-12-29/README.md) hatten alle 19 App-Seiten dieselbe H1 „Sternenwetter“. Die aktuelle Bewertung ersetzte den ersten erklärenden Absatz in `#answer`. Der eigentliche Ratgeber `#guide` folgte erst hinter dem Kalender. In der mobilen Stichprobe begann er in Berlin rund 14.400 CSS-Pixel unter dem Seitenanfang. Die genaue Position hängt von der Ergebnisliste ab. Berlin, Jupiter und die Startseite zeigten in der ersten Ansicht jeweils eine Wetterbewertung für Jupiter.

**[Berlin als lokaler Pilot](../docs/orte/berlin.html) · [Vorher](seo/2026-12-29/berlin.png) · [Nachher](seo/2026-12-29/berlin-pilot.png)**

> **Sternenhimmel über Berlin**
>
> Wann wird es dunkel genug für Sterne? Achte auch auf Mondlicht und Wolken.

Die [gemeinsame Vorlage](../tools/template.html) trennt für Berlin den festen Einstieg von der berechneten Antwort. Die Links führen zur Nachtübersicht, zur Himmelskarte und zur Juni-Erklärung. Die Zeiten der astronomischen Dunkelheit gelten für die gewählte Nacht in Ortszeit. Mondlicht und Bewölkung beziehen sich auf die Stunde der Himmelskarte. Ohne frische Prognose bleibt die astronomische Auskunft nutzbar und die Bewölkung wird als unbekannt ausgewiesen. Werte für „heute“ gehören weder fest in die Vorlage noch in eine langlebige Seitenbeschreibung.

**[Jupiter als lokaler Pilot](../docs/objekte/jupiter.html) · [Vorher](seo/2026-12-29/jupiter.png) · [Nachher](seo/2026-12-29/jupiter-pilot.png)**

„Wo steht Jupiter heute Abend?“ ist die gemeinsame Frage in Seitentitel, H1 und Beschreibung. Die Seite prüft zuerst die verbleibenden Abendstunden am gewählten Ort. Liegt die beste Zeit der Nacht erst nach Mitternacht, zeigt ein eigener Link den Folgetag und die Uhrzeit. Ohne aktuelle Prognose bezieht sich die Angabe allein auf die Himmelsposition. Die Himmelskarte verwendet dieselbe Stunde wie die Antwort. Eine geteilte oder bewusst gewählte Stunde hat Vorrang. Beim Wechsel zu einem anderen Ziel weichen Überschrift und Jupiter-Hinweise der Ansicht für das gewählte Objekt.

**Übertragung auf die anderen Orte und Himmelsobjekte**

Für jede Stadt berechnet der [Generator](../tools/build-observing.cjs) die Sommernächte des Vergleichsjahrs. [Hamburg](../docs/orte/hamburg.html#guide) erklärt, wie lange die Dämmerung die ganze Nacht anhält. [Wien](../docs/orte/wien.html#guide) zeigt, wie kurz die astronomische Dunkelheit im Juni ist. In der gewählten Nacht können helle Sterne auch schon in der Dämmerung sichtbar sein. Die Seite kennzeichnet diesen Fall bei der Kartenstunde.

[Merkur](../docs/objekte/merkur.html), [Venus](../docs/objekte/venus.html), [Mars](../docs/objekte/mars.html) und [Saturn](../docs/objekte/saturn.html) berücksichtigen die ganze Nacht. Gerade bei den inneren Planeten kann erst der folgende Morgen passen. Beim [Mond](../docs/objekte/mond.html) ergänzen Phase und beleuchteter Anteil die Richtung und Höhe. Für [Sterne](../docs/objekte/sterne.html) stehen Dunkelheit, Mondlicht und Bewölkung im Vordergrund. Alle Einstiege bieten Links zu Karte, Nachtübersicht und einem passenden Ratgeber.

**[ISS als lokaler Pilot](../docs/objekte/iss.html#special) · [Vorher](seo/2026-12-29/iss.png) · [Nachher](seo/2026-12-29/iss-pilot.png) · [Mit Überflug](seo/2026-12-29/iss-berlin.png)**

„Wann sehe ich die ISS?“ steht direkt am Sprungziel des Kalenders. Der feste Einstieg erklärt, wann die Raumstation sichtbar ist. Die Antwort zeigt Ort, Ortszeit, Richtung, Höhe und Wetter zum ersten passenden Überflug. Daneben stehen Filter, Bezugszeit der Bahndaten und Ende der Vorhersage. Der wechselnde Teil ist mit `data-nosnippet` gekennzeichnet. Die [Tests für geteilte Überflüge](../tests/share-results.cjs) prüfen, dass bei einer nicht bestätigten Passage erst eine ausdrückliche Auswahl zur allgemeinen Suche führt.

1. **Marke und Seitenthema trennen.** „Sternenwetter“ bleibt im Kopf. Auf Unterseiten beschreibt die H1 die konkrete Aufgabe, etwa „Jupiter am Himmel finden“ oder „Wann ist die ISS über meinem Ort zu sehen?“. Ein kurzer fester Einstieg bleibt neben der wechselnden Antwort bestehen. Auf der ISS-Seite muss er auch nach dem automatischen Sprung zum Kalender sichtbar sein. Google berücksichtigt für den [Titellink](https://developers.google.com/search/docs/appearance/title-link?hl=de) auch auffällige Überschriften.
2. **Die erste Antwort dem Ziel anpassen.** Berlin beginnt mit der Nacht am Ort, Jupiter mit seiner Himmelsposition und die ISS mit dem Überflugfilter. Bei einer Ortsänderung müssen sichtbarer Seitentext, ausgewählter Ort und gezeigte Daten zusammenpassen. Die Testadresse `/orte/berlin.html?ort=hamburg` zeigte Hamburger Wetter unter Berliner Seitentitel. Beim Wechsel zu einer anderen veröffentlichten Stadt deren Seite verwenden, sonst die allgemeine App mit Ortswahl. Bereits geteilte Links und ihre Zeiten bleiben gültig.
3. **Lokalen Nutzen sichtbar machen.** Die existierende Berliner Tabelle zeigt am 21. Juni im Vergleichsjahr 2026 keine astronomische Dunkelheit. Direkt erklären, was das an diesem Ort für helle Planeten und lichtschwache Ziele bedeutet. Das fest gesetzte [Vergleichsjahr](../tools/build.cjs) ausdrücklich als Beispiel beibehalten oder kontrolliert jährlich aktualisieren. Keine Behauptungen über freie Sicht, Lichtverschmutzung oder gute Beobachtungsplätze allein aus Stationskoordinaten ableiten.
4. **Suchvorschau vor kurzlebigen Werten schützen.** Die Ortsbeschreibung sollte die Frage zur Beobachtungsnacht beantworten. Koordinaten und Höhe bleiben bei den Standortdaten. Die Jupiter-Beschreibung erklärt, wie man Richtung, Höhe und Beobachtungszeit findet. Kurzlebige Messwerte und Ladefehler bei Bedarf gezielt mit [`data-nosnippet`](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag?hl=de) aus Google-Vorschauen nehmen. Den erklärenden Text offen lassen. Die [tatsächliche Vorschau](https://developers.google.com/search/docs/appearance/snippet?hl=de) bestimmt die Suchmaschine.

**Abnahme im Browser** – Mit und ohne JavaScript sind Thema, kurze Erklärung und weiterführende Links lesbar. Auf dem Handy ist der Zweck vor der ersten Interaktion klar. Weder ein abgelaufener Wetterbericht noch ein gespeicherter anderer Ort überschreibt das Thema. Die neue Einleitung verschiebt die eigentliche Bedienung nur um wenige Zeilen.

## 4. Themen verbinden und Termine aktuell halten

**Vom Ort zur Beobachtung.** Heute verlinkt die Fußzeile der App auf alle neun Städte und alle Objektseiten, aber von den acht Ereignisratgebern nur auf die Perseiden. Die [Ereignisübersicht](../docs/ereignisse/index.html) erschließt alle acht. Wichtiger als eine längere Fußzeile sind passende Links bei der jeweiligen Antwort.

| Ausgangspunkt | Lokal umgesetzter Weg |
| --- | --- |
| [Berlin](../docs/orte/berlin.html) | „Wann wird es in Berlin dunkel genug für Sterne?“ zur [Erklärung der Dämmerung](../docs/wissen/astronomische-daemmerung.html#guide) und „Nächste Himmelsereignisse“ zur [aktuellen Auswahl](../docs/ereignisse/index.html) |
| [Jupiter](../docs/objekte/jupiter.html) | „Jupitermonde beobachten“ öffnet den [Kalender für Jupitermonde](../docs/index.html?kategorie=mutual#special) am gewählten Ort. Private Koordinaten bleiben im geöffneten Tab. |
| [Mond](../docs/objekte/mond.html) | „Wie entsteht eine Mondfinsternis?“ zum [Ratgeber](../docs/wissen/mondfinsternis.html), von dort zur nächsten bestätigten Ausgabe und über die Quellen zurück |
| [August 2027](../docs/ereignisse/2027/08/index.html) | Ausgewählte Termine, zugehörige Ratgeber und [alle Ereignisse dieses Monats](../docs/index.html?jahr=2027&monat=08#special) im interaktiven Kalender |

Die Navigation nutzt relative [HTML-Links mit aussagekräftigem Text](https://developers.google.com/search/docs/crawling-indexing/links-crawlable?hl=de). Der [Kalender](../docs/js/event-calendar.js) übernimmt Jahr und Monat zusammen und zeigt die Auswahl unter der Überschrift. Ein geteilter Einzeltermin hat Vorrang. Nach dem letzten bestätigten Termin einer Reihe führt der Ratgeber zu den Sternschnuppen, Mondfinsternissen oder Sonnenfinsternissen im Kalender. Die [Prüfung der Veröffentlichung](../tools/maintain-events.cjs) berücksichtigt diese Ziele auch bei einem Fristwechsel. Die Filter gehören zum Zustand der Anwendung und bleiben außerhalb der Sitemap.

**Monate als Planungshilfe.** 13 der 16 Monatsseiten verweisen auf nur einen eigenen Termin. 2029 und 2030 gibt es jeweils nur einen Monat mit einer Veröffentlichung. Im April 2029 führen Jahr, Monat und Detail so zum selben Apophis-Termin. Das ist ein Anlass zur Prüfung, kein Beleg für schlechte Rankings.

- Alle 16 Monatsseiten tragen lokal die Überschrift „Himmelsereignisse im …“. Der [Januar 2027](../docs/ereignisse/2027/01/index.html) erklärt, warum die Beobachtungsnacht für das Maximum der Quadrantiden am 4. Januar gegen 05:00 Uhr schon am Abend des 3. Januar beginnt. Den genauen Ortsvergleich liefert die Detailseite.
- Im [August 2027](../docs/ereignisse/2027/08/index.html) stehen der Sonnenfinsternis am Tag zwei Perseidennächte gegenüber. Einleitung, Meta-Beschreibung und Empfehlungen berücksichtigen nur noch offene, bestätigte Zeitfenster. Das gilt auch bei der Rückkehr in einen geöffneten Tab. Die partiellen Mondfinsternisse im [Januar](../docs/ereignisse/2028/01/mondfinsternis.html) und [Juli 2028](../docs/ereignisse/2028/07/mondfinsternis.html) nennen den Monat in der Hauptüberschrift.
- Jahr und Monat als stabile Navigationswege behalten. Bleibt nach dem Pilotversuch nur eine Linkliste ohne eigenständige Planungshilfe, die betroffene Übersicht gezielt mit `noindex` kennzeichnen und aus der Sitemap nehmen. Vorher direkte Wege aus der Gesamtübersicht zum Termin sicherstellen. Die Anzahl der Termine allein entscheidet darüber nicht.

**Fristen bleiben verbindlich.** Im lokalen Test zum 4. Januar 2027 um 07:29:02 Uhr MEZ wechselten die Quadrantiden 2027 ins Archiv und der [Ratgeber](../docs/wissen/quadrantiden.html) auf 2028. Die bisherige Adresse bleibt für geteilte Links erhalten. Archivierte, verschobene und unbestätigte Seiten sowie Übersichten ohne offenen bestätigten Termin bleiben außerhalb der Sitemap. [`unavailable_after`](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag?hl=de) ergänzt die bestehende [Veröffentlichungsprüfung](../.github/workflows/event-maintenance.yml). Nach jedem Übergang auch die neu eingeführten Empfehlungen kontrollieren. Die tatsächliche Entfernung aus Suchergebnissen kann sich verzögern.

**Neue Inhalte mit eigenem Nutzen.** Erster Kandidat nach Veröffentlichung der Wolkenfunktionen ist „Warum zeigen Wolkenbild und Vorhersage etwas anderes?“. An einem Beispiel Scanzeit, Prognosestunde und den Fall fehlender Daten erklären. Aus Nachtübersicht und Beobachtungskarte verlinken. Die [Untersuchung zur Wolkenbewegung](Wolkenbewegung.md) rechtfertigt noch kein Versprechen, wann der Himmel aufklart. Weitere Ortsseiten erst ergänzen, wenn Suchanfragen und konkrete lokale Informationen sie rechtfertigen. So vermeiden wir austauschbare [Brückenseiten](https://developers.google.com/search/docs/essentials/spam-policies?hl=de).

## 5. Technische Maßnahmen nach Priorität

| Priorität | Beobachtung | Änderung und Abnahme |
| --- | --- | --- |
| Lokal umgesetzt | Die [ISS-Seite](../docs/objekte/iss.html#special) öffnete zuvor beim Webaufruf ohne Dateiendung den allgemeinen Kalender. | Die Kennzeichnung `data-calendar="iss"` steuert die Auswahl bei beiden Adressen und von der Festplatte. Geteilte Passagen haben Vorrang. Die kanonische Adresse bleibt `/objekte/iss.html`. |
| Beibehalten | 579 statische Links verweisen auf 22 verschiedene Pfade mit `index.html`. Die Sitemap und Canonicals verwenden für dieselben Dokumente Verzeichnisadressen. | Interne Verweise auf die Datei und die öffentlichen Metadaten getrennt prüfen. Die Anzahl der `index.html`-Verweise ist ein Bestandswert. |
| Lokal umgesetzt | Bei der Bestandsaufnahme fehlte `/robots.txt`. | Die erzeugte [robots.txt](../docs/robots.txt) verweist auf die [Sitemap](../docs/sitemap.xml). Archive bleiben für Crawler zugänglich, damit sie [`noindex` lesen können](https://developers.google.com/search/docs/crawling-indexing/block-indexing?hl=de). [`lastmod`](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=de) erst einführen, wenn die letzte wesentliche Änderung je Dokument zuverlässig bekannt ist. |
| Lokal umgesetzt | Die [Startseite](../docs/index.html) enthält [`WebSite`](https://developers.google.com/search/docs/appearance/site-names?hl=de) für den Namen Sternenwetter. 48 Seiten zeigen einen Seitenpfad. | Der [Generator](../tools/site-metadata.cjs) verwendet für [`BreadcrumbList`](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb?hl=de) dieselben Stationen wie die sichtbare Navigation und deren kanonische URLs. Astronomische Phänomene und ISS-Passagen erhalten kein [Veranstaltungs-Markup](https://developers.google.com/search/docs/appearance/structured-data/event). |
| Lokal umgesetzt | 16 der 19 App-Seiten laden `event-data.js` bei Bedarf. Startseite, ISS und Dämmerungsratgeber laden den Katalog sofort. | Im [lokalen Vergleich](seo/2026-12-29/ladeleistung.md) übertragen Berlin und Jupiter beim Einstieg je 61,1 % weniger Daten. Der spätere Sprung zur vollständigen Liste kostet rund 1,85 Sekunden. Direktlinks starten den Kalender sofort. Geteilte Aufrufe, Filter, Dateibetrieb und erneutes Laden nach Fehlern sind geprüft. |

**Beim Teilen** zeigen 45 Dokumente eine [Open-Graph-Vorschau](https://ogp.me/). Die 19 Termine behalten ihre datierten Bilder. Die übrigen 26 Dokumente verwenden je ein gemeinsames Motiv für [Orte](../docs/vorschau/orte.jpg), [Himmelsobjekte](../docs/vorschau/objekte.jpg) und [Ratgeber](../docs/vorschau/wissen.jpg). Titel, Beschreibung und kanonische Zieladresse gehören zur jeweiligen Seite. Die [lokale Vorschau](seo/2026-12-29/vorschaukarten.png) zeigt drei Beispiele ohne Koordinaten und Wetterwerte. Die Darstellung beim Teilen nach der Veröffentlichung getrennt von der Websuche bewerten.

## 6. Reihenfolge und Erfolgskontrolle

1. **Ausgangslage sichern.** Den [Leistungsbericht der Search Console](https://support.google.com/webmasters/answer/7576553?hl=de) für die letzten 28 vollständigen Tage und nach Möglichkeit die Vorjahresperiode exportieren. Nach Seitenfamilie, Suchanfrage, Gerät und Land trennen. Markenanfragen separat betrachten. Per [URL-Prüfung](https://support.google.com/webmasters/answer/9012289?hl=de) die ausgewählte kanonische Adresse und den Indexstatus der drei Pilotseiten, eines Monats und eines Einzeltermins prüfen.
2. **Technische Fehler beheben und drei Einstiege testen.** Zuerst die ISS-Auswahl prüfen, anschließend die öffentlichen Metadaten und die Pilotseiten. In [Generator](../tools/build.cjs), [Vorlage](../tools/template.html) und [Ereignisgenerator](../tools/build-events.cjs) arbeiten. Die [SEO-Prüfung](../tools/seo-audit.py) kontrolliert relative Verweise auf konkrete Dateien. [HTML-Tests](../tests/core.cjs) und die Browsertests für [Berlin](../tests/browser.cjs) und [Jupiter](../tests/jupiter.cjs) prüfen die individuellen Einstiege. Bestehende [Freigabelinks](../tests/share-results.cjs) und Offlineaufrufe mitprüfen.
3. **Nach dem nächsten Crawling prüfen.** Sind die richtigen Seiten für die vorgesehenen Fragen sichtbar? Bleibt die gewählte kanonische URL stabil? Gibt es Treffer für abgelaufene Termine? Bei Fehlern zuerst ausgeliefertes HTML, Zeitpunkt der letzten Veröffentlichung und des letzten Crawls vergleichen.
4. **Nach vier bis acht Wochen entscheiden.** Klicks ohne Markenbegriff, Impressionen und Klickrate je Suchanfrage und Zielseite bei ähnlicher Position vergleichen. Berlin neben Hamburg, Jupiter neben einem weiteren Planeten betrachten. Saison, Sichtbarkeitsperioden und besondere Ereignisse getrennt auswerten. Bei wenigen Impressionen länger beobachten. Für die Kalenderoptimierung zusätzlich die [Core Web Vitals](https://web.dev/articles/vitals?hl=de) im 75. Perzentil je Geräteklasse prüfen, soweit Messwerte vorliegen. Ziel sind LCP ≤ 2,5 s, INP ≤ 200 ms und CLS ≤ 0,1.

**Entscheidung für den weiteren Ausbau** – Bei gemeinsamer Veröffentlichung ändern sich auch Hamburg und die übrigen Planetenseiten. Für jede URL die Entwicklung gegenüber ihrem eigenen Ausgangszeitraum auswerten. Bei vielen Impressionen und wenigen Klicks zuerst Titel und Vorschau prüfen. Erscheint für konkrete Anfragen überwiegend die Startseite, zuerst Themenbezug und interne Verlinkung nachschärfen. Erst danach über zusätzliche Seiten entscheiden.
