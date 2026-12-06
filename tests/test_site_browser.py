"""Home, Genesis and Orbyt (1.22.0) in a real browser: what only layout can
show. The server and browser come from tests/test_browser.py (skipped there
too where Playwright or its Chromium isn't installed; CI has both)."""

import pytest

from tests.test_browser import _phone, browser, site, sync_api  # noqa: F401

SEED = """() => {
  const S = window.GenesisStore;
  const made = S.create({ name: "Paw Board", pitch: "A noticeboard app for lost pets on my street", audience: "Neighbours with pets" });
  S.open(localStorage).save([made.project]);
}"""


def _computer(browser, width=1440, height=900):
    return browser.new_context(viewport={"width": width, "height": height})


def test_genesis_welcome_back_ticks_the_next_steps_beside_the_greeting(site, browser):
    """A returning visitor on a computer: the next three steps fill the right
    half of the welcome, and ticking one saves it and brings the next one
    up. The project's name is plain words; Continue is the one way in."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="load")
    page.wait_for_selector(".g-continue-tick")
    title = page.eval_on_selector(".g-continue-title", "e => e.getBoundingClientRect().toJSON()")
    steps = page.eval_on_selector(".g-continue-next", "e => e.getBoundingClientRect().toJSON()")
    assert steps["left"] > title["right"] and steps["top"] < title["bottom"] + 120, (title, steps)
    labels = page.eval_on_selector_all(".g-continue-tick span", "s => s.map(x => x.textContent)")
    assert len(labels) == 3
    assert page.query_selector(".g-continue-project a") is None
    assert page.eval_on_selector_all('.g-continue a[href^="#p/"]', "a => a.length") == 1
    page.click(".g-continue-tick >> nth=0")
    page.wait_for_function("first => ![...document.querySelectorAll('.g-continue-tick span')].some(s => s.textContent === first)",
                           arg=labels[0])
    assert page.eval_on_selector_all(".g-continue-tick span", "s => s.map(x => x.textContent)")[:2] == labels[1:]
    assert "1 of 19 steps done" in page.inner_text(".g-continue-project")
    saved = page.evaluate("() => window.GenesisStore.open(localStorage).load()[0].ticks")
    assert len(saved) == 1
    context.close()


def test_genesis_puts_todays_spark_on_a_phones_first_screen(site, browser):
    """375x667, first visit and coming back: today's spark's question shows
    without scrolling, and the words are those of today's spark (not greyed
    by another element's class)."""
    context = browser.new_context(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True)
    page = context.new_page()
    for returning in (False, True):
        page.goto(f"{site}/genesis", wait_until="load")
        if returning:
            page.evaluate(SEED)
            page.reload(wait_until="load")
            page.wait_for_selector(".g-continue-tick")
        page.wait_for_selector("#g-daily-title:not(:empty)")
        box = page.eval_on_selector("#g-daily-title", "e => e.getBoundingClientRect().toJSON()")
        assert box["top"] < 667 - 40, (returning, box)
        assert page.evaluate("() => document.documentElement.scrollWidth") <= 375
        assert page.eval_on_selector("#g-daily-title", "e => getComputedStyle(e).color") == \
            page.eval_on_selector("body", "e => getComputedStyle(e).color")
        if not returning:
            lines = page.eval_on_selector(".g-intro", "e => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))")
            assert lines <= 2
    context.close()


def test_pilot_shows_genesis_projects_from_this_browser_with_no_key(site, browser):
    """"Show my projects" is answered at once from this browser's own Genesis
    data: no key wall, and no request leaves the site."""
    context = _phone(browser)
    page = context.new_page()
    away = []
    page.on("request", lambda r: away.append(r.url) if not r.url.startswith(site) else None)
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".pilot-launcher", timeout=10000)
    page.click(".pilot-launcher")
    page.click('.pilot-chip:has-text("Show my projects")')
    page.wait_for_selector(".pilot-from-pilot .pilot-md")
    assert page.is_hidden(".pilot-settings-view"), "no key wall"
    text = page.inner_text(".pilot-from-pilot .pilot-md")
    assert "You have 1 project in this browser" in text and "Paw Board" in text
    assert "Pick a name and check nobody else uses it" in text
    assert page.eval_on_selector('.pilot-from-pilot a[href*="/genesis#p/"]', "a => a.target") == ""
    assert away == [], away
    context.close()


