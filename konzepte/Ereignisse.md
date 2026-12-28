# Sternenwetter · Teilbare Ereignisse nach Jahr und Monat

**Stand vom 28. Dezember 2026 · [19 Termine in 16 Monaten](https://sternenwetter.de/ereignisse/)**

[Schritt für Schritt zur ersten Veröffentlichung](Ereignisse-Implementierungsplan.md)

Jeder veröffentlichte Termin bekommt eine eigene HTML-Seite unter **`/ereignisse/JJJJ/MM/kurzname.html`**. So lassen sich alle Seiten eines Monats zusammen prüfen. Jeder Termin verschwindet aus den Empfehlungen, sobald sein Beobachtungszeitraum endet. Ab dann soll die Seite auch aus der Websuche verschwinden.

Wer einen alten Link öffnet, sieht sofort, um welches Ereignis es geht und ob sich die Beobachtung noch planen lässt.

Die [Regeln für die Ergebnisliste](Ereignislinks.md) unterscheiden sieben Linkklassen. Für [einzelne ISS-Überflüge](ISS-Sichtungen.md) berechnet die App die Sichtung beim Öffnen für die verlinkte Station und die gewählten Filter. Die Passage erhält keinen Eintrag im Monatsarchiv.

## 1. Ein Kalender mit eigenen Adressen

| Adresse | Inhalt |
| --- | --- |
| `/ereignisse/` | Nächste Höhepunkte und Links zu den Jahren |
| `/ereignisse/2027/` | Jahresübersicht mit Links zu den Monaten |
| `/ereignisse/2027/08/` | August 2027 mit getrennten Abschnitten für bevorstehende und vergangene Termine |
| `/ereignisse/2027/08/sonnenfinsternis.html` | Sonnenfinsternis vom 2. August 2027 |
| `/ereignisse/2027/08/perseiden.html` | Perseiden im August 2027 |
| `/ereignisse/2028/08/perseiden.html` | Eigene Seite für die nächste Ausgabe |
| `/ereignisse/2029/04/apophis.html` | Erdbegegnung im April 2029 |
| `/wissen/perseiden.html` | Dauerhafter Ratgeber mit Link zum nächsten bestätigten Termin |

Die Übersichten liegen jeweils als `index.html` im Verzeichnis. Lokale Links nennen die Datei ausdrücklich, damit sie auch von der Festplatte funktionieren. Die kanonische Webadresse der Übersicht endet auf `/`. Es gibt nur eine Monatsübersicht, auch wenn Kalender, Ortsseiten und Ratgeber darauf verweisen.

**Zuordnung zum Monat.** Für einen Zeitpunkt zählt das Referenzdatum des Ereignisses in `Europe/Berlin`. Reine Datumsangaben behalten ihr Quelldatum. Beim geschätzten Maximum der Aurigiden im [Katalog](../events/catalog.json) entspricht der 31. August 2028 um 22 Uhr UTC dem 1. September um 0 Uhr in Berlin. Der Pfad gehört damit zu `2028/09/`. Berührt das Beobachtungsfenster beide Monate, verlinken beide Übersichten dieselbe Seite. Der Beobachtungsort kann die angezeigte Ortszeit ändern.

**Stabile Namen.** Der Kurzname bleibt bei einer Korrektur innerhalb des Monats erhalten. Bei zwei gleichnamigen Terminen im selben Monat erhält der zweite einen festen Zusatz, etwa `-2`. Vergebene Namen bleiben reserviert. Verschiebt sich derselbe Termin in einen anderen Monat, entsteht dort die neue Hauptseite. Unter der alten Adresse bleibt ein kurzer, mit `noindex` markierter Hinweis mit Link zum korrigierten Termin. Die nächste jährliche Ausgabe ist immer ein eigenes Ereignis.

## 2. Ein geteilter Link vor und nach dem Termin

Die Seite zeigt im ausgelieferten HTML Titel, Datum mit Jahr, Beobachtungszeitraum, regionale Sichtbarkeit, Quellen und Datenstand. Kalenderzeilen verlinken die Seite direkt. **Teilen** öffnet die Systemfreigabe oder zeigt die Hauptadresse zum Kopieren an. **Mit Ort teilen** ergänzt auf Wunsch etwa `?ort=berlin`. Die kanonische Adresse und `og:url` bleiben ohne Parameter. Genaue Koordinaten bleiben privat.

Die App ergänzt lokale Sichtbarkeit, Karte, Wetter und Kalenderexport, solange dafür gültige Daten vorliegen. Titel und Vorschaubild nennen von Anfang an das Datum. Dadurch bleibt auch eine zwischengespeicherte Vorschau verständlich. Formulierungen wie „heute Nacht“ gehören ausschließlich in die aktuelle Ansicht.

| Zustand | Was Besucher sehen | Auffindbarkeit |
| --- | --- | --- |
| Bestätigt und bevorstehend oder laufend | Datum, örtliche Planung und verbleibende Zeitfenster | In aktuellen Listen und Sitemap, indexierbar |
| Quelle ausgefallen oder Prüfung überfällig | „Termin derzeit unbestätigt“ mit letztem Prüfdatum. Planung und Export pausieren. | Aus aktuellen Listen und Sitemap nehmen, `noindex` bis zur Bestätigung |
| Beobachtungszeitraum beendet | Deutlicher Archivhinweis vor dem Inhalt, datierte Angaben und ein Link zum nächsten passenden Termin oder zum Kalender. Wetter, Countdown und Export entfallen. | Unter derselben Adresse erreichbar, aus aktuellen Listen und Sitemap nehmen, `noindex` |

### Beispiel einer Archivseite

> **Perseiden im August 2027 · Archiv**<br>
> Der hier beschriebene Beobachtungszeitraum ist vorbei.<br>
> **Perseiden im August 2028 ansehen** · **Zum aktuellen Himmelskalender**

Der Folgelink erscheint nur bei einem bestätigten, noch offenen Termin. Ein alter Link wechselt nie automatisch zum nächsten Jahr. Für dauerhaft nützliche Inhalte gibt es den Ratgeber unter `/wissen/`. Die acht [Ratgeber](../tools/event-guides.cjs) verlinken den nächsten bestätigten Beobachtungszeitraum ihrer Reihe. Ohne offenen Termin geht es von dort zum Himmelskalender. So bleibt etwa der [Perseiden-Ratgeber](../docs/wissen/perseiden.html) auch nach der letzten geplanten Ausgabe nützlich.

## 3. Pflege bei jedem Veröffentlichungslauf

Der [Import](../tools/update-events.cjs) berücksichtigt bis zu 35 Tage Vergangenheit. Viele Kennungen enthalten das Datum. Der [Kalender](../docs/js/event-calendar.js) blendet abgelaufene Einträge aus. Bereits veröffentlichte Dateien brauchen deshalb eine eigene Verwaltung.

1. **Veröffentlichte Seiten erfassen.** Ein kleines versioniertes Verzeichnis, etwa `events/published.json`, speichert je Termin eine dauerhafte Kennung, die zugeordneten Katalog-IDs, den Pfad, frühere Pfade, Titel, Datum, Quellen und die Fristen. Damit lässt sich auch nach dem Ausscheiden aus dem Katalog eine knappe Archivseite erzeugen.
2. **Fristen prüfen.** `endsAt` bezeichnet das exklusive Ende des beschriebenen Beobachtungsfensters in UTC. Bei einer Finsternis zählt der letzte relevante Kontakt im abgedeckten Gebiet, bei Meteorströmen das Ende der beschriebenen Nächte. Das Maximum allein genügt dafür nicht. Bei unsicherer Datenlage legt `reviewAt` die nächste erforderliche Quellenprüfung fest. Ein bloßer Seitenbau verlängert diese Frist nicht. Fehlt eine belastbare Abgrenzung, bleibt der Eintrag zunächst im interaktiven Kalender.
3. **Zustand bestimmen.** Ab `endsAt` gilt die Archivansicht. Davor lösen fehlende oder als `unverified` markierte Daten und überfällige Prüfungen den Hinweis „unbestätigt“ aus. Ein fehlgeschlagener Abruf löscht keine Seiten. Bei unklarer Zuordnung nach einer Datumsänderung meldet der Lauf den Fall zur Prüfung.
4. **Gemeinsam veröffentlichen.** Aus demselben Stand entstehen HTML, Vorschautexte, Links auf Orts- und Wissensseiten sowie die [Sitemap](../docs/sitemap.xml). Leere oder abgeschlossene Monats- und Jahresübersichten erhalten ebenfalls `noindex` und entfallen in der Sitemap. Ein Monatsbericht nennt offene, abgelaufene, verschobene und ungeklärte Termine. Frühere Verzeichnisse bleiben für geteilte Links erhalten.

**So verändert sich die Augustübersicht.** Nach dem letzten relevanten Kontakt der Sonnenfinsternis am 2. August wechselt nur deren Seite ins Archiv. Die Perseiden bleiben in der Vorschau. Erst nach dem letzten offenen Termin wird die Monatsübersicht zum Archiv. Reicht eine Beobachtungsnacht bis in den September, bleibt der Eintrag auch nach Mitternacht sichtbar.

## 4. Wenn eine Veröffentlichung ausbleibt

Der [Wartungslauf](../tools/maintain-events.cjs) baut die Website aus dem gespeicherten Katalog. Sein Monatsbericht enthält die offenen, verschobenen, unbestätigten und archivierten Seiten, die nächste Frist und die überfälligen Quellenprüfungen. Auch bei einem vollständigen Quellenausfall kann er Seiten archivieren. Der letzte erfolgreiche Quellenstand bleibt dabei erhalten. Die Monatsänderungen nennen hinzugenommene Adressen, geänderte Angaben, abgelaufene Fenster und Ziele verschobener Termine.

Der [Zeitplan für GitHub Pages](../.github/workflows/event-maintenance.yml) prüft alle zehn Minuten, ob eine Frist erreicht oder die tägliche Nachprüfung fällig ist. Bei einer Verspätung zählt die aktuelle Uhrzeit. Der [Bericht](../README.md#event-maintenance) unterscheidet den letzten Prüflauf von der letzten erfolgreichen Veröffentlichung. Nur eine vollständig geprüfte, geänderte Ausgabe geht an den Host. Bei einer Wiederherstellung bleiben die aktuellen Reservierungen und alle früheren Pfade erhalten.

- **Im Browser** prüft die Seite beim Öffnen, bei Rückkehr zum Tab und am Fristwechsel erneut die Uhrzeit. Eine ältere Kopie kann so überholte Aktionen ausblenden. Ohne JavaScript bleiben die datierten Grundinformationen lesbar.
- **Für Suchmaschinen** enthält eine aktive Seite mit festem Ende bereits bei Veröffentlichung Googles [`unavailable_after`](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag#unavailable-after) mit dem Ablaufzeitpunkt. Beim Archivieren schreibt der Build [`noindex`](https://developers.google.com/search/docs/crawling-indexing/block-indexing) direkt ins HTML. Die Seite bleibt für Crawler erreichbar. Das Entfernen aus der [Sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) allein genügt nicht. Bis Suchmaschinen Änderungen übernehmen, kann Zeit vergehen.

## 5. Prüfpunkte für den ersten Ausbau

- [Seitengenerator](../tools/build.cjs) auf beliebige Verzeichnistiefen vorbereiten. Eine Ereignisseite benötigt `../../../` als Weg zur Wurzel. CSS, Skripte, Wetterdateien und Links lokal sowie unter einem `SITE_URL` mit Unterpfad testen.
- Mit fester Uhr jeweils unmittelbar vor und ab `endsAt` prüfen, welche Seite, Vorschau, Aktionen, Übersichtslinks und Sitemap-Einträge entstehen. Monats- und Jahreswechsel sowie den Aurigiden-Fall einbeziehen.
- Einen fehlgeschlagenen Import, eine Korrektur über die Monatsgrenze und das Ausscheiden aus dem Katalog nach mehr als 35 Tagen simulieren. Jeder zuvor geteilte Pfad muss weiter eine verständliche Seite liefern.
