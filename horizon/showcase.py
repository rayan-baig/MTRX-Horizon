"""The Orbyt showcase: builders show their own Genesis project, and investors
and partners contact them directly (1.31.0).

The builder keeps 100% of their idea. MTRX Horizyn takes no cut, no equity
and no ownership, doesn't see or join any deal, and no money moves through
the site. What is kept:

- A listing (`showcase_listings`): the public text the builder wrote (the
  project's name, one line, who it's for, a short description, the stage,
  what they're looking for and an optional https link), their display name,
  and their email. The email is never shown on any page or sent to anyone
  but the builder: it is used only to relay messages to them and to send
  their private manage link. Never in a log or an owner notice.
- Manage links (`showcase_tokens`): only the SHA-256 of each random token.
  Every email to the builder carries a fresh one, so the links in older
  emails keep working until the listing is deleted.
- Contact records (`showcase_contacts`): which listing got a message, when,
  and whether the sender said investor, partner or other. Never the
  message, the sender's name or their email: the message goes by email to
  the builder, with Reply-To set to the sender, and is not kept here.
  Deleted after CONTACT_DAYS.

A new listing, and a listing whose public text is edited, waits (pending)
until the owner approves it in the console. Only approved listings that the
builder hasn't hidden are public. Rejected listings are deleted after
REJECTED_DAYS, and listings their builder hid after HIDDEN_DAYS.

Publishing needs email (MTRX_SMTP_HOST and a from address) and the site's
public address (MTRX_PUBLIC_URL, for the manage link): without either,
the page says plainly that publishing is closed for now, and contact is
closed too.
"""

import hashlib
import logging
import re
import secrets
import threading
import time
import unicodedata
from urllib.parse import urlsplit

from . import config, db, growth, health, hosts

LOG = logging.getLogger("horizon")

STAGES = {"idea": "Idea", "prototype": "Prototype", "launched": "Launched"}
LOOKING = {"investors": "Investors", "cofounder": "A co-founder", "partners": "Partners",
           "feedback": "Feedback"}
ROLES = {"investor": "Investor", "partner": "Partner", "other": "Other"}

# The longest each field may be. Name, line and who it's for are Genesis's
# own limits, so a project fills them in whole.
LIMITS = {"name": 60, "line": 140, "audience": 120, "description": 1200, "link": 200, "builder": 60,
          "email": 254, "contact_name": 80, "organisation": 120, "message": 3000}
LABELS = {"name": "the project's name", "line": "the one-line pitch", "audience": "who it's for",
          "description": "the short description", "link": "the link", "builder": "your display name",
          "email": "your email", "contact_name": "your name", "organisation": "your organisation",
          "message": "your message"}
# The text anyone can see: editing any of it sends the listing back to pending.
PUBLIC = ("name", "line", "audience", "description", "stage", "looking", "link", "builder")
MULTILINE = ("description", "message")

TRAP = "website"

KEEP_TOKENS_PER_LISTING = 10
CONTACT_DAYS = 90
REJECTED_DAYS = 30
HIDDEN_DAYS = 365
# Messages a listing can receive in a day, whoever sends them.
CONTACTS_PER_LISTING_DAY = 20
# Notices to the owner about new or edited listings, a day at most.
NOTICES_PER_DAY = 30
SHOWN = 200

# (most, per seconds), per address, in the failed-tries table.
RATES = {
    "showcase_publish": (3, 3600),
    "showcase_publish_day": (6, 86400),
    "showcase_contact": (5, 3600),
    "showcase_contact_day": (20, 86400),
    "showcase_manage": (60, 3600),
    "showcase_manage_bad": (20, 3600),
}

# The same plain email check as Orbyt's forms (vortex.py).
_EMAIL = re.compile(r"[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+")
_EMAIL_ANYWHERE = re.compile(r"[\w.+-]+@[\w-]+(\.[\w-]+)+")
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_HOST = re.compile(r"(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")
_ID = re.compile(r"[A-Za-z0-9_-]{8,24}")
_TOKEN = re.compile(r"[A-Za-z0-9_-]{30,64}")

# 1.37.0: what visitors read while publishing is closed, in public words; the
# owner's console says why (problems() below). "You can still browse the
# projects" only when there are some (main._showcase_context).
CLOSED = "Publishing opens soon."
CLOSED_BROWSE = "You can still browse the projects."
CONTACT_CLOSED = "Messages to builders open soon."
ADULT = ("You need to be 18 or over to publish a listing, because investors and strangers can contact you. "
         "If you're under 18, ask a parent or guardian to publish it for you.")
