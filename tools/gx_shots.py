"""Take the real screens for the home page's device frames (1.43.0).

Starts this site on a free port with a throwaway database seeded with
pretend projects (Orbyt) and pretend apps (AppVault), then photographs the
site's own pages with Playwright: Genesis on a laptop (with a pretend project
in the browser), Orbyt's and AppVault's lists on a phone, and the apps'
hands-on demos (/apps/<app>/demo) on a phone. Nothing is mocked up: these are
the pages as anyone would see them, with made-up data. Saved as WebP in
static/img/gx/shot-*.webp.

    python tools/gx_shots.py [--chromium /path/to/chrome]
"""

import argparse
import base64
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "static" / "img" / "gx"
LAPTOP = {"width": 1280, "height": 800}
PHONE = {"width": 390, "height": 802}

PROJECTS = [
    ("gx-demo-0001", "Kettle Club", "Shared kettles for office floors, booked from your phone", "Small offices",
     "A prototype runs in two offices. Next: a booking screen.", "prototype", "investors,partners", "Ada B"),
    ("gx-demo-0002", "Shelf Swap", "Swap books with neighbours, one shelf at a time", "Readers", "Launched last month.",
     "launched", "partners,feedback", "Sam"),
    ("gx-demo-0003", "Plot Pal", "Shared allotment rotas and watering reminders", "Gardeners", "An idea with a waiting list.",
     "idea", "cofounder,feedback", "Grace"),
]
APPS = [
    ("gx-demo-a001", "Plant Pal", "Reminds you to water your plants, and tells you how much", "productivity", "ios,android", "once", 299),
    ("gx-demo-a002", "Pocket Planner", "Plan your week in two minutes", "productivity", "windows,mac", "free", 0),
    ("gx-demo-a003", "Recipe Box", "Your family's recipes, on every phone", "lifestyle", "web", "monthly", 199),
]
# The Genesis project a returning visitor sees (static/js/genesis-store.js).
GENESIS_SEED = """() => {
  const S = window.GenesisStore;
  const made = S.create({ name: "Paw Board", pitch: "A noticeboard app for lost pets on my street", audience: "Neighbours with pets" });
  const p = made.project;
  S.open(localStorage).save([p]);
}"""
TO_WEBP = """async ([png, q, width]) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
  const k = width ? width / img.naturalWidth : 1;
  const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/webp', q);
}"""


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _seed(db: Path):
    now = time.time()
    with sqlite3.connect(db) as conn:
        for i, (pid, name, line, audience, desc, stage, looking, builder) in enumerate(PROJECTS):
            conn.execute(
                "INSERT INTO showcase_listings (id, status, name, line, audience, description, stage, looking, link, "
                "builder, email, contact_on, hidden, created_at, updated_at, approved_at) "
                "VALUES (?, 'approved', ?, ?, ?, ?, ?, ?, '', ?, 'builder@example.com', 1, 0, ?, ?, ?)",
                (pid, name, line, audience, desc, stage, looking, builder, now, now, now - i))
        for i, (aid, name, line, cat, plat, kind, cents) in enumerate(APPS):
            conn.execute(
                "INSERT INTO appvault_listings (id, status, name, line, description, category, platforms, price_type, "
                "price_cents, currency, web, support, builder, email, stripe_account, charges_enabled, "
                "payouts_enabled, details_submitted, created_at, updated_at, approved_at) "
                "VALUES (?, 'approved', ?, ?, 'Made up for the picture.', ?, ?, ?, ?, 'usd', 'https://example.com/app', "
                "'help@example.com', 'Ada B', 'builder@example.com', ?, 1, 1, 1, ?, ?, ?)",
                (aid, name, line, cat, plat, kind, cents, f"acct_demo{i}", now, now, now - i))


