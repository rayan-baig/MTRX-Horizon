// The Orbyt showcase on /orbyt (horizon/showcase.py): the filters, a
// project's details and its "Contact the builder" form, and the publish
// form (Show your project), filled in from a Genesis project when one is
// handed over. Nothing is sent until a button is pressed, always with no
// cookie. Every word anyone typed is placed with textContent, never as HTML.
(() => {
  const S = window.GenesisStore;
  const V = window.VortexForm;
  const F = window.ShowcaseForm;
  const $ = (id) => document.getElementById(id);
  const storage = (name) => { try { return window[name]; } catch (_) { return null; } };

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value);
    }
    for (const child of children) if (child != null) node.append(child);
    return node;
  }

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

  function showError(form, text) {
    const box = form.querySelector("[data-error]");
    box.textContent = text;
    const r = box.getBoundingClientRect();
    if (r.top < 80 || r.bottom > window.innerHeight) box.scrollIntoView({ block: "center", behavior: "instant" });
  }

  function focusField(form, field) {
    const target = form.querySelector(`[name="${field}"]`);
    if (target && "focus" in target) target.focus();
  }

  function counters(form) {
    form.querySelectorAll("[data-count-for]").forEach((out) => {
      const input = form.elements.namedItem(out.dataset.countFor);
      const limit = F.LIMITS[out.dataset.countFor] || Number(input.getAttribute("maxlength"));
      const draw = () => {
        out.textContent = input.value.length ? `${input.value.length}/${limit}` : "";
        out.classList.toggle("over", input.value.length > limit);
      };
      input.addEventListener("input", draw);
      form.addEventListener("reset", () => setTimeout(draw));
      draw();
    });
  }

  async function post(url, body) {
    let res = null;
    let data = {};
    try {
      res = await fetch(url, { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    return { res, data };
  }

  function failed(form, res, data) {
    const why = res ? data.error || "That didn't send. Please try again in a minute."
      : "No connection. Check you're online and try again.";
    if (!(data.field && say(form, data.field, why))) showError(form, why);
    if (data.field) focusField(form, data.field);
  }

  // ---------------------------------------------------------------- the cards

  const cards = [...document.querySelectorAll(".sc-card")];
  const lookingPick = $("sc-looking");
  const stagePick = $("sc-stage");

  function filter() {
    const want = { looking: lookingPick ? lookingPick.value : "", stage: stagePick ? stagePick.value : "" };
    let shown = 0;
    for (const card of cards) {
      const on = F.matches({ stage: card.dataset.stage, looking: (card.dataset.looking || "").split(" ") }, want);
      card.hidden = !on;
      if (on) shown += 1;
    }
    if ($("sc-count")) {
      $("sc-count").textContent = want.looking || want.stage
        ? `${shown} of ${cards.length} project${cards.length === 1 ? "" : "s"}`
        : `${cards.length} project${cards.length === 1 ? "" : "s"}`;
    }
    if ($("sc-none")) $("sc-none").hidden = shown > 0;
  }
  if (lookingPick) lookingPick.addEventListener("change", filter);
  if (stagePick) stagePick.addEventListener("change", filter);
  if ($("sc-reset")) {
    $("sc-reset").addEventListener("click", () => {
      lookingPick.value = "";
      stagePick.value = "";
      filter();
    });
  }
  if (cards.length) filter();

  // A project's own link (#p-<id>), from a builder sharing it: its details
  // open, and it comes into view, even if the filters had hidden it.
  function openFromHash() {
    const m = /^#p-([A-Za-z0-9_-]{8,24})$/.exec(window.location.hash);
    if (!m) return;
    const card = $(`p-${m[1]}`);
    if (!card || !card.classList.contains("sc-card")) return;
    card.hidden = false;
    const more = card.querySelector(".sc-more");
    if (more) more.open = true;
    const bar = document.querySelector(".topbar");
    card.style.scrollMarginTop = `${bar ? Math.ceil(bar.getBoundingClientRect().height) + 8 : 90}px`;
    card.scrollIntoView({ block: "start", behavior: "instant" });
  }
  window.addEventListener("hashchange", openFromHash);
  openFromHash();

  // ---------------------------------------------------------------- Contact the builder

  // On a computer an opened project takes the whole row (vortex.css), so
  // its details and the contact form have room: one at a time, brought
  // into view under the bar.
  const wide = () => window.matchMedia("(min-width: 721px)").matches;
  function toView(node) {
    const bar = document.querySelector(".topbar");
    const top = bar ? bar.getBoundingClientRect().bottom : 80;
    const r = node.getBoundingClientRect();
    if (r.top < top + 4 || r.bottom > window.innerHeight) {
      window.scrollBy({ top: r.top - top - 12, behavior: "instant" });
    }
  }
  document.querySelectorAll(".sc-more").forEach((more) => {
    more.addEventListener("toggle", () => {
      if (!more.open || !wide()) return;
      document.querySelectorAll(".sc-more[open]").forEach((other) => { if (other !== more) other.open = false; });
      toView(more.closest(".sc-card"));
    });
  });

  const contact = $("sc-contact");
  const done = $("sc-contact-done");
  let contactFor = "";
  if (contact) {
    counters(contact);
    contact.addEventListener("input", (event) => { if (event.target.name) say(contact, event.target.name, ""); });
    const openContact = (button, focus) => {
      const card = button.closest(".sc-card");
      if (contactFor !== button.dataset.contact) contact.reset();
      contactFor = button.dataset.contact;
      $("sc-contact-to").textContent = card.querySelector(".sc-name").textContent;
      $("sc-contact-sent").textContent = "";
      if (done) done.hidden = true;
      clear(contact);
      button.after(contact);
      contact.hidden = false;
      if (focus) contact.querySelector('[name="name"]').focus();
    };
    document.querySelectorAll("[data-contact]").forEach((button) => {
      button.addEventListener("click", () => openContact(button, true));
    });
    // 1.36.0: on a computer an opened project's contact form is there at
    // once, beside its details (the right half of the row was empty until
    // "Contact the builder" was pressed). Nothing takes the focus: the
    // visitor reads first. On a phone it still waits for the button.
    document.querySelectorAll(".sc-more").forEach((more) => {
      more.addEventListener("toggle", () => {
        if (!more.open || !wide()) return;
        const button = more.querySelector("[data-contact]");
        if (button && !(done && !done.hidden && more.contains(done))) openContact(button, false);
      });
    });
    if (done) {
      $("sc-contact-close").addEventListener("click", () => {
        const more = done.closest(".sc-more");
        done.hidden = true;
        if (more) {
          more.open = false;
          const summary = more.querySelector("summary");
          if (summary) summary.focus();
        }
      });
    }
    contact.addEventListener("submit", async (event) => {
      event.preventDefault();
      clear(contact);
      $("sc-contact-sent").textContent = "";
      const values = {};
      for (const name of ["name", "organisation", "email", "message", F.TRAP]) values[name] = contact.elements.namedItem(name).value;
      const role = contact.querySelector('input[name="role"]:checked');
      values.role = role ? role.value : "";
      const bad = F.contactProblems(values);
      const fields = Object.keys(bad);
      if (fields.length) {
        for (const f of fields) say(contact, f, bad[f]);
        focusField(contact, fields[0]);
        return;
      }
      const button = contact.querySelector('button[type="submit"]');
      button.disabled = true;
      const { res, data } = await post("/api/showcase/contact", F.contactBody(contactFor, values));
      button.disabled = false;
      if (res && res.ok && data.ok) {
        // The form gives way to a plain "sent" panel in the same place, in
        // view and focused, so nobody sends it twice by mistake.
        contact.reset();
        contact.hidden = true;
        $("sc-contact-sent").textContent = data.message || "Sent.";
        if (done) {
          $("sc-contact-done-to").textContent = $("sc-contact-to").textContent;
          contact.after(done);
          done.hidden = false;
          toView(done);
          done.focus({ preventScroll: true });
        }
        return;
      }
      failed(contact, res, data);
    });
  }

  // ---------------------------------------------------------------- Show your project

  const publish = $("sc-publish");

  function listingValues() {
    const out = {};
    for (const name of ["name", "line", "audience", "description", "link", "builder", "email", F.TRAP]) {
      out[name] = publish.elements.namedItem(name).value;
    }
    const stage = publish.querySelector('input[name="stage"]:checked');
    out.stage = stage ? stage.value : "";
    out.looking = [...publish.querySelectorAll('input[name="looking"]:checked')].map((box) => box.value);
    for (const name of ["adult", "rights", "public_ok"]) out[name] = publish.elements.namedItem(name).checked;
    return out;
  }

  function useProject(project) {
    if (!publish) return;
    let launched = project.launched === true;
    try { if (!launched && S && S.progress && project.ticks) launched = S.progress(project).launched; } catch (_) { /* not a full project */ }
    const fields = F.fromGenesis({ ...project, launched });
    for (const name of ["name", "line", "audience"]) {
      if (fields[name]) { publish.elements.namedItem(name).value = fields[name]; say(publish, name, ""); }
    }
    if (fields.stage) {
      const box = publish.querySelector(`input[name="stage"][value="${fields.stage}"]`);
      if (box) box.checked = true;
    }
    publish.querySelectorAll("[data-count-for]").forEach((out) => {
      publish.elements.namedItem(out.dataset.countFor).dispatchEvent(new Event("input"));
    });
    $("v-genesis-list").hidden = true;
    $("v-genesis-note").textContent = `Filled in from your Genesis project “${project.name}”. Check it over and `
      + "add a short description: nothing is sent until you press the button.";
  }

  if (publish) {
    counters(publish);
    publish.addEventListener("input", (event) => { if (event.target.name) say(publish, event.target.name, ""); });
    publish.addEventListener("change", (event) => { if (event.target.name) say(publish, event.target.name, ""); });
    publish.addEventListener("submit", async (event) => {
      event.preventDefault();
      clear(publish);
      const values = listingValues();
      const bad = F.problems(values);
      const fields = Object.keys(bad);
      if (fields.length) {
        for (const f of fields) if (!say(publish, f, bad[f])) showError(publish, bad[f]);
        focusField(publish, fields[0]);
        return;
      }
      const button = publish.querySelector('button[type="submit"]');
      button.disabled = true;
      publish.classList.add("busy");
      const { res, data } = await post("/api/showcase/publish", F.listingBody(values));
      button.disabled = false;
      publish.classList.remove("busy");
      if (res && res.ok && data.ok) {
        publish.reset();
        publish.hidden = true;
        document.querySelector("#v-show .v-genesis").hidden = true;
        // Only "Received." stays: the 18+ note, the reminder and the lede go.
        $("v-show").classList.add("sc-sent-state");
        $("sc-received-line").textContent = data.message || "Received.";
        // 1.42.1: the same project was already waiting (sent twice): said so,
        // and no new email was sent, so the spam-folder line isn't shown.
        const title = document.querySelector("#sc-received .v-sent-title");
        if (title) title.textContent = data.duplicate ? "Already waiting." : "Received.";
        const small = document.querySelector("#sc-received .v-sent-small");
        if (small) small.hidden = !!data.duplicate;
        $("sc-received").hidden = false;
        $("sc-received").scrollIntoView({ block: "center", behavior: "instant" });
        return;
      }
      failed(publish, res, data);
    });
  }

  // ---------------------------------------------------------------- Genesis
  // Projects are read from this browser's own Genesis storage, and only fill
  // in the form. Genesis's address ("/genesis", or its own once moved): on
  // another address its saved projects can't be read from here, so the
  // builder uses "Show it on Orbyt" on the project instead.

  const genesis = $("vortex").dataset.genesis || "/genesis";
  const genesisElsewhere = (() => { try { return new URL(genesis, window.location.href).origin !== window.location.origin; } catch (_) { return false; } })();

  function drawPicker() {
    const list = $("v-genesis-list");
    if (genesisElsewhere) {
      list.replaceChildren(el("p", { class: "v-genesis-empty" },
        el("span", { text: "Your Genesis projects are kept on Genesis's own address. Open one there and press " }),
        el("b", { text: "Show it on Orbyt" }), el("span", { text: ": it arrives here filled in. " }),
        el("a", { href: genesis, text: "Open Genesis" }), el("span", { text: "." })));
      return;
    }
    const projects = S.open(storage("localStorage")).load().sort((a, b) => b.updated - a.updated);
    if (!projects.length) {
      list.replaceChildren(el("p", { class: "v-genesis-empty" },
        el("span", { text: "No Genesis projects in this browser yet. " }),
        el("a", { href: genesis, text: "Start one in Genesis" }), el("span", { text: "." })));
      return;
    }
    list.replaceChildren(el("p", { class: "v-genesis-head", text: "Your Genesis projects, from this browser:" }),
      el("ul", {}, ...projects.map((p) => {
        const pick = el("button", { type: "button", class: "v-genesis-pick" },
          el("b", { text: p.name }), el("span", { text: p.pitch }));
        pick.addEventListener("click", () => useProject(p));
        return el("li", {}, pick);
      })));
  }

  if ($("v-from-genesis")) {
    $("v-from-genesis").addEventListener("click", () => {
      const list = $("v-genesis-list");
      if (list.hidden) drawPicker();
      list.hidden = !list.hidden;
    });
  }

  // Old links to the pitch form (/orbyt#pitch) open Show your project,
  // unless the private feedback form is on this page (Pitch Review is on).
  if (window.location.hash === "#pitch" && !document.querySelector('form[data-kind="pitch"]')) {
    history.replaceState(null, "", "#show");
  }

  // Arrived from Genesis with a project ready to show, from this browser's
  // own Genesis storage: only its id was handed over, through this tab's
  // sessionStorage. Taken once, even while publishing is closed.
  const offered = V.handedOver(S, storage("sessionStorage"), storage("localStorage"));
  if (offered && window.location.hash !== "#show") history.replaceState(null, "", "#show");
  if (offered) useProject(offered);

  // Genesis on its own address (1.26.0): its "Show it on Orbyt" opens this
  // page in a new tab, which says it's ready, and Genesis answers with the
  // project's idea fields by message. Only from Genesis's own address, and
  // only from the tab that opened this one.
  if (publish && genesisElsewhere && window.opener && window.location.hash === "#show") {
    const from = new URL(genesis, window.location.href).origin;
    const take = (e) => {
      if (e.origin !== from || e.source !== window.opener || !e.data || e.data.type !== "genesis-pitch") return;
      const p = e.data.project || {};
      const text = (v) => (typeof v === "string" ? v : "");
      if (text(p.name) || text(p.pitch)) {
        useProject({ name: text(p.name), pitch: text(p.pitch), audience: text(p.audience), stage: text(p.stage),
          launched: p.launched === true });
      }
      window.removeEventListener("message", take);
    };
    window.addEventListener("message", take);
    try { window.opener.postMessage({ type: "orbyt-ready" }, from); } catch (_) { /* Genesis closed */ }
  }
})();
