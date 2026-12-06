// The MTRX site's own Pilot answers (static/js/pilot-mtrx.js, 1.22.0): the
// suggestions answered at once, with no AI key and nothing sent.
// `node --test tests/js/site_pilot_answers.test.js`; tests/test_site.py runs it too.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "static", "js", "pilot-mtrx.js"), "utf8");
const APPS = JSON.stringify([
  { key: "rankup", name: "RankUp", line: "Household chores and routines kids actually do.", open: false, url: "" },
  { key: "cyberlogix", name: "CyberLogix AI", line: "Fridge alarms that call you.", open: false, url: "" },
  { key: "omniarmor", name: "OmniArmor.ai", line: "Compliance checklists.", open: false, url: "" },
]);

// The config as a page would mount it: its pathname, the data-* facts, and
// (on Genesis) the page's own bridge.
function mount(pathname, data, bridge) {
  let given = null;
  const window = { Pilot: { mount: (c) => { given = c; } }, location: { pathname } };
  if (bridge) window.GenesisBridge = bridge;
  vm.runInNewContext(source, { window, document: { getElementById: () => ({ dataset: data }), title: "" } });
  return given;
}
const chip = (config, label) => config.chips().find((c) => c.label === label);
const answer = (config, label) => {
  const c = chip(config, label);
  assert.ok(c, `no "${label}" suggestion`);
  assert.equal(c.prompt, undefined, `"${label}" is still an AI prompt`);
  return typeof c.answer === "function" ? c.answer({}) : c.answer;
};