def serve(tmp: Path):
    port = _free_port()
    env = {k: v for k, v in os.environ.items() if not k.startswith("MTRX_") and not k.endswith("_URL")}
    env.update({"MTRX_DB_PATH": str(tmp / "horizon.db"), "MTRX_DEV": "1", "MTRX_KNOCK": "logo logo omniarmor rankup",
                "MTRX_SETUP_TOKEN": "a-local-pictures-setup-code-123456", "STRIPE_SECRET_KEY": "sk_test_not_a_real_key",
                "APPVAULT_STRIPE_WEBHOOK_SECRET": "whsec_not_real"})
    proc = subprocess.Popen([sys.executable, "-m", "uvicorn", "horizon.main:app", "--host", "127.0.0.1", "--port", str(port)],
                            cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    url = f"http://127.0.0.1:{port}"
    with httpx.Client(trust_env=False, timeout=2) as http:
        for _ in range(200):
            try:
                if http.get(url + "/healthz").status_code == 200:
                    break
            except httpx.TransportError:
                pass
            time.sleep(0.05)
    return proc, url


def take(chromium=None):
    from playwright.sync_api import sync_playwright

    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        proc, url = serve(Path(tmp))
        try:
            _seed(Path(tmp) / "horizon.db")
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=chromium or None)

                def page_for(size):
                    # Still pictures: less motion asked for, so every page
                    # shows its poster and nothing is mid-animation. Pilot,
                    # the corner robot, is left out of the pictures.
                    ctx = browser.new_context(viewport=size, reduced_motion="reduce")
                    ctx.route("**/static/pilot/**", lambda r: r.abort())
                    return ctx, ctx.new_page()

                def save(page, name, q=0.8, small=None):
                    # `small`: a narrower copy too (shot-<name>-sm.webp), for phones.
                    png = base64.b64encode(page.screenshot()).decode()
                    for suffix, width in (("", None), ("-sm", small)):
                        if suffix and not width:
                            continue
                        data = page.evaluate(TO_WEBP, [png, q, width])
                        target = OUT / f"shot-{name}{suffix}.webp"
                        target.write_bytes(base64.b64decode(data.split(",", 1)[1]))
                        print(f"{target.relative_to(ROOT)}  {target.stat().st_size / 1024:.1f} KB")

                ctx, page = page_for(LAPTOP)
                page.goto(url + "/genesis", wait_until="load")
                page.evaluate(GENESIS_SEED)
                page.reload(wait_until="networkidle")
                page.wait_for_selector(".g-continue-tick")
                page.click(".g-continue-tick >> nth=0")
                page.wait_for_timeout(600)
                # The "Nice!" note fades by itself; the picture is taken after.
                page.wait_for_function("() => !document.querySelector('#g-toast.show')", timeout=8000)
                page.wait_for_timeout(400)
                save(page, "genesis", 0.82, small=768)
                ctx.close()

                for name, path, anchor in (("orbyt", "/orbyt", "#projects"), ("appvault", "/appvault", "#browse")):
                    ctx, page = page_for(PHONE)
                    page.goto(url + path, wait_until="networkidle")
                    page.evaluate("a => { const e = document.querySelector(a); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 70); }", anchor)
                    page.wait_for_timeout(500)
                    save(page, name)
                    ctx.close()

                for name, act in (("rankup", ".ru-head ~ * .btn >> nth=0"), ("cyberlogix", ".demo-screen ~ .btn, #demo .btn"),
                                  ("omniarmor", None)):
                    ctx, page = page_for(PHONE)
                    page.goto(url + f"/apps/{name}/demo", wait_until="networkidle")
                    page.wait_for_selector(".demo-screen")
                    if act:
                        try:
                            page.click(act, timeout=2000)
                            page.wait_for_timeout(1800)
                        except Exception:
                            pass
                    page.evaluate("() => { const e = document.querySelector('.demo-head'); window.scrollTo(0, e.getBoundingClientRect().top + scrollY - 84); }")
                    page.wait_for_timeout(300)
                    save(page, name)
                    ctx.close()
                browser.close()
        finally:
            proc.terminate()
            proc.wait(timeout=10)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--chromium", help="path of a Chromium to use")
    take(ap.parse_args().chromium)


if __name__ == "__main__":
    main()
