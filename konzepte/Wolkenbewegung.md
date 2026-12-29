# Wie weit trägt die beobachtete Wolkenbewegung?

**Untersuchung vom 29. Dezember 2026** · [Vorlauf und Trefferquoten ausprobieren](Wolkenbewegung-Beispiel.html) · [Auswertung](../tools/cloud-motion.py)

**Die Zugrichtung von Wolkenfeldern lohnt einen weiteren Versuch auf der Beobachtungskarte.** Für eine Meldung „Gleich klart es auf“ reicht die Zuverlässigkeit bisher nicht. Wetterfenster, Ereignisfilter, Exporte und ISS-Planung bleiben unverändert.

## Was ein Beobachter davon hätte

Am 28. Dezember um 22:40 Uhr MEZ zeigte das Bild in Hamburg und Dresden Wolken und Lücken. Aus der Verschiebung der letzten drei Bilder ergab sich an beiden Orten für 23:10 Uhr ein weitgehend freier Umkreis. Das spätere Bild bestätigte die Aufklarung in Hamburg. In Dresden blieben Wolken und Lücken. Beides sind nachträgliche Rechnungen mit den damaligen Scans. Wann diese Bilder online standen, wurde für dieses Beispiel nicht gemessen.

Entscheidend ist der **Vorlauf ab dem Abruf**. Die App sollte vom Zielzeitpunkt die aktuelle Uhrzeit abziehen. Ein 30-Minuten-Lauf ab Scanbeginn hat bei einem 23 Minuten alten Bild noch sieben Minuten Vorlauf. Wird das Bild erst nach 40 Minuten geöffnet, liegt das Ziel schon zehn Minuten zurück.

