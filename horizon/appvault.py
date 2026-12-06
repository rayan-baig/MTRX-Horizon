"""AppVault: the app library where builders sell finished apps (1.32.0).

A whole app of its own on this site, next to Genesis, Orbyt, RankUp and
OmniArmor. Builders list a finished app; buyers get a download (a file the
builder uploads) and/or a web-app link, plus a licence key. Apps never run
on this site. Prices can be free, one-time, or monthly.

Orbyt stays as it is: free, only for showing a project, with no money moving
through it. AppVault is where builders sell, and MTRX Horizyn takes FEE_PERCENT
(5%) of each sale, and nothing else: no ownership, no equity and no claim on
anyone's app.

How the money moves (Stripe Connect, no Stripe library: urllib, like
genesis_pro.py):
- A builder connects their own Stripe account (Express, onboarded through a
  Stripe account link) before a paid app can go on sale.
- Every sale is a *direct charge* on the builder's connected account, so the
  builder is the seller on the receipt and Stripe pays the builder out.
  One-time Checkout sessions carry application_fee_amount = fee_cents(price);
  subscriptions carry application_fee_percent = FEE_PERCENT. Stripe charges
  its own card fees to the builder.
- Stripe tells this site about sales through a separate Connect webhook
  (/api/appvault/stripe, APPVAULT_STRIPE_WEBHOOK_SECRET), checked like the
  other webhooks (genesis_pro.verify). Each event id is kept, so an event
  Stripe sends twice is applied once.

The fee's rounding: fee_cents() is FEE_PERCENT of the price in cents, rounded
to the nearest cent, half a cent rounding up (499 -> 25, 250 -> 13, 100 -> 5).
On subscriptions Stripe works out the 5% of each invoice itself.

Selling opens only when STRIPE_SECRET_KEY, APPVAULT_STRIPE_WEBHOOK_SECRET,
working email and MTRX_PUBLIC_URL are all set (selling_ready). Listing an app
needs email and MTRX_PUBLIC_URL (every builder gets a private manage link by
email). Browsing, and downloading free apps, always work.

What is kept, and for how long (the privacy page says the same):
- A listing (appvault_listings): the public text, the price, an optional web
  link and support contact, the builder's display name, the builder's email
  (never shown publicly, never in a log or an owner notice) and their Stripe
  account id. Rejected listings go after REJECTED_DAYS. A deleted listing's
  builder email is cleared at once; its files go after DELETED_DAYS (buyers
  can download until then), unless the owner removed it, when they go at once.
- Files (appvault_versions, and the files themselves on the data volume, never
  under static/): the version, size and SHA-256 (shown to buyers). Each new
  version waits for the owner's approval. A version replaced by a newer
  approved one is deleted SUPERSEDED_DAYS after; a rejected file at once.
- Manage links and My AppVault links: only the SHA-256 of each token.
- Buyers (appvault_buyers): the email address, to send their My AppVault link.
  Purchases (appvault_purchases): which app, the kind, the status, Stripe's
  ids, the amount, the 5% fee, and only the SHA-256 of the licence key (and
  its last four characters, so a buyer can tell keys apart). Kept while the
  licence can be used, then PURCHASE_YEARS years for the builder's and the
  company's accounts. A buyer with no purchases left is deleted.
- Money records (appvault_payments): each sale and refund, for the builder's
  sales numbers, kept PURCHASE_YEARS years. Stripe event ids: EVENT_DAYS.
"""

import asyncio
import base64
import hashlib
import hmac
import json
import logging
import re
import secrets
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from . import config, db, genesis_pro, growth, health, hosts, outbound, stats

LOG = logging.getLogger("horizon")

# MTRX Horizyn's cut of every sale, in percent. The one place it is written:
# the Checkout sessions, the subscriptions, the pages, the emails, the terms
# and Pilot all read it from here.
FEE_PERCENT = 5
KEEP_PERCENT = 100 - FEE_PERCENT

PRODUCT = "appvault"

CATEGORIES = {"productivity": "Productivity", "education": "Education", "games": "Games", "business": "Business",
              "creative": "Creative", "developer": "Developer tools", "utilities": "Utilities",
              "health": "Health and fitness", "other": "Other"}
PLATFORMS = {"web": "Web", "windows": "Windows", "mac": "Mac", "linux": "Linux", "android": "Android",
             "ios": "iPhone and iPad"}
PRICE_TYPES = {"free": "Free", "once": "One-time", "monthly": "Monthly"}
CURRENCIES = {"usd": "US dollars", "gbp": "Pounds", "eur": "Euros", "cad": "Canadian dollars",
              "aud": "Australian dollars"}
# The lowest and highest price, in cents (Stripe's own lowest charge is about
# 50 cents; a dollar leaves room for the fees).
MIN_CENTS = 100
MAX_CENTS = 100_000

# What a builder may upload: an installer or an archive. Anything else is
# refused, whatever it says it is.
EXTENSIONS = ("zip", "dmg", "pkg", "exe", "msi", "apk", "appimage", "deb", "rpm", "tar.gz")

LIMITS = {"name": 60, "line": 140, "description": 3000, "web": 300, "support": 254, "builder": 60,
          "email": 254, "version": 20}
LABELS = {"name": "the app's name", "line": "the one-line description", "description": "the description",
          "web": "the web-app link", "support": "the support link or email", "builder": "your display name",
          "email": "your email", "version": "the version"}
# The text anyone can see, and the price: changing any of it sends the
# listing back to pending.
PUBLIC = ("name", "line", "description", "category", "platforms", "price_type", "price_cents", "currency",
          "web", "support", "builder")
MULTILINE = ("description",)

TRAP = "website"
KEEP_TOKENS = 10
CLAIM_SECONDS = 2 * 86400
TICKET_SECONDS = 600
REJECTED_DAYS = 30
DELETED_DAYS = 35
SUPERSEDED_DAYS = 30
EVENT_DAYS = 90
PURCHASE_YEARS = 7
# A monthly key stays good this long past the end of the time paid for, in
# case Stripe's renewal event is a little late.
GRACE_SECONDS = 3 * 86400
NOTICES_PER_DAY = 30
SHOWN = 300

# (most, per seconds), per address unless it says otherwise, in the
# failed-tries table, so each row goes after a day.
RATES = {
    "av_submit": (3, 3600),
    "av_submit_day": (6, 86400),
    "av_manage": (120, 3600),
    "av_manage_bad": (20, 3600),
    "av_upload": (10, 3600),
    "av_upload_listing": (10, 86400),      # per listing
    "av_connect": (20, 3600),              # per listing
    "av_checkout": (20, 3600),
    "av_free": (10, 3600),
    "av_free_email": (3, 86400),           # per email address
    "av_claim": (90, 3600),
    "av_me": (120, 3600),
    "av_me_bad": (20, 3600),
    "av_resend": (5, 3600),
    "av_resend_buyer": (3, 86400),         # per buyer
    "av_licence": (600, 3600),
    "av_licence_bad": (60, 3600),
    "av_webhook_bad": (60, 3600),
    "av_get": (60, 3600),                  # free downloads
}

STATES_GOOD = ("active", "trialing", "past_due")

_EMAIL = re.compile(r"[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")
_EMAIL_ANYWHERE = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_HOST = re.compile(r"(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")
_ID = re.compile(r"[A-Za-z0-9_-]{8,24}")
_TOKEN = re.compile(r"[A-Za-z0-9_-]{30,64}")
_VERSION = re.compile(r"[0-9A-Za-z][0-9A-Za-z._-]{0,19}")
_AMOUNT = re.compile(r"(\d{1,5})(?:\.(\d{1,2}))?")
_KEY = re.compile(r"AV[A-Z2-7]{24}")
_SESSION = re.compile(r"cs_[A-Za-z0-9_]{1,250}")
_ACCOUNT = re.compile(r"acct_[A-Za-z0-9]{1,64}")
_STRIPE_ID = re.compile(r"[A-Za-z0-9_]{1,255}")

# The words on the pages, in the emails and in the answers, kept together so
# they say the same everywhere.
MONEY_KEEP = (f"You keep {KEEP_PERCENT}% of each sale, minus Stripe's own card fees, which Stripe charges you. "
              "Payouts come from Stripe, straight to you.")
MONEY_CUT = (f"MTRX Horizyn takes {FEE_PERCENT}% of each sale and nothing else: no ownership, no equity and no "
             "claim on your app.")
MONEY_SELLER = ("You're the seller: your name is on the buyer's receipt, and your app, its support, refunds and "
                "your taxes are yours to look after.")
ORBYT_DIFF = (f"Orbyt is different: it's free and only for showing a project to investors and partners. AppVault "
              f"is where you sell a finished app, and it takes {FEE_PERCENT}% of sales.")


def lead_parts(text: str) -> tuple[str, str]:
    """1.41.0: a promise's heading is its own opening words, so the page
    says them once ("You keep N%. You keep N% of each sale" echoed
    itself): the words up to the first full stop, colon or comma, then the
    rest."""
    cut = min((i for i in (text.find(". "), text.find(": "), text.find(", ")) if i > 0), default=-1)
    if cut < 0:
        return text, ""
    return text[:cut + 1], text[cut + 2:]


# The page adds what still works to these (main._appvault_context), so it
# never offers free apps that aren't there. 1.36.0: the public words say
# what's open, not why; the owner's console keeps the reason (problems()).
CLOSED_SAYS = "Listing apps isn't open yet. Check back soon."
SELLING_CLOSED_SAYS = "Selling isn't open yet. Check back soon."
CLOSED = CLOSED_SAYS
SELLING_CLOSED = SELLING_CLOSED_SAYS
ADULT = "You need to be 18 or over to sell on AppVault."
OWN = "Please tick to confirm this app is yours to sell."
CLEAN = "Please tick to confirm the app has no malware and no stolen code."
BUYER_ADULT = ("Please tick to confirm you're 18 or over, or that a parent or guardian has said yes.")
BUSY = "That's a lot for now. Please wait a while and try again."
LINKY = "That's mostly links. Please say it in your own words, with a link or two at most."
NO_EMAIL_IN_TEXT = ("Please leave email addresses out of the public text. Buyers reach you through the support "
                    "link or email, which only buyers see if it's an email.")
BAD_LINK = "The link must be a full https:// address, such as https://example.com."
BAD_SUPPORT = "Support must be a full https:// address or an email address."
WRONG_LINK = "That manage link isn't right, or the listing has been deleted."
WRONG_ME = "That My AppVault link isn't right. Ask for a new one below."
RECEIVED = ("Thanks. Your listing is waiting for a quick check, and we've emailed you a private link to manage it: "
            "upload your app, connect Stripe and see your sales. It goes public once it's approved.")
# 1.42.0: the same app sent twice from the same email while the first is still waiting.
ALREADY_WAITING = ("That app is already waiting for a check, sent from this email, so nothing new was listed. "
                   "Its private manage link is in the email we sent when you first listed it: use it to upload "
                   "your app or change anything.")
MAIL_FAILED = ("We couldn't send the email with your private manage link just now, so nothing was listed. "
               "Please try again later.")
GONE = "That app isn't on AppVault any more."
STRIPE_DOWN = "Stripe couldn't be reached just now. Please try again in a minute."
RESENT = ("If that email address has bought or got an app on AppVault, a new My AppVault link is on its way. "
          "Check the spam folder too.")
FREE_SENT = ("Done. Check your email for your licence key and your private My AppVault link. "
             "Check the spam folder too.")
# 1.36.0: without email, only what's true: a new link can't be sent, and a
# free app's key can't either, though its file or web app still works.
NO_MAIL = ("We can't send email from the site just now, so a new My AppVault link can't be sent. "
           "Please check back soon.")
NO_MAIL_FREE = "We can't send email from the site just now, so a licence key can't be sent."
NO_MAIL_FILE = " You can still download the app from this page."
NO_MAIL_WEB = " You can still open the web app from this page."
NO_MAIL_LATER = " Please check back soon."


class Refused(ValueError):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.field = field


