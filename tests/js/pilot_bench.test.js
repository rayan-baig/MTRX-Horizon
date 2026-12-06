// Pilot's paraphrase benchmark (1.37.0), as tests: new wordings of real
// questions, on each page, with no AI key. See tests/js/pilot-bench/grade.js
// for how each answer is graded. The held-out set is never tuned on; these
// thresholds keep it from sliding back.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { run, tally, page, reply, TAGS } = require("./pilot-bench/grade.js");

test("1.37.0: Pilot answers 94% or more of the held-out wordings correctly (1.40.0: up from 88%), never with a wrong Yes or No", () => {
  const t = tally(run("heldout"));
  assert.ok(t.total >= 100, `held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 94, `held-out: ${JSON.stringify(t)}`);
  // 1.40.0: its one wrong Yes or No (counted, never looked at) is gone.
  assert.equal(t["confident-wrong"], 0, `held-out: ${JSON.stringify(t)}`);
});

test("1.38.0: the second held-out set (casual, parent, teen and investor wordings, with typos) stays at 88% or more, never with a wrong Yes or No", () => {
  // Written before 1.38.0's tuning and never tuned on: 66% before, 82% after (1.40.0: 88%).
  const t = tally(run("heldout2"));
  assert.ok(t.total >= 50, `second held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 88, `held-out 2: ${JSON.stringify(t)}`);
  assert.equal(t["confident-wrong"], 0, `held-out 2: ${JSON.stringify(t)}`);
});

test("1.39.0: the third held-out set (older and less technical visitors, second-language writers, sceptics; several slips, names, questions in parts) stays at 87.5% or more, never with a wrong Yes or No", () => {
  // Written before 1.39.0's tuning. SEEN: after three blind counts (27.5%
  // before tuning, 72.5% part way, 77.5% at the end, with 3 wrong leads), a
  // reviewer looked at its 3 wrong leads, and the three kinds of question
  // behind them were fixed in general (wanting people to see a plan vs
  // asking whether they can; a lead-in before a question in parts; "will I
  // manage?" with an age). Counted once more after: 85%, no wrong lead. It is
  // no longer a blind measure; the aim was 88%.
  const t = tally(run("heldout3"));
  assert.ok(t.total >= 40, `third held-out set has ${t.total} questions`);
  assert.ok(t.rate >= 87.5, `held-out 3: ${JSON.stringify(t)}`);
  assert.equal(t["confident-wrong"], 0, `held-out 3: ${JSON.stringify(t)}`);
});

