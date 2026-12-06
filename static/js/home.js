// The home page's few moving parts: search, the ⌘K shortcut, Escape to
// close a pop-up card, and remembering calm mode. The page works without
// it; the pop-ups and links are plain anchors.
(() => {
  const q = document.getElementById("search-q");
  const box = document.getElementById("search-results");
  const form = document.getElementById("search");

  // What can be found: each app (its Manage link when it has one) and each
  // pop-up. Built from the page itself, so it never lists anything the
  // page does not have.
  const items = [];
  // Genesis and Orbyt, as the top links have them (absent in the demo).
  const genesisLink = document.querySelector("a.nav-genesis");
  const orbytLink = document.querySelector("a.nav-vortex");
  const appvaultLink = document.querySelector("a.menu-appvault");
  // 1.33.0: every app has the same card: its name, who it is for (the
  // group's heading), its line, and its first button (Open, or What it does).
  // Genesis, Orbyt and AppVault are listed below with more words to match.
  document.querySelectorAll(".app-card").forEach((card) => {
    const title = card.querySelector(".app-title");
    const group = card.closest(".app-group");
    const heading = group ? group.querySelector(".apps-k") : null;
    const lede = card.querySelector(".app-lede");
    const link = card.querySelector(".card-actions a.btn");
    if (!title || !card.dataset.app) return;
    if (["genesis", "orbyt", "appvault"].includes(card.dataset.app)) return;
    items.push({
      title: title.textContent.trim(),
      hint: lede ? lede.textContent.trim() : "",
      words: [title.textContent, heading ? heading.textContent : "", lede ? lede.textContent : ""].join(" ").toLowerCase(),
      href: link ? link.getAttribute("href") : "#apps",
    });
  });
  [
    ["Projects", "Where everything stands", "#projects", "projects status roadmap"],
  ].concat(document.getElementById("activity") ? [
    // Only once the apps report real numbers; until then there is no panel.
    ["Analytics", "Live activity across the apps", "#activity", "analytics numbers users uptime activity"],
  ] : []).concat([
    ["About", "What MTRX Horizyn is and the apps it makes", "#company", "about company parent apps values team contact business"],
    ["What's new", "Latest updates", "#updates", "news updates notifications new"],
    ["Quick tour", "Plan it, show it, sell it, then the apps in development", "#tour", "video tour watch"],
    ["Calm mode", "Less motion on this page", "#settings", "settings calm motion display animation"],
  ]).concat(document.querySelector('a[href="/privacy"]') ? [
    ["Privacy", "What this site keeps, and what it doesn't", "/privacy", "privacy data cookies logs"],
    ["Terms", "The terms of using this site", "/terms", "terms legal rules"],
  ] : []).concat(orbytLink ? [
    // Their addresses as the page links them ("/genesis", or their own once moved).
    ["Genesis", "Turn your idea into a launch", genesisLink ? genesisLink.getAttribute("href") : "/genesis", "genesis idea start project launch"],
    ["Orbyt", "Show your Genesis project to investors and partners, or work with MTRX Horizyn", orbytLink.getAttribute("href"),
      "vortex showcase show publish project partner partnership business resell integrate pitch idea investor invest contact buy acquire purchase"],
  ] : []).concat(appvaultLink ? [
    ["AppVault", "Buy finished apps from their builders, or sell yours", appvaultLink.getAttribute("href"),
      "appvault app store library marketplace sell selling buy download licence license key builder stripe"],
  ] : []).concat(orbytLink ? [
    ["Kitchen Safety Bundle", "CyberLogix AI and OmniArmor.ai together for kitchens", "/bundle",
      "bundle kitchen safety restaurant cafe pharmacy school fridge freezer alarm checklist inspection temperature"],
    ["Partners", "Recommend CyberLogix AI to the shops you visit and earn a share", "/partners",
      "partners refer referral repair refrigeration fridge food safety consultant equipment commission earn"],
  ] : []).concat(document.getElementById("early-access") ? [
    ["Early access", "Be first in line when the apps open", "#early-access",
      "early access waitlist wait list launch founding member discount sign up notify"],
  ] : []).concat(document.querySelector('a[href="/creators"]') ? [
    ["Creators", "Make videos about our apps and earn", "/creators",
      "creators youtube youtuber video influencer affiliate earn referral link"],
  ] : []).forEach(([title, hint, href, words]) => {
    items.push({ title, hint, href, words: (title + " " + words).toLowerCase() });
  });

  let found = [];
  let picked = 0;

  function paint() {
    const term = q.value.trim().toLowerCase();
    if (!term) { box.hidden = true; return; }
    found = items.filter((i) => i.words.includes(term) || i.title.toLowerCase().includes(term));
    picked = 0;
    box.textContent = "";
    if (!found.length) {
      const p = document.createElement("p");
      p.textContent = "Nothing matches that.";
      box.appendChild(p);
    }
    found.forEach((item, index) => {
      const a = document.createElement("a");
      a.href = item.href;
      a.setAttribute("role", "option");
      a.setAttribute("aria-selected", String(index === 0));
      a.textContent = item.title;
      const small = document.createElement("small");
      small.textContent = item.hint;
      a.appendChild(small);
      a.addEventListener("click", () => { q.value = ""; box.hidden = true; });
      box.appendChild(a);
    });
    box.hidden = false;
  }

  function choose(index) {
    picked = (index + found.length) % found.length;
    box.querySelectorAll("a").forEach((a, i) => a.setAttribute("aria-selected", String(i === picked)));
  }

  if (q && box && form) {
    q.addEventListener("input", paint);
    q.addEventListener("keydown", (event) => {
      if (!found.length) return;
      if (event.key === "ArrowDown") { event.preventDefault(); choose(picked + 1); }
      if (event.key === "ArrowUp") { event.preventDefault(); choose(picked - 1); }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const item = found[picked];
      if (!item) return;
      q.value = "";
      box.hidden = true;
      q.blur();
      window.location.href = item.href;
    });
    q.addEventListener("blur", () => setTimeout(() => { box.hidden = true; }, 150));
  }

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && q) {
      event.preventDefault();
      q.focus();
    } else if (event.key === "Escape") {
      if (document.activeElement === q) { q.value = ""; box.hidden = true; q.blur(); }
      else if (location.hash.length > 1) location.hash = "";
    }
  });

  // The page never scrolls; if following a link ever nudged it, put it back.
  const page = document.querySelector(".page");
  window.addEventListener("hashchange", () => {
    if (page && getComputedStyle(page).overflow === "hidden") page.scrollTop = 0;
  });

  // Calm mode is a checkbox the stylesheet reads; this only remembers it.
  const calm = document.getElementById("calm");
  if (calm) {
    try { calm.checked = localStorage.getItem("mtrx.calm") === "1"; } catch (_) { /* private window */ }
    calm.addEventListener("change", () => {
      try { localStorage.setItem("mtrx.calm", calm.checked ? "1" : "0"); } catch (_) { /* fine */ }
    });
  }
})();
