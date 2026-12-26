"""Independent PyEphem comparison. Run with uv run --with ephem==4.2.1 python tests/reference.py"""
import ephem
o = ephem.Observer()
o.lat, o.lon, o.elevation = '53.55', '9.98', 8
o.date = '2026/12/26 00:00'
o.pressure = 0
o.horizon = '-0:34'
print(o.next_rising(ephem.Sun()), o.next_setting(ephem.Sun()))
o.date = '2026/12/26 03:30'
o.pressure = 1013.25
o.temp = 10
for body in (ephem.Jupiter(o), ephem.Mars(o)):
    print(body.name, body.alt)
