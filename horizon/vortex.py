"""Orbyt's messages to MTRX Horizyn itself: partner with one of its apps,
reach the company as an investor, or ask about buying the company or one of
its apps.

Builders don't pitch their ideas to MTRX Horizyn any more (1.31.0): they show
their own project on Orbyt's showcase (showcase.py) and keep 100% of it. The
"pitch" kind stays for two things only: messages already kept as pitches,
which still show in the console's inbox, and the private "get feedback before
you publish" form, which is on the page only while the paid Pitch Review is
on (orbyt_review.py). While it is off, a pitch is refused.

A visitor picks one of the paths on /orbyt and sends a short form. Each
message is checked here, kept in the `vortex_messages` table so the owner
can read it in the console and reply, and deleted after KEEP_DAYS.

What is kept is only what the visitor typed into the form, with the time and
the path they chose. Never their address, a cookie, or anything about their
browser. Each address may send a few messages an hour and a day (counted in
the failed-tries table, the same way, and gone after a day), a hidden field
catches simple bots, and a message that is mostly links is refused.

When email is set up, the owner gets a short notice: the path and the
organisation or idea name only (and, for buying, the names of the apps or the
company chosen). The full message, with the visitor's email
address, is read in the console, so no inbox keeps copies of it.
"""

import logging
import re
import threading
import time
import unicodedata

from . import catalog, config, db, health, orbyt_review

LOG = logging.getLogger("horizon")

KEEP_DAYS = 365

KINDS = {"partner": "Partner with us", "pitch": "Idea for feedback", "invest": "Investors",
         "buy": "Buy the company or an app"}
# The apps a visitor can choose are the released ones in the app catalog
# (catalog.py), read fresh for every form. Buying can also be about the
# whole company, kept as this key in the same `apps` column.
COMPANY = "company"
COMPANY_NAME = "MTRX Horizyn (the whole company)"
PARTNERSHIPS = {
    "resell": "Resell or distribute",
    "integrate": "Integrate or build on",
    "refer": "Refer customers",
    # From the partner page (/partners): fridge and refrigeration repair
    # firms, food safety consultants and kitchen equipment sellers who
    # recommend CyberLogix AI to the shops they already visit.
    "refer-trade": "Refer my customers (repair / food safety)",
    "co-market": "Co-marketing or events",
    "other": "Something else",
}

# The longest each field may be. A whole message stays well under the
# site's 16 KB body limit even in a script that takes 4 bytes a letter.
LIMITS = {"name": 80, "organisation": 120, "email": 254, "idea": 60, "pitch": 140,
          "audience": 120, "message": 3000}
# Which fields each path has, and which of them must be filled in.
FIELDS = {
    "partner": {"required": ("name", "organisation", "email", "message"), "optional": ()},
    "pitch": {"required": ("name", "email", "idea", "pitch", "audience"), "optional": ("message",)},
    "invest": {"required": ("name", "email", "message"), "optional": ("organisation",)},
    "buy": {"required": ("name", "email", "message"), "optional": ("organisation",)},
}
LABELS = {"name": "your name", "organisation": "your organisation", "email": "your email",
          "idea": "the idea's name", "pitch": "the one-line pitch", "audience": "who it's for",
          "message": "your message"}

# The honeypot: a field people never see (hidden by a CSS class) and simple
# bots fill in.
TRAP = "website"

# Emails to the owner a day at most, however many messages arrive.
NOTICES_PER_DAY = 30

_EMAIL = re.compile(r"[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_EMAIL_ANYWHERE = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")

SENT = "Sent."
BUSY = ("You've sent a few messages already. Please wait a while before sending another, "
        "or add anything you forgot when we reply.")
LINKY = "That message is mostly links. Tell us in your own words, with a link or two at most."
NO_PITCH = ("Pitching an idea to MTRX Horizyn has closed. Show your project on Orbyt instead: you keep 100% of "
            "it, and investors and partners contact you directly.")


class Refused(ValueError):
    """Something in the form can't be used. The message says why, kindly."""

    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.field = field


