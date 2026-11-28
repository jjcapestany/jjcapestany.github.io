"""Checks that Save and Export PNG download real files outside claude.ai.
Run: pip install playwright && playwright install chromium
     python tests/download_test.py"""
import sys
sys.stdout.reconfigure(encoding='utf-8')
import json, os, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve

ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(accept_downloads=True)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)
    with pg.expect_download() as d: pg.click('#save-map')
    f = d.value; m = json.loads(open(f.path(), encoding='utf-8').read())
    check('Save downloads the map JSON', m['w'] > 0 and len(m['cells']) == m['w'] * m['h'], f.suggested_filename)
    with pg.expect_download() as d: pg.click('#export-png')
    f = d.value; head = open(f.path(), 'rb').read(8)
    check('Export PNG downloads an image', head == b'\x89PNG\r\n\x1a\n', f.suggested_filename)
    check('no fallback dialog', pg.is_hidden('#dialog-overlay'))
    check('no page errors', not errs, errs)
    b.close()
sys.exit(0 if ok else 1)
