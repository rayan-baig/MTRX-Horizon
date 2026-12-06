"""AppVault in a real browser (1.32.0): the cards, search and filters, an
app's shareable details view, Buy and Get it free, the sell form with its
fee line, the manage page, My AppVault and the thanks page, at 320px, 375px
and 1280px wide, with no sideways scroll and no script errors.

The server is real, with pretend Stripe settings so selling is open; the
requests that would reach Stripe or send an email are answered by the test,
so nothing leaves this computer.

Skipped where Playwright or its Chromium isn't installed (as
tests/test_browser.py).
"""

import hashlib
import json
import sqlite3
import time

import pytest

from tests.test_browser import _free_port, _serve, browser, site  # noqa: F401

sync_api = pytest.importorskip("playwright.sync_api")

WIDTHS = ((320, 640), (375, 667), (1280, 800))
BUILDER = "builder.private@example.com"
BUYER = "buyer.private@example.com"
MANAGE_TOKEN = "m" * 43
ME_TOKEN = "b" * 43
FILE = b"PK\x03\x04 a pretend zip for the browser test"
# id, name, line, description, category, platforms, price type, cents, web, support, builder, charges
LISTINGS = [
    ("avtest-free01", "Pocket Planner", "Plan your week in two minutes", "A small planner.\nWorks offline.",
     "productivity", "windows,mac", "free", 0, "https://planner.example/app", "https://planner.example/help",
     "Ada B", 0),
    ("avtest-paid01", "Shelf Swap Pro", "Swap books with neighbours", "Launched last month.", "utilities", "web",
     "once", 499, "https://shelfswap.example/app", "help@example.com", "Sam", 1),
    ("avtest-long01", "Supercalifragilisticexpialidociousness", "A very long name to check that cards never push "
     "the page sideways on the smallest phones", "x " * 300, "games", "android,ios", "monthly", 299, "https://long.example/" + "a" * 120, "",
     "Grace", 1),
]


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


@pytest.fixture(scope="module")
def vault_site(tmp_path_factory):
    """Email (to a closed port: nothing is ever sent), the public address and
    pretend Stripe settings, so listing and selling are open; three approved
    apps, one with a file on disk, a manage link and a buyer's link."""
    port = _free_port()
    db = tmp_path_factory.mktemp("appvault") / "horizon.db"
    url = f"http://127.0.0.1:{port}"
    extra = {"MTRX_DB_PATH": str(db), "MTRX_SMTP_HOST": "127.0.0.1", "MTRX_SMTP_PORT": str(_free_port()),
             "MTRX_ALERT_FROM": "site@example.com", "MTRX_PUBLIC_URL": url,
             "STRIPE_SECRET_KEY": "sk_test_not_a_real_key", "APPVAULT_STRIPE_WEBHOOK_SECRET": "whsec_not_real"}
    for served in _serve(tmp_path_factory, extra, port):
        now = time.time()
        files = db.parent / "appvault-files"
        files.mkdir(exist_ok=True)
        (files / "avtest-ver01.bin").write_bytes(FILE)
        with sqlite3.connect(db) as conn:
            for i, (lid, name, line, desc, cat, plat, kind, cents, web, support, builder, charges) in enumerate(LISTINGS):
                conn.execute(
                    "INSERT INTO appvault_listings (id, status, name, line, description, category, platforms, price_type, "
                    "price_cents, currency, web, support, builder, email, stripe_account, charges_enabled, "
                    "payouts_enabled, details_submitted, created_at, updated_at, approved_at) "
                    "VALUES (?, 'approved', ?, ?, ?, ?, ?, ?, ?, 'usd', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (lid, name, line, desc, cat, plat, kind, cents, web, support, builder, BUILDER,
                     f"acct_test{i}" if charges else "", charges, charges, charges, now, now, now - i))
            conn.execute("INSERT INTO appvault_versions (id, listing_id, label, ext, size, sha256, status, created_at, "
                         "decided_at) VALUES ('avtest-ver01', 'avtest-free01', '1.0.0', 'zip', ?, ?, 'approved', ?, ?)",
                         (len(FILE), hashlib.sha256(FILE).hexdigest(), now, now))
            conn.execute("INSERT INTO appvault_tokens (token_hash, listing_id, created_at) VALUES (?, 'avtest-free01', ?)",
                         (_hash(MANAGE_TOKEN), now))
            conn.execute("INSERT INTO appvault_buyers (id, email, created_at) VALUES ('avtest-buyer1', ?, ?)", (BUYER, now))
            conn.execute("INSERT INTO appvault_buyer_tokens (token_hash, buyer_id, created_at) VALUES (?, 'avtest-buyer1', ?)",
                         (_hash(ME_TOKEN), now))
            conn.execute("INSERT INTO appvault_purchases (id, listing_id, buyer_id, kind, status, key_hash, key_hint, "
                         "created_at, updated_at) VALUES ('avtest-buy01', 'avtest-free01', 'avtest-buyer1', 'free', "
                         "'active', ?, 'WXYZ', ?, ?)", (_hash("AV" + "A" * 24), now, now))
        yield served


