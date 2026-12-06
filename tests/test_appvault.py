"""AppVault (1.32.0, horizon/appvault.py): builders list and sell finished apps.

These check the fee's maths (one constant, rounded to the nearest cent),
Stripe's signed Connect webhook (and that an event sent twice is applied
once), a one-time sale and a monthly subscription end to end with a pretend
Stripe, moderation of listings and of each file, upload limits and path
tricks, who may download what, the licence check and "make a new key", the
same answer to "send me my link again" whoever asks, the clean-up of old
files and records, that no builder's or buyer's email reaches a public page,
an API answer, a log or an owner notice, and that selling stays closed until
everything it needs is set.

No real email is sent and nothing reaches Stripe: health.send_email and
appvault.stripe_call are replaced here, and any other way out is refused.
"""

import hashlib
import hmac
import json
import logging
import re
import shutil
import sqlite3
import subprocess
import time
from pathlib import Path

import pytest

from tests.test_lock import ORIGIN, client, make_client, owner  # noqa: F401

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://mtrxhorizyn.example"
BUILDER = "builder.private@example.com"
BUYER = "buyer.private@example.com"
SECRET = "whsec_appvault_test"
ACCOUNT = "acct_1Builder"

LISTING = {"name": "Pocket Planner", "line": "Plan your week in two minutes",
           "description": "A small planner.\nWorks offline.", "category": "productivity",
           "platforms": ["windows", "mac"], "price_type": "free", "currency": "usd",
           "web": "", "support": "https://pocketplanner.example/help", "builder": "Ada B",
           "email": BUILDER, "adult": True, "own": True, "clean": True}


# ---------------------------------------------------------------- the pretend world

@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Nothing in these tests may reach the internet."""
    import urllib.request

    def refuse(*a, **k):
        raise AssertionError("a test tried to reach the network")
    monkeypatch.setattr(urllib.request, "urlopen", refuse)


@pytest.fixture
def mail(monkeypatch):
    from horizon import health
    sent = []
    monkeypatch.setenv("MTRX_SMTP_HOST", "smtp.example.com")
    monkeypatch.setenv("MTRX_ALERT_EMAIL", "owner@example.com")
    monkeypatch.setenv("MTRX_PUBLIC_URL", SITE)
    for name in ("MTRX_APP_SUBDOMAINS", "MTRX_APPVAULT_SUBDOMAIN", "STRIPE_SECRET_KEY",
                 "APPVAULT_STRIPE_WEBHOOK_SECRET", "APPVAULT_MAX_UPLOAD_MB"):
        monkeypatch.delenv(name, raising=False)

    def send(subject, body, to="", sender="", headers=None):
        sent.append({"subject": subject, "body": body, "to": to})
        return True
    monkeypatch.setattr(health, "send_email", send)
    return sent


class FakeStripe:
    """Stripe's answers, and every call made, with the account it was on."""

    def __init__(self):
        self.calls = []
        self.subscription = {"id": "sub_1", "status": "active", "current_period_end": int(time.time()) + 30 * 86400,
                             "cancel_at_period_end": False}

    def __call__(self, method, path, fields=None, account=""):
        fields = dict(fields or {})
        self.calls.append({"method": method, "path": path, "fields": fields, "account": account})
        if path == "accounts" and method == "POST":
            return {"id": ACCOUNT}
        if path == "account_links":
            return {"url": "https://connect.stripe.example/setup/1"}
        if path.endswith("/login_links"):
            return {"url": "https://connect.stripe.example/login/1"}
        if path.startswith("accounts/"):
            return {"id": ACCOUNT, "charges_enabled": True, "payouts_enabled": True, "details_submitted": True}
        if path == "checkout/sessions":
            return {"id": "cs_test_1", "url": "https://checkout.stripe.example/c/1"}
        if path.startswith("subscriptions/"):
            return dict(self.subscription)
        if path == "refunds":
            return {"id": "re_1"}
        raise AssertionError(f"unexpected Stripe call {method} {path}")

    def last(self, path):
        return [c for c in self.calls if c["path"] == path][-1]


@pytest.fixture
def stripe(mail, monkeypatch):
    from horizon import appvault
    monkeypatch.setenv("STRIPE_SECRET_KEY", "sk_test_appvault")
    monkeypatch.setenv("APPVAULT_STRIPE_WEBHOOK_SECRET", SECRET)
    fake = FakeStripe()
    monkeypatch.setattr(appvault, "stripe_call", fake)
    return fake


@pytest.fixture(autouse=True)
def no_real_stripe(monkeypatch):
    from horizon import appvault

    def refuse(*a, **k):
        raise AssertionError("a test reached the real Stripe call")
    monkeypatch.setattr(appvault, "stripe_call", refuse)


def sign(payload: bytes, secret: str = SECRET, at: int | None = None) -> str:
    at = int(time.time()) if at is None else at
    sig = hmac.new(secret.encode(), f"{at}.".encode() + payload, hashlib.sha256).hexdigest()
    return f"t={at},v1={sig}"


_events = iter(range(1, 100000))


def send_event(client, kind, obj, account=ACCOUNT, event_id=None, created=None):
    event = {"id": event_id or f"evt_{next(_events)}", "type": kind, "account": account,
             "created": created or int(time.time()), "data": {"object": obj}}
    payload = json.dumps(event).encode()
    return client.post("/api/appvault/stripe", content=payload, headers={"Stripe-Signature": sign(payload)})


# ---------------------------------------------------------------- helpers

def rows(table):
    from horizon import db
    with db.connect() as conn:
        return [dict(r) for r in conn.execute(f"SELECT * FROM {table}")]


def submit(client, **change):
    return client.post("/api/appvault/submit", json={**LISTING, **change}, headers=ORIGIN)


def manage_link(mail):
    message = [m for m in mail if m["to"] == BUILDER][-1]
    found = re.search(r"/manage#([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)", message["body"])
    assert found, message["body"]
    return found.group(1), found.group(2)


def me_link(mail, to=BUYER):
    from horizon import appvault
    appvault.flush_mail()
    message = [m for m in mail if m["to"] == to][-1]
    found = re.search(r"/me#([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)", message["body"])
    assert found, message["body"]
    return found.group(1), found.group(2)


def listed(client, mail, **change):
    answer = submit(client, **change)
    assert answer.status_code == 200, answer.text
    return manage_link(mail)


def manage(client, listing_id, token, action, **extra):
    return client.post("/api/appvault/manage", json={"id": listing_id, "token": token, "action": action, **extra},
                       headers=ORIGIN)


def upload(client, listing_id, token, data=b"PK\x03\x04 pretend zip", name="planner.zip", version="1.0.0",
           headers=None):
    return client.post("/api/appvault/upload", content=data, headers={
        **ORIGIN, "X-AppVault-Manage": f"{listing_id}.{token}", "X-AppVault-Filename": name,
        "X-AppVault-Version": version, "Content-Type": "application/octet-stream", **(headers or {})})


def approve(listing_id):
    from horizon import appvault
    assert appvault.act(listing_id, "approve")[0]


def approve_versions(listing_id):
    from horizon import appvault
    for v in rows("appvault_versions"):
        if v["listing_id"] == listing_id and v["status"] == "pending":
            assert appvault.act_version(v["id"], "approve")[0]


