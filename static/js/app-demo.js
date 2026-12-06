/* Hands-on app demos (1.30.0). Pretend data only: nothing is saved or sent.
   Each demo is a short guided story the visitor taps through. */
(function () {
  "use strict";
  var stage = document.getElementById("demo");
  if (!stage) return;
  var app = stage.getAttribute("data-app");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(text, cls, on) {
    var b = el("button", "btn " + (cls || "btn-solid"), text);
    b.type = "button";
    b.addEventListener("click", on);
    return b;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }

  // A guide line above the phone, and the phone itself.
  stage.textContent = "";
  var guide = el("p", "demo-guide");
  var phone = el("div", "demo-phone");
  var screen = el("div", "demo-screen");
  var bar = el("div", "demo-bar");
  phone.appendChild(screen);
  stage.appendChild(guide);
  stage.appendChild(phone);
  stage.appendChild(bar);
  function say(t) { guide.textContent = t; }
  function clear() { screen.textContent = ""; bar.textContent = ""; }
  function restart(fn) { bar.appendChild(btn("Start again", "btn-outline", fn)); }
  function toast(t) {
    var n = el("div", "demo-toast", t);
    screen.appendChild(n);
    setTimeout(function () { n.classList.add("go"); }, reduce ? 0 : 1600);
  }

  /* ---------------- RankUp: chores → a grown-up approves → progress adds up ---- */
  /* 1.35.0: in RankUp's calm words (household chores and routines kids
     actually do): today's chores and the progress they add up to, with no
     coins or levels. */
  function rankup() {
    clear();
    var total = 4, done = 1;
    say("Step 1 of 3: you're Ava. Tap Done on a chore you finished.");
    var head = el("div", "ru-head");
    var who = el("b", null, "Ava's chores today");
    var count = el("span", "ru-coins", done + " of " + total + " done");
    head.appendChild(who); head.appendChild(count);
    var lvl = el("p", "ru-lvl", "Morning routine");
    var track = el("div", "ru-xp"); var fill = el("i"); fill.style.width = (100 * done / total) + "%"; track.appendChild(fill);
    screen.appendChild(head); screen.appendChild(lvl); screen.appendChild(track);
    var list = el("ul", "ru-list");
    [["🛏️", "Make your bed"], ["🐕", "Feed the dog"], ["🍽️", "Clear the table"]].forEach(function (c) {
      var li = el("li");
      li.appendChild(el("span", null, c[0] + " " + c[1]));
      var d = btn("Done", "btn-solid btn-small", function () {
        d.disabled = true; d.textContent = "Sent ✓"; li.classList.add("sent");
        say("Step 2 of 3: now you're the grown-up. Approve Ava's chore.");
        bar.textContent = "";
        bar.appendChild(btn("Approve " + c[1].toLowerCase(), "btn-solid", function () {
          bar.textContent = "";
          done += 1; count.textContent = done + " of " + total + " done";
          count.classList.add("pop");
          fill.style.width = Math.min(100 * done / total, 100) + "%";
          li.classList.add("done");
          if (done >= total) {
            lvl.textContent = "Morning routine: all done";
            toast("All done for today. Nice work, Ava!");
            say("Step 3 of 3: every chore approved, and Ava can see her progress add up. That's RankUp.");
            restart(rankup);
          } else {
            say("Approved. Ava's progress is up to " + done + " of " + total + ". Tap Done on another chore.");
          }
        }));
      });
      li.appendChild(d); list.appendChild(li);
    });
    screen.appendChild(list);
  }

  /* ---------------- CyberLogix: fridge warms → text → fixed → food ------ */
  function cyberlogix() {
    clear();
    var temp = 37;
    say("Step 1 of 4: this fridge is fine at 37°F. Pretend the door was left open.");
    var card = el("div", "cl-card");
    card.appendChild(el("b", null, "Walk-in fridge"));
    var t = el("span", "cl-temp", temp + "°F");
    var st = el("span", "cl-ok", "Fine");
    card.appendChild(t); card.appendChild(st);
    screen.appendChild(card);
    var limit = el("p", "cl-limit", "Limit: 41°F");
    screen.appendChild(limit);
    bar.appendChild(btn("Leave the door open", "btn-solid", async function () {
      bar.textContent = "";
      say("Step 2 of 4: watching it warm up…");
      for (var i = 0; i < 9; i++) {
        temp += 1.3; t.textContent = temp.toFixed(1) + "°F";
        if (temp > 41) { st.textContent = "Too warm"; st.className = "cl-bad"; }
        await wait(260);
      }
      var sms = el("div", "cl-sms");
      sms.appendChild(el("small", null, "Text message"));
      sms.appendChild(el("p", null, "CyberLogix: Walk-in fridge is " + temp.toFixed(1) + "°F, over the 41°F limit. Check the door. Reply 1 if you're on it."));
      screen.appendChild(sms);
      say("Step 3 of 4: your phone gets a text. Tap I'm on it.");
      bar.appendChild(btn("I'm on it", "btn-solid", async function () {
        bar.textContent = "";
        sms.remove();
        say("Shutting the door… it's cooling down.");
        while (temp > 38) { temp -= 1.6; t.textContent = temp.toFixed(1) + "°F"; await wait(220); }
        st.textContent = "Fine"; st.className = "cl-ok";
        say("Step 4 of 4: it's cold again. Was the food OK?");
        bar.appendChild(btn("Food kept", "btn-solid", function () {
          bar.textContent = "";
          var rec = el("div", "cl-rec");
          rec.appendChild(el("b", null, "Saved for the inspector"));
          rec.appendChild(el("p", null, "Too warm for a few minutes · Maya was on it · Food kept"));
          screen.appendChild(rec);
          say("Everything is written down for you. That's CyberLogix!");
          restart(cyberlogix);
        }));
        bar.appendChild(btn("Thrown away", "btn-outline", function () {
          bar.textContent = "";
          var rec = el("div", "cl-rec");
          rec.appendChild(el("b", null, "Insurance pack ready"));
          rec.appendChild(el("p", null, "Times, readings and who did what, ready to send"));
          screen.appendChild(rec);
          say("It makes a pack for your insurer. That's CyberLogix!");
          restart(cyberlogix);
        }));
      }));
    }));
  }

  /* ---------------- OmniArmor: enter dates → statuses turn green ------- */
  function omniarmor() {
    clear();
    say("Step 1 of 2: this restaurant has 3 checks. Tap “Done today” on each red or amber one.");
    var score = el("p", "oa-score");
    screen.appendChild(score);
    var list = el("ul", "oa-list");
    var checks = [["Fridge temperature log", "bad", "3 days overdue"],
                  ["Fire extinguisher check", "warn", "Due in 2 days"],
                  ["Staff hand-washing training", "ok", "Fine for 41 days"]];
    function count() {
      var ok = list.querySelectorAll(".oa-ok").length;
      score.textContent = ok + " of 3 checks are fine";
      if (ok === 3) {
        toast("All clear! 🟢");
        say("Step 2 of 2: everything's green, and the dates are saved for inspectors. That's OmniArmor!");
        bar.textContent = ""; restart(omniarmor);
      }
    }
    checks.forEach(function (c) {
      var li = el("li", "oa-" + c[1]);
      var txt = el("div");
      txt.appendChild(el("b", null, c[0]));
      var when = el("span", null, c[2]);
      txt.appendChild(when);
      li.appendChild(txt);
      if (c[1] !== "ok") {
        var b = btn("Done today", "btn-solid btn-small", function () {
          li.className = "oa-ok"; when.textContent = "Done today · next due later";
          b.remove(); count();
        });
        li.appendChild(b);
      }
      list.appendChild(li);
    });
    screen.appendChild(list);
    count();
  }

  /* ---------------- Genesis: idea → plan → tick a step ----------------- */
  function genesis() {
    clear();
    say("Step 1 of 3: write your idea in a few words (or use the example).");
    var form = el("form", "gn-form");
    var input = el("input"); input.type = "text"; input.maxLength = 60;
    input.placeholder = "e.g. A dog-walking club for my street";
    input.setAttribute("aria-label", "Your idea");
    form.appendChild(input);
    form.appendChild(btn("Make my plan", "btn-solid", function () { form.requestSubmit ? form.requestSubmit() : go(); }));
    screen.appendChild(form);
    form.addEventListener("submit", function (e) { e.preventDefault(); go(); });
    function go() {
      var idea = input.value.trim() || "A dog-walking club for my street";
      screen.textContent = "";
      screen.appendChild(el("b", "gn-idea", "💡 " + idea));
      say("Step 2 of 3: here's your plan. Tick a step when you finish it.");
      var steps = ["Pick a name", "Ask 3 people if they'd use it", "Make a simple poster", "Try it for one week"];
      var list = el("ul", "gn-steps");
      var done = 0;
      var prog = el("p", "gn-prog", "0 of 4 done");
      steps.forEach(function (s) {
        var li = el("li");
        var b = btn("○ " + s, "gn-tick", function () {
          if (li.classList.contains("done")) return;
          li.classList.add("done"); b.textContent = "✓ " + s; done++;
          prog.textContent = done + " of 4 done";
          if (done === 1) {
            toast("Nice! 1 step done");
            say("Step 3 of 3: that's how Genesis works. The real one is free to use.");
            bar.textContent = "";
            var real = el("a", "btn btn-solid", "Open the real Genesis →");
            real.href = stage.getAttribute("data-genesis");
            bar.appendChild(real);
            restart(genesis);
          }
        });
        li.appendChild(b); list.appendChild(li);
      });
      screen.appendChild(prog); screen.appendChild(list);
    }
  }

  /* ---------------- Orbyt: browse a project → contact the builder (pretend) --------- */
  function orbyt() {
    clear();
    say("Step 1 of 3: builders show their own projects. Pick one to look at.");
    var projects = [["🐾", "Paw Board", "A noticeboard app for lost pets on my street"],
      ["💧", "Sip", "Reminds kids to drink water"], ["📚", "Shelf Swap", "Swap books with your neighbours"]];
    var list = el("div", "ob-paths");
    projects.forEach(function (p) {
      list.appendChild(btn(p[0] + " " + p[1], "btn-outline ob-path", function () { note(p[1], p[2]); }));
    });
    screen.appendChild(list);
    function note(name, line) {
      screen.textContent = "";
      screen.appendChild(el("b", "ob-pick", name + ": " + line));
      say("Step 2 of 3: write the builder a short message (this demo doesn't send anything).");
      var ta = el("textarea"); ta.rows = 3; ta.maxLength = 140;
      ta.placeholder = "e.g. I'd like to hear more about your plans";
      ta.setAttribute("aria-label", "Your message");
      screen.appendChild(ta);
      bar.textContent = "";
      bar.appendChild(btn("Send (pretend)", "btn-solid", function () {
        screen.textContent = "";
        var ok = el("div", "ob-sent");
        ok.appendChild(el("b", null, "Sent. ✓"));
        ok.appendChild(el("p", null, "In the real Orbyt, your message goes to the builder by email, and they reply to you directly. The builder keeps 100% of their idea."));
        screen.appendChild(ok);
        say("Step 3 of 3: that's Orbyt! Ready to see the real projects, or show yours?");
        bar.textContent = "";
        var real = el("a", "btn btn-solid", "Open the real Orbyt →");
        real.href = stage.getAttribute("data-orbyt");
        bar.appendChild(real);
        restart(orbyt);
      }));
    }
  }

  /* ---------------- AppVault: pick an app → buy (pretend) → a key ----- */
  function appvault() {
    var fee = parseInt(stage.getAttribute("data-fee"), 10) || 0;
    clear();
    say("Step 1 of 3: builders sell their finished apps here. Pick one to look at.");
    var apps = [["🗓️", "Pocket Planner", "Plan your week in two minutes", "$4.99"],
      ["🎹", "Tiny Piano", "A piano that fits in your pocket", "Free"],
      ["🧮", "Sum Snap", "Snap a sum, see the steps", "$2.00 a month"]];
    var list = el("div", "ob-paths");
    apps.forEach(function (a) {
      list.appendChild(btn(a[0] + " " + a[1] + " · " + a[3], "btn-outline ob-path", function () { look(a); }));
    });
    screen.appendChild(list);
    function look(a) {
      screen.textContent = "";
      screen.appendChild(el("b", "ob-pick", a[1] + ": " + a[2]));
      screen.appendChild(el("p", null, "You get: a download (with its SHA-256, to check it) and a licence key."));
      say("Step 2 of 3: " + (a[3] === "Free" ? "get it free" : "buy it") + " (this demo doesn't charge anything).");
      bar.textContent = "";
      bar.appendChild(btn(a[3] === "Free" ? "Get it free (pretend)" : "Buy for " + a[3] + " (pretend)", "btn-solid", function () {
        screen.textContent = "";
        var ok = el("div", "ob-sent");
        ok.appendChild(el("b", null, "Your licence key ✓"));
        ok.appendChild(el("p", "av-demo-key", "AV-DEMO-KEY0-NOT0-REAL-0000-0000"));
        ok.appendChild(el("p", null, "In the real AppVault, you pay the builder through Stripe and your key and downloads come by email. Builders keep " + (100 - fee) + "% of each sale, minus Stripe's card fees; MTRX Horizyn takes " + fee + "%."));
        screen.appendChild(ok);
        say("Step 3 of 3: that's AppVault! Ready to browse the real apps, or sell yours?");
        bar.textContent = "";
        var real = el("a", "btn btn-solid", "Open the real AppVault →");
        real.href = stage.getAttribute("data-appvault");
        bar.appendChild(real);
        restart(appvault);
      }));
    }
  }

  /* ---------------- Pilot: tap a question → instant answer ------------- */
  function pilot() {
    clear();
    say("Tap a question to see how Pilot answers straight away.");
    var bot = el("div", "pl-bot");
    var img = el("img"); img.src = "/static/pilot/pilot-robot-112.webp"; img.alt = ""; img.width = 72; img.height = 72;
    bot.appendChild(img);
    bot.appendChild(el("p", "pl-hi", "Hi! I'm Pilot. What would you like to know?"));
    screen.appendChild(bot);
    var chat = el("div", "pl-chat");
    screen.appendChild(chat);
    var qa = [["What can you do?", "I explain pages, answer questions, and point you to the right button. On the apps I use your own data, like which chores are waiting."],
              ["Do I need an AI key?", "No! Lots of answers work straight away. Add a grown-up's AI key only if you want me to answer anything at all."],
              ["Is there a Mac app?", "Yes. Pilot for Mac walks, flies and climbs on your screen, and there's a free version that runs on your Mac."]];
    var row = el("div", "pl-qs");
    qa.forEach(function (q) {
      row.appendChild(btn(q[0], "btn-outline btn-small", function () {
        chat.appendChild(el("p", "pl-you", q[0]));
        var a = el("p", "pl-ans", "…");
        chat.appendChild(a);
        setTimeout(function () { a.textContent = q[1]; }, reduce ? 0 : 500);
      }));
    });
    bar.appendChild(row);
  }

  var demos = { rankup: rankup, cyberlogix: cyberlogix, omniarmor: omniarmor,
                genesis: genesis, orbyt: orbyt, appvault: appvault, pilot: pilot };
  (demos[app] || pilot)();
})();
