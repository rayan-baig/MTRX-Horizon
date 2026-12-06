"""The Orbyt showcase in a real browser (1.31.0): the cards, the filters, a
project's details and its Contact the builder form, the publish form and
the manage page, at 320px, 375px and 1280px wide, with no sideways scroll
and no script errors. The server is real; the few requests that would send
an email are answered by the test, so nothing is ever sent.

Skipped where Playwright or its Chromium isn't installed (as
tests/test_browser.py).
"""

import json
import sqlite3
import time

import pytest

from tests.test_browser import _free_port, _serve, browser, site  # noqa: F401

sync_api = pytest.importorskip("playwright.sync_api")

WIDTHS = ((320, 640), (375, 667), (1280, 800))
LISTINGS = [
    ("sc-test-0001", "Kettle Club", "Shared kettles for office floors, booked from your phone", "Small offices",
     "We have a prototype in two offices.\nNext: a booking screen.", "prototype", "investors,partners",
     "https://kettleclub.example/about", "Ada B"),
    ("sc-test-0002", "Supercalifragilisticexpialidociousness", "A very long name to check that cards never push the "
     "page sideways on the smallest phones", "Anyone", "x " * 300, "idea", "cofounder,feedback", "", "Grace"),
    ("sc-test-0003", "Shelf Swap", "Swap books with neighbours", "Readers", "Launched last month.", "launched",
     "partners", "https://shelfswap.example/" + "a" * 120, "Sam"),
]
BUILDER = "builder.private@example.com"


@pytest.fixture(scope="module")
def showcase_site(tmp_path_factory):
    """Email set up (to a closed port: nothing is ever sent), so publishing
    and contact are open, and three approved listings in the database."""
    port = _free_port()
    db = tmp_path_factory.mktemp("showcase") / "horizon.db"
    url = f"http://127.0.0.1:{port}"
    extra = {"MTRX_DB_PATH": str(db), "MTRX_SMTP_HOST": "127.0.0.1", "MTRX_SMTP_PORT": str(_free_port()),
             "MTRX_ALERT_FROM": "site@example.com", "MTRX_PUBLIC_URL": url}
    for served in _serve(tmp_path_factory, extra, port):
        now = time.time()
        with sqlite3.connect(db) as conn:
            for i, row in enumerate(LISTINGS):
                conn.execute(
                    "INSERT INTO showcase_listings (id, status, name, line, audience, description, stage, looking, link, "
                    "builder, email, contact_on, hidden, created_at, updated_at, approved_at) "
                    "VALUES (?, 'approved', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?, ?)",
                    (*row, BUILDER, now, now, now - i))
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


@pytest.mark.parametrize("size", WIDTHS, ids=[f"{w}px" for w, _ in WIDTHS])
def test_the_showcase_fits_every_width_with_no_errors(showcase_site, browser, size):  # noqa: F811
    width, height = size
    context = browser.new_context(viewport={"width": width, "height": height}, is_mobile=width < 800,
                                  has_touch=width < 800)
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{showcase_site}/orbyt", wait_until="load")
    page.evaluate("document.fonts.ready")
    assert page.is_visible("#sc-title") and page.locator(".sc-card:visible").count() == 3
    assert "3 projects" in page.inner_text("#sc-count")
    _fits(page, width)
    # The promises are on screen near the top, and the showcase comes before the paths.
    assert page.evaluate("() => document.querySelector('.sc-promises').getBoundingClientRect().top") < \
        page.evaluate("() => document.querySelector('.v-paths').getBoundingClientRect().top")
    # Every card stays inside the page, its long words wrapped.
    rights = page.eval_on_selector_all(".sc-card", "cs => cs.map(c => Math.round(c.getBoundingClientRect().right))")
    assert max(rights) <= width, (width, rights)
    # The builder's email is nowhere on the page.
    assert BUILDER not in page.content()
    # A project's own link opens its details.
    page.goto(f"{showcase_site}/orbyt#p-sc-test-0002", wait_until="load")
    page.wait_for_function("() => document.querySelector('#p-sc-test-0002 .sc-more').open")
    _fits(page, width)
    # Show your project: the form, the three promises and the ticks.
    page.goto(f"{showcase_site}/orbyt#show", wait_until="load")
    page.wait_for_selector("#sc-publish", state="visible")
    _fits(page, width)
    for tick in ("adult", "rights", "public_ok"):
        assert page.is_visible(f'#sc-publish input[name="{tick}"]') or page.locator(f'#sc-publish input[name="{tick}"]').count() == 1
    # The manage page, with a link that isn't right: it says so, calmly.
    page.goto(f"{showcase_site}/orbyt/manage#sc-test-0001.{'x' * 43}", wait_until="load")
    page.wait_for_function("() => /isn't right/.test(document.getElementById('sc-m-state').textContent)")
    _fits(page, width)
    page.goto(f"{showcase_site}/orbyt/manage", wait_until="load")
    page.wait_for_function("() => /private link from your Orbyt email/.test(document.getElementById('sc-m-state').textContent)")
    assert errors == [], errors
    context.close()