def live_free_app(client, mail):
    listing_id, token = listed(client, mail)
    assert upload(client, listing_id, token).status_code == 200
    approve(listing_id)
    approve_versions(listing_id)
    return listing_id, token


def connected(client, stripe, listing_id, token):
    """Connect the builder's Stripe account, and Stripe says it's ready."""
    answer = manage(client, listing_id, token, "connect")
    assert answer.status_code == 200 and answer.json()["url"].startswith("https://")
    assert send_event(client, "account.updated", {"id": ACCOUNT, "charges_enabled": True, "payouts_enabled": True,
                                                  "details_submitted": True}).status_code == 200


def live_paid_app(client, stripe, mail, price_type="once", amount="4.99"):
    listing_id, token = listed(client, mail, price_type=price_type, amount=amount)
    assert upload(client, listing_id, token).status_code == 200
    connected(client, stripe, listing_id, token)
    approve(listing_id)
    approve_versions(listing_id)
    return listing_id, token


def paid(client, listing_id, mode="payment", session="cs_test_1", amount=499, intent="pi_1", subscription=""):
    obj = {"id": session, "object": "checkout.session", "mode": mode, "payment_status": "paid",
           "metadata": {"product": "appvault", "listing": listing_id}, "amount_total": amount, "currency": "usd",
           "customer_details": {"email": BUYER}, "customer": "cus_1",
           "payment_intent": intent if mode == "payment" else None, "subscription": subscription or None}
    return send_event(client, "checkout.session.completed", obj)


def flat(html: str) -> str:
    return " ".join(html.split()).replace("&#39;", "'").replace("&#34;", '"')


# ---------------------------------------------------------------- the fee

def test_the_fee_is_five_percent_to_the_nearest_cent_half_rounding_up():
    from horizon import appvault
    assert appvault.FEE_PERCENT == 5 and appvault.KEEP_PERCENT == 95
    cases = {499: 25, 250: 13, 100: 5, 999: 50, 1000: 50, 1010: 51, 1030: 52, 10: 1, 9: 0, 1: 0, 0: 0, -5: 0,
             100_000: 5000}
    for cents, fee in cases.items():
        assert appvault.fee_cents(cents) == fee, cents
    assert appvault.fee_cents(True) == 0 and appvault.fee_cents(4.99) == 0


def test_the_fee_is_one_constant_used_by_checkout_and_the_pages(client, stripe, mail, monkeypatch):
    from horizon import appvault
    listing_id, _ = live_paid_app(client, stripe, mail)
    monkeypatch.setattr(appvault, "FEE_PERCENT", 7)
    client.post("/api/appvault/checkout", json={"app": listing_id, "adult": True}, headers=ORIGIN)
    assert stripe.last("checkout/sessions")["fields"]["payment_intent_data[application_fee_amount]"] == "35"
    page = flat(client.get("/appvault").text)
    assert "We take 7%" in page and 'data-fee="7"' in page
    # The page and its scripts never write the number themselves.
    for path in ("templates/appvault.html", "templates/appvault_manage.html", "static/js/appvault.js",
                 "static/js/appvault-form.js", "static/js/appvault-manage.js"):
        text = (ROOT / path).read_text()
        assert not re.search(r"\b5 ?%|\b95 ?%|five percent", text), path


# ---------------------------------------------------------------- closed until set up

def test_listing_is_closed_without_email_and_browsing_still_works(client, monkeypatch):
    for name in ("MTRX_SMTP_HOST", "MTRX_ALERT_EMAIL", "MTRX_ALERT_FROM", "STRIPE_SECRET_KEY",
                 "APPVAULT_STRIPE_WEBHOOK_SECRET"):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setenv("MTRX_PUBLIC_URL", SITE)
    page = client.get("/appvault")
    assert page.status_code == 200
    text = flat(page.text)
    assert "Listing apps isn't open yet. Check back soon." in text
    # 1.38.0: closed and empty is one note, not "Selling isn't open yet" beside a near-identical one.
    assert "No apps on AppVault yet: listing and selling open soon." in text
    assert "Selling isn't open yet. Check back soon." not in text and 'id="av-selling-closed"' not in text
    assert "isn't set up" not in text and "aren't set up" not in text
    assert 'id="av-sell-form"' not in text
    answer = submit(client)
    assert answer.status_code == 503 and rows("appvault_listings") == []
    assert client.get("/api/appvault/apps").json() == {"apps": [], "selling": False}


def test_selling_needs_stripe_the_webhook_secret_mail_and_the_public_address(client, stripe, mail, monkeypatch):
    from horizon import appvault
    assert appvault.selling_ready()
    for name in ("STRIPE_SECRET_KEY", "APPVAULT_STRIPE_WEBHOOK_SECRET", "MTRX_SMTP_HOST", "MTRX_PUBLIC_URL"):
        value = __import__("os").environ[name]
        monkeypatch.delenv(name)
        assert not appvault.selling_ready(), name
        monkeypatch.setenv(name, value)
    assert appvault.selling_ready()


def test_with_selling_closed_free_apps_still_list_and_download(client, mail):
    from horizon import appvault
    assert not appvault.selling_ready()
    empty = flat(client.get("/appvault").text)
    assert "No apps on AppVault yet, and selling isn't open yet." in empty
    assert 'id="av-selling-closed"' not in empty
    refused = submit(client, price_type="once", amount="4.99")
    assert refused.status_code == 400 and refused.json()["field"] == "price_type"
    listing_id, _ = live_free_app(client, mail)
    assert client.get(f"/appvault/get/{listing_id}").status_code == 200
    # With an app listed, the selling notice is back above it.
    assert 'id="av-selling-closed"' in client.get("/appvault").text
    answer = client.post("/api/appvault/checkout", json={"app": listing_id, "adult": True}, headers=ORIGIN)
    assert answer.status_code == 503 and "isn't open yet" in answer.json()["error"]
    # The webhook isn't there without its secret.
    assert client.post("/api/appvault/stripe", content=b"{}").status_code == 404


def test_without_email_the_words_say_only_what_still_works(client, mail, monkeypatch):
    """1.36.0: with no email, "Send me my link again" says nothing about free
    apps, and "Get it free" says what still works for that app."""
    from horizon import appvault
    listing_id, _ = live_free_app(client, mail)
    monkeypatch.delenv("MTRX_SMTP_HOST")
    resent = client.post("/api/appvault/resend", json={"email": BUYER}, headers=ORIGIN)
    assert resent.status_code == 503 and resent.json()["error"] == appvault.NO_MAIL
    assert "free" not in appvault.NO_MAIL.lower() and "set up" not in appvault.NO_MAIL
    got = client.post("/api/appvault/free", json={"app": listing_id, "email": BUYER, "adult": True}, headers=ORIGIN)
    assert got.status_code == 503
    assert got.json()["error"] == appvault.NO_MAIL_FREE + appvault.NO_MAIL_FILE
    assert client.get(f"/appvault/get/{listing_id}").status_code == 200
    # An app that isn't there: no promise at all.
    gone = client.post("/api/appvault/free", json={"app": "nosuchapp123", "email": BUYER, "adult": True},
                       headers=ORIGIN)
    assert gone.json()["error"] == appvault.NO_MAIL_FREE + appvault.NO_MAIL_LATER
    # The page hides the email form and doesn't offer "get free apps".
    text = flat(client.get("/appvault").text)
    assert 'data-mail=""' in client.get("/appvault").text
    assert "get free apps" not in text


