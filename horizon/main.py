"""The MTRX Horizyn web app: the public home page and the owner's console."""

import base64
import hashlib
import io
import ipaddress
import json
import logging
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import urlsplit
from xml.sax.saxutils import escape as xml_escape

import qrcode
import qrcode.image.svg
from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.gzip import GZipMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException
from fastapi.templating import Jinja2Templates

from jinja2 import pass_context

from . import (app_pages, appvault, catalog, config, costs, creators, db, early_access, errors, genesis_ai, genesis_pro, growth,
               health, hosts, lock, news, numbers, offers, orbyt_review, ready, showcase, stats, upkeep, vortex)

DEVICE_COOKIE = "mh_d"
# Browsers keep a cookie for 400 days at most.
DEVICE_COOKIE_DAYS = 400
DOOR_COOKIE = "mh_k"
SESSION_COOKIE = "mh_s"

# Where Stripe sends Genesis Pro's events (genesis_pro.py).
STRIPE_WEBHOOK = "/api/genesis/pro/stripe"
# Where Stripe sends Orbyt Pitch Review's events (orbyt_review.py): its own
# endpoint, with its own signing secret.
REVIEW_WEBHOOK = "/api/orbyt/review/stripe"
# Where Stripe sends AppVault's Connect events (appvault.py): its own
# endpoint, with its own signing secret, for events on builders' accounts.
APPVAULT_WEBHOOK = "/api/appvault/stripe"
# AppVault's public licence check, which builders' own apps call from
# anywhere (appvault.licence): not a page of this site, so no Origin.
APPVAULT_LICENCE = "/api/appvault/licence"
# AppVault's downloads: a builder's file, never shown in the browser.
APPVAULT_FILES = ("/appvault/get/", "/appvault/file/")
APPVAULT_FILE_CSP = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; sandbox"

# Pilot, the assistant on every public page (static/pilot/, docs/PILOT.md),
# calls the AI provider the visitor chose straight from their browser, with
# their own key: these are exactly the addresses it may reach, and nothing
# else. The first three are the main providers; the rest are OpenAI-compatible
# providers, and a model running on the visitor's own computer.
PILOT_PROVIDER_HOSTS = ("api.anthropic.com", "api.openai.com", "generativelanguage.googleapis.com")
PILOT_COMPATIBLE_HOSTS = ("openrouter.ai", "api.groq.com", "api.mistral.ai", "api.deepseek.com", "api.together.xyz",
                          "api.fireworks.ai", "api.x.ai")
PILOT_LOCAL_HOSTS = ("localhost", "127.0.0.1")
PILOT_CONNECT = " ".join([f"https://{h}" for h in PILOT_PROVIDER_HOSTS + PILOT_COMPATIBLE_HOSTS]
                         + [f"http://{h}:*" for h in PILOT_LOCAL_HOSTS])

# blob: in media-src is only for a video Pilot made with the visitor's own
# video key, shown from memory in their own browser.
CSP = (
    "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; "
    "style-src 'self'; font-src 'self'; "
    f"script-src 'self'; connect-src 'self' {PILOT_CONNECT}; frame-ancestors 'none'; "
    "base-uri 'none'; form-action 'self'"
)

def _setup_logging():
    """One line per event, with the time (UTC) and how serious it is.

    Messages never hold a visitor's words, address or email, or a secret:
    every module logs a failure by its kind only.
    """
    log = logging.getLogger("horizon")
    if log.handlers:
        return
    handler = logging.StreamHandler()
    formatter = logging.Formatter("%(asctime)s %(levelname)s horizon: %(message)s", "%Y-%m-%dT%H:%M:%SZ")
    formatter.converter = time.gmtime
    handler.setFormatter(formatter)
    log.addHandler(handler)
    log.setLevel(logging.INFO)


_setup_logging()


@asynccontextmanager
async def lifespan(_app):
    # On the live site, a missing setting it can't do without stops the start
    # here, with a plain message in the log (ready.py).
    ready.check_startup()
    try:
        db.init()
    except Exception as exc:
        raise ready.database_problem(exc) from None
    upkeep.start()
    try:
        yield
    finally:
        upkeep.stop()


class _HideSecretLinks(logging.Filter):
    """Keep one-time device links out of the server log.

    The setup code and every QR code arrive as part of a URL, and the server
    logs every request: anyone who could read the log (the host's dashboard, a
    log service) could take a live code and approve their own device first.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        # The Genesis Pro welcome page's address carries the checkout's id,
        # which shows a buyer's first key once.
        # The early access links in an email confirm or unsubscribe someone.
        message = record.getMessage()
        return not any(secret in message for secret in (
            "/console/add/", "/genesis/pro/welcome", "/pro/welcome", "/early-access/confirm/",
            "/early-access/unsubscribe/",
            # AppVault: the page Stripe sends a buyer back to carries the
            # checkout's id, which shows their first licence key once, and
            # a download ticket lets anyone holding it fetch a paid app.
            "/thanks?session_id", "/appvault/file/", "/file/"))


logging.getLogger("uvicorn.access").addFilter(_HideSecretLinks())

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
app.mount("/static", StaticFiles(directory=config.ROOT / "static"), name="static")
templates = Jinja2Templates(directory=config.ROOT / "templates")

STATIC = config.ROOT / "static"
_asset_versions: dict = {}


def asset(path: str) -> str:
    """The address of a file in /static, with a short fingerprint of its contents.

    A fingerprinted address never changes its contents, so a phone may keep
    the file for a year and not ask again (see `guard`); after a deploy that
    changes the file, the page names a new address and the phone fetches it.
    """
    file = STATIC / path
    try:
        mtime = file.stat().st_mtime_ns
    except OSError:
        return "/static/" + path
    known = _asset_versions.get(path)
    if known is None or known[0] != mtime:
        known = (mtime, hashlib.sha256(file.read_bytes()).hexdigest()[:10])
        _asset_versions[path] = known
    return f"/static/{path}?v={known[1]}"


templates.env.globals["asset"] = asset


def pilot_facts() -> dict:
    """What Pilot's knowledge pack may say about this site right now: read
    from the same settings the pages use, so it can't say one thing while
    the site does another. Nothing here is secret or about a visitor."""
    settings = config.get()
    review = orbyt_review.offer()
    pro_offer = genesis_pro.offer()
    return {
        "ai": genesis_ai.enabled(),
        "free_day": settings.genesis_ai_per_day,
        "free_hour": settings.genesis_ai_per_hour,
        "pro": genesis_pro.ready(),
        "pro_price": settings.genesis_pro_price_text,
        # 1.41.0: Pro's yearly plan as the Genesis page shows it (genesis_pro.
        # offer(): Stripe's figure from its cache, no request; "" while unread).
        "pro_yearly": bool(pro_offer and pro_offer["yearly"]),
        "pro_year": (pro_offer["year"] or {}).get("label", "") if pro_offer else "",
        "pro_months_free": (pro_offer["months_free"] or "") if pro_offer else "",
        # Orbyt Pitch Review: only while it is offered, so Pilot never
        # mentions it otherwise.
        "review": orbyt_review.ready(),
        "review_price": settings.orbyt_review_price_text if orbyt_review.ready() else "",
        "review_days": settings.orbyt_review_days if orbyt_review.ready() else "",
        # Who writes it: "ai" (an AI-written review, usually within an
        # hour) or "person", so Pilot says it the same way the page does.
        "review_mode": ("ai" if review["ai"] else "person") if review else "",
        "early": early_access.ready(),
        "creators": creators.enabled(),
        "hosts": " ".join(PILOT_COMPATIBLE_HOSTS + PILOT_LOCAL_HOSTS),
        # Where Genesis and Orbyt are ("/genesis", or their own addresses once
        # moved), and the main site's address once they have (hosts.py), so
        # Pilot's own answers link to the right place from any of the three.
        "genesis": hosts.link("genesis").rstrip("/"),
        "orbyt": hosts.link("orbyt").rstrip("/"),
        # AppVault (appvault.py): where it is, and its cut, from the one
        # constant the Checkout sessions use.
        "appvault": hosts.link("appvault").rstrip("/"),
        "appvault_fee": appvault.FEE_PERCENT,
        # 1.38.0: what a builder may upload and charge (appvault.py's own
        # lists and limits), so "What files can I upload?" and "Can I set my
        # own price?" are answered from the same place the form checks.
        "appvault_files": " ".join(appvault.EXTENSIONS),
        "appvault_max_mb": settings.appvault_max_upload_mb,
        "appvault_min": f"{appvault.MIN_CENTS / 100:,.2f}",
        "appvault_max": f"{appvault.MAX_CENTS / 100:,.2f}",
        "appvault_currencies": ", ".join(appvault.CURRENCIES.values()),
        # The address the home page shows for questions ("Questions? Write
        # to ..."), so "Is there an email I can write to?" gets that address.
        "reach": settings.contact_email or config.HELP_EMAIL,
        # How many projects one place can send to Orbyt in an hour and a day
        # (showcase.RATES), so "Is there a limit?" gets the real numbers.
        "show_hour": showcase.RATES["showcase_publish"][0],
        "show_day": showcase.RATES["showcase_publish_day"][0],
        # 1.40.0: the Kitchen Safety Bundle's monthly price per location
        # (offers.BUNDLE_PRICE, the same number /bundle shows; "" when unset).
        "bundle_price": offers.BUNDLE_PRICE or "",
        "site": settings.public_url if hosts.on() else "",
        # The apps, exactly as Orbyt's "Our apps" lists them (catalog.public:
        # an address only once an app is open), so Pilot's own answer to
        # "What apps are coming?" needs no AI and can't disagree with the site.
        # The key (1.22.0) lets Pilot link a founding app to its Learn more
        # card on the home page.
        # 1.36.0: and a founding app's longer description (app_pages.WORDS),
        # so "What is OmniArmor for?" says what the home page says.
        # 1.38.0: and its plans line where it has one (RankUp: "Free for one
        # child..."), the same words as its Learn more card.
        "apps": json.dumps([{**{k: a[k] for k in ("key", "name", "line", "open", "url")},
                             **({k: app_pages.WORDS[a["key"]][k] for k in ("long", "price") if k in app_pages.WORDS[a["key"]]}
                                if a["key"] in app_pages.WORDS else {})}
                            for a in pilot_apps()], separators=(",", ":")),
    }


def pilot_apps() -> list:
    """The released apps as a page may show them; [] if the catalog can't be
    read (Pilot then says less, the page still works)."""
    try:
        return [catalog.public(a) for a in catalog.released()]
    except Exception:  # noqa: BLE001 - a page never fails over Pilot's facts
        logging.getLogger("horizon").exception("Pilot: couldn't read the app catalog")
        return []


templates.env.globals["pilot_facts"] = pilot_facts
# 1.36.0: each founding app's one short line and one longer description
# (app_pages.WORDS), the same on every page.
templates.env.globals["app_words"] = app_pages.WORDS


# Links between the main site and Genesis and Orbyt (hosts.py): the same
# words on every page, whichever address the page is on.
def app_url(app: str, rest: str = "") -> str:
    """Genesis, Orbyt or AppVault: "/genesis#new", or its own address once moved."""
    return hosts.link(app, rest)


@pass_context
def _app_url(context, app: str, rest: str = "") -> str:
    """app_url for templates. AppVault can stay on the main site after
    Genesis and Orbyt move (its own switch, hosts.on), so on their
    addresses its path gets the main site's address in front."""
    url = hosts.link(app, rest)
    request = context.get("request")
    netloc = request.url.netloc if request is not None else ""
    if url.startswith("/") and hosts.which(netloc):
        return hosts.main_url(netloc) + url
    return url


