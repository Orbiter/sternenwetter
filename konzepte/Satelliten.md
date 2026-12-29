# Sternenwetter · Satelliten im Beobachtungskalender

**Konzept und technische Erprobung · 27. Dezember 2026**

Die Funktion ist im [statischen Kalender](../docs/index.html#targetPicker) unter **Satelliten** verfügbar. Der separate Entwurf verwendet weiterhin Beispieldaten. [Prüfprotokoll der Umsetzung](#8-prüfprotokoll-der-umsetzung)

[Interaktiven Entwurf öffnen](Satelliten-Beispiel.html) · [Bestehende Beobachtungskarte](Beobachtungskarte.md) · [Messung und Abnahme](#6-was-der-browser-schafft)

## 1. Produktentscheidung

**Alle katalogisierten Objekte sollen auffindbar sein. Im Kalender beginnt die Suche mit den aussichtsreichen Überflügen für den gewählten Platz.** Wer einen ganz bestimmten Satelliten beobachten möchte, kann direkt nach Namen, Rufnamen oder Katalognummer suchen. Die Auswahl „Alle“ erweitert die Berechnung ausdrücklich auf den verfügbaren Bahnbestand.

Die Trennung hat praktische Gründe. Im Test über Berlin erfüllten in 90 Minuten 4.705 verschiedene Objekte aus der Aktivliste mindestens einmal die geometrischen Kriterien. Darunter waren 3.069 Starlinks. Für die meisten dieser Lichtpunkte wissen wir aus den Bahndaten allein zu wenig über ihre Helligkeit. Ein Kalender mit Tausenden scheinbar sicheren Empfehlungen wäre irreführend.

| Frage | Einstieg | Ergebnis |
| --- | --- | --- |
| Was kann ich heute Abend gut sehen? | **Satelliten → Helle Ziele** | Kurze Liste mit Wetter, Uhrzeit, Einstiegsrichtung, höchstem Punkt und Ende der sichtbaren Strecke |
| Wann kommt mein Satellit? | **Katalog** oder Suche nach „AO-7“, „OSCAR 7“ oder „7530“ | Ein Objekt mit allen Namen, Bahnstand, nächsten lokalen Überflügen und Merkstern |
| Was fliegt in der nächsten Stunde durch meinen freien Himmelsausschnitt? | **Alle** mit Zeit, Höhe, Azimut und „Freie Sicht“ | Vollständige Berechnung für den gewählten Zeitraum und den geladenen Bestand, mit Fortschrittsanzeige |
| Lohnt sich ein anderer Platz? | **Beobachtungskarte** am Überflug | Derselbe Umlauf an mehreren Orten, örtliche Richtung, Beleuchtung, Horizont und Laufwetter-Prognose |
| Warum finde ich einen Satelliten ohne Termin? | **Katalog → Bahnstatus** | Konkreter Grund wie „Bahndaten fehlen“, „Bahn zu alt“, „nur bei Tag“, „im Erdschatten“ oder „bereits verglüht“ |

Der [Bedienentwurf](Satelliten-Beispiel.html) demonstriert diese Aufteilung mit fiktiven Überflugzeiten und Wetterangaben. **Ausprobieren** lässt sich etwa die Suche nach „101101“, das Merken der ISS oder „Alle → Starlink“. Die Beispieldatei erzeugt keine Vorhersagen und lädt keine Kataloge. Die folgenden Messungen stammen aus separaten Versuchen mit echten Daten.

## 2. Welche Daten liegen wirklich vor?

### Abrufprobe

Einmalige GET-Abfragen am 27.12.2026 gegen 22:11 UTC mit `Origin: https://sternenwetter.de`. Die Tabelle nennt die Größe des übertragenen Antwortkörpers, bei den beiden AMSAT-Dateien komprimiert. Die Angaben sind Momentaufnahmen. Die Messung prüft die HTTP-Antwort und den CORS-Header, keine veröffentlichte Installation.

| Quelle und direkter Abruf | Ergebnis | Übertragen | CORS | Aufgabe |
| --- | ---: | ---: | --- | --- |
| [CelesTrak VISUAL](https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=csv) | 155 Bahnen | 23.160 Byte | `*` | Kleine Startauswahl heller Kandidaten |
| [CelesTrak ACTIVE](https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=csv) | 17.001 Bahnen | 2.570.761 Byte | `*` | Breite Suche nach aktiven Satelliten |
| [CelesTrak SATCAT](https://celestrak.org/pub/satcat.csv) | 71.780 Katalogzeilen | 6.840.081 Byte | `*` | Identität, Objektart, Status und Historie, keine vollständigen Bahnelemente |
| [AMSAT nasabare.txt](https://www.amsat.org/amsat/ftp/keps/current/nasabare.txt) | 95 benannte TLE-Sätze | 6.209 Byte | fehlt | Gewünschter Altbestand, lokaler Dateiimport |
| [AMSAT GP-JSON](https://orbdata.amsat.org/gpdata/AMSAT-GeneralPerturbations.json) | 91 Einträge, 89 mit Nummer und Epoche | 9.168 Byte | fehlt | Aktuelle Amateurfunknamen und sechsstellige Nummern, lokaler Dateiimport |

**Die Zahl der Satelliten hängt von der Frage ab.** Im SATCAT blieben nach Auswahl von Erdzentrum `EA`, Umlaufbahn `ORB` und leerem Wiedereintrittsdatum 35.480 Objekte. Davon waren 20.636 Nutzlasten, 2.314 Raketenstufen, 12.522 Trümmer und 8 unbekannt. Die [CelesTrak-Übersicht](https://celestrak.org/satcat/) zählt auch angedockte Objekte. Die 16 angedockten Einträge der Aktivliste erklären hier die Differenz. Sie bleiben im Katalog auffindbar und werden im Kalender, soweit sicher zuordenbar, mit ihrer Trägerstation zusammengefasst.

**„Alle“ braucht eine sichtbare Angabe zur Abdeckung.** SATCAT liefert auch historische Objekte und Einträge ohne öffentlich verfügbare Bahn. Die [dokumentierte GP-Abfrage](https://celestrak.org/NORAD/documentation/gp-data-formats.php) bietet Gruppen und gezielte Suchen. Es gibt dort keinen zugesicherten einzelnen Komplettabruf aller aktuellen Bahnen. Die App sollte weder alle Gruppen parallel herunterladen noch den SATCAT nummernweise durchlaufen. „Alle“ heißt deshalb in der Oberfläche beispielsweise „Alle geladenen Bahnen · 17.001 Datensätze“. Daneben stehen „Katalog durchsuchen“, „Weitere Gruppe laden“ und „Bahndaten importieren“. Für einen einzelnen fehlenden Satelliten gibt es einen gezielten Abruf. Auch ein großer, rechtmäßig bezogener lokaler GP-Bestand lässt sich ergänzen.

**Die Startauswahl verdient eine eigene Behandlung.** Nur 29 der 155 VISUAL-Objekte standen auch in ACTIVE. Nach SATCAT waren 67 Nutzlasten und 88 Raketenstufen. Ein Download der Aktivliste allein verlöre viele helle Ziele. Die Auswahl „Helle Ziele“ beginnt mit Satelliten. Ein eigener Schalter „Auch helle Raketenstufen“ erweitert sie. Trümmer und unbekannte Objekte sind separat zuschaltbar. Bis zur sicheren Klassifizierung zählt ein Objekt als „Art ungeklärt“. Die VISUAL-Liste ist eine Vorauswahl, keine Helligkeitsprognose.

### AMSAT und der Wechsel zu sechsstelligen Nummern

[AMSAT dokumentiert den neuen Bezugsweg](https://orbdata.amsat.org/) und veröffentlicht die Amateurfunk-Auswahl zweimal täglich. Die beiden gemessenen Bestände unterscheiden sich tatsächlich. Sie teilen 84 Nummern. Fünf sechsstellige Nummern stehen nur im JSON. Zwei weitere JSON-Zeilen enthalten weder Nummer noch Bahnzeitpunkt. Bei IO-86 war der Bahnzeitpunkt im JSON trotz frischem Dateidatum aus 2025. Deshalb prüft die App jeden Datensatz einzeln.

In ACTIVE gab es **1.272 Nummern ab 100.000**. Primäres Austauschformat wird daher GP-CSV mit den Feldnamen von OMM, ergänzt durch GP-JSON. Die gewünschte Textdatei bleibt über TLE-Import nutzbar. Die [CelesTrak-Dokumentation](https://celestrak.org/NORAD/documentation/gp-data-formats.php) und das [SATCAT-Format](https://celestrak.org/satcat/satcat-format.php) unterstützen längere IDs. Keine Kürzung auf fünf Stellen.

**Browserlösung für AMSAT.** Im Bereich „Amateurfunk“ ist [CelesTrak AMATEUR](https://celestrak.org/NORAD/elements/gp.php?GROUP=amateur&FORMAT=csv) als eigenständige Live-Quelle vorgesehen. Diese Gruppe ist in der [Gruppenübersicht](https://celestrak.org/NORAD/elements/index.php) dokumentiert. Um 22:16 UTC konnte Chrome sie aus einer lokalen HTML-Datei direkt per Fetch lesen. Von 97 Nummern teilte sie 47 mit dem AMSAT-JSON und 49 mit nasabare.txt. Der AMSAT-Import erschließt also zusätzliche Zuordnungen. Für AMSAT stehen die beiden Originaldateien als Downloadlinks und die Aktion „Datei auswählen“ bereit. Der Browser wertet die ausgewählte Datei lokal aus. Wenn AMSAT den direkten Zugriff künftig erlaubt, lässt sich derselbe Importer an den Abruf anschließen. Ein unlesbarer HTTP-200-Abruf ist kein erfolgreicher Import. Keine fremden Proxys oder Zugangsschlüssel.

## 3. Bedienung im bestehenden Kalender

### Einstieg und Ergebnisliste

- Unter **Was möchtest du beobachten?** bleibt die ISS als direkter Einstieg erhalten. „Satelliten“ öffnet die gemeinsame Facette. Sky Trains bleiben als eigene Ereignisart zugänglich. Im gemischten Kalender erscheinen standardmäßig nur ausdrücklich gewählte Satelliten und bestehende besondere Ereignisse. Eine große Suche verändert diese Auswahl nicht ungefragt.
- Links stehen **Überflüge / Katalog**, Suchfeld, **Helle Ziele / Alle / Gemerkt**, Gruppe und die bestehenden Wetter-, Zeit-, Höhen-, Richtungs- und Standortfilter. Auf Mobilgeräten folgen kompakte Zeilen und ein Sprung zur Liste. Keine Dialogfenster. Rechts erscheinen zunächst bis zu 20 Treffer mit „Weitere anzeigen“.
- **Suche** arbeitet lokal über alle geladenen Namen, Aliasnamen, internationale Bezeichnungen und NORAD-Nummern. Die gezielte Suche öffnet auch Treffer außerhalb der hellen Vorauswahl. Fehlende Nummern lassen sich nach ausdrücklichem Klick über [CATNR](https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=csv) nachladen. Eine Netzabfrage pro Tastendruck entfällt.
- **Katalog** zählt eindeutige Objekte. **Überflüge** zählt physische Passagen und nennt zusätzlich die Zahl unterschiedlicher Objekte. Zwei Passagen der ISS sind zwei Überflüge eines Objekts. Eine Dachkante mitten im Überflug erzeugt zwei freie Abschnitte einer Passage. Die Zähler berücksichtigen alle übrigen aktiven Filter und kennzeichnen Teilergebnisse.
- **Gruppen** wie Raumstationen, Amateurfunk, Erdbeobachtung, Wissenschaft, Navigation, Starlink und OneWeb sind Mehrfachzuordnungen. SATCAT allein liefert diese Zuordnungen nur teilweise. Eine Gruppenauswahl lädt die passende CelesTrak-Gruppe bei Bedarf. Der Ursprung der Zuordnung bleibt erkennbar. Jedes Objekt wird pro Passage einmal gezählt.
- **Viele ähnliche Überflüge** werden je Konstellation in kurzen Zeitblöcken zusammengefasst, beispielsweise „Starlink · 24 Einzelüberflüge zwischen 20:10 und 20:20“. Aufklappen zeigt Einzelobjekte und deren Uhrzeiten. Die Gruppierung ist rein visuell. Ein **Sky Train** setzt zusätzlich die bestehende Prüfung des gemeinsamen Starts und der tatsächlich eng zusammenstehenden, beleuchteten Satelliten voraus.

### Was eine Karte beantwortet

Die erste Zeile nennt die konkrete Handlung, beispielsweise „Ab 19:13:20 im Westen suchen, höchster Punkt um 19:15:40 bei 64°, verschwindet im Nordosten“. Die zweite zeigt das Wettersymbol zum passenden Zeitpunkt, den Abstand zur lokalen Horizontkante und eine getrennte Helligkeitsaussage. Das Ende bekommt einen Grund wie „tritt in den Erdschatten ein“ oder „hinter dem Dach“.

„Flugbahn ansehen“ zeigt auf der bestehenden Sternenkarte einen Bogen mit Pfeil, Start, Maximum, Ende und Zeitmarken. Verdeckte oder bereits beschattete Stücke werden gestrichelt dargestellt. Der Zeitzeiger der [Beobachtungskarte](Beobachtungskarte.md) aktualisiert Azimut, Höhe, Entfernung, Gelände und Wetter gemeinsam. Positionen gelten jeweils für den gewählten Ort. Beim Ortsvergleich bleibt derselbe Umlauf ausgewählt. Die neue Bahn kann früher beginnen oder später enden. Eine fehlende lokale Passage bleibt als solche sichtbar.

### Verbindliche Bedeutungen der Filter

| Befund | Anzeige und Konsequenz |
| --- | --- |
| Bahn fehlt, ist widersprüchlich oder zu alt | Katalogeintrag mit Grund und Datenstand. Keine erfundene Passage, keine Exportfreigabe. |
| Satellit über dem Horizont, bei Tag oder im Erdschatten | In den Details erklärbar. Kein optisches Beobachtungsfenster. Die Amateurfunkgruppe ist eine Objektgruppe. Ein Funkvorhersagemodus wäre eine separate Funktion. |
| Beleuchtet und ausreichend dunkler Himmel | Geometrischer Kandidat. Bei unbekannter Helligkeit steht ausdrücklich „Helligkeit offen“. |
| Freie Sicht unbekannt | Wetter bleibt ablesbar. Der strenge Filter „Freie Sicht“ nimmt den Abschnitt erst mit bestätigtem Abstand auf. |
| Horizont blockiert oder Regen zur freien Zeit | Keine Empfehlung. Der Kalender kann den Grund unter „Alle“ zeigen. |
| Gültige Bahn reicht über die Prognose hinaus | „Planungszeit · Wetter noch offen“. Separate Gruppe und eigener Export für Planungszeiten. Kein grünes Wettersymbol. |
| Vorhersagedienst vorübergehend nicht erreichbar | „Wetterdaten fehlen“ einschließlich Stationsbezug. Die App unterscheidet Ausfall, Datenlücke und Prognoseende. |
| Objekt nahezu ortsfest, kein zeitlich begrenzter Bogen | Zeige ein örtliches Beobachtungsintervall mit nahezu konstanter Richtung. Keinen weiteren Überflug pro Zeitblock erzeugen. |

„Mit Wetterfenster“ verwendet die vorhandenen Laufwetter-Schwellen. Für eine optische Empfehlung muss **am selben Zeitpunkt** die Bahn gültig, der Satellit beleuchtet, der Himmel ausreichend dunkel, die Filter erfüllt, die Sicht unversperrt und das Wetter geeignet sein. Eine passende Wetterstunde allein liefert keine Aussage zur Helligkeit. Die [visuelle Satellitenbeobachtung](https://celestrak.org/columns/v03n01/) hängt unter anderem von Entfernung, Oberfläche, Orientierung und Beleuchtung ab. Die Radar-Rückstrahlfläche aus SATCAT eignet sich nicht als Ersatz für eine optische Magnitude.

Für „Hier gut geeignet“ und „Dunklerer Ort hilft“ gelten die [Regeln zur Himmelshelligkeit](Bortle.md). Ohne belastbares visuelles Modell bleibt der Einfluss des Kunstlichts für Satelliten offen. Die Ortskarte kann trotzdem den freien Teil des Bogens verbessern. Als erste Rangfolge dienen brauchbare Wetterfenster, bekannte helle Kandidaten, sichere Horizontreserve, Länge des freien Abschnitts, maximale Höhe und Startzeit. Das sind nachvollziehbare Kriterien ohne erfundene Sichtwahrscheinlichkeit.

## 4. Datenhaltung und Aktualisierung

### Abruf nach Bedarf

1. **Startseite.** Keine zusätzlichen Satellitenabrufe. Die bisherige ISS-Abfrage bleibt als kleiner Direktweg erhalten. Liegt die ISS bereits in einem frischen Bestand vor, wird diese Bahn wiederverwendet.
2. **Helle Ziele.** VISUAL zuerst. Die Stationsgruppe kann bei Bedarf ergänzt werden. Die App kennzeichnet die Auswahl und zeigt die ISS nur einmal. Die Zuordnung von Raketenstufen erfolgt über vorhandene Katalogdaten oder eindeutige Kennzeichnung. Ungeklärte Fälle bleiben getrennt.
3. **Alle Bahnen.** Vor dem ersten größeren Abruf zeigt die App den Umfang und erklärt die Auswahl. ACTIVE ergänzt den bestehenden Bestand. Beim ersten Mal beginnt die Berechnung mit den nächsten 90 Minuten bei ausreichender Dunkelheit. „Ganze Nacht“ und weitere Nächte folgen auf Wunsch. Jeder Zwischenstand nennt den bereits geprüften Teil.
4. **Gesamtkatalog.** SATCAT wird erst bei einer umfassenden Katalogsuche oder zum gezielten Ergänzen von Metadaten geladen. Vorher bezieht sich die Suche sichtbar auf die vorhandenen Teilbestände. Die App unterstützt zusätzlich einzelne Nummern und den internationalen Startbezeichner über [die dokumentierten Suchparameter](https://celestrak.org/NORAD/documentation/gp-data-formats.php).
5. **Gemerkte Ziele.** Im Browser gespeicherte IDs werden beim nächsten Öffnen des Satellitenbereichs bevorzugt aufgelöst. Die App aktualisiert einen einmal gewählten Gruppenbestand gemeinsam. Große Merklisten erzeugen keine langen Serien von Einzelabfragen.

Nach der [CelesTrak-Nutzungsrichtlinie](https://celestrak.org/usage-policy.php) wird pro Datenstand höchstens einmal geladen. GP frühestens nach zwei Stunden neu prüfen, CSV bevorzugen. Das [GP-Verzeichnis](https://celestrak.org/NORAD/elements/jsonDir.php) kann den Datenstand anzeigen, höchstens einmal pro Stunde abfragen. Für SATCAT höchstens einmal täglich bei Bedarf prüfen. AMSAT-Bulletins erscheinen zweimal täglich, der Import behält ihren eigenen Stand.

Gleichzeitige Zugriffe derselben Website in mehreren Tabs möglichst zusammenfassen. Noch laufende Anfragen werden geteilt. Bei einer CelesTrak-Antwort ungleich HTTP 200 stoppt die Abrufreihe. Die Oberfläche nennt Anbieter und Fehler, behält die letzte brauchbare Version und startet keine automatische Wiederholungsschleife. Eine leere, beschädigte oder unerwartet kleine Lieferung wird geprüft, bevor sie einen bestehenden Bestand ersetzt.

### Objekt, Bahn und lokaler Überflug bleiben getrennt

| Datensatz | Schlüssel und wichtige Felder | Lebensdauer |
| --- | --- | --- |
| Objekt | Normalisierte NORAD-Nummer als Dezimalzeichenfolge, internationale Kennung, Namen je Quelle, Objektart, Status, angedockt an, Gruppenzugehörigkeiten | Ortsunabhängig in IndexedDB |
| Bahnsatz | NORAD-Nummer, UTC-Epoche, Quelle, Datensatzversion, GP-Felder oder Original-TLE, Prüfstatus, Abrufzeit, Gültigkeitsbereich | Ortsunabhängig, letzte geprüfte Version und eine Rückfallversion |
| Quellenstand | Anbieter, Abfrage, Datenstand, Abrufzeit, letzte erfolgreiche Prüfung, Zahl gültiger und verworfener Sätze, Fehler | IndexedDB, getrennt nach Gruppe |
| Merkliste | NORAD-Nummern, optionale eigene Bezeichnungen | Lokal nach Nutzeraktion, einzeln löschbar |
| Lokaler Bogen | Bahnsatzversion, Ort mit Höhe, UTC-Intervall, Umlaufkennung, Proben aus Zeit, Richtung, Höhe, Entfernung und Beleuchtung | Begrenzter Arbeitsspeicher der Seite |
| Bewertung | Bogen, Zeit-, Höhen- und Richtungsgrenzen, Profilversion, Wetterausgabe, freie Abschnitte und Gründe | Bei Änderungen neu ableiten |

Der globale [Ereigniskatalog](../events/catalog.json) bleibt unverändert. Bei gesperrtem Browserspeicher gilt der Arbeitsspeicher für die Sitzung. „Satellitendaten löschen“ entfernt die Bestände. Die Merkliste bekommt eine eigene Löschaktion. Es gibt keine Hintergrundaktualisierung bei geschlossener Seite. An CelesTrak gehen je nach Auswahl Gruppenschlüssel, Katalognummer oder Startkennung. Suchtexte, Horizont und genaue Beobachterposition bleiben lokal. Für Laufwetter bleibt es bei der Stationsabfrage.

### Regeln beim Zusammenführen

- Die Nummer ist der Schlüssel. `07530`, `7530`, AO-07 und OSCAR 7 ergeben nach geprüfter Zuordnung ein Objekt. Nur Ziffernfolgen mit einer bis neun Stellen als NORAD-Nummer übernehmen. Rohwerte für die Herkunft behalten. Namensähnlichkeit allein reicht für eine Zusammenführung nicht aus.
- GP-CSV mit richtigem CSV-Parser und Spaltennamen verarbeiten. GP-JSON wird auf dieselben Felder abgebildet. Leere numerische Felder bleiben fehlend. Bei TLE die optional vorangestellte Namenszeile, die beiden festen Zeilen, übereinstimmende Nummern, Prüfziffern und Epoche validieren. Unbekannte Nummernkodierungen zurückstellen und auf GP-JSON verweisen.
- Datum, Bahnparameter, Bewegung, zulässige Exzentrizität und eine Testfortschreibung prüfen. Fehler beim Berechnen isolieren. Fehlende Identitäten wie im AMSAT-JSON bleiben als nachvollziehbare Importhinweise erhalten. Sie erzeugen weder die fiktive NORAD-Nummer 0 noch ein zusammengefasstes „unbekanntes“ Objekt.
- Die jüngste **für den Zielzeitpunkt geeignete** Bahn gewinnt. Die Epoche bezeichnet den Bezugszeitpunkt der Bahnelemente, der Downloadzeitpunkt nur deren Abruf. Bei nahezu gleichem Stand hat die direkte CelesTrak-GP-Bahn Vorrang. AMSAT-Namen und Gruppenzugehörigkeiten bleiben erhalten. Bei widersprüchlicher Identität oder stark abweichender Bahn keine automatische Empfehlung. Bahnelemente verschiedener Sätze niemals mitteln.
- **Startregel für die Erprobung.** Die ISS behält zunächst ihre bestehende Alters- und Planungsschranke. Andere gewöhnliche niedrige Bahnen höchstens 72 Stunden nach Epoche für Empfehlungen nutzen, frische Starts und stark veränderliche Bahnen höchstens 24 Stunden. Bis zur Prüfung weiterer Bahnklassen auch dort zunächst konservativ auf 72 Stunden begrenzen. Diese Produktgrenzen sind zu kalibrieren. Für weit vorausliegende Epochen keine ungeprüfte Rückrechnung. Die Messprobe enthielt tatsächlich zwei Bahnen mit Epochen mehr als eine Stunde in der Zukunft. Kein langfristiger Satellitentermin aus dem heutigen Bahnsatz.

## 5. Von Bahndaten zu lokalen Überflügen

### Rechenweg

1. Das lokale Datum einschließlich der Nacht über Mitternacht wird mit [NightTime](../docs/js/time.js) in UTC-Intervalle übersetzt. Gemeinsame Sonnenstände, Sonnenvektoren, Erdrotation und Beobachterkoordinaten pro Zeitschritt einmal vorberechnen. Die Zeitumstellung kann eine Stunde hinzufügen oder entfernen.
2. Kandidaten nach gewählter Quelle, ID, Status und Bahnzeitraum eingrenzen. Bei optischer Suche zusammenhängende Tagesabschnitte überspringen, die Grenzzeiten der Dämmerung auflösen. Wetter darf keine teure Neuberechnung der Umlaufbahn auslösen.
3. Ein **Web Worker** berechnet die Bahnen mit der vorhandenen [satellite.js](../docs/vendor/satellite.js). GP über `json2satrec`, TLE über `twoline2satrec`. Die einfachen ISS-spezifischen Plausibilitätsgrenzen für Umlaufzahl und Neigung gelten ausschließlich für die ISS. Auch langsame und stark elliptische Bahnen prüfen.
4. Den Abstand zur gewählten Höhenuntergrenze zunächst grob testen. Nur nachweislich zu tiefe Zeitblöcke auslassen. Mögliche Abschnitte im Zehn-Sekunden-Raster auswerten. Steile Bögen, sehr kurze Grenzfälle, Schattenwechsel und örtliche Sichtkanten enger abtasten. Bei unklarer Sicherheit auf das feinere Verfahren zurückfallen. Genauigkeit und Ausgabezeit der Bahn getrennt kennzeichnen.
5. Zusammenhängende Passagen anhand der ungefilterten lokalen Bahn bilden. Für den optischen Einstieg die vorhandenen Annahmen der ISS nutzen, zunächst mindestens 10° Höhe und Sonne höchstens −6°. [SkyEvents.sunlit](../docs/js/sky-events.js) prüft die Sonnenbeleuchtung. Erdschatten, Teilabschattung, fehlende Bahnpunkte und Wetterlücken dürfen kein scheinbar durchgehendes Sichtfenster erzeugen.
6. Innerhalb des Bogens pro Zeitpunkt [Zeit, Höhe und Azimut](../docs/js/observation-filters.js), [Sicht über dem örtlichen Horizont](../docs/js/observation.js) und [Wetterbewertung](../docs/js/ranking.js) anwenden. Ein Wetterwechsel kann den nutzbaren Teil eines Bogens verschieben. Ein anderer Umlauf bleibt ein eigener Treffer.
7. Nur kleine Zusammenfassungen an die Oberfläche senden. Detaillierte Stützpunkte einer Bahn für Karte, Vergleich und Export gezielt übertragen. Die [bestehende Kalenderlogik](../docs/js/event-calendar.js) behält die Verantwortung für Filter, Trefferzahlen und ICS. Bevor Ergebnisse als vollständig zählen oder exportierbar sind, müssen alle Kandidaten der Auswahl geprüft sein.

### Bedienbarkeit bei großen Beständen

- Die Oberfläche zeigt zunächst „Prüfe 90 Minuten ab 19:30 · 4.000 von 17.001 Bahnen“ und eine Abbruchmöglichkeit. Ein Auftrag bekommt eine Versionsnummer für Ort, Bestandsversion und Zeitraum. Ein Wechsel verwirft veraltete Antworten. Bei Änderungen der Anzeige bleiben bereits geprüfte Bögen verwendbar.
- Ein Worker genügt für den Einstieg. Zwischen Paketen von höchstens 25–50 ms Rechenzeit auf Abbruch reagieren. Bei fehlender Worker-Unterstützung aus `file://` in kleinen Abschnitten auf dem Hauptthread rechnen. Große Suchen bleiben explizit und unterbrechbar.
- Bahnen in kompakten numerischen Feldern verarbeiten. Je Objekt nur einmal den SGP4-Zustand für das aktuelle Paket erzeugen. Das vollständige Zeitraster aller 17.001 Objekte wird nie als JavaScript-Objektbaum gehalten. Bei 9.180.540 Punkten würden bereits sechs 64-Bit-Werte pro Punkt rund 420 MiB benötigen. Nur potenziell relevante Bögen, Filterwerte und eine begrenzte Zahl geöffneter Details behalten.
- Für „Ganze Nacht“ zunächst in Zeitblöcken arbeiten. An den Rändern offene Bögen überlappend fortsetzen und anhand des gemeinsamen Umlaufs zusammenführen. Zusätzliche Tage sind durch die Bahnqualität begrenzt. Ein Tageswechsel um Mitternacht trennt eine Passage nicht.
- Eine eindeutige Exportkennung entsteht aus Satelliten-ID, lokalem Umlauf und Teilabschnitt. Die Kennung darf sich bei veränderter Wetterbestzeit nicht ändern. Bei neuer Bahnversion alte und neue Passagen desselben Objekts über den überlappenden ungefilterten Bogen abgleichen. Nur eindeutige Treffer fortschreiben. Die vorhandene [ICS-Ausgabe](../docs/js/event-calendar.js) erhält die tatsächlichen Zeitgrenzen, die Blickrichtungen, den Bahnstand und den Planungshinweis. Gruppierte Zeitblöcke werden nie als lange Sammeltermine exportiert.

## 6. Was der Browser schafft

**Gemessen am 27.12.2026 auf einem Apple M4 Max** mit Chrome 159 und Firefox 162, je ein Worker und die mitgelieferte satellite.js. Berlin, 52,52° N, 13,42° O, 40 m Höhe. Zeitfenster 28.12.2026 von 04:30 bis 06:00 UTC, entsprechend 05:30 bis 07:00 MEZ. Das Ende ist ausgeschlossen. Die Messung umfasst die Initialisierung der Bahnen und die geometrische Suche nach dem Vorbereiten der gemeinsamen Zeitdaten. Download, Parsing, Start des Workers, Wetter, Gelände und Bildausgabe sind ausgeklammert.

| Auswahl und Verfahren | Positionsberechnungen | Objekte mit mindestens einer passenden Stichprobe | Chrome | Firefox |
| --- | ---: | ---: | ---: | ---: |
| VISUAL, 10 s | 83.700 | 47 | 35 ms | 41 ms |
| ACTIVE, 60 s ohne Verfeinerung | 1.530.090 | 4.603 | 739 ms | 891 ms |
| ACTIVE, 10 s | 9.180.540 | 4.705 | 3.955 ms | 4.596 ms |
| ACTIVE, 10 s, Vergleichslauf mit direktem Höhenwinkeltest | 9.180.540 | 4.705 | 3.398 ms | 3.812 ms |
| ACTIVE, grobe Vorprüfung und 10 s im Kandidatenbereich | 1.798.462 | 4.705 | 864 ms | 949 ms |

**Ein Minutenraster allein übersah 102 Objekte.** Die beschleunigte Variante benötigte rund 80 % weniger Positionsberechnungen. Im direkten Vergleich stimmten für jede ID alle Trefferzeitpunkte des Zehn-Sekunden-Rasters überein. Das waren 279.895 einzelne passende Zeitproben. Zwei Objekte verursachten einzelne Propagationsfehler. Für den Lasttest wurden bewusst auch alte Bahnen, angedockte Objekte und einzelne kurze Treffer mitgezählt. Es sind weder 4.705 empfohlene Beobachtungen noch 4.705 garantierte Sichtungen.

### So funktioniert die untersuchte Vorprüfung

Für den Versuch wurden Bahnen mit modelliertem Perigäum ab 150 km und Apogäum unter 10.000 km in 120-Sekunden-Blöcken geprüft. Bei allen übrigen Bahnen lief die vollständige Zehn-Sekunden-Suche. Für jeden Block wird die Position in der Mitte berechnet. Aus dem erdfesten Vektor `r` vom Beobachter zum Satelliten, der lokalen Vertikalen `u` und der Mindesthöhe `h` ergibt sich

```text
Abstand zur Höhengrenze in km = Skalarprodukt(r, u) − sin(h) × Länge(r)
Prüfpuffer in km = (1 + sin(h)) × 16 km/s × 60 s
```

Der Block entfällt nur, wenn der Abstand negativer als der gesamte Prüfpuffer ist. Sonst werden alle noch fehlenden Punkte berechnet. Bei fehlender Mittelposition wird der Block ebenfalls vollständig geprüft. Der Geschwindigkeitswert von 16 km/s ist eine konservative Versuchsannahme für diesen Bahnbereich. Vor Freigabe über weitere Bahnklassen, Orte und Jahreszeiten validieren. Das Zehn-Sekunden-Raster selbst ist keine lückenlose physikalische Referenz. Bei kurzen, flachen Bögen zusätzlich gegen eine Sekunde prüfen.

## 7. Implementierungsplan

| Paket | Ergebnis | Abnahme | Aufwand |
| --- | --- | --- | ---: |
| 1 · Quellen und Import | `satellite-sources.js` für CSV, JSON, TLE, CORS-Fehler, Abrufgrenzen und die Quellenhinweise in [events/sources.json](../events/sources.json) | Defekte Sätze isoliert, Quellen getrennt benannt, wiederholte Abrufe verhindert | 2–3 Tage |
| 2 · Identität und Suche | `satellite-catalog.js` mit IndexedDB, Aliasindex, Status, Gruppen, Dateiimport und Merkliste | AO-07 ergibt genau einen Treffer. 101101 bleibt sechsstellig. Einträge ohne Bahn bleiben suchbar. | 2–3 Tage |
| 3 · Gemeinsame Bahnberechnung | `satellite-passes.js` und `satellite-worker.js`, ISS als Referenz, Fortschritt, Abbruch, Dateibetrieb | ISS-Tests unverändert, gleiche Stichproben wie die Referenz, keine veralteten Ergebnisse nach Ortswechsel | 4–6 Tage |
| 4 · Facette und Kalender | [Schablone](../tools/template.html), [Build](../tools/build.cjs), mobile Oberfläche, Listen, Gruppierung, Wetter und ICS | Suche nach Zeit und Richtung, freie Abschnitte, getrennte Prognosegruppen und korrekte Zähler | 3–4 Tage |
| 5 · Karten und Vergleich | [Beobachtungspfad](../docs/js/observation-path.js), [Sternenkarte](../docs/js/sky-chart.js), örtliche Bahnen und gleicher Umlauf an mehreren Orten | Schatten, Hauskante und Richtungswechsel nachvollziehbar. Kein Sprung zum nächsten Umlauf. | 2–3 Tage |
| 6 · Last- und Feldtests | Mehrere Nächte, langsame Telefone, Speicherlimits, Datenfehler, Referenzsichtungen | Messprotokoll, dokumentierte Grenzen und abschaltbare Optimierung | 2–4 Tage |

**Schätzung für die vollständige Umsetzung** etwa 15–23 Personentage. Die erste nutzbare Fassung verbindet VISUAL, ISS, Amateurfunk, Dateiimport und die Merkliste mit dem Wetterkalender. Danach folgen der komplette Katalog, explizite Massensuche und die verfeinerte Kartendarstellung. Die Anwendung bleibt mit GitHub Pages und lokalen statischen Seiten kompatibel. Ein eigenes Backend ist nicht vorgesehen.

### Vor der Freigabe prüfen

- **Astronomie.** Von Nord nach Süd unterschiedliche Breiten und Jahreszeiten, ISS, hohe Exzentrizität, geostationäre Ziele, mehrere Überflüge, Schattenwechsel, extrem flache Bögen, Objekt mit Zerfallsfehler. Keine ausgelassenen Treffer gegenüber dem vollständigen Zehn-Sekunden-Vergleich. Abweichungen zur Sekundenreferenz dokumentieren und bei Bedarf weiter verfeinern.
- **Kalender.** ISS und ACTIVE dürfen keinen doppelten Eintrag erzeugen. Der Treffer bleibt ein Überflug, wenn ein Hindernis zwei exportierbare Abschnitte erzeugt. Ein Wetterfenster vor der Sichtöffnung liefert null Empfehlungen. Zeitwechsel, Mitternacht, fremde Gerätezeitzone, Stationsgrenze von 50 km und Datenlücken prüfen.
- **Datenqualität.** Sechsstellige IDs, alte Epoche bei frischem Download, leere JSON-Felder, doppelte Namen, Prüfsummenfehler, unerwartete HTML-Antworten, fehlendes CORS, blockierter Speicher und Abbruch während eines Imports testen. Quellenfehler dürfen nie den letzten guten Bestand löschen.
- **Mobile Ziele.** Ab 320 px ohne seitliches Scrollen. Reaktion auf Filter und Abbruch möglichst unter 100 ms. Erste Treffer aus dem geladenen VISUAL-Bestand unter einer Sekunde auf dem Zielgerät. Eine Suche im Gesamtbestand bleibt jederzeit abbrechbar. Messungen auf einem echten iPhone und einem leistungsschwächeren Android-Gerät stehen aus.
- **Veröffentlichung.** Für eine vorhandene Content Security Policy den bisherigen CelesTrak-Zugriff und lokale Worker prüfen. AMSAT nur bei freigeschaltetem Direktabruf in die Verbindungsziele aufnehmen. Keine Originalkataloge, privaten Ortsdaten oder vorab berechneten Ortskalender im veröffentlichten Verzeichnis ablegen.

## 8. Prüfprotokoll der Umsetzung

Stand 27.12.2026. Die Tests haben die zuvor abgerufenen Lieferungen lokal wiederverwendet. Es werden keine Katalogkopien veröffentlicht.

| Prüfung | Ergebnis |
| --- | --- |
| Einlesen | VISUAL 155, ACTIVE 17.001, SATCAT 71.780 Datensätze. 95 gültige AMSAT-TLE und 89 gültige AMSAT-GP-Sätze. Zwei GP-Einträge ohne Nummer wurden verworfen. |
| Vorprüfung gegen vollständiges Raster | Berlin, 28.12.2026 von 04:30 bis 06:00 UTC, alle 17.001 ACTIVE-Sätze vor Altersprüfung. Beide Wege lieferten 4.720 Bögen und 453.067 Stützpunkte einschließlich der Verfeinerung. Kein Unterschied bei Anzahl, Beginn und Punktzahl je Bogen. Zwei Datensätze führten zu isolierten SGP4-Fehlern. |
| 90 Minuten mit Alters- und Statusprüfung | Berlin, 28.12.2026 ab 04:20 UTC, VISUAL, ACTIVE und SATCAT, ohne Raketenstufen. 4.502 Passagen von 4.492 Objekten. Mit lokal bereitgestellten Antworten rund 1,4 s in Chrome und 1,9 s in Firefox auf dem Entwicklungsrechner. |
| Lange Suche | Berlin, 27.12.2026 ab 17:00 UTC bis zur Morgendämmerung mit simuliertem Wetter. Rund zehn Sekunden auf dem Entwicklungsrechner. Auf Mobilgeräten können Zeitbedarf und Speicherverbrauch deutlich höher ausfallen. |
| Bedienung und Fehler | Chrome und Firefox einschließlich 320 px Breite, Ortsvergleich, Merkliste, Abbruch, HTTP 403, blockierter Speicher, Import, Dateibetrieb und Kalenderexport. Wiederholbar mit den [Modultests](../tests/satellites.cjs) und [Browsertests](../tests/satellites-browser.cjs). |

Die Messungen sind Momentaufnahmen. Der Zehn-Sekunden-Vergleich prüft die Vorprüfung im Rechenweg. Die tatsächliche Genauigkeit hängt vom Bahnsatz, von Manövern und vom örtlichen Horizont ab. Schmale Sichtfenster zwischen Abtastpunkten können fehlen. Der Kartenschieber nutzt für kurze Passagen ein feineres Raster. Vergleichssichtungen im Freien und Lasttests auf physischen iOS- und Android-Geräten stehen noch aus.
