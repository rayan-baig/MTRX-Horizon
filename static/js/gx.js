// Motion for every public page (1.43.0): sections rise into view once, cards
// tilt toward the pointer, numbers count up, and the picture at the top of
// the page comes alive in 3D (static/js/gx-3d.js) once the page has drawn.
//
// Where the visitor asked for less motion nothing here moves: no reveals, no
// tilt, no 3D (the poster stays). The 3D also stays a poster on data saving,
// on a device with little memory, and wherever WebGL is missing. A page has
// one live 3D scene at most: one WebGL context.
//
// A plain script, read in Node too (tests/js/gx.test.js): nothing runs at
// load unless there is a document.

(function () {
"use strict";

const GX = {
  // The sections that rise in as they are scrolled to. Only those below the
  // first screen: what is on screen at load is never hidden.
  REVEAL: [
    "main > section:not(.hero):not(.g-hero):not(.v-hero):not(.apps)", "#g-list-view > section:not(.g-hero)",
    ".gx-shots .gx-device", ".side-grid > li", ".apps-grid > li", ".intro-steps > li",
    ".sc-show", ".av-how", ".v-catalog", ".home-news", ".bottom > .panel",
  ].join(", "),
  // On a phone Home's cards stay put: Pilot's handle rests in the gaps
  // between them, and cards still sliding in would move under it.
  REVEAL_WIDE: ".apps .app-card",
  TILT: ".app-card, .side-tile, .apps-tile, .gx-tilt",

  // Live 3D, or the poster only? Asked once, before anything is fetched.
  wants3d(win) {
    const nav = win.navigator || {};
    if (win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    if (nav.connection && nav.connection.saveData) return false;
    if (typeof nav.deviceMemory === "number" && nav.deviceMemory < 4) return false;
    const calm = win.document && win.document.getElementById("calm");
    if (calm && calm.checked) return false;
    return true;
  },

  // "1,234" or "6" or "99.9%": the number to count up to, and how to print it.
  parseCount(text) {
    const m = /^(\D*?)(\d[\d,]*(?:\.\d+)?)(\D*)$/.exec(String(text).trim());
    if (!m) return null;
    const raw = m[2], value = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(value)) return null;
    const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
    return { before: m[1], value, decimals, comma: raw.includes(","), after: m[3] };
  },
  formatCount(c, value) {
    let s = value.toFixed(c.decimals);
    if (c.comma) s = Number(s).toLocaleString("en-US", { minimumFractionDigits: c.decimals, maximumFractionDigits: c.decimals });
    return c.before + s + c.after;
  },
};

function start3d(doc, win) {
  const stage = doc.querySelector(".gx-stage[data-gx-live]");
  if (!stage || !GX.wants3d(win) || !("IntersectionObserver" in win)) return;
  let ctl = null, asked = false;
  const io = new win.IntersectionObserver((entries) => {
    if (asked || !entries.some((e) => e.isIntersecting)) return;
    asked = true;
    io.disconnect();
    // A plain script tag from this site (allowed by script-src 'self'); it
    // sets window.GX3D.
    const tag = doc.createElement("script");
    tag.src = new URL(stage.dataset.gxSrc, doc.baseURI).href;
    tag.async = true;
    tag.onload = () => {
      // Asked again: the visitor may have turned on calm mode meanwhile.
      if (!win.GX3D || !GX.wants3d(win)) return;
      ctl = win.GX3D.mount(stage, stage.dataset.gx, { calm: doc.getElementById("calm") });
      // Kept on the stage for the browser tests (tests/test_gx_browser.py).
      if (ctl) stage.gxScene = ctl;
    };
    doc.head.appendChild(tag);
  }, { rootMargin: "200px" });
  io.observe(stage);
  // Leaving the page lets the graphics card go at once.
  win.addEventListener("pagehide", () => { if (ctl) ctl.stop(); ctl = null; });
}

function reveal(doc, win) {
  const fold = win.innerHeight;
  const wide = win.matchMedia("(min-width: 721px)").matches;
  // A form never slides in: it may be scrolled to (an address ending in
  // #show) and typed in at once, and must sit still for that.
  const items = [...doc.querySelectorAll(wide ? `${GX.REVEAL}, ${GX.REVEAL_WIDE}` : GX.REVEAL)]
    .filter((el) => el.getBoundingClientRect().top > fold && !el.querySelector("form, input, select, textarea"));
  if (!items.length) return;
  const io = new win.IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      e.target.classList.add("rv-in");
      count(e.target, win);
    }
  }, { rootMargin: "0px 0px -6% 0px" });
  items.forEach((el) => {
    el.classList.add("rv");
    // Cards in a row come in one after another.
    const row = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    el.style.setProperty("--rv-delay", `${Math.min(row, 5) * 60}ms`);
    io.observe(el);
  });
}

// Numbers marked data-count count up the first time they are seen.
function count(root, win) {
  const els = root.matches && root.matches("[data-count]") ? [root] : [...root.querySelectorAll("[data-count]")];
  for (const el of els) {
    const c = GX.parseCount(el.textContent);
    if (!c || el.dataset.counted) continue;
    el.dataset.counted = "1";
    const t0 = win.performance.now(), dur = 900;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = GX.formatCount(c, c.value * e);
      if (k < 1) win.requestAnimationFrame(step);
      else el.textContent = GX.formatCount(c, c.value);
    };
    win.requestAnimationFrame(step);
  }
}

// Cards lean a few degrees toward a mouse pointer (never on touch).
function tilt(doc, win) {
  if (!win.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  let live = null, frame = 0, last = null;
  const apply = () => {
    frame = 0;
    if (!live || !last) return;
    const r = live.getBoundingClientRect();
    const x = (last.clientX - r.left) / r.width - 0.5, y = (last.clientY - r.top) / r.height - 0.5;
    live.style.setProperty("--ry", `${(x * 6).toFixed(2)}deg`);
    live.style.setProperty("--rx", `${(-y * 6).toFixed(2)}deg`);
  };
  doc.addEventListener("pointerover", (ev) => {
    if (ev.pointerType !== "mouse") return;
    const card = ev.target.closest && ev.target.closest(GX.TILT);
    if (card === live) return;
    if (live) { live.style.removeProperty("--rx"); live.style.removeProperty("--ry"); live.classList.remove("is-tilt"); }
    live = card;
    if (live) live.classList.add("is-tilt");
  }, { passive: true });
  doc.addEventListener("pointermove", (ev) => {
    if (!live || ev.pointerType !== "mouse") return;
    last = ev;
    if (!frame) frame = win.requestAnimationFrame(apply);
  }, { passive: true });
}

function boot(doc, win) {
  const still = win.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!still && "IntersectionObserver" in win) {
    reveal(doc, win);
    tilt(doc, win);
  }
  // The 3D waits until the page has finished loading and drawn its first
  // frames, so it never slows the first view.
  const later = () => win.setTimeout(() => start3d(doc, win), 120);
  if (doc.readyState === "complete") later();
  else win.addEventListener("load", later, { once: true });
}

if (typeof document !== "undefined" && typeof window !== "undefined") boot(document, window);
if (typeof module === "object" && module.exports) module.exports = { GX };
})();
