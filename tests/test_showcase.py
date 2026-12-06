"""The Orbyt showcase (1.31.0, horizon/showcase.py).

A builder shows their own Genesis project on Orbyt and keeps 100% of it;
investors and partners contact the builder directly, through the site,
without ever seeing the builder's email. These check that publishing is
closed while email isn't set up, every field is checked on the server (the
18+, rights and "it's public" ticks included), a listing waits for the owner
before it is public, editing its public text sends it back, the private
manage link works only with its own token (kept hashed), messages are
relayed by email with Reply-To and never reveal the builder's email, abuse
is held back, the owner can moderate in the console, old records go, and the
pages say the plain promises.

No real email is sent: health.send_email is replaced here.
"""

import json
import re
import shutil
import sqlite3
import subprocess
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.test_lock import ORIGIN, client, make_client, owner  # noqa: F401

ROOT = Path(__file__).resolve().parent.parent
BUILDER = "builder.private@example.com"
SITE = "https://mtrxhorizyn.example"

LISTING = {"name": "Kettle Club", "line": "Shared kettles for office floors",
           "audience": "Small offices", "description": "We have a prototype.\nPeople like it.",
           "stage": "prototype", "looking": ["partners", "investors"], "link": "https://kettleclub.example/about",
           "builder": "Ada B", "email": BUILDER, "adult": True, "rights": True, "public_ok": True}
CONTACT = {"name": "Sam Investor", "organisation": "Example Ventures", "email": "sam@example.com",
           "role": "investor", "message": "I'd like to hear more about Kettle Club."}


