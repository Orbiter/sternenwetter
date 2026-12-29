# Sternenwetter · Implementierungsplan für SEO

[Zum SEO-Konzept](SEO.md) · [Linkklassen](Ereignislinks.md) · [Ereignispflege](../README.md#event-maintenance) · [Tests](../README.md#verification)

**Stand 29. Dezember 2026 · Nächster Schritt 1.** Die Bestandsaufnahme liegt vor. Alle Umsetzungsschritte sind offen. Nach jeder Abnahme die erledigten Aufgaben abhaken, das Prüfdatum und den Befund unter dem Schritt ergänzen und den nächsten Schritt hier aktualisieren.

| Etappe | Schritte | Ergebnis |
| --- | --- | --- |
| Grundlagen | 1–4 | Wiederholbare Prüfung, HTTPS, zuverlässige ISS-Auswahl und einheitliche Links |
| Drei Pilotseiten | 5–7 | Berlin beantwortet die Ortsfrage, Jupiter die Richtungsfrage und die ISS die Überflugfrage |
| Kalender und Suchvorschau | 8–10 | Passende Verweise, nützliche Monatsseiten und maschinenlesbare Seitenpfade |
| Veröffentlichung | 11 | Geprüfte Pilotseiten auf der öffentlichen Website und dokumentierter Messbeginn |
| Auswertung und Ausbau | 12–14 | Gemessene Ladeleistung, Auswertung der Suchanfragen und gezielter Ausbau |

**Was durchgehend erhalten bleibt.** Die sieben Linkklassen, bisherige geteilte URLs, der Betrieb von der Festplatte und die Archivregeln gelten für jeden Schritt. ISS-Passagen werden beim Aufruf aus den gewählten Filtern berechnet. Für einzelne Überflüge, Stunden oder Kombinationen aus Ort und Objekt entstehen keine indexierbaren Dokumente.

## 1. Die Bestandsaufnahme wiederholbar machen

- [ ] Einen automatisierten SEO-Test für die lokale Vorschau ergänzen. Von der Startseite aus statische Links verfolgen und die erreichbaren Dokumente mit der Sitemap abgleichen. Titel, Beschreibung, H1, kanonische Adresse, Indexierbarkeit und Linkvarianten nach Seitentyp ausgeben.
- [ ] Die bekannten Auffälligkeiten als Ausgangswerte erfassen. Am 29. Dezember waren es 67 Sitemap-URLs, 19 identische App-Überschriften und 579 Verweise auf `index.html`. Die Zahl der aktiven Termine darf sich mit der Zeit ändern.
- [ ] Für Berlin, Jupiter und ISS die erste mobile Ansicht und die übertragenen Datenmengen festhalten. Falls verfügbar, die letzten 28 vollständigen Tage der Search Console nach Suchanfrage und Zielseite sichern. Fehlende Suchdaten im Protokoll vermerken.

**Abnahme.** Zwei Vorschauen zum selben Zeitpunkt liefern denselben Bericht. Ein absichtlich defekter Link und ein falscher Canonical in einer temporären Kopie werden mit Quellseite und Ziel gemeldet. Die technische Prüfung funktioniert auch ohne Zugriff auf die Search Console.

## 2. HTTPS für alle öffentlichen Aufrufe durchsetzen

- [ ] Für Startseite, Berlin, ISS, eine Monatsseite und einen geteilten Termin die Antwort auf HTTP und HTTPS protokollieren. In GitHub Pages die Einstellung „Enforce HTTPS“ prüfen und bei Bedarf aktivieren.
- [ ] Die Weiterleitung mit einem Ortsparameter und im Browser mit einem geteilten ISS-Link testen. Auch die Variante mit `www` prüfen.

**Abnahme.** HTTP leitet dauerhaft zur richtigen HTTPS-Adresse weiter. Pfad, Parameter und Sprungziel bleiben nutzbar. Es gibt keine Schleife. Fehlen die nötigen Repository-Rechte, bleibt nur dieser Schritt offen und Schritt 3 kann beginnen.

## 3. Beide ISS-Adressen gleich behandeln

- [ ] Die ISS-Seite im [Generator](../tools/build.cjs) und in der [App-Vorlage](../tools/template.html) eindeutig kennzeichnen. Im [Kalender](../docs/js/event-calendar.js) die automatische Auswahl an diese Kennzeichnung binden.
- [ ] [Mit Dateiendung](https://sternenwetter.de/objekte/iss.html#special) und [ohne Dateiendung](https://sternenwetter.de/objekte/iss#special) mit denselben Testdaten öffnen. Einen konkreten geteilten Überflug samt Station, Zeit und Filtern in einer frischen Sitzung prüfen.

**Abnahme.** Beide Aufrufe öffnen dieselbe ISS-Auswahl. Eine ausdrücklich geteilte Passage behält Vorrang. Die Hauptadresse bleibt `/objekte/iss.html`. Im Build erscheinen keine vorberechneten Überflüge.

## 4. Öffentliche Links und Sitemap vereinheitlichen

- [ ] Im ausgelieferten Web-Build Verzeichnisse als `/`, `/ereignisse/` und `/ereignisse/JJJJ/MM/` verlinken. Reguläre Dateinamen wie `/orte/berlin.html` behalten. Auch Links prüfen, die der Browser nachträglich erzeugt.
- [ ] Für die Offlineausgabe explizite `index.html`-Ziele beibehalten. Die [Build-Prüfung](../tools/verify-site.cjs) für Verzeichnisziele und die [öffentliche Prüfung](../tools/check-event-release.cjs) für `robots.txt` erweitern.
- [ ] `robots.txt` mit der öffentlichen Sitemap-Adresse ausliefern. Archivseiten für Crawler erreichbar halten. Änderungsdaten erst aufnehmen, wenn der letzte inhaltliche Wechsel je Seite bekannt ist.

**Abnahme.** Der Bericht aus Schritt 1 findet im veröffentlichten HTML keine internen Verweise mehr auf `index.html`. Alte Links funktionieren weiterhin. Navigation, Zeitstempel und Sprungziele bestehen die Tests unter einem HTTP-Unterpfad und von der Festplatte.

## 5. Berlin als erste Ortsseite umsetzen

- [ ] In der gemeinsamen Vorlage Überschrift und dauerhafte Einleitung von der wechselnden Antwort in `#answer` trennen. Zunächst nur Berlin auf das neue Muster umstellen. Die [HTML-Tests](../tests/core.cjs) und [Browser-Tests](../tests/browser.cjs) entsprechend differenzieren.
- [ ] Unter „Sternenhimmel über Berlin“ die örtliche Nacht, astronomische Dunkelheit, Mondlicht und Wetter mit Datenstand zeigen. Die vorhandene Jahrestabelle als Vergleich kennzeichnen und die Situation im Juni erklären.
- [ ] Beim Ortswechsel in der [App](../docs/js/app.js) die passende Ortsseite oder die allgemeine Ansicht wählen. Den Konflikt `/orte/berlin.html?ort=hamburg` und einen Wechsel zu einer Station ohne Ortsseite prüfen. Geteilte Zeiten und Ziele erhalten.

**Abnahme.** Auf 390 × 844 Pixeln ist die Berliner Nacht vor der ersten Bedienung erkennbar. Ohne JavaScript bleiben Überschrift, Erklärung und weiterführende Links lesbar. Ohne frische Prognose bleiben die astronomischen Zeiten erhalten. Überschrift und Wetter gelten immer für denselben Ort.

## 6. Jupiter als erste Planetenseite umsetzen

- [ ] Das Muster aus Schritt 5 auf [Jupiter](../docs/objekte/jupiter.html) anwenden. Seitentitel, H1 und Beschreibung auf die Frage „Wo steht Jupiter heute Abend?“ ausrichten.
- [ ] Aus der bestehenden Himmelsberechnung Ort, Richtung, Höhe und passende Stunde anzeigen. Wenn kein geeignetes Fenster vorliegt, den Grund nennen. Die Karte auf die angegebene Stunde einstellen können.

**Abnahme.** Die Werte stimmen für zwei Orte mit der Himmelskarte überein. Einen Abend mit und einen ohne Beobachtungsfenster testen. Eine ausdrücklich geteilte Stunde bleibt ausgewählt. Ein Wechsel zu einem anderen Planeten hinterlässt keine widersprüchliche Jupiter-Antwort.

## 7. Die ISS-Seite auf die Überflugfrage ausrichten

- [ ] Den erklärenden Einstieg am sichtbaren Kalenderziel platzieren. Ort, wirksame Filter und Stand der Bahndaten direkt bei der Berechnung zeigen.
- [ ] Mit festen Testdaten vier Fälle prüfen. Ein passender Überflug ist vorhanden, kein Überflug erfüllt die Filter, Bahndaten fehlen oder eine geteilte Passage lässt sich nicht mehr bestätigen.

**Abnahme.** Auch nach dem automatischen Sprung steht die ISS im Mittelpunkt. Die vier Fälle liefern verständliche, unterscheidbare Antworten. Ein alter Link führt nie stillschweigend zu einer anderen Passage. Die [Tests zum Teilen](../tests/share-results.cjs) bestehen.

## 8. Orte, Objekte und Ratgeber im Inhalt verknüpfen

- [ ] Von Berlin zur astronomischen Dämmerung, von Jupiter zu den Jupitermonden und vom Mond zum Finsternisratgeber führen. Für Dokumente echte HTML-Links verwenden.
- [ ] Der Kalender soll aus einer Monatsübersicht Jahr und Monat übernehmen und aus der Jupiterseite die passende Kategorie. Ungültige Werte abfangen. Geteilte Einzeltermine behalten Vorrang.
- [ ] Den Weg vom Ratgeber zur nächsten bestätigten Ausgabe und zurück prüfen. Bei fehlendem Folgetermin auf den passenden Kalender verweisen.

**Abnahme.** Die Dokumente sind ohne JavaScript über die neuen Links erreichbar. Mit JavaScript öffnen die Kalenderaktionen die richtigen Filter. Keine neue Filteradresse landet in der Sitemap. Alle [sieben Linkklassen](../tests/event-links.cjs) bleiben funktionsfähig.

## 9. Monatsübersichten mit einem und mehreren Terminen erproben

- [ ] Januar 2027 als Beispiel für eine einzelne Beobachtungsnacht nutzen. Den Zusammenhang zwischen dem Abend des 3. Januar und dem Maximum am 4. Januar erklären. Falls der Termin schon vorbei ist, das aktive Beispiel ausschließlich in der zeitgesteuerten Vorschau prüfen.
- [ ] Im August 2027 Sonnenfinsternis am Tag und Perseiden bei Nacht gegenüberstellen. Die Monatsüberschrift um „Himmelsereignisse im …“ ergänzen. Die beiden partiellen Mondfinsternisse 2028 in der H1 nach Monat unterscheiden.
- [ ] [Seitengenerator](../tools/build-events.cjs) und [Browseransicht](../docs/js/event-view.js) gemeinsam aktualisieren. Laufende Empfehlungen, Einleitung und Vorschautexte beim Fristwechsel erneut prüfen.

**Abnahme.** Die [Vorschautests](../tests/build-events.cjs) und [Tests der geöffneten Seiten](../tests/event-pages.cjs) prüfen unmittelbar vor und ab den folgenden Grenzen aus dem [Terminverzeichnis](../events/published.json).

| Zeitpunkt in UTC | Erwartung ab diesem Zeitpunkt |
| --- | --- |
| `2027-01-04T06:29:02.445Z` | Die Quadrantiden 2027 sind vorbei. Der Einzeltermin und die Januarübersicht entfallen aus der Sitemap. Der Ratgeber verweist auf 2028. |
| `2027-08-02T10:23:14.429Z` | Die Finsternis ist archiviert. August bleibt mit den Perseiden aktiv. |
| `2027-08-14T03:18:36.449Z` | Die letzte Perseidennacht endet. August scheidet aus der Sitemap aus, andere aktive Monate bleiben erreichbar. |

## 10. Suchvorschau und geteilte Vorschau verbessern

- [ ] Auf der Startseite `WebSite` und aus den sichtbaren Seitenpfaden `BreadcrumbList` als JSON-LD erzeugen. Die kanonischen Adressen aus Schritt 4 verwenden. Für astronomische Phänomene kein Veranstaltungs-Markup erzeugen.
- [ ] Kurzlebige Wetterwerte und Fehlermeldungen bei Bedarf gezielt mit `data-nosnippet` kennzeichnen. Den stabilen Erklärungstext zugänglich halten.
- [ ] Für Orts-, Objekt- und Ratgeberseiten eine teilbare Vorschau pro Seitentyp testen. Bestehende datierte Terminkarten erhalten.

**Abnahme.** JSON-LD lässt sich parsen und stimmt mit der sichtbaren Navigation überein. Vorschautitel, Bild und Zieladresse passen zusammen. Weder private Koordinaten noch veraltende Wetterwerte gelangen in die Karten.

## 11. Die Pilotversion prüfen und veröffentlichen

- [ ] Den SEO-Bericht aus Schritt 1, die [bestehenden Tests](../README.md#verification) und `node tools/maintain-events.cjs` ausführen. Die drei Pilotseiten mobil, am Desktop, bei Netzausfall und ohne JavaScript prüfen.
- [ ] Den vorgesehenen Änderungsumfang vor dem Veröffentlichen kontrollieren. Die laufenden Arbeiten an den Wolkenfunktionen getrennt ausweisen. Über den [bestehenden Veröffentlichungsablauf](../.github/workflows/event-maintenance.yml) mit aktueller Uhrzeit veröffentlichen.
- [ ] Den öffentlichen Stand mit dem geprüften Build abgleichen. HTTPS, `robots.txt`, Sitemap, Pilotseiten, Monatsansicht und geteilte Links erneut aufrufen. Veröffentlichungsdatum, Version und offene externe Prüfungen hier vermerken.

**Abnahme.** Der öffentliche Bericht stimmt mit der vorgesehenen Ausgabe überein. Keine abgelaufene Empfehlung erscheint als aktuell. Bei einem Fehler die Ursache korrigieren und mit aktuellen Fristen neu bauen. Das Veröffentlichungsdatum startet den Beobachtungszeitraum für Schritt 13.

## 12. Während des Beobachtungszeitraums die Ladeleistung prüfen

- [ ] Die Messung aus Schritt 1 für den ersten Seitenaufruf ohne Cache wiederholen. Auf Orts- und Objektseiten versuchsweise den großen Ereigniskatalog erst bei Annäherung an den Kalender laden.
- [ ] Unter gleichen Bedingungen die übertragene Datenmenge, die Zeit bis zur ersten nutzbaren Antwort und die Zeit bis zum bedienbaren Kalender vergleichen. Direkte Kalender-, ISS- und geteilte Aufrufe sofort bedienen.

**Abnahme.** Die Optimierung nur übernehmen, wenn die erste Antwort messbar schneller bereitsteht und Direktaufrufe, Offlinebetrieb und Filter zuverlässig funktionieren. Auch die begründete Entscheidung, die bestehende Ladefolge zu behalten, schließt den Versuch ab. Eine weitere Veröffentlichung mit Datum gesondert festhalten.

## 13. Suchwirkung auswerten

- [ ] Nach dem nächsten Crawling für die Pilotseiten, einen Monat und einen Einzeltermin Indexstatus und von Google gewählte Hauptadresse prüfen. Bei Abweichungen die ausgelieferte Seite mit dem Zeitpunkt des letzten Crawls vergleichen.
- [ ] Vier bis acht Wochen nach Schritt 11 mit dem Ausgangszeitraum vergleichen. Klicks ohne Markenbegriff, Impressionen, Klickrate und Position nach Suchanfrage und Zielseite betrachten. Berlin mit Hamburg und Jupiter mit einem weiteren Planeten vergleichen. Saison und unterschiedliche Sichtbarkeit berücksichtigen.

**Abnahme.** Für jeden Seitentyp ist begründet, ob wir das Muster übernehmen, überarbeiten oder weiter beobachten. Ohne ausreichende Daten bleibt die Suchwirkung offen. Technisch bestandene Tests allein belegen keinen Zuwachs an Suchzugriffen.

## 14. Bewährte Muster gezielt ausrollen

- [ ] Erfolgreiche Einstiege schrittweise auf die übrigen bestehenden Orte und Objekte übertragen. Startseite und Dämmerungsratgeber nach ihren eigenen Fragen gestalten. Jede Gruppe mit dem Bericht aus Schritt 1 prüfen.
- [ ] Weitere Monate anhand des tatsächlichen Planungsnutzens auswählen. Vor einem möglichen `noindex` für eine reine Linkliste den direkten Weg zum Termin sichern und die Sitemap entsprechend anpassen.
- [ ] Nach Veröffentlichung der Wolkenfunktionen einen Ratgeber zum Unterschied zwischen Wolkenbild und Prognose prüfen. Neue Ortsseiten nur mit belegbarem lokalem Nutzen ergänzen.

**Abnahme.** Für jede übernommene Seite sind Suchfrage, eigenständige Antwort, weiterführender Link und Pflege der zeitabhängigen Inhalte geklärt. Für jede veröffentlichte Gruppe die Prüfung aus Schritt 11 wiederholen.
