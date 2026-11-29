"""Rebuild the election archive using Python 3.9+ and the standard library."""

import argparse
import collections
import datetime
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

OFFICIAL = 'https://descargas.interior.gob.es/datasets/resultados_electorales/'
CATALOG = 'https://infoelectoral.interior.gob.es/es/elecciones-celebradas/datos-abiertos/'
MIRROR = 'https://raw.githubusercontent.com/JaimeObregon/infoelectoral/c5d565178574a6b6e5b7b509265a9c45d804751b/files/'
BOE = 'https://www.boe.es/datos/imagenes/disp/2023/209/18907_13558673_8.png'
REGIONS = [
    ('Andalucía', '04 11 14 18 21 23 29 41'), ('Aragón', '22 44 50'),
    ('Asturias', '33'), ('Illes Balears', '07'), ('Canarias', '35 38'),
    ('Cantabria', '39'), ('Castilla y León', '05 09 24 34 37 40 42 47 49'),
    ('Castilla-La Mancha', '02 13 16 19 45'), ('Cataluña', '08 17 25 43'),
    ('Comunitat Valenciana', '03 12 46'), ('Extremadura', '06 10'),
    ('Galicia', '15 27 32 36'), ('Comunidad de Madrid', '28'),
    ('Región de Murcia', '30'), ('Navarra', '31'), ('País Vasco', '01 20 48'),
    ('La Rioja', '26'), ('Ceuta', '51'), ('Melilla', '52'),
]
PROVINCES = [f'{n:02}' for n in range(1, 53)]
DATES = ('1977-06-15 1979-03-01 1982-10-28 1986-06-22 1989-10-29 1993-06-06 '
         '1996-03-03 2000-03-12 2004-03-14 2008-03-09 2011-11-20 2015-12-20 '
         '2016-06-26 2019-04-28 2019-11-10 2023-07-23').split()
STATS = {'Electores': 'census', 'Electores CER': 'residentCensus', 'Votantes': 'voters',
         'Votos válidos': 'valid', 'Votos nulos': 'invalid', 'Votos en blanco': 'blank',
         'Votantes CERA': 'overseasVoters', 'Votos a candidaturas': 'ballotsForLists'}
BALLOT_FIELDS = {'voters', 'valid', 'invalid', 'blank', 'ballotsForLists', 'overseasVoters'}
EMPTY_LIST = lambda: [[0, 0] for _ in PROVINCES]


def download(cache, filename, url):
    file = cache / filename
    if not file.exists():
        data = urllib.request.urlopen(url, timeout=30).read()
        if filename.endswith('.xlsx') and not zipfile.is_zipfile(io.BytesIO(data)):
            raise ValueError(f'El servidor no entregó el libro {filename}')
        tmp = file.with_suffix('.tmp')
        tmp.write_bytes(data)
        tmp.replace(file)
    return file.read_bytes()


def fetch_dat(cache, chamber, date, table):
    month = date[:7].replace('-', '')
    code = '02' if chamber == 'congreso' else '03'
    filename = table + code + month[2:] + '.DAT'
    url = f'{MIRROR}{chamber}/{code}{month}_TOTA/{filename}'
    return download(cache, filename, url).decode('cp1252', errors='replace').splitlines()


def spreadsheet(data):
    with zipfile.ZipFile(io.BytesIO(data)) as book:
        xml = ET.fromstring(book.read('xl/worksheets/sheet1.xml'))
    rows = xml.findall('.//{*}row')
    headers = [''.join(c.itertext()) for c in rows[3]][4:-1]
    provinces = {pid: value.split(' - ', 1)[1] for pid, value in zip(PROVINCES, headers)}
    records = collections.defaultdict(list)
    for row in rows[4:]:
        values = [''.join(c.itertext()) for c in row]
        if len(values) != 57 or not values[0].isdigit():
            continue
        date = (datetime.date(1899, 12, 30) + datetime.timedelta(days=int(values[0]))).isoformat()
        records[date].append((values[3], [int(v or 0) for v in values[4:-1]]))
    return provinces, records


def normalized(value):
    return ' '.join(unicodedata.normalize('NFC', value).upper().split())


def headers(cache, chamber, date):
    if date.startswith('2023'):
        return {}, {}, {}
    # The two missing Congress metadata files have many labels in common with Senate.
    if chamber == 'congreso' and date.startswith(('1989', '1993')):
        chamber = 'senado'
    rows = fetch_dat(cache, chamber, date, '03')
    candidates = {r[8:14]: (r[14:64].strip(), r[64:214].strip()) for r in rows}
    by_label = collections.defaultdict(set)
    by_code = {}
    by_short = collections.defaultdict(set)
    for row in rows:
        code, head = row[8:14], row[226:232]
        short, name = candidates[code]
        target = candidates.get(head, candidates[code])
        by_code[int(code)] = target
        # Older exports cap initials at 11 characters and names at 50.
        for abbreviation in (short, short[:11]):
            by_short[normalized(abbreviation)].add(target)
            for full_name in (name, name[:50]):
                by_label[normalized(full_name + ' - ' + abbreviation)].add(target)
    def unique(mapping):
        return {key:next(iter(values)) for key, values in mapping.items() if len(values) == 1}
    return unique(by_label), by_code, unique(by_short)


