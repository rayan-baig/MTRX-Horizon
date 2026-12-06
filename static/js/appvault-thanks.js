// The page Stripe sends an AppVault buyer back to (horizon/appvault.py).
// It asks once for the buyer's first licence key, with the checkout's id
// from the address; until Stripe's event has arrived the answer is
// "pending", so it asks again for a little while. The key is placed with
// textContent.
(() => {
  const $ = (id) => document.getElementById(id);
  const session = new URLSearchParams(window.location.search).get("session_id") || "";
  // The checkout's id leaves the address bar, so it isn't kept in history.
  window.history.replaceState(null, "", window.location.pathname);
  let tries = 0;

  // 1.36.0: copy the key. The button says "Copied" and the line under it
  // tells a screen reader; where the browser won't copy, the key is
  // selected so it can be copied by hand.
  $("av-t-copy").addEventListener("click", async () => {
    const ok = await window.AppVaultForm.copyKey($("av-t-key"));
    $("av-t-copy").textContent = ok ? "Copied" : "Copy";
    $("av-t-copied").textContent = ok ? "Copied. The key is on your clipboard."
      : "Your browser wouldn't copy it: the key is selected, so copy it by hand.";
  });

  async function claim() {
    tries += 1;
    let res = null;
    let data = {};
    try {
      res = await fetch("/api/appvault/claim", { method: "POST", credentials: "omit",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session }) });
      try { data = await res.json(); } catch (_) { /* not JSON */ }
    } catch (_) {
      res = null;
    }
    if (res && res.status === 200 && typeof data.key === "string") {
      $("av-t-state").textContent = "Payment received.";
      $("av-t-name").textContent = data.name || "your app";
      window.AppVaultForm.showKey($("av-t-key"), data.key);
      if (typeof data.me === "string") $("av-t-me").href = data.me;
      $("av-t-body").hidden = false;
      return;
    }
    if (res && res.status === 202 && tries < 20) {
      $("av-t-state").textContent = "Waiting for Stripe to confirm your payment…";
      window.setTimeout(claim, 3000);
      return;
    }
    $("av-t-state").textContent = res && data.error ? data.error
      : "Your payment is still being confirmed. Your licence key and My AppVault link will be in your email.";
  }

  if (!session) {
    $("av-t-state").textContent = "Your licence key and My AppVault link are in your email.";
    return;
  }
  claim();
})();
