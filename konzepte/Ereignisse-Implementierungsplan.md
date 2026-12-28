# Sternenwetter · Implementierungsplan für teilbare Ereignisse

[Zum Konzept](Ereignisse.md) · [Bestehender Kalender](../docs/index.html#special) · [Veröffentlichung der Website](../README.md#publish)

**Stand vom 28. Dezember 2026.** Die vier [Pilotseiten](https://sternenwetter.de/ereignisse/) sind veröffentlicht und die [automatische Pflege](../README.md#event-maintenance) ist aktiv. Mit Schritt 9 umfasst die Auswahl 19 Termine in 16 Monaten. Der erste Fristwechsel verschiebt sich auf den 3. Januar 2027.

| Etappe | Schritte | Ergebnis |
| --- | --- | --- |
| Lokale Vorschau | 1–4 | Statische Ereignisseiten, Übersichten und Archiv mit reproduzierbaren Zeitwechseln |
| Teilen und Planen | 5–6 | Direkte Links aus dem Kalender, Vorschaukarten und örtliche Beobachtungsplanung |
| Erste Veröffentlichung | 7–8 | Automatische Pflege, geprüfte alte Links und vier freigegebene Seiten |
| Ausbau | 9 | Weitere Monate und dauerhaft nützliche Ratgeber |

## 1. Pilotseiten auswählen und Beobachtungszeiträume prüfen

Vier Einträge aus dem [Ereigniskatalog](../events/catalog.json) decken die wichtigsten Fälle ab.

| Geplanter Pfad unter `/ereignisse/` | Was der Fall prüft |
| --- | --- |
| `2027/08/sonnenfinsternis.html` | Der letzte relevante Kontakt im beschriebenen Gebiet beendet die Planung. |
| `2027/08/perseiden.html` | Die Seite bleibt nach der Finsternis im August sichtbar. Die beschriebenen Beobachtungsnächte bestimmen das Ende. |
| `2028/08/perseiden.html` | Die Folgeausgabe erhält eine eigene Adresse. Das Archiv von 2027 verlinkt sie, solange sie bestätigt und aktuell ist. |
| `2029/04/apophis.html` | Die Seite trennt Erdnähe, örtliche Sichtbarkeit und den Zeitraum mit belastbaren Positionsdaten. |

- [x] Für jede Seite Quellen, Referenzdatum, Gebiet, Beginn und Ende des beschriebenen Zeitraums festhalten. [Prüfprotokoll für alle 180 Orte](../events/PILOTS.md) · [Zeitabschnitte in UTC](../events/pilot-windows.json)
- [x] [Fiktive Testdaten](../tests/fixtures/event-maintenance.json) mit festen Uhrzeiten für Monatswechsel, Terminverschiebung und Quellenausfall vorbereiten. [Offline-Prüfung](../tests/pilot-windows.cjs) mit `node --test tests/pilot-windows.cjs`.

**Abgenommen am 28. Dezember 2026** · Für alle vier Pilotseiten ist das Ende belegt. Bei mehreren Abschnitten gilt das letzte `endsAt` für die Archivierung. Zwischen den beiden Perseidennächten bleibt die nächste Nacht planbar. Ein Termin mit offenem Ende bleibt bis zur Klärung im interaktiven Kalender.

## 2. Dauerhafte Kennungen und Pfade vergeben

- [x] Im [Verzeichnis der reservierten Seiten](../events/published.json) dauerhafte Kennung, Katalog-IDs, Kurzname, Hauptpfad, frühere Pfade und Archivdaten mit Titel, Datum und Quellen speichern. Die beiden Perseiden-Ausgaben verbindet die Serienkennung `perseiden`.
- [x] Im [Pfadwerkzeug](../tools/event-paths.cjs) den Monat aus dem Referenzzeitpunkt in `Europe/Berlin` ermitteln. Reine Datumsangaben behalten ihr Quelldatum. Zweistellige Monate und eindeutige Kurznamen erzwingen. Bereits vergebene Pfade reservieren.
- [x] Bei Korrekturen im selben Monat die Adresse behalten. Bei bestätigtem Monatswechsel den Hauptpfad ändern und für jede frühere Adresse einen Hinweis mit direktem Link und `noindex` erzeugen. Unklare Zuordnungen beim Build melden. [Anleitung für Korrekturen](../README.md#reserved-event-addresses)

**Geprüft am 28. Dezember 2026** · Die [Pfadtests](../tests/event-paths.cjs) decken geänderte Katalogreihenfolge, die Aurigiden unter `2028/09/`, Namenskollisionen, mehrfache Verschiebungen und eine leere Katalogkopie nach Ablauf der 35 Tage ab. Die Hinweise wurden in einem temporären Verzeichnis geprüft. Seit Schritt 4 erzeugt der Seitengenerator die Hinweise zusammen mit den Zielseiten.

## 3. Ablauf und Quellenprüfung gemeinsam regeln

- [x] Die [vier Einträge](../events/published.json) enthalten die geprüften UTC-Abschnitte mit `startsAt` und exklusivem `endsAt`, den letzten vollständigen Quellenstand `checkedAt` und eine optionale Prüffrist `reviewAt`. Für die Pilotseiten ist keine gesonderte Frist vorgegeben. Ein Seitenbau verändert diese Werte nicht.
- [x] [Gemeinsame Statusfunktion](../docs/js/event-status.js) für Node und Browser anlegen. Sie erhält den Prüfzeitpunkt als Argument. Die erste zutreffende Regel entscheidet.

| Reihenfolge | Bedingung | Ergebnis |
| --- | --- | --- |
| 1 | Prüfzeitpunkt ab `endsAt` | Archiv, auch wenn der Datensatz inzwischen fehlt |
| 2 | Fehlende, ungeprüfte oder zurückgezogene Daten oder erreichte Prüffrist `reviewAt` | Unbestätigt, Planung und Export gesperrt |
| 3 | Bestätigt und vor dem nächsten Abschnitt, auch zwischen zwei Nächten | Bevorstehend |
| 4 | Bestätigt und im laufenden Abschnitt | Laufend, nur verbleibende Zeitfenster |

- [x] In den [Statustests](../tests/event-status.cjs) die Grenzen jeweils eine Millisekunde davor, genau darauf und danach prüfen. Einen erfolgreichen Folgeimport und den Wechsel über Silvester einbeziehen.

**Geprüft am 28. Dezember 2026** · Node und Chrome lieferten ohne Netz für 44 Fälle dieselben Ergebnisse. Bei einem vollständigen Quellenausfall bleiben Katalog und Verzeichnis erhalten. Erst ein erfolgreicher Abruf aller benötigten Quellen ab der Prüffrist hebt die Sperre auf. Nach dem letzten Abschnitt bleibt der Termin im Archiv. Die Statusfunktion liefert die Freigabe für Planung und Export. Die statischen Seiten nutzen die Funktion seit Schritt 4. Seit Schritt 6 prüfen auch die interaktiven Bedienelemente die Freigabe.

## 4. Seiten, Übersichten und Sitemap in einem Lauf erzeugen

- [x] Im [Generator](../tools/build.cjs) den Weg zur Wurzel aus der tatsächlichen Verzeichnistiefe berechnen. Für `ereignisse/2027/08/perseiden.html` ist das `../../../`. Vorschauen mit festem Prüfzeitpunkt in ein temporäres Ausgabeverzeichnis schreiben.
- [x] Mit dem [Ereignisgenerator](../tools/build-events.cjs) und einer eigenen [HTML-Vorlage](../tools/event-template.html) aktive, unbestätigte, verschobene und archivierte Seiten erzeugen. Titel, Datum, Quellen und Status müssen ohne JavaScript lesbar sein. Archivseiten erhalten einen sichtbaren Hinweis und einen geprüften Folgelink oder den aktuellen Kalender.
- [x] Unter `ereignisse/`, Jahr und Monat jeweils eine `index.html` erzeugen. Eine übergreifende Nacht darf in zwei Monaten verlinkt sein. Die Seite selbst hat genau eine Hauptadresse. Übersichten ohne offene bestätigte Termine erhalten `noindex`.
- [x] Nur indexierbare Hauptadressen in die [Sitemap](../docs/sitemap.xml) aufnehmen. Auf aktiven Terminen das im [Konzept](Ereignisse.md) beschriebene `unavailable_after` setzen. Archiv-, Hinweis- und unbestätigte Seiten bleiben erreichbar und erhalten `noindex`.
- [x] [Statische Tests](../tests/core.cjs) nach Seitentyp unterscheiden. Die 18 bisherigen Seiten behalten ihre bisherigen Prüfungen. Neue Seiten benötigen eine passende Hauptüberschrift. Die Sitemap muss genau die erwarteten indexierbaren Adressen enthalten. Alle relativen Links und Dateien weiter prüfen.

**Geprüft am 28. Dezember 2026** · Die [Vorschautests](../tests/build-events.cjs) vergleichen zwei vollständige Ausgaben bei fester Uhrzeit byteweise. Am 2. August 2027 um 10:23:14,429 UTC wechselt die Sonnenfinsternis ins Archiv. Die [Augustübersicht](../docs/ereignisse/2027/08/index.html) bleibt mit den Perseiden bis 14. August um 03:18:36,449 UTC in der Sitemap. Dann entfallen auch die Monats- und Jahresübersicht. Die Zahl der Adressen sinkt von 29 auf 28 und anschließend auf 25. Nach Apophis bleiben die 18 bisherigen Seiten.

Chrome lud alle elf neuen Seiten ohne JavaScript von der Festplatte und unter einem HTTP-Unterpfad. Der Browser prüft die bekannten Fristen seit Schritt 6 selbst. Schritt 7 automatisiert den Seitenbau für die Veröffentlichung.

## 5. Kalender und Teilen verbinden

- [x] Aus dem Veröffentlichungsverzeichnis eine [Zuordnung von Katalog-ID zu Pfad und Titel](../docs/js/event-pages.js) erzeugen. Im [Kalender](../docs/js/event-calendar.js) die Überschrift jedes veröffentlichten Termins verlinken und eine Schaltfläche **Teilen** ergänzen. Einträge ohne eigene Seite behalten ihre bisherigen Funktionen.
- [x] Auf der Detailseite und im Kalender dieselbe Adresse teilen. **Mit Ort teilen** darf ausschließlich den Stationsschlüssel wie `?ort=berlin` ergänzen. Die [bestehende Freigabe](../docs/js/app.js) für Ort, Himmelsobjekt und Stunde bleibt erhalten. Bei lokal geöffneten Dateien die öffentliche Adresse verwenden.
- [x] Titel, Beschreibung, kanonische Adresse, Open-Graph-Angaben und ein [datiertes Vorschaubild](../tools/event-cards.cjs) je Pilotseite erzeugen. Für Geräte ohne native Freigabe den [Kopierdialog](../docs/js/de.js) anpassen.

**Geprüft am 28. Dezember 2026** · Der [Browsertest](../tests/browser.cjs) öffnete den kopierten Link der [Perseiden 2028](../docs/ereignisse/2028/08/perseiden.html) in einer frischen Sitzung mit lokal ausgelieferten Dateien. Ohne Ortswahl blieb die Adresse frei von Parametern. Mit Berlin enthielt sie ausschließlich `?ort=berlin`. Auch nach manueller Koordinateneingabe wurde nur die gewählte Wetterstation übernommen. Die Tests trennen interne Überschriftenlinks von externen Quellenlinks und simulieren Freigabe, Abbruch und gesperrte Zwischenablage.

Die [statischen Tests](../tests/build-events.cjs) prüfen alle vier datierten JPEGs und die Angaben im HTML. Nach einer Korrektur innerhalb desselben Monats bleibt der Seitenpfad erhalten. Ein Bild mit veraltetem Datum wird nicht mehr verlinkt. [Anleitung zur Bilderzeugung](../README.md#sharing-event-pages)

## 6. Örtliche Planung ergänzen und alte Ansichten absichern

- [x] Für die ausgewählte Veranstaltung die vorhandene [Sichtberechnung](../docs/js/sky-events.js) und [Wetterbewertung](../docs/js/event-weather.js) nutzen. Ort, Karte und Kalenderexport über die eindeutige Kennung verbinden. Die bestehende Freitextsuche `?ereignis=` bleibt erhalten.
- [x] Den Status beim Öffnen, bei Rückkehr zum Tab, am nächsten Fristwechsel und unmittelbar vor dem Export prüfen. Laufende Anfragen dürfen abgelaufene Empfehlungen nicht wieder einblenden. Auch Übersichten und Folgelinks aktualisieren.

**Geprüft am 28. Dezember 2026** · Der [Browsertest](../tests/event-pages.cjs) öffnete dieselbe Ausgabe vor und nach Ende der Finsternis. Genau am letzten Kontakt wechselte die offene Seite ohne erneute Veröffentlichung ins Archiv. Eine verspätete Wetterantwort konnte die gesperrte Planung nicht wiederherstellen. Der Test prüft auch den Wechsel zwischen beiden Perseidennächten, Übersichten und Folgelinks, Wetter, Stationswechsel, Horizont, Tastatur, Mobilansicht, Dateibetrieb, Unterpfad und die Seite ohne JavaScript.

Die [Laufzeittests](../tests/event-runtime.cjs) prüfen die Zeitgrenzen für Einzel- und Sammelexporte. Der Link zur Beobachtungskarte enthält mit `termin=sw-0003` die eindeutige Ausgabe der Perseiden 2028. Der Kalenderexport verwendet dieselbe dauerhafte Kennung. [Dokumentation zur örtlichen Planung](../README.md#local-event-planning)

## 7. Automatische Pflege einrichten

- [x] Den nächsten Fristwechsel und einen Bericht je Monat mit offenen, verschobenen, unbestätigten und archivierten Seiten ausgeben. Den Zeitpunkt der letzten erfolgreichen Veröffentlichung festhalten.
- [x] Einen geplanten Lauf für die fälligen Änderungen und eine tägliche Nachprüfung einrichten. Den Seitenbau vom Netzimport trennen. Scheitert der [Import](../tools/update-events.cjs) vollständig, den Fehler protokollieren und mit dem letzten lesbaren Katalog weiter archivieren. Fällige Prüfungen bleiben offen.
- [x] Alle Dateien zunächst gemeinsam prüfen und erst danach als vollständigen Stand veröffentlichen. Bei einem Fehler den letzten funktionierenden Stand behalten, die betroffenen Pfade melden und den Lauf wiederholen. Die Wiederherstellung mit aktueller Uhrzeit durchspielen.

**Lokal geprüft am 28. Dezember 2026** · Der [Wartungstest](../tests/event-maintenance.cjs) übersprang Beginn und Ende der Finsternis. Beim nächsten Lauf stand die Finsternis im Archiv, die Perseiden blieben offen. Die tägliche Nachprüfung erzeugte keine zweite Veröffentlichung. Bei vollständigem Ausfall der Quellen blieb eine fällige Prüfung offen. Eine fehlende Schriftdatei stoppte beide Bauversuche. Die alte Ausgabe blieb lesbar.

Mit der früheren HTML-Vorlage und dem aktuellen Verzeichnis entstand nach dem letzten Kontakt die Archivseite. Auch ein später hinzugekommener Hinweis auf eine Terminverschiebung blieb unter der alten Adresse erreichbar. Der Abgleich mit dem letzten [Veröffentlichungsbericht](../tools/event-release.cjs) lehnte eine ältere Pfadliste ab. Für diese Probe diente ein lokales Git-Repository als Gegenstelle. Der [Zeitplan](../.github/workflows/event-maintenance.yml) gehört zur Freigabe in Schritt 8. [Betrieb und Wiederherstellung](../README.md#event-maintenance)

## 8. Pilotseiten freigeben

- [x] In einer Vorschau die vier Seiten, die Monats- und Jahresübersichten und einen simulierten Archivstand prüfen. Die folgenden Fälle müssen vor der Freigabe bestanden sein.

| Probe | Erwartetes Ergebnis |
| --- | --- |
| Quelle fällt aus und Prüffrist verstreicht | Warnung, keine Empfehlung, kein Export, kein Sitemap-Eintrag |
| Datum wird über eine Monatsgrenze verlegt | Alter Link führt zum Hinweis, neuer Termin ist genau einmal in der Sitemap |
| Import entfernt einen alten Termin | Der ursprüngliche Link öffnet das Archiv mit Datum und Quelle |
| Jahreswechsel während einer Beobachtungsnacht | Planung bleibt bis zum tatsächlichen Ende verfügbar |
| Quelle bestätigt den Termin erneut | Derselbe Pfad wird wieder aktiv, sofern das Ende noch aussteht |

- [x] Die [bestehenden Tests](../README.md#verification) und die neuen Prüfungen ausführen. Die Pfade, den Wartungslauf und das Vorgehen bei Fehlern in der README dokumentieren.
- [x] Die vier Seiten veröffentlichen. Anschließend die ausgelieferten HTML-Dateien, die Sitemap und einen kopierten Link mit und ohne Ort prüfen.
- [ ] Beim ersten echten Fristwechsel den Monatsbericht mit der veröffentlichten Website vergleichen. Der [Zeitplan](../.github/workflows/event-maintenance.yml) führt diesen Vergleich nach der Auslieferung automatisch aus.

**Freigabeprobe am 28. Dezember 2026** · Die [Vorschautests](../tests/build-events.cjs) und die [Wartungsfälle](../tests/event-maintenance.cjs) prüfen alle fünf Fälle. Im simulierten August 2027 blieben nach dem Ende der Finsternis 28 Adressen in der Sitemap. Nach der zweiten Perseidennacht waren es 25. Die [Probe mit kopierten Links](../tests/released-events.cjs) öffnet die Ausgabe 2028 mit und ohne Berlin in getrennten Sitzungen.

**Veröffentlicht am 28. Dezember 2026 um 21:03 UTC** · Der [erste Veröffentlichungslauf](https://github.com/Orbiter/sternenwetter/actions/runs/52384908970) bestätigte alle 35 geprüften Dateien. Die 29 HTML-Seiten, die vier Vorschaubilder, die Zuordnung der Kalenderlinks und die [Sitemap](https://sternenwetter.de/sitemap.xml) stimmten mit der geprüften Ausgabe überein. Im [Monatsbericht](https://github.com/Orbiter/sternenwetter/blob/event-releases/report.json) waren zwei Termine im August 2027, einer im August 2028 und einer im April 2029 offen. Die kopierten Links [ohne Ort](https://sternenwetter.de/ereignisse/2028/08/perseiden.html) und [mit Berlin](https://sternenwetter.de/ereignisse/2028/08/perseiden.html?ort=berlin) öffneten dieselbe Seite. Nur die zweite Adresse markierte Berlin.

Der erste Wechsel der vier Pilotseiten bleibt der Beginn der Finsternis am 2. August 2027 um 07:59:58,873 UTC. Mit den zusätzlichen Monaten wird die automatische Prüfung bereits im Januar benötigt. [Anleitung zur öffentlichen Prüfung](../README.md#event-maintenance)

## 9. Weitere Monate aufnehmen

- [x] Nach erfolgreicher Ablaufprobe und Freigabe weitere Finsternisse und große Meteorströme monatsweise ergänzen. Für jeden neuen Ereignistyp zuerst eine belastbare Regel für das Beobachtungsende festlegen.
- [x] Ratgeber wie `/wissen/perseiden.html` mit dem nächsten bestätigten Termin verbinden. Kurzlebige Überflüge und reine Live-Treffer bleiben im interaktiven Kalender.

**Abnahme** · Der Monatsbericht erklärt jede neue, geänderte und archivierte Adresse. Frühere Links bleiben erreichbar. Ohne bestätigten Folgetermin führt der Ratgeber zum aktuellen Kalender.

**Ausbau am 28. Dezember 2026** · Für 2027 und 2028 ergänzen Quadrantiden, Lyriden, Orioniden, Leoniden und Geminiden die beiden Perseiden-Ausgaben. Hinzu kommen vier Mondfinsternisse im Februar 2027 sowie im Januar, Juli und Dezember 2028 und die Sonnenfinsternis im Juni 2030. Die bisherigen Kennungen und Pfade bleiben erhalten.

Die [Zeitberechnung](../tools/event-windows.cjs) begrenzt jede Mondfinsternis auf die sichtbaren Teile des Halbschattendurchgangs. Der Mond muss mindestens 1° hoch stehen und die Sonne am oder unter dem Horizont. Am [6. Juli 2028](../docs/ereignisse/2028/07/mondfinsternis.html) liegt das Maximum vor dem ersten regionalen Sichtfenster. In Wien ist noch ein Teil der partiellen Phase sichtbar, in Berlin nur der Halbschatten. Die [Tests](../tests/pilot-windows.cjs) prüfen die Grenzen für alle 180 Orte.

Der [Monatsbericht](https://github.com/Orbiter/sternenwetter/blob/event-releases/report.json) nennt je Pfad den vorherigen und den neuen Zustand sowie geänderte Felder oder Verschiebungsziele. Die acht [Ratgeber](../tools/event-guides.cjs) bleiben auch ohne Folgetermin erreichbar. Zum ersten Wechsel am 3. Januar 2027 um 16:23:51,987 UTC beginnt die Quadrantidennacht. Am Folgetag um 06:29:02,445 UTC endet sie. Dann wechselt der [Ratgeber](../docs/wissen/quadrantiden.html) zur Ausgabe 2028 und der Januar 2027 verlässt die Sitemap.
