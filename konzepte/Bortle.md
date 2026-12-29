# Wie dunkel muss der Himmel für mein Ziel sein?

**Fachlicher Anhang zur [Beobachtungskarte](Beobachtungskarte.md) · 27. Dezember 2026**

Die gemeinsame Auswertung von Höhe, Sichtlinie und Licht beschreibt das [Gesamtkonzept](Beobachtungskarte.md). Für die Reihenfolge der Umsetzung gilt der [Implementierungsplan](Implementierungsplan.md). Dieser Anhang dokumentiert die Lichtdaten und den ursprünglichen Vergleich der Helligkeitsklassen.

**Empfehlung**<br>
Sternenwetter sollte die Facette **„Himmelshelligkeit“** bekommen. Eine kleine Karte zeigt die künstliche Aufhellung am Beobachtungsort. Der Kalender erklärt, bei welchen Ereignissen ein dunklerer Platz besonders viel bringt. Wer seinen Himmel selbst nach Bortle eingestuft hat, kann die Klasse für diesen Platz hinterlegen.

[Interaktives Beispiel mit fiktiven Orten öffnen](Bortle-Beispiel.html) · Die Datei funktioniert lokal im Browser. Sie enthält weder echte Ortsdaten noch eine Wettervorhersage.

## 1. Was würde ich als Beobachter erfahren?

> **Perseiden · 01:20–02:10 Uhr**<br>
> Klarer Himmel. Hier am Stadtrand siehst du vor allem die hellen Sternschnuppen.<br>
> **Ein dunklerer Ort lohnt sich.** Rund 15 km weiter westlich ist der Himmel laut Karte deutlich dunkler.

> **Jupiter · 22:15–23:00 Uhr**<br>
> Klarer Himmel. Jupiter ist hell genug für den Stadthimmel. Für diesen Planeten lohnt sich die Fahrt ins Dunkle kaum.

Beide Beispiele sind fiktiv. Die Uhrzeit kommt weiterhin aus der astronomischen Berechnung und der Wetterauswertung. Der neue Hinweis beantwortet die zusätzliche Frage **„Lohnt sich für dieses Ereignis ein Ortswechsel?“** Vor der Fahrt soll ein Vergleich auch zeigen können, dass am dunkleren Ort Wolken zu erwarten sind.

## 2. Was die Karte aussagen kann

