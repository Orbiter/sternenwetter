# Implementierungsplan für die Beobachtungskarte

[Gesamtkonzept](Beobachtungskarte.md) · [Interaktiver Entwurf](Beobachtungskarte-Beispiel.html) · [Details zur Lichtkarte](Bortle.md)

## Umsetzungsstand am 27. Dezember 2026

Beide Ausbaustufen und die Druckansicht sind in der [statischen App](../docs/index.html) umgesetzt. Der ursprüngliche Plan folgt unten. Die Beobachtungskarte öffnet sich in der Nachtübersicht und im Kalender direkt in der Seite. **Sicht am Platz → Karte & Profil** führt zu den eigenen Angaben. Keine Standortfreigabe erforderlich. **Licht & Gelände laden** oder **Umgebung prüfen** ruft regionale Raster ab. Der Ortsvergleich verändert den aktiven Platz erst mit **Ort übernehmen**.

### Welche Teile zusammenarbeiten

- [Standortprofil](../docs/js/site-profile.js) und [Gelände- und Lichtdaten](../docs/js/site-tiles.js) liefern einen gemeinsamen Horizont für alle Ziele. Die Horizonte bleiben pro geladenem Raster, Position und Augenhöhe im Arbeitsspeicher. Eigene Angaben kann man ausdrücklich lokal speichern und entfernen.
- [Sichtprüfung](../docs/js/observation.js) und [Zeitverlauf](../docs/js/observation-path.js) prüfen die Kandidaten einzeln. [Ereigniskalender](../docs/js/event-calendar.js) und [Wetterbewertung](../docs/js/ranking.js) verwenden die zulässigen Zeiten für Rangfolge und Export. Die [Bedienung](../docs/js/observation-map.js) und die [Darstellung](../docs/js/observation-view.js) teilen sich dieselben Positionen, Ortsprofile und Wetterstunden.
- Der Nachtverlauf prüft alle fünf Minuten. Die Stundenleiste bleibt bei den Stundenmitten. Für Überflüge, Kontakte und andere Ereignisse gilt das jeweilige Zeitraster der Quelle oder Bahnberechnung. Ein einzelner bestätigter Zeitpunkt belegt keine Sicht für die volle Stunde.
- Die Umkreissuche bewertet bis zu 440 Stichproben, prüft die besten räumlich getrennten Plätze genauer und zeigt höchstens drei Alternativen. Es gibt keine Prüfung von Zugangsrechten, Befahrbarkeit und Sicherheit. Die Ortsliste und die Koordinateneingabe bleiben unabhängig von der automatischen Suche nutzbar.

### Entscheidungen zu den Daten

