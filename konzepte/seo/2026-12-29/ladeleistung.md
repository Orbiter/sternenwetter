# Ladeleistung am 29. Dezember 2026

[Implementierungsplan](../../SEO-Implementierungsplan.md) · [Einzelmessungen](ladezeiten.json) · [Messprogramm](../../../tools/seo-mobile.cjs)

**Entscheidung.** Die neun Ortsseiten und sieben Seiten für Sterne, Mond und Planeten laden den Ereigniskatalog bei Bedarf. Berlin und Jupiter übertragen beim Einstieg jeweils 61,1 % weniger Daten. Die erste Auskunft steht in beiden Fällen etwa ein Drittel früher bereit. Die ISS behält den sofortigen Kalenderstart.

## Erster Aufruf ohne Kalenderwahl

| Seite | Byte vorher | Byte nachher | Erste Antwort vorher | Erste Antwort nachher |
| --- | ---: | ---: | ---: | ---: |
| [Berlin](../../../docs/orte/berlin.html) | 1.375.633 | 535.215 | 188 ms | 125 ms |
| [Jupiter](../../../docs/objekte/jupiter.html) | 1.375.349 | 534.937 | 184 ms | 125 ms |
| [ISS](../../../docs/objekte/iss.html) | 1.375.405 | 1.376.874 | 171 ms | 184 ms |

Die neun Ortsseiten und sieben Objektseiten sparen zunächst den Abruf von `js/event-data.js` mit 841.876 komprimierten Byte. Die Steuerung und die im HTML enthaltenen Kalenderjahre kosten pro Seite rund 1,5 kB zusätzlich. Bei der ISS überlappen sich die Messbereiche von 170 bis 185 ms vorher und 169 bis 186 ms nachher. Für diese Seite ist kein Geschwindigkeitsgewinn belegt.

## Zeit bis zur Ergebnisliste

| Einstieg bei leerem Cache | Vorher | Nachher |
| --- | ---: | ---: |
| [Berlin direkt zum Kalender](../../../docs/orte/berlin.html#special) | 2.127 ms | 1.982 ms |
| [Jupiter direkt zum Kalender](../../../docs/objekte/jupiter.html#special) | 2.107 ms | 1.944 ms |
| [Jupiter mit Kategorie Jupitermonde](../../../docs/objekte/jupiter.html?kategorie=mutual#special) | 2.131 ms | 203 ms |
| [ISS direkt zur Überflugsuche](../../../docs/objekte/iss.html#special) | 184 ms | 184 ms |

Der Direktaufruf startet das Laden ohne Scrollen. Bei einer festen Kategorie berechnet die App zuerst nur die dazugehörigen Positionen. Beim Zurücksetzen ergänzt sie die übrigen Termine. Die Auswahl „Seltene Ereignisse“ erfordert weiterhin die örtliche Berechnung für den gesamten Katalog.

**Beim späteren Öffnen gibt es eine Wartezeit.** In der früheren Fassung war die vollständige Liste nach rund 2,1 Sekunden automatisch fertig. Beim Sprung aus der bereits geladenen Übersicht beginnt die Arbeit jetzt erst mit dem Antippen. Bis zur vollständigen Liste vergingen in Berlin 1.843 ms und bei Jupiter 1.851 ms. Beim Scrollen beginnt der Abruf bereits 320 Pixel vor dem Kalender. Nach dem Öffnen liegt die übertragene Gesamtmenge rund 1,5 kB über dem früheren Wert.

Die Filter lassen sich während des Abrufs ändern. Bei einem Fehler bleiben Karte und Nachtübersicht bedienbar. „Kalender erneut laden“ wiederholt den Abruf. Wer im Web vor dem ersten Kalenderabruf die Verbindung verliert, muss für diesen Abruf wieder online gehen. In der vollständigen lokalen Kopie funktioniert der relative Skriptpfad auch offline.

## Messbedingungen

Verglichen wurden der lokale Stand nach Schritt 10 und der Stand nach Schritt 12. Gegenüber der [ursprünglichen Bestandsaufnahme](README.md) haben sich Texte und Vorlagen verändert. Daher wurden beide Fassungen mit derselben Messmethode erneut geprüft. Die Ergebnisse sind lokale Messwerte. Eine Veröffentlichung fand im Rahmen dieses Schritts nicht statt.

- Median aus sieben Aufrufen je normaler Einstiegsseite und fünf je Direktaufruf und Fassung. Jeder Aufruf verwendet einen frischen Browserkontext ohne Cache, 390 × 844 CSS-Pixel, Chrome 159.0.8154.113 und Node 24.24.0.
- Lokaler HTTP-Server, gzip für Text, JSON und SVG, Antwortinhalte ohne HTTP-Header. Deutsche Sprache und Berliner Zeitzone, Beobachtungszeit `2026-12-29T10:00:00Z`, mitgelieferte Wetterdateien und [ISS-Testdaten](../../../tests/iss.json). Externe Dienste sind gesperrt. Es gibt keine künstliche Drosselung.
- Die Zeitmessung beginnt bei der Navigation und läuft unabhängig von der festgesetzten Beobachtungszeit. Als erste Antwort gilt das erste Bild mit Kartenstunde, astronomischer Auskunft und Wetterstatus einschließlich des Hinweises auf veraltete Daten. Bei der ISS zählt die abgeschlossene Auskunft zur Überflugsuche.
- Für den Kalender zählt das erste Bild mit abgeschlossener Ergebnisberechnung. Bei den normalen Aufrufen speichert der Test die Ansicht nach dem Abklingen der Netzaktivität und einer gegebenenfalls bereits laufenden Kalenderberechnung. Anschließend öffnet er den Kalender und misst die zusätzliche Wartezeit. In den [Messdaten](ladezeiten.json) bedeutet `calendarReadyMs: null`, dass vor dem Öffnen noch keine Berechnung begonnen hatte.
- Die [Browsertests](../../../tests/calendar-loading.cjs) prüfen unter anderem Annäherung, Tastaturfokus, langsamen Abruf, Fehler und Wiederholung, Filterwechsel, Kartenlinks und die lokale Kopie. Die [Testanleitung](../../../README.md#seo-inventory) enthält die Aufrufe für alle drei Messreihen.