@pass_context
def site_url(context, path: str) -> str:
    """A main-site page ("/privacy", "/#company"): as it is on the main
    site, and the main site's whole address on genesis.* and orbyt.*, where
    "/" is Genesis or Orbyt itself."""
    request = context.get("request")
    netloc = request.url.netloc if request is not None else ""
    return hosts.main_url(netloc) + path if hosts.which(netloc) else path


templates.env.globals["app_url"] = _app_url
templates.env.globals["site_url"] = site_url

# Pilot's pose pictures (docs/PILOT.md): every <pose>.webp or .png in
# static/pilot/poses/ whose name is one of these is used by the moving robot,
# so a new pose is added just by putting its picture there.
PILOT_POSES = ("standing", "sitting", "wave", "walk1", "walk2", "run1", "run2", "fly", "climb1", "climb2", "flip",
               "throw", "kick", "tennis", "celebrate", "slide", "point", "power", "dash", "love", "land", "arms-crossed")


def pilot_pose_files(folder: Path | None = None) -> dict:
    """{pose: file name} for the pose pictures there are (WebP wins over PNG)."""
    found: dict = {}
    try:
        files = sorted(p.name for p in (folder or STATIC / "pilot" / "poses").iterdir())
    except OSError:
        return found
    for name in files:
        stem, _, ext = name.partition(".")
        if stem in PILOT_POSES and ext in ("webp", "png") and (stem not in found or ext == "webp"):
            found[stem] = name
    return found


def pilot_poses() -> str:
    """The pose pictures, as "name=address name=address" for the loader's data-poses."""
    return " ".join(f"{k}={asset('pilot/poses/' + v)}" for k, v in pilot_pose_files().items())


templates.env.globals["pilot_poses"] = pilot_poses


# Shown at the foot of the home page and the console, and by /healthz, so
# the owner can see which version is live. CHANGELOG.md says what is in it.
VERSION = config.version()
templates.env.globals["version"] = VERSION


class _GzipText(GZipMiddleware):
    """Compress the home page and the text files, and nothing else.

    On a phone, the stylesheet and the page shrink to about a quarter. Pictures
    and fonts are already compressed. Pages that carry a one-time code or
    a device's details are left alone on purpose: compressing a secret next
    to text a visitor can choose is how some attacks read it back.
    """

    TEXT = (".css", ".js", ".svg", ".webmanifest", ".txt")

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "") if scope["type"] == "http" else ""
        if path in ("/", "/privacy", "/terms", "/brand", "/genesis", "/orbyt", "/partners", "/bundle",
                    "/appvault", "/early-access", "/creators", "/sitemap.xml") or (path.startswith(("/static/", "/console/assets/"))
                           and path.endswith(self.TEXT)):
            await super().__call__(scope, receive, send)
        else:
            await self.app(scope, receive, send)


app.add_middleware(_GzipText, minimum_size=512)


# ---------------------------------------------------------------- helpers

_proxy_shape_logged = False


def _log_proxy_shape_once(request: Request, forwarded: str) -> None:
    """Say once, in the server log, what the host's proxy headers look like.

    Whether the last X-Forwarded-For entry is the visitor depends on how many
    proxies sit in front (Render alone, or Render behind Cloudflare). This
    line lets the owner check on the live site without guessing. It gives
    counts and yes/no answers only, never an address.
    """
    global _proxy_shape_logged
    if _proxy_shape_logged:
        return
    _proxy_shape_logged = True
    entries = [e.strip() for e in forwarded.split(",") if e.strip()]
    cf = request.headers.get("cf-connecting-ip", "").strip()
    logging.getLogger("horizon").warning(
        "Proxy check: X-Forwarded-For has %d entr%s; CF-Connecting-IP %s; "
        "the last entry %s CF-Connecting-IP. If it does not match, visitors "
        "are being counted by a proxy's address: see the README's note on a "
        "second proxy.",
        len(entries), "y" if len(entries) == 1 else "ies",
        "present" if cf else "absent",
        "matches" if cf and entries and entries[-1] == cf else ("does not match" if cf else "cannot be compared with"),
    )


def client_ip(request: Request) -> str:
    """Who is asking, for counting tries.

    An IPv6 address counts as its whole /64 block: one home or server is
    normally given the whole block, so counting each address on its own
    let a guesser use a fresh one for every try.
    """
    address = request.client.host if request.client else "unknown"
    if config.get().trust_proxy:
        forwarded = request.headers.get("x-forwarded-for", "")
        if forwarded:
            _log_proxy_shape_once(request, forwarded)
            # The last entry is the one our own host's proxy added; the
            # ones before it were sent by the visitor and can be made up.
            address = forwarded.split(",")[-1].strip()
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address
    if ip.version == 4:
        return str(ip)
    if ip.ipv4_mapped is not None:
        return str(ip.ipv4_mapped)
    return str(ipaddress.ip_network(f"{ip}/64", strict=False))


def set_cookie(response: Response, name: str, value: str, max_age: int):
    response.set_cookie(
        name, value, max_age=max_age, httponly=True, samesite="strict",
        secure=not config.get().dev, path="/",
    )


def clear_cookie(response: Response, name: str):
    """Delete a cookie with the same locks it was set with.

    Starlette's own delete sent it without Secure or HttpOnly and as
    SameSite=Lax, unlike every cookie the site sets.
    """
    response.delete_cookie(name, path="/", secure=not config.get().dev,
                           httponly=True, samesite="strict")


def not_found(request: Request) -> HTMLResponse:
    """The one answer to everything a stranger may not see.

    Every refusal, and every path that does not exist, gets this same page with
    the same headers, so nothing tells a stranger the console is there.
    """
    response = templates.TemplateResponse(request, "404.html", status_code=404)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"
    return response


def base_url(request: Request) -> str:
    settings = config.get()
    if settings.public_url:
        return settings.public_url
    url = request.base_url
    # The host ends https at its own proxy and hands the request on as plain
    # http, so the address seen here says http even though the site is
    # https. A QR code with http:// in it sent the one-time code unencrypted,
    # and a plain-http page cannot make a device key.
    if not settings.dev and url.scheme == "http":
        url = url.replace(scheme="https")
    return str(url).rstrip("/")


def signed_in(request: Request):
    return lock.session_device(
        request.cookies.get(SESSION_COOKIE), request.cookies.get(DEVICE_COOKIE)
    )


def _lock_down(response: Response) -> None:
    """The security headers every answer carries."""
    response.headers["Content-Security-Policy"] = CSP
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    # The microphone only for this site's own pages: Pilot's optional voice
    # input uses the browser's own speech recognition, and only when the
    # visitor presses its button.
    response.headers["Permissions-Policy"] = "camera=(), microphone=(self), geolocation=()"
    if not config.get().dev:
        response.headers["Strict-Transport-Security"] = "max-age=31536000"


@app.middleware("http")
async def guard(request: Request, call_next):
    # Every change has to come from this site's own pages. Cookies are also
    # "same site only", so this is a second wall against other sites.
    # It is the main wall against the apps on this domain's subdomains
    # (rankup., cyberlogix., omniarmor.): to a browser they are the "same
    # site" as this one, so SameSite lets their requests carry our cookies.
    # The exact host compared here does not.
    # Stripe's webhooks are the one exception: they come from Stripe, not a
    # page, and their signature is checked instead (genesis_pro.webhook,
    # orbyt_review.webhook, appvault.webhook). AppVault's licence check is
    # the other: builders' apps call it from anywhere, it changes nothing,
    # it is limited per address and no browser can read its answer from
    # another site (no CORS).
    if (request.method != "GET" and request.url.path.startswith("/api/")
            and request.url.path not in (STRIPE_WEBHOOK, REVIEW_WEBHOOK, APPVAULT_WEBHOOK, APPVAULT_LICENCE)):
        origin = request.headers.get("origin", "")
        try:
            same_site = bool(origin) and urlsplit(origin).netloc == request.url.netloc
        except ValueError:  # not an address at all, such as "https://[::1"
            same_site = False
        if not same_site:
            return JSONResponse({"error": "Bad origin"}, status_code=403)
    response = await call_next(request)
    _lock_down(response)
    path = request.url.path
    if path.startswith("/static/") and response.status_code in (200, 304):
        # A fingerprinted address (see `asset`) never changes. The rest
        # (pictures and fonts named in the stylesheet) can, after a deploy,
        # so they are kept a day and then checked again.
        if request.query_params.get("v"):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response.headers["Cache-Control"] = "public, max-age=86400"
    if path.startswith(APPVAULT_FILES) or (path.startswith("/api/console/appvault/version/") and path.endswith("/file")):
        # A builder's file: always a download, never run as a page.
        response.headers["Content-Security-Policy"] = APPVAULT_FILE_CSP
        response.headers["Cache-Control"] = "no-store" if path.startswith("/appvault/file/") else "private, max-age=0"
        response.headers["X-Robots-Tag"] = "noindex"
    if path.startswith(("/console", "/api/")):
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Robots-Tag"] = "noindex"
    if config.get().noindex:
        response.headers["X-Robots-Tag"] = "noindex"
    return response