StripeError = genesis_pro.StripeError


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def fee_cents(cents: int) -> int:
    """FEE_PERCENT of a price in cents, rounded to the nearest cent, half a
    cent rounding up. Never below 0, never above the price."""
    if not isinstance(cents, int) or isinstance(cents, bool) or cents <= 0:
        return 0
    return min(cents, (cents * FEE_PERCENT + 50) // 100)


def money(cents: int, currency: str) -> str:
    return genesis_pro.money(cents, currency or "usd")


def price_label(price_type: str, cents: int, currency: str) -> str:
    if price_type == "free" or not cents:
        return "Free"
    return money(cents, currency) + (" a month" if price_type == "monthly" else "")


def size_label(size: int) -> str:
    if size >= 1_000_000:
        return f"{size / 1_000_000:.1f} MB"
    return f"{max(1, round(size / 1000))} KB"


MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
          "November", "December")


def _when(at: float | None) -> str | None:
    """Seconds since 1970 as UTC "2027-01-03T12:00:00Z", for the licence check."""
    if not at:
        return None
    t = time.gmtime(at)
    return f"{t.tm_year:04d}-{t.tm_mon:02d}-{t.tm_mday:02d}T{t.tm_hour:02d}:{t.tm_min:02d}:{t.tm_sec:02d}Z"


def _day(at: float | None) -> str:
    """"3 January 2027" (UTC), for My AppVault."""
    if not at:
        return ""
    t = time.gmtime(at)
    return f"{t.tm_mday} {MONTHS[t.tm_mon - 1]} {t.tm_year}"


# ---------------------------------------------------------------- open?

def sender() -> str:
    s = config.get()
    return s.alert_from or s.alert_email


def mail_ready() -> bool:
    return bool(config.get().smtp_host and sender())


def link_base() -> str:
    """AppVault's own address for links in emails and Stripe, from
    MTRX_PUBLIC_URL only (never a request's Host). "" while it is unset."""
    base = growth.link_base()
    return hosts.root("appvault", base) if base else ""


def listing_ready() -> bool:
    """Listing an app needs every builder to get their manage link."""
    return bool(mail_ready() and link_base())


def selling_ready() -> bool:
    """Selling needs Stripe (the key and the Connect webhook's secret), email
    and the site's public address."""
    s = config.get()
    return bool(listing_ready() and s.stripe_secret_key and s.appvault_webhook_secret)


def problems() -> list:
    """For the console: what keeps listing or selling closed, in plain words."""
    s = config.get()
    out = []
    if not mail_ready():
        out.append("Email isn't set up: set MTRX_SMTP_HOST (and its login) and MTRX_ALERT_FROM or MTRX_ALERT_EMAIL. "
                   "Builders get their manage link and buyers their licence keys by email.")
    if not growth.link_base():
        out.append(growth.NO_LINK_BASE)
    if not s.stripe_secret_key:
        out.append("STRIPE_SECRET_KEY isn't set: paid apps can't be sold.")
    if not s.appvault_webhook_secret:
        out.append("APPVAULT_STRIPE_WEBHOOK_SECRET isn't set: add a Connect webhook endpoint in Stripe for "
                   "/api/appvault/stripe and set its signing secret.")
    return out


def files_dir() -> Path:
    """Where uploaded files are kept: beside the database, on the server's
    data volume. Never under static/."""
    return config.get().db_path.parent / "appvault-files"


def max_upload() -> int:
    return config.get().appvault_max_upload_mb * 1_000_000


def _file(version_id: str) -> Path | None:
    """A version's file on disk. The name is made here, never by a visitor."""
    if not (isinstance(version_id, str) and _ID.fullmatch(version_id)):
        return None
    folder = files_dir().resolve()
    path = (folder / f"{version_id}.bin").resolve()
    return path if path.parent == folder else None


# ---------------------------------------------------------------- limits

def _allow(kind: str, who: str) -> bool:
    most, window = RATES[kind]
    return growth.allow(kind, who, most, window)


def _under(kind: str, who: str) -> bool:
    most, window = RATES[kind]
    return growth.under(kind, who, most, window)


# ---------------------------------------------------------------- Stripe

def stripe_call(method: str, path: str, fields: dict | None = None, account: str = "") -> dict:
    """Every call to Stripe goes through here, with the secret key; on a
    builder's connected account when `account` is given (Stripe-Account).
    Raises StripeError, never holding Stripe's message. Tests replace it."""
    fields = fields or {}
    url = f"{genesis_pro.STRIPE_API}/{path}"
    data = None
    if method == "POST":
        data = urllib.parse.urlencode(fields).encode()
    elif fields:
        url += "?" + urllib.parse.urlencode(fields)
    request = urllib.request.Request(url, data=data, method=method)
    request.add_header("Authorization", "Bearer " + config.get().stripe_secret_key)
    if account:
        if not _ACCOUNT.fullmatch(account):
            raise StripeError("not an account")
        request.add_header("Stripe-Account", account)
    if data is not None:
        request.add_header("Content-Type", "application/x-www-form-urlencoded")
    deadline = time.monotonic() + genesis_pro.STRIPE_TIMEOUT
    try:
        with outbound.place("stripe"), urllib.request.urlopen(request, timeout=genesis_pro.STRIPE_TIMEOUT) as response:
            body = json.loads(stats._read(response, deadline, limit=1_000_000).decode())
    except outbound.Busy:
        raise StripeError("busy") from None
    except urllib.error.HTTPError as exc:
        raise StripeError(f"Stripe answered {exc.code}") from None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        raise StripeError(type(exc).__name__) from None
    if not isinstance(body, dict):
        raise StripeError("not an object")
    return body


def _sid(value) -> str:
    if isinstance(value, dict):
        value = value.get("id")
    return value if isinstance(value, str) and _STRIPE_ID.fullmatch(value) else ""


def _int(value) -> int | None:
    return value if isinstance(value, int) and not isinstance(value, bool) else None


def _dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _str(value, default: str = "") -> str:
    return value if isinstance(value, str) else default


# ---------------------------------------------------------------- checking

def _text(value, field: str, required: bool) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise Refused("Something in that form wasn't text.", field)
    value = unicodedata.normalize("NFC", value)
    if field in MULTILINE:
        value = value.replace("\r\n", "\n").replace("\r", "\n")
        value = "".join(c for c in value if c == "\n" or unicodedata.category(c) not in ("Cc", "Cf"))
        value = re.sub(r"[ \t ]+", " ", value)
        value = re.sub(r"\n{3,}", "\n\n", value)
        value = "\n".join(line.strip() for line in value.split("\n")).strip()
    else:
        value = "".join(" " if unicodedata.category(c) in ("Cc", "Cf", "Zl", "Zp") else c for c in value)
        value = " ".join(value.split())
    if required and not value:
        raise Refused(f"Please fill in {LABELS[field]}.", field)
    if len(value) > LIMITS[field]:
        raise Refused(f"Please keep {LABELS[field]} to {LIMITS[field]:,} characters.", field)
    if field in ("name", "builder", "line") and "://" in value:
        raise Refused(f"Please leave links out of {LABELS[field]}.", field)
    return value


def mostly_links(*texts: str) -> bool:
    """The same rule as Orbyt's (vortex.mostly_links, showcase.mostly_links)."""
    words = " ".join(t for t in texts if t)
    links = _LINK.findall(words)
    if not links:
        return False
    if len(links) > 5:
        return True
    letters = len(re.sub(r"\s", "", words))
    return letters > 0 and sum(len(link) for link in links) / letters > 0.5


def clean_https(value, field: str, why: str = BAD_LINK) -> str:
    """"" or a plain https address to a named host: no login, no IP
    address, no port, nothing that isn't printable."""
    if value is None or value == "":
        return ""
    if not isinstance(value, str):
        raise Refused(why, field)
    value = value.strip()
    if not value:
        return ""
    if len(value) > LIMITS[field]:
        raise Refused(f"Please keep {LABELS[field]} to {LIMITS[field]:,} characters.", field)
    if any(c.isspace() or not c.isprintable() or ord(c) > 126 for c in value) or any(c in value for c in "<>\"'\\`"):
        raise Refused(why, field)
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        raise Refused(why, field) from None
    host = (parts.hostname or "").lower()
    if (parts.scheme.lower() != "https" or not host or parts.username is not None or parts.password is not None
            or "@" in parts.netloc or port is not None or not _HOST.fullmatch(host)):
        raise Refused(why, field)
    return value


def clean_support(value) -> str:
    """An https link, or an email address (only buyers see an email)."""
    if isinstance(value, str) and "@" in value and "://" not in value:
        email = value.strip()
        if len(email) > LIMITS["support"] or not _EMAIL.fullmatch(email):
            raise Refused(BAD_SUPPORT, "support")
        return email
    return clean_https(value, "support", BAD_SUPPORT)


def _choice(value, allowed: dict, why: str, field: str) -> str:
    if not isinstance(value, str) or value not in allowed:
        raise Refused(why, field)
    return value


def _platforms(value) -> str:
    why = "Choose at least one platform it runs on."
    if not isinstance(value, list) or not value or len(value) > len(PLATFORMS) \
            or any(not isinstance(v, str) or v not in PLATFORMS for v in value) or len(set(value)) != len(value):
        raise Refused(why, "platforms")
    return ",".join(k for k in PLATFORMS if k in value)


def parse_amount(value) -> int | None:
    """"4.99", "12" or 12 -> cents; None if it isn't a plain amount."""
    if isinstance(value, int) and not isinstance(value, bool):
        value = str(value)
    if not isinstance(value, str):
        return None
    found = _AMOUNT.fullmatch(value.strip())
    if not found:
        return None
    whole, part = found.group(1), (found.group(2) or "")
    return int(whole) * 100 + int((part + "00")[:2])


def read_price(body: dict) -> tuple[str, int, str]:
    price_type = _choice(body.get("price_type"), PRICE_TYPES, "Choose free, one-time or monthly.", "price_type")
    currency = body.get("currency") or "usd"
    currency = _choice(currency, CURRENCIES, "Choose a currency from the list.", "currency")
    if price_type == "free":
        return "free", 0, currency
    cents = parse_amount(body.get("amount"))
    if cents is None or not MIN_CENTS <= cents <= MAX_CENTS:
        raise Refused(f"Please give a price from {money(MIN_CENTS, currency)} to {money(MAX_CENTS, currency)}, "
                      "such as 4.99.", "amount")
    return price_type, cents, currency


def read_listing(body: dict, ticks: bool = True) -> dict:
    """The listing's fields, checked. `ticks`: the three required ticks
    (listing; an edit has already given them)."""
    if ticks:
        if body.get("adult") is not True:
            raise Refused(ADULT, "adult")
        if body.get("own") is not True:
            raise Refused(OWN, "own")
        if body.get("clean") is not True:
            raise Refused(CLEAN, "clean")
    row = {}
    for field in ("name", "line", "description", "builder"):
        row[field] = _text(body.get(field), field, required=True)
    row["category"] = _choice(body.get("category"), CATEGORIES, "Choose a category.", "category")
    row["platforms"] = _platforms(body.get("platforms"))
    row["price_type"], row["price_cents"], row["currency"] = read_price(body)
    row["web"] = clean_https(body.get("web"), "web")
    row["support"] = clean_support(body.get("support"))
    for field in ("name", "line", "description", "builder"):
        if _EMAIL_ANYWHERE.search(row[field]):
            raise Refused(NO_EMAIL_IN_TEXT, field)
    if mostly_links(row["description"], row["line"]):
        raise Refused(LINKY, "description")
    return row


def _email(value, field: str = "email") -> str:
    if not isinstance(value, str):
        raise Refused("That email address doesn't look right. Please check it.", field)
    email = value.strip()
    if not email or len(email) > LIMITS["email"] or not _EMAIL.fullmatch(email):
        raise Refused("That email address doesn't look right. Please check it.", field)
    return email


# ---------------------------------------------------------------- tokens and keys

def _new_token(conn, table: str, column: str, owner: str, now: float) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute(f"INSERT INTO {table} (token_hash, {column}, created_at) VALUES (?, ?, ?)",
                 (_hash(token), owner, now))
    conn.execute(f"DELETE FROM {table} WHERE {column} = ? AND token_hash NOT IN "
                 f"(SELECT token_hash FROM {table} WHERE {column} = ? ORDER BY created_at DESC LIMIT ?)",
                 (owner, owner, KEEP_TOKENS))
    return token


def manage_link(listing_id: str, token: str) -> str:
    # After "#": browsers never send it, so it is in no request or server log.
    return f"{link_base()}/manage#{listing_id}.{token}"


def me_link(buyer_id: str, token: str) -> str:
    return f"{link_base()}/me#{buyer_id}.{token}"


def public_link(listing_id: str) -> str:
    base = link_base()
    return f"{base}/#a-{listing_id}" if hosts.on("appvault") else f"{base}#a-{listing_id}"