def test_the_console_says_what_keeps_selling_closed(client, mail):
    owner(client)
    data = client.get("/api/console/appvault").json()
    assert data["listing_ready"] and not data["selling_ready"]
    joined = " ".join(data["problems"])
    assert "STRIPE_SECRET_KEY" in joined and "APPVAULT_STRIPE_WEBHOOK_SECRET" in joined


# ---------------------------------------------------------------- listings and moderation

def test_a_listing_checks_every_field_and_the_three_ticks(client, mail):
    for change, field in (({"adult": False}, "adult"), ({"own": False}, "own"), ({"clean": False}, "clean"),
                          ({"name": ""}, "name"), ({"category": "casino"}, "category"),
                          ({"platforms": []}, "platforms"), ({"platforms": ["toaster"]}, "platforms"),
                          ({"price_type": "weekly"}, "price_type"), ({"web": "http://x.example"}, "web"),
                          ({"web": "https://user@x.example"}, "web"), ({"support": "javascript:alert(1)"}, "support"),
                          ({"description": "Write to me at someone@example.com"}, "description"),
                          ({"email": "not an email"}, "email"), ({"name": "x" * 61}, "name"),
                          ({"description": "https://a.example https://b.example"}, "description")):
        answer = submit(client, **change)
        assert answer.status_code == 400, change
        assert answer.json()["field"] == field, (change, answer.json())
    assert rows("appvault_listings") == []


def test_the_same_app_sent_twice_from_the_same_email_is_one_listing(client, mail):
    """1.42.0 (round-20 review): the same name and email sent twice made two
    pending listings. While the first is waiting, the same name from the
    same email (any case, any spaces around it) is said to be waiting
    already: no second listing and no second email. Another name, or the
    same name from someone else, is a listing of its own, and once the first
    is approved or deleted the name can be sent again."""
    from horizon import appvault
    first = submit(client)
    assert first.status_code == 200 and not first.json().get("duplicate"), first.text
    emails = len(mail)
    again = submit(client, name="  pocket PLANNER ", email=BUILDER.upper())
    assert again.status_code == 200, again.text
    assert again.json()["duplicate"] is True and "already waiting" in again.json()["message"], again.json()
    assert BUILDER not in again.text
    assert len(rows("appvault_listings")) == 1 and len(mail) == emails
    # Someone else, or another app: listings of their own (3 a visitor an hour, so the count starts again).
    from horizon import db

    def fresh(**change):
        with db.connect() as conn:
            conn.execute("DELETE FROM attempts WHERE kind LIKE 'av_submit%'")
        answer = submit(client, **change)
        assert answer.status_code == 200, answer.text
        return answer.json()
    assert not fresh(email="someone.else@example.com").get("duplicate")
    assert not fresh(name="Pocket Planner Two").get("duplicate")
    assert len(rows("appvault_listings")) == 3
    # Approved, the first isn't waiting any more: the same name again is a new listing (the check decides).
    mine = [r for r in rows("appvault_listings") if r["email"] == BUILDER and r["name"] == "Pocket Planner"][0]
    assert appvault.act(mine["id"], "approve")[0]
    assert not fresh().get("duplicate")
    assert len(rows("appvault_listings")) == 4


def test_a_listing_waits_for_the_owner_then_shows_with_something_to_deliver(client, mail):
    listing_id, token = listed(client, mail)
    assert [m for m in mail if m["to"] == BUILDER][0]["subject"].startswith("AppVault:")
    assert rows("appvault_listings")[0]["status"] == "pending"
    assert client.get("/api/appvault/apps").json()["apps"] == []
    approve(listing_id)
    # Approved, but no file and no web link: nothing to give a buyer yet.
    assert client.get("/api/appvault/apps").json()["apps"] == []
    assert upload(client, listing_id, token).status_code == 200
    assert client.get("/api/appvault/apps").json()["apps"] == []      # the file waits too
    approve_versions(listing_id)
    apps = client.get("/api/appvault/apps").json()["apps"]
    assert [a["id"] for a in apps] == [listing_id]
    assert apps[0]["file"]["sha256"] == hashlib.sha256(b"PK\x03\x04 pretend zip").hexdigest()
    page = client.get("/appvault").text
    assert f'id="a-{listing_id}"' in page and "Pocket Planner" in page


def test_the_owner_approves_rejects_and_removes_in_the_console(client, mail):
    device = owner(client)
    listing_id, token = listed(client, mail)
    data = client.get("/api/console/appvault").json()
    assert data["pending"] == 1 and data["listings"][0]["email"] == BUILDER
    answer = client.post(f"/api/console/appvault/listing/{listing_id}/reject", headers=ORIGIN)
    assert answer.status_code == 200
    assert "wasn't approved" in mail[-1]["subject"] and mail[-1]["to"] == BUILDER
    assert client.post(f"/api/console/appvault/listing/{listing_id}/approve", headers=ORIGIN).status_code == 200
    assert upload(client, listing_id, token).status_code == 200
    version_id = rows("appvault_versions")[0]["id"]
    assert client.post(f"/api/console/appvault/version/{version_id}/approve", headers=ORIGIN).status_code == 200
    assert client.post(f"/api/console/appvault/version/{version_id}/approve", headers=ORIGIN).status_code == 409
    assert client.post(f"/api/console/appvault/listing/{listing_id}/remove", headers=ORIGIN).status_code == 200
    assert rows("appvault_listings") == [] and rows("appvault_versions") == []
    assert client.post(f"/api/console/appvault/listing/{listing_id}/nope", headers=ORIGIN).status_code == 400
    assert device


def test_the_owner_can_download_a_waiting_file_to_check_it(client, mail):
    listing_id, token = listed(client, mail)
    assert upload(client, listing_id, token).status_code == 200
    version_id = rows("appvault_versions")[0]["id"]
    path = f"/api/console/appvault/version/{version_id}/file"
    assert client.get(path).status_code == 404
    owner(client)
    got = client.get(path)
    assert got.status_code == 200 and got.content == b"PK\x03\x04 pretend zip"
    assert got.headers["content-disposition"].startswith("attachment;")
    assert "sandbox" in got.headers["content-security-policy"] and got.headers["x-content-type-options"] == "nosniff"
    assert client.get("/api/console/appvault/version/../../etc/file").status_code == 404
    assert client.get("/api/console/appvault/version/nope/file").status_code == 404
    page = client.get("/console").text
    assert 'id="appvault"' in page and 'id="av-pending"' in page


def test_the_console_needs_the_owner(client, mail):
    assert client.get("/api/console/appvault").status_code == 404
    assert client.post("/api/console/appvault/listing/abcdefghijkl/approve", headers=ORIGIN).status_code == 404


