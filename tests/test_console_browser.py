"""The console in a real browser (1.34.0): every section is wide enough to
read and use on a computer, nothing covers an Approve button, and on a
phone the Sections menu reaches every section, the Orbyt showcase,
AppVault and Pitch Reviews included.

The session is written straight into the test's own database (a device and
a live session for it), so no key or signature is needed. Skipped where
Playwright or its Chromium isn't installed (as tests/test_browser.py).
"""

import hashlib
import sqlite3
import time

import pytest

from tests.test_browser import _free_port, _serve, browser  # noqa: F401

sync_api = pytest.importorskip("playwright.sync_api")

DEVICE = "console-browser-test-device"
TOKEN = "console-browser-test-session-token-0123456789"
# The working sections, each a list with buttons. (The overview tiles at the
# top, such as Applications and Analytics, sit two or three to a row on
# purpose, like a dashboard.)
SECTIONS = ("numbers", "costs", "catalog", "vortex", "showcase", "appvault", "reviews", "early", "creators", "devices")


@pytest.fixture(scope="module")
def console_site(tmp_path_factory):
    """The site with Pitch Review switched on (so its section is there), one
    Orbyt showcase listing waiting for a check, and a signed-in device."""
    port = _free_port()
    db = tmp_path_factory.mktemp("console") / "horizon.db"
    extra = {"MTRX_DB_PATH": str(db), "ORBYT_REVIEW_ENABLED": "1", "STRIPE_SECRET_KEY": "sk_test_not_real",
             "ORBYT_REVIEW_STRIPE_WEBHOOK_SECRET": "whsec_browser_test", "ORBYT_REVIEW_STRIPE_PRICE": "price_review1",
             "MTRX_ALERT_EMAIL": "alerts@example.com", "MTRX_ALERT_FROM": "site@example.com",
             "MTRX_SMTP_HOST": "127.0.0.1", "MTRX_SMTP_PORT": str(_free_port())}
    for url in _serve(tmp_path_factory, extra, port):
        now = time.time()
        with sqlite3.connect(db) as conn:
            conn.execute("INSERT INTO devices (id, name, public_key, created_at) VALUES (?, ?, ?, ?)",
                         (DEVICE, "Test laptop", b"\0" * 65, now))
            conn.execute("INSERT INTO sessions (token_hash, device_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
                         (hashlib.sha256(TOKEN.encode()).hexdigest(), DEVICE, now, now + 3600))
            conn.execute(
                "INSERT INTO showcase_listings (id, status, name, line, audience, description, stage, looking, link, "
                "builder, email, contact_on, hidden, created_at, updated_at) "
                "VALUES ('sc-console-01', 'pending', 'Kettle Club', 'Shared kettles for office floors', 'Offices', "
                "'A prototype in two offices.', 'prototype', 'investors', '', 'Ada B', 'ada@example.com', 1, 0, ?, ?)",
                (now, now))
        yield url


def _console(browser, url, width, height):  # noqa: F811
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 800,
                                  has_touch=width < 800)
    context.add_cookies([{"name": name, "value": value, "url": url} for name, value in
                         (("mh_d", DEVICE), ("mh_s", TOKEN))])
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"{url}/console", wait_until="load")
    page.wait_for_selector("#sc-waiting li")
    return context, page, errors


@pytest.mark.parametrize("width", [1280, 1024])
def test_every_console_section_is_wide_and_nothing_covers_approve(console_site, browser, width):  # noqa: F811
    context, page, errors = _console(browser, console_site, width, 800)
    widths = page.evaluate("ids => Object.fromEntries(ids.filter(id => document.getElementById(id)).map(id => [id, "
                           "Math.round(document.getElementById(id).getBoundingClientRect().width)]))", list(SECTIONS))
    assert {"showcase", "appvault", "reviews", "vortex", "numbers"} <= set(widths), widths
    narrow = {k: v for k, v in widths.items() if v < 600}
    assert not narrow, (width, widths)
    # The three lists that were squeezed into one column take the whole row.
    for sid in ("showcase", "appvault", "reviews"):
        assert widths[sid] >= widths["vortex"] - 2, (width, widths)
        height = page.evaluate(f"document.getElementById('{sid}').getBoundingClientRect().height")
        assert height < 2500, (sid, height)
    # The waiting listing's Approve button is the thing under the pointer.
    button = page.locator("#sc-waiting button.go").first
    button.scroll_into_view_if_needed()
    hit = page.evaluate("""b => { const r = b.getBoundingClientRect();
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return at === b || b.contains(at); }""", button.element_handle())
    assert hit
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    assert not errors, errors
    context.close()


@pytest.mark.parametrize("size", [(375, 667), (320, 640)])
def test_the_phone_sections_menu_reaches_every_section(console_site, browser, size):  # noqa: F811
    width, height = size
    context, page, errors = _console(browser, console_site, width, height)
    assert page.is_visible("#phone-nav > summary")
    hrefs = page.eval_on_selector_all("#phone-nav nav a", "as => as.map(a => a.getAttribute('href'))")
    for sid in ("#showcase", "#appvault", "#reviews", "#vortex", "#numbers", "#devices"):
        assert sid in hrefs, hrefs
    page.click("#phone-nav > summary")
    menu = page.locator("#phone-nav nav")
    assert menu.is_visible()
    box = menu.bounding_box()
    assert box["x"] >= 0 and box["x"] + box["width"] <= width, box
    page.click('#phone-nav nav a[href="#appvault"]')
    page.wait_for_function("() => Math.abs(document.getElementById('appvault').getBoundingClientRect().top) < 200")
    assert not page.evaluate("document.getElementById('phone-nav').open")
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    assert not errors, errors
    context.close()