def _key_text(raw: bytes) -> str:
    code = base64.b32encode(raw[:15]).decode()
    return "AV-" + "-".join(code[i:i + 4] for i in range(0, 24, 4))


def new_key() -> str:
    """AV-ABCD-EFGH-...: 120 random bits, in groups of four."""
    return _key_text(secrets.token_bytes(15))


def first_key(purchase_id: str, session: str, site_key: bytes | None = None) -> str:
    """The first key of a paid purchase, made from the checkout and a key
    this site keeps for itself, so the page Stripe sends the buyer back to
    can show it once without the key ever being stored. Only its hash is."""
    site_key = site_key or growth._key("appvault-keys")
    raw = hmac.new(site_key, f"{purchase_id}|{session}".encode(), hashlib.sha256).digest()
    return _key_text(raw)


def normal_key(raw) -> str | None:
    if not isinstance(raw, str) or len(raw) > 80:
        return None
    flat = re.sub(r"[^A-Za-z0-9]", "", raw).upper()
    return flat if _KEY.fullmatch(flat) else None


def key_hash(key: str) -> str:
    return _hash(normal_key(key) or "")


def _hint(key: str) -> str:
    return (normal_key(key) or "")[-4:]


# ---------------------------------------------------------------- email

def _clean_for_email(text: str) -> str:
    text = _EMAIL_ANYWHERE.sub("[email]", text or "")
    return text[:80] + ("…" if len(text) > 80 else "")


_mail_threads: list = []


def _mail(subject: str, body: str, to: str) -> bool:
    """Send one email now. Never logs the address or the words."""
    if not to:
        return False
    try:
        return bool(health.send_email(subject, body, to=to, sender=sender()))
    except Exception as exc:  # its kind only: an SMTP error can quote an address
        LOG.warning("AppVault email not sent: %s", type(exc).__name__)
        return False


def _mail_later(subject: str, body: str, to: str):
    """Send from its own thread, so Stripe and visitors never wait on it."""
    if not (to and mail_ready()):
        return None
    thread = threading.Thread(target=_mail, args=(subject, body, to), daemon=True)
    thread.start()
    _mail_threads.append(thread)
    del _mail_threads[:-50]
    return thread


def flush_mail(timeout: float = 30):
    """Wait for the emails being sent (for tests)."""
    for thread in list(_mail_threads):
        thread.join(timeout=timeout)


def _builder_foot() -> str:
    return (f"{MONEY_KEEP}\n{MONEY_CUT}\n{MONEY_SELLER}\n\n"
            "If you didn't list this app, ignore this email, or use the link above to delete it.\n\n"
            "- MTRX Horizyn\n")


def received_email(row: dict, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    paid = row.get("price_type") != "free"
    return (f"AppVault: \"{name}\" is waiting for a quick check",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"Thanks for listing \"{name}\" on AppVault. It's waiting for a quick check, and it goes public\n"
            "once it's approved. We'll email you then.\n\n"
            f"Your private manage link (keep it to yourself: anyone with it can change your listing):\n{link}\n\n"
            "Use it to upload your app (each new version is checked too), "
            + ("connect your Stripe account so you can be paid, " if paid else "")
            + "edit, hide or delete the listing, and see your sales.\n\n" + _builder_foot())


def approved_email(row, link: str, has_file: bool = False) -> tuple[str, str]:
    """1.34.0: it says what's still missing before buyers see the listing
    (Stripe for a paid app, and something to get: an approved file or a
    web-app link), and nothing about what it already has."""
    name = _clean_for_email(row["name"])
    waiting = []
    if row["price_type"] != "free" and not row["charges_enabled"]:
        waiting.append("connect your Stripe account")
    if not has_file and not row["web"]:
        waiting.append("upload your app (it's checked too) or add a web-app link")
    return (f"AppVault: \"{name}\" is approved",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"\"{name}\" is approved on AppVault: {public_link(row['id'])}\n\n"
            + (f"Before buyers can see it, {', and '.join(waiting)} with your manage link.\n\n" if waiting
               else "It's on AppVault now, for buyers to find.\n\n")
            + f"Your private manage link:\n{link}\n\n" + _builder_foot())


def rejected_email(row, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    return (f"AppVault: \"{name}\" wasn't approved",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"\"{name}\" wasn't approved for AppVault as it is. Common reasons: it isn't an app of your own,\n"
            "it's against the AppVault rules in the terms, or the description doesn't say what it does.\n\n"
            f"You can edit it and send it for another check, or delete it, with your manage link:\n{link}\n\n"
            f"It's deleted by itself after {REJECTED_DAYS} days if it isn't changed.\n\n" + _builder_foot())


def version_email(row, version, approved: bool, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    if approved:
        return (f"AppVault: version {version['label']} of \"{name}\" is approved",
                f"Hi {_clean_for_email(row['builder'])},\n\nVersion {version['label']} of \"{name}\" is approved, "
                "and buyers can download it now.\n\n"
                f"Your private manage link:\n{link}\n\n" + _builder_foot())
    return (f"AppVault: version {version['label']} of \"{name}\" wasn't approved",
            f"Hi {_clean_for_email(row['builder'])},\n\nVersion {version['label']} of \"{name}\" wasn't approved, "
            "and the file has been deleted. Check it against the AppVault rules in the terms, then upload it\n"
            "again with your manage link.\n\n"
            f"{link}\n\n" + _builder_foot())


def sale_email(row, kind: str, cents: int, currency: str, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    what = "a new monthly subscriber" if kind == "monthly" else "a sale"
    fee = fee_cents(cents)
    return (f"AppVault: {what} for \"{name}\"",
            f"Hi {_clean_for_email(row['builder'])},\n\n\"{name}\" has {what}: {money(cents, currency)}"
            f"{' a month' if kind == 'monthly' else ''}. MTRX Horizyn's {FEE_PERCENT}% is {money(fee, currency)}; "
            "Stripe takes its own card fees from the rest and pays you out.\n\n"
            "Refunds are made in your Stripe dashboard. Your sales are on your manage page:\n"
            f"{link}\n\n- MTRX Horizyn\n")


def _support_line(row) -> str:
    support = row["support"]
    if support:
        return f"Help with the app: {support} (the builder looks after it, not MTRX Horizyn).\n"
    return "Help with the app comes from its builder.\n"


def purchase_email(row, kind: str, key: str, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    what = {"monthly": "Your subscription", "free": "Your free app"}.get(kind, "Your purchase")
    return (f"AppVault: your licence key for \"{name}\"",
            f"{what}: \"{name}\" by {_clean_for_email(row['builder'])}.\n\n"
            f"Your licence key (keep it private, like a password):\n\n    {key}\n\n"
            "Your private My AppVault link, to download the app, see your keys"
            + (", and cancel your subscription" if kind == "monthly" else "") + f":\n{link}\n\n"
            "Anyone with that link can see your apps and keys, so keep it to yourself. Lost it? Use\n"
            "\"Send me my link again\" on AppVault.\n\n"
            + _support_line(row)
            + ("Refunds: ask the builder first; they're the seller. " if kind != "free" else "")
            + "Apps on AppVault never run on the MTRX Horizyn site: you download them or open the builder's\n"
            "own web app.\n\n- MTRX Horizyn\n")


def link_email(link: str) -> tuple[str, str]:
    return ("AppVault: your My AppVault link",
            "Here's your private My AppVault link, where your apps, downloads and licence keys are:\n\n"
            f"{link}\n\nKeep it to yourself: anyone with it can see your apps and keys. If you didn't ask for\n"
            "this, you can ignore it; nothing has changed.\n\n- MTRX Horizyn\n")


def _tell_owner(what: str, name: str):
    """A short notice to the owner: the app's name only, never who."""
    s = config.get()
    if not (s.alert_email and s.smtp_host):
        return None
    with db.connect() as conn:
        (today,) = conn.execute("SELECT COUNT(*) FROM attempts WHERE kind = 'av_notice' AND at > ?",
                                (time.time() - 86400,)).fetchone()
        if today >= NOTICES_PER_DAY:
            return None
        conn.execute("INSERT INTO attempts (kind, who, at) VALUES ('av_notice', 'owner', ?)", (time.time(),))
    subject = f"MTRX Horizyn: AppVault has something to check ({what})"
    body = (f"Something on AppVault is waiting for you to check.\n\n{what.capitalize()}: {_clean_for_email(name)}\n\n"
            "Approve or reject it in the console's AppVault section. The builder's details are kept there\n"
            "only, not in this email.\n\n- MTRX Horizyn\n")

    def send():
        try:
            health.send_email(subject, body)
        except Exception as exc:
            LOG.warning("AppVault notice not sent: %s", type(exc).__name__)

    thread = threading.Thread(target=send, daemon=True)
    thread.start()
    _mail_threads.append(thread)
    return thread


# ---------------------------------------------------------------- listing an app

def submit(who: str, body: dict) -> tuple[int, dict]:
    """A new listing, pending. The builder's email is never in the answer,
    a log or the owner's notice."""
    if not listing_ready():
        return 503, {"error": CLOSED}
    if body.get(TRAP):
        return 200, {"ok": True, "message": RECEIVED}
    try:
        row = read_listing(body)
        row["email"] = _email(body.get("email"))
    except Refused as why:
        return 400, {"error": str(why), "field": why.field}
    if row["price_type"] != "free" and not selling_ready():
        return 400, {"error": "Selling isn't open yet, so for now you can list a free app.", "field": "price_type"}
    if not (_under("av_submit", who) and _under("av_submit_day", who)):
        return 429, {"error": BUSY}
    _allow("av_submit", who)
    _allow("av_submit_day", who)
    # 1.42.0: sent twice (a double press, or again later): one listing, not
    # two. The same name from the same email, still waiting and not deleted,
    # is the one already there; no second listing and no second email.
    with db.connect() as conn:
        twice = conn.execute(
            "SELECT 1 FROM appvault_listings WHERE status = 'pending' AND deleted_at IS NULL "
            "AND lower(trim(email)) = lower(?) AND lower(trim(name)) = lower(?) LIMIT 1",
            (row["email"].strip(), row["name"].strip())).fetchone()
    if twice:
        return 200, {"ok": True, "duplicate": True, "message": ALREADY_WAITING}
    now = time.time()
    listing_id = secrets.token_urlsafe(9)
    with db.connect() as conn:
        conn.execute(
            "INSERT INTO appvault_listings (id, status, name, line, description, category, platforms, price_type, "
            "price_cents, currency, web, support, builder, email, created_at, updated_at) "
            "VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (listing_id, row["name"], row["line"], row["description"], row["category"], row["platforms"],
             row["price_type"], row["price_cents"], row["currency"], row["web"], row["support"], row["builder"],
             row["email"], now, now))
        token = _new_token(conn, "appvault_tokens", "listing_id", listing_id, now)
    subject, text = received_email(row, manage_link(listing_id, token))
    if not _mail(subject, text, row["email"]):
        _erase(listing_id)
        return 502, {"error": MAIL_FAILED}
    db.log("AppVault listing received", "waiting for a check")
    _tell_owner("new app", row["name"])
    return 200, {"ok": True, "message": RECEIVED}


def _erase(listing_id: str):
    """Every trace of a listing that has no purchases: its rows and files."""
    with db.connect() as conn:
        versions = [r[0] for r in conn.execute("SELECT id FROM appvault_versions WHERE listing_id = ?", (listing_id,))]
        conn.execute("DELETE FROM appvault_listings WHERE id = ?", (listing_id,))
        conn.execute("DELETE FROM appvault_versions WHERE listing_id = ?", (listing_id,))
        conn.execute("DELETE FROM appvault_tokens WHERE listing_id = ?", (listing_id,))
    for version_id in versions:
        _remove_file(version_id)


def _remove_file(version_id: str):
    path = _file(version_id)
    if path is not None:
        try:
            path.unlink(missing_ok=True)
        except OSError as exc:
            LOG.warning("AppVault: a file couldn't be deleted (%s)", type(exc).__name__)
    with db.connect() as conn:
        conn.execute("UPDATE appvault_versions SET file_gone = 1 WHERE id = ?", (version_id,))
        conn.execute("DELETE FROM appvault_tickets WHERE version_id = ?", (version_id,))


# ---------------------------------------------------------------- what anyone sees

def _current_version(conn, listing_id: str):
    """The newest approved version whose file is still there."""
    return conn.execute("SELECT * FROM appvault_versions WHERE listing_id = ? AND status = 'approved' "
                        "AND file_gone = 0 ORDER BY decided_at DESC, created_at DESC LIMIT 1",
                        (listing_id,)).fetchone()


def _file_info(version) -> dict | None:
    if version is None:
        return None
    return {"version": version["label"], "ext": version["ext"], "size": version["size"],
            "size_label": size_label(version["size"]), "sha256": version["sha256"]}


# A listing's tile (1.34.0): the app's initials on one of a few calm tones,
# made here from its name and id, so cards aren't text only. No image is
# uploaded or stored, so there is nothing to check or to serve.
MONOGRAM_TONES = 6


def monogram(name: str) -> str:
    """Up to two initials from the first two words with a letter or digit
    ("Pocket Planner" -> "PP", "kettle" -> "K"); "A" if there are none."""
    words = [w for w in re.split(r"\s+", name or "") if any(ch.isalnum() for ch in w)]
    letters = [next(ch for ch in w if ch.isalnum()).upper() for w in words[:2]]
    return "".join(letters) or "A"


def tone(listing_id: str) -> int:
    return int(hashlib.sha256((listing_id or "").encode()).hexdigest()[:8], 16) % MONOGRAM_TONES


def _shown(r, version) -> dict:
    """A listing as a public page may show it: never the builder's email,
    never a support email, and a paid app's web link only to its buyers."""
    support = r["support"]
    return {
        "id": r["id"], "name": r["name"], "line": r["line"], "description": r["description"],
        "monogram": monogram(r["name"]), "tone": tone(r["id"]),
        "category": r["category"], "category_name": CATEGORIES.get(r["category"], ""),
        "platforms": [k for k in r["platforms"].split(",") if k in PLATFORMS],
        "platform_names": [PLATFORMS[k] for k in r["platforms"].split(",") if k in PLATFORMS],
        "price_type": r["price_type"], "price_cents": r["price_cents"], "currency": r["currency"],
        "price": price_label(r["price_type"], r["price_cents"], r["currency"]),
        "builder": r["builder"],
        "support_link": support if support.startswith("https://") else "",
        "support_email": bool(support) and not support.startswith("https://"),
        "web": r["web"] if r["price_type"] == "free" else "",
        "has_web": bool(r["web"]),
        "file": _file_info(version),
    }


def _sellable(r) -> bool:
    return r["price_type"] == "free" or bool(r["charges_enabled"])


def public() -> list:
    """Approved, shown, not deleted listings that buyers can get something
    from (an approved file or a web link) and that can be paid for."""
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM appvault_listings WHERE status = 'approved' AND hidden = 0 "
                            "AND deleted_at IS NULL ORDER BY approved_at DESC, created_at DESC LIMIT ?",
                            (SHOWN,)).fetchall()
        out = []
        for r in rows:
            if not _sellable(r):
                continue
            version = _current_version(conn, r["id"])
            if version is None and not r["web"]:
                continue
            out.append(_shown(r, version))
    return out


def no_mail_free(listing_id) -> str:
    """Why a free app's key can't be sent, and what still works for it."""
    with db.connect() as conn:
        row = _public_row(conn, listing_id)
        has_file = row is not None and _current_version(conn, row["id"]) is not None
    if has_file:
        return NO_MAIL_FREE + NO_MAIL_FILE
    if row is not None and row["web"]:
        return NO_MAIL_FREE + NO_MAIL_WEB
    return NO_MAIL_FREE + NO_MAIL_LATER


def _public_row(conn, listing_id):
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)):
        return None
    r = conn.execute("SELECT * FROM appvault_listings WHERE id = ? AND status = 'approved' AND hidden = 0 "
                     "AND deleted_at IS NULL", (listing_id,)).fetchone()
    if r is None or not _sellable(r):
        return None
    if _current_version(conn, r["id"]) is None and not r["web"]:
        return None
    return r


# ---------------------------------------------------------------- the builder's manage link

def _owned(conn, listing_id, token):
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)
            and isinstance(token, str) and _TOKEN.fullmatch(token)):
        return None
    return conn.execute("SELECT l.* FROM appvault_listings l JOIN appvault_tokens t ON t.listing_id = l.id "
                        "WHERE l.id = ? AND t.token_hash = ? AND l.deleted_at IS NULL",
                        (listing_id, _hash(token))).fetchone()