def test_editing_text_or_price_sends_it_back_for_a_check(client, stripe, mail):
    listing_id, token = live_paid_app(client, stripe, mail)
    assert len(client.get("/api/appvault/apps").json()["apps"]) == 1
    same = manage(client, listing_id, token, "save", **{**LISTING, "price_type": "once", "amount": "4.99"})
    assert same.json()["message"] == "Nothing changed."
    answer = manage(client, listing_id, token, "save", **{**LISTING, "price_type": "once", "amount": "5.99"})
    assert answer.status_code == 200 and answer.json()["listing"]["status"] == "pending"
    assert "only for new buyers" in answer.json()["message"]
    assert client.get("/api/appvault/apps").json()["apps"] == []
    assert rows("appvault_listings")[0]["price_cents"] == 599


def test_the_manage_link_only_works_with_its_own_token(client, mail):
    listing_id, token = listed(client, mail)
    assert manage(client, listing_id, token, "load").status_code == 200
    assert manage(client, listing_id, "x" * 43, "load").status_code == 404
    assert manage(client, "abcdefghijkl", token, "load").status_code == 404
    stored = [r["token_hash"] for r in rows("appvault_tokens")]
    assert token not in stored and hashlib.sha256(token.encode()).hexdigest() in stored


def test_hide_show_and_delete(client, mail):
    listing_id, token = live_free_app(client, mail)
    path = rows("appvault_versions")[0]["id"]
    from horizon import appvault
    file = appvault._file(path)
    assert file.is_file()
    assert manage(client, listing_id, token, "hide").json()["listing"]["hidden"]
    assert client.get("/api/appvault/apps").json()["apps"] == []
    assert client.get(f"/appvault/get/{listing_id}").status_code == 404
    manage(client, listing_id, token, "show")
    assert len(client.get("/api/appvault/apps").json()["apps"]) == 1
    answer = manage(client, listing_id, token, "delete")
    assert answer.json()["deleted"] and rows("appvault_listings") == [] and not file.exists()


# ---------------------------------------------------------------- uploads

def test_uploads_are_checked_and_kept_off_static_with_a_name_made_here(client, mail):
    from horizon import appvault
    listing_id, token = listed(client, mail)
    assert upload(client, listing_id, token, name="evil.html").status_code == 400
    assert upload(client, listing_id, token, name="noext").status_code == 400
    assert upload(client, listing_id, token, version="../1").status_code == 400
    assert upload(client, listing_id, "y" * 43).status_code == 404
    assert upload(client, listing_id, token, data=b"").status_code == 400
    answer = upload(client, listing_id, token, name="../../../../etc/passwd.tar.gz")
    assert answer.status_code == 200, answer.text
    version = rows("appvault_versions")[0]
    assert version["ext"] == "tar.gz" and version["status"] == "pending"
    stored = appvault._file(version["id"])
    assert stored.parent == appvault.files_dir().resolve() and stored.name == f"{version['id']}.bin"
    assert "static" not in stored.parts and stored.read_bytes() == b"PK\x03\x04 pretend zip"
    assert list(appvault.files_dir().glob("*.part")) == []
    # A made-up id can't reach outside the folder.
    assert appvault._file("../../x") is None and appvault._file("a/b/c/d/e/f") is None


def test_uploads_have_their_own_size_limit(client, mail, monkeypatch):
    monkeypatch.setenv("APPVAULT_MAX_UPLOAD_MB", "1")
    listing_id, token = listed(client, mail)
    big = upload(client, listing_id, token, data=b"x" * 1_000_001)
    assert big.status_code == 413 and "1 MB" in big.json()["error"]
    # A body bigger than it said is stopped as it arrives, and nothing is kept.
    from horizon import appvault
    assert list(appvault.files_dir().glob("*")) == [] if appvault.files_dir().exists() else True
    assert upload(client, listing_id, token, data=b"x" * 1_000_000).status_code == 200


def test_receive_stops_a_body_bigger_than_the_limit_and_keeps_nothing(tmp_path):
    import asyncio
    from horizon import appvault

    async def chunks():
        for _ in range(10):
            yield b"x" * 1000

    target = tmp_path / "f.part"
    assert asyncio.run(appvault.receive(chunks(), target, 5000)) is None
    assert not target.exists()
    assert asyncio.run(appvault.receive(chunks(), target, 10_000, length=9000)) is None
    assert asyncio.run(appvault.receive(chunks(), target, 10_000, length=10_000)) == (
        10_000, hashlib.sha256(b"x" * 10_000).hexdigest())


def test_uploads_need_the_same_site(client, mail):
    listing_id, token = listed(client, mail)
    answer = client.post("/api/appvault/upload", content=b"zip", headers={
        "X-AppVault-Manage": f"{listing_id}.{token}", "X-AppVault-Filename": "a.zip", "X-AppVault-Version": "1"})
    assert answer.status_code == 403


# ---------------------------------------------------------------- downloads

def test_a_free_download_is_an_attachment_that_never_runs(client, mail):
    listing_id, _ = live_free_app(client, mail)
    answer = client.get(f"/appvault/get/{listing_id}")
    assert answer.status_code == 200 and answer.content == b"PK\x03\x04 pretend zip"
    assert answer.headers["content-disposition"].startswith("attachment;")
    assert 'filename="pocket-planner-1.0.0.zip"' in answer.headers["content-disposition"]
    assert answer.headers["x-content-type-options"] == "nosniff"
    assert answer.headers["content-type"] == "application/octet-stream"
    assert answer.headers["content-length"] == str(len(b"PK\x03\x04 pretend zip"))
    csp = answer.headers["content-security-policy"]
    assert "default-src 'none'" in csp and "sandbox" in csp
    assert client.get("/appvault/get/..%2F..%2Fetc").status_code == 404
    assert client.get("/appvault/get/abcdefghijkl").status_code == 404


def test_a_paid_app_downloads_only_with_a_ticket_from_my_appvault(client, stripe, mail):
    listing_id, _ = live_paid_app(client, stripe, mail)
    assert client.get(f"/appvault/get/{listing_id}").status_code == 404
    assert client.get("/appvault/file/" + "z" * 32).status_code == 404
    assert paid(client, listing_id).json()["result"] == "purchase added"
    buyer_id, token = me_link(mail)
    answer = client.post("/api/appvault/me", json={"id": buyer_id, "token": token, "action": "load"}, headers=ORIGIN)
    purchase = answer.json()["purchases"][0]
    assert purchase["valid"] and purchase["file"]["version"] == "1.0.0"
    ticket = client.post("/api/appvault/me", json={"id": buyer_id, "token": token, "action": "download",
                                                   "purchase": purchase["id"]}, headers=ORIGIN).json()["url"]
    assert ticket.startswith("/appvault/file/")
    got = client.get(ticket)
    assert got.status_code == 200 and got.headers["content-disposition"].startswith("attachment;")
    assert got.headers["cache-control"] == "no-store"
    # Tickets don't last.
    from horizon import db
    with db.connect() as conn:
        conn.execute("UPDATE appvault_tickets SET created_at = created_at - 3600")
    assert client.get(ticket).status_code == 404
    # Another buyer's purchase isn't yours.
    assert client.post("/api/appvault/me", json={"id": buyer_id, "token": "q" * 43, "action": "load"},
                       headers=ORIGIN).status_code == 404


# ---------------------------------------------------------------- a one-time sale

