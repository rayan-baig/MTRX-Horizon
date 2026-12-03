// AppVault's form rules, run in Node:
// `node --test tests/js/appvault_form.test.js`. tests/test_appvault.py runs it too.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const F = require(path.join(__dirname, "..", "..", "static", "js", "appvault-form.js"));

const good = { name: "Pocket Planner", line: "Plan your week", description: "A small planner.",
  category: "productivity", platforms: ["windows"], price_type: "once", amount: "4.99", currency: "usd",
  web: "https://planner.example/app", support: "help@example.com", builder: "Ada", email: "ada@example.com",
  adult: true, own: true, clean: true };

test("a good listing has no problems, and only its own fields are sent", () => {
  assert.deepEqual(F.problems(good), {});
  const body = F.listingBody({ ...good, extra: "x" });
  assert.equal("extra" in body, false);
  assert.equal(body.amount, "4.99");
  assert.equal(F.listingBody({ ...good, price_type: "free" }).amount, "");
});

test("the three ticks, the email and the fields are all checked", () => {
  const bad = F.problems({ ...good, adult: false, own: false, clean: false, email: "nope", name: "",
    category: "casino", platforms: [], web: "http://x.example", support: "javascript:alert(1)" });
  assert.deepEqual(Object.keys(bad).sort(), ["adult", "category", "clean", "email", "name", "own", "platforms",
    "support", "web"]);
  assert.match(F.problems({ ...good, description: "mail me at a@example.com" }).description, /email addresses/);
  assert.match(F.problems({ ...good, amount: "0.50" }).amount, /\$1\.00 to \$1,000\.00/);
  assert.deepEqual(F.problems({ ...good, email: "", adult: false }, true), {});
});

test("paid apps are refused while selling is closed, free ones aren't", () => {
  assert.ok(F.problems(good, false, false).price_type);
  assert.deepEqual(F.problems({ ...good, price_type: "free", amount: "" }, false, false), {});
});

test("the fee matches the server: to the nearest cent, half rounding up", () => {
  const cases = [[499, 25], [250, 13], [100, 5], [999, 50], [1010, 51], [10, 1], [9, 0], [0, 0]];
  for (const [cents, fee] of cases) assert.equal(F.feeCents(cents, 5), fee, String(cents));
  assert.equal(F.feeCents(1000, 7), 70);
  assert.equal(F.feeLine("once", "4.99", "usd", 5),
    "On each sale of $4.99: AppVault takes $0.25 (5%), and you get $4.74 before Stripe's card fees.");
  assert.match(F.feeLine("monthly", "3", "gbp", 5), /^Each month of £3\.00/);
  assert.equal(F.feeLine("free", "3", "usd", 5), "");
  assert.equal(F.feeLine("once", "abc", "usd", 5), "");
});

test("amounts, links and support", () => {
  assert.equal(F.parseAmount("4.99"), 499);
  assert.equal(F.parseAmount("12"), 1200);
  assert.equal(F.parseAmount("1.5"), 150);
  assert.equal(F.parseAmount("1.999"), null);
  assert.equal(F.parseAmount("-1"), null);
  assert.ok(F.httpsOk("", 300));
  assert.ok(!F.httpsOk("https://a.example:8443/", 300));
  assert.ok(!F.httpsOk("https://user@a.example/", 300));
  assert.ok(F.supportOk("https://a.example/help"));
  assert.ok(F.supportOk("help@example.com"));
  assert.ok(!F.supportOk("mailto:help@example.com"));
});

test("only the allowed kinds of file, and plain versions", () => {
  for (const name of ["a.zip", "A.DMG", "x.pkg", "x.exe", "x.msi", "x.apk", "x.AppImage", "x.deb", "x.rpm"]) {
    assert.ok(F.extension(name), name);
  }
  assert.equal(F.extension("app-1.0.tar.gz"), "tar.gz");
  for (const name of ["a.html", "a.gz", "a.js", "zip", "", "a.svg"]) assert.equal(F.extension(name), null, name);
  assert.ok(F.versionOk("1.0.2"));
  assert.ok(!F.versionOk("../1"));
  assert.ok(!F.versionOk("1 0"));
});

test("links after # and the filters", () => {
  assert.deepEqual(F.readHash("#abcdefghijkl." + "t".repeat(43)), { id: "abcdefghijkl", token: "t".repeat(43) });
  assert.equal(F.readHash("#abc.def"), null);
  assert.equal(F.readApp("#a-abcdefghijkl"), "abcdefghijkl");
  assert.equal(F.readApp("#a-<script>"), null);
  const card = { name: "Pocket Planner", line: "Plan your week", builder: "Ada", category: "productivity",
    platforms: ["windows", "mac"], price_type: "once" };
  assert.ok(F.matches(card, {}));
  assert.ok(F.matches(card, { q: "WEEK", platform: "mac", category: "productivity", price: "once" }));
  assert.ok(!F.matches(card, { platform: "linux" }));
  assert.ok(!F.matches(card, { price: "free" }));
  assert.ok(!F.matches(card, { q: "chess" }));
});