def owned_by_link(who: str, link) -> tuple[int, dict] | dict:
    """The listing for a manage link given as "<id>.<token>" (the upload's
    header), or the answer to send instead."""
    if not _allow("av_manage", who) or not _under("av_manage_bad", who):
        return 429, {"error": BUSY}
    listing_id, _, token = (link or "").partition(".") if isinstance(link, str) else ("", "", "")
    with db.connect() as conn:
        row = _owned(conn, listing_id, token)
    if row is None:
        _allow("av_manage_bad", who)
        return 404, {"error": WRONG_LINK}
    return dict(row)


def sales(listing_id: str) -> list:
    """The builder's numbers, per currency: sales, gross, the 5% fee, what
    they keep before Stripe's fees, and refunds."""
    with db.connect() as conn:
        rows = conn.execute("SELECT currency, kind, COUNT(*), COALESCE(SUM(cents), 0), COALESCE(SUM(fee_cents), 0) "
                            "FROM appvault_payments WHERE listing_id = ? GROUP BY currency, kind",
                            (listing_id,)).fetchall()
        (subscribers,) = conn.execute("SELECT COUNT(*) FROM appvault_purchases WHERE listing_id = ? AND kind = 'monthly' "
                                      "AND status IN ('active', 'trialing', 'past_due')", (listing_id,)).fetchone()
        (free,) = conn.execute("SELECT COUNT(*) FROM appvault_purchases WHERE listing_id = ? AND kind = 'free'",
                               (listing_id,)).fetchone()
    found: dict = {}
    for currency, kind, count, cents, fee in rows:
        line = found.setdefault(currency, {"currency": currency, "count": 0, "gross": 0, "fee": 0, "refunds": 0})
        if kind == "sale":
            line["count"] += count
            line["gross"] += cents
            line["fee"] += fee
        else:
            line["refunds"] += cents
    out = []
    for line in found.values():
        net = line["gross"] - line["fee"]
        out.append({**line, "net": net, "gross_label": money(line["gross"], line["currency"]),
                    "fee_label": money(line["fee"], line["currency"]), "net_label": money(net, line["currency"]),
                    "refunds_label": money(line["refunds"], line["currency"])})
    return {"lines": out, "subscribers": subscribers, "free": free}


def _versions(conn, listing_id: str) -> list:
    rows = conn.execute("SELECT * FROM appvault_versions WHERE listing_id = ? AND status != 'superseded' "
                        "ORDER BY created_at DESC LIMIT 20", (listing_id,)).fetchall()
    return [{"id": v["id"], "label": v["label"], "status": v["status"], "ext": v["ext"],
             "size_label": size_label(v["size"]), "sha256": v["sha256"], "created_at": v["created_at"],
             "gone": bool(v["file_gone"])} for v in rows]


def _mine(conn, r) -> dict:
    version = _current_version(conn, r["id"])
    return {**_shown(r, version), "web": r["web"], "support": r["support"], "status": r["status"],
            "hidden": bool(r["hidden"]), "amount": f"{r['price_cents'] / 100:.2f}" if r["price_cents"] else "",
            "stripe": {"connected": bool(r["stripe_account"]), "charges": bool(r["charges_enabled"]),
                       "payouts": bool(r["payouts_enabled"]), "details": bool(r["details_submitted"])},
            "versions": _versions(conn, r["id"]), "public": public_link(r["id"])}


def _refresh_account(row) -> None:
    """Ask Stripe how a builder's account is doing (account.updated says the
    same; this is for a builder back from Stripe before the event)."""
    if not (row["stripe_account"] and selling_ready()):
        return
    try:
        account = stripe_call("GET", f"accounts/{row['stripe_account']}")
    except StripeError as e:
        LOG.warning("AppVault: couldn't read a Stripe account (%s)", e)
        return
    _set_account(account)


def _set_account(account: dict) -> int:
    account_id = _sid(account.get("id"))
    if not account_id:
        return 0
    with db.connect() as conn:
        return conn.execute("UPDATE appvault_listings SET charges_enabled = ?, payouts_enabled = ?, "
                            "details_submitted = ? WHERE stripe_account = ?",
                            (1 if account.get("charges_enabled") is True else 0,
                             1 if account.get("payouts_enabled") is True else 0,
                             1 if account.get("details_submitted") is True else 0, account_id)).rowcount


MANAGE_ACTIONS = ("load", "save", "hide", "show", "delete", "connect", "dashboard")


def manage(who: str, body: dict) -> tuple[int, dict]:
    """Everything the manage page does, by `action`. The id and token from
    the link prove it may."""
    if not _allow("av_manage", who):
        return 429, {"error": BUSY}
    if not _under("av_manage_bad", who):
        return 429, {"error": BUSY}
    listing_id, token, action = body.get("id"), body.get("token"), body.get("action")
    if action not in MANAGE_ACTIONS:
        return 400, {"error": "That isn't something this page can do."}
    with db.connect() as conn:
        row = _owned(conn, listing_id, token)
    if row is None:
        _allow("av_manage_bad", who)
        return 404, {"error": WRONG_LINK}
    now = time.time()
    message = ""
    if action == "delete":
        status, answer = delete(row["id"], by_owner=False)
        if status != 200:
            return status, answer
        db.log("AppVault listing deleted", "by its builder")
        return 200, {"ok": True, "deleted": True, "message": answer["message"]}
    if action in ("connect", "dashboard"):
        return _stripe_link(row, action)
    if action == "save":
        try:
            new = read_listing(body, ticks=False)
        except Refused as why:
            return 400, {"error": str(why), "field": why.field}
        if new["price_type"] != "free" and row["price_type"] == "free" and not selling_ready():
            return 400, {"error": SELLING_CLOSED, "field": "price_type"}
        old = {**dict(row)}
        changed = any(new[f] != old[f] for f in PUBLIC)
        if not changed:
            message = "Nothing changed."
        else:
            with db.connect() as conn:
                conn.execute(
                    "UPDATE appvault_listings SET name = ?, line = ?, description = ?, category = ?, platforms = ?, "
                    "price_type = ?, price_cents = ?, currency = ?, web = ?, support = ?, builder = ?, "
                    "status = 'pending', updated_at = ? WHERE id = ?",
                    (new["name"], new["line"], new["description"], new["category"], new["platforms"],
                     new["price_type"], new["price_cents"], new["currency"], new["web"], new["support"],
                     new["builder"], now, row["id"]))
            _tell_owner("edited app", new["name"])
            message = ("Saved. Your changes are waiting for a quick check, and the app is off AppVault until then. "
                       "A new price is only for new buyers: anyone already subscribed keeps their price.")
    elif action in ("hide", "show"):
        with db.connect() as conn:
            conn.execute("UPDATE appvault_listings SET hidden = ?, hidden_at = ? WHERE id = ?",
                         (1 if action == "hide" else 0, now if action == "hide" else None, row["id"]))
        message = ("Hidden. Nobody new sees it on AppVault until you show it again; buyers keep their downloads."
                   if action == "hide" else "Shown again.")
    elif action == "load" and row["stripe_account"] and not row["charges_enabled"]:
        _refresh_account(row)
    with db.connect() as conn:
        fresh = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (row["id"],)).fetchone()
        mine = _mine(conn, fresh)
    return 200, {"ok": True, "listing": mine, "sales": sales(row["id"]), "message": message,
                 "selling": selling_ready(), "max_mb": config.get().appvault_max_upload_mb,
                 "extensions": list(EXTENSIONS)}