def _watch(page):
    """Script errors on the page (and console errors), kept to look at."""
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console: {m.text}")
            if m.type == "error" and "Failed to load resource" not in m.text else None)
    return errors


def _fits(page, width):
    sideways = page.evaluate("() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]")
    assert sideways[0] <= width and sideways[1] <= width, (width, sideways)


def _context(browser, width, height):  # noqa: F811
    return browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 800,
                               has_touch=width < 800)


@pytest.mark.parametrize("size", WIDTHS, ids=[f"{w}px" for w, _ in WIDTHS])
def test_appvault_fits_every_width_with_no_errors(vault_site, browser, size):  # noqa: F811
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{vault_site}/appvault", wait_until="load")
    page.evaluate("document.fonts.ready")
    assert page.locator(".av-card:visible").count() == 3
    assert "3 apps" in page.inner_text("#av-count")
    _fits(page, width)
    rights = page.eval_on_selector_all(".av-card", "cs => cs.map(c => Math.round(c.getBoundingClientRect().right))")
    assert max(rights) <= width, (width, rights)
    # 1.34.0: each card has its initials tile, and on a computer the whole
    # first row of apps is on the first screen.
    assert page.locator(".av-card .av-mono").count() == 3
    assert page.inner_text("#a-avtest-free01 .av-mono") == "PP"
    # (The test's third app has a very long name on purpose: its name and
    # line are on screen, its button may not be.)
    if width >= 1280:
        bottom = page.eval_on_selector("#a-avtest-free01", "c => Math.round(c.getBoundingClientRect().bottom)")
        lines = page.eval_on_selector_all(".av-card .sc-line", "ls => ls.map(l => Math.round(l.getBoundingClientRect().bottom))")
        assert bottom <= height and max(lines[:3]) <= height, (bottom, lines)
    # The money and the Orbyt difference are said plainly, and no email shows.
    text = page.inner_text("body")
    assert "5%" in text and "Orbyt" in text
    assert BUILDER not in page.content() and "help@example.com" not in page.content()
    # An app's own link opens its details, with everything inside the page.
    for lid in ("avtest-free01", "avtest-paid01", "avtest-long01"):
        page.goto(f"{vault_site}/appvault#a-{lid}", wait_until="load")
        page.wait_for_selector("#av-detail", state="visible")
        assert page.is_hidden("#browse")
        _fits(page, width)
        detail = page.eval_on_selector("#av-detail", "e => e.getBoundingClientRect().right")
        assert detail <= width, (width, lid, detail)
    assert page.inner_text("#av-d-price") == "$2.99 a month"
    assert page.is_visible("#av-d-buy") and page.inner_text("#av-buy-go").startswith("Subscribe")
    # The sell form, its ticks and its fee line.
    page.goto(f"{vault_site}/appvault#sell", wait_until="load")
    page.wait_for_selector("#av-sell-form", state="visible")
    _fits(page, width)
    for tick in ("adult", "own", "clean"):
        assert page.locator(f'#av-sell-form input[name="{tick}"]').count() == 1
    # The manage page with its link, and with a link that isn't right.
    page.goto(f"{vault_site}/appvault/manage#avtest-free01.{MANAGE_TOKEN}", wait_until="load")
    page.wait_for_function("() => /Pocket Planner/.test(document.getElementById('av-m-state').textContent)")
    page.wait_for_selector("#av-m-body", state="visible")
    _fits(page, width)
    assert page.input_value('#av-m-form input[name="name"]') == "Pocket Planner"
    page.goto("about:blank")
    page.goto(f"{vault_site}/appvault/manage#avtest-free01.{'x' * 43}", wait_until="load")
    page.wait_for_function("() => /isn't right/.test(document.getElementById('av-m-state').textContent)")
    _fits(page, width)
    # My AppVault: the app, its key's last four, a download button.
    page.goto(f"{vault_site}/appvault/me#avtest-buyer1.{ME_TOKEN}", wait_until="load")
    page.wait_for_function("() => /1 app/.test(document.getElementById('av-me-state').textContent)")
    assert "WXYZ" in page.inner_text("#av-me-list") and "Pocket Planner" in page.inner_text("#av-me-list")
    assert BUYER not in page.content()
    _fits(page, width)
    # The thanks page with nothing to claim.
    page.goto(f"{vault_site}/appvault/thanks", wait_until="load")
    page.wait_for_function("() => /in your email/.test(document.getElementById('av-t-state').textContent)")
    _fits(page, width)
    assert errors == [], errors
    context.close()