# ---------------------------------------------------------------- checking

def _text(value, field: str, required: bool) -> str:
    """One field as plain text: control characters out, spaces tidied.
    The message keeps its line breaks; every other field is one line."""
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise Refused("Something in that form wasn't text.", field)
    value = unicodedata.normalize("NFC", value)
    if field == "message":
        value = value.replace("\r\n", "\n").replace("\r", "\n")
        value = "".join(c for c in value if c == "\n" or unicodedata.category(c) not in ("Cc", "Cf"))
        value = re.sub(r"[ \t ]+", " ", value)
        value = re.sub(r"\n{3,}", "\n\n", value)
        value = "\n".join(line.strip() for line in value.split("\n")).strip()
    else:
        value = "".join(" " if unicodedata.category(c) in ("Cc", "Cf", "Zl", "Zp") else c for c in value)
        value = " ".join(value.split())
    if required and not value:
        raise Refused(f"Please fill in {LABELS[field]}.", field)
    if len(value) > LIMITS[field]:
        raise Refused(f"Please keep {LABELS[field]} to {LIMITS[field]:,} characters.", field)
    if field in ("name", "organisation", "idea") and "://" in value:
        raise Refused(f"Please leave links out of {LABELS[field]}.", field)
    return value


def mostly_links(*texts: str) -> bool:
    """True when the words are mostly web links: more than five, or links
    making up over half of what was written."""
    words = " ".join(t for t in texts if t)
    links = _LINK.findall(words)
    if not links:
        return False
    if len(links) > 5:
        return True
    letters = len(re.sub(r"\s", "", words))
    linked = sum(len(link) for link in links)
    return letters > 0 and linked / letters > 0.5


def _choices(chosen, allowed: list, why: str) -> str:
    """The apps (or the company) picked, as "key,key" in the catalog's order.
    Only the keys allowed now count, each at most once."""
    if not isinstance(chosen, list) or not chosen or len(chosen) > len(allowed) \
            or any(not isinstance(a, str) or a not in allowed for a in chosen) \
            or len(set(chosen)) != len(chosen):
        raise Refused(why, "apps")
    return ",".join(k for k in allowed if k in chosen)


def interest(keys: str, names: dict | None = None) -> list:
    """The names of what a message was about, from its `apps` column."""
    names = catalog.names() if names is None else names
    return [COMPANY_NAME if k == COMPANY else names.get(k, k) for k in keys.split(",") if k]


def read_form(body: dict) -> dict:
    """The fields to keep, checked, built only from the fields this path has.
    Anything else in the body is ignored."""
    kind = body.get("kind")
    if not isinstance(kind, str) or kind not in KINDS:
        raise Refused("Choose one of the four paths first.", "kind")
    rules = FIELDS[kind]
    row = {"kind": kind, "name": "", "organisation": "", "email": "", "apps": "",
           "partnership": "", "idea": "", "pitch": "", "audience": "", "message": ""}
    for field in rules["required"]:
        row[field] = _text(body.get(field), field, required=True)
    for field in rules["optional"]:
        row[field] = _text(body.get(field), field, required=False)
    if not _EMAIL.fullmatch(row["email"]):
        raise Refused("That email address doesn't look right. Please check it.", "email")
    if kind == "partner":
        row["apps"] = _choices(body.get("apps"), catalog.released_keys(),
                               "Choose which app or apps the partnership is about.")
        partnership = body.get("partnership")
        if not isinstance(partnership, str) or partnership not in PARTNERSHIPS:
            raise Refused("Choose the kind of partnership.", "partnership")
        row["partnership"] = partnership
    if kind == "buy":
        row["apps"] = _choices(body.get("apps"), [COMPANY, *catalog.released_keys()],
                               "Choose what you're interested in: the whole company, one or more apps, or both.")
    if mostly_links(row["message"], row["pitch"], row["audience"]):
        raise Refused(LINKY, "message")
    return row


# ---------------------------------------------------------------- limits

_claiming = threading.Lock()


