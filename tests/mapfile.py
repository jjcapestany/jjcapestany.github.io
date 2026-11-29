"""Reads and writes Griddle map files (format version 1, see src/map/map-file.js) for the browser tests."""
import json


def decode_cells(text):
    cells = []
    for token in text.split():
        terrain, _, count = token.partition('*')
        cells += [int(terrain)] * (int(count) if count else 1)
    return cells


def decode_objects(entries):
    obj = {}
    for x, y, t, *rest in entries:
        value = rest[0] if rest else None
        if t == 'num': obj[f'{x},{y}'] = {'t': t, 'n': value}
        elif t == 'text': obj[f'{x},{y}'] = {'t': t, 'text': value}
        else: obj[f'{x},{y}'] = {'t': t, 'r': value or 0}
    return obj


def read(text):
    """A map file as {w, h, title, level, base, levels: [{cells, obj}], cells, obj} (cells/obj: the current level)."""
    f = json.loads(text)
    levels = [{'cells': decode_cells(l['cells']), 'obj': decode_objects(l.get('objects', []))} for l in f['levels']]
    current = levels[f['level']]
    return {'w': f['width'], 'h': f['height'], 'title': f['title'], 'style': f['style'], 'level': f['level'],
            'base': f['ground'], 'roomHeight': f['roomHeight'], 'top': f['top'], 'notes': f.get('notes', {}),
            'levels': levels, 'cells': current['cells'], 'obj': current['obj'], 'file': f}


def encode_cells(cells):
    runs, i = [], 0
    while i < len(cells):
        j = i
        while j < len(cells) and cells[j] == cells[i]: j += 1
        runs.append(f'{cells[i]}*{j - i}' if j - i > 1 else str(cells[i])); i = j
    return ' '.join(runs)


def encode_objects(obj):
    out = []
    for k, o in obj.items():
        x, y = map(int, k.split(','))
        out.append([x, y, o['t'], o['n'] if o['t'] == 'num' else o['text'] if o['t'] == 'text' else o.get('r', 0)])
    return out


def write(title, w, h, levels, style='stone', level=0, ground=0, room_height=2, top='indoors', notes=None):
    """A map file as JSON text; levels are [{'cells': [...], 'obj': {"x,y": {...}}}], bottom first."""
    return json.dumps({'format': 'griddle-map', 'version': 1, 'title': title, 'width': w, 'height': h,
                       'style': style, 'top': top, 'roomHeight': room_height, 'ground': ground, 'level': level,
                       'levels': [{'cells': encode_cells(l['cells']), 'objects': encode_objects(l.get('obj', {}))}
                                  for l in levels],
                       'notes': notes or {}})
