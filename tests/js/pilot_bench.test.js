// Pilot's paraphrase benchmark (1.37.0), as tests: new wordings of real
// questions, on each page, with no AI key. See tests/js/pilot-bench/grade.js
// for how each answer is graded. The held-out set is never tuned on; these
// thresholds keep it from sliding back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { run, tally, page } = require("./pilot-bench/grade.js");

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

test("1.37.0: the tuning sets stay answered, and never with a wrong Yes or No", () => {
  for (const file of ["tune", "tune2", "tune3", "tune4"]) {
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