def _stripe_link(row, action: str) -> tuple[int, dict]:
    """Connect: Stripe's own onboarding page for the builder's Express
    account (made the first time). Dashboard: a login link to it."""
    if not selling_ready():
        return 503, {"error": SELLING_CLOSED}
    if not _allow("av_connect", row["id"]):
        return 429, {"error": BUSY}
    base = link_base()
    account = row["stripe_account"]
    try:
        if action == "dashboard":
            if not account:
                return 409, {"error": "Connect your Stripe account first."}
            url = stripe_call("POST", f"accounts/{account}/login_links").get("url")
        else:
            if not account:
                made = stripe_call("POST", "accounts", {
                    "type": "express",
                    "email": row["email"],
                    "capabilities[card_payments][requested]": "true",
                    "capabilities[transfers][requested]": "true",
                    "business_profile[product_description]": f"Apps sold on AppVault: {row['name'][:60]}",
                    "metadata[product]": PRODUCT,
                    "metadata[listing]": row["id"],
                })
                account = _sid(made.get("id"))
                if not _ACCOUNT.fullmatch(account or ""):
                    return 502, {"error": STRIPE_DOWN}
                with db.connect() as conn:
                    conn.execute("UPDATE appvault_listings SET stripe_account = ? WHERE id = ? AND stripe_account = ''",
                                 (account, row["id"]))
                    account = conn.execute("SELECT stripe_account FROM appvault_listings WHERE id = ?",
                                           (row["id"],)).fetchone()[0]
            # Back to the manage page, with nothing secret in the address:
            # the page keeps its link in this tab's sessionStorage meanwhile.
            url = stripe_call("POST", "account_links", {
                "account": account, "type": "account_onboarding",
                "refresh_url": f"{base}/manage?stripe=again", "return_url": f"{base}/manage?stripe=back",
            }).get("url")
    except StripeError as e:
        LOG.warning("AppVault: Stripe link couldn't be made (%s)", e)
        return 502, {"error": STRIPE_DOWN}
    if not isinstance(url, str) or not url.startswith("https://"):
        return 502, {"error": STRIPE_DOWN}
    return 200, {"url": url}


def delete(listing_id: str, by_owner: bool) -> tuple[int, dict]:
    """Delete a listing. With no purchases it is gone at once. With
    purchases, it is marked deleted (purchase records stay), subscriptions
    are cancelled (at the end of the time paid for; at once when the owner
    removes it), and its files stay DELETED_DAYS for buyers to download,
    unless the owner removed it: then the files go at once."""
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (listing_id,)).fetchone()
        if row is None or row["deleted_at"] is not None:
            return 409, {"error": "That listing is already gone."}
        (bought,) = conn.execute("SELECT COUNT(*) FROM appvault_purchases WHERE listing_id = ?",
                                 (listing_id,)).fetchone()
        live = conn.execute("SELECT * FROM appvault_purchases WHERE listing_id = ? AND kind = 'monthly' "
                            "AND subscription != '' AND status IN ('active', 'trialing', 'past_due')",
                            (listing_id,)).fetchall()
    if not bought:
        _erase(listing_id)
        return 200, {"ok": True, "message": "Deleted. Your listing is gone from AppVault.", "note": ""}
    failed = 0
    for p in live:
        try:
            if by_owner:
                stripe_call("DELETE", f"subscriptions/{p['subscription']}", account=p["stripe_account"])
            else:
                stripe_call("POST", f"subscriptions/{p['subscription']}", {"cancel_at_period_end": "true"},
                            account=p["stripe_account"])
        except StripeError as e:
            LOG.warning("AppVault: a subscription couldn't be cancelled (%s)", e)
            failed += 1
            continue
        with db.connect() as conn:
            if by_owner:
                conn.execute("UPDATE appvault_purchases SET status = 'canceled', ended_at = ?, updated_at = ? "
                             "WHERE id = ?", (time.time(), time.time(), p["id"]))
            else:
                conn.execute("UPDATE appvault_purchases SET cancel_at_end = 1, updated_at = ? WHERE id = ?",
                             (time.time(), p["id"]))
    if failed and not by_owner:
        return 502, {"error": "Your subscribers' subscriptions couldn't all be cancelled just now, so the listing "
                              "wasn't deleted. Please try again in a few minutes."}
    now = time.time()
    with db.connect() as conn:
        conn.execute("UPDATE appvault_listings SET deleted_at = ?, hidden = 1, email = '', updated_at = ? WHERE id = ?",
                     (now, now, listing_id))
        conn.execute("DELETE FROM appvault_tokens WHERE listing_id = ?", (listing_id,))
        versions = [r[0] for r in conn.execute("SELECT id FROM appvault_versions WHERE listing_id = ?", (listing_id,))]
    if by_owner:
        for version_id in versions:
            _remove_file(version_id)
    note = f"{failed} subscription(s) couldn't be cancelled in Stripe: cancel them there." if failed else ""
    return 200, {"ok": True, "note": note,
                 "message": f"Deleted. It's gone from AppVault. Buyers can still download it for {DELETED_DAYS} days, "
                            "and monthly subscriptions end when the time already paid for runs out."}


# ---------------------------------------------------------------- uploads

MANAGE_HEADER = "x-appvault-manage"
NAME_HEADER = "x-appvault-filename"
VERSION_HEADER = "x-appvault-version"


def extension(filename) -> str | None:
    """The allowed extension of an uploaded file's name, or None. The name
    itself is never used for anything else."""
    if not isinstance(filename, str) or not filename or len(filename) > 255:
        return None
    lower = filename.strip().lower()
    if lower.endswith(".tar.gz"):
        return "tar.gz"
    ext = lower.rsplit(".", 1)[-1] if "." in lower else ""
    return ext if ext in EXTENSIONS and ext != "tar.gz" else None


def upload_start(who: str, link, filename, label, length) -> tuple[int, dict]:
    """Check an upload before reading its body: the manage link, the name's
    extension, the version and the size. Returns (200, what to keep) or the
    refusal."""
    if not listing_ready():
        return 503, {"error": CLOSED}
    owned = owned_by_link(who, link)
    if isinstance(owned, tuple):
        return owned
    ext = extension(filename)
    if ext is None:
        return 400, {"error": "That kind of file isn't allowed. Upload one of: " + ", ".join(EXTENSIONS) + "."}
    if not (isinstance(label, str) and _VERSION.fullmatch(label.strip())):
        return 400, {"error": "Give the version as numbers and letters, such as 1.0.2."}
    limit = max_upload()
    if length is not None:
        if not (isinstance(length, str) and length.isdigit()):
            return 411, {"error": "The upload's size is missing."}
        if int(length) > limit:
            return 413, {"error": f"That file is too big. The most is {config.get().appvault_max_upload_mb} MB."}
        if int(length) == 0:
            return 400, {"error": "That file is empty."}
    if not (_under("av_upload", who) and _under("av_upload_listing", owned["id"])):
        return 429, {"error": BUSY}
    _allow("av_upload", who)
    _allow("av_upload_listing", owned["id"])
    with db.connect() as conn:
        (waiting,) = conn.execute("SELECT COUNT(*) FROM appvault_versions WHERE listing_id = ? AND status = 'pending'",
                                  (owned["id"],)).fetchone()
    if waiting >= 3:
        return 409, {"error": "Three versions are already waiting for a check. Please wait for those first."}
    version_id = secrets.token_urlsafe(12)
    return 200, {"listing": owned, "ext": ext, "label": label.strip(), "version_id": version_id, "limit": limit,
                 "length": int(length) if length else None}


async def receive(stream, path: Path, limit: int, length: int | None = None) -> tuple[int, str] | None:
    """Write an upload's body to `path` as it arrives, never all in memory,
    hashing it on the way. (size, sha256), or None (and nothing left on
    disk) if it is bigger than `limit`, isn't the size it said, or stops."""
    path.parent.mkdir(parents=True, exist_ok=True)
    digest = hashlib.sha256()
    size = 0
    ok = False
    handle = path.open("wb")
    try:
        async for chunk in stream:
            if not chunk:
                continue
            size += len(chunk)
            if size > limit or (length is not None and size > length):
                return None
            digest.update(chunk)
            await asyncio.to_thread(handle.write, chunk)
        ok = size > 0 and (length is None or size == length)
        return (size, digest.hexdigest()) if ok else None
    except Exception as exc:  # a dropped connection: nothing half-written is kept
        LOG.warning("AppVault upload stopped: %s", type(exc).__name__)
        return None
    finally:
        handle.close()
        if not ok:
            path.unlink(missing_ok=True)


def part_path(version_id: str) -> Path:
    return files_dir() / f"{version_id}.part"


def upload_finish(start: dict, size: int, sha256: str) -> tuple[int, dict]:
    """Keep a received file as a new version, waiting for the owner."""
    version_id = start["version_id"]
    final = _file(version_id)
    part = part_path(version_id)
    if final is None:
        part.unlink(missing_ok=True)
        return 400, {"error": "That upload didn't work. Please try again."}
    part.replace(final)
    now = time.time()
    listing = start["listing"]
    with db.connect() as conn:
        if conn.execute("SELECT 1 FROM appvault_listings WHERE id = ? AND deleted_at IS NULL",
                        (listing["id"],)).fetchone() is None:
            final.unlink(missing_ok=True)
            return 404, {"error": WRONG_LINK}
        conn.execute("INSERT INTO appvault_versions (id, listing_id, label, ext, size, sha256, status, created_at) "
                     "VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)",
                     (version_id, listing["id"], start["label"], start["ext"], size, sha256, now))
    db.log("AppVault file uploaded", "waiting for a check")
    _tell_owner("new file", listing["name"])
    return 200, {"ok": True, "sha256": sha256, "size_label": size_label(size),
                 "message": "Uploaded. This version is waiting for a quick check; buyers get it once it's approved."}


# ---------------------------------------------------------------- buying

def checkout(who: str, body: dict) -> tuple[int, dict]:
    """A Stripe Checkout page on the builder's own account: a direct charge,
    with MTRX Horizyn's 5% as the application fee."""
    if not selling_ready():
        return 503, {"error": SELLING_CLOSED}
    if body.get("adult") is not True:
        return 400, {"error": BUYER_ADULT, "field": "adult"}
    if not _allow("av_checkout", who):
        return 429, {"error": BUSY}
    with db.connect() as conn:
        row = _public_row(conn, body.get("app"))
    if row is None:
        return 404, {"error": GONE}
    if row["price_type"] == "free":
        return 400, {"error": "This app is free: no checkout needed."}
    if not row["charges_enabled"] or not row["stripe_account"]:
        return 409, {"error": "This app can't be bought just now."}
    base = link_base()
    cents, currency = row["price_cents"], row["currency"]
    fields = {
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": currency,
        "line_items[0][price_data][unit_amount]": str(cents),
        "line_items[0][price_data][product_data][name]": row["name"][:60],
        "line_items[0][price_data][product_data][description]": row["line"][:140],
        "success_url": f"{base}/thanks?session_id={{CHECKOUT_SESSION_ID}}",
        "cancel_url": public_link(row["id"]),
        "metadata[product]": PRODUCT,
        "metadata[listing]": row["id"],
        "custom_text[submit][message]": ("Buyers must be 18 or over, or have a parent or guardian's permission. "
                                         "You're buying from the app's builder; AppVault takes "
                                         f"{FEE_PERCENT}% of the price."),
    }
    if row["price_type"] == "monthly":
        fields.update({
            "mode": "subscription",
            "line_items[0][price_data][recurring][interval]": "month",
            "subscription_data[application_fee_percent]": str(FEE_PERCENT),
            "subscription_data[metadata][product]": PRODUCT,
            "subscription_data[metadata][listing]": row["id"],
        })
    else:
        fields.update({
            "mode": "payment",
            "payment_intent_data[application_fee_amount]": str(fee_cents(cents)),
            "payment_intent_data[metadata][product]": PRODUCT,
            "payment_intent_data[metadata][listing]": row["id"],
        })
    try:
        url = stripe_call("POST", "checkout/sessions", fields, account=row["stripe_account"]).get("url")
    except StripeError as e:
        LOG.warning("AppVault: checkout couldn't start (%s)", e)
        return 502, {"error": STRIPE_DOWN}
    if not isinstance(url, str) or not url.startswith("https://"):
        return 502, {"error": STRIPE_DOWN}
    return 200, {"url": url}


def _buyer(conn, email: str, now: float) -> str:
    email = email.strip().lower()
    found = conn.execute("SELECT id FROM appvault_buyers WHERE email = ?", (email,)).fetchone()
    if found:
        return found[0]
    buyer_id = secrets.token_urlsafe(9)
    conn.execute("INSERT INTO appvault_buyers (id, email, created_at) VALUES (?, ?, ?)", (buyer_id, email, now))
    return buyer_id