def claim(who: str) -> bool:
    """Count one send from this address, or say it has sent enough for now.

    Kept with the failed tries (lock.py): the address and the time only,
    deleted after a day.
    """
    settings = config.get()
    now = time.time()
    with _claiming, db.connect() as conn:
        conn.execute("DELETE FROM attempts WHERE at < ?", (now - 86400,))
        (hour,) = conn.execute(
            "SELECT COUNT(*) FROM attempts WHERE kind = 'vortex' AND who = ? AND at > ?",
            (who, now - 3600)).fetchone()
        (day,) = conn.execute(
            "SELECT COUNT(*) FROM attempts WHERE kind = 'vortex' AND who = ? AND at > ?",
            (who, now - 86400)).fetchone()
        if hour >= settings.vortex_per_hour or day >= settings.vortex_per_day:
            return False
        conn.execute("INSERT INTO attempts (kind, who, at) VALUES ('vortex', ?, ?)", (who, now))
        return True


# ---------------------------------------------------------------- storing

COLUMNS = ("kind", "name", "organisation", "email", "apps", "partnership", "idea", "pitch",
           "audience", "message")


def store(row: dict, now: float | None = None) -> int:
    now = time.time() if now is None else now
    with db.connect() as conn:
        cursor = conn.execute(
            f"INSERT INTO vortex_messages (at, {', '.join(COLUMNS)}) "
            f"VALUES (?, {', '.join('?' for _ in COLUMNS)})",
            (now, *(row[c] for c in COLUMNS)))
        return cursor.lastrowid


def forget_old():
    """Delete messages older than KEEP_DAYS. Run by the upkeep loop."""
    with db.connect() as conn:
        conn.execute("DELETE FROM vortex_messages WHERE at < ?", (time.time() - KEEP_DAYS * 86400,))


# ---------------------------------------------------------------- telling the owner

def _clean_for_email(text: str) -> str:
    """A name the visitor typed, safe to put in a short notice: no email
    address, and not too long."""
    text = _EMAIL_ANYWHERE.sub("[email]", text)
    return text[:80] + ("…" if len(text) > 80 else "")


def notice(row: dict) -> tuple[str, str]:
    """The short email: the path and the organisation or idea name only."""
    kind = KINDS[row["kind"]]
    if row["kind"] == "pitch":
        what = f"Idea: {_clean_for_email(row['idea'])}"
    else:
        what = f"Organisation: {_clean_for_email(row['organisation']) or '(none given)'}"
    if row["kind"] == "buy":
        # Which apps (or the company): names from the catalog, nothing typed.
        what += f"\nInterested in: {', '.join(interest(row['apps']))}"
    subject = f"MTRX Horizyn: new Orbyt message ({kind})"
    body = (f"A new message arrived through Orbyt.\n\n"
            f"Path:  {kind}\n{what}\n\n"
            f"Read it and reply from the console's Orbyt section. The sender's details\n"
            f"and message are kept there only, not in this email.\n\n- MTRX Horizyn\n")
    return subject, body


def _send(subject: str, body: str):
    try:
        health.send_email(subject, body)
    except Exception as exc:  # the reason's kind only: an SMTP error can quote the login
        LOG.warning("Orbyt notice not sent: %s", type(exc).__name__)


def tell_owner(row: dict, wait: bool = False):
    """Email the owner a short notice from its own thread, so the visitor is
    not kept waiting on the mail server. `wait` is for tests."""
    s = config.get()
    if not (s.alert_email and s.smtp_host):
        return None
    with db.connect() as conn:
        (today,) = conn.execute("SELECT COUNT(*) FROM vortex_messages WHERE at > ?",
                                (time.time() - 86400,)).fetchone()
    if today > NOTICES_PER_DAY:
        return None
    subject, body = notice(row)
    thread = threading.Thread(target=_send, args=(subject, body), daemon=True)
    thread.start()
    if wait:
        thread.join(timeout=30)
    return thread


# ---------------------------------------------------------------- sending