def test_search_filters_and_the_details_view(vault_site, browser):  # noqa: F811
    context = _context(browser, 375, 667)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{vault_site}/appvault", wait_until="load")
    page.fill("#av-q", "planner")
    assert page.locator(".av-card:visible").count() == 1
    assert "1 of 3 apps" in page.inner_text("#av-count")
    page.fill("#av-q", "")
    # 1.35.0: on a phone, Category, Platform and Price wait behind Filters.
    assert not page.is_visible("#av-price")
    page.click("#av-filter-toggle")
    assert page.get_attribute("#av-filter-toggle", "aria-expanded") == "true"
    page.select_option("#av-price", "monthly")
    assert page.locator(".av-card:visible").count() == 1
    page.select_option("#av-price", "")
    page.fill("#av-q", "nothing matches this")
    assert page.is_visible("#av-none")
    page.click("#av-reset")
    assert page.locator(".av-card:visible").count() == 3
    # Opening a card shows the details; "All apps" goes back.
    page.click('.av-card[data-id="avtest-paid01"] .av-open')
    page.wait_for_selector("#av-detail", state="visible")
    assert page.inner_text("#av-d-name") == "Shelf Swap Pro" and page.inner_text("#av-d-price") == "$4.99"
    # A paid app's web link is only for its buyers.
    assert "shelfswap.example" not in page.inner_text("#av-detail")
    assert "#a-avtest-paid01" in page.inner_text("#av-d-link")
    page.click("#av-back")
    page.wait_for_selector("#browse", state="visible")
    assert page.is_hidden("#av-detail")
    # A link to an app that isn't there says so.
    page.goto(f"{vault_site}/appvault#a-nosuchapp01", wait_until="load")
    page.wait_for_function("() => /isn't on AppVault/.test(document.getElementById('av-count').textContent)")
    assert errors == [], errors
    context.close()


def test_buy_needs_the_age_tick_and_goes_to_stripe(vault_site, browser):  # noqa: F811
    context = _context(browser, 375, 667)
    page = context.new_page()
    errors = _watch(page)
    asked = []

    def checkout(route):
        asked.append(json.loads(route.request.post_data))
        route.fulfill(status=200, content_type="application/json",
                      body=json.dumps({"url": "https://checkout.stripe.com/c/pay/cs_test_browser"}))
    page.route("**/api/appvault/checkout", checkout)
    page.route("https://checkout.stripe.com/**", lambda route: route.fulfill(status=200, content_type="text/html",
                                                                          body="<title>Stripe stand-in</title>"))
    page.goto(f"{vault_site}/appvault#a-avtest-paid01", wait_until="load")
    page.wait_for_selector("#av-d-buy", state="visible")
    page.click("#av-buy-go")
    assert "18" in page.inner_text("#av-buy-error") and asked == []
    page.check("#av-buy-adult")
    page.click("#av-buy-go")
    page.wait_for_url("https://checkout.stripe.com/**")
    assert asked == [{"app": "avtest-paid01", "adult": True}]
    assert errors == [], errors
    context.close()


