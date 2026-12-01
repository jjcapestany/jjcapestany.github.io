"""Checks the Templates button in headless Chromium: the dialog lists the templates with a picture, picking one
asks about the current map first, opens the template, and Undo brings the old map back.
Run: pip install playwright && playwright install chromium
     python tests/templates_test.py [screenshot_dir]"""
import os, sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve
import mapfile

SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

def saved(pg):
    pg.wait_for_timeout(500)
    return mapfile.read(pg.evaluate("localStorage.getItem('dmm.map')"))

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 860})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)

    pg.click('#new-menu'); pg.click('#open-template'); pg.wait_for_selector('.template')
    cards = pg.locator('.template')
    check('the dialog lists the templates', cards.count() >= 1 and 'Molten Chasm' in cards.first.inner_text(),
          cards.first.inner_text())
    painted = pg.evaluate("""() => { const c = document.querySelector('.template-thumb');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set();
      for (let i = 0; i < d.length; i += 64) seen.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return seen.size; }""")
    check('each template has a picture', painted > 5, f'{painted} colours')
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True); pg.locator('#dialog').screenshot(path=os.path.join(SHOTS, 'templates.png'))

    pg.click('#dialog-overlay .dialog button:has-text("Cancel")')
    check('Cancel closes the dialog', pg.is_hidden('#dialog-overlay'))

    # The untouched starter room is replaced without asking; a map with work in it asks first.
    pg.click('#new-menu'); pg.click('#open-template'); pg.wait_for_selector('.template'); cards.first.click(); pg.wait_for_timeout(300)
    check('the starter room is replaced without asking', pg.is_hidden('#dialog-overlay')
          and pg.input_value('#map-title') == 'Molten Chasm', pg.input_value('#map-title'))
    pg.set_input_files('#open-map', files=[{'name': 'drowned-vault.json', 'mimeType': 'application/json', 'buffer': open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures', 'drowned-vault.json'), 'rb').read()}]); pg.wait_for_timeout(500)
    pg.click('#new-menu'); pg.click('#open-template'); pg.wait_for_selector('.template'); cards.first.click()
    check('picking one asks about the current map', pg.is_visible('#new-discard'))
    pg.click('#new-discard'); pg.wait_for_timeout(300)
    m = saved(pg)
    check('the template opens', pg.input_value('#map-title') == 'Molten Chasm' and len(m['levels']) == 5
          and m['style'] == 'molten' and sum(len(l['obj']) for l in m['levels']) == 62, m['title'])
    pg.click('#undo'); pg.wait_for_timeout(300)
    check('Undo brings the old map back', pg.input_value('#map-title') == 'The Drowned Vault', pg.input_value('#map-title'))
    pg.click('#new-menu'); pg.click('#new-map'); pg.click('#new-discard'); pg.wait_for_timeout(300)
    pg.click('#new-menu'); pg.click('#open-template'); pg.wait_for_selector('.template'); cards.first.click(); pg.wait_for_timeout(300)
    check('from a blank map it opens without asking', pg.is_hidden('#dialog-overlay')
          and pg.input_value('#map-title') == 'Molten Chasm')
    pg.wait_for_timeout(600); pg.reload(); pg.wait_for_timeout(500)   # after the autosave (400 ms)
    check('the opened template is what loads next time', pg.input_value('#map-title') == 'Molten Chasm')
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
sys.exit(0 if ok else 1)
