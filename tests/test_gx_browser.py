"""1.43.0's 3D and motion in a real browser: the home horizon comes alive only
after the page has loaded, pauses when it is scrolled away, never takes a
tap or a scroll, and stays a poster where less motion is asked for; no page
scrolls sideways on a small phone. Server and browser from
tests/test_browser.py (skipped there too without Playwright)."""

import pytest

from tests.test_browser import browser, site, sync_api  # noqa: F401

PAGES = ("/", "/genesis", "/orbyt", "/appvault", "/apps", "/apps/rankup")
# The browsers here draw WebGL in software, where the live scene would keep
# the poster (a whole processor for one picture). This lets it start anyway.
SOFTWARE_OK = """(() => {
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) {
    return get.call(this, kind, o ? { ...o, failIfMajorPerformanceCaveat: false } : o);
  };
  const ext = WebGLRenderingContext.prototype.getExtension;
  WebGLRenderingContext.prototype.getExtension = function (name) {
    return name === "WEBGL_debug_renderer_info" ? null : ext.call(this, name);
  };
})()"""
SOFTWARE = """() => {
  const gl = document.createElement('canvas').getContext('webgl', { failIfMajorPerformanceCaveat: true });
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return !gl || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '');
}"""
CLOCK = "() => { const s = document.querySelector('.gx-stage').gxScene; return s ? s.clock : null; }"


def _record(page, site):
    seen = []
    page.on("request", lambda r: seen.append(r.url))
    loaded = []
    page.on("load", lambda: loaded.append(len(seen)))
    return seen, loaded


def test_the_home_horizon_comes_alive_after_the_page_and_rests_off_screen(site, browser):
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    context.add_init_script(SOFTWARE_OK)
    page = context.new_page()
    seen, loaded = _record(page, site)
    page.goto(site + "/", wait_until="load")
    webgl = page.evaluate("() => !!document.createElement('canvas').getContext('webgl')")
    if not webgl:  # no WebGL here: the poster stays, and that is all
        page.wait_for_timeout(800)
        assert page.query_selector("canvas") is None
        assert page.eval_on_selector(".hero-art .gx-poster", "i => i.complete && i.naturalWidth > 0")
        context.close()
        return
    page.wait_for_selector(".hero-art.gx-live", timeout=20000)
    # The 3D code was asked for only once the page had loaded.
    three = [i for i, url in enumerate(seen) if "/static/js/gx-3d.js" in url]
    assert len(three) == 1 and three[0] >= loaded[0], (three, loaded)
    assert all(url.startswith(site) for url in seen), [u for u in seen if not u.startswith(site)]
    # One drawing, hidden from screen readers, and it never takes the pointer.
    canvases = page.eval_on_selector_all("canvas.gx-canvas", "cs => cs.map(c => [c.getAttribute('aria-hidden'), getComputedStyle(c).pointerEvents])")
    assert canvases == [["true", "none"]]
    # The words and both buttons stay on top of it.
    for btn in page.query_selector_all(".hero-copy .btn"):
        box = btn.bounding_box()
        if box is None:
            continue
        hit = page.evaluate("([x, y]) => document.elementFromPoint(x, y).closest('.btn') !== null",
                            [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2])
        assert hit, box
    first = page.evaluate(CLOCK)
    page.wait_for_timeout(400)
    assert page.evaluate(CLOCK) > first
    # Scrolled far away, it stops drawing.
    page.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(400)
    resting = page.evaluate(CLOCK)
    page.wait_for_timeout(400)
    assert page.evaluate(CLOCK) == resting
    context.close()


def test_a_computer_drawing_in_software_keeps_the_poster(site, browser):
    """Without a graphics card the scene would take a whole processor: the
    poster stays (and the browser tests stay quick)."""
    context = browser.new_context(viewport={"width": 1440, "height": 900})
    page = context.new_page()
    page.goto(site + "/", wait_until="load")
    if not page.evaluate(SOFTWARE):
        context.close()
        return  # a real graphics card here: the first test covers it
    page.wait_for_timeout(1200)
    assert page.query_selector("canvas.gx-canvas") is None
    assert page.eval_on_selector(".hero-art .gx-poster", "i => i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'")
    context.close()


def test_less_motion_keeps_every_poster_and_moves_nothing(site, browser):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    page = context.new_page()
    seen, _ = _record(page, site)
    for path in ("/", "/genesis", "/orbyt"):
        page.goto(site + path, wait_until="load")
        page.wait_for_timeout(500)
        assert page.query_selector("canvas.gx-canvas") is None, path
        assert page.query_selector(".rv") is None, path
        assert page.eval_on_selector(".gx-stage .gx-poster", "i => i.complete && i.naturalWidth > 0 && getComputedStyle(i).opacity === '1'"), path
    assert not [u for u in seen if "gx-3d.js" in u]
    context.close()


