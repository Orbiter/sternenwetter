# Beobachtungszeiträume der vier Pilotseiten

Geprüft am 28. Dezember 2026 mit dem [Ereigniskatalog vom 26. Dezember](catalog.json) und allen 180 Orten im [mitgelieferten Ortsverzeichnis](../docs/js/catalog.js). Die Zeiten gelten für diese Standorte bei freiem Horizont. Eine einzelne Stadt hat meist ein kürzeres Fenster. Wetter und persönliche Horizontprofile beeinflussen die örtliche Empfehlung.

## Welche Zeit entscheidet über das Archiv?

Die folgende Tabelle zeigt **Ortszeit in Berlin (MESZ)**, auf Minuten gerundet. Bei einem Datumswechsel gehört die Endzeit zum zweiten Tag. Die [geprüften Zeiträume](pilot-windows.json) enthalten die UTC-Werte für die spätere Verarbeitung. Nachkommastellen dienen der Reproduzierbarkeit der Modellrechnung.

| Pilotseite | Referenzzeit im Katalog | Abgedeckte Beobachtungszeiten | Archiv ab |
| --- | --- | --- | --- |
| Sonnenfinsternis 2027 | 2. August, 12:07 | 2. August, 10:00–12:23 | 2. August, 12:23 |
| Perseiden 2027 | 13. August, ca. 10:00 | 12./13. August, 21:29–05:17 und 13./14. August, 21:27–05:19 | 14. August, 05:19 |
| Perseiden 2028 | 12. August, ca. 16:00 | 11./12. August, 21:30–05:17 und 12./13. August, 21:28–05:18 | 13. August, 05:18 |
| Apophis 2029 | 13. April, 23:45 | 13./14. April, 20:54–00:59 | 14. April, 00:59 |

Ein Abschnitt beginnt einschließlich `startsAt` und endet ausschließlich `endsAt`. Erst das Ende des **letzten** Abschnitts löst die Archivierung aus. In der Pause zwischen zwei Nächten bleibt die Seite aktuell und zeigt die nächste Nacht an. Der Referenzzeitpunkt `at` kann mitten in diese Pause fallen.

## Wie die Grenzen zustande kommen

### Sonnenfinsternis am 2. August 2027

Der [NASA-Katalog](https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html) bestätigt Datum und globalen Typ. Der [Import](../tools/update-events.cjs) berechnet das globale Maximum mit Astronomy Engine in UTC. An allen 180 Standorten ist die Finsternis partiell. Für die Seite zählen die örtlichen Kontakte aus [SkyEvents.local](../docs/js/sky-events.js). Genf hat den ersten Kontakt, Neusiedl am See den letzten. Das globale Maximum liegt vor dem Ende der regionalen Beobachtungszeit.

### Perseiden im August 2027 und 2028

Die Seiten behandeln jeweils die beiden Nächte unmittelbar vor und nach dem geschätzten Maximum. Die Referenzzeiten stammen aus den Jahrbüchern von AstroPixels für [2027](https://www.astropixels.com/almanac/almanac21/almanac2027gmt.html) und [2028](https://www.astropixels.com/almanac/almanac21/almanac2028gmt.html). Der [IMO-Kalender 2027, S. 11](https://www.imo.net/files/meteor-shower/cal2027.pdf#page=11) beschreibt die zeitliche Unsicherheit und die längere Aktivität des Stroms. Auch nach Ablauf der beiden Nächte können noch Perseiden auftreten.

Als Grenze jeder Nacht dient der geometrische Sonnenstand von −12° aus der Meteorberechnung. Die [Ephemeride](../docs/js/ephemeris.js) liefert den frühesten abendlichen Durchgang in Neusiedl am See und den letzten morgendlichen in Genf. Die übliche Suche innerhalb von ±18 Stunden um `at` würde 2027 am zweiten Morgen bereits um 04:00 MESZ enden und 2028 am ersten Abend erst um 22:00 MESZ beginnen. Seit Schritt 6 deckt die Suche bei veröffentlichten Meteorströmen beide geprüften Nächte ab. Kalender, Karte und Detailseite berücksichtigen nur noch offene Zeitpunkte innerhalb dieser Abschnitte.

### Apophis in der Nacht vom 13. auf den 14. April 2029

Die Seite behandelt die [Nacht der Erdnähe](https://science.nasa.gov/solar-system/asteroids/apophis-facts/). Beim erneuten Abruf der im Katalog verzeichneten Abfragen stimmten die nach UTC umgerechnete Erdnähe aus [JPL CAD](https://ssd-api.jpl.nasa.gov/doc/cad.html) und alle 1.441 Positionsdatensätze aus [JPL Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html) mit dem gespeicherten Stand überein. Die Zweiminutenreihe reicht vom 12. April um 21:44 UTC bis zum 14. April um 21:44 UTC.

Aus dieser Reihe zählt nur die Begegnungsnacht, vom örtlichen Mittag des 13. bis zum Mittag des 14. April abgegrenzt. Der Kalender verlangt eine Höhe ab 10°, die Sonne bei höchstens −12° und mindestens 25° Sonnenabstand. Der erste passende Zeitpunkt liegt in Neusiedl am See um 20:54 MESZ, der letzte in Westerland auf Sylt um 00:58 MESZ. Die Seite schließt mit dem Ende dieser angezeigten Minute. Um 00:59 MESZ liegt Apophis laut Positionsrechnung an allen 180 Orten unter 10°.

## Prüfung wiederholen

Im Projektverzeichnis prüft `node --test tests/pilot-windows.cjs` die Zeiträume ohne Netz und ohne Abhängigkeit vom heutigen Datum. Die Schlüssel in `sources` verweisen auf die Quelleneinträge des Katalogs. Bei abweichenden Referenzzeiten, fehlenden Quellen oder geänderten Grenzen die Angaben vor der Übernahme in die Veröffentlichung erneut prüfen.

Die [fiktiven Wartungsfälle](../tests/fixtures/event-maintenance.json) decken eine Nacht über den Monatswechsel, eine Korrektur über den Jahreswechsel und einen Quellenausfall mit späterer Bestätigung ab. Sie bleiben ausschließlich in den Tests. Die [lokale Ablaufprobe](../tests/event-maintenance.cjs) prüft auch den Ausfall eines ganzen Laufs und die Wiederherstellung. [Schritt 8](../konzepte/Ereignisse-Implementierungsplan.md) beschreibt die Freigabe. Die [Betriebsanleitung](../README.md#event-maintenance) enthält die vier dauerhaften Links und die Prüfung nach jeder Veröffentlichung.

Eclipse Predictions by Fred Espenak, NASA's GSFC. Sky Event Almanacs Courtesy of Fred Espenak, www.AstroPixels.com.