def test_a_one_time_sale_from_checkout_to_licence_and_refund(client, stripe, mail):
    from horizon import appvault
    listing_id, token = live_paid_app(client, stripe, mail)
    account = stripe.last("accounts")
    assert account["fields"]["type"] == "express" and account["fields"]["capabilities[card_payments][requested]"]
    link = stripe.last("account_links")["fields"]
    assert link["return_url"] == f"{SITE}/appvault/manage?stripe=back" and token not in json.dumps(link)
    assert client.post("/api/appvault/checkout", json={"app": listing_id}, headers=ORIGIN).status_code == 400
    answer = client.post("/api/appvault/checkout", json={"app": listing_id, "adult": True}, headers=ORIGIN)
    assert answer.json() == {"url": "https://checkout.stripe.example/c/1"}
    call = stripe.last("checkout/sessions")
    assert call["account"] == ACCOUNT and call["fields"]["mode"] == "payment"
    assert call["fields"]["payment_intent_data[application_fee_amount]"] == "25"
    assert call["fields"]["line_items[0][price_data][unit_amount]"] == "499"
    assert call["fields"]["success_url"] == f"{SITE}/appvault/thanks?session_id={{CHECKOUT_SESSION_ID}}"
    assert "application_fee_percent" not in json.dumps(call["fields"])

    assert paid(client, listing_id).json()["result"] == "purchase added"
    appvault.flush_mail()
    purchase = rows("appvault_purchases")[0]
    assert purchase["kind"] == "once" and purchase["fee_cents"] == 25 and purchase["amount_cents"] == 499
    # The key: shown once on the thanks page, and in the email; only its hash is kept.
    first = client.post("/api/appvault/claim", json={"session": "cs_test_1"}, headers=ORIGIN).json()
    assert re.fullmatch(r"AV(-[A-Z2-7]{4}){6}", first["key"])
    assert purchase["key_hash"] == appvault.key_hash(first["key"]) and first["key"] not in json.dumps(rows("appvault_purchases"))
    assert client.post("/api/appvault/claim", json={"session": "cs_test_1"}, headers=ORIGIN).status_code == 410
    to_buyer = [m for m in mail if m["to"] == BUYER][-1]
    assert first["key"] in to_buyer["body"] and "/me#" in to_buyer["body"]
    sale = [m for m in mail if m["to"] == BUILDER and "a sale" in m["subject"]][-1]
    assert "$0.25" in sale["body"] and BUYER not in sale["body"]
    # The licence check.
    check = client.post("/api/appvault/licence", json={"app": listing_id, "key": first["key"].lower()})
    assert check.json() == {"valid": True, "app": listing_id, "kind": "once", "active_until": None}
    # The builder's numbers.
    sales = manage(client, listing_id, token, "load").json()["sales"]
    assert sales["lines"][0]["count"] == 1 and sales["lines"][0]["gross"] == 499
    assert sales["lines"][0]["fee"] == 25 and sales["lines"][0]["net"] == 474
    # Stripe says it was refunded in the builder's dashboard.
    refund = {"id": "ch_1", "object": "charge", "payment_intent": "pi_1", "refunded": True, "amount_refunded": 499,
              "currency": "usd"}
    assert send_event(client, "charge.refunded", refund).json()["result"] == "refunded"
    assert client.post("/api/appvault/licence", json={"app": listing_id, "key": first["key"]}).json()["valid"] is False
    assert manage(client, listing_id, token, "load").json()["sales"]["lines"][0]["refunds"] == 499


def test_a_checkout_on_someone_elses_account_or_unpaid_makes_nothing(client, stripe, mail):
    listing_id, _ = live_paid_app(client, stripe, mail)
    obj = {"id": "cs_test_9", "mode": "payment", "payment_status": "paid", "amount_total": 499,
           "metadata": {"product": "appvault", "listing": listing_id}, "customer_details": {"email": BUYER}}
    assert send_event(client, "checkout.session.completed", obj, account="acct_Other").json()["result"] == "not ours"
    assert send_event(client, "checkout.session.completed", {**obj, "payment_status": "unpaid"}).json()["result"] == "unpaid"
    assert send_event(client, "checkout.session.completed", {**obj, "metadata": {}}).json()["result"] == "not ours"
    assert rows("appvault_purchases") == []


def test_the_owner_can_refund_with_the_application_fee(client, stripe, mail):
    owner(client)
    listing_id, _ = live_paid_app(client, stripe, mail)
    paid(client, listing_id)
    purchase_id = rows("appvault_purchases")[0]["id"]
    answer = client.post(f"/api/console/appvault/purchase/{purchase_id}/refund", headers=ORIGIN)
    assert answer.status_code == 200, answer.text
    call = stripe.last("refunds")
    assert call["account"] == ACCOUNT and call["fields"]["refund_application_fee"] == "true"
    assert call["fields"]["payment_intent"] == "pi_1"
    assert rows("appvault_purchases")[0]["status"] == "refunded"
    assert client.post(f"/api/console/appvault/purchase/{purchase_id}/refund", headers=ORIGIN).status_code == 409


# ---------------------------------------------------------------- a monthly subscription

def test_a_monthly_subscription_from_checkout_to_its_end(client, stripe, mail):
    listing_id, token = live_paid_app(client, stripe, mail, price_type="monthly", amount="3.00")
    client.post("/api/appvault/checkout", json={"app": listing_id, "adult": True}, headers=ORIGIN)
    call = stripe.last("checkout/sessions")["fields"]
    assert call["mode"] == "subscription" and call["subscription_data[application_fee_percent]"] == "5"
    assert call["line_items[0][price_data][recurring][interval]"] == "month"
    assert "payment_intent_data[application_fee_amount]" not in call

    assert paid(client, listing_id, mode="subscription", amount=300, subscription="sub_1").json()["result"] == "purchase added"
    key = client.post("/api/appvault/claim", json={"session": "cs_test_1"}, headers=ORIGIN).json()["key"]
    check = client.post("/api/appvault/licence", json={"app": listing_id, "key": key}).json()
    assert check["valid"] and check["kind"] == "monthly" and check["active_until"].endswith("Z")

    invoice = {"id": "in_1", "subscription": "sub_1", "amount_paid": 300, "currency": "usd",
               "application_fee_amount": 15, "payment_intent": "pi_sub_1",
               "lines": {"data": [{"period": {"end": int(time.time()) + 31 * 86400}}]}}
    assert send_event(client, "invoice.paid", invoice).json()["result"] == "paid"
    assert send_event(client, "invoice.paid", invoice).json()["result"] == "paid"   # another event, same invoice
    sales = manage(client, listing_id, token, "load").json()["sales"]
    assert sales["subscribers"] == 1 and sales["lines"][0]["count"] == 1 and sales["lines"][0]["fee"] == 15

    # A payment fails: still good while Stripe retries; it stops when Stripe gives up.
    assert send_event(client, "invoice.payment_failed", {"id": "in_2", "subscription": "sub_1"}).json()["result"] == "past_due"
    assert client.post("/api/appvault/licence", json={"app": listing_id, "key": key}).json()["valid"]
    later = int(time.time()) + 5
    updated = {"id": "sub_1", "status": "unpaid", "current_period_end": int(time.time()) + 86400,
               "cancel_at_period_end": False}
    assert send_event(client, "customer.subscription.updated", updated, created=later).json()["result"] == "unpaid"
    assert not client.post("/api/appvault/licence", json={"app": listing_id, "key": key}).json()["valid"]
    # An older event arriving late changes nothing.
    stale = {**updated, "status": "active"}
    assert send_event(client, "customer.subscription.updated", stale, created=later - 100).json()["result"] == "old"
    assert send_event(client, "customer.subscription.updated", stale, created=later + 1).json()["result"] == "active"
    assert send_event(client, "customer.subscription.deleted", {"id": "sub_1", "status": "canceled"},
                      created=later + 2).json()["result"] == "canceled"
    assert not client.post("/api/appvault/licence", json={"app": listing_id, "key": key}).json()["valid"]