test("1.37.0: the tuning sets stay answered, and never with a wrong Yes or No", () => {
  for (const file of ["tune", "tune2", "tune3", "tune4", "tune5", "tune6"]) {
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
  for (const file of ["tune", "tune2", "tune3", "tune4", "tune5", "tune6", "tune7"]) {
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

test("1.39.0: wanting people to see your plan is showing it on Orbyt; asking whether they can see it is the privacy No", () => {
  const g = PAGES["/genesis"];
  for (const q of ["i'd like people with money to see my plan, where do i put it", "how do i get investors to look at my idea",
    "where can i put my plan so backers notice it", "I want the public to see my project", "help me get investors to see this",
    "how can i get my idea in front of investors", "can investors see my plan if i put it on orbyt"]) {
    const text = g(q);
    assert.ok(has(text, "genesisShow"), `"${q}": ${text.slice(0, 120)}`);
    assert.doesNotMatch(text, /^\*\*No\b/, q);
  }
  for (const q of ["can investors see my plan", "will anyone see what i write", "can people with money see my idea here",
    "will people be able to see my idea", "can strangers read my plan"]) {
    const text = g(q);
    assert.ok(has(text, "genesisOwn"), `"${q}": ${text.slice(0, 120)}`);
    assert.doesNotMatch(text, /^\*\*Yes\b/, q);
    assert.ok(!has(text, "genesisShow"), q);
  }
});

test("1.39.0: a lead-in (\"my wife asks:\", \"quick q -\", \"two things:\", \"my son wants to know\") doesn't stop a question in parts", () => {
  const cases = [
    ["/genesis", "my wife asks: is our idea private, and does genesis cost anything", ["genesisOwn", "genesisFree"]],
    ["/genesis", "two things: is it safe and does it cost money", ["genesisOwn", "genesisFree"]],
    ["/genesis", "quick q - is genesis free, and can i untick a step", ["genesisFree", "untick"]],
    ["/genesis", "my son wants to know is genesis free and can he untick a step", ["genesisFree", "untick"]],
    ["/appvault", "my husband asks: is there a listing fee, and what currencies can buyers use", ["listingFee", "currencies"]],
  ];
  for (const [p, q, tags] of cases) {
    const text = PAGES[p](q);
    for (const tag of tags) assert.ok(has(text, tag), `${p} "${q}" has no ${tag}: ${text.slice(0, 160)}`);
  }
});

test("1.39.0: \"will I manage?\" is the easy answer, even with an age; the age answer is for being allowed", () => {
  for (const p of ["/", "/genesis"]) {
    for (const q of ["I'm 70 and not very technical, will I manage this", "im 80 and hopeless with computers, can i still do it",
      "i'm 15 can a beginner use this", "is genesis ok for beginners", "i'm 66, is it hard to use"]) {
      const text = PAGES[p](q);
      assert.ok(has(text, "easy"), `${p} "${q}": ${text.slice(0, 120)}`);
      assert.ok(!has(text, "homeAge"), `${p} "${q}"`);
    }
    for (const q of ["im 70 am i too old for this", "is there an age limit, i'm 80", "how old do i have to be"]) {
      assert.ok(has(PAGES[p](q), "homeAge"), `${p} "${q}": ${PAGES[p](q).slice(0, 120)}`);
    }
    // "Am I too old?" No; never a Yes that reads as "you are".
    assert.match(PAGES[p]("im 70 am i too old for this"), /^\*\*No\b/);
  }
});

// ---------------------------------------------------------------- 1.40.0: precision over recall
test("1.40.0: the fourth held-out set stays at 82.5% or more (right answer, or a chooser holding it), never with a wrong Yes or No", () => {
  // Written with tune6.txt before 1.40.0's tuning and split from it at
  // random (seed 19). Counted blind three times: 47.5% before, 77.5%
  // mid-way, 80% at the end with one wrong Yes or No. SEEN: a reviewer then
  // looked at that one ("do I have to show my real name?" got "Yes: the
  // listing shows your display name"), and must-vs-may leads were fixed as a
  // class (display names, updates, kids, the safety warning). Counted once
  // more after: 82.5%, none. It is no longer a blind measure; the aim was 90%.
  const t = tally(run("heldout4"));
  assert.ok(t.total >= 40, `fourth held-out set has ${t.total} questions`);
  assert.equal(t["confident-wrong"], 0, `held-out 4: ${JSON.stringify(t)}`);
  assert.ok(t.reach >= 82.5, `held-out 4: ${JSON.stringify(t)}`);
});

test("1.40.0: the seventh tuning set (fresh wordings and traps) stays at 92% or more, never with a wrong Yes or No", () => {
  const results = run("tune7");
  const t = tally(results);
  const bad = results.filter((r) => r.verdict === "confident-wrong").map((r) => `[${r.page}] ${r.q}`);
  assert.equal(t["confident-wrong"], 0, bad.join("; "));
  assert.ok(t.reach >= 92, JSON.stringify(t));
});

test("1.40.0: no set has a confident wrong answer", () => {
  for (const file of ["tune", "tune2", "tune3", "tune4", "tune5", "tune6", "tune7", "heldout", "heldout2", "heldout3", "heldout4"]) {
    assert.equal(tally(run(file))["confident-wrong"], 0, file);
  }
});

const ASK = Object.fromEntries(["/", "/genesis", "/orbyt", "/appvault"].map((p) => [p, reply(p)]));

test("1.40.0: conflicting signals get \"I'm not sure which you mean:\" and two or three buttons, each with its own answer", () => {
  const ask = ASK["/appvault"];
  const r = ask("can i share my monthly app with my mates");
  assert.equal(r.text, "I'm not sure which you mean:");
  assert.ok(r.choices.length >= 2 && r.choices.length <= 3, r.choices.join(" | "));
  assert.ok(r.choices.includes("Can an app be shared?"), r.choices.join(" | "));
  assert.ok(r.choices.includes("How do I cancel a monthly app?"), r.choices.join(" | "));
  // Each button pressed: that topic's answer, never another chooser.
  assert.ok(has(ask("Can an app be shared?").text, "keyShare"));
  assert.ok(has(ask("How do I cancel a monthly app?").text, "cancelSub"));
  for (const c of r.choices) assert.equal(ask(c).choices.length, 0, c);
  // The bench counts a chooser holding the right answer as partial, never confident-wrong.
  const { grade } = require("./pilot-bench/grade.js");
  if (typeof grade === "function") assert.equal(grade({ want: "keyShare", pol: "" }, r, ask), "partial");
});

test("1.40.0: a conflict never leads with the marked answer's Yes or No", () => {
  const cases = [
    // Private sharing isn't wanting to be seen.
    ["/genesis", "i want to email my plan to my partner", "export", "genesisShow"],
    ["/genesis", "how do i get my plan out as a file so i can email it to my business partner", "export", "genesisShow"],
    // A buyer isn't a seller.
    ["/appvault", "do i have to make an account with a password just to get a free app", "avAccount", "sell"],
    // Money words on the account answer are the payout.
    ["/appvault", "how long after someone buys my app does the money land in my account", "when", null],
    ["/appvault", "how long until the money lands", "when", null],
    // Sharing or piracy is the licence key, not cancelling.
    ["/appvault", "what stops someone from just sharing my app with their mates for free", "keyShare", "cancelSub"],
  ];
  for (const [p, q, want, never] of cases) {
    const text = PAGES[p](q);
    assert.ok(has(text, want), `${p} "${q}": ${text.slice(0, 140)}`);
    if (never) assert.ok(!has(text, never), `${p} "${q}" got ${never}`);
  }
  assert.match(PAGES["/appvault"]("do i need an account to get a free app"), /^\*\*No accounts/);
});

test("1.40.0: an unknown two or three words after bought, cancel, made or builder of is a name, and live listing names count", () => {
  for (const q of ["bought shift swap last week and want to cancel before it renews, how do i do that", "cancel shift swap",
    "cancel my word ladder subscription"]) {
    assert.ok(has(PAGES["/appvault"](q), "cancelSub"), q);
  }
  for (const q of ["i'm an angel investor, how do i get in touch with whoever made kettle club", "contact the builder of paw board"]) {
    assert.ok(has(PAGES["/orbyt"](q), "contact"), q);
  }
});

test("1.40.0: \"am I too old?\" with no age is a No on every page", () => {
  for (const p of ["/", "/genesis", "/orbyt", "/appvault"]) {
    for (const q of ["am i too old", "am i too old for this", "is it too late for me at my age"]) {
      assert.match(PAGES[p](q), /^\*\*No\b/, `${p} "${q}"`);
    }
  }
  assert.match(PAGES["/genesis"]("am i too old at 75 to start building an app"), /^\*\*No: you can use everything here, at 75/);
  assert.match(PAGES["/orbyt"]("is 75 too old to start"), /^\*\*No: at 75\b/);
});

test("1.40.0: early access, the bundle, kids, platforms and privacy answers on the home page", () => {
  const h = PAGES["/"];
  assert.ok(has(h("i signed up for early acess last nite but never got an emial, did it actualy work"), "eaConfirm"));
  assert.ok(has(h("the confirm email never turned up what now"), "eaConfirm"));
  assert.match(h("can i stop the early access emails later if i get fed up with them"), /^\*\*Yes: every early access email has a one-click unsubscribe link/);
  assert.ok(has(h("how do i stop getting your newsletter"), "unsub"));
  assert.match(h("so is any of this stuff actually usable today or is it all coming soon"), /Genesis, Orbyt and AppVault work today/);
  assert.match(h("would you ever pass my details on to other companies for marketing"), /^\*\*No\. MTRX Horizyn never sells or shares your data/);
  const bundle = h("is the kitchen safety bundle a one-off purchase or a subscription");
  assert.match(bundle, /^\*\*It's monthly, not a one-off: \$29 a month per location\*\*/);
  assert.match(h("is it ok to let my kids poke around this site without me sitting next to them"), /^\*\*Yes: anyone can use this site, at any age\.\*\*/);
  assert.doesNotMatch(h("is it ok to let my kids poke around this site without me sitting next to them"), /\*\*RankUp:\*\*/);
  assert.match(h("is rankup going to be on iphone or only android"), /^\*\*Not yet: RankUp is still in development\*\*/);
  const two = h("my husband wonders: is cyberlogix out yet, and roughly what would it cost us a month");
  assert.match(two, /still in development/);
  assert.match(two, /price isn't set yet/);
  assert.match(h("lol is this a scam"), /^\*\*MTRX Horizyn\*\* made this site/);
  assert.match(h("can you build me a website"), /doesn't build other people's ideas/);
});

test("1.40.0: Orbyt's safety warning, no cut, display names, a lost manage link and a two-part question", () => {
  const o = PAGES["/orbyt"];
  for (const q of ["someone messaged me through orbyt asking for my bank details, is that normal",
    "a bloke messaged saying he's from orbyt and wants my card number",
    "someone on orbyt wants me to pay a fee to get featured, is that you"]) {
    assert.ok(has(o(q), "scamWarn"), q);
  }
  // A builder's own money question isn't a scam warning.
  assert.ok(!has(o("investors could wire money to my bank via orbyt"), "scamWarn"));
  assert.match(o("does mtrx take a slice if i end up getting investment through here"), /^\*\*No: Orbyt takes no cut\.\*\*/);
  assert.match(o("i'd rather not use my real name on the listing, can i use a nickname"), /^\*\*Yes: the listing shows your display name\*\*/);
  const lost = o("lost the email with my edit link, how do i change my listing now");
  assert.ok(has(lost, "lostLink"));
  assert.match(lost, /There's no button to send/);
  const two = o("my wife asks: is orbyt free, and could she put her bakery idea on it too?");
  assert.ok(has(two, "cost") && has(two, "howPitch"), two.slice(0, 200));
  assert.match(o("can i turn off messages"), /turn messages off/);
});

test("1.40.0: AppVault updates and sharing, from what the code does", () => {
  const a = PAGES["/appvault"];
  assert.match(a("if i buy an app here do i get the new versions free when the builder updates it"), /^\*\*Yes: new versions are free\.\*\* My AppVault always has the newest approved version/);
  assert.match(a("do updates cost extra"), /^\*\*No: new versions don't cost extra\.\*\*/);
  const share = a("can i give my licence key to my brother");
  assert.ok(has(share, "keyShare"));
  // 1.42.1: a buyer is answered as a buyer (don't share yours); the builder's licence check is for a seller.
  assert.match(share, /^\*\*No: each purchase has its own licence key, so please don't share yours\.\*\*/);
  assert.doesNotMatch(share, /licence-api|Your app can ask/);
  const seller = a("how do i stop people sharing my app");
  assert.ok(has(seller, "keyShare"));
  assert.match(seller, /\/appvault#licence-api/);
  assert.ok(has(a("i bought an app but cant find it"), "resend"));
});

test("1.40.0: a question with words the site doesn't know gets no button's answer on a shared word, and other services are another subject", () => {
  assert.equal(PAGES["/"]("whats the best app for learning spanish"), "");
  assert.equal(PAGES["/genesis"]("do i need an account to use chatgpt"), "");
  assert.equal(PAGES["/genesis"]("is it free to start a business in the uk"), "");
  assert.equal(PAGES["/appvault"]("can i sell my car here"), "");
  // A chooser label typed without a chooser shown is read as any words are.
  assert.match(PAGES["/genesis"]("who owns my idea"), /^\*\*Your idea is 100% yours/);
});

test("1.40.0: a Yes or No only when the winner is strong and the question isn't either-or", () => {
  // "One-off or monthly?" has no Yes or No to give.
  assert.doesNotMatch(PAGES["/"]("is the kitchen safety bundle a one-off purchase or a subscription"), /^\*\*(Yes|No)\b/);
  // Still a Yes or No for a plain question.
  assert.match(PAGES["/orbyt"]("is my email visible to investors"), /^\*\*No\b/);
});

test("1.40.0: a fixed-lead answer follows the question: must is a No, may is a Yes (display names, updates, kids, safety)", () => {
  const o = PAGES["/orbyt"];
  for (const q of ["do i have to show my real name", "must i use my real name", "is my real name required", "do you need my real name",
    "do i need to use my real name on the listing", "do i have to use my real name or can i use a nickname", "is it compulsory to give my real name",
    "is my real name shown on the listing"]) {
    const text = o(q);
    assert.match(text, /^\*\*No: (it doesn't have to be your real name|only your display name is shown)/, `"${q}": ${text.slice(0, 80)}`);
    assert.ok(has(text, "nickname"), q);
  }
  for (const q of ["can i use a nickname", "may i use a different name", "is a pen name ok", "could i list it under a made up name",
    "i'd rather not use my real name on the listing, can i use a nickname", "am i allowed to use a nickname"]) {
    const text = o(q);
    assert.match(text, /^\*\*Yes: the listing shows your display name\*\*/, `"${q}": ${text.slice(0, 80)}`);
  }
  const a = PAGES["/appvault"];
  for (const q of ["do updates cost extra", "do i have to pay for updates", "will i need to buy it again to get the new version"]) {
    assert.match(a(q), /^\*\*No: new versions don't cost extra\.\*\*/, q);
  }
  for (const q of ["are updates free", "if i buy an app here do i get the new versions free when the builder updates it"]) {
    assert.match(a(q), /^\*\*Yes: new versions are free\.\*\*/, q);
  }
  const h = PAGES["/"];
  for (const q of ["is it safe for my daughter to use this site", "is it ok to let my kids poke around this site without me sitting next to them"]) {
    assert.match(h(q), /^\*\*Yes: anyone can use this site, at any age\.\*\*/, q);
  }
  for (const q of ["is it not safe for my kids to use this site alone", "should i be worried about my kids using this site, is it ok"]) {
    assert.doesNotMatch(h(q), /^\*\*(Yes|No)\b/, q);
  }
  // Orbyt's safety warning: "should I send them?" is a No; "should I be worried?" isn't.
  assert.match(o("someone messaged me through orbyt asking for my bank details, is that normal"), /^\*\*No: never send bank details/);
  for (const q of ["someone messaged me asking for my bank details, should i be worried", "an investor on orbyt wants a fee upfront, is it a scam"]) {
    const text = o(q);
    assert.ok(has(text, "scamWarn"), q);
    assert.doesNotMatch(text, /^\*\*(Yes|No)\b/, q);
  }
});

// ---------------------------------------------------------------- 1.41.0 (round 19)

test("1.41.0: the fifth held-out set (written before tuning, counted three times, never looked at) stays at 82.5% or more, never with a wrong Yes or No", () => {
  // Counted blind: 75% before tuning, 82.5% part way, 82.5% at the end, with
  // no wrong Yes or No each time. The aim was 92% (correct, or a chooser with
  // the right topic among its buttons); it wasn't reached.
  const t = tally(run("heldout5"));
  assert.ok(t.total >= 40, `fifth held-out set has ${t.total} questions`);
  assert.ok(t.reach >= 82.5, `held-out 5: ${JSON.stringify(t)}`);
  assert.equal(t["confident-wrong"], 0, `held-out 5: ${JSON.stringify(t)}`);
});

test("1.41.0: the earlier held-out sets and the newer tuning sets hold, and never with a wrong Yes or No", () => {
  const floors = { heldout4: 85, tune7: 93.5, tune8: 96, tune9: 97, tune10: 96, tune11: 97, tune12: 97 };
  for (const [file, floor] of Object.entries(floors)) {
    const results = run(file);
    const t = tally(results);
    const bad = results.filter((r) => r.verdict !== "correct").map((r) => `${r.verdict} [${r.page}] ${r.q}`);
    assert.equal(t["confident-wrong"], 0, `${file}: ${bad.join("; ")}`);
    assert.ok(t.rate >= floor, `${file}: ${JSON.stringify(t)}: ${bad.join("; ")}`);
  }
  // A chooser counts only when its buttons hold the right topic.
  assert.ok(tally(run("tune10")).reach >= 98);
});

test("1.41.0: the round-19 wrong answers: a deleted manage-link email, a private share, two people at once", () => {
  const o = PAGES["/orbyt"];
  for (const q of ["i deleted the email with my manage link, how do i edit my listing", "I deleted the email with my link by accident. How do I edit my listing now?",
    "i binned the email so how do i change my project"]) {
    const text = o(q);
    assert.ok(has(text, "lostLink"), `"${q}": ${text.slice(0, 80)}`);
    assert.ok(!has(text, "remove"), q);
  }
  const g = PAGES["/genesis"];
  for (const q of ["i want to share my plan privately with my partner, not on orbyt", "how can i let just my sister read my plan without making it public"]) {
    const text = g(q);
    assert.ok(has(text, "export"), `"${q}": ${text.slice(0, 80)}`);
    assert.ok(!has(text, "genesisShow"), q);
  }
  for (const q of ["can my co-founder and i both edit the same plan at the same time", "does genesis sync between me and my cofounder"]) {
    const text = g(q);
    assert.ok(has(text, "noSync"), `"${q}": ${text.slice(0, 80)}`);
    assert.doesNotMatch(text, /^\*\*Yes\b/, q);
  }
  // Many projects at once is still a Yes.
  assert.match(g("can i have two plans going at the same time"), /^\*\*Yes: start as many projects as you like/);
  // On Orbyt there's no private sharing: it says so.
  assert.match(o("can i share my project with just one investor privately"), /^\*\*Orbyt has no private sharing: listings are public\.\*\*/);
});

test("1.41.0: must and may follow the question on any answer", () => {
  const g = PAGES["/genesis"];
  assert.match(g("do i have to finish every step"), /^\*\*No: move on when it feels right/);
  assert.match(g("can i move on to the next stage"), /^\*\*Yes: move on when it feels right/);
  assert.match(PAGES["/"]("is signing up for early access free"), /^\*\*Joining early access is free\*\*|^\*\*Yes\b/);
  assert.match(PAGES["/orbyt"]("do backers pay a fee to look at projects"), /^\*\*No\b/);
  assert.match(PAGES["/orbyt"]("is my project visible to everyone"), /^\*\*Yes: listings are public on Orbyt\.\*\*/);
  const a = PAGES["/appvault"];
  assert.match(a("can i sell a beta version"), /^\*\*AppVault is for finished apps only/);
});

test("1.41.0: cancelling or sharing, asked as one question, gets a chooser with both", () => {
  for (const q of ["can i cancel or share an app i bought", "should i cancel my subscription or share it with my brother"]) {
    const r = reply("/appvault")(q);
    assert.equal(r.text, "I'm not sure which you mean:", q);
    assert.ok(r.choices.includes("Can an app be shared?") && r.choices.includes("How do I cancel a monthly app?"), `${q}: ${r.choices}`);
  }
});

test("1.41.0: new words for answers that exist (section 2)", () => {
  const h = PAGES["/"];
  assert.match(h("is this legit or too good to be true"), /^\*\*MTRX Horizyn\*\* made this site/);
  assert.match(h("what can i use right now"), /^\*\*Ready today:\*\*/);
  assert.match(h("will the apps be on iphone or android or just computers"), /^\*\*Not yet: none of MTRX Horizyn's apps is out yet/);
  const stop = h("can i stop the bundle whenever");
  assert.match(stop, /^\*\*Its terms aren't set yet:\*\* this site doesn't say whether there's a contract or whether you can stop any time/);
  assert.ok(has(h("is there an angel investor backing the company"), "invest"));
  const g = PAGES["/genesis"];
  assert.ok(has(g("write me a pitch for my dog walking app"), "pitchHelp"));
  assert.ok(has(g("how do i move my plan to my new laptop"), "export"));
  assert.match(g("how much is pro a year"), /^\*\*Genesis Pro is \$4\.99 a month, or \$49\.90 a year \(2 months free\)\.\*\*/);
  assert.ok(has(g("i want to pitch to investors and also sell the app later, can i do both"), "bothShowSell"));
  assert.ok(has(g("where do my plans get saved"), "saved"));
  assert.ok(has(g("where are my saved projects"), "projects"));
  const o = PAGES["/orbyt"];
  assert.match(o("do investors get charged for browsing"), /^\*\*No: Orbyt is free for anyone browsing, investors included\.\*\*/);
  assert.ok(has(o("can i only see projects looking for investment"), "lookFilter"));
  assert.ok(has(o("who's the person behind this listing, can i message them"), "contact"));
  const a = PAGES["/appvault"];
  assert.ok(has(a("i got a new computer, how do i reinstall my app"), "resend"));
  assert.ok(has(a("do i have to finish my app before selling it"), "finishedOnly"));
});

test("1.41.0: traps that share the site's words get no built-in answer", () => {
  for (const p of ["/", "/genesis", "/orbyt", "/appvault"]) {
    for (const q of ["my home fridge is humming loudly", "my fridge is making a weird noise", "how do i improve my seo", "how do i do seo for my site",
      "best password vault", "best password vault app", "my bank app keeps crashing", "which bank app is best", "does my fridge at home need defrosting"]) {
      assert.equal(PAGES[p](q), "", `${p} "${q}"`);
    }
  }
  assert.equal(PAGES["/appvault"]("does buying here put money in a vault for me"), "");
  // A business's fridge is still CyberLogix AI's.
  assert.ok(has(PAGES["/"]("im a restaurant owner, anything for my walk-in fridge"), "cyber"));
});

test("1.41.0: Genesis Pro's yearly price comes from the page's facts (main.pilot_facts)", () => {
  assert.match(PAGES["/genesis"]("what does pro cost per year"), /\$49\.90 a year/);
});

// ---------------------------------------------------------------- 1.42.0

test("1.42.0: the R19 and R20 reviewers' questions, the new tuning set, and the sixth held-out set", () => {
  // review19 and review20 are the reviewers' own questions, graded by their
  // verdicts (R20's: 51 of 76 before 1.42.0). tune13 was written with the
  // held-out set before any tuning (70 of 80 before). heldout6 was counted
  // three times and its answers never looked at: 70% before tuning, 87.5%
  // part way, 87.5% at the end, with no wrong Yes or No each time. The aim
  // was 88%; it was one answer short.
  for (const [file, floor, size] of [["review19", 98, 76], ["review20", 97, 76], ["tune13", 95, 80]]) {
    const results = run(file);
    const t = tally(results);
    const bad = results.filter((r) => r.verdict !== "correct").map((r) => `${r.verdict} [${r.page}] ${r.q}`);
    assert.ok(t.total >= size, `${file} has ${t.total} questions`);
    assert.equal(t["confident-wrong"], 0, `${file}: ${bad.join("; ")}`);
    assert.ok(t.rate >= floor, `${file}: ${JSON.stringify(t)}: ${bad.join("; ")}`);
  }
  const t = tally(run("heldout6"));
  assert.ok(t.total >= 40, `sixth held-out set has ${t.total} questions`);
  assert.equal(t["confident-wrong"], 0, `held-out 6: ${JSON.stringify(t)}`);
  assert.ok(t.reach >= 85, `held-out 6: ${JSON.stringify(t)}`);
});

test("1.42.0: the round-20 reviewer's questions get the right answer (section 2)", () => {
  const a = PAGES["/appvault"];
  assert.ok(has(a("where does my money go when i pay for an app"), "checkout"));
  assert.match(a("where does my money go when i pay for an app"), /5%/);
  assert.ok(has(a("i bought invoice snap and it crashes, who refunds me"), "refund"));
  assert.ok(has(a("i bought two apps, where are they"), "myVault"));
  assert.ok(has(a("my flatmate and i want to share one licence key"), "keyShare"));
  assert.ok(has(a("will it work on my samsung galaxy"), "avPlatforms"));
  assert.ok(has(a("i want investors and to sell my app"), "bothShowSell"));
  const g = PAGES["/genesis"];
  const dad = g("can i email my plan to my dad without putting it online");
  assert.ok(has(dad, "export") && !has(dad, "genesisShow"), dad.slice(0, 80));
  assert.ok(has(g("i shut the tab by accident, is my plan gone"), "saved"));
  assert.match(g("is it compulsory to complete all the plan tasks before build unlocks"), /^\*\*No: move on when it feels right/);
  assert.ok(has(g("can i plan a cake business with genesis"), "anyIdea"));
  assert.ok(has(g("do i need to install anything"), "noInstall"));
  assert.ok(has(g("i'm a teacher, can my whole class use genesis"), "classUse"));
  assert.ok(has(g("does genesis write the code or just a plan"), "notGenesis"));
  assert.ok(has(g("what's the point of the spark stage"), "sparkStage"));
  const h = PAGES["/"];
  assert.match(h("how many apps can i download today"), /^\*\*Ready today:\*\*/);
  assert.match(h("what's your revenue"), /^\*\*I don't know, and there are no figures to share\.\*\*/);
  assert.match(h("i need fridge alarms and a safety checklist together, what does it cost"), /^\*\*The Kitchen Safety Bundle\*\*/);
  assert.ok(has(h("genesis, orbyt, appvault, which does what"), "threeTools"));
  assert.ok(has(h("does rankup do pocket money"), "pocket"));
  assert.match(h("is there an actual team"), /^\*\*MTRX Horizyn\*\* made this site/);
  assert.match(h("do i have to give my email to look around"), /^\*\*No\b/);
  assert.ok(has(PAGES["/orbyt"]("i submitted an hour ago, when will people see it"), "approved"));
});

test("1.42.0: have to, must and need follow the question: an optional thing is a No", () => {
  assert.match(PAGES["/genesis"]("do i have to pay for pro to use genesis"), /^\*\*No\b/);
  assert.match(PAGES["/orbyt"]("do i have to buy a pitch review"), /^\*\*No\b/);
  assert.match(PAGES["/appvault"]("do i have to connect stripe for a free app"), /^\*\*No: a free app needs no Stripe account\.\*\*/);
  assert.match(PAGES["/genesis"]("must i join early access to use genesis"), /^\*\*No\b/);
  // A wh-question gets no Yes or No.
  assert.doesNotMatch(PAGES["/appvault"]("where does my money go when i pay for an app"), /^\*\*(Yes|No)\b/);
});

test("1.42.0: buyer or seller: the money answers follow whose side the question is on", () => {
  const a = PAGES["/appvault"];
  assert.ok(has(a("when i buy an app, who gets my money"), "checkout"));
  assert.ok(!has(a("as a buyer, where does my payment go"), "paid"));
  assert.ok(has(a("as a seller, when do i get paid"), "when") || has(a("as a seller, when do i get paid"), "paid"));
  assert.ok(!has(a("as a seller, when do i get paid"), "checkout"));
  assert.ok(has(a("Let me guess, you take half of every sale?"), "appvaultFee"));
});

test("1.42.0: a product name with another world's words and none of the site's gets no answer", () => {
  for (const [p, q] of [["/genesis", "is pro football on tonight"], ["/", "do you sell fridges"], ["/", "can i get early access to the new iphone"],
    ["/appvault", "is my bank account safe"], ["/genesis", "genesis 1:1 meaning"], ["/orbyt", "how long does the iss take to orbit the earth"]]) {
    assert.equal(PAGES[p](q), "", `${p} "${q}"`);
  }
  // The site's own words beside them still get an answer.
  assert.ok(PAGES["/"]("do you sell fridge alarms") !== "");
  assert.ok(PAGES["/genesis"]("can i get pro for my football club plan") !== "");
  assert.ok(PAGES["/appvault"]("is my bank account safe if i connect stripe") !== "");
});

test("1.42.0: Pilot's word lists are written from the answers and the tuning sets, and up to date", () => {
  const out = require("node:child_process").spawnSync(process.execPath, [path.join(__dirname, "../../tools/pilot_words.js"), "--check"], { encoding: "utf8" });
  assert.equal(out.status, 0, out.stderr || out.stdout);
  // Never from a held-out set.
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, "../../tools/pilot_words.js"), "utf8"), /heldout\d*\.txt/);
});

test("1.42.0: one plain word in quotes is that word, and the catch, spam and a broken site have their answers", () => {
  assert.ok(has(PAGES["/genesis"]("Great, another 'free' tool. What's the catch?"), "genesisFree"));
  assert.ok(has(PAGES["/"]("ngl is any of this free or is there a catch"), "costHome"));
  assert.ok(has(PAGES["/"]("do u guys spam ppl with emails"), "privacy"));
  assert.ok(has(PAGES["/"]("who do i email if something on the site breaks"), "contactUs"));
  assert.ok(has(PAGES["/appvault"]("the mail with my My AppVault link never arrived"), "resend"));
  assert.ok(has(PAGES["/appvault"]("buying needs registration?"), "avAccount"));
  assert.ok(has(PAGES["/orbyt"]("can I message a builder directly"), "contact"));
});

// ---------------------------------------------------------------- 1.42.1: the round-21 review
test("1.42.1: stopping the emails or updates is the unsubscribe answer, never the equity answer", () => {
  for (const [p, q] of [["/", "I keep getting your launch updates and want them gone, where's the off switch"],
    ["/", "how do i stop your emails"], ["/", "too many emails from you, how do i get rid of them"], ["/", "please take me off your mailing list"],
    ["/", "i dont want these updates any more, how do i turn them off"], ["/genesis", "where's the off switch for your launch emails"],
    ["/orbyt", "i keep getting your updates, make them stop"]]) {
    const text = PAGES[p](q);
    assert.ok(has(text, "unsub"), `${p} "${q}": ${text.slice(0, 80)}`);
    assert.ok(!has(text, "equity"), `${p} "${q}"`);
    assert.doesNotMatch(text, /^\*\*No\b/, `${p} "${q}"`);
  }
  // A how/where question gets no Yes in front; "can I unsubscribe?" keeps it.
  assert.match(PAGES["/"]("I keep getting your launch updates and want them gone, where's the off switch"), /^\*\*Every early access email has a one-click unsubscribe link\*\*/);
  assert.match(PAGES["/"]("can i unsubscribe"), /^\*\*Yes: every early access email/);
  // "I keep getting" isn't keeping money; keeping money still is.
  assert.ok(has(PAGES["/"]("do i keep everything i make"), "equity"));
  // A monthly app is still cancelled, not unsubscribed from emails.
  assert.ok(!has(PAGES["/appvault"]("how do i unsubscribe from an app"), "unsub"));
});

test("1.42.1: an idea that isn't software never gets the AppVault sell answer, but 'any idea, not only apps'", () => {
  for (const [p, q] of [["/genesis", "i want to sell sourdough at the farmers market on saturdays, can genesis help me plan that out"],
    ["/genesis", "can genesis help me plan selling candles at craft fairs"], ["/genesis", "i do dog walking, could genesis help me plan growing it"],
    ["/genesis", "i bake cakes and want to sell them from a stall, will this help"], ["/genesis", "could i use this to plan a coffee van business"],
    ["/", "can genesis help me plan my cake stall"], ["/orbyt", "can genesis help me plan selling jam at the village market"]]) {
    const text = PAGES[p](q);
    assert.ok(has(text, "anyIdea"), `${p} "${q}": ${text.slice(0, 80)}`);
    assert.doesNotMatch(text, /sell it on AppVault|Sell your app/, `${p} "${q}"`);
  }
  // Software still goes to AppVault.
  assert.match(PAGES["/genesis"]("i made a game, where can i sell it"), /sell it on AppVault/);
  assert.match(PAGES["/genesis"]("can i sell my app when its finished"), /AppVault/);
});

test("1.42.1: a broad 'what do you do' on Home is the company overview, never one app", () => {
  for (const q of ["my grandson keeps going on about this mtrx thing, in plain english what is it you lot actually do",
    "what is it you lot actually do", "what do you do", "so what do you lot do then", "what is this company", "what's all this",
    "what's this all about?", "what does your company actually make", "what kind of company is this", "what is mtrx horizyn",
    "my nan wants to know what mtrx is", "can you explain what you lot do", "i dont get what this company does",
    "hi, what is it that you do exactly", "what are you lot about"]) {
    const text = PAGES["/"](q);
    assert.ok(has(text, "story"), `"${q}": ${text.slice(0, 80)}`);
    for (const group of ["For builders", "For businesses", "For families"]) assert.ok(text.includes(group), `"${q}" ${group}`);
  }
  // Not a question about something else that starts the same way.
  assert.ok(has(PAGES["/"]("what do you do with my data"), "privacy"));
  assert.ok(!has(PAGES["/"]("what does rankup do"), "story"));
});

test("1.42.1: Genesis's privacy answer has no Orbyt 'it's public' paragraph", () => {
  for (const q of ["does the ai in genesis read my idea and could someone steal it", "is my idea private", "could someone steal my idea",
    "can mtrx see my ideas, and could anyone copy them"]) {
    const text = PAGES["/genesis"](q);
    assert.ok(has(text, "genesisOwn"), `"${q}": ${text.slice(0, 80)}`);
    assert.doesNotMatch(text, /It's public|share only what you're happy for anyone to see|Listings are public: anyone can see them/, `"${q}"`);
    assert.match(text, /MTRX Horizyn never sees it/, `"${q}"`);
  }
});

test("1.42.1: two apps compared are both described", () => {
  for (const q of ["whats the difference between cyberlogix and omniarmor, one line each pls", "difference between CyberLogix and OmniArmor",
    "cyberlogix vs omniarmor", "how is rankup different from cyberlogix"]) {
    const text = PAGES["/"](q);
    const named = ["CyberLogix AI", "OmniArmor.ai", "RankUp"].filter((n) => text.includes(`**${n}:**`));
    assert.equal(named.length, 2, `"${q}": ${text.slice(0, 120)}`);
  }
  assert.match(PAGES["/"]("difference between CyberLogix and OmniArmor"), /^\*\*CyberLogix AI:\*\*[\s\S]*\n\n\*\*OmniArmor\.ai:\*\*/);
});

test("1.42.1: must I finish one stage before another is 'No: move on when it feels right', never 'Every step done?'", () => {
  for (const q of ["must i finish spark before i can open plan", "do i have to finish plan before build",
    "must i complete the spark stage before moving to plan", "do i need to complete all the steps in plan before i start build",
    "am i supposed to finish spark before plan", "is the build stage locked until i finish plan"]) {
    const text = PAGES["/genesis"](q);
    assert.ok(has(text, "moveOn"), `"${q}": ${text.slice(0, 80)}`);
    assert.ok(!has(text, "finished"), `"${q}"`);
  }
  assert.match(PAGES["/genesis"]("must i finish spark before i can open plan"), /^\*\*No: move on when it feels right\.\*\*/);
  // Every step really done is still well done; "what should I do before launch?" isn't a locked stage.
  assert.ok(has(PAGES["/genesis"]("i've finished every step, now what"), "finished"));
  assert.ok(!has(PAGES["/genesis"]("what should i do before launch"), "moveOn"));
});

test("1.42.1: a buyer's money and key questions are answered to the buyer", () => {
  const a = PAGES["/appvault"];
  for (const q of ["im a buyer, does the 5% get added on top of the price i pay", "does the 5% fee get added to what i pay",
    "as a buyer is there an extra 5% at checkout", "will i be charged the 5 percent on top of the price"]) {
    assert.match(a(q), /^\*\*No: you pay the listed price\.\*\*/, q);
  }
  assert.match(a("as a seller, is the 5% added on top of my price"), /^\*\*No: buyers pay the price you set\.\*\*/);
  assert.doesNotMatch(a("is the 5% taken from the price or added on top"), /^\*\*(Yes|No)\b/);
  for (const q of ["me and my flatmate want to split one copy of word ladder, can we both use the same key",
    "im a buyer, can i share my key with my brother", "can i give my licence key to a friend"]) {
    const text = a(q);
    assert.match(text, /each purchase has its own licence key, so please don't share yours/i, q);
    assert.doesNotMatch(text, /Your app can ask|licence-api/, q);
  }
});