RIGHTS = "Please tick to confirm this is your own idea and you have the right to share it."
PUBLIC_OK = "Please tick to confirm you haven't included anything confidential: listings are public."
BUSY = "That's a lot for now. Please wait a while and try again."
LINKY = "That's mostly links. Please say it in your own words, with a link or two at most."
NO_EMAIL_IN_TEXT = ("Please leave email addresses out of the public text. People reach you through the "
                    "Contact the builder form, which never shows your email.")
BAD_LINK = "The link must be a full https:// address, such as https://example.com."
WRONG_LINK = "That manage link isn't right, or the listing has been deleted."
RECEIVED = ("Thanks. Your listing is waiting for a quick check, and we've emailed you a private link to edit, "
            "hide or delete it. It goes public once it's approved.")
# 1.42.1: the same project sent twice from the same email while the first is still waiting.
ALREADY_WAITING = ("That project is already waiting for a check, sent from this email, so nothing new was listed. "
                   "Its private manage link is in the email we sent when you first published it: use it to edit, "
                   "hide or delete it.")
MAIL_FAILED = ("We couldn't send the email with your private manage link just now, so nothing was published. "
               "Please try again later.")
CONTACT_SENT = "Sent. The builder gets your message by email and can reply to you directly."
CONTACT_OFF = "This builder isn't taking messages through Orbyt right now."
GONE = "That project isn't on Orbyt any more."
RELAY_FAILED = "That didn't send just now. Please try again in a few minutes."

# The plain promises, the same on the page, in the publish form and in emails.
PROMISE_KEEP = ("You keep 100% of your idea. MTRX Horizyn takes no cut, no equity and no ownership, and "
                "doesn't see or join any deal.")
PROMISE_MONEY = ("No money moves through Orbyt. Nothing here is an offer to sell or buy shares or any "
                 "investment. Any deal is between you and the other person: get proper advice and written "
                 "agreements.")
# 1.40.0: on the page, a promise's first sentence is its bold heading, and the
# rest follows it ("You keep 100% of your idea." once, not "You keep 100%."
# and then the same again).


def promise_parts(text: str) -> tuple[str, str]:
    head, _, rest = text.partition(". ")
    return (head if head.endswith(".") else head + "."), rest


PROMISE_PUBLIC = ("Public listings can be seen by anyone, including people who may copy ideas, so share only "
                  "what you're happy to make public.")


class Refused(ValueError):
    def __init__(self, message: str, field: str | None = None):
        super().__init__(message)
        self.field = field