test("home: \"What's ready today?\" says what works today, then what's coming, with links", () => {
  const text = answer(mount("/", { apps: APPS, early: "on" }), "What's ready today?");
  // 1.33.0: AppVault works today too, as its card on the page says.
  assert.match(text, /^\*\*Ready today:\*\* \[Genesis\]\(\/genesis\) \(free\), \[Orbyt\]\(\/orbyt\), \[AppVault\]\(\/appvault\), and Pilot\./);
  assert.match(text, /\*\*Coming:\*\* \[RankUp\]\(\/#learn-rankup\), \[CyberLogix AI\]\(\/#learn-cyberlogix\), \[OmniArmor\.ai\]\(\/#learn-omniarmor\)\./);
  assert.match(text, /\[Get early access\]\(\/#early-access\)/);
  // The old answer led with "None is open yet", as if nothing worked today.
  assert.doesNotMatch(text, /None is open yet/);
  // Without early access, Orbyt instead; an open app moves up to "Ready today".
  assert.match(answer(mount("/", { apps: APPS, early: "off" }), "What's ready today?"), /\[Write to us in Orbyt\]\(\/orbyt\)/);
  const one = JSON.parse(APPS);
  one[1] = { ...one[1], open: true, url: "https://cyberlogix.example" };
  const opened = answer(mount("/", { apps: JSON.stringify(one), early: "on" }), "What's ready today?");
  assert.match(opened, /\[AppVault\]\(\/appvault\), \[CyberLogix AI\]\(https:\/\/cyberlogix\.example\), and Pilot\./);
  assert.match(opened, /\*\*Coming:\*\* \[RankUp\]\(\/#learn-rankup\), \[OmniArmor\.ai\]\(\/#learn-omniarmor\)\./);
});

test("home: \"Which app fits me?\" is a three-way chooser, answered at once", () => {
  const text = answer(mount("/", { apps: APPS, early: "on" }), "Which app fits me?");
  const rows = text.split("\n").filter((l) => l.startsWith("- "));
  assert.equal(rows.length, 3);
  assert.match(rows[0], /For a family.*\[RankUp\]\(\/#learn-rankup\) \(in development\)/);
  // 1.36.0: what each does is the app's own line from the catalog, the home page's words.
  assert.match(rows[1], /^- \*\*For a business\*\*, fridge alarms that call you: \[CyberLogix AI\]\(\/#learn-cyberlogix\)/);
  assert.match(rows[2], /^- \*\*For a business\*\*, compliance checklists: \[OmniArmor\.ai\]\(\/#learn-omniarmor\)/);
  assert.match(text, /\[Genesis\]\(\/genesis\)/);
  // No apps known: still an answer, never an empty one.
  assert.match(answer(mount("/", { apps: "[]" }), "Which app fits me?"), /\[home page\]\(\/\)/);
});

test("Orbyt: \"Which form is for me?\" jumps to each form, and never says \"Open Orbyt\" on Orbyt", () => {
  const orbyt = mount("/orbyt", { apps: APPS, early: "on" });
  const text = answer(orbyt, "Which form is for me?");
  // 1.31.0: the showcase first (Show your project, Browse projects).
  for (const link of ["/orbyt#show", "/orbyt#projects", "/early-access", "/orbyt#partner", "/orbyt#invest", "/orbyt#buy"]) {
    assert.ok(text.includes(`](${link})`), link);
  }
  assert.doesNotMatch(text, /Open Orbyt/);
  assert.doesNotMatch(answer(mount("/orbyt", { apps: APPS, early: "off" }), "Which form is for me?"), /early-access/);
  // "What is Orbyt?" (a welcome pill elsewhere) keeps its "Open Orbyt"; on Orbyt
  // (1.27.0) that pill is "Who owns my idea?", and typed "What is Orbyt?" is
  // answered by "Which form is for me?", which starts with what Orbyt is.
  // 1.28.0: every answer is a function (typed words checked first), pressed here.
  const pill = (c, label) => c.welcomePills.find((p) => p.label === label);
  const press = (item) => item.answer({ label: item.label });
  assert.match(press(pill(mount("/", { apps: APPS }), "What is Orbyt?")), /\[Open Orbyt\]\(\/orbyt\)$/);
  assert.equal(pill(orbyt, "What is Orbyt?"), undefined);
  assert.match(press(pill(orbyt, "Who owns my idea?")), /^\*\*Who owns my idea\?\*\* You do: 100% of it\./);
  const asked = press(chip(orbyt, "Which form is for me?"));
  assert.match(asked, /^\*\*Orbyt\*\* is the showcase for projects built in Genesis, and where you work with MTRX Horizyn\. Pick the line/);
  assert.match(asked, /No money moves through Orbyt/);
  assert.doesNotMatch(asked, /Open Orbyt/);
});

test("Genesis: \"Show my projects\" and \"What's my next step?\" come from this browser, with no key", () => {
  const projects = [
    { id: "p-1", name: "Paw Board", pitch: "Lost pets", for: "Neighbours", stage: "Spark", done: "1 of 19 steps (5%)", next: "Say the problem it solves in one sentence" },
    { id: "p-2", name: "**Snack** [Swap](//x)", pitch: "Snacks", for: "Classmates", stage: "Plan", done: "6 of 19 steps (32%)", next: "Who is it for?" },
  ];
  const bridge = { mine: () => projects, nextOf: () => projects[0] };
  const g = mount("/genesis", {}, bridge);
  const list = answer(g, "Show my projects");
  assert.match(list, /^You have 2 projects in this browser/);
  assert.match(list, /- \*\*Paw Board\*\* \(Spark, 1 of 19 steps done\)\. Next: Say the problem it solves in one sentence\. \[Open Paw Board\]\(\/genesis#p\/p-1\)/);
  // A project's own words can't add markdown or links of their own.
  assert.match(list, /- \*\*Snack Swap\(\/\/x\)\*\* \(Plan, 6 of 19 steps done\)\. Next: Who is it for\? \[Open/);
  assert.match(list, /nothing was sent anywhere/);
  const next = answer(g, "What's my next step?");
  assert.match(next, /For \*\*Paw Board\*\* \(Spark, 1 of 19 steps done\), your next step is:\n\n\*\*Say the problem it solves in one sentence\*\*/);
  assert.match(next, /\[Open Paw Board\]\(\/genesis#p\/p-1\) to tick it off\./);
  // No projects yet: where to start.
  const none = mount("/genesis", {}, { mine: () => [], nextOf: () => null });
  assert.match(answer(none, "Show my projects"), /no projects in this browser yet.*\[Start my idea\]\(\/genesis#new\)/);
  assert.match(answer(none, "What's my next step?"), /\[Start my idea\]\(\/genesis#new\)/);
  // Every step done.
  const all = mount("/genesis", {}, { mine: () => projects, nextOf: () => ({ ...projects[0], next: "Every step is done" }) });
  assert.match(answer(all, "What's my next step?"), /Every step of \*\*Paw Board\*\* is done/);
  // An odd id never becomes a link.
  const odd = mount("/genesis", {}, { mine: () => [{ ...projects[0], id: "../x y" }], nextOf: () => null });
  assert.doesNotMatch(answer(odd, "Show my projects"), /\[Open/);
});

test("genesis: \"Help with today's spark\" gives a tip and a jump to the spark box, with no key (1.25.0)", () => {
  const today = { prompt: "Design a way to help local artists sell their work.", answer: "", streak: 0, limit: 140 };
  const g = mount("/genesis", {}, { mine: () => [], nextOf: () => null, spark: () => today });
  const text = answer(g, "Help with today's spark");
  assert.match(text, /^Today's spark: \*\*Design a way to help local artists sell their work\.\*\*/);
  assert.match(text, /Write it in one line/);
  assert.match(text, /\[Write my spark\]\(\/genesis#spark\)/);
  assert.match(text, /nothing was sent anywhere/);
  // No example given (an older page): no example line.
  assert.doesNotMatch(text, /one line could be/);
  // 1.27.0: one example line for today's very spark, from the page's own list.
  const store = fs.readFileSync(path.join(__dirname, "..", "..", "static", "js", "genesis-store.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(store, sandbox);
  const S = sandbox.window.GenesisStore;
  assert.equal(S.SPARK_EXAMPLES.length, S.PROMPTS.length, "one example for every spark");
  for (const e of S.SPARK_EXAMPLES) assert.ok(e.length > 20 && e.length <= S.DAILY_LIMIT && /[.!]$/.test(e), e);
  const p = S.promptFor("2026-11-22");
  assert.equal(p.text, "Design a way to help local artists sell their work.");
  const withExample = answer(mount("/genesis", {}, { mine: () => [], nextOf: () => null, spark: () => ({ ...today, example: p.example }) }), "Help with today's spark");
  assert.match(withExample, /For today's spark, one line could be: “An app that lets local artists show and sell their work in nearby cafés\.”\n\n\[Write my spark\]/);
  // Answered already: says so, and offers to change it.
  const done = mount("/genesis", {}, { mine: () => [], nextOf: () => null, spark: () => ({ ...today, answer: "Market *stalls* [x](y)" }) });
  const again = answer(done, "Help with today's spark");
  assert.match(again, /You've answered it already: “Market stalls x\(y\)”/);
  assert.match(again, /\[Open your spark\]\(\/genesis#spark\)/);
  // No page bridge (another page): still an answer with the way there.
  assert.match(answer(mount("/genesis", {}), "Help with today's spark"), /\[Genesis page\]\(\/genesis#spark\)/);
});

// ---------------------------------------------------------------- typed questions with no key (1.27.0)
// What a visitor types, matched in the browser with the core's own matchTyped
// against this site's pills and suggestions, as the panel does it.
const panelSource = fs.readFileSync(path.join(__dirname, "..", "..", "static", "pilot", "pilot-panel.js"), "utf8");
function panel() {
  const sandbox = { window: {}, document: {}, URL };
  vm.runInNewContext(panelSource, sandbox);
  return sandbox.window.PilotPanel;
}
// The label of the item a typed question gets on a page, or null; and what
// that answer says (ctx.label is the typed words, as the panel passes them).
function typed(pathname, data, bridge) {
  const P = panel();
  const config = mount(pathname, data, bridge);
  const base = `https://mtrx.example${pathname}`;
  const items = P.ownPills(config.welcomePills, base).concat(P.cleanChips(config.chips(), base));
  const pick = (words) => { const m = P.matchTyped(words, items); return m ? m.label : null; };
  const say = (words) => {
    const m = P.matchTyped(words, items);
    assert.ok(m, `"${words}" matched nothing`);
    return typeof m.answer === "function" ? m.answer({ label: words }) : m.answer || `[${m.label}](${m.link})`;
  };
  return { pick, say };
}

test("home: typed questions get the right answer with no key (match words)", () => {
  const { pick, say } = typed("/", { apps: APPS, early: "on", pro: "on", proPrice: "$4.99" });
  // 1.28.0: Genesis's questions go to "Is Genesis free?" (the third suggestion,
  // in place of "How do I start an idea?", which "Help with my idea" answers).
  assert.equal(pick("What is Genesis?"), "Is Genesis free?");
  assert.match(say("what is genesis"), /^\*\*Genesis\*\* turns an idea into a plan/);
  assert.equal(pick("Is it free?"), "Is Genesis free?");
  assert.match(say("Is it free?"), /^\*\*Free:\*\* Genesis, showing your project on Orbyt, and answers like this one from Pilot\.\n\n\*\*Optional paid extras:\*\* Genesis Pro \(\$4\.99 a month\)\./);
  assert.equal(pick("How much does it cost?"), "Is Genesis free?");
  assert.equal(pick("When does RankUp open?"), "What apps are coming?");
  assert.match(say("When does RankUp open?"), /^\*\*RankUp\*\* is still in development\.\n\n/);
  assert.match(say("when will omniarmor launch"), /^\*\*OmniArmor\.ai\*\* is still in development\./);
  assert.equal(pick("What is Orbyt?"), "What is Orbyt?");
  assert.equal(pick("which app is for my family"), "Which app fits me?");
  assert.equal(pick("I run a restaurant kitchen"), "Which app fits me?");
  assert.equal(pick("how do I start"), "Help with my idea");
  assert.equal(pick("what's ready"), "What's ready today?");
  // Pressed (not typed), "What apps are coming?" has no app's first line.
  assert.doesNotMatch(say("What apps are coming?"), /still in development\.\n\n/);
  for (const q of ["Write me a poem about the sea", "Tell me a joke", "What's the weather?", "How do I reset my password?", "ok"]) {
    assert.equal(pick(q), null, q);
  }
  // The free line says only what's on: no Genesis Pro or Pitch Review while they're off.
  const plain = typed("/", { apps: APPS, early: "on" }).say("Is it free?");
  assert.doesNotMatch(plain, /Genesis Pro|Pitch Review/);
  assert.match(typed("/", { apps: APPS, review: "on", reviewPrice: "$19" }).say("Is it free?"), /a Pitch Review \(\$19, once\) for feedback before you publish/);
});

// ---------------------------------------------------------------- 1.28.0 (round 11): more built-in answers

test("home: Genesis's price, privacy, an idea, who made this, Pilot and hello, typed with no key", () => {
  const { pick, say } = typed("/", { apps: APPS, early: "on", pro: "on", proPrice: "$4.99" });
  assert.match(say("is genesis free"), /^\*\*Yes, Genesis is free:\*\* no account, nothing to pay/);
  assert.match(say("Is Genesis free?"), /Genesis Pro \(\$4\.99 a month\) is an optional extra/);
  for (const q of ["how much is genesis pro", "What is Genesis Pro?", "how much does genesis pro cost"]) {
    assert.match(say(q), /^\*\*Genesis Pro\*\* is an optional extra for people who ask Genesis for help a lot.*It's \$4\.99 a month, paid by a grown-up/, q);
  }
  // Pro switched off: never named, and Genesis is free.
  const off = typed("/", { apps: APPS, early: "on" });
  assert.match(off.say("how much is genesis pro"), /^\*\*Genesis is free\*\*, and there's nothing to buy/);
  assert.doesNotMatch(off.say("how much is genesis pro"), /\$|Pro is/);
  for (const q of ["is my data safe", "Is my data safe?", "is it private"]) {
    assert.match(say(q), /^\*\*Yes, MTRX Horizyn keeps very little:\*\*/, q);
  }
  // 1.35.0: "Do you track me?" was answered "Yes, MTRX Horizyn keeps very little": now "No".
  assert.match(say("do you track me"), /^\*\*No\. MTRX Horizyn never sells or shares your data, and keeps very little:\*\*/);
  assert.match(say("is my data safe"), /\[Read the privacy page\]\(\/privacy\)/);
  for (const q of ["i have an idea", "I have an idea for a game", "i have an idea for an app", "I've got an idea"]) {
    assert.equal(pick(q), "Help with my idea", q);
    assert.match(say(q), /^Great, let's turn it into a plan! \*\*Genesis\*\* does that, free.*\[Start my idea\]\(\/genesis#new\)/s, q);
  }
  for (const q of ["who made this", "Who made this website?", "who built this site"]) {
    assert.match(say(q), /^\*\*MTRX Horizyn\*\* made this site: a small independent software company/, q);
  }
  // Only the company: nothing about the person who runs it.
  assert.doesNotMatch(say("who made this"), /\b(he|she|his|her|years? old|founder is)\b/i);
  for (const q of ["what is pilot", "What's Pilot?", "who is pilot"]) assert.match(say(q), /^I'm \*\*Pilot\*\*, the helper in the corner/, q);
  for (const q of ["hi", "hello", "Hey!", "hi there", "Hello Pilot"]) {
    assert.match(say(q), /^Hi! I'm \*\*Pilot\*\*\. Even without an AI key I can help here: try \*\*Is Genesis free\?\*\*/, q);
  }
  // Pressed, each suggestion keeps its own answer (the topics are for typed words).
  const config = mount("/", { apps: APPS, early: "on", pro: "on", proPrice: "$4.99" });
  assert.match(chip(config, "Is Genesis free?").answer({ label: "Is Genesis free?" }), /^\*\*Yes, Genesis is free:\*\*/);
  const start = config.welcomePills.find((p) => p.label === "Help with my idea");
  assert.equal(start.link, undefined, "an answer, not a link, so typed ideas get a reply");
  assert.match(start.answer({ label: "Help with my idea" }), /^\*\*Genesis\*\* turns an idea into a plan.*\[Start my idea\]\(\/genesis#new\)/s);
});

test("genesis: how to start, is my idea saved, Genesis Pro, where my projects are and an example idea", () => {
  const projects = [{ id: "p-1", name: "Paw Board", stage: "Spark", done: "1 of 19 steps (5%)", next: "Say the problem it solves in one sentence" }];
  const bridge = { mine: () => projects, nextOf: () => projects[0], spark: () => null, screen: () => ({ view: "the list of projects" }) };
  const { pick, say } = typed("/genesis", { apps: APPS, pro: "on", proPrice: "$4.99" }, bridge);
  for (const q of ["how do I start", "How do I begin?"]) assert.match(say(q), /^\*\*Genesis\*\* turns an idea into a plan/, q);
  for (const q of ["is my idea saved", "Is my idea saved?", "will I lose my projects", "do you keep my ideas"]) {
    assert.match(say(q), /^\*\*Your projects are saved in this browser\*\*.*\*\*Download\*\* under your projects \(Genesis Pro adds a private cloud backup\)/s, q);
  }
  for (const q of ["what is genesis pro", "How much is Genesis Pro?"]) assert.match(say(q), /^\*\*Genesis Pro\*\* is an optional extra/, q);
  for (const q of ["where are my projects", "Where are my saved projects", "show my projects"]) {
    assert.equal(pick(q), "Show my projects", q);
    assert.match(say(q), /^You have 1 project in this browser/, q);
  }
  // "Give me an idea": one of Genesis's own examples, and "Try an example".
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "..", "static", "js", "genesis-store.js"), "utf8"), sandbox);
  const S = sandbox.window.GenesisStore;
  let given = null;
  const window = { Pilot: { mount: (c) => { given = c; } }, location: { pathname: "/genesis" }, GenesisBridge: bridge, GenesisStore: S };
  vm.runInNewContext(source, { window, document: { getElementById: () => ({ dataset: { apps: APPS } }), title: "" } });
  const P = panel();
  const items = P.ownPills(given.welcomePills, "https://mtrx.example/genesis").concat(P.cleanChips(given.chips(), "https://mtrx.example/genesis"));
  for (const q of ["give me an idea", "Give me an idea!", "can you suggest an idea"]) {
    const m = P.matchTyped(q, items);
    assert.ok(m, q);
    const text = m.answer({ label: q });
    const named = S.EXAMPLES.find((e) => text.includes(`**${e.name}**`));
    assert.ok(named, `${q}: ${text}`);
    // 1.29.0: the link fills the form with that very example (#example/N).
    const link = text.match(/\[Try this example\]\(\/genesis#example\/(\d+)\)/);
    assert.ok(link, `${q}: ${text}`);
    assert.equal(S.EXAMPLES[Number(link[1])].name, named.name, q);
  }
});

test("Orbyt: the review's time and writer, age rules, \"Can you build my app?\" and the price, typed with no key", () => {
  const ai = typed("/orbyt", { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" });
  for (const q of ["how long does the review take", "How long does a Pitch Review take?", "when will I get my review"]) {
    assert.match(ai.say(q), /^\*\*Usually within an hour\.\*\* It's promised within 5 days of paying/, q);
  }
  for (const q of ["is the review written by a person", "Is the Pitch Review written by a real person?"]) {
    assert.match(ai.say(q), /^\*\*No: a Pitch Review is written by an AI service\*\*.*a person at MTRX Horizyn writes it instead/s, q);
  }
  assert.match(ai.say("who writes the review"), /^\*\*An AI service writes your Pitch Review\*\*/);
  const person = typed("/orbyt", { apps: APPS, review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "person" });
  assert.match(person.say("is the review written by a person"), /^\*\*Yes: a real person at MTRX Horizyn writes your Pitch Review\*\*/);
  assert.match(person.say("how long does the review take"), /^\*\*Within 5 days of paying\.\*\*/);
  // Age rules, from the page (1.31.0): the showcase is for 18 and over, and
  // a parent or guardian can publish a project for someone younger.
  for (const q of ["im 13 can i pitch", "I'm 13, can I show my project?", "I'm 14, can I pitch?", "how old do you have to be"]) {
    assert.equal(ai.pick(q) !== null, true, q);
  }
  assert.match(ai.say("im 13 can i show my project"), /^\*\*At 13, ask a parent or guardian to publish your project for you\.\*\* Orbyt's showcase is for 18 and over, because investors and strangers can contact the builder\./);
  assert.match(ai.say("I'm 10, can I pitch?"), /^\*\*At 10, ask a parent or guardian to publish your project for you\.\*\*/);
  assert.match(ai.say("I'm 19, can I show my project?"), /^\*\*Yes: you can show your project yourself\.\*\*/);
  assert.match(ai.say("how old do I have to be"), /^\*\*You need to be 18 or over to show a project on Orbyt\*\*, because investors and strangers can contact the builder\. If you're under 18, ask a parent or guardian to publish it for you\./);
  assert.match(ai.say("can kids pitch"), /^\*\*You need to be 18 or over to show a project on Orbyt\*\*/);
  assert.match(ai.say("I'm 12, can I show my project?"), /\[Show your project\]\(\/orbyt#show\)/);
  for (const q of ["can you build my app", "Can you build my app for me?", "can you make my app"]) {
    assert.match(ai.say(q), /^\*\*MTRX Horizyn doesn't build other people's ideas, and never takes a share of yours\.\*\*.*You keep 100% of it\..*\[Show your project\]\(\/orbyt#show\)/s, q);
  }
  // "Will you build it without me?": the showcase's promises (who owns it, and that listings are public).
  assert.match(ai.say("Will you build it without me?"), /^\*\*Who owns my idea\?\*\* You do: 100% of it\..*\*\*Can people copy it\?\*\*/s);
  // The price leads with what's free, the review's price from the settings.
  for (const q of ["How much does it cost?", "Is it free?", "how much is it"]) {
    assert.match(ai.say(q), /^\*\*Showing your project is free; the only paid thing is an optional \$19 Pitch Review\*\*, for feedback before you publish\./, q);
  }
  assert.match(typed("/orbyt", { apps: APPS, review: "on", reviewPrice: "$25", reviewDays: "5" }).say("How much does it cost?"), /optional \$25 Pitch Review/);
  const off = typed("/orbyt", { apps: APPS, early: "on" });
  assert.match(off.say("How much does it cost?"), /^\*\*Orbyt is free:\*\* showing a project, contacting a builder and every form cost nothing, and no money moves through Orbyt\./);
  assert.doesNotMatch(off.say("How much does it cost?"), /Pitch Review|\$/);
  assert.match(off.say("I'm 12 can I pitch"), /^\*\*At 12, ask a parent or guardian/);
  assert.doesNotMatch(off.say("I'm 12 can I pitch"), /Pitch Review/);
});

test("\"Explain this page\" answers at once with no key on Home, Genesis and Orbyt, and stays the AI's with a key", () => {
  const data = { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", pro: "on", proPrice: "$4.99" };
  const want = { "/": /^\*\*This is MTRX Horizyn's home page\.\*\*/, "/genesis": /\*\*This is Genesis\.\*\* It turns an idea into a plan, free/,
    "/orbyt": /^\*\*This is Orbyt\*\*, the showcase for projects built in Genesis/ };
  for (const [pathname, re] of Object.entries(want)) {
    const config = mount(pathname, data, { mine: () => [], nextOf: () => null, spark: () => null, screen: () => ({ view: "one project", project: "Paw Board" }) });
    const pill = config.welcomePills.find((p) => p.label === "Explain this page");
    assert.equal(pill.action, undefined, pathname);
    const text = pill.answer({ label: "Explain this page" });
    assert.match(text, re, pathname);
    // Typed, its own words get it too.
    assert.match(typed(pathname, data, { mine: () => [], nextOf: () => null, spark: () => null }).say("explain this page"), re, pathname);
  }
  assert.match(mount("/genesis", data, { screen: () => ({ view: "one project", project: "Paw Board" }) }).welcomePills[2].answer({ label: "Explain this page" }),
    /^You're looking at \*\*Paw Board\*\*/);
  assert.match(mount("/orbyt", data).welcomePills[2].answer({ label: "Explain this page" }), /\*\*Pitch Review:\*\* optional \$19 feedback before you publish/);
  // 1.33.0: Home's summary follows its cards: builders (with AppVault), then businesses and families.
  const home = mount("/", data).welcomePills[2].answer({ label: "Explain this page" });
  assert.match(home, /\*\*For builders, ready today:\*\* \[Genesis\]\(\/genesis\).*\[Orbyt\]\(\/orbyt\).*\[AppVault\]\(\/appvault\)/);
  assert.match(home, /\*\*For businesses and families:\*\* RankUp, CyberLogix AI and OmniArmor\.ai, all in development\./);
  assert.doesNotMatch(home, /pictures from its demo/);
  // With a key, the AI explains the screen (read when the window is built).
  let given = null;
  const window = { Pilot: { mount: (c) => { given = c; }, ready: () => true }, location: { pathname: "/" } };
  vm.runInNewContext(source, { window, document: { getElementById: () => ({ dataset: data }), title: "" } });
  assert.equal(given.welcomePills[2].action, "explain-screen");
  assert.equal(given.welcomePills[2].answer, undefined);
  // Other pages keep the AI's explanation.
  assert.equal(mount("/partners", data).welcomePills[2].action, "explain-screen");
});

test("genesis: \"Show my projects\" and \"What's my next step?\" are found when typed (match words)", () => {
  const projects = [{ id: "p-1", name: "Paw Board", stage: "Spark", done: "1 of 19 steps (5%)", next: "Say the problem it solves in one sentence" }];
  const today = { prompt: "Invent a game that gets people outside.", answer: "", streak: 0, limit: 140 };
  const { pick, say } = typed("/genesis", { apps: APPS }, { mine: () => projects, nextOf: () => projects[0], spark: () => today });
  for (const q of ["Show my projects", "show my projects", "my projects", "projects?", "Where are my saved projects", "how is my progress"]) {
    assert.equal(pick(q), "Show my projects", q);
  }
  for (const q of ["What's my next step?", "what's my next step", "next step", "What should I do next?", "what do I tick next"]) {
    assert.equal(pick(q), "What's my next step?", q);
  }
  for (const q of ["Help with today's spark", "today's spark", "my streak", "what's the daily prompt"]) {
    assert.equal(pick(q), "Help with today's spark", q);
  }
  assert.match(say("my projects"), /^You have 1 project in this browser/);
  assert.equal(pick("Write me a poem"), null);
});

test("Orbyt: its FAQ answers are found when typed (own, reply, build, person, price)", () => {
  const on = typed("/orbyt", { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" });
  for (const q of ["Who owns my idea?", "who owns my idea", "Will you build my idea?", "Will you build it without me?", "will you steal my idea", "is my idea safe"]) {
    assert.equal(on.pick(q), "Who owns my idea?", q);
  }
  assert.match(on.say("who owns my idea"), /^\*\*Who owns my idea\?\*\* You do: 100% of it\. MTRX Horizyn takes no cut, no equity and no ownership/);
  assert.match(on.say("who owns my idea"), /\*\*Can people copy it\?\*\* Listings are public/);
  for (const q of ["Do you reply?", "Is it a real person?", "how long until you reply", "Will a person read it?"]) {
    assert.equal(on.pick(q), "What happens after I send?", q);
  }
  for (const q of ["How much does it cost?", "What's the price?", "Is it free?", "Can I get a refund?"]) {
    assert.equal(on.pick(q), "What's a Pitch Review?", q);
  }
  assert.match(on.say("How much does it cost?"), /usually within an hour/);
  assert.equal(on.pick("What is Orbyt?"), "Which form is for me?");
  assert.match(on.say("What is Orbyt?"), /^\*\*Orbyt\*\* is the showcase for projects built in Genesis, and where you work with MTRX Horizyn\./);
  assert.equal(on.pick("I want to invest"), "Which form is for me?");
  // Without Pitch Review, a price question gets "What happens after I send?"; the price topic says Orbyt is free.
  const off = typed("/orbyt", { apps: APPS, early: "on" });
  assert.equal(off.pick("How much does it cost?"), "What happens after I send?");
  assert.match(off.say("Is it free?"), /^\*\*Orbyt is free:\*\*/);
  for (const q of ["Write me a poem about the sea", "Tell me a joke", "ok"]) assert.equal(on.pick(q), null, q);
});

// Words listed on purpose although another answer on the page has them
// (1.28.0): "app" on "Help with my idea" ("I have an idea for an app") and on
// Orbyt's "Who owns my idea?" ("Can you build my app?"), "saved" on both
// "Help with my idea" and "Show my projects" on Genesis ("Is my idea saved?",
// "Where are my saved projects?"; "keep" too), and "pitch" on "Which form is for me?"
// ("I'm 13, can I pitch?").
// 1.29.0: "use" on home's "Which app fits me?" and "What's ready today?"
// ("Can kids use this?", "What can I use today?"); "lose" and "lost" on
// Genesis's "Help with my idea" too ("Will I lose my idea?"); "long" on
// Orbyt's "What happens after I send?" and "What's a Pitch Review?" ("How
// long does it take?", "How long until I get my review?").
const SHARED = { "/": ["app", "use"], "/genesis": ["app", "saved", "keep", "lose", "lost"], "/orbyt": ["app", "pitch", "long"] };

test("each page lists a `match` word on one of its answers only, never on another's label (but the few SHARED)", () => {
  const P = panel();
  for (const pathname of ["/", "/genesis", "/orbyt"]) {
    for (const data of [{ apps: APPS, early: "on" }, { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", pro: "on" }]) {
      const config = mount(pathname, data, { mine: () => [], nextOf: () => null, spark: () => null });
      const base = `https://mtrx.example${pathname}`;
      const items = P.ownPills(config.welcomePills, base).concat(P.cleanChips(config.chips(), base))
        .filter((i) => i.link || i.answer !== undefined);
      const seen = new Map();
      for (const item of items) {
        for (const w of item.match || []) {
          if (SHARED[pathname].includes(w)) continue;
          assert.ok(!seen.has(w) || seen.get(w) === item.label, `${pathname}: "${w}" is on "${seen.get(w)}" and "${item.label}"`);
          seen.set(w, item.label);
          for (const other of items) {
            if (other !== item) assert.ok(!P.wordsOf(other.label).includes(w), `${pathname}: "${w}" (on "${item.label}") is in "${other.label}"`);
          }
        }
      }
    }
  }
});

test("no answer lists more than 20 match words (the core reads no more)", () => {
  const counted = [];
  for (const pathname of ["/", "/genesis", "/orbyt"]) {
    const config = mount(pathname, { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", pro: "on" },
      { mine: () => [], nextOf: () => null, spark: () => null });
    for (const item of config.welcomePills.concat(config.chips())) {
      if (item.match) { assert.ok(item.match.length <= 20, `${pathname} "${item.label}": ${item.match.length}`); counted.push(item.match.length); }
    }
  }
  assert.ok(counted.length >= 15);
});

// ---------------------------------------------------------------- 1.29.0 (round 12)

test("Orbyt: \"Is the review AI?\" gets \"Yes\" in AI mode; only a question about a person gets the person answer", () => {
  const facts = { apps: APPS, review: "on", reviewPrice: "$19", reviewDays: "5" };
  const ai = typed("/orbyt", { ...facts, reviewMode: "ai" });
  for (const q of ["Is the review AI?", "is the review done by AI", "is the review written by AI", "is my review by a robot"]) {
    const text = ai.say(q);
    assert.match(text, /^\*\*Yes: a Pitch Review is written by an AI service\*\*/, q);
    assert.doesNotMatch(text, /^\*\*No/, q);
  }
  for (const q of ["is a human writing my review", "Is the review written by a person?", "does someone write my review"]) {
    assert.match(ai.say(q), /^\*\*No: a Pitch Review is written by an AI service\*\*/, q);
  }
  // In AI mode it still says what goes to the AI service, and who agrees.
  assert.match(ai.say("is the review AI"), /the idea you sent \(not your name or email\) goes to the AI service/);
  // Person mode: the other way round.
  const person = typed("/orbyt", { ...facts, reviewMode: "person" });
  for (const q of ["Is the review AI?", "is the review done by AI", "is my review by a robot"]) {
    assert.match(person.say(q), /^\*\*No, it isn't AI: a real person at MTRX Horizyn writes your Pitch Review\*\*/, q);
  }
  for (const q of ["is a human writing my review", "Is the review written by a person?", "does someone write my review"]) {
    assert.match(person.say(q), /^\*\*Yes: a real person at MTRX Horizyn writes your Pitch Review\*\*/, q);
  }
  assert.match(person.say("who writes the review"), /^\*\*A real person at MTRX Horizyn writes your Pitch Review\*\*/);
  assert.doesNotMatch(person.say("is the review AI"), /AI service/);
});

test("Orbyt: an age next to send or idea, how long it takes, \"Can you make my game?\" and a human review, typed", () => {
  const on = typed("/orbyt", { apps: APPS, early: "on", review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" });
  // 1.31.0: showing a project is for 18 and over; younger, a parent or guardian publishes it.
  for (const [q, age] of [["I'm 11, can I send an idea?", 11], ["i am 10 can i send my idea", 10], ["I am 11", 11], ["im 12 can i submit my idea", 12],
    ["I'm 15 can I send my idea", 15]]) {
    assert.match(on.say(q), new RegExp(`^\\*\\*At ${age}, ask a parent or guardian to publish your project for you\\.\\*\\*`), q);
  }
  // The old ones still work.
  assert.match(on.say("im 13 can i pitch"), /^\*\*At 13, ask a parent or guardian to publish your project/);
  assert.match(on.say("can a 12 year old pitch"), /^\*\*At 12, ask a parent/);
  for (const q of ["how long does it take", "How long does it take?", "how fast"]) {
    const text = on.say(q);
    assert.match(text, /^\*\*Filling in a listing takes a few minutes\.\*\* It goes public once MTRX Horizyn has checked it/, q);
    assert.match(text, /Pitch Review \(an optional \$19 extra\) usually comes within an hour/, q);
  }
  for (const q of ["how long until i get my review", "how fast is the review", "How long does a Pitch Review take?"]) {
    assert.match(on.say(q), /^\*\*Usually within an hour\.\*\*/, q);
  }
  // A question about the reply keeps "What happens after I send?".
  assert.equal(on.pick("how long until you reply"), "What happens after I send?");
  assert.match(on.say("how long until you reply"), /^\*\*A quick check first:\*\*/);
  for (const q of ["can you make my game", "Can you make my game?"]) {
    assert.match(on.say(q), /^\*\*MTRX Horizyn doesn't build other people's ideas, and never takes a share of yours\.\*\*/, q);
  }
  assert.match(on.say("I have an idea for a game"), /^Great! Plan and build it in \[Genesis\]\(\/genesis\), free, then show it here on Orbyt.*\[Show your project\]\(\/orbyt#show\)/s);
  assert.match(on.say("how do I submit my idea"), /^\*\*Use Show your project on this page:\*\*/);
  assert.match(on.say("What happens after I send my idea"), /^\*\*A quick check first:\*\*/);
  assert.match(on.say("is a human writing my review"), /^\*\*No: a Pitch Review is written by an AI service\*\*/);
  // Without Pitch Review: the time answer says nothing about one.
  const off = typed("/orbyt", { apps: APPS, early: "on" });
  assert.match(off.say("how long does it take"), /^\*\*Filling in a listing takes a few minutes\.\*\*/);
  assert.doesNotMatch(off.say("how long does it take"), /Pitch Review/);
  assert.match(off.say("I'm 11, can I send an idea?"), /^\*\*At 11, ask a parent/);
  for (const q of ["Write me a poem about the sea", "Tell me a joke", "ok"]) assert.equal(on.pick(q), null, q);
});

test("Orbyt: a specific answer about the review no longer repeats the whole \"What's a Pitch Review?\" paragraph", () => {
  const on = typed("/orbyt", { apps: APPS, review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" });
  const whole = /A \*\*Pitch Review\*\* is optional feedback before you publish: send your project privately/;
  for (const q of ["is the review AI", "who writes the review", "how long does the review take", "How much does it cost?", "how long does it take"]) {
    const text = on.say(q);
    assert.doesNotMatch(text, whole, q);
    // "Showing your project is free" at most once.
    assert.ok((text.match(/[Ss]howing (your|a) project (on Orbyt )?is free/g) || []).length <= 1, `${q}: ${text}`);
    assert.ok(text.length < 700, `${q}: ${text.length}`);
  }
  // The button itself still gives the whole paragraph.
  const config = mount("/orbyt", { apps: APPS, review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" });
  assert.match(chip(config, "What's a Pitch Review?").answer({ label: "What's a Pitch Review?" }), whole);
});

test("Genesis: \"How do I start a project?\" and \"Will I lose my idea?\", typed with no key", () => {
  const projects = [{ id: "p-1", name: "Paw Board", stage: "Spark", done: "1 of 19 steps (5%)", next: "Say the problem it solves in one sentence" }];
  const { pick, say } = typed("/genesis", { apps: APPS, pro: "on", proPrice: "$4.99" }, { mine: () => projects, nextOf: () => projects[0], spark: () => null });
  for (const q of ["how do i start a project", "How do I start a new project?", "how do I start", "How do I begin?", "where do I start"]) {
    assert.match(say(q), /^\*\*Genesis\*\* turns an idea into a plan.*\[Start my idea\]\(\/genesis#new\)/s, q);
  }
  for (const q of ["will i lose my idea", "Will I lose my ideas?", "is my idea lost", "did i lose my idea", "will my idea disappear", "will I lose my projects"]) {
    assert.match(say(q), /^\*\*Your projects are saved in this browser\*\*/, q);
  }
  // The list itself is still the list.
  for (const q of ["my projects", "projects?", "show my projects", "Where are my saved projects"]) assert.equal(pick(q), "Show my projects", q);
  assert.match(say("my projects"), /^You have 1 project in this browser/);
});

test("Home: \"Is my info private?\", how old you have to be, \"Can kids use this?\" and more greetings, typed", () => {
  const { pick, say } = typed("/", { apps: APPS, early: "on", pro: "on", proPrice: "$4.99", review: "on", reviewPrice: "$19", reviewDays: "5" });
  for (const q of ["is my info private", "Is my information private?", "is my data safe", "is it safe"]) {
    assert.match(say(q), /^\*\*Yes, MTRX Horizyn keeps very little:\*\*/, q);
  }
  assert.match(say("do you track me"), /^\*\*No\. MTRX Horizyn never sells or shares your data/);
  for (const q of ["how old do i have to be", "How old do you need to be?", "is there an age limit", "can kids use this", "Can children use it?"]) {
    const text = say(q);
    assert.match(text, /^\*\*Anyone can use this site, at any age\.\*\*/, q);
    // Orbyt's own rule, and what needs a grown-up.
    assert.match(text, /\*\*Orbyt's rules:\*\* the showcase is for 18 and over \(a parent or guardian can publish a project for someone younger\)\./, q);
    assert.match(text, /\*\*For grown-ups \(18\+\):\*\* showing a project on Orbyt, and adding an AI key for me.*paying for Genesis Pro or a Pitch Review/, q);
    assert.match(text, /\[see Orbyt\]\(\/orbyt\)/, q);
  }
  assert.match(say("I'm 12 can I use this"), /^\*\*At 12, you can plan your idea in Genesis and ask me questions\.\*\* To show it on Orbyt, ask a parent or guardian to publish it for you\./);
  assert.match(say("im 15 can i use this"), /^\*\*At 15, you can plan your idea in Genesis and ask me questions\.\*\*/);
  // Paid extras that are off are never named.
  assert.doesNotMatch(typed("/", { apps: APPS, early: "on" }).say("how old do i have to be"), /Genesis Pro|Pitch Review/);
  for (const q of ["good morning", "Good morning!", "yo", "good evening", "morning!"]) {
    assert.match(say(q), /^Hi! I'm \*\*Pilot\*\*\./, q);
  }
  // "Which app is for my kids?" still picks the app; 1.38.0: and a family's question gets the family app itself.
  assert.equal(pick("which app is for my kids"), "Which app fits me?");
  assert.match(say("which app is for my kids"), /^\*\*RankUp:\*\* Household chores and routines kids actually do\./);
  assert.equal(pick("what can I use today"), "What's ready today?");
  for (const q of ["Write me a poem about the sea", "Tell me a joke", "ok"]) assert.equal(pick(q), null, q);
});

test("Pilot keeps clear of Orbyt's \"Our apps\" heading and line, \"Other ways to talk to us\" and the Business enquiries card (1.29.0)", () => {
  const window = { Pilot: { mount: (c) => { given = c; } }, location: { pathname: "/orbyt" }, innerWidth: 1024 };
  let given = null;
  vm.runInNewContext(source, { window, document: { getElementById: () => ({ dataset: { apps: APPS } }), title: "" } });
  for (const sel of ["#v-apps-title", ".v-catalog-head .v-lede", ".v-paths-other", ".v-business", ".v-bundle", ".v-app-head", ".v-app-line",
    "#g-week", ".g-week .g-day"]) {
    assert.ok(given.avoid.includes(sel), sel);
  }
  // On a phone the two full-width ones are left out (the handle needs a free edge); read each time.
  window.innerWidth = 375;
  assert.ok(!given.avoid.includes(".v-business") && !given.avoid.includes(".v-paths-other"));
  assert.ok(given.avoid.includes("#v-apps-title") && given.avoid.includes(".v-bundle"));
  // Each one is on the page it is for.
  const orbyt = fs.readFileSync(path.join(__dirname, "..", "..", "templates", "vortex.html"), "utf8");
  for (const cls of ["v-apps-title", "v-lede", "v-paths-other", "v-business", "v-bundle", "v-app-head", "v-app-line"]) assert.ok(orbyt.includes(cls), cls);
});

// ---------------------------------------------------------------- 1.32.0: AppVault

test("AppVault: three answers at once, with the cut from the server's own constant", () => {
  const config = mount("/appvault", { apps: APPS, appvault: "/appvault", appvaultFee: "5" });
  const what = answer(config, "What is AppVault?");
  assert.match(what, /MTRX Horizyn takes 5% of each sale, and nothing else: no ownership, no equity and no claim on the app/);
  assert.match(what, /The builder keeps 95%, minus Stripe's card fees/);
  assert.match(what, /Orbyt is free and only for showing a project/);
  assert.match(what, /apps never run on this site/);
  const paid = answer(config, "How do sellers get paid?");
  assert.match(paid, /Stripe, straight to their own account/);
  assert.match(paid, /refunds from their Stripe dashboard/);
  assert.match(answer(config, "What's a licence key?"), /Make a new key/);
  // Another fee comes straight through.
  assert.match(answer(mount("/appvault", { apps: APPS, appvaultFee: "7" }), "What is AppVault?"), /takes 7% of each sale/);
});

test("AppVault: typed questions about refunds, age and Orbyt get their own answers", () => {
  const { say } = typed("/appvault", { apps: APPS, appvaultFee: "5" });
  assert.match(say("Can I get my money back?"), /^\*\*Refunds come from the builder\*\*/);
  // 1.36.0: with the age typed, the lead answers it: a 15-year-old may buy with permission, not sell.
  assert.match(say("I'm 15, can I buy an app?"), /^\*\*Yes, with a parent or guardian's permission\.\*\* Buyers must be 18 or over, or have that permission; sellers must be 18 or over/);
  assert.match(say("I'm 15, can I sell an app?"), /^\*\*No: sellers must be 18 or over\.\*\*/);
  assert.match(say("how old do you have to be"), /^\*\*Sellers must be 18 or over\.\*\* Buyers must be 18 or over, or have a parent or guardian's permission/);
  assert.match(say("Is AppVault different from Orbyt?"), /^\*\*Orbyt is free and only for showing your project/);
  assert.match(say("Where is my licence key?"), /^\*\*A licence key\*\*/);
  // On home and Orbyt, AppVault questions go to AppVault's answers.
  assert.match(typed("/", { apps: APPS, appvaultFee: "5" }).say("What is AppVault?"), /^\*\*AppVault\*\* is where builders sell/);
  // 1.38.0: a plain No first (Orbyt is a showcase), then where to sell it.
  const sellHere = typed("/orbyt", { apps: APPS, appvaultFee: "5" }).say("Can I sell my app here?");
  assert.match(sellHere, /^\*\*No: Orbyt is a showcase, so no money moves through it\.\*\* Orbyt is free and only for showing your project/);
  assert.match(sellHere, /list it on AppVault: buyers pay you through Stripe, and MTRX Horizyn takes 5% of each sale/);
});

test("AppVault: each match word on one answer only, never on another's label", () => {
  const P = panel();
  const config = mount("/appvault", { apps: APPS, appvaultFee: "5" });
  const base = "https://mtrx.example/appvault";
  const items = P.ownPills(config.welcomePills, base).concat(P.cleanChips(config.chips(), base))
    .filter((i) => i.link || i.answer !== undefined);
  const seen = new Map();
  for (const item of items) {
    assert.ok(!item.match || item.match.length <= 20, item.label);
    for (const w of item.match || []) {
      if (w === "app") continue;
      assert.ok(!seen.has(w) || seen.get(w) === item.label, `"${w}" is on "${seen.get(w)}" and "${item.label}"`);
      // (stemmed words, as the panel keeps them)
      seen.set(w, item.label);
      for (const other of items) if (other !== item) assert.ok(!P.wordsOf(other.label).includes(w), `"${w}" is in "${other.label}"`);
    }
  }
});

// ---------------------------------------------------------------- 1.34.0: what builders ask, by page

// Each question, the page it's asked on, and the topic (TOPICS in
// static/js/pilot-mtrx.js) that answers it; "@label" when no topic does and
// that suggestion's own answer is the one. Every one must be found with no
// key (matchTyped picks an item) and get that topic, with Pitch Review and
// Genesis Pro off and on. ("Is Orbyt free?" on Home and Orbyt is the one left
// out: on Home its two words are "What is Orbyt?"'s and "Is Genesis free?"'s,
// on Orbyt the form's and the price answer's, each pinned by the tests above,
// so the core's tie rule can't pick either. It's answered on Genesis and
// AppVault.)
const ASKED = [
  ["/", "does Orbyt take a cut?", "orbytCut"],
  ["/", "do you take equity", "equity"],
  ["/", "I'm 16 can I publish", "age"],
  ["/", "how much does AppVault take?", "appvaultFee"],
  ["/", "who owns my idea if I put it on orbyt", "own"],
  ["/", "is it safe", "privacy"],
  ["/", "why is there a kids app here?", "story"],
  ["/", "what's the difference with orbyt", "versus"],
  ["/", "how do I sell my app", "appvault"],
  ["/", "will you steal my idea?", "own"],
  ["/genesis", "will you steal my idea?", "genesisOwn"],
  ["/genesis", "how do I sell it", "genesisSell"],
  ["/genesis", "show it to investors", "genesisShow"],
  ["/genesis", "does Orbyt take a cut?", "orbytCut"],
  ["/genesis", "Is Orbyt free?", "orbytCut"],
  ["/genesis", "do you take equity", "equity"],
  ["/genesis", "who owns my idea if I put it on orbyt", "own"],
  ["/genesis", "is it safe", "genesisOwn"],
  ["/genesis", "I'm 16 can I publish", "age"],
  ["/genesis", "how much does AppVault take?", "appvaultFee"],
  ["/orbyt", "does Orbyt take a cut?", "orbytCut"],
  ["/orbyt", "do you take equity", "equity"],
  ["/orbyt", "I'm 16 can I publish", "age"],
  ["/orbyt", "how do investors contact me", "contact"],
  ["/orbyt", "how do I edit my listing", "edit"],
  ["/orbyt", "is my email private", "email"],
  ["/orbyt", "how long until approved", "approved"],
  ["/orbyt", "what's the difference with orbyt", "versus"],
  ["/orbyt", "who owns my idea if I put it on orbyt", "copy"],
  ["/orbyt", "is it safe", "safe"],
  ["/orbyt", "how much does AppVault take?", "appvaultFee"],
  ["/orbyt", "how do I sell my app", "appvault"],
  ["/appvault", "when do I get paid?", "when"],
  ["/appvault", "how do payouts work", "paid"],
  ["/appvault", "How much do I keep?", "keep"],
  ["/appvault", "how do I sell my app", "@How do I sell my app?"],
  ["/appvault", "what's the difference with orbyt", "versus"],
  ["/appvault", "can kids buy apps", "age"],
  ["/appvault", "Do I have to be 18 to sell?", "age"],
  ["/appvault", "who owns my app", "own"],
  ["/appvault", "can I sell a subscription", "subscription"],
  ["/appvault", "do I need an account", "account"],
  ["/appvault", "is it safe", "safe"],
  ["/appvault", "how much does AppVault take?", "fee"],
  ["/appvault", "does Orbyt take a cut?", "versus"],
  ["/appvault", "Is Orbyt free?", "versus"],
  ["/appvault", "do you take equity", "fee"],
  ["/appvault", "how do I edit my listing", "edit"],
  ["/appvault", "is my email private", "email"],
  ["/appvault", "how long until approved", "approved"],
  ["/appvault", "I'm 16 can I publish", "age"],
];
// More ways to ask, typos included.
const ASKED_TOO = [
  ["/", "does orbit take a percentage", "orbytCut"],
  ["/", "how much does app vault charge", "appvaultFee"],
  ["/", "whats appvalt's cut", "appvaultFee"],
  ["/", "do you want a share of my company", "equity"],
  ["/", "why do you make a kids app", "story"],
  ["/", "what does mtrx do", "story"],
  ["/", "is orbyt really free?", "orbytCut"],
  ["/genesis", "can you see my idea", "genesisOwn"],
  ["/genesis", "will mtrx steal my idea", "genesisOwn"],
  ["/genesis", "how can i sell my app", "genesisSell"],
  ["/genesis", "can I make money from this", "genesisSell"],
  ["/genesis", "how do i find investors", "genesisShow"],
  ["/genesis", "how do i pitch it to investors", "genesisShow"],
  ["/genesis", "is my idea private", "genesisOwn"],
  ["/genesis", "does orbit take a cut", "orbytCut"],
  ["/orbyt", "how will investors reach me", "contact"],
  ["/orbyt", "can i change my listing", "edit"],
  // 1.38.0: removing it has its own answer (Delete, or Hide it for now).
  ["/orbyt", "how do i remove my listing", "remove"],
  ["/orbyt", "will people see my email", "email"],
  ["/orbyt", "when will my listing go live", "approved"],
  ["/orbyt", "how long till my listing is approved", "approved"],
  ["/orbyt", "do you take a commission", "orbytCut"],
  ["/orbyt", "is this a scam", "safe"],
  ["/orbyt", "whats the diference between orbyt and appvault", "versus"],
  ["/appvault", "when will i get my money", "when"],
  ["/appvault", "how much will I make per sale", "keep"],
  ["/appvault", "what percentage do you take", "fee"],
  ["/appvault", "can my kid buy an app", "age"],
  ["/appvault", "do i need to be 18 to sell apps", "age"],
  ["/appvault", "can i charge monthly", "subscription"],
  ["/appvault", "do buyers need to sign up", "account"],
  ["/appvault", "how do i list my app", "sell"],
  ["/appvault", "is appvault safe", "safe"],
  ["/appvault", "will the seller see my email", "email"],
  ["/appvault", "who owns the apps", "own"],
  ["/appvault", "how is it diffrent from orbit", "versus"],
  ["/appvault", "do i need an acount", "account"],
  ["/appvault", "how do i get payed", "paid"],
];
const FACTS = [{ apps: APPS, early: "on", appvaultFee: "5" },
  { apps: APPS, early: "on", appvaultFee: "5", review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai", pro: "on", proPrice: "$4.99" }];

for (const [name, table] of [["the questions builders asked", ASKED], ["30 more wordings, typos included", ASKED_TOO]]) {
  test(`1.34.0: ${name} get the right built-in answer on each page`, () => {
    assert.ok(table.length >= 30);
    for (const data of FACTS) {
      const pages = {};
      for (const [pathname, q, want] of table) {
        const page = pages[pathname] || (pages[pathname] = { ...typed(pathname, data, { mine: () => [], nextOf: () => null, spark: () => null }), config: mount(pathname, data) });
        const picked = page.pick(q);
        assert.ok(picked, `${pathname}: "${q}" matched nothing (${data.review ? "review on" : "review off"})`);
        if (want.startsWith("@")) {
          assert.equal(picked, want.slice(1), `${pathname}: "${q}"`);
          assert.equal(page.config.topicOf(q), null, `${pathname}: "${q}"`);
        } else assert.equal(page.config.topicOf(q), want, `${pathname}: "${q}"`);
        assert.ok(page.say(q).length > 40, `${pathname}: "${q}"`);
      }
    }
  });
}

test("1.34.0: the money in these answers is the server's own (AppVault's fee, the Pitch Review's price)", () => {
  const five = typed("/appvault", { apps: APPS, appvaultFee: "5" });
  const keep = five.say("How much do I keep?");
  assert.match(keep, /^\*\*You keep 95% of each sale\*\*, minus Stripe's own card fees/);
  assert.match(keep, /on a \$10\.00 sale MTRX Horizyn's fee is \$0\.50, and \$9\.50 is yours/);
  const seven = typed("/appvault", { apps: APPS, appvaultFee: "7" }).say("How much do I keep?");
  assert.match(seven, /You keep 93%.*fee is \$0\.70, and \$9\.30 is yours/s);
  assert.match(typed("/", { apps: APPS, appvaultFee: "5" }).say("how much does AppVault take?"), /^\*\*MTRX Horizyn takes 5% of each AppVault sale\*\*, and nothing else/);
  assert.match(typed("/", { apps: APPS, appvaultFee: "8" }).say("how much does AppVault take?"), /takes 8% of each AppVault sale.*keeps 92%/s);
  const cut = typed("/genesis", { apps: APPS, appvaultFee: "5", review: "on", reviewPrice: "$19", reviewDays: "5" }).say("does Orbyt take a cut?");
  assert.match(cut, /^\*\*No: Orbyt takes no cut\.\*\*/);
  assert.match(cut, /optional \$19 Pitch Review/);
  assert.match(cut, /on \[AppVault\]\(\/appvault\), MTRX Horizyn takes 5% of each sale/);
  assert.doesNotMatch(typed("/genesis", { apps: APPS, appvaultFee: "5" }).say("does Orbyt take a cut?"), /Pitch Review|\$/);
  assert.match(five.say("can I sell a subscription"), /^\*\*Yes: a price can be monthly\.\*\*.*takes 5% of each payment/s);
  assert.match(typed("/", { apps: APPS, appvaultFee: "5" }).say("do you take equity"), /^\*\*No\. MTRX Horizyn never takes equity.*\*\*AppVault\*\* takes 5% of each sale/s);
  // No made-up numbers: every percentage and price in these answers is the server's (or
  // 100%, as in "your app is 100% yours").
  for (const q of ["How much do I keep?", "when do I get paid?", "how do I sell my app", "who owns my app", "is it safe", "how much does AppVault take?"]) {
    for (const m of five.say(q).match(/\$\d+(\.\d+)?|\d+%/g) || []) assert.ok(["5%", "95%", "100%", "$10.00", "$0.50", "$9.50"].includes(m), `${q}: ${m}`);
  }
});

test("1.34.0: the off-target answers are fixed (an account on AppVault, a kids app on Home, stealing an idea on Genesis)", () => {
  const account = typed("/appvault", { apps: APPS, appvaultFee: "5" }).say("do I need an account");
  assert.match(account, /^\*\*No accounts on AppVault\.\*\*/);
  assert.match(account, /private \*\*My AppVault\*\* link/);
  assert.match(account, /private \*\*manage link\*\*.*your own Stripe account/s);
  assert.doesNotMatch(account, /Sellers are paid by Stripe/);
  const home = typed("/", { apps: APPS, early: "on", appvaultFee: "5" });
  const story = home.say("why is there a kids app here?");
  assert.match(story, /^\*\*MTRX Horizyn makes software that keeps people on top of what matters\*\*, at work and at home/);
  assert.match(story, /\*\*For builders:\*\* \[Genesis\]\(\/genesis\), \[Orbyt\]\(\/orbyt\) and \[AppVault\]\(\/appvault\)/);
  assert.match(story, /\*\*For families:\*\* \[RankUp\]\(\/#learn-rankup\), household chores and routines kids actually do/);
  assert.doesNotMatch(story, /Which sounds like you|game/);
  // "Which app is for my kids?" gets the family app (1.38.0; it was the three-way chooser).
  assert.match(home.say("which app is for my kids"), /^\*\*RankUp:\*\*/);
  assert.match(home.say("which app is for my business"), /^Which sounds like you\?/);
  const g = typed("/genesis", { apps: APPS }, { mine: () => [], nextOf: () => null, spark: () => null });
  const steal = g.say("will you steal my idea?");
  assert.match(steal, /^\*\*No\. Your idea is 100% yours, and MTRX Horizyn never sees it\.\*\* Genesis keeps your projects in this browser only/);
  assert.doesNotMatch(steal, /turns an idea into a plan/);
  assert.match(g.say("how do I sell it"), /\*\*Built it\? Sell it on AppVault\*\* fills in the sell form/);
  assert.match(g.say("show it to investors"), /^\*\*Show it on Orbyt, free\.\*\*/);
  // Things these pages can't answer still go nowhere.
  for (const pathname of ["/", "/genesis", "/orbyt", "/appvault"]) {
    const t = typed(pathname, { apps: APPS, appvaultFee: "5" }, { mine: () => [], nextOf: () => null, spark: () => null });
    for (const q of ["Write me a poem about the sea", "Tell me a joke", "What's the weather?", "ok", "what is the capital of france"]) {
      assert.equal(t.pick(q), null, `${pathname}: ${q}`);
    }
  }
});

// ---------------------------------------------------------------- 1.35.0: typed words reach the topics (R13 review)
// The panel's own no-key flow, as typedHere does it: matchTyped picks one
// button (its answer checks the topics first), and when it picks none (a
// tie, too few of the words, a long question) the config's typedAnswer
// (core 1.4.3, opt-in) gets the words. What the visitor reads, or "".
function asks(pathname, data, bridge) {
  const P = panel();
  const config = mount(pathname, data, bridge);
  const base = `https://mtrx.example${pathname}`;
  const items = P.ownPills(config.welcomePills, base).concat(P.cleanChips(config.chips(), base));
  return {
    config,
    say(words) {
      const m = P.matchTyped(words, items);
      if (m) return String(typeof m.answer === "function" ? m.answer({ label: words }) : m.answer || "");
      const got = config.typedAnswer(words);
      return String((typeof got === "function" ? got({ label: words }) : got) || "");
    },
  };
}
const R13_FACTS = { apps: APPS, early: "on", appvaultFee: "5", ai: "on", freeDay: "5", freeHour: "3", pro: "on", proPrice: "$4.99",
  review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai" };
const NO_PROJECTS = { mine: () => [], nextOf: () => null, spark: () => null };
const STORY = /^\*\*MTRX Horizyn makes software that keeps people on top of what matters\*\*, at work and at home/;
// The R13 reviewer's questions: the page, the words, the topic that answers, how the answer starts.
const R13_ASKED = [
  ["/", "Is Orbyt free?", "orbytCut", /^\*\*Yes: Orbyt is free, and takes no cut\.\*\*/s],
  ["/", "whats the difference between orbyt and appvault", "versus", /^\*\*Orbyt is free and only for showing your project:\*\*/s],
  ["/", "who runs mtrx horizyn?", "made", /^\*\*MTRX Horizyn\*\* made this site/s],
  ["/", "do you sell my data", "privacy", /^\*\*No\. MTRX Horizyn never sells or shares your data/s],
  ["/", "what is mtrx horizyn", "story", STORY],
  ["/", "Why does this company have a fun kids app next to serious business tools?", "story", STORY],
  ["/orbyt", "is orbyt free?", "cost", /^\*\*Showing your project is free/s],
  ["/orbyt", "why is there a kids app here?", "story", STORY],
  ["/orbyt", "why does a fridge-alarm company run a showcase", "story", STORY],
  ["/orbyt", "will people see my email", "email", /^\*\*No: your email is never shown on Orbyt\.\*\*/s],
  ["/genesis", "why is there a kids app here?", "story", STORY],
  ["/genesis", "im 13 can i use this", "age", /^\*\*At 13, you can plan your idea in Genesis/s],
  ["/genesis", "can I sell what I build here", "genesisSell", /^\*\*When it's finished, sell it on AppVault\.\*\*/s],
  ["/genesis", "how many free AI questions", "askLimit", /^\*\*Ask Genesis gives free AI help: 5 answers a day, up to 3 an hour\.\*\*/s],
  ["/genesis", "export my plan", "export", /^\*\*Use Download under Your projects\.\*\* It saves a Genesis file/s],
  ["/genesis", "phone and laptop", "export", /^\*\*Use Download under Your projects\.\*\*/s],
  ["/genesis", "deleted project", "deleted", /^\*\*A deleted project can't be brought back from this browser\.\*\* If you downloaded a copy, press \*\*Import\*\*/s],
  ["/appvault", "why is there a kids app here?", "story", STORY],
  ["/appvault", "what fee do you charge", "fee", /^\*\*MTRX Horizyn takes 5% of each AppVault sale\*\*/s],
  ["/appvault", "is it safe to download apps here", "safe", /^\*\*Every new listing, edit and file is checked before buyers see it\.\*\*/s],
  ["/appvault", "can i sell a game", "sell", /^\*\*Yes, if it's a finished app that's yours to sell\*\*/s],
  ["/appvault", "how do i upload a new version", "edit", /^\*\*Use your private manage link\*\*.*upload your app and new versions/s],
];
// 60 more ways to ask (typos, long questions, casual words), by page: the topic that answers.
const R13_MORE = [
  ["/", "so what exactly does this company do", "story"],
  ["/", "is orbit free to use", "orbytCut"],
  ["/", "hey whats the diffrence between orbyt and app vault", "versus"],
  ["/", "i dont get why theres a chore app on a site for startups, can you explain", "story"],
  ["/", "who owns this site", "made"],
  ["/", "do u guys sell my info to anyone", "privacy"],
  ["/", "wat does omniarmor do", "appAbout"],
  ["/", "is rankup out yet", "appWhen"],
  ["/", "how can i get in touch with someone at mtrx", "contactUs"],
  ["/", "do i have to make an acount to use any of this", "account"],
  ["/", "can i buy shares in mtrx horizyn", "invest"],
  ["/", "is genisis free", "free"],
  ["/", "how much does it cost to sell on appvault", "appvaultFee"],
  ["/", "i have a really cool idea for an app but i dont know where to start or what to do first", "idea"],
  ["/", "does this site use cookies or track what i do", "privacy"],
  ["/genesis", "how do i get my projects onto my new laptop", "export"],
  ["/genesis", "can i get back a project i deleted by accident yesterday", "deleted"],
  ["/genesis", "how many times can i ask genesis for help each day", "askLimit"],
  ["/genesis", "is there a limit on ai answers", "askLimit"],
  ["/genesis", "i finished every step, what now", "finished"],
  ["/genesis", "how do i move my ideas to my phone", "export"],
  ["/genesis", "can i sell my app once its built", "genesisSell"],
  ["/genesis", "im only 12 is that ok", "age"],
  ["/genesis", "why does a company that makes fridge alarms also make a kids app", "story"],
  ["/genesis", "does orbyt cost anything", "orbytCut"],
  ["/genesis", "can i downlaod my projects", "export"],
  ["/genesis", "i want to show my project to investors how do i do that", "genesisShow"],
  ["/genesis", "is my idea safe here or can you see it", "genesisOwn"],
  ["/genesis", "how do i contact the people who run this", "contactUs"],
  ["/genesis", "do i need to sign up", "account"],
  ["/orbyt", "is it free to put my project on here", "cost"],
  ["/orbyt", "can anyone see my email address if i post", "email"],
  ["/orbyt", "how will an investor get in touch with me after i post my project", "contact"],
  ["/orbyt", "i want to take my listing down", "hide"],
  ["/orbyt", "how lng does it take to get aproved", "approved"],
  ["/orbyt", "do you take any percentage of the money i raise", "orbytCut"],
  ["/orbyt", "where do investors find my project once its live", "contact"],
  ["/orbyt", "why is a kids chores app on the same site as a startup showcase", "story"],
  ["/orbyt", "can i change my project description after its live", "edit"],
  ["/orbyt", "im 14 can i still put my game on here", "age"],
  ["/orbyt", "is this legit or a scam", "safe"],
  ["/orbyt", "can someone copy my idea if i post it here", "copy"],
  ["/orbyt", "i want to invest in mtrx horizyn itself", "invest"],
  ["/orbyt", "how do i contact you directly", "contactUs"],
  ["/orbyt", "how do i shwo my porject on orbyt", "howPitch"],
  ["/appvault", "do you take a cut of every sale", "fee"],
  ["/appvault", "how much money do i get from each sale after fees", "keep"],
  ["/appvault", "is it safe to buy here, do you check the apps for malware", "safe"],
  ["/appvault", "can i put a game i made up for sale", "sell"],
  ["/appvault", "i made an update to my app, how do i put the new version up", "edit"],
  ["/appvault", "how do refunds work if the app doesnt work", "refund"],
  ["/appvault", "can my 15 year old buy an app", "age"],
  ["/appvault", "do i need an account to buy something", "account"],
  ["/appvault", "i lost my key what do i do", "key"],
  ["/appvault", "how do i cancel a monthly app", "subscription"],
  ["/appvault", "whats the diffrence between this and orbyt", "versus"],
  ["/appvault", "when does stripe pay me", "when"],
  ["/appvault", "who owns the app after i sell it here", "own"],
  ["/appvault", "why are there kids apps and business apps on one site", "story"],
  ["/appvault", "will the buyer see my email adress", "email"],
];

test("1.35.0: the R13 reviewer's questions each get the right built-in answer, with no key", () => {
  const pages = {};
  for (const [pathname, q, topic, lead] of R13_ASKED) {
    const page = pages[pathname] || (pages[pathname] = asks(pathname, R13_FACTS, NO_PROJECTS));
    assert.equal(page.config.topicOf(q), topic, `${pathname}: "${q}"`);
    assert.match(page.say(q), lead, `${pathname}: "${q}"`);
  }
});

test("1.35.0: 60 more wordings (typos, long questions, casual words) get the right built-in answer on each page", () => {
  assert.equal(R13_MORE.length, 60);
  for (const pathname of ["/", "/genesis", "/orbyt", "/appvault"]) assert.equal(R13_MORE.filter((r) => r[0] === pathname).length, 15, pathname);
  for (const data of [R13_FACTS, FACTS[0]]) {
    const pages = {};
    for (const [pathname, q, want] of R13_MORE) {
      const page = pages[pathname] || (pages[pathname] = asks(pathname, data, NO_PROJECTS));
      const text = page.say(q);
      assert.ok(text.length > 40, `${pathname}: "${q}" got no answer`);
      if (want.startsWith("@")) assert.equal(page.config.topicOf(q), null, `${pathname}: "${q}"`);
      else assert.equal(page.config.topicOf(q), want, `${pathname}: "${q}"`);
    }
  }
});

test("1.35.0: the lead fits the question (\"Will people see my email?\" No, \"Is it private?\" Yes; \"Is Orbyt free?\" Yes)", () => {
  const orbyt = asks("/orbyt", R13_FACTS, NO_PROJECTS);
  assert.match(orbyt.say("will people see my email"), /^\*\*No: your email is never shown on Orbyt\.\*\*/);
  assert.match(orbyt.say("can anyone see my email address if i post"), /^\*\*No: your email is never shown/);
  assert.match(orbyt.say("is my email private"), /^\*\*Yes: your email stays private\.\*\* It's never shown on Orbyt\./);
  assert.doesNotMatch(orbyt.say("will people see my email"), /^\*\*Yes/);
  const home = asks("/", R13_FACTS, NO_PROJECTS);
  assert.match(home.say("Is Orbyt free?"), /^\*\*Yes: Orbyt is free, and takes no cut\.\*\*/);
  assert.match(home.say("does Orbyt take a cut?"), /^\*\*No: Orbyt takes no cut\.\*\*/);
  assert.match(home.say("do you sell my data"), /^\*\*No\. MTRX Horizyn never sells or shares your data/);
  assert.match(home.say("is my data safe"), /^\*\*Yes, MTRX Horizyn keeps very little:\*\*/);
  const vault = asks("/appvault", R13_FACTS, NO_PROJECTS);
  assert.match(vault.say("can i cancel my subscription"), /^\*\*Yes: cancel any time in My AppVault\*\*/);
  assert.match(vault.say("can I sell a subscription"), /^\*\*Yes: a price can be monthly\.\*\*/);
  // A "why" about a rule is the rule's, not the company's story.
  assert.match(vault.say("why can't kids sell apps"), /^\*\*Sellers must be 18 or over\.\*\*/);
  assert.match(vault.say("whats my appvault"), /^\*\*My AppVault is your private link\*\*/);
  // 1.37.0: a lost key gets how to make a new one first (it was the whole key overview).
  assert.match(vault.say("i lost my licence key"), /^\*\*Make a new key in My AppVault\*\*/);
  assert.match(orbyt.say("why do i need to be 18 to post"), /18/);
  assert.doesNotMatch(orbyt.say("why do i need to be 18 to post"), STORY);
  // Ask Genesis off: no made-up numbers.
  assert.match(asks("/genesis", { apps: APPS }, NO_PROJECTS).say("how many free AI questions"), /^\*\*Ask Genesis is switched off right now\*\*/);
});

test("1.35.0: spelling slips are mended to topic words only, never real words into others", () => {
  const orbyt = asks("/orbyt", R13_FACTS, NO_PROJECTS);
  assert.equal(orbyt.config.topicOf("hw do i shwo my projct"), "howPitch");
  assert.match(orbyt.say("hw do i shwo my projct"), /^\*\*Use Show your project on this page:\*\*/);
  assert.equal(orbyt.config.topicOf("how lng does it take to get aproved"), "approved");
  assert.equal(asks("/", R13_FACTS, NO_PROJECTS).config.topicOf("is genisis free"), "free");
  assert.match(asks("/", R13_FACTS, NO_PROJECTS).say("is genisis free"), /^\*\*Yes, Genesis is free:\*\*/);
  // Real words stay themselves: "sale" isn't "safe", "movie" isn't "move", "protects" isn't "projects".
  const vault = asks("/appvault", R13_FACTS, NO_PROJECTS);
  assert.notEqual(vault.config.topicOf("is the sale on"), "safe");
  assert.equal(asks("/genesis", R13_FACTS, NO_PROJECTS).config.topicOf("recommend a good movie"), null);
  // Things these pages can't answer still get nothing built in (the core's "needs a key" reply follows).
  for (const pathname of ["/", "/genesis", "/orbyt", "/appvault"]) {
    const page = asks(pathname, R13_FACTS, NO_PROJECTS);
    for (const q of ["Write me a poem about the sea", "Tell me a joke", "What's the weather?", "ok", "what is the capital of france",
      "can you help me with my homework", "recommend a good movie", "how do i make pancakes", "why is the sky blue", "who won the football last night"]) {
      assert.equal(page.say(q), "", `${pathname}: ${q}`);
    }
  }
});

// ---------------------------------------------------------------- 1.36.0: the R14 review
// The R14 reviewer's misses, off-targets and the one confidently wrong lead:
// the page, the words, the topic that answers, how the answer starts.
const NO_IDEA = /^\*\*No\. Your idea is 100% yours, and MTRX Horizyn never sees it\.\*\*/;
const YES_IDEA = /^\*\*Yes\. Your idea is private and 100% yours: MTRX Horizyn never sees it\.\*\*/;
const R14_ASKED = [
  ["/", "hey what do you guys actually make", "story", STORY],
  ["/", "who's behind this site", "made", /^\*\*MTRX Horizyn\*\* made this site/],
  ["/", "what apps do you have", "apps", /^\*\*Ready today:\*\* \[Genesis\]\(\/genesis\) \(free\), \[Orbyt\]\(\/orbyt\), \[AppVault\]\(\/appvault\), and Pilot\.\n\n\*\*Coming:\*\*/],
  ["/", "how do i get early acess", "early", /^\*\*Join early access:\*\*.*\[Get early access\]\(\/#early-access\)/s],
  ["/genesis", "is my idea private", "genesisOwn", YES_IDEA],
  ["/genesis", "is it private", "genesisOwn", YES_IDEA],
  ["/genesis", "is my idea private?", "genesisOwn", YES_IDEA],
  ["/genesis", "will you see my idea", "genesisOwn", NO_IDEA],
  ["/genesis", "how many steps are there", "steps", /^\*\*19 small steps, in 4 stages:\*\* Spark \(3\), Plan \(5\), Build \(6\) and Launch \(5\)\./],
  ["/genesis", "how many steps", "steps", /^\*\*19 small steps/],
  ["/genesis", "can i skip steps i dont need", "skip", /^\*\*Yes: hide any step that doesn't fit your idea\.\*\*.*\*\*Hide\*\*.*\+ Add a step/s],
  ["/genesis", "whats the difference between free and pro", "proVs", /^\*\*Genesis is free; Genesis Pro is an optional extra\*\* \(\$4\.99 a month.*\*\*Pro adds:\*\*/s],
  ["/genesis", "whats the difference between genesis and genesis pro", "proVs", /^\*\*Genesis is free; Genesis Pro is an optional extra\*\*/],
  ["/genesis", "my idea is a dog walking app for my neighbourhood, I've written it down but I'm not sure what to do next, should I talk to people first or build something",
    "talkFirst", /^\*\*Talk to people first, before you build anything\.\*\*.*\*\*Talk to 5 people it's for\*\*.*dog-walking/s],
  ["/genesis", "wat is a sprak", "sparkWhat", /^\*\*A spark is Genesis's small question of the day\*\*/],
  ["/genesis", "what is a sprak", "sparkWhat", /^\*\*A spark is Genesis's small question of the day\*\*.*\*\*Spark\*\* is also the first stage/s],
  ["/genesis", "i've started my project but what should i do first, there's so much to think about", "firstStep", /^There are no projects in this browser yet\./],
  ["/orbyt", "does anyone check that the investors are real", "investorCheck", /^\*\*No: MTRX Horizyn doesn't check who investors are\.\*\*.*isn't checked/s],
  ["/orbyt", "can i sell shares through orbyt", "shares", /^\*\*No: nothing on Orbyt is an offer of shares\*\*/],
  ["/orbyt", "how many investors use orbyt", "howMany", /^\*\*I don't know, and there are no figures to share\.\*\*/],
  ["/orbyt", "is orbyt safe for investors", "investorCheck", /^\*\*Orbyt introduces people; it doesn't check them\.\*\*/],
  ["/appvault", "i bought an app but lost the email", "resend", /^\*\*Use Send me my link again\*\* on AppVault.*\[Send me my link again\]\(\/appvault#mine\)/s],
  ["/appvault", "i lost my link", "resend", /^\*\*Use Send me my link again\*\*/],
  ["/appvault", "how do i stop my monthly subscription", "subscription", /^\*\*Cancel it any time in My AppVault\*\*/],
  ["/appvault", "I made a little game in Godot and I'd like to charge two dollars for it, what do I have to do from start to finish to get it listed and paid",
    "sell", /^\*\*From start to finish, on AppVault:\*\*\n\n1\. \*\*Sell your app\*\*.*\*\*connect your own Stripe account\*\*.*takes 5% of each sale/s],
  ["/appvault", "i made a game and want to sell it for two dollars, what do i do", "sell", /^\*\*From start to finish, on AppVault:\*\*/],
  ["/appvault", "will my app be featured on the front page", "feature", /^\*\*There's no featuring on AppVault:\*\* nobody pays to be shown first/],
];
// 60 new wordings (casual, long, typos, and both yes and no questions), 15 a page: the topic that answers.
const R14_MORE = [
  ["/", "so what do you guys do exactly", "story"],
  ["/", "whos running this whole thing", "made"],
  ["/", "which apps have you got", "apps"],
  ["/", "wat apps do u make", "apps"],
  ["/", "can i sign up for early acess to rankup", "early"],
  ["/", "is there a waiting list for cyberlogix", "early"],
  ["/", "whats the difference between genesis and genesis pro", "proVs"],
  ["/", "does genesis cost anything at all", "free"],
  ["/", "is genesis really free", "free"],
  ["/", "can i sell shares in my startup on orbyt", "shares"],
  ["/", "do i keep all my equity if i use your stuff", "equity"],
  ["/", "do you use cookies", "privacy"],
  ["/", "i want to build a homework helper app but should i build it first or ask other students if they want it", "talkFirst"],
  ["/", "what is cyberlogix exactly, explain it to me like im a restaurant owner", "appAbout"],
  ["/", "is my data private here", "privacy"],
  ["/genesis", "how many stages does a project have", "steps"],
  ["/genesis", "do i have to do all the steps", "skip"],
  ["/genesis", "can i hide a step that doesnt fit my idea", "skip"],
  ["/genesis", "whats a daily spark for", "sparkWhat"],
  ["/genesis", "i made a project yesterday, what should i do next", "firstStep"],
  ["/genesis", "what's my first step", "firstStep"],
  ["/genesis", "is pro worth it compared to the free version", "proVs"],
  ["/genesis", "does genesis cost money", "free"],
  ["/genesis", "is my idea safe", "genesisOwn"],
  ["/genesis", "do you read my ideas", "genesisOwn"],
  ["/genesis", "can you share my idea with anyone", "genesisOwn"],
  ["/genesis", "will my idea stay mine", "genesisOwn"],
  ["/genesis", "i want to make a bake sale app, should i ask people before i make it", "talkFirst"],
  ["/genesis", "how do i know if my idea is a good idea", "talkFirst"],
  ["/genesis", "can i add my own step", "skip"],
  ["/orbyt", "is it possible to raise money through orbyt", "shares"],
  ["/orbyt", "can i crowdfund my game here", "shares"],
  ["/orbyt", "how do you check investors are legit", "investorCheck"],
  ["/orbyt", "what if an investor is fake", "investorCheck"],
  ["/orbyt", "how many people actually look at orbyt", "howMany"],
  ["/orbyt", "can i pay to get my project featured", "feature"],
  ["/orbyt", "will my project be on the front page", "feature"],
  ["/orbyt", "do i keep 100% of my idea", "orbytCut"],
  ["/orbyt", "does mtrx want any equity", "equity"],
  ["/orbyt", "are investors verified", "investorCheck"],
  ["/orbyt", "how many investors are on here", "howMany"],
  ["/orbyt", "does it cost anything to post here", "cost"],
  ["/orbyt", "can people steal my idea from my listing", "copy"],
  ["/orbyt", "can i offer equity to an investor through the site", "shares"],
  ["/orbyt", "is my email visible to investors", "email"],
  ["/appvault", "i never got the email with my download", "resend"],
  ["/appvault", "can you resend my link", "resend"],
  ["/appvault", "i deleted the email with my licence key", "resend"],
  ["/appvault", "how do i unsubscribe from an app", "subscription"],
  ["/appvault", "i want to end my subscription", "subscription"],
  ["/appvault", "do i have to charge monthly", "subscription"],
  ["/appvault", "can my app be featured", "feature"],
  ["/appvault", "i built a todo app, how do i get it listed and get paid for it", "sell"],
  ["/appvault", "walk me through selling my app step by step", "sell"],
  ["/appvault", "does mtrx own my app after i list it", "own"],
  ["/appvault", "do i still own my app", "own"],
  ["/appvault", "im 16 can i sell my game here", "age"],
  ["/appvault", "im 14 can i buy an app", "age"],
  ["/appvault", "can i quit my monthly plan", "subscription"],
  ["/appvault", "how do i get my link again", "resend"],
];

test("1.36.0: the R14 reviewer's misses and off-targets each get the right built-in answer, with no key", () => {
  const pages = {};
  for (const [pathname, q, topic, lead] of R14_ASKED) {
    const page = pages[pathname] || (pages[pathname] = asks(pathname, R13_FACTS, NO_PROJECTS));
    assert.equal(page.config.topicOf(q), topic, `${pathname}: "${q}"`);
    assert.match(page.say(q), lead, `${pathname}: "${q}"`);
  }
});

test("1.36.0: 60 more new wordings get the right built-in answer on each page, Genesis Pro and Pitch Review on and off", () => {
  assert.equal(R14_MORE.length, 60);
  for (const pathname of ["/", "/genesis", "/orbyt", "/appvault"]) assert.equal(R14_MORE.filter((r) => r[0] === pathname).length, 15, pathname);
  // None of them is one of the earlier tables' wordings.
  const before = new Set([...R13_ASKED, ...R13_MORE, ...ASKED, ...ASKED_TOO, ...R14_ASKED].map((r) => `${r[0]} ${r[1].toLowerCase()}`));
  for (const [pathname, q] of R14_MORE) assert.ok(!before.has(`${pathname} ${q.toLowerCase()}`), q);
  for (const data of [R13_FACTS, FACTS[0]]) {
    const pages = {};
    for (const [pathname, q, want] of R14_MORE) {
      const page = pages[pathname] || (pages[pathname] = asks(pathname, data, NO_PROJECTS));
      assert.ok(page.say(q).length > 40, `${pathname}: "${q}" got no answer`);
      assert.equal(page.config.topicOf(q), want, `${pathname}: "${q}"`);
    }
  }
});

test("1.36.0: every answer with a yes or no lead reads the question, both ways", () => {
  const home = asks("/", R13_FACTS, NO_PROJECTS);
  const g = asks("/genesis", R13_FACTS, NO_PROJECTS);
  const orbyt = asks("/orbyt", R13_FACTS, NO_PROJECTS);
  const vault = asks("/appvault", R13_FACTS, NO_PROJECTS);
  const cases = [
    // [page, question, lead]
    [g, "is my idea private", YES_IDEA], [g, "is my idea safe", YES_IDEA], [g, "will my idea stay mine", YES_IDEA],
    [g, "is it secure", YES_IDEA],
    [g, "will you steal my idea?", NO_IDEA], [g, "can you see my idea", NO_IDEA], [g, "do you read my ideas", NO_IDEA],
    [g, "can you share my idea with anyone", NO_IDEA], [g, "will mtrx sell my idea", NO_IDEA],
    [g, "is my idea safe here or can you see it", /^\*\*Your idea is 100% yours, and MTRX Horizyn never sees it\.\*\*/],
    [g, "who owns my idea", /^\*\*Your idea is 100% yours/],
    [g, "is genesis free", /^\*\*Yes, Genesis is free:\*\*/], [g, "does genesis cost money", /^\*\*No, Genesis costs nothing:\*\*/],
    [home, "is genesis really free", /^\*\*Yes, Genesis is free:\*\*/], [home, "does genesis cost anything at all", /^\*\*No, Genesis costs nothing:\*\*/],
    [g, "can i skip steps", /^\*\*Yes: hide any step/], [g, "do i have to do all the steps", /^\*\*No: hide any step/],
    [g, "can i add my own step", /^\*\*Yes: add your own steps\.\*\*/],
    [home, "Is Orbyt free?", /^\*\*Yes: Orbyt is free, and takes no cut\.\*\*/], [home, "does Orbyt take a cut?", /^\*\*No: Orbyt takes no cut\.\*\*/],
    [orbyt, "do i keep 100% of my idea", /^\*\*Yes: you keep 100%\. Orbyt takes no cut\.\*\*/], [orbyt, "do you take a commission", /^\*\*No: Orbyt takes no cut\.\*\*/],
    [home, "do you take equity", /^\*\*No\. MTRX Horizyn never takes equity/], [home, "do i keep all my equity if i use your stuff", /^\*\*Yes: you keep all of it\./],
    [orbyt, "does mtrx want any equity", /^\*\*No\. MTRX Horizyn never takes equity/],
    [home, "is my data safe", /^\*\*Yes, MTRX Horizyn keeps very little:\*\*/], [home, "is my data private here", /^\*\*Yes, MTRX Horizyn keeps very little:\*\*/],
    [home, "do you sell my data", /^\*\*No\. MTRX Horizyn never sells or shares your data/], [home, "do you use cookies", /^\*\*No\. MTRX Horizyn never sells/],
    [home, "do you keep my data", /^\*\*MTRX Horizyn keeps very little:\*\*/],
    [orbyt, "is my email private", /^\*\*Yes: your email stays private\.\*\*/], [orbyt, "is my email visible to investors", /^\*\*No: your email is never shown on Orbyt\.\*\*/],
    [orbyt, "do you check investors", /^\*\*No: MTRX Horizyn doesn't check who investors are\.\*\*/],
    [orbyt, "are investors verified", /^\*\*No: MTRX Horizyn doesn't check who investors are\.\*\*/],
    [orbyt, "can i sell shares in my company here", /^\*\*No: nothing on Orbyt is an offer of shares\*\*/],
    [vault, "can I sell a subscription", /^\*\*Yes: a price can be monthly\.\*\*/], [vault, "do i have to charge monthly", /^\*\*No: a price can be free, one-time or monthly\.\*\*/],
    [vault, "how does a monthly price work", /^\*\*A price can be monthly\.\*\*/],
    [vault, "can i cancel my subscription", /^\*\*Yes: cancel any time in My AppVault\*\*/], [vault, "can i quit my monthly plan", /^\*\*Yes: cancel any time in My AppVault\*\*/],
    [vault, "how do i unsubscribe from an app", /^\*\*Cancel it any time in My AppVault\*\*/], [vault, "i want to end my subscription", /^\*\*Cancel it any time in My AppVault\*\*/],
    [vault, "who owns my app", /^\*\*You do: your app stays 100% yours\.\*\*/], [vault, "does mtrx own my app after i list it", /^\*\*No: your app stays 100% yours\.\*\*/],
    [vault, "do i still own my app", /^\*\*Yes: your app stays 100% yours\.\*\*/],
    [vault, "im 16 can i sell my game here", /^\*\*No: sellers must be 18 or over\.\*\*/], [vault, "im 14 can i buy an app", /^\*\*Yes, with a parent or guardian's permission\.\*\*/],
    [vault, "im 19 can i sell here", /^\*\*Yes: at 19, you can buy and sell here\.\*\*/],
    [vault, "can i sell a game", /^\*\*Yes, if it's a finished app that's yours to sell\*\*/], [vault, "how do i sell my app", /^\*\*Use Sell your app on this page\*\*/],
  ];
  for (const [page, q, lead] of cases) assert.match(page.say(q), lead, q);
  // Genesis Pro off: no Pro to compare, and no price.
  const plain = asks("/genesis", { apps: APPS }, NO_PROJECTS).say("whats the difference between free and pro");
  assert.match(plain, /^\*\*Genesis is free, and there's no Pro to buy right now/);
  assert.doesNotMatch(plain, /\$/);
  // The steps are counted from Genesis's own checklist when the page has it.
  const store = fs.readFileSync(path.join(__dirname, "..", "..", "static", "js", "genesis-store.js"), "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(store, sandbox);
  const S = sandbox.window.GenesisStore;
  assert.equal(S.CHECKLIST.length, 19);
  assert.deepEqual(Array.from(S.STAGES, (st) => S.CHECKLIST.filter((i) => i.stage === st.key).length), [3, 5, 6, 5]);
  // Without the dog, the example is the plain one.
  assert.match(g.say("should i build it first or ask people"), /how do they deal with it now/);
  // The apps' words are the catalog's own (the home page's), and the long line when it's given.
  const longer = JSON.parse(APPS).map((a) => (a.key === "omniarmor" ? { ...a, long: "It counts the days to each deadline." } : a));
  assert.match(asks("/", { ...R13_FACTS, apps: JSON.stringify(longer) }, NO_PROJECTS).say("what is omniarmor for"),
    /^\*\*OmniArmor\.ai:\*\* Compliance checklists\. It counts the days to each deadline\. It's still in development\./);
  assert.match(home.say("why is there a kids app here?"), /\[CyberLogix AI\]\(\/#learn-cyberlogix\), fridge alarms that call you, and \[OmniArmor\.ai\]\(\/#learn-omniarmor\), compliance checklists\./);
});

test("1.36.0: one missing letter in a few short topic words only ('acess', 'stps'), never real words into others", () => {
  assert.equal(asks("/", R13_FACTS, NO_PROJECTS).config.topicOf("how do i get early acess"), "early");
  assert.equal(asks("/genesis", R13_FACTS, NO_PROJECTS).config.topicOf("how many stps"), "steps");
  // "rice", "step", "park", "sips" are words, and stay themselves.
  for (const q of ["how do i cook rice", "one step at a time", "where can i park", "sips of tea"]) {
    assert.equal(asks("/genesis", R13_FACTS, NO_PROJECTS).say(q), "", q);
  }
  // Still nothing built in for what these pages can't answer.
  for (const pathname of ["/", "/genesis", "/orbyt", "/appvault"]) {
    const page = asks(pathname, R13_FACTS, NO_PROJECTS);
    // A share price isn't something this site has: said plainly, whichever button "price" reaches.
    assert.match(page.say("what's your share price"), /^\*\*I can't give you a share price\.\*\* Nothing on this site is an offer of shares/, pathname);
    for (const q of ["whats the weather like today", "who won the world cup", "whats the capital of france",
      "do you have a discount code", "can you write the code for my app", "what's a good name for a dog", "how do i fix my bike"]) {
      if (pathname === "/orbyt" && q === "can you write the code for my app") continue; // Orbyt's "Can you build my app?" answer
      assert.equal(page.say(q), "", `${pathname}: ${q}`);
    }
  }
});
