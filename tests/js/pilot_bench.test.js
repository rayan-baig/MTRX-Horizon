// Pilot's paraphrase benchmark (1.37.0), as tests: new wordings of real
// questions, on each page, with no AI key. See tests/js/pilot-bench/grade.js
// for how each answer is graded. The held-out set is never tuned on; these
// thresholds keep it from sliding back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { run, tally, page, TAGS } = require("./pilot-bench/grade.js");

test("1.37.0: Pilot answers 88% or more of the held-out wordings correctly, with at most one confident wrong answer", () => {
  const t = tally(run("heldout"));
  assert.ok(t.total >= 100, `held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 88, `held-out: ${JSON.stringify(t)}`);
  // One held-out answer still opens with a Yes or No it shouldn't (counted,
  // never looked at: the set isn't tuned on). It must not grow.
  assert.ok(t["confident-wrong"] <= 1, `held-out: ${JSON.stringify(t)}`);
});

test("1.38.0: the second held-out set (casual, parent, teen and investor wordings, with typos) stays at 82% or more, never with a wrong Yes or No", () => {
  // Written before 1.38.0's tuning and never tuned on: 66% before, 82% after.
  const t = tally(run("heldout2"));
  assert.ok(t.total >= 50, `second held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 82, `held-out 2: ${JSON.stringify(t)}`);
  assert.equal(t["confident-wrong"], 0, `held-out 2: ${JSON.stringify(t)}`);
});