def test_get_it_free_and_just_download(vault_site, browser):  # noqa: F811
    context = _context(browser, 320, 640)
    page = context.new_page()
    errors = _watch(page)
    sent = []

    def free(route):
        sent.append(json.loads(route.request.post_data))
        route.fulfill(status=200, content_type="application/json",
                      body=json.dumps({"ok": True, "message": "If that address can get this app, a link is on its way."}))
    page.route("**/api/appvault/free", free)
    page.goto(f"{vault_site}/appvault#a-avtest-free01", wait_until="load")
    page.wait_for_selector("#av-free", state="visible")
    assert page.is_hidden("#av-d-buy")
    assert page.get_attribute("#av-free-download", "href").endswith("/appvault/get/avtest-free01")
    page.click('#av-free button[type="submit"]')
    assert sent == [] and page.inner_text('#av-free [data-msg-for="email"]')
    page.fill('#av-free input[name="email"]', "someone@example.com")
    page.check('#av-free input[name="adult"]')
    page.click('#av-free button[type="submit"]')
    page.wait_for_function("() => /on its way/.test(document.querySelector('#av-free [data-sent]').textContent)")
    assert sent and sent[0]["app"] == "avtest-free01" and sent[0]["website"] == ""
    _fits(page, 320)
    # The download itself is an attachment that never opens as a page.
    with page.expect_download() as got:
        page.click("#av-free-download")
    assert got.value.suggested_filename == "pocket-planner-1.0.0.zip"
    assert errors == [], errors
    context.close()


OPEN_ALL = """() => { const all = [...document.querySelectorAll('details')]; all.forEach((d) => { d.open = true; });
  return all.length; }"""


@pytest.mark.parametrize("size", ((320, 640), (375, 667)), ids=["320px", "375px"])
def test_every_good_to_know_answer_opens_inside_the_page(vault_site, browser, size):  # noqa: F811
    """1.39.0: opening "For builders: checking a licence key" made AppVault
    634px wide on a phone (its code sample stretched the grid). Every
    details block on every page here opens inside the page: AppVault, its
    manage, My AppVault and thanks pages, Genesis and Orbyt."""
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{vault_site}/appvault#faq", wait_until="load")
    page.wait_for_selector("#licence-api summary", state="visible")
    page.click("#licence-api summary")
    page.wait_for_selector("#licence-api .av-code", state="visible")
    _fits(page, width)
    box = page.eval_on_selector("#licence-api .av-code", "e => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }")
    assert box[0] >= 0 and box[1] <= width, (width, box)
    for path, ready in ((f"/appvault#faq", "#licence-api"),
                        (f"/appvault/manage#avtest-free01.{MANAGE_TOKEN}", "#av-m-body"),
                        (f"/appvault/me#avtest-buyer1.{ME_TOKEN}", "#av-me-list"),
                        ("/appvault/thanks", "#av-t-state"),
                        ("/genesis", "main"), ("/orbyt", "main")):
        page.goto("about:blank")
        page.goto(vault_site + path, wait_until="load")
        page.wait_for_selector(ready, state="visible")
        page.evaluate("document.fonts.ready")
        opened = page.evaluate(OPEN_ALL)
        page.wait_for_function("() => [...document.querySelectorAll('details')].every((d) => d.open)")
        _fits(page, width)
        outside = page.evaluate(f"""() => [...document.querySelectorAll('details, details *')]
          .filter((e) => e.getClientRects().length && getComputedStyle(e).position !== 'fixed'
            && !e.closest('.av-code, .app-menu') && e.getBoundingClientRect().right > {width} + 1)
          .map((e) => e.tagName + '.' + e.className)""")
        assert outside == [], (path, width, opened, outside)
    assert errors == [], errors
    context.close()