def test_a_buyer_cancels_at_the_end_of_the_time_paid_for(client, stripe, mail):
    listing_id, _ = live_paid_app(client, stripe, mail, price_type="monthly", amount="3.00")
    paid(client, listing_id, mode="subscription", amount=300, subscription="sub_1")
    buyer_id, token = me_link(mail)
    me = client.post("/api/appvault/me", json={"id": buyer_id, "token": token, "action": "load"}, headers=ORIGIN).json()
    purchase = me["purchases"][0]
    assert purchase["can_cancel"]
    answer = client.post("/api/appvault/me", json={"id": buyer_id, "token": token, "action": "cancel",
                                                   "purchase": purchase["id"]}, headers=ORIGIN)
    assert answer.status_code == 200 and not answer.json()["purchases"][0]["can_cancel"]
    call = stripe.last("subscriptions/sub_1")
    assert call["method"] == "POST" and call["fields"] == {"cancel_at_period_end": "true"} and call["account"] == ACCOUNT
    assert answer.json()["purchases"][0]["valid"]


def test_existing_subscribers_keep_their_price_when_the_price_changes(client, stripe, mail):
    listing_id, token = live_paid_app(client, stripe, mail, price_type="monthly", amount="3.00")
    paid(client, listing_id, mode="subscription", amount=300, subscription="sub_1")
    before = len([c for c in stripe.calls if c["path"].startswith("subscriptions/")])
    manage(client, listing_id, token, "save", **{**LISTING, "price_type": "monthly", "amount": "9.00"})
    # Nothing touched the subscription; only new checkouts use the new price.
    assert len([c for c in stripe.calls if c["path"].startswith("subscriptions/")]) == before
    assert rows("appvault_purchases")[0]["amount_cents"] == 300


# ---------------------------------------------------------------- the webhook

def test_the_webhook_needs_stripes_signature_and_applies_each_event_once(client, stripe, mail):
    listing_id, _ = live_paid_app(client, stripe, mail)
    event = {"id": "evt_once", "type": "checkout.session.completed", "account": ACCOUNT, "created": int(time.time()),
             "data": {"object": {"id": "cs_test_1", "mode": "payment", "payment_status": "paid", "amount_total": 499,
                                 "currency": "usd", "payment_intent": "pi_1",
                                 "metadata": {"product": "appvault", "listing": listing_id},
                                 "customer_details": {"email": BUYER}}}}
    payload = json.dumps(event).encode()
    assert client.post("/api/appvault/stripe", content=payload).status_code == 400
    assert client.post("/api/appvault/stripe", content=payload,
                       headers={"Stripe-Signature": sign(payload, "whsec_wrong")}).status_code == 400
    assert client.post("/api/appvault/stripe", content=payload,
                       headers={"Stripe-Signature": sign(payload, at=int(time.time()) - 3600)}).status_code == 400
    first = client.post("/api/appvault/stripe", content=payload, headers={"Stripe-Signature": sign(payload)})
    assert first.status_code == 200 and first.json()["result"] == "purchase added"
    again = client.post("/api/appvault/stripe", content=payload, headers={"Stripe-Signature": sign(payload)})
    assert again.json()["result"] == "repeat"
    assert len(rows("appvault_purchases")) == 1 and [r["id"] for r in rows("appvault_events")].count("evt_once") == 1
    # The same checkout in a different event still makes one purchase.
    event["id"] = "evt_twice"
    payload = json.dumps(event).encode()
    assert client.post("/api/appvault/stripe", content=payload,
                       headers={"Stripe-Signature": sign(payload)}).json()["result"] == "known"
    assert len(rows("appvault_purchases")) == 1


def test_the_webhook_comes_from_stripe_not_a_page(client, stripe, mail):
    # No Origin header: the same-site check makes way for the signature.
    payload = json.dumps({"id": "evt_x", "type": "ping", "data": {"object": {}}}).encode()
    answer = client.post("/api/appvault/stripe", content=payload, headers={"Stripe-Signature": sign(payload)})
    assert answer.status_code == 200 and answer.json()["result"] == "ignored"


# ---------------------------------------------------------------- licences

def test_a_new_key_replaces_the_old_one(client, mail):
    listing_id, _ = live_free_app(client, mail)
    got = client.post("/api/appvault/free", json={"app": listing_id, "email": BUYER, "adult": True}, headers=ORIGIN)
    assert got.status_code == 200
    from horizon import appvault
    appvault.flush_mail()
    old = re.search(r"AV(-[A-Z2-7]{4}){6}", [m for m in mail if m["to"] == BUYER][-1]["body"]).group(0)
    assert client.post("/api/appvault/licence", json={"app": listing_id, "key": old}).json()["valid"]
    buyer_id, token = me_link(mail)
    purchase_id = rows("appvault_purchases")[0]["id"]
    answer = client.post("/api/appvault/me", json={"id": buyer_id, "token": token, "action": "newkey",
                                                   "purchase": purchase_id}, headers=ORIGIN).json()
    new = answer["key"]
    assert new != old
    assert not client.post("/api/appvault/licence", json={"app": listing_id, "key": old}).json()["valid"]
    assert client.post("/api/appvault/licence", json={"app": listing_id, "key": new}).json()["valid"]
    assert not client.post("/api/appvault/licence", json={"app": "abcdefghijkl", "key": new}).json()["valid"]
    assert new not in json.dumps(rows("appvault_purchases"))


def test_the_licence_check_is_open_to_apps_limited_and_tells_nothing_about_buyers(client, mail):
    listing_id, _ = live_free_app(client, mail)
    client.post("/api/appvault/free", json={"app": listing_id, "email": BUYER, "adult": True}, headers=ORIGIN)
    answer = client.post("/api/appvault/licence", json={"app": listing_id, "key": "AV-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA"})
    assert answer.status_code == 200 and answer.json() == {"valid": False, "app": listing_id}
    assert "access-control-allow-origin" not in answer.headers
    assert client.post("/api/appvault/licence", json={"app": listing_id, "key": "nonsense"}).status_code == 400
    statuses = [client.post("/api/appvault/licence", json={"app": listing_id, "key": "AV-" + "B" * 24}).status_code
                for _ in range(70)]
    assert statuses[-1] == 429
    assert BUYER not in answer.text


# ---------------------------------------------------------------- free apps and My AppVault

