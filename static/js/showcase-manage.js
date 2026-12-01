// A builder's manage page for one Orbyt showcase listing
// (horizon/showcase.py). The listing's id and private token come from the
// "#id.token" part of the link in their email, which is never sent to a
// server as part of an address; they go in the body of each request to
// /api/showcase/manage, with no cookie. Everything is placed with textContent.
(() => {
  const F = window.ShowcaseForm;
  const $ = (id) => document.getElementById(id);
  const form = $("sc-m-form");
  const orbyt = $("vortex").dataset.orbyt || "/orbyt";
  const link = F.readManageHash(window.location.hash);
  let listing = null;
  let busy = false;

  const STATUS = {
    pending: "Waiting for a quick check. It goes public once it's approved, and we'll email you.",
    approved: "Public on Orbyt.",
    rejected: "Not approved as it is. Edit it to send it for another check, or delete it.",
  };

  function say(field, text) {
    const out = form.querySelector(`[data-msg-for="${field}"]`);
    if (!out) return false;
    out.textContent = text || "";
    out.classList.toggle("bad", Boolean(text));
    return true;
  }

  function clear() {
    form.querySelectorAll("[data-msg-for]").forEach((out) => { out.textContent = ""; out.classList.remove("bad"); });
    form.querySelector("[data-error]").textContent = "";
  }

  async function ask(action, extra = {}) {
    let res = null;
    let data = {};
    try {
      res = await fetch("/api/showcase/manage", { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: link.id, token: link.token, action, ...extra }) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    return { res, data };
  }

  function draw(l) {
    listing = l;
    $("sc-m-body").hidden = false;
    $("sc-m-state").textContent = `“${l.name}”, by ${l.builder}`;
    let status = STATUS[l.status] || "";
    if (l.hidden) status = `Hidden by you: nobody sees it on Orbyt. ${l.status === "approved" ? "" : status}`.trim();
    const box = $("sc-m-status");
    box.replaceChildren(document.createTextNode(status));
    if (l.status === "approved" && !l.hidden) {
      const view = document.createElement("a");
      view.href = `${orbyt}#p-${l.id}`;
      view.textContent = "See it on Orbyt";
      box.append(" ", view);
    }
    $("sc-m-hide").textContent = l.hidden ? "Show it again" : "Hide it";
    $("sc-m-contact").textContent = l.contact ? "Turn messages off" : "Turn messages on";
    for (const name of ["name", "line", "audience", "description", "link", "builder"]) {
      form.elements.namedItem(name).value = l[name] || "";
    }
    form.querySelectorAll('input[name="stage"]').forEach((box2) => { box2.checked = box2.value === l.stage; });
    form.querySelectorAll('input[name="looking"]').forEach((box2) => { box2.checked = l.looking.includes(box2.value); });
  }

  function gone(text) {
    $("sc-m-body").hidden = true;
    $("sc-m-state").textContent = text;
  }

  async function act(action, extra) {
    if (busy) return null;
    busy = true;
    $("sc-m-done").textContent = "";
    const result = await ask(action, extra);
    busy = false;
    const { res, data } = result;
    if (res && res.ok && data.ok) {
      if (data.deleted) { gone(data.message); return result; }
      draw(data.listing);
      $("sc-m-done").textContent = data.message || "";
      return result;
    }
    if (res && res.status === 404) { gone(data.error || "That manage link isn't right."); return result; }
    if (action !== "save") $("sc-m-done").textContent = res ? data.error || "That didn't work. Please try again." : "No connection. Check you're online and try again.";
    return result;
  }

  if (!link) {
    gone("This page needs the private link from your Orbyt email. Open the link in that email again.");
    return;
  }

  $("sc-m-hide").addEventListener("click", () => act(listing && listing.hidden ? "show" : "hide"));
  $("sc-m-contact").addEventListener("click", () => act(listing && listing.contact ? "contact-off" : "contact-on"));
  $("sc-m-delete").addEventListener("click", () => {
    if (!window.confirm("Delete this listing from Orbyt? It can't be brought back.")) return;
    act("delete");
  });
  form.addEventListener("input", (event) => { if (event.target.name) say(event.target.name, ""); });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clear();
    const values = {};
    for (const name of ["name", "line", "audience", "description", "link", "builder"]) values[name] = form.elements.namedItem(name).value;
    const stage = form.querySelector('input[name="stage"]:checked');
    values.stage = stage ? stage.value : "";
    values.looking = [...form.querySelectorAll('input[name="looking"]:checked')].map((box) => box.value);
    const bad = F.problems(values, true);
    const fields = Object.keys(bad);
    if (fields.length) {
      for (const f of fields) say(f, bad[f]);
      const first = form.querySelector(`[name="${fields[0]}"]`);
      if (first) first.focus();
      return;
    }
    const body = F.listingBody(values);
    const result = await act("save", { name: body.name, line: body.line, audience: body.audience,
      description: body.description, stage: body.stage, looking: body.looking, link: body.link, builder: body.builder });
    if (!result) return;
    const { res, data } = result;
    if (!(res && res.ok)) {
      const why = res ? data.error || "That didn't save. Please try again." : "No connection. Check you're online and try again.";
      if (!(data.field && say(data.field, why))) form.querySelector("[data-error]").textContent = why;
    }
  });

  (async () => {
    const { res, data } = await ask("load");
    if (res && res.ok && data.ok) draw(data.listing);
    else gone(res ? data.error || "That manage link isn't right." : "No connection. Check you're online and try again.");
  })();
})();
