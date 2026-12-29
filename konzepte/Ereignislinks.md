# Sternenwetter · Teilen aus der Ergebnisliste

Ein Klick auf das Teilen-Symbol gehört immer zur gewählten Zeile. Die Reihenfolge der Ergebnisse, ein anderer Wetterbericht oder der Wechsel zur nächsten Nacht dürfen den Link nicht auf einen anderen Termin lenken. „Selten“ beschreibt eine Auswahl im Kalender und bestimmt keine Adresse.

## Linkklassen in der Reihenfolge ihrer Prüfung

| Klasse | Beispiele | Ziel und Zeitbezug |
| --- | --- | --- |
| Veröffentlichtes Dokument | Apophis, bestätigte Perseiden, ausgewählte Finsternisse | Der bereits reservierte Pfad aus [EventPages](../docs/js/event-pages.js). Die Adresse bleibt auch im Archiv gültig. „Mit Ort teilen“ ergänzt auf Wunsch die öffentliche Station. |
| ISS-Passage | ISS aus der Direktsuche, der Satellitenliste oder den Favoriten | Eine [ISS-Objektseite](ISS-Sichtungen.md) mit öffentlicher Station, gerundeter UTC-Mitte des vollständigen örtlichen Bogens und Beobachtungsfiltern. Beim Öffnen neu berechnen. |
| Satellitenpassage | Sonstiger Satellit, einzelner Starlink-Satellit | NORAD-Nummer, Station und ein Zeitpunkt auf dem Bogen. Nur dieses Objekt im betreffenden Zeitfenster prüfen. |
| Satellitenzug | Sichtbarer Starlink-Zug | Startkennung, Station und Zeit der Passage. Eine reine Startankündigung erhält dagegen einen Kalenderlink zum Start. |
| Raumfahrt und Livestream | Raketenstart, Andocken, Online-Beobachtung | Kennung aus dem jeweiligen Programm und angekündigte Zeit. Beim Öffnen den aktuellen Zeitplan prüfen. Keine Beobachterposition. |
| Objekt mit Kalendertermin | Besonderer Vollmond, Venusglanz, Elongation oder Opposition eines Planeten mit Objektseite | Passende Objektseite mit Ereignisart, Kennung und Referenzzeit. Der Kalender zeigt dort genau den Anlass. |
| Kalendertermin | Begegnung mehrerer Objekte, Transit, Jupitermonde, Meteorstrom, mögliche Ausbrüche, seltene Ereignisse ohne Dokument, sonstige und live ergänzte Termine | Kalender mit Ereignisart, Kennung und Referenzzeit. Eine Begegnung bleibt als Ganzes erhalten. Ein einzelner Planet wäre dafür zu wenig. |

## Zeit und Ort

Die Referenzzeit eines astronomischen Termins ist der Katalogzeitpunkt in UTC-Millisekunden. Die örtlich beste Beobachtungsminute kann davon abweichen. Ein Link auf die Venus im größten Glanz enthält folglich die Kennung dieser Ausgabe und deren Zeit, auch wenn am Zielort eine andere Stunde günstiger ist. Die alte freie Suche über `ereignis` und die stündliche Planetenansicht über `ziel` und `zeit` bleiben eigenständig.

Bei Überflügen gehört die öffentliche Station zur Passage. Vor der Weitergabe zeigt die App den verwendeten Ort. Genaue Koordinaten, persönliche Horizonte, Wetterdaten, Zugangsschlüssel und Bahnsätze werden nie in den Link übernommen. Der Build erzeugt keine Überfluglisten.

## Aufruf und Ablauf

Die geteilte Zeile muss auch außerhalb der ersten Ergebnisse erreichbar sein. Eine eindeutige Kennung hat Vorrang vor Textsuche und Rangfolge. Bei aktualisierten Referenzzeiten weist die Ansicht auf die Änderung hin. Fehlt der Termin, ist er vorbei oder lässt sich die Passage nicht bestätigen, bleibt der Hinweis auf die geteilte Zeit erhalten. Erst eine bewusste Aktion öffnet weitere Treffer. Für veröffentlichte Seiten gelten weiterhin die [Archivregeln](Ereignisse.md).