Der Browser liest [David Lorenz’ Lichtatlas 2025](https://djlorenz.github.io/astronomy/lp/index.html) und [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) direkt. Beide Quellen funktionierten in den Browsertests ohne Schlüssel. Damit entfallen die im Entwurf geplante lokale Rasteraufbereitung und das zugehörige Manifest. Die Raster werden auch nicht mit der Website verteilt. Stattdessen sind die Quellen und die Dekodierung in `site-tiles.js` festgelegt. Für das interne Kachelformat des Atlas gibt es keine hier vorausgesetzte Versionsgarantie. Bei Ausfall oder geändertem Format bleibt die betroffene Ebene offen. Neuladen versucht fehlende Kacheln erneut.

Die Kachel-URLs enthalten die Region. Der Anbieter erhält außerdem die IP-Adresse. Es werden weder Ziel noch Suchbegriffe oder genaue Koordinaten an die Kartendienste geschickt. Der Browser lädt maximal vier Kacheln gleichzeitig. Die einzelnen Anfragen verwenden weder Cookies noch Referrer. Ohne Aktivierung funktioniert die manuelle Variante, auch aus einer lokalen Kopie.

- **Licht.** Das Zahlenraster des [Atlas-Betrachters](https://djlorenz.github.io/astronomy/lp/overlay/dark.html) nutzt geografische 5°-Kacheln mit 600 × 600 Zellen von Südwest nach Nordost. Die App dekodiert das Verhältnis von künstlicher zu natürlicher Helligkeit und berechnet die modellierte Zenithelligkeit. Die vier Anzeigegruppen folgen den Grenzen im [Lichtkonzept](Bortle.md). Eine persönlich eingeschätzte Bortle-Klasse hat Vorrang. Der Atlas liefert keine Bortle-Messung.
- **Gelände.** Die App liest [Terrarium-PNGs](https://github.com/tilezen/joerd/blob/master/docs/formats.md) in Web Mercator. In Mitteleuropa entsprechen die Zoomstufen 9 und 8 bei 50° N rund 197 und 393 m pro Pixel. Für den Horizont zählen die Höhendifferenzen innerhalb desselben Geländerasters sowie die Augenhöhe über Grund. Die eingegebene Platzhöhe dient der Ephemeride. Die absolute Stationshöhe ersetzt keine dieser Größen. [Quellen und Rechtehinweise](../docs/vendor/terrain-credits.txt)
- **Reichweite.** In 1°-Schritten wird ab 250 m bis 20 km mit 125 m Abstand abgetastet, danach bis 40 km mit 200 m Abstand. Der Höhenwinkel berücksichtigt die Erdkrümmung mit Kugelradius 6.371 km, ohne zusätzliche terrestrische Refraktion. Für jeden Sektor zählt der größte Winkel, mindestens 0°. Fehlende Höhen erzeugen Lücken. Die Modellreserve beträgt mindestens 1° und wächst bei stärkeren Unterschieden zu den Nachbarsektoren. Diese Heuristik liefert keine statistische Fehlergrenze. Ein gemessener Sektor ersetzt die Modellkante, ein hinzugefügtes Hindernis kann sie nur erhöhen.

### Prüfung und offene Grenzen

| Stichprobe mit 25 km Suchradius | Berlin, 52,52° N / 13,42° O | Innsbruck, 47,27° N / 11,40° O |
| --- | ---: | ---: |
| Summe der empfangenen Kacheldaten ohne HTTP-Header | 1.891.223 Byte, 17 Kacheln | 1.948.548 Byte, 13 Kacheln |
| Modellierte Zenithelligkeit | 18,11 mag/arcsec² | 19,59 mag/arcsec² |
| Geländehöhe der Ausgangszelle | 39,1 m | 581,3 m |
| Zusätzliches Hindernis jenseits der ursprünglich geplanten 20 km | 0° | bis 2,90° |
| 95. Perzentil der Abweichung zur dichteren Abtastung bis 40 km | 0,03° | 0,42° |
| Größte zusätzliche Höhe bei dichterer Abtastung | 0,063° bei Azimut 7°, 1,45 km | 1,54° bei Azimut 273°, 7,2 km |

Der Vergleich verwendete alle 360 Richtungen, je fünf Strahlen zwischen −0,4° und +0,4° in 0,2°-Schritten und 50 m Entfernungsabstand im selben Modell. Die zusätzliche Höhe bei Innsbruck gab den Ausschlag für 40 km Reichweite. Die Zahlen prüfen die Abtastung. Reale Messungen der lokalen Skyline stehen aus. Hindernisse vor 250 m und hinter 40 km sowie schmale Grate können fehlen. Die Näherung ersetzt keine Prüfung am Beobachtungsplatz.

Bei allen 180 Ortskoordinaten stimmte die aus dem Zahlenwert ermittelte Originalfarbstufe mit der [Europakarte des Atlas](https://djlorenz.github.io/astronomy/lp2025/Europe2025.png) überein. Das prüft Projektion und Dekodierung. Die Helligkeit in einer konkreten Blickrichtung kann abweichen.

Die [Rechentests](../tests/observation.cjs) prüfen unter anderem das Jupiter-Beispiel, Sichtpausen im ISS-Export, nahe und ferne Hindernisse, fehlende Rasterzellen, lokale Sonnenfinsternisse, beide Zeitumstellungen und Apophis. Die [Browsertests](../tests/observation-browser.cjs) decken Profil, Filter, Vorschau, Ortswechsel, Dateibetrieb und Breiten von 320 bis 1.440 px ab. In einer Chrome-Stichprobe mit geladenen Karten für Berlin und drei Alternativen benötigten 30 Zeitzeigeränderungen im Median 2,5 ms und maximal 3,9 ms für JavaScript und Layout. Das ist keine Messung der gesamten Bildausgabe auf einem Telefon. Ein physisches iPhone mit Safari und reale Horizonte bleiben für die Feldprüfung offen.

---

## Ursprünglicher Umsetzungsplan

**Ziel der ersten Freigabe**<br>
Vom Kalendereintrag und aus der Nachtübersicht lässt sich ein Ziel mit Ort und Zeitpunkt öffnen. Ein Nutzer kann seine Horizontkante und Bortle-Klasse eintragen, eine bessere Zeit finden, einen zweiten Ort vergleichen und die passenden Termine filtern. Das funktioniert in einer statischen Kopie ohne Zugriffsschlüssel. Die automatische Suche auf Basis von Licht- und Höhenrastern ist die zweite Freigabe.

## 1. Arbeitspakete und Reihenfolge

Schätzung für eine Person mit Projektkenntnis in Personentagen, einschließlich Tests und Dokumentation. Wartezeit auf Datenzugang, Freigaben zur Weitergabe und Beobachtungsnächte kommt hinzu. Nach Paket 1 die Schätzung anhand der gemessenen Datenmengen überprüfen.

| Paket | Ergebnis | Voraussetzung | Aufwand |
| --- | --- | --- | ---: |
| 1 · Referenzfälle und Datenprobe | Reproduzierbare Zeiten und zwei kleine Testregionen, Messprotokoll für Datenqualität und Größe | Bestand | 2–3 |
| 2 · Gemeinsame Berechnung | Pro Zeitpunkt ein Befund zu Ziel, Horizont, Licht und Wetter. Zusammenhängende Abschnitte und Gründe für Lücken | Referenzfälle aus 1 | 3–5 |
| 3 · Karte und manuelles Profil | Karte für Planeten und feste Sterne, Verlauf, Richtung, Zeitauswahl, lokale Hindernisse und Lichtangabe | 2 | 3–5 |
| 4 · Kalender und Spezialfälle | Facetten, Ereignisarten, Zählung und Export nutzen dieselben Abschnitte | 2, 3 | 4–6 |
| 5 · Ortsvergleich und erste Freigabe | Zwei manuell gewählte Orte, Übernahme und Rückkehr. Browser- und Mobiltests | 3, 4 | 2–4 |
| 6 · Automatische Kartenebenen | Regionale Kacheln, Herkunft und Unsicherheit, Horizont aus Oberflächenmodell | Datenprobe aus 1, 2, 3 | 4–7 |
| 7 · Umkreissuche und zweite Freigabe | Bis zu drei begründete Alternativen mit örtlichen Zeiten und Wetter | 5, 6 | 3–5 |

**Erste Freigabe ca. 14–23 Personentage. Zweite Freigabe zusätzlich ca. 7–12 Personentage.** Eine erste durchgängige Demonstration mit Jupiter ist nach Paket 3 möglich. Die Beschaffung der echten Lichtdaten kann parallel zur Arbeit mit definierten Testdaten erfolgen. Bei fehlender Freigabe bleibt ausschließlich die betreffende Kartenebene deaktiviert.

## 2. Konkrete Umsetzung

### Paket 1 · Erst die schwierigen Fälle prüfen

- Für den 6. Januar 2027, 52,52° N, 13,42° O und 40 m Höhe Jupiter mit einer simulierten 16°-Kante von 74° bis 108° fixieren. Die [bestehende Ephemeride](../docs/js/ephemeris.js) liefert um 21:00 MEZ etwa 11,5°. Bei 15-Minuten-Schritten und 2° Reserve ist 21:45 der erste freie Prüfpunkt. Die Grenze später feiner bestimmen.
- In einem Test um 22 Uhr Regen einsetzen lassen. Jupiter ist dann über der Kante. Wer nur Zeiten ab 22 Uhr auswählt, erhält kein Wetterfenster. Im gesonderten Negativtest endet das klare Wetter genau dann, wenn die Sicht frei wird. Erwartet werden null gemeinsame Treffer.
- Weitere feste Fälle aus [den Ereignistests](../tests/events.cjs) und [dem ISS-Beispiel](../tests/iss.json) auswählen. Alte Ergebnisse bei unbekanntem Horizont sichern.
- Je einen städtischen und bergigen Kartenausschnitt untersuchen. Download, Einheit, Projektion, Rasterkanten, Fehlwerte, Bezugsfläche, Aktualität und Nutzungsbedingungen dokumentieren. Daten ohne bestätigte Weitergabe verbleiben außerhalb von `docs/`. Für die Lichtquelle ist die erfolgreiche Schlüsselabfrage noch offen.

### Paket 2 · Einen Befund je Zeitpunkt erzeugen

Die neuen Module sind unter `docs/js/` vorgesehen. Die ersten beiden arbeiten ohne DOM und Netzwerk. So lässt sich die eigentliche Berechnung mit `node --test` unabhängig von der Oberfläche prüfen.

| Baustein | Verantwortung |
| --- | --- |
| `site-profile.js` | Standort mit Koordinaten, Höhe und Bezug, Augenhöhe, Horizontsegmenten und Lichtwert einschließlich Herkunft, Jahr, Gültigkeit und Unsicherheit |
| `observation.js` | Ein Ziel und seine notwendigen Komponenten je Zeitpunkt prüfen. Vorhandene Kandidaten ergänzen, Sichtpausen trennen, Ergebnisse begründen. |
| `observation-map.js` | Auswahl und Vergleich darstellen, Zeitzeiger und Kartenpfeil synchronisieren. Keine eigene Bewertungsformel. |
| `site-tiles.js` in Paket 6 | Statische Raster bei Bedarf laden, Versionen und Randzellen prüfen, begrenzten Zwischenspeicher verwalten |

**Datenfluss pro Ort**

```text
Ziel + Ereignis oder Nacht + Ort + UTC-Zeitbereich
  → astronomische Kandidaten mit Höhe und Azimut aller Komponenten
  → Zeit-, Höhen- und Richtungsgrenzen am jeweiligen Zeitpunkt
  → lokal ergänzter Horizontabstand und Wirkung des Kunstlichts
  → zusammenhängende Abschnitte ohne gesicherte Sichtblockade
  → Wetter je Abschnitt, beste Zeit, Planungsstatus und Ausschlussgründe
  → dieselben Ergebnisse für Karte, Facetten, Liste und Export
```

Der vollständige Verlauf behält ausgeschlossene Punkte mit Grund zum Zeichnen. Daneben steht die erlaubte Auswahl für Empfehlungen. Jeder Zeitschritt trägt UTC-Zeit, Zielwinkel, lokalen Horizontwinkel, Abstand, Sichtstatus, Lichtwirkung, Wetterstatus und Herkunft. Fehlende Werte sind ausdrücklich unbekannt. Das Profil verwendet zirkuläre Azimute einschließlich eines Sektors über 0°. Zwischen ungemessenen Sektoren keine freie Sicht interpolieren.

[SkyEvents.local](../docs/js/sky-events.js) verwirft heute bereits zu tiefe oder zu helle Zeitpunkte und hält bei Paaren teils nur den Abstand fest. Für die Karte zusätzlich einen Abruf der ungefilterten Positionen im sichtbaren Zeitbereich anbieten. Dieselben Koordinatenroutinen verwenden und alle notwendigen Zielpositionen mitgeben. Ein fehlender Bahnpunkt erzeugt eine Lücke. Die allgemeine Kategorie „Sterne“ erhält eine Himmelsübersicht, da ihr aktueller Platzhalter von 90° keiner einzelnen Position entspricht.

### Paket 3 · Karte direkt an die Auswahl anbinden

- [Seitenschablone](../tools/template.html), [Modulliste](../tools/build.cjs) und [Stile](../docs/style.css) ergänzen. Ein Kartenbereich pro Seite genügt. Die Liste zeichnet nur die Aktion und einen kompakten Grund. Die Karte wird auf Anforderung erzeugt.
- [Nachtansicht](../docs/js/app.js) und [Sternenkarte](../docs/js/sky-chart.js) mit derselben Auswahl verbinden. Die Nachtansicht verwendet zurzeit Stundenmitten. Für die Karte den gewählten Zeitpunkt in UTC getrennt vom Beginn der Wetterstunde führen. Die zugehörige Wetterstunde bleibt unverändert.
- Pro Beobachtungsplatz eine kleine Liste „von Azimut / bis Azimut / Höhe / ergänzen oder gemessen“ und eine optionale Bortle-Klasse anbieten. Eingaben gelten zunächst im Tab. Dauerhaftes Speichern privater Plätze erfolgt ausdrücklich und mit Löschfunktion. Keine privaten Koordinaten in teilbaren URLs.
- Karte mit Nordpfeil, Zielrichtung, Markierung, Legende und skalierter Entfernung, darunter bedienbare Ortsliste. Rechts Zeitprofil mit beschrifteter Zielkurve, schattiertem Horizont und synchroner Wetterzeile. Auf kleinen Bildschirmen untereinander und bei Bedarf aufklappbar.

### Paket 4 · Filter vor die Auswahl der besten Zeit setzen

Die bestehende Reihenfolge in [EventCalendar.derive](../docs/js/event-calendar.js) ist entscheidend. Nach [ObservationFilters.matches](../docs/js/observation-filters.js) den Horizont **für jeden Kandidaten vor** [Ranking.event](../docs/js/ranking.js) prüfen. So kann bei verdeckter bisheriger Bestzeit ein anderer gültiger Zeitpunkt gewinnen. Für einen Überflug die Originalmesspunkte vor der Verdichtung in einen Bogen prüfen. Weder der Beginn noch das Ende dürfen eine verdeckte Lücke überspannen.

- Bei „Freie Sicht“ nur ausreichend freie Abschnitte zulassen. Ohne diesen Filter bestätigte Blockaden zwar erklären, aber nicht empfehlen. Knappe oder unbekannte Abschnitte klar ausweisen. Bei nicht anwendbaren Zielen den Grund nennen.
- Die Zielabhängigkeit des Lichts als eigene Auswahl führen. Die vorhandene Mondgewichtung und Wetterschwellen beibehalten. In [EventWeather.select](../docs/js/event-weather.js) die bereits eingegrenzten Termine verwenden. Die Vergleichszahlen je Facette werden ohne deren eigene Auswahl berechnet, bei gleichbleibendem Wettermodus. Ferntermine bleiben als eigene Gruppe erkennbar.
- Ereignisidentität und Überflugbeginn beibehalten. Getrennte exportierte Abschnitte erhalten eindeutige Kennungen. Das bisherige 30-Minuten-Ersatzende am nächsten gesicherten Hindernis, an Filtergrenzen und Wetterlücken abschneiden. Zeitlich feststehende Kontakte nur innerhalb ihrer echten Dauer ausgeben.
- Für ISS und Starlink die vorhandenen Sekundenraster respektieren. Bei schnell bewegten Objekten, engen Profilkanten und Kontakten nur mit entsprechend genauen Eingangsdaten verfeinern. Für Meteore den Radianten und den offenen Himmelsanteil unterscheiden. Für rein digitale Termine bleibt die Ansicht [Raumfahrt](../docs/js/spaceflight.js) unverändert.

### Paket 5 · Vergleich ohne Veränderung des Ausgangsorts

Für eine zweite Position eine eigene Beobachterinstanz, lokale Zeitzone, [Stationszuordnung](../docs/js/places.js) und [Wetterabfrage](../docs/js/laufwetter.js) verwenden. Die bestehende 50-km-Grenze zwischen Ort und Station ist unabhängig vom Suchradius. Abrufe derselben Station zusammenfassen. Die Höhenangabe einer Wetterstation darf die gewählte Platzhöhe nicht überschreiben.

Den Vergleich zunächst am selben UTC-Zeitpunkt durchführen, anschließend auf Wunsch den besten Abschnitt je Ort suchen. Bei einem Ereigniswechsel offene Abrufe abbrechen oder per Versionsprüfung verwerfen. Vor „Ort übernehmen“ weder Hauptansicht noch gespeicherten Ort verändern. „Hier bleiben“ stellt Zeit, Ziel, Filter und Listenposition wieder her.

### Paket 6 · Lichtkarte und Geländehorizont automatisieren

- Ein lokales Werkzeug erzeugt aus geprüften Ausschnitten statische Daten mit Manifest. Licht- und Höhenwerte haben getrennte Raster, Datenstände und Quellen. Es werden keine ortsgebundenen Ereignisse vorberechnet. Keine Schlüssel oder unbearbeiteten Großdateien ausliefern.
- Für jeden Azimut Höhen entlang des Strahls mit geodätischen Entfernungen abtasten. Den größten Höhenwinkel relativ zur Augenposition übernehmen. Für größere Distanzen die Erdkrümmung berücksichtigen, Höhenbezüge vereinheitlichen und die verwendete Refraktionsannahme dokumentieren. Eine perspektivische Prüfung in lokalen Ost-Nord-Oben-Koordinaten vermeidet die Annahme einer flachen Erde. Eine unbekannte Nahzone oder ein Datenloch wird als Unsicherheit mitgeführt.
- Startwerte für den Versuch sind 1° Richtungsabstand, 20 km Profiltiefe und dichtere Abtastung nahe dem Platz. Zwischen schmalen Graten, an Kachelgrenzen und bei steilen Profiländerungen gegen ein feineres Referenzprofil prüfen. Ein höher liegendes fernes Hindernis darf nicht stillschweigend ausgeschlossen werden. Reichweite und empirische Fehler bestimmen die sichtbare Kennzeichnung.
- Pro Ort nur ein Profil je Modellversion, Höhenangabe und manueller Änderung erstellen. Alle Ziele teilen dieses Profil. Aufwendige Berechnungen in einem Worker oder in kleinen unterbrechbaren Schritten durchführen. Für lokale Dateinutzung eine Variante ohne Worker und ohne `fetch(file:)` vorsehen.
- Bis zur bestätigten Nutzbarkeit der Raster die Rechtehinweise der Anbieter prüfen und anzeigen. Große Rohdateien und Zugriffsparameter bleiben außerhalb des veröffentlichten Verzeichnisses.

### Paket 7 · Die Umgebung gezielt durchsuchen

Zunächst über das grobe Licht- und Höhenraster zusammenhängende Gebiete ermitteln. Für helle Objekte auch Orte mit freierem Horizont bei gleicher Aufhellung berücksichtigen. Erst für eine begrenzte Vorauswahl Profile, Bahnen und Wetter berechnen. Höchstens drei tatsächlich unterschiedliche Alternativen anzeigen. Bevorzugt werden nachweisbar nutzbare Abschnitte, dann ein für dieses Ziel relevanter Licht- oder Sichtgewinn, dann kürzere Entfernung. Ohne verlässlichen Vorteil keine Fahrt empfehlen.

**Option nach der zweiten Freigabe**<br>
Die bestehende Druckansicht um eine einzelne Beobachtungskarte mit Datenstand erweitern. Diese nutzt die bereits berechnete Auswahl. Dafür ist kein PDF-Dienst notwendig. Die Option ist in der Aufwandsschätzung nicht enthalten.

## 3. Abnahme und Veröffentlichung

| Prüfung | Erwartung |
| --- | --- |
| Gleichzeitigkeit | Wetter vor der Sichtöffnung ergibt null gemeinsame Treffer. Der erste gemeinsame Abschnitt ist in Karte, Trefferliste und Export identisch. |
| Teilweise bekannte Kante | 350° bis 10° schließt Norden ein. Fehlende Sektoren bleiben unbekannt. Am Rand eines Gebäudes wird keine Genauigkeit vorgetäuscht. |
| Ziele und Bahnen | Jupiter und M44 reagieren unterschiedlich auf Licht. Bei zwei benötigten Objekten reicht eine freie Komponente nicht. Eine unterbrochene ISS-Passage bleibt ein Treffer mit getrennten Abschnitten. |
| Ort und Zeit | Zwei Plätze mit derselben Wetterstation behalten eigene Höhen und Hindernisse. Tests decken Mitternacht, beide Zeitumstellungen, Wetterwechsel und verspätete Antworten ab. |
| Fehlende Daten | Ohne Raster, Netz oder Wetterdaten bleiben Grundfunktionen erhalten. Apophis 2029 erhält keinen heutigen Wetterwert. Ein fehlender Wert entspricht weder 0° noch Bortle 1. |
| Rasterprüfung | Mindestens 20 Lichtkontrollpunkte und mehrere gemessene Horizonte in Stadt und Gebirge. Fehler nach Richtung und Abstand dokumentieren. Wo der Fehler die gewählte Reserve erreicht, lautet das Ergebnis „unsicher“. |
| Bedienung und Leistung | Chrome, Firefox und mobiles Safari ab 320 px prüfen. Tastatur, Nachtmodus, Zoom und Dateibetrieb einbeziehen. Ohne Kartenaufruf keine Umgebungssuche. Angestrebte Werte für den Pilotbetrieb sind weniger als 100 ms beim Bewegen des Zeitzeigers mit geladenem Profil und unter 2 MiB zusätzlicher Erstabruf je Kartenausschnitt. |

Für die Freigabe die vorhandenen [Ereignistests](../tests/events.cjs), [Wettertests](../tests/calendar-weather.cjs) und [Mobiltests](../tests/mobile.cjs) um feste Profil-, Filter-, Karten- und Exportfälle ergänzen. Nach dem statischen Build alle Einstiegspfade aus Unterordnern und direkt von der Festplatte testen. Bei einer fehlerhaften Datenausgabe das vorherige Manifest wiederherstellen oder nur die betroffene Ebene abschalten. Die manuelle Beobachtungskarte bleibt funktionsfähig.