def _hash(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


# ---------------------------------------------------------------- open?

def sender() -> str:
    s = config.get()
    return s.alert_from or s.alert_email


def link_base() -> str:
    """The Orbyt page's own address for links in emails, from
    MTRX_PUBLIC_URL only (never a request's Host). "" while it is unset."""
    base = growth.link_base()
    return hosts.root("orbyt", base) if base else ""


def ready() -> bool:
    """Publishing and contact are open only while every email can be sent,
    with a manage link to the site's own public address."""
    return bool(config.get().smtp_host and sender() and link_base())


def problems() -> list:
    """For the console: what keeps publishing closed, in plain words."""
    out = []
    if not (config.get().smtp_host and sender()):
        out.append("Email isn't set up: set MTRX_SMTP_HOST (and its login) and MTRX_ALERT_FROM or "
                   "MTRX_ALERT_EMAIL. Each builder gets their private manage link by email.")
    if not growth.link_base():
        out.append(growth.NO_LINK_BASE)
    return out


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
    if field in ("name", "builder", "contact_name", "organisation", "audience", "line") and "://" in value:
        raise Refused(f"Please leave links out of {LABELS[field]}.", field)
    return value


def mostly_links(*texts: str) -> bool:
    """The same rule as Orbyt's messages (vortex.mostly_links)."""
    words = " ".join(t for t in texts if t)
    links = _LINK.findall(words)
    if not links:
        return False
    if len(links) > 5:
        return True
    letters = len(re.sub(r"\s", "", words))
    return letters > 0 and sum(len(link) for link in links) / letters > 0.5


def clean_link(value) -> str:
    """An optional link: "" or a plain https address to a named host. No
    login in it, no IP address, no port, nothing that isn't printable."""
    if value is None or value == "":
        return ""
    if not isinstance(value, str):
        raise Refused(BAD_LINK, "link")
    value = value.strip()
    if not value:
        return ""
    if len(value) > LIMITS["link"]:
        raise Refused(f"Please keep {LABELS['link']} to {LIMITS['link']:,} characters.", "link")
    if any(c.isspace() or not c.isprintable() or ord(c) > 126 for c in value) or any(c in value for c in "<>\"'\\`"):
        raise Refused(BAD_LINK, "link")
    try:
        parts = urlsplit(value)
        port = parts.port
    except ValueError:
        raise Refused(BAD_LINK, "link") from None
    host = (parts.hostname or "").lower()
    if (parts.scheme.lower() != "https" or not host or parts.username is not None or parts.password is not None
            or "@" in parts.netloc or port is not None or not _HOST.fullmatch(host)):
        raise Refused(BAD_LINK, "link")
    return value


def _choice(value, allowed: dict, why: str, field: str) -> str:
    if not isinstance(value, str) or value not in allowed:
        raise Refused(why, field)
    return value


def _looking(value) -> str:
    why = "Choose what you're looking for: investors, a co-founder, partners or feedback."
    if not isinstance(value, list) or not value or len(value) > len(LOOKING) \
            or any(not isinstance(v, str) or v not in LOOKING for v in value) or len(set(value)) != len(value):
        raise Refused(why, "looking")
    return ",".join(k for k in LOOKING if k in value)


def read_listing(body: dict, ticks: bool = True) -> dict:
    """The listing's fields, checked. `ticks`: the three required ticks
    (publishing; an edit has already given them)."""
    if ticks:
        if body.get("adult") is not True:
            raise Refused(ADULT, "adult")
        if body.get("rights") is not True:
            raise Refused(RIGHTS, "rights")
        if body.get("public_ok") is not True:
            raise Refused(PUBLIC_OK, "public_ok")
    row = {}
    for field in ("name", "line", "audience", "description", "builder"):
        row[field] = _text(body.get(field), field, required=True)
    row["stage"] = _choice(body.get("stage"), STAGES, "Choose the stage: idea, prototype or launched.", "stage")
    row["looking"] = _looking(body.get("looking"))
    row["link"] = clean_link(body.get("link"))
    for field in ("name", "line", "audience", "description", "builder"):
        if _EMAIL_ANYWHERE.search(row[field]):
            raise Refused(NO_EMAIL_IN_TEXT, field)
    if mostly_links(row["description"], row["line"]):
        raise Refused(LINKY, "description")
    return row


def _email(value) -> str:
    email = _text(value, "email", required=True)
    if not _EMAIL.fullmatch(email):
        raise Refused("That email address doesn't look right. Please check it.", "email")
    return email


# ---------------------------------------------------------------- tokens

def _new_token(conn, listing_id: str, now: float) -> str:
    token = secrets.token_urlsafe(32)
    conn.execute("INSERT INTO showcase_tokens (token_hash, listing_id, created_at) VALUES (?, ?, ?)",
                 (_hash(token), listing_id, now))
    # Only the newest few stay valid.
    conn.execute("DELETE FROM showcase_tokens WHERE listing_id = ? AND token_hash NOT IN "
                 "(SELECT token_hash FROM showcase_tokens WHERE listing_id = ? ORDER BY created_at DESC LIMIT ?)",
                 (listing_id, listing_id, KEEP_TOKENS_PER_LISTING))
    return token


def manage_link(listing_id: str, token: str) -> str:
    # The id and token go after "#", which browsers never send to a server,
    # so they are in no request line or server log.
    return f"{link_base()}/manage#{listing_id}.{token}"


def public_link(listing_id: str) -> str:
    """A listing's own public address, to share with investors."""
    base = link_base()
    return f"{base}/#p-{listing_id}" if hosts.on() else f"{base}#p-{listing_id}"


def _owned(conn, listing_id, token):
    """The listing this manage link is for, or None."""
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)
            and isinstance(token, str) and _TOKEN.fullmatch(token)):
        return None
    return conn.execute("SELECT l.* FROM showcase_listings l JOIN showcase_tokens t ON t.listing_id = l.id "
                        "WHERE l.id = ? AND t.token_hash = ?", (listing_id, _hash(token))).fetchone()


# ---------------------------------------------------------------- email