test("1.39.0: the third held-out set (older and less technical visitors, second-language writers, sceptics; several slips, names, questions in parts) doesn't slide back", () => {
  // Written before 1.39.0's tuning and never tuned on: counted once before the
  // tuning (27.5%, 2 wrong leads), once part way (72.5%) and once at the end
  // (77.5%, 3 wrong leads); its misses are never printed. The aim was 88% with
  // no wrong Yes or No: not reached, so these are floors, never targets.
  const t = tally(run("heldout3"));
  assert.ok(t.total >= 40, `third held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 77.5, `held-out 3: ${JSON.stringify(t)}`);
  assert.ok(t["confident-wrong"] <= 3, `held-out 3: ${JSON.stringify(t)}`);
});

test("1.37.0: the tuning sets stay answered, and never with a wrong Yes or No", () => {
  for (const file of ["tune", "tune2", "tune3", "tune4", "tune5"]) {
    const results = run(file);
    const t = tally(results);
    const bad = results.filter((r) => r.verdict !== "correct").map((r) => `${r.verdict} [${r.page}] ${r.q}`);
    assert.equal(t["confident-wrong"], 0, `${file}: ${bad.join("; ")}`);
    assert.ok(t.rate >= 97, `${file}: ${JSON.stringify(t)}: ${bad.join("; ")}`);
  }
});

test("1.37.0: off-topic questions get no built-in answer (the panel then says it needs a key)", () => {
  const lines = fs.readFileSync(path.join(__dirname, "pilot-bench", "offtopic.txt"), "utf8").split("\n");
  const cut = lines.indexOf("# --- later");
  const first = lines.slice(0, cut).filter((l) => l.trim() && !l.startsWith("#"));
  const later = lines.slice(cut + 1).filter((l) => l.trim() && !l.startsWith("#"));
  const pages = ["/", "/genesis", "/orbyt", "/appvault"].map((p) => [p, page(p)]);
  const answered = (qs) => qs.flatMap((q) => pages.filter(([, say]) => say(q)).map(([p]) => `${p} ${q}`));
  // The first list, written before tuning: none at all.
  assert.deepEqual(answered(first), []);
  // The later yes/no list shares words with the site ("Is PayPal safe?",
  // "Can I sell my old phone?"): a few still get a built-in answer.
  const some = answered(later);
  assert.ok(some.length <= 14, some.join("; "));
});

// ---------------------------------------------------------------- 1.39.0: how Pilot reads a question
// With the live site's facts (grade.js), as a visitor would see it.
const PAGES = Object.fromEntries(["/", "/genesis", "/orbyt", "/appvault"].map((p) => [p, page(p)]));
const has = (text, tag) => TAGS[tag].test(text);

test("1.39.0: several spelling slips in one question are mended word by word", () => {
  const cases = [
    ["/genesis", "how do i cancle my pro subscripton", "proCancel"],
    ["/genesis", "can i untik a stpe i ticked by mistake", "untick"],
    ["/genesis", "does pro renw by itslef", "proRenew"],
    ["/genesis", "wil genesis wrok without internt", "offline"],
    ["/appvault", "wat currencys can buyers pay in", "currencies"],
    ["/appvault", "is ther a monthy fee to list my app", "listingFee"],
    ["/orbyt", "how do investers contcat me", "contact"],
    ["/", "how do i contcat the compnay", "reach"],
  ];
  for (const [p, q, tag] of cases) assert.ok(has(PAGES[p](q), tag), `${p} "${q}": ${PAGES[p](q).slice(0, 120)}`);
  // Still: short real words aren't turned into others, and slips alone, with no topic behind them, get nothing.
  for (const q of ["how do i cook rice", "where can i park", "sips of tea", "wat tim is it"]) assert.equal(PAGES["/genesis"](q), "", q);
});

test("1.39.0: a name Pilot doesn't know (an app's, a project's, a person's) is read as a name, not as the subject", () => {
  const cases = [
    ["/appvault", 'how do i set a price for "Tidy Tasks"', "setPrice"],
    ["/appvault", "can buyers pay for my app Bloomly in pounds", "currencies"],
    ["/genesis", "my grandson Kenji says genesis is free, is that right", "genesisFree"],
    ["/genesis", "I have an idea for an app called Pawfect, where do I start", "startIdea"],
    ["/orbyt", "can investors message me about Greenloop", "contact"],
    ["/", "my friend Priya runs a butchers, which app is for her", "fit"],
  ];
  for (const [p, q, tag] of cases) assert.ok(has(PAGES[p](q), tag), `${p} "${q}": ${PAGES[p](q).slice(0, 120)}`);
  // Other services and other subjects stay other subjects.
  for (const [p, q] of [["/genesis", "how do i cancel my Netflix subscription"], ["/appvault", "is Spotify worth paying for"],
    ["/genesis", "can genesis write my essay about Napoleon"], ["/orbyt", "whats the best pizza in Naples"]]) assert.equal(PAGES[p](q), "", q);
});

test("1.39.0: every part of a question in parts is answered, and no paragraph is printed twice", () => {
  const cases = [
    ["/genesis", "is genesis free and can i untick a step", ["genesisFree", "untick"]],
    ["/genesis", "does pro renew by itself and can i get a refund", ["proRenew", "proRefund"]],
    ["/appvault", "whats the biggest file i can upload and is there a listing fee", ["fileSize", "listingFee"]],
    ["/appvault", "can I sell my app Snapdash here and what currencies can buyers pay in", ["sell", "currencies"]],
    ["/orbyt", "is orbyt free, and do investors pay through it", ["cost", "noPay"]],
    ["/", "what is orbyt and what is appvault", ["versus", "appvaultText"]],
  ];
  for (const [p, q, tags] of cases) {
    const text = PAGES[p](q);
    for (const tag of tags) assert.ok(has(text, tag), `${p} "${q}" has no ${tag}: ${text.slice(0, 160)}`);
  }
  // Asked twice in one go, said once; and across every tuning wording, no paragraph repeats.
  const twice = PAGES["/genesis"]("is genesis free and is it free");
  assert.equal(twice.match(/Genesis is free/g).length, 1, twice);
  for (const file of ["tune", "tune2", "tune3", "tune4", "tune5"]) {
    for (const r of run(file)) {
      const paras = r.text.split("\n\n").map((x) => x.trim()).filter(Boolean);
      assert.equal(new Set(paras).size, paras.length, `${file} [${r.page}] ${r.q}`);
    }
  }
});

test("1.39.0: owning a piece of MTRX Horizyn is investing in it; MTRX owning a piece of yours is a No, both ways, on every page", () => {
  for (const p of ["/", "/genesis", "/orbyt", "/appvault"]) {
    for (const q of ["could i own a piece of mtrx horizyn", "can i become a shareholder in rankup", "how do i invest in mtrx horizyn",
      "is it possible to buy shares in mtrx", "can i put some money into cyberlogix"]) {
      const text = PAGES[p](q);
      assert.ok(has(text, "invest"), `${p} "${q}": ${text.slice(0, 120)}`);
      assert.doesNotMatch(text, /^\*\*No\b/, `${p} "${q}"`);
    }
  }
  for (const p of ["/", "/genesis"]) {
    for (const q of ["does mtrx want a share of my idea", "will mtrx take a percentage of my business", "does mtrx want a piece of my company"]) {
      const text = PAGES[p](q);
      assert.match(text, /^\*\*No\b/, `${p} "${q}": ${text.slice(0, 120)}`);
      assert.ok(!has(text, "invest"), `${p} "${q}"`);
    }
    // Never a Yes, and never the investing answer, when MTRX would be the owner.
    for (const q of ["does mtrx own my idea", "will you own part of my app", "do you get a stake in my project"]) {
      const text = PAGES[p](q);
      assert.doesNotMatch(text, /^\*\*Yes\b/, `${p} "${q}"`);
      assert.ok(has(text, "equity") || has(text, "genesisOwn") || has(text, "ownIdea"), `${p} "${q}": ${text.slice(0, 120)}`);
      assert.ok(!has(text, "invest"), `${p} "${q}"`);
    }
  }
  assert.match(PAGES["/orbyt"]("will mtrx take a percentage of my business"), /^\*\*No: Orbyt takes no cut\.\*\*/);
  assert.match(PAGES["/orbyt"]("does orbyt take a cut of my deal"), /^\*\*No: Orbyt takes no cut\.\*\*/);
  assert.match(PAGES["/appvault"]("does mtrx want a share of my app"), /^\*\*No: your app stays 100% yours\.\*\*/);
  assert.match(PAGES["/appvault"]("do i still own my app"), /^\*\*Yes: your app stays 100% yours\.\*\*/);
});
