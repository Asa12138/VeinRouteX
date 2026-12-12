"""Regenerate the browser-safe subset of HuBMAP HRA-VCCF (CC BY 4.0)."""
import csv
import json
import re
from collections import defaultdict
from pathlib import Path
from statistics import median

base = Path(__file__).resolve().parent
src = base / 'src'
def rows(name):
    with (base.parents[1] / 'docs/references/hra-vccf' / (name+'.csv')).open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

vessels = {v['Vessel']: v for v in rows('Vessel')}
assert len(vessels) == 1082
# Take the median of positive reported means. Prefer lumen over external diameter.
measures = defaultdict(list)
for row in rows('Geometry'):
    if row['Units'] == 'cm' and float(row['Value']) > 0:
        measures[row['Vessel'], row['Property']].append(float(row['Value']))
parts = {(v['BodyPart'],v['BodyPartID']) for v in [*rows('VesselOrganCrosswalk'),*vessels.values()]}
source = '\n'.join(p.read_text() for p in src.glob('*.ts') if not p.name.endswith('.test.ts')).lower()
for name, code in re.findall(r"organ\([^\n]+?,'([a-z ]+)','(\d{7})'",source):
    if name != 'gallbladder' and name not in ('scalp','tongue'):
        assert (name.removeprefix('right '), 'UBERON:'+code) in parts, name
result = {}
for name, row in sorted(vessels.items()):
    if name not in source and name.removeprefix('right ').removeprefix('left ') not in source:
        continue
    item = {key: row[field] for key,field in [('uberonId','UBERON'),('fmaId','FMA')] if row[field]}
    if not item: item['uberonId'] = row['VesselTypeID']
    diam = measures[name,'luminal diameter'] or measures[name,'outer diameter']
    if diam:
        item['diameterMm'] = round(median(diam)*10,3)
    if measures[name,'length']:
        item['lengthCm'] = round(median(measures[name,'length']),2)
    result[name] = item
(src/'vccf.json').write_text('{\n'+',\n'.join('  '+json.dumps(k)+': '+json.dumps(v) for k,v in result.items())+'\n}\n')
