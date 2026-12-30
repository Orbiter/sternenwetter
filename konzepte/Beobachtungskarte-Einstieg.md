# Die Beobachtungskarte entdecken

[Die drei Varianten im Browser vergleichen](Beobachtungskarte-Einstieg.html)

**Empfehlung für die Startseite**  
Direkt unter „Was möchtest du beobachten?“ liegt ein breites, anklickbares Kartenpanorama. Auf die Wahl des Ziels folgt die Frage nach dem Ort. Der markierte Standort, vorbeiziehende Wolken und die Uhrzeit zeigen schon vor dem Öffnen, was man auf der Karte prüfen kann.

> **Wo ist der Himmel frei?**  
> Verfolge die Wolken über Hamburg und vergleiche Beobachtungsplätze für Jupiter.  
> **Beobachtungskarte öffnen →**

Die gesamte Fläche ist eine einzige Schaltfläche. Ort und Ziel folgen der Auswahl. Bei langen Ortsnamen oder ohne konkretes Objekt genügt „Verfolge die Wolken und vergleiche Plätze in deiner Umgebung.“ Der kurze Text bleibt eine Einladung. Aus einer Lücke im Satellitenbild lässt sich keine freie Sicht auf ein bestimmtes Objekt ableiten.

## Warum diese Stelle?

In der lokalen Ansicht für Hamburg und Jupiter begann der bisherige Button bei 1.366 Pixeln Bildschirmbreite rund 1.330 Pixel unter dem Seitenanfang. Auf einem 390 Pixel breiten Handy waren es rund 2.025 Pixel. Wettertext und Bildschirmgröße verändern diese Werte. An der vorgeschlagenen Stelle beginnt die Vorschau bei denselben Ansichten nach etwa 510 bzw. 460 Pixeln.

| Variante | Was Besucher zuerst erleben | Abwägung |
| --- | --- | --- |
| **A · Panorama** | Unmittelbar nach der Zielauswahl erscheint die Umgebung mit Wolkenfilm. | Platz für eine lesbare Karte. Himmelskarte und Nachtübersicht rücken um etwa 200 Pixel nach unten, mobil um etwa 140. |
| **B · Titelbild** | Wetter und Umgebung stehen nebeneinander, mobil direkt untereinander. | Höchste Aufmerksamkeit beim Einstieg. Die Karte verdeckt einen Teil des Titelmotivs und konkurriert bei langen Ortsnamen mit der Wetterauskunft. |
| **C · Nächte** | Die Karte sitzt über den Stunden in der Nachtübersicht. | Starker zeitlicher Bezug, wenig zusätzlicher Platz auf breiten Bildschirmen. Auf dem Handy erscheint sie erst nach der Himmelskarte. |

## Ablauf für Variante A

1. **Beim ersten Sichtkontakt** startet die Vorschau automatisch, läuft einmal in gut zwei Sekunden über die Karte und bleibt auf der jüngsten vollständigen Aufnahme stehen. Die Ortsmarke bleibt fest. Auf dem Handy entfallen der längere Erklärungssatz und kleinere Ortslabels.
2. **Beim Öffnen** wächst die Vorschau an derselben Stelle zur bestehenden Beobachtungskarte. „Wolken“ bleibt aktiv. Ort, Ziel, Planungszeit und Filter bleiben erhalten. Die Filmzeit steht direkt am Bild, die gewählte Beobachtungszeit am Ziel. Wer für morgen plant, sieht den Hinweis „Wolken der letzten zwei Stunden“. Das Datum bleibt sichtbar, wenn die Zeit über Mitternacht wechselt.
3. **Auf der Karte** lässt sich der Film bedienen. „Sicht“ und „Licht“ helfen beim Platzvergleich. Die Aktion „Gute Plätze finden“ und das Standortprofil bleiben in der Karte erreichbar. „Zurück“ klappt die Karte ein und stellt Fokus und Scrollposition wieder her.

## Ein gemeinsamer Einstieg