def _clean_for_email(text: str) -> str:
    text = _EMAIL_ANYWHERE.sub("[email]", text)
    return text[:80] + ("…" if len(text) > 80 else "")


def _foot() -> str:
    return (f"{PROMISE_KEEP}\n{PROMISE_MONEY}\n\n"
            "If you didn't make this listing, ignore this email, or use the link above to delete it.\n\n"
            "- MTRX Horizyn\n")


def received_email(row: dict, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    return (f"Orbyt: your listing \"{name}\" is waiting for a quick check",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"Thanks for showing \"{name}\" on Orbyt. It's waiting for a quick check, and it goes public\n"
            "once it's approved. We'll email you then.\n\n"
            f"Your private manage link (keep it to yourself: anyone with it can change your listing):\n{link}\n\n"
            "Use it any time to edit, hide or delete the listing, or to turn messages off. Editing the public\n"
            "text sends it back for a quick check.\n\n" + _foot())


def approved_email(row, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    return (f"Orbyt: \"{name}\" is now public",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"\"{name}\" is now public on Orbyt: {public_link(row['id'])}\n\n"
            "When someone uses Contact the builder, their message comes to this email address. Reply to it\n"
            "to answer them directly: MTRX Horizyn doesn't see your replies, and your email address is never\n"
            "shown on the site.\n\n"
            f"Your private manage link:\n{link}\n\n" + _foot())


def rejected_email(row, link: str) -> tuple[str, str]:
    name = _clean_for_email(row["name"])
    return (f"Orbyt: \"{name}\" wasn't approved",
            f"Hi {_clean_for_email(row['builder'])},\n\n"
            f"\"{name}\" wasn't approved for the Orbyt showcase as it is. Common reasons: it isn't a\n"
            "project of your own, it shares something private, or it reads as an offer of shares or\n"
            "an investment.\n\n"
            f"You can edit it and send it for another check, or delete it, with your manage link:\n{link}\n\n"
            "It's deleted by itself after " f"{REJECTED_DAYS} days if it isn't changed.\n\n" + _foot())


def relay_email(listing, contact: dict) -> tuple[str, str]:
    """The message to the builder. The sender's email is in Reply-To, and
    in the words, so the builder knows who they're answering."""
    who = contact["contact_name"] + (f" ({contact['organisation']})" if contact["organisation"] else "")
    return (f"Orbyt: a message about \"{_clean_for_email(listing['name'])}\" from {_clean_for_email(contact['contact_name'])}",
            f"Someone used Contact the builder on your Orbyt listing \"{listing['name']}\".\n\n"
            f"From: {who}\nThey say they're: {ROLES[contact['role']]}\nTheir email: {contact['email']}\n\n"
            f"{contact['message']}\n\n"
            "----\n"
            "Reply to this email to answer them: your reply goes to their address, and they'll see yours\n"
            "then. MTRX Horizyn doesn't see replies and isn't part of any deal. Be careful with anyone\n"
            "who asks for money, passwords or ID, and get proper advice before agreeing anything.\n"
            "To stop messages, use the manage link from your Orbyt emails.\n\n- MTRX Horizyn\n")


def _mail(subject: str, body: str, to: str, headers: dict | None = None) -> bool:
    """Send one email to a builder now. Never logs the address or words."""
    try:
        if headers:
            return bool(health.send_email(subject, body, to=to, sender=sender(), headers=headers))
        return bool(health.send_email(subject, body, to=to, sender=sender()))
    except Exception as exc:  # its kind only: an SMTP error can quote an address
        LOG.warning("Orbyt showcase email not sent: %s", type(exc).__name__)
        return False


def _tell_owner(what: str, name: str, wait: bool = False):
    """A short notice to the owner: the project's name only, never who."""
    s = config.get()
    if not (s.alert_email and s.smtp_host):
        return None
    with db.connect() as conn:
        (today,) = conn.execute("SELECT COUNT(*) FROM showcase_listings WHERE updated_at > ?",
                                (time.time() - 86400,)).fetchone()
    if today > NOTICES_PER_DAY:
        return None
    subject = f"MTRX Horizyn: an Orbyt listing to check ({what})"
    body = (f"An Orbyt showcase listing is waiting for you to check.\n\n"
            f"{what.capitalize()}: {_clean_for_email(name)}\n\n"
            "Approve or reject it in the console's Orbyt section. The builder's details are kept there\n"
            "only, not in this email.\n\n- MTRX Horizyn\n")

    def send():
        try:
            health.send_email(subject, body)
        except Exception as exc:
            LOG.warning("Orbyt showcase notice not sent: %s", type(exc).__name__)

    thread = threading.Thread(target=send, daemon=True)
    thread.start()
    if wait:
        thread.join(timeout=30)
    return thread


# ---------------------------------------------------------------- publishing

def _allow(kind: str, who: str) -> bool:
    most, window = RATES[kind]
    return growth.allow(kind, who, most, window)


def publish(who: str, body: dict) -> tuple[int, dict]:
    """A new listing, pending. Returns (status, JSON). The builder's email
    is never in the answer, a log or the owner's notice."""
    if not ready():
        return 503, {"error": CLOSED}
    if body.get(TRAP):
        return 200, {"ok": True, "message": RECEIVED}
    try:
        row = read_listing(body)
        row["email"] = _email(body.get("email"))
    except Refused as why:
        return 400, {"error": str(why), "field": why.field}
    if not (growth.under("showcase_publish", who, *RATES["showcase_publish"])
            and growth.under("showcase_publish_day", who, *RATES["showcase_publish_day"])):
        return 429, {"error": BUSY}
    _allow("showcase_publish", who)
    _allow("showcase_publish_day", who)
    # 1.42.1: sent twice (a double press, or again later): one listing, not
    # two. The same name from the same email, still waiting, is the one
    # already there; no second listing and no second email.
    with db.connect() as conn:
        twice = conn.execute(
            "SELECT 1 FROM showcase_listings WHERE status = 'pending' "
            "AND lower(trim(email)) = lower(?) AND lower(trim(name)) = lower(?) LIMIT 1",
            (row["email"].strip(), row["name"].strip())).fetchone()
    if twice:
        return 200, {"ok": True, "duplicate": True, "message": ALREADY_WAITING}
    now = time.time()
    listing_id = secrets.token_urlsafe(9)
    with db.connect() as conn:
        conn.execute(
            "INSERT INTO showcase_listings (id, status, name, line, audience, description, stage, looking, link, "
            "builder, email, contact_on, hidden, created_at, updated_at) "
            "VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)",
            (listing_id, row["name"], row["line"], row["audience"], row["description"], row["stage"],
             row["looking"], row["link"], row["builder"], row["email"], now, now))
        token = _new_token(conn, listing_id, now)
    subject, text = received_email({**row, "id": listing_id}, manage_link(listing_id, token))
    if not _mail(subject, text, row["email"]):
        # No manage link reached the builder: nothing is kept that nobody can manage.
        delete(listing_id)
        return 502, {"error": MAIL_FAILED}
    db.log("Orbyt listing received", "waiting for a check")
    _tell_owner("new", row["name"])
    return 200, {"ok": True, "message": RECEIVED}


def delete(listing_id: str) -> bool:
    with db.connect() as conn:
        gone = conn.execute("DELETE FROM showcase_listings WHERE id = ?", (listing_id,)).rowcount > 0
        conn.execute("DELETE FROM showcase_tokens WHERE listing_id = ?", (listing_id,))
        conn.execute("DELETE FROM showcase_contacts WHERE listing_id = ?", (listing_id,))
    return gone


# ---------------------------------------------------------------- what anyone sees

def _shown(r) -> dict:
    """A listing as a page may show it: never the email."""
    return {
        "id": r["id"], "name": r["name"], "line": r["line"], "audience": r["audience"],
        "description": r["description"], "stage": r["stage"], "stage_name": STAGES.get(r["stage"], ""),
        "looking": [k for k in r["looking"].split(",") if k in LOOKING],
        "looking_names": [LOOKING[k] for k in r["looking"].split(",") if k in LOOKING],
        "link": r["link"], "builder": r["builder"], "contact": bool(r["contact_on"]),
    }


def public() -> list:
    """The approved listings their builders haven't hidden, newest first."""
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM showcase_listings WHERE status = 'approved' AND hidden = 0 "
                            "ORDER BY approved_at DESC, created_at DESC LIMIT ?", (SHOWN,)).fetchall()
    return [_shown(r) for r in rows]


# ---------------------------------------------------------------- contact

def read_contact(body: dict) -> dict:
    out = {"contact_name": _text(body.get("name"), "contact_name", required=True),
           "organisation": _text(body.get("organisation"), "organisation", required=False),
           "email": _email(body.get("email")),
           "role": _choice(body.get("role"), ROLES, "Choose whether you're an investor, a partner or other.", "role"),
           "message": _text(body.get("message"), "message", required=True)}
    if mostly_links(out["message"]):
        raise Refused(LINKY, "message")
    return out


def contact(who: str, body: dict) -> tuple[int, dict]:
    """Relay one message to a builder by email, Reply-To the sender. The
    builder's email is never in the answer."""
    if not ready():
        return 503, {"error": CONTACT_CLOSED}
    if body.get(TRAP):
        return 200, {"ok": True, "message": CONTACT_SENT}
    listing_id = body.get("listing")
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)):
        return 404, {"error": GONE}
    try:
        message = read_contact(body)
    except Refused as why:
        # The form's own name for the sender's name.
        return 400, {"error": str(why), "field": "name" if why.field == "contact_name" else why.field}
    now = time.time()
    with db.connect() as conn:
        listing = conn.execute("SELECT * FROM showcase_listings WHERE id = ? AND status = 'approved' AND hidden = 0",
                               (listing_id,)).fetchone()
        if listing is None:
            return 404, {"error": GONE}
        if not listing["contact_on"]:
            return 409, {"error": CONTACT_OFF}
        (today,) = conn.execute("SELECT COUNT(*) FROM showcase_contacts WHERE listing_id = ? AND at > ?",
                                (listing_id, now - 86400)).fetchone()
    if today >= CONTACTS_PER_LISTING_DAY:
        return 429, {"error": "This builder has had a lot of messages today. Please try again tomorrow."}
    if not (growth.under("showcase_contact", who, *RATES["showcase_contact"])
            and growth.under("showcase_contact_day", who, *RATES["showcase_contact_day"])):
        return 429, {"error": BUSY}
    _allow("showcase_contact", who)
    _allow("showcase_contact_day", who)
    subject, text = relay_email(listing, message)
    if not _mail(subject, text, listing["email"], {"Reply-To": message["email"]}):
        return 502, {"error": RELAY_FAILED}
    with db.connect() as conn:
        conn.execute("INSERT INTO showcase_contacts (listing_id, at, role) VALUES (?, ?, ?)",
                     (listing_id, now, message["role"]))
    return 200, {"ok": True, "message": CONTACT_SENT}


