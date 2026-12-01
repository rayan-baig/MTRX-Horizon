// The Orbyt showcase: the form rules, with nothing about the page in it.
//
// The same checks the server makes (horizon/showcase.py), so a builder or
// a visitor hears about a mistake before anything is sent; the server checks
// everything again. Also what a Genesis project fills in, and how the manage
// link's "#id.token" is read. The same file runs in Node for the tests
// (module.exports) and in the page (window.ShowcaseForm).
(function (root) {
  "use strict";

  const LIMITS = { name: 60, line: 140, audience: 120, description: 1200, link: 200, builder: 60, email: 254,
    contact_name: 80, organisation: 120, message: 3000 };
  const STAGES = ["idea", "prototype", "launched"];
  const LOOKING = ["investors", "cofounder", "partners", "feedback"];
  const ROLES = ["investor", "partner", "other"];
  const LABELS = { name: "the project's name", line: "the one-line pitch", audience: "who it's for",
    description: "the short description", link: "the link", builder: "your display name", email: "your email",
    contact_name: "your name", organisation: "your organisation", message: "your message" };
  const TEXT = ["name", "line", "audience", "description", "builder"];
  const EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  const EMAIL_ANYWHERE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  const HOST = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  const TRAP = "website";

  const ADULT = "You need to be 18 or over to publish a listing, because investors and strangers can contact you. "
    + "If you're under 18, ask a parent or guardian to publish it for you.";
  const RIGHTS = "Please tick to confirm this is your own idea and you have the right to share it.";
  const PUBLIC_OK = "Please tick to confirm you haven't included anything confidential: listings are public.";
  const BAD_LINK = "The link must be a full https:// address, such as https://example.com.";
  const NO_EMAIL_IN_TEXT = "Please leave email addresses out of the public text. People reach you through the "
    + "Contact the builder form, which never shows your email.";

  const str = (v) => (typeof v === "string" ? v.trim() : "");
  // The way the server counts a field's length: tidied spaces, one line
  // (the description keeps its line breaks).
  const tidy = (v, multi) => (multi ? str(v).replace(/[ \t\u00a0]+/g, " ") : str(v).split(/\s+/).join(" "));

  // "" for no link, else whether it's a plain https address to a named host.
  function linkOk(value) {
    const v = str(value);
    if (!v) return true;
    if (v.length > LIMITS.link || /[\s<>"'\\`]/.test(v) || /[^\x21-\x7e]/.test(v)) return false;
    let url;
    try { url = new URL(v); } catch (_) { return false; }
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const authority = v.slice(8).split(/[/?#]/)[0];
    if (authority.includes("@") || authority.includes(":")) return false;
    return HOST.test(url.hostname.toLowerCase());
  }

  // What the publish form sends: its own fields only, plus the hidden one.
  function listingBody(values) {
    const out = {};
    for (const f of TEXT) out[f] = str(values[f]);
    out.stage = typeof values.stage === "string" ? values.stage : "";
    out.looking = Array.isArray(values.looking) ? values.looking.filter((v) => typeof v === "string") : [];
    out.link = str(values.link);
    out.email = str(values.email);
    out.adult = values.adult === true;
    out.rights = values.rights === true;
    out.public_ok = values.public_ok === true;
    out[TRAP] = typeof values[TRAP] === "string" ? values[TRAP] : "";
    return out;
  }

  // Every mistake in a listing, as { field: why }. `edit`: the manage page,
  // which has no email field or ticks.
  function problems(values, edit = false) {
    const b = listingBody(values);
    const errors = {};
    for (const f of TEXT) {
      const v = tidy(b[f], f === "description");
      if (!v) errors[f] = `Please fill in ${LABELS[f]}.`;
      else if (v.length > LIMITS[f]) errors[f] = `Please keep ${LABELS[f]} to ${LIMITS[f].toLocaleString("en")} characters.`;
      else if (EMAIL_ANYWHERE.test(v)) errors[f] = NO_EMAIL_IN_TEXT;
    }
    if (!STAGES.includes(b.stage)) errors.stage = "Choose the stage: idea, prototype or launched.";
    if (!b.looking.length || b.looking.some((v) => !LOOKING.includes(v)))
      errors.looking = "Choose what you're looking for: investors, a co-founder, partners or feedback.";
    if (!linkOk(b.link)) errors.link = b.link.length > LIMITS.link
      ? `Please keep ${LABELS.link} to ${LIMITS.link} characters.` : BAD_LINK;
    if (!edit) {
      if (!b.email) errors.email = "Please fill in your email.";
      else if (!EMAIL.test(b.email) || b.email.length > LIMITS.email) errors.email = "That email address doesn't look right. Please check it.";
      if (!b.adult) errors.adult = ADULT;
      if (!b.rights) errors.rights = RIGHTS;
      if (!b.public_ok) errors.public_ok = PUBLIC_OK;
    }
    return errors;
  }

  // What "Contact the builder" sends.
  function contactBody(listing, values) {
    return { listing: typeof listing === "string" ? listing : "", name: str(values.name),
      organisation: str(values.organisation), email: str(values.email),
      role: typeof values.role === "string" ? values.role : "", message: str(values.message),
      [TRAP]: typeof values[TRAP] === "string" ? values[TRAP] : "" };
  }

  function contactProblems(values) {
    const b = contactBody("", values);
    const errors = {};
    if (!b.name) errors.name = "Please fill in your name.";
    else if (tidy(b.name).length > LIMITS.contact_name) errors.name = `Please keep your name to ${LIMITS.contact_name} characters.`;
    if (tidy(b.organisation).length > LIMITS.organisation) errors.organisation = `Please keep your organisation to ${LIMITS.organisation} characters.`;
    if (!b.email) errors.email = "Please fill in your email.";
    else if (!EMAIL.test(b.email) || b.email.length > LIMITS.email) errors.email = "That email address doesn't look right. Please check it.";
    if (!ROLES.includes(b.role)) errors.role = "Choose whether you're an investor, a partner or other.";
    if (!b.message) errors.message = "Please fill in your message.";
    else if (tidy(b.message, true).length > LIMITS.message) errors.message = `Please keep your message to ${LIMITS.message.toLocaleString("en")} characters.`;
    return errors;
  }

  // A Genesis project's stage as a listing's: Spark and Plan are an idea,
  // Build and Launch a prototype, and a launched project is launched.
  function stageFromGenesis(project) {
    if (!project) return "";
    if (project.launched || (project.progress && project.progress.launched)) return "launched";
    if (project.stage === "build" || project.stage === "launch") return "prototype";
    if (project.stage === "spark" || project.stage === "plan") return "idea";
    return "";
  }

  // The listing fields a Genesis project fills in. Genesis keeps the same
  // limits for these, so nothing is cut; the notes and checklist are never used.
  function fromGenesis(project) {
    const take = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
    return {
      name: take(project && project.name, LIMITS.name),
      line: take(project && project.pitch, LIMITS.line),
      audience: take(project && project.audience, LIMITS.audience),
      stage: stageFromGenesis(project),
    };
  }

  // The manage link's "#id.token" (never sent to a server as part of an
  // address), or null.
  function readManageHash(hash) {
    const m = /^#?([A-Za-z0-9_-]{8,24})\.([A-Za-z0-9_-]{30,64})$/.exec(String(hash || ""));
    return m ? { id: m[1], token: m[2] } : null;
  }

  // Whether a card ({ stage, looking: [] }) shows under the filters.
  function matches(card, filter) {
    return (!filter.looking || card.looking.includes(filter.looking)) && (!filter.stage || card.stage === filter.stage);
  }

  const api = { LIMITS, STAGES, LOOKING, ROLES, TRAP, ADULT, RIGHTS, PUBLIC_OK, linkOk, listingBody, problems,
    contactBody, contactProblems, stageFromGenesis, fromGenesis, readManageHash, matches };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ShowcaseForm = api;
})(typeof window !== "undefined" ? window : globalThis);
