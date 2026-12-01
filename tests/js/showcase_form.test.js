// The Orbyt showcase's form rules, run in Node:
// `node --test tests/js/showcase_form.test.js`. tests/test_showcase.py runs it too.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const F = require(path.join(__dirname, "..", "..", "static", "js", "showcase-form.js"));
const S = require(path.join(__dirname, "..", "..", "static", "js", "genesis-store.js"));
const V = require(path.join(__dirname, "..", "..", "static", "js", "vortex-form.js"));

const good = { name: "Kettle Club", line: "Shared kettles for office floors", audience: "Small offices",
  description: "We have a prototype.", stage: "prototype", looking: ["partners"], link: "https://kettle.example/a",
  builder: "Ada", email: "ada@example.com", adult: true, rights: true, public_ok: true };

test("a good listing has no problems, and only its own fields are sent", () => {
  assert.deepEqual(F.problems(good), {});
  const body = F.listingBody({ ...good, extra: "x", website: "" });
  assert.equal("extra" in body, false);
  assert.deepEqual(Object.keys(body).sort(), ["adult", "audience", "builder", "description", "email", "line",
    "link", "looking", "name", "public_ok", "rights", "stage", "website"]);
});

test("the three ticks must each be ticked, with the server's words", () => {
  for (const tick of ["adult", "rights", "public_ok"]) {
    for (const value of [false, undefined, "true", 1]) {
      const bad = F.problems({ ...good, [tick]: value });
      assert.ok(bad[tick], `${tick}=${value}`);
    }
  }
  assert.match(F.problems({ ...good, adult: false }).adult, /ask a parent or guardian to publish it for you/);
});

test("lengths, choices, emails and links are checked like the server", () => {
  assert.ok(F.problems({ ...good, name: "x".repeat(61) }).name);
  assert.ok(F.problems({ ...good, line: "" }).line);
  assert.ok(F.problems({ ...good, description: "x".repeat(1201) }).description);
  assert.ok(F.problems({ ...good, description: "mail me: a@b.example" }).description);
  assert.ok(F.problems({ ...good, stage: "unicorn" }).stage);
  assert.ok(F.problems({ ...good, looking: [] }).looking);
  assert.ok(F.problems({ ...good, looking: ["money"] }).looking);
  assert.ok(F.problems({ ...good, email: "nope" }).email);
  for (const link of ["http://a.example", "javascript:alert(1)", "https://u:p@a.example", "https://10.0.0.1/",
    "https://localhost/", "https://a.example:8443/", "https://a b.example", "https://a.example/\"x"]) {
    assert.equal(F.linkOk(link), false, link);
    assert.ok(F.problems({ ...good, link }).link, link);
  }
  for (const link of ["", "https://a.example", "https://www.a.example/path?x=1#y"]) assert.equal(F.linkOk(link), true, link);
  // The manage page has no email box or ticks.
  assert.deepEqual(F.problems({ ...good, email: "", adult: false, rights: false, public_ok: false }, true), {});
});

test("contact is checked like the server", () => {
  const msg = { name: "Sam", organisation: "", email: "sam@example.com", role: "investor", message: "Hello" };
  assert.deepEqual(F.contactProblems(msg), {});
  assert.ok(F.contactProblems({ ...msg, role: "boss" }).role);
  assert.ok(F.contactProblems({ ...msg, email: "x" }).email);
  assert.ok(F.contactProblems({ ...msg, message: "" }).message);
  assert.deepEqual(F.contactBody("abcdefghij", { ...msg, website: "" }),
    { listing: "abcdefghij", ...msg, website: "" });
});

test("a Genesis project fills in the listing, with its stage", () => {
  const made = S.create({ name: "Kettle Club", pitch: "Shared kettles", audience: "Offices" }).project;
  assert.deepEqual(F.fromGenesis(made), { name: "Kettle Club", line: "Shared kettles", audience: "Offices", stage: "idea" });
  assert.equal(F.stageFromGenesis({ stage: "plan" }), "idea");
  assert.equal(F.stageFromGenesis({ stage: "build" }), "prototype");
  assert.equal(F.stageFromGenesis({ stage: "launch" }), "prototype");
  assert.equal(F.stageFromGenesis({ stage: "launch", launched: true }), "launched");
  assert.equal(F.fromGenesis({ name: "x".repeat(100) }).name.length, F.LIMITS.name);
});

test("only the project's id is handed over from Genesis, and read back once", () => {
  const data = new Map();
  const session = { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k) };
  const local = { getItem: (k) => (data.has("L" + k) ? data.get("L" + k) : null),
    setItem: (k, v) => data.set("L" + k, String(v)), removeItem: (k) => data.delete("L" + k) };
  const store = S.open(local);
  const made = S.create({ name: "Kettle Club", pitch: "Shared kettles", audience: "Offices" }).project;
  store.save([made]);
  assert.equal(S.offerToVortex(session, made.id), true);
  assert.equal(data.get(S.HANDOFF_KEY).includes("Kettle"), false);
  const got = V.handedOver(S, session, local);
  assert.equal(got.name, "Kettle Club");
  assert.equal(V.handedOver(S, session, local), null);
});

test("the manage link's #id.token is read, and nothing else", () => {
  const token = "a".repeat(43);
  assert.deepEqual(F.readManageHash(`#abcdefghijkl.${token}`), { id: "abcdefghijkl", token });
  for (const bad of ["", "#", "#abc", `#abcdefghijkl.short`, `#abc def.${token}`, `#abcdefghijkl.${token}<`]) {
    assert.equal(F.readManageHash(bad), null, bad);
  }
});

test("the filters show what was asked for", () => {
  const card = { stage: "prototype", looking: ["investors", "partners"] };
  assert.equal(F.matches(card, { looking: "", stage: "" }), true);
  assert.equal(F.matches(card, { looking: "partners", stage: "" }), true);
  assert.equal(F.matches(card, { looking: "feedback", stage: "" }), false);
  assert.equal(F.matches(card, { looking: "", stage: "launched" }), false);
  assert.equal(F.matches(card, { looking: "investors", stage: "prototype" }), true);
});
