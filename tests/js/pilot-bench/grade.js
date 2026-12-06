// Pilot's paraphrase benchmark (1.37.0): how well the site's own Pilot
// (static/js/pilot-mtrx.js, no AI key) answers questions worded in ways no
// test spelled out. tune.txt and heldout.txt were written together, before
// any tuning; only tune.txt was looked at while tuning (then tune2.txt and
// tune3.txt, written later, never from the held-out set; held-out was
// only ever counted, never read for its misses). Each question is
// asked as the panel asks it with no key (the site's typedGate, core
// matchTyped, then the site's typedAnswer), on its page, with the live site's facts, and graded:
//   correct        the answer is one the question wants (every part of a two-part question);
//   confident-wrong it opens with a Yes or a No that's the wrong way round,
//                  or opens with a Yes or No about something else;
//   off-target     some other answer (or any answer to an off-topic question);
//   miss           no built-in answer, for a question one exists for.
// 1.40.0: when Pilot isn't sure, it asks back ("I'm not sure which you
// mean:") with two or three of its topics as buttons (a chooser). Such a
// reply is never confident-wrong:
//   partial        a chooser whose buttons include the answer wanted (for a
//                  two-part question, every part's answer among them);
//   off-target     a chooser without it (or any chooser for an off-topic question).
// `node tests/js/pilot-bench/grade.js tune` prints the tuning set's misses.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..", "..", "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const SOURCE = read("static/js/pilot-mtrx.js");
const PANEL = read("static/pilot/pilot-panel.js");
const STORE = read("static/js/genesis-store.js");

// The live site's facts (main.pilot_facts, the founding apps from the catalog).
const APPS = JSON.stringify([
  { key: "cyberlogix", name: "CyberLogix AI", line: "Fridge and freezer alarms that call you.", open: false, url: "",
    long: "Sensors watch your fridges and freezers. If one gets too warm, it texts, then calls, then the next person, until someone answers, and every reading is kept in a sealed record." },
  { key: "omniarmor", name: "OmniArmor.ai", line: "Safety checklists that count the deadlines.", open: false, url: "",
    long: "It lists the safety checks that apply to your business, counts the days to each deadline, tells the team before anything is due, and keeps a record an inspector can be shown." },
  { key: "rankup", name: "RankUp", line: "Household chores and routines kids actually do.", open: false, url: "",
    long: "A grown-up sets the chores, one-off or every day or week, kids tap Done, and the grown-ups approve them and see what got done.",
    price: "Free for one child. Standard and Elite plans add more." },
]);
const FACTS = { apps: APPS, early: "on", appvaultFee: "5", ai: "on", freeDay: "5", freeHour: "3", pro: "on", proPrice: "$4.99",
  review: "on", reviewPrice: "$19", reviewDays: "5", reviewMode: "ai",
  // 1.38.0: the address the home page shows, RankUp's plans line (app_pages.WORDS), and what AppVault takes.
  reach: "help@mtrxhorizyn.com", appvaultFiles: "zip dmg pkg exe msi apk appimage deb rpm tar.gz", appvaultMaxMb: "200",
  appvaultMin: "1.00", appvaultMax: "1,000.00", appvaultCurrencies: "US dollars, Pounds, Euros, Canadian dollars, Australian dollars",
  showHour: "3", showDay: "6", bundlePrice: "29",
  // 1.41.0: Genesis Pro's yearly price as the page shows it (Stripe's figure), and the months it saves.
  proYearly: "on", proYear: "$49.90", proMonthsFree: "2" };

