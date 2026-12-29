# Sternenwetter · Beobachtungskarte für jedes Ziel

**Gesamtkonzept · Entwurf vom 27. Dezember 2026**

Die [Umsetzung mit Messprotokoll](Implementierungsplan.md) beschreibt die gewählten Datenquellen und die auf 40 km erweiterte Prüfung. [Zur Beobachtungskarte in der App](../docs/index.html#openObservation)

[Beispiel ausprobieren](Beobachtungskarte-Beispiel.html) · [Implementierungsplan](Implementierungsplan.md) · [Kartendaten und Bortle-Skala](Bortle.md)

**Wo und wann kann ich dieses Objekt am besten sehen?** Sternenwetter beantwortet die Frage für den gewählten Platz und bietet, wenn sinnvoll, zwei Alternativen an. Ich kann am selben Ort warten oder einen anderen Ort für denselben Termin prüfen. Die Beobachtungskarte erklärt, was sich dabei verbessert. Aus genau dieser Berechnung entstehen die Filter im Kalender.

## Eine Nacht, drei Entscheidungen

Im Beispiel vom 6. Januar 2027 berechnet die vorhandene Astronomie-Software die Himmelspositionen für vier Beispielpunkte in der Zeitzone Europe/Berlin. Die vier Platznamen, Höhenangaben zum Gelände, Lichtkarte und Wetterverläufe sind erfunden. Die Werte dienen zur Prüfung der Bedienung.

| Was ich vorhabe | Was die Karte zeigt | Welche Entscheidung mir das ermöglicht |
| --- | --- | --- |
| Jupiter am Stadtrand um 21 Uhr | Jupiter steht etwa 11,5° hoch im Osten. Die Häuserkante reicht bis 16°. Gegen 21:45 Uhr steht er über 18° hoch. | **Hier warten.** Der erste geprüfte Zeitpunkt mit 2° Reserve ist 21:45 Uhr. |
| Schwächere Mitglieder des Sternhaufens M44 erkennen | Der Sternhaufen steht um 21 Uhr rund 27° hoch und über den Häusern. Am Feldweg ist der Himmel dunkler, die Sicht frei und das Beispielwetter klar. | **Platz vergleichen.** Eine Fahrt könnte hier mehr bringen als bei Jupiter. |
| Saturn nach 22 Uhr beobachten | Saturn sinkt im Südwesten. Ein Wechsel zu einem höheren Platz hilft wenig, wenn dort Regen einsetzt oder der Sichtkorridor schlechter ist. | **Früher beobachten**, sofern der frühere Zeitpunkt noch bevorsteht. |

Der **Beobachtungsort** und die **Blickrichtung** haben unterschiedliche Aufgaben. Der Feldweg kann westlich vom Ausgangsort liegen, während ich dort nach Osten schauen muss. Beide Richtungen bekommen eigene Beschriftungen.

## 1. Was ich auf der Karte sehe

Die Aktion **„Beobachtungskarte“** sitzt am gewählten Objekt in der Nachtübersicht und an jedem räumlich berechenbaren Kalendereintrag. Sie öffnet das Ziel direkt im Seiteninhalt. Das aktuelle Datum, der gewählte Ort, die Zeit und die aktiven Filter bleiben erhalten. Ein antippbarer Zeitpunkt aus der Nachtleiste öffnet genau diesen Zeitpunkt. Sonst startet die Karte bei der empfohlenen Zeit oder, wenn diese fehlt, mit dem Grund dafür.

**Was die Karte erzeugt.** Jedes Ziel erhält eine eigene Ansicht mit Ort, Datum, Zeitzone, empfohlenem Abschnitt, Blickrichtung, Sichtprofil, Licht- und Wetterstatus sowie Datenstand. Dieselbe Ansicht kann später als kompakte Druckseite für unterwegs dienen. Persönliche Standortdaten werden nur auf Wunsch aufgenommen.

**Links stehen Karte und Auswahl.** Die Umgebungskarte zeigt den Beobachtungsplatz, die künstliche Himmelshelligkeit, Höhen in Metern und einen beschrifteten Pfeil zum Ziel. Norden liegt oben, Osten rechts. Farbe steht nur für die Himmelshelligkeit. Höhenlinien, Zahlen und Schraffuren tragen die übrigen Informationen. Eine gestrichelte Linie kann den ausgewählten Vergleichsort markieren. Die verfügbaren Orte lassen sich auch als Liste wählen. Der Radius von 10, 25 oder 50 km bezieht sich auf den Ausgangsort.

**Rechts stehen Empfehlung, Zeitverlauf und Ergebnisse.** Eine Linie zeichnet die Höhe des Ziels über der Zeit. Die schattierte Fläche darunter zeigt, wie hoch das Gelände oder ein eingetragenes Hindernis jeweils in der Blickrichtung des Ziels reicht. Darunter verläuft die bekannte Wetterleiste. Ein gemeinsamer Zeitzeiger bewegt die Richtungsmarke, aktualisiert den Abstand zum Horizont und erklärt den gewählten Augenblick. Die Höhe der Horizontlinie kann sich ändern, obwohl der Beobachter stillsteht, weil das Ziel wandert.

**Auf dem Handy** stehen die Kurzempfehlung und der gewählte Zeitpunkt zuerst. Karte, Zeitverlauf und Vergleich folgen in einer Spalte. Zeit und Ort sind auch über Tasten steuerbar. Ein Sprunglink führt zurück zum Kalender. Alle Funktionen bleiben ohne Aufpopfenster, Hover, Farberkennung oder Gerätesensor bedienbar. Im roten Nachtmodus unterscheiden sich Linien zusätzlich durch Muster und Beschriftung.

Die bestehende **Sternenkarte** bleibt die Hilfe zum Auffinden der Sterne. Sie zeigt den Blick von unten in den Himmel. Die **Beobachtungskarte** zeigt den Boden von oben und daneben die Höhe des Ziels. Ein Wechsel zwischen beiden übernimmt Ort, Ziel und Zeit. Die Himmelsrichtungen werden für die jeweilige Ansicht berechnet. Die Hilfetexte erklären die unterschiedliche Orientierung.

### Drei Höhen, zwei Maßeinheiten

| Beschriftung | Bedeutung | Verwendung |
| --- | --- | --- |
| Platzhöhe · 40 m | Höhe des Beobachtungsplatzes mit Herkunft und Höhenbezug | Position des Beobachters, Ausgangspunkt für die Horizontberechnung |
| Jupiter · 11,5° | Höhe des Ziels über der astronomischen Horizontalebene | Bestehender Höhenfilter, Verlauf und Blickrichtung |
| Hindernis · 16° | Größter bekannter Höhenwinkel in genau dieser Richtung | Abgezogen von 11,5° ergeben sich −4,5° Abstand. Jupiter steht hinter der Kante. |

Ein hoch gelegenes Tal kann ringsum von noch höheren Bergen umgeben sein. Wichtig ist, wie weit das Ziel die örtliche Horizontlinie überragt. In den Details stehen Azimut, Winkelabstand und Herkunft der Hindernishöhe. Zur Unterscheidung dienen Formulierungen wie „hinter der eingetragenen Dachkante“, „laut Geländemodell frei“ und „örtlicher Horizont unbekannt“.

## 2. Die gemeinsame Berechnung

Für jedes **Ziel × Ort × Zeitpunkt** erzeugt Sternenwetter denselben Befund. Ein Zeitfenster besteht aus zusammenhängenden passenden Zeitpunkten. Der Kalender kann damit die Einträge filtern, ohne für jeden Treffer ein Bild zu zeichnen. Erst das Öffnen der Karte lädt den ausführlichen Verlauf und die Vergleichsorte. Die globale Ereignisliste bleibt frei von Standorturteilen.

1. **Was passiert wann?** Die vorhandenen Berechnungen liefern mögliche Zeiten, Höhe, Azimut, Dämmerung, Mond und ggf. die Helligkeit. Bestehende Regeln für Kontakte, Finsternisse, Überflüge, Suchzeitraum und Beobachtungsart bleiben gültig.
2. **Ist der Blick frei?** Für den Azimut jedes Zeitpunkts wird der lokale Horizont abgefragt. Die Differenz aus Objekthöhe und Horizonthöhe ist die freie Höhe. Bei negativem oder gleichem Abstand liegt der Zielpunkt hinter der Kante oder genau darauf. Ein positiver Abstand unter der Reserve gilt als „knapp“. Ab der Reserve gilt er als „frei laut Profil“. 2° sind ein veränderbarer Anfangswert für Tests. Die reale Datenunsicherheit kann größer sein. Fehlende oder für den Grenzfall zu grobe Daten ergeben „unbekannt“.
3. **Wie stark stört die Aufhellung dieses Ziel?** Das [Lichtkonzept](Bortle.md) liefert vier Helligkeitsgruppen und die Möglichkeit, eine eigene Bortle-Einschätzung zu hinterlegen. Das Ziel bestimmt die Empfindlichkeit. Ein dunklerer Platz begünstigt schwache Sterne stärker als Jupiter. Für unsichere Helligkeiten gibt es einen Hinweis. Die Zenitkarte trägt keine Aussage über die Helligkeit in einer bestimmten Himmelsrichtung. Mond und Dämmerung werden zeitabhängig genau einmal berücksichtigt.
4. **Passt das Wetter genau dann?** Nur zeitlich passende Kandidaten gehen in die bestehende Wetterauswahl. Ein gesicherter Sichtblock trennt das Fenster. Ein Wolkenloch hinter einem Berg erhält keine Empfehlung. Bei unbekanntem Horizont bleibt die bisherige astronomische und meteorologische Einschätzung mit Vorbehalt erhalten. Ein klarer Himmel behält sein Wettersymbol, selbst wenn eine Hauswand im Weg ist.
5. **Wie lässt sich die Beobachtung verbessern?** Zuerst wird am selben Ort nach dem nächsten passenden Abschnitt gesucht. Dann werden Vergleichsplätze zum selben Zeitpunkt und auf Wunsch in demselben erlaubten Zeitraum geprüft. Jede Empfehlung benennt Ursache und Gewinn, etwa „ab 21:45 über dem Dach“, „am Feldweg mehr schwache Sterne“ oder „auf der Anhöhe Regen“.

**Alle Bedingungen müssen gleichzeitig erfüllt sein.** Ein Ziel ist bis 22 Uhr verdeckt und ab 22 Uhr frei. Um 21 Uhr ist es klar, ab 22 Uhr regnet es. Hier gibt es kein gemeinsames Wetterfenster. Der Kalender erklärt beides und bietet gegebenenfalls einen Ortsvergleich an.

### Was bei verschiedenen Objekten zählt

| Objekt oder Ereignis | Aussage der Karte | Besonderheit beim Filtern |
| --- | --- | --- |
| Mond, Planeten, Einzelsterne, Sternhaufen | Bahn, höchster Stand, Sichtpausen, Richtung, schwache Details | Helle Ziele bleiben auch in der Stadt interessant. Bei Sternhaufen das Beobachtungsziel angeben. |
| Komet, Asteroid, Apophis | Bahn aus gültigen Ephemeriden, genaue Zeit und Bewegung, Helligkeit soweit verfügbar | Kein erfundener Verlauf über Datenlücken. Kometenschweif und heller Kern können verschieden profitieren. |
| Begegnung, Dreiergruppe, Jupitermonde | Alle benötigten Komponenten prüfen. Bei Jupitermonden ist Jupiter die Richtung. | Für eine Begegnung müssen die benötigten Objekte zur selben Zeit frei stehen. |
| ISS, Starlink, Bedeckung und Finsternis | Tatsächlicher Bogen oder örtliche Phasen mit ausgeblendeten Teilstücken | Eine Sichtpause teilt den Bogen. Der nächste Umlauf ist ein anderer Termin. Ein Start ohne Bahn liefert keine Sichtung. |
| Sternschnuppen und allgemeiner Sternenhimmel | Radiantenhöhe, Mond und nutzbare Himmelsbereiche | Ein verdeckter Radiant verdeckt nicht alle Meteore. Die Übersicht „Sterne“ hat keine einzelne Zielrichtung. |
| Sonnenereignisse | Lokaler Verlauf und Horizont mit den vorhandenen Schutzinformationen | Keine Nachtlicht-Facette. Für Kontakte zählt der relevante Scheibenabschnitt. |
| Raumfahrt und Livestreams ohne lokale Bahn | Termin und Übertragung | Keine künstliche Himmelsposition. Die Karte wird verfügbar, wenn eine eigene lokale Beobachtung berechenbar ist. |

## 3. So entsteht der Filter

Der Kalender fragt **„Was kann ich hier beobachten?“**, die Karte fragt **„Wo gelingt mir dieses Ziel besser?“**. Beide verwenden dieselben Befunde, ändern aber jeweils eine andere Dimension.

| Bedienung | Regel |
| --- | --- |
| **Freie Sicht** im Kalender | Mindestens ein Zeitpunkt erfüllt gleichzeitig Zeit, Höhe, Richtung, die gewählte Sichtreserve und den aktiven Wettermodus. Unter „Alle“ bleiben unklare Fälle mit Erklärung erreichbar. |
| **Himmelshelligkeit** mit „Alle“, „Hier gut geeignet“ und „Dunklerer Ort hilft“ | Bewertet nur den Einfluss des Kunstlichts auf das Ziel. „Dunklerer Ort hilft“ beschreibt den Nutzen eines dunkleren Himmels. Eine konkrete bessere Alternative ist erst nach dem Ortsvergleich belegt. |
| **Mindesthöhe und Azimut** | Bleiben absolute Zielwinkel. Die zusätzliche Reserve über Gelände und Hindernissen wird separat gewählt. |
| **Dunkle Plätze suchen** auf der Karte | Begrenzt Vergleichsorte beispielsweise auf „Dunkel oder sehr dunkel“ und den Suchradius. Die eigene Bortle-Einschätzung gilt nur für den passenden Ort. |

Die Anzahl neben einer Auswahl zählt Termine, keine Zeitpunkte. Jede Zahl berücksichtigt die anderen aktiven Filter. Pro Termin oder Überflug gibt es weiterhin einen Listeneintrag, innerhalb dessen mehrere freie Abschnitte stehen können. Ungeprüfte Treffer und nicht anwendbare Fälle werden getrennt ausgewiesen. Eine konkrete Karte bleibt beim Wechsel der Filter auf Wunsch als Vergleich stehen und erklärt, warum das gewählte Ziel gerade nicht in der Trefferliste steht.

Beim ersten Öffnen sind die neuen Filter ausgeschaltet. Fehlen Daten, funktionieren die bisherigen Ansichten weiter. Außerhalb der Wetterprognose heißen mögliche Zeiten **„Planungszeit · Wetter noch offen“**. Eine fehlende oder veraltete kurzfristige Prognose wird als solche ausgewiesen. Beim Export werden die gefilterten und tatsächlich freigegebenen Abschnitte übernommen. Eine Lücke darf auch in der Kalenderdatei nicht zum durchgehenden Termin werden.

## 4. Woher Licht und Höhen kommen

**Licht.** Das [Datenkonzept](Bortle.md) beschreibt Quellen, Genauigkeit und den vorangegangenen Test mit 180 Orten. Bevorzugt wird ein regionaler numerischer Ausschnitt aus [Sky Brightness](https://www.lightpollutionmap.info/api-html/doc-rasterquery.html). Ein erfolgreicher Abruf mit gültigem Schlüssel und die Weitergabe der abgeleiteten Kacheln sind offen. Die App soll mit lokaler Einschätzung und unbekannten Kartenwerten arbeiten können.

**Höhen.** Für einen grenzüberschreitenden Versuch eignet sich [Copernicus DEM GLO-90](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). Das Oberflächenmodell kann Vegetation und Bauwerke enthalten. Seine nominellen 90 m lösen einzelne Bäume, Mauern und Balkone unzuverlässig auf. [GLO-30 und GLO-90 auf AWS](https://registry.opendata.aws/copernicus-dem/) bieten einen möglichen Datenbezug für die Aufbereitung. Für Deutschland kommt das [DGM200 des BKG](https://gdz.bkg.bund.de/index.php/default/digitales-gelandemodell-gitterweite-200-m-dgm200.html) als gröberes Geländemodell zum Vergleich infrage. Die Modelle müssen nach Herkunft und Höhenbezug getrennt bleiben.

**Vor Ort.** Für einen Garten oder Balkon ist eine Eingabe wie „Von 74° bis 108° steht ein Dach bis 16°“ oft die wichtigste Angabe. Solche Sektoren lassen sich über die bestehende Kompassbedienung erfassen, prüfen und löschen. Eine ergänzte Dachkante erhöht den modellierten Horizont im Sektor. Eine ausdrücklich vor Ort gemessene gesamte Horizontlinie kann den Modellwert im vermessenen Sektor ersetzen. Unbekannte Richtungen bleiben unbekannt. Platzhöhe und Augenhöhe über dem Boden werden getrennt geführt.

**Auslieferung.** Zwei Tests mit je einem 128-Byte-Ausschnitt der [GLO-90-Kacheln](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) bei 52° N / 13° O und 47° N / 11° O lieferten am 27.12.2026 HTTP 206 und Gesamtgrößen von 3.765.647 bzw. 5.103.740 Byte. In beiden Antworten fehlte die CORS-Freigabe für den getesteten Origin. Das prüft den Datenzugang, noch keine Horizontgenauigkeit. Geplant sind kleine statische Kacheln aus einer lokalen Aufbereitung. Die Beobachtungskarten selbst berechnet der Browser erst für gewähltes Ziel, Ort und Zeit. Wegen der [Größen- und Übertragungsgrenzen von GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) beginnt die Erprobung in zwei begrenzten Regionen.

## 5. Wann ein anderer Ort wirklich besser ist

Der Vergleich zeigt **Ausgangspunkt und höchstens drei Alternativen** mit Luftlinie, Richtung zum Ort, Höhe in Metern, Horizontabstand in Grad, Lichtwirkung, Wetter und nutzbarer Dauer. Veränderungen werden jeweils gegen dieselbe Ausgangszeit verglichen. Mit „Beste Zeit je Ort“ kann man danach das Zeitfenster freigeben. Änderungen an Ort und Zeit sind bis zur Übernahme eine Vorschau. „Hier bleiben“ stellt die Ausgangsansicht wieder her.

- Zunächst nahe zusammenhängende Flächen mit günstigerer Aufhellung oder freierer Sicht suchen. Für ein helles Ziel kann auch ein ähnlich heller Ort mit einer Lücke im Horizont gewinnen.
- Für die engere Auswahl die lokale Bahn, Horizont, Mond und Wetter mit der jeweils passenden Station neu berechnen. Auch wenn zwei Orte dieselbe Wetterstation teilen, besitzen sie eigene Horizonte. Dieselbe Prognose liefert keinen Beleg für bessere Wolkenverhältnisse.
- Orte mit belegter Verbesserung und brauchbarem Wetter zuerst nennen. Eine freie Sicht bei Regen oder ein Gebiet mit fehlender Prognose kann eine Planungsoption sein. Es erhält keine aktuelle Wetterempfehlung. Bei gleich guten Ergebnissen den näheren Ort vorziehen und bei geringem Unterschied „Hier bleiben“ empfehlen.
- Kartenzellen sind Suchgebiete. Erreichbarkeit, Zutritt, Wege und Fahrzeit bleiben offen. Für unmittelbar bevorstehende Ereignisse gibt es ohne Anfahrtsinformation kein Versprechen, rechtzeitig anzukommen. Genaue private Koordinaten und Hindernisse bleiben lokal.

**Vorgeschlagener erster Lieferumfang**<br>
Ein Ziel aus dem Kalender oder der Nachtansicht öffnen, die Sichtkurve mit einer selbst eingetragenen Horizontkante prüfen, die Lichtwirkung sehen und einen zweiten Platz vergleichen. Dieselben Daten speisen bereits die Filter. Geländeautomatik und Umkreissuche folgen, sobald Daten und Genauigkeit geprüft sind. Der [Implementierungsplan](Implementierungsplan.md) beschreibt die Abfolge und Freigabekriterien.
