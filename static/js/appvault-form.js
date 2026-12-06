// AppVault: the form rules, with nothing about the page in it.
//
// The same checks the server makes (horizon/appvault.py), so a builder or a
// buyer hears about a mistake before anything is sent; the server checks
// everything again. The fee's percent is never written here: the page reads
// it from the server's one constant (data-fee) and passes it in. The same
// file runs in Node for the tests (module.exports) and in the page
// (window.AppVaultForm).
(function (root) {
  "use strict";

  const LIMITS = { name: 60, line: 140, description: 3000, web: 300, support: 254, builder: 60, email: 254,
    version: 20 };
  const CATEGORIES = ["productivity", "education", "games", "business", "creative", "developer", "utilities",
    "health", "other"];
  const PLATFORMS = ["web", "windows", "mac", "linux", "android", "ios"];
  const PRICE_TYPES = ["free", "once", "monthly"];
  const CURRENCIES = ["usd", "gbp", "eur", "cad", "aud"];
  const EXTENSIONS = ["zip", "dmg", "pkg", "exe", "msi", "apk", "appimage", "deb", "rpm", "tar.gz"];
  const MIN_CENTS = 100;
  const MAX_CENTS = 100000;
  const LABELS = { name: "the app's name", line: "the one-line description", description: "the description",
    web: "the web-app link", support: "the support link or email", builder: "your display name",
    email: "your email" };
  const TEXT = ["name", "line", "description", "builder"];
  const EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
  const EMAIL_ANYWHERE = /[\w.+-]+@[\w-]+(\.[\w-]+)+/;
  const HOST = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  const TRAP = "website";

  const ADULT = "You need to be 18 or over to sell on AppVault.";
  const OWN = "Please tick to confirm this app is yours to sell.";
  const CLEAN = "Please tick to confirm the app has no malware and no stolen code.";
  const BUYER_ADULT = "Please tick to confirm you're 18 or over, or that a parent or guardian has said yes.";
  const BAD_LINK = "The link must be a full https:// address, such as https://example.com.";
  const BAD_SUPPORT = "Support must be a full https:// address or an email address.";
  const BAD_EMAIL = "That email address doesn't look right. Please check it.";
  const NO_EMAIL_IN_TEXT = "Please leave email addresses out of the public text. Buyers reach you through the "
    + "support link or email, which only buyers see if it's an email.";
  const SELLING_CLOSED = "Selling isn't open yet. Check back soon.";

  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const tidy = (v, multi) => (multi ? str(v).replace(/[ \t\u00a0]+/g, " ") : str(v).split(/\s+/).join(" "));

  // "" for no link, else whether it's a plain https address to a named host.
  function httpsOk(value, limit) {
    const v = str(value);
    if (!v) return true;
    if (v.length > limit || /[\s<>"'\\`]/.test(v) || /[^\x21-\x7e]/.test(v)) return false;
    let url;
    try { url = new URL(v); } catch (_) { return false; }
    if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
    const authority = v.slice(8).split(/[/?#]/)[0];
    if (authority.includes("@") || authority.includes(":")) return false;
    return HOST.test(url.hostname.toLowerCase());
  }

  function supportOk(value) {
    const v = str(value);
    if (v.includes("@") && !v.includes("://")) return v.length <= LIMITS.support && EMAIL.test(v);
    return httpsOk(v, LIMITS.support);
  }

  // "4.99" -> 499; null if it isn't a plain amount.
  function parseAmount(value) {
    const m = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(str(String(value === undefined || value === null ? "" : value)));
    if (!m) return null;
    return Number(m[1]) * 100 + Number(((m[2] || "") + "00").slice(0, 2));
  }

  // The fee on a price, as the server works it out: `percent` of the
  // cents, to the nearest cent, half a cent rounding up.
  function feeCents(cents, percent) {
    if (!Number.isInteger(cents) || cents <= 0 || !Number.isInteger(percent) || percent <= 0) return 0;
    return Math.min(cents, Math.floor((cents * percent + 50) / 100));
  }

  function money(cents, currency) {
    const symbol = { usd: "$", gbp: "£", eur: "€", cad: "CA$", aud: "A$" }[currency] || "";
    const amount = (cents / 100).toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return symbol ? symbol + amount : `${amount} ${String(currency || "").toUpperCase()}`;
  }

  // "On a $4.99 sale: AppVault takes $0.25, you get $4.74 before Stripe's
  // card fees." for the sell form, or "" for a free app or a bad amount.
  function feeLine(priceType, amount, currency, percent) {
    if (priceType === "free") return "";
    const cents = parseAmount(amount);
    if (cents === null || cents < MIN_CENTS || cents > MAX_CENTS) return "";
    const fee = feeCents(cents, percent);
    const when = priceType === "monthly" ? "each month" : "on each sale";
    return `${when[0].toUpperCase()}${when.slice(1)} of ${money(cents, currency)}: AppVault takes `
      + `${money(fee, currency)} (${percent}%), and you get ${money(cents - fee, currency)} before Stripe's card fees.`;
  }

  // What the sell form (and the manage page's edit form) sends.
  function listingBody(values) {
    const out = {};
    for (const f of TEXT) out[f] = str(values[f]);
    out.category = typeof values.category === "string" ? values.category : "";
    out.platforms = Array.isArray(values.platforms) ? values.platforms.filter((v) => typeof v === "string") : [];
    out.price_type = typeof values.price_type === "string" ? values.price_type : "";
    out.amount = out.price_type === "free" ? "" : str(values.amount);
    out.currency = typeof values.currency === "string" ? values.currency : "usd";
    out.web = str(values.web);
    out.support = str(values.support);
    out.email = str(values.email);
    out.adult = values.adult === true;
    out.own = values.own === true;
    out.clean = values.clean === true;
    out[TRAP] = typeof values[TRAP] === "string" ? values[TRAP] : "";
    return out;
  }

  // Every mistake in a listing, as { field: why }. `edit`: the manage page,
  // which has no email field or ticks. `selling`: whether paid apps are open.
  function problems(values, edit = false, selling = true) {
    const b = listingBody(values);
    const errors = {};
    for (const f of TEXT) {
      const v = tidy(b[f], f === "description");
      if (!v) errors[f] = `Please fill in ${LABELS[f]}.`;
      else if (v.length > LIMITS[f]) errors[f] = `Please keep ${LABELS[f]} to ${LIMITS[f].toLocaleString("en")} characters.`;
      else if (EMAIL_ANYWHERE.test(v)) errors[f] = NO_EMAIL_IN_TEXT;
      else if (f !== "description" && v.includes("://")) errors[f] = `Please leave links out of ${LABELS[f]}.`;
    }
    if (!CATEGORIES.includes(b.category)) errors.category = "Choose a category.";
    if (!b.platforms.length || b.platforms.some((v) => !PLATFORMS.includes(v)))
      errors.platforms = "Choose at least one platform it runs on.";
    if (!PRICE_TYPES.includes(b.price_type)) errors.price_type = "Choose free, one-time or monthly.";
    else if (b.price_type !== "free") {
      if (!selling) errors.price_type = SELLING_CLOSED;
      const cents = parseAmount(b.amount);
      if (cents === null || cents < MIN_CENTS || cents > MAX_CENTS)
        errors.amount = `Please give a price from ${money(MIN_CENTS, b.currency)} to ${money(MAX_CENTS, b.currency)}, such as 4.99.`;
    }
    if (!CURRENCIES.includes(b.currency)) errors.currency = "Choose a currency from the list.";
    if (!httpsOk(b.web, LIMITS.web)) errors.web = BAD_LINK;
    if (!supportOk(b.support)) errors.support = BAD_SUPPORT;
    if (!edit) {
      if (!b.email) errors.email = "Please fill in your email.";
      else if (!EMAIL.test(b.email) || b.email.length > LIMITS.email) errors.email = BAD_EMAIL;
      if (!b.adult) errors.adult = ADULT;
      if (!b.own) errors.own = OWN;
      if (!b.clean) errors.clean = CLEAN;
    }
    return errors;
  }

  function emailOk(value) {
    const v = str(value);
    return Boolean(v) && v.length <= LIMITS.email && EMAIL.test(v);
  }

  // The allowed extension of a file's name, or null.
  function extension(name) {
    const lower = str(name).toLowerCase();
    if (lower.endsWith(".tar.gz")) return "tar.gz";
    const ext = lower.includes(".") ? lower.slice(lower.lastIndexOf(".") + 1) : "";
    return ext && ext !== "tar.gz" && EXTENSIONS.includes(ext) ? ext : null;
  }

  function versionOk(value) {
    return /^[0-9A-Za-z][0-9A-Za-z._-]{0,19}$/.test(str(value));
  }

  // A manage or My AppVault link's "#id.token" (never sent to a server as
  // part of an address), or null.
  function readHash(hash) {
    const m = /^#?([A-Za-z0-9_-]{8,24})\.([A-Za-z0-9_-]{30,64})$/.exec(String(hash || ""));
    return m ? { id: m[1], token: m[2] } : null;
  }

  // "#a-<id>": one app's details.
  function readApp(hash) {
    const m = /^#a-([A-Za-z0-9_-]{8,24})$/.exec(String(hash || ""));
    return m ? m[1] : null;
  }

  // Whether a card ({ name, line, category, platforms: [], price_type })
  // shows under the search and filters.
  function matches(card, filter) {
    const q = str(filter.q).toLowerCase();
    if (q && !`${card.name || ""} ${card.line || ""} ${card.builder || ""}`.toLowerCase().includes(q)) return false;
    if (filter.category && card.category !== filter.category) return false;
    if (filter.platform && !(card.platforms || []).includes(filter.platform)) return false;
    if (filter.price && card.price_type !== filter.price) return false;
    return true;
  }

  // 1.34.0: the sell form's fields from a Genesis project ("Built it? Sell it
  // on AppVault"): its name, its pitch as the one line, and who it's for to
  // start the description. Only these words, cut to the form's limits; the
  // notes and checklist are never used.
  function fromGenesis(project) {
    const take = (v, n) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
    const p = project || {};
    const audience = take(p.audience, 200);
    return { name: take(p.name, LIMITS.name), line: take(p.pitch, LIMITS.line),
      description: audience ? `Who it's for: ${audience}.`.slice(0, LIMITS.description) : "" };
  }

  // 1.36.0: a licence key in its groups, each ending with its dash
  // ("AV-", "ABCD-", …, "WXYZ"), so the page can keep a group whole and
  // break a long key only after a dash.
  function keyGroups(key) {
    return String(key || "").match(/[^-]+-?|-/g) || [];
  }

  // 1.36.0: put the key in an element as its groups, with a break chance
  // (<wbr>) after each dash. Its text is still exactly the key.
  function showKey(node, key) {
    const doc = node.ownerDocument;
    const parts = [];
    keyGroups(key).forEach((g, i) => {
      if (i) parts.push(doc.createElement("wbr"));
      const span = doc.createElement("span");
      span.className = "av-kg";
      span.textContent = g;
      parts.push(span);
    });
    node.replaceChildren(...parts);
  }

  // 1.36.0: copy a key, or select it where the browser won't copy. Says
  // whether it copied.
  async function copyKey(node) {
    const key = node.textContent;
    try { await navigator.clipboard.writeText(key); return true; } catch (_) { /* select it instead */ }
    try {
      const range = document.createRange();
      range.selectNodeContents(node);
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(range);
    } catch (_) { /* nothing more to do */ }
    return false;
  }

  const api = { LIMITS, CATEGORIES, PLATFORMS, PRICE_TYPES, CURRENCIES, EXTENSIONS, MIN_CENTS, MAX_CENTS, TRAP,
    ADULT, OWN, CLEAN, BUYER_ADULT, BAD_EMAIL, httpsOk, supportOk, parseAmount, feeCents, money, feeLine,
    listingBody, problems, emailOk, extension, versionOk, readHash, readApp, matches, fromGenesis,
    keyGroups, showKey, copyKey };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.AppVaultForm = api;
})(typeof window !== "undefined" ? window : globalThis);