def get_free(who: str, body: dict) -> tuple[int, dict]:
    """A free app's licence key and My AppVault link, by email. The answer
    is the same whether or not the address already has it."""
    if body.get(TRAP):
        return 200, {"ok": True, "message": FREE_SENT}
    if not (mail_ready() and link_base()):
        return 503, {"error": no_mail_free(body.get("app"))}
    if body.get("adult") is not True:
        return 400, {"error": BUYER_ADULT, "field": "adult"}
    try:
        email = _email(body.get("email"))
    except Refused as why:
        return 400, {"error": str(why), "field": why.field}
    with db.connect() as conn:
        row = _public_row(conn, body.get("app"))
    if row is None:
        return 404, {"error": GONE}
    if row["price_type"] != "free":
        return 400, {"error": "This app isn't free."}
    if not _allow("av_free", who):
        return 429, {"error": BUSY}
    if not _allow("av_free_email", _hash(email.lower())):
        # Quietly: the same answer, so nobody learns anything from it.
        return 200, {"ok": True, "message": FREE_SENT}
    now = time.time()
    with db.connect() as conn:
        buyer_id = _buyer(conn, email, now)
        had = conn.execute("SELECT id FROM appvault_purchases WHERE listing_id = ? AND buyer_id = ? AND kind = 'free'",
                           (row["id"], buyer_id)).fetchone()
        token = _new_token(conn, "appvault_buyer_tokens", "buyer_id", buyer_id, now)
        key = None
        if had is None:
            key = new_key()
            conn.execute(
                "INSERT INTO appvault_purchases (id, listing_id, buyer_id, kind, status, key_hash, key_hint, "
                "currency, created_at, updated_at) VALUES (?, ?, ?, 'free', 'active', ?, ?, ?, ?, ?)",
                (secrets.token_urlsafe(9), row["id"], buyer_id, key_hash(key), _hint(key), row["currency"], now, now))
    link = me_link(buyer_id, token)
    subject, text = purchase_email(row, "free", key, link) if key else link_email(link)
    _mail_later(subject, text, email)
    return 200, {"ok": True, "message": FREE_SENT}


def claim(who: str, session) -> tuple[int, dict]:
    """The page Stripe sends a buyer back to: their first key, once. It only
    finds a purchase the webhook has made; until then, "pending"."""
    if not isinstance(session, str) or not _SESSION.fullmatch(session):
        return 400, {"error": "This link isn't complete. Your licence key is in your email."}
    if not _allow("av_claim", who):
        return 429, {"error": BUSY}
    with db.connect() as conn:
        p = conn.execute("SELECT * FROM appvault_purchases WHERE checkout_hash = ?", (_hash(session),)).fetchone()
        if p is None:
            return 202, {"pending": True}
        if p["claimed_at"] is not None or time.time() - p["created_at"] > CLAIM_SECONDS:
            return 410, {"error": "This page has already shown its key. Your key is in your email, and in "
                                  "My AppVault."}
        taken = conn.execute("UPDATE appvault_purchases SET claimed_at = ? WHERE id = ? AND claimed_at IS NULL",
                             (time.time(), p["id"])).rowcount
        if not taken:
            return 410, {"error": "This page has already shown its key."}
        listing = conn.execute("SELECT name, builder FROM appvault_listings WHERE id = ?", (p["listing_id"],)).fetchone()
        token = _new_token(conn, "appvault_buyer_tokens", "buyer_id", p["buyer_id"], time.time())
    key = first_key(p["id"], session)
    if key_hash(key) != p["key_hash"]:
        # A new key was made in My AppVault since: this one is no good now.
        return 410, {"error": "This key has been replaced. Your current key is in My AppVault."}
    return 200, {"key": key, "kind": p["kind"], "name": listing["name"] if listing else "",
                 "me": me_link(p["buyer_id"], token)}


# ---------------------------------------------------------------- the webhook

def webhook(who: str, payload: bytes, header: str) -> tuple[int, dict]:
    """Check Stripe's signature, then apply the event. Anything signed is
    answered 200 (even an event of no use here), or Stripe sends it again."""
    if not _under("av_webhook_bad", who):
        return 429, {"error": "Too many bad signatures."}
    if not genesis_pro.verify(payload, header, config.get().appvault_webhook_secret):
        _allow("av_webhook_bad", who)
        LOG.warning("AppVault: a webhook arrived without a good Stripe signature")
        return 400, {"error": "Bad signature."}
    try:
        event = json.loads(payload)
    except (ValueError, RecursionError):
        return 400, {"error": "Not JSON."}
    if not isinstance(event, dict):
        return 400, {"error": "Not an event."}
    try:
        result = apply_event(event)
    except StripeError as e:
        LOG.warning("AppVault: an event waits until Stripe can be asked (%s)", e)
        return 503, {"error": "Stripe couldn't be asked just now. Send it again."}
    return 200, {"ok": True, "result": result}


CHECKOUT_EVENTS = ("checkout.session.completed", "checkout.session.async_payment_succeeded")
_applying = threading.Lock()


def _period_end(subscription: dict) -> int | None:
    value = _int(subscription.get("current_period_end"))
    if value is None:
        items = _dict(subscription.get("items")).get("data") or []
        value = next((_int(i.get("current_period_end")) for i in items
                      if isinstance(i, dict) and _int(i.get("current_period_end"))), None)
    return value


def _ours(obj: dict) -> bool:
    return _dict(obj.get("metadata")).get("product") == PRODUCT


def apply_event(event: dict) -> str:
    """Apply one Stripe event from a builder's connected account. Each event
    id is applied once; a subscription event older than the last one applied
    to that purchase changes nothing."""
    event_id = event.get("id") if isinstance(event.get("id"), str) else ""
    kind = event.get("type") if isinstance(event.get("type"), str) else ""
    obj = _dict(event.get("data")).get("object")
    account = _sid(event.get("account"))
    if not event_id or not isinstance(obj, dict):
        return "ignored"
    created = _int(event.get("created")) or int(time.time())
    with db.connect() as conn:
        if conn.execute("SELECT 1 FROM appvault_events WHERE id = ?", (event_id[:255],)).fetchone():
            return "repeat"
    asked = {}
    if kind in CHECKOUT_EVENTS and obj.get("mode") == "subscription" and _ours(obj) and _sid(obj.get("subscription")):
        # The subscription as it is now, for when the time paid for ends.
        # Raises StripeError, and the event is sent again later.
        found = stripe_call("GET", f"subscriptions/{_sid(obj.get('subscription'))}", account=account)
        if _sid(found.get("id")) == _sid(obj.get("subscription")):
            asked = found
    after = []
    # Read (or made) before the write below, which holds the database.
    site_key = growth._key("appvault-keys") if kind in CHECKOUT_EVENTS else b""
    with _applying, db.connect() as conn:
        if conn.execute("SELECT 1 FROM appvault_events WHERE id = ?", (event_id[:255],)).fetchone():
            return "repeat"
        if kind in CHECKOUT_EVENTS:
            result = _checkout_completed(conn, obj, account, created, asked, after, site_key)
        elif kind in ("customer.subscription.updated", "customer.subscription.deleted"):
            result = _subscription_changed(conn, obj, account, created, kind.endswith("deleted"))
        elif kind in ("invoice.paid", "invoice.payment_succeeded"):
            result = _invoice_paid(conn, obj, account, created)
        elif kind == "invoice.payment_failed":
            result = _invoice_failed(conn, obj, account, created)
        elif kind == "charge.refunded":
            result = _refunded(conn, obj, account, created)
        elif kind == "account.updated":
            result = "account" if _set_account_in(conn, obj) else "unknown"
        else:
            result = "ignored"
        conn.execute("INSERT INTO appvault_events (id, at) VALUES (?, ?)", (event_id[:255], time.time()))
    if result not in ("ignored", "not ours", "unknown", "old", "repeat"):
        db.log("AppVault", f"{kind}: {result}")
    for subject, body, to in after:
        _mail_later(subject, body, to)
    return result


def _set_account_in(conn, account: dict) -> int:
    account_id = _sid(account.get("id"))
    if not account_id:
        return 0
    return conn.execute("UPDATE appvault_listings SET charges_enabled = ?, payouts_enabled = ?, "
                        "details_submitted = ? WHERE stripe_account = ?",
                        (1 if account.get("charges_enabled") is True else 0,
                         1 if account.get("payouts_enabled") is True else 0,
                         1 if account.get("details_submitted") is True else 0, account_id)).rowcount


def _checkout_completed(conn, obj: dict, account: str, created: int, subscription_now: dict, after: list,
                        site_key: bytes) -> str:
    if not _ours(obj):
        return "not ours"
    if obj.get("payment_status") not in ("paid", "no_payment_required"):
        return "unpaid"
    session = _str(obj.get("id"))
    if not _SESSION.fullmatch(session):
        return "ignored"
    listing = conn.execute("SELECT * FROM appvault_listings WHERE id = ?",
                           (_str(_dict(obj.get("metadata")).get("listing")),)).fetchone()
    # Only a checkout on the listing's own builder's account counts.
    if listing is None or not account or listing["stripe_account"] != account:
        return "not ours"
    if conn.execute("SELECT 1 FROM appvault_purchases WHERE checkout_hash = ?", (_hash(session),)).fetchone():
        return "known"
    email = (_str(_dict(obj.get("customer_details")).get("email")) or _str(obj.get("customer_email"))).strip()
    if not _EMAIL.fullmatch(email) or len(email) > 254:
        email = ""
    mode = obj.get("mode")
    kind = "monthly" if mode == "subscription" else "once"
    cents = _int(obj.get("amount_total")) or 0
    currency = _str(obj.get("currency"), listing["currency"]).lower()[:8]
    now = time.time()
    purchase_id = secrets.token_urlsafe(9)
    buyer_id = _buyer(conn, email, now) if email else ""
    key = first_key(purchase_id, session, site_key)
    intent = _sid(obj.get("payment_intent"))
    subscription = _sid(obj.get("subscription")) if kind == "monthly" else ""
    until = _period_end(subscription_now) if subscription_now else None
    status = "active"
    if subscription_now and isinstance(subscription_now.get("status"), str):
        status = subscription_now["status"][:32]
    conn.execute(
        "INSERT INTO appvault_purchases (id, listing_id, buyer_id, kind, status, key_hash, key_hint, checkout_hash, "
        "stripe_account, payment_intent, subscription, customer, amount_cents, currency, fee_cents, active_until, "
        "cancel_at_end, event_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (purchase_id, listing["id"], buyer_id, kind, status, key_hash(key), _hint(key), _hash(session), account,
         intent, subscription, _sid(obj.get("customer")), cents, currency, fee_cents(cents), until,
         1 if subscription_now.get("cancel_at_period_end") is True else 0, created, now, now))
    if kind == "once" and intent:
        conn.execute("INSERT OR IGNORE INTO appvault_payments (key, listing_id, purchase_id, kind, cents, fee_cents, "
                     "currency, at) VALUES (?, ?, ?, 'sale', ?, ?, ?, ?)",
                     ("pi:" + intent, listing["id"], purchase_id, cents, fee_cents(cents), currency, created))
        if conn.execute("SELECT 1 FROM appvault_early_refunds WHERE payment_intent = ?", (intent,)).fetchone():
            conn.execute("UPDATE appvault_purchases SET status = 'refunded', ended_at = ? WHERE id = ?",
                         (now, purchase_id))
    if buyer_id:
        token = _new_token(conn, "appvault_buyer_tokens", "buyer_id", buyer_id, now)
        after.append((*purchase_email(listing, kind, key, me_link(buyer_id, token)), email))
    if listing["email"]:
        token = _new_token(conn, "appvault_tokens", "listing_id", listing["id"], now)
        after.append((*sale_email(listing, kind, cents, currency, manage_link(listing["id"], token)), listing["email"]))
    return "purchase added"


def _by_subscription(conn, subscription: str, account: str):
    if not subscription:
        return None
    return conn.execute("SELECT * FROM appvault_purchases WHERE subscription = ? AND stripe_account = ?",
                        (subscription, account)).fetchone()


def _subscription_changed(conn, obj: dict, account: str, created: int, deleted: bool) -> str:
    p = _by_subscription(conn, _sid(obj.get("id")), account)
    if p is None:
        return "unknown"
    if created < p["event_at"]:
        return "old"
    status = "canceled" if deleted else _str(obj.get("status"))
    if not status:
        return "ignored"
    status = status[:32]
    until = _period_end(obj) or p["active_until"]
    ended = time.time() if status not in STATES_GOOD else None
    if p["status"] == "refunded":
        status = "refunded"
    conn.execute("UPDATE appvault_purchases SET status = ?, active_until = ?, cancel_at_end = ?, event_at = ?, "
                 "ended_at = COALESCE(ended_at, ?), updated_at = ? WHERE id = ?",
                 (status, until, 1 if obj.get("cancel_at_period_end") is True else 0, created, ended,
                  time.time(), p["id"]))
    return status