def test_the_filters_and_contact_the_builder(showcase_site, browser):  # noqa: F811
    context = browser.new_context(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors = _watch(page)
    sent = []

    def relay(route):
        sent.append(json.loads(route.request.post_data))
        route.fulfill(status=200, content_type="application/json",
                      body=json.dumps({"ok": True, "message": "Sent. The builder gets your message by email and can reply to you directly."}))
    page.route("**/api/showcase/contact", relay)
    page.goto(f"{showcase_site}/orbyt", wait_until="load")
    page.select_option("#sc-looking", "feedback")
    assert page.locator(".sc-card:visible").count() == 1 and page.is_visible("#p-sc-test-0002")
    assert page.inner_text("#sc-count") == "1 of 3 projects"
    page.select_option("#sc-stage", "launched")
    assert page.locator(".sc-card:visible").count() == 0 and page.is_visible("#sc-none")
    page.click("#sc-reset")
    assert page.locator(".sc-card:visible").count() == 3
    # Contact the builder: the one form moves into the project opened.
    page.click("#p-sc-test-0001 .sc-more summary")
    page.click('#p-sc-test-0001 [data-contact="sc-test-0001"]')
    assert page.is_visible("#p-sc-test-0001 #sc-contact")
    assert page.inner_text("#sc-contact-to") == "Kettle Club"
    page.click('#sc-contact button[type="submit"]')
    for field in ("name", "email", "role", "message"):
        assert page.inner_text(f'#sc-contact [data-msg-for="{field}"]'), field
    assert sent == []
    page.fill('#sc-contact [name="name"]', "Sam Investor")
    page.fill('#sc-contact [name="email"]', "sam@example.com")
    page.click('#sc-contact label:has(input[name="role"][value="investor"])')
    page.fill('#sc-contact [name="message"]', "I'd like to hear more.")
    page.click('#sc-contact button[type="submit"]')
    page.wait_for_function("() => document.getElementById('sc-contact-sent').textContent.startsWith('Sent.')")
    assert sent == [{"listing": "sc-test-0001", "name": "Sam Investor", "organisation": "", "email": "sam@example.com",
                     "role": "investor", "message": "I'd like to hear more.", "website": ""}]
    _sent_in_view(page, 667)
    _fits(page, 375)
    assert errors == [], errors
    context.close()


def _sent_in_view(page, height):
    """Once sent, the form is gone and a clear sent panel is on screen, focused."""
    assert not page.is_visible("#sc-contact")
    assert page.is_visible("#sc-contact-done")
    box = page.locator("#sc-contact-done").bounding_box()
    assert box["y"] >= 50 and box["y"] + box["height"] <= height, box
    assert page.evaluate("document.activeElement.id") == "sc-contact-done"


def test_on_a_computer_details_and_contact_open_full_width(showcase_site, browser):  # noqa: F811
    """1.34.0: on a computer an opened project takes the whole row, with the
    contact form beside its details, not squeezed into one card's column."""
    context = browser.new_context(viewport={"width": 1280, "height": 800})
    page = context.new_page()
    errors = _watch(page)
    page.route("**/api/showcase/contact", lambda route: route.fulfill(
        status=200, content_type="application/json", body=json.dumps({"ok": True, "message": "Sent. The builder gets "
                                                                       "your message by email."})))
    page.goto(f"{showcase_site}/orbyt", wait_until="load")
    closed = page.locator("#p-sc-test-0002").bounding_box()["width"]
    page.click("#p-sc-test-0002 .sc-more summary")
    # 1.36.0: the form is there at once, beside the details (the right half
    # was empty until "Contact the builder" was pressed); that button steps
    # aside, and nothing takes the focus from the details.
    page.wait_for_selector("#p-sc-test-0002 #sc-contact", state="visible")
    assert not page.is_visible('#p-sc-test-0002 [data-contact="sc-test-0002"]')
    assert page.evaluate("document.activeElement.closest('#sc-contact') === null")
    assert page.inner_text("#sc-contact-to") == "Supercalifragilisticexpialidociousness"
    detail = page.locator("#p-sc-test-0002 .sc-desc").bounding_box()
    beside = page.locator("#sc-contact").bounding_box()
    assert beside["x"] > detail["x"] + detail["width"] - 1 and beside["y"] < detail["y"] + detail["height"], (detail, beside)
    card = page.locator("#p-sc-test-0002").bounding_box()
    grid = page.locator("#sc-cards").bounding_box()
    assert card["width"] > closed * 2 and abs(card["width"] - grid["width"]) < 2, (closed, card, grid)
    form = page.locator("#sc-contact").bounding_box()
    assert form["width"] >= 480, form
    # Opening another project closes this one.
    page.click("#p-sc-test-0001 .sc-more summary")
    page.wait_for_function("() => !document.querySelector('#p-sc-test-0002 .sc-more').open")
    page.wait_for_selector("#p-sc-test-0001 #sc-contact", state="visible")
    assert page.inner_text("#sc-contact-to") == "Kettle Club"
    page.fill('#sc-contact [name="name"]', "Sam Investor")
    page.fill('#sc-contact [name="email"]', "sam@example.com")
    page.click('#sc-contact label:has(input[name="role"][value="investor"])')
    page.fill('#sc-contact [name="message"]', "I'd like to hear more.")
    page.click('#sc-contact button[type="submit"]')
    page.wait_for_selector("#sc-contact-done", state="visible")
    _sent_in_view(page, 800)
    assert "Kettle Club" in page.inner_text("#sc-contact-done")
    _fits(page, 1280)
    assert errors == [], errors
    context.close()


def test_the_publish_form_checks_everything_then_sends(showcase_site, browser):  # noqa: F811
    context = browser.new_context(viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors = _watch(page)
    sent = []

    def publish(route):
        sent.append(json.loads(route.request.post_data))
        route.fulfill(status=200, content_type="application/json", body=json.dumps(
            {"ok": True, "message": "Thanks. Your listing is waiting for a quick check, and we've emailed you a private "
                                    "link to edit, hide or delete it. It goes public once it's approved."}))
    page.route("**/api/showcase/publish", publish)
    page.goto(f"{showcase_site}/orbyt#show", wait_until="load")
    page.wait_for_selector("#sc-publish", state="visible")
    page.click('#sc-publish button[type="submit"]')
    for field in ("name", "line", "audience", "description", "stage", "looking", "builder", "email", "adult", "rights",
                  "public_ok"):
        assert page.inner_text(f'#sc-publish [data-msg-for="{field}"]'), field
    assert "ask a parent or guardian to publish it for you" in page.inner_text('#sc-publish [data-msg-for="adult"]')
    page.fill('#sc-publish [name="name"]', "Bike Club")
    page.fill('#sc-publish [name="line"]', "Saturday rides for beginners")
    page.fill('#sc-publish [name="audience"]', "New riders")
    page.fill('#sc-publish [name="description"]', "Two rides so far.")
    page.check('#sc-publish input[name="stage"][value="prototype"]', force=True)
    page.check('#sc-publish input[name="looking"][value="partners"]', force=True)
    page.fill('#sc-publish [name="link"]', "http://not-https.example")
    page.fill('#sc-publish [name="builder"]', "Jo")
    page.fill('#sc-publish [name="email"]', "jo@example.com")
    for tick in ("adult", "rights", "public_ok"):
        page.check(f'#sc-publish input[name="{tick}"]')
    page.click('#sc-publish button[type="submit"]')
    assert "https://" in page.inner_text('#sc-publish [data-msg-for="link"]') and sent == []
    page.fill('#sc-publish [name="link"]', "https://bikeclub.example")
    page.click('#sc-publish button[type="submit"]')
    page.wait_for_selector("#sc-received", state="visible")
    assert "waiting for a quick check" in page.inner_text("#sc-received-line")
    assert not page.is_visible("#sc-publish")
    assert sent == [{"name": "Bike Club", "line": "Saturday rides for beginners", "audience": "New riders",
                     "builder": "Jo", "description": "Two rides so far.", "stage": "prototype", "looking": ["partners"],
                     "link": "https://bikeclub.example", "email": "jo@example.com", "adult": True, "rights": True,
                     "public_ok": True, "website": ""}]
    _fits(page, 320)
    assert errors == [], errors
    context.close()


def test_the_same_project_sent_again_says_already_waiting(showcase_site, browser):  # noqa: F811
    """1.42.1: the server says the project is already waiting (sent twice):
    the form says "Already waiting." with no spam-folder line (no new email)."""
    context = browser.new_context(viewport={"width": 375, "height": 667}, is_mobile=True, has_touch=True)
    page = context.new_page()
    errors = _watch(page)

    def publish(route):
        route.fulfill(status=200, content_type="application/json", body=json.dumps(
            {"ok": True, "duplicate": True, "message": "That project is already waiting for a check, sent from this "
                                                       "email, so nothing new was listed."}))
    page.route("**/api/showcase/publish", publish)
    page.goto(f"{showcase_site}/orbyt#show", wait_until="load")
    page.wait_for_selector("#sc-publish", state="visible")
    page.fill('#sc-publish [name="name"]', "Bike Club")
    page.fill('#sc-publish [name="line"]', "Saturday rides for beginners")
    page.fill('#sc-publish [name="audience"]', "New riders")
    page.fill('#sc-publish [name="description"]', "Two rides so far.")
    page.check('#sc-publish input[name="stage"][value="prototype"]', force=True)
    page.check('#sc-publish input[name="looking"][value="partners"]', force=True)
    page.fill('#sc-publish [name="builder"]', "Jo")
    page.fill('#sc-publish [name="email"]', "jo@example.com")
    for tick in ("adult", "rights", "public_ok"):
        page.check(f'#sc-publish input[name="{tick}"]')
    page.click('#sc-publish button[type="submit"]')
    page.wait_for_selector("#sc-received", state="visible")
    assert page.inner_text("#sc-received .v-sent-title") == "Already waiting."
    assert "already waiting" in page.inner_text("#sc-received-line")
    assert not page.is_visible("#sc-received .v-sent-small")
    _fits(page, 375)
    assert errors == [], errors
    context.close()


@pytest.mark.parametrize("size", WIDTHS, ids=[f"{w}px" for w, _ in WIDTHS])
def test_without_email_publishing_says_it_is_closed(site, browser, size):  # noqa: F811
    width, height = size
    context = browser.new_context(viewport={"width": width, "height": height})
    page = context.new_page()
    errors = _watch(page)
    page.goto(f"{site}/orbyt", wait_until="load")
    assert page.is_visible(".sc-empty") and "No projects here yet." in page.inner_text(".sc-empty")
    _fits(page, width)
    page.goto(f"{site}/orbyt#show", wait_until="load")
    page.wait_for_selector("#sc-closed", state="visible")
    assert "Publishing opens soon." in page.inner_text("#sc-closed")
    assert page.locator("#sc-publish").count() == 0
    _fits(page, width)
    assert errors == [], errors
    context.close()
