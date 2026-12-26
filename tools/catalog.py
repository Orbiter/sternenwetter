"""Build offline data from a reviewed Laufwetter index and HYG v4.1 CSV."""
import csv
import json
import sys
from pathlib import Path

index, stars = map(Path, sys.argv[1:])
places = json.loads(index.read_text())
for place in places:
    station = json.loads((Path('../laufwetter/docs/api') / place['url']).read_text())
    for key in ('elevation','timezone','name','stationId'):
        place[key] = station[key]
Path('docs/js/catalog.js').write_text('globalThis.Catalog = '+json.dumps(places,ensure_ascii=False)+';\n')

with stars.open() as f:
    rows = [[int(s['hip']),round(float(s['ra']),5),round(float(s['dec']),5),float(s['mag']),float(s['ci'] or 0)]
            for s in csv.DictReader(f) if s['hip'] and float(s['mag']) <= 5.2]
Path('docs/vendor/stars.js').write_text('// HYG v4.1 by David Nash, CC BY-SA 4.0. Filtered HIP, RA, Dec, mag, B-V. See HYG-LICENSE.txt\nglobalThis.Stars = '+json.dumps(rows,separators=(',',':'))+';\n')
