"""1.43.0's 3D and motion, read from the pages and the files: every 3D box
has its poster, the 3D code is fetched only when wanted, nothing comes from
another site, and the extra code stays within its budget. What only a
browser can show is in tests/test_gx_browser.py."""

import gzip
import re
import shutil
import subprocess
from pathlib import Path

import pytest

from tests.test_lock import client, make_client  # noqa: F401
from tests.test_speed import webp_size

STATIC = Path("static")
GX = STATIC / "img" / "gx"
PRODUCTS = ("genesis", "orbyt", "appvault", "cyberlogix", "omniarmor", "rankup")
PAGES = ("/", "/genesis", "/orbyt", "/appvault", "/apps", *(f"/apps/{p}" for p in PRODUCTS))
GX_JS = ("js/gx.js", "js/gx-3d.js")


def _stages(html):
    return re.findall(r'<div class="(?:[^"]* )?gx-stage[^"]*"[^>]*>.*?</div>', html, re.S)


def test_every_3d_box_starts_as_its_poster(client):
    """The poster sits in the box the 3D will fill, so a visitor sees the
    picture at once, and keeps it wherever there is no 3D."""
    seen = set()
    for path in PAGES:
        page = client.get(path)
        assert page.status_code == 200, path
        stages = _stages(page.text)
        if path != "/apps":
            assert stages, path
        for stage in stages:
            name = re.search(r'data-gx="([a-z]+)"', stage)[1]
            poster = re.search(r'<img class="gx-poster" src="(/static/img/gx/[a-z-]+\.webp)"', stage)
            assert poster, (path, stage)
            assert (STATIC / poster[1].removeprefix("/static/")).is_file(), poster[1]
            seen.add(name)
        for src in re.findall(r'class="gx-tile[^"]*" src="(/static/img/gx/[a-z-]+\.webp)"', page.text):
            assert (STATIC / src.removeprefix("/static/")).is_file(), src
    assert seen == {"horizon", *PRODUCTS}


def test_the_posters_are_the_sizes_the_pages_say():
    assert webp_size(GX / "horizon-wide.webp") == (1280, 800)
    assert webp_size(GX / "horizon-phone.webp") == (960, 345)
    for p in PRODUCTS:
        assert webp_size(GX / f"{p}-hero.webp") == (640, 640), p
        assert webp_size(GX / f"{p}-tile.webp") == (192, 192), p
        assert (GX / f"{p}-tile.webp").stat().st_size < 20_000, p
    assert (GX / "horizon-wide.webp").stat().st_size < 160_000


def test_the_3d_code_is_fetched_only_when_wanted(client):
    """No page names gx-3d.js in a script tag: gx.js (a small deferred script) fetches
    it after the page has loaded, and only where 3D is wanted. One live
    scene a page at most: one WebGL context."""
    for path in PAGES:
        html = client.get(path).text
        assert re.search(r'<script src="/static/js/gx\.js\?v=[0-9a-f]{10}" defer></script>', html), path
        assert not re.search(r"<script[^>]*gx-3d\.js", html), path
        live = re.findall(r'data-gx-live data-gx-src="(/static/js/gx-3d\.js\?v=[0-9a-f]{10})"', html)
        assert len(live) <= 1, path
        assert html.count("data-gx-live") == len(live), path
    assert len(re.findall("data-gx-live", client.get("/").text)) == 1


def test_the_3d_boxes_are_decoration(client):
    """The words beside them say what they are; the drawing is hidden from
    screen readers (the home picture is described once, as a picture)."""
    for path in PAGES:
        for stage in _stages(client.get(path).text):
            head = stage.split(">", 1)[0]
            assert 'aria-hidden="true"' in head or ('role="img"' in head and "aria-label=" in head), (path, head)
    code = (STATIC / "js/gx-3d.js").read_text(encoding="utf-8")
    assert 'canvas.setAttribute("aria-hidden", "true")' in code


def test_the_graphics_come_from_this_site_only():
    """No other origin, no eval: the code is ours, written for the site's
    strict Content-Security-Policy."""
    for name in GX_JS:
        code = (STATIC / name).read_text(encoding="utf-8")
        assert not re.search(r"https?://", code), name
        assert "eval(" not in code and "new Function" not in code, name
        assert "innerHTML" not in code, name
    for path in ("templates/_gx.html", "templates/_gx_stage.html"):
        assert "http" not in Path(path).read_text(encoding="utf-8"), path


def test_the_extra_code_stays_in_its_budget():
    """At most about 200 KB gzipped of extra code a page; the part every
    page loads up front is tiny."""
    sizes = {n: len(gzip.compress((STATIC / n).read_bytes(), 9)) for n in GX_JS}
    assert sizes["js/gx.js"] < 4_000, sizes
    assert sum(sizes.values()) < 200_000, sizes
    assert sizes["js/gx-3d.js"] < 40_000, sizes


def test_less_motion_switches_the_motion_off_in_the_stylesheets():
    """site.css (on every page) stops every animation and transition under
    reduce; the reveals, the tilt and the page change are only ever set up
    under no-preference."""
    css = (STATIC / "css/site.css").read_text(encoding="utf-8")
    assert re.search(r"@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation: none !important; "
                     r"transition: none !important; \}", css)
    gx = css.split("---------- 1.43.0: 3D and motion", 1)[1]
    assert ".rv {" not in gx.split("@media (prefers-reduced-motion: no-preference)", 1)[0]
    motion = gx.split("@media (prefers-reduced-motion: no-preference) {", 1)[1].split("\n}\n", 1)[0]
    assert ".rv {" in motion and "@view-transition { navigation: auto; }" in motion
    js = (STATIC / "js/gx.js").read_text(encoding="utf-8")
    assert js.count('"(prefers-reduced-motion: reduce)"') >= 2


def test_the_plain_parts_pass_in_node():
    """tests/js/gx.test.js: counting, when 3D is wanted, outlines cut into
    triangles, the drawing covering its box like the poster."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("Node is not installed here (CI has it)")
    for name in GX_JS:
        assert subprocess.run([node, "--check", str(STATIC / name)], capture_output=True).returncode == 0, name
    result = subprocess.run([node, "--test", "--test-reporter=tap", "tests/js/gx.test.js"],
                            capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stdout + result.stderr
    assert "# fail 0" in result.stdout and "# pass 5" in result.stdout
