# SEO-Konzept für Sternenwetter

**Stand 29. Dezember 2026 · Analyse und Vorschlag für die nächsten Veröffentlichungen**

[Zum Implementierungsplan mit Checkliste und Abnahmekriterien](SEO-Implementierungsplan.md)

Wer über die Suche kommt, soll gleich erkennen, **was sich am gewählten Ort wann beobachten lässt**. Den größten Hebel sehe ich bei den vorhandenen Orts- und Objektseiten. Auf dem Handy steht ihre eigentliche Erklärung heute oft weit unter der interaktiven Anwendung. Die erste Ausbaustufe braucht keine neuen URLs.

Ich würde mit **Berlin, Jupiter und ISS** beginnen. Sie stehen für drei unterschiedliche Fragen. Wann wird es bei mir dunkel? Wo finde ich einen Planeten? Wann zieht die Raumstation über meinen Standort? Die Antworten brauchen jeweils einen anderen Einstieg, obwohl alle drei Seiten dieselbe Anwendung verwenden.

| Reihenfolge | Entscheidung | Woran wir die Verbesserung erkennen |
| --- | --- | --- |
| 1 | HTTPS durchsetzen und beide ISS-Adressen gleich behandeln | Jeder getestete HTTP-Link führt zur passenden HTTPS-Seite. Beide ISS-Aufrufe aktivieren den ISS-Filter. |
| 2 | Drei Einstiege umgestalten und interne Links vereinheitlichen | Die erste Ansicht beantwortet die jeweilige Frage. Öffentliche Links führen zur vorgesehenen Adresse. |
| 3 | Januar und August 2027 als Monatsübersichten ausarbeiten | Besucher können die Beobachtungsnacht auswählen und gelangen direkt zum passenden Termin. |
| 4 | Suchdaten auswerten und erst dann ausbauen | Für konkrete Suchfragen erscheint die dafür vorgesehene Seite und erhält passende Klicks. |

## 1. Was heute schon funktioniert