# Pilot's visible parts that cross the focused field, pushed to window.__overlaps.
OVER_FIELD = """const f = document.activeElement.getBoundingClientRect();
  for (const e of document.querySelectorAll('.pilot-root, .pilot-root *')) {
    const st = getComputedStyle(e); const r = e.getBoundingClientRect();
    if (!e.getClientRects().length || st.visibility === 'hidden' || st.display === 'none' || +st.opacity === 0) continue;
    if (r.width < 4 || r.height < 4 || e.closest('.pilot-panel')) continue;
    if (r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top)
      window.__overlaps.push(e.className + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
  }"""


@pytest.mark.parametrize("size", ((375, 740), (1280, 800)), ids=["375px", "1280px"])
def test_a_genesis_project_fills_the_form_and_the_focus_moves_on(vault_site, browser, size):  # noqa: F811
    """1.38.0: after "Sell it on AppVault" fills the form from a Genesis
    project, the focus is on the first field still empty, in view."""
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{vault_site}/genesis", wait_until="load")
    page.evaluate("""() => { const G = window.GenesisStore;
      const made = G.create({ name: 'Paw Board', pitch: 'A noticeboard app for lost pets on my street', audience: 'Neighbours' });
      G.open(localStorage).save([made.project]); G.offerToAppVault(sessionStorage, made.project.id); }""")
    page.goto(f"{vault_site}/appvault#sell", wait_until="load")
    page.wait_for_selector("#av-genesis-note", state="visible")
    assert page.input_value('#av-sell-form input[name="name"]') == "Paw Board"
    page.wait_for_function("() => document.activeElement && document.activeElement.name === 'category'")
    assert page.evaluate("() => { const r = document.activeElement.getBoundingClientRect();"
                         " return r.top >= 0 && r.bottom <= innerHeight; }")
    # 1.39.0: Pilot's robot never stands over the field being filled in (at
    # 375 px it covered the focused Category): a focused field is one of the
    # things it keeps clear of. Watched for two seconds once Pilot is on.
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')"
                           " && document.querySelector('.pilot-launcher')")
    page.wait_for_function(f"() => {{ window.__overlaps = window.__overlaps || []; {OVER_FIELD}; return true; }}")
    page.evaluate(f"() => {{ window.__watch = setInterval(() => {{ {OVER_FIELD}; }}, 100); }}")
    page.wait_for_timeout(2000)
    over = page.evaluate("() => { clearInterval(window.__watch); return window.__overlaps; }")
    assert page.evaluate("() => document.activeElement.name") == "category"
    assert over == [], over[:3]
    assert errors == []
    context.close()