def _invoice_subscription(invoice: dict) -> str:
    found = _sid(invoice.get("subscription"))
    if not found:
        found = _sid(_dict(_dict(invoice.get("parent")).get("subscription_details")).get("subscription"))
    return found


def _invoice_period_end(invoice: dict) -> int | None:
    lines = _dict(invoice.get("lines")).get("data")
    for line in (lines if isinstance(lines, list) else [])[:20]:
        end = _int(_dict(_dict(line).get("period")).get("end"))
        if end:
            return end
    return None


def _invoice_paid(conn, obj: dict, account: str, created: int) -> str:
    p = _by_subscription(conn, _invoice_subscription(obj), account)
    if p is None:
        return "unknown"
    cents = _int(obj.get("amount_paid")) or 0
    invoice_id = _sid(obj.get("id"))
    currency = _str(obj.get("currency"), p["currency"]).lower()[:8]
    fee = _int(obj.get("application_fee_amount"))
    fee = fee if fee is not None else fee_cents(cents)
    if invoice_id and cents > 0:
        conn.execute("INSERT OR IGNORE INTO appvault_payments (key, listing_id, purchase_id, kind, cents, fee_cents, "
                     "currency, at) VALUES (?, ?, ?, 'sale', ?, ?, ?, ?)",
                     ("invoice:" + invoice_id, p["listing_id"], p["id"], cents, fee, currency, created))
    intent = _sid(obj.get("payment_intent"))
    until = _invoice_period_end(obj)
    status = p["status"]
    if status in ("past_due", "unpaid") and created >= p["event_at"]:
        status = "active"
    conn.execute("UPDATE appvault_purchases SET status = ?, active_until = MAX(COALESCE(active_until, 0), ?), "
                 "payment_intent = CASE WHEN ? != '' THEN ? ELSE payment_intent END, updated_at = ? WHERE id = ?",
                 (status, until or 0, intent, intent, time.time(), p["id"]))
    return "paid"


def _invoice_failed(conn, obj: dict, account: str, created: int) -> str:
    p = _by_subscription(conn, _invoice_subscription(obj), account)
    if p is None:
        return "unknown"
    if created < p["event_at"] or p["status"] not in ("active", "trialing"):
        return "old"
    # Still good while Stripe tries again: the key stops when Stripe gives
    # up and the subscription becomes unpaid or cancelled.
    conn.execute("UPDATE appvault_purchases SET status = 'past_due', event_at = ?, updated_at = ? WHERE id = ?",
                 (created, time.time(), p["id"]))
    return "past_due"


def _refunded(conn, obj: dict, account: str, created: int) -> str:
    intent = _sid(obj.get("payment_intent"))
    p = None
    if intent:
        p = conn.execute("SELECT * FROM appvault_purchases WHERE payment_intent = ? AND stripe_account = ?",
                         (intent, account)).fetchone()
    invoice = _sid(obj.get("invoice"))
    if p is None and invoice:
        paid = conn.execute("SELECT purchase_id FROM appvault_payments WHERE key = ?", ("invoice:" + invoice,)).fetchone()
        if paid:
            p = conn.execute("SELECT * FROM appvault_purchases WHERE id = ?", (paid[0],)).fetchone()
    if p is None:
        if intent and obj.get("refunded") is True and account:
            conn.execute("INSERT OR REPLACE INTO appvault_early_refunds (payment_intent, at) VALUES (?, ?)",
                         (intent, time.time()))
        return "not ours"
    cents = _int(obj.get("amount_refunded"))
    charge = _sid(obj.get("id"))
    if charge and cents is not None:
        # amount_refunded is the charge's running total, so it replaces.
        conn.execute("INSERT OR REPLACE INTO appvault_payments (key, listing_id, purchase_id, kind, cents, fee_cents, "
                     "currency, at) VALUES (?, ?, ?, 'refund', ?, 0, ?, ?)",
                     ("refund:" + charge, p["listing_id"], p["id"], cents,
                      _str(obj.get("currency"), p["currency"]).lower()[:8], created))
    if obj.get("refunded") is True and p["kind"] == "once":
        conn.execute("UPDATE appvault_purchases SET status = 'refunded', ended_at = ?, updated_at = ? WHERE id = ?",
                     (time.time(), time.time(), p["id"]))
        return "refunded"
    return "part refunded" if obj.get("refunded") is not True else "refund noted"


# ---------------------------------------------------------------- licences

def valid(p, now: float | None = None) -> bool:
    """Whether a purchase's licence is good now."""
    if p is None:
        return False
    now = time.time() if now is None else now
    if p["kind"] in ("once", "free"):
        return p["status"] == "active"
    if p["status"] not in STATES_GOOD:
        return False
    until = p["active_until"]
    return not (until and until + GRACE_SECONDS < now)


def licence(who: str, body: dict) -> tuple[int, dict]:
    """The public check for builders' apps: is this key good for this app?
    Says nothing about who bought it."""
    if not (_allow("av_licence", who) and _under("av_licence_bad", who)):
        return 429, {"error": BUSY}
    app, key = body.get("app"), normal_key(body.get("key"))
    if not (isinstance(app, str) and _ID.fullmatch(app)) or key is None:
        _allow("av_licence_bad", who)
        return 400, {"valid": False, "error": "Send the app's id as \"app\" and the licence key as \"key\"."}
    with db.connect() as conn:
        p = conn.execute("SELECT * FROM appvault_purchases WHERE key_hash = ? AND listing_id = ?",
                         (_hash(key), app)).fetchone()
    if p is None:
        _allow("av_licence_bad", who)
        return 200, {"valid": False, "app": app}
    good = valid(p)
    return 200, {"valid": good, "app": app, "kind": "monthly" if p["kind"] == "monthly" else "once",
                 "active_until": _when(p["active_until"]) if p["kind"] == "monthly" and good else None}


# ---------------------------------------------------------------- My AppVault

def _buyer_for(conn, buyer_id, token):
    if not (isinstance(buyer_id, str) and _ID.fullmatch(buyer_id)
            and isinstance(token, str) and _TOKEN.fullmatch(token)):
        return None
    return conn.execute("SELECT b.* FROM appvault_buyers b JOIN appvault_buyer_tokens t ON t.buyer_id = b.id "
                        "WHERE b.id = ? AND t.token_hash = ?", (buyer_id, _hash(token))).fetchone()


STATUS_WORDS = {"active": "Active", "trialing": "Active", "past_due": "Payment failed: Stripe is trying again",
                "canceled": "Ended", "unpaid": "Ended: payment failed", "refunded": "Refunded",
                "incomplete_expired": "Ended", "paused": "Paused"}


def _purchase_view(conn, p) -> dict:
    listing = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (p["listing_id"],)).fetchone()
    version = _current_version(conn, p["listing_id"]) if listing else None
    good = valid(p)
    gone_at = listing["deleted_at"] + DELETED_DAYS * 86400 if listing and listing["deleted_at"] else None
    status = STATUS_WORDS.get(p["status"], p["status"])
    if p["kind"] == "monthly" and good and p["cancel_at_end"]:
        status = f"Cancelled: ends {_day(p['active_until'])}" if p["active_until"] else "Cancelled"
    elif p["kind"] == "monthly" and good and p["active_until"]:
        status = f"{status}: renews {_day(p['active_until'])}" if p["status"] != "past_due" else status
    return {
        "id": p["id"], "kind": p["kind"], "valid": good, "status": status,
        "key_hint": p["key_hint"], "active_until": _when(p["active_until"]) if p["kind"] == "monthly" else None,
        "can_cancel": p["kind"] == "monthly" and good and not p["cancel_at_end"] and bool(p["subscription"]),
        "price": price_label(p["kind"] if p["kind"] != "free" else "free", p["amount_cents"], p["currency"]),
        "app": {"id": p["listing_id"], "name": listing["name"] if listing else "A removed app",
                "builder": listing["builder"] if listing else "",
                "support": listing["support"] if listing else "",
                "web": listing["web"] if listing and good else ""},
        "file": _file_info(version) if good else None,
        "removed": bool(gone_at), "download_until": _day(gone_at) if gone_at else "",
    }


ME_ACTIONS = ("load", "newkey", "cancel", "download")


def me(who: str, body: dict) -> tuple[int, dict]:
    """Everything the My AppVault page does, by `action`."""
    if not _allow("av_me", who) or not _under("av_me_bad", who):
        return 429, {"error": BUSY}
    action = body.get("action")
    if action not in ME_ACTIONS:
        return 400, {"error": "That isn't something this page can do."}
    with db.connect() as conn:
        buyer = _buyer_for(conn, body.get("id"), body.get("token"))
    if buyer is None:
        _allow("av_me_bad", who)
        return 404, {"error": WRONG_ME}
    answer: dict = {"ok": True}
    if action != "load":
        purchase_id = body.get("purchase")
        with db.connect() as conn:
            p = conn.execute("SELECT * FROM appvault_purchases WHERE id = ? AND buyer_id = ?",
                             (purchase_id if isinstance(purchase_id, str) else "", buyer["id"])).fetchone()
        if p is None:
            return 404, {"error": "That purchase isn't in your AppVault."}
        if action == "newkey":
            if p["status"] == "refunded":
                return 409, {"error": "This purchase was refunded, so it has no key."}
            key = new_key()
            with db.connect() as conn:
                conn.execute("UPDATE appvault_purchases SET key_hash = ?, key_hint = ?, updated_at = ? WHERE id = ?",
                             (key_hash(key), _hint(key), time.time(), p["id"]))
            answer.update(key=key, message="Here's your new key. The old one has stopped working. It's shown "
                                           "only now, so copy it somewhere safe.")
        elif action == "cancel":
            if not (p["kind"] == "monthly" and valid(p) and p["subscription"] and not p["cancel_at_end"]):
                return 409, {"error": "This subscription can't be cancelled here."}
            try:
                stripe_call("POST", f"subscriptions/{p['subscription']}", {"cancel_at_period_end": "true"},
                            account=p["stripe_account"])
            except StripeError as e:
                LOG.warning("AppVault: a subscription couldn't be cancelled (%s)", e)
                return 502, {"error": STRIPE_DOWN}
            with db.connect() as conn:
                conn.execute("UPDATE appvault_purchases SET cancel_at_end = 1, updated_at = ? WHERE id = ?",
                             (time.time(), p["id"]))
            answer["message"] = ("Cancelled. You keep the app until the time you've paid for runs out, and you "
                                 "won't be charged again.")
        elif action == "download":
            if not valid(p):
                return 403, {"error": "This licence isn't active, so there's nothing to download."}
            with db.connect() as conn:
                version = _current_version(conn, p["listing_id"])
                if version is None:
                    return 404, {"error": "There's no file to download for this app right now."}
                ticket = secrets.token_urlsafe(24)
                conn.execute("INSERT INTO appvault_tickets (ticket_hash, version_id, created_at) VALUES (?, ?, ?)",
                             (_hash(ticket), version["id"], time.time()))
            answer["url"] = hosts.link("appvault", f"/file/{ticket}")
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM appvault_purchases WHERE buyer_id = ? ORDER BY created_at DESC LIMIT 200",
                            (buyer["id"],)).fetchall()
        answer["purchases"] = [_purchase_view(conn, p) for p in rows]
    return 200, answer


def resend(who: str, body: dict) -> tuple[int, dict]:
    """Email a fresh My AppVault link to an address that bought or got an
    app. The answer is the same whether or not it has, so nobody can use it
    to learn who has."""
    if body.get(TRAP):
        return 200, {"ok": True, "message": RESENT}
    try:
        email = _email(body.get("email"))
    except Refused as why:
        return 400, {"error": str(why), "field": why.field}
    if not (mail_ready() and link_base()):
        return 503, {"error": NO_MAIL}
    if not _allow("av_resend", who):
        return 429, {"error": BUSY}
    with db.connect() as conn:
        buyer = conn.execute("SELECT * FROM appvault_buyers WHERE email = ?", (email.lower(),)).fetchone()
        token = None
        if buyer is not None and conn.execute("SELECT 1 FROM appvault_purchases WHERE buyer_id = ?",
                                              (buyer["id"],)).fetchone() \
                and growth.allow("av_resend_buyer", buyer["id"], *RATES["av_resend_buyer"]):
            token = _new_token(conn, "appvault_buyer_tokens", "buyer_id", buyer["id"], time.time())
    if token:
        _mail_later(*link_email(me_link(buyer["id"], token)), buyer["email"])
    return 200, {"ok": True, "message": RESENT}