Am 29. Dezember habe ich alle Adressen der [öffentlichen Sitemap](https://sternenwetter.de/sitemap.xml) ohne Weiterleitungsverfolgung abgerufen, das ausgelieferte HTML mit dem lokalen Stand unter `docs/` verglichen und die internen Links ab der Startseite verfolgt. Hinzu kamen Stichproben in Chrome mit 390 × 844 CSS-Pixeln und zwei isolierte Durchläufe der Ereigniswartung.

| Prüfung | Ergebnis |
| --- | --- |
| Bestand | 1 Startseite, 9 Orte, 8 Objekte, 9 Ratgeber, 19 Einzeltermine und 21 Übersichten. Letztere verteilen sich auf 1 Gesamtübersicht, 4 Jahre und 16 Monate. |
| Erreichbarkeit | Alle 67 Sitemap-URLs lieferten HTTP 200. Jede hatte genau eine passende kanonische URL, einen eigenen Seitentitel und eine eigene Meta-Beschreibung. |
| Interne Wege | Im statischen HTML waren 20 weitere Seiten mit einem, 30 mit zwei und 16 mit drei Klicks erreichbar. Dabei wurden Verzeichnis und zugehörige `index.html` zusammengezählt und Parameter und Sprungmarken ignoriert. Keine verwaiste Sitemap-Seite. |
| Ortsseiten | Alle neun sind über die Fußzeilen der 19 App-Seiten und die Ortsvergleiche der 19 Einzeltermine erreichbar. Der [Stationskatalog](../docs/js/catalog.js) enthält 180 Orte. Eine Wetterstation braucht keine eigene Suchseite. |
| Aktualität | Alle 19 aktiven Einzeltermine enthalten `unavailable_after`. Die acht dauerhaften Ereignisratgeber verlinken auf die nächste bestätigte Ausgabe oder den Kalender. |

Die Struktur und die genannten Zählwerte stimmen lokal und öffentlich überein. Der lokale Stand enthält zusätzlich die neuen Wolkenmodule. Die öffentliche Startseite band sie zum Prüfzeitpunkt noch nicht ein. Die folgenden Suchanfragen sind **Arbeitshypothesen**. Für diese Analyse lagen keine Daten aus der Search Console zu Indexierung, Impressionen, Klickraten oder Positionen vor. Die mobile Stichprobe liefert keine Felddaten zur Ladeleistung.

## 2. Welcher Inhalt gehört auf welche Seite?

| Beispiel einer Suchanfrage | Dauerhaftes Ziel | Erste Antwort und nächster Schritt |
| --- | --- | --- |
| „Kann ich heute Sterne sehen?“ | [Startseite](https://sternenwetter.de/) | Ort mit Herkunft der Auswahl zeigen. Nächstes geeignetes Zeitfenster oder den Grund für fehlende Sicht nennen. Zur Nachtübersicht führen. |
| „Sternenhimmel Berlin heute“ | [Berlin](https://sternenwetter.de/orte/berlin.html) | Dunkelheit in Berliner Ortszeit, Mondlicht und Bewölkung getrennt beantworten. Zur Karte für Berlin führen. |
| „Wo steht Jupiter heute Abend?“ | [Jupiter](https://sternenwetter.de/objekte/jupiter.html) | Ort, Richtung, Höhe und geeignete Uhrzeit nennen. Bei fehlender Sicht erklären, wann der nächste Versuch sinnvoll ist. Zur passenden Kartenstunde führen. |
| „Wann sehe ich die ISS?“ | [ISS](https://sternenwetter.de/objekte/iss.html) | Ort, Filter und Stand der Bahndaten direkt bei der Berechnung zeigen. Einen nicht bestätigbaren Überflug von fehlenden Daten unterscheiden. |
| „Wie beobachte ich die Perseiden?“ | [Perseiden-Ratgeber](https://sternenwetter.de/wissen/perseiden.html) | Den Meteorstrom und geeignete Bedingungen erklären. Zur nächsten bestätigten Beobachtungsnacht führen. |
| „Perseiden August 2027 Uhrzeit“ | [Perseiden 2027](https://sternenwetter.de/ereignisse/2027/08/perseiden.html) | Datum, Maximum und tatsächlich dunkle Beobachtungszeiten nach Ort unterscheiden. Ort wählen oder den Termin teilen. |
| „Himmelsereignisse August 2027“ | [Monatsübersicht](https://sternenwetter.de/ereignisse/2027/08/) | Sonnenfinsternis am 2. August und Perseiden am 13. August gegenüberstellen. Welche Beobachtung braucht Tageslicht, welche eine dunkle Nacht? |

Die [sieben Linkklassen](Ereignislinks.md) bleiben erhalten. Nur veröffentlichte Einzeltermine erhalten ein eigenes datiertes Dokument. Zeitstempel, Stationswahl, Filter, Stundenansicht und einzelne Überflüge bleiben teilbare Zustände der passenden Seite. In Sitemap und kanonischen URLs stehen die jeweiligen Grundadressen. Die [ISS-Berechnung](ISS-Sichtungen.md) bleibt interaktiv. Es werden weder Passagen im Release gespeichert noch Kombinationen wie „ISS × Stadt × Datum“ erzeugt.

## 3. Zuerst den Einstieg in die App verbessern

Die [gemeinsame Vorlage](../tools/template.html) setzt auf allen 19 App-Seiten dieselbe H1 „Sternenwetter“. Der erste erklärende Absatz liegt in `#answer` und wird durch die aktuelle Bewertung ersetzt. Der eigentliche Ratgeber `#guide` folgt erst hinter dem Kalender. In der mobilen Stichprobe begann er in Berlin rund 14.400 CSS-Pixel unter dem Seitenanfang. Die genaue Position hängt von der Ergebnisliste ab. Berlin, Jupiter und die Startseite zeigten in der ersten Ansicht jeweils eine Wetterbewertung für Jupiter.

**Vorschlag für Berlin**

> **Sternenhimmel über Berlin**
>
> Wann wird es in Berlin dunkel genug für Sterne? Vergleiche die Dunkelheit mit Mondlicht und Wolken, bevor du deine Beobachtungszeit wählst.
>
> *Heute in Berlin* · Datum und Ortszeit · Beginn und Ende der astronomischen Dunkelheit · Wetter mit Datenstand
>
> *Zur Nachtübersicht* · *Warum wird es im Juni nicht vollständig dunkel?*

Der erste Absatz und der Link zur Erklärung stehen bereits im HTML. Die konkreten Zeitwerte kommen aus der örtlichen Berechnung. Ohne frische Prognose bleibt die astronomische Auskunft nutzbar und das Wetter wird als unbekannt ausgewiesen. Werte für „heute“ gehören weder fest in die Vorlage noch in eine langlebige Seitenbeschreibung.

1. **Marke und Seitenthema trennen.** „Sternenwetter“ bleibt im Kopf. Auf Unterseiten beschreibt die H1 die konkrete Aufgabe, etwa „Jupiter am Himmel finden“ oder „Wann ist die ISS über meinem Ort zu sehen?“. Ein kurzer fester Einstieg bleibt neben der wechselnden Antwort bestehen. Auf der ISS-Seite muss er auch nach dem automatischen Sprung zum Kalender sichtbar sein. Google berücksichtigt für den [Titellink](https://developers.google.com/search/docs/appearance/title-link?hl=de) auch auffällige Überschriften.
2. **Die erste Antwort dem Ziel anpassen.** Berlin beginnt mit der Nacht am Ort, Jupiter mit seiner Himmelsposition und die ISS mit dem Überflugfilter. Bei einer Ortsänderung müssen sichtbarer Seitentext, ausgewählter Ort und gezeigte Daten zusammenpassen. Die Testadresse `/orte/berlin.html?ort=hamburg` zeigte Hamburger Wetter unter Berliner Seitentitel. Beim Wechsel zu einer anderen veröffentlichten Stadt deren Seite verwenden, sonst die allgemeine App mit Ortswahl. Bereits geteilte Links und ihre Zeiten bleiben gültig.
3. **Lokalen Nutzen sichtbar machen.** Die existierende Berliner Tabelle zeigt am 21. Juni im Vergleichsjahr 2026 keine astronomische Dunkelheit. Direkt erklären, was das an diesem Ort für helle Planeten und lichtschwache Ziele bedeutet. Das fest gesetzte [Vergleichsjahr](../tools/build.cjs) ausdrücklich als Beispiel beibehalten oder kontrolliert jährlich aktualisieren. Keine Behauptungen über freie Sicht, Lichtverschmutzung oder gute Beobachtungsplätze allein aus Stationskoordinaten ableiten.
4. **Suchvorschau vor kurzlebigen Werten schützen.** Die Ortsbeschreibung sollte die Frage zur Beobachtungsnacht beantworten. Koordinaten und Höhe bleiben bei den Standortdaten. Statt des reinen Fernglastipps könnte der Jupiter-Text lauten „Finde Jupiter für deinen Ort. Die Karte zeigt Richtung und Höhe, die Nachtübersicht vergleicht Sichtbarkeit und Wolken.“ Kurzlebige Messwerte und Ladefehler bei Bedarf gezielt mit [`data-nosnippet`](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag?hl=de) aus Google-Vorschauen nehmen. Den erklärenden Text offen lassen. Die [tatsächliche Vorschau](https://developers.google.com/search/docs/appearance/snippet?hl=de) bestimmt die Suchmaschine.

**Abnahme im Browser** – Mit und ohne JavaScript sind Thema, kurze Erklärung und weiterführende Links lesbar. Auf dem Handy ist der Zweck vor der ersten Interaktion klar. Weder ein abgelaufener Wetterbericht noch ein gespeicherter anderer Ort überschreibt das Thema. Die neue Einleitung verschiebt die eigentliche Bedienung nur um wenige Zeilen.

## 4. Themen verbinden und Termine aktuell halten

**Vom Ort zur Beobachtung.** Heute verlinkt die Fußzeile der App auf alle neun Städte und alle Objektseiten, aber von den acht Ereignisratgebern nur auf die Perseiden. Die [Ereignisübersicht](https://sternenwetter.de/ereignisse/) erschließt alle acht. Wichtiger als eine längere Fußzeile sind passende Links bei der jeweiligen Antwort.

| Ausgangspunkt | Sinnvoller Link im Inhalt |
| --- | --- |
| Nachtübersicht in Berlin | „Wann wird es in Berlin richtig dunkel?“ zur [Erklärung der Dämmerung](https://sternenwetter.de/wissen/astronomische-daemmerung.html) und „Nächste Himmelsereignisse“ zur aktuellen Auswahl |
| Jupiter | „Jupitermonde beobachten“ zur passenden gefilterten Kalenderansicht. Dieser Filter erhält keine eigene Suchseite. |
| Mond | „Wie entsteht eine Mondfinsternis?“ zum [Ratgeber](https://sternenwetter.de/wissen/mondfinsternis.html) und von dort zur nächsten bestätigten Ausgabe |
| Monatsseite | Ausgewählte Termine, zugehörige Ratgeber und ein Link „Alle Ereignisse dieses Monats“ mit passendem Jahr und Monat im interaktiven Kalender |

Echte Seitenwechsel erhalten [HTML-Links mit aussagekräftigem Text](https://developers.google.com/search/docs/crawling-indexing/links-crawlable?hl=de). Für Filter und Kartenaktionen bleiben die Bedienelemente erhalten. Links zu konkreten Terminen nutzen dieselbe Statusprüfung wie die Ratgeber. Der [Kalender](../docs/js/event-calendar.js) müsste für den Monatslink Jahr und Monat beim Einstieg explizit übernehmen.

**Monate als Planungshilfe.** 13 der 16 Monatsseiten verweisen auf nur einen eigenen Termin. 2029 und 2030 gibt es jeweils nur einen Monat mit einer Veröffentlichung. Im April 2029 führen Jahr, Monat und Detail so zum selben Apophis-Termin. Das ist ein Anlass zur Prüfung, kein Beleg für schlechte Rankings.

- Den Einstieg „Januar 2027“ zu „Himmelsereignisse im Januar 2027“ erweitern. Die generische Einleitung durch die konkrete Auswahl ersetzen. Beim [Januar 2027](https://sternenwetter.de/ereignisse/2027/01/) erklären, warum man für das Maximum am 4. Januar bereits die Nacht vom 3. auf den 4. plant. Den genauen Ortsvergleich der Detailseite überlassen.
- Den [August 2027](https://sternenwetter.de/ereignisse/2027/08/) als Vergleich mit zwei Terminen testen. Auf den beiden Seiten mit der H1 „Partielle Mondfinsternis 2028“ Januar und Juli auch in der Überschrift unterscheiden.
- Jahr und Monat als stabile Navigationswege behalten. Bleibt nach dem Pilotversuch nur eine Linkliste ohne eigenständige Planungshilfe, die betroffene Übersicht gezielt mit `noindex` kennzeichnen und aus der Sitemap nehmen. Vorher direkte Wege aus der Gesamtübersicht zum Termin sicherstellen. Die Anzahl der Termine allein entscheidet darüber nicht.

**Fristen bleiben verbindlich.** Im lokalen Test zum 4. Januar 2027 um 07:29:02 Uhr MEZ wechselten die Quadrantiden 2027 ins Archiv und der [Ratgeber](https://sternenwetter.de/wissen/quadrantiden.html) auf 2028. Die bisherige Adresse bleibt für geteilte Links erhalten. Archivierte, verschobene und unbestätigte Seiten sowie Übersichten ohne offenen bestätigten Termin bleiben außerhalb der Sitemap. [`unavailable_after`](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag?hl=de) ergänzt die bestehende [Veröffentlichungsprüfung](../.github/workflows/event-maintenance.yml). Nach jedem Übergang auch die neu eingeführten Empfehlungen kontrollieren. Die tatsächliche Entfernung aus Suchergebnissen kann sich verzögern.

**Neue Inhalte mit eigenem Nutzen.** Erster Kandidat nach Veröffentlichung der Wolkenfunktionen ist „Warum zeigen Wolkenbild und Vorhersage etwas anderes?“. An einem Beispiel Scanzeit, Prognosestunde und den Fall fehlender Daten erklären. Aus Nachtübersicht und Beobachtungskarte verlinken. Die [Untersuchung zur Wolkenbewegung](Wolkenbewegung.md) rechtfertigt noch kein Versprechen, wann der Himmel aufklart. Weitere Ortsseiten erst ergänzen, wenn Suchanfragen und konkrete lokale Informationen sie rechtfertigen. So vermeiden wir austauschbare [Brückenseiten](https://developers.google.com/search/docs/essentials/spam-policies?hl=de).

## 5. Technische Maßnahmen nach Priorität

| Priorität | Beobachtung | Änderung und Abnahme |
| --- | --- | --- |
| Sofort | Die Startseite und fünf weitere HTTP-Stichproben lieferten 200. Der Inhalt der Startseite war bytegleich mit HTTPS. `https://www.sternenwetter.de/` leitete bereits per 301 um. | In den [GitHub-Pages-Einstellungen](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https) „Enforce HTTPS“ prüfen und aktivieren. Für Hauptseite, Unterseiten und geteilte Links die permanente Weiterleitung auf HTTPS mit Pfad und Parametern prüfen. |
| Sofort | [ISS mit Endung](https://sternenwetter.de/objekte/iss.html#special) setzte den ISS-Filter, [ISS ohne Endung](https://sternenwetter.de/objekte/iss#special) lieferte HTTP 200 mit allgemeinem Kalender. Die Auswahl hängt am exakten Dateinamen. | Die Objektart aus einer Eigenschaft des erzeugten Dokuments lesen. Beide Aufrufe müssen dieselbe Berechnung öffnen. Explizite geteilte Passagen haben Vorrang. Die kanonische Adresse bleibt `/objekte/iss.html`. |
| Nächste Veröffentlichung | 579 statische Links über alle 67 Dokumente verweisen auf 22 verschiedene Pfade mit `index.html`. Die Sitemap und Canonicals verwenden für dieselben Dokumente Verzeichnisadressen. | Im veröffentlichten HTML [die kanonischen Ziele verlinken](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls?hl=de), etwa `/ereignisse/2027/08/`. Nur die Verweisziele im Web-Build ändern. Die Dateien, bisherigen Links, regulären `.html`-Seiten und der lokale `file://`-Betrieb bleiben erhalten. |
| Nächste Veröffentlichung | `/robots.txt` lieferte 404. Die Sitemap existiert und enthält keine Änderungsdaten. | Als kleine Ergänzung die Sitemap per `Sitemap: https://sternenwetter.de/sitemap.xml` bekannt geben. Archive und Parameter für Crawler zugänglich lassen, damit sie [`noindex` lesen können](https://developers.google.com/search/docs/crawling-indexing/block-indexing?hl=de). [`lastmod`](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap?hl=de) erst einführen, wenn die letzte wesentliche Änderung je Dokument zuverlässig bekannt ist. |
| Danach | 48 Seiten zeigen bereits einen Seitenpfad. Keine der 67 Seiten enthält JSON-LD. | [`BreadcrumbList`](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb?hl=de) aus den sichtbaren Pfaden erzeugen. Auf der Startseite [`WebSite`](https://developers.google.com/search/docs/appearance/site-names?hl=de) für den Namen Sternenwetter ergänzen. Naturereignisse und ISS-Passagen erfüllen die Voraussetzungen für [Googles buchbare Veranstaltungen](https://developers.google.com/search/docs/appearance/structured-data/event) nicht. Kein künstlicher Veranstaltungsort. |
| Nach Messung | Alle 19 App-Seiten binden `event-data.js` ein. Im Browser wurden beim Erstaufruf 856.688 Byte komprimiert und 2.333.984 Byte entpackt gemessen. | Testen, ob der große Katalog auf Orts- und Objektseiten erst bei Annäherung an den Kalender geladen werden kann. Direkte Kalender-, ISS- und geteilte Aufrufe sofort bedienen. Kartenstart, Filter, Offlinebetrieb und Fehlerfälle vergleichen. |

**Beim Teilen** haben bisher nur die 19 Termine ein eigenes `og:image`. Für Orte, Objekte und Ratgeber zuerst eine gemeinsame Vorschau je Seitentyp mit eindeutigem Titel testen. Private Koordinaten und flüchtige Wetterwerte gehören nicht ins Bild. Den Erfolg separat von der Websuche bewerten.

## 6. Reihenfolge und Erfolgskontrolle

1. **Ausgangslage sichern.** Den [Leistungsbericht der Search Console](https://support.google.com/webmasters/answer/7576553?hl=de) für die letzten 28 vollständigen Tage und nach Möglichkeit die Vorjahresperiode exportieren. Nach Seitenfamilie, Suchanfrage, Gerät und Land trennen. Markenanfragen separat betrachten. Per [URL-Prüfung](https://support.google.com/webmasters/answer/9012289?hl=de) die ausgewählte kanonische Adresse und den Indexstatus der drei Pilotseiten, eines Monats und eines Einzeltermins prüfen.
2. **Technische Fehler beheben und drei Einstiege testen.** HTTPS und ISS zuerst, anschließend öffentliche Linkziele und die Pilotseiten. In [Generator](../tools/build.cjs), [Vorlage](../tools/template.html) und [Ereignisgenerator](../tools/build-events.cjs) arbeiten. Die [Build-Prüfung](../tools/verify-site.cjs) muss Verzeichnislinks auf die jeweilige Datei auflösen. [HTML-Tests](../tests/core.cjs) und [Browser-Tests](../tests/browser.cjs) erwarten heute ausdrücklich die bisherige H1. Künftig pro Seitentyp prüfen. Bestehende [Freigabelinks](../tests/share-results.cjs) und Offlineaufrufe mitprüfen.
3. **Nach dem nächsten Crawling prüfen.** Sind die richtigen Seiten für die vorgesehenen Fragen sichtbar? Bleibt die gewählte kanonische URL stabil? Gibt es Treffer für abgelaufene Termine? Bei Fehlern zuerst ausgeliefertes HTML, Zeitpunkt der letzten Veröffentlichung und des letzten Crawls vergleichen.
4. **Nach vier bis acht Wochen entscheiden.** Klicks ohne Markenbegriff, Impressionen und Klickrate je Suchanfrage und Zielseite bei ähnlicher Position vergleichen. Berlin neben Hamburg, Jupiter neben einem weiteren Planeten betrachten. Saison, Sichtbarkeitsperioden und besondere Ereignisse getrennt auswerten. Bei wenigen Impressionen länger beobachten. Für die Kalenderoptimierung zusätzlich die [Core Web Vitals](https://web.dev/articles/vitals?hl=de) im 75. Perzentil je Geräteklasse prüfen, soweit Messwerte vorliegen. Ziel sind LCP ≤ 2,5 s, INP ≤ 200 ms und CLS ≤ 0,1.

**Entscheidung für den Ausbau** – Steigen passende Suchzugriffe und landen Nutzer auf der beabsichtigten Seite, das erfolgreiche Muster auf die übrigen bestehenden Seiten übertragen. Bei vielen Impressionen und wenigen Klicks zuerst Titel und Vorschau prüfen. Erscheint für konkrete Anfragen überwiegend die Startseite, zuerst Themenbezug und interne Verlinkung nachschärfen. Erst danach über zusätzliche Seiten entscheiden.
