"""Build offline data from Laufwetter locations, MOSMIX points and HYG v4.1 CSV."""
import csv
import json
import sys
from pathlib import Path


def build_catalog(laufwetter):
    locations = json.loads((laufwetter / 'config/locations.json').read_bytes())
    titles = {entry['forecastStation']: title for title, entry in locations.items()}
    substitutions = str.maketrans({'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'Ä': 'Ae',
                                   'Ö': 'Oe', 'Ü': 'Ue', 'ß': 'ss', ' ': '_'})
    points = laufwetter / 'docs/api/points'
    places = []
    with (points / 'points.bin').open('rb') as archive:
        for entry in json.loads((points / 'index.json').read_bytes()):
            title = titles.get(entry['id'])
            if not title:
                continue
            archive.seek(entry['offset'])
            data = json.loads(archive.read(entry['length']))
            if data['stationId'] != entry['id'] or data['issueTime'] != entry['issueTime']:
                raise ValueError(f'Point index mismatch for {title}')
            # Keep the existing public page identifiers used in links and favourites.
            places.append(dict(title=title, lat=data['lat'], lon=data['lon'],
                               slug=title.translate(substitutions),
                               elevation=data['elevation'], timezone=data['timezone'],
                               name=data['name'], stationId=data['stationId']))
    if not places:
        raise ValueError('No matching MOSMIX stations')
    return places


if __name__ == '__main__':
    laufwetter, stars = map(Path, sys.argv[1:])
    places = build_catalog(laufwetter)
    Path('docs/js/catalog.js').write_text('globalThis.Catalog = '+json.dumps(places,ensure_ascii=False)+';\n')

    with stars.open() as f:
        rows = [[int(s['hip']),round(float(s['ra']),5),round(float(s['dec']),5),float(s['mag']),float(s['ci'] or 0)]
                for s in csv.DictReader(f) if s['hip'] and float(s['mag']) <= 5.2]
    Path('docs/vendor/stars.js').write_text('// HYG v4.1 by David Nash, CC BY-SA 4.0. Filtered HIP, RA, Dec, mag, B-V. See HYG-LICENSE.txt\nglobalThis.Stars = '+json.dumps(rows,separators=(',',':'))+';\n')