def party(descriptor, date, mappings):
    by_label, by_code, by_short = mappings
    match = re.search(r' - CO_CAND (\d+)$', descriptor)
    code = int(match.group(1)) if match else None
    if match:
        descriptor = descriptor[:match.start()]
    name, _, short = descriptor.rpartition(' - ')
    name, short = name.strip(), short.strip()
    target = by_code.get(code) or by_label.get(normalized(descriptor))
    if not target:
        target = by_label.get(normalized(name[:50] + ' - ' + short[:11])) or by_short.get(normalized(short))
    if target:
        short, name = target
    if date.startswith('2023'):
        regional = {
            'PSC':'PSOE', 'PSdeG-PSOE':'PSOE', 'PSE-EE (PSOE)':'PSOE', 'PSIB-PSOE':'PSOE', 'PSN-PSOE':'PSOE',
            'SUMAR ARAGÓN':'SUMAR', 'COMPROMÍS':'SUMAR', 'ECP':'SUMAR',
            'MÉS PER MALLORCA-MÉS PER MENORCA-SUMAR':'SUMAR', 'MÉS PER MENORCA-SUMAR':'SUMAR', 'MÉS PER MALLORCA-SUMAR':'SUMAR',
            'ERC-ESQUERRES PER LA INDEPENDÈNCIA':'ERC', 'EH BILDU-INDEPENDENTZIA EZKERRETIK':'EH Bildu',
            'PCTE/ELAK':'PCTE','PCTG':'PCTE','PCTC':'PCTE','ESCONS EN BLANC':'ESCAÑOS EN BLANCO',
        }
        short = regional.get(short, short)
    if date.startswith(('1989', '1993')):
        short = {'PS G/PSOE':'PSOE', 'PSE-EE/PSOE':'PSOE','PSOE.':'PSOE','PSOE-A':'PSOE','PSC-PSOE':'PSOE',
                 'UPN-PP':'PP','PP-C DE G':'PP','IU-CA':'IU','EU-PV':'IU','IU/EU':'IU','IC':'IU','CDS.':'CDS'}.get(short, short)
    formatted = {'B.N.G.':'BNG','U.P.N.':'UPN','A.H.I.':'AHI','C.i.U.':'CiU',
                 'CIU':'CiU','CCa':'CCa','PSOE':'PSOE','PP':'PP','SUMAR':'Sumar','VOX':'Vox',
                 'P.S.O.E.':'PSOE','P.P.':'PP',
                 'EH BILDU':'EH Bildu','JUNTS':'Junts'}
    short = formatted.get(short, short)
    permanent = {'PP':'Partido Popular', 'PSOE':'Partido Socialista Obrero Español', 'Sumar':'Sumar',
                 'EAJ-PNV':'Partido Nacionalista Vasco', 'Vox':'Vox', 'UCD':'Unión de Centro Democrático',
                 'BNG':'Bloque Nacionalista Galego','UPN':'Unión del Pueblo Navarro',
                 'ERC':'Esquerra Republicana de Catalunya','EH Bildu':'Euskal Herria Bildu','Junts':'Junts per Catalunya'}
    return short, permanent.get(short, name or short)


def advances(cache, date):
    if date.startswith(('1989','1993','2023')):
        return {}
    times = fetch_dat(cache, 'congreso', date, '02')[0]
    cuts = [times[30:35], times[35:40]]
    found = {}
    rows = fetch_dat(cache, 'congreso', date, '07')
    # The ministry DAT coding for regions differs from INE's public list.
    ine_by_province = {province:f'{i:02}' for i,(_, codes) in enumerate(REGIONS, 1)
                       for province in codes.split()}
    ine_by_dat_region = {line[9:11]:ine_by_province[line[11:13]] for line in rows if line[11:13] in ine_by_province}
    for line in rows:
        region, province, district = line[9:11], line[11:13], line[13:14]
        if district != '9':
            continue
        key = 'PR' + province if province != '99' else 'CA' + ine_by_dat_region[region] if region != '99' else 'ES'
        points = [(cuts[0], int(line[109:117])), (cuts[1], int(line[117:125]))]
        found[key] = [(time, count) for time, count in points if count > 0 and re.fullmatch(r'(?:0[9]|1[0-9]|20):[0-5][0-9]',time)]
    return found


