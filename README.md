# Sternenwetter

Open [docs/index.html](docs/index.html) in a modern browser. No installation, account, permission, API key or build is required. The German site uses classic scripts, local data and relative assets so a downloaded copy works from disk. A disconnected browser can still compute the sky. Browser storage and geolocation depend on the browser and origin.

For live place search run `python3 start_server.py` and open [the local preview](http://127.0.0.1:8111/). The server binds to loopback and serves only `docs/`. Laufwetter accepts this origin. The local `file://` origin cannot read the search API. The nine city guides and twelve dark-sky sites remain available on disk.

## Publish

Upload **the contents of `docs/`** to any static HTTPS host. Keep the subdirectories intact. For manual GitHub Pages releases select the branch and its `/docs` folder. For [automated event maintenance](#event-maintenance) use the GitHub Actions publishing source. The site has no server functions, runtime CDNs or tracking requests. The browser fetches place suggestions and weather from Laufwetter, live calendar data from Datastro and satellite catalogs and orbits from CelesTrak on demand. Telescopius and the spaceflight calendar are opt-in. Opening the observation map starts regional data requests. If you have a content security policy, permit connections to `https://laufwetter.de`, `https://celestrak.org`, `https://www.datastro.eu`, `https://api.telescopius.com`, `https://ll.thespacedevs.com`, `https://everydayastronaut.com`, `https://www.virtualtelescope.eu`, `https://tiles.openfreemap.org`, `https://djlorenz.github.io` and `https://elevation-tiles-prod.s3.amazonaws.com`. Allow local fonts, scripts, images and styles, including inline styles for the chart controls. Use `worker-src 'self' blob:` for the satellite and MapLibre workers. The optional AMSAT fetch buttons also require the two AMSAT origins in `connect-src` and provider support for cross-origin reads. File import works without this permission.

Use document-relative paths for internal navigation and local assets. Link to the actual file, including `index.html` for directories, and keep paths relative when adding station parameters or fragments in JavaScript. The same files must work from disk, a web subdirectory and the public site. Hosting handles HTTPS.

The checked-in canonical links, Open Graph metadata, share links from disk and sitemap assume **https://sternenwetter.de/**. To change the public annotations and sharing base, run the following from the project root using Node 20 or newer. Include the trailing slash. This optional step needs no dependencies or network.

```sh
SITE_URL=https://example.org/sternenwetter/ node tools/build.cjs
```

The [public URL helper](tools/site-urls.cjs) uses the same base for canonical annotations, Open Graph URLs and the [sitemap](docs/sitemap.xml). Directory annotations omit the final `index.html`. The build also writes [robots.txt](docs/robots.txt) with the absolute sitemap location and allows crawlers to read page-level `noindex` directives. On a domain shared with other projects, include the sitemap directive in the [host's root robots.txt](https://developers.google.com/crawling/docs/robots-txt/create-robots-txt) for discovery. A subdirectory copy only travels with the build. The sitemap omits `lastmod` until each document has a reliable content change date.

The generator renders the entry point, nine city pages, twelve [dark-sky parks and local initiatives](docs/js/sternenparks.js), seven sky targets, the ISS, a twilight guide and a [dark-sky park guide](docs/wissen/sternenparks.html). It also builds the [event overviews](docs/ereignisse/index.html), registered occurrences and their archive or correction notices. Edit the German shell in `tools/template.html`, city, park and sky target guides in [build-observing.cjs](tools/build-observing.cjs), other app pages in `tools/build.cjs` and interactive copy in `docs/js/de.js`. Regenerate after changing templates, city or park metadata or page routes. The published cities are listed in `tools/build.cjs`. The seasonal tables and June explanations use the same fixed reference year of 2026.

The site ships a static [web app manifest](docs/manifest.webmanifest) with standalone display, dark splash colours (`#080f1c`), standard and maskable PNG icons, Android app-icon shortcuts and install screenshots in `docs/icons/`. Relative manifest URLs keep subpath deployments working without rewriting. To regenerate the checked-in PNG icons and install screenshots locally using Chromium, run `node tools/pwa-assets.cjs`.

## Place search

Type directly into the location field in the top bar. The suggestions open below the field and the rest of the page stays interactive. Use ↑ and ↓ to highlight a place and Enter to choose it. Escape or a click outside the list restores the current place. The calendar keeps its own inline picker.

The [location picker](docs/js/place-search.js) starts with the nine city guides and twelve dark-sky sites. Favourites appear first. The header, calendar, map comparison, event planner and sharing dialog use Laufwetter’s [GeoNames search API](https://laufwetter.de/js/autocomplete/pin.json) for Germany, Austria and Switzerland. [GeoNames](https://www.geonames.org/) data are available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

After 180 ms the browser requests the three-letter prefix, for example `pin.json` for Pinneberg. It filters the rest of the text locally and also checks dark-sky sites by name, region and keyword. The park-only filter works offline. Up to 24 responses are reused in memory. The release includes no copy of the search index. Only the selected public place and favourites can be kept in browser storage.

Public search results use Laufwetter's coordinate links, for example `?lat=50.21&lon=8.58#Oberursel`. The coordinates alone determine the location, so opening the link needs no autocomplete request. The optional fragment labels the point. When a section or satellite pass already uses the fragment, the label travels in `name` instead. Legacy `?ort=geo-pinneberg-5366-980` links, saved favourites, station and park links remain supported. Manual and GPS positions stay private. Sharing from those positions uses a public station.

## Live weather status

The coordinate client uses Laufwetter’s [forecast point index](https://laufwetter.de/api/points/index.json). On 29 December 2026 it contained 5,648 DWD IDs at 5,549 distinct positions. The list changes with the MOSMIX run. Chrome and Firefox fetched three HTTP 206 responses for Spiekeroog and one for the exact Tromsø position. For Spiekeroog the nearest point was 2 km away, compared with 36.6 km for the nearest regional location.

The client selects up to three distinct positions within 50 km by great-circle distance. A match within one metre uses just that position. Otherwise it normalizes inverse-distance weights separately for each available field at each UTC step. The same calculation supplies the night strip, event calendar, individual event plans, map comparisons and cloud comparison. The source display shows names, IDs, distances and nominal weights. A denser network alone cannot establish forecast accuracy at an individual site.

Only the selected byte ranges of `points/points.bin` are requested. The client checks HTTP 206, exposed range headers, byte length, ID, coordinates and issue time. It cancels full archive responses before reading the body. If the run changes, the client reloads the index and repeats the selection once. It keeps point reports in memory for reuse and falls back to the regional location list when necessary. Named cities already have their own MOSMIX positions, so they try the small location JSON first.

Chrome and Firefox loaded the station index and real forecasts for Berlin, Potsdam and Fürstenwalde from `http://127.0.0.1:8473` on 28 December 2026. All returned HTTP 200 with a matching CORS origin. The observation map used all three forecasts for the 25 km area around Berlin. The separate Chrome check of Hamburg read 240 hourly samples from the 00:00 UTC issue. Laufwetter also allowed `https://sternenwetter.de` and `http://localhost:8473` during testing. The astronomy, bundled forecasts and manual import also work from disk.

| Request | Independent HTTP check | Browser result |
| --- | --- | --- |
| [location-index.json](https://laufwetter.de/api/location-index.json) | 200, array of 180 title/lat/lon/url records | 200, readable |
| [Hamburg.json](https://laufwetter.de/api/Hamburg.json) | 200, HAMBURG INNENSTADT, P0489, 53.55° N, 9.98° E, 8 m, Europe/Berlin | 200, readable |

The release check on 26 December retrieved real forecasts directly from Laufwetter for all 180 reviewed stations. The Hamburg issue at 05:00 UTC contained 240 samples from 06:00 UTC to 5 January 2027 at 05:00 UTC. That particular issue was usable for recommendations until 17:00 UTC on 26 December. The forecast horizon and the freshness deadline are distinct.

If the live sources fail or are stale, the browser checks the saved station and the selected local file in `docs/weather/`. **Wetterdaten selbst aktualisieren** accepts the linked station JSON or a matching pair of local `index.json` and `points.bin` files from Laufwetter’s `api/points/` folder. The latter also works from `file://` when CORS excludes the local origin. The browser reads only the selected slices and can reuse the archive in the open tab. Imports require a current issue time. Reloading the page cannot refresh an expired issue.

The live client updates independently of static releases. To refresh the optional offline forecasts, regenerate and republish the changed station files. Run this optional release step with Node 20 or newer. It reads the live index, validates the stations and writes only the five weather fields used by the app along with their timestamps and station metadata. There is no scheduled refresh or server component.

```sh
node tools/update-weather.cjs --catalog
# To refresh individual stations instead
node tools/update-weather.cjs hamburg berlin
```

When changing the published origin, check its CORS permissions with `node tests/cors.cjs https://your-site.example/` after any change. Expect readable JSON for the named station, the point index and three validated partial responses for the Pinneberg test coordinates. No proxy or opaque responses are used. Synthetic weather is restricted to tests outside the publishable root.

## Observer, forecast and scoring

- A URL such as `index.html?ort=hamburg&ziel=jupiter` selects a city and profile. Share adds `zeit`, the slot start in Unix milliseconds. The city key comes from the indexed filename. Explicit choices take precedence over a saved town, then Hamburg. The default profile prefers Jupiter if a geometric window remains, then Venus, Saturn, Mars, the Moon, stars and Mercury.
- All nine city pages and twelve park pages start with stars unless a target is specified. Each park guide identifies the observing site and its nearest regional backup station. The city guides give the uninterrupted stretch of nights without astronomical darkness around the June solstice, as in [Hamburg](docs/orte/hamburg.html#guide), or the short dark interval on the June example night, as in [Vienna](docs/orte/wien.html#guide). The live answer on city and park pages and the [stars page](docs/objekte/sterne.html) uses the Sun’s −18° crossings. Bright stars can be visible during twilight. The star ranking starts at −12°. Moonlight and forecast follow the chart hour. When the forecast expires, the astronomical times remain visible.
- Planet and [Moon](docs/objekte/mond.html) pages give the position at the chart hour, with phase and illumination for the Moon. [Jupiter](docs/objekte/jupiter.html) prefers a suitable evening hour and shows the best hour of the whole night separately if it differs. The other targets use the full local night, including morning visibility for [Mercury](docs/objekte/merkur.html) and [Venus](docs/objekte/venus.html). An explicitly shared or selected hour stays selected through station and target changes within the planning period. Switching targets hides the original guide until the visitor returns to that target.
- On city and park pages a conflicting `ort` or a change of station opens the corresponding place document, falling back to `index.html?ort=…` for stations without one. The footer links identify published places. A shared chart hour and target travel with the selection. Manual coordinates switch to the general view in memory so they never enter the address.
- The regional station catalog supports existing URLs, site generation and weather fallback. Search hits use the full point index. Sky positions use the selected observer’s coordinates and elevation. Private coordinates take their timezone from the closest available forecast point. Without a point within 50 km the sky uses UTC and weather ranking is disabled. Share links use a public place or the selected park key. Favourites, selected town, display preferences and the named station cache use local storage if available.
- `docs/js/laufwetter.js` contains the API base, 50 km radius and expiry thresholds. Data expire after 12 hours from issue, or 3 hours from retrieval without an issue. The app checks again on resume and at minute intervals. A fresh cache can be used if the network fails. Unknown inputs, time gaps and out-of-range hours cannot earn a weather recommendation.
- The adapter reads the raw [Laufwetter export](https://github.com/Orbiter/laufwetter/blob/main/export_forecast.py) according to its [MOSMIX field documentation](https://github.com/Orbiter/laufwetter/blob/main/README_DWD_MOSMIX.md). Cloud uses both N endpoints or both Neff endpoints. RR1c comes from the end of the hour. Temperature and wind come from the start. All joins use UTC.
- `time.js` walks local noon boundaries using the observer's zone. The grid shows 16:00 through the 08:00 slot, with the full noon-to-noon interval in the slider and table. Left and right arrows move one absolute hour. A summary of the night follows the page heading. With no suitable hour, the page explains the limiting factor. When the target stays too low, it shows the highest sampled altitude during dark hours and selects that same instant on the chart. The clock, chart and explanation follow the selected hour's midpoint.
- The hourly strip uses four cloud symbols. Up to 12.5% is clear, up to 50% is partly cloudy, below 85% is cloudy, and 85% or more is overcast. These are display bands only. Blue strokes indicate precipitation and a dash indicates missing cloud data. The selected hour, tooltips, accessible names and table retain numeric values.
- `ephemeris.js` caches topocentric positions with normal refraction for display and geometric solar altitude for twilight. Rise and set assume an unobstructed horizon. Missing crossings remain absent. Star positions use J2000 directions rotated to the local horizon, without proper motion. The dial faces overhead, with east on the left. The separate arrow uses north clockwise.
- `ranking.js` implements the three geometry factors and weather vetoes in [the brief](Sternenwetter.md). The score is a heuristic. Full future hours at 60 or above form favourable runs, ordered by average, duration and earliest start. The same ordering applies to marginal hours from 35 when no favourable run exists. Without weather the app reports geometric visibility only.
- The calendar export uses UTC and includes a 15-minute `VALARM` reminder in every `.ics` event. Single-event buttons in the night guide, sky calendar and event pages open a dialog with a direct Google Calendar link (`action=TEMPLATE`, opening the Google Calendar app on Android with only title, UTC interval, description and station name) alongside the `.ics` file download. At a recommended peak it saves the whole recommended window. An individually selected hour can be saved when eligible. Weather vetoes disable the button. Print produces a one-page night card. Night mode uses dim red light. The map can go full screen with a CSS fallback.

## Observation map and calendar facets

Open **Beobachtungskarte** below the night strip or in a calendar result. The map opens on **Wolken**, followed by **Sicht**, **Licht** and **Karte**. **Ort übernehmen** keeps the selected layer. **Sicht am Platz → Karte & Profil** opens the editor. The ground map has east on the right. **Auf der Sternenkarte zeigen** draws a sky view at the same instant, with east on the left. The time slider, weather symbols, viewing direction and local horizon share one UTC instant. A light mark on the timeline means a provisional plan, a tall green mark means weather and geometry coincide. The night strip samples hour midpoints. The independent night plot checks five-minute steps. Event tracks follow their own contact, orbit or ephemeris data.

- **Eigener Horizont & Bortle** supports a personal Bortle estimate, eye height, and azimuth sectors including north-crossing arcs. An added obstruction can rule out a view. A measured skyline can establish clearance and overrides the model within its sector. Use 0° to 360° for a full survey. **Im Browser speichern** stores coordinates, elevation and settings under `stern.profiles` on this device. **Löschen** clears that site's profile. Edits otherwise live only in the open page.
- Opening the panel loads the vendored [MapLibre GL JS 5.24.2](docs/vendor/maplibre/LICENSE.txt) renderer and fetches regional vector tiles and glyphs from [OpenFreeMap](https://openfreemap.org/) using [OpenMapTiles](https://openmaptiles.org/) and [OpenStreetMap data](https://www.openstreetmap.org/copyright). The interactive map needs WebGL 2 and a network connection. Manual profiles and sky calculations work offline. A is the starting place. Drag or zoom to explore and tap a point to check it. **Hier prüfen** selects the center of the panned map. The crosshair restores the initial extent.
- **Sicht** estimates suitability on a Mercator grid within 10, 25 or 50 km. It checks the sky position, local terrain in the target direction (12 directions for wide fields), darkness for faint targets and local weather. Up to 12 points are queried per area with three simultaneous lookups. The grid blends up to three of those points per cell within 50 km. Selecting a pin repeats the search against the complete index. Forecast values apply to a station area. Small cloud gaps and local obstacles cannot be resolved by the grid. Red through green indicates suitability with current forecast data. Violet through blue indicates planning without weather, including dates beyond the forecast. Missing terrain or required light data leaves gaps. **Licht** isolates artificial zenith brightness. **Karte** hides the overlay.
- In **Nachtübersicht**, **Wolkenfilm** opens the cloud layer for the selected place, target and hour. Calendar results offer **Wolkenlage prüfen** when a local viewing interval is underway or starts within two hours. This includes filtered passes and observations with poor or missing forecasts. The shortcut keeps the event’s planned time and filters. **Zurück** returns to the originating result.
- **Wolken** shows the newest complete satellite image while loading up to two hours of history. Each time the layer opens, playback starts automatically at the oldest available scan, even with reduced motion enabled. A single scan stays visible as a still. Playback draws nine one-minute intermediate images between consecutive ten-minute scans. The timeline, caption and comparison use the selected site's local time, including daylight saving changes, with UTC as the fallback for an unknown zone. The caption marks calculated images as **Berechnetes Zwischenbild**. Pausing or dragging selects the nearest original scan and shows its age. The arrow keys step between actual scans. **Zum neuesten Bild** pauses on the last complete scan. The observation plan, weather rankings and exports use their own clock and remain unchanged.
- The [cloud comparison](docs/js/cloud-comparison.js) follows the selected pin and the last original scan shown, including while intermediate images play. It uses the local MOSMIX total cloud cover (`N`) for that instant in UTC. Between hours, ≈ marks linear interpolation across two adjacent values of the same field. A stale forecast, a later issue or a missing value leaves the forecast unavailable. With no issue time, retrieval must predate or match the scan. Effective cover (`Neff`) is labelled separately and gets no verdict.
- The satellite column describes a 10 km radius around the pin using the loaded [Laufwetter image](https://github.com/Orbiter/laufwetter/blob/main/cloud_render.py). Cloud edges are smoothed and the texture affects opacity. The app therefore reports broad patterns only. At least 80% transparent pixels indicate a largely open area. At least 80% with alpha ≥ 80/255 indicate extensive clouds. A mixture needs at least 10% of each. Other patterns, incomplete coverage and a nearest point outside the circle get no verdict. A largely open area against a forecast above 50%, or extensive clouds against one below 50%, triggers a difference notice. This comparison cannot establish visibility along a particular line of sight.
- The [cloud layer](docs/js/observation-clouds.js) reads [Laufwetter’s index](https://laufwetter.de/clouds/latest.json) on selection and checks it every ten minutes while active. Each frame combines up to 12 transparent DWD CTHin and EUMETSAT Meteosat FCI tiles from a single scan. Playback skips incomplete scans and marks gaps between frames on the timeline. Zoom in if the area is too large. The browser reuses decoded frames for the current area and stops playback when the layer closes.
- The layer loads [CloudFilm](docs/vendor/cloud-film.js) locally on first use. To update it, copy `../laufwetter/cinder-superhero/js/cloud-film.js` unchanged into `docs/vendor/`. `CloudFilm.loadFrames` assembles scans for the MapLibre viewport. `CloudFilm.createPlayer` works in UTC milliseconds. Sternenwetter formats its own controls in the observation site's zone. Only the standalone `CloudFilm.mount` widget requires a `timeZone` option. CloudFilm searches for motion in two stages up to 80 pixels per axis and blends linearly when the match is uncertain. Gaps and the loop boundary never generate intermediate images.
- Playback history ends at the newest published scan. The age check uses the newest complete image for the viewport. After one hour a warning appears. After two hours the layer hides the whole sequence, including any cached frames. When the index is empty or unreachable the app checks again after a minute. **Wolkenbilder erneut laden** retries immediately.
- The map, terrain and brightness providers can see the IP address and approximate area from the requested tiles. Laufwetter receives station filenames or byte-range requests and, when **Wolken** is selected, regional cloud tile requests. Precise coordinates and local profiles stay on the device. Panning, changing the radius or selecting a distant point can fetch additional tiles. **So liest du die Karte → Daten aktualisieren** retries missing layers. Select **Wolken** again to retry just the satellite image.
- **Freie Sicht** requires all necessary objects to clear the local horizon with the chosen margin. An unknown direction cannot pass. All-sky targets show the unobstructed fraction when a complete horizon exists. **Hier gut geeignet** and **Dunklerer Ort hilft** concern artificial sky brightness only. Moon, twilight, weather and local visibility are evaluated separately. A broken ISS pass keeps its identity and gets separate UTC calendar entries per usable interval. Distant times keep their provisional status.
- Enter a second location or tap the map. **Gute Plätze finden** ranks the visibility cells, then checks up to three separated areas with local horizons and a separate point forecast per place. The same-time view uses the same UTC instant. **Beste Zeit je Ort** searches the displayed period at each site. **Ort übernehmen** applies the preview. **Zurück zu A** restores the original position and time. Suggestions do not verify access, roads, land ownership or nearby obstacles.

[David Lorenz's 2025 atlas](https://djlorenz.github.io/astronomy/lp/index.html) models zenith brightness. [The atlas viewer](https://djlorenz.github.io/astronomy/lp/overlay/dark.html) uses 5° tiles with 600 × 600 cells. The app decodes numeric data into mag/arcsec². The four display bands use thresholds 21.69, 20.49 and 18.94. A 3 × 3 neighbourhood check flags changes across the recommendation threshold. A Bortle class is only shown when supplied by the observer. [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) provide [Terrarium heights](https://github.com/tilezen/joerd/blob/master/docs/formats.md). See [terrain attribution](docs/vendor/terrain-credits.txt) and the [implementation and checks](konzepte/Implementierungsplan.md). The static site contains the decoders and credits. It ships no original regional data, third-party key or server code.

## Reading the map on a phone

The bottom navigation jumps to the overview, sky map, night strip or calendar. **Wo bin ich?** shows a side view of the sky at the selected place and time. The observer stands below the zenith. The direction arrow under the map uses the same overhead orientation as the dial, with east on the left. The device does not use a compass sensor. On touch devices the map can fill the browser viewport and stays open when the device rotates. Swipe the night strip horizontally to change the visible hours. Tap a cell to update its weather details, map and time together.

## Rare events and source updates

Under **Was möchtest du beobachten?**, the first row switches the map and night strip between stars, Moon, planets and the ISS. The second row opens local calendar results for satellites, comets, meteor showers or lunar eclipses. **Mehr** expands the other categories inline. These shortcuts retain location, time, altitude and direction, clear any search text and calendar dates, and start with automatic weather selection. **Ziel wechseln** returns to the picker.

Open the **Kalender** link, or choose **Himmelskalender** in the menu on a phone. Choose a location, category, year and month, or search for a name such as Plejaden, Ganymed or Apophis. Use **Seltene Ereignisse** to find close approaches, selected comet returns, planetary transits, close planetary encounters, possible meteor outbursts and locally total or annular solar eclipses. Named shortcuts keep your time, altitude and direction settings. **Alle anzeigen** clears all filters. A link such as `index.html?ort=berlin&ereignis=Apophis#special` starts with a search. The first page contains up to 18 results. Each click on **Weitere Ereignisse** adds up to 24 more.

Month pages open **Alle Ereignisse** for the selected period, for example [August 2027](docs/index.html?jahr=2027&monat=08#special). The calendar accepts a supported year and a month from 1 to 12 together. Topic links use `kategorie=mutual` for Jupiter’s moons, `lunar` or `solar` for eclipses and `meteor` for meteor showers. The [link reader](docs/js/event-links.js) ignores invalid or duplicate values. Shared occurrences take priority. These views use the existing calendar and stay out of the sitemap.

The initial view **Mit Wetterfenster** uses fresh, complete Laufwetter data. With no recommendation the calendar switches to **Astronomisch sichtbar** or, if no local observation is possible, **Alle Ereignisse**. A message explains the fallback. When the forecast is available, a local time before its first sample or at or after its last sample is outside the forecast. A gap within this interval has its own status. With no current forecast, the calendar uses a 14-day planning horizon to distinguish distant events from temporary data problems.

Weather filters keep locally observable events outside the forecast in a separate group after the assessed matches. These entries show a clock and an astronomical planning time. The three weather counts and **Wetterfenster speichern** cover assessed matches only. Use **Nur diese** in the clock row to review and export the provisional plans separately. If all local times lie outside the forecast, the calendar shows a planning notice in place of the three ratings.

- **Klarer Himmel** selects good times with at most 12.5% cloud cover, using the same threshold as the clear sky icon. It searches other samples when the best overall time fails that test.
- **Wolkenlücken** includes good and marginal observations. This is the default.
- **Alle Wetterlagen** includes blocked events with valid forecasts. A blocked event cannot be exported.

**Sternenwetter** shows the local forecast horizon, the next opportunity and three selectable counts for the current search. Each event or pass counts once, according to its best assessed time. Visible samples are scored in their containing UTC hour using cloud cover, precipitation, altitude, distance from the astronomical optimum and Moon interference for meteors. Tap a forecast hour for details. The outline marks the chosen hour. A grey bar means no matching time or incomplete data. A thin white line identifies the period of a fixed event. Satellite passes and mutual phenomena of Jupiter’s moons keep their scheduled times.

Individual calendar buttons download one local event. **Termine speichern** exports all eligible entries matching the filters, including those beyond the first page. Export times are UTC. A weather window contains consecutive samples of the selected quality. The calendar exports that interval with the best local time in the description. An isolated recommendation uses a reminder of up to 30 minutes within the assessed hour. A satellite pass uses its sampled interval. A provisional solar eclipse uses local contacts.

The calendar sidebar contains the location picker, search, filters and shortcuts. The results appear on the right. On screens up to 760 px wide, the controls sit above the results. Tap the match count to jump to the list and **Zu den Filtern** to go back.

**Uhrzeit** sets a daily time range in 15-minute steps from local noon to the following noon. The start is included and the end is excluded. Use the arc to set the altitude above the horizon and tap one or more of the eight 45° compass sectors to select directions. Tap the centre for all directions. The results update when you release a slider, press a slider key or choose a direction. **Zeit, Höhe und Azimut zurücksetzen** clears only these three limits. When any of these filters is active, an event needs a local observation time that satisfies all selected limits at once. The calendar checks sampled sky positions before ranking the remaining times by weather and visibility. Very short windows between samples can be missed. Exports use the same recommendations as the list.

### Satellite catalog and local passes

Choose **Satelliten** in the observation picker. **Helle Ziele** loads CelesTrak’s VISUAL selection. Toggle **Auch Raketenstufen** for rocket bodies. **Alle** searches the loaded collections. Its two download buttons add the ACTIVE orbits (about 3 MB) and the SATCAT index (about 7 MB). SATCAT includes historical objects, docked components and objects without publicly available orbital elements. Only valid independent orbits can produce predictions. The group menu loads individual CelesTrak sets on demand.

- **Katalog** searches locally by name, alias, NORAD number or international designator. Selecting a number or launch lookup sends only the validated identifier to CelesTrak. The browser joins objects by number. An official, recent direct GP solution takes priority over an equally recent imported solution. Inconsistent identities or conflicting elements are withheld.
- **Quellen, AMSAT & Import** links to [AMSAT TLE](https://www.amsat.org/amsat/ftp/keps/current/nasabare.txt) and [GP-JSON](https://orbdata.amsat.org/gpdata/AMSAT-GeneralPerturbations.json). The direct calls depend on CORS. If blocked, save the linked file and select it locally. CSV, GP JSON and checksummed two- or three-line TLE files are read in this tab, up to 24 MiB. Prefer GP for six-digit identifiers. Each file format has its own import slot.
- **Gemerkt** stores IDs locally. The mixed calendar also uses the saved orbits for the next local night. This does not trigger a catalog request at startup. The browser caches the current and previous validated source snapshots in IndexedDB and falls back to tab memory. Minimum refresh intervals are two hours for GP, twelve hours for AMSAT and one day for SATCAT. Clearing the snapshots and clearing the favorites are separate actions.
- **Überflüge** uses the observer's coordinates and elevation, local noon boundaries, the Sun at or below −6°, full illumination in the shadow model and altitude at least 10°. The orbital epoch controls the planning horizon. Typical elements are used for up to 72 hours, recently launched objects known from SATCAT and fast-changing elements for 24 hours. The dedicated ISS rules are below. These are conservative product limits. True brightness depends on attitude and surface properties.
- The large search starts with up to 90 dark minutes. Choose an entire night or another upcoming night explicitly. A local worker propagates candidate arcs with SGP4 in 10-second samples, refining transitions to one second. A conservative low-orbit test skips distant blocks and can be disabled in the source section. Local files and pages without worker support yield between batches. Changing the horizon, weather or directional filters reuses the computed arcs. The map follows the same orbit at other sites.
- Results count a pass once. A blocked middle can produce several separate calendar entries. Constellation summaries group individual passes by ten-minute time slots. They provide no evidence of a Sky Train. Use **Starlink · Sky Trains** for the separate launch-specific checks.

See [Satelliten](konzepte/Satelliten.md) for the selection rules, sources and measurements. Satellite catalogs and local predictions are excluded from the static release data.

### ISS passes

Selecting **ISS** opens the next matching pass in the [night overview](docs/index.html?ziel=iss#nights). The ISS icon marks each hour the pass overlaps. The label shows the actual start and end in local time, while clouds and precipitation apply to the whole hour. **Überflüge & Filter** opens the calendar. The night overview, sky chart, share button and calendar export use the same filtered passes.

The [ISS page](docs/objekte/iss.html#special) carries `data-calendar="iss"`. The calendar and the shared-pass reader use this marker when opening the file from disk or when the host serves it at either `objekte/iss.html` or `objekte/iss`. Internal links keep the relative filename. The sitemap and copied links use the public address with `.html`. A shared pass takes precedence over the page default and any separate station query.

The calendar opens with the first matching ISS pass, the observer's local time, direction, altitude, weather, active filters, orbit epoch and prediction limit. Missing orbital data can be retried. A shared pass that cannot be confirmed stays empty until the visitor chooses **Weitere Überflüge**. The [browser tests](tests/share-results.cjs) exercise these cases with a fixed orbit. The observing guide also works with JavaScript disabled.

Selecting the ISS or searching for ISS or Raumstation requests [CelesTrak GP elements](https://celestrak.org/NORAD/documentation/gp-data-formats.php) for NORAD 25544. Only the orbit is fetched. The browser reuses a successful download for two hours in line with [CelesTrak's usage policy](https://celestrak.org/usage-policy.php). It can fall back to a cached orbit with an epoch at most three days old. Missing or expired data produces an explicit status. The station is included in the mixed list after being requested.

The bundled satellite.js propagator calculates passes up to seven days after the orbit epoch. The app probes every minute and samples candidate arcs every ten seconds. It keeps illuminated portions with ISS altitude at least 10° and geometric solar altitude at most −6°. The highest matching sample determines the observation time. Local filters narrow the actual pass. Weather cannot move it to a different orbit. Recheck on the day, especially after manoeuvres. The test fixture in `tests/iss.json` is a CelesTrak GP record from 27 December 2026.

### Spaceflight and livestreams

Choose **Mehr → Raumfahrt & Livestreams** or the matching calendar category. The browser requests four public feeds only when this view is selected. It sends no search terms or location to the providers. It reuses results in memory for 20 minutes, reports missing feeds and lets you retry them separately.

- [The Space Devs](https://thespacedevs.com/llapi) supplies the first 30 upcoming launches and 30 upcoming mission events from Launch Library 2. Only future entries with at least day precision are shown. Day-only entries retain their UTC date. Exact times, approximate hours and webcast start times use the selected location's timezone. Webcast slots more than 12 hours from the event may predate a schedule change and are omitted from the time display.
- [Everyday Astronaut](https://everydayastronaut.com/launches/) uses the same launch database. The browser matches its next-launch countdown to the mission, keeping the Launch Library time. A standalone countdown is labelled provisional.
- [The Virtual Telescope Project](https://www.virtualtelescope.eu/upcoming-events/) adds upcoming online observations with an explicit UTC time. Both WordPress feeds rely on public page fragments. Changes to markup or CORS can interrupt them.

Search for **Livestream** to show only entries with a stream link, or enter a broadcaster name. Online events have no local sky position, weather rating or observation export. Use **ISS** and **Starlink** for actual pass predictions. **Quellen & Kanäle** also lists channels and specialist sites for manual research. The build reads the [registry](events/sources.json) to generate the in-app links and [source list](events/LINKS.md). Only entries with a `feed` in the spaceflight section trigger browser requests. The release importer does not store these schedules.

### Live event search

Opening the calendar triggers two browser requests to Datastro. Choosing a year searches that UTC year. With **Alle Jahre**, the live search covers 365 days starting today (UTC), alongside the complete bundled calendar. The browser keeps up to four live search periods in memory. Changes to time, altitude, azimuth, weather, place or free text reuse the current results. The providers receive no observer coordinates, location names or search text. The bundled calendar remains usable if either service fails.

- [Datastro’s IAU catalog](https://www.datastro.eu/explore/dataset/list-of-iau-approved-star-names-as-of-24112016/) supplies star names, HR identifiers and J2000 coordinates under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The browser searches for geocentric approaches within 1° of named stars up to magnitude 3.5 by the Moon and seven other planets, requiring at least 12° solar elongation. The [NASA solar eclipse catalog on Datastro](https://www.datastro.eu/explore/dataset/five-millennium-catalog-of-solar-eclipses0/) adds Saros numbers to matching eclipses through 2100. Try `Datastro`, `Saros 136` or `Mars HR4825` with 2029 selected for the last example.
- To use the [Telescopius calendar API](https://api.telescopius.com/), open **Datastro & Telescopius** in the sidebar. Create a browser key in your Telescopius settings, allowing exactly the displayed site origin. For GitHub Pages this is normally `https://<account>.github.io` without the repository path. Use HTTPS or localhost. Keep server keys private. The app sends the key solely in the Authorization header of requests to `https://api.telescopius.com/v2.3/events/calendar`. Disconnect or reload to clear the in-memory key. The date-range endpoint accepts at most 365 days, so leap years require two requests. Check the [API terms](https://telescopius.com/terms-and-conditions#api) for attribution and commercial use. Search for `Telescopius` to see matched events.
- [The browser adapter](docs/js/live-events.js) combines conjunctions, lunar occultation candidates, elongations, oppositions, eclipses and supported meteor showers with the bundled data. It preserves existing event IDs when the providers describe the same encounter. The ordinary local visibility, weather, filter and calendar export logic also runs for live hits. The live sources are independent of the release importer. Neither API results nor keys are written to the static files.

### Refresh the static files

Run this release command from the project root with Node 20 or newer. It reads the [source registry](events/sources.json) anew, fetches the listed archives and data feeds, expands year, launch and small-body queries, then runs the offline page builder. No server, npm installation or browser API key is needed.

```sh
node tools/update-events.cjs
node --test tests/core.cjs tests/events.cjs tests/observation.cjs tests/satellites.cjs tests/pilot-windows.cjs tests/event-paths.cjs tests/event-status.cjs tests/build-events.cjs tests/event-runtime.cjs
```

The [clickable source report](events/LINKS.md) records every concrete URL, retrieval time and result. Review failures, counts and changes to [the global catalog](events/catalog.json) before publishing the refreshed `docs/` directory. The regular `node tools/build.cjs` command only rebuilds from that catalog, so offline builds are reproducible. To change the canonical URL, set SITE_URL for the refresh command as well.

The event maintenance schedule never contacts the astronomy providers. Refresh the release data near launches and again after deployment of the satellites. Check provider request limits before repeating the import. The importer issues JPL requests sequentially. A stale static release stops producing Starlink passes after the element validity window. Calendar files are snapshots, so already imported appointments cannot track later changes automatically.

The release registry has one key per static feed or query template. Edit URLs in that registry. New formats need a corresponding parser in [the main importer](tools/update-events.cjs) or [the additional adapters](tools/extra-events.cjs) and tests. Annual sources cover the current year through three years ahead, with up to 35 days of recent history. The [long-range importer](tools/long-events.cjs) runs on every release and extends specific categories through 2100, with selected returns and transits through 2126. These are selection limits. Launch schedules, annual phenomena and new discoveries cannot be projected that far. Availability varies by provider. Stable IDs merge duplicate event records and launch revisions. Failed source checks are recorded, and retained unverified events cannot supply local recommendations. A complete failure leaves the prior catalog intact. Current data only goes to the static host on the next publication.

### What gets stored

Each record has an ID, kind, UTC reference date or instant, source keys and update timestamp. Date-only comet predictions use midnight UTC as a marker. For selected long-term returns the importer interpolates the negative-to-positive crossing of daily heliocentric radial velocity from JPL Horizons quantity 19. Only the approximate date is presented for perihelion. Positions are Earth-centered, never tied to a city. The browser uses [sky-events.js](docs/js/sky-events.js) and the selected observer to derive local times, directions and heights. Weather is not extrapolated to future months. The derived calendar is not a forecast of clear skies.

- **Starlink** uses [Launch Library 2](https://ll.thespacedevs.com/docs/) planned and successful launches, [CelesTrak prelaunch information](https://celestrak.org/NORAD/elements/supplemental/) and [SpaceX supplemental data by launch designator](https://celestrak.org/NORAD/documentation/sup-gp-queries.php). Prelaunch state vectors cannot generate a visible train. After launch the importer requests separate SpaceX-E records. The browser runs SGP4 using [satellite.js 6.0.1](https://registry.npmjs.org/satellite.js/-/satellite.js-6.0.1.tgz), MIT, [licence](docs/vendor/SATELLITE-LICENSE.md). A candidate needs at least three sunlit satellites from the same launch, angular distances of 0.1° to 12° between each pair, elevations of at least 15° and the Sun at or below −6° in consecutive 20-second samples. The search ends at seven days after launch or when fewer than three orbital epochs are within 24 hours. Attitude, orbit changes and brightness can prevent a sighting. The angular grouping is a heuristic and cannot guarantee a straight line.
- **Comets and asteroids** combine [visual comet predictions](https://astro.vanbuitenen.nl/comets), [MPC elements](https://www.minorplanetcenter.net/iau/MPCORB/CometEls.txt), [JPL close approaches](https://ssd-api.jpl.nasa.gov/doc/cad.html) and [Horizons](https://ssd-api.jpl.nasa.gov/doc/horizons.html). The importer considers visual forecast entries with perihelion magnitude at most 13, comets approaching within 0.5 au over the annual calendar and those approaching within 0.1 au thereafter. Asteroid selections combine distance in au and maximum absolute magnitude H at four thresholds (0.005, 22), (0.02, 18), (0.1, 15) and (0.25, 12). The importer merges overlapping selections by designation and encounter date. It retains distinct returns and fetches their positions separately. CAD distances refer to Earth's centre. For [Apophis in 2029](https://science.nasa.gov/solar-system/asteroids/apophis-facts/) the description quotes the rounded height above the surface. Horizons samples are [Unix milliseconds, apparent RA degrees, declination degrees, distance au, solar elongation degrees, estimated magnitude or null]. The release also checks periodic comets identified in the annual calendars. The browser interpolates between six-hour comet samples and uses ten-minute asteroid samples (two minutes inside 0.001 au), corrects for observer parallax and applies normal refraction. Local searches require altitude ≥10°, solar altitude ≤−12° and solar elongation ≥25°. These are approximate finder positions. Uncertain brightness, a changed orbit or discovery of a new comet can materially change the result.
- **Planetary transits** use NASA’s [Mercury](https://eclipse.gsfc.nasa.gov/transit/catalog/MercuryCatalog.html) and [Venus](https://eclipse.gsfc.nasa.gov/transit/catalog/VenusCatalog.html) tables. Astronomy Engine supplies geocentric phases for each matching day. The browser samples every minute from 30 minutes before first contact until 30 minutes after last contact. It requires the Sun's centre above the geometric horizon and overlap of the two apparent topocentric disks. The proposed time minimizes angular separation during visible minutes. Provisional exports use the continuous visible interval around that time.
- **Long-range planet pairs** use daily Earth-centred Horizons positions for Mercury through Saturn, excluding Earth. Astronomy Engine refines candidate minima to within a 30-second search interval. Keep Jupiter–Saturn encounters and other pairs within 0.25° at least 12° away from the Sun. Local darkness and elevation requirements still apply.
- **Eclipses** use NASA solar and lunar decade tables through 2100 with matching UTC peaks and local geometry calculated by Astronomy Engine. Eclipse Predictions by Fred Espenak, NASA's GSFC. See [NASA solar viewing safety](https://science.nasa.gov/eclipses/safety/).
- **Planetary, stellar and cluster encounters** use [the annual UTC almanacs](https://www.astropixels.com/almanac/almanac21/almanac2027gmt.html) and additional candidates from [In-The-Sky.org](https://in-the-sky.org/newscalyear.php?year=2027). Sky Event Almanacs Courtesy of Fred Espenak, www.AstroPixels.com. Check the [attribution and non-commercial redistribution conditions](https://in-the-sky.org/about.php#copyright) of © Dominic Ford before publication. Source descriptions, diagrams and observing locations are excluded. The release merges matching pairs within a day. Jupiter, Saturn, Mars, Uranus and Neptune oppositions, Venus brightness peaks, and greatest elongations use the observer’s local sky. The search spans ±8 hours for Moon encounters and ±20 hours for other pairs. Local angular distances must stay within 4° for pairs and 6° for triples. The Pleiades use Alcyone as a reference. Other bright stars use HIP identifiers from HYG. M44 uses an approximate [cluster centre](https://simbad.harvard.edu/simbad/sim-id?Ident=M+44). A planet or star passing very close to the Moon may be occulted somewhere. No local occultation contacts are inferred. Samples within 0.3° of the Moon’s centre are excluded.
- **Jupiter’s moons** use the [2026–27 IOTA/ES selection](https://www.iota-es.de/phemu2026-2027.html) by Niko Wünsche, with predictions by the Service-Espace, Laboratoire Temps Espace, Observatoire de Paris. The source selection is incomplete outside Central Europe. The catalog retains only the global UTC contact, duration, moon identifiers, event type and estimated flux drop. It discards the original site’s altitude and Moon data. The browser checks Jupiter at the start of the remaining interval, with altitude ≥10° and Sun ≤−6°. The calendar export keeps the end of the actual phenomenon. No midpoint is claimed to be maximum dimming.
- **Minor planets near opposition** combine annual candidates and [bright asteroids](https://astro.vanbuitenen.nl/asteroids) with JPL Horizons. The local search spans three days on either side at hourly steps. The input date is approximate. At least one sample must have solar elongation above 130° and predicted magnitude ≤11. Independent sources for the same object within ten days are merged. Distinct returns retain their own ephemerides.
- **Exceptional full moons** use [NASA’s UTC phase archive](https://eclipse.gsfc.nasa.gov/phase/phases2001.html). Astronomy Engine computes the distance for each full moon. Only the nearest and farthest of each year and the second full moon in a UTC month are selected.
- **Meteor showers and possible outbursts** use the annual almanacs and [IMO 2027, Table 5 and pages 3 and 17](https://www.imo.net/files/meteor-shower/cal2027.pdf). For 24 additional visual streams, solve for the approximate J2000 solar longitude each year and use the listed radiant. Dates in subsequent years are planning estimates. A digest check on the downloaded reference prevents silently applying a changed table. When updating this reference, review the numerical parameters and one-off predictions before updating the digest. The two 2027 dust-trail candidates are never repeated in later years. Their local samples are restricted to ±90 minutes for 252P/LINEAR and ±30 minutes for the Leonid trail around either published model time. All meteor observations require darkness and account for radiant height and moonlight.

### Reserved event addresses

The [publication registry](events/published.json) reserves paths relative to `docs/`. Each occurrence has a permanent `id`. Recurrences such as the two Perseid years share a `seriesId` and have different IDs. The first entry in `catalogIds` is the current binding. Earlier IDs and `previousPaths` stay reserved. The archive keeps the title, reference date or instant and source links independently of the rolling catalog.

Run `node tools/event-paths.cjs` to list the reservations and their current status. The regular build also reports unresolved entries while they are still relevant. Both operations leave the registry unchanged. Check a replacement against its sources and observation windows before applying it.

To register an event or confirm a correction, save a JSON array of changes and run `node tools/event-paths.cjs --apply changes.json`. This example rechecks the existing 2027 Perseids reservation.

```json
[
  { "id": "sw-0002", "catalogId": "meteor-Perseid-2027-08-13", "seriesId": "perseiden", "slug": "perseiden", "title": "Perseiden" }
]
```

For a new occurrence use a new permanent ID, catalog ID, title and lowercase slug. The series ID is optional. For a corrected occurrence supply its existing permanent ID and the confirmed catalog ID. A change of catalog ID or reference time clears the old observation windows. Supply the reviewed `windows` array with the change to enable planning. The [pilot data](events/pilot-windows.json) shows the format. A correction within a Berlin calendar month keeps the path. A move to another month reserves the old address for a dated `noindex` notice linking directly to the new page.

### Static event previews

Run `node tools/build.cjs` to regenerate the site and sitemap in `docs/` with the current time. The [event generator](tools/build-events.cjs) renders the [event template](tools/event-template.html) from local data. The [August 2027 overview](docs/ereignisse/2027/08/index.html) links to the eclipse and Perseids. Local links include `index.html` for opening from disk. Canonical overview URLs end in a slash. A night crossing a Berlin month boundary appears in both months with the same detail URL.

Each command below prints the path to a separate temporary site. Open `ereignisse/2027/08/index.html` in that directory. The previews leave `docs/`, the source report and registry unchanged. The optional `SITE_URL` controls the origin and mount path as for a release.

```sh
node tools/build.cjs --preview
node tools/build.cjs --at 2027-08-02T10:23:14.428Z
node tools/build.cjs --at 2027-08-02T10:23:14.429Z
SITE_URL=https://example.org/sternenwetter/ node tools/build.cjs --at 2027-08-14T03:18:36.449Z
```

The two eclipse previews straddle the last contact by one millisecond. The eclipse moves into the archive and drops out of the sitemap. August stays listed until the final Perseids dawn in the last preview. Archive links lead to the next confirmed occurrence of that series when one exists, otherwise to the calendar.

Active detail pages carry `unavailable_after` with the end of the last window. Archived, moved and unconfirmed pages and overviews with no open confirmed occurrences carry `noindex` and stay out of the sitemap. Open tabs update at the stored deadlines. The HTML, sitemap and social metadata on the host still require a rebuild and publication at each transition.

### Event maintenance

The [event index](https://sternenwetter.de/ereignisse/) covers 19 occurrences in 16 Berlin calendar months under `/ereignisse/YYYY/MM/`. The [four pilot links](events/PILOTS.md) remain reserved.

| Occurrence | Permanent link |
| --- | --- |
| Solar eclipse, 2 August 2027 | [2027/08/sonnenfinsternis.html](https://sternenwetter.de/ereignisse/2027/08/sonnenfinsternis.html) |
| Perseids, August 2027 | [2027/08/perseiden.html](https://sternenwetter.de/ereignisse/2027/08/perseiden.html) |
| Perseids, August 2028 | [2028/08/perseiden.html](https://sternenwetter.de/ereignisse/2028/08/perseiden.html) |
| Apophis, 13 April 2029 | [2029/04/apophis.html](https://sternenwetter.de/ereignisse/2029/04/apophis.html) |

**Coverage after the pilot.** The 2027 and 2028 seasons each have Quadrantids, Lyrids, Perseids, Orionids, Leonids and Geminids. The eclipse selection includes the February 2027 penumbral eclipse, the January and July 2028 partial lunar eclipses, the December 2028 total lunar eclipse and the June 2030 solar eclipse. These are selected observing opportunities. Satellite passes and browser-only discoveries stay in the interactive calendar.

The eight [evergreen guides](tools/event-guides.cjs) use `/wissen/<seriesId>.html`. For example, [Perseids](docs/wissen/perseiden.html) and [lunar eclipses](docs/wissen/mondfinsternis.html) point to the earliest confirmed remaining observing window of their series. Each month links to its related guides, and individual occurrences link back to the guide under their sources. The static links work without scripts. An open guide also updates at deadlines and on returning to the tab. When the series has no confirmed upcoming or ongoing event the link opens the calendar for the corresponding topic. The guide keeps its own canonical URL and remains in the sitemap.

Run the [maintenance check](tools/maintain-events.cjs) from the project root. With no arguments it prints a JSON report, builds and [checks the whole site](tools/verify-site.cjs) offline and removes the temporary output. Use a fresh directory for `--stage`. Only `site/` is public. The sibling `report.json` stays outside the web root.

```sh
node tools/maintain-events.cjs
node tools/maintain-events.cjs --at 2027-08-02T10:23:14.429Z
work=$(mktemp -d)
node tools/maintain-events.cjs --stage "$work/candidate"
node tools/maintain-events.cjs --previous "$work/candidate/report.json" --at 2027-08-15T00:00:00Z
```

`months` lists open, moved, unconfirmed and archived addresses by Berlin calendar month. A moved address points to its current destination. `nextChangeAt` gives the earliest UTC transition. `missedChangeAt` identifies a deadline that passed since the previous report. The check goes straight to the state at the current clock. `overdueReviews` lists outstanding source checks. A preview cannot set `lastPublishedAt` or use a simulated clock to stage a release. The `changes` section compares each month with the previous release. A new path has `from: null`. Corrections list the changed fields, a move includes its destination, and an expired page has `to: "archived"`. An unchanged daily check retains the last published changes. `guides` maps permanent guides to their current destinations.

The optional local command `node tools/maintain-events.cjs --refresh` runs the [importer](tools/update-events.cjs) once before checking. A successful import updates `events/catalog.json` and `events/published.json`. Review the changes, run `node tools/build.cjs` to refresh the local copy and source report, and include the reviewed inputs in the next release. If all feeds fail, the maintenance command logs the outage and continues from the saved inputs. It can still retire pages and suspend overdue reviews. A corrupt or missing input stops the build.

**Automated publication is active on GitHub Pages.** The [first run](https://github.com/Orbiter/sternenwetter/actions/runs/52384908970) published the four pilots on 28 December 2026. The [workflow](.github/workflows/event-maintenance.yml) is gated by the repository variable `EVENT_PAGES_ENABLED`. Select [GitHub Actions as the Pages source](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages), allow the `github-pages` environment to deploy from `main` and allow the recording job to write the `event-releases` branch. Set the variable to `true` and run **Maintain event pages** on `main`. The workflow uses the canonical `https://sternenwetter.de/` by default.

- Pushes to `main` and manual runs check the entire site. Every ten minutes the schedule checks for a new revision, a due transition or 24 hours since the last successful check. [GitHub schedules](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule) can be delayed or dropped. A pending deadline stays due. Open browsers still enforce the recorded deadlines locally.
- The check validates registered links, page states, robots directives, social cards, local assets, scripts and sitemap entries together. It retries a rejected build once in an empty directory and reports broken paths. Only a changed, verified site goes to Pages as a single artifact. A failed build or deployment leaves the previous report in place for the next run.
- The [HTTP check](tools/check-event-release.cjs) compares the delivered pages, event directory, preview cards, sitemap and `robots.txt` with the exact files validated against the monthly report. This runs on the initial deployment, at each transition and on daily checks. Reports from releases before `robots.txt` was added lack its required checksum. The next verified deployment generates the updated report. The first scheduled transition in the expanded release is the start of the Quadrantid night at 16:23:51.987 UTC on 3 January 2027. At 06:29:02.445 UTC on 4 January, the 2027 page enters the archive and the [Quadrantids guide](docs/wissen/quadrantiden.html) points to January 2028.
- The [recording job](tools/event-release.cjs) saves `report.json` on `event-releases` after a successful deployment or an unchanged check. `checkedAt` records the check, while `lastPublishedAt` and `publishedRevision` track the last Pages acknowledgement. The first run has no previous publication. A failed recording job after deployment requires checking the Pages result before rerunning. The next check may repeat that upload.
- For recovery, fix the reported paths or restore the affected program files from a known good revision on top of current `main`. Keep the latest `events/`, dated JPEGs and `event-releases` history. Rebuild with the current clock. Use `node tools/event-release.cjs read > "$work/previous.json"` and `node tools/maintain-events.cjs --previous "$work/previous.json"` to check against the remote report. Missing or reassigned shared paths block the release. Publish the repair through the same workflow. Restoring old generated HTML would bring expired recommendations back.

To repeat the live checks, read the latest [release report](https://github.com/Orbiter/sternenwetter/blob/event-releases/report.json) from the Git remote. The browser test copies the 2028 Perseids link with Berlin, then copies the plain address. Both open in fresh sessions. The test captures the copy requests without modifying your clipboard.

```sh
work=$(mktemp -d)
node tools/event-release.cjs read > "$work/previous.json"
node tools/check-event-release.cjs "$work/previous.json"
node tests/released-events.cjs https://sternenwetter.de/
```

If a check fails after deployment, inspect the named URLs and the latest run of **Maintain event pages**. Its `event-report` artifact contains the expected checksums. The workflow retries propagation delays before failing. An unsuccessful check leaves the previous report on `event-releases`. Check that the source revision is current before retrying. Set `EVENT_PAGES_ENABLED` to `false` to pause automated publication while investigating.

### Sharing event pages

The [calendar](docs/js/event-calendar.js) links the headings of registered events to their dated documents. The build generates the [paths, titles and status inputs](docs/js/event-pages.js) from the current catalog ID for each occurrence. Every individual result has a share icon, including rows without an exportable time and individual flights inside a group. The main **Link teilen** button still shares the selected station, sky target and hour.

For a published occurrence in the calendar or on a [detail page](docs/ereignisse/2028/08/perseiden.html), **Teilen** uses the canonical web address, even from a downloaded site. **Mit Ort teilen** adds the public search coordinates and optional label, or a station or park key such as `?ort=berlin`. Manual coordinates share a nearby public station. The detail page highlights a matching comparison row and passes the location to the calendar. Private coordinates, calendar filters and observation time stay out of the link. Devices without native sharing get a copy dialog. If clipboard access fails, the link stays selected for manual copying.

For other results the [link rules](docs/js/event-links.js) distinguish a catalog occurrence from an observer-dependent passage. The [German overview](konzepte/Ereignislinks.md) describes the seven classes.

- An object or calendar link includes `typ`, `eintrag` and `zeit` (the UTC reference time in Unix milliseconds). An opposition of Jupiter opens its object page. A close encounter opens the calendar for the pair. Both show just the identified occurrence, independently of the current ranking. A missing entry leaves an explicit notice. **Weitere Ereignisse** returns to the list.
- A spaceflight link rechecks the published schedule by provider ID. Online observation and countdown feeds without a stable ID require an exact name and time. A recipient may need to enable an optional source for a live event. Credentials and remote webcast URLs stay out of the link.
- A local passage keeps the selected observing constraints in the fragment. Public search coordinates and an optional `name` go in the query string. Station and park keys stay in the fragment. The [ISS page](docs/objekte/iss.html) resolves the rounded UTC midpoint of the local arc above 10° with fresh orbital elements, allowing at most three minutes of drift. A satellite uses its NORAD number and a time on the arc. A train uses the launch ID and local pass time. These links request a fresh calculation and never store a prediction in the build. No private coordinates or horizon profile are shared.

### Search and sharing previews

The [metadata generator](tools/site-metadata.cjs) writes `WebSite` JSON-LD on the home page and `BreadcrumbList` wherever a visible page trail exists. It uses the same labels and destinations as the navigation. The annotations use canonical URLs while local navigation retains relative filenames. Weather, station details and transient errors use `data-nosnippet` in the affected parts of the interface. The introductory text and guides remain available for snippets.

City, object and guide documents share one [image per category](docs/vorschau/) with page-specific Open Graph titles, descriptions and URLs. Run `node tools/event-cards.cjs --topics` to regenerate only those three images. The [local examples](konzepte/seo/2026-12-29/vorschaukarten.png) use the actual page metadata. Sharing the current sky from a matching city or object page preserves that path with `ort`, `ziel` and `zeit`. A changed target on an object page falls back to the main app. Personal coordinates and forecasts stay out of preview metadata.

The HTML for dated documents contains the dated title, description, canonical URL and Open Graph tags without JavaScript. The 1200 × 630 JPEG cards live next to their event pages. Their filenames depend on the Berlin date and the title. Routine offline builds and archive transitions reuse these files.

After adding an occurrence, moving it, or changing the date or title, run the following in the Playwright and Chrome environment used for [browser checks](#verification). The [card renderer](tools/event-cards.cjs) uses a local [template](tools/event-card.html), logo and font. The normal build remains dependency-free.

```sh
node tools/event-cards.cjs
node tools/build.cjs
node --test tests/build-events.cjs
```

Include the generated JPEGs in the release. A missing matching card produces a build warning and leaves the image tags out until the card is rendered. The event page and its archive still build with the corrected date.

### Local event planning

On a confirmed [event page](docs/ereignisse/2027/08/perseiden.html), choose a location under **Deine Beobachtung**. A shared `lat` and `lon` pair takes priority, followed by an explicit `ort` key, the saved city and Hamburg. For older search links the page can look up the name in the live directory and request a new selection if necessary. Saved horizon settings apply only at the same location.

The [planner](docs/js/event-plan.js) uses the calendar’s local geometry, weather ranking and hourly display. It checks station weather within 14 days of the next window and can use a fresh saved or bundled forecast. Times beyond forecast coverage are astronomical planning times. A blocked weather rating prevents export. **Beobachtungskarte** opens the existing map for that occurrence and station, for example `index.html?ort=berlin&termin=sw-0003#obsPanel`. This opens the 2028 Perseids. The free-text search `?ereignis=Perseiden` continues to find multiple years. The ICS file uses the permanent occurrence ID and stays within the selected observing interval.

The [browser checks](docs/js/event-runtime.js) use the publication snapshot at page load, on return to a tab, at the next transition and just before export. Completed nights, closed events and overdue reviews lose their recommendations. Late weather responses cannot restore a previous station or a retired plan. Overviews regroup the entries and archive links follow only confirmed, open occurrences. The browser can apply deadlines it already knows. New dates, corrected sources and additional occurrences require an updated release.

The [generator](tools/build-events.cjs) and the browser use the [same monthly overview](docs/js/event-view.js) for the introduction, meta description and observing hints. Only confirmed windows that are still open or upcoming contribute. Nights keep their original evening date in Europe/Berlin after midnight. Returning to a tab after the first of two nights updates the recommendations even when the event is still marked as upcoming.

Run `node tests/event-pages.cjs` with the browser test environment to simulate the transitions without changing the published files. The test uses a temporary subpath, fixture forecasts, a controlled clock, keyboard navigation, a fresh map visit and a local file download. It also checks the dated HTML with scripts disabled.

### Observation windows and source checks

Use the [offline window calculator](tools/event-windows.cjs) to propose UTC intervals for one or more reviewed catalog IDs. It prints proposals and leaves the registry untouched. Inspect the sources, reference date and local circumstances before reserving an address with `tools/event-paths.cjs --apply`. Generate missing dated cards using `node tools/event-cards.cjs --missing` in the Chrome test environment, then run the offline build and maintenance check.

```sh
node tools/event-windows.cjs meteor-Quadrantid-2027-01-04 lunar-2028-07-06 solar-2030-06-01
```

- **Meteor showers.** For the two nights adjacent to the Berlin reference date, bound each night by the earliest evening and latest morning crossing of −12° solar altitude across the 180 stations. If the estimated peak falls inside a night, use that night. Otherwise retain both. The reference times come from the AstroPixels [2027](https://www.astropixels.com/almanac/almanac21/almanac2027gmt.html) and [2028](https://www.astropixels.com/almanac/almanac21/almanac2028gmt.html) almanacs.
- **Lunar eclipses.** Check the type and date against the [NASA catalog](https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html). Intersect the modeled penumbral contacts with each station’s visible interval. Apparent Moon altitude must be at least 1° and geometric Sun altitude at most 0°. Refine the visibility boundaries, then combine the overlapping station windows. The last visible end is exclusive. In [July 2028](https://sternenwetter.de/ereignisse/2028/07/mondfinsternis.html), the regional window starts after maximum.
- **Solar eclipses.** The selection requires visible local contacts across the station list. The latest local end determines expiry. The [NASA overview](https://eclipse.gsfc.nasa.gov/SEdecade/SEdecade2021.html) gives the global type. Each station uses its own modeled contacts. Near-horizon events require separate review.

The [shared status function](docs/js/event-status.js) uses a snapshot from [the registry tool](tools/event-paths.cjs) and an explicit time in Unix milliseconds. Each UTC interval includes `startsAt` and excludes `endsAt`. An event is `upcoming` before the next interval, including between Perseid nights, and `ongoing` inside one. The final end always takes precedence and produces `archived`, even if the importer has dropped the event. Missing, ambiguous, changed, withdrawn or unverified entries are `unconfirmed` until resolved or expired. Both blocked states return no planning or export times. Local visibility and weather rules still apply to eligible times.

The release importer records `checkedAt` from the oldest successful check among all required sources. A partial failure preserves the previous successful timestamp for affected events. A total failure preserves both files. To request a one-time recheck, supply `reviewAt` as a UTC timestamp in the change file. At that instant planning pauses until all required sources have succeeded at or after the deadline. A successful import clears the satisfied deadline. A static rebuild never advances a check or clears a deadline. The four pilots have no fixed review deadline. Set `withdrawn` to `true` to suspend a reservation independently of source availability.

### Reference checks

The [pilots](events/PILOTS.md) and the additional event pages have reviewed observation windows for the 180 bundled locations. Run `node --test tests/pilot-windows.cjs tests/event-paths.cjs tests/event-status.cjs tests/build-events.cjs tests/event-runtime.cjs` to check the [pilot intervals](events/pilot-windows.json), the additional [regional windows](events/published.json), reservations, status transitions, import recovery and static previews offline.

The 2026-12-26 release checked 213 URLs from 23 source definitions. There are 1,055 global records including recent history. All 584 previous entries remain. The 471 additions comprise 51 asteroid approaches, 19 comet events, 65 planetary encounters, 15 transits and 321 eclipses. At 09:10 UTC on 26 December, a comparison using just the astronomical criteria found 525 local times in Hamburg, 565 in Munich and 563 in Vienna. Weather limits reduce these counts. The source report distinguishes input records from events surviving the filters. The browser computes in small batches and reuses local results until a candidate expires or the observer changes.

At 21:14 UTC on 13 April 2029 the browser places (99942) Apophis at altitude 41.49166° and azimuth 225.84571° in Berlin. A separate Horizons query for the Berlin station (52.52° N, 13.42° E, 37 m) gave 41.49146° and 225.84488° with refraction. The calendar uses geocentric magnitude estimates, rounded to whole magnitudes for extremely close flybys. A body's apparent brightness depends on observer location and phase. Check a current ephemeris before observing.

The local calculation for 2P/Encke over Hamburg on 2027-01-17 at 17:00 UTC yielded altitude 25.93045° and azimuth 231.50570°. A separate topocentric Horizons query with refraction and the same 8 m observer returned 25.93090° and 231.50508°. The comparison is included in the tests.

## Verification

### SEO inventory

Run the [static audit](tools/seo-audit.py) with Python 3.10+ and Node 20+. It builds an isolated preview, follows static anchors from the home page and compares every HTML document with the sitemap. No browser, external service or Python package is needed. The time defaults to now. Use the same timestamp and inputs to compare changes.

```sh
work=$(mktemp -d)
python3 tools/seo-audit.py --at 2026-12-29T10:00:00Z > "$work/report.json"
python3 tests/seo-audit.py -v
```

Use `--site docs` to check an existing build at its original timestamp. Set `SITE_URL` to its absolute base URL including the trailing slash if hosted elsewhere. The JSON includes page metadata, robots directives, minimum click depth, link counts and duplicate groups. Broken links, missing anchors, incorrect canonicals, inconsistent `og:url` tags, incorrect `robots.txt`, unreachable sitemap entries and inconsistent index eligibility produce diagnostics on stderr and a nonzero exit status. The audit also flags non-relative internal references, directory links without filenames and HTML base URL overrides. Explicit `index.html` links are expected.

The inventory compares JSON-LD with the visible breadcrumb links and the site name, checks Open Graph titles and image files, and counts distinct preview images. The release check also verifies each image's type, dimensions and assignment to a document or category.

The optional [mobile comparison](tools/seo-mobile.cjs) uses the Playwright and Google Chrome setup described below. Give it a new directory for the three screenshots. The local server counts response bodies after compression. Each page uses a fresh browser context with a fixed clock, bundled forecasts and the test ISS orbit. All other external requests are blocked.

```sh
work=$(mktemp -d)
python3 tools/seo-audit.py --at 2026-12-29T10:00:00Z --mobile "$work/screens" > "$work/report.json"
node tools/seo-mobile.cjs docs 2026-12-29T10:00:00Z "$work/direct" '#special' > "$work/direct.json"
node tools/seo-mobile.cjs docs 2026-12-29T10:00:00Z "$work/moons" '?kategorie=mutual#special' > "$work/moons.json"
```

`firstAnswerMs` measures the first frame with the chart hour and a weather result or explicit fallback. On the ISS page it measures the first resolved pass status. `calendarReadyMs` measures from navigation to the first completed result list and is null when the user has yet to request it. After the initial screenshot the test opens the calendar and records any additional wait in `calendarWaitMs` and cumulative response bytes in `withCalendarBytes`. Compare medians of repeated runs on the same machine.

See the [initial measurements and screenshots](konzepte/seo/2026-12-29/README.md), [loading comparison](konzepte/seo/2026-12-29/ladeleistung.md) and [implementation plan](konzepte/SEO-Implementierungsplan.md).

### Calendar loading

The [build](tools/build.cjs) includes the year options on every app page. On city, park and celestial object pages the [calendar](docs/js/event-calendar.js) requests the large catalog once, within 320 CSS pixels of the calendar or when a visitor focuses it or chooses an event category. Calendar links, shared hours and events, and dated map links start loading immediately. The home page, ISS page and twilight guide keep the original script tag. Explicit event categories restrict the first calculation to the requested kinds. Clearing the selection restores the full list.

Keep `js/event-data.js` in every release. It loads as a relative classic script, including from disk. A failed request offers a retry while the chart and weather continue to work. A web visitor who goes offline before the first calendar request needs connectivity again for that download.

### Site tests

Run the deterministic unit, fixture and static link checks with `node --test tests/core.cjs tests/points.cjs tests/place-search.cjs tests/sternenparks.cjs tests/ics-valarm.cjs tests/calendar-export.cjs tests/events.cjs tests/observation.cjs tests/satellites.cjs tests/pilot-windows.cjs tests/event-paths.cjs tests/event-status.cjs tests/build-events.cjs tests/event-runtime.cjs tests/event-links.cjs tests/event-maintenance.cjs`. For browser checks, use an existing environment with Playwright and Google Chrome. Serve `docs/` with any static file preview, for example `python3 -m http.server 8473 --bind 127.0.0.1 --directory docs`. The commands below also work with `python3 start_server.py` by changing the port to `8111`.

```sh
node tests/browser.cjs http://127.0.0.1:8473/
node tests/place-browser.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/place-browser.cjs http://127.0.0.1:8473/
node tests/calendar-loading.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/calendar-loading.cjs http://127.0.0.1:8473/
node tests/jupiter.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/jupiter.cjs http://127.0.0.1:8473/
node tests/observing.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/observing.cjs http://127.0.0.1:8473/
node tests/share-results.cjs http://127.0.0.1:8473/
node tests/event-pages.cjs
node tests/mobile.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/mobile.cjs http://127.0.0.1:8473/
node tests/calendar-weather.cjs
node tests/targets.cjs
node tests/satellites-browser.cjs
node tests/spaceflight.cjs
node tests/live-events.cjs
node tests/observation-browser.cjs
BROWSER=firefox node tests/observation-browser.cjs
BROWSER=firefox node tests/calendar-weather.cjs
node tests/cors.cjs http://127.0.0.1:8473/
uv run --with ephem==4.2.1 python tests/reference.py
```

The pilot release passed 98 automated tests and 12 browser runs across Chrome and Firefox. The live [sitemap](https://sternenwetter.de/sitemap.xml) and all 29 delivered HTML files matched the checked build. The [live sharing test](tests/released-events.cjs) opened the [plain link](https://sternenwetter.de/ereignisse/2028/08/perseiden.html) and the [Berlin link](https://sternenwetter.de/ereignisse/2028/08/perseiden.html?ort=berlin) in fresh Chrome sessions.

Chrome with Playwright 1.62.1 passed browser tests with a fixed clock, a different device timezone, intercepted fixture responses, cache expiry on resume, rapid city switches, corrupt data, denied geolocation, network failure, calendar export, sharing, favourites, keyboard controls, red full-screen mode, sponsor links and offline file access. The browser regression suite intercepts external requests. The calendar weather test uses a fixed Berlin forecast with all three ratings. It checks the touch chart, strict sky filter, local times, blocked exports and the long-range Apophis entry in Chrome and Firefox. The live calendar test (`node tests/live-events.cjs`) uses provider fixtures and an intercepted test key to cover merging, filtering, failed authentication and disconnection. Real Datastro requests were also checked in Chrome and Firefox. An authenticated Telescopius browser session has not been tested. All 18 original pages loaded. Chrome also loaded the 11 static event pages and overviews with JavaScript disabled from disk and at an HTTP subpath. Checks covered widths from 320 to 1440 px. Layout checks covered 320, 390, 768, 1024 and 1440 px, and the print preview fit one A4 page. The additional touch checks use Playwright with Chrome and Firefox, including a long town name, rotation while the map is expanded, the map explanation, hour selection and calendar shortcuts. The horizontal swipe check uses Chrome's touch input protocol. Set FIREFOX_PATH to override the bundled Playwright Firefox path. Physical devices and Safari have not been tested.

### Independent astronomy check

Observer at 53.55° N, 9.98° E, 8 m, 2026-12-26 UTC. PyEphem 4.2.1 used the Sun's upper limb, a geometric horizon of −34 arcminutes with refraction disabled, and apparent planetary heights at 1013.25 hPa and 10 °C. Astronomy Engine used SearchRiseSet and normal refraction for planetary positions. Reference event times are rounded to the nearest second.

| Measurement | PyEphem | Astronomy Engine 2.1.19 | Absolute difference |
| --- | --- | --- | --- |
| Sunrise | 07:36:12 | 07:36:12.781 | 0.781 s |
| Sunset | 15:05:05 | 15:05:05.026 | 0.026 s |
| Jupiter at 03:30 UTC | 49°26′04.2″ | 49.43460° | <0.001° |
| Mars at 03:30 UTC | 47°20′11.4″ | 47.33742° | <0.001° |

These are below the 3 minute and 0.5° investigation thresholds. The tests also check both 2026 Berlin clock changes and the absence of astronomical darkness near Hamburg's summer solstice. Twilight follows the [US Naval Observatory definitions](https://aa.usno.navy.mil/faq/RST_defs).

## Sources and licences

- Weather sponsor [laufwetter.de](https://laufwetter.de/), underlying [Deutscher Wetterdienst Open Data](https://opendata.dwd.de/), MOSMIX. Local city metadata combines the 2026-12-26 public index with corresponding elevation, station ID, name and timezone fields from the sibling project's station files. Static station forecasts are extracts of the public Laufwetter API with original issue times, credited to DWD MOSMIX via Laufwetter.
- [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross, MIT. The unmodified browser build is `package/astronomy.browser.min.js` from the [2.1.19 tarball](https://registry.npmjs.org/astronomy-engine/-/astronomy-engine-2.1.19.tgz), saved as [astronomy.js](docs/vendor/astronomy.js) with its licence header.
- [HYG Database v4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT) by David Nash. The adapted [star catalog](docs/vendor/stars.js) remains under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). [Original notice](docs/vendor/HYG-LICENSE.txt). Extracted 2,058 HIP records through magnitude 5.2, rounded RA and declination, retained magnitude and B−V. Constellation segments are hand-selected HIP pairs. To refresh both catalogs from reviewed local inputs run `python3 tools/catalog.py /path/to/location-index.json /path/to/hygdata_v41.csv` with the corresponding station JSON in `../laufwetter/docs/api/`, then regenerate HTML.
- [DM Sans](https://github.com/google/fonts/tree/main/ofl/dmsans), Latin variable WOFF2 from [Fontsource](https://cdn.jsdelivr.net/fontsource/fonts/dm-sans:vf@latest/latin-wght-normal.woff2), [SIL Open Font License 1.1](docs/vendor/OFL.txt).
- [Landscape banner](docs/night.webp) generated using the built-in image generation tool with [this prompt](tools/banner-prompt.txt), encoded as WebP. The image is decorative. All positions on the interactive map are computed.

## Later work

The [cloud motion study](konzepte/Wolkenbewegung.md) and [interactive results](konzepte/Wolkenbewegung-Beispiel.html) evaluate short-term extrapolation against later satellite scans. The optional [offline backtest](tools/cloud-motion.py) runs separately from the site. Its estimates have no effect on observation scores.

Three-station interpolation, astrophotography profiles and calibrated optical magnitudes remain future work.
