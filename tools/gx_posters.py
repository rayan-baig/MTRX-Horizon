"""Make the posters: stills of the 3D scenes in static/js/gx-3d.js.

A poster is the picture a visitor sees first, in the exact box the live
scene will use; where there is no 3D (less motion asked for, data saving, a
small device, no WebGL) it is all they see. It is the scene itself, drawn
once by the same code, so the change from poster to live scene is seamless.

    python tools/gx_posters.py            # every poster, into static/img/gx/
    python tools/gx_posters.py --only horizon-wide --chromium /path/to/chrome

Needs Playwright and a Chromium (as tools/measure_pages.py). No server: the
page and the script are handed to the browser straight from this checkout.
"""

import argparse
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "static" / "img" / "gx"
ORIGIN = "http://gx-posters.invalid"

PRODUCTS = ("genesis", "orbyt", "appvault", "cyberlogix", "omniarmor", "rankup")
# name: (scene, width, height, webp quality). The home hero has two shapes,
# a computer's and a phone's (templates/home.html); each product has its
# hero (its own page, its /apps page) and a small tile (the cards).
POSTERS = {
    "horizon-wide": ("horizon", 1280, 800, 0.74),
    "horizon-phone": ("horizon", 960, 345, 0.74),
    **{f"{p}-hero": (p, 640, 640, 0.82) for p in PRODUCTS},
    **{f"{p}-tile": (p, 192, 192, 0.8) for p in PRODUCTS},
}

PAGE = "<!doctype html><meta charset=utf-8><body style='margin:0;background:#000'></body>"
RENDER = """async ([scene, w, h, q, t]) => {
  if (!window.GX3D) await new Promise((ok, no) => {
    const tag = document.createElement('script'); tag.src = '/static/js/gx-3d.js';
    tag.onload = ok; tag.onerror = no; document.head.appendChild(tag);
  });
  const m = window.GX3D;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  if (!m.still(c, scene, t === null ? undefined : t)) throw new Error('no WebGL');
  return c.toDataURL('image/webp', q);
}"""


def render(names, chromium=None, out=OUT, at=None):
    from playwright.sync_api import sync_playwright

    out.mkdir(parents=True, exist_ok=True)
    made = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chromium or None)
        page = browser.new_page()

        def serve(route):
            path = route.request.url[len(ORIGIN):].split("?", 1)[0]
            if path in ("/", ""):
                return route.fulfill(body=PAGE, content_type="text/html")
            file = (ROOT / path.lstrip("/")).resolve()
            if not str(file).startswith(str(ROOT / "static")) or not file.is_file():
                return route.fulfill(status=404, body="")
            return route.fulfill(body=file.read_bytes(), content_type="text/javascript")

        page.route(f"{ORIGIN}/**", serve)
        page.goto(ORIGIN + "/")
        for name in names:
            scene, w, h, q = POSTERS[name]
            url = page.evaluate(RENDER, [scene, w, h, q, at])
            data = base64.b64decode(url.split(",", 1)[1])
            target = out / f"{name}.webp"
            target.write_bytes(data)
            made.append((target, len(data)))
        browser.close()
    return made


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--only", nargs="*", choices=sorted(POSTERS), help="just these posters")
    ap.add_argument("--chromium", help="path of a Chromium to use")
    ap.add_argument("--out", type=Path, default=OUT)
    ap.add_argument("--at", type=float, help="the moment to draw, in seconds (default: each scene's own)")
    args = ap.parse_args()
    for target, size in render(args.only or list(POSTERS), args.chromium, args.out, args.at):
        print(f"{target.relative_to(ROOT) if target.is_relative_to(ROOT) else target}  {size / 1024:.1f} KB")


if __name__ == "__main__":
    main()
