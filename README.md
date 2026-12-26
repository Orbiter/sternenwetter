# Sternenwetter

Open [docs/index.html](docs/index.html) in a modern browser. No installation, account, permission, API key or build is required. The German site uses classic scripts, local data and relative assets so a downloaded copy works from disk. A disconnected browser can still compute the sky. Browser storage and geolocation depend on the browser and origin.

## Publish

Upload **the contents of `docs/`** to any static HTTPS host. Keep the subdirectories intact. For GitHub Pages select the branch and its `/docs` folder. There are no server functions, scheduled jobs, runtime CDNs or tracking requests. Only public JSON on Laufwetter is fetched. If you have a content security policy, permit connections to `https://laufwetter.de` and local fonts, scripts, images and styles, including inline styles for the chart controls.

The checked-in canonical links, share links from disk and sitemap assume **https://sternenwetter.de/**. To change the origin or mount path, run the following from the project root using Node 20 or newer. Include the trailing slash. This optional step needs no dependencies or network.

```sh
SITE_URL=https://example.org/sternenwetter/ node tools/build.cjs
```

The generator renders the entry point, nine city pages with seasonal darkness calculations, seven target pages and a twilight guide. Edit the German static shell in `tools/template.html`, page copy in `tools/build.cjs` and interactive copy in `docs/js/de.js`. Regenerate after changing templates, city metadata or page routes. To add more city pages, extend the reviewed list in the generator. The reference year for seasonal tables is 2026.

## Live weather status

**Chrome successfully read both public endpoints on 26 December 2026 at 07:44 UTC.** Credential-free GETs with redirects rejected returned readable JSON from `http://127.0.0.1:8473` after the sponsor enabled CORS. The live Hamburg forecast was issued at 06:00 UTC, with 240 samples starting at 07:00 UTC. The live station also worked when opening `docs/index.html` from disk.