@pytest.mark.parametrize("size", WIDTHS, ids=[f"{w}px" for w, _ in WIDTHS])
def test_the_sell_form_shows_the_fee_and_checks_before_sending(vault_site, browser, size):  # noqa: F811
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    sent = []

    def submit(route):
        sent.append(json.loads(route.request.post_data))
        route.fulfill(status=200, content_type="application/json",
                      body=json.dumps({"ok": True, "message": "Received. Check your email for your private manage link."}))
    page.route("**/api/appvault/submit", submit)
    page.goto(f"{vault_site}/appvault#sell", wait_until="load")
    form = "#av-sell-form"
    assert page.is_hidden(f"{form} .av-paid >> nth=0")
    page.click(f'{form} button[type="submit"]')
    assert sent == [] and page.inner_text(f'{form} [data-msg-for="name"]')
    # 1.38.0: focus moves to the first wrong field on the page, in view.
    in_view = ("() => { const a = document.activeElement, r = a.getBoundingClientRect();"
               " return [a.name, r.top >= 0 && r.bottom <= innerHeight]; }")
    page.wait_for_function("() => document.activeElement && document.activeElement.name === 'name'")
    assert page.evaluate(in_view) == ["name", True]
    page.fill(f'{form} input[name="name"]', "Pocket Planner Two")
    page.fill(f'{form} input[name="line"]', "Plan your month in two minutes")
    page.evaluate("scrollTo(0, 0)")
    page.click(f'{form} button[type="submit"]')
    page.wait_for_function("() => document.activeElement && document.activeElement.name === 'description'")
    assert page.evaluate(in_view) == ["description", True] and sent == []
    page.fill(f'{form} textarea[name="description"]', "A bigger planner. Works offline, syncs nowhere.")
    page.select_option(f'{form} select[name="category"]', "productivity")
    page.click(f'{form} label.v-chip:has(input[name="platforms"][value="windows"])')
    page.click(f'{form} label.v-chip:has(input[name="price_type"][value="once"])')
    page.fill(f'{form} input[name="amount"]', "10")
    line = page.inner_text("#av-fee-line")
    assert "$0.50 (5%)" in line and "$9.50" in line, line
    page.click(f'{form} label.v-chip:has(input[name="price_type"][value="monthly"])')
    assert page.inner_text("#av-fee-line").startswith("Each month")
    page.fill(f'{form} input[name="builder"]', "Ada B")
    page.fill(f'{form} input[name="email"]', "builder@example.com")
    for tick in ("adult", "own", "clean"):
        page.check(f'{form} input[name="{tick}"]')
    _fits(page, width)
    page.click(f'{form} button[type="submit"]')
    page.wait_for_timeout(300)
    said = page.eval_on_selector_all(f"{form} [data-msg-for], {form} [data-error]",
                                     "ms => ms.map(m => m.textContent.trim()).filter(Boolean)")
    assert said == [], said
    page.wait_for_selector("#av-received", state="visible")
    assert sent and sent[0]["price_type"] == "monthly" and sent[0]["amount"] == "10"
    assert sent[0]["adult"] is True and sent[0]["own"] is True and sent[0]["clean"] is True
    _fits(page, width)
    assert errors == [], errors
    context.close()


@pytest.mark.parametrize("size", WIDTHS, ids=[f"{w}px" for w, _ in WIDTHS])
def test_the_apps_list_intro_and_demo_fit_and_the_demo_runs(vault_site, browser, size):  # noqa: F811
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{vault_site}/apps", wait_until="load")
    assert "AppVault" in page.inner_text("body")
    _fits(page, width)
    page.goto(f"{vault_site}/apps/appvault", wait_until="load")
    assert "5%" in page.inner_text("body")
    _fits(page, width)
    page.goto(f"{vault_site}/apps/appvault/demo", wait_until="load")
    page.wait_for_selector("#demo .ob-path")
    page.click("#demo .ob-path >> nth=0")
    page.click("#demo .btn-solid >> nth=0")
    page.wait_for_selector("#demo .av-demo-key")
    assert "95%" in page.inner_text("#demo") and "5%" in page.inner_text("#demo")
    _fits(page, width)
    assert errors == [], errors
    context.close()


@pytest.mark.parametrize("size", ((375, 667), (1280, 800)), ids=["375px", "1280px"])
def test_send_my_link_again_with_email_off_says_so_without_an_error(site, browser, size):  # noqa: F811
    """1.39.0: with the site's email off, "Send me my link again" asked the
    server anyway and the console logged its 503. The page knows email is
    off: it says the same words itself, and nothing is sent."""
    width, height = size
    context = _context(browser, width, height)
    page = context.new_page()
    errors = _watch(page)
    asked = []
    page.on("request", lambda r: asked.append(r.url) if "/api/appvault/resend" in r.url else None)
    page.goto(f"{site}/appvault", wait_until="load")
    assert page.get_attribute("#appvault", "data-mail") == ""
    page.fill('#av-resend input[name="email"]', "buyer.private@example.com")
    page.click('#av-resend button[type="submit"]')
    page.wait_for_function("() => /can't send email from the site just now/.test("
                           "document.querySelector('#av-resend [data-error]').textContent)")
    assert "a new My AppVault link can't be sent" in page.inner_text("#av-resend [data-error]")
    assert page.inner_text("#av-resend [data-sent]") == ""
    assert asked == [] and errors == [], (asked, errors)
    _fits(page, width)
    context.close()
