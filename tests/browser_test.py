"""Loads index.html in headless Chromium, uploads the reference screenshot (eval/rfc.webp),
sets 114 squares and scores the auto-built map against eval/truth.json.
Run: pip install playwright numpy pillow scipy && playwright install chromium
     python tests/browser_test.py"""
import sys
sys.stdout.reconfigure(encoding='utf-8')
import json, os, sys, numpy as np
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'eval'))
from algo import score
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
import mapfile
t = json.load(open(os.path.join(ROOT, 'eval', 'truth.json')))
T = np.array(t['cells']).reshape(t['h'], t['w'])
with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)
    pg.set_input_files('#screenshot-input', os.path.join(ROOT, 'eval', 'rfc.webp')); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{const a=document.getElementById('auto-columns');a.value=114;a.dispatchEvent(new Event('input'))}"); pg.wait_for_timeout(900)
    m = mapfile.read(pg.evaluate("localStorage.getItem('dmm.map')"))
    o = np.array(m['cells']).reshape(m['h'], m['w'])
    print('accuracy, per-class (recall, precision):', score(o, T))
    print('page errors:', errs or 'none')