def test_getting_a_free_app_answers_the_same_and_sends_one_key(client, mail):
    from horizon import appvault
    listing_id, _ = live_free_app(client, mail)
    body = {"app": listing_id, "email": BUYER, "adult": True}
    assert client.post("/api/appvault/free", json={**body, "adult": False}, headers=ORIGIN).status_code == 400
    one = client.post("/api/appvault/free", json=body, headers=ORIGIN)
    two = client.post("/api/appvault/free", json=body, headers=ORIGIN)
    assert one.json() == two.json() and one.json()["message"] == appvault.FREE_SENT
    appvault.flush_mail()
    assert len(rows("appvault_purchases")) == 1
    bodies = [m["body"] for m in mail if m["to"] == BUYER]
    assert len(bodies) == 2 and "licence key" in bodies[0] and "AV-" not in bodies[1]
    # The trap: answered "done", nothing kept.
    client.post("/api/appvault/free", json={**body, "email": "bot@example.com", "website": "x"}, headers=ORIGIN)
    assert len(rows("appvault_buyers")) == 1


def test_send_me_my_link_again_says_the_same_whoever_asks(client, mail):
    from horizon import appvault
    listing_id, _ = live_free_app(client, mail)
    client.post("/api/appvault/free", json={"app": listing_id, "email": BUYER, "adult": True}, headers=ORIGIN)
    appvault.flush_mail()
    before = len(mail)
    known = client.post("/api/appvault/resend", json={"email": BUYER.upper()}, headers=ORIGIN)
    unknown = client.post("/api/appvault/resend", json={"email": "nobody@example.com"}, headers=ORIGIN)
    assert known.status_code == unknown.status_code == 200
    assert known.json() == unknown.json() == {"ok": True, "message": appvault.RESENT}
    appvault.flush_mail()
    assert [m["to"] for m in mail[before:]] == [BUYER]
    statuses = [client.post("/api/appvault/resend", json={"email": "nobody@example.com"}, headers=ORIGIN).status_code
                for _ in range(5)]
    assert statuses[-1] == 429


# ---------------------------------------------------------------- clean-up

def test_old_files_and_records_go(client, stripe, mail):
    from horizon import appvault, db
    listing_id, token = live_free_app(client, mail)
    first = rows("appvault_versions")[0]["id"]
    assert upload(client, listing_id, token, version="1.1.0").status_code == 200
    approve_versions(listing_id)
    old_file = appvault._file(first)
    assert old_file.exists()
    now = time.time()
    appvault.forget_old(now + 29 * 86400)
    assert old_file.exists()                       # replaced, but within the grace period
    appvault.forget_old(now + 31 * 86400)
    assert not old_file.exists()
    # A rejected file goes at once; a rejected listing after 30 days.
    other_id, other_token = listed(client, mail, name="Second App")
    upload(client, other_id, other_token)
    rejected = [v for v in rows("appvault_versions") if v["listing_id"] == other_id][0]["id"]
    appvault.act_version(rejected, "reject")
    assert not appvault._file(rejected).exists()
    appvault.act(other_id, "reject")
    appvault.forget_old(time.time() + 31 * 86400)
    assert other_id not in [r["id"] for r in rows("appvault_listings")]
    # A deleted listing with a buyer keeps its file 35 days, then the
    # purchase record is kept 7 years and then goes too.
    client.post("/api/appvault/free", json={"app": listing_id, "email": BUYER, "adult": True}, headers=ORIGIN)
    appvault.flush_mail()
    manage(client, listing_id, token, "delete")
    current = appvault._file([v for v in rows("appvault_versions") if v["status"] == "approved"][0]["id"])
    assert current.exists() and rows("appvault_listings")[0]["email"] == ""
    appvault.forget_old(time.time() + 34 * 86400)
    assert current.exists()
    appvault.forget_old(time.time() + 36 * 86400)
    assert not current.exists() and len(rows("appvault_purchases")) == 1
    appvault.forget_old(time.time() + 8 * 365 * 86400)
    assert rows("appvault_purchases") == [] and rows("appvault_buyers") == [] and rows("appvault_listings") == []
    with db.connect() as conn:
        conn.execute("INSERT INTO appvault_events (id, at) VALUES ('evt_old', ?)", (time.time() - 91 * 86400,))
    appvault.forget_old()
    assert rows("appvault_events") == [] or "evt_old" not in [r["id"] for r in rows("appvault_events")]


def test_the_clean_up_runs_with_the_other_jobs():
    from horizon import appvault, upkeep
    assert appvault.forget_old in upkeep.jobs()


# ---------------------------------------------------------------- no email leaks

def test_no_builder_or_buyer_email_reaches_pages_answers_logs_or_notices(client, stripe, mail, caplog):
    caplog.set_level(logging.DEBUG)
    listing_id, token = live_paid_app(client, stripe, mail)
    paid(client, listing_id)
    from horizon import appvault
    appvault.flush_mail()
    public = [client.get("/appvault").text, client.get("/api/appvault/apps").text,
              client.get("/apps/appvault").text, client.get("/").text,
              client.post("/api/appvault/licence", json={"app": listing_id, "key": "AV-" + "C" * 24}).text,
              client.post("/api/appvault/checkout", json={"app": listing_id, "adult": True}, headers=ORIGIN).text,
              submit(client, name="Other").text]
    for text in public:
        assert BUILDER not in text and BUYER not in text
    to_owner = [m for m in mail if m["to"] in ("", "owner@example.com")]
    assert to_owner, "the owner hears about new listings"
    for m in to_owner:
        assert BUILDER not in m["body"] and BUYER not in m["body"]
    assert BUILDER not in caplog.text and BUYER not in caplog.text
    # The checkout's id in the thanks page's address is kept out of the access log.
    from horizon.main import _HideSecretLinks
    record = logging.LogRecord("uvicorn.access", logging.INFO, "", 0,
                               'GET /appvault/thanks?session_id=cs_test_1 HTTP/1.1', None, None)
    assert not _HideSecretLinks().filter(record)


def test_a_support_email_is_only_for_buyers(client, mail):
    listing_id, _ = listed(client, mail, support="help.desk@example.com", web="https://app.example")
    approve(listing_id)
    apps = client.get("/api/appvault/apps").json()["apps"]
    assert apps and apps[0]["support_email"] is True and "help.desk@example.com" not in json.dumps(apps)


def test_paid_web_links_are_only_for_buyers(client, stripe, mail):
    listing_id, token = listed(client, mail, price_type="once", amount="2.00", web="https://secret-app.example")
    connected(client, stripe, listing_id, token)
    approve(listing_id)
    text = client.get("/api/appvault/apps").text + client.get("/appvault").text
    assert "secret-app.example" not in text and '"has_web":true' in text.replace(" ", "")


# ---------------------------------------------------------------- the pages

def test_the_appvault_page_explains_the_money_and_the_orbyt_difference(client, stripe, mail):
    page = flat(client.get("/appvault").text)
    assert "You keep 95%" in page and "We take 5%" in page
    assert "minus Stripe's own card fees, which Stripe charges you" in page
    assert "no ownership, no equity and no claim on your app" in page
    assert "Orbyt is different: it's free and only for showing a project" in page
    assert "Payouts come from Stripe, straight to you" in page
    assert "/api/appvault/licence" in page
    assert "<script>" not in page and 'style="' not in page


