"""Checks that Save and Export PNG download real files outside claude.ai.
Run: pip install playwright && playwright install chromium
     python tests/download_test.py"""
import sys
sys.stdout.reconfigure(encoding='utf-8')
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
import mapfile

ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(accept_downloads=True)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)
    start = mapfile.read(pg.evaluate(
        "import('./src/map/map-file.js').then(f => import('./src/app/state.js').then(s => f.writeMapFile(s.editor.map)))"))
    floor = [i for i, c in enumerate(start['cells']) if c == 1]
    check('first visit starts with one empty 10x8 room', start['title'] == 'Untitled dungeon' and len(floor) == 80
          and not start['obj'] and len(start['levels']) == 2, f"{start['w']}x{start['h']}, {len(floor)} floor squares")
    # Open a multi-level test map (tests/fixtures).
    pg.set_input_files('#open-map', files=[{'name': 'drowned-vault.json', 'mimeType': 'application/json', 'buffer': open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'drowned-vault.json'), 'rb').read()}]); pg.wait_for_timeout(500)
    with pg.expect_download() as d: pg.click('#save-map')
    f = d.value; text = open(f.path(), encoding='utf-8').read(); m = mapfile.read(text)
    check('Save downloads a version 1 map file', m['file']['format'] == 'griddle-map' and m['file']['version'] == 1
          and all(len(l['cells']) == m['w'] * m['h'] for l in m['levels']) and len(m['levels']) > 1, f.suggested_filename)
    # Saving on another level records that level; opening the first file and saving again gives the same file.
    pg.keyboard.press('PageDown'); pg.wait_for_timeout(200)
    with pg.expect_download() as d: pg.click('#save-map')
    other = open(d.value.path(), encoding='utf-8').read()
    check('the level being edited is saved', json.loads(other)['level'] != json.loads(text)['level'])
    pg.wait_for_timeout(500)
    check('the autosave is the same map file', pg.evaluate("localStorage.getItem('dmm.map')") == other)
    pg.set_input_files('#open-map', files=[{'name': 'm.json', 'mimeType': 'application/json', 'buffer': text.encode()}])
    pg.wait_for_timeout(500)
    with pg.expect_download() as d: pg.click('#save-map')
    again = open(d.value.path(), encoding='utf-8').read()
    check('a saved map opens back unchanged', again == text, f'{len(text)} bytes')
    # The sample has floors on several levels, so Export asks: whole map or this level only.
    pg.click('#export-png')
    check('export asks whole map or this level', pg.is_visible('input[name="export-scope"][value="level"]'))
    with pg.expect_download() as d: pg.click('#export-go')
    f = d.value; whole = open(f.path(), 'rb').read(); head = whole[:8]
    check('Export PNG downloads an image', head == b'\x89PNG\r\n\x1a\n', f.suggested_filename)
    pg.click('#export-png'); pg.check('input[name="export-scope"][value="level"]')
    with pg.expect_download() as d: pg.click('#export-go')
    f = d.value; only = open(f.path(), 'rb').read()
    check('this-level export is named and differs', f.suggested_filename.endswith(' only.png') and only != whole, f.suggested_filename)
    check('no fallback dialog', pg.is_hidden('#dialog-overlay'))

    # New asks about the current map: Cancel keeps it, Save downloads it and then starts a blank map.
    pg.click('#new-menu'); pg.click('#new-map')
    check('New asks save / discard / cancel', all(pg.is_visible(s) for s in ('#new-save', '#new-discard', '#new-cancel')))
    pg.click('#new-cancel'); pg.wait_for_timeout(200)
    title = pg.input_value('#map-title')
    check('Cancel keeps the map', title == 'The Drowned Vault' and pg.is_hidden('#dialog-overlay'), title)
    pg.click('#new-menu'); pg.click('#new-map')
    with pg.expect_download() as d: pg.click('#new-save')
    pg.wait_for_timeout(300)
    title = pg.input_value('#map-title')
    check('Save downloads the map, then starts a blank one', d.value.suggested_filename == 'The Drowned Vault.json' and title != 'The Drowned Vault', f'{d.value.suggested_filename} / {title}')
    pg.click('#new-menu'); pg.click('#new-map'); pg.wait_for_timeout(200)
    check('New on a blank map does not ask', pg.is_hidden('#dialog-overlay'))
    check('no page errors', not errs, errs)
    b.close()
sys.exit(0 if ok else 1)