- Die einzelne Vorschau ersetzt die Schaltflächen „Beobachtungskarte“ in der Werkzeugzeile und „Wolkenfilm“ in der Nachtübersicht. Der goldene Text in der Vorschau gehört zur selben klickbaren Fläche.
- „Karte & Profil“ verschwindet aus der Kalenderfacette. Dort zeigt „Sicht am Platz“ den Zustand des Profils. „Profil bearbeiten“ öffnet ausschließlich die Eingaben für Horizont und Himmelshelligkeit direkt in der Facette. Beide Ansichten verwenden dieselben Einstellungen. Eine fehlende Geländeprüfung bleibt als solche erkennbar.
- Die mobile Navigation kann mit „Karte“ zum gemeinsamen Abschnitt springen. Sie öffnet keine zweite Kartenansicht. Bei strikt nur einem sichtbaren Verweis entfällt der Menüpunkt.
- Ein Termin hat eine eigene Aufgabe. Pro Ergebnis genügt eine Aktion wie „Diesen Termin auf der Karte prüfen“ oder „Flugbahn ansehen“. Der zusätzliche Aufruf „Wolkenlage prüfen“ kann entfallen. Die Aktion öffnet dieselbe Karte mit Ereignis und Zeitpunkt. „Zurück“ führt zum ausgewählten Ergebnis. Bereits geteilte Ereignislinks bleiben gültig.

## Daten und Ladezeit

Die volle Karte lädt heute erst nach einem Klick. Eine echte, ortsbezogene Vorschau würde schon beim Sichtbarwerden die Region gegenüber Laufwetter erkennen lassen. Die Vorschau sollte diesen früheren Abruf transparent machen. Für den ersten Versuch empfiehlt sich eine lokal mitgelieferte, deutlich als Beispiel gekennzeichnete Sequenz. Damit lässt sich die Platzierung testen, ohne die bisherigen externen Abrufe zu ändern.

Für eine spätere aktuelle Vorschau reichen eine kleine Grundkarte, die Ortsmarkierung und der vorhandene CloudFilm-Player. Zuerst eine vollständige Aufnahme laden, danach höchstens vier ältere Aufnahmen für den kurzen Film. Bei langsamer Verbindung bleibt es beim Standbild. Keine zusätzlichen MapLibre-, Gelände- oder Lichtdaten vor dem Öffnen. Beim Aufklappen nach Möglichkeit bereits geladene Kacheln derselben Region und Aufnahmezeit wiederverwenden.

Die bisherigen Regeln gelten auch im kleinen Format. Lücken überspringen, berechnete Bilder kennzeichnen, ab einer Stunde auf das Alter hinweisen und nach zwei Stunden das Wolkenbild ausblenden. Bei fehlenden Bildern bleibt der Einstieg mit „Beobachtungsplätze vergleichen“ nutzbar. Eine leere Grundkarte darf keinen klaren Himmel suggerieren.

## Woran erkennen wir eine Verbesserung?

Beim ersten Test erhalten Personen ohne Einführung die Aufgabe „Du möchtest heute Jupiter sehen. Wo würdest du prüfen, ob ein anderer Ort besser geeignet ist?“ Für jede Variante ersten Klick, Zeit bis zur Karte und Verwechslungen mit der Himmelskarte beobachten. Zusätzlich prüfen, ob die Testpersonen den Unterschied zwischen Aufnahmezeit und Planungszeit erklären können und weiterhin die Nachtübersicht finden.

## Zum interaktiven Entwurf

Die HTML-Datei lässt sich lokal öffnen. Oben zwischen A, B und C wechseln und die Vorschau anklicken. Der Entwurf zeigt den Film vergrößert, die übrige Oberfläche dient der Einordnung. Die Wetterreihe ist ein Beispiel. Die fünf Originalaufnahmen stammen vom 28. Dezember 2026, 21:00 bis 21:40 UTC. Die Kachel 2/1 und die Grundkarte liegen ausschließlich im Konzeptordner. Die App und ihre veröffentlichten Seiten bleiben unverändert.

Quellen sind DWD CTHin und EUMETSAT Meteosat FCI, verarbeitet durch [Laufwetter](https://laufwetter.de/), die Grundkarte von [Natural Earth](https://www.naturalearthdata.com/) und Ortsdaten von [GeoNames](https://www.geonames.org/) unter [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