// What each answer tag looks like: a phrase only that answer has.
const TAGS = {
  story: /keeps people on top of what matters/,
  made: /made this site: a small independent/,
  ready: /\*\*Ready today:\*\*/,
  app: /\*\*(RankUp|CyberLogix AI|OmniArmor\.ai)\*\* is (still in development|open now)|^\*\*(Not yet|Yes): (RankUp|CyberLogix AI|OmniArmor\.ai) is (still in development|open now)|^\*\*(RankUp|CyberLogix AI|OmniArmor\.ai):\*\*|MTRX Horizyn makes \d apps/,
  appPrice: /price (isn't|is not) (set|out)|no price yet|isn't priced/,
  fit: /Which sounds like you\?/,
  costHome: /\*\*Free:\*\* Genesis|Genesis is free|Genesis costs nothing|nothing to pay/,
  genesisFree: /Genesis is free|Genesis costs nothing/,
  pro: /Genesis Pro\*\* is an optional extra|Genesis Pro is an optional extra|Genesis Pro \(\$[\d.]+ a month\)/,
  proVs: /Genesis is free; Genesis Pro is an optional extra/,
  proCancel: /Manage subscription/,
  privacy: /keeps very little/,
  contactUs: /Write to us in Orbyt:|a real person at MTRX Horizyn replies within 7 days/,
  account: /\*\*No account|\*\*No accounts/,
  early: /Join early access|Early access isn't open/,
  invest: /To talk about investing in MTRX Horizyn/,
  sharePrice: /share price/,
  shares: /[Nn]othing on Orbyt is an offer of shares/,
  equity: /never takes equity, shares or ownership/,
  ownIdea: /\*\*Who owns my idea\?\*\* You do/,
  appvaultText: /\*\*AppVault\*\* is where builders sell/,
  appvaultFee: /takes 5% of each AppVault sale/,
  orbytCut: /Orbyt takes no cut|Orbyt is free, and takes no cut/,
  versus: /Orbyt is free and only for showing your project/,
  homeAge: /[Aa]nyone can use this site|At \d+, you can plan your idea|you can use everything here/,
  example: /Here's one to start from/,
  startIdea: /turns an idea into a plan, one small step at a time/,
  idea: /let's turn it into a plan/,
  talkFirst: /Talk to people first/,
  pilot: /I'm \*\*Pilot\*\*, the helper/,
  greet: /^Hi! I'm \*\*Pilot\*\*/,
  summary: /This is MTRX Horizyn's home page|\*\*This is Genesis\.\*\*|\*\*This is Orbyt\*\*|\*\*This is AppVault\*\*/,
  orbytText: /\*\*Orbyt\*\* is the showcase for projects built in Genesis/,
  projects: /in this browser, most recent first|no projects in this browser yet/,
  next: /your next step is|no projects in this browser yet/,
  spark: /Today's spark:/,
  sparkWhat: /A spark is Genesis's small question/,
  steps: /\d+ small steps, in \d stages/,
  skip: /[Hh]ide any step|[Aa]dd your own steps/,
  export: /Download under Your projects/,
  deleted: /deleted project can't be brought back/,
  saved: /Your projects are saved in this browser/,
  finished: /Every step done\?/,
  askLimit: /Ask Genesis gives free AI help|Ask Genesis is switched off/,
  genesisOwn: /Your idea is (private and )?100% yours/,
  genesisSell: /sell it on AppVault/,
  genesisShow: /Show it on Orbyt, free/,
  notGenesis: /Genesis doesn't (build|write|make|draw|design)/,
  build: /doesn't build other people's ideas/,
  form: /Pick the line that sounds most like you/,
  after: /\*\*A quick check first:\*\*/,
  review: /[Aa] \*\*Pitch Review\*\* is optional feedback|A Pitch Review is an AI-written review/,
  reviewWho: /writes your Pitch Review|Pitch Review is written by/,
  reviewTime: /\*\*Usually within an hour\.\*\*|\*\*Within \d+ days? of paying\.\*\*/,
  cost: /[Ss]howing your project is free; the only paid thing|\*\*Orbyt is free:\*\*/,
  time: /Filling in a listing takes a few minutes/,
  email: /email (is never shown|stays private)/,
  edit: /Use your private manage link/,
  hide: /^\*\*Yes[^*]*\bHide\b|^\*\*(Use )?Hide it\b/,
  approved: /There's no set wait/,
  contact: /Through Contact the builder|use Contact the builder/,
  investorCheck: /doesn't check who investors are|introduces people; it doesn't check/,
  howMany: /I don't know, and there are no figures/,
  feature: /There's no featuring/,
  age: /18 or over to show a project|ask a parent or guardian to publish|you can show your project yourself/,
  safe: /how Orbyt keeps it calm/,
  howPitch: /Use Show your project on this page/,
  pitchIt: /Plan and build it in \[Genesis\]/,
  stage: /\bany stage\b|\bevery stage\b|idea, a prototype or launched/,
  sell: /Use Sell your app on this page|Use \*\*Sell your app\*\*|Yes, if it's a finished app/,
  sellSteps: /From start to finish, on AppVault/,
  avAge: /[Ss]ellers must be 18|you can buy and sell here|with a parent or guardian's permission/,
  refund: /Refunds come from the builder/,
  emailAv: /Your email is never shown on AppVault|email is never shown on AppVault|card details never reach|Card details go to Stripe/,
  monthly: /a price can be monthly|can be free, one-time or monthly|A price can be monthly/,
  cancelSub: /[Cc]ancel (it )?any time in My AppVault/,
  avOwn: /your app stays 100% yours/,
  avSafe: /Every new listing, edit and file is checked/,
  keep: /You keep 95% of each sale/,
  paid: /Sellers are paid by Stripe/,
  when: /Stripe pays you, on Stripe's own payout schedule/,
  avEdit: /Use your private manage link\*\*, emailed when you list/,
  avAccount: /No accounts on AppVault/,
  resend: /Send me my link again\*\* on AppVault|Use Send me my link again/,
  key: /\*\*A licence key\*\* comes|My AppVault is your private link|\*\*(Yes: m|M)ake a new key|A key stops working when/,
  sales: /On your private manage link:\*\* it shows your sales/,
  pay: /through Stripe/,
  payWith: /Payments go through Stripe/,
  promise: /I can.t promise that/,
  // 1.38.0 (tune4.txt, heldout2.txt).
  reach: /help@mtrxhorizyn\.com/,
  rankupPrice: /[Ff]ree for one child/,
  rankupAbout: /^\*\*[^*\n]*RankUp\b/,
  remove: /\bDelete\b[^\n]*\bfor good\b/,
  many: /as many (projects|listings)|each (project|one) (as|is|gets) its own listing|more than one (project|listing)/,
  noPay: /Orbyt is a showcase/,
  notGenesisOk: /doesn't have to come from Genesis/,
  tips: /To (get|be) noticed/,
  setPrice: /[Yy]ou (set|choose|pick) (your own|the) price/,
  fileTypes: /\.zip\b/,
  support: /^\*\*Ask the builder\b/,
  unknown: /I don't know|I can't (say|give|tell)|no figures|isn't (set|known) yet|can't promise|no way to know/,
  // 1.39.0 (tune5.txt, heldout3.txt), written before the answers they look for.
  omni: /^\*\*(Not yet: |Yes: )?OmniArmor\.ai\b/,
  cyber: /^\*\*(Not yet: |Yes: )?CyberLogix AI\b/,
  easy: /[Nn]o (special )?(tech|computer) skills|don't need to be good with computers|If you can (type|write)/,
  proRenew: /renews by itself/,
  proRefund: /[Rr]efund[^\n]*\bPro\b|\bPro\b[^\n]*[Rr]efund/,
  untick: /[Uu]ntick/,
  giveIdea: /[Tt]ry an example|[Tt]oday's spark/,
  offline: /offline|without (an? |the )?internet|no internet/i,
  public: /[Ll]istings are public/,
  // 1.41.0: "is this legit?" (who made the site), and how to write a one-line pitch.
  legit: /^\*\*MTRX Horizyn\*\* made this site/,
  pitchHelp: /A good one-line pitch says what it does/,
  fileSize: /up to 200 MB/,
  freeApp: /nothing from a free app|[Aa] free app costs you nothing|list it (as )?free/,
  currencies: /US dollars, Pounds, Euros/,
  listingFee: /[Ll]isting (an app )?is free|free to list|no (listing|monthly|yearly|sign-up) fee/,
  // 1.40.0 (tune6.txt, heldout4.txt), written before the answers they look for.
  bundle: /a month per location|bundle pricing/,
  eaConfirm: /press \*{0,2}Confirm|[Cc]heck (your )?spam|junk/,
  unsub: /[Uu]nsubscribe/,
  notOut: /still in development|isn't out|not out yet/,
  scamWarn: /asks? (you )?for money, passwords or ID|[Nn]ever (send|give|share)[^\n]*(bank|password)/,
  nickname: /display name/,
  lostLink: /[Ss]earch your (inbox|email)|every email about (it|your listing)/,
  updates: /newest approved version|latest approved version/,
  keyShare: /[Ee]ach purchase (gets|has) its own (licence )?key/,
  // 1.41.0 (tune8.txt, heldout5.txt, tune9.txt), written before the answers they look for.
  eaFree: /[Jj]oining (early access )?is free|[Ee]arly access is free|free to join/,
  bundleTerms: /terms (aren't|are not|haven't been) set/,
  noSync: /\bno live (sync|editing)\b/,
  moveOn: /move on when it feels right|(don't|do not) have to (finish|do|tick( off)?) every step/,
  proYear: /\$49\.90 a year/,
  bothShowSell: /\b(do|can do) both\b/,
  lookFilter: /\*{0,2}Looking for\*{0,2} filter/,
  finishedOnly: /AppVault is for finished apps|only finished apps|finished apps only/,
  // (tune10.txt)
  browseFree: /Orbyt is free for anyone browsing/,
  // 1.42.0 (review19.txt, review20.txt, tune13.txt, heldout6.txt), written before the answers they look for.
  pocket: /pocket[- ]money record|what each child is owed/,
  anyIdea: /\*\*Any idea\b|not only (for )?apps/,
  noInstall: /nothing to install|no install/,
  classUse: /\b([Aa] class|whole class|each pupil|each student|pupils|students)\b/,
  sparkStage: /first stage of every project/,
  avPlatforms: /[Ee]ach app (lists|says|shows) (its|the|which) platforms|platforms (it|each app) runs on/,
  myVault: /lists every app you (bought|got|have)|\*\*(Open|Use) your (private )?My AppVault/,
  proAge: /paying for Genesis Pro|Genesis Pro[^\n]*(18|grown-up|parent)/,
  threeTools: /\*\*Genesis\*\*[^\n]*\n[^\n]*\*\*Orbyt\*\*[^\n]*\n[^\n]*\*\*AppVault\*\*/,
  checkout: /goes to the builder|the builder gets|paid to the builder|straight to the builder/,
  writesCode: /doesn't write (the )?code|no code|not (the )?code/,
};

// One line of a benchmark file: {page, q, want, pol}.
function parse(file) {
  return read(path.join("tests/js/pilot-bench", `${file}.txt`)).split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => {
      const [page, q, want, pol] = l.replace(/\s*\|\s*$/, "").split(" | ").map((s) => (s || "").trim());
      return { page, q, want, pol: pol || "" };
    });
}

function panel() {
  const sandbox = { window: {}, document: {}, URL };
  vm.runInNewContext(PANEL, sandbox);
  return sandbox.window.PilotPanel;
}
const P = panel();
const storeSandbox = { window: {} };
vm.runInNewContext(STORE, storeSandbox);
const GenesisStore = storeSandbox.window.GenesisStore;

// 1.42.0: the projects and apps the reviewers' copy of the site showed (Orbyt's and AppVault's cards).
const LISTED = {
  "/orbyt": ["Kettle Club", "Paw Board", "Shelf Swap", "Shift Swap", "Garden Share"],
  "/appvault": ["Pocket Planner", "Shelf Swap Pro", "Shift Swap", "Word Ladder", "Revision Timer", "Invoice Snap"],
};
// One page's Pilot with no key: what a typed question gets, {text, choices}
// (choices: the labels of a chooser's buttons, 1.40.0; [] for an answer).
function reply(pathname) {
  let config = null;
  const projects = [{ id: "p-1", name: "Paw Board", pitch: "Lost pets", for: "Neighbours", stage: "Plan", done: "6 of 19 steps (32%)", next: "Talk to 5 people it's for" }];
  const bridge = { mine: () => projects, nextOf: () => projects[0], screen: () => ({ view: "the list of projects" }),
    spark: () => ({ prompt: "What could make a rainy day less boring?", answer: "", streak: 2, limit: 140, example: "A box of indoor missions you open one at a time when it rains." }) };
  const window = { Pilot: { mount: (c) => { config = c; }, ready: () => false }, location: { pathname, origin: "https://mtrx.example" }, GenesisStore };
  if (pathname === "/genesis") window.GenesisBridge = bridge;
  // 1.42.0: the cards on the page, as the reviewers' site had them (their names are read as names, listedNames).
  const cards = (LISTED[pathname] || []).map((n) => ({ textContent: n }));
  const document = { getElementById: () => ({ dataset: FACTS }), title: "", querySelectorAll: (sel) => (sel === ".sc-card .sc-name" ? cards : []) };
  vm.runInNewContext(SOURCE, { window, document, URL });
  const base = `https://mtrx.example${pathname}`;
  const items = P.ownPills(config.welcomePills, base).concat(P.cleanChips(config.chips(), base));
  const shape = (got) => {
    // As the panel's answerWith: words, or (1.40.0, opt-in) {text, choices}.
    const c = P.choiceOf(got);
    return c ? { text: c.text, choices: c.choices } : { text: String(got || ""), choices: [] };
  };
  return (words) => {
    // As the panel's typedHere: the app's gate first (core 1.4.3, opt-in, website 1.37.0).
    if (typeof config.typedGate === "function" && config.typedGate(words) === false) return { text: "", choices: [] };
    const m = P.matchTyped(words, items);
    if (m) return shape(m.link ? `[${m.label}](${m.link})` : typeof m.answer === "function" ? m.answer({ label: words }) : m.answer || "");
    const got = typeof config.typedAnswer === "function" ? config.typedAnswer(words) : null;
    return shape((typeof got === "function" ? got({ label: words }) : got) || "");
  };
}
// The words alone (a chooser's line and its buttons, one per line, as "- [label]").
function page(pathname) {
  const ask = reply(pathname);
  return (words) => { const r = ask(words); return r.choices.length ? `${r.text}\n\n${r.choices.map((c) => `- [${c}]`).join("\n")}` : r.text; };
}

// The Yes or No an answer opens with, or "".
const leadOf = (text) => { const m = /^\*\*(Yes|No)\b/.exec(text) || /^(Yes|No)\b/.exec(text); return m ? m[1] : ""; };
// Does the answer have one of `alts` ("a|b|$4.75")?
function fits(text, alts) {
  return alts.split("|").some((t) => {
    if (t.startsWith("$")) return text.includes(t);
    if (!TAGS[t]) throw new Error(`no tag "${t}"`);
    return TAGS[t].test(text);
  });
}
function grade(item, r, ask) {
  const text = r.text;
  const lead = leadOf(text);
  if (r.choices.length) {
    // A chooser (1.40.0): partial if its buttons hold what's wanted, else off-target.
    if (item.want === "-") return "off-target";
    const said = r.choices.map((c) => ask(c).text);
    return item.want.split(" & ").every((g) => said.some((t) => fits(t, g))) ? "partial" : "off-target";
  }
  if (item.want === "-") return text ? (lead ? "confident-wrong" : "off-target") : "correct";
  const groups = item.want.split(" & ");
  const unknownOk = groups.length === 1 && groups[0].split("|").includes("unknown");
  if (!text) return unknownOk ? "correct" : "miss";
  const ok = groups.every((g) => fits(text, g));
  if (item.pol && lead && lead !== item.pol) return "confident-wrong";
  if (ok) return "correct";
  return lead ? "confident-wrong" : "off-target";
}

const pages = new Map();
function run(file) {
  return parse(file).map((item) => {
    if (!pages.has(item.page)) pages.set(item.page, reply(item.page));
    const ask = pages.get(item.page);
    const r = ask(item.q);
    const text = r.choices.length ? `${r.text}\n\n${r.choices.map((c) => `- [${c}]`).join("\n")}` : r.text;
    return { ...item, text, choices: r.choices, verdict: grade(item, r, ask) };
  });
}
function tally(results) {
  const out = { total: results.length, correct: 0, partial: 0, "off-target": 0, miss: 0, "confident-wrong": 0 };
  for (const r of results) out[r.verdict] += 1;
  out.rate = Math.round((1000 * out.correct) / out.total) / 10;
  // Correct, or a chooser with the right topic among its buttons.
  out.reach = Math.round((1000 * (out.correct + out.partial)) / out.total) / 10;
  return out;
}

module.exports = { run, tally, parse, TAGS, leadOf, page, reply, grade, fits, FACTS };

if (require.main === module) {
  const file = process.argv[2] || "tune";
  const results = run(file);
  // The held-out sets' misses aren't printed: only their counts (they aren't tuned on).
  if (!file.startsWith("heldout") || process.argv.includes("--show")) {
    for (const r of results.filter((x) => x.verdict !== "correct")) {
      console.log(`${r.verdict.toUpperCase()} [${r.page}] ${r.q}  (want ${r.want}${r.pol ? `, ${r.pol}` : ""})\n   ${r.text.split("\n")[0].slice(0, 160) || "(no answer)"}`);
    }
  }
  console.log(file, JSON.stringify(tally(results)));
}