# ---------------------------------------------------------------- the builder's manage link

def _mine(r) -> dict:
    return {**_shown(r), "status": r["status"], "hidden": bool(r["hidden"]),
            "looking": [k for k in r["looking"].split(",") if k in LOOKING]}


def manage(who: str, body: dict) -> tuple[int, dict]:
    """Everything the manage page does, by `action`: "load", "save",
    "hide", "show", "contact-on", "contact-off", "delete". The id and token
    from the link prove it may. Returns (status, JSON)."""
    if not _allow("showcase_manage", who):
        return 429, {"error": BUSY}
    if not growth.under("showcase_manage_bad", who, *RATES["showcase_manage_bad"]):
        return 429, {"error": BUSY}
    listing_id, token, action = body.get("id"), body.get("token"), body.get("action")
    if action not in ("load", "save", "hide", "show", "contact-on", "contact-off", "delete"):
        return 400, {"error": "That isn't something this page can do."}
    with db.connect() as conn:
        row = _owned(conn, listing_id, token)
    if row is None:
        _allow("showcase_manage_bad", who)
        return 404, {"error": WRONG_LINK}
    now = time.time()
    message = ""
    if action == "delete":
        delete(row["id"])
        db.log("Orbyt listing deleted", "by its builder")
        return 200, {"ok": True, "deleted": True, "message": "Deleted. Your listing is gone from Orbyt."}
    if action == "save":
        try:
            new = read_listing(body, ticks=False)
        except Refused as why:
            return 400, {"error": str(why), "field": why.field}
        changed = any(new[f] != row[f] for f in PUBLIC)
        if not changed:
            message = "Nothing changed."
        else:
            with db.connect() as conn:
                conn.execute(
                    "UPDATE showcase_listings SET name = ?, line = ?, audience = ?, description = ?, stage = ?, "
                    "looking = ?, link = ?, builder = ?, status = 'pending', updated_at = ? WHERE id = ?",
                    (new["name"], new["line"], new["audience"], new["description"], new["stage"],
                     new["looking"], new["link"], new["builder"], now, row["id"]))
            _tell_owner("edited", new["name"])
            message = "Saved. Your changes are waiting for a quick check, and the listing is off Orbyt until then."
    else:
        column, value, message = {
            "hide": ("hidden", 1, "Hidden. Nobody sees it on Orbyt until you show it again."),
            "show": ("hidden", 0, "Shown again."),
            "contact-on": ("contact_on", 1, "Messages are on."),
            "contact-off": ("contact_on", 0, "Messages are off. Nobody can contact you through Orbyt."),
            "load": (None, None, ""),
        }[action]
        sql = {"hidden": "UPDATE showcase_listings SET hidden = ?, hidden_at = ? WHERE id = ?",
               "contact_on": "UPDATE showcase_listings SET contact_on = ? WHERE id = ?"}.get(column)
        if sql:
            params = (value, now if value else None, row["id"]) if column == "hidden" else (value, row["id"])
            with db.connect() as conn:
                conn.execute(sql, params)
    with db.connect() as conn:
        row = conn.execute("SELECT * FROM showcase_listings WHERE id = ?", (row["id"],)).fetchone()
    return 200, {"ok": True, "listing": _mine(row), "message": message}