def test_appvault_promises_say_their_headings_once(client, stripe, mail):
    """1.41.0 (round-19 review): the promise box repeated itself ("You keep
    95%. You keep 95% of each sale", "You're the seller. You're the
    seller:"). Like Orbyt's in 1.40.0, each heading is its promise's own
    opening words, said once; the fee and the share are unchanged."""
    page = flat(client.get("/appvault").text)
    box = page.split('class="sc-promises av-promises"', 1)[1].split("</ul>", 1)[0]
    assert "<b>You keep 95% of each sale,</b> minus Stripe's own card fees, which Stripe charges you." in box
    assert "<b>MTRX Horizyn takes 5% of each sale and nothing else:</b> no ownership, no equity and no claim" in box
    assert "<b>You're the seller:</b> your name is on the buyer's receipt" in box
    words = re.sub(r"</?b>", "", box)
    for opening in ("You keep 95%", "takes 5%", "You're the seller", "We take"):
        assert words.count(opening) <= 1, (opening, words)
    assert box.count("<li") == 3 and box.count("<b>") == 3
    # The bold opening runs on into its sentence (not a heading on a line of its own).
    css = (Path(__file__).resolve().parent.parent / "static" / "css" / "appvault.css").read_text()
    assert ".av-promises b { display: inline;" in css


def test_orbyt_stays_free_and_points_sellers_to_appvault(client, mail):
    page = flat(client.get("/orbyt").text)
    # 1.40.0: the promises' headings are their own first sentences.
    assert "You keep 100% of your idea." in page and "No money moves through Orbyt." in page
    assert "AppVault" in page and "5%" in page


def test_appvault_is_in_the_apps_list_and_the_legal_pages(client, mail):
    assert "AppVault" in client.get("/apps").text
    intro = client.get("/apps/appvault")
    assert intro.status_code == 200 and "/appvault" in intro.text
    assert client.get("/apps/appvault/demo").status_code == 200
    terms = flat(client.get("/terms").text)
    assert 'id="appvault"' in terms and "5%" in terms and "18" in terms
    assert "3 December 2026" in terms
    privacy = flat(client.get("/privacy").text)
    assert 'id="appvault"' in privacy and "licence key" in privacy and "SHA-256" in privacy
    assert "/appvault" in client.get("/sitemap.xml").text


def test_appvault_moves_to_its_own_address_only_with_its_own_switch(client, mail, monkeypatch):
    monkeypatch.setenv("MTRX_APP_SUBDOMAINS", "1")
    assert client.get("/appvault", follow_redirects=False).status_code == 200
    monkeypatch.setenv("MTRX_APPVAULT_SUBDOMAIN", "1")
    moved = client.get("/appvault/me", follow_redirects=False)
    assert moved.status_code == 301 and moved.headers["location"] == "https://appvault.mtrxhorizyn.com/me"
    inside = client.get("/", headers={"Host": "appvault.mtrxhorizyn.com"})
    assert inside.status_code == 200 and 'id="appvault"' in inside.text
    assert client.get("/api/console/appvault", headers={"Host": "appvault.mtrxhorizyn.com"}).status_code == 404


def test_the_appvault_scripts_check_what_the_server_checks_in_node():
    node = shutil.which("node")
    if node is None:
        pytest.skip("node isn't installed")
    for script in ("static/js/appvault-form.js", "static/js/appvault.js", "static/js/appvault-manage.js",
                   "static/js/appvault-me.js", "static/js/appvault-thanks.js"):
        subprocess.run([node, "--check", str(ROOT / script)], check=True)
    result = subprocess.run([node, "--test", "--test-reporter=tap", str(ROOT / "tests/js/appvault_form.test.js")],
                            capture_output=True, text=True, timeout=60)
    assert result.returncode == 0, result.stdout + result.stderr


def test_the_tables_exist(tmp_path, monkeypatch):
    monkeypatch.setenv("MTRX_DB_PATH", str(tmp_path / "x.db"))
    from horizon import db
    db.init()
    with sqlite3.connect(tmp_path / "x.db") as conn:
        names = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert {"appvault_listings", "appvault_versions", "appvault_purchases", "appvault_buyers", "appvault_events",
            "appvault_payments", "appvault_tokens", "appvault_buyer_tokens", "appvault_tickets"} <= names


def test_the_approved_email_says_only_what_is_still_missing(monkeypatch):
    """1.34.0: it said "It shows once it has an approved file or a web-app
    link" even to a builder whose listing had a link already."""
    from horizon import appvault
    monkeypatch.setenv("MTRX_PUBLIC_URL", SITE)
    row = {"id": "av-test-0001", "name": "Pocket Planner", "builder": "Ada", "price_type": "free",
           "charges_enabled": 0, "web": "https://planner.example/app"}
    _, text = appvault.approved_email(row, "LINK")
    assert "It's on AppVault now" in text and "Before buyers can see it" not in text
    assert "approved file" not in text and "web-app link" not in text
    _, text = appvault.approved_email({**row, "web": ""}, "LINK", has_file=True)
    assert "It's on AppVault now" in text and "Before buyers" not in text
    _, text = appvault.approved_email({**row, "web": ""}, "LINK")
    assert "Before buyers can see it, upload your app (it's checked too) or add a web-app link" in text
    _, text = appvault.approved_email({**row, "price_type": "once"}, "LINK")
    assert "Before buyers can see it, connect your Stripe account with your manage link." in text
    _, text = appvault.approved_email({**row, "price_type": "once", "web": ""}, "LINK")
    assert "connect your Stripe account, and upload your app" in text


def test_each_listing_has_a_monogram_tile_made_from_its_name():
    """1.34.0: cards were text only. A tile with the app's initials on one of
    a few tones, made from the name and id: nothing uploaded or served."""
    from horizon import appvault
    assert appvault.monogram("Pocket Planner") == "PP"
    assert appvault.monogram("kettle") == "K"
    assert appvault.monogram("  ✨ 3D printer queue") == "3P"
    assert appvault.monogram("élan vital") == "ÉV"
    assert appvault.monogram("!!!") == "A"
    tones = {appvault.tone(f"av-{i:04d}") for i in range(60)}
    assert tones == set(range(appvault.MONOGRAM_TONES))
    assert appvault.tone("av-0001") == appvault.tone("av-0001")
    template = (Path(__file__).resolve().parent.parent / "templates" / "appvault.html").read_text()
    assert '<span class="av-mono av-tone-{{ a.tone }}" aria-hidden="true">{{ a.monogram }}</span>' in template


def test_browse_apps_shows_only_once_there_are_apps(client, mail):
    # 1.40.0: as Orbyt's "Browse projects": with no apps, the button led to an empty list.
    hero = flat(client.get("/appvault").text).split('class="cta-row v-hero-go"', 1)[1].split("</div>", 1)[0]
    assert 'href="#browse"' not in hero and 'href="#sell"' in hero
    live_free_app(client, mail)
    hero = flat(client.get("/appvault").text).split('class="cta-row v-hero-go"', 1)[1].split("</div>", 1)[0]
    assert 'href="#browse">Browse apps</a>' in hero and 'href="#sell"' in hero