def test_no_page_scrolls_sideways_on_a_small_phone(site, browser):
    """320 and 375 px wide: nothing wider than the screen, and the home
    page's buttons are not covered by the picture."""
    for width in (320, 375):
        context = browser.new_context(viewport={"width": width, "height": 640}, is_mobile=True, has_touch=True)
        page = context.new_page()
        for path in PAGES:
            page.goto(site + path, wait_until="load")
            assert page.evaluate("() => document.documentElement.scrollWidth") <= width, (width, path)
            # A form never slides in (it may be typed in at once).
            assert page.evaluate("() => [...document.querySelectorAll('.rv')].every(e => !e.querySelector('form, input, select, textarea'))"), path
        page.goto(site + "/", wait_until="load")
        shown = [b.bounding_box() for b in page.query_selector_all(".hero-copy .btn") if b.is_visible()]
        assert len(shown) >= 2, width
        for box in shown:
            assert box["x"] >= 0 and box["x"] + box["width"] <= width, (width, box)
            art = page.eval_on_selector(".hero-art", "e => e.getBoundingClientRect().toJSON()")
            assert box["y"] >= art["bottom"] - 1 or box["y"] + box["height"] <= art["top"], (width, box, art)
        context.close()


# Where each 3D box shows its object, against every line of words, button
# and link in its hero. The object's solid part: inside a product's box the
# radial mask is solid out to 70% (so the middle 70% of the box); on Home's
# horizon the mask fades the left 24% and, on a computer, the bottom 26%.
# Each line of words keeps 6 px clear. Also: no object cut off by the edge
# of a box that clips it.
OVERLAPS = """() => {
  const out = [];
  for (const stage of document.querySelectorAll(".gx-stage")) {
    const s = stage.getBoundingClientRect();
    if (!s.width || getComputedStyle(stage).display === "none") continue;
    let box;
    if (stage.classList.contains("hero-art")) {
      // Home: the mask fades the left 24% and the bottom from 74%.
      const wide = matchMedia("(min-width: 721px)").matches;
      box = wide ? { l: s.left + s.width * 0.24, r: s.right, t: s.top, b: s.top + s.height * 0.74 } : { l: s.left, r: s.right, t: s.top, b: s.bottom };
    } else {
      // The radial mask: solid inside 70% of the half-side.
      const k = 0.15;
      box = { l: s.left + s.width * k, r: s.right - s.width * k, t: s.top + s.height * k, b: s.bottom - s.height * k };
    }
    const hero = stage.closest(".hero, .g-hero, .v-hero, .av-hero, section, main");
    for (const el of hero.querySelectorAll("h1, h2, h3, p, a, button, li, dt, dd, figcaption, label")) {
      if (stage.contains(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || +cs.opacity === 0) continue;
      // Buttons and links: their whole box. Other text: each line of its words.
      let rects = [];
      if (el.matches("a, button")) rects = [...el.getClientRects()];
      else {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.nodeValue.trim()) continue;
          const range = document.createRange(); range.selectNodeContents(n);
          rects.push(...range.getClientRects());
        }
      }
      for (const r of rects) {
        if (r.width < 1 || r.height < 1) continue;
        const P = 6, ix = Math.min(r.right + P, box.r) - Math.max(r.left - P, box.l), iy = Math.min(r.bottom + P, box.b) - Math.max(r.top - P, box.t);
        if (ix > 0 && iy > 0) { out.push({ stage: stage.dataset.gx, el: el.tagName + "." + el.className, text: (el.innerText || "").trim().slice(0, 40), ix: Math.round(ix), iy: Math.round(iy) }); break; }
      }
    }
    // Clipped: the visible object cut by its hero's edge (overflow hidden).
    let p = stage.parentElement;
    while (p && p !== document.body) {
      const ov = getComputedStyle(p).overflow;
      if (ov !== "visible") {
        const pr = p.getBoundingClientRect();
        if (box.t < pr.top - 1 || box.l < pr.left - 1 || box.r > pr.right + 1 || box.b > pr.bottom + 1)
          out.push({ stage: stage.dataset.gx, clipped_by: p.tagName + "." + p.className.slice(0, 30), box: [box.l, box.t, box.r, box.b].map(Math.round), parent: [pr.left, pr.top, pr.right, pr.bottom].map(Math.round) });
        break;
      }
      p = p.parentElement;
    }
  }
  return out;
}"""
GX_PAGES = ("/", "/genesis", "/orbyt", "/appvault", *(f"/apps/{k}" for k in
            ("genesis", "orbyt", "appvault", "cyberlogix", "omniarmor", "rankup")))
WELCOME_BACK = """() => { const S = window.GenesisStore;
  const made = S.create({ name: "Paw Board", pitch: "A noticeboard app for lost pets on my street", audience: "Neighbours with pets" });
  S.open(localStorage).save([made.project]); }"""


@pytest.mark.parametrize("width", [1024, 1280, 1440, 1920, 375, 320])
def test_no_3d_object_sits_on_words_or_is_cut_off(site, browser, width):
    """Round-22 review: AppVault's cube covered "and a" in its hero's line
    and was cut by the panel's top edge. Every page with a 3D box, at
    computer and phone widths (posters: the box is the same live)."""
    phone = width < 500
    context = browser.new_context(viewport={"width": width, "height": 800 if phone else 900}, is_mobile=phone,
                                  has_touch=phone, reduced_motion="reduce")
    page = context.new_page()
    found = []
    for path in GX_PAGES:
        page.goto(site + path, wait_until="load")
        page.evaluate("document.fonts.ready")
        found += [(path, f) for f in page.evaluate(OVERLAPS)]
    # Genesis for someone coming back: the welcome and their next steps.
    page.goto(site + "/genesis", wait_until="load")
    page.evaluate(WELCOME_BACK)
    page.reload(wait_until="load")
    page.wait_for_selector(".g-continue-title")
    page.evaluate("document.fonts.ready")
    found += [("/genesis (back)", f) for f in page.evaluate(OVERLAPS)]
    context.close()
    assert not found, found