def build_date(records, provinces, date, chamber, cache, source, digest):
    mappings = headers(cache, chamber, date)
    stats, names = {}, {}
    votes = collections.defaultdict(EMPTY_LIST)
    for label, values in records:
        if label in STATS:
            stats[STATS[label]] = values
            continue
        if not label.startswith(('Votos (','Escaños (')):
            continue
        key, name = party(label[label.index('(')+1:-1], date, mappings)
        names.setdefault(key, name)
        index = int(label.startswith('Escaños'))
        for nums, val in zip(votes[key], values):
            nums[index] += val
    if chamber == 'senado' and date == '2023-07-23' and votes['PP'][43][1] == 2:
        # BOE-A-2023-18907, Teruel. The ministry table lacks the third elected PP senator.
        votes['PP'][43][1] = 3
    incomplete = set()
    if chamber == 'senado':
        for i, voters in enumerate(stats['voters']):
            marks = sum(result[i][0] for result in votes.values())
            if not voters or marks > voters*3:
                incomplete.add(i)
    areas = {}
    all_advances = advances(cache, date) if chamber == 'congreso' else {}
    def area(key, label, province_codes):
        indices = [int(pid)-1 for pid in province_codes]
        missing = incomplete.intersection(indices)
        area_stats = {k:(None if missing and k in BALLOT_FIELDS else sum(v[i] for i in indices)) for k,v in stats.items()}
        voters, census = area_stats['voters'], area_stats['census']
        rows = []
        for party_id, numbers in votes.items():
            count = sum(numbers[i][0] for i in indices)
            seats = sum(numbers[i][1] for i in indices)
            if count or seats:
                rows.append({'id':party_id, 'name':names[party_id], 'votes':count, 'seats':seats})
        rows.sort(key=lambda p: (-p['seats'], -p['votes'], p['id']))
        marks = sum(r['votes'] for r in rows)
        denominator = marks if chamber == 'senado' else area_stats['valid']
        for row in rows:
            row['pct'] = round(100*row['votes']/denominator, 4) if denominator else None
        advances_data = [{'time':time,'voters':count,'pct':round(100*count/area_stats['residentCensus'],4)}
                         for time,count in all_advances.get(key,[]) if 0<count<=area_stats['residentCensus']]
        result = {'name':label, **area_stats, 'seats':sum(r['seats'] for r in rows),
                  'turnout':round(100*voters/census,4) if voters is not None and census else None,
                  'advances':advances_data, 'parties':rows}
        if missing:
            result['note'] = 'La serie de papeletas del Senado está incompleta en este ámbito.'
        if chamber == 'congreso' and marks != area_stats['ballotsForLists']:
            result['reconciliationDifference'] = marks - area_stats['ballotsForLists']
        if voters is not None:
            assert voters == area_stats['valid'] + area_stats['invalid']
            assert area_stats['valid'] == area_stats['blank'] + area_stats['ballotsForLists']
        return result
    areas['ES'] = area('ES','España',PROVINCES)
    for rid,(name,codes) in enumerate(REGIONS,1):
        key = f'CA{rid:02}'
        areas[key] = area(key,name,codes.split())
    for pid, name in provinces.items():
        areas['PR'+pid] = area('PR'+pid,name,[pid])
    expected_seats = 350 if chamber == 'congreso' else 207 if date.startswith('1977') else 208
    assert areas['ES']['seats'] == expected_seats, (date, chamber, areas['ES']['seats'])
    assert sorted(pid for _,codes in REGIONS for pid in codes.split()) == PROVINCES
    assert len(areas) == 72
    return {'date':date,'chamber':chamber,'source':source,'sha256':digest,'areas':areas}


def output(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(',',':'))+'\n', encoding='utf-8')


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir())/'pulso-archive')
    args.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1]/'data'/'archive')
    options = args.parse_args()
    options.cache.mkdir(parents=True, exist_ok=True)
    options.output.mkdir(parents=True, exist_ok=True)
    for chamber in ('congreso','senado'):
        title = chamber.capitalize()
        source = OFFICIAL + 'Elecciones-' + title + '.xlsx'
        raw = download(options.cache, title+'-official.xlsx', source)
        provinces, data = spreadsheet(raw)
        assert all(date in data for date in DATES)
        for date in reversed(DATES):
            built = build_date(data[date], provinces, date, chamber, options.cache, source, hashlib.sha256(raw).hexdigest())
            output(options.output/f'{date}-{chamber}.json', built)
    output(options.output/'index.json', {'source':CATALOG,'elections':[{'id':d,'date':d} for d in reversed(DATES)]})
    print(f'{len(DATES)} convocatorias, ambas cámaras y 72 ámbitos por cámara.')


if __name__ == '__main__':
    main()
