"""Checks the Patch notes button in headless Chromium: it sits at the bottom of the tool rail and opens the
patch notes (src/data/changelog.js), drawing plain lines and headed sections.
Run: pip install playwright && playwright install chromium
     python tests/changelog_test.py [screenshot_dir]"""
import os, sys
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from server import serve

SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
ok = True
def check(name, cond, info=''):
    global ok; ok &= bool(cond); print(('PASS ' if cond else 'FAIL ') + name, info)

with serve() as url, sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1280, 'height': 760})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(url); pg.wait_for_timeout(400)

    button = pg.locator('#patch-notes').bounding_box()
    rail = pg.locator('#tools').bounding_box()
    check('the button sits at the bottom of the tool rail',
          button and abs((button['y'] + button['height']) - (rail['y'] + rail['height'])) < 12, (button, rail))

    # Draw a sample entry (the real list may still be empty).
    pg.evaluate("""() => import('./src/data/changelog.js').then(m => m.CHANGELOG.splice(0, m.CHANGELOG.length,
      { version: '9.9', date: '2026-12-01', title: 'Test release',
        notes: ['A plain line', { heading: 'Fixed', items: ['A fixed thing', 'Another'] }] },
      { version: '9.8', date: '2026-11-01', notes: ['Older line'] }))""")
    pg.click('#patch-notes'); pg.wait_for_timeout(200)
    text = pg.inner_text('#dialog')
    check('the dialog shows every version, newest first', text.index('Version 9.9') < text.index('Version 9.8'), text)
    check('headings and lines are drawn', 'Test release' in text and 'Fixed' in text
          and pg.locator('#dialog .changelog li').count() == 4)
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        pg.screenshot(path=os.path.join(SHOTS, 'changelog.png'))
    pg.click('#dialog button:has-text("Close")')
    check('Close closes it', pg.is_hidden('#dialog-overlay'))
    check('no page errors', not errs, errs)
    b.close()
print('ALL PASS' if ok else 'SOME FAILED')
sys.exit(0 if ok else 1)
