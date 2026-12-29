# Sternenwetter · Implementierungsplan für SEO

[Zum SEO-Konzept](SEO.md) · [Linkklassen](Ereignislinks.md) · [Ereignispflege](../README.md#event-maintenance) · [Tests](../README.md#verification)

**Stand 29. Dezember 2026 · Veröffentlichung in Schritt 11 noch offen.** Die [automatisierte Bestandsaufnahme](seo/2026-12-29/README.md), die ISS-Verlinkung und der Abgleich der öffentlichen Metadaten sind lokal abgeschlossen. Die Einstiege für alle neun Orte, fünf Planeten, Mond, Sterne und [ISS](../docs/objekte/iss.html#special), die thematischen Links, die Monatsübersichten und die [Vorschaukarten](seo/2026-12-29/vorschaukarten.png) sind umgesetzt. Schritt 2 entfällt. Die [Ladeleistung aus Schritt 12](seo/2026-12-29/ladeleistung.md) wurde vor der Veröffentlichung lokal geprüft.

| Etappe | Schritte | Ergebnis |
| --- | --- | --- |
| Grundlagen | 1, 3–4 | Wiederholbare Prüfung, zuverlässige ISS-Auswahl und konsistente öffentliche Metadaten |
| Drei Pilotseiten | 5–7 | Berlin beantwortet die Ortsfrage, Jupiter die Richtungsfrage und die ISS die Überflugfrage |
| Kalender und Suchvorschau | 8–10 | Passende Verweise, nützliche Monatsseiten und maschinenlesbare Seitenpfade |
| Veröffentlichung | 11 | Geprüfte Pilotseiten auf der öffentlichen Website und dokumentierter Messbeginn |
| Auswertung und Ausbau | 12–14 | Gemessene Ladeleistung, Auswertung der Suchanfragen und gezielter Ausbau |

**Was durchgehend erhalten bleibt.** Die sieben Linkklassen, bisherige geteilte URLs, der Betrieb von der Festplatte und die Archivregeln gelten für jeden Schritt. ISS-Passagen werden beim Aufruf aus den gewählten Filtern berechnet. Für einzelne Überflüge, Stunden oder Kombinationen aus Ort und Objekt entstehen keine indexierbaren Dokumente.

**Ein gemeinsamer Dateibestand für alle Aufrufe.** Interne Navigation und lokale Ressourcen beziehen sich auf die aktuelle Datei. Auch nach einer Ortswahl oder einem Filterwechsel bleiben die Pfade relativ. Verzeichnisse werden über ihre konkrete `index.html` geöffnet. Die öffentliche Adresse steht in Canonical, Sitemap, Vorschau-Metadaten und strukturierten Daten. Beim ausdrücklichen Teilen entsteht eine vollständige Adresse ohne lokalen Dateipfad.

## 1. Die Bestandsaufnahme wiederholbar machen

- [x] Einen [automatisierten SEO-Test](../tools/seo-audit.py) für die lokale Vorschau ergänzen. Von der Startseite aus statische Links verfolgen und die erreichbaren Dokumente mit der Sitemap abgleichen. Titel, Beschreibung, H1, kanonische Adresse, Indexierbarkeit und Linkvarianten nach Seitentyp ausgeben.
- [x] Die bekannten Auffälligkeiten als Ausgangswerte erfassen. Am 29. Dezember waren es 67 Sitemap-URLs, 19 identische App-Überschriften und 579 Verweise auf `index.html`. Die Zahl der aktiven Termine darf sich mit der Zeit ändern.
- [x] Für Berlin, Jupiter und ISS die erste [mobile Ansicht und die übertragenen Datenmengen](seo/2026-12-29/README.md) festhalten. Falls verfügbar, die letzten 28 vollständigen Tage der Search Console nach Suchanfrage und Zielseite sichern. Fehlende Suchdaten im Protokoll vermerken.

**Abnahme.** Zwei Vorschauen zum selben Zeitpunkt liefern denselben Bericht. Ein absichtlich defekter Link und ein falscher Canonical in einer temporären Kopie werden mit Quellseite und Ziel gemeldet. Die technische Prüfung funktioniert auch ohne Zugriff auf die Search Console.

**Geprüft am 29. Dezember 2026.** Zwei unabhängige Vorschauen ergaben bytegleiche Berichte und Screenshots. Die [vier Tests](../tests/seo-audit.py) bestätigen auch die Fehlermeldungen und den Fristwechsel der Quadrantiden. Für die Search Console lag kein zugänglicher Export vor. [Anleitung zur Wiederholung](../README.md#seo-inventory)

## 2. Entfällt · HTTPS bleibt Sache des Hostings

Keine Änderung der Hosting-Einstellungen und keine Weiterleitung in der App. Die [SEO-Prüfung](../tools/seo-audit.py) kontrolliert relative Verweise. Der [Browsertest](../tests/event-pages.cjs) prüft auch die Links zu Karte und Kalender nach der Ortswahl auf der Festplatte und unter einem Web-Unterpfad.

## 3. Beide ISS-Adressen gleich behandeln

- [x] Die ISS-Seite im [Generator](../tools/build.cjs) und in der [App-Vorlage](../tools/template.html) eindeutig kennzeichnen. Im [Kalender](../docs/js/event-calendar.js) die automatische Auswahl an diese Kennzeichnung binden.
- [x] Die [ISS-Seite](../docs/objekte/iss.html#special) lokal prüfen. Auf dem Webserver zusätzlich den Aufruf ohne Dateiendung testen. Einen konkreten geteilten Überflug samt Station, Zeit und Filtern in einer frischen Sitzung prüfen.

**Abnahme.** Beide Aufrufe öffnen dieselbe ISS-Auswahl. Eine ausdrücklich geteilte Passage behält Vorrang. Die Hauptadresse bleibt `/objekte/iss.html`. Im Build erscheinen keine vorberechneten Überflüge.

**Lokal geprüft am 29. Dezember 2026.** Chrome und Firefox öffneten denselben geteilten Überflug direkt von der Festplatte und unter einem lokalen Web-Unterpfad mit und ohne `.html`. Trotz `?ort=hamburg` blieb Berlin aus dem geteilten Überflug maßgeblich. Mit den [Testbahndaten](../tests/iss.json) und den Filtern für Uhrzeit, Höhe und Südost ergab sich am 28. Dezember 2026 jeweils ein Treffer von 05:08:17 bis 05:08:49 Uhr MEZ. Der [Browsertest](../tests/share-results.cjs) prüft auch die allgemeine ISS-Auswahl und das erneute Teilen. Die Sitemap enthält weiterhin nur eine ISS-Seite.

## 4. Öffentliche Metadaten und Sitemap abgleichen

- [x] Prüfen, ob Canonical, Sitemap und vorhandene `og:url`-Angaben dieselbe öffentliche Adresse nennen. Die interne Navigation auf relative Dateipfade einschließlich `index.html` ausrichten.
- [x] Die [Build-Prüfung](../tools/verify-site.cjs) und die [öffentliche Prüfung](../tools/check-event-release.cjs) um `robots.txt` ergänzen.
- [x] [robots.txt](../docs/robots.txt) mit der öffentlichen Sitemap-Adresse erzeugen und im Auslieferungspaket prüfen. Archivseiten für Crawler erreichbar halten. Änderungsdaten erst aufnehmen, wenn der letzte inhaltliche Wechsel je Seite bekannt ist.

**Abnahme.** Die öffentlichen Metadaten sind konsistent. Dieselben Dateien funktionieren unter einem HTTP-Unterpfad und direkt von der Festplatte. Relative Verweise auf `index.html` sind erwünscht. Alte Links, Zeitstempel und Sprungziele funktionieren weiterhin.

**Lokal geprüft am 29. Dezember 2026.** Die [gemeinsame URL-Bildung](../tools/site-urls.cjs) liefert für 67 Seiten dieselben Adressen wie die [Sitemap](../docs/sitemap.xml). Alle 19 vorhandenen `og:url`-Angaben stimmen überein. Nach dem simulierten Ende der Quadrantiden bleiben 67 Seiten erreichbar und 65 in der Sitemap. Der HTTP-Abgleich bestätigte jeweils 89 Dateien am Serverstamm und unter `himmel/`. Die Browserprüfungen deckten auch den direkten Dateiaufruf und geteilte Termine ab. Die Prüfung auf der öffentlichen Domain folgt mit der Veröffentlichung in Schritt 11.

## 5. Berlin als erste Ortsseite umsetzen

- [x] In der gemeinsamen Vorlage Überschrift und dauerhafte Einleitung von der wechselnden Antwort in `#answer` trennen. Zunächst nur Berlin auf das neue Muster umstellen. Die [HTML-Tests](../tests/core.cjs) und [Browser-Tests](../tests/browser.cjs) entsprechend differenzieren.
- [x] Unter „Sternenhimmel über Berlin“ die örtliche Nacht, astronomische Dunkelheit, Mondlicht und Wetter mit Datenstand zeigen. Die vorhandene Jahrestabelle als Vergleich kennzeichnen und die Situation im Juni erklären.
- [x] Beim Ortswechsel in der [App](../docs/js/app.js) die passende Ortsseite oder die allgemeine Ansicht wählen. Den Konflikt `/orte/berlin.html?ort=hamburg` und einen Wechsel zu einer Station ohne Ortsseite prüfen. Geteilte Zeiten und Ziele erhalten.

**Abnahme.** Auf 390 × 844 Pixeln ist die Berliner Nacht vor der ersten Bedienung erkennbar. Ohne JavaScript bleiben Überschrift, Erklärung und weiterführende Links lesbar. Ohne frische Prognose bleiben die astronomischen Zeiten erhalten. Überschrift und Wetter gelten immer für denselben Ort.

**Lokal geprüft am 29. Dezember 2026.** In der [ersten Ansicht](seo/2026-12-29/berlin-pilot.png) steht für die Nacht zum 30. Dezember die astronomische Dunkelheit von 18:06 bis 06:09 Uhr. Die [Ausgangsaufnahme](seo/2026-12-29/berlin.png) zeigte bei demselben Datenstand eine Jupiter-Empfehlung. Ohne JavaScript folgen die [Juni-Erklärung und der Jahresvergleich](../docs/orte/berlin.html#guide) direkt auf den Einstieg. Mit JavaScript folgen Mond und Bewölkung der Kartenstunde. Bei abgelaufener Prognose bleibt die Bewölkung offen. Die Tests decken auch die Nacht zum 22. Juni ohne astronomische Dunkelheit ab.

Chrome und Firefox behielten eine geteilte Mond-Stunde beim Wechsel nach Hamburg und zur Station Potsdam ohne Ortsseite bei. Geprüft wurden relative Pfade im Web und auf der Festplatte. Eigene Koordinaten wechseln im geöffneten Dokument zur allgemeinen Ansicht und bleiben aus der URL. Die SEO-Prüfung erreicht weiterhin alle 67 Sitemap-Seiten. Die H1 „Sternenwetter“ kommt noch 18-mal vor.

## 6. Jupiter als erste Planetenseite umsetzen

- [x] Das Muster aus Schritt 5 auf [Jupiter](../docs/objekte/jupiter.html) anwenden. Seitentitel, H1 und Beschreibung auf die Frage „Wo steht Jupiter heute Abend?“ ausrichten.
- [x] Aus der bestehenden Himmelsberechnung Ort, Richtung, Höhe und passende Stunde anzeigen. Wenn kein geeignetes Fenster vorliegt, den Grund nennen. Die Karte auf die angegebene Stunde einstellen können.

**Abnahme.** Die Werte stimmen für zwei Orte mit der Himmelskarte überein. Einen Abend mit und einen ohne Beobachtungsfenster testen. Eine ausdrücklich geteilte Stunde bleibt ausgewählt. Ein Wechsel zu einem anderen Planeten hinterlässt keine widersprüchliche Jupiter-Antwort.

**Lokal geprüft am 29. Dezember 2026.** Die [mobile Pilotansicht](seo/2026-12-29/jupiter-pilot.png) zeigt für Hamburg um 23:30 Uhr den Osten und 27° Höhe. Die [Ausgangsaufnahme](seo/2026-12-29/jupiter.png) nannte den Süden und 50° Höhe ohne die zugehörige Uhrzeit. Dieser Stand gehört zum nächsten Morgen um 03:30 Uhr und ist jetzt separat anwählbar. Die mitgelieferte Prognose war bei beiden Aufnahmen veraltet.

Der [Browsertest](../tests/jupiter.cjs) vergleicht Richtung, Höhe und Kartenzeit in Chrome und Firefox im Web und von der Festplatte. Mit der Testprognose für den 27. Dezember ergaben sich um 23:30 Uhr in Hamburg 25° und in Berlin 28° Höhe. Am 21. Juni stand Jupiter in Berlin bei Dunkelheit zu tief. Weitere Fälle prüfen durchgehende Bewölkung, eine erst morgens mögliche Beobachtung, eine geteilte Stunde nach Orts- und Zielwechsel und den Kalenderlink zur Jupiteropposition. Die SEO-Prüfung erreicht alle 67 Sitemap-Seiten. 17 App-Seiten haben noch die H1 „Sternenwetter“.

## 7. Die ISS-Seite auf die Überflugfrage ausrichten

- [x] Den erklärenden Einstieg am sichtbaren Kalenderziel platzieren. Ort, wirksame Filter und Stand der Bahndaten direkt bei der Berechnung zeigen.
- [x] Mit festen Testdaten vier Fälle prüfen. Ein passender Überflug ist vorhanden, kein Überflug erfüllt die Filter, Bahndaten fehlen oder eine geteilte Passage lässt sich nicht mehr bestätigen.

**Abnahme.** Auch nach dem automatischen Sprung steht die ISS im Mittelpunkt. Die vier Fälle liefern verständliche, unterscheidbare Antworten. Ein alter Link führt nie stillschweigend zu einer anderen Passage. Die [Tests zum Teilen](../tests/share-results.cjs) bestehen.

**Lokal geprüft am 29. Dezember 2026.** Die [Ausgangsaufnahme](seo/2026-12-29/iss.png) begann bei den allgemeinen Filtern. Die [Pilotansicht für Hamburg](seo/2026-12-29/iss-pilot.png) erklärt bei gleicher Testzeit und gleichem Bahnsatz, weshalb bis zum 3. Januar kein beleuchteter Überflug bei ausreichender Dunkelheit gefunden wurde. Der [Test für Berlin](seo/2026-12-29/iss-berlin.png) startet zwei Tage früher und zeigt vier Treffer. Der erste reicht am 28. Dezember von 05:08:20 bis 05:09:30 Uhr Ortszeit.

Mit Blickrichtung Osten bleiben in Berlin keine Treffer. Fehlen die Bahndaten, ist ein erneuter Abruf möglich. Bei einer um 24 Minuten verschobenen Kennung bleibt die geteilte Ansicht leer und erklärt die fehlende Bestätigung. Erst „Weitere Überflüge“ öffnet die Suche. Die [Browsertests](../tests/share-results.cjs) prüfen auch den Ortswechsel, die Wetterauswahl, einen abgelaufenen Überflug und den Ratgeber ohne JavaScript. Alle 67 Sitemap-Seiten sind erreichbar. 16 App-Seiten haben noch die H1 „Sternenwetter“.

## 8. Orte, Objekte und Ratgeber im Inhalt verknüpfen

- [x] Von Berlin zur astronomischen Dämmerung, von Jupiter zu den Jupitermonden und vom Mond zum Finsternisratgeber führen. Für Dokumente echte HTML-Links verwenden.
- [x] Der Kalender soll aus einer Monatsübersicht Jahr und Monat übernehmen und aus der Jupiterseite die passende Kategorie. Ungültige Werte abfangen. Geteilte Einzeltermine behalten Vorrang.
- [x] Den Weg vom Ratgeber zur nächsten bestätigten Ausgabe und zurück prüfen. Bei fehlendem Folgetermin auf den passenden Kalender verweisen.

**Abnahme.** Die Dokumente sind ohne JavaScript über die neuen Links erreichbar. Mit JavaScript öffnen die Kalenderaktionen die richtigen Filter. Keine neue Filteradresse landet in der Sitemap. Alle [sieben Linkklassen](../tests/event-links.cjs) bleiben funktionsfähig.

**Lokal geprüft am 29. Dezember 2026.** Die [Augustübersicht](seo/2026-12-29/august-links.png) verbindet Sonnenfinsternis und Perseiden mit beiden Ratgebern. „Alle Ereignisse dieses Monats“ öffnet den [Kalender für August 2027](seo/2026-12-29/august-kalender.png), im Test mit 16 Einträgen für Hamburg. Die [generierten Links](../tests/build-events.cjs) sind für alle 16 Monate und acht Ratgeber geprüft. Die 67 Seiten der Sitemap bleiben unverändert und erreichbar.

Der [Browsertest](../tests/event-pages.cjs) folgt ohne JavaScript vom Mond über den Ratgeber zur Finsternis im Februar 2027 und zurück. Mit JavaScript wechselt der Ratgeber beim Ablauf zur jeweils nächsten bestätigten Mondfinsternis und nach der letzten zum thematisch gefilterten Kalender. Der [Jupitertest](../tests/jupiter.cjs) prüft in Chrome und Firefox die Ortswahl, private Koordinaten und den Vorrang eines geteilten Einzeltermins.

## 9. Monatsübersichten mit einem und mehreren Terminen erproben

- [x] Januar 2027 als Beispiel für eine einzelne Beobachtungsnacht nutzen. Den Zusammenhang zwischen dem Abend des 3. Januar und dem Maximum am 4. Januar erklären. Falls der Termin schon vorbei ist, das aktive Beispiel ausschließlich in der zeitgesteuerten Vorschau prüfen.
- [x] Im August 2027 Sonnenfinsternis am Tag und Perseiden bei Nacht gegenüberstellen. Die Monatsüberschrift um „Himmelsereignisse im …“ ergänzen. Die beiden partiellen Mondfinsternisse 2028 in der H1 nach Monat unterscheiden.
- [x] [Seitengenerator](../tools/build-events.cjs) und [Browseransicht](../docs/js/event-view.js) gemeinsam aktualisieren. Laufende Empfehlungen, Einleitung und Vorschautexte beim Fristwechsel erneut prüfen.

**Abnahme.** Die [Vorschautests](../tests/build-events.cjs) und [Tests der geöffneten Seiten](../tests/event-pages.cjs) prüfen unmittelbar vor und ab den folgenden Grenzen aus dem [Terminverzeichnis](../events/published.json).

| Zeitpunkt in UTC | Erwartung ab diesem Zeitpunkt |
| --- | --- |
| `2027-01-04T06:29:02.445Z` | Die Quadrantiden 2027 sind vorbei. Der Einzeltermin und die Januarübersicht entfallen aus der Sitemap. Der Ratgeber verweist auf 2028. |
| `2027-08-02T10:23:14.429Z` | Die Finsternis ist archiviert. August bleibt mit den Perseiden aktiv. |
| `2027-08-14T03:18:36.449Z` | Die letzte Perseidennacht endet. August scheidet aus der Sitemap aus, andere aktive Monate bleiben erreichbar. |

**Lokal geprüft am 29. Dezember 2026.** Der [Januar](seo/2026-12-29/januar-2027.png) ordnet das Maximum gegen 05:00 Uhr der Nacht vom 3. auf den 4. Januar zu. Der [August](seo/2026-12-29/august-2027.png) zeigt zuerst beide Termine. Nach der Finsternis empfiehlt er [beide Perseidennächte](seo/2026-12-29/august-perseiden.png), danach nur noch die [Nacht vom 13. auf den 14. August](seo/2026-12-29/august-zweite-nacht.png). Anschließend wechselt der Monat ins [Archiv](seo/2026-12-29/august-archiv.png).

Eine Millisekunde vor und genau an jeder der drei Fristen sowie nach der ersten Perseidennacht stimmten die geöffneten Seiten in Chromium und Firefox mit dem jeweils neu erzeugten HTML ohne JavaScript überein. Die Tests verwendeten eine simulierte Uhr. Zum Ausgangszeitpunkt bleiben alle 67 Seiten der Sitemap erreichbar. Die beiden partiellen Mondfinsternisse tragen jetzt unterschiedliche Überschriften.

## 10. Strukturierte Daten und Vorschaukarten ergänzen

- [x] Auf der Startseite `WebSite` und aus den sichtbaren Seitenpfaden `BreadcrumbList` als JSON-LD erzeugen. Die kanonischen Adressen aus Schritt 4 verwenden. Für astronomische Phänomene kein Veranstaltungs-Markup erzeugen.
- [x] Kurzlebige Wetterwerte und Fehlermeldungen bei Bedarf gezielt mit `data-nosnippet` kennzeichnen. Den stabilen Erklärungstext zugänglich halten.
- [x] Für Orts-, Objekt- und Ratgeberseiten eine teilbare Vorschau pro Seitentyp testen. Bestehende datierte Terminkarten erhalten.

**Abnahme.** JSON-LD lässt sich parsen und stimmt mit der sichtbaren Navigation überein. Vorschautitel, Bild und Zieladresse passen zusammen. Weder private Koordinaten noch veraltende Wetterwerte gelangen in die Karten.

**Lokal geprüft am 29. Dezember 2026.** Die [SEO-Prüfung](../tools/seo-audit.py) gleicht die Startseite und alle 48 Seitenpfade mit dem HTML ab. Alle 67 Seiten der Sitemap bleiben erreichbar. 45 Dokumente liefern eine Vorschau. Die 19 datierten Bilder sind bytegleich mit dem vorherigen Stand. Je ein gemeinsames Bild deckt die neun Ortsseiten, acht Objektseiten und neun Ratgeber ab.

Die [lokale Vorschau für Berlin, Jupiter und Perseiden](seo/2026-12-29/vorschaukarten.png) zeigt die Bilder und Texte aus den erzeugten Open-Graph-Angaben. Beim Teilen einer passenden Orts- oder Objektseite bleiben das Dokument und die gewählte Kartenstunde erhalten. Die [Browsertests](../tests/jupiter.cjs) prüfen auch den Zielwechsel und private Standorte. Die Darstellung in externen Diensten lässt sich nach der Veröffentlichung prüfen.

## 11. Die Pilotversion prüfen und veröffentlichen

- [ ] Den SEO-Bericht aus Schritt 1, die [bestehenden Tests](../README.md#verification) und `node tools/maintain-events.cjs` ausführen. Die drei Pilotseiten mobil, am Desktop, bei Netzausfall und ohne JavaScript prüfen.
- [ ] Den vorgesehenen Änderungsumfang vor dem Veröffentlichen kontrollieren. Die laufenden Arbeiten an den Wolkenfunktionen getrennt ausweisen. Über den [bestehenden Veröffentlichungsablauf](../.github/workflows/event-maintenance.yml) mit aktueller Uhrzeit veröffentlichen.
- [ ] Den öffentlichen Stand mit dem geprüften Build abgleichen. `robots.txt`, Sitemap, Pilotseiten, Monatsansicht und geteilte Links erneut aufrufen. Veröffentlichungsdatum, Version und offene externe Prüfungen hier vermerken.

**Abnahme.** Der öffentliche Bericht stimmt mit der vorgesehenen Ausgabe überein. Keine abgelaufene Empfehlung erscheint als aktuell. Bei einem Fehler die Ursache korrigieren und mit aktuellen Fristen neu bauen. Das Veröffentlichungsdatum startet den Beobachtungszeitraum für Schritt 13.

## 12. Ladegeschwindigkeit optimieren

- [x] Die Messung aus Schritt 1 für den ersten Seitenaufruf ohne Cache wiederholen. Auf Orts- und Objektseiten versuchsweise den großen Ereigniskatalog erst bei Annäherung an den Kalender laden.
- [x] Unter gleichen Bedingungen die übertragene Datenmenge, die Zeit bis zur ersten nutzbaren Antwort und die Zeit bis zum bedienbaren Kalender vergleichen. Direkte Kalender-, ISS- und geteilte Aufrufe sofort bedienen.

**Abnahme.** Die Optimierung nur übernehmen, wenn die erste Antwort messbar schneller bereitsteht und Direktaufrufe, Offlinebetrieb und Filter zuverlässig funktionieren. Auch die begründete Entscheidung, die bestehende Ladefolge zu behalten, schließt den Versuch ab. Eine weitere Veröffentlichung mit Datum gesondert festhalten.

**Lokal geprüft am 29. Dezember 2026.** Die [Messreihe](seo/2026-12-29/ladeleistung.md) zeigt beim normalen Einstieg in Berlin und auf der Jupiterseite je 61,1 % weniger übertragene Daten. Die erste Antwort erscheint im Median nach 125 ms. Wer später direkt zur vollständigen Ergebnisliste springt, wartet dann rund 1,85 Sekunden. Ein Direktlink zur Kategorie Jupitermonde liefert Ergebnisse nach 203 ms. Die [Tests zum Nachladen](../tests/calendar-loading.cjs) bestehen in Chrome und Firefox. Die Veröffentlichung und der Beginn des Beobachtungszeitraums stehen noch aus.

## 13. Suchwirkung auswerten

- [ ] Nach dem nächsten Crawling für die Pilotseiten, einen Monat und einen Einzeltermin Indexstatus und von Google gewählte Hauptadresse prüfen. Bei Abweichungen die ausgelieferte Seite mit dem Zeitpunkt des letzten Crawls vergleichen.
- [ ] Vier bis acht Wochen nach Schritt 11 mit dem Ausgangszeitraum vergleichen. Klicks ohne Markenbegriff, Impressionen, Klickrate und Position nach Suchanfrage und Zielseite betrachten. Bei gemeinsamer Veröffentlichung erhält jede Seite einen Vorher-Nachher-Vergleich. Hamburg und die übrigen Planeten sind dann ebenfalls optimiert. Saison und unterschiedliche Sichtbarkeit berücksichtigen.

**Abnahme.** Für jeden Seitentyp ist begründet, ob wir das Muster übernehmen, überarbeiten oder weiter beobachten. Ohne ausreichende Daten bleibt die Suchwirkung offen. Technisch bestandene Tests allein belegen keinen Zuwachs an Suchzugriffen.

## 14. Bewährte Muster gezielt ausrollen

- [x] Die Einstiege auf die übrigen acht bestehenden Ortsseiten sowie Merkur, Venus, Mars, Saturn, Mond und Sterne übertragen. Beide Gruppen mit dem Bericht aus Schritt 1 prüfen.
- [ ] Startseite und Dämmerungsratgeber nach ihren eigenen Fragen gestalten und prüfen.
- [ ] Weitere Monate anhand des tatsächlichen Planungsnutzens auswählen. Vor einem möglichen `noindex` für eine reine Linkliste den direkten Weg zum Termin sichern und die Sitemap entsprechend anpassen.
- [ ] Nach Veröffentlichung der Wolkenfunktionen einen Ratgeber zum Unterschied zwischen Wolkenbild und Prognose prüfen. Neue Ortsseiten nur mit belegbarem lokalem Nutzen ergänzen.

**Abnahme.** Für jede übernommene Seite sind Suchfrage, eigenständige Antwort, weiterführender Link und Pflege der zeitabhängigen Inhalte geklärt. Für jede veröffentlichte Gruppe die Prüfung aus Schritt 11 wiederholen.

**Lokal geprüft am 29. Dezember 2026.** Der [Generator](../tools/build-observing.cjs) leitet für sechs Städte die Nächte ohne astronomische Dunkelheit aus dem Sonnenstand ab. Im Vergleichsjahr 2026 reicht die Spanne in [Hamburg](../docs/orte/hamburg.html#guide) vom 13. Mai bis zum 29. Juli, in [Stuttgart](../docs/orte/stuttgart.html#guide) vom 13. bis zum 28. Juni. [München](../docs/orte/muenchen.html#guide), [Wien](../docs/orte/wien.html#guide) und [Zürich](../docs/orte/zuerich.html#guide) zeigen die kurzen dunklen Stunden nach Mitternacht. Der Browser berechnet die gewählte Nacht unabhängig vom Vergleichsjahr.

Die [Browsertests](../tests/observing.cjs) prüfen alle 16 Seiten in Chrome und Firefox im Web und von der Festplatte sowie die statischen Einstiege ohne JavaScript. Merkur steht im Wiener Test am 17. November 2026 um 06:30 Uhr im Südosten auf 11° Höhe. Die ausdrücklich geteilte Stunde um 05:30 Uhr bleibt nach dem Zielwechsel erhalten. Die Mondseite ergänzt Phase und Beleuchtung. Die Sterneseite unterscheidet die Dämmerung ab 12° Sonnentiefe von der astronomischen Dunkelheit ab 18°.

Die SEO-Prüfung erreicht alle 67 Sitemap-Seiten. Titel und Beschreibungen sind eindeutig. Die H1 „Sternenwetter“ kommt noch auf Startseite und Dämmerungsratgeber vor, zuvor auf 16 Seiten. Canonicals, Sitemap und Indexierungsregeln sind unverändert. Der Ausbau der bestehenden Seiten wurde vorgezogen. Die Suchwirkung bleibt bis Schritt 13 offen.
