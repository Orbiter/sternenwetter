# Sternenwetter · Einen ISS-Überflug teilen

**Konzept vom 28. Dezember 2026** · [Abgrenzung zu datierten Ereignissen](Ereignisse.md) · [Heutige ISS-Suche für Berlin](../docs/objekte/iss.html?ort=berlin#special)

**Ein Link soll dieselbe Passage wiederfinden, auch wenn sie inzwischen anders bewertet wird.** Dafür erhält die ISS eine einzige dauerhafte Objektseite. Der Link nennt die öffentliche Beobachtungsstation, eine UTC-Minute zur Identifikation des Überflugs und die gewählten Filter. Beim Öffnen berechnet der Browser die Passage neu. Auf dem Server gibt es weder einen Datensatz noch eine Datei pro Sichtung.

| Was wird geteilt? | Was bleibt fest? | Was berechnet der Browser? |
| --- | --- | --- |
| Sonnenfinsternis | Veröffentlichter Termin unter `/ereignisse/JJJJ/MM/…` | Lokale Planung des bestätigten Ereignisses |
| Jupiter | Objekt, Station und ausgewählte Stunde | Bedingungen für diesen Zeitschritt |
| ISS | Station und ungefähre Mitte eines bestimmten örtlichen Überflugs | Aktuelle Bahn, sichtbare Abschnitte und Eignung unter den Filtern |

Die Frage „Wann sehe ich die ISS das nächste Mal?“ gehört in die laufende Suche. „Kannst du diesen Überflug auch sehen?“ braucht einen festen zeitlichen Bezug. Ein alter Link darf nie von selbst zur nächsten Passage springen.

Der [Teilen-Knopf in der Ergebnisliste](Ereignislinks.md) nutzt diese Zuordnung für die [ISS-Objektseite](../docs/objekte/iss.html). Die folgende Bestandsaufnahme beschreibt den Ausgangspunkt vor der Umsetzung. Die Toleranz von drei Minuten ist vorläufig.

## 1. Ausgangspunkt

Geprüft an [Stand e026fb8](https://github.com/Orbiter/sternenwetter/tree/e026fb82d643863e7a26a6c03ddee756f0e1ea24) und an einer frisch erzeugten lokalen Vorschau.

- **Auslieferung.** Der [Build](../tools/build.cjs) liefert die Rechenprogramme aus. In den 1.055 Katalogeinträgen, den 19 veröffentlichten Terminen und der Sitemap fand sich keine ISS-Sichtung. Der [Bahnsatz für Tests](../tests/iss.json) liegt außerhalb der Website.
- **Abruf.** Die [ISS-Suche](../docs/js/iss.js) lädt bei Bedarf Bahnelemente für NORAD 25544. Unter `stern.iss-orbit` liegen nur der Bahnsatz und sein Abrufzeitpunkt. Berechnete Sichtungen liegen vorübergehend im Arbeitsspeicher. Der [Satellitenkatalog](../docs/js/satellite-catalog.js) kann geeignete Bahndaten beisteuern.
- **Filter.** Der [Kalender](../docs/js/event-calendar.js) prüft Zeit, Höhe, Richtung und örtliche Sicht an den Bahnpunkten und bewertet dann das Wetter. Ein Richtungswechsel erfordert keinen neuen Bahnabruf. Im Chrome-Test für Berlin ergaben alle Richtungen vier Treffer, Osten keinen, nach dem Zurücksetzen wieder vier. Dafür genügte ein einziger simulierter Abruf.
- **Lücke.** `?ort=berlin&ereignis=ISS#special` öffnet eine Suche. Der [Teilen-Knopf der Hauptansicht](../docs/js/app.js) adressiert eine volle Stunde. Die Teilen-Knöpfe der Ereigniszeilen setzen eine veröffentlichte Seite voraus. Keiner dieser Wege wählt einen einzelnen ISS-Überflug aus.

Es gibt zwei Rechenwege. `ISS.local` sucht ab der aktuellen Uhrzeit in Zehn-Sekunden-Schritten nach optisch geeigneten Abschnitten. [SatellitePasses](../docs/js/satellite-passes.js) unterscheidet den Bogen ab 10° Höhe von seinen beleuchteten Teilen und verfeinert die Grenzen. Auch dort kann das Suchfenster den Bogen abschneiden. Bei vollständig fehlender Beleuchtung liefert `scan` keinen verwendbaren Treffer.

**Folgerung.** Weder der sichtbare Beginn noch die beste Minute, ein Zeilenindex, die Kalender-UID oder die Bahnepoche eignen sich als Schlüssel. Die Epoche bezeichnet den Bahnsatz und gilt für viele Umläufe. Die Wiedererkennung muss vor der Auswahl sichtbarer Abschnitte erfolgen.

## 2. So sieht ein geteilter Überflug aus

Wer im ISS-Kalender oder in der Satellitensuche bei der ISS **Diesen Überflug teilen** wählt, sieht vor dem Kopieren den Ort, das berechnete Zeitfenster und die aktiven Filter. Die Aktion gilt für die gesamte Passage. Das gilt auch bei zwei getrennten Sichtfenstern.

**Historisches Beispiel aus der Rechenprobe**

```text
https://sternenwetter.de/objekte/iss.html#iss?v=1&ort=berlin&bogen=20261228T0406Z&uhr=1020-1050&hoehe=15-90&az=3
```

In Berlin entspricht das am 28. Dezember 2026 einer Suche zwischen 05:00 und 05:30 Uhr MEZ, mindestens 15° hoch im Südosten. Die gerundete Minute `04:06Z` dient allein zum Wiederfinden. Wer um diese Zeit in den Himmel schaut, kann die ISS im Beispiel noch gar nicht sehen.

| Berliner Rechenprobe | Ortszeit am 28. Dezember 2026 |
| --- | --- |
| Gesamter Bahnbogen ab 10° | 05:02:57 bis 05:09:30 |
| Mitte des Bogens | 05:06:13,5 |
| Beleuchteter Abschnitt bei ausreichend dunklem Himmel | 05:08:17 bis 05:09:30 |
| Mit allen drei genannten Filtern | **05:08:17 bis 05:08:49** |

Die heutige ISS-Suche findet den ersten beleuchteten Punkt um 05:08:20 Uhr. Wer sie um 05:08:55 Uhr öffnet, sieht als Beginn bereits 05:09:00 Uhr. Dann liegt die ISS noch über 10°, aber bereits unter den gewählten 15°. Die passende Meldung lautet „Dein Zeitfenster ist vorbei. Der Überflug läuft noch.“ Ein Wechsel auf 10° zeigt den verbleibenden Abschnitt derselben Passage.

## 3. Was in den Link gehört

Die vorgeschlagene Seite `/objekte/iss.html` öffnet ohne Zusatz die interaktive ISS-Suche. Nur auf dieser Seite wertet die App den Zusatz `#iss?…` aus. Die Katalognummer 25544 ist fest vorgegeben. Ein Link kann keine fremde Datenquelle und keine andere Satellitenabfrage anfordern.

| Feld | Bedeutung in Version 1 |
| --- | --- |
| `v=1` | Verbindliche Version für Zeitbezug, Bogen und Filter |
| `ort=berlin` | Verbindliche öffentliche Stationskennung aus [Places.id](../docs/js/places.js) |
| `bogen=20261228T0406Z` | Verbindliche, auf die nächste Minute gerundete Bogenmitte in UTC. Bei genau 30 Sekunden aufrunden |
| `uhr=1020-1050` | Minuten ab Ortsmittag im Raster von 15 Minuten, Beginn inklusive, Ende exklusiv. Standard `0-1440` |
| `hoehe=15-90` | Ganzzahlige Grenzen von 0 bis 90° einschließlich. Standard `0-90`. Die optische Untergrenze bleibt 10° |
| `az=3` | Sortierte, eindeutige Sektoren aus `0,1,2,3,4,5,6,7` für N, NO, O, SO, S, SW, W, NW. Fehlt das Feld, gelten alle Richtungen |
| `sicht=frei`, `abstand=5` | Optional nur freie Sicht und örtliche Horizontreserve aus 0, 2, 5 oder 10°. Standard ohne Freisichtpflicht mit 2° Reserve |
| `wetter=clear` | Gewünschte Wetterauswahl gemäß [EventWeather](../docs/js/event-weather.js). `clear`, `gaps` oder `any`. Ohne Angabe die astronomischen Abschnitte mit separater Wetterbewertung zeigen |

Die [Zeit- und Richtungsfilter](../docs/js/observation-filters.js) gelten in der Zeitzone der Station, auch über Mitternacht und bei Zeitumstellung. Die UTC-Minute bleibt eindeutig. Standardwerte entfallen beim Schreiben. Jahr, Monat, Freitext, Sortierung, Ergebnisnummer, Wetterurteil und die gerade beste Minute sind keine Bestandteile des Links. Die Himmelshelligkeit der ISS ist im [Standortmodell](../docs/js/observation.js) ungeklärt und wird nicht als Eignung mitgegeben.

**Privater Beobachtungspunkt.** Die App schlägt eine öffentliche Station vor und berechnet die Passage dort vor dem Teilen erneut. Der Dialog nennt die Station und zeigt Abweichungen. Erst nach Bestätigung wird der Link erzeugt. Gibt es dort keinen eindeutigen passenden Überflug, kann man eine andere Station wählen oder nur die allgemeine ISS-Suche teilen. Exakte Position, Höhe des Wohnorts, Horizontprofil, Hindernisse, Wetterwerte und importierte Bahndaten gehören nicht in den Link. Eine fremde Standortauswahl überschreibt keine gespeicherte Heimatstation.

Das [URL-Fragment](https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment) wird beim Abruf der Seite nicht an den Webserver übertragen. Es ist für Empfänger, Browserchronik und den verwendeten Messenger lesbar. Keine zusätzliche Speicherung von Überflügen, Kurzlinks oder Trefferlisten in Datenbank, IndexedDB oder Local Storage. Auch bei gesperrtem Browserspeicher muss der Link mit verfügbaren Bahndaten funktionieren.

## 4. Dieselbe Passage wiederfinden

**Beim Teilen** dient ein bekannter Bahnpunkt der gewählten Zeile als Ausgangspunkt. Die App verfolgt die ISS am öffentlichen Bezugsort rückwärts und vorwärts bis unter 10° Höhe. Maßgeblich sind der erste und letzte volle Sekundenpunkt des zusammenhängenden Bogens ab 10°. Die Mitte dieser beiden Zeiten ergibt gerundet die UTC-Minute im Link. Auch eine laufende Passage braucht ihren ursprünglichen Anfang. Bei einem abgeschnittenen Bogen oder einer Datenlücke bleibt die Einzelaktion gesperrt.

Für beide ISS-Zugänge genügt ein gemeinsamer Rechenweg. Aus [SatellitePasses.context](../docs/js/satellite-passes.js) lässt sich die Höhe auch im Erdschatten bestimmen. Die geometrischen Grenzen müssen vor dem Verwerfen dunkler Punkte verfügbar sein. Solange Station, Bahnsatz und Suchzeitraum gleich bleiben, können die Bahnpunkte im Arbeitsspeicher bleiben. Filteränderungen werten sie neu aus und verfeinern bei Bedarf die Abschnittsgrenzen. Weder der Seitenbau noch das Öffnen einer beliebigen anderen Objektseite startet eine Vorratsberechnung.

**Beim Öffnen** gelten folgende Schritte in dieser Reihenfolge.

1. **Link prüfen.** Nur die vereinbarten Felder, eine unterstützte Version, eine reale UTC-Minute, bekannte Werte und geordnete Grenzen akzeptieren. Doppelte Felder, ungültige Filter und fehlende Pflichtfelder melden. Den Stationsindex bei Bedarf abwarten. Bei unbekannter Station keine Ersetzung durch Hamburg, GPS oder einen gespeicherten Ort.
2. **Zeitraum begrenzen.** Als erste Regel nur 15 Minuten vor und nach der verlinkten Minute untersuchen. Liegt das ganze Fenster in der Vergangenheit, sofort den Ablaufhinweis zeigen. Für diesen Hinweis ist kein Netzabruf nötig. Weit entfernte Zukunftsangaben lösen ebenfalls keine umfangreiche Suche aus.
3. **Bahndaten prüfen.** Die bestehende ISS-Prüfung anwenden. Die Epoche darf höchstens 72 Stunden zurück und höchstens eine Stunde voraus liegen. Der Planungshorizont endet sieben Tage nach der Epoche. Ein erneuter Download verlängert ihn nicht. Gültige Daten wiederverwenden, parallele Anfragen bündeln und den [Zwei-Stunden-Rhythmus von CelesTrak](https://celestrak.org/usage-policy.php) beachten. Bei Bedarf reicht die [GP-Abfrage](https://celestrak.org/NORAD/documentation/gp-data-formats.php) mit `CATNR=25544&FORMAT=JSON`. Keine Station und keine Filter an CelesTrak senden.
4. **Geometrie zuordnen.** Im begrenzten Zeitraum die zusammenhängenden Bögen ab 10° am Bezugsort bestimmen. Dabei auch Punkte im Erdschatten, bei Tageslicht und unmittelbar vor „jetzt“ einbeziehen. Die ungerundete Mitte muss höchstens drei Minuten von der verlinkten Minute abweichen. Genau ein vollständiger Treffer ist erforderlich. Keinen nächsten Treffer aus der gefilterten Liste übernehmen. Eine Lücke oder die Grenze der Bahnreichweite darf keinen künstlichen Anfang oder Schluss erzeugen.
5. **Sichtbarkeit neu berechnen.** Innerhalb dieses Bogens muss die ISS von der Sonne beleuchtet sein und die geometrische Sonnenhöhe am Ort höchstens −6° betragen. Dann Zeit, Höhe, Richtung, örtlichen Horizont und Wetter am selben Bahnpunkt prüfen. Vergangene Punkte können die Passage identifizieren, aber keine Empfehlung auslösen. Getrennte Abschnitte bleiben getrennt. Unbekannter Horizont erfüllt „Freie Sicht“ nicht. Fehlende Wetterdaten erlauben eine astronomische Planung ohne Wetterempfehlung.
6. **Ergebnis hervorheben.** Oberhalb der regulären Trefferliste erscheint „Geteilter ISS-Überflug“ mit Station, Datum, Ortszeit, Bahnstand und den noch nutzbaren Abschnitten. Diese Karte bleibt auch bei null Filtertreffern sichtbar. In der Liste denselben Überflug nur einmal zählen. „Filter ändern“ bewertet dieselbe Passage neu. „Weitere ISS-Überflüge“ öffnet bewusst die laufende Suche.

Die drei Minuten Toleranz und das 30-Minuten-Suchfenster sind Vorschläge für die Erprobung. Die Zuordnung ist eine Näherung. Ohne historischen Bahnsatz lässt sich eine alte Vorhersage nach einer größeren Bahnänderung nicht sicher rekonstruieren.

## 5. Wenn sich etwas geändert hat

| Situation | Verhalten beim Öffnen |
| --- | --- |
| Passage eindeutig, Zeiten leicht verschoben | Neu berechnete Zeiten mit Zeitzone und Bahnstand anzeigen. Die Minute im Link nie als Beobachtungszeit ausgeben. |
| Laufende Passage | Nur verbleibende Abschnitte zur Planung und zum Export anbieten. |
| Bogen vorhanden, aber Erdschatten oder Tageslicht | „Die ISS ist bei diesem Überflug hier nicht sichtbar.“ Grund anzeigen. |
| Filter schließen die Passage aus | Beispielsweise „Die ISS bleibt unter den gewählten 30°.“ Filter sichtbar lassen und gezielt lockern lassen. |
| Wetter ungünstig oder örtliche Sicht unbekannt | Geometrische Zeiten und Einschränkung getrennt zeigen. Eine ausdrücklich gewählte Bedingung niemals stillschweigend entfernen. |
| Daten fehlen, sind widersprüchlich oder zu alt | „Die Sichtung lässt sich gerade nicht prüfen.“ Datenstand und erneute Prüfung anbieten. Kein Export. |
| Kein eindeutiger Bogen bei gültigen Daten | „Der geteilte Überflug lässt sich mit der aktuellen Bahn nicht eindeutig zuordnen.“ Kein Ersatztermin. |
| Filterzeit vorbei, Bogen läuft noch | Restzeit der Passage erklären und auf Wunsch andere Filter anwenden. Keine vergangenen Abschnitte exportieren. |
| Bogen beendet oder Suchfenster vollständig vorbei | „Dieser Überflug ist vorbei.“ Ort und Datum zur Orientierung, anschließend „Nächste ISS-Überflüge in Berlin“. Kein historisches Wetter, keine Empfehlung, kein Export. |
| Ungültiger Link oder unbekannte Version | Verständlicher Hinweis und eine eigene Aktion zur allgemeinen ISS-Suche. |

**Ortswechsel.** „Bei mir prüfen“ lässt die verlinkte Station als Referenz stehen. Die [Beobachtungskarte](../docs/js/observation-path.js) vergleicht denselben UTC-Bogen am zweiten Ort. Gibt es dort im Vergleichszeitraum keine zuordenbare Passage, bleibt das Ergebnis leer. Erst eine ausdrückliche neue Suche darf andere Umläufe zeigen. Beim erneuten Teilen an einer anderen Station wird die Bogenmitte dort neu bestimmt.

**Offene Tabs.** Bei aktualisierter Bahn, geänderten Filtern, Wetterwechsel, Ablauf und Rückkehr zum Tab erneut prüfen. Nur die Antwort zur neuesten Auswahl anwenden. Vor dem Teilen oder [Kalenderexport](../docs/js/event-calendar.js) die Zeit nochmals lesen. Zwei durch ein Hindernis getrennte Abschnitte ergeben einen Link und gegebenenfalls zwei Kalendereinträge. Eine bereits exportierte Datei aktualisiert sich nicht selbst.

## 6. Ein dauerhaftes Dokument und keine Terminpflege

Die Objektseite erklärt, wie man die ISS erkennt, wie Schatten und Dämmerung die Sichtbarkeit begrenzen und warum die Zeiten neu geprüft werden. Der Text ist auch ohne JavaScript sinnvoll. Für lokale Sichtungen ist JavaScript erforderlich. Fehlt der Zusatz nach dem Weiterleiten, öffnet sich die allgemeine ISS-Ansicht.

Die [ISS-Seite](../docs/objekte/iss.html#special) zeigt direkt am Kalendereinstieg den ersten Treffer nach Anwendung der Orts-, Zeit-, Sicht- und Wetterfilter. Ein geteilter Link beschränkt die Berechnung auf die verlinkte Passage. Der [Browsertest](../tests/share-results.cjs) unterscheidet fehlende Bahndaten, fehlende beleuchtete Überflüge, leere Filterergebnisse und nicht bestätigte Links. Der Bezugszeitpunkt der Bahndaten und das Ende der Vorhersage erscheinen in Ortszeit.

Nur `/objekte/iss.html` bekommt eine kanonische Adresse, einen Sitemap-Eintrag und eine zeitlose Linkvorschau. Der [Hinweis von Google zu Fragmenten](https://developers.google.com/search/docs/crawling-indexing/url-structure) ist hier relevant, weil die individuelle Auswahl ausschließlich dem Bedienzustand der App dient. Eine persönliche Vorschau mit garantierter Uhrzeit lässt sich so nicht liefern. Im Begleittext zum Teilen genügen „ISS-Überflug in Berlin am 28. Dezember · aktuelle Sichtbarkeit prüfen“ und der Link.

Für einzelne Passagen entstehen keine HTML-Dateien, Bilder, strukturierten Ereignisdaten, Einträge in [published.json](../events/published.json), Monatsberichte oder Archivläufe. Ein neuer Bahnsatz oder das Ende eines Überflugs erfordert keine Veröffentlichung.

## 7. Prüfung und Umsetzung

**Offline erprobt.** Mit [tests/iss.json](../tests/iss.json) und der mitgelieferten Bahnbibliothek wurden alle 180 Stationen vom 27. Dezember 2026 um 21:00 UTC bis zum 28. Dezember um 09:00 UTC untersucht. Die Satellitensuche lieferte 359 lokale Passagen. Für jeden Treffer wurde aus `arcStart` und `arcEnd` die gerundete Minute gebildet. Eine getrennte Suche in Sekundenschritten mit `SatellitePasses.context(station).position` fand alle 359 Bögen eindeutig wieder. Der kleinste Abstand zwischen zwei gerundeten Mitten derselben Station betrug 96 Minuten.

Auch bei künstlich um jeweils zwei Minuten vor- und zurückgesetzten Zeitangaben blieben alle Zuordnungen erhalten. Bei fünf Minuten Abweichung wurde keine akzeptiert. Diese Probe prüft die Zuordnungsregel mit einem festen Bahnsatz. Sie liefert keine Fehlerstatistik für reale Bahnkorrekturen. Die 47 bestehenden Modultests aus [Ereignisse](../tests/events.cjs), [Beobachtung](../tests/observation.cjs) und [Satelliten](../tests/satellites.cjs) sowie der [Chrome-Test](../tests/targets.cjs) bestanden.

**Empfohlene Reihenfolge**

1. Den gemeinsamen geometrischen Bogen aus [SatellitePasses](../docs/js/satellite-passes.js) für beide ISS-Zugänge bereitstellen. Sichtbare Abschnitte davon ableiten. Den bisherigen ISS-Direktabruf beibehalten. Die Zuordnung gegen mehrere zeitlich aufeinanderfolgende Bahnsätze einschließlich einer Bahnänderung prüfen, bevor die Toleranz festgelegt wird.
2. Link lesen und schreiben, Filterzustand in einem Schritt setzen und den gekennzeichneten Treffer unabhängig von Sortierung und Seitenaufteilung anzeigen. Dafür in [app.js](../docs/js/app.js) einen eigenen ISS-Einstieg vorsehen. Der Planetenschalter `ziel` und das Register für `termin` bleiben unverändert.
3. Die eine Objektseite über den [Seitengenerator](../tools/build.cjs) ergänzen. Systemfreigabe und Kopierdialog aus [de.js](../docs/js/de.js) für beide ISS-Zugänge verwenden. Die URL aus der öffentlichen Basisadresse neu aufbauen, damit weder fremde Parameter noch lokale Dateipfade übernommen werden.
4. In zwei getrennten Browserprofilen prüfen, einschließlich neuer Bahndaten, geöffnetem Link mitten im Überflug, Filterwechsel, Mitternacht, doppelter Stunde beim Zeitwechsel, privatem Standort, fehlendem Netz, blockiertem Speicher und abgelaufenem Link. Im Build bleibt die Zahl der ISS-Dokumente unabhängig von Ort, Datum und Trefferzahl genau eins.
