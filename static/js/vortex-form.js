// Orbyt: the form rules, with nothing about the page in it.
//
// The same checks the server makes (horizon/vortex.py), so a visitor hears
// about a mistake before anything is sent; the server checks everything
// again. Also what a Genesis project fills in. The same file runs in Node
// for the tests (module.exports) and in the page (window.VortexForm).
(function (root) {
  "use strict";

  const KINDS = ["partner", "pitch", "invest", "buy"];
  const LIMITS = { name: 80, organisation: 120, email: 254, idea: 60, pitch: 140, audience: 120, message: 3000 };
  const FIELDS = {
    partner: { required: ["name", "organisation", "email", "message"], optional: [] },
    pitch: { required: ["name", "email", "idea", "pitch", "audience"], optional: ["message"] },
    invest: { required: ["name", "email", "message"], optional: ["organisation"] },
    buy: { required: ["name", "email", "message"], optional: ["organisation"] },
  };
  // The apps a visitor can choose are the released ones, which the page
  // lists (and the server checks again). Buying can also be about the whole
  // company.
  const COMPANY = "company";
  const PICKS = { partner: "Choose which app or apps the partnership is about.",
    buy: "Choose what you're interested in: the whole company, one or more apps, or both." };
  const PARTNERSHIPS = ["resell", "integrate", "refer", "refer-trade", "co-market", "other"];
  const LABELS = {
    name: "your name", organisation: "your organisation", email: "your email",
    idea: "the idea's name", pitch: "the one-line pitch", audience: "who it's for", message: "your message",
  };
  const EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  const TRAP = "website";

  const fieldsOf = (kind) => FIELDS[kind].required.concat(FIELDS[kind].optional);

  // What goes to the server: this path's fields only, plus the hidden one.
  function body(kind, values) {
    const out = { kind };
    for (const f of fieldsOf(kind)) out[f] = typeof values[f] === "string" ? values[f].trim() : "";
    if (kind in PICKS) out.apps = Array.isArray(values.apps) ? values.apps.filter((a) => typeof a === "string") : [];
    if (kind === "partner") out.partnership = typeof values.partnership === "string" ? values.partnership : "";
    out[TRAP] = typeof values[TRAP] === "string" ? values[TRAP] : "";
    return out;
  }

  // Every mistake, as { field: why }. Empty when the form can go. `choices`
  // is what the form offers to pick from: the released apps' keys, and for
  // buying the company too.
  function problems(kind, values, choices = []) {
    const errors = {};
    if (!KINDS.includes(kind)) return { kind: "Choose one of the four paths first." };
    const b = body(kind, values);
    for (const f of fieldsOf(kind)) {
      if (!b[f] && FIELDS[kind].required.includes(f)) errors[f] = `Please fill in ${LABELS[f]}.`;
      else if (b[f].length > LIMITS[f]) errors[f] = `Please keep ${LABELS[f]} to ${LIMITS[f].toLocaleString("en")} characters.`;
    }
    if (!errors.email && !EMAIL.test(b.email)) errors.email = "That email address doesn't look right. Please check it.";
    if (kind in PICKS && (!b.apps.length || b.apps.some((a) => !choices.includes(a)))) errors.apps = PICKS[kind];
    if (kind === "partner" && !PARTNERSHIPS.includes(b.partnership)) errors.partnership = "Choose the kind of partnership.";
    return errors;
  }

  // The idea fields a Genesis project fills in. Genesis keeps the same
  // limits, so nothing is cut; the notes and checklist are never used.
  function fromGenesis(project) {
    const take = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
    return {
      idea: take(project && project.name, LIMITS.idea),
      pitch: take(project && project.pitch, LIMITS.pitch),
      audience: take(project && project.audience, LIMITS.audience),
    };
  }

  // Put values into inputs ({ name: element-like with .value }). Returns
  // the names it filled.
  function fill(inputs, values) {
    const filled = [];
    for (const [name, value] of Object.entries(values)) {
      if (inputs[name] && typeof value === "string") {
        inputs[name].value = value;
        filled.push(name);
      }
    }
    return filled;
  }

  // The project Genesis handed over in this tab ("Show it on Orbyt"; the
  // showcase's publish form uses it, static/js/showcase.js), read from this
  // browser's own Genesis storage, or null.
  function handedOver(store, session, local, now) {
    const id = store.takeVortexOffer(session, now);
    if (!id) return null;
    return store.open(local).load().find((p) => p.id === id) || null;
  }

  // A path opened with choices already made, from a link on another page:
  // "#partner/cyberlogix/refer-trade" opens the Partner form with CyberLogix
  // AI picked and that kind of partnership chosen. Only the shape is checked
  // here; the page picks only apps it offers, and the server checks it all
  // again. Nothing a visitor typed is ever in an address.
  const KEY = /^[a-z0-9](?:[a-z0-9-]{0,22}[a-z0-9])?$/;
  function fromHash(hash) {
    const parts = String(hash || "").replace(/^#/, "").split("/");
    const kind = KINDS.includes(parts[0]) ? parts[0] : null;
    const out = { kind, apps: [], partnership: "" };
    if (!kind || !(kind in PICKS)) return out;
    out.apps = [...new Set((parts[1] || "").split(",").filter((a) => KEY.test(a)))].slice(0, 12);
    if (kind === "partner" && PARTNERSHIPS.includes(parts[2])) out.partnership = parts[2];
    return out;
  }

  // The reply time the page promises (above Send, and as a date in
  // nextLine on the Sent screen): 7 days.
  const REPLY_DAYS = 7;

  // The Sent screen's first line: where the reply goes. The date is said
  // once, in nextLine (1.19.0: "within 7 days" here repeated it).
  function sentLine(email) {
    return `We'll reply to ${email}, even if the answer is no.`;
  }

  // The date a reply is due by, in plain words ("Sunday 29 November"), the
  // same in every browser (no locale needed).
  const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
    "October", "November", "December"];
  function replyBy(now) {
    const d = new Date(now instanceof Date ? now.getTime() : Date.now());
    d.setDate(d.getDate() + REPLY_DAYS);
    return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  // What happens next, on the Sent screen.
  function nextLine(now) {
    return `What happens next: a real person reads your message and emails you back by ${replyBy(now)}. `
      + "If it's a yes, or we have a question, that email is where we start.";
  }

  const api = { KINDS, LIMITS, FIELDS, COMPANY, PARTNERSHIPS, TRAP, REPLY_DAYS, fieldsOf, body, problems, fromGenesis, fill, handedOver,
    fromHash, sentLine, replyBy, nextLine };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.VortexForm = api;
})(typeof window !== "undefined" ? window : globalThis);