| Request | Independent HTTP check | Browser result |
| --- | --- | --- |
| [location-index.json](https://laufwetter.de/api/location-index.json) | 200, array of 180 title/lat/lon/url records | 200, readable |
| [Hamburg.json](https://laufwetter.de/api/Hamburg.json) | 200, HAMBURG INNENSTADT, P0489, 53.55° N, 9.98° E, 8 m, Europe/Berlin | 200, readable |

The release check on 26 December retrieved real forecasts directly from Laufwetter for all 180 reviewed stations. The Hamburg issue at 05:00 UTC contained 240 samples from 06:00 UTC to 5 January 2027 at 05:00 UTC. That particular issue was usable for recommendations until 17:00 UTC on 26 December. The forecast horizon and the freshness deadline are distinct.

The browser tries the live station first. If that fails or the result is stale, it checks the saved station and the selected local file in `docs/weather/`. It shows the source, issue, expiry and station. With **Wetterdaten selbst aktualisieren** a visitor can also open the linked public JSON, save it and import the file for that station locally. Imports must have a current issue time. An expired issue cannot be refreshed by reloading the page.

The live client updates independently of static releases. To refresh the optional offline forecasts, regenerate and republish the changed station files. Run this optional release step with Node 20 or newer. It reads the live index, validates the stations and writes only the five weather fields used by the app along with their timestamps and station metadata. There is no scheduled refresh or server component.

```sh
node tools/update-weather.cjs --catalog
# To refresh individual stations instead
node tools/update-weather.cjs hamburg berlin
```

The public API sends `Access-Control-Allow-Origin: *` on the tested JSON endpoints. Rerun `node tests/cors.cjs https://your-site.example/` after any change. Expect two readable 200 JSON responses, a matching station and a recent issue or retrieval time. No proxy or opaque responses are used. Synthetic weather is restricted to tests outside the publishable root.

## Observer, forecast and scoring

- A URL such as `index.html?ort=hamburg&ziel=jupiter` selects a city and profile. Share adds `zeit`, the slot start in Unix milliseconds. The city key comes from the indexed filename. Explicit choices take precedence over a saved town, then Hamburg. The default profile prefers Jupiter if a geometric window remains, then Venus, Saturn, Mars, the Moon, stars and Mercury.
- The checked-in catalog covers all 180 records available at review. Successful live index loads refresh the search list. City positions follow the indexed coordinates. For manual coordinates or opt-in geolocation, great-circle distance selects a single station locally. Only the station filename goes to Laufwetter. At over 50 km we use UTC for the sky and disable weather ranking. Share links substitute the station town. Favourites, selected town, display preferences and the station cache use local storage if available.
- `docs/js/laufwetter.js` contains the API base, 50 km radius and expiry thresholds. Data expire after 12 hours from issue, or 3 hours from retrieval without an issue. The app checks again on resume and at minute intervals. A fresh cache can be used if the network fails. Unknown inputs, time gaps and out-of-range hours cannot earn a weather recommendation.
- The adapter reads the raw [Laufwetter export](https://github.com/Orbiter/laufwetter/blob/main/export_forecast.py) according to its [MOSMIX field documentation](https://github.com/Orbiter/laufwetter/blob/main/README_DWD_MOSMIX.md). Cloud uses both N endpoints or both Neff endpoints. RR1c comes from the end of the hour. Temperature and wind come from the start. All joins use UTC.
- `time.js` walks local noon boundaries using the observer's zone. The grid shows 16:00 through the 08:00 slot, with the full noon-to-noon interval in the slider and table. Left and right arrows move one absolute hour. The persistent Sternenwetter heading is followed by a summary of the night. With no suitable hour, the page explains the limiting factor. When the target stays too low, it shows the highest sampled altitude during dark hours and selects that same instant on the chart. The clock, chart and explanation follow the selected hour's midpoint.
- The hourly strip uses four cloud symbols. Up to 12.5% is clear, up to 50% is partly cloudy, below 85% is cloudy, and 85% or more is overcast. These are display bands only. Blue strokes indicate precipitation and a dash indicates missing cloud data. The selected hour, tooltips, accessible names and table retain numeric values.
- `ephemeris.js` caches topocentric positions with normal refraction for display and geometric solar altitude for twilight. Rise and set assume an unobstructed horizon. Missing crossings remain absent. Star positions use J2000 directions rotated to the local horizon, without proper motion. The dial faces overhead, with east on the left. The separate arrow uses north clockwise.
- `ranking.js` implements the three geometry factors and weather vetoes in [the brief](Sternenwetter.md). The score is a heuristic. Full future hours at 60 or above form favourable runs, ordered by average, duration and earliest start. The same ordering applies to marginal hours from 35 when no favourable run exists. Without weather the app reports geometric visibility only.
- The calendar export uses UTC. At a recommended peak it saves the whole recommended window. An individually selected hour can be saved when eligible. Weather vetoes disable the button. Print produces a one-page night card. Night mode uses dim red light. The map can go full screen with a CSS fallback.

## Reading the map on a phone

The bottom navigation jumps to the overview, sky map, night strip or calendar. **Wo bin ich?** shows a side view of the sky at the selected place and time. The observer stands below the zenith. The direction arrow under the map uses the same overhead orientation as the dial, with east on the left. The device does not use a compass sensor. On touch devices the map can fill the browser viewport and stays open when the device rotates. Swipe the night strip horizontally to change the visible hours. Tap a cell to update its weather details, map and time together.

## Rare events and source updates

Open the **Kalender** link, or choose **Himmelskalender** in the menu on a phone. Choose a location, category, year and month, or search for a name such as Plejaden, Ganymed or Apophis. Use **Seltene Ereignisse** to find close approaches, selected comet returns, planetary transits, close planetary encounters, possible meteor outbursts and locally total or annular solar eclipses. Shortcuts reset all filters. A link such as `index.html?ort=berlin&ereignis=Apophis#special` starts with a search. The first page contains up to 18 results. Each click on **Weitere Ereignisse** adds up to 24 more. Select **Nur mit Beobachtungszeit** to exclude unobservable events and launch notices. **Nur mit Wetterfenster** limits the list to local recommendations with fresh, complete hourly weather. The calendar scores visible times against the weather in each containing UTC hour, considering altitude, distance from the astronomical optimum and Moon interference for meteors. Satellite passes and mutual phenomena of Jupiter’s moons keep their scheduled times. A blocked event cannot be exported. Times beyond forecast coverage are provisional and identified as astronomical only. Individual calendar buttons download one local event. **Termine speichern** exports all eligible entries matching the filters, including those beyond the first page. Export times are UTC. A 30-minute calendar reminder for a point event is a planning interval. A satellite pass uses its sampled interval. A weather recommendation starts at the selected time and ends within the assessed hour. A provisional solar eclipse uses local contacts.

### Refresh the static files

Run this release command from the project root with Node 20 or newer. It reads the [source registry](events/sources.json) anew, fetches the listed archives and data feeds, expands year, launch and small-body queries, then runs the offline page builder. No server, npm installation or browser API key is needed.

```sh
node tools/update-events.cjs
node --test tests/core.cjs tests/events.cjs
```

The [clickable source report](events/LINKS.md) records every concrete URL, retrieval time and result. Review failures, counts and changes to [the global catalog](events/catalog.json) before publishing the refreshed `docs/` directory. The regular `node tools/build.cjs` command only rebuilds from that catalog, so offline builds are reproducible. To change the canonical URL, set SITE_URL for the refresh command as well.

The site does not run a background job. Refresh the release data near launches and again after deployment of the satellites. Check provider request limits before repeating the import. The importer issues JPL requests sequentially. A stale static release stops producing Starlink passes after the element validity window. Calendar files are snapshots, so already imported appointments cannot track later changes automatically.

The registry has one key per feed or query template. Edit URLs in that registry. New formats need a corresponding parser in [the main importer](tools/update-events.cjs) or [the additional adapters](tools/extra-events.cjs) and tests. Annual sources cover the current year through three years ahead, with up to 35 days of recent history. The [long-range importer](tools/long-events.cjs) runs on every release and extends specific categories through 2100, with selected returns and transits through 2126. These are selection limits. Launch schedules, annual phenomena and new discoveries cannot be projected that far. Availability varies by provider. Stable IDs merge duplicate event records and launch revisions. Failed source checks are recorded, and retained unverified events cannot supply local recommendations. A complete failure leaves the prior catalog intact. Current data only goes to the static host on the next publication.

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

### Reference checks

The 2026-12-26 release checked 213 URLs from 23 source definitions. There are 1,055 global records including recent history. All 584 previous entries remain. The 471 additions comprise 51 asteroid approaches, 19 comet events, 65 planetary encounters, 15 transits and 321 eclipses. At 09:10 UTC on 26 December, a comparison using just the astronomical criteria found 525 local times in Hamburg, 565 in Munich and 563 in Vienna. Weather limits reduce these counts. The source report distinguishes input records from events surviving the filters. The browser computes in small batches and reuses local results until a candidate expires or the observer changes.

At 21:14 UTC on 13 April 2029 the browser places (99942) Apophis at altitude 41.49166° and azimuth 225.84571° in Berlin. A separate Horizons query for the Berlin station (52.52° N, 13.42° E, 37 m) gave 41.49146° and 225.84488° with refraction. The calendar uses geocentric magnitude estimates, rounded to whole magnitudes for extremely close flybys. A body's apparent brightness depends on observer location and phase. Check a current ephemeris before observing.

The local calculation for 2P/Encke over Hamburg on 2027-01-17 at 17:00 UTC yielded altitude 25.93045° and azimuth 231.50570°. A separate topocentric Horizons query with refraction and the same 8 m observer returned 25.93090° and 231.50508°. The comparison is included in the tests.

## Verification

Run the deterministic unit, fixture and static link checks with `node --test tests/core.cjs tests/events.cjs`. For browser checks, use an existing environment with Playwright and Google Chrome. Serve `docs/` with any static file preview, for example `python3 -m http.server 8473 --bind 127.0.0.1 --directory docs`. No development server is included in this project.

```sh
node tests/browser.cjs http://127.0.0.1:8473/
node tests/mobile.cjs http://127.0.0.1:8473/
BROWSER=firefox node tests/mobile.cjs http://127.0.0.1:8473/
node tests/cors.cjs http://127.0.0.1:8473/
uv run --with ephem==4.2.1 python tests/reference.py
```

The core and event tests passed. Chrome with Playwright 1.62.1 passed browser tests with a fixed clock, a different device timezone, intercepted fixture responses, cache expiry on resume, rapid city switches, corrupt data, denied geolocation, network failure, calendar export, sharing, favourites, keyboard controls, red full-screen mode, sponsor links and offline file access. Only local resources and the selected Laufwetter API files were requested. All 18 pages loaded. Layout checks covered 320, 390, 768, 1024 and 1440 px, and the print preview fit one A4 page. The additional touch checks use Playwright with Chrome and Firefox, including a long town name, rotation while the map is expanded, the map explanation, hour selection and calendar shortcuts. The horizontal swipe check uses Chrome's touch input protocol. Set FIREFOX_PATH to override the bundled Playwright Firefox path. Physical devices and Safari have not been tested.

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

Three-station interpolation, astrophotography profiles and general ISS tracking remain future work.