def test_orbyt_cards_line_up_and_the_bundle_bar_has_room(site, browser):
    """A computer: "Show →", "Join →" and "Partner →" on one line, and a
    12-16px gap between the Kitchen Safety Bundle bar and the app cards."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{site}/orbyt", wait_until="load")
    tops = page.eval_on_selector_all(".v-paths:not(.v-paths-more) .v-path-go", "g => g.map(x => Math.round(x.getBoundingClientRect().top))")
    assert len(tops) >= 2 and max(tops) - min(tops) <= 1, tops
    page.wait_for_function("() => document.getElementById('v-apps-fold').open")
    gap = page.evaluate("""() => document.querySelector('.v-app-list').getBoundingClientRect().top
                              - document.querySelector('.v-bundle').getBoundingClientRect().bottom""")
    assert 12 <= gap <= 16, gap
    context.close()


def test_home_new_strip_is_never_cut_or_wrapped(site, browser):
    """Computers: the "New" strip's headline shows whole. (1.33.0: the cards'
    tags and small screens are gone; test_home_app_cards_are_one_even_family
    checks the cards.)"""
    # 1.28.0: the strip shows where the screen is tall enough (over 940 px);
    # shorter, "Ready today" takes its room.
    for width in (1024, 1100, 1180, 1280, 1440):
        context = _computer(browser, width, 1000)
        page = context.new_page()
        page.goto(f"{site}/", wait_until="load")
        strip = page.eval_on_selector(".news-strip-item span", "s => [s.scrollWidth, s.clientWidth, s.getBoundingClientRect().right]")
        assert strip[0] <= strip[1] + 1, (width, strip)
        assert strip[2] <= width, (width, strip)
        assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        context.close()


# ---------------------------------------------------------------- 1.25.0 (round 9)

def _box(page, selector):
    return page.eval_on_selector(selector, "e => e.getBoundingClientRect().toJSON()")


def _settled(page):
    """1.41.0: as a visitor sees the page: Pilot is on (it may reserve a
    gutter at the side, which narrows the text) and the web fonts are in."""
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')")
    page.wait_for_function("""() => ['Inter', 'Montserrat'].every((f) =>
      [...document.fonts].some((face) => face.family.replace(/"/g, '') === f && face.status === 'loaded'))""")


def test_home_phone_leads_with_what_is_ready_and_the_picture_runs_edge_to_edge(site, browser):
    """375x667, 375x812 and 320x568: what works today leads (1.33.0: the
    builders' cards, Genesis first, its name on the first screen, above the
    apps in development); the hero picture is the full width of the screen
    (no hard-edged band); nothing scrolls sideways."""
    for width, height in ((375, 667), (375, 812), (320, 568)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        page = context.new_page()
        page.goto(f"{site}/", wait_until="load")
        _settled(page)  # 1.41.0: measured before Pilot's gutter, it passed on a narrower layout's luck
        first = _box(page, '.app-card[data-app="genesis"] .app-title')
        assert first["bottom"] <= height, (width, height, first)
        assert _box(page, '[data-group="builders"]')["bottom"] < _box(page, '.app-card[data-status="dev"]')["top"], (width, height)
        art = _box(page, ".hero-art")
        assert abs(art["left"]) < 1 and abs(art["width"] - width) < 1, (width, art)
        assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        context.close()


def test_see_screens_opens_the_screens_big(site, browser):
    """A phone: a card's "See screens" opens the viewer with the screen
    nearly the window's width, not the Learn more card; Learn more still
    opens the card, and × closes the viewer."""
    context = _phone(browser)
    page = context.new_page()
    page.goto(f"{site}/", wait_until="load")
    page.click('.app-card[data-app="rankup"] .app-screens')
    page.wait_for_selector("#shot-rankup:target")
    page.wait_for_function("() => document.querySelector('#shot-rankup img').complete")
    img = _box(page, "#shot-rankup .viewer-row img")
    assert img["width"] >= 220 and img["height"] >= 400, img
    assert page.is_hidden("#learn-rankup")
    page.click("#shot-rankup .viewer-more")
    page.wait_for_selector("#learn-rankup:target")
    page.goto(f"{site}/#shot-cyberlogix")
    page.click("#shot-cyberlogix .sheet-x")
    page.wait_for_function("() => !document.querySelector('.sheet:target')")
    context.close()


# A day whose spark is the longest of the 45 (genesis-store.js PROMPTS), at
# noon there; and a check, in the page, that the spark shown is the longest.
LONGEST_SPARK_DAY = "2026-11-23T12:00:00"
_IS_LONGEST_SPARK = """() => { const S = window.GenesisStore;
  const most = Math.max(...S.PROMPTS.map((p) => p.length));
  return document.getElementById('g-daily-title').textContent.length === most; }"""


def test_genesis_at_320_keeps_the_spark_on_the_first_screen_and_words_whole(site, browser):
    """320x568, first visit and coming back: today's spark's line is on the
    first screen; "TODAY'S SPARK · <date>" is one line; "Welcome back" is one
    line; and the Continue button is one line ("Continue →", the project's
    name is just above it)."""
    context = browser.new_context(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True)
    page = context.new_page()
    # 1.27.0: the same every day. The page's clock is pinned to a day whose
    # spark is the longest of them all (checked below), so this can't pass
    # or fail with the date.
    page.clock.set_fixed_time(LONGEST_SPARK_DAY)
    for returning in (False, True):
        page.goto(f"{site}/genesis", wait_until="load")
        if returning:
            page.evaluate(SEED)
            page.reload(wait_until="load")
            page.wait_for_selector(".g-continue-tick")
        page.wait_for_selector("#g-daily-title:not(:empty)")
        assert page.evaluate(_IS_LONGEST_SPARK), page.inner_text("#g-daily-title")
        assert _box(page, "#g-daily-input")["bottom"] <= 568, returning
        eyebrow = page.eval_on_selector(".g-daily-eyebrow", "e => e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight || 14)")
        assert page.eval_on_selector(".g-daily-eyebrow", "e => e.getClientRects().length") == 1
        assert _box(page, ".g-daily-eyebrow")["height"] < 22, eyebrow
        assert page.evaluate("() => document.documentElement.scrollWidth") <= 320
        if returning:
            title = page.eval_on_selector(".g-continue-title", "e => [e.getBoundingClientRect().height, parseFloat(getComputedStyle(e).fontSize), e.scrollWidth <= e.clientWidth + 1]")
            assert title[0] < title[1] * 1.6 and title[2], title
            go = page.eval_on_selector(".g-continue .btn-genesis", "e => [e.innerText.trim(), e.getBoundingClientRect().height]")
            assert " ".join(go[0].split()) == "Continue →" and go[1] <= 50, go
            assert page.eval_on_selector_all(".g-continue-tick", "t => t.length") == 1
    context.close()


def test_genesis_one_project_on_a_computer_has_no_empty_patch(site, browser):
    """A returning visitor with one project, on a computer: the project's
    column ends level with today's spark beside it."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="load")
    page.wait_for_selector(".g-card")
    card, spark = _box(page, ".g-card a"), _box(page, "#g-daily")
    assert abs(card["bottom"] - spark["bottom"]) <= 2, (card, spark)
    context.close()


def test_pilot_helps_with_todays_spark_with_no_key_and_jumps_to_it(site, browser):
    """"Help with today's spark" answers at once (a tip and today's
    prompt), with no key wall and nothing sent anywhere; its link puts the
    spark box in view with its line ready to type in."""
    context = _phone(browser)
    page = context.new_page()
    away = []
    page.on("request", lambda r: away.append(r.url) if not r.url.startswith(site) else None)
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".pilot-launcher", timeout=10000)
    page.click(".pilot-launcher")
    page.click('.pilot-chip:has-text("Help with today\'s spark")')
    page.wait_for_selector(".pilot-from-pilot .pilot-md")
    assert page.is_hidden(".pilot-settings-view"), "no key wall"
    text = page.inner_text(".pilot-from-pilot .pilot-md")
    prompt = page.inner_text("#g-daily-title")
    assert prompt in text and "Write it in one line" in text, text
    page.click('.pilot-from-pilot a:has-text("Write my spark")')
    page.wait_for_function("() => document.activeElement && document.activeElement.id === 'g-daily-input'")
    box = _box(page, "#g-daily")
    assert -2 <= box["top"] <= 200, box
    assert page.evaluate("() => location.hash") == ""
    assert away == [], away
    context.close()


# ---------------------------------------------------------------- 1.26.0: Genesis and Orbyt on their own addresses

@pytest.fixture(scope="module")
def moved_site(tmp_path_factory):
    """The site with Genesis and Orbyt on their own addresses. Chromium sends
    any name ending in .localhost to this computer, so genesis.localhost and
    orbyt.localhost stand in for genesis.mtrxhorizyn.com and orbyt.*."""
    from tests.test_browser import _free_port, _serve
    port = _free_port()
    main = f"http://localhost:{port}"
    # 1.31.0: email set up (a closed port, so nothing is ever sent), so the
    # showcase's publish form is open for "Show it on Orbyt".
    extra = {"MTRX_APP_SUBDOMAINS": "1", "MTRX_PUBLIC_URL": main,
             "MTRX_GENESIS_HOST": f"genesis.localhost:{port}", "MTRX_ORBYT_HOST": f"orbyt.localhost:{port}",
             "MTRX_SMTP_HOST": "127.0.0.1", "MTRX_SMTP_PORT": str(_free_port()), "MTRX_ALERT_FROM": "site@example.com"}
    for _ in _serve(tmp_path_factory, extra, port):
        yield {"main": main, "genesis": f"http://genesis.localhost:{port}", "orbyt": f"http://orbyt.localhost:{port}"}


SEED_OLD = """async () => {
  await new Promise((done) => { const s = document.createElement('script'); s.src = '/static/js/genesis-store.js'; s.onload = done; document.head.append(s); });
  const S = window.GenesisStore;
  const a = S.create({ name: "Paw Board", pitch: "A noticeboard app for lost pets on my street", audience: "Neighbours with pets" }).project;
  const b = S.create({ name: "Bike Club", pitch: "Saturday rides for beginners", audience: "New riders" }).project;
  S.open(localStorage).save([a, b]);
  S.openDaily(localStorage).save({ "2026-11-20": "Market stalls" });
}"""


def test_genesis_moves_a_visitors_projects_to_its_own_address_once(moved_site, browser):
    """A visitor with projects saved at the old address opens the old link:
    it lands on genesis.*, which asks the old address once, gets the
    projects in the #part (never sent to a server), says "Your projects
    moved here" and takes the #part out of the address. Reloading doesn't
    ask again, and nothing leaves this computer."""
    context = _phone(browser)
    page = context.new_page()
    asked, away = [], []
    page.on("request", lambda r: asked.append(r.url) if r.resource_type == "document" and "/genesis-move" in r.url else None)
    page.on("request", lambda r: away.append(r.url) if "localhost" not in r.url else None)
    page.goto(f"{moved_site['main']}/privacy", wait_until="load")
    page.evaluate(SEED_OLD)
    page.goto(f"{moved_site['main']}/genesis", wait_until="load")
    page.wait_for_selector(".g-continue-tick")
    assert page.url == f"{moved_site['genesis']}/", page.url
    assert "Your projects moved here" in page.inner_text("#g-toast")
    names = page.evaluate("() => window.GenesisStore.open(localStorage).load().map(p => p.name).sort()")
    assert names == ["Bike Club", "Paw Board"]
    assert page.evaluate("() => window.GenesisStore.openDaily(localStorage).load()['2026-11-20']") == "Market stalls"
    assert page.evaluate("() => localStorage.getItem('mtrx-genesis-moved')")
    assert len(asked) == 1, asked
    page.reload(wait_until="load")
    page.wait_for_selector(".g-continue-tick")
    assert len(asked) == 1 and page.url == f"{moved_site['genesis']}/"
    assert away == [], away
    context.close()


def test_a_new_visitor_lands_where_they_were_going_and_a_made_up_link_moves_nothing(moved_site, browser):
    context = _phone(browser)
    page = context.new_page()
    # Nothing saved at the old address: one quick look, then the start form they asked for.
    page.goto(f"{moved_site['genesis']}/#new", wait_until="load")
    page.wait_for_function("() => location.hash === '#new' && !document.getElementById('g-new').hidden")
    assert page.url.startswith(moved_site["genesis"])
    # A link someone made up, with projects in it but not this tab's one-time code.
    packed = page.evaluate("""() => {
      const m = new Map(), st = { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
      const S = window.GenesisStore;
      S.open(st).save([S.create({ name: "Planted", pitch: "Not mine", audience: "Nobody" }).project]);
      return S.packMove(st);
    }""")
    page.goto(f"{moved_site['genesis']}/#move={packed}&n=00112233445566778899", wait_until="load")
    page.reload(wait_until="load")
    page.wait_for_selector("#g-daily-title:not(:empty)")
    assert page.evaluate("() => window.GenesisStore.open(localStorage).load().length") == 0
    assert "move=" not in page.url
    context.close()


def test_show_it_on_orbyt_brings_the_project_to_orbyts_own_address(moved_site, browser):
    """Orbyt on its own address can't read Genesis's projects: "Show it on
    Orbyt" opens its publish form in a new tab and hands it the project by
    message, never in an address. The Pitch Review's cancelled-checkout
    return works there."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{moved_site['genesis']}/", wait_until="load")
    page.evaluate(SEED)
    pid = page.evaluate("() => window.GenesisStore.open(localStorage).load()[0].id")
    page.goto(f"{moved_site['genesis']}/#p/{pid}", wait_until="load")
    page.reload(wait_until="load")
    page.wait_for_selector(".g-vortex")
    with context.expect_page() as opened:
        page.click(".g-vortex")
    orbyt = opened.value
    orbyt.wait_for_load_state("load")
    assert orbyt.url == f"{moved_site['orbyt']}/#show"
    orbyt.wait_for_function("() => document.querySelector('#sc-publish [name=name]').value === 'Paw Board'")
    assert orbyt.input_value("#sc-publish [name=line]") == "A noticeboard app for lost pets on my street"
    assert orbyt.is_checked('#sc-publish input[name="stage"][value="idea"]')
    assert orbyt.is_visible("#v-show") and "Paw Board" in orbyt.inner_text("#v-genesis-note")
    assert "Paw" not in orbyt.url
    orbyt.goto(f"{moved_site['orbyt']}/#review-cancelled", wait_until="load")
    orbyt.reload(wait_until="load")
    orbyt.wait_for_selector("#v-sent:not([hidden])")
    # No pitch sent from this tab (1.27.0): it can't say one was.
    assert orbyt.inner_text("#v-sent-line") == "If you sent a pitch, it's on its way. Nothing was charged."
    context.close()


def test_pilot_on_genesis_own_address_links_there(moved_site, browser):
    """Pilot knows genesis.*'s "/" is Genesis: its suggestions are Genesis's,
    and "Show my projects" links to the project on this address."""
    context = _phone(browser)
    page = context.new_page()
    page.goto(f"{moved_site['genesis']}/", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="networkidle")
    page.wait_for_selector(".pilot-launcher", timeout=10000)
    page.click(".pilot-launcher")
    page.click('.pilot-chip:has-text("Show my projects")')
    page.wait_for_selector(".pilot-from-pilot .pilot-md a")
    href = page.eval_on_selector('.pilot-from-pilot a[href*="#p/"]', "a => [a.href, a.target]")
    assert href[0].startswith(f"{moved_site['genesis']}/#p/") and href[1] == "", href
    context.close()


def test_too_much_to_move_in_an_address_becomes_a_file_to_import(moved_site, browser):
    """Too big for an address: the old address's page offers the projects as
    a file (Download), and "Open Genesis" says to import it there."""
    context = browser.new_context(viewport={"width": 375, "height": 812}, is_mobile=True, has_touch=True, accept_downloads=True)
    page = context.new_page()
    page.goto(f"{moved_site['main']}/privacy", wait_until="load")
    page.evaluate(SEED_OLD)
    page.evaluate("""() => {
      const S = window.GenesisStore;
      const many = Array.from({ length: 40 }, (_, i) => ({ ...S.create({ name: `Idea ${i}`, pitch: "A big plan", audience: "Everyone" }).project, notes: "n".repeat(4000) }));
      S.open(localStorage).save(many);
    }""")
    page.goto(f"{moved_site['main']}/genesis", wait_until="load")
    page.wait_for_selector("#g-move-big:not([hidden])")
    assert page.url.startswith(f"{moved_site['main']}/genesis-move#n=")
    with page.expect_download() as got:
        page.click("#g-move-download")
    assert got.value.suggested_filename.startswith("genesis-projects-")
    page.click("#g-move-go")
    page.wait_for_function("() => document.getElementById('g-toast') && /press Import/.test(document.getElementById('g-toast').textContent)")
    assert page.url == f"{moved_site['genesis']}/"
    context.close()


# ---------------------------------------------------------------- 1.27.0 (round 10)

def test_genesis_at_320_keeps_welcome_back_whole_and_try_an_example_on_one_line(site, browser):
    """Coming back at 320 px, the star no longer sits over "back"; a first
    visit shows "Try an example" on one line, inside the welcome."""
    context = browser.new_context(viewport={"width": 320, "height": 568}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.clock.set_fixed_time(LONGEST_SPARK_DAY)
    page.goto(f"{site}/genesis", wait_until="load")
    page.wait_for_selector(".g-hero .cta-row .btn-ghost")
    one_line = """() => [...document.querySelectorAll('.g-hero .cta-row .btn')].map((b) => {
      const r = b.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(b).lineHeight) || 20;
      const range = document.createRange(); range.selectNodeContents(b);
      const lines = new Set([...range.getClientRects()].filter((x) => x.width > 2).map((x) => Math.round(x.top))).size;
      const box = document.querySelector('.g-hero').getBoundingClientRect();
      return { text: b.textContent.trim(), lines, inside: r.right <= box.right - 8 && r.left >= box.left + 8 };
    })"""
    for button in page.evaluate(one_line):
        assert button["lines"] == 1 and button["inside"], button
    page.evaluate(SEED)
    page.reload(wait_until="load")
    page.wait_for_selector(".g-continue-title")
    star = page.eval_on_selector(".g-hero-art .g-spark", "e => { const r = e.getBoundingClientRect(); return getComputedStyle(e).display === 'none' ? null : r.toJSON(); }")
    title = page.eval_on_selector(".g-continue-title", "e => e.getBoundingClientRect().toJSON()")
    assert star is None or star["left"] >= title["right"] or star["bottom"] <= title["top"], (star, title)
    assert page.evaluate("() => document.documentElement.scrollWidth") <= 320
    context.close()


def test_genesis_one_project_card_on_a_computer_has_no_stretched_gaps(site, browser):
    """One project at 1440x900: the card's words sit at the top with small
    gaps, and the stages (each with its count) fill the rest, down to the
    total, level with today's spark beside it."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="load")
    page.wait_for_selector(".g-card .g-seg-n")
    at = page.evaluate("""() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const kids = [...document.querySelector('.g-card a').children].map((k) => k.getBoundingClientRect());
      const gaps = kids.slice(1, 5).map((k, i) => Math.round(k.top - kids[i].bottom));
      return { gaps, card: r('.g-card a').bottom, spark: r('#g-daily').bottom,
               counts: [...document.querySelectorAll('.g-card .g-seg-n')].map((n) => n.offsetParent !== null ? n.textContent : '') };
    }""")
    assert max(at["gaps"]) <= 16, at
    assert abs(at["card"] - at["spark"]) <= 2, at
    assert at["counts"] == ["0 of 3", "0 of 5", "0 of 6", "0 of 5"], at
    context.close()


def test_orbyt_first_buttons_show_whole_on_a_small_phone(site, browser):
    """375x667 (and 320x568): the hero's "Show your project" and "Browse
    projects" (1.31.0: the showcase comes first) are whole on the first
    screen, with room to spare for a browser's own bars."""
    for width, height, most in ((375, 667, 500), (320, 568, 520)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        page = context.new_page()
        page.goto(f"{site}/orbyt", wait_until="load")
        page.evaluate("document.fonts.ready")
        card = page.eval_on_selector(".v-hero-go", "e => e.getBoundingClientRect().toJSON()")
        assert card["bottom"] <= most, (width, card)
        assert page.is_visible(".v-intro") and not page.is_visible(".v-promises")
        context.close()


def test_home_on_a_computer_has_room_under_the_bar(site, browser):
    """"Welcome to MTRX Horizyn" sat 6 px under the bar at 1440x900 and
    touched it at 1280x720. Now there's room. 1.33.0: the page scrolls on a
    computer too (six even cards would be crammed on one screen); the first
    screen is the hero and the first row of cards, whole, with room under
    it for Pilot's corner, and nothing scrolls sideways."""
    for width, height in ((1440, 900), (1280, 800), (1280, 720), (1024, 768)):
        context = _computer(browser, width, height)
        page = context.new_page()
        page.goto(f"{site}/", wait_until="load")
        page.evaluate("document.fonts.ready")
        at = page.evaluate("""() => ({ bar: document.querySelector('.topbar').getBoundingClientRect().bottom,
          eyebrow: document.querySelector('.hero .eyebrow').getBoundingClientRect().top,
          cards: [...document.querySelectorAll('[data-group="builders"] .app-card')].map(c => Math.round(c.getBoundingClientRect().bottom)),
          wide: document.documentElement.scrollWidth, view: innerHeight })""")
        assert at["eyebrow"] - at["bar"] >= 12, (width, at)
        assert len(at["cards"]) == 3 and len(set(at["cards"])) == 1, (width, at)
        assert at["cards"][0] <= at["view"] - 56, (width, at)
        assert at["wide"] <= width, (width, at)
        context.close()


# ---------------------------------------------------------------- 1.28.0 (round 11)

def test_home_main_button_is_start_my_idea_and_a_computer_shows_ready_today(site, browser):
    """Phones (320, 375x667, 375x812) and computers: the main (filled)
    button is "Start my idea (free)", to Genesis's start form, with early
    access (or the apps) the outline button beside it; both whole, on one
    row on a phone. A computer's hero words fit the hero, and Genesis and
    Orbyt are not repeated in the bottom row (1.33.0: their cards, "Ready
    today", come first, right under the hero, all on one line)."""
    for width, height in ((320, 568), (375, 667), (375, 812)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        page = context.new_page()
        page.goto(f"{site}/", wait_until="load")
        page.evaluate("document.fonts.ready")
        buttons = page.eval_on_selector_all(".hero .cta-row .btn", """b => b.filter(x => getComputedStyle(x).display !== 'none').map(x => {
          const r = x.getBoundingClientRect();
          return { text: x.innerText.trim(), cls: x.className, top: Math.round(r.top), right: r.right, whole: x.scrollWidth <= x.clientWidth }; })""")
        assert buttons[0]["text"] == "Start my idea (free)" and "btn-primary" in buttons[0]["cls"], (width, buttons)
        assert len(buttons) == 2 and "btn-ghost" in buttons[1]["cls"], (width, buttons)
        assert buttons[0]["top"] == buttons[1]["top"] and all(b["whole"] and b["right"] <= width for b in buttons), (width, buttons)
        assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        context.close()
    for width, height in ((1024, 768), (1280, 720), (1440, 900), (1100, 700)):
        context = _computer(browser, width, height)
        page = context.new_page()
        page.goto(f"{site}/", wait_until="load")
        page.evaluate("document.fonts.ready")
        at = page.evaluate("""() => {
          const hero = document.querySelector('.hero'), copy = document.querySelector('.hero-copy');
          const first = document.querySelector('.hero .cta-row .btn');
          const tiles = [...document.querySelectorAll('.app-card[data-status="ready"]')].map(t => t.getBoundingClientRect());
          return { hero: hero.getBoundingClientRect().height, copy: copy.scrollHeight,
            ready: [...document.querySelectorAll('[data-group="builders"] .app-status')].map(x => x.textContent),
            tilesTop: tiles.map(t => Math.round(t.top)), first: first.firstChild.textContent.trim(), primary: first.classList.contains('btn-primary'),
            facts: [...document.querySelectorAll('.facts > li')].filter(l => getComputedStyle(l).display !== 'none').map(l => (l.querySelector('.fact-k') || l).textContent.trim()),
            wide: document.documentElement.scrollWidth, view: innerHeight }; }""")
        assert at["ready"] == ["Ready today"] * 3 and len(at["tilesTop"]) == 3 and len(set(at["tilesTop"])) == 1, (width, at)
        assert at["first"] == "Start my idea (free)" and at["primary"], (width, at)
        assert at["copy"] <= at["hero"] + 1, (width, at)
        assert at["tilesTop"][0] < at["view"], (width, at)
        assert at["wide"] <= width, (width, at)
        # 1.34.0: the Projects tile is the Apps tile (six apps, as the cards).
        assert "Genesis" not in at["facts"] and "Orbyt" not in at["facts"] and "Apps" in at["facts"], (width, at)
        context.close()


# ---------------------------------------------------------------- 1.33.0

_CARDS = """() => [...document.querySelectorAll('.app-card')].map(c => {
  const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
  const btn = (sel) => { const b = c.querySelector(sel); if (!b) return null; const s = getComputedStyle(b), q = b.getBoundingClientRect();
    return [s.backgroundColor, s.borderTopWidth, s.borderTopColor, s.color, s.fontSize, s.fontWeight, s.borderRadius, Math.round(q.height)]; };
  const status = getComputedStyle(c.querySelector('.app-status')), name = getComputedStyle(c.querySelector('h3'));
  const icon = c.querySelector('.app-icon').getBoundingClientRect();
  return { app: c.dataset.app, w: Math.round(r.width), h: Math.round(r.height), border: cs.borderTopWidth, borderColor: cs.borderTopColor,
    radius: cs.borderRadius, shadow: cs.boxShadow, pad: cs.padding, main: btn('.btn-card-main'), alt: btn('.btn-card-alt'),
    status: [status.fontSize, status.borderTopWidth], name: [name.fontSize, name.fontWeight, name.fontFamily],
    icon: [Math.round(icon.width), Math.round(icon.height)], right: r.right }; })"""


def test_home_app_cards_are_one_even_family(site, browser):
    """1.33.0: the six apps on one card: the same size, border, padding,
    type, icon size and button styles at 1280 and 375 (and 1024 and 320),
    with no glow on any of them, nothing wider than the screen, and the
    ready ones first."""
    for width, height, mobile in ((1280, 800, False), (1024, 768, False), (375, 812, True), (320, 568, True)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{site}/", wait_until="load")
        page.evaluate("document.fonts.ready")
        cards = page.evaluate(_CARDS)
        assert [c["app"] for c in cards] == ["genesis", "orbyt", "appvault", "cyberlogix", "omniarmor", "rankup"], (width, cards)
        for key in ("w", "h", "border", "borderColor", "radius", "shadow", "pad", "main", "alt", "status", "name", "icon"):
            assert len({repr(c[key]) for c in cards}) == 1, (width, key, [(c["app"], c[key]) for c in cards])
        first = cards[0]
        assert first["border"] == "1px" and first["shadow"] == "none", (width, first)
        # The two buttons differ from each other, and each is the same on every card.
        assert first["main"] != first["alt"] and first["main"][1] == first["alt"][1] == "1px", (width, first)
        if mobile:
            assert first["main"][-1] >= 44, ("big enough for a thumb", width, first)
        assert all(c["right"] <= width for c in cards), width
        assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        assert not errors, errors
        context.close()


def test_learn_more_close_button_has_its_own_room(site, browser):
    """The × no longer crowds "An MTRX Horizyn app" or the app's name: on a
    phone it sits in a strip above them, on a computer beside them."""
    for width, height, mobile in ((320, 568, True), (375, 667, True), (1440, 900, False)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
        page = context.new_page()
        for key in ("rankup", "cyberlogix", "omniarmor"):
            page.goto(f"{site}/#learn-{key}", wait_until="load")
            at = page.evaluate(f"""() => {{ const x = document.querySelector('#learn-{key} .sheet-x').getBoundingClientRect();
              const parts = [...document.querySelectorAll('#learn-{key} .learn-head .eyebrow, #learn-{key} .learn-head h2')].map(e => {{
                const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }});
              return {{ x: [x.left, x.top, x.right, x.bottom], parts: parts.map(p => [p.left, p.top, p.right, p.bottom]) }}; }}""")
            x = at["x"]
            for p in at["parts"]:
                apart = p[2] <= x[0] - 8 or p[1] >= x[3] + 2
                assert apart, (width, key, at)
            assert x[2] - x[0] >= 40, (width, key, at)
        context.close()


def test_pilot_explains_the_page_with_no_key_and_answers_typed_questions(site, browser):
    """No key: "Explain this page" answers at once with the page's own
    summary on Home, Genesis and Orbyt; typed questions ("Is my data
    safe?", "I'm 13, can I pitch?", "Give me an idea") get their built-in
    answers; nothing leaves the site. With a key, "Explain this page" asks
    the AI about the screen again."""
    context = _phone(browser)
    page = context.new_page()
    away = []
    page.on("request", lambda r: away.append(r.url) if not r.url.startswith(site) else None)
    for path, summary, asked, said in (
            ("/", "This is MTRX Horizyn's home page.", "Is my data safe?", "MTRX Horizyn keeps very little"),
            ("/genesis", "This is Genesis.", "Give me an idea", "Try this example"),
            ("/orbyt", "This is Orbyt", "I'm 13, can I pitch?", "At 13, ask a parent or guardian to publish your project for you")):
        page.goto(f"{site}{path}", wait_until="networkidle")
        page.wait_for_selector(".pilot-launcher", state="attached", timeout=10000)
        page.evaluate("() => window.Pilot.open()")
        page.wait_for_selector(".pilot-pill")
        page.click('.pilot-pill:has-text("Explain this page")')
        page.wait_for_selector(".pilot-from-pilot .pilot-md")
        assert summary in page.inner_text(".pilot-log"), path
        assert page.is_hidden(".pilot-settings-view"), path
        page.click(".pilot-clear")
        page.fill(".pilot-panel textarea", asked)
        page.press(".pilot-panel textarea", "Enter")
        page.wait_for_selector(".pilot-from-pilot .pilot-md")
        assert said in page.inner_text(".pilot-log"), (path, page.inner_text(".pilot-log"))
        page.click(".pilot-clear")
        page.evaluate("() => window.Pilot.close()")
    assert away == [], away
    # A key added: the button is the AI's explanation again (the provider is
    # never reached here: the request is stopped).
    page.route("https://**", lambda route: route.abort())
    page.evaluate("() => window.Pilot.store.addKey({ provider: 'anthropic', key: 'sk-test-not-real', model: 'test-model' })")
    page.goto(f"{site}/", wait_until="networkidle")
    page.wait_for_selector(".pilot-launcher", state="attached", timeout=10000)
    page.evaluate("() => window.Pilot.open()")
    page.wait_for_selector(".pilot-pill")
    page.click('.pilot-pill:has-text("Explain this page")')
    page.wait_for_selector(".pilot-from-user")
    assert "This is MTRX Horizyn's home page." not in page.inner_text(".pilot-log")
    assert "Analyze & explain this screen" in page.inner_text(".pilot-log")
    context.close()


def test_orbyt_send_error_shows_whole_under_the_bar(site, browser):
    """A pitch that can't be sent ("Please wait a while...") shows its error
    box in view, its top just under the bar (scroll-margin-top is the bar's
    measured height, like "Sent."), at 375x667, 320x568 and 1440x900."""
    why = "You've sent a few messages already. Please wait a while before sending another, or add anything you forgot when we reply."
    for width, height, mobile in ((375, 667, True), (320, 568, True), (1440, 900, False)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=mobile, has_touch=mobile)
        page = context.new_page()
        page.route("**/api/vortex/send", lambda route: route.fulfill(status=429, content_type="application/json",
                                                                      body='{"ok": false, "error": "' + why + '"}'))
        page.goto(f"{site}/orbyt#invest", wait_until="load")
        form = 'form[data-kind="invest"]'
        page.fill(f'{form} input[name="name"]', "Sam")
        page.fill(f'{form} input[name="email"]', "sam@example.com")
        page.fill(f'{form} textarea[name="message"]', "I'd like to talk about MTRX Horizyn.")
        page.click(f'{form} button[type="submit"]')
        page.wait_for_function(f"() => document.querySelector('{form} [data-error]').textContent.length > 0")
        page.wait_for_timeout(200)
        at = page.evaluate(f"""() => {{ const box = document.querySelector('{form} [data-error]').getBoundingClientRect();
          const bar = document.querySelector('.topbar').getBoundingClientRect();
          return {{ top: box.top, bottom: box.bottom, bar: bar.bottom, view: innerHeight,
            margin: getComputedStyle(document.querySelector('{form} [data-error]')).scrollMarginTop }}; }}""")
        assert at["top"] >= at["bar"] - 1 and at["bottom"] <= at["view"], (width, at)
        assert at["margin"] == f"{round(at['bar'])}px" or abs(float(at["margin"][:-2]) - at["bar"]) <= 1, (width, at)
        context.close()


def test_orbyt_send_error_stays_whole_under_the_bar_over_many_failed_sends(site, browser):
    """1.29.0 (round-12 review): the error box is placed again once the fonts
    are in and the page has drawn a frame (as "Sent." is). Over many failed
    sends in a row (too many messages, a server error, no connection), each
    time from wherever the visitor scrolled to, at 320x568 and 375x667, the
    box is whole, just under the bar, and says the right thing."""
    texts = {
        "429": "You've sent a few messages already. Please wait a while before sending another.",
        "500": "That didn't send. Please try again in a minute.",
        "offline": "No connection. Check you're online and try again.",
    }
    for width, height in ((320, 568), (375, 667)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        page = context.new_page()
        state = {"kind": "429"}

        def answer(route):
            kind = state["kind"]
            if kind == "offline":
                route.abort()
            elif kind == "429":
                route.fulfill(status=429, content_type="application/json", body='{"ok": false, "error": "' + texts["429"] + '"}')
            else:
                route.fulfill(status=500, content_type="text/plain", body="Internal Server Error")
        page.route("**/api/vortex/send", answer)
        page.goto(f"{site}/orbyt#invest", wait_until="load")
        form = 'form[data-kind="invest"]'
        page.fill(f'{form} input[name="name"]', "Sam")
        page.fill(f'{form} input[name="email"]', "sam@example.com")
        page.fill(f'{form} textarea[name="message"]', "I'd like to talk about MTRX Horizyn.")
        for i, kind in enumerate(["429", "500", "offline", "429", "offline", "500", "500", "429"]):
            state["kind"] = kind
            # From wherever the visitor is: the Send button, or the page's end.
            if i % 2:
                page.evaluate("() => scrollTo(0, document.documentElement.scrollHeight)")
            page.evaluate(f"() => {{ document.querySelector('{form} [data-error]').textContent = ''; }}")
            # A real tap (Playwright scrolls the button into view, smoothly
            # on this page), or the button pressed where it is.
            if i % 3 == 2:
                page.click(f'{form} button[type="submit"]')
            else:
                page.eval_on_selector(f'{form} button[type="submit"]', "b => b.click()")
            page.wait_for_function(f"t => document.querySelector('{form} [data-error]').textContent === t", arg=texts[kind])
            # After the fonts and a frame (the second placing) and a moment more.
            page.evaluate("() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))")
            page.wait_for_timeout(150)
            at = page.evaluate(f"""() => {{ const box = document.querySelector('{form} [data-error]').getBoundingClientRect();
              const bar = document.querySelector('.topbar').getBoundingClientRect();
              return {{ top: box.top, bottom: box.bottom, bar: bar.bottom, view: innerHeight }}; }}""")
            assert at["top"] >= at["bar"] - 1 and at["bottom"] <= at["view"], (width, i, kind, at)
            assert page.eval_on_selector(f"{form} [data-error]", "e => e.getAttribute('role')") == "alert"
            assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        context.close()


def test_genesis_example_link_fills_the_form_with_that_example(site, browser):
    """1.29.0: "#example/N" fills the start form with Genesis's example N, and
    Pilot's "Give me an idea" links to the very example it named (it used
    to be "#example", which picked another one at random)."""
    context = _phone(browser)
    page = context.new_page()
    page.goto(f"{site}/genesis#example/3", wait_until="load")
    page.wait_for_selector("#g-new:not([hidden])")
    want = page.evaluate("() => window.GenesisStore.EXAMPLES[3]")
    assert page.input_value("#g-name") == want["name"]
    assert page.input_value("#g-pitch") == want["pitch"]
    # Plain "#example" still works.
    page.goto(f"{site}/genesis", wait_until="load")
    page.goto(f"{site}/genesis#example", wait_until="load")
    page.wait_for_selector("#g-new:not([hidden])")
    assert page.input_value("#g-name") in page.evaluate("() => window.GenesisStore.EXAMPLES.map((e) => e.name)")
    # Pilot names an example; its link fills in that one.
    page.goto(f"{site}/genesis", wait_until="networkidle")
    page.wait_for_selector(".pilot-launcher", state="attached", timeout=10000)
    page.evaluate("() => window.Pilot.open()")
    page.wait_for_selector(".pilot-panel textarea")
    page.fill(".pilot-panel textarea", "Give me an idea")
    page.press(".pilot-panel textarea", "Enter")
    page.wait_for_selector('.pilot-from-pilot a:has-text("Try this example")')
    said = page.inner_text(".pilot-from-pilot .pilot-md")
    named = next(e["name"] for e in page.evaluate("() => window.GenesisStore.EXAMPLES") if f"one to start from: {e['name']}" in said)
    page.click('.pilot-from-pilot a:has-text("Try this example")')
    page.wait_for_selector("#g-new:not([hidden])")
    page.wait_for_function("n => document.querySelector('#g-name').value === n", arg=named)
    context.close()


def test_genesis_week_leaves_room_for_pilots_corner_on_a_phone(site, browser):
    """1.29.0 (round-12 review): Pilot's hello wave in the bottom right corner
    stood up over today's circle in the spark week (375x812, 390x844). On a
    phone the week now ends 40 px short of the card's edge, all seven days
    still in one row, the page no wider than the screen."""
    for width, height in ((375, 812), (390, 844), (414, 896), (320, 568)):
        context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=True, has_touch=True)
        page = context.new_page()
        page.goto(f"{site}/genesis", wait_until="load")
        page.wait_for_selector("#g-week .g-day")
        # The robot (and the side room the page keeps for it) is only there
        # once Pilot is on: measure then, not before it has loaded.
        page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')"
                               " && document.querySelector('main.pilot-gutter-side')")
        days = page.eval_on_selector_all("#g-week .g-day-dot", "ds => ds.map(d => d.getBoundingClientRect().toJSON())")
        assert len(days) == 7 and len({round(d["top"]) for d in days}) == 1, (width, days)
        # 1.38.0: at 320 too (it ran to the card's edge, the robot tight against it).
        assert days[-1]["right"] <= width - 70, (width, days[-1])
        assert page.evaluate("() => document.documentElement.scrollWidth") <= width
        context.close()


def test_pilot_asks_which_you_mean_on_a_phone_and_each_button_answers(site, browser):
    """1.40.0: a question with conflicting signals ("share my monthly app
    with my mates": sharing, or the monthly app?) gets "I'm not sure which
    you mean:" and two or three buttons, with no key; a button pressed gets
    that topic's own answer, and nothing leaves the site."""
    context = _phone(browser)
    page = context.new_page()
    away = []
    page.on("request", lambda r: away.append(r.url) if not r.url.startswith(site) else None)
    page.goto(f"{site}/appvault", wait_until="load")
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')")
    page.evaluate("() => window.Pilot.open()")
    page.wait_for_selector(".pilot-panel textarea")
    page.fill(".pilot-panel textarea", "can i share my monthly app with my mates")
    page.press(".pilot-panel textarea", "Enter")
    page.wait_for_selector(".pilot-choices .pilot-choice")
    assert "I'm not sure which you mean:" in page.inner_text(".pilot-log")
    labels = page.eval_on_selector_all(".pilot-choices .pilot-choice", "bs => bs.map(b => b.textContent.trim())")
    assert 2 <= len(labels) <= 3 and "Can an app be shared?" in labels, labels
    # Each button whole on the phone, inside the panel.
    panel = page.eval_on_selector(".pilot-panel", "e => e.getBoundingClientRect().toJSON()")
    for box in page.eval_on_selector_all(".pilot-choices .pilot-choice", "bs => bs.map(b => b.getBoundingClientRect().toJSON())"):
        assert box["left"] >= panel["left"] and box["right"] <= panel["right"] + 0.5, (box, panel)
        # 1.42.0: big enough to tap.
        assert box["height"] >= 44, box
    page.click('.pilot-choices .pilot-choice:has-text("Can an app be shared?")')
    # 1.42.1: asked by a buyer (their monthly app), the answer is written to the buyer.
    page.wait_for_function("() => document.querySelector('.pilot-log').innerText.includes('its own licence key, so please don\\'t share yours')")
    # The choice row was for the chooser only: gone once it's answered.
    assert page.query_selector(".pilot-choices") is None
    assert away == [], away
    context.close()


def test_genesis_on_to_the_next_stage_toast_sits_clear_of_the_stage_card(site, browser):
    """1.40.0 (round-18 review): at 375x812 "On to Launch!" sat on the Stage
    card's top edge, just over its heading. It now sits clear of every
    card's top edge and every heading, as of buttons and links."""
    context = _phone(browser)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="load")
    page.wait_for_selector('.g-continue a[href^="#p/"]')
    page.click('.g-continue a[href^="#p/"]')
    for _ in range(3):
        page.wait_for_selector('.g-moves button:has-text("Move to")')
        page.click('.g-moves button:has-text("Move to")')
        page.wait_for_selector("#g-toast.show")
        # Placed again once the page has settled (genesis.js, 450 ms).
        page.wait_for_timeout(600)
        bad = page.evaluate("""() => {
          const t = document.getElementById('g-toast').getBoundingClientRect();
          const out = [];
          for (const card of document.querySelectorAll('main .panel')) {
            const r = card.getBoundingClientRect();
            if (r.height && r.right > t.left && r.left < t.right && r.top >= t.top - 6 && r.top <= t.bottom + 6) out.push('edge ' + card.className);
          }
          for (const h of document.querySelectorAll('main h1, main h2, main h3')) {
            const r = h.getBoundingClientRect();
            if (r.height && r.right > t.left && r.left < t.right && r.bottom > t.top && r.top < t.bottom) out.push('heading ' + h.textContent);
          }
          return out;
        }""")
        assert bad == [], (page.inner_text("#g-toast"), bad)
    context.close()


TOAST_CHECK = """() => {
  const t = document.getElementById('g-toast');
  const r = t.getBoundingClientRect();
  const out = [];
  if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) out.push('off screen');
  const robot = document.querySelector('.pilot-launcher');
  if (robot && getComputedStyle(robot).visibility !== 'hidden') {
    const b = robot.getBoundingClientRect();
    if (b.width && b.right > r.left && b.left < r.right && b.bottom > r.top && b.top < r.bottom) out.push('robot');
  }
  const sel = "a, button, input, select, textarea, summary, label, h1, h2, h3";
  for (const n of document.querySelectorAll(sel)) {
    if (n.closest('.pilot-root') || !n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const b = n.getBoundingClientRect();
    if (b.width && b.height && b.right > r.left + 4 && b.left < r.right - 4 && b.bottom > r.top + 4 && b.top < r.bottom - 4) out.push(n.tagName + ' ' + n.textContent.trim().slice(0, 30));
  }
  return out;
}"""


def _toast_after(page, act):
    """Does `act`, then waits for the toast to show, be placed again once
    the page has settled (genesis.js: at once and 450 ms later) and stop
    moving; returns where it is and what it covers."""
    placed = page.evaluate("() => Number(document.getElementById('g-toast').dataset.placed || 0)")
    act()
    page.wait_for_selector("#g-toast.show")
    page.wait_for_function(f"() => Number(document.getElementById('g-toast').dataset.placed || 0) >= {placed + 2}")
    page.wait_for_function("() => document.getElementById('g-toast').getAnimations().length === 0")
    where = page.evaluate("""() => { const t = document.getElementById('g-toast'); const r = t.getBoundingClientRect();
      return { text: t.textContent, top: r.top, bottom: r.bottom, low: t.classList.contains('low'), height: innerHeight }; }""")
    return where, page.evaluate(TOAST_CHECK)


@pytest.mark.parametrize("size", [(320, 568), (320, 640), (375, 812)])
def test_genesis_toast_finds_a_clear_place_on_small_phones(site, browser, size):
    """1.41.0 (round-19 review): at 320px every row near the top of a
    project had a button, a field or a heading, so a toast stayed on one.
    It now looks further (every 8px, so a short heading can't slip between
    its checks) and, with no clear place in the top part of the screen,
    goes to the bottom: above the safe area, clear of Pilot's robot, at the
    lowest place there that covers nothing. Up top it never covers a
    control or a heading; it's always on screen and never on the robot."""
    context = browser.new_context(viewport={"width": size[0], "height": size[1]}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.evaluate(SEED)
    page.reload(wait_until="load")
    # Pilot's robot is on the page before anything is checked against it.
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')")
    page.wait_for_selector('.g-continue a[href^="#p/"]')
    page.click('.g-continue a[href^="#p/"]')
    page.wait_for_selector(".g-checklist label.g-item")
    seen = []
    for _ in range(3):  # ticking steps in the checklist, where the rows are dense
        seen.append(_toast_after(page, lambda: page.locator(".g-checklist label.g-item:has(input:not(:checked))").first.click()))
    seen.append(_toast_after(page, lambda: page.click('.g-moves button:has-text("Move to")')))
    for where, bad in seen:
        assert where["top"] >= 0 and where["bottom"] <= where["height"], where
        assert "robot" not in bad, (size, where, bad)
        if where["low"]:
            # At the bottom: in the lower part of the screen, 12px or more above its edge.
            assert where["top"] >= where["height"] * 0.45 and where["bottom"] <= where["height"] - 11.5, (size, where)
        else:
            assert bad == [], (size, where, bad)
    if size == (320, 568):
        assert any(where["low"] for where, _ in seen), seen  # the fallback is what's tested here
    context.close()


HEADINGS_UNDER = """() => {
  const t = document.getElementById('g-toast').getBoundingClientRect();
  const out = [];
  for (const n of document.querySelectorAll('main h1, main h2, main h3, main .g-h2, main .g-checklist-note, main .g-note, main .g-group-head')) {
    if (!n.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const b = n.getBoundingClientRect();
    if (b.width && b.height && b.right > t.left && b.left < t.right && b.bottom > t.top && b.top < t.bottom) out.push(n.className || n.tagName);
  }
  return out;
}"""


def test_genesis_step_tick_toast_never_covers_the_checklist_heading_or_its_intro(site, browser):
    """1.42.0 (round-20 review): at 375 x 667, ticking the first step of a
    new project showed "Nice! 1 of 19 steps done." over the Launch
    checklist's heading and its opening line ("Every idea is different...").
    A card's opening line now counts like its heading, the toast checks from
    just above its top edge to just below its bottom edge, and when it goes
    to the bottom of the screen it never sits on a heading either."""
    context = browser.new_context(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.goto(f"{site}/genesis", wait_until="load")
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')")
    page.click("text=Start my idea")
    page.wait_for_selector("#g-name")
    page.fill("#g-name", "Toast Test")
    page.fill("#g-pitch", "Checks where the toast goes")
    page.fill("#g-audience", "Testers")
    page.click("#g-form button[type=submit]")
    page.wait_for_selector("#g-detail .g-checklist label.g-item")
    for n in range(3):
        row = page.locator("#g-detail .g-checklist label.g-item:visible").nth(n)
        row.scroll_into_view_if_needed()
        where, _ = _toast_after(page, row.click)
        # Placed again once the ticked step's card has settled (genesis.js, 450 ms later).
        page.wait_for_function("() => document.getElementById('g-toast').dataset.settled === '1'")
        page.wait_for_function("() => document.getElementById('g-toast').getAnimations().length === 0")
        where = page.evaluate("() => { const r = document.getElementById('g-toast').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: innerHeight }; }")
        assert where["top"] >= 0 and where["bottom"] <= where["height"], where
        assert page.evaluate(HEADINGS_UNDER) == [], (n, where)
        page.wait_for_function("() => !document.getElementById('g-toast').classList.contains('show')", timeout=6000)
    context.close()


@pytest.mark.parametrize("size", [(320, 568), (375, 812)])
def test_home_phone_hero_keeps_the_bridge_between_what_matters_and_the_apps(site, browser, size):
    """1.41.0 (round-19 review): on a phone the hero said "keeps people on
    top of what matters." and went straight to the apps, so nothing tied the
    two. The bridge shows on a phone too, in the same sentence, in its
    shorter form ("ideas, fridges, deadlines, chores"; a computer shows "an
    idea, a fridge, a deadline, the chores"); the longer asides stay out,
    Genesis's card is still on the first screen and nothing scrolls
    sideways."""
    context = browser.new_context(viewport={"width": size[0], "height": size[1]}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.goto(f"{site}/", wait_until="load")
    _settled(page)
    lede = page.inner_text(".lede")
    # The shorter form on a phone: one line, not two.
    assert "keeps people on top of what matters: ideas, fridges, deadlines, chores." in lede, lede
    assert page.is_visible(".lede .hero-bridge-short") and page.is_hidden(".lede .hero-bridge") and page.is_hidden(".lede .hero-aside")
    assert "parent company" not in lede and "there's" in lede, lede
    assert _box(page, '.app-card[data-app="genesis"] .app-title')["bottom"] <= size[1]
    assert page.evaluate("() => document.documentElement.scrollWidth") <= size[0]
    context.close()


def test_home_computer_hero_says_the_whole_bridge(site, browser):
    """1.41.0: a computer shows the bridge whole, once."""
    context = _computer(browser)
    page = context.new_page()
    page.goto(f"{site}/", wait_until="load")
    lede = page.inner_text(".lede")
    assert "what matters: an idea, a fridge, a deadline, the chores." in lede, lede
    assert "ideas, fridges" not in lede and lede.count("fridge") == 1
    context.close()


def _ask_pilot(page, words):
    """Types a question into Pilot's panel and returns the new answer's text,
    once it's there (no AI key: the site's own answers)."""
    before = page.locator(".pilot-from-pilot").count()
    page.fill(".pilot-panel textarea", words)
    page.press(".pilot-panel textarea", "Enter")
    page.wait_for_function(f"() => document.querySelectorAll('.pilot-from-pilot').length > {before}")
    return page.locator(".pilot-from-pilot").last.inner_text()


def test_pilot_on_home_answers_stop_emails_and_what_do_you_do_as_a_whole(site, browser):
    """1.42.1 (round-21 review): on a phone, "I keep getting your launch
    updates and want them gone" got "No. MTRX Horizyn never takes equity",
    and a grandparent's "what is it you lot actually do" got RankUp alone.
    The first is the unsubscribe answer; the second is the company as a
    whole: its one idea and its three groups."""
    context = _phone(browser)
    page = context.new_page()
    page.goto(f"{site}/", wait_until="load")
    page.wait_for_function("() => document.documentElement.classList.contains('pilot-on')")
    page.evaluate("() => window.Pilot.open()")
    page.wait_for_selector(".pilot-panel textarea")
    off = _ask_pilot(page, "I keep getting your launch updates and want them gone, where's the off switch")
    assert "unsubscribe link" in off and "equity" not in off, off
    whole = _ask_pilot(page, "my grandson keeps going on about this mtrx thing, in plain english what is it you lot actually do")
    assert "keeps people on top of what matters" in whole, whole
    for group in ("For builders", "For businesses", "For families"):
        assert group in whole, (group, whole)
    context.close()


@pytest.mark.parametrize("width", [320, 375, 414])
def test_home_header_buttons_are_44px_on_a_phone(site, browser, width):
    """1.42.1: What's new and Menu were 40 x 40 on a phone; now 44 x 44 at least, and the bar still fits."""
    context = browser.new_context(viewport={"width": width, "height": 740}, is_mobile=True, has_touch=True)
    page = context.new_page()
    page.goto(f"{site}/", wait_until="load")
    _settled(page)
    for selector in (".bell", ".menu-btn"):
        box = _box(page, selector)
        assert box["width"] >= 44 and box["height"] >= 44, (selector, box)
        assert box["right"] <= width, (selector, box)
    assert page.evaluate("() => document.documentElement.scrollWidth") <= width
    context.close()


@pytest.mark.parametrize("size", [(320, 640), (375, 667), (768, 1024), (1280, 800)])
def test_orbyt_our_apps_keeps_about_its_real_height_before_it_is_drawn(site, browser, size):
    """1.42.1: Orbyt's apps were kept 900px of room before they were drawn,
    but folded on a phone they're about 240px, so the page shrank by about
    660px while scrolling. The room kept is now about their height at each
    width: scrolling to them changes the page's height by little."""
    width, height = size
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 800, has_touch=width < 800)
    page = context.new_page()
    page.goto(f"{site}/orbyt", wait_until="load")
    _settled(page)
    if not page.query_selector("section.v-catalog#our-apps"):
        context.close()
        pytest.skip("no apps listed on this site")
    before = page.evaluate("() => document.documentElement.scrollHeight")
    page.evaluate("() => document.getElementById('our-apps').scrollIntoView()")
    page.wait_for_function("() => document.getElementById('our-apps').querySelector('.v-catalog-head').getBoundingClientRect().height > 0")
    after = page.evaluate("() => document.documentElement.scrollHeight")
    real = page.evaluate("() => document.getElementById('our-apps').getBoundingClientRect().height")
    assert abs(before - after) <= 60, (size, before, after, real)
    context.close()