class _AppHosts:
    """Genesis and Orbyt on their own addresses (hosts.py), before anything
    else sees the request: on genesis.* and orbyt.* the path is the app's
    own (the router sees /genesis for genesis.*/), and the main site's old
    addresses answer 301 with the new ones. Does nothing while off."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not hosts.on():
            await self.app(scope, receive, send)
            return
        netloc = dict(scope.get("headers") or []).get(b"host", b"").decode("latin-1").strip().lower()
        path = scope.get("path", "")
        query = scope.get("query_string", b"").decode("latin-1")
        app_name = hosts.which(netloc)
        target = None
        if app_name:
            inner = hosts.inside(app_name, path)
            if inner is not None:
                scope = dict(scope, path=inner, raw_path=inner.encode())
            elif path == f"/{app_name}" or path.startswith(f"/{app_name}/"):
                # genesis.*/genesis (an old link with the new address): the page itself.
                target = hosts.link(app_name, path[len(app_name) + 1:] or "/")
            elif path.startswith(("/api/", "/console")) or path == hosts.MOVE_PATH:
                # Never the console or another API on an app's address.
                scope = dict(scope, path="/.not-here", raw_path=b"/.not-here")
            else:
                target = hosts.main_url(netloc) + path
        else:
            moved = hosts.outside(path)
            if moved:
                target = hosts.link(*moved)
        if target is None:
            await self.app(scope, receive, send)
            return
        response = RedirectResponse(target + (f"?{query}" if query else ""), status_code=301)
        # A day, not forever: if the move were ever undone, browsers would
        # follow the new addresses again within a day.
        response.headers["Cache-Control"] = "public, max-age=86400"
        _lock_down(response)
        await response(scope, receive, send)


app.add_middleware(_AppHosts)


@app.exception_handler(404)
async def _404(request: Request, exc):
    return not_found(request)


@app.exception_handler(StarletteHTTPException)
async def _http_error(request: Request, exc):
    # A wrong method (405) used to answer "Method Not Allowed, allow: POST",
    # which told a stranger exactly which addresses exist.
    return not_found(request)


@app.exception_handler(Exception)
async def _server_error(request: Request, exc: Exception):
    # A friendly page instead of a bare "Internal Server Error". The error
    # itself still goes to the server log. It says nothing about what broke,
    # so the page tells a stranger nothing.
    logging.getLogger("horizon").exception("Server error on %s", errors.scrub(request.url.path))
    errors.report(request.method, request.url.path, exc, VERSION)
    # This answer is made outside the `guard` middleware, so it adds the
    # security headers itself.
    if request.url.path.startswith("/api/"):
        response = JSONResponse({"error": "Something went wrong. Please try again."},
                                status_code=500)
    else:
        response = templates.TemplateResponse(request, "500.html", status_code=500)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"
    _lock_down(response)
    return response


@app.exception_handler(RequestValidationError)
async def _bad_request(request: Request, exc):
    # Checked before the owner check runs, so a 422 with field names used to
    # describe console endpoints to anyone.
    return not_found(request)


# ---------------------------------------------------------------- public pages

# HEAD too: many uptime monitors ask with HEAD, and got "page not found".
@app.api_route("/", methods=["GET", "HEAD"], response_class=HTMLResponse)
def home(request: Request):
    settings = config.get()
    stats.refresh_in_background()
    # The three founding apps keep their cards; their Open buttons and any
    # newer released app come from the app catalog (catalog.for_home).
    apps = catalog.for_home()
    return templates.TemplateResponse(request, "home.html", {
        "urls": apps["urls"],
        "more_apps": apps["extra"],
        "app_count": apps["count"],
        # "3 in development" until launch, from the catalog (catalog.apps_line).
        "apps_line": apps["line"],
        "apps_open": apps["counts"]["open"],
        "contact": settings.contact_email,
        # The contact line on the page: the setting, or the help address.
        "reach": settings.contact_email or config.HELP_EMAIL,
        "numbers": stats.public_numbers(),
        "projects": _projects(apps["extra"], apps["urls"]),
        "base": base_url(request),
        # The early access list and the creator program: None, and nothing
        # about them on the page, while they are off.
        "early": early_access.offer(),
        "creators": creators.enabled(),
        # What's new: dated, linked, newest first (horizon/news.py), each
        # app's item labelled "Preview" or "In the demo".
        "news": news.items(open_urls=apps["urls"], demo_urls=settings.demo_urls),
        # An app's public demo (pretend data), only where one is set.
        "demos": settings.demo_urls,
    })


def _projects(extra: list, urls: dict) -> list:
    """The hand-kept project list, then each newer released app. A founding
    app's status comes from the catalog, as its Open button does: "In
    development" until it has a public address, "Open" from then on."""
    known = {p["name"] for p in stats.PROJECTS}
    rows = [{**p, "status": p.get("status") or ("Open" if urls.get(p["key"]) else "In development")}
            for p in stats.PROJECTS]
    return rows + [{"name": a["name"], "kind": a["line"],
                    "status": "Open" if a["open"] else "In development", "next": ""}
                   for a in extra if a["name"] not in known]


# The date the privacy page and the terms last changed in substance. The
# Orbyt showcase (1.31.0) changed both for everyone, whatever is switched on,
# so one date covers every version of the pages. AppVault (1.32.0) added a
# section to each.
LEGAL_UPDATED = "3 December 2026"


def _legal(request: Request, page: str) -> HTMLResponse:
    settings = config.get()
    early, makers = early_access.ready(), creators.enabled()
    review = orbyt_review.offer()
    return templates.TemplateResponse(request, f"{page}.html", {
        "page": page,
        "updated": LEGAL_UPDATED,
        "early": early,
        "creators": makers,
        "early_days": early_access.KEEP_UNCONFIRMED // 86400,
        "contact": settings.contact_email,
        # Read from the same settings the cookies are set with, so the page
        # cannot say one thing while the code does another.
        "vortex_days": vortex.KEEP_DAYS,
        "showcase_days": {"contact": showcase.CONTACT_DAYS, "rejected": showcase.REJECTED_DAYS,
                          "hidden": showcase.HIDDEN_DAYS},
        "appvault": {"fee": appvault.FEE_PERCENT, "rejected": appvault.REJECTED_DAYS,
                     "deleted": appvault.DELETED_DAYS, "superseded": appvault.SUPERSEDED_DAYS,
                     "years": appvault.PURCHASE_YEARS, "events": appvault.EVENT_DAYS},
        "pro": genesis_pro.ready(),
        "pro_backup_days": genesis_pro.BACKUP_KEEP_AFTER_END // 86400,
        # Orbyt Pitch Review: None, and nothing about it on either page, while it is off.
        "review": review,
        "review_forget_days": orbyt_review.FORGET_EMAIL_DAYS,
        "review_order_days": orbyt_review.ORDER_DAYS,
        "cookies": {"device_days": DEVICE_COOKIE_DAYS,
                    "door_minutes": settings.knock_minutes,
                    "session_hours": settings.session_hours},
    })


@app.api_route("/privacy", methods=["GET", "HEAD"], response_class=HTMLResponse)
def privacy(request: Request):
    return _legal(request, "privacy")


@app.api_route("/terms", methods=["GET", "HEAD"], response_class=HTMLResponse)
def terms(request: Request):
    return _legal(request, "terms")


@app.api_route("/brand", methods=["GET", "HEAD"], response_class=HTMLResponse)
def brand(request: Request):
    return templates.TemplateResponse(request, "brand.html", {"page": "brand"})


# Genesis: anyone can turn an idea into a project here. The projects are
# kept in the visitor's own browser (static/js/genesis-store.js) and never
# stored here. Only Ask Genesis sends anything: the few fields it needs, when
# the visitor presses its button (genesis_ai.py).
@app.api_route("/genesis", methods=["GET", "HEAD"], response_class=HTMLResponse)
def genesis(request: Request):
    base = base_url(request)
    return templates.TemplateResponse(request, "genesis.html", {
        "page": "genesis",
        "contact": config.get().contact_email,
        "base": base,
        # Its own address, for search engines, link previews and the idea
        # card's "Made with Genesis" line (hosts.py).
        "canonical": hosts.canonical("genesis", base),
        "where": hosts.host("genesis") if hosts.on() else "",
        # On genesis.*: where it asks, once, for projects saved at the old
        # address (hosts.MOVE_PATH, static/js/genesis-move.js).
        "move": hosts.main_url(request.url.netloc) + hosts.MOVE_PATH if hosts.which(request.url.netloc) else "",
        "ai": genesis_ai.enabled(),
        # The free Ask Genesis limits, so the page can say them plainly.
        "free_day": config.get().genesis_ai_per_day,
        "free_hour": config.get().genesis_ai_per_hour,
        # Genesis Pro: None, and nothing about it on the page, while it is off.
        "pro": genesis_pro.offer(),
    })


