// A builder's manage page for one AppVault listing (horizon/appvault.py).
// The listing's id and private token come from the "#id.token" part of the
// link in their email, which is never sent to a server as part of an
// address; they go in the body of each request (or a header, for an
// upload), with no cookie. Stripe's onboarding sends the builder back to
// /manage?stripe=back with nothing secret in it, so the link waits in this
// tab's sessionStorage meanwhile. Everything is placed with textContent.
(() => {
  const F = window.AppVaultForm;
  const $ = (id) => document.getElementById(id);
  const main = $("appvault");
  const form = $("av-m-form");
  const upload = $("av-upload");
  const fee = Number.parseInt(main.dataset.fee, 10) || 0;
  const SAVED = "appvault-manage";
  const offline = "No connection. Check you're online and try again.";

  function savedLink() {
    try {
      const value = window.sessionStorage.getItem(SAVED);
      window.sessionStorage.removeItem(SAVED);
      return F.readHash(value);
    } catch (_) {
      return null;
    }
  }

  let link = F.readHash(window.location.hash);
  const fromStripe = new URLSearchParams(window.location.search).get("stripe");
  if (!link && fromStripe) {
    link = savedLink();
    if (link) window.history.replaceState(null, "", `${window.location.pathname}#${link.id}.${link.token}`);
  }
  let listing = null;
  let busy = false;

  const STATUS = {
    pending: "Waiting for a quick check. It goes public once it's approved, and we'll email you.",
    approved: "Approved.",
    rejected: "Not approved as it is. Edit it to send it for another check, or delete it.",
  };
  const VERSION_STATUS = { pending: "waiting for a check", approved: "live: buyers download this one",
    rejected: "not approved" };

  function say(f, field, text) {
    const out = f.querySelector(`[data-msg-for="${field}"]`);
    if (!out) return false;
    out.textContent = text || "";
    out.classList.toggle("bad", Boolean(text));
    return true;
  }

  function clear(f) {
    f.querySelectorAll("[data-msg-for]").forEach((out) => { out.textContent = ""; out.classList.remove("bad"); });
    f.querySelector("[data-error]").textContent = "";
  }

  async function ask(action, extra = {}) {
    let res = null;
    let data = {};
    try {
      res = await fetch("/api/appvault/manage", { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: link.id, token: link.token, action, ...extra }) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    return { res, data };
  }

  function cell(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  }

  function drawSales(s) {
    const box = $("av-m-sales");
    box.replaceChildren();
    if (!s.lines.length) {
      box.append(cell("p", s.free ? `No sales yet. ${s.free} people have got it free.` : "No sales yet."));
      return;
    }
    const table = document.createElement("table");
    table.className = "av-table";
    const head = document.createElement("tr");
    for (const h of ["Sales", "Gross", `AppVault's ${fee}%`, "Yours (before Stripe's fees)", "Refunded"]) head.append(cell("th", h));
    table.append(head);
    for (const l of s.lines) {
      const row = document.createElement("tr");
      for (const v of [String(l.count), l.gross_label, l.fee_label, l.net_label, l.refunds_label]) row.append(cell("td", v));
      table.append(row);
    }
    const wrap = document.createElement("div");
    wrap.className = "av-table-wrap";
    wrap.append(table);
    box.append(wrap);
    const notes = [];
    if (s.subscribers) notes.push(`${s.subscribers} monthly subscriber${s.subscribers === 1 ? "" : "s"} now.`);
    if (s.free) notes.push(`${s.free} got it free.`);
    if (notes.length) box.append(cell("p", notes.join(" ")));
  }

  function draw(data) {
    const l = data.listing;
    listing = l;
    $("av-m-body").hidden = false;
    $("av-m-state").textContent = `“${l.name}”, by ${l.builder}`;
    const box = $("av-m-status");
    let status = STATUS[l.status] || "";
    const waits = [];
    if (l.status === "approved") {
      if (l.price_type !== "free" && !l.stripe.charges) waits.push("connect Stripe");
      if (!l.file && !l.web) waits.push("add an approved file or a web-app link");
    }
    if (waits.length) status += ` Before buyers can see it: ${waits.join(", and ")}.`;
    else if (l.status === "approved" && !l.hidden) status += " It's on AppVault.";
    if (l.hidden) status = `Hidden by you: nobody new sees it. ${status}`;
    box.replaceChildren(document.createTextNode(status));
    if (l.status === "approved" && !l.hidden && !waits.length) {
      const view = document.createElement("a");
      view.href = l.public;
      view.textContent = "See it on AppVault";
      box.append(" ", view);
    }
    $("av-m-hide").textContent = l.hidden ? "Show it again" : "Hide it";
    $("av-m-id").textContent = l.id;
    // Getting paid.
    const st = l.stripe;
    let words;
    if (l.price_type === "free" && !st.connected) words = "Your app is free, so you don't need Stripe. Connect it before you set a price.";
    else if (!data.selling) words = "Selling is closed for now, because the site's payments aren't set up yet.";
    else if (!st.connected) words = "Connect your own Stripe account to be paid. Stripe asks who you are and where to send your money.";
    else if (!st.charges) words = "Stripe still needs some details before you can take payments. Carry on where you left off.";
    else words = `Connected. Payments go to your Stripe account${st.payouts ? ", and Stripe pays you out" : "; Stripe will pay you out once your bank details are in"}.`;
    $("av-m-stripe-state").textContent = words;
    $("av-m-connect").hidden = !data.selling || (st.connected && st.charges && st.details);
    $("av-m-connect").textContent = st.connected ? "Finish setting up Stripe" : "Connect Stripe";
    $("av-m-dashboard").hidden = !(data.selling && st.connected);
    drawSales(data.sales);
    // Versions.
    const list = $("av-m-versions");
    list.replaceChildren();
    // 1.35.0: no file yet is a sentence under the heading, not a list item.
    list.hidden = !l.versions.length;
    $("av-m-nofile").hidden = Boolean(l.versions.length) || Boolean(l.web);
    for (const v of l.versions) {
      const item = cell("li", `Version ${v.label} (.${v.ext}, ${v.size_label}): ${v.gone ? "deleted" : VERSION_STATUS[v.status] || v.status}. SHA-256 `);
      item.append(cell("code", v.sha256));
      list.append(item);
    }
    // The edit form.
    for (const name of ["name", "line", "description", "category", "web", "support", "builder", "amount", "currency"]) {
      form.elements.namedItem(name).value = l[name] || "";
    }
    if (!l.currency) form.elements.namedItem("currency").value = "usd";
    form.querySelectorAll('input[name="platforms"]').forEach((b) => { b.checked = l.platforms.includes(b.value); });
    form.querySelectorAll('input[name="price_type"]').forEach((b) => {
      b.checked = b.value === l.price_type;
      b.disabled = b.value !== "free" && !data.selling && l.price_type === "free";
    });
    paidFields();
  }

  function values() {
    const v = {};
    for (const n of ["name", "line", "description", "category", "amount", "currency", "web", "support", "builder"]) {
      v[n] = form.elements.namedItem(n).value;
    }
    const price = form.querySelector('input[name="price_type"]:checked');
    v.price_type = price ? price.value : "";
    v.platforms = [...form.querySelectorAll('input[name="platforms"]:checked')].map((b) => b.value);
    return v;
  }

  function paidFields() {
    const v = values();
    form.querySelectorAll(".av-paid").forEach((el) => { el.hidden = v.price_type === "free"; });
    $("av-fee-line").textContent = F.feeLine(v.price_type, v.amount, v.currency, fee);
  }

  function gone(text) {
    $("av-m-body").hidden = true;
    $("av-m-state").textContent = text;
  }

  function done(text) { $("av-m-done").textContent = text || ""; }

  async function act(action, extra) {
    if (busy) return null;
    busy = true;
    done("");
    const result = await ask(action, extra);
    busy = false;
    const { res, data } = result;
    if (res && res.ok && data.ok) {
      if (data.deleted) { gone(data.message); return result; }
      draw(data);
      done(data.message);
      return result;
    }
    if (res && res.status === 404) { gone(data.error || "That manage link isn't right."); return result; }
    if (action !== "save") done(res ? data.error || "That didn't work. Please try again." : offline);
    return result;
  }

  async function toStripe(action) {
    if (busy) return;
    busy = true;
    done("Opening Stripe…");
    const { res, data } = await ask(action);
    busy = false;
    if (res && res.ok && typeof data.url === "string" && data.url.startsWith("https://")) {
      if (action === "connect") {
        try { window.sessionStorage.setItem(SAVED, `${link.id}.${link.token}`); } catch (_) { /* private mode */ }
        window.location.assign(data.url);
      } else {
        window.open(data.url, "_blank", "noopener");
        done("");
      }
      return;
    }
    done(res ? data.error || "That didn't work. Please try again." : offline);
  }

  if (!link) {
    gone("This page needs the private link from your AppVault email. Open the link in that email again.");
    return;
  }

  $("av-m-hide").addEventListener("click", () => act(listing && listing.hidden ? "show" : "hide"));
  $("av-m-delete").addEventListener("click", () => {
    if (!window.confirm("Delete this listing from AppVault? It can't be brought back.")) return;
    act("delete");
  });
  $("av-m-connect").addEventListener("click", () => toStripe("connect"));
  $("av-m-dashboard").addEventListener("click", () => toStripe("dashboard"));
  form.addEventListener("input", (event) => { if (event.target.name) say(form, event.target.name, ""); paidFields(); });
  form.addEventListener("change", paidFields);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clear(form);
    const v = values();
    const bad = F.problems(v, true, main.dataset.selling === "1" || (listing && listing.price_type !== "free"));
    const fields = Object.keys(bad);
    if (fields.length) {
      for (const f of fields) say(form, f, bad[f]);
      const first = form.querySelector(`[name="${fields[0]}"]`);
      if (first) first.focus();
      return;
    }
    const b = F.listingBody(v);
    const result = await act("save", { name: b.name, line: b.line, description: b.description, category: b.category,
      platforms: b.platforms, price_type: b.price_type, amount: b.amount, currency: b.currency, web: b.web,
      support: b.support, builder: b.builder });
    if (!result) return;
    const { res, data } = result;
    if (!(res && res.ok)) {
      const why = res ? data.error || "That didn't save. Please try again." : offline;
      if (!(data.field && say(form, data.field, why))) form.querySelector("[data-error]").textContent = why;
    }
  });

  upload.addEventListener("submit", (event) => {
    event.preventDefault();
    clear(upload);
    const sent = upload.querySelector("[data-sent]");
    sent.textContent = "";
    const version = upload.elements.namedItem("version").value.trim();
    const file = upload.elements.namedItem("file").files[0];
    const maxMb = Number.parseInt(main.dataset.maxMb || "0", 10) || 200;
    let bad = false;
    if (!F.versionOk(version)) { say(upload, "version", "Give the version as numbers and letters, such as 1.0.2."); bad = true; }
    const ext = file ? F.extension(file.name) : null;
    if (!file) { say(upload, "file", "Choose the file to upload."); bad = true; }
    else if (!ext) { say(upload, "file", `That kind of file isn't allowed. Upload one of: ${F.EXTENSIONS.join(", ")}.`); bad = true; }
    else if (file.size === 0) { say(upload, "file", "That file is empty."); bad = true; }
    else if (file.size > maxMb * 1000000) { say(upload, "file", `That file is too big. The most is ${maxMb} MB.`); bad = true; }
    if (bad) return;
    const button = upload.querySelector('button[type="submit"]');
    const progress = $("av-progress");
    button.disabled = true;
    progress.hidden = false;
    progress.value = 0;
    // The file's own name never leaves the browser: only its kind.
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/appvault/upload");
    xhr.setRequestHeader("X-AppVault-Manage", `${link.id}.${link.token}`);
    xhr.setRequestHeader("X-AppVault-Filename", `app.${ext}`);
    xhr.setRequestHeader("X-AppVault-Version", version);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.addEventListener("progress", (e) => { if (e.lengthComputable) progress.value = Math.round((e.loaded / e.total) * 100); });
    const finish = (ok, text) => {
      button.disabled = false;
      progress.hidden = true;
      if (ok) { sent.textContent = text; upload.reset(); act("load"); }
      else upload.querySelector("[data-error]").textContent = text;
    };
    xhr.addEventListener("load", () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch (_) { /* not JSON */ }
      if (xhr.status === 200 && data.ok) finish(true, data.message || "Uploaded.");
      else finish(false, data.error || "That upload didn't work. Please try again.");
    });
    xhr.addEventListener("error", () => finish(false, offline));
    xhr.send(file);
  });

  (async () => {
    const { res, data } = await ask("load");
    if (res && res.ok && data.ok) {
      draw(data);
      if (fromStripe === "back") done("Welcome back from Stripe.");
      else if (fromStripe === "again") done("Stripe's link ran out. Press the Stripe button to carry on.");
    } else gone(res ? data.error || "That manage link isn't right." : offline);
  })();
})();