Die [Bortle-Skala von John Bortle](https://www.skyandtelescope.org/wp-content/uploads/BortleDarkSkyScale.pdf) beschreibt den visuellen Eindruck von Klasse 1 (sehr dunkel) bis 9 (Innenstadt). Zur Einschätzung gehören beispielsweise die Struktur der Milchstraße, schwache Sterne und Lichtglocken am Horizont. Eine Karte der künstlichen Himmelshelligkeit modelliert üblicherweise nur das Licht **im Zenit**, also senkrecht über dem Standort. [David Lorenz zeigt anhand von Beobachtungen, wie stark sich benachbarte Klassen überschneiden](https://djlorenz.github.io/astronomy/lp/bortle.html).

Daraus folgen drei getrennte Angaben.

| Angabe | Beispiel im Kalender | Bedeutung |
| --- | --- | --- |
| Standortmodell | „Aufgehellt · Karte 2025“ | Typische künstliche Aufhellung bei klarem Himmel. Der Wert bleibt über die Nacht gleich. |
| Eigene Beobachtung | „Bortle 5 · selbst eingeschätzt“ | Optionale Angabe für genau diesen Beobachtungsplatz bei klarer, mondloser Nacht. |
| Aktuelles Zeitfenster | „Ab 01:20 Uhr stört der Mond weniger“ | Dynamischer Einfluss von Mond, Dämmerung und Wetter, sofern die Berechnung ihn belegt. |

Die Karte trägt die Überschrift **„Künstliche Himmelshelligkeit“**. Eine grobe Bortle-Orientierung steht in der Erläuterung zum Kartenwert. Eine einzeln bezifferte Bortle-Klasse erscheint nur nach eigener Einschätzung. Straßenlaternen direkt neben dem Beobachter, Lichtglocken in Blickrichtung, Nebel, Schnee und Abschattung durch Gelände bleiben Unsicherheiten. Für horizontnahe Ziele ist ein Zusatz sinnvoll, etwa „Der Himmel in Richtung Stadt kann deutlich heller sein.“

## 3. Auswahl der Kartendaten

| Quelle | Was wir daraus gewinnen | Empfehlung |
| --- | --- | --- |
| [Lightpollutionmap.info · Raster-API von Jurij Stare](https://www.lightpollutionmap.info/api-html/doc-rasterquery.html) | Modellierte künstliche Zenithelligkeit in mcd/m². Der Layer `sb_2025` liefert Zahlenwerte als Punkt oder GeoTIFF. [Die Dokumentation zur Karte](https://www.lightpollutionmap.info/help.html) nennt 30 Bogensekunden pro Pixel und einen manuellen Rohdatenexport. | **Erste Wahl.** Rohdaten regional einmal je Ausgabe beschaffen und als statische Karte bereitstellen. API-Schlüssel für den Abruf erforderlich. Laut API-Dokumentation ist auch kommerzielle Datennutzung möglich. Als Quelle „Jurij Stare, www.lightpollutionmap.info“ nennen. |
| [David Lorenz · Light Pollution Atlas 2025](https://djlorenz.github.io/astronomy/lp/index.html) | Frei abrufbare Europakarte mit [Helligkeitszonen](https://djlorenz.github.io/astronomy/lp/colors.html). Die Farben stehen für Intervalle der Zenithelligkeit. | Gut für Machbarkeit und Gegenprüfung. Die Zonen ausdrücklich als solche zeigen. Vor einer eigenen Veröffentlichung des Kartenausschnitts die Weitergabe klären. |
| [Falchi et al. · Weltatlas 2016, GFZ](https://doi.org/10.5880/GFZ.1.4.2016.001) | Wissenschaftlicher Referenzdatensatz, 30 Bogensekunden. Enthält nur den künstlichen Anteil. [Lizenzangabe im Datensatz](https://api.datacite.org/dois/10.5880/GFZ.1.4.2016.001) ist CC BY-NC 4.0. | Älterer Vergleichsstand. Für eine Veröffentlichung Nutzungszweck und Lizenz vorab prüfen. |
| [Globe at Night](https://globeatnight.org/maps-data/) | Beobachtungen und Messreihen an einzelnen Orten. | Zur Plausibilitätskontrolle bei vergleichbaren Bedingungen. Messlücken bleiben offen. |

Satellitenbilder der nächtlichen Erde zeigen das nach oben abgestrahlte Licht. Für den Kontrast eines Kometen zählt das am Himmel gestreute Licht. Deshalb den modellierten Layer **Sky Brightness** auswählen. Eine Umrechnung eines einzelnen VIIRS-Rohpixels in Bortle wäre irreführend. [Erläuterung zum Streumodell](https://djlorenz.github.io/astronomy/lp/index.html)

### Was bereits geprüft wurde

- Die [Europakarte ohne Grenzen](https://djlorenz.github.io/astronomy/lp2025/Europe2025.png) ließ sich von einer lokalen Testseite in Chrome und Firefox direkt laden und als Raster auslesen. Das PNG umfasst 2.414.505 Byte bei 12.240 × 4.920 Pixeln. Vollständig als RGBA dekodiert beansprucht es etwa 230 MiB. Das ist für ein kleines Element auf dem Handy unverhältnismäßig viel.
- Der Ausschnitt von 2° bis 18° Ost und 45° bis 56° Nord deckt alle 180 Orte aus [dem aktuellen Ortskatalog](../docs/js/catalog.js) ab. Bei **90 von 180** Ortskoordinaten hatten die mittlere Zelle und ihre acht Nachbarn mehr als eine Kartenfarbe. Das belegt kleinräumige Unterschiede innerhalb des Modells. Die Zählung sagt nichts über die Anzahl verschiedener Bortle-Klassen aus.
- Für die Stichprobe wurde das grenzenlose PNG mit 120 Pixeln je Grad ab 32° West und 75° Nord ausgewertet. Spalte und Zeile ergeben sich durch Abrunden von `(Länge + 32) × 120` und `(75 − Breite) × 120`. Auf exakten Zellgrenzen gilt die östliche bzw. südliche Zelle. Vor dem Abrunden wurden Gleitkommafehler bis 10⁻⁸ Pixel ausgeglichen.
- Die Raster-API beantwortete eine Punktanfrage mit dem Origin von Sternenwetter ohne Schlüssel mit HTTP 200, CORS-Freigabe und einer Fehlermeldung im Text. **Ein gültiger Datenabruf mit Schlüssel und der regionale Export sind noch offen.** Dateityp, Inhalt, Exportgröße und Weitergabe der abgeleiteten Kacheln vor der Veröffentlichung prüfen.

## 4. Wie die Facette funktioniert

**Links im Kalender** erscheint unter dem Wetteranspruch eine kompakte Zeile mit vier abgestuften Helligkeitsfeldern, Klartext und Herkunft, etwa „Aufgehellt · Karte 2025“. Darunter stehen drei Auswahlmöglichkeiten mit Trefferzahl. Auf dem Handy sitzt derselbe Block direkt über der Ergebnisliste. Die Karte lässt sich dort aufklappen. Es öffnet sich kein Dialog.

| Auswahl | Welche Einträge sie zeigt |
| --- | --- |
| **Alle** | Voreinstellung. Alle bisherigen Treffer bleiben erhalten. |
| **Hier gut geeignet** | Ziele, für die das örtliche Kunstlicht voraussichtlich wenig stört. Zusätzliche Wetter- und Sichtbarkeitsfilter gelten weiter. |
| **Dunklerer Ort hilft** | Ziele, für die geringere Himmelsaufhellung einen deutlichen Vorteil erwarten lässt. |

Eine Grenze wie „höchstens Bortle 4“ ist für die **Ortssuche** sinnvoll. An einem festen Ort hätten alle Kalendereinträge denselben Kartenwert. Ein solcher Filter würde dort die gesamte Liste oder keinen einzigen Termin liefern. Die Ereignisfacette bewertet deshalb das Zusammenspiel aus Standort und Ziel.

**Rechts beim Ereignis** bleibt das Wettersymbol erhalten. Eine eigene Zeile erklärt die Standortwirkung in einem Satz. Bei fehlenden oder widersprüchlichen Daten bleibt der Treffer unter „Alle“ mit „Einfluss unklar“ sichtbar. Bei aktivem Filter zeigt ein Hinweis, wie viele unbewertete Treffer über „Alle“ erreichbar sind. Gibt es gar keine Standortdaten, bleibt „Alle“ aktiv und die manuelle Einschätzung ist verfügbar.

**Auf der Umgebungskarte** ist Norden oben, der aktuelle Ort ist markiert und eine Legende erklärt die vier Farbstufen. Ortsnamen aus dem vorhandenen Katalog und ein Maßstab geben Orientierung. Die Sternenkarte zeigt weiterhin den Blick nach oben. Der Hilfetext lautet „Hier siehst du die Gegend um deinen Beobachtungsort. Tippe auf einen Punkt, um den Himmel dort zu vergleichen.“ Eine bedienbare Ortsliste ergänzt die Karte. Im Nachtmodus reichen Helligkeitsstufen und Beschriftungen zur Unterscheidung.

## 5. Von der Helligkeit zur Empfehlung

Für den Layer von Jurij Stare gilt nach der [dokumentierten Umrechnung und Näherungstabelle](https://www.lightpollutionmap.info/api-html/doc-rasterquery.html) folgende Modellgröße. Dabei ist B ausschließlich die künstliche Leuchtdichte in mcd/m². Der Summand ergänzt einen typischen natürlichen Hintergrund genau einmal.

```text
m = −2,5 × log10((B + 0,171168465) / 108000000)
```

Höhere Werte in mag/arcsec² bedeuten einen dunkleren Himmel. Ein Modellwert von B = 0,10 ergibt ungefähr 21,50 mag/arcsec². Das ist ein Rechenbeispiel. Für die Gruppenzuordnung zählt der ungerundete Wert. In der Detailansicht genügt eine Nachkommastelle.

| Anzeige | Modellwert m | Grobe Bortle-Orientierung | Eigene Klasse |
| --- | ---: | --- | --- |
| Sehr dunkel | ab 21,69 | etwa 1–3 | 1, 2 oder 3 |
| Dunkel | 20,49 bis unter 21,69 | etwa 4 | 4 |
| Aufgehellt | 18,94 bis unter 20,49 | etwa 5–6 | 5 oder 6 |
| Stark aufgehellt | unter 18,94 | etwa 7–9 | 7, 8 oder 9 |

Die vier Gruppen sind ein Vorschlag für die Oberfläche. Die Grenzen sind keine physikalischen Sichtbarkeitsschwellen. Wechseln die umliegenden gültigen Zellen zwischen Gruppen, steht „Im Umkreis unterschiedlich“ beim Kartenwert. Bei einem Wechsel, der die Empfehlung umkehren würde, lautet sie „Einfluss unklar“. Der Punktwert bleibt sichtbar. Eine eigene Klasse hat für diesen Ort Vorrang und lässt sich löschen. Die zugrunde liegende Karte bleibt unverändert.

### Erste Regeln für den Kalender

Die Regeln sind bewusst konservative Produktannahmen für die visuelle Beobachtung. Sie werden vor einer allgemeinen Freigabe mit Beobachtungen verglichen.

| Ziel | Sehr dunkel / dunkel | Aufgehellt / stark aufgehellt |
| --- | --- | --- |
| Mond, Mondfinsternis, Venus, Jupiter, andere sicher helle Planeten | Hier gut geeignet | Hier gut geeignet. Bei einer Finsternis können schwache Details leiden. |
| Sternschnuppen, Meteorausbrüche, schwache Kometenschweife, Milchstraße | Hier gut geeignet | Dunklerer Ort hilft. Helle Meteore können trotzdem sichtbar sein. |
| Schwache Sterne, Asteroiden wie Apophis, Doppelereignisse | Helligkeit des relevanten oder schwächeren Objekts zum Termin prüfen | Ebenso. Ohne belastbare Helligkeit und Beobachtungsart bleibt der Einfluss unklar. |
| ISS, Starlink, andere Satelliten | Ohne Helligkeitsmodell nur Hinweis | Überflugzeit und Beleuchtung beibehalten. Keine pauschale Sichtbarkeitszusage. |
| Sonnenereignisse, Raumfahrtstarts und Livestreams | Keine Anwendung | Keine Anwendung |

Bei punktförmigen Zielen bleibt die automatische Einordnung zunächst offen, solange keine geprüfte Grenzhelligkeit für die Beobachtungsart vorliegt. Für diffuse Kometen reicht die Gesamthelligkeit allein nicht aus. Bei Meteoren versprechen wir keine konkrete Anzahl pro Stunde. Grundlagen sind die [Beobachtungshinweise der NASA](https://science.nasa.gov/solar-system/skywatching/how-to-find-good-places-to-stargaze/), die [Hinweise der IMO zu Mondlicht](https://www.imo.net/observing-proposal-geminids-and-full-moon/) und die [Erläuterung zur Kometenhelligkeit](https://skyandtelescope.org/stargazing-and-observing/celestial-objects-to-watch/how-to-estimate-a-comets-brightness/).

## 6. Umsetzung in der statischen Web-App

1. **Daten vorbereiten.** Für eine Ausgabe einmalig einen numerischen GeoTIFF-Ausschnitt in EPSG:4326 beziehen. Die [Anbieterhilfe](https://www.lightpollutionmap.info/help.html) beschreibt auch den manuellen Export. Bei automatisiertem Abruf den persönlichen Schlüssel ausschließlich lokal verwenden. Laut [API-Dokumentation](https://www.lightpollutionmap.info/api-html/doc-rasterquery.html) sind regulär 1.000 Anfragen pro Tag vorgesehen. Ein einzelner regionaler Datenbezug vermeidet wiederholte Punktabfragen aller Besucher. Rohdaten, Jahr, Einheit, Projektion, Pixelgrenzen, fehlende Werte und Quellenvermerk prüfen. Keine API-Schlüssel in GitHub Pages einbauen.
2. **Kleine Dateien ausliefern.** Im beschriebenen Ausschnitt entstehen bei 30 Bogensekunden 1.920 × 1.320 Zellen. Ein Byte je Zelle für abgestufte Helligkeit ergibt rund 2,42 MiB vor Kompression. Eine Kachel von 1° × 1° hat nur 14.400 Nutzbytes. Die vier Gruppen beim Kodieren erhalten, einen Wert für fehlende Daten reservieren. Negative Rohwerte sind fehlend, null ist gültig. Ein Manifest enthält Version, Koordinatenränder und Quellenhinweis. Für die lokale Dateinutzung kommen klassische Skripte mit eingebetteten Bytefolgen infrage.
3. **Im Browser auswerten.** Nur die benötigten Kacheln laden und für Karte und Termin denselben Wert verwenden. Koordinaten des gewählten Beobachtungspunkts nehmen, auch wenn [Laufwetter eine andere Station zuordnet](../docs/js/places.js). Kartenanfragen an den eigenen statischen Host lassen die grobe Region erkennen. Exakte Positionen bleiben lokal. Keine externen Kartenkacheln, kein Proxy, keine Standortfreigabe beim Öffnen.
4. **Kalender ergänzen.** [Ereignisse](../events/catalog.json) bleiben ortsunabhängig. Nach der [lokalen Terminberechnung](../docs/js/event-calendar.js) die Standortwirkung ergänzen. Die Lichtfacette vor der [Zählung und Wetterfilterung](../docs/js/event-weather.js) anwenden. Export und Trefferzahlen folgen derselben Auswahl. Das [Ranking](../docs/js/ranking.js) und die [astronomischen Kandidaten](../docs/js/sky-events.js) bleiben in der ersten Stufe unverändert. So wird Mondlicht bei Meteoren nicht erneut gewichtet.
5. **Ausfälle begrenzen.** Außerhalb der Karte, bei einer fehlenden Kachel oder Versionsfehlern erscheinen „Keine Kartendaten“ und die bisherige Wetterauswertung. Beim Ortswechsel alte Antworten verwerfen. Ein Termin 2029 kann „Standort laut Karte 2025“ und gleichzeitig „Wetter noch offen“ tragen. Ein dunkler Himmel hebt Regen, Wolken, einen zu tiefen Stand oder eine fehlende Prognose niemals auf.

### Was sich mit der Uhrzeit ändern darf

Bei einem Meteorschauer am Stadtrand gilt um 23 Uhr und um 2 Uhr derselbe Kartenwert. Geht der Mond dazwischen unter, kann die spätere Stunde günstiger sein. Zieht dann Regen auf, entfällt dieses Wetterfenster. Eine feste ISS-Passage lässt sich ohnehin nicht verschieben. Auch in einer späteren Ausbaustufe sollte das Kartenmodell nur für den Zielkontrast herangezogen werden. Ein pauschaler Punktabzug vom Wetterwert würde selbst bei Jupiter einen klaren Himmel abwerten.

## 7. Reihenfolge und Abnahme

**Prüfung der automatischen Lichtkarte**<br>
Einen Stadt-Land-Ausschnitt beschaffen und die Rohwerte an mindestens 20 Kontrollpunkten gegen die Punktabfrage desselben Datenjahrs vergleichen. Kachelgrenzen, echte Nullwerte und fehlende Werte einschließen. Erst bei geklärter Weitergabe und übereinstimmenden Helligkeitsgruppen den ganzen Ausschnitt veröffentlichen. Bis dahin kann die eigene Bortle-Einschätzung unabhängig von der Karte genutzt werden.

**Vergleich dunklerer Gebiete**<br>
Im Radius von 10, 25 oder 50 km deutlich dunklere Flächen suchen. Mindestens eine volle Helligkeitsgruppe Unterschied und mehrere zusammenhängende Zellen verlangen. Höchstens drei Gebiete mit Richtung und Luftlinie anbieten. Das sind Suchgebiete, keine Zusage über Zugang oder freie Sicht. Für jeden ausgewählten Punkt das Ereignis einschließlich Wetterstation, Mond, Höhe, Azimut und Zeitfenster neu berechnen. Den ursprünglichen Ort erst mit „Ort übernehmen“ ersetzen.

**Abnahmetests**

- Am selben Stadtort erscheinen Jupiter und Perseiden in unterschiedlichen Facetten. Eigene Klasse 3 ändert den Hinweis für die Perseiden. Zurücksetzen stellt den Kartenwert wieder her.
- Ein Ortswechsel innerhalb desselben Wetterstationsgebiets kann die Himmelshelligkeit ändern. Ein Filterwechsel allein verschiebt weder Überflüge noch Finsternisse.
- Ein dunkler Platz mit Regen erhält keine gute Wetterempfehlung. Ein heller Platz bei klarem Himmel behält sein Wettersymbol. Ferntermine bleiben als Planungen gekennzeichnet.
- Die Ergebnisse funktionieren bei 320 Pixel Breite, per Tastatur, im roten Nachtmodus und ohne Netz mit lokal gespeicherten Dateien. Ohne Kartendaten bleibt der Kalender nutzbar.
- Der Vergleich mit visuellen Beobachtungen prüft besonders die Stadtgrenze und dunkle Orte nahe einer Lichtglocke. Wiederkehrende Abweichungen werden als Unsicherheit ausgewiesen, bevor strengere Filter eingeführt werden.