@pytest.fixture
def mail(monkeypatch):
    """Email set up, with every email kept here instead of sent."""
    from horizon import health
    sent = []
    monkeypatch.setenv("MTRX_SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("MTRX_ALERT_EMAIL", "owner@example.com")
    monkeypatch.setenv("MTRX_PUBLIC_URL", SITE)
    monkeypatch.delenv("MTRX_APP_SUBDOMAINS", raising=False)

    def send(subject, body, to="", sender="", headers=None):
        sent.append({"subject": subject, "body": body, "to": to, "sender": sender, "headers": headers or {}})
        return True
    monkeypatch.setattr(health, "send_email", send)
    return sent


@pytest.fixture
def no_mail(monkeypatch):
    from horizon import health
    for name in ("MTRX_SMTP_HOST", "MTRX_ALERT_EMAIL", "MTRX_ALERT_FROM", "MTRX_SMTP_USER"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("MTRX_PUBLIC_URL", SITE)
    sent = []
    monkeypatch.setattr(health, "send_email", lambda *a, **k: sent.append(a) or True)
    return sent


def publish(client, body=None, headers=None, **change):
    data = {**LISTING, **(body or {}), **change}
    return client.post("/api/showcase/publish", json=data, headers={**ORIGIN, **(headers or {})})


def to_builder(mail):
    return [m for m in mail if m["to"] == BUILDER]


def manage_link(message) -> tuple[str, str]:
    found = re.search(r"/manage#([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)", message["body"])
    assert found, message["body"]
    return found.group(1), found.group(2)


def listings():
    from horizon import db
    with db.connect() as conn:
        return [dict(r) for r in conn.execute("SELECT * FROM showcase_listings ORDER BY created_at")]


def published(client, mail, **change):
    """A listing sent and waiting. Returns (id, token)."""
    answer = publish(client, **change)
    assert answer.status_code == 200, answer.text
    return manage_link(to_builder(mail)[-1])


def approve(listing_id):
    from horizon import showcase
    done, _ = showcase.act(listing_id, "approve")
    assert done


def manage(client, listing_id, token, action, **extra):
    return client.post("/api/showcase/manage", json={"id": listing_id, "token": token, "action": action, **extra},
                       headers=ORIGIN)


def contact(client, listing_id, headers=None, **change):
    return client.post("/api/showcase/contact", json={**CONTACT, "listing": listing_id, **change},
                       headers={**ORIGIN, **(headers or {})})


def flat(html: str) -> str:
    return " ".join(html.split()).replace("&#39;", "'").replace("&#34;", '"')


# ---------------------------------------------------------------- closed without email

def test_publishing_is_closed_while_email_isnt_set_up(client, no_mail):
    page = flat(client.get("/orbyt").text)
    # 1.37.0: public words (the console says why), and no "browse the
    # projects" while there are none.
    assert "Publishing opens soon." in page and "email isn't set up" not in page
    assert "You can still browse the projects" not in page
    assert 'id="sc-publish"' not in page and 'id="sc-closed"' in page
    answer = publish(client)
    assert answer.status_code == 503 and "Publishing opens soon" in answer.json()["error"]
    assert listings() == [] and no_mail == []
    assert contact(client, "abcdefghijkl").status_code == 503


def test_publishing_stays_closed_without_the_sites_public_address(client, mail, monkeypatch):
    # The manage link must come from MTRX_PUBLIC_URL, never a request's Host.
    monkeypatch.delenv("MTRX_PUBLIC_URL", raising=False)
    assert publish(client).status_code == 503
    assert 'id="sc-publish"' not in client.get("/orbyt").text
    assert listings() == []


def test_the_console_says_why_publishing_is_closed(client, no_mail):
    owner(client)
    data = client.get("/api/console/showcase").json()
    assert data["ready"] is False and any("Email isn't set up" in p for p in data["problems"])


# ---------------------------------------------------------------- checking every field

@pytest.mark.parametrize("change, field", [
    ({"name": ""}, "name"),
    ({"name": "x" * 61}, "name"),
    ({"name": "See https://evil.example"}, "name"),
    ({"line": ""}, "line"),
    ({"line": "x" * 141}, "line"),
    ({"audience": ""}, "audience"),
    ({"description": ""}, "description"),
    ({"description": "x" * 1201}, "description"),
    ({"description": "Write to me at someone@example.com"}, "description"),
    ({"builder": ""}, "builder"),
    ({"builder": "x" * 61}, "builder"),
    ({"stage": "unicorn"}, "stage"),
    ({"stage": ""}, "stage"),
    ({"looking": []}, "looking"),
    ({"looking": ["money"]}, "looking"),
    ({"looking": ["partners", "partners"]}, "looking"),
    ({"looking": "partners"}, "looking"),
    ({"link": "http://kettleclub.example"}, "link"),
    ({"link": "javascript:alert(1)"}, "link"),
    ({"link": "https://user:pass@kettleclub.example"}, "link"),
    ({"link": "https://192.168.1.1/"}, "link"),
    ({"link": "https://localhost/"}, "link"),
    ({"link": "https://kettleclub.example:8443/"}, "link"),
    ({"link": "https://paw board.example"}, "link"),
    ({"link": "https://kettleclub.example/\"onmouseover=x"}, "link"),
    ({"link": "https://" + "a" * 200 + ".example"}, "link"),
    ({"email": ""}, "email"),
    ({"email": "not-an-email"}, "email"),
    ({"email": "a@b"}, "email"),
    ({"email": "ada@example.com\nBcc: x@example.com"}, "email"),
    ({"name": 5}, "name"),
])
def test_bad_fields_are_refused_and_nothing_is_kept(client, mail, change, field):
    answer = publish(client, **change)
    assert answer.status_code == 400, (change, answer.text)
    assert answer.json()["field"] == field
    assert listings() == [] and mail == []


@pytest.mark.parametrize("tick", ["adult", "rights", "public_ok"])
@pytest.mark.parametrize("value", [False, None, "true", 1])
def test_the_three_ticks_are_required_and_must_be_true(client, mail, tick, value):
    answer = publish(client, **{tick: value})
    assert answer.status_code == 400 and answer.json()["field"] == tick
    assert listings() == []


def test_under_18s_are_told_plainly_to_ask_a_parent_or_guardian(client, mail):
    error = publish(client, adult=False).json()["error"]
    assert "18 or over" in error and "ask a parent or guardian to publish it for you" in error
    page = flat(client.get("/orbyt").text)
    assert "You need to be 18 or over to publish, because investors and strangers can contact you." in page
    assert "If you're under 18, ask a parent or guardian to publish it for you." in page
    for tick in ("I'm 18 or over", "This is my own idea and I have the right to share it",
                 "I haven't included anything confidential: I know this is public"):
        assert tick in page


def test_a_listing_that_is_mostly_links_is_refused(client, mail):
    links = " ".join(f"https://spam{i}.example" for i in range(6))
    answer = publish(client, description=links)
    assert answer.status_code == 400 and "mostly links" in answer.json()["error"]


def test_text_is_tidied_and_a_good_link_is_kept(client, mail):
    publish(client, name="  Kettle\u200b   Club ", description="One.\r\n\r\n\r\n\r\nTwo.  ")
    row = listings()[0]
    assert row["name"] == "Kettle Club" and row["description"] == "One.\n\nTwo."
    assert row["link"] == LISTING["link"] and row["looking"] == "investors,partners"


def test_publishing_is_same_site_only_and_within_the_body_limit(client, mail):
    assert client.post("/api/showcase/publish", json=LISTING).status_code == 403
    assert client.post("/api/showcase/publish", json=LISTING, headers={"Origin": "https://evil.example"}).status_code == 403
    huge = {**LISTING, "description": "x" * 20000}
    answer = client.post("/api/showcase/publish", content=json.dumps(huge), headers={**ORIGIN, "Content-Type": "application/json"})
    assert answer.status_code == 400 and listings() == []


def test_the_honeypot_is_answered_kindly_and_kept_nowhere(client, mail):
    answer = publish(client, website="https://bot.example")
    assert answer.status_code == 200 and answer.json()["ok"] is True
    assert listings() == [] and mail == []


def test_publishing_is_limited_per_address(client, mail):
    # 1.42.1: three different projects (the same one again is "already waiting").
    for n in range(3):
        assert publish(client, name=f"Kettle Club {n}").status_code == 200
    assert publish(client, name="Kettle Club 3").status_code == 429
    assert len(listings()) == 3


def test_the_same_project_sent_twice_from_the_same_email_is_one_listing(client, mail):
    """1.42.1 (round-21 review): the same body published twice made two
    pending listings and two manage-link emails. While the first is
    waiting, the same name from the same email (any case, any spaces around
    it) is said to be waiting already: no second listing and no second
    email. Another name, or the same name from someone else, is a listing of
    its own, and once the first is approved the name can be sent again."""
    first = publish(client)
    assert first.status_code == 200 and not first.json().get("duplicate"), first.text
    emails = len(mail)
    again = publish(client)
    assert again.status_code == 200, again.text
    assert again.json()["duplicate"] is True and "already waiting" in again.json()["message"], again.json()
    assert len(listings()) == 1 and len(mail) == emails
    spaced = publish(client, name="  kettle CLUB ", email="  " + BUILDER.upper())
    assert spaced.status_code == 200 and spaced.json()["duplicate"] is True, spaced.text
    assert BUILDER not in spaced.text and BUILDER.upper() not in spaced.text
    assert len(listings()) == 1 and len(mail) == emails
    # Someone else, or another project: listings of their own (3 a visitor an hour, so the count starts again).
    from horizon import db

    def fresh(**change):
        with db.connect() as conn:
            conn.execute("DELETE FROM attempts WHERE kind LIKE 'showcase_publish%'")
        answer = publish(client, **change)
        assert answer.status_code == 200, answer.text
        return answer.json()
    assert not fresh(email="someone.else@example.com").get("duplicate")
    assert not fresh(name="Kettle Club Two").get("duplicate")
    assert len(listings()) == 3
    # Approved, the first isn't waiting any more: the same name again is a new listing (the check decides).
    mine = [r for r in listings() if r["email"] == BUILDER and r["name"] == "Kettle Club"][0]
    approve(mine["id"])
    assert not fresh().get("duplicate")
    assert len(listings()) == 4


def test_if_the_manage_link_cant_be_emailed_nothing_is_published(client, mail, monkeypatch):
    from horizon import health

    def broken(*args, **kwargs):
        raise ConnectionError("smtp said no to builder.private@example.com")
    monkeypatch.setattr(health, "send_email", broken)
    answer = publish(client)
    assert answer.status_code == 502 and "nothing was published" in answer.json()["error"]
    assert listings() == []
    from horizon import db
    with db.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM showcase_tokens").fetchone()[0] == 0


# ---------------------------------------------------------------- pending, then approved, then public

def test_a_new_listing_waits_and_the_builder_gets_a_private_link(client, mail, caplog):
    caplog.set_level("INFO")
    answer = publish(client)
    assert answer.status_code == 200
    assert BUILDER not in answer.text and "quick check" in answer.json()["message"]
    row = listings()[0]
    assert row["status"] == "pending" and row["email"] == BUILDER
    # Not public yet.
    assert "Kettle Club" not in client.get("/orbyt").text
    # The builder's email: the manage link, on the site's own public address, after "#".
    (received,) = to_builder(mail)
    assert received["subject"] == 'Orbyt: your listing "Kettle Club" is waiting for a quick check'
    assert f"{SITE}/orbyt/manage#{row['id']}." in received["body"]
    assert "You keep 100% of your idea." in received["body"] and "No money moves through Orbyt." in received["body"]
    # The owner's notice names the project only.
    from tests.test_genesis_pro import wait_for
    assert wait_for(lambda: any(m["to"] == "" for m in mail))
    notice = next(m for m in mail if m["to"] == "")
    assert "Kettle Club" in notice["body"] and BUILDER not in notice["body"] + notice["subject"]
    assert "Ada" not in notice["body"]
    # Never in a log or the activity list.
    assert BUILDER not in caplog.text
    from horizon import db
    with db.connect() as conn:
        assert BUILDER not in json.dumps([dict(r) for r in conn.execute("SELECT * FROM activity")])


def test_the_manage_token_is_kept_only_as_a_hash(client, mail, tmp_path):
    listing_id, token = published(client, mail)
    from horizon import config
    raw = Path(config.get().db_path).read_bytes()
    assert token.encode() not in raw
    with sqlite3.connect(config.get().db_path) as conn:
        hashes = [r[0] for r in conn.execute("SELECT token_hash FROM showcase_tokens WHERE listing_id = ?", (listing_id,))]
    import hashlib
    assert hashlib.sha256(token.encode()).hexdigest() in hashes


def test_approving_makes_it_public_without_the_builders_email(client, mail):
    listing_id, first_token = published(client, mail)
    approve(listing_id)
    page = client.get("/orbyt").text
    card = page.split(f'id="p-{listing_id}"', 1)[1].split("</li>\n      \n", 1)[0]
    for words in ("Kettle Club", "Shared kettles for office floors", "Prototype", "Partners", "Investors",
                  "Ada B", 'href="https://kettleclub.example/about"', "Small offices", "Contact the builder"):
        assert words in card, words
    assert 'rel="nofollow ugc noopener noreferrer"' in card
    assert BUILDER not in page and "builder.private" not in page
    # The builder is told, with a fresh manage link; the first one still works.
    approved = to_builder(mail)[-1]
    assert approved["subject"] == 'Orbyt: "Kettle Club" is now public'
    assert f"{SITE}/orbyt#p-{listing_id}" in approved["body"]
    _, second_token = manage_link(approved)
    assert second_token != first_token
    for token in (first_token, second_token):
        assert manage(client, listing_id, token, "load").json()["listing"]["status"] == "approved"


def test_rejected_and_pending_listings_are_never_public(client, mail):
    from horizon import showcase
    listing_id, _ = published(client, mail)
    assert showcase.public() == []
    showcase.act(listing_id, "reject")
    assert showcase.public() == [] and "Kettle Club" not in client.get("/orbyt").text
    assert "wasn't approved" in to_builder(mail)[-1]["subject"]


def test_listing_words_are_placed_as_text_never_as_html(client, mail):
    listing_id, _ = published(client, mail, name="<script>alert(1)</script>", description="<img src=x onerror=y>")
    approve(listing_id)
    page = client.get("/orbyt").text
    assert "<script>alert(1)</script>" not in page and "<img src=x" not in page
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in page


def test_the_filters_and_an_empty_state_are_on_the_page(client, mail):
    page = flat(client.get("/orbyt").text)
    assert "No projects here yet." in page and 'id="sc-looking"' not in page
    # 1.39.0: with nothing to browse, "Show your project" is said twice on
    # screen (the hero's button and the path card), not four times.
    empty = page.split('class="sc-empty panel"')[1].split("</div>")[0]
    assert "Show your project" not in empty and 'href="#show">Be the first to show it</a>' in empty
    shown = page.split('id="v-show"')[0]
    shown = re.sub(r"<details.*?</details>", "", shown, flags=re.S)
    assert shown.count("Show your project") == 2, shown.count("Show your project")
    listing_id, _ = published(client, mail)
    approve(listing_id)
    page = client.get("/orbyt").text
    assert 'id="sc-looking"' in page and 'id="sc-stage"' in page
    assert 'data-stage="prototype" data-looking="investors partners"' in page
    for key in ("investors", "cofounder", "partners", "feedback", "idea", "prototype", "launched"):
        assert f'<option value="{key}">' in page


# ---------------------------------------------------------------- the manage link

def test_a_wrong_or_borrowed_token_is_refused(client, mail):
    first_id, first_token = published(client, mail)
    second_id, second_token = published(client, mail, name="Second")
    assert manage(client, first_id, first_token, "load").status_code == 200
    for listing_id, token in ((first_id, second_token), (second_id, first_token), (first_id, "x" * 43),
                              (first_id, ""), ("nope", first_token), (first_id, None), (["x"], first_token)):
        answer = manage(client, listing_id, token, "delete")
        assert answer.status_code == 404, (listing_id, token)
        assert BUILDER not in answer.text
    assert len(listings()) == 2


def test_wrong_tokens_are_limited_per_address(client, mail):
    listing_id, token = published(client, mail)
    for _ in range(20):
        assert manage(client, listing_id, "y" * 43, "load").status_code == 404
    # Out of tries: even the right link waits a while.
    assert manage(client, listing_id, token, "load").status_code == 429


def test_the_manage_page_never_shows_the_email_and_keeps_the_token_out_of_requests(client, mail):
    page = client.get("/orbyt/manage")
    assert page.status_code == 200
    assert page.headers["cache-control"] == "no-store" and page.headers["x-robots-tag"] == "noindex"
    assert "Manage your listing" in page.text and "showcase-manage" in page.text
    listing_id, token = published(client, mail)
    loaded = manage(client, listing_id, token, "load")
    assert BUILDER not in loaded.text and "email" not in loaded.json()["listing"]


def test_editing_public_text_sends_it_back_to_pending(client, mail):
    listing_id, token = published(client, mail)
    approve(listing_id)
    same = {k: LISTING[k] for k in ("name", "line", "audience", "description", "stage", "looking", "link", "builder")}
    # Saving with nothing changed keeps it public.
    answer = manage(client, listing_id, token, "save", **same)
    assert answer.status_code == 200 and answer.json()["listing"]["status"] == "approved"
    for change in ({"line": "A better line"}, {"stage": "launched"}, {"looking": ["feedback"]},
                   {"link": ""}, {"builder": "Ada"}, {"description": "Now with more."}):
        approve(listing_id)
        answer = manage(client, listing_id, token, "save", **{**same, **change})
        assert answer.status_code == 200 and answer.json()["listing"]["status"] == "pending", change
        assert "Kettle Club" not in client.get("/orbyt").text
        same.update(change)


def test_an_edit_is_checked_like_a_new_listing(client, mail):
    listing_id, token = published(client, mail)
    same = {k: LISTING[k] for k in ("name", "line", "audience", "description", "stage", "looking", "link", "builder")}
    answer = manage(client, listing_id, token, "save", **{**same, "link": "http://plain.example"})
    assert answer.status_code == 400 and answer.json()["field"] == "link"
    # The email can't be changed from the manage link.
    manage(client, listing_id, token, "save", **{**same, "line": "New", "email": "other@example.com"})
    assert listings()[0]["email"] == BUILDER


def test_the_builder_can_hide_show_turn_contact_off_and_delete(client, mail):
    listing_id, token = published(client, mail)
    approve(listing_id)
    assert manage(client, listing_id, token, "hide").json()["listing"]["hidden"] is True
    assert "Kettle Club" not in client.get("/orbyt").text
    assert manage(client, listing_id, token, "show").json()["listing"]["hidden"] is False
    assert "Kettle Club" in client.get("/orbyt").text
    assert manage(client, listing_id, token, "contact-off").json()["listing"]["contact"] is False
    page = flat(client.get("/orbyt").text)
    assert "This builder isn't taking messages through Orbyt right now." in page
    assert f'data-contact="{listing_id}"' not in page
    assert contact(client, listing_id).status_code == 409
    manage(client, listing_id, token, "contact-on")
    assert contact(client, listing_id).status_code == 200
    gone = manage(client, listing_id, token, "delete")
    assert gone.status_code == 200 and gone.json()["deleted"] is True
    from horizon import db
    with db.connect() as conn:
        for table in ("showcase_listings", "showcase_tokens", "showcase_contacts"):
            assert conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0] == 0, table
    assert manage(client, listing_id, token, "load").status_code == 404


def test_an_unknown_manage_action_is_refused(client, mail):
    listing_id, token = published(client, mail)
    assert manage(client, listing_id, token, "approve").status_code == 400
    assert listings()[0]["status"] == "pending"


# ---------------------------------------------------------------- contacting the builder

def test_a_message_is_relayed_with_reply_to_and_the_builders_email_stays_private(client, mail, caplog):
    listing_id, _ = published(client, mail)
    approve(listing_id)
    caplog.set_level("INFO")
    before = len(mail)
    answer = contact(client, listing_id)
    assert answer.status_code == 200 and answer.json()["ok"] is True
    assert BUILDER not in answer.text
    (relayed,) = mail[before:]
    assert relayed["to"] == BUILDER and relayed["headers"] == {"Reply-To": "sam@example.com"}
    assert "I'd like to hear more about Kettle Club." in relayed["body"]
    assert "Sam Investor (Example Ventures)" in relayed["body"] and "Investor" in relayed["body"]
    assert "isn't part of any deal" in relayed["body"]
    assert BUILDER not in caplog.text and "sam@example.com" not in caplog.text
    # Only a short record is kept: never the words, the sender's name or email.
    from horizon import db
    with db.connect() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM showcase_contacts")]
    assert len(rows) == 1 and set(rows[0]) == {"listing_id", "at", "role"} and rows[0]["role"] == "investor"
    # No page or answer ever has the builder's email.
    for path in ("/orbyt", "/orbyt/manage", "/", "/sitemap.xml"):
        assert BUILDER not in client.get(path).text, path


@pytest.mark.parametrize("change, field", [
    ({"name": ""}, "name"), ({"email": "nope"}, "email"), ({"role": "boss"}, "role"), ({"role": ""}, "role"),
    ({"message": ""}, "message"), ({"message": "x" * 3001}, "message"), ({"organisation": "x" * 121}, "organisation"),
])
def test_contact_fields_are_checked(client, mail, change, field):
    listing_id, _ = published(client, mail)
    approve(listing_id)
    before = len(mail)
    answer = contact(client, listing_id, **change)
    assert answer.status_code == 400 and answer.json()["field"] == field
    assert len(mail) == before


def test_contact_has_the_same_protections_as_orbyt(client, mail):
    listing_id, _ = published(client, mail)
    approve(listing_id)
    before = len(mail)
    # Same-site only.
    assert client.post("/api/showcase/contact", json={**CONTACT, "listing": listing_id}).status_code == 403
    # The honeypot: "sent", and nothing goes anywhere.
    trapped = contact(client, listing_id, website="https://bot.example")
    assert trapped.status_code == 200 and trapped.json()["ok"] is True
    # Mostly links.
    links = " ".join(f"https://spam{i}.example" for i in range(6))
    assert contact(client, listing_id, message=links).status_code == 400
    # Over 16 KB: not read at all.
    huge = json.dumps({**CONTACT, "listing": listing_id, "message": "x" * 17000})
    assert client.post("/api/showcase/contact", content=huge,
                       headers={**ORIGIN, "Content-Type": "application/json"}).status_code != 200
    assert len(mail) == before
    # A few an hour from one address.
    for _ in range(5):
        assert contact(client, listing_id).status_code == 200
    assert contact(client, listing_id).status_code == 429
    assert len(mail) == before + 5


def test_a_builder_gets_a_fair_number_of_messages_a_day(client, mail, monkeypatch):
    from horizon import showcase
    listing_id, _ = published(client, mail)
    approve(listing_id)
    monkeypatch.setattr(showcase, "CONTACTS_PER_LISTING_DAY", 2)
    monkeypatch.setitem(showcase.RATES, "showcase_contact", (100, 3600))
    assert contact(client, listing_id).status_code == 200
    assert contact(client, listing_id).status_code == 200
    assert contact(client, listing_id).status_code == 429


def test_only_public_listings_can_be_contacted(client, mail):
    from horizon import showcase
    listing_id, token = published(client, mail)
    assert contact(client, listing_id).status_code == 404       # waiting
    approve(listing_id)
    manage(client, listing_id, token, "hide")
    assert contact(client, listing_id).status_code == 404       # hidden
    manage(client, listing_id, token, "show")
    showcase.act(listing_id, "reject")
    assert contact(client, listing_id).status_code == 404       # rejected
    assert contact(client, "../../etc").status_code == 404
    assert contact(client, None).status_code == 404


def test_a_failed_relay_says_so(client, mail, monkeypatch):
    from horizon import health
    listing_id, _ = published(client, mail)
    approve(listing_id)
    monkeypatch.setattr(health, "send_email", lambda *a, **k: (_ for _ in ()).throw(ConnectionError("x")))
    answer = contact(client, listing_id)
    assert answer.status_code == 502 and BUILDER not in answer.text


# ---------------------------------------------------------------- the console

def test_the_console_showcase_is_owner_only(client, make_client, mail):
    stranger = make_client()
    assert stranger.get("/api/console/showcase").status_code == 404
    listing_id, _ = published(client, mail)
    assert stranger.post(f"/api/console/showcase/{listing_id}/approve", headers=ORIGIN).status_code == 404
    assert listings()[0]["status"] == "pending"


def test_the_owner_approves_rejects_and_removes(client, mail):
    owner(client)
    first, _ = published(client, mail)
    second, _ = published(client, mail, name="Second")
    data = client.get("/api/console/showcase").json()
    assert data["pending"] == 2 and data["ready"] is True
    assert {l["email"] for l in data["listings"]} == {BUILDER}
    page = client.get("/console").text
    assert 'id="showcase"' in page and 'id="sc-pending"' in page
    answer = client.post(f"/api/console/showcase/{first}/approve", headers=ORIGIN)
    assert answer.status_code == 200 and answer.json()["pending"] == 1
    assert "Kettle Club" in client.get("/orbyt").text
    assert client.post(f"/api/console/showcase/{second}/reject", headers=ORIGIN).json()["pending"] == 0
    assert client.post(f"/api/console/showcase/{first}/remove", headers=ORIGIN).status_code == 200
    assert "Kettle Club" not in client.get("/orbyt").text
    assert client.post(f"/api/console/showcase/{first}/approve", headers=ORIGIN).status_code == 409
    assert client.post(f"/api/console/showcase/{second}/explode", headers=ORIGIN).status_code == 400
    assert client.post(f"/api/console/showcase/{second}/approve").status_code == 403   # same-site only
    from horizon import db
    with db.connect() as conn:
        events = [r[0] for r in conn.execute("SELECT event FROM activity")]
        details = json.dumps([dict(r) for r in conn.execute("SELECT * FROM activity")])
    assert "Orbyt listing approved" in events and "Orbyt listing removed" in events
    assert BUILDER not in details


# ---------------------------------------------------------------- retention

def test_upkeep_deletes_old_records(client, mail):
    from horizon import db, showcase, upkeep
    assert showcase.forget_old in upkeep.jobs()
    kept, _ = published(client, mail, name="Kept")
    approve(kept)
    rejected, _ = published(client, mail, name="Rejected")
    showcase.act(rejected, "reject")
    hidden, hidden_token = published(client, mail, name="Hidden")
    manage(client, hidden, hidden_token, "hide")
    now = time.time()
    with db.connect() as conn:
        conn.execute("INSERT INTO showcase_contacts (listing_id, at, role) VALUES (?, ?, 'other')",
                     (kept, now - (showcase.CONTACT_DAYS + 1) * 86400))
        conn.execute("INSERT INTO showcase_contacts (listing_id, at, role) VALUES (?, ?, 'other')", (kept, now))
    showcase.forget_old(now + 2 * 86400)
    assert {l["name"] for l in listings()} == {"Kept", "Rejected", "Hidden"}
    showcase.forget_old(now + (showcase.REJECTED_DAYS + 1) * 86400)
    assert {l["name"] for l in listings()} == {"Kept", "Hidden"}
    showcase.forget_old(now + (showcase.HIDDEN_DAYS + 1) * 86400)
    assert {l["name"] for l in listings()} == {"Kept"}
    with db.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM showcase_tokens WHERE listing_id != ?", (kept,)).fetchone()[0] == 0
    # Contact records go after CONTACT_DAYS (the forget runs above were all later than that).
    with db.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM showcase_contacts").fetchone()[0] == 0


# ---------------------------------------------------------------- Orbyt's own address

def test_the_showcase_works_on_orbyts_own_address(monkeypatch, make_client, mail):  # noqa: F811
    monkeypatch.setenv("MTRX_APP_SUBDOMAINS", "1")
    monkeypatch.setenv("MTRX_PUBLIC_URL", "https://mtrxhorizyn.com")
    for name in ("MTRX_GENESIS_HOST", "MTRX_ORBYT_HOST", "MTRX_DEV"):
        monkeypatch.delenv(name, raising=False)
    make_client()
    from horizon import hosts
    from horizon.main import app
    assert "/api/showcase/" in hosts.APIS["orbyt"] and "/manage" in hosts.PAGES["orbyt"]
    clients = {}
    for name, base in (("main", "https://mtrxhorizyn.com"), ("genesis", "https://genesis.mtrxhorizyn.com"),
                       ("orbyt", "https://orbyt.mtrxhorizyn.com")):
        clients[name] = TestClient(app, base_url=base, follow_redirects=False)
        clients[name].__enter__()
    try:
        orbyt = clients["orbyt"]
        here = {"Origin": "https://orbyt.mtrxhorizyn.com"}
        answer = orbyt.post("/api/showcase/publish", json=LISTING, headers=here)
        assert answer.status_code == 200, answer.text
        listing_id, token = manage_link(to_builder(mail)[-1])
        assert "https://orbyt.mtrxhorizyn.com/manage#" in to_builder(mail)[-1]["body"]
        assert orbyt.get("/manage").status_code == 200
        assert orbyt.post("/api/showcase/manage", json={"id": listing_id, "token": token, "action": "load"},
                          headers=here).status_code == 200
        # Another address may not use it.
        assert orbyt.post("/api/showcase/publish", json=LISTING,
                          headers={"Origin": "https://genesis.mtrxhorizyn.com"}).status_code == 403
        assert clients["genesis"].post("/api/showcase/publish", json=LISTING,
                                       headers={"Origin": "https://genesis.mtrxhorizyn.com"}).status_code == 404
        assert clients["genesis"].get("/manage").status_code == 301   # not Genesis's page: the main site's
        # The main site's old address goes to Orbyt's, keeping the #part in the browser.
        moved = clients["main"].get("/orbyt/manage")
        assert moved.status_code == 301 and moved.headers["location"] == "https://orbyt.mtrxhorizyn.com/manage"
        approve(listing_id)
        assert "https://orbyt.mtrxhorizyn.com/#p-" + listing_id in to_builder(mail)[-1]["body"]
    finally:
        for c in clients.values():
            c.__exit__(None, None, None)


# ---------------------------------------------------------------- the words

PROMISES = ("You keep 100% of your idea. MTRX Horizyn takes no cut, no equity and no ownership, and doesn't see or "
            "join any deal.",
            "No money moves through Orbyt. Nothing here is an offer to sell or buy shares or any investment. Any deal is "
            "between you and the other person: get proper advice and written agreements.",
            "Public listings can be seen by anyone, including people who may copy ideas, so share only what you're "
            "happy to make public.")


def test_orbyt_leads_with_the_showcase_and_its_promises(client, mail):
    page = flat(client.get("/orbyt").text)
    assert page.index("Built in Genesis: projects looking for investors and partners") < page.index('id="sc-title"')
    assert page.index('id="projects"') < page.index('data-path="show"') < page.index('data-path="partner"')
    words = re.sub(r"</?b>", "", page)
    # 1.40.0: each promise's first sentence is its heading, said once ("You
    # keep 100%. You keep 100% of your idea." echoed itself).
    assert "<b>You keep 100% of your idea.</b> MTRX Horizyn takes no cut" in page
    assert "<b>No money moves through Orbyt.</b> Nothing here is an offer" in page
    assert "You keep 100%. You keep" not in words and "No money moves here. No money" not in words
    for promise in PROMISES:
        # 1.34.0: once, near the showcase; the publish form has a one-line reminder.
        # 1.35.0: right under the projects, so the first row is on a computer's first screen.
        assert words.count(promise) == 1, promise
        assert words.index('id="projects"') < words.index(promise) < words.index('data-path="show"')
    form = page.split('id="v-show"', 1)[1].split("</section>", 1)[0]
    assert '<p class="sc-remind"><b>You keep 100%</b>' in form and "sc-promises" not in form
    # 1.38.0: "Browse projects" only once there's something to browse.
    assert "Show your project" in page and "Browse projects" not in page
    listing_id, _ = published(client, mail)
    approve(listing_id)
    listed = flat(client.get("/orbyt").text)
    assert 'href="#projects">Browse projects' in listed and 'class="v-browse"' in listed
    # The partner, investor and buy paths stay.
    for kind in ("partner", "invest", "buy"):
        assert f'data-kind="{kind}"' in page


def test_the_old_pitch_path_is_gone_while_pitch_review_is_off(client, mail):
    page = flat(client.get("/orbyt").text)
    assert "Pitch an idea" not in page and 'data-kind="pitch"' not in page and 'data-path="pitch"' not in page
    answer = client.post("/api/vortex/send", headers=ORIGIN, json={
        "kind": "pitch", "name": "Ada", "email": "ada@example.com", "idea": "Nova", "pitch": "Reminders",
        "audience": "Students"})
    assert answer.status_code == 400 and "Show your project on Orbyt instead" in answer.json()["error"]


def test_old_pitches_still_show_in_the_inbox(client):
    owner(client)
    from horizon import vortex
    vortex.store({"kind": "pitch", "name": "Ada", "organisation": "", "email": "ada@example.com", "apps": "",
                  "partnership": "", "idea": "Nova", "pitch": "Reminders", "audience": "Students", "message": ""})
    (message,) = client.get("/api/console/vortex").json()["messages"]
    assert message["kind"] == "pitch" and message["idea"] == "Nova" and message["kind_name"]


def test_terms_and_privacy_describe_the_showcase(client, mail):
    terms = flat(client.get("/terms").text)
    assert '<h2 id="showcase">Orbyt showcase</h2>' in terms
    for words in ("You keep all the rights to your idea and your listing",
                  "give MTRX Horizyn permission only to show your listing on this site, until you remove it",
                  "We may decline, hide or remove any listing", "Nothing on Orbyt is an offer to sell or buy shares",
                  "no money moves through Orbyt", "Any conversation or deal is between the builder",
                  "You must be 18 or over to publish a listing"):
        assert words in terms, words
    # The words about messages to MTRX Horizyn itself stay.
    assert "Nothing on this site is an offer to sell, or a request to buy, any shares or other investment." in terms
    privacy = flat(client.get("/privacy").text)
    assert '<h2 id="showcase">Orbyt showcase</h2>' in privacy
    for words in ("Your email address is never shown", "We keep only a fingerprint of each manage link",
                  "We don't keep your message, name or email address",
                  "for 90 days", "deleted 30 days later", "deleted after 365 days"):
        assert words in privacy, words


def test_genesis_hands_a_project_to_the_publish_form():
    genesis = (ROOT / "static/js/genesis.js").read_text()
    assert "Show it on Orbyt" in genesis and "Pitch this in Orbyt" not in genesis
    assert "#show" in genesis and "S.offerToVortex(session, p.id)" in genesis
    page = (ROOT / "static/js/showcase.js").read_text()
    # Only the id is handed over, and the project is read back from this browser.
    assert "V.handedOver(S, storage(\"sessionStorage\"), storage(\"localStorage\"))" in page
    assert "innerHTML" not in page and "innerHTML" not in (ROOT / "static/js/showcase-manage.js").read_text()


def test_the_showcase_scripts_check_what_the_server_checks_in_node():
    node = shutil.which("node")
    if node is None:
        pytest.skip("node isn't installed")
    for script in ("static/js/showcase-form.js", "static/js/showcase.js", "static/js/showcase-manage.js"):
        subprocess.run([node, "--check", str(ROOT / script)], check=True)
    result = subprocess.run([node, "--test", "--test-reporter=tap", str(ROOT / "tests/js/showcase_form.test.js")],
                            capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stdout + result.stderr


def test_the_browser_limits_match_the_servers():
    from horizon import showcase
    script = (ROOT / "static/js/showcase-form.js").read_text()
    limits = dict(re.findall(r"(\w+): (\d+)", script.split("const LIMITS = {", 1)[1].split("};", 1)[0]))
    assert {k: int(v) for k, v in limits.items()} == showcase.LIMITS
    for key in (*showcase.STAGES, *showcase.LOOKING, *showcase.ROLES):
        assert f'"{key}"' in script
