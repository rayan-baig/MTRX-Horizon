// The AppVault page (horizon/appvault.py): search and filters, one app's
// details at #a-<id> (a link anyone can share), Buy (Stripe Checkout on the
// builder's own account), Get it free, the sell form and "send me my link
// again". Every word a builder typed is placed with textContent.
(() => {
  const F = window.AppVaultForm;
  const $ = (id) => document.getElementById(id);
  const main = $("appvault");
  if (!main) return;
  const selling = main.dataset.selling === "1";
  const mail = main.dataset.mail === "1";
  const fee = Number.parseInt(main.dataset.fee, 10) || 0;
  const home = main.dataset.home || "/appvault";
  let apps = null;
  let current = null;

  async function post(url, body) {
    let res = null;
    let data = {};
    try {
      res = await fetch(url, { method: "POST", credentials: "omit", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    return { res, data };
  }

  const offline = "No connection. Check you're online and try again.";

  function say(form, field, text) {
    const out = form.querySelector(`[data-msg-for="${field}"]`);
    if (!out) return false;
    out.textContent = text || "";
    out.classList.toggle("bad", Boolean(text));
    return true;
  }

  function clear(form) {
    form.querySelectorAll("[data-msg-for]").forEach((out) => { out.textContent = ""; out.classList.remove("bad"); });
    const error = form.querySelector("[data-error]");
    if (error) error.textContent = "";
  }

  // A field's own control, or the first one beside its message (a group of ticks).
  function controlOf(form, field) {
    const named = form.querySelector(`[name="${field}"]`);
    if (named) return named;
    const msg = form.querySelector(`[data-msg-for="${field}"]`);
    const box = msg && msg.closest(".v-field, fieldset");
    return box ? box.querySelector("input, select, textarea") : null;
  }
  function showErrors(form, bad) {
    const fields = Object.keys(bad);
    for (const f of fields) say(form, f, bad[f]);
    // 1.38.0: the first wrong field in page order (Category and Runs on come
    // before the display name), not the first one checked, scrolled into view.
    const wrong = fields.map((f) => controlOf(form, f)).filter(Boolean)
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    if (wrong.length) {
      wrong[0].focus({ preventScroll: true });
      wrong[0].scrollIntoView({ block: "center", behavior: "instant" });
    }
    return fields.length > 0;
  }

  function refused(form, res, data, fallback) {
    const why = res ? data.error || fallback : offline;
    if (!(data.field && say(form, data.field, why))) form.querySelector("[data-error]").textContent = why;
  }

  // ------------------------------------------------------------ browse

  const cards = [...document.querySelectorAll(".av-card")];
  const filters = { q: $("av-q"), category: $("av-category"), platform: $("av-platform"), price: $("av-price") };

  // 1.36.0: on the narrowest phones the search box's hint is shorter, so
  // it isn't cut off.
  if (filters.q && window.matchMedia) {
    const long = filters.q.getAttribute("placeholder") || "";
    const narrow = window.matchMedia("(max-width: 360px)");
    const hint = () => { filters.q.placeholder = narrow.matches ? "Search apps" : long; };
    hint();
    if (narrow.addEventListener) narrow.addEventListener("change", hint);
  }

  function cardData(card) {
    return { name: card.querySelector(".sc-name").textContent, line: card.querySelector(".sc-line").textContent,
      builder: card.querySelector(".sc-by b").textContent, category: card.dataset.category,
      platforms: (card.dataset.platforms || "").split(" "), price_type: card.dataset.price };
  }

  function filter() {
    const want = { q: filters.q.value, category: filters.category.value, platform: filters.platform.value,
      price: filters.price.value };
    let shown = 0;
    for (const card of cards) {
      const ok = F.matches(cardData(card), want);
      card.hidden = !ok;
      if (ok) shown += 1;
    }
    if (cards.length) {
      $("av-count").textContent = shown === cards.length ? `${cards.length} app${cards.length === 1 ? "" : "s"}`
        : `${shown} of ${cards.length} apps`;
      $("av-none").hidden = shown > 0;
    }
  }

  for (const input of Object.values(filters)) input.addEventListener("input", filter);
  // 1.35.0: the phone's Filters button opens Category, Platform and Price,
  // and says how many are set ("Filters (2)") while they're tucked away.
  const toggle = $("av-filter-toggle");
  const more = $("av-more-filters");
  function filtersLabel() {
    if (!toggle) return;
    const set = [filters.category, filters.platform, filters.price].filter((f) => f && f.value).length;
    toggle.textContent = set ? `Filters (${set})` : "Filters";
  }
  if (toggle && more) {
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      more.classList.toggle("open", open);
    });
    for (const f of [filters.category, filters.platform, filters.price]) if (f) f.addEventListener("input", filtersLabel);
  }
  const reset = $("av-reset");
  if (reset) reset.addEventListener("click", () => {
    filters.q.value = ""; filters.category.value = ""; filters.platform.value = ""; filters.price.value = "";
    filter();
    filtersLabel();
  });
  filter();

  // ------------------------------------------------------------ one app

  async function loadApps() {
    if (apps) return apps;
    try {
      const res = await fetch("/api/appvault/apps", { credentials: "omit" });
      const data = await res.json();
      apps = Array.isArray(data.apps) ? data.apps : [];
    } catch (_) {
      apps = null;
    }
    return apps;
  }

  function li(text, href) {
    const item = document.createElement("li");
    if (href) {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = text;
      a.rel = "nofollow ugc noopener noreferrer";
      a.target = "_blank";
      item.append(a);
    } else item.textContent = text;
    return item;
  }

  function shareLink(id) {
    const base = home.startsWith("http") ? home : `${window.location.origin}${home}`;
    return `${base.replace(/\/$/, "")}${home.startsWith("http") ? "/" : ""}#a-${id}`;
  }

  function drawDetail(a) {
    current = a;
    $("av-d-name").textContent = a.name;
    const mono = $("av-d-mono");
    if (mono) { mono.textContent = a.monogram || ""; mono.className = `av-mono av-tone-${Number(a.tone) || 0}`; }
    $("av-d-price").textContent = a.price;
    $("av-d-line").textContent = a.line;
    $("av-d-meta").textContent = `${a.category_name} · ${a.platform_names.join(", ")}`;
    $("av-d-builder").textContent = a.builder;
    $("av-d-desc").textContent = a.description;
    const get = $("av-d-get");
    get.replaceChildren();
    if (a.file) get.append(li(`A download: version ${a.file.version}, .${a.file.ext}, ${a.file.size_label}`));
    if (a.has_web) {
      if (a.price_type === "free" && a.web) get.append(li("The web app, which runs on the builder's own site", a.web));
      else get.append(li("A link to the web app, on the builder's own site"));
    }
    // 1.37.0: true in every state. With the site's email off a free app
    // comes with no key (the box below says so), and nothing is emailed.
    if (a.price_type === "monthly") get.append(li("A licence key, good while your subscription is on"));
    else if (mail) get.append(li("A licence key, emailed to you with your private My AppVault link"));
    else if (a.price_type !== "free") get.append(li("A licence key with each purchase"));
    $("av-d-sha").hidden = !a.file;
    $("av-d-hash").textContent = a.file ? a.file.sha256 : "";
    const support = $("av-d-support");
    support.replaceChildren();
    if (a.support_link) {
      const link = document.createElement("a");
      link.href = a.support_link;
      link.rel = "nofollow ugc noopener noreferrer";
      link.target = "_blank";
      link.textContent = "the builder's support page";
      support.append("Help with the app comes from its builder: ", link, ".");
    } else if (a.support_email) {
      support.textContent = "Help with the app comes from its builder: their support email comes with your licence key.";
    } else support.textContent = "Help with the app comes from its builder.";
    const free = a.price_type === "free";
    $("av-d-buy").hidden = free || !selling;
    $("av-d-closed").hidden = free || selling;
    $("av-free").hidden = !free || !mail;
    // 1.36.0: no email: say what still works for this free app.
    $("av-free-off").hidden = !free || mail;
    $("av-free-off-more").textContent = a.file ? "You can still download the app here."
      : a.web ? "You can still open the web app: its link is above." : "Please check back soon.";
    $("av-free-off-download").hidden = !(free && a.file);
    $("av-free-off-download").href = free && a.file ? `${home.replace(/\/$/, "")}/get/${a.id}` : "#";
    $("av-free-download").hidden = !(free && a.file);
    $("av-free-download").href = free && a.file ? `${home.replace(/\/$/, "")}/get/${a.id}` : "#";
    $("av-buy-go").textContent = a.price_type === "monthly" ? `Subscribe: ${a.price}` : `Buy: ${a.price}`;
    // 1.36.0: the line about cancelling is only for a monthly app.
    $("av-buy-monthly").hidden = a.price_type !== "monthly";
    $("av-buy-error").textContent = "";
    $("av-buy-adult").removeAttribute("aria-invalid");
    const freeForm = $("av-free");
    clear(freeForm);
    freeForm.querySelector("[data-sent]").textContent = "";
    const link = $("av-d-link");
    link.href = `#a-${a.id}`;
    link.textContent = shareLink(a.id);
  }

  async function route() {
    const id = F.readApp(window.location.hash);
    const detail = $("av-detail");
    if (!id) {
      if (!detail.hidden) {
        detail.hidden = true;
        $("browse").hidden = false;
      }
      return;
    }
    const list = await loadApps();
    const a = list && list.find((x) => x.id === id);
    if (!a) {
      detail.hidden = true;
      $("browse").hidden = false;
      $("av-count").textContent = list ? "That app isn't on AppVault any more." : offline;
      return;
    }
    drawDetail(a);
    $("browse").hidden = true;
    detail.hidden = false;
    detail.focus({ preventScroll: true });
    detail.scrollIntoView({ block: "start" });
  }

  window.addEventListener("hashchange", route);
  $("av-back").addEventListener("click", () => {
    window.history.pushState(null, "", `${window.location.pathname}${window.location.search}#browse`);
    route();
    $("browse").scrollIntoView({ block: "start" });
  });
  route();

  $("av-buy-adult").addEventListener("change", (e) => {
    if (e.target.checked) { $("av-buy-error").textContent = ""; e.target.removeAttribute("aria-invalid"); }
  });
  $("av-buy-go").addEventListener("click", async () => {
    if (!current) return;
    const error = $("av-buy-error");
    error.textContent = "";
    // 1.35.0: the tick gets the focus, and the error is tied to it.
    const tick = $("av-buy-adult");
    if (!tick.checked) {
      error.textContent = F.BUYER_ADULT;
      tick.setAttribute("aria-invalid", "true");
      tick.focus();
      return;
    }
    tick.removeAttribute("aria-invalid");
    const button = $("av-buy-go");
    button.disabled = true;
    const { res, data } = await post("/api/appvault/checkout", { app: current.id, adult: true });
    if (res && res.ok && typeof data.url === "string" && data.url.startsWith("https://")) {
      window.location.assign(data.url);
      return;
    }
    button.disabled = false;
    error.textContent = res ? data.error || "That didn't work. Please try again." : offline;
  });

  const freeForm = $("av-free");
  freeForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!current) return;
    clear(freeForm);
    const email = freeForm.elements.namedItem("email").value;
    const adult = freeForm.elements.namedItem("adult").checked;
    const bad = {};
    if (!F.emailOk(email)) bad.email = F.BAD_EMAIL;
    if (!adult) bad.adult = F.BUYER_ADULT;
    if (showErrors(freeForm, bad)) return;
    const button = freeForm.querySelector('button[type="submit"]');
    button.disabled = true;
    const { res, data } = await post("/api/appvault/free", { app: current.id, email: email.trim(), adult,
      [F.TRAP]: freeForm.elements.namedItem(F.TRAP).value });
    button.disabled = false;
    if (res && res.ok) freeForm.querySelector("[data-sent]").textContent = data.message || "Done.";
    else refused(freeForm, res, data, "That didn't work. Please try again.");
  });

  // ------------------------------------------------------------ sell

  const sell = $("av-sell-form");
  if (sell) {
    const values = () => {
      const v = {};
      for (const n of ["name", "line", "description", "category", "amount", "currency", "web", "support", "builder",
        "email", F.TRAP]) v[n] = sell.elements.namedItem(n).value;
      const price = sell.querySelector('input[name="price_type"]:checked');
      v.price_type = price ? price.value : "";
      v.platforms = [...sell.querySelectorAll('input[name="platforms"]:checked')].map((b) => b.value);
      for (const n of ["adult", "own", "clean"]) v[n] = sell.elements.namedItem(n).checked;
      return v;
    };
    const paidFields = () => {
      const v = values();
      const paid = v.price_type !== "free";
      sell.querySelectorAll(".av-paid").forEach((el) => { el.hidden = !paid; });
      $("av-fee-line").textContent = F.feeLine(v.price_type, v.amount, v.currency, fee);
    };
    sell.addEventListener("input", (event) => {
      if (event.target.name) say(sell, event.target.name, "");
      paidFields();
    });
    sell.addEventListener("change", paidFields);
    paidFields();
    sell.addEventListener("submit", async (event) => {
      event.preventDefault();
      clear(sell);
      const v = values();
      if (showErrors(sell, F.problems(v, false, selling))) return;
      const button = sell.querySelector('button[type="submit"]');
      button.disabled = true;
      const { res, data } = await post("/api/appvault/submit", F.listingBody(v));
      button.disabled = false;
      if (res && res.ok) {
        sell.hidden = true;
        $("sell").classList.add("sc-sent-state");
        $("av-received").hidden = false;
        $("av-received").scrollIntoView({ block: "center", behavior: "instant" });
        $("av-received-line").textContent = data.message || "Received.";
        // 1.42.0: the same app was already waiting (sent twice): said so.
        const title = document.querySelector("#av-received .v-sent-title");
        if (title) title.textContent = data.duplicate ? "Already waiting." : "Received.";
        return;
      }
      refused(sell, res, data, "That didn't send. Please try again.");
    });

    // 1.34.0: arrived from Genesis's "Built it? Sell it on AppVault" with a
    // project: the form is filled in from it, for the builder to check.
    // Only its id was handed over, through this tab's sessionStorage, and
    // the project is read from this browser's own Genesis storage; or, with
    // Genesis on another address, its words come by message from the tab
    // that opened this one, only from Genesis's own address.
    const useProject = (project) => {
      const fields = F.fromGenesis(project);
      if (!fields.name && !fields.line) return;
      for (const [name, value] of Object.entries(fields)) {
        const input = sell.elements.namedItem(name);
        if (value && input && !input.value) input.value = value;
      }
      const note = $("av-genesis-note");
      if (note) {
        note.textContent = `Filled in from your Genesis project “${fields.name}”. Check it over and finish the rest: `
          + "nothing is sent until you press the button.";
        note.hidden = false;
      }
      if (window.location.hash !== "#sell") history.replaceState(null, "", "#sell");
      $("sell").scrollIntoView({ block: "start", behavior: "instant" });
      // 1.38.0: the focus moves to the first field still to fill in (or the
      // form's heading), so a keyboard or screen reader carries on from there.
      const empty = [...sell.querySelectorAll("input, select, textarea")].find((el) => el.name && el.name !== F.TRAP
        && el.type !== "hidden" && !el.disabled && !el.closest("[hidden]")
        && (el.type === "checkbox" || el.type === "radio" ? !sell.querySelector(`[name="${el.name}"]:checked`) : !el.value));
      const target = empty || $("sell").querySelector("h2");
      if (!target) return;
      if (!empty) target.setAttribute("tabindex", "-1");
      const go = () => {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center", behavior: "instant" });
      };
      // While the page is still loading, the browser's own jump to #sell
      // takes the focus back to the page, so this waits until it has loaded.
      if (document.readyState === "complete") go();
      else window.addEventListener("load", () => window.requestAnimationFrame(go), { once: true });
    };
    const G = window.GenesisStore;
    const store = (name) => { try { return window[name]; } catch (_) { return null; } };
    if (G && typeof G.takeAppVaultOffer === "function") {
      const id = G.takeAppVaultOffer(store("sessionStorage"));
      const project = id ? G.open(store("localStorage")).load().find((p) => p.id === id) : null;
      if (project) useProject(project);
    }
    const genesis = main.dataset.genesis || "";
    const from = (() => { try { return new URL(genesis, window.location.href).origin; } catch (_) { return ""; } })();
    if (from && from !== window.location.origin && window.opener && window.location.hash === "#sell") {
      const take = (e) => {
        if (e.origin !== from || e.source !== window.opener || !e.data || e.data.type !== "genesis-app") return;
        const p = e.data.project || {};
        const text = (v) => (typeof v === "string" ? v : "");
        useProject({ name: text(p.name), pitch: text(p.pitch), audience: text(p.audience) });
        window.removeEventListener("message", take);
      };
      window.addEventListener("message", take);
      try { window.opener.postMessage({ type: "appvault-ready" }, from); } catch (_) { /* Genesis closed */ }
    }
  }

  // ------------------------------------------------------------ my link again

  const resend = $("av-resend");
  resend.addEventListener("submit", async (event) => {
    event.preventDefault();
    clear(resend);
    resend.querySelector("[data-sent]").textContent = "";
    const email = resend.elements.namedItem("email").value;
    if (!F.emailOk(email)) { say(resend, "email", F.BAD_EMAIL); return; }
    // 1.39.0: with the site's email off (the page knows), the server's own
    // words, said here: asking it only logged a 503 in the console.
    if (!mail && main.dataset.noMail) { resend.querySelector("[data-error]").textContent = main.dataset.noMail; return; }
    const button = resend.querySelector('button[type="submit"]');
    button.disabled = true;
    const { res, data } = await post("/api/appvault/resend", { email: email.trim(),
      [F.TRAP]: resend.elements.namedItem(F.TRAP).value });
    button.disabled = false;
    if (res && res.ok) resend.querySelector("[data-sent]").textContent = data.message || "Sent.";
    else refused(resend, res, data, "That didn't send. Please try again.");
  });
})();