# ---------------------------------------------------------------- downloads

def free_file(listing_id) -> tuple[Path, str, int] | None:
    """A free app's current file: (path, the name to save it as, size)."""
    with db.connect() as conn:
        row = _public_row(conn, listing_id)
        if row is None or row["price_type"] != "free":
            return None
        version = _current_version(conn, row["id"])
    return _served(row, version)


def ticket_file(ticket) -> tuple[Path, str, int] | None:
    """A buyer's file for a download ticket made in My AppVault in the last
    TICKET_SECONDS."""
    if not (isinstance(ticket, str) and re.fullmatch(r"[A-Za-z0-9_-]{30,64}", ticket)):
        return None
    with db.connect() as conn:
        found = conn.execute("SELECT version_id FROM appvault_tickets WHERE ticket_hash = ? AND created_at > ?",
                             (_hash(ticket), time.time() - TICKET_SECONDS)).fetchone()
        if found is None:
            return None
        version = conn.execute("SELECT * FROM appvault_versions WHERE id = ? AND status = 'approved'",
                               (found[0],)).fetchone()
        if version is None:
            return None
        row = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (version["listing_id"],)).fetchone()
    return _served(row, version)


def owner_file(version_id) -> tuple[Path, str, int] | None:
    """Any version's file still on disk, for the owner to check it (the
    console's Download, before Approve)."""
    if not (isinstance(version_id, str) and _ID.fullmatch(version_id)):
        return None
    with db.connect() as conn:
        version = conn.execute("SELECT * FROM appvault_versions WHERE id = ?", (version_id,)).fetchone()
        if version is None:
            return None
        row = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (version["listing_id"],)).fetchone()
    return _served(row, version)


def _slug(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:40] or "app"


def _served(row, version):
    if row is None or version is None or version["file_gone"]:
        return None
    path = _file(version["id"])
    if path is None or not path.is_file():
        return None
    label = re.sub(r"[^0-9A-Za-z._-]", "", version["label"])[:20]
    return path, f"{_slug(row['name'])}-{label}.{version['ext']}", version["size"]


# ---------------------------------------------------------------- the console

def pending_count() -> int:
    with db.connect() as conn:
        (a,) = conn.execute("SELECT COUNT(*) FROM appvault_listings WHERE status = 'pending' "
                            "AND deleted_at IS NULL").fetchone()
        (b,) = conn.execute("SELECT COUNT(*) FROM appvault_versions v JOIN appvault_listings l ON l.id = v.listing_id "
                            "WHERE v.status = 'pending' AND l.deleted_at IS NULL").fetchone()
    return a + b


def console() -> dict:
    """Every listing for the owner, waiting ones first, with its files, and
    the latest purchases. Emails are shown here, never in a notice."""
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM appvault_listings WHERE deleted_at IS NULL "
                            "ORDER BY status = 'pending' DESC, updated_at DESC LIMIT 500").fetchall()
        listings = []
        for r in rows:
            listings.append({**_mine(conn, r), "email": r["email"], "updated_at": r["updated_at"],
                             "sales": sales(r["id"])})
        bought = conn.execute(
            "SELECT p.*, l.name AS app_name, b.email AS buyer_email FROM appvault_purchases p "
            "LEFT JOIN appvault_listings l ON l.id = p.listing_id LEFT JOIN appvault_buyers b ON b.id = p.buyer_id "
            "ORDER BY p.created_at DESC LIMIT 100").fetchall()
    purchases = [{"id": p["id"], "app": p["app_name"] or "A removed app", "kind": p["kind"], "status": p["status"],
                  "valid": valid(p), "price": price_label(p["kind"] if p["kind"] != "free" else "free",
                                                          p["amount_cents"], p["currency"]),
                  "fee": money(p["fee_cents"], p["currency"]) if p["kind"] == "once" else "",
                  "buyer": p["buyer_email"] or "", "created_at": p["created_at"],
                  "refundable": p["kind"] in ("once", "monthly") and bool(p["payment_intent"])
                  and p["status"] != "refunded"} for p in bought]
    waiting = sum(1 for listing in listings if listing["status"] == "pending")
    files = sum(1 for listing in listings for v in listing["versions"] if v["status"] == "pending")
    return {"listings": listings, "purchases": purchases, "pending": waiting + files,
            "listing_ready": listing_ready(), "selling_ready": selling_ready(), "problems": problems(),
            "fee_percent": FEE_PERCENT}


LISTING_ACTIONS = ("approve", "reject", "remove")
VERSION_ACTIONS = ("approve", "reject")


def act(listing_id: str, action: str) -> tuple[bool, str]:
    """Approve, reject or remove one listing. (done, a note for the owner)."""
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)) or action not in LISTING_ACTIONS:
        return False, ""
    if action == "remove":
        status, answer = delete(listing_id, by_owner=True)
        return status == 200, answer.get("note", "")
    now = time.time()
    status = "approved" if action == "approve" else "rejected"
    with db.connect() as conn:
        changed = conn.execute("UPDATE appvault_listings SET status = ?, decided_at = ?, "
                               "approved_at = CASE WHEN ? = 'approved' THEN ? ELSE approved_at END "
                               "WHERE id = ? AND deleted_at IS NULL",
                               (status, now, status, now, listing_id)).rowcount
        if not changed:
            return False, ""
        row = conn.execute("SELECT * FROM appvault_listings WHERE id = ?", (listing_id,)).fetchone()
        has_file = _current_version(conn, listing_id) is not None
        token = _new_token(conn, "appvault_tokens", "listing_id", listing_id, now)
    note = ""
    if listing_ready():
        link = manage_link(listing_id, token)
        subject, text = approved_email(row, link, has_file) if action == "approve" else rejected_email(row, link)
        if not _mail(subject, text, row["email"]):
            note = "The email to the builder didn't send; the listing changed anyway."
    return True, note


def act_version(version_id: str, action: str) -> tuple[bool, str]:
    """Approve a file (older approved ones are then replaced) or reject it
    (its file is deleted at once)."""
    if not (isinstance(version_id, str) and _ID.fullmatch(version_id)) or action not in VERSION_ACTIONS:
        return False, ""
    now = time.time()
    with db.connect() as conn:
        version = conn.execute("SELECT * FROM appvault_versions WHERE id = ? AND status = 'pending' AND file_gone = 0",
                               (version_id,)).fetchone()
        if version is None:
            return False, ""
        row = conn.execute("SELECT * FROM appvault_listings WHERE id = ? AND deleted_at IS NULL",
                           (version["listing_id"],)).fetchone()
        if row is None:
            return False, ""
        if action == "approve":
            conn.execute("UPDATE appvault_versions SET status = 'superseded', superseded_at = ? "
                         "WHERE listing_id = ? AND status = 'approved'", (now, row["id"]))
        conn.execute("UPDATE appvault_versions SET status = ?, decided_at = ? WHERE id = ?",
                     ("approved" if action == "approve" else "rejected", now, version_id))
        token = _new_token(conn, "appvault_tokens", "listing_id", row["id"], now)
    if action == "reject":
        _remove_file(version_id)
    note = ""
    if listing_ready():
        subject, text = version_email(row, version, action == "approve", manage_link(row["id"], token))
        if not _mail(subject, text, row["email"]):
            note = "The email to the builder didn't send; the file changed anyway."
    return True, note


def refund(purchase_id: str) -> tuple[int, dict]:
    """The owner's refund: the latest payment of a purchase, back to the
    buyer, with MTRX Horizyn's application fee refunded too. A monthly
    subscription is ended at once."""
    if not (isinstance(purchase_id, str) and _ID.fullmatch(purchase_id)):
        return 409, {"error": "That purchase isn't there."}
    if not config.get().stripe_secret_key:
        return 503, {"error": "STRIPE_SECRET_KEY isn't set."}
    with db.connect() as conn:
        p = conn.execute("SELECT * FROM appvault_purchases WHERE id = ?", (purchase_id,)).fetchone()
    if p is None or p["kind"] == "free" or not p["payment_intent"] or p["status"] == "refunded":
        return 409, {"error": "That purchase can't be refunded here."}
    try:
        stripe_call("POST", "refunds", {"payment_intent": p["payment_intent"], "refund_application_fee": "true",
                                        "metadata[product]": PRODUCT}, account=p["stripe_account"])
        if p["kind"] == "monthly" and p["subscription"] and p["status"] in STATES_GOOD:
            stripe_call("DELETE", f"subscriptions/{p['subscription']}", account=p["stripe_account"])
    except StripeError as e:
        LOG.warning("AppVault: a refund couldn't be made (%s)", e)
        return 502, {"error": "Stripe didn't make the refund just now. Try again, or refund it in Stripe."}
    now = time.time()
    with db.connect() as conn:
        conn.execute("UPDATE appvault_purchases SET status = 'refunded', ended_at = ?, updated_at = ? WHERE id = ?",
                     (now, now, purchase_id))
    return 200, {"ok": True}


# ---------------------------------------------------------------- upkeep

def forget_old(now: float | None = None):
    """Run by the upkeep loop: old download tickets and half uploads, files
    replaced by a newer version after SUPERSEDED_DAYS, deleted listings'
    files after DELETED_DAYS, rejected listings after REJECTED_DAYS, Stripe
    event ids after EVENT_DAYS, and purchases PURCHASE_YEARS after they
    ended (or after their listing was deleted)."""
    now = time.time() if now is None else now
    years = PURCHASE_YEARS * 365 * 86400
    with db.connect() as conn:
        conn.execute("DELETE FROM appvault_tickets WHERE created_at < ?", (now - TICKET_SECONDS,))
        conn.execute("DELETE FROM appvault_events WHERE at < ?", (now - EVENT_DAYS * 86400,))
        conn.execute("DELETE FROM appvault_early_refunds WHERE at < ?", (now - 30 * 86400,))
        old_files = [r[0] for r in conn.execute(
            "SELECT id FROM appvault_versions WHERE file_gone = 0 AND ("
            "(status = 'superseded' AND superseded_at < ?) OR status = 'rejected' OR "
            "listing_id IN (SELECT id FROM appvault_listings WHERE deleted_at IS NOT NULL AND deleted_at < ?))",
            (now - SUPERSEDED_DAYS * 86400, now - DELETED_DAYS * 86400))]
        conn.execute("DELETE FROM appvault_versions WHERE status IN ('rejected', 'superseded') AND file_gone = 1 "
                     "AND COALESCE(superseded_at, decided_at, created_at) < ?", (now - REJECTED_DAYS * 86400,))
        rejected = [r[0] for r in conn.execute(
            "SELECT id FROM appvault_listings WHERE status = 'rejected' AND deleted_at IS NULL "
            "AND COALESCE(decided_at, updated_at) < ?", (now - REJECTED_DAYS * 86400,))]
        conn.execute("DELETE FROM appvault_purchases WHERE (ended_at IS NOT NULL AND ended_at < ?) OR listing_id IN "
                     "(SELECT id FROM appvault_listings WHERE deleted_at IS NOT NULL AND deleted_at < ?)",
                     (now - years, now - years))
        conn.execute("DELETE FROM appvault_payments WHERE at < ?", (now - years,))
        conn.execute("DELETE FROM appvault_listings WHERE deleted_at IS NOT NULL AND deleted_at < ? AND id NOT IN "
                     "(SELECT listing_id FROM appvault_purchases)", (now - DELETED_DAYS * 86400,))
        conn.execute("DELETE FROM appvault_buyers WHERE id NOT IN (SELECT buyer_id FROM appvault_purchases) "
                     "AND created_at < ?", (now - 86400,))
        conn.execute("DELETE FROM appvault_buyer_tokens WHERE buyer_id NOT IN (SELECT id FROM appvault_buyers)")
    for version_id in old_files:
        _remove_file(version_id)
    for listing_id in rejected:
        delete(listing_id, by_owner=True)
    # Half-finished uploads a stopped server left behind.
    folder = files_dir()
    if folder.is_dir():
        for part in folder.glob("*.part"):
            try:
                if part.stat().st_mtime < now - 86400:
                    part.unlink()
            except OSError:
                pass
