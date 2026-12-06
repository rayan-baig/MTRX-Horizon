// The compact page menu on Genesis, Orbyt and AppVault (1.35.0, a <details>
// in the top bar on a phone): it closes on a tap outside it, on Escape
// (focus goes back to its button), and when one of its links is chosen.
(function () {
  "use strict";
  const menus = () => Array.from(document.querySelectorAll("details.app-menu[open]"));
  document.addEventListener("click", (e) => {
    for (const m of menus()) if (!m.contains(e.target) || (e.target.closest && e.target.closest(".app-menu-list a"))) m.open = false;
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    for (const m of menus()) { m.open = false; const s = m.querySelector("summary"); if (s) s.focus(); }
  });
})();
