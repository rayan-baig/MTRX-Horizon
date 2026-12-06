// A buyer's My AppVault page (horizon/appvault.py): their apps, downloads,
// licence keys and subscriptions, with "Make a new key" and "Cancel
// subscription". The buyer's id and private token come from the "#id.token"
// part of the emailed link and go in each request's body, never in an
// address. Everything is placed with textContent.
(() => {
  const F = window.AppVaultForm;
  const $ = (id) => document.getElementById(id);
  const link = F.readHash(window.location.hash);
  const offline = "No connection. Check you're online and try again.";
  let busy = false;

  async function ask(action, extra = {}) {
    let res = null;
    let data = {};
    try {
      res = await fetch("/api/appvault/me", { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: link.id, token: link.token, action, ...extra }) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    return { res, data };
  }

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, onClick, ghost = true) {
    const b = el("button", `btn btn-small ${ghost ? "btn-ghost" : "btn-vortex"}`, text);
    b.type = "button";
    b.addEventListener("click", onClick);
    return b;
  }

  function outLink(text, href) {
    const a = el("a", "btn btn-ghost btn-small", text);
    a.href = href;
    a.rel = "noopener noreferrer";
    a.target = "_blank";
    return a;
  }

  // 1.37.0: the new key's box sits inside its app's card, and names the app.
  // It goes back to its own place before the cards are drawn again.
  const keyBox = $("av-me-key");
  const keyHome = keyBox ? keyBox.parentNode : null;

  function draw(purchases) {
    const list = $("av-me-list");
    if (keyBox && keyBox.parentNode !== keyHome) keyHome.insertBefore(keyBox, list);
    list.replaceChildren();
    $("av-me-state").textContent = purchases.length ? `${purchases.length} app${purchases.length === 1 ? "" : "s"}`
      : "No apps here yet.";
    for (const p of purchases) {
      const item = el("li", "av-purchase panel");
      item.dataset.purchase = p.id;
      const head = el("div", "av-d-head");
      head.append(el("h2", "sc-name", p.app.name), el("span", "av-price", p.price));
      item.append(head);
      if (p.app.builder) item.append(el("p", "sc-by", `by ${p.app.builder}`));
      item.append(el("p", `av-status${p.valid ? "" : " av-off"}`, p.status));
      item.append(el("p", "av-note", `Licence key ending ${p.key_hint || "····"}${p.valid ? "" : " (not active)"}`));
      if (p.file) {
        const sha = el("p", "av-sha", `Version ${p.file.version}, .${p.file.ext}, ${p.file.size_label}. SHA-256 `);
        sha.append(el("code", "av-hash", p.file.sha256));
        item.append(sha);
      }
      if (p.removed && p.download_until) item.append(el("p", "av-note", `This app has left AppVault. You can download it until ${p.download_until}.`));
      const row = el("div", "cta-row");
      if (p.file) row.append(button("Download", () => download(p.id), false));
      if (p.app.web) row.append(outLink("Open the web app", p.app.web));
      if (p.valid) row.append(button("Make a new key", () => {
        if (window.confirm("Make a new licence key? The old one stops working straight away.")) act("newkey", p.id);
      }));
      if (p.can_cancel) row.append(button("Cancel subscription", () => {
        if (window.confirm("Cancel this subscription? You keep the app until the time you've paid for runs out.")) act("cancel", p.id);
      }));
      item.append(row);
      if (p.app.support) {
        const help = el("p", "av-note", "Help: ");
        if (p.app.support.startsWith("https://")) help.append(outLink("the builder's support page", p.app.support));
        else help.append(document.createTextNode(p.app.support));
        item.append(help);
      }
      list.append(item);
    }
  }

  function gone(text) {
    $("av-me-state").textContent = text;
    $("av-me-list").replaceChildren();
    $("av-resend").hidden = false;
  }

  // 1.35.0: copy the new key. The button says "Copied" and the line under
  // it tells a screen reader; where the browser won't copy, the key is
  // selected so it can be copied by hand.
  const copyButton = $("av-me-key-copy");
  if (copyButton) {
    copyButton.addEventListener("click", async () => {
      const ok = await window.AppVaultForm.copyKey($("av-me-key-text"));
      copyButton.textContent = ok ? "Copied" : "Copy";
      $("av-me-key-copied").textContent = ok ? "Copied. The key is on your clipboard." : "Your browser wouldn't copy it: the key is selected, so copy it by hand.";
    });
  }

  async function act(action, purchase) {
    if (busy) return;
    busy = true;
    $("av-me-done").textContent = "";
    $("av-me-key").hidden = true;
    const { res, data } = await ask(action, { purchase });
    busy = false;
    if (res && res.ok && data.ok) {
      draw(data.purchases || []);
      // A new key: the panel says it all (the message said the same again).
      $("av-me-done").textContent = data.key ? "" : data.message || "";
      if (data.key) {
        const bought = (data.purchases || []).find((p) => p.id === purchase);
        $("av-me-key-app").textContent = bought ? ` for ${bought.app.name}` : "";
        const card = Array.from(document.querySelectorAll("#av-me-list > li")).find((li) => li.dataset.purchase === purchase);
        if (card) card.insertBefore(keyBox, card.querySelector(".cta-row").nextSibling);
        window.AppVaultForm.showKey($("av-me-key-text"), data.key);
        $("av-me-key-copy").textContent = "Copy";
        $("av-me-key-copied").textContent = "";
        $("av-me-key").hidden = false;
        // 1.36.0: focus goes to the new key, so it's seen and heard first
        // (the button that made it has just been drawn again).
        $("av-me-key").focus();
      }
      return data;
    }
    if (res && res.status === 404 && !purchase) gone(data.error || "That link isn't right.");
    else $("av-me-done").textContent = res ? data.error || "That didn't work. Please try again." : offline;
    return null;
  }

  async function download(purchase) {
    const data = await act("download", purchase);
    if (data && typeof data.url === "string") window.location.assign(data.url);
  }

  const resend = $("av-resend");
  resend.addEventListener("submit", async (event) => {
    event.preventDefault();
    const out = resend.querySelector("[data-sent]");
    const msg = resend.querySelector('[data-msg-for="email"]');
    out.textContent = "";
    msg.textContent = "";
    const email = resend.elements.namedItem("email").value;
    if (!F.emailOk(email)) { msg.textContent = F.BAD_EMAIL; return; }
    let res = null;
    let data = {};
    try {
      res = await fetch("/api/appvault/resend", { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), [F.TRAP]: resend.elements.namedItem(F.TRAP).value }) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) { res = null; }
    out.textContent = res ? data.message || data.error || "" : offline;
  });

  if (!link) {
    gone("This page needs the private link from your AppVault email. Lost it? We'll send it again.");
    return;
  }
  act("load");
})();