# Where Stripe sends a Genesis Pro buyer after paying. The page asks for the
# buyer's first key (POST /api/genesis/pro/claim) and keeps it in the browser.
@app.get("/genesis/pro/welcome", response_class=HTMLResponse)
def genesis_pro_welcome(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    response = templates.TemplateResponse(request, "genesis_pro_welcome.html", {
        "page": "genesis", "contact": config.get().contact_email,
    })
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"
    return response


# Genesis's one page that stays on the main site once it has its own address
# (hosts.py): it hands whatever Genesis saved in this browser at the old
# address to genesis.*, in the address's #part, which is never sent to any
# server (static/js/genesis-move.js). Only genesis.* sends visitors here.
@app.get(hosts.MOVE_PATH, response_class=HTMLResponse)
def genesis_move(request: Request):
    if not hosts.on() or hosts.which(request.url.netloc):
        return not_found(request)
    return _quiet(templates.TemplateResponse(request, "genesis_move.html", {
        "page": "genesis", "contact": config.get().contact_email, "genesis": hosts.root("genesis"),
    }))


# Orbyt: the official place to partner with MTRX Horizyn, pitch an
# idea, reach the company as an investor or ask about buying it or an app
# (vortex.py). It keeps what the visitor chooses to send, for the owner to
# reply to, and nothing else. Its app list is the released apps in the
# catalog, read on every visit, so an app shows the moment it is released.
# 1.30.0: each app's simple page (what it does, three steps, one picture),
# then its pretend demo. The home page's app cards open the simple page first.
MAC_RELEASES = "https://github.com/rayan-baig/MTRX-Horizon/releases/latest"


def _app_page(request: Request, key: str, template: str) -> HTMLResponse:
    item = app_pages.get(key)
    if item is None:
        return not_found(request)
    urls = catalog.for_home()["urls"]
    if key in ("genesis", "orbyt", "appvault"):
        open_url, open_label = app_url(key), f"Open {item['name']}"
    elif key == "pilot":
        open_url, open_label = MAC_RELEASES, "Get Pilot for Mac"
    elif urls.get(key):
        open_url, open_label = urls[key], f"Open {item['name']}"
    elif early_access.offer():
        open_url, open_label = f"/#early-access-{key}", "Get early access"
    else:
        open_url, open_label = "", "In development"
    return templates.TemplateResponse(request, template, {
        "key": key, "item": item, "apps": app_pages.listing(), "fee": appvault.FEE_PERCENT,
        "open_url": open_url, "open_label": open_label,
        "base": base_url(request),
    })


@app.api_route("/apps", methods=["GET", "HEAD"], response_class=HTMLResponse)
def apps_index(request: Request):
    return templates.TemplateResponse(request, "apps.html", {
        "apps": app_pages.listing(), "groups": app_pages.GROUPS, "base": base_url(request), "fee": appvault.FEE_PERCENT})


@app.api_route("/apps/{key}", methods=["GET", "HEAD"], response_class=HTMLResponse)
def app_intro(request: Request, key: str):
    return _app_page(request, key, "app_intro.html")


@app.api_route("/apps/{key}/demo", methods=["GET", "HEAD"], response_class=HTMLResponse)
def app_demo(request: Request, key: str):
    return _app_page(request, key, "app_demo.html")


@app.api_route("/orbyt", methods=["GET", "HEAD"], response_class=HTMLResponse)
def vortex_page(request: Request):
    apps = [catalog.public(a) for a in catalog.released()]
    base = base_url(request)
    return templates.TemplateResponse(request, "vortex.html", {
        "page": "vortex",
        "contact": config.get().contact_email,
        "base": base,
        "canonical": hosts.canonical("orbyt", base),
        "apps": apps,
        # "Our apps (opening soon)" until one of them is open (catalog.opening).
        "opening": catalog.opening(apps),
        "company": {"key": vortex.COMPANY, "name": vortex.COMPANY_NAME},
        "partnerships": vortex.PARTNERSHIPS,
        "limits": vortex.LIMITS,
        "keep_days": vortex.KEEP_DAYS,
        # The early access list, beside Pitch, only while it is open; and the
        # apps it covers, which get "Get early access" on their cards.
        "early": early_access.ready(),
        "early_apps": list(growth.APP_NAMES) if early_access.ready() else [],
        # Orbyt Pitch Review: None, and nothing about it on the page, while it is off.
        "review": orbyt_review.offer(),
        # The showcase (showcase.py): approved listings, and whether
        # publishing and contact are open (only while email works).
        "showcase": _showcase_context(),
        # AppVault's cut, for the line that says Orbyt isn't where you sell.
        "appvault_fee": appvault.FEE_PERCENT,
    })


def _showcase_context() -> dict:
    try:
        listings = showcase.public()
    except Exception:  # noqa: BLE001 - Orbyt keeps loading while the database can't be read
        logging.getLogger("horizon").exception("Orbyt: couldn't read the showcase")
        listings = []
    return {
        "listings": listings,
        "open": showcase.ready(),
        "limits": showcase.LIMITS,
        "stages": showcase.STAGES,
        "looking": showcase.LOOKING,
        "roles": showcase.ROLES,
        "promises": {"keep": showcase.PROMISE_KEEP, "money": showcase.PROMISE_MONEY,
                     "public": showcase.PROMISE_PUBLIC},
        "promise_parts": {"keep": showcase.promise_parts(showcase.PROMISE_KEEP),
                          "money": showcase.promise_parts(showcase.PROMISE_MONEY)},
        "closed": showcase.CLOSED + (" " + showcase.CLOSED_BROWSE if listings else ""),
        "contact_closed": showcase.CONTACT_CLOSED,
        "contact_days": showcase.CONTACT_DAYS,
    }


# The showcase's manage page, opened from the link in a builder's email. The
# listing's id and private token are after "#" in that link, so they never
# reach this server's logs: the page's script sends them to
# /api/showcase/manage, which checks them.
@app.get("/orbyt/manage", response_class=HTMLResponse)
def showcase_manage_page(request: Request):
    return _quiet(templates.TemplateResponse(request, "showcase_manage.html", {
        "page": "vortex", "contact": config.get().contact_email, "showcase": _showcase_context(),
    }))


# ---------------------------------------------------------------- the Orbyt showcase
# Open to every visitor, with no cookie; same-site only, like every change
# (see `guard`), within the 16 KB body limit, and counted per address.

@app.post("/api/showcase/publish")
async def showcase_publish(request: Request):
    body = await _json(request)
    status, answer = await run_in_threadpool(showcase.publish, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


@app.post("/api/showcase/contact")
async def showcase_contact(request: Request):
    body = await _json(request)
    status, answer = await run_in_threadpool(showcase.contact, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


@app.post("/api/showcase/manage")
async def showcase_manage(request: Request):
    body = await _json(request)
    status, answer = await run_in_threadpool(showcase.manage, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


# ---------------------------------------------------------------- Orbyt Pitch Review
# The optional paid review of a pitch already sent (orbyt_review.py). Every
# address here is "page not found" until it is switched on and set up.

@app.post("/api/orbyt/review/checkout")
async def orbyt_review_checkout(request: Request):
    if not orbyt_review.ready():
        return not_found(request)
    body = await _json(request)
    # Stripe sends the buyer back to Orbyt's own address (hosts.py).
    status, answer = await run_in_threadpool(orbyt_review.checkout, client_ip(request), body.get("ticket"),
                                             body.get("adult"), hosts.root("orbyt", base_url(request)), body.get("ai"))
    return JSONResponse(answer, status_code=status)


@app.post(REVIEW_WEBHOOK)
async def orbyt_review_stripe(request: Request):
    """Stripe's signed events: the only thing that makes a paid review."""
    if not orbyt_review.ready():
        return not_found(request)
    payload = await _raw(request, 512_000)
    if payload is None:
        return JSONResponse({"error": "Too big."}, status_code=413)
    status, answer = await run_in_threadpool(orbyt_review.webhook, client_ip(request), payload,
                                             request.headers.get("stripe-signature", ""))
    return JSONResponse(answer, status_code=status)


# Where Stripe sends a buyer after paying. It says what happens next; the
# order itself is made only by the webhook, so nothing here depends on it.
@app.get("/orbyt/review/thanks", response_class=HTMLResponse)
def orbyt_review_thanks(request: Request):
    review = orbyt_review.offer()
    if review is None:
        return not_found(request)
    return _quiet(templates.TemplateResponse(request, "orbyt_review_thanks.html", {
        "page": "vortex", "contact": config.get().contact_email, "review": review,
    }))


# ---------------------------------------------------------------- AppVault
# The app library where builders sell finished apps (appvault.py). Browsing
# and free downloads always work; listing needs email and MTRX_PUBLIC_URL,
# and selling needs Stripe too (appvault.selling_ready). Every change is
# same-site only (see `guard`) and limited per address, except Stripe's
# webhook (signed) and the licence check (builders' apps call it).

def _appvault_context(request: Request) -> dict:
    try:
        listings = appvault.public()
    except Exception:  # noqa: BLE001 - the page keeps loading while the database can't be read
        logging.getLogger("horizon").exception("AppVault: couldn't read the listings")
        listings = []
    # 1.35.0: the closed notices only promise what's really there: free
    # apps to get only while one is listed, and listing a free app only
    # while listing is open.
    listing_open = appvault.listing_ready()
    # 1.36.0: a free app is got by email (or, with a file, downloaded), so
    # "get free apps" is said only while the email works.
    mail = bool(appvault.mail_ready() and appvault.link_base())
    has_free = any(a.get("price_type") == "free" for a in listings)
    if has_free and mail:
        still = " You can still browse and get free apps."
    elif listings:
        still = " You can still browse the apps."
    else:
        still = ""
    selling_still = still or (" Free apps can still be listed." if listing_open else "")
    return {
        "page": "appvault",
        "contact": config.get().contact_email,
        "base": base_url(request),
        "listings": listings,
        "listing_open": listing_open,
        "mail": mail,
        # 1.39.0: said on the page without asking the server (it answered 503).
        "no_mail": appvault.NO_MAIL,
        "selling": appvault.selling_ready(),
        "fee": appvault.FEE_PERCENT,
        "keep": appvault.KEEP_PERCENT,
        "limits": appvault.LIMITS,
        "categories": appvault.CATEGORIES,
        "platforms": appvault.PLATFORMS,
        "price_types": appvault.PRICE_TYPES,
        "currencies": appvault.CURRENCIES,
        "extensions": appvault.EXTENSIONS,
        "max_mb": config.get().appvault_max_upload_mb,
        "deleted_days": appvault.DELETED_DAYS,
        "promise_parts": {"keep": appvault.lead_parts(appvault.MONEY_KEEP), "cut": appvault.lead_parts(appvault.MONEY_CUT),
                          "seller": appvault.lead_parts(appvault.MONEY_SELLER)},
        "words": {"keep": appvault.MONEY_KEEP, "cut": appvault.MONEY_CUT, "seller": appvault.MONEY_SELLER,
                  "orbyt": appvault.ORBYT_DIFF, "closed": appvault.CLOSED_SAYS + still,
                  "selling_closed": appvault.SELLING_CLOSED_SAYS + selling_still,
                  "detail_closed": "Selling isn't open yet, so this app can't be bought. Check back soon."},
    }


@app.api_route("/appvault", methods=["GET", "HEAD"], response_class=HTMLResponse)
def appvault_page(request: Request):
    context = _appvault_context(request)
    context["canonical"] = hosts.canonical("appvault", context["base"])
    return templates.TemplateResponse(request, "appvault.html", context)


# The builder's manage page and the buyer's My AppVault page: their id and
# private token are after "#" in the emailed link, so they never reach a
# server log; the page's script sends them in each request's body.
@app.get("/appvault/manage", response_class=HTMLResponse)
def appvault_manage_page(request: Request):
    return _quiet(templates.TemplateResponse(request, "appvault_manage.html", _appvault_context(request)))


@app.get("/appvault/me", response_class=HTMLResponse)
def appvault_me_page(request: Request):
    return _quiet(templates.TemplateResponse(request, "appvault_me.html", _appvault_context(request)))


# Where Stripe sends a buyer after paying. The page asks for their first
# licence key once (POST /api/appvault/claim); the purchase itself is made
# only by the webhook.
@app.get("/appvault/thanks", response_class=HTMLResponse)
def appvault_thanks_page(request: Request):
    return _quiet(templates.TemplateResponse(request, "appvault_thanks.html", _appvault_context(request)))


def _appvault_download(found) -> Response:
    """A builder's file, as a download only: the name is made by the server,
    and the guard adds a CSP that runs nothing."""
    path, name, size = found
    response = FileResponse(path, media_type="application/octet-stream", filename=name,
                            content_disposition_type="attachment")
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Download-Options"] = "noopen"
    return response


@app.api_route("/appvault/get/{listing_id}", methods=["GET", "HEAD"])
def appvault_free_download(request: Request, listing_id: str):
    """A free app's file: anyone may download it."""
    if not appvault._allow("av_get", client_ip(request)):
        return JSONResponse({"error": appvault.BUSY}, status_code=429)
    found = appvault.free_file(listing_id)
    return _appvault_download(found) if found else not_found(request)


@app.api_route("/appvault/file/{ticket}", methods=["GET", "HEAD"])
def appvault_paid_download(request: Request, ticket: str):
    """A bought app's file, for a short-lived ticket from My AppVault."""
    found = appvault.ticket_file(ticket)
    return _appvault_download(found) if found else not_found(request)


async def _appvault(request: Request, work, limit: int = 16_384):  # MAX_BODY, defined below
    body = await _json(request, limit)
    status, answer = await run_in_threadpool(work, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


@app.get("/api/appvault/apps")
def appvault_apps():
    """The public listings, for the page's filters and details view: never
    an email."""
    return {"apps": appvault.public(), "selling": appvault.selling_ready()}


@app.post("/api/appvault/submit")
async def appvault_submit(request: Request):
    return await _appvault(request, appvault.submit)


@app.post("/api/appvault/manage")
async def appvault_manage(request: Request):
    return await _appvault(request, appvault.manage)


@app.post("/api/appvault/checkout")
async def appvault_checkout(request: Request):
    return await _appvault(request, appvault.checkout)


@app.post("/api/appvault/free")
async def appvault_free(request: Request):
    return await _appvault(request, appvault.get_free)


@app.post("/api/appvault/me")
async def appvault_me(request: Request):
    return await _appvault(request, appvault.me)


@app.post("/api/appvault/resend")
async def appvault_resend(request: Request):
    return await _appvault(request, appvault.resend)


@app.post("/api/appvault/claim")
async def appvault_claim(request: Request):
    body = await _json(request)
    status, answer = await run_in_threadpool(appvault.claim, client_ip(request), body.get("session"))
    return JSONResponse(answer, status_code=status)


@app.post(APPVAULT_LICENCE)
async def appvault_licence(request: Request):
    return await _appvault(request, appvault.licence, limit=2048)


@app.post("/api/appvault/upload")
async def appvault_upload(request: Request):
    """A new version of a builder's app: the file is the raw body, written
    to the data volume as it arrives and never held in memory. The manage
    link, the file's name (for its extension only) and the version come in
    headers. Its own size limit (APPVAULT_MAX_UPLOAD_MB), not MAX_BODY."""
    headers = request.headers
    status, start = await run_in_threadpool(
        appvault.upload_start, client_ip(request), headers.get(appvault.MANAGE_HEADER),
        headers.get(appvault.NAME_HEADER), headers.get(appvault.VERSION_HEADER), headers.get("content-length", ""))
    if status != 200:
        return JSONResponse(start, status_code=status)
    got = await appvault.receive(request.stream(), appvault.part_path(start["version_id"]), start["limit"],
                                 start["length"])
    if got is None:
        return JSONResponse({"error": f"That upload didn't finish, or was bigger than "
                                      f"{config.get().appvault_max_upload_mb} MB. Please try again."},
                            status_code=413)
    status, answer = await run_in_threadpool(appvault.upload_finish, start, *got)
    return JSONResponse(answer, status_code=status)


@app.post(APPVAULT_WEBHOOK)
async def appvault_stripe(request: Request):
    """Stripe's signed Connect events: the only thing that makes a sale."""
    if not config.get().appvault_webhook_secret:
        return not_found(request)
    payload = await _raw(request, 512_000)
    if payload is None:
        return JSONResponse({"error": "Too big."}, status_code=413)
    status, answer = await run_in_threadpool(appvault.webhook, client_ip(request), payload,
                                             request.headers.get("stripe-signature", ""))
    return JSONResponse(answer, status_code=status)


# The partner page: fridge and refrigeration repair firms, food safety
# consultants and kitchen equipment sellers recommend CyberLogix AI to the
# shops they visit (offers.py). Apply opens the Orbyt Partner form,
# filled in; nothing is sent from this page.
@app.api_route("/partners", methods=["GET", "HEAD"], response_class=HTMLResponse)
def partners_page(request: Request):
    return templates.TemplateResponse(request, "partners.html", {
        "page": "partners",
        "contact": config.get().contact_email,
        "base": base_url(request),
        **offers.partner_context(),
    })


# The Kitchen Safety Bundle: CyberLogix AI and OmniArmor.ai together
# (offers.py). Its buttons go to the apps' own addresses from the catalog.
@app.api_route("/bundle", methods=["GET", "HEAD"], response_class=HTMLResponse)
def bundle_page(request: Request):
    return templates.TemplateResponse(request, "bundle.html", {
        "page": "bundle",
        "contact": config.get().contact_email,
        "base": base_url(request),
        **offers.bundle_context(),
    })


# The page was called Chroma Vortex, at /vortex, before it became Orbyt.
# Old links and bookmarks still land on it.
@app.api_route("/vortex", methods=["GET", "HEAD"])
@app.api_route("/chroma-vortex", methods=["GET", "HEAD"])
def chroma_vortex():
    return RedirectResponse(hosts.link("orbyt"), status_code=301)


# Is the server answering at all? Never touches the database, so the host's
# own health check (render.yaml) only restarts a server that is really stuck.
@app.api_route("/healthz", methods=["GET", "HEAD"])
def healthz():
    return {"ok": True, "version": VERSION}


# Is it ready to do its work: the database can be written to, the settings
# are complete and the background jobs are running (ready.py)? 503 if not.
# For an uptime monitor, not the host's health check: restarting the server
# would hide a stopped job or a lost disk instead of telling the owner.
@app.api_route("/readyz", methods=["GET", "HEAD"])
def readyz():
    status, answer = ready.readiness()
    return JSONResponse(answer, status_code=status, headers={"Cache-Control": "no-store"})


# The pages a search engine may list. The console is never one of them.
PUBLIC_PAGES = ("/", "/genesis", "/orbyt", "/appvault", "/partners", "/bundle", "/privacy", "/terms", "/brand")


def public_pages() -> tuple:
    """PUBLIC_PAGES, and the early access and creator pages while they are on."""
    extra = (("/early-access",) if early_access.ready() else ()) + (("/creators",) if creators.enabled() else ())
    return PUBLIC_PAGES + extra


@app.api_route("/robots.txt", methods=["GET", "HEAD"], response_class=Response)
def robots(request: Request):
    # Naming /console here told every visitor where to look. The console
    # pages already say noindex themselves.
    if config.get().noindex:
        return Response("User-agent: *\nDisallow: /\n", media_type="text/plain")
    return Response(f"User-agent: *\nAllow: /\n\nSitemap: {base_url(request)}/sitemap.xml\n",
                    media_type="text/plain")


@app.api_route("/sitemap.xml", methods=["GET", "HEAD"], response_class=Response)
def sitemap(request: Request):
    # Set MTRX_PUBLIC_URL on the live site: without it the address comes
    # from the request, and is escaped since the visitor chose it.
    base = base_url(request)
    pages = () if config.get().noindex else public_pages()
    # Genesis and Orbyt at their own addresses once moved (hosts.py); each
    # one's robots.txt names this sitemap, which lets it list them.
    where = {f"/{a}": hosts.canonical(a, base) for a in hosts.APPS}
    urls = "".join(f"  <url><loc>{xml_escape(where.get(page, base + page))}</loc></url>\n" for page in pages)
    body = ('<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"{urls}</urlset>\n")
    return Response(body, media_type="application/xml")


# Every body the site accepts is a few short fields.
MAX_BODY = 16_384


async def _raw(request: Request, limit: int = MAX_BODY) -> bytes | None:
    """The request's body, or None if it is bigger than `limit`."""
    size = request.headers.get("content-length", "")
    if size and (not size.isdigit() or int(size) > limit):
        return None
    raw = b""
    async for chunk in request.stream():
        raw += chunk
        if len(raw) > limit:
            return None
    return raw


async def _json(request: Request, limit: int = MAX_BODY):
    """The request's JSON object, or {} for anything else.

    Bodies used to be read whole however big they were, so anyone could
    make the server hold as much as they cared to send, and JSON nested
    thousands deep crashed the parser with a 500.
    """
    raw = await _raw(request, limit)
    if raw is None:
        return {}
    try:
        body = json.loads(raw)
    except (ValueError, RecursionError):
        return {}
    return body if isinstance(body, dict) else {}


@app.post("/api/genesis/ask")
async def genesis_ask(request: Request):
    """Ask Genesis (genesis_ai.py). Open to every visitor, with no cookie:
    each one is counted by address, as failed tries are. Like every change,
    it only comes from this site's own pages (see `guard`)."""
    body = await _json(request)
    status, answer = await run_in_threadpool(genesis_ai.answer, client_ip(request), body,
                                             _pro_key(request))
    return JSONResponse(answer, status_code=status)


@app.get("/api/genesis/ask")
def genesis_ask_left(request: Request):
    """How many free Ask Genesis answers this visitor has left today, so the
    page can say so before they ask ("4 of 5 left today"). Reads only."""
    if not genesis_ai.enabled():
        return JSONResponse({"enabled": False})
    return JSONResponse({"enabled": True, **genesis_ai.allowance(client_ip(request))})


# ---------------------------------------------------------------- Genesis Pro
# The paid upgrade (genesis_pro.py). Every address here is "page not found"
# until Pro is switched on and set up. A browser that has Pro sends its key
# in a header, never a cookie. Each address is limited (genesis_pro.RATES).

def _pro_key(request: Request) -> str | None:
    return request.headers.get(genesis_pro.KEY_HEADER) or None


async def _pro(request: Request, work, *args, limit: int = MAX_BODY, with_body: bool = True):
    if not genesis_pro.ready():
        return not_found(request)
    extra = (await _json(request, limit),) if with_body else ()
    status, answer = await run_in_threadpool(work, client_ip(request), *args, *extra)
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/checkout")
async def genesis_pro_checkout(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    plan = (await _json(request)).get("plan")
    # Stripe sends the buyer back to Genesis's own address (hosts.py).
    status, answer = await run_in_threadpool(genesis_pro.checkout, client_ip(request), plan,
                                             hosts.root("genesis", base_url(request)))
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/claim")
async def genesis_pro_claim(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    session = (await _json(request)).get("session")
    status, answer = await run_in_threadpool(genesis_pro.claim, client_ip(request), session)
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/status")
async def genesis_pro_status(request: Request):
    return await _pro(request, genesis_pro.status, _pro_key(request), with_body=False)


@app.post("/api/genesis/pro/resend")
async def genesis_pro_resend(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    email = (await _json(request)).get("email")
    status, answer = await run_in_threadpool(genesis_pro.resend, client_ip(request), email)
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/portal")
async def genesis_pro_portal(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    status, answer = await run_in_threadpool(genesis_pro.portal, client_ip(request), _pro_key(request),
                                             hosts.root("genesis", base_url(request)))
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/backup")
async def genesis_pro_backup(request: Request):
    # A backup holds every project with its notes, so it may be far bigger
    # than any other body the site takes.
    return await _pro(request, genesis_pro.save_backup, _pro_key(request), limit=genesis_pro.BACKUP_MAX_BYTES)


@app.post("/api/genesis/pro/backups")
async def genesis_pro_backups(request: Request):
    return await _pro(request, genesis_pro.list_backups, _pro_key(request), with_body=False)


@app.post("/api/genesis/pro/restore")
async def genesis_pro_restore(request: Request):
    if not genesis_pro.ready():
        return not_found(request)
    backup_id = (await _json(request)).get("id")
    status, answer = await run_in_threadpool(genesis_pro.restore, client_ip(request), _pro_key(request),
                                             backup_id)
    return JSONResponse(answer, status_code=status)


@app.post("/api/genesis/pro/backup/delete")
async def genesis_pro_backup_delete(request: Request):
    return await _pro(request, genesis_pro.delete_backups, _pro_key(request), with_body=False)


@app.post(STRIPE_WEBHOOK)
async def genesis_pro_stripe(request: Request):
    """Stripe's signed events: the only thing that changes who is Pro."""
    if not genesis_pro.ready():
        return not_found(request)
    payload = await _raw(request, 512_000)
    if payload is None:
        return JSONResponse({"error": "Too big."}, status_code=413)
    status, answer = await run_in_threadpool(genesis_pro.webhook, client_ip(request), payload,
                                             request.headers.get("stripe-signature", ""))
    return JSONResponse(answer, status_code=status)


# ---------------------------------------------------------------- early access
# The list of people who want to hear the day an app opens (early_access.py).
# Every address here is "page not found" until it is switched on and email is
# set up, except an unsubscribe link from an email already sent.

def _quiet(response: Response) -> Response:
    """A page about one person: never kept by a browser or listed."""
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"
    return response


@app.api_route("/early-access", methods=["GET", "HEAD"], response_class=HTMLResponse)
def early_access_page(request: Request, app: str = "", ref: str = ""):
    offer = early_access.offer()
    if offer is None:
        return not_found(request)
    # The app picked and the creator's code come from a creator's link; both
    # are checked against what they may be before they reach the page.
    return templates.TemplateResponse(request, "early_access.html", {
        "page": "early-access", "contact": config.get().contact_email, "base": base_url(request),
        "early": offer, "picked": app if app in growth.APP_NAMES else "",
        "ref": creators.normal_code(ref) or "", "creators": creators.enabled(),
    })


@app.post("/api/early-access/join")
async def early_access_join(request: Request):
    if not early_access.ready():
        return not_found(request)
    body = await _json(request)
    # The email's links come from MTRX_PUBLIC_URL, never this request's Host.
    status, answer = await run_in_threadpool(early_access.join, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


def _early_page(request: Request, template: str, status: int, answer: dict) -> HTMLResponse:
    if status == 404:
        return not_found(request)
    response = templates.TemplateResponse(request, template, {
        "page": "early-access", "contact": config.get().contact_email, "base": base_url(request),
        "status": status, "app_names": growth.APP_NAMES, **answer,
    }, status_code=200 if status in (200, 410) else status)
    return _quiet(response)


@app.get("/early-access/confirm/{token}", response_class=HTMLResponse)
def early_access_confirm_page(request: Request, token: str):
    # Opening the link only shows a Confirm button: mail checkers open links
    # too, and must not put someone on the list.
    if not early_access.ready():
        return not_found(request)
    status, answer = early_access.confirm_check(client_ip(request), token)
    return _early_page(request, "early_access_confirm.html", status, {"token": token, "done": False, **answer})


@app.post("/early-access/confirm/{token}", response_class=HTMLResponse)
def early_access_confirm(request: Request, token: str):
    # The page's Confirm button. Not under /api/, like unsubscribing: the
    # signed link is what proves it may.
    if not early_access.ready():
        return not_found(request)
    status, answer = early_access.confirm(client_ip(request), token)
    return _early_page(request, "early_access_confirm.html", status, {"token": token, "done": True, **answer})


@app.get("/early-access/unsubscribe/{token}", response_class=HTMLResponse)
def early_access_unsubscribe_page(request: Request, token: str):
    # Works even while early access is off: a link in an email already sent
    # must always let the person leave. A wrong link is "page not found".
    status, answer = early_access.unsubscribe_check(client_ip(request), token)
    return _early_page(request, "early_access_unsubscribe.html", status, {"token": token, "done": False, **answer})


@app.post("/early-access/unsubscribe/{token}", response_class=HTMLResponse)
def early_access_unsubscribe(request: Request, token: str):
    # The page's button, and a mail app's one-click unsubscribe (RFC 8058),
    # which posts here from the mail provider with no Origin: so this is not
    # under /api/. The signed link is what proves it may.
    status, answer = early_access.unsubscribe(client_ip(request), token)
    return _early_page(request, "early_access_unsubscribe.html", status, {"token": token, "done": True, **answer})


# ---------------------------------------------------------------- the creator program
# Creators make videos about the apps and earn a share (creators.py). Every
# address here is "page not found" until CREATORS_ENABLED=1.

@app.api_route("/creators", methods=["GET", "HEAD"], response_class=HTMLResponse)
def creators_page(request: Request):
    if not creators.enabled():
        return not_found(request)
    return templates.TemplateResponse(request, "creators.html", {
        "page": "creators", "contact": config.get().contact_email, "base": base_url(request),
        "program": creators.program(), "audiences": creators.AUDIENCES, "apps": growth.APP_NAMES,
        "limits": creators.LIMITS, "early": early_access.ready(), "creators": True,
    })


@app.post("/api/creators/apply")
async def creators_apply(request: Request):
    if not creators.enabled():
        return not_found(request)
    body = await _json(request)
    status, answer = await run_in_threadpool(creators.apply, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


@app.get("/creators/dashboard", response_class=HTMLResponse)
def creators_dashboard_page(request: Request):
    if not creators.enabled():
        return not_found(request)
    return _quiet(templates.TemplateResponse(request, "creator_dashboard.html", {
        "page": "creators", "contact": config.get().contact_email, "base": base_url(request),
        "program": creators.program(), "creators": True,
    }))


@app.post("/api/creators/me")
async def creators_me(request: Request):
    """A creator's own numbers. Their key comes in a header, never a cookie."""
    if not creators.enabled():
        return not_found(request)
    status, answer = await run_in_threadpool(creators.dashboard, client_ip(request),
                                             request.headers.get(creators.KEY_HEADER), base_url(request))
    return JSONResponse(answer, status_code=status)


@app.get("/c/{code}")
def creator_link(request: Request, code: str):
    """A creator's short link: counted, then on to the app (creators.click).
    Where it goes is worked out from the creator's app, never the request."""
    if not creators.enabled():
        return not_found(request)
    where = creators.click(client_ip(request), code)
    if where is None:
        return not_found(request)
    response = RedirectResponse(where, status_code=302)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Robots-Tag"] = "noindex"
    return response


@app.post("/api/vortex/send")
async def vortex_send(request: Request):
    """An Orbyt message. Open to every visitor, with no cookie: each
    address may send a few (see vortex.claim). Like every change, it only
    comes from this site's own pages (see `guard`)."""
    body = await _json(request)
    status, answer = await run_in_threadpool(vortex.send, client_ip(request), body)
    return JSONResponse(answer, status_code=status)


@app.post("/api/knock")
async def knock(request: Request):
    # The database work runs in a worker thread: done here, on the event loop,
    # every knock held up every other visitor while it ran.
    taps = (await _json(request)).get("taps")
    return await run_in_threadpool(_knock, request.cookies.get(DEVICE_COOKIE), taps)


def _knock(device_id: str | None, taps) -> JSONResponse:
    # Only an approved device can use the knock, so only its knock is looked
    # at. Anyone else's is ignored without a word: the right order used to
    # answer "go to /console" to anybody, so a stranger could try every
    # order from as many addresses as they had and learn it.
    dev = lock.device(device_id)
    if dev is None:
        return JSONResponse({"go": None})
    # Tries are counted per device, not per address. Many people can share
    # one address (a phone network, an office, the host's own proxies), and
    # a stranger's wrong knocks there used to lock the owner out.
    who = "device:" + dev["id"]
    # Out of tries: refused without even looking, and without writing another
    # row.
    if not lock.allowed("knock", who):
        return JSONResponse({"go": None})
    if lock.knock_matches(taps):
        response = JSONResponse({"go": "/console"})
        minutes = config.get().knock_minutes
        set_cookie(response, DOOR_COOKIE, lock.open_door(), minutes * 60)
        db.log("Door opened", "Secret knock")
        return response
    # Every wrong knock costs a try, whatever its shape. Only "four or more
    # taps" used to count, while one tap holding the whole order with spaces
    # in it was checked as a full knock: guessing was free.
    lock.record_failure("knock", who)
    return JSONResponse({"go": None})


# ---------------------------------------------------------------- the console

@app.get("/console", response_class=HTMLResponse)
def console(request: Request):
    if signed_in(request):
        return templates.TemplateResponse(request, "console.html", {
            # 1.38.0: the chart's legend, in the same order as "Our platforms" (stats.APPS).
            "legend": [(a["color"], a["name"]) for a in stats.APPS.values()],
            "early": early_access.enabled(), "creators": creators.enabled(),
            "reviews": orbyt_review.shown_in_console()})
    device_ok = lock.device(request.cookies.get(DEVICE_COOKIE)) is not None
    if device_ok and lock.door_open(request.cookies.get(DOOR_COOKIE)):
        return templates.TemplateResponse(request, "unlock.html")
    return not_found(request)


# ":path" lets the code hold a "/": render.yaml has Render make the setup
# code, which is base64 and can have one, and the page was then missing.
@app.get("/console/add/{token:path}", response_class=HTMLResponse)
def add_device_page(request: Request, token: str):
    # This page says whether a code is live, so a wrong code here costs a
    # try just as it does at /api/enroll; with no limit, the setup code
    # could be guessed here as fast as a computer could ask.
    #
    # An address that is out of tries can still open a live QR code: many
    # people share one address (a phone network, an office), and a stranger's
    # wrong codes used to block the owner's new phone for an hour. A QR code
    # is 256 random bits, so letting it through helps no guesser. The setup
    # code, which the owner may have typed in themselves, still waits.
    who = client_ip(request)
    tries_left = lock.allowed("enroll", who)
    if not lock.token_usable(token, setup_ok=tries_left):
        if tries_left:
            lock.record_failure("enroll", who)
        return not_found(request)
    return templates.TemplateResponse(request, "add.html", {"token": token})


@app.post("/api/enroll")
async def enroll(request: Request):
    return await run_in_threadpool(_enroll, request, client_ip(request), await _json(request))


def _enroll(request: Request, who: str, body: dict):
    # Out of tries: only a QR code is still accepted (see add_device_page).
    tries_left = lock.allowed("enroll", who)
    try:
        device_id = lock.enroll(
            str(body["token"]), str(body.get("name", "")),
            str(body["public_key"]), str(body["signature"]),
            setup_ok=tries_left,
        )
    except (ValueError, KeyError, TypeError):
        device_id = None
    if device_id is None:
        if tries_left:
            lock.record_failure("enroll", who)
        # The same page as any other address that does not exist: a JSON
        # "that link has expired" told anyone that device approval lives here.
        return not_found(request)
    response = JSONResponse({"go": "/console"})
    set_cookie(response, DEVICE_COOKIE, device_id, DEVICE_COOKIE_DAYS * 86400)
    # The device just proved itself, so let it straight in this once.
    set_cookie(response, DOOR_COOKIE, lock.open_door(), config.get().knock_minutes * 60)
    return response


@app.post("/api/unlock/challenge")
def unlock_challenge(request: Request):
    device_id = request.cookies.get(DEVICE_COOKIE)
    if lock.device(device_id) is None or not lock.door_open(request.cookies.get(DOOR_COOKIE)):
        return not_found(request)
    return {"challenge": lock.make_challenge(device_id)}


@app.post("/api/unlock")
async def unlock(request: Request):
    return await run_in_threadpool(_unlock, request, client_ip(request), await _json(request))


def _unlock(request: Request, who: str, body: dict):
    device_id = request.cookies.get(DEVICE_COOKIE)
    door = request.cookies.get(DOOR_COOKIE)
    if not lock.allowed("unlock", who) or not lock.door_open(door):
        return not_found(request)
    try:
        token = lock.unlock(device_id, str(body["challenge"]), str(body["signature"]))
    except (ValueError, KeyError, TypeError):
        token = None
    if token is None:
        lock.record_failure("unlock", who)
        return JSONResponse({"error": "This device couldn't prove who it is."}, status_code=403)
    lock.close_door(door)
    response = JSONResponse({"go": "/console"})
    set_cookie(response, SESSION_COOKIE, token, config.get().session_hours * 3600)
    # Set only on approval, the device cookie ran out 400 days later however
    # often the device was used, and the owner was locked out. Renew it.
    set_cookie(response, DEVICE_COOKIE, device_id, DEVICE_COOKIE_DAYS * 86400)
    clear_cookie(response, DOOR_COOKIE)
    return response


def _owner_only(request: Request):
    dev = signed_in(request)
    if dev is None:
        return None, not_found(request)
    return dev, None


# The console's own files. They used to sit in /static where anyone could
# fetch them, and a manifest saying "MTRX Horizyn Console, start at /console"
# rather gave the game away. Now only a device that may see the page that
# uses a file can fetch it.
PRIVATE = config.ROOT / "horizon" / "private"
ASSETS = {
    "console.js": ("signed_in", "text/javascript"),
    "console.css": ("signed_in", "text/css"),
    "manifest.webmanifest": ("signed_in", "application/manifest+json"),
    "unlock.js": ("at_the_door", "text/javascript"),
}


@app.get("/console/assets/{name}")
def console_asset(request: Request, name: str):
    rule = ASSETS.get(name)
    if rule is None:
        return not_found(request)
    who, media_type = rule
    allowed = signed_in(request) is not None
    if not allowed and who == "at_the_door":
        allowed = (lock.device(request.cookies.get(DEVICE_COOKIE)) is not None
                   and lock.door_open(request.cookies.get(DOOR_COOKIE)))
    if not allowed:
        return not_found(request)
    response = FileResponse(PRIVATE / name, media_type=media_type)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/api/console/overview")
def overview(request: Request, days: int = 30):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    # The numbers and the health checks at once: each keeps to its own
    # few seconds, so the page waits for the slower of the two, not both.
    with ThreadPoolExecutor(max_workers=2) as pool:
        numbers, checks = pool.submit(stats.fetch_all), pool.submit(health.check_all)
        apps, checks = numbers.result(), checks.result()
    stats.snapshot(apps)
    health.record(checks)
    with db.connect() as conn:
        activity = [dict(r) for r in conn.execute(
            "SELECT at, event, detail FROM activity ORDER BY id DESC LIMIT 12")]
    devices = [
        {"id": lock.handle(d["id"]), "name": d["name"], "created_at": d["created_at"],
         "last_seen": d["last_seen"], "this": d["id"] == dev["id"]}
        for d in lock.list_devices()
    ]
    home_apps = catalog.for_home()
    return {
        # The daily totals are read from what was just saved, by the
        # Numbers section (/api/console/numbers), so they are not sent twice.
        "apps": [{k: v for k, v in a.items() if k != "usage"} for a in apps],
        "server": stats.server(),
        "history": stats.history(max(1, min(days, 366))),
        "health": health.summary(),
        "alerts": _alert_setup(),
        "activity": activity,
        "devices": devices,
        "projects": _projects(home_apps["extra"], home_apps["urls"]),
        "admin_urls": config.get().admin_urls,
        "costs": costs.summary(),
    }


@app.get("/api/console/numbers")
def numbers_page(request: Request):
    """The Numbers section: each app's daily totals, this month against
    last, the things done most and what to do next (numbers.py). Read from
    what the console saved; the overview is what asks the apps."""
    dev, denied = _owner_only(request)
    if denied:
        return denied
    data = numbers.dashboard()
    # Genesis Pro's members and money, or None while it is off and unused.
    data["pro"] = genesis_pro.numbers()
    # The early access list and the creator program, the same way.
    data["early_access"] = early_access.numbers()
    data["creators"] = creators.numbers()
    return data


def _alert_setup() -> dict:
    """How the owner hears about an app that is down, for the console to
    say. Whether email is set up, never the address or the login."""
    settings = config.get()
    return {"minutes": settings.alert_minutes,
            "email": bool(settings.alert_email and settings.smtp_host)}


@app.post("/api/console/invite")
def invite(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    url = f"{base_url(request)}/console/add/{lock.make_invite(dev['id'])}"
    image = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, border=2)
    buf = io.BytesIO()
    image.save(buf)
    qr = "data:image/svg+xml;base64," + base64.b64encode(buf.getvalue()).decode()
    db.log("Approval code made", f"on {dev['name']}")
    return {"url": url, "qr": qr, "minutes": lock.INVITE_MINUTES}


# The address names a device by its handle (see lock.handle), never by its id.
@app.post("/api/console/devices/{name}/remove")
def remove(request: Request, name: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    target = lock.device_by_handle(name)
    if target is not None and target["id"] == dev["id"]:
        return JSONResponse({"error": "You can't remove the device you're using."},
                            status_code=400)
    if target is None or not lock.remove_device(target["id"]):
        # Not 404: the console takes a 404 to mean "signed out" and leaves.
        return JSONResponse({"error": "That device was already removed."}, status_code=409)
    db.log("Device removed", f"{target['name']} (by {dev['name']})")
    return {"ok": True}


@app.post("/api/console/signout")
def signout(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    lock.end_session(request.cookies.get(SESSION_COOKIE))
    db.log("Signed out", dev["name"])
    response = JSONResponse({"go": "/"})
    clear_cookie(response, SESSION_COOKIE)
    return response


# ---------------------------------------------------------------- Orbyt, for the owner

@app.get("/api/console/vortex")
def vortex_inbox(request: Request, box: str = "inbox"):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return vortex.inbox("archived" if box == "archived" else "inbox")


@app.post("/api/console/vortex/{message_id}/{action}")
def vortex_act(request: Request, message_id: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if action not in vortex.ACTIONS or not message_id.isdigit() or len(message_id) > 12:
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    if action == "delete" and orbyt_review.open_for(int(message_id)):
        # Someone paid for a review of this pitch: it stays until that's done.
        return JSONResponse({"error": "This pitch has a paid Pitch Review that isn't sent yet. "
                                      "Mark the review sent (or refund it in Stripe) first."}, status_code=409)
    if not vortex.act(int(message_id), action):
        # Not 404: the console takes a 404 to mean "signed out" and leaves.
        return JSONResponse({"error": "That message is already gone."}, status_code=409)
    if action == "delete":
        db.log("Vortex message deleted", f"by {dev['name']}")
    return {"ok": True, "unread": vortex.unread()}


# ---------------------------------------------------------------- the showcase, for the owner
# Listings waiting for a check first, with Approve, Reject and Remove
# (showcase.py). Never 404 to the owner: the console takes a 404 to mean
# "signed out".

@app.get("/api/console/showcase")
def showcase_console(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return showcase.console()


@app.post("/api/console/showcase/{listing_id}/{action}")
async def showcase_act(request: Request, listing_id: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if action not in showcase.ACTIONS:
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    done, note = await run_in_threadpool(showcase.act, listing_id, action)
    if not done:
        return JSONResponse({"error": "That listing is already gone."}, status_code=409)
    db.log(f"Orbyt listing {'approved' if action == 'approve' else 'rejected' if action == 'reject' else 'removed'}",
           f"by {dev['name']}")
    return {"ok": True, "note": note, **(await run_in_threadpool(showcase.console))}


# ---------------------------------------------------------------- AppVault, for the owner
# Listings and files waiting for a check first, with Approve, Reject and
# Remove, and the latest purchases with Refund (appvault.py). Never 404 to
# the owner: the console takes a 404 to mean "signed out".

@app.get("/api/console/appvault")
def appvault_console(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return appvault.console()


# A builder's file, for the owner to check before approving it. A download
# only, with the same headers as a buyer's.
@app.get("/api/console/appvault/version/{version_id}/file")
def appvault_owner_file(request: Request, version_id: str):
    _dev, denied = _owner_only(request)
    if denied:
        return denied
    found = appvault.owner_file(version_id)
    if not found:
        return JSONResponse({"error": "That file is gone."}, status_code=404)
    return _appvault_download(found)


@app.post("/api/console/appvault/{what}/{item_id}/{action}")
async def appvault_act(request: Request, what: str, item_id: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if what == "listing" and action in appvault.LISTING_ACTIONS:
        done, note = await run_in_threadpool(appvault.act, item_id, action)
        word = {"approve": "approved", "reject": "rejected", "remove": "removed"}[action]
        event = f"AppVault listing {word}"
    elif what == "version" and action in appvault.VERSION_ACTIONS:
        done, note = await run_in_threadpool(appvault.act_version, item_id, action)
        event = f"AppVault file {'approved' if action == 'approve' else 'rejected'}"
    elif what == "purchase" and action == "refund":
        status, answer = await run_in_threadpool(appvault.refund, item_id)
        if status != 200:
            return JSONResponse(answer, status_code=status)
        done, note, event = True, "", "AppVault refund"
    else:
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    if not done:
        return JSONResponse({"error": "That's already gone or already decided."}, status_code=409)
    db.log(event, f"by {dev['name']}")
    return {"ok": True, "note": note, **(await run_in_threadpool(appvault.console))}


# ---------------------------------------------------------------- Pitch Reviews, for the owner
# Paid reviews still to write, soonest due first, and a Mark sent button
# (orbyt_review.py). Never 404 to the owner: the console takes a 404 to mean
# "signed out".

@app.get("/api/console/orbyt-reviews")
def orbyt_reviews_console(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return orbyt_review.console()


@app.post("/api/console/orbyt-reviews/{order_id}/sent")
def orbyt_review_sent(request: Request, order_id: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if not order_id.isdigit() or len(order_id) > 12:
        return JSONResponse({"error": "That review isn't there."}, status_code=409)
    if not orbyt_review.mark_sent(int(order_id)):
        return JSONResponse({"error": "That review is already marked sent, or was refunded."}, status_code=409)
    return {"ok": True, **orbyt_review.console()}


# An AI-written review emailed to the buyer again, and a full refund through
# Stripe (orbyt_review.resend, orbyt_review.refund).
@app.post("/api/console/orbyt-reviews/{order_id}/{action}")
async def orbyt_review_act(request: Request, order_id: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    do = {"resend": orbyt_review.resend, "refund": orbyt_review.refund}.get(action)
    if do is None or not order_id.isdigit() or len(order_id) > 12:
        return JSONResponse({"error": "That review isn't there."}, status_code=409)
    status, answer = await run_in_threadpool(do, int(order_id))
    if status != 200:
        return JSONResponse(answer, status_code=status)
    return {"ok": True, **(await run_in_threadpool(orbyt_review.console))}


# ---------------------------------------------------------------- the app catalog, for the owner
# Every app, and whether it is released (catalog.py). Releasing one puts it
# on Orbyt at once. Like every change, these only come from this
# site's own pages (see `guard`); each one is written to the activity list.

def _catalog_answer() -> dict:
    return {"apps": catalog.everything(), "accents": list(catalog.ACCENTS), "limits": catalog.LIMITS,
            "statuses": catalog.STATUSES}


def _app_key(key: str) -> bool:
    return len(key) <= catalog.LIMITS["key"] and catalog._KEY.fullmatch(key) is not None


def _app_gone() -> JSONResponse:
    # Not 404: the console takes a 404 to mean "signed out" and leaves.
    return JSONResponse({"error": "That app isn't there any more."}, status_code=409)


@app.get("/api/console/apps")
def catalog_list(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return _catalog_answer()


@app.post("/api/console/apps")
async def catalog_add(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    body = await _json(request)
    try:
        added = await run_in_threadpool(catalog.add, body)
    except catalog.Refused as why:
        return JSONResponse({"error": str(why), "field": why.field}, status_code=400)
    return {"ok": True, "app": added, **_catalog_answer()}


@app.post("/api/console/apps/{key}")
async def catalog_edit(request: Request, key: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if not _app_key(key):
        return _app_gone()
    body = await _json(request)
    try:
        changed = await run_in_threadpool(catalog.edit, key, body)
    except catalog.Refused as why:
        return JSONResponse({"error": str(why), "field": why.field}, status_code=400)
    if changed is None:
        return _app_gone()
    return {"ok": True, "app": changed, **_catalog_answer()}


APP_ACTIONS = ("release", "unrelease", "delete")


@app.post("/api/console/apps/{key}/{action}")
def catalog_act(request: Request, key: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if action not in APP_ACTIONS:
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    if not _app_key(key):
        return _app_gone()
    if action == "delete":
        result = catalog.delete(key)
        if result == "released":
            return JSONResponse({"error": "An app that has been released can't be deleted. "
                                          "Take it back into development to hide it instead."},
                                status_code=409)
        if result == "missing":
            return _app_gone()
        return {"ok": True, **_catalog_answer()}
    done = catalog.release(key) if action == "release" else catalog.unrelease(key)
    if done is None:
        return _app_gone()
    return {"ok": True, "app": done, **_catalog_answer()}


# ---------------------------------------------------------------- early access, for the owner
# Counts per app, and the launch email: preview, then send to the people
# confirmed for one app, each once, throttled (early_access.py). These never
# answer 404 to the owner: the console takes a 404 to mean "signed out".

@app.get("/api/console/early-access")
def early_access_console(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return early_access.console()


@app.post("/api/console/early-access/{action}")
async def early_access_act(request: Request, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if action not in ("preview", "send"):
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    body = await _json(request)
    args = (body.get("app"), body.get("subject"), body.get("message"))
    if action == "preview":
        status, answer = await run_in_threadpool(early_access.preview, *args)
    else:
        status, answer = await run_in_threadpool(early_access.queue, *args)
    return JSONResponse(answer, status_code=status)


# ---------------------------------------------------------------- creators, for the owner

@app.get("/api/console/creators")
def creators_console(request: Request):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    return creators.console(base_url(request))


CREATOR_ACTIONS = ("approve", "key", "remove", "record")


@app.post("/api/console/creators/{creator_id}/{action}")
async def creators_act(request: Request, creator_id: str, action: str):
    dev, denied = _owner_only(request)
    if denied:
        return denied
    if action not in CREATOR_ACTIONS:
        return JSONResponse({"error": "That isn't something the console can do."}, status_code=400)
    body = await _json(request)
    if action == "approve":
        status, answer = await run_in_threadpool(creators.approve, creator_id, body.get("app"), base_url(request))
    elif action == "key":
        status, answer = await run_in_threadpool(creators.new_dashboard_key, creator_id, base_url(request))
    elif action == "record":
        status, answer = await run_in_threadpool(creators.record, creator_id, body)
    else:
        gone = await run_in_threadpool(creators.remove, creator_id)
        status, answer = (200, {"ok": True}) if gone else (409, {"error": "That creator is already gone."})
    return JSONResponse(answer, status_code=status)