- In der am 29. Dezember abgerufenen [DWD-Dateiliste](https://opendata.dwd.de/weather/satellite/clouds/CTH/) lagen die Änderungszeiten von 288 CTHin-Dateien im Median 22 Minuten und 22 Sekunden nach dem nominellen Scanbeginn. Das ist ein Näherungswert für die Bereitstellung. Laut [DWD-Formatbeschreibung, Seite 2](https://www.dwd.de/DE/leistungen/fernerkund_wolken_cth/cth_datenformat.pdf?__blob=publicationFile&v=4#page=2) erfasst MTG Deutschland einige Minuten nach Scanbeginn.
- Der [Laufwetter-Index](https://laufwetter.de/clouds/latest.json) meldete am 29. Dezember um 02:05:49 UTC als jüngsten Scan 01:20 UTC. Der HTTP-Header `Last-Modified` nannte 01:43:10 UTC. Beim Abruf blieben von 60 Minuten rund 14. Das ist eine Momentaufnahme. Die [reguläre Erzeugung](https://github.com/Orbiter/laufwetter#cloud-observations) bündelt mehrere Zehn-Minuten-Bilder.
- Der DWD beschreibt auch Vorhersagedateien vom Typ `CTHfc`. Im geprüften öffentlichen CTH-Verzeichnis waren nur `CTHin`-Scans zu finden. Deshalb wurde eine eigene Fortschreibung geprüft.

## Rücktest der Bilder aus der App

33 aufeinanderfolgende Laufwetter-Scans vom 28. Dezember 20:00 bis zum 29. Dezember 01:20 UTC, 180 Katalogorte, jeweils 10 km Radius. Beobachtet wurde die spätere **Bildklasse** „weitgehend frei“, „Wolken und Lücken“ oder „viele Wolken“. Ob ein Stern in einer bestimmten Richtung tatsächlich sichtbar war, lässt sich damit nicht feststellen.

| Minuten ab Scan | Schätzung möglich | Vergleichbare Fälle | Bild unverändert | Mit Bewegung | Neue Aufklarungen bestätigt |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 36,5 % | 1.787 | 87,1 % | 92,8 % | 27 von 45 |
| 20 | 35,5 % | 1.670 | 79,9 % | 86,2 % | 37 von 77 |
| 30 | 35,4 % | 1.588 | 73,9 % | 81,6 % | 46 von 107 |
| 40 | 35,4 % | 1.537 | 69,6 % | 78,1 % | 55 von 125 |
| 50 | 35,2 % | 1.462 | 67,2 % | 74,1 % | 56 von 138 |
| 60 | 35,2 % | 1.416 | 65,9 % | 72,5 % | 63 von 148 |

Die zweite Spalte zählt Schätzungen unter allen Fällen mit eindeutiger Ausgangslage und vorhandenem Zielscan. Die beiden Trefferquoten vergleichen dieselben Orte und Zeiten mit einer Schätzung und einer eindeutigen späteren Beobachtung. „Bild unverändert“ übernimmt die letzte beobachtete Klasse. Es wurde kein Vergleich mit historischen MOSMIX-Ausgaben durchgeführt.

**Beispiel für 30 Minuten.** Bei 4.779 eindeutigen Ausgangslagen gab es 1.690 Bewegungsschätzungen. Bei 1.588 davon ließ sich das Ergebnis überprüfen. Die Bewegung traf 1.296-mal, das unveränderte Bild 1.174-mal. Über alle 4.547 überprüfbaren Fälle einschließlich derer ohne Schätzung stieg die Trefferquote von 78,4 % auf 81,0 %, wenn dort das letzte Bild weitergalt.

Bei 118 Schätzungen sollte ein zuvor gemischter oder bewölkter Umkreis weitgehend frei werden. Elf spätere Bilder waren uneindeutig. Von den übrigen 107 bestätigten 46 die Aufklarung, 42 zeigten weiter Wolken und Lücken, 19 viele Wolken. Von insgesamt 155 tatsächlich erkennbaren neuen Aufklarungen fand die Methode 46. Eine hohe Trefferquote über alle drei Klassen verdeckt diese Schwäche.

## Vorgehen und Gegenprobe

1. Für jeden Ort wird ein Ausschnitt von 128 × 128 Pixeln im vorigen Bild innerhalb von 224 × 224 Pixeln gesucht. Die normierte Kreuzkorrelation nutzt die Struktur der PNG-Transparenz. Die [europäische Übersicht zu Nowcasting, Abschnitt 3.2.1](https://rmets.onlinelibrary.wiley.com/doi/10.1002/met.2124) beschreibt den Ansatz und seine Grenzen bei Veränderungen im Wolkenfeld.
2. Zwei aufeinanderfolgende Verschiebungen müssen zusammenpassen. Für den Versuch gelten mindestens 12 Stufen Standardabweichung im Ausschnitt, Korrelation ab 0,6, kein Treffer am Suchrand, höchstens acht Pixel Unterschied zwischen den Vektoren und mindestens zwei Pixel mittlere Bewegung pro Scan. Das sind unkalibrierte Versuchsparameter. Bei Zeitlücken beginnt die Messreihe neu.
3. Vom Zielort geht die Rechnung entlang der mittleren Bewegung rückwärts zur erwarteten Herkunft des Wolkenfelds. Der dortige Umkreis im neuesten Bild wird wie im [Wolkenvergleich](../docs/js/cloud-comparison.js) klassifiziert. Fehlende Kacheln oder abgeschnittene Flächen führen zum Verzicht auf eine Schätzung. Das Modell bildet Entstehung, Auflösung und verschiedene Wolkenschichten nicht getrennt ab.
4. Erst danach wird gegen das spätere Bild geprüft. Benachbarte Orte, Zeitfenster und aufeinanderfolgende Prognosen überlappen sich. Die Fallzahlen sind keine unabhängigen Wetterlagen.

Zusätzlich wurden 66 DWD-Originalmasken für dieselben Uhrzeiten in zwei Nächten ausgewertet. Für die zweite Nacht ergaben sich bei 30 Minuten ab Scanbeginn folgende Werte. Die beiden Varianten verwenden die gleiche rohe Maske für die Ausgangslage und die Kontrolle. Sie wählen durch die unterschiedliche Bewegungserkennung verschiedene Fälle aus.

| Daten für die Bewegung | Schätzungen von 5.040 | Bild unverändert | Mit Bewegung | Neue Aufklarungen bestätigt |
| --- | ---: | ---: | ---: | ---: |
| Binäre DWD-Maske | 742 | 60,2 % | 73,6 % | 44 von 84 |
| Laufwetter-Bild mit Satellitentextur | 1.943 | 66,1 % | 74,6 % | 78 von 188 |

In der Nacht vom 27. auf den 28. Dezember zeigten 4.989 der 5.040 späteren Masken viele Wolken. Die Bewegung aus der Maske allein lieferte nur fünf Schätzungen. Für diese Nacht lagen hier keine vergleichbaren PNG-Zeitreihen vor. Die DWD-Maske fließt auch in die Laufwetter-Bilder ein. Die Gegenprobe ist daher keine unabhängige Messung vom Boden.

## Nächster Versuch

1. Bei Laufwetter für jeden Scan den tatsächlichen Veröffentlichungszeitpunkt protokollieren und die Wolkenaktualisierung unabhängig vom stündlichen Kalender prüfen. Ein kürzeres Abrufintervall im Browser hilft nur bei neu veröffentlichten Bildern.
2. Im Hintergrund ausschließlich für die Untersuchung Richtung und Stabilität aus der Satellitentextur bestimmen und die zeitgleiche Maske fortschreiben. In einer späteren Integration könnte Laufwetter ein regionales Raster mit Zeitstempel und Qualitätsangabe bereitstellen. Sternenwetter würde den Punkt lokal auswählen. Dafür müssen keine persönlichen Koordinaten oder einzelnen ISS-Passagen gespeichert werden.
3. Über mehrere Wochen bei unterschiedlichen Wetterlagen prüfen, was **10, 20 und 30 Minuten nach dem Abruf** stimmt. Dabei frühere MOSMIX-Ausgaben, unveränderte Bilder, Fehlalarme, verpasste Aufklarungen und Fälle ohne Aussage getrennt erfassen. Schwellen vorab festlegen und an anderen Nächten prüfen.
4. Für einen ersten Kartentest nur die beobachtete Zugrichtung anzeigen, wenn die Verschiebung stabil ist. Prognostizierte Zeiten klar vom Film absetzen. Ist die Zielzeit bereits verstrichen oder fehlen Bilddaten, bleibt der Film bei den Beobachtungen.

## Versuch wiederholen

Die Auswertung liest lokale Dateien und veröffentlicht nichts. Laufwetter hält seine Bilder kurzzeitig vor. Für andere Zeiträume muss ein eigener Ausschnitt des Archivs vorliegen. Die gemessenen Summen der PNG-Reihe sind im [interaktiven Beispiel](Wolkenbewegung-Beispiel.html) hinterlegt. Rohdaten gehören nicht ins Release.

Verwendet wurden Python 3.12, NumPy 2.2.6, OpenCV 4.13.0 und Pillow 12.3.0. Für die CTHin-Masken nutzt der Versuch zusätzlich `cloud_render.py` aus dem Laufwetter-Projekt mit dessen Python-Abhängigkeiten. Das PNG-Verzeichnis enthält pro UTC-Tag `JJJJ-MM-TT/index.json` und die zugehörigen Bildkacheln. Das Maskenverzeichnis enthält die komprimierten DWD-Dateien `CTHin…nEU.nc.bz2`. Bei beiden Eingaben wird die Bewegung im PNG bestimmt und die Maske fortgeschrieben.

```sh
python3.12 tests/cloud-motion.py
python3.12 tools/cloud-motion.py --tiles ../laufwetter/data/clouds --csv /tmp/film.csv
PYTHONPATH=../laufwetter python3.12 tools/cloud-motion.py --masks /pfad/zu/cthin --csv /tmp/maske.csv
PYTHONPATH=../laufwetter python3.12 tools/cloud-motion.py --tiles ../laufwetter/data/clouds --masks /pfad/zu/cthin --csv /tmp/kombiniert.csv
```

Bildquellen sind Deutscher Wetterdienst, CTHin, und EUMETSAT, Meteosat FCI ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). [Laufwetter](https://laufwetter.de/) hat die Bilder gerastert und gemischt. Der Versuch wertet die Bilder lokal aus.