# ---------------------------------------------------------------- the console

def pending_count() -> int:
    with db.connect() as conn:
        (n,) = conn.execute("SELECT COUNT(*) FROM showcase_listings WHERE status = 'pending'").fetchone()
    return n


def console() -> dict:
    """Every listing for the owner, waiting ones first. The email is shown
    here (the owner may need to write to a builder), never in a notice."""
    with db.connect() as conn:
        rows = conn.execute("SELECT * FROM showcase_listings ORDER BY status = 'pending' DESC, updated_at DESC "
                            "LIMIT 500").fetchall()
        counts = dict(conn.execute("SELECT listing_id, COUNT(*) FROM showcase_contacts GROUP BY listing_id"))
    return {"listings": [{**_mine(r), "email": r["email"], "created_at": r["created_at"],
                          "updated_at": r["updated_at"], "messages": counts.get(r["id"], 0)} for r in rows],
            "pending": sum(1 for r in rows if r["status"] == "pending"),
            "ready": ready(), "problems": problems(),
            "keep": {"contact_days": CONTACT_DAYS, "rejected_days": REJECTED_DAYS, "hidden_days": HIDDEN_DAYS}}


ACTIONS = ("approve", "reject", "remove")


def act(listing_id: str, action: str) -> tuple[bool, str]:
    """Approve, reject or remove one listing. (done, a note for the owner)."""
    if not (isinstance(listing_id, str) and _ID.fullmatch(listing_id)) or action not in ACTIONS:
        return False, ""
    if action == "remove":
        return delete(listing_id), ""
    now = time.time()
    with db.connect() as conn:
        status = "approved" if action == "approve" else "rejected"
        changed = conn.execute("UPDATE showcase_listings SET status = ?, decided_at = ?, "
                               "approved_at = CASE WHEN ? = 'approved' THEN ? ELSE approved_at END WHERE id = ?",
                               (status, now, status, now, listing_id)).rowcount
        if not changed:
            return False, ""
        row = conn.execute("SELECT * FROM showcase_listings WHERE id = ?", (listing_id,)).fetchone()
        token = _new_token(conn, listing_id, now)
    note = ""
    if ready():
        subject, text = (approved_email if action == "approve" else rejected_email)(row, manage_link(listing_id, token))
        if not _mail(subject, text, row["email"]):
            note = "The email to the builder didn't send; the listing changed anyway."
    return True, note


# ---------------------------------------------------------------- upkeep

def forget_old(now: float | None = None):
    """Run by the upkeep loop: contact records after CONTACT_DAYS, rejected
    listings after REJECTED_DAYS, hidden ones after HIDDEN_DAYS."""
    now = time.time() if now is None else now
    with db.connect() as conn:
        conn.execute("DELETE FROM showcase_contacts WHERE at < ?", (now - CONTACT_DAYS * 86400,))
        old = [r[0] for r in conn.execute(
            "SELECT id FROM showcase_listings WHERE (status = 'rejected' AND COALESCE(decided_at, updated_at) < ?) "
            "OR (hidden = 1 AND COALESCE(hidden_at, updated_at) < ?)",
            (now - REJECTED_DAYS * 86400, now - HIDDEN_DAYS * 86400))]
    for listing_id in old:
        delete(listing_id)