def pitch_open() -> bool:
    """Whether a pitch may be sent: only the "get feedback before you
    publish" form sends one, and it is on the page only while Pitch Review
    is (orbyt_review.ready)."""
    return orbyt_review.ready()


def send(who: str, body: dict) -> tuple[int, dict]:
    """The whole send: check, count, store, tell. Returns (status, JSON).
    Never puts what the visitor wrote into a log."""
    if body.get(TRAP):
        # A bot filled in the hidden field. It is told "sent", so it learns
        # nothing, and nothing is kept.
        return 200, {"ok": True, "message": SENT}
    if body.get("kind") == "pitch" and not pitch_open():
        return 400, {"error": NO_PITCH, "field": "kind"}
    try:
        row = read_form(body)
    except Refused as why:
        return 400, {"error": str(why), "field": why.field}
    if not claim(who):
        return 429, {"error": BUSY}
    message_id = store(row)
    db.log("Vortex message", KINDS[row["kind"]])
    tell_owner(row)
    answer = {"ok": True, "message": SENT, "email": row["email"]}
    if row["kind"] == "pitch":
        # While Pitch Review is on (orbyt_review.py): a one-time ticket the
        # Sent screen can use to offer it for this pitch. The pitch is sent
        # and answered either way.
        ticket = orbyt_review.ticket_for(message_id)
        if ticket:
            answer["review"] = ticket
    return 200, answer


# ---------------------------------------------------------------- the console

def _public(r, names: dict) -> dict:
    return {
        "id": r["id"], "at": r["at"], "kind": r["kind"], "kind_name": KINDS.get(r["kind"], r["kind"]),
        "name": r["name"], "organisation": r["organisation"], "email": r["email"],
        "apps": interest(r["apps"], names),
        "partnership": PARTNERSHIPS.get(r["partnership"], ""),
        "idea": r["idea"], "pitch": r["pitch"], "audience": r["audience"], "message": r["message"],
        "read": r["read_at"] is not None, "archived": r["archived_at"] is not None,
    }


def unread() -> int:
    with db.connect() as conn:
        (count,) = conn.execute(
            "SELECT COUNT(*) FROM vortex_messages WHERE read_at IS NULL AND archived_at IS NULL"
        ).fetchone()
    return count


def inbox(box: str = "inbox", limit: int = 200) -> dict:
    archived = box == "archived"
    with db.connect() as conn:
        rows = conn.execute(
            "SELECT * FROM vortex_messages WHERE (archived_at IS NOT NULL) = ? "
            "ORDER BY at DESC, id DESC LIMIT ?", (int(archived), limit)).fetchall()
        (in_archive,) = conn.execute(
            "SELECT COUNT(*) FROM vortex_messages WHERE archived_at IS NOT NULL").fetchone()
    names = catalog.names()
    return {"box": "archived" if archived else "inbox", "messages": [_public(r, names) for r in rows],
            "unread": unread(), "archived": in_archive, "keep_days": KEEP_DAYS}


ACTIONS = ("read", "unread", "archive", "unarchive", "delete")


def act(message_id: int, action: str) -> bool:
    """Mark read or unread, archive or bring back, or delete one message.
    False if there is no such message."""
    now = time.time()
    sql, params = {
        "read": ("UPDATE vortex_messages SET read_at = COALESCE(read_at, ?) WHERE id = ?",
                 (now, message_id)),
        "unread": ("UPDATE vortex_messages SET read_at = NULL WHERE id = ?", (message_id,)),
        # Archiving a message also counts as reading it.
        "archive": ("UPDATE vortex_messages SET archived_at = COALESCE(archived_at, ?), "
                    "read_at = COALESCE(read_at, ?) WHERE id = ?", (now, now, message_id)),
        "unarchive": ("UPDATE vortex_messages SET archived_at = NULL WHERE id = ?", (message_id,)),
        "delete": ("DELETE FROM vortex_messages WHERE id = ?", (message_id,)),
    }[action]
    with db.connect() as conn:
        return conn.execute(sql, params).rowcount > 0
