// Pilot's word lists per answer (1.42.0), built from the answers themselves.
//
// Each built-in answer of static/js/pilot-mtrx.js gets the words that point
// to it: the key words of its own text and of its chooser button, and the
// words of the tuning questions written for it (tests/js/pilot-bench:
// tune*.txt and review*.txt, never the held-out sets), as simple stems. The
// lists are written into pilot-mtrx.js between the <pilot-words> markers,
// where Pilot uses them when its rules find nothing (WORDS, wordsPick).
//
//   node tools/pilot_words.js          rewrite the block
//   node tools/pilot_words.js --check  exit 1 if the block is out of date
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const FILE = path.join(ROOT, "static/js/pilot-mtrx.js");
const BENCH = path.join(ROOT, "tests/js/pilot-bench");
const START = "  // <pilot-words>";
const END = "  // </pilot-words>";

const source = fs.readFileSync(FILE, "utf8");
const G = require(path.join(BENCH, "grade.js"));

// Pilot on one page, with its own words read the way it reads them (stemsOf)
// and its answers listed: the file run as the bench runs it, with a hook added.
function inside(pathname) {
  const hooked = source.replace(/\}\)\(\);\s*$/, "window.__words = { ids: () => answerIds(), text: (id) => answerText(id), stems: (t) => stemsOf(readText(t)), label: (id) => choiceLabel(id) };\n})();");
  if (hooked === source) throw new Error("no end of file to hook");
  const panel = fs.readFileSync(path.join(ROOT, "static/pilot/pilot-panel.js"), "utf8");
  const store = fs.readFileSync(path.join(ROOT, "static/js/genesis-store.js"), "utf8");
  const ps = { window: {}, document: {}, URL };
  vm.runInNewContext(panel, ps);
  // The same example idea and day's spark every run, so the lists come out the same.
  const ss = vm.createContext({ window: {} });
  vm.runInContext("Math.random = () => 0; Date.now = () => 0;", ss);
  vm.runInContext(store, ss);
  const window = { Pilot: { mount: () => {}, ready: () => false }, location: { pathname, origin: "https://mtrx.example" }, GenesisStore: ss.window.GenesisStore };
  // No project in this browser: an answer's own words, not a project's name.
  if (pathname === "/genesis") window.GenesisBridge = { mine: () => [], nextOf: () => null, screen: () => ({}), spark: () => null };
  const document = { getElementById: () => ({ dataset: G.FACTS }), title: "", querySelectorAll: () => [] };
  const ps2 = vm.createContext({ window, document, URL });
  vm.runInContext("Math.random = () => 0; Date.now = () => 0;", ps2);
  vm.runInContext(hooked, ps2);
  return window.__words;
}

const PAGES = ["/", "/genesis", "/orbyt", "/appvault"];
const fromText = new Map(); // id -> Map(stem -> count)
const fromAsked = new Map();
const bump = (map, id, stems, n = 1) => {
  if (!map.has(id)) map.set(id, new Map());
  const m = map.get(id);
  for (const s of new Set(stems)) m.set(s, (m.get(s) || 0) + n);
};
const files = fs.readdirSync(BENCH).filter((f) => /^(tune\d*|review\d+)\.txt$/.test(f)).map((f) => f.replace(/\.txt$/, ""));
for (const pathname of PAGES) {
  const w = inside(pathname);
  const ids = w.ids();
  const texts = new Map(ids.map((id) => [id, w.text(id)]));
  for (const id of ids) bump(fromText, id, w.stems(`${texts.get(id)} ${w.label(id)} ${w.label(id)}`));
  for (const file of files) {
    for (const item of G.parse(file)) {
      if (item.page !== pathname || item.want === "-") continue;
      // The first thing it asks for: each answer whose words it is.
      const want = item.want.split(" & ")[0].split("|").filter((t) => t.startsWith("$") || G.TAGS[t]).join("|");
      if (!want) continue;
      // The answers it opens with (its first paragraph), or else the one answer that has it at all.
      // Its first sentence, else its first paragraph, else the one answer that has it at all.
      const has = (cut) => ids.filter((id) => texts.get(id) && G.fits(cut(texts.get(id)), want));
      const lead = has((x) => x.split("\n\n")[0].split(/(?<=[.!?:])(\*\*)? /)[0]);
      const first = has((x) => x.split("\n\n")[0]);
      const any = has((x) => x);
      for (const id of lead.length ? lead : first.length ? first : any.length === 1 ? any : []) bump(fromAsked, id, w.stems(item.q));
    }
  }
}
// The words of an answer: the words of two or more of its questions (said
// twice as strongly), then words of one of them and of its own text, most
// telling first (fewest answers have them): at most 50, so a long answer
// doesn't reach everything.
const df = new Map();
for (const m of [...fromText.values(), ...fromAsked.values()]) for (const s of m.keys()) df.set(s, (df.get(s) || 0) + 1);
const ids = [...new Set([...fromText.keys(), ...fromAsked.keys()])].sort();
const telling = (s) => 1 / (df.get(s) || 1);
const byTelling = (a, b) => telling(b) - telling(a) || (a < b ? -1 : 1);
const out = {};
for (const id of ids) {
  const asked = [...(fromAsked.get(id) || new Map()).entries()];
  const strong = asked.filter(([, n]) => n >= 2).sort((a, b) => b[1] * telling(b[0]) - a[1] * telling(a[0]) || (a[0] < b[0] ? -1 : 1)).map(([x]) => x).slice(0, 30);
  const once = asked.filter(([x, n]) => n < 2 && x.length >= 4).map(([x]) => x).sort(byTelling).slice(0, 16);
  const own = [...(fromText.get(id) || new Map()).keys()].filter((x) => !strong.includes(x) && !once.includes(x)).sort(byTelling);
  const weak = once.concat(own).slice(0, Math.max(0, 50 - strong.length));
  if (strong.length || weak.length) out[id] = [strong.join(" "), weak.join(" ")];
}
const lines = [START + " Written by tools/pilot_words.js (node tools/pilot_words.js): don't edit by hand.",
  "  // Each answer: [words of two or more questions written for it, other telling words of its questions and its own text].",
  "  const WORDS = {"];
for (const id of Object.keys(out)) lines.push(`    ${/^[a-zA-Z_]\w*$/.test(id) ? id : JSON.stringify(id)}: ${JSON.stringify(out[id])},`);
lines.push("  };", END);
const block = lines.join("\n");
const at = source.indexOf(START);
const end = source.indexOf(END);
if (at < 0 || end < 0) throw new Error("no <pilot-words> block in pilot-mtrx.js");
const next = source.slice(0, at) + block + source.slice(end + END.length);
if (process.argv.includes("--check")) {
  if (next !== source) { console.error("pilot-mtrx.js's word lists are out of date: run node tools/pilot_words.js"); process.exit(1); }
  console.log("word lists up to date");
} else {
  fs.writeFileSync(FILE, next);
  console.log(`${Object.keys(out).length} answers' words written`);
}
