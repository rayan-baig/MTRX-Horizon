// Pilot on the MTRX Horizyn site: the small per-app config (docs/PILOT.md).
// The shared core is in static/pilot/; this file only says who we are, where
// the visitor is, which suggestions fit each page, and where the knowledge
// pack and Genesis tools are (static/js/pilot-mtrx-pack.js, fetched only when
// Pilot is first opened). pilot.js loads this file once the page has
// loaded. The facts in data-* on Pilot's script tag come from the server's
// own settings (main.pilot_facts).
(function () {
  "use strict";
  if (!window.Pilot) return;
  // The facts and addresses are on Pilot's own script tag (templates/_pilot.html).
  const me = document.getElementById("pilot-core");
  const d = (me && me.dataset) || {};

  const PAGES = {
    "/": "Home page",
    "/genesis": "Genesis",
    "/orbyt": "Orbyt: the showcase",
    "/appvault": "AppVault: buy and sell finished apps",
    "/partners": "Partners (recommend CyberLogix AI)",
    "/bundle": "Kitchen Safety Bundle",
    "/privacy": "Privacy",
    "/terms": "Terms",
    "/brand": "Brand",
    "/early-access": "Early access",
    "/creators": "Creators",
  };
  // Genesis and Orbyt on their own addresses (1.26.0, horizon/hosts.py):
  // where each is ("/genesis", or https://genesis.mtrxhorizyn.com once
  // moved), and the main site's address once they have.
  const GENESIS = d.genesis || "/genesis";
  const ORBYT = d.orbyt || "/orbyt";
  // AppVault (1.32.0, horizon/appvault.py): where it is, and its cut, from
  // the server's one constant (appvault.FEE_PERCENT).
  const APPVAULT = d.appvault || "/appvault";
  const FEE = Number.parseInt(d.appvaultFee, 10) || 0;
  const SITE = d.site || "";
  const whole = (u) => /^https?:\/\//.test(u);
  const originOf = (u) => { try { return new URL(u).origin; } catch (_) { return ""; } };
  const here = (u) => whole(u) && originOf(u) === window.location.origin;
  // A link into Genesis or Orbyt: a path where the page is on that address.
  // (AppVault can stay on the main site while Genesis and Orbyt have moved:
  // then its path needs the main site's address in front on their pages.)
  const into = (base, rest) => {
    if (!whole(base)) return onApp && SITE ? SITE + base + rest : base + rest;
    const tail = rest.startsWith("/") ? rest : `/${rest}`;
    return here(base) ? tail : base + tail;
  };
  const onApp = here(GENESIS) || here(ORBYT) || here(APPVAULT);
  // This page, named as it is on the main site ("/genesis" on genesis.*'s "/").
  let path = (window.location.pathname.replace(/\/+$/, "") || "/");
  if (here(GENESIS)) path = path === "/" ? "/genesis" : `/genesis${path}`;
  else if (here(ORBYT)) path = path === "/" ? "/orbyt" : `/orbyt${path}`;
  else if (here(APPVAULT)) path = path === "/" ? "/appvault" : `/appvault${path}`;
  // The answers below are written with main-site paths ("/genesis#new",
  // "/orbyt#show", "/privacy"); each is sent to its right address here.
  function addressOf(target) {
    if (target === "/genesis" || /^\/genesis[#/?]/.test(target)) return into(GENESIS, target.slice(8));
    if (target === "/orbyt" || /^\/orbyt[#/?]/.test(target)) return into(ORBYT, target.slice(6));
    if (target === "/appvault" || /^\/appvault[#/?]/.test(target)) return into(APPVAULT, target.slice(9));
    return onApp && SITE ? SITE + target : target;
  }
  const links = (text) => String(text).replace(/\]\((\/(?![/\\])[^\s)]*)\)/g, (_, target) => `](${addressOf(target)})`);
  // (1.40.0: a chooser, {text, choices}, keeps its shape: its words get the links.)
  const linked = (got) => (got && typeof got === "object" && typeof got.text === "string" && Array.isArray(got.choices)
    ? { text: links(got.text), choices: got.choices.slice() } : links(got));
  const answered = (answer) => (typeof answer === "function" ? (...a) => linked(answer(...a)) : linked(answer));

  // The apps, as Orbyt's "Our apps" lists them (main.pilot_facts: from the
  // catalog, an address only once an app is open).
  let APPS = [];
  try { APPS = JSON.parse(d.apps || "[]").filter((a) => a && typeof a.name === "string"); } catch (_) { APPS = []; }
  const early = d.early === "on";
  // Words from the catalog, kept as plain words in Pilot's markdown.
  const words = (t) => String(t || "").replace(/[*_`[\]#<>]/g, "").replace(/\s+/g, " ").trim();

  // Core 1.4.0: answers Pilot gives at once, with no AI key and nothing sent
  // anywhere. Only facts the site itself shows (the catalog, templates/vortex.html).
  // ctx.label is what was typed when a typed question matched (core 1.4.2):
  // "When does RankUp open?" gets a first line about RankUp (1.27.0).
  const nameKey = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  // 1.37.0: "Can I buy RankUp today?", "Is CyberLogix out yet?": a yes-or-no about whether it's open.
  const availabilityAsk = (_, ctx) => {
    const t = String((ctx && ctx.label) || "").toLowerCase();
    return /^(so |and |hey |ok )?(is|are|can|could|do|does|has|have)\b/.test(t)
      && /\b(buy|get|use|try|download|available|out|open|ready|launched|released|live)\b/.test(t);
  };
  function appsAnswer(ctx) {
    if (!APPS.length) return "MTRX Horizyn's apps are listed on the [home page](/).";
    const typed = nameKey(ctx && ctx.label);
    const named = typed ? APPS.find((a) => { const k = nameKey(String(a.name).split(/[\s.]/)[0]); return k.length > 2 && typed.includes(k); }) : null;
    const lead = !named ? ""
      : availabilityAsk(typed, ctx) ? (named.open ? `**Yes: ${words(named.name)} is open now.**\n\n` : `**Not yet: ${words(named.name)} is still in development.**\n\n`)
        : named.open ? `**${words(named.name)}** is open now.\n\n`
          : `**${words(named.name)}** is still in development.\n\n`;
    const open = APPS.filter((a) => a.open);
    const head = open.length === 0
      ? `MTRX Horizyn makes ${APPS.length} app${APPS.length === 1 ? "" : "s"}, all in development. None is open yet:`
      : open.length === APPS.length ? `MTRX Horizyn makes ${APPS.length} app${APPS.length === 1 ? "" : "s"}, all open now:`
        : `MTRX Horizyn makes ${APPS.length} apps: ${open.length} open, ${APPS.length - open.length} in development.`;
    const list = APPS.map((a) => {
      const link = a.open && /^https?:\/\//.test(a.url || "") ? ` [Open ${words(a.name)}](${a.url})` : a.open ? " (open)" : " (in development)";
      return `- **${words(a.name)}**: ${words(a.line)}${link}`;
    });
    const hear = open.length === APPS.length ? ""
      : early ? "\n\nTo hear the day one opens, [join early access](/early-access)."
        : "\n\nTo hear when one opens, [write to us in Orbyt](/orbyt).";
    return `${lead}${head}\n\n${list.join("\n")}${hear}`;
  }

  // On Orbyt itself there's no "Open Orbyt" (1.22.0): the visitor is there.
  const onOrbyt = path === "/orbyt";
  const ORBYT_TEXT = "**Orbyt** is the showcase for projects built in Genesis: builders show their own project, keep 100% of it, "
    + "and investors and partners contact them directly. MTRX Horizyn takes no cut, and no money moves through Orbyt.\n\n"
    + "- [Show your project](/orbyt#show): for builders, 18 or over\n"
    + "- [Browse projects](/orbyt#projects): then use Contact the builder\n"
    + (early ? "- [Early access](/early-access): be first to try the apps\n" : "")
    + "- [Partner with us](/orbyt#partner): for businesses\n"
    + "- [Investors](/orbyt#invest) and [buying the company or an app](/orbyt#buy): these only start a conversation with MTRX Horizyn\n\n"
    + "Messages to MTRX Horizyn get a reply from a real person within 7 days."
    + (onOrbyt ? "" : " [Open Orbyt](/orbyt)");

  // Orbyt's "Which form is for me?" (1.22.0): a chooser, one line per kind
  // of visitor, each jumping straight to its place on this page.
  // 1.27.0: it starts by saying what Orbyt is, since on Orbyt it also
  // answers a typed "What is Orbyt?" (Orbyt has no pill of its own there).
  // 1.31.0: the showcase first.
  const FORM_CHOOSER = "**Orbyt** is the showcase for projects built in Genesis, and where you work with MTRX Horizyn. Pick the line that sounds most like you:\n\n"
    + "- **I built something in Genesis**: [Show your project](/orbyt#show). You keep 100% of it; you need to be 18 or over.\n"
    + "- **I'm looking for projects to back, join or partner with**: [Browse projects](/orbyt#projects), then use Contact the builder\n"
    + (early ? "- **I want to try the apps first**: [Early access](/early-access), and we email you the day one opens\n" : "")
    + "- **I run a business** and want to resell, connect with or recommend one of our apps: [Partner with us](/orbyt#partner)\n"
    + "- **I'd like to invest in MTRX Horizyn, or buy the company or an app**: [Investors](/orbyt#invest) or [Buying](/orbyt#buy). These only start a conversation.\n\n"
    + "No money moves through Orbyt, and nothing there is an offer of shares or any investment.";

  // The home page's Learn more cards, for the founding apps.
  const LEARN = { rankup: "/#learn-rankup", cyberlogix: "/#learn-cyberlogix", omniarmor: "/#learn-omniarmor" };
  const appLink = (a) => (a.open && /^https?:\/\//.test(a.url || "") ? `[${words(a.name)}](${a.url})`
    : LEARN[a.key] ? `[${words(a.name)}](${LEARN[a.key]})` : words(a.name));

  // Home's "What's ready today?" (1.22.0): what works today first (this
  // site's own tools, AppVault too since 1.33.0, and any app that's open),
  // then what's coming.
  function readyAnswer(ctx) {
    const open = APPS.filter((a) => a.open);
    const coming = APPS.filter((a) => !a.open);
    const ready = ["[Genesis](/genesis) (free)", "[Orbyt](/orbyt)", "[AppVault](/appvault)", ...open.map(appLink)];
    const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")}, and ${xs[xs.length - 1]}`);
    let text = `**Ready today:** ${list([...ready, "Pilot"])}.`;
    if (coming.length) {
      text += `\n\n**Coming:** ${coming.map(appLink).join(", ")}.`;
      text += early ? " [Get early access](/#early-access) to hear the day each one opens." : " [Write to us in Orbyt](/orbyt) to hear more.";
    }
    // What costs nothing, from the site's own settings: Genesis Pro and the
    // Pitch Review are named as optional extras only while they're on.
    const pro = d.pro === "on";
    const paidReview = d.review === "on";
    const free = `**Free:** Genesis${pro ? " (Genesis Pro is an optional paid extra)" : ""}, showing your project on Orbyt`
      + `${paidReview ? " (a Pitch Review is an optional paid extra)" : ""}, and answers like this one from Pilot.`;
    // 1.39.0: "isn't everything still in beta?": not everything.
    const t = ctx && typeof ctx.label === "string" ? ctx.label.toLowerCase() : "";
    if (t && CONCEPTS.notReady.test(t) && coming.length) text = `**Not everything: Genesis, Orbyt and AppVault work today; the apps are still being built.**\n\n${text}`;
    return `${text}\n\n${free}\n\nGenesis turns your idea into a plan, Orbyt is where you show it to investors and partners (or work with us), AppVault is where builders sell finished apps, and Pilot (me) answers questions.`;
  }

  // Home's "Which app fits me?" (1.22.0): a three-way chooser from the site's
  // own words, no AI needed.
  // 1.36.0: who each app is for; what it does is the app's own line from
  // the catalog (horizon/app_pages.py WORDS), the same words as the home page.
  const FIT = {
    rankup: "**For a family**",
    cyberlogix: "**For a business**",
    omniarmor: "**For a business**",
  };
  const SHORT_LINE = {
    rankup: "Household chores and routines kids actually do.",
    cyberlogix: "Fridge and freezer alarms that call you.",
    omniarmor: "Safety checklists that count the deadlines.",
  };
  // What each business app is for, in a business's own words (the apps' lines, horizon/app_pages.py WORDS).
  const NEED = {
    cyberlogix: /\b(fridges?|freezers?|temperatures?|temps?|chillers?|cold (rooms?|stores?|storage)|too warm|gets? warm|sensors?|alarms?)\b/,
    omniarmor: /\b(hygiene|food safety|safety (checks?|checklists?|records?|deadlines?|rules|inspections?|paperwork)|inspect\w*|compliance|checklists?|deadlines?|cleaning (checks?|records?|logs?|schedules?)|health and safety|fire (safety|checks?|drills?)|audits?|risk assessments?|certificates?|certs?|calibrat\w*|(gas|electrical|pat) (safety|tests?|testing)|test (kit|equipment)|(when|what)( \w+){0,4} (is|are|comes?|falls?) due|due dates?|renewal dates?|maintenance (records?|schedules?|checks?))\b/,
  };
  // An app's line inside a sentence: "fridge and freezer alarms that call you".
  function lineOf(a) {
    const t = words((a && a.line) || SHORT_LINE[a && a.key] || "").replace(/[.!]+$/, "");
    return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
  }
  // 1.38.0: a parent's question about chores or kids, and nothing about a
  // business ("my boys never help around the house"), gets the family app itself.
  function fitAnswer(ctx) {
    const t = asked(ctx);
    const family = APPS.filter((a) => /famil/i.test(FIT[a.key] || ""));
    if (family.length === 1 && (CONCEPTS.kids.test(t) || CONCEPTS.chores.test(t)) && !CONCEPTS.biz.test(t)) {
      return appAbout({ ...ctx, label: words(family[0].name) });
    }
    // 1.39.0: a business need that one app answers ("food hygiene checks":
    // OmniArmor.ai; "the freezer gets warm": CyberLogix AI) gets that app;
    // a need both answer gets both, briefly.
    const need = APPS.filter((a) => NEED[a.key] && NEED[a.key].test(t));
    if (need.length === 1) return appAbout({ ...ctx, label: words(need[0].name) });
    if (need.length > 1) return need.map((a) => appAbout({ ...ctx, label: words(a.name) }).split("\n\n")[0]).join("\n\n") + "\n\n[See all the apps](/#apps)";
    const rows = APPS.filter((a) => FIT[a.key]).map((a) => `- ${FIT[a.key]}, ${lineOf(a)}: ${appLink(a)}${a.open ? "" : " (in development)"}`);
    if (!rows.length) return "MTRX Horizyn's apps are on the [home page](/): household chores and routines for families, and alarms and checklists for businesses.";
    const soon = APPS.some((a) => FIT[a.key] && !a.open);
    return `Which sounds like you?\n\n${rows.join("\n")}`
      + (soon && early ? "\n\n[Get early access](/#early-access) to hear the day yours opens." : "")
      + "\n\nGot an idea of your own instead? [Genesis](/genesis) turns it into a plan, free.";
  }

  // "Why is there a kids app here?" (1.34.0): the company's one idea, for
  // builders, businesses and families, with the apps' own lines (FIT).
  function storyAnswer() {
    const named = (key, fallback) => { const a = APPS.find((x) => x.key === key); return a ? appLink(a) : fallback; };
    const said = (key) => lineOf(APPS.find((x) => x.key === key) || { key });
    return "**MTRX Horizyn makes software that keeps people on top of what matters**, at work and at home:\n\n"
      + "- **For builders:** [Genesis](/genesis), [Orbyt](/orbyt) and [AppVault](/appvault), to plan an idea, show it and sell it.\n"
      + `- **For businesses:** ${named("cyberlogix", "CyberLogix AI")}, ${said("cyberlogix")}, and ${named("omniarmor", "OmniArmor.ai")}, ${said("omniarmor")}.\n`
      + `- **For families:** ${named("rankup", "RankUp")}, ${said("rankup")}.\n\n`
      + "The same idea each time: the important things don't slip. [About MTRX Horizyn](/#company)";
  }

  // What happens once a builder shows a project (1.31.0), from the page,
  // the terms and the privacy page.
  const AFTER_SEND = "**A quick check first:** your listing goes public once MTRX Horizyn approves it, and we email you a private "
    + "link to edit, hide or delete it, or turn messages off. When someone uses Contact the builder, their message comes to your "
    + "email and you reply to them directly. Your email is never shown, and MTRX Horizyn isn't part of any deal.";
  // Orbyt's "Who owns my idea?" (1.27.0; 1.31.0: the showcase's promises).
  const OWN_IDEA = "**Who owns my idea?** You do: 100% of it. MTRX Horizyn takes no cut, no equity and no ownership, and "
    + "doesn't see or join any deal. Showing it on Orbyt only lets MTRX Horizyn display your listing until you remove it.\n\n"
    + "**Can people copy it?** Listings are public: anyone can see them, including people who may copy ideas. So share only "
    + "what you're happy to make public, and keep anything confidential out.\n\n"
    + "[Show your project](/orbyt#show)";

  // Orbyt Pitch Review (horizon/orbyt_review.py): only while the server says
  // it is offered (main.pilot_facts), with its price and days from the
  // settings. Nothing beyond what the terms promise.
  const review = d.review === "on";
  const reviewDays = Number(d.reviewDays) || 0;
  // "ai": the review is written by AI and sent usually within an hour; the
  // idea goes to an AI service, which the grown-up agrees to at checkout.
  const reviewAi = review && d.reviewMode === "ai";
  const REVIEW = reviewAi
    ? "A **Pitch Review** is optional feedback before you publish: send your project privately with **Get feedback first**, then get an **AI-written review** of it, "
      + "usually within an hour. It says what's strong, what to fix, your next 3 steps, and whether it's ready to show on Orbyt. "
      + "To write it, the idea you sent (not your name or email) goes to an AI service, and the grown-up (18+) who pays agrees to that at checkout. "
      + `It's one payment of ${words(d.reviewPrice)} (not a subscription), through Stripe. `
      + `If it isn't with you within ${reviewDays} day${reviewDays === 1 ? "" : "s"}, or we can't review your idea, you get a full refund.\n\n`
      + "Showing your project on Orbyt is free with or without one. [Get feedback first](/orbyt#pitch)"
    : review
    ? `A **Pitch Review** is optional feedback before you publish: send your project privately with **Get feedback first**. A real person at MTRX Horizyn `
      + `writes you a personal review of it: what's strong, what to fix, your next 3 steps, and whether it's ready to show on Orbyt. `
      + `It's emailed within ${reviewDays} day${reviewDays === 1 ? "" : "s"}, for one payment of ${words(d.reviewPrice)} (not a subscription). `
      + "A grown-up (18+) pays through Stripe. If it's late, or we can't review your idea, you get a full refund.\n\n"
      + "Showing your project on Orbyt is free with or without one. [Get feedback first](/orbyt#pitch)"
    : "";

  // AppVault (1.32.0): the answers, from the page, the terms and the
  // privacy page. The fee is the server's (data-appvault-fee).
  const fee = FEE ? `${FEE}%` : "a small share";
  const keep = FEE ? `${100 - FEE}%` : "the rest";
  const APPVAULT_TEXT = "**AppVault** is where builders sell finished apps they made, and where you can buy them or get free ones. "
    + "You get a download or a link to the builder's own web app, plus a licence key: apps never run on this site.\n\n"
    + `- **The cut:** MTRX Horizyn takes ${fee} of each sale, and nothing else: no ownership, no equity and no claim on the app. `
    + `The builder keeps ${keep}, minus Stripe's card fees.\n`
    + "- **Prices:** free, one-time, or monthly.\n"
    + `- **How it differs from Orbyt:** Orbyt is free and only for showing a project to investors and partners. AppVault is where you sell, and it takes ${fee} of sales.\n\n`
    + "[Browse apps](/appvault#browse) or [sell your app](/appvault#sell).";
  const APPVAULT_PAID = "**Sellers are paid by Stripe, straight to their own account.** A builder connects their own Stripe account "
    + "before a paid app goes on sale. Each sale is theirs: they're the seller on the buyer's receipt, and Stripe pays them out.\n\n"
    + `- **What they keep:** ${keep} of each sale, minus Stripe's own card fees, which Stripe charges the builder. MTRX Horizyn takes ${fee}.\n`
    + "- **Refunds:** the builder refunds from their Stripe dashboard (ask them first). MTRX Horizyn can refund too, if something's gone wrong.\n"
    + "- **Tax:** sellers look after their own tax, such as VAT or sales tax where it applies.\n\n"
    + "[Sell your app](/appvault#sell) (18 or over)";
  const APPVAULT_KEY = "**A licence key** comes with each purchase (and each free app): shown once, and emailed to you with your "
    + "private **My AppVault** link, where your downloads and keys are.\n\n"
    + "- A builder's app can ask AppVault whether a key is good: valid, one-time or monthly, and until when. Never who bought it.\n"
    + "- A monthly key stops working when the subscription ends, or when a payment fails and Stripe stops trying.\n"
    + "- Lost it? **Make a new key** in My AppVault (the old one stops working), or ask for your link again on AppVault.\n\n"
    + "[Send me my link again](/appvault#mine)";
  const APPVAULT_AGE = "**Sellers must be 18 or over.** Buyers must be 18 or over, or have a parent or guardian's permission. "
    + "Browsing is for everyone.\n\n[Browse apps](/appvault#browse)";
  const APPVAULT_REFUND = "**Refunds come from the builder**, who's the seller: ask them first, from the support link on the app. "
    + "They refund from their Stripe dashboard. If something's gone wrong (the app was removed, or the builder doesn't answer), "
    + `MTRX Horizyn can refund it, and then its ${fee} is refunded too. A refunded purchase's licence key stops working.\n\n`
    + "[The AppVault rules](/terms#appvault)";
  const APPVAULT_VS = `**Orbyt is free and only for showing your project:** no money moves through it, and you keep 100%. `
    + `To sell a finished app, use **AppVault**: buyers pay you through Stripe, and MTRX Horizyn takes ${fee} of each sale and nothing else.\n\n`
    + "[Sell it on AppVault](/appvault#sell) or [show it on Orbyt](/orbyt#show).";

  // 1.34.0: more of what builders ask, from the same pages (the terms, the
  // privacy page, the forms and the emails). Every number is the server's:
  // the AppVault cut (data-appvault-fee) and the Pitch Review's price.
  const FEE_CENTS = FEE ? Math.floor((1000 * FEE + 50) / 100) : 0; // on a $10.00 sale, as appvault.fee_cents
  const dollars = (c) => `$${(c / 100).toFixed(2)}`;
  const reviewPriceText = words(d.reviewPrice);
  const ORBYT_CUT = "**No: Orbyt takes no cut.** Showing your project is free, MTRX Horizyn takes no equity and no share of it, "
    + "and no money moves through Orbyt: investors and partners contact you directly, and any deal is between you."
    + (review ? ` The only paid thing is an optional ${reviewPriceText} Pitch Review, for feedback before you publish.` : "")
    + `\n\nSelling a finished app is different: on [AppVault](/appvault), MTRX Horizyn takes ${fee} of each sale, and nothing else.`
    + "\n\n[Show your project](/orbyt#show)";
  const EQUITY = "**No. MTRX Horizyn never takes equity, shares or ownership** of your idea or your app.\n\n"
    + "- **Genesis** is free, and your ideas stay in this browser.\n"
    + "- **Orbyt** is free: no cut, and no money moves through it.\n"
    + `- **AppVault** takes ${fee} of each sale, and nothing else.\n\n`
    + "Whatever you make stays 100% yours.";
  const ORBYT_CONTACT = "**Through Contact the builder**, on each listing. An investor or partner writes their message there, and it "
    + "comes to the builder by email, with the sender's address to reply to. The builder answers them directly: MTRX Horizyn "
    + "doesn't see the replies or join any deal, and the builder's email is never shown.\n\n"
    + "Builders can turn messages off any time with their private manage link.\n\n[Browse projects](/orbyt#projects)";
  const ORBYT_EDIT = "**Use your private manage link.** We email it to you when you send your listing, and with every email about it. "
    + "With it you can edit, hide or delete your listing, or turn messages off.\n\n"
    + "Editing the public text sends it for another quick check, and it's hidden until then. Keep the link to yourself: "
    + "anyone with it can change your listing.";
  const ORBYT_EMAIL = "**Yes: your email is never shown on Orbyt.** We use it only to send your private manage link, news about your "
    + "listing, and the messages people send with Contact the builder. When you reply to someone, they see your address, "
    + "because you're writing to them.\n\nKeep email addresses and phone numbers out of the public text. [Privacy](/privacy#showcase)";
  const ORBYT_APPROVED = "**There's no set wait.** A person at MTRX Horizyn checks each new listing, and each edit to its public text, "
    + "and we email you once it's public. If it isn't approved, we email you, and you can change it and send it again "
    + "with your manage link.\n\n[Show your project](/orbyt#show)";
  const ORBYT_SAFE = "**Here's how Orbyt keeps it calm:**\n\n"
    + "- A person at MTRX Horizyn checks every listing before it goes public.\n"
    + "- Your email is never shown. Messages come to your inbox, and you choose whether to reply.\n"
    + "- Your manage link lets you hide or delete your listing, or turn messages off, any time.\n"
    + "- Listings are public, so share only what you're happy for anyone to see.\n\n"
    + "MTRX Horizyn doesn't check who sends a message or join any deal, so take your time and check anyone before you agree to anything.";
  const APPVAULT_FEE = `**MTRX Horizyn takes ${fee} of each AppVault sale**, and nothing else: no ownership, no equity and no claim on the app. `
    + `The builder keeps ${keep}, minus Stripe's own card fees. Free apps cost nothing to list or to get.\n\n`
    + "Showing a project on Orbyt is free, with no cut.\n\n[Open AppVault](/appvault)";
  const APPVAULT_KEEP = `**You keep ${keep} of each sale**, minus Stripe's own card fees, which Stripe charges you. MTRX Horizyn takes ${fee}, and nothing else.`
    + (FEE_CENTS ? `\n\nFor example, on a $10.00 sale MTRX Horizyn's fee is ${dollars(FEE_CENTS)}, and ${dollars(1000 - FEE_CENTS)} is yours before Stripe's fees.` : "")
    + ` On a monthly price it's ${fee} of each payment. Free apps cost nothing.\n\n[Sell your app](/appvault#sell)`;
  const APPVAULT_WHEN = "**Stripe pays you, on Stripe's own payout schedule.** Each sale goes straight to your own Stripe account "
    + "(MTRX Horizyn never holds the money), and Stripe sends it on to your bank on the schedule in your Stripe account. "
    + "Your manage link opens your Stripe dashboard and shows your sales.\n\n"
    + `You keep ${keep} of each sale, minus Stripe's card fees. [Sell your app](/appvault#sell)`;
  const APPVAULT_SELL = "**Use Sell your app on this page** (18 or over): your app's name, one line, a description, the category, "
    + "platforms and price (free, one-time or monthly), and your email (never shown). After a quick check it's public.\n\n"
    + "With the private manage link we email you, upload your app (or give your web-app link) and, for a paid app, connect "
    + `your own Stripe account. Buyers pay you directly, and MTRX Horizyn takes ${fee} of each sale.\n\n[Sell your app](/appvault#sell)`;
  const APPVAULT_OWN = "**You do: your app stays 100% yours.** MTRX Horizyn takes " + fee + " of each sale and nothing else, "
    + "with no ownership, no equity and no claim on the app. You can hide or delete your listing any time with your manage link.\n\n"
    + "Only list an app that's yours to sell: no copied code.\n\n[The AppVault rules](/terms#appvault)";
  const APPVAULT_SUBSCRIPTION = "**Yes: a price can be monthly.** Buyers subscribe through Stripe and can cancel any time in My AppVault "
    + `(it lasts until the end of the time paid for). MTRX Horizyn takes ${fee} of each payment.\n\n`
    + "Each subscriber gets a licence key that stops working when the subscription ends, and your app can ask AppVault whether a "
    + "key is still good. Prices can also be free or one-time.\n\n[Sell your app](/appvault#sell)";
  const APPVAULT_ACCOUNT = "**No accounts on AppVault.**\n\n"
    + "- **Buying or getting an app:** we email you a private **My AppVault** link with your downloads, licence keys and subscriptions. Lost it? We send it again.\n"
    + "- **Selling:** we email you a private **manage link** to upload your app, edit your listing and see your sales. "
    + "For a paid app you connect your own Stripe account, which Stripe pays you through.\n\n[Send me my link again](/appvault#mine)";
  const APPVAULT_SAFE = "**Every new listing, edit and file is checked before buyers see it.** A check can't test every app fully, "
    + "so it isn't a promise that an app is safe or works.\n\n"
    + "- Each download shows its SHA-256, so you can check the file is the one that was checked.\n"
    + "- Payments are taken by Stripe, on its own checkout page: card details never reach MTRX Horizyn.\n"
    + "- Something wrong? Ask the builder first. MTRX Horizyn can take an app down, and refund a purchase if something's gone wrong.\n\n"
    + "[The AppVault rules](/terms#appvault)";
  const APPVAULT_EDIT = "**Use your private manage link**, emailed when you list your app. With it you can edit the listing, upload "
    + "your app and new versions, connect Stripe, see your sales, and hide or delete the listing.\n\n"
    + "Each edit and each new file is checked before buyers see it. Keep the link to yourself: anyone with it can change your listing.";
  const APPVAULT_APPROVED = "**There's no set wait.** A person at MTRX Horizyn checks each new listing, edit and file, and we email you "
    + "when your app is approved. A paid app goes on sale once your Stripe account is connected, and buyers see it once it has an "
    + "approved file or a web-app link.\n\n[Sell your app](/appvault#sell)";
  const APPVAULT_EMAIL = "**Your email is never shown on AppVault.**\n\n"
    + "- **Sellers:** we use it only for your private manage link and news about your listing and sales.\n"
    + "- **Buyers:** we use it only to send your licence key and My AppVault link. The seller doesn't get your email from us: "
    + "they see their sales as totals.\n\nCard details go to Stripe, never to us. [Privacy](/privacy#appvault)";
  // Genesis (1.34.0): "Will you steal my idea?", "How do I sell it?" and "Show it to investors".
  // 1.42.1: no "share only what you're happy for anyone to see" here (Orbyt's
  // words for a public listing): in Genesis nobody sees it, so it said the opposite.
  const GENESIS_OWN = "**No. Your idea is 100% yours, and MTRX Horizyn never sees it.** Genesis keeps your projects in this browser "
    + "only, with no account. The only words that ever leave it are the few you choose to send with Ask Genesis (the name, "
    + "one line, who it's for, the stage and your question), to write the answer, and they aren't stored.\n\n"
    + "MTRX Horizyn takes no cut, equity or ownership. Nothing goes public unless you choose to show it on Orbyt yourself.";
  const GENESIS_SELL = "**When it's finished, sell it on AppVault.** In your project, **Built it? Sell it on AppVault** fills in the sell "
    + "form from it (its name, one line and who it's for). After a quick check it's public, buyers pay you through Stripe, "
    + `and MTRX Horizyn takes ${fee} of each sale, and nothing else. Sellers must be 18 or over.\n\n[Sell your app](/appvault#sell)`;
  const GENESIS_SHOW = "**Show it on Orbyt, free.** In your project, **Show it on Orbyt** fills in the listing from it. After a quick "
    + "check it's public, and investors and partners reach you with Contact the builder: your email is never shown, and you "
    + "keep 100%.\n\nShowing a project is for 18 and over; if you're younger, a parent or guardian can publish it for you.\n\n"
    + "[Show your project](/orbyt#show)";

  // Orbyt's "Bring a Genesis project" (1.34.0), from genesis.js and the privacy page.
  const GENESIS_BRING = "**In Genesis, open your project and press Show it on Orbyt.** This form fills in from it: its name, "
    + "one line and who it's for. It passes from page to page inside this browser, and nothing is sent until you "
    + "press the button to send your listing. Then add the rest, and it goes public after a quick check.\n\n"
    + "[Open Genesis](/genesis) or [show your project](/orbyt#show)";

  const START_IDEA = "**Genesis** turns an idea into a plan, one small step at a time. It's free, needs no account, and your ideas stay in "
    + "this browser.\n\n1. Write it in three lines: a name, one line about it, and who it's for.\n2. Tick off easy steps from Spark to Launch.\n\n"
    + "[Start my idea](/genesis#new) or [try an example](/genesis#example).";

  // Genesis's "Show my projects" and "What's my next step?" (1.22.0):
  // answered at once from this browser's own Genesis data (the page's
  // window.GenesisBridge), with no AI key, and nothing is sent anywhere.
  const bridge = () => (path === "/genesis" && window.GenesisBridge && typeof window.GenesisBridge.mine === "function"
    ? window.GenesisBridge : null);
  const NONE_YET = "There are no projects in this browser yet. [Start my idea](/genesis#new), or [try an example](/genesis#example) to see how it works.";
  const PRIVATE = "This comes from this browser only: nothing was sent anywhere.";
  const stop = (t) => (/[.!?]$/.test(t) ? t : `${t}.`);
  const where = (p) => `${words(p.stage)}, ${words(p.done).replace(/\s*\(\d+%\)$/, "")} done`;
  const openLink = (p) => (/^[A-Za-z0-9-]{1,64}$/.test(p.id || "") ? ` [Open ${words(p.name)}](/genesis#p/${p.id})` : "");
  function projectsAnswer() {
    const g = bridge();
    if (!g) return "Your projects are on the [Genesis page](/genesis), kept in this browser.";
    const list = g.mine();
    if (!list.length) return NONE_YET;
    const shown = list.slice(0, 8).map((p) => `- **${words(p.name)}** (${where(p)}). Next: ${stop(words(p.next))}${openLink(p)}`);
    const more = list.length > shown.length ? `\n\n…and ${list.length - shown.length} more on the page.` : "";
    return `You have ${list.length} project${list.length === 1 ? "" : "s"} in this browser, most recent first:\n\n${shown.join("\n")}${more}\n\n${PRIVATE}`;
  }
  function nextAnswer() {
    const g = bridge();
    if (!g) return "Open a project on the [Genesis page](/genesis): its next step is at the top.";
    const p = g.nextOf("");
    if (!p) return NONE_YET;
    const id = /^[A-Za-z0-9-]{1,64}$/.test(p.id || "") ? p.id : "";
    const go = id ? ` [Open ${words(p.name)}](/genesis#p/${id}) to tick it off.` : "";
    if (p.next === "Every step is done") return `Every step of **${words(p.name)}** is done. Well done! [Start your next idea](/genesis#new).\n\n${PRIVATE}`;
    return `For **${words(p.name)}** (${where(p)}), your next step is:\n\n**${words(p.next)}**\n\n`
      + `One small step is enough for today.${go}\n\n${PRIVATE}`;
  }

  // Genesis's "Help with today's spark" (1.25.0): a tip, and a jump to the
  // spark box, from this page alone: no AI key, and nothing sent anywhere.
  // With a key added, the visitor can still ask Pilot for ideas.
  function sparkAnswer() {
    const g = bridge();
    const s = g && typeof g.spark === "function" ? g.spark() : null;
    if (!s) return "Today's spark is on the [Genesis page](/genesis#spark): one line is enough.";
    const prompt = `Today's spark: **${words(s.prompt)}**`;
    if (s.answer) {
      return `${prompt}\n\nYou've answered it already: “${words(s.answer)}”. Nice! `
        + `[Open your spark](/genesis#spark) to change it, or turn it into a project with 3 first steps.\n\n${PRIVATE}`;
    }
    return `${prompt}\n\nA quick way in:\n\n`
      + "- Think of one small thing that annoyed you, a friend or someone at home this week.\n"
      + "- Ask: what if it were easier? Your answer is the idea.\n"
      + "- Write it in one line. It doesn't need to be perfect: you can change it later.\n\n"
      // 1.27.0: one example answer to today's very spark (genesis-store.js SPARK_EXAMPLES).
      + (s.example ? `For today's spark, one line could be: “${words(s.example)}”\n\n` : "")
      + `[Write my spark](/genesis#spark)\n\n${PRIVATE}`;
  }

  // ---------------------------------------------------------------- 1.28.0: more built-in answers
  // Questions visitors type with no AI key, answered from the site's own
  // words (the privacy page, the terms, Orbyt's "Before you send", the
  // Genesis page). Nothing here is sent anywhere.
  const pro = d.pro === "on";
  const proPrice = words(d.proPrice);
  // 1.41.0: the yearly price as the Genesis page shows it (Stripe's figure;
  // "" while it can't be read), and whether there's a yearly plan at all.
  const proYearly = d.proYearly === "on";
  const proYear = /^[^<>[\]()*_`]{1,24}$/.test(String(d.proYear || "")) ? words(d.proYear) : "";
  const proMonthsFree = Number.parseInt(d.proMonthsFree, 10) || 0;
  const PRIVACY = "**Yes, MTRX Horizyn keeps very little:**\n\n"
    + "- No accounts, no cookies for visitors, and no tracking or ads.\n"
    + "- **Genesis** keeps your projects in this browser only. The only words that leave it are the ones you choose to send with Ask Genesis.\n"
    + "- **Orbyt** keeps messages you send MTRX Horizyn only to reply, for up to 365 days. A showcase listing is public, but your email is never shown.\n"
    + "- **Pilot** (me): answers like this one stay on your device. With your own AI key, what you send goes straight from this browser to the AI company you chose, never to us.\n\n"
    + "[Read the privacy page](/privacy)";
  const MADE = "**MTRX Horizyn** made this site: a small independent software company, and the parent company of "
    + "CyberLogix AI, OmniArmor.ai and RankUp. It made Genesis, Orbyt, AppVault and me, Pilot, too.\n\n"
    + "[About MTRX Horizyn](/#company), or [write to us in Orbyt](/orbyt).";
  const PILOT_TEXT = "I'm **Pilot**, the helper in the corner of every MTRX Horizyn page.\n\n"
    + "- **With no key**, I answer questions about this site, Genesis, Orbyt and the apps, right here: nothing you type leaves this browser.\n"
    + "- **With a grown-up's own AI key** (18+, added in my settings), I can answer anything, explain a page and help with your idea. "
    + "The key and what you send go straight to the AI company you chose, never to MTRX Horizyn.";
  // What a greeting gets: hello, and what works with no key on this page.
  const GREETINGS = {
    "/": "**Is Genesis free?** or **Which app fits me?** below, or tell me your idea",
    "/genesis": "**Show my projects** or **What's my next step?** below, or type \"Give me an idea\"",
    "/orbyt": "**Which form is for me?** or **Who owns my idea?** below, or type \"Can I show my project at 16?\"",
    "/appvault": "**What is AppVault?** or **How do sellers get paid?** below, or type \"How do refunds work?\"",
  };
  const greeting = () => `Hi! I'm **Pilot**. Even without an AI key I can help here: try ${GREETINGS[path] || "the buttons below"}.`;
  const IDEA = "Great, let's turn it into a plan! **Genesis** does that, free, one small step at a time:\n\n"
    + "1. Write it in three lines: a name, one line about it, and who it's for.\n2. Tick off easy steps from Spark to Launch.\n\n"
    + "Your idea stays in this browser. [Start my idea](/genesis#new)";
  // "Give me an idea" (Genesis): one of Genesis's own example ideas (the
  // ones "Try an example" fills the form with), and that button.
  function exampleIdea() {
    const S = window.GenesisStore;
    const e = S && typeof S.example === "function" ? S.example() : null;
    const one = e && e.name ? e : { name: "Plant Pal", pitch: "Reminds you to water your plants, and tells you how much", audience: "people who keep forgetting their houseplants", index: 0 };
    // 1.29.0: "Try it" fills the form with this very example (#example/N,
    // genesis.js), not another one picked at random.
    const at = Number.isInteger(one.index) && one.index >= 0 && one.index < 100 ? `/${one.index}` : "";
    return `Here's one to start from: **${words(one.name)}**. ${stop(words(one.pitch))} It's for ${stop(words(one.audience))}\n\n`
      + `[Try this example](/genesis#example${at}) to see it as a plan, or [start your own](/genesis#new). `
      + "Stuck? Think of one small thing that annoyed you this week: making it easier is an idea.";
  }
  // Genesis's price (1.28.0): free, and Genesis Pro only while it's on (the
  // page shows nothing about Pro otherwise), with the price from the settings.
  const PRO_TEXT = `**Genesis Pro** is an optional extra for people who ask Genesis for help a lot: more Ask Genesis answers, `
    + "longer answers plus a four-week plan, website words and price ideas, a private cloud backup, and a project download as a tidy plan. "
    + `It's ${proPrice} a month, paid by a grown-up, and you can cancel any time. Genesis itself stays free. [See Genesis Pro](/genesis#pro)`;
  const ALSO_FREE = `**Also free:** showing your project on Orbyt${review ? " (a Pitch Review is an optional paid extra)" : ""}, and answers like this one from Pilot.`;
  function freeAnswer(ctx) {
    const asked = String((ctx && ctx.label) || "").toLowerCase();
    if (/\bpro\b/.test(asked)) {
      return pro ? `${PRO_TEXT}\n\n${ALSO_FREE}`
        : "**Genesis is free**, and there's nothing to buy for it right now: every project, step and spark costs nothing.\n\n[Start my idea](/genesis#new)";
    }
    if (/\bgenesis\b/.test(asked) || path === "/genesis") {
      return `${genesisFreeLead(asked)} no account, nothing to pay, and your ideas stay in this browser.`
        + (pro ? ` Genesis Pro (${proPrice} a month) is an optional extra for people who ask Genesis for help a lot.` : "")
        + `\n\n${ALSO_FREE}\n\n[Start my idea](/genesis#new)`;
    }
    // "Is it free?", "How much does it cost?": everything free first, then
    // the optional extras that are on.
    const extras = [pro ? `Genesis Pro (${proPrice} a month)` : "", review ? `a Pitch Review (${words(d.reviewPrice)}, once) for feedback before you publish` : ""].filter(Boolean);
    // 1.37.0: a yes-or-no question gets its Yes or No first ("Do I have to
    // pay?", "Do you need my card?": No; "Is everything free?": Yes).
    const lead = /\b(cards?|credit|debit|card details|bank details)\b/.test(asked) ? "**No: you don't pay or give card details** to use Genesis, Orbyt or me. "
      : /\b(have to|need to|must|got to|do i need|do you need|hidden|catch)\b/.test(asked) && /\b(pay|paid|money|charges?|fees?|costs?|anything|catch)\b/.test(asked) ? "**No: you don't have to pay anything.** "
        : /^(so |and |hey |ok )?(is|are)\b.*\b(everything|all|this site|the site|it all)\b.*\bfree\b/.test(asked) ? "**Yes.** " : "";
    return `${lead}**Free:** Genesis, showing your project on Orbyt, and answers like this one from Pilot.`
      + (extras.length ? `\n\n**Optional paid extras:** ${extras.join(" and ")}. A grown-up pays.` : "")
      + "\n\n[Start my idea](/genesis#new), free.";
  }
  // "Is my idea saved?" (Genesis): where it is kept, from the privacy page.
  const SAVED = "**Your projects are saved in this browser**, as you go, with no account. They stay on this device until "
    + "you delete them or clear this site's data, so they aren't on your other devices or browsers. To keep a copy, use "
    + `**Download** under your projects${pro ? " (Genesis Pro adds a private cloud backup)" : ""}.\n\n${PRIVATE}`;
  // 1.37.0: "What happens if I clear my cookies?", "I use incognito": what clearing does, first.
  function savedAnswer(ctx) {
    const t = String((ctx && ctx.label) || "").toLowerCase();
    if (!/\b(clear\w*|wipe\w*|cookies?|cache|history|incognito|private (window|browsing|mode)|reset)\b/.test(t)) return SAVED;
    return "**Your projects are saved in this browser, so clearing this site's data (its cookies and site data) deletes them.** "
      + "Before you clear it, use **Download** under your projects to keep a Genesis file, then press **Import** afterwards to bring them back. "
      + "A private (incognito) window forgets them when it closes."
      + (pro ? " Genesis Pro adds a private cloud backup." : "") + `\n\n${PRIVATE}`;
  }
  // Orbyt's age rules, from the page and the terms (1.31.0): showing a
  // project is for 18 and over, because investors and strangers can contact
  // the builder; a parent or guardian can publish it for someone younger.
  // The age typed ("I'm 11", "i am 10", "a 12 year old"), or 0.
  function typedAge(ctx) {
    const asked = String((ctx && ctx.label) || "").toLowerCase().replace(/[’]/g, "'");
    const m = asked.match(/\b(?:i'?m|i am|im|age|aged)\s+(?:only |just )?(\d{1,2})\b/) || asked.match(/\b(\d{1,2})\s*(?:years?|yrs?|yo)\b/)
      // 1.40.0: "am I too old at 75?", "is 75 too old to start?"
      || asked.match(/\b(?:at|is) (\d{2})\b(?=.*\btoo (?:old|young)\b)|\b(\d{2}) (?:is )?too (?:old|young)\b|\btoo (?:old|young)(?: \w+){0,4} at (\d{2})\b/);
    if (m) return Number(m[1] || m[2] || m[3]);
    // 1.39.0: an age in words ("she's fifteen", "my son of eleven").
    const said = asked.match(/\b(ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/);
    return said ? 10 + ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"].indexOf(said[1]) : 0;
  }
  const ADULT_WHY = "because investors and strangers can contact the builder";
  function ageAnswer(ctx) {
    const age = typedAge(ctx);
    const lead = !age ? `**You need to be 18 or over to show a project on Orbyt**, ${ADULT_WHY}. If you're under 18, ask a parent or guardian to publish it for you.`
      : age < 18 ? `**At ${age}, ask a parent or guardian to publish your project for you.** Orbyt's showcase is for 18 and over, ${ADULT_WHY}.`
        : /\btoo old\b/.test(String((ctx && ctx.label) || "").toLowerCase()) ? `**No: at ${age}, you can show your project yourself.**`
          : "**Yes: you can show your project yourself.**";
    return `${lead} Either way, the idea stays 100% yours, and you can keep building it in [Genesis](/genesis), free.\n\n[Show your project](/orbyt#show)`;
  }
  // Home's "How old do I have to be?", "Can kids use this?" (1.29.0): anyone
  // can use the site; Orbyt's own age rules (the page, the terms); and what
  // needs a grown-up (an AI key, and the paid extras that are on).
  function homeAgeAnswer(ctx) {
    const age = typedAge(ctx);
    const paid = [pro ? "Genesis Pro" : "", review ? "a Pitch Review" : ""].filter(Boolean);
    const grown = `- **For grown-ups (18+):** showing a project on Orbyt, and adding an AI key for me (the AI companies require it)${paid.length ? `, and paying for ${paid.join(" or ")}` : ""}.`;
    const rule = "- **Orbyt's rules:** the showcase is for 18 and over (a parent or guardian can publish a project for someone younger). "
      + "To send us the partner form, under 13, a parent or guardian sends it for you.";
    const go = "\n\n[Start my idea](/genesis#new), or [see Orbyt](/orbyt).";
    // 1.39.0: "Am I too old?" is a No: nobody is (the Yes read as "you are").
    if (age >= 18 && /\btoo old\b/.test(String((ctx && ctx.label) || "").toLowerCase())) return `**No: you can use everything here, at ${age} or any age over 18.** There's no account to make.${go}`;
    if (age >= 18) return `**Yes, you can use everything here.** There's no account to make.${go}`;
    if (age) {
      return `**At ${age}, you can plan your idea in Genesis and ask me questions.** To show it on Orbyt, ask a parent or guardian to publish it for you.\n\n${grown}${go}`;
    }
    // 1.37.0: "Is this site safe for my daughter?": Yes, and why, from the privacy page.
    if (/\b(safe|ok|okay|alright|suitable|appropriate)\b/.test(String((ctx && ctx.label) || "").toLowerCase())) {
      // 1.40.0: "isn't it dangerous / not safe for them?" doesn't get that Yes.
      const worry = /\b(dangerous|unsafe|not safe|risky|harmful|bad for|inappropriate|unsuitable|worr\w*|should i (be )?(worried|watch|supervise))\b/.test(String((ctx && ctx.label) || "").toLowerCase());
      return (worry ? "**Anyone can use this site, at any age.**" : "**Yes: anyone can use this site, at any age.**")
        + " There's no account to make, no ads and no tracking, and Genesis keeps ideas in this browser, "
        + "so nothing they write is sent anywhere unless they press Ask Genesis.\n\n"
        + `${rule}\n${grown}${go}`;
    }
    return "**Anyone can use this site, at any age.** There's no account to make, and Genesis keeps your ideas in this browser.\n\n"
      + `${rule}\n${grown}${go}`;
  }
  const BUILD = "**MTRX Horizyn doesn't build other people's ideas, and never takes a share of yours.** Plan and build it yourself "
    + "in [Genesis](/genesis), free, then show it on Orbyt, where investors, partners and future co-founders can contact you "
    + "directly. You keep 100% of it.\n\n[Show your project](/orbyt#show)";
  // The Pitch Review, asked about one part at a time (1.28.0): who writes it,
  // how long it takes, and what costs money.
  // 1.29.0: who writes it answers the question asked. "Is it AI?" gets "Yes"
  // in AI mode (it was "No: ... an AI service", the person answer); only a
  // question about a person, a human or someone gets the person answer; and
  // a plain "Who writes it?" gets a plain statement. These answers are short:
  // the whole "What's a Pitch Review?" paragraph is no longer repeated under
  // them (that button still gives it).
  const ASKS_PERSON = /\b(person|people|human|humans|someone|somebody|staff)\b/;
  const ASKS_AI = /\b(ai|robots?|bots?|automatic|automated|automatically|computer|machine|artificial)\b/;
  const reviewPrice = words(d.reviewPrice);
  const daysText = `${reviewDays} day${reviewDays === 1 ? "" : "s"}`;
  const REVIEW_TAIL = `It's an optional ${reviewPrice} extra for feedback before you publish; showing your project is free. [Get feedback first](/orbyt#pitch)`;
  function reviewWho(ctx) {
    const asked = String((ctx && ctx.label) || "").toLowerCase();
    const person = ASKS_PERSON.test(asked);
    const ai = ASKS_AI.test(asked);
    if (reviewAi) {
      const lead = ai && !person ? "**Yes: a Pitch Review is written by an AI service**"
        : person && !ai ? "**No: a Pitch Review is written by an AI service**"
          : "**An AI service writes your Pitch Review**";
      return `${lead}, following our instructions, and checked by our automatic rules before it's sent. `
        + "If the AI can't write it well, a person at MTRX Horizyn writes it instead.\n\n"
        + "To write it, the idea you sent (not your name or email) goes to the AI service, and the grown-up (18+) who pays agrees to that at checkout. "
        + REVIEW_TAIL;
    }
    const lead = person && !ai ? "**Yes: a real person at MTRX Horizyn writes your Pitch Review**"
      : ai && !person ? "**No, it isn't AI: a real person at MTRX Horizyn writes your Pitch Review**"
        : "**A real person at MTRX Horizyn writes your Pitch Review**";
    return `${lead}: what's strong, what to fix, your next 3 steps, and whether it's ready to show on Orbyt. It's emailed within ${daysText} of paying.\n\n${REVIEW_TAIL}`;
  }
  const reviewTime = () => (reviewAi
    ? `**Usually within an hour.** It's promised within ${daysText} of paying; if it's later, you get a full refund.`
    : `**Within ${daysText} of paying.** If it's later, you get a full refund.`)
    + `\n\n${REVIEW_TAIL}`;
  const PITCH_FREE = review
    ? `**Showing your project is free; the only paid thing is an optional ${reviewPrice} Pitch Review**, for feedback before you publish. No money moves between builders and investors through Orbyt.`
    : "**Orbyt is free:** showing a project, contacting a builder and every form cost nothing, and no money moves through Orbyt.";
  // The review in two lines under the price (1.29.0: not the whole paragraph).
  const REVIEW_SHORT = (reviewAi
    ? "A Pitch Review is an AI-written review of your project (what's strong, what to fix, your next 3 steps), usually within an hour."
    : `A Pitch Review is a personal review of your project by a real person at MTRX Horizyn (what's strong, what to fix, your next 3 steps), emailed within ${daysText}.`)
    + " A grown-up (18+) pays once through Stripe (not a subscription), and gets a full refund if it's late or we can't review the idea.\n\n[Get feedback first](/orbyt#pitch)";
  const costAnswer = () => (review ? `${PITCH_FREE}\n\n${REVIEW_SHORT}` : `${PITCH_FREE}\n\n${AFTER_SEND}`);
  // "How long does it take?", "How fast?" (1.29.0; 1.31.0: showing a project).
  const timeAnswer = () => "**Filling in a listing takes a few minutes.** It goes public once MTRX Horizyn has checked it, and we email you when it does."
    + (!review ? "" : reviewAi
      ? `\n\nA Pitch Review (an optional ${reviewPrice} extra) usually comes within an hour, and within ${daysText} at most, or you get a full refund.`
      : `\n\nA Pitch Review (an optional ${reviewPrice} extra) is emailed within ${daysText} of paying, or you get a full refund.`)
    + "\n\n[Show your project](/orbyt#show)";
  // "How do I submit my idea?" on Orbyt (1.29.0; 1.31.0): the publish form.
  const PITCH_HOW = "**Use Show your project on this page:** your project's name, one line, who it's for, a short description, the stage, "
    + "what you're looking for, an optional https link, a display name and your email (never shown). Tick the three boxes "
    + "(you're 18 or over, it's your own idea, nothing confidential) and press the button. If you're under 18, ask a parent or "
    + "guardian to publish it for you.\n\n[Show your project](/orbyt#show)";
  // "I have an idea for a game" on Orbyt (1.29.0; 1.31.0): build it, then show it.
  const PITCH_IT = "Great! Plan and build it in [Genesis](/genesis), free, then show it here on Orbyt: investors, partners and future "
    + "co-founders can contact you directly, and you keep 100% of it.\n\n[Show your project](/orbyt#show)";

  // What "Explain this page" says with no key (1.28.0): a short built-in
  // summary of the page, so the button works for everyone. With a key it
  // stays the AI's own explanation of the screen.
  function homeSummary() {
    const names = APPS.map((a) => words(a.name));
    const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
    const open = APPS.filter((a) => a.open).length;
    // 1.33.0: the page's cards, in its order: for builders (ready today),
    // then the apps for businesses and families.
    return "**This is MTRX Horizyn's home page.**\n\n"
      + "- **For builders, ready today:** [Genesis](/genesis) turns your idea into a plan, free, [Orbyt](/orbyt) is where you show it to investors and partners, or work with us, and [AppVault](/appvault) is where builders sell finished apps.\n"
      + (names.length ? `- **For businesses and families:** ${list(names)}${open === APPS.length ? ", open now" : open ? "" : ", all in development"}. Each card has **What it does**.\n` : "")
      + (early ? "- **Get early access** to hear the day each app opens.\n" : "")
      + "- **At the bottom:** About us, and Projects (everything MTRX Horizyn is making).\n\n"
      + "The quickest start: [Start my idea](/genesis#new), free.";
  }
  function genesisSummary() {
    const g = window.GenesisBridge && typeof window.GenesisBridge.screen === "function" ? window.GenesisBridge.screen() : null;
    const view = !g ? "" : g.project ? `You're looking at **${words(g.project)}**: its stages and checklist. Tick a step when it's done.\n\n`
      : /form/.test(g.view || "") ? "This is the form to start a new project: a name, one line about it, and who it's for.\n\n" : "";
    return `${view}**This is Genesis.** It turns an idea into a plan, free:\n\n`
      + "- **Start an idea** in three lines: a name, one line about it, and who it's for.\n"
      + "- **Tick off small steps** from Spark to Plan, Build and Launch.\n"
      + "- **Today's spark:** a new question every day; one line is enough, and it keeps your streak.\n"
      + "- **Your projects stay in this browser:** nothing is sent unless you press Ask Genesis.\n"
      + (pro ? `- **Genesis Pro** (${proPrice} a month) is an optional extra for people who ask Genesis for help a lot.\n` : "")
      + "\n[Start my idea](/genesis#new) or [try an example](/genesis#example).";
  }
  function orbytSummary() {
    return "**This is Orbyt**, the showcase for projects built in Genesis:\n\n"
      + "- **Browse projects:** each is its builder's own. Filter by what they're looking for and by stage.\n"
      + "- **Contact the builder:** your message goes to them by email, and they reply to you directly.\n"
      + "- **Show your project** (18+): a quick check, then it's public. You keep 100%: MTRX Horizyn takes no cut, and no money moves here.\n"
      + `- **Work with MTRX Horizyn:** ${early ? "Early access, " : ""}Partner with us, or Business enquiries (investing in MTRX Horizyn, or buying it or an app).\n`
      + (review ? `- **Pitch Review:** optional ${words(d.reviewPrice)} feedback before you publish. Showing a project is free.\n` : "")
      + "\n[Show your project](/orbyt#show) or [browse projects](/orbyt#projects).";
  }
  function appvaultSummary() {
    return "**This is AppVault**, where builders sell finished apps:\n\n"
      + "- **Browse apps:** search, filter by category, platform and price, and open one to see what you get.\n"
      + "- **Buy or get it free:** you pay the builder through Stripe, and get a download or web-app link and a licence key.\n"
      + `- **Sell your app** (18+): a quick check, then it's public. You keep ${keep} minus Stripe's card fees; MTRX Horizyn takes ${fee}.\n`
      + "- **My AppVault:** your private link to your apps, keys and subscriptions.\n\n"
      + "[Browse apps](/appvault#browse) or [sell your app](/appvault#sell).";
  }
  const SUMMARIES = { "/": homeSummary, "/genesis": genesisSummary, "/orbyt": orbytSummary, "/appvault": appvaultSummary };

  // ---------------------------------------------------------------- 1.35.0: more typed questions, answered right
  // The R13 review's wordings (tests/js/site_pilot_answers.test.js). Typed
  // words now reach the topics below even when the core's matchTyped finds
  // no single button (a tie, too few of the words, or a long question):
  // config.typedAnswer, opt-in in core 1.4.3.
  const asked = (ctx) => String((ctx && ctx.label) || "").toLowerCase().replace(/[’]/g, "'");
  // "Is Orbyt free?" gets "Yes", "Does Orbyt take a cut?" gets "No" (one answer, the lead fits the question).
  function orbytCutAnswer(ctx) {
    const t = asked(ctx);
    if (/\b(do|will|would|can) (i|we) (still )?(keep|own|get)\b|\bkeep (all|100|everything)\b/.test(t)) {
      return ORBYT_CUT.replace("**No: Orbyt takes no cut.** Showing your project is free,", "**Yes: you keep 100%. Orbyt takes no cut.** Showing your project is free,");
    }
    if (/\bfree\b/.test(t) && !CUT.test(t) && !/\btakes?\b/.test(t)) {
      return ORBYT_CUT.replace("**No: Orbyt takes no cut.** Showing your project is free,", "**Yes: Orbyt is free, and takes no cut.** Showing your project costs nothing,");
    }
    return ORBYT_CUT;
  }
  // "Will people see my email?" gets "No", "Is my email private?" gets "Yes" (1.35.0: it was "Yes" to both).
  const ORBYT_EMAIL_REST = " We use it only to send your private manage link, news about your "
    + "listing, and the messages people send with Contact the builder. When you reply to someone, they see your address, "
    + "because you're writing to them.\n\nKeep email addresses and phone numbers out of the public text. [Privacy](/privacy#showcase)";
  function orbytEmailAnswer(ctx) {
    const t = asked(ctx);
    const lead = /\b(private|safe|hidden|secret|protected)\b/.test(t) && !/\b(see|seen|sees|shown|show|showing|public|visible|share|shared|sell|sold)\b/.test(t)
      ? "**Yes: your email stays private.** It's never shown on Orbyt."
      : /\b(see|seen|sees|shown|show|showing|public|visible|share|shared|sell|sold|who)\b/.test(t)
        ? "**No: your email is never shown on Orbyt.**"
        : "**Your email is never shown on Orbyt.**";
    return lead + ORBYT_EMAIL_REST;
  }
  // "Do you sell my data?" and "Do you track me?" get "No"; "Is my data safe?" gets "Yes".
  function privacyAnswer(ctx) {
    return PRIVACY.replace("**Yes, MTRX Horizyn keeps very little:**", privacyLead(asked(ctx)));
  }
  // "What does CyberLogix actually do?": that app's own line from the catalog, and its card.
  const namedApp = (t) => APPS.find((a) => { const k = nameKey(String(a.name).split(/[\s.]/)[0]); return k.length > 2 && nameKey(t).includes(k); }) || null;
  // 1.40.0: "Is RankUp going to be on iPhone or Android?" for an app still in
  // development: not out on any yet (the site doesn't say which comes first).
  const PLATFORM = /\b(iphones?|ipads?|ios|android|apple|app store|play store|google play|phones?|mobiles?|tablets?|macs?|windows|pcs?|laptops?|computers?|web ?site|web app|browser)\b/;
  function appAbout(ctx) {
    const a = namedApp(asked(ctx));
    if (!a) return appsAnswer(ctx);
    if (!a.open && PLATFORM.test(asked(ctx))) {
      return `**Not yet: ${words(a.name)} is still in development**, so it isn't out on iPhone, Android or the web yet, and this site `
        + `doesn't say which it will come to first.${early ? " [Get early access](/#early-access) to hear the day it opens." : ""}\n\n`
        + `${stop(words(a.line))} [See all the apps](/#apps)`;
    }
    if (availabilityAsk(null, ctx)) return appsAnswer(ctx);
    const one = (x) => {
      const state = x.open ? "It's open now." : "It's still in development.";
      const more = LEARN[x.key] ? ` [What ${words(x.name)} does](${LEARN[x.key]})` : "";
      const short = /\b(one line|in a line|short|shortly|brief|briefly|quick|quickly|in a nutshell)\b/.test(asked(ctx));
      const long = x.long && !short ? `${stop(words(x.long))} ` : "";
      return `**${words(x.name)}:** ${stop(words(x.line))} ${long}${state}${more}`;
    };
    // 1.42.1 (round-21 review): two apps named ("the difference between
    // CyberLogix and OmniArmor"): each one, in the order asked, not the first alone.
    const key = nameKey(asked(ctx));
    const both = APPS.map((x) => ({ x, at: key.indexOf(nameKey(String(x.name).split(/[\s.]/)[0])) }))
      .filter(({ x, at }) => at >= 0 && nameKey(String(x.name).split(/[\s.]/)[0]).length > 2).sort((p, q) => p.at - q.at).map(({ x }) => x);
    if (both.length > 1) {
      const hear = both.some((x) => !x.open) && early ? "[Get early access](/#early-access) to hear the day each one opens. " : "";
      return `${both.map(one).join("\n\n")}\n\n${hear}They're MTRX Horizyn's apps for businesses and families. [See all the apps](/#apps)`;
    }
    const hear = a.open ? "" : early ? " [Get early access](/#early-access) to hear the day it opens." : "";
    return `${one(a)}${hear}\n\n`
      + "It's one of MTRX Horizyn's apps for businesses and families. [See all the apps](/#apps)";
  }
  const INVEST = "**To talk about investing in MTRX Horizyn, use Investors on Orbyt.** It only starts a conversation, and a real "
    + "person replies within 7 days. Nothing on this site is an offer of shares or any investment.\n\n"
    + "Looking to back a builder's project instead? [Browse projects](/orbyt#projects) and use Contact the builder.\n\n[Investors](/orbyt#invest)";
  const CONTACT_US = "**Write to us in Orbyt:** pick the form that fits (Partner with us, Investors or Buying), and a real person at "
    + "MTRX Horizyn replies within 7 days.\n\nTo reach a builder about their project, use Contact the builder on their listing.\n\n"
    + "[Write to us in Orbyt](/orbyt#partner)";
  // 1.38.0: the address the home page shows ("Questions? Write to ...",
  // main.pilot_facts), first; then Orbyt's forms, which a person answers.
  const REACH = /^[^\s@<>()[\]"]+@[^\s@<>()[\]"]+\.[a-z]{2,}$/i.test(d.reach || "") ? d.reach : "";
  function contactUsAnswer(ctx) {
    if (!REACH) return CONTACT_US;
    const t = asked(ctx);
    // A phone call isn't offered: say so, rather than a "Yes" to a question about phoning.
    const phone = /\b(phone|call|ring|telephone|number|whatsapp|text)\b/.test(t);
    const yes = !phone && (YES_NO_Q.test(t) || /^(so |and |hey |ok )?(is there|are there|do you have|have you got|do you guys have|can i|could i)\b/.test(t));
    return `**${phone ? "There's no phone line: email" : yes ? "Yes: email" : "Email"} us at ${REACH}.** It's the address on the home page, for any question. `
      + "For a partnership, investing or buying, the forms in Orbyt (Partner with us, Investors or Buying) are quickest: "
      + "a real person at MTRX Horizyn replies within 7 days.\n\nTo reach a builder about their project, use Contact the builder on their listing.\n\n"
      + "[Write to us in Orbyt](/orbyt#partner)";
  }
  const SITE_ACCOUNT = "**No account, anywhere on this site.**\n\n"
    + "- **Genesis** keeps your projects in this browser.\n"
    + "- **Orbyt** emails a builder a private manage link for their listing.\n"
    + "- **AppVault** emails a private link: My AppVault for what you bought, a manage link for what you sell.\n\n"
    + "[Start my idea](/genesis#new), free.";
  // Genesis (1.35.0): Ask Genesis's free answers, a copy for another device, a deleted project, every step done.
  const freeDay = Number(d.freeDay) || 0;
  const freeHour = Number(d.freeHour) || 0;
  const aiOn = d.ai === "on";
  // "Can I cancel my subscription?" (a buyer) gets how, not that a price can be monthly.
  // "What's My AppVault?" gets My AppVault first; key questions keep the key.
  function keyAnswer(ctx) {
    const q = asked(ctx);
    // 1.37.0: "Can I get a new licence key?", "licence key lost": how, first.
    if (/\b(new|another|fresh|replace\w*|lost|lose|losing|missing|reset|stopped|doesn'?t work|not working|broken)\b/.test(q) && /\b(licen[cs]e|keys?)\b/.test(q)) {
      const where = ", the private link we emailed you: the old key stops working, and the new one is shown once. ";
      const lead = /\b(stopped|doesn'?t work|not working|broken)\b/.test(q)
        ? `**A key stops working when its monthly subscription ends, or when the purchase is refunded.** If neither happened, make a new key in My AppVault${where}`
        : YES_NO_Q.test(q) ? `**Yes: make a new key in My AppVault**${where}` : `**Make a new key in My AppVault**${where}`;
      return lead
        + "Lost the link too? We send it again to the same email.\n\n[Send me my link again](/appvault#mine)";
    }
    if (!/\bmy app ?vault\b/.test(q) || /\blicen[cs]e\b|\bkeys?\b/.test(q)) return APPVAULT_KEY;
    return "**My AppVault is your private link** to what you bought or got here: your downloads, licence keys and "
      + "subscriptions. There are no accounts: we email it when you buy or get an app.\n\n"
      + "- Lost the link? We send it again to the same email.\n"
      + "- Lost a key? **Make a new key** in My AppVault (the old one stops working).\n"
      + "- Monthly subscriptions are cancelled there too, any time.\n\n"
      + "[Send me my link again](/appvault#mine)";
  }
  // 1.36.0: a buyer's words (stop, end, unsubscribe, quit, "my subscription")
  // come before a seller's, so "How do I stop my monthly subscription?" gets
  // how to cancel; and the "Yes" only answers a yes-or-no question.
  const BUYER_STOP = /\b(cancel\w*|stop|stops|stopping|end|ending|unsubscribe\w*|quit|quitting|turn off|switch off|get out of)\b|\bmy (monthly )?subscriptions?\b|\bcharged (every|each) month\b/;
  const YES_NO_Q = /^(so |and |hey |hi |ok )?(can|could|may|is it possible|am i able|is there a way)\b/;
  function subscriptionAnswer(ctx) {
    const t = asked(ctx);
    if (BUYER_STOP.test(t)) {
      const how = "the private link we emailed you. It lasts until the end of the time "
        + "you've paid for, then its licence key stops working. Lost the link? We send it again.\n\n[Send me my link again](/appvault#mine)";
      return YES_NO_Q.test(t) ? `**Yes: cancel any time in My AppVault**, ${how}` : `**Cancel it any time in My AppVault**, ${how}`;
    }
    if (/\b(do|does) (i|we) (have|need) to\b|\bmust (i|we|it)\b|\bhas to be\b/.test(t)) {
      return APPVAULT_SUBSCRIPTION.replace("**Yes: a price can be monthly.**", "**No: a price can be free, one-time or monthly.** A monthly one works like this:");
    }
    if (!YES_NO_Q.test(t)) return APPVAULT_SUBSCRIPTION.replace("**Yes: a price can be monthly.**", "**A price can be monthly.**");
    return APPVAULT_SUBSCRIPTION;
  }
  // "Can I sell a game?" gets "Yes" first.
  function sellAnswer(ctx) {
    const t = asked(ctx);
    if (SELL_LONG.test(t) || t.split(" ").length > 14) return SELL_STEPS;
    // "Can I sell someone else's app?": only one that's yours (1.37.0).
    if (/\b(someone|somebody|anyone|other people|another person|a friend)( else)?'?s\b|\bnot mine\b|\bi didn'?t (make|build|write)\b|\bi don'?t own\b/.test(t)) {
      return `**No: only an app that's yours to sell.** ${APPVAULT_SELL.replace(/^\*\*Use Sell your app on this page\*\*/, "Use **Sell your app** on this page")}`;
    }
    return /^(so |and )?(can|could|may) (i|we|you)\b/.test(t)
      ? `**Yes, if it's a finished app that's yours to sell**, a game or any other kind. ${APPVAULT_SELL.replace(/^\*\*Use Sell your app on this page\*\*/, "Use **Sell your app** on this page")}`
      : APPVAULT_SELL;
  }
  const ASK_LIMIT = !aiOn
    ? "**Ask Genesis is switched off right now**, so there are no AI answers to count. Everything else in Genesis is free: every project, step and spark.\n\n[Start my idea](/genesis#new)"
    : `**Ask Genesis gives free AI help: ${freeDay || "a few"} answers a day${freeHour ? `, up to ${freeHour} an hour` : ""}.** `
      + "Only the few words you choose to send go, and they aren't stored."
      + (pro ? ` Genesis Pro (${proPrice} a month) gives more answers, and longer ones.` : "")
      + "\n\nAnswers like this one from me need no key and have no daily limit. With a grown-up's own AI key in my settings, you can also ask me anything.";
  const EXPORT = "**Use Download under Your projects.** It saves a Genesis file of every project. On your other phone or laptop, open "
    + "Genesis and press **Import**, then choose that file to carry on there. Your projects aren't on other devices by themselves, "
    + "because Genesis keeps them in this browser, with no account."
    + (pro ? ` Genesis Pro adds a private cloud backup and a project download as a tidy plan.` : "")
    + `\n\n${PRIVATE}`;
  // 1.37.0: "My friend and I want to work on the same project": the same file, sent to them.
  // 1.40.0: who it's for, as asked ("to my business partner", "for my mum"), or "to them".
  const SEND_TO = /\b(?:my|our|her|his) (business partner|partner|co-?founder|teacher|tutor|mum|mom|dad|wife|husband|accountant|mate|friend|boss|colleague|sister|brother|grandson|granddaughter|grandad|grandpa|grandma|grandmother|grandfather|son|daughter|team)\b/;
  function exportAnswer(ctx) {
    const t = asked(ctx);
    if (!/\b(friends?|brother|sister|partner|mum|mom|dad|teammates?|classmates?|someone else|two of us|both of us|(two|2|three|several|multiple) people|same (plan|project)|together|collaborat\w*|share (it|my project|with)|e-?mail\w*|send|sending|print\w*|teacher|tutor|accountant|wife|husband|boss|colleague|co-?founder|grand\w+)\b/.test(t)) return EXPORT;
    const who = (t.match(SEND_TO) || [])[1];
    return `**Use Download under Your projects, and send that Genesis file to ${who ? `your ${who}` : "them"}.** On their computer they open Genesis `
      + "and press **Import**, then choose the file. Each of you then has your own copy: changes don't sync by themselves, so send "
      + "the file again after you change it. There's no account and nothing shared online, because Genesis keeps projects in each browser.\n\n"
      + PRIVATE;
  }
  const DELETED = "**A deleted project can't be brought back from this browser.** If you downloaded a copy, press **Import** under "
    + "Your projects and choose that Genesis file: the project comes back."
    + (pro ? " With Genesis Pro, **Restore** brings back your latest cloud backup." : "")
    + `\n\nTo be safe next time, use **Download** now and then.\n\n${PRIVATE}`;
  const FINISHED = "**Every step done? Well done!** Then it's ready to go out into the world:\n\n"
    + "- **Show it on Orbyt**, free: investors and partners reach you with Contact the builder, and you keep 100%.\n"
    + `- **Built it? Sell it on AppVault:** buyers pay you through Stripe, and MTRX Horizyn takes ${fee} of each sale.\n\n`
    + "Both buttons are in your project, and fill in the form from it. Or [start your next idea](/genesis#new).";

  // ---------------------------------------------------------------- 1.36.0: the lead fits the question, and more answers
  // The R14 review: "Is my idea private?" got "No." (GENESIS_OWN always
  // started with it). Every answer that starts with a yes or a no now reads
  // the question: a "Yes" for private, safe, secure, mine; a "No" for see,
  // steal, read, share, sell, take; and a plain statement when it asks both
  // or neither. tests/js/site_pilot_answers.test.js checks both ways for each.
  const NO_WORDS = /\b(see|sees|seen|seeing|look at|looks at|read|reads|reading|steal|steals|stealing|stole|stolen|copy|copies|copied|nick|share|shares|shared|sharing|sell|sells|selling|sold|take|takes|taking|took|use|uses|using|spy|spying|access|track|tracks|tracking|keep a copy|store|stores|stored|send|sends|sent|upload|uploads|uploaded|train)\b/;
  const YES_WORDS = /\b(private|privately|safe|safely|secure|securely|protected|confidential|secret|mine|yours|my own|own it|own my|keep it|keep my|stay mine|stays mine)\b/;
  // "Yes", "No", or "" (both, or neither) for what was asked.
  function polarity(t) {
    // 1.39.0: "does MTRX own my idea?" is a No (the company would be the owner); "do I own my idea?" a Yes.
    const theyOwn = /\b(does|do|will|would|could|can|is|are) (you|u|mtrx( horizyn)?|horizyn|the company|they|anyone|someone|somebody|genesis|orbyt|appvault|the site)\b.*\b(own|owns|claim|claims|take|takes|keep|keeps)\b/.test(t);
    const no = NO_WORDS.test(t) || theyOwn;
    const yes = (theyOwn ? YES_WORDS.test(t.replace(/\b(own my|own it|keep it|keep my)\b/g, "")) : YES_WORDS.test(t)) || /\b(do|will|would|can) (i|we) (still )?(own|keep)\b/.test(t);
    return yes && !no ? "Yes" : no && !yes ? "No" : "";
  }
  const GENESIS_OWN_REST = " Genesis keeps your projects in this browser "
    + "only, with no account. The only words that ever leave it are the few you choose to send with Ask Genesis (the name, "
    + "one line, who it's for, the stage and your question), to write the answer, and they aren't stored.\n\n"
    + "MTRX Horizyn takes no cut, equity or ownership. Nothing goes public unless you choose to show it on Orbyt yourself.";
  function genesisOwnAnswer(ctx) {
    // 1.37.0: "Can other people see what I write?": No, nobody else can.
    if (polarity(asked(ctx)) === "No" && /\b(other people|others|anyone( else)?|anybody|strangers|people|everyone|friends?)\b.*\b(see|sees|read|reads|look at|view|access)\b/.test(asked(ctx))) {
      return "**No: nobody else can see what you write. Your idea is 100% yours, and MTRX Horizyn never sees it either.**" + GENESIS_OWN_REST;
    }
    const lead = { Yes: "**Yes. Your idea is private and 100% yours: MTRX Horizyn never sees it.**",
      No: "**No. Your idea is 100% yours, and MTRX Horizyn never sees it.**" }[polarity(asked(ctx))]
      || "**Your idea is 100% yours, and MTRX Horizyn never sees it.**";
    return lead + GENESIS_OWN_REST;
  }
  // "Do you take equity?" No; "Do I keep all my equity?" Yes.
  function equityAnswer(ctx) {
    const t = asked(ctx);
    if (/\b(do|will|would|can) (i|we) (still )?(keep|own|get to keep|hold)\b|\b(keep|own|stay with) (all|100|everything)\b|\ball (of )?(my|the) (equity|shares)\b/.test(t)) {
      return EQUITY.replace("**No. MTRX Horizyn never takes equity, shares or ownership** of your idea or your app.",
        "**Yes: you keep all of it. MTRX Horizyn never takes equity, shares or ownership** of your idea or your app.");
    }
    return EQUITY;
  }
  // "Is Genesis free?" Yes; "Does Genesis cost anything?" No; "How much is Genesis?" a plain statement.
  function genesisFreeLead(t) {
    if (/\bfree\b/.test(t)) return "**Yes, Genesis is free:**";
    if (/\b(do|does|will|would|is there|are there|must|have to)\b.*\b(cost|costs|pay|paid|charge|charges|money|fee|fees|price)\b/.test(t)) return "**No, Genesis costs nothing:**";
    return "**Genesis is free:**";
  }
  // "Is my data safe?" Yes; "Do you sell my data?", "Do you use cookies?" No; "Do you keep my data?" a plain statement.
  function privacyLead(t) {
    if (/\b(sell|sells|sold|selling|share|shares|sharing|shared|give|pass|track|tracks|tracking|tracked|spy|spying|ads|adverts?|advertising|advertisers?|cookies?|flog\w*|spam\w*|marketers?|marketing|rent|hand over)\b/.test(t)) {
      return "**No. MTRX Horizyn never sells or shares your data, and keeps very little:**";
    }
    if (/\b(safe|secure|private|protected)\b/.test(t)) return "**Yes, MTRX Horizyn keeps very little:**";
    return "**MTRX Horizyn keeps very little:**";
  }
  // "Who owns my app?" You do; "Does MTRX own my app?" No; "Do I own my app?" Yes.
  function appvaultOwnAnswer(ctx) {
    const t = asked(ctx);
    const rest = APPVAULT_OWN.replace(/^\*\*You do: your app stays 100% yours\.\*\*/, "");
    if (/\b(do|does|will|would|can) (you|mtrx( horizyn)?|appvault|the site|they|anyone)\b.*\b(own|take|keep|claim|want|get|ask for|expect)\b/.test(t)) return `**No: your app stays 100% yours.**${rest}`;
    if (/\b(do|will|would) (i|we) (still )?(own|keep)\b/.test(t)) return `**Yes: your app stays 100% yours.**${rest}`;
    return APPVAULT_OWN;
  }
  // AppVault's age rules, with the age typed: "Can I sell at 15?" No; "Can my 15 year old buy?" Yes, with permission.
  function appvaultAgeAnswer(ctx) {
    const t = asked(ctx);
    const age = typedAge(ctx);
    const sells = /\b(sell|selling|list|listing|publish|upload)\b/.test(t);
    const buys = /\b(buy|buying|purchase|get|download)\b/.test(t);
    if (age && age < 18 && sells) return `**No: sellers must be 18 or over.** At ${age}, a parent or guardian could list it for you. Buyers must be 18 or over, or have a parent or guardian's permission. Browsing is for everyone.\n\n[Browse apps](/appvault#browse)`;
    if (age && age < 18 && buys) return `**Yes, with a parent or guardian's permission.** Buyers must be 18 or over, or have that permission; sellers must be 18 or over. Browsing is for everyone.\n\n[Browse apps](/appvault#browse)`;
    if (age >= 18 && /\btoo old\b/.test(t)) return `**No: at ${age}, you can buy and sell here.** Sellers must be 18 or over; buyers 18 or over, or with a parent or guardian's permission.\n\n[Browse apps](/appvault#browse)`;
    if (age >= 18) return `**Yes: at ${age}, you can buy and sell here.** Sellers must be 18 or over; buyers 18 or over, or with a parent or guardian's permission.\n\n[Browse apps](/appvault#browse)`;
    return APPVAULT_AGE;
  }

  // Genesis: how many steps, hiding steps, what a spark is, what to do first, and "talk to people or build?".
  function stepsAnswer() {
    const S = window.GenesisStore;
    const list = S && Array.isArray(S.CHECKLIST) && Array.isArray(S.STAGES) ? S : null;
    const stages = list ? S.STAGES.map((st) => ({ name: st.name, n: S.CHECKLIST.filter((i) => i.stage === st.key).length }))
      : [{ name: "Spark", n: 3 }, { name: "Plan", n: 5 }, { name: "Build", n: 6 }, { name: "Launch", n: 5 }];
    const total = stages.reduce((n, st) => n + st.n, 0);
    const named = stages.map((st) => `${words(st.name)} (${st.n})`);
    return `**${total} small steps, in ${stages.length} stages:** ${named.slice(0, -1).join(", ")} and ${named[named.length - 1]}. `
      + "Each is one plain job, like \"Talk to 5 people it's for\" or \"Decide the simplest first version\".\n\n"
      + "Every idea is different: **hide** steps that don't fit yours, and **add your own**. Tick them in any order.\n\n"
      + "[Start my idea](/genesis#new) or [try an example](/genesis#example).";
  }
  // "Can I skip steps?" Yes; "Do I have to do all the steps?" No; "Can I add my own step?" Yes, add.
  function skipAnswer(ctx) {
    const t = asked(ctx);
    const hide = "In your project, each step has a **Hide** button, and a hidden step can come back any time from under its stage.";
    const add = "Press **+ Add a step** under any stage to add your own.";
    const tail = " Tick steps in any order.\n\nIt all stays in this browser.";
    if (/\badd\b/.test(t) && !/\b(skip|hide|remove|delete|ignore)\b/.test(t)) {
      return `**Yes: add your own steps.** ${add} You can also hide a built-in step that doesn't fit: each has a **Hide** button, and it can come back any time.${tail}`;
    }
    const must = /\b(have to|must|need to|got to|gotta|required)\b/.test(t);
    // 1.38.0: "Can I jump straight to step 10?", "Do the steps have to be in order?": any order first.
    if (/\b(jump\w*|ahead|straight to|first|order|one (by|at a) (one|time)|in sequence|go through|last step|end)\b/.test(t) && !/\b(skip|hide|remove|delete|ignore)\b.*\b(steps?|tasks?)\b(?!.*\b(order|first|ahead)\b)/.test(t)) {
      return `**${must ? "No" : "Yes"}: tick the steps in any order.** Open any step and tick it when it's done: nothing is locked, and you can `
        + `come back to the others later. You can also hide any step that doesn't fit your idea, and ${add.replace(/^Press/, "press")}\n\nIt all stays in this browser.`;
    }
    const lead = must ? "**No: hide any step that doesn't fit your idea.**" : "**Yes: hide any step that doesn't fit your idea.**";
    return `${lead} ${hide} ${add}${tail}`;
  }
  function sparkWhat() {
    const g = bridge();
    const s = g && typeof g.spark === "function" ? g.spark() : null;
    return "**A spark is Genesis's small question of the day**, to get ideas flowing: one line answers it, and answering "
      + "keeps your streak. **Spark** is also the first stage of every project: the idea, and a name that's yours.\n\n"
      + (s && s.prompt ? `Today's spark: **${words(s.prompt)}**\n\n` : "")
      + "[Write my spark](/genesis#spark)";
  }
  const talkFirst = (ctx) => TALK_FIRST.replace("(EXAMPLE)", /\bdogs?\b/.test(asked(ctx))
    ? "(for a dog-walking app: how do they find someone now, and what goes wrong?)" : "(how do they deal with it now, and what goes wrong?)");
  const TALK_FIRST = "**Talk to people first, before you build anything.** It's one of Genesis's first steps: **Talk to 5 people it's for**, "
    + "and ask about their problem, not your idea (EXAMPLE).\n\n"
    + "1. **Spark:** say the problem in one sentence, then talk to those 5 people.\n"
    + "2. **Plan:** decide the simplest first version: the one thing it must do on day one.\n"
    + "3. **Build:** make just that, and try it with 3 real people.\n\n"
    + "Genesis lays these steps out for your idea, free, in this browser. [Start my idea](/genesis#new)";
  // Early access, with its words typed ("how do i get early acess").
  const EARLY = early
    ? "**Join early access:** pick the apps you'd like (CyberLogix AI, OmniArmor.ai or RankUp) and leave your email, and we email you the day each one opens.\n\n[Get early access](/#early-access)"
    : "**Early access isn't open right now.** The apps are still in development. [Write to us in Orbyt](/orbyt) to hear when they open.";

  // Orbyt: selling shares, checking investors, how many use it, featuring.
  const SHARE_PRICE = "**I can't give you a share price.** Nothing on this site is an offer of shares or any investment. "
    + "To talk about investing in MTRX Horizyn, use Investors on Orbyt, and a real person replies within 7 days.\n\n[Investors](/orbyt#invest)";
  const SHARES = "**No: nothing on Orbyt is an offer of shares** or any investment, and you can't sell shares, take payments or raise "
    + "money through it. Orbyt only shows your project: investors and partners contact you with Contact the builder, and any "
    + "deal is between you, outside Orbyt, with proper advice. MTRX Horizyn isn't part of it and takes no cut.\n\n"
    + "[Show your project](/orbyt#show)";
  function investorCheck(ctx) {
    const t = asked(ctx);
    const lead = /^(so |and )?how\b/.test(t) ? "**Check them yourself: MTRX Horizyn doesn't check who investors are.**"
      : /\b(check|checks|checked|checking|verify|verifies|verified|vet|vets|vetted|screen|screens|screened|confirm\w*)\b/.test(t)
      ? "**No: MTRX Horizyn doesn't check who investors are.**"
      // "Are the investors real?": a No there would say they aren't (1.37.0).
      : /\b(real|genuine|legit|legitimate|honest|trustworthy)\b/.test(t)
      ? "**I can't promise that: MTRX Horizyn doesn't check who investors are.**"
      : "**Orbyt introduces people; it doesn't check them.**";
    return `${lead} Anyone can use Contact the builder, and they say whether they're an investor, a partner or something else, `
      + "but that isn't checked. What is true:\n\n"
      + "- A person at MTRX Horizyn checks every listing before it goes public (what it says is allowed on Orbyt, not that it will succeed).\n"
      + "- Each message comes to the builder's email with the sender's address, so they can look the sender up before replying.\n"
      + "- MTRX Horizyn doesn't see replies or join any deal. Be careful with anyone who asks for money, passwords or ID, and get proper advice before agreeing anything.\n"
      + "- Builders can turn messages off any time with their manage link.\n\n[Browse projects](/orbyt#projects)";
  }
  const HOW_MANY = "**I don't know, and there are no figures to share.** Orbyt has no accounts and no tracking, so nobody signs in "
    + "as an investor and visits aren't counted. Anyone can browse the projects without signing up.\n\n"
    + "What is sure: every approved listing is shown, newest first, and a message sent with Contact the builder goes straight to the builder.\n\n"
    + "[Browse projects](/orbyt#projects)";
  const FEATURE_ORBYT = "**There's no featuring on Orbyt:** nobody pays to be shown first, and MTRX Horizyn doesn't pick favourites. "
    + "Approved projects are shown newest first, and investors and partners filter them by what the builder is looking for and by stage.\n\n"
    + "A clear name, one line and description help most. [Show your project](/orbyt#show)";
  const FEATURE_VAULT = "**There's no featuring on AppVault:** nobody pays to be shown first, and MTRX Horizyn doesn't pick favourites. "
    + "Approved apps are listed newest first, and buyers search and filter by category, platform and price.\n\n"
    + "A clear name, one line and description help buyers find yours. [Sell your app](/appvault#sell)";

  // AppVault: the link again, and selling from start to finish.
  const RESEND = "**Use Send me my link again** on AppVault: type the email you bought with, and we email your private **My AppVault** "
    + "link again, with your downloads, licence keys and subscriptions. No account or password is needed.\n\n"
    + "Nothing came? Check your spam folder, and that it's the same email you used.\n\n[Send me my link again](/appvault#mine)";
  const SELL_STEPS = "**From start to finish, on AppVault:**\n\n"
    + "1. **Sell your app**, on this page (18 or over): its name, one line, a description, the category, platforms, the price "
    + "(free, one-time or monthly) and your email (never shown).\n"
    + "2. **A quick check** by MTRX Horizyn, then we email your private manage link.\n"
    + "3. With that link, **upload your app** (or give your web-app link) and, for a paid app, **connect your own Stripe account**.\n"
    + `4. Once your file is approved, buyers can buy it. **Stripe pays you** directly; MTRX Horizyn takes ${fee} of each sale and nothing else.\n\n`
    + "[Sell your app](/appvault#sell)";
  // Genesis Pro beside the free Genesis ("What's the difference between free and Pro?").
  function proVs(ctx) {
    // 1.39.0: "isn't Pro a waste of money?": calmly, you don't need it.
    const doubt = ctx && typeof ctx.label === "string" && CONCEPTS.proDoubt.test(ctx.label.toLowerCase());
    if (pro && doubt) {
      return `**You don't need it: Genesis is free, and Genesis Pro is an optional extra** (${proPrice} a month, paid by a grown-up, cancel any time). `
        + "It's only worth it for someone who asks Genesis for help a lot.\n\n"
        + `- **Free, for good:** every project, step and spark, Download and Import${aiOn ? `, and Ask Genesis (${freeDay || "a few"} answers a day)` : ""}.\n`
        + "- **Pro adds:** more Ask Genesis answers, longer answers plus a four-week plan, website words and price ideas, a private cloud backup, and a project download as a tidy plan.\n\n"
        + "Try the free plan first; you can add Pro later, or never. [See Genesis Pro](/genesis#pro)";
    }
    if (!pro) return "**Genesis is free, and there's no Pro to buy right now:** every project, step and spark costs nothing.\n\n[Start my idea](/genesis#new)";
    return `**Genesis is free; Genesis Pro is an optional extra** (${proPrice} a month, paid by a grown-up, cancel any time) for people who ask Genesis for help a lot.\n\n`
      + `- **Free:** every project, step and spark, Download and Import${aiOn ? `, and Ask Genesis (${freeDay || "a few"} answers a day)` : ""}.\n`
      + "- **Pro adds:** more Ask Genesis answers, longer answers plus a four-week plan, website words and price ideas, a private cloud backup, and a project download as a tidy plan.\n\n"
      + "[See Genesis Pro](/genesis#pro)";
  }

  // Topics (1.28.0): what a typed question is about, checked first by every
  // built-in answer on the page. A typed question reaches one answer through
  // its `match` words (core 1.4.2); whichever it reaches, these make sure the
  // words get the right reply ("Is my data safe?", "I'm 16, can I show my project?").
  // A button pressed (or its own words typed) always gets its own answer.
  // 1.29.0: a greeting may be "yo" or "good morning"; more ways to ask each
  // thing (an age next to "send", "how long does it take", "how do I start a
  // project", "will I lose my idea", "is my info private", "can kids use this").
  const GREET = /^(hi+|hello|hey+|hiya|howdy|yo|(good )?(morning|afternoon|evening))\b[\s,!.]*(there|pilot)?[\s!.?]*$/;
  const IDEA_HAD_WORDS = /\b(i|we)('ve| have|'ve got| got| have got)\b.*\bideas?\b|\bidea for\b(?! (me|us)\b)|^(my )?idea\b/;
  // 1.39.0: "I have no ideas", "I don't have an idea yet": not an idea had (the example's).
  const NO_IDEA = /\b(no|any|zero) ideas?\b|\b(don'?t|do not|haven'?t|have not|never) (got |have )?(an?|any) ideas?\b|\bout of ideas\b|\bnot got (an?|any) ideas?\b/;
  const IDEA_HAD = { test: (t) => IDEA_HAD_WORDS.test(t) && !NO_IDEA.test(t) && !CONCEPTS.several.test(t), source: IDEA_HAD_WORDS.source };
  // 1.39.0: "Pilot" with a limit is Ask Genesis's daily limit ("what's the daily limit on pilot").
  const PILOT_ASK = (t) => /\bpilot\b|^who are you\b/.test(t) && !/\b(limits?|how many|per (day|hour)|a day|daily|allowance)\b/.test(t);
  const EXAMPLE_ASK = /\b(give|suggest|need|want)\b.*\bideas?\b|\bany ideas\b|\bideas? (please|for me)\b|\bexample\b/;
  // 1.34.0: what builders ask about Orbyt and AppVault, on every page where
  // it fits ("Does Orbyt take a cut?", "How much do I keep?", "Who owns my
  // app?"), with the names as they're often typed ("orbit", "app vault",
  // "appvalt").
  const ORB = /\b(orbyt|orbit|orbyte|orbt|obryt|orybt|showcase)\b/;
  const VAULT = /\b(app ?vault|app ?valt|appvalt|app ?vualt|app ?volt|vault)\b/;
  const CUT = /\b(cut|cuts|commission|percent|percentage|equity|stake|fee|fees|slice|a piece|a share of (it|the|my|what)|takes? (a |any |a bigger )?(share|piece|slice|percentage|bit))\b|%/;
  const MONEY = /\b(free|cost|costs|price|pay|paid|charge|charges|money)\b/;
  const orbytCut = (all) => (t) => ORB.test(t) && !VAULT.test(t) && (CUT.test(t) || /\btakes? (a|any|anything|money)\b/.test(t) || (all && MONEY.test(t)));
  const EQUITY_ASK = /\bequity\b|\bstakes?\b|\b(take|want|get|own|ask for|claim|demand|expect)s? (a |any |some )?(share|part|piece|slice|stake) (of|in|from)\b|\bshares in\b|\b(get|gets|take|takes|want|wants|claim|claims|have|has)( any| some)? ownership\b/;
  const vaultFee = (t) => VAULT.test(t) && /\b(take|takes|taking|cut|fee|fees|commission|percent|percentage|charge|charges|much|keep)\b|%/.test(t);
  const VERSUS = /\b(differen\w*|versus|vs|compare\w*|same thing)\b/;
  const versus = (t) => VERSUS.test(t) || (ORB.test(t) && VAULT.test(t));
  // 1.39.0: "does MTRX get any ownership?": the company as the owner is the equity answer's (No).
  // "Will MTRX want a percentage of my business?" (home and Genesis; on Orbyt a cut is Orbyt's own answer).
  const EQUITY_CUT = /\b(take|want|get|ask for|claim)s? (a |any |some )?(percentage|cut) (of|from) (my|our)\b/;
  const COMPANY_OWNS = /\b(does|do|will|would|could|can|is) (you|mtrx( horizyn)?|horizyn|the company|they)\b.*\b(own|owns|claim|claims|(get|gets|take|takes|want|wants|have|has) (any |some )?(ownership|equity|stake))\b/;
  // 1.39.0: "take" only with its object ("take my idea"): "how much do you take when my app sells" is the fee.
  const OWN_ASK = /\bwho owns?\b|\bownership\b|\bowner of\b|\b(steal|stole|stolen|copy|copied|nick)\b.*\b(my )?(idea|ideas|project|app)\b|\b(take|taking|took) (away )?(my|our|the|your) (idea|ideas|project|app)\b/;
  const AGE18 = /\b18\b|\badults?\b|\bgrown ?ups?\b|\bunder ?age\b/;
  const EDIT_ASK = /\b(edit|editing|change|update|fix|hide|delete|remove|unlist|take down)\b.*\b(listing|listings|project|app|it|description|price|post)\b|\bmanage link\b|^edit\b|\btake (it|my \w+|the \w+|this \w+) down\b/;
  const APPROVED_ASK = /\bapprov\w*\b|\b(go|goes|going|be|is) (live|public)\b|\bpublished\b|\baccepted\b|\bquick check\b/;
  const EMAIL_ASK = (t) => /\b(e-?mails?|email address|phone number|my number)\b/.test(t)
    && /\b(private|shown|show|showing|public|see|seen|sees|visible|share|shared|safe|hidden|hide|sell|sold|who)\b/.test(t);
  const SAFE_ASK = /\b(wreck|harm|damage|infect|dodgy|safe|safety|secure|security|trust|trustworthy|legit|scam|scams|virus|viruses|malware|dangerous|risky|risk)\b/;
  const STORY_ASK = /\bwhy\b.*\b(kids?|children|child|family|families|rankup|chores?|business|businesses|different|so many|these|three|six)\b.*\b(apps?|here|site|make|company)?\b|\b(kids?|family) apps? (here|on this)\b|\bwhat (does|do) (mtrx( horizyn)?|you|the company) (do|make)\b|\bwhat ties\b/;
  // 1.35.0: "Why does a fridge-alarm company run a showcase?", "Why a fun kids
  // app next to serious business tools?", "What is MTRX Horizyn?": the
  // company's story too. A "why" about a rule ("Why can't kids post?", "Why
  // do I need to be 18?") is the rule's question, not the story's.
  const STORY_WHY = /\bwhy\b.*\b(kids?|children|family|families|rankup|chores?|business|businesses|fridges?|alarms?|freezers?|showcase|company|serious|fun|mix|mixed|together|so many|these apps|three|six|different)\b/;
  const RULE_WHY = /\b(can'?t|cannot|can i|allowed|need|have to|must|old|age|18|post|posting|publish|sell|buy|pay|refund|approved|rejected|hidden|removed)\b/;
  const WHAT_CO = /^(so )?(what|who)('s| is| are) (mtrx|mtrx horizyn|this company|the company|you guys)\b|\bwhat (kind of|sort of) company\b|\bwhat (exactly )?(is|does|do) (mtrx( horizyn)?|you guys|this company|the company|your company)( exactly)? (do|make|about)\b/;
  const storyAsk = (t) => STORY_ASK.test(t) && !RULE_WHY.test(t) || (STORY_WHY.test(t) && !RULE_WHY.test(t)) || WHAT_CO.test(t);
  // 1.42.1 (round-21 review): on Home, a broad "what do you do / what is this
  // company / what's all this" is the company as a whole (storyAnswer: the one
  // idea and its three groups), never one app because a grandson or a fridge
  // is mentioned beside it. Not "what do you do with my data" (WHAT_CO_NOT).
  const WHO_YOU = "(you|you lot|you guys|you people|you folks|y'all|u|ya|yous|youse|mtrx( horizyn)?|horizyn|the company|this company|your company|this lot|this outfit|this firm)";
  const WHAT_CO_WIDE = new RegExp([
    `\\bwhat (is it|is that|exactly is it|it is|is it exactly|is it that) (that )?${WHO_YOU}( \\w+){0,2} (do|make|build|offer|sell|are about)\\b`,
    `\\bwhat (do|does|did) ${WHO_YOU}( (actually|really|exactly|even|all|lot|guys|people|folks|ever|basically|mainly|then|here|do))* (do|make|build|offer|sell|create|work on)\\b`,
    `\\bwhat('s| is| are) (all )?(this|these|that)( (all|really|actually|exactly))*( about)?\\s*[?.!]*$`,
    `\\bwhat('s| is) (this|the|your) (company|business|outfit|firm|lot|lot here|site|website|web site|place)( (all|really|actually|exactly|then))*( about| for)?\\s*[?.!]*$`,
    `\\bwhat (kind|sort|type) of (company|business|firm|outfit|thing) (is|are) (this|it|you|mtrx)\\b`,
    `\\bwhat('s| is| are) (mtrx( horizyn)?|horizyn|you guys|you lot|this mtrx( thing)?|the mtrx( thing)?)( (all|really|actually|exactly|then))*( about)?\\s*[?.!]*$`,
    `\\b(tell me|explain) (about )?(what )?${WHO_YOU}( \\w+){0,2} (do|make|are)\\b`,
    `\\b(know|tell (me|us|her|him)|explain|wondering|wonder|understand|get|figure out|work out) what ${WHO_YOU}( (actually|really|exactly|even))? (is|are|does|do)( (all )?about)?\\s*[?.!]*$`,
  ].join("|"));
  const WHAT_CO_NOT = /\b(do|does|did|make|build|offer|sell)( \w+)? (with|about|if|when|for (me|my)|to (me|my)|on (my|the)|in (my|the))\b|\b(data|e-?mails?|info\w*|ideas?|money|cut|fees?|charge|cost|price|takes?)\b/;
  // 1.42.1 (round-21 review): an idea that isn't software (things you make
  // and sell in person, a market stall, a service), planned with Genesis, is
  // "any idea, not only apps" (ANY_IDEA), never "sell it on AppVault" (an
  // app store). The kinds of idea anyIdeaAsk names, and goods and services like them.
  const OFFLINE_IDEA = new RegExp("\\b(cake|cakes|club|charity|fundraiser|stall|band|book|podcast|garden|gardening|youth|community|hustle|"
    + "wedding|party|scouts?|guides|bakery|event|events|service|small business|"
    + "bak(e|es|ed|ing|er|ers)|bread|sourdough|loaves|cupcakes|cookies|biscuits|brownies|jams?|chutneys?|candles?|soaps?|jewell?ery|crafts?|"
    + "knit\\w*|pottery|ceramics|clothes|clothing|t-?shirts|paintings|plants|flowers|eggs|honey|veg|vegetables|street food|"
    + "(farmers'?|street|christmas|craft|flea|night|village|local) (market|fair)s?|markets?|craft fairs?|car boot\\w*|food (truck|van)s?|"
    + "catering|cleaning business|dog walk\\w*|pet sitting|babysitting|tutoring|landscaping|plumbing|hairdress\\w*|salon|cafe|caf\u00e9|"
    + "food stall|coffee (cart|van|stall))\\b");
  const SOFTWARE_IDEA = /\b(apps?|software|games?|websites?|web ?sites?|programs?|programmes?|code|coding|online (shop|store)|digital|saas|plugins?|extensions?|bots?|web ?(services?|apps?|tools?))\b/;
  const IDEA_PLAN = /\b(sell\w*|plan (it|that|this|out|for|a|an|the)|planning|help (me |us )?(plan|with|start|grow|launch|organi[sz]e|set)|start(ing)? (a|an|my|our|up)|launch\w*|set(ting)? (it |that )?up|grow\w*|business|side hustle)\b/;
  // 1.42.1 (round-21 review): "must I finish Spark before I can open Plan?"
  // asks whether a stage is locked (No: move on when it feels right), never
  // "Every step done? Well done!".
  const FINISH_BEFORE = new RegExp("\\b(must|have to|has to|need to|needs to|got to|gotta|required to|should|supposed to|compulsory to|mandatory to|obliged to)"
    + "( \\w+){0,2} (finish|complete|do|tick( off)?|get through|be done with|wrap up)\\w*( \\w+){0,5} before\\b"
    + "|\\b(can|could|may) (i|we) (open|start|go to|go on to|move (on )?to|get to|skip to|jump to|look at|work on|begin)( the)? (spark|plan|build|launch|next|later|another)( stage| step)?\\b.*\\bbefore\\b"
    + "|\\b(spark|plan|build|launch|stages?|steps?|next stage|next step)( stage| step)? (stays? |is |are )?locked\\b|\\blocked (until|till|unless)\\b");
  const offlineIdea = (t) => OFFLINE_IDEA.test(t) && !SOFTWARE_IDEA.test(t) && IDEA_PLAN.test(t)
    && (/\bgenesis\b/.test(t) || (path === "/genesis" && /\b(help\w*|plan|planning|use|organi[sz]\w*)\b/.test(t)));
  const companyWhat = (t) => path === "/" && WHAT_CO_WIDE.test(t) && !WHAT_CO_NOT.test(t)
    && !/\b(genesis|orbyt|orbit|appvault|app vault|pilot|rankup|rank up|cyberlogix|cyber logix|omniarmor|omni armor|early access|bundle)\b/.test(t);
  // Questions about one of the founding apps ("What does CyberLogix actually do?", "when will rankup come out").
  const APP_NAME = /\b(rankup|rank up|cyberlogix|cyber logix|omniarmor|omni armor)\b/;
  const APP_WHEN = /\bwhen\b|\bcome out\b|\b(launch|launches|launching|release|released|open|opens|opening|ready|available|out yet|date)\b/;
  const INVEST_ASK = /\binvest\w*\b.*\b(you|your|mtrx|the company|company|in it)\b|\b(buy|acquire) (the|your|this) (company|business)\b|\bbuy (shares|stock)\b/;
  const CONTACT_US_ASK = /\b(contact|reach|email|write to|talk to|message|call|phone) (you|mtrx|mtrx horizyn|the company|the team|us|someone|a person|a human|support)\b|\bget in touch\b|\b(customer )?support\b|\bhow (do|can) i (contact|reach)\b/;
  const ACCOUNT_ASK = /\bacc?ounts?\b|\bsign ?(up|in)\b|\blog ?in\b|\bregister\b|\bpassword\b/;
  // 1.36.0 (R14 review): the new topics' words.
  // "What do you guys actually make?", "Who's behind this site?", "What apps do you have?"
  const WHAT_MAKE = /\bwhat (do|does) (you|you guys|y'all|u|u guys|mtrx( horizyn)?|the company|this company|your company)( (actually|really|exactly|even|all))? (make|do|build|sell|offer|create)( (here|exactly|actually|then|now))?\s*[?.!]*$/;
  const BEHIND = /\bwho('s| is| are)\s+(behind|running|in charge of)\b|\bwho are you guys\b|\bwho('s| is) the (team|founder|owner)\b/;
  const APPS_ASK = (t) => /\bwhat (apps|products|software|tools)\b|\b(which|what) apps? (do|does|have|has|are there|is there)\b|\bapps? (do|does) (you|mtrx)\b|\blist (of )?(your |the |all )?apps\b|\ball (your|the) apps\b/.test(t)
    && !/\b(coming|soon|open|opens|opening|launch\w*|release\w*|when)\b/.test(t);
  const EARLY_ASK = /\bearly access\b|\bwait(ing)? ?list\b|\bbe (the )?first to (try|know|hear|use)\b|\bbeta\b|\b(sign(ing|ed)? ?up|join(ing|ed)?|register(ing|ed)?) early\b|\bearly (sign ?ups?|birds?)\b/;
  // "Can I sell shares through Orbyt?" (not "Can I buy shares in MTRX Horizyn?", which is INVEST_ASK).
  const SHARES_ASK = /\b(sell|selling|offer|offering|issue|issuing|give|giving) (my |our |some |any )?(shares|stock|equity)\b|\b(shares|stock) (through|on|via|in) (orbyt|orbit|here|this)\b|\bcrowd ?fund\w*\b|\b(kickstarter|indiegogo|gofundme|go fund me|patreon|seedrs|crowdcube)\b|\braise (money|funds|funding|capital|investment)\b|\btake (investments?|payments?|money) (through|on|via)\b/;
  const INVESTOR_CHECK = /\b(check|checks|checked|checking|verify|verifies|verified|vet|vets|vetted|screen|screens|screened|real|genuine|legit|trust|trusted|trustworthy|scam\w*|fake|safe|confirm\w*)\b.*\binvestors?\b|\binvestors?\b.*\b(check|checked|verified|vetted|screened|real|genuine|legit|trust\w*|scam\w*|fake|safe|confirmed)\b/;
  const HOW_MANY_ASK = /\bhow many\b.*\b(investors?|people|users|visitors|buyers|members)\b|\b(number|count) of (investors|users|people|visitors|buyers)\b|\bhow (big|popular|busy)\b|\b(lots|many|any) (of )?investors (on|use|using|here)\b/;
  const FEATURE_ASK = /\bfeatur\w*\b|\bfront page\b|\btop of the (list|page|results)\b|\bspotlight\w*\b|\btrending\b|\bhighlight(ed)?\b|\bshown first\b|\bpay to (be|get) (seen|shown|listed first)\b/;
  // Genesis: how many steps, hiding steps, what a spark is, what to do first, "talk to people or build?".
  const STEPS_ASK = /\bhow many (steps|stages|tasks)\b|\b(number|list) of (steps|stages)\b|\bwhat (are )?the (steps|stages)\b|\bwhat steps\b/;
  const SKIP_ASK = /\b(skip|skipping|hide|hiding|remove|delete|ignore|leave out|turn off|get rid of)\b.*\b(steps?|tasks?)\b|\b(steps?|tasks?)\b.*\b(skip|optional|don'?t need|do not need|not needed|doesn'?t fit|in order|any order)\b|\bhave to do (every|all|each) (the )?steps?\b|\badd (my own|a|an?|new) (step|task)s?\b/;
  const SPARK_WHAT = /\bwhat('s| is| are)( a| the)? sparks?\b|\bsparks?\b.*\b(mean|meaning|for|explain)\b|\bwhat do(es)? (a |the )?sparks? (do|mean)\b/;
  const FIRST_STEP = /\bwhat (should|do|can|would) (i|we) do (first|next|now|today)\b|\bwhat('s| is) (my |the )?(first|next) (step|thing)\b|\bwhat (comes|do i do) (first|next)\b|\bwhere do i go from here\b/;
  const TALK_ASK = /\b(talk|talking|speak|speaking|ask|asking|survey|interview)\w* (to |with )?(some |real |a few |more )?(people|users|customers|anyone|neighbou?rs|friends|potential)\b|\b(build|make|code)\w*\b.*\bor\b.*\b(talk|ask|research|test|survey)\w*\b|\b(talk|ask|research|test|survey)\w*\b.*\bor\b.*\b(build|make|code)\w*\b|\bvalidat\w*\b|\bis (my|this|it) (idea )?(a )?good idea\b|\bgood idea\b|\b(my|this|the) idea (is )?any good\b|\bwill (people|anyone) (use|want|pay for)\b/;
  // AppVault: the link again, and selling from start to finish.
  const RESEND_ASK = /\b(e-?mails?|mail|link)\b( \w+){0,6} (never|hasn'?t|has not|didn'?t|did not|still hasn'?t) (arrived|came|come|shown up|showed up|turned up|got here)\b|\b(lost|lose|deleted|missing|can'?t find|cannot find|couldn'?t find|never got|didn'?t get|never received|didn'?t receive)\b.*\b(e-?mails?|link|receipt|purchase|purchases|download)\b|\bresend\b|\bsend (it|me|the link|my link|the email)\b.*\bagain\b|\b(link|e-?mail|download|downloads|purchase)\b.*\bagain\b|\b(bought|paid for|purchased|downloaded)\b.*\b(can'?t|cannot|couldn'?t) (find|see|get to|open)\b/;
  const SELL_LONG = /\b((what are )?the steps to (sell|list|offer|put)|for sale|start to finish|step by step|from scratch|beginning to end|whole process|everything i need to do)\b|\b(list|listed|listing) and (get )?paid\b|\b(get|getting) (it |my \w+ )?(listed|on sale|up for sale)\b|\b(charge|sell it for|price it at)\b.*\b(dollars?|bucks|pounds?|euros?|\$ ?\d+|\d+ ?\$)\b|\bi (made|built|wrote|created|finished|coded)\b.*\b(game|app|tool|program)\b.*\b(sell|charge|listed|list|money|paid)\b/;
  const PRO_VS = (t) => /\bpro\b/.test(t) && (VERSUS.test(t) || /\bfree\b.*\bpro\b|\bpro\b.*\bfree\b|\bwhat (do i get|does pro (add|give|do)|is in pro)\b|\bworth it\b/.test(t));
  // A topic whose words are one broad word or two ("company", "data",
  // "phone") counts for less than a precise one (1.37.0: resolve).
  const BROAD = true;
  const TOPICS = {
    "/": [
      ["greet", GREET, greeting],
      ["pilot", PILOT_ASK, () => PILOT_TEXT],
      ["story", (t) => storyAsk(t) || WHAT_MAKE.test(t), storyAnswer],
      ["made", BEHIND, () => MADE],
      ["proVs", PRO_VS, proVs],
      ["versus", versus, () => APPVAULT_VS, BROAD],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["orbytCut", orbytCut(true), orbytCutAnswer],
      ["invest", INVEST_ASK, () => INVEST],
      ["shares", SHARES_ASK, () => SHARES],
      ["equity", EQUITY_ASK, equityAnswer],
      ["equity", (t) => EQUITY_CUT.test(t) && !ORB.test(t) && !VAULT.test(t), equityAnswer],
      ["made", /\bwho owns (this|the|mtrx)\b(?!.*\b(idea|ideas|project|app)\b)/, () => MADE],
      ["eaFree", (t) => CONCEPTS.eaCost(t) && !CONCEPTS.sellMyData.test(t), () => EA_FREE],
      ["early", EARLY_ASK, () => EARLY],
      ["apps", APPS_ASK, readyAnswer],
      ["own", (t) => OWN_ASK.test(t) && !COMPANY_OWNS.test(t), () => OWN_IDEA],
      ["appWhen", (t) => APP_NAME.test(t) && APP_WHEN.test(t), appsAnswer],
      ["appAbout", APP_NAME, appAbout, BROAD],
      ["contactUs", CONTACT_US_ASK, contactUsAnswer],
      ["account", ACCOUNT_ASK, () => SITE_ACCOUNT, BROAD],
      ["appvault", (t) => VAULT.test(t) || /\bsell(ing)? (my|an?|the|our) (app|game)\b/.test(t), () => APPVAULT_TEXT, BROAD],
      ["made", /\bwho('s| is)? ?(made|makes|built|created|runs|is behind)\b|\b(made|built|created) (this|it|the (web)?site|mtrx)\b|\b(company|founder)\b/, () => MADE, BROAD],
      ["privacy", /\b(data|privacy|private|safe|secure|security|track|tracking|tracked|cookies?|info|information|personal)\b/, privacyAnswer, BROAD],
      ["age", /\bhow old\b|\bold enough\b|\b(age|ages|aged)\b|\b(i'?m|i am|im)\s+(only |just )?\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b|\b(kids?|children|child|teens?|teenagers?|mum|mom|mam|mummy|mommy|dad|daddy|nan|nana|nanna|gran|granny|grandma|grandmother|grandad|granddad|grandpa|grandfather|grandparents?|parents?)\b.*\b(use|join|try|allowed|sign ?up|manage|cope)\b/, homeAgeAnswer],
      ["example", EXAMPLE_ASK, exampleIdea],
      ["free", /\bgenesis\b.*\b(free|cost|costs|price|pay|paid|much|pro|charge|money)\b|\b(free|cost|costs|price|pay|paid|much|charge|money)\b.*\bgenesis\b|\bpro\b/, freeAnswer, BROAD],
      ["genesis", /\bgenesis\b/, () => START_IDEA, BROAD],
      ["talkFirst", TALK_ASK, talkFirst],
      ["idea", IDEA_HAD, () => IDEA],
    ],
    "/genesis": [
      ["greet", GREET, greeting],
      ["pilot", PILOT_ASK, () => PILOT_TEXT],
      ["story", (t) => storyAsk(t) || WHAT_MAKE.test(t), storyAnswer],
      ["proVs", PRO_VS, proVs],
      ["versus", versus, () => APPVAULT_VS, BROAD],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["orbytCut", orbytCut(true), orbytCutAnswer],
      ["invest", INVEST_ASK, () => INVEST],
      ["shares", SHARES_ASK, () => SHARES],
      ["equity", EQUITY_ASK, equityAnswer],
      ["equity", (t) => EQUITY_CUT.test(t) && !ORB.test(t) && !VAULT.test(t), equityAnswer],
      // 1.36.0: how many steps, hiding them, a spark, "talk to people or build?", what to do first.
      ["steps", STEPS_ASK, stepsAnswer],
      ["skip", SKIP_ASK, skipAnswer],
      ["sparkWhat", SPARK_WHAT, sparkWhat],
      ["talkFirst", TALK_ASK, talkFirst],
      ["firstStep", FIRST_STEP, nextAnswer],
      // 1.35.0: Ask Genesis's free answers, a copy on another device, a deleted project, every step done.
      ["askLimit", /\b(ai|ask genesis|questions?|answers?|asks?)\b.*\b(free|how many|limit|limits|left|per day|a day|daily|allowance)\b|\b(free|how many|limit)\b.*\b(ai|ask genesis|questions|answers|asks)\b/, () => ASK_LIMIT],
      ["deleted", (t) => !CONCEPTS.clear.test(t) && /\b(deleted|delete|deleting|removed|undo|undelete|recover|restore|get back|bring back|got rid)\b/.test(t) && /\b(project|projects|idea|ideas|it|back)\b/.test(t), () => DELETED],
      ["export", /\b(export|exporting|download|downloading|transfer|transferring|sync|syncing|import|importing)\b|\b(phone|laptop|computer|tablet|ipad|pc|mac|device|devices|another browser|other browser)\b/, exportAnswer, BROAD],
      // (1.38.0: "Do I have to go through every step one by one?" is the order of the steps.)
      ["finished", (t) => /\b(finish|finished|finishing|complete|completed|done with|all done)\b.*\b(steps?|it|project|plan|all)\b|\bevery step\b|\bafter (launch|the last step)\b/.test(t)
        && !/\bone (by|at a) (one|time)\b|\bin (any )?order\b|\bgo through\b/.test(t), () => FINISHED],
      ["contactUs", CONTACT_US_ASK, contactUsAnswer],
      // "Who owns my idea if I put it on Orbyt?": the showcase's promises.
      ["own", (t) => ORB.test(t) && OWN_ASK.test(t), () => OWN_IDEA],
      // "Will you steal my idea?", "Is it safe?": ownership, and where it's kept.
      ["genesisOwn", (t) => (OWN_ASK.test(t) || /\b(safe|secure|private|privacy|see|read|look at)\b.*\b(idea|ideas|project|projects|it|this)\b|\b(idea|ideas|project|projects)\b.*\b(safe|secure|private)\b|\bis (it|this) (safe|private|secure)\b|^(safe|private)\b/.test(t)
        || /\b(you|mtrx( horizyn)?|anyone|someone|people|they|others|the company|staff)\b.*\b(see|read|share|sell|steal|copy|take|use|look at|access)\b.*\b(idea|ideas|project|projects)\b/.test(t)
        || /\b(idea|ideas|project|projects)\b.*\b(stay|stays|remain|remains|kept)\b.*\b(mine|yours|private|secret|safe)\b/.test(t))
        && !/\b(can|do|where|how) (i|we) (see|view|find|look at|get to) (all )?my\b/.test(t), genesisOwnAnswer],
      ["genesisSell", /\bsell\w*\b|\bmake money\b|\bearn (money )?from\b|\b(app ?store|marketplace)\b/, () => GENESIS_SELL, BROAD],
      ["appvault", VAULT, () => APPVAULT_TEXT, BROAD],
      ["genesisShow", (t) => /\binvestors?\b|\bfunding\b|\bpartners?\b|\bput (it|this|my (idea|project)) on (orbyt|orbit)\b|\b(show|pitch|present|publish|post|list)\b.*\b(it|idea|project|world|people|everyone|public)\b.*\b(investors?|people|world|everyone|online|public|orbyt|orbit)?\b/.test(t)
        && !/\b(my projects|saved|where)\b/.test(t), () => GENESIS_SHOW],
      ["age", /\bhow old\b|\bold enough\b|\b(age|ages|aged)\b|\b(i'?m|i am|im)\s+(only |just )?\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b/, homeAgeAnswer],
      ["account", ACCOUNT_ASK, () => SITE_ACCOUNT, BROAD],
      // "How do I start a project?", "Where do I begin?" (1.29.0).
      ["start", /\b(how|where) (do|can|should|would) (i|we|you) (start|begin)\b|\b(start|begin|create|make|add)( a| an| my| another)?( new)? (project|idea)\b|^(start|begin)\b/, () => START_IDEA],
      ["example", EXAMPLE_ASK, exampleIdea],
      ["free", /\bpro\b|\b(free|cost|costs|price|pay|paid|much|charge|money)\b/, freeAnswer, BROAD],
      // "Is my idea saved?", "Will I lose my idea?"; "Where are my saved
      // projects?" is the list itself.
      ["saved", (t) => /\b(save|saved|saving|keep|kept|store|stored|lose|lost|losing|backup|back up|disappear|gone|refresh\w*|reload\w*|remember\w*)\b/.test(t) && !/\b(where|show|list|see|private|secret)\b/.test(t), savedAnswer, BROAD],
      ["idea", IDEA_HAD, () => IDEA],
    ],
    "/orbyt": [
      ["greet", GREET, greeting],
      ["pilot", PILOT_ASK, () => PILOT_TEXT],
      ["story", storyAsk, storyAnswer],
      ["versus", versus, () => APPVAULT_VS, BROAD],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["appvault", (t) => VAULT.test(t) || /\bsell(ing)? (it|this|(my|an?|the|our) (app|game|project))\b/.test(t), () => APPVAULT_VS],
      // 1.36.0: selling shares, checking investors, how many there are, featuring.
      ["shares", SHARES_ASK, () => SHARES],
      ["investorCheck", INVESTOR_CHECK, investorCheck],
      ["howMany", HOW_MANY_ASK, () => HOW_MANY],
      ["feature", FEATURE_ASK, () => FEATURE_ORBYT],
      ["equity", EQUITY_ASK, equityAnswer],
      ["orbytCut", (t) => orbytCut(false)(t) || (CUT.test(t) && !/\b(stripe|card)\b/.test(t)) || /\btakes? (a|any) cut\b/.test(t), orbytCutAnswer],
      ["age", (t) => AGE18.test(t) || /\b(i'?m|i am|im|age|aged)\s+(only |just )?\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b|\b(how old|old enough|age|young|younger|teen|teenager|kids?|child|children|under ?1[38])\b/.test(t), ageAnswer],
      ["email", EMAIL_ASK, orbytEmailAnswer],
      // "Can someone copy my idea?": the showcase's promises (1.35.0).
      ["copy", /\b(steal|steals|stole|stolen|copy|copies|copied|nick|rip off|rips off)\b/, () => OWN_IDEA, BROAD],
      ["invest", INVEST_ASK, () => INVEST],
      ["contactUs", (t) => CONTACT_US_ASK.test(t) && !/\b(builders?|investors?|me)\b/.test(t), contactUsAnswer],
      ["contact", (t) => (/\bcontact\w*\b|\breach (me|us|the builder|builders?)\b|\bget in touch\b|\bmessage (me|us|the builder|builders?)\b|\b(investors?|partners?|people|buyers?)\b.*\b(find|message|email|reach|talk to|write to)\b/.test(t))
        && !/\b(contact|reach|email|write to|message) (you|mtrx|the company)\b/.test(t), () => ORBYT_CONTACT],
      ["edit", EDIT_ASK, () => ORBYT_EDIT],
      ...(review ? [
        ["reviewWho", /\breview\b.*\b(person|people|human|someone|somebody|staff|real|written|writes|write|writing|wrote|ai|robots?|bots?|automatic|automated|computer|machine|who)\b|\b(person|people|human|someone|somebody|staff|real|written|writes|write|writing|who|ai|robots?|bots?|computer)\b.*\breview\b/, reviewWho],
        ["reviewTime", /\breview\b.*\b(long|take|takes|time|when|fast|quick|soon|hours?|days?)\b|\b(long|when|fast|quick|soon)\b.*\breview\b/, reviewTime],
      ] : []),
      ["approved", APPROVED_ASK, () => ORBYT_APPROVED],
      // "How long does it take?", "How fast?": the whole wait (1.29.0); a
      // question about the reply keeps "What happens after I send?".
      ["time", (t) => /\bhow (long|fast|quick|quickly|soon)\b|\bhow much time\b/.test(t) && !/\b(reply|replies|respond|answer|hear|check|approv\w*|okay\w*)\b/.test(t), timeAnswer],
      ["cost", /\b(cost|costs|price|pay|paid|much|free|charge|money|fee|fees)\b/, costAnswer, BROAD],
      ["build", /\b(build|make|create|develop|code)\b.*\b(my|an?|the|our)\b.*\b(app|game|website|site|idea)\b(?!.*\bwithout\b)|\b(build|make) (it|this) for (me|us)\b/, () => BUILD],
      // "Who can see my listing?": the showcase's promises (listings are public).
      ["public", /\bwho (can|could|will|gets to) see\b|\b(is|are) (it|my listing|my project|listings) public\b/, () => OWN_IDEA],
      ["safe", (t) => SAFE_ASK.test(t) && !/\b(idea|ideas)\b/.test(t), () => ORBYT_SAFE],
      ["howPitch", (t) => /\bsubmit\b|^(how|where) (do|can|should|would) (i|we) (send|pitch|show|publish|post|list)\b|\b(send|show|publish|post|list) (my|an|the|our|a) (idea|pitch|project)\b/.test(t)
        && !/\b(after|happens|then|next|expensive|cost|costs|free|pay|price|fee|risk\w*|dangerous|unwise|worried|scared|afraid)\b/.test(t), () => PITCH_HOW],
      ["idea", IDEA_HAD, () => PITCH_IT],
    ],
    "/appvault": [
      ["greet", GREET, greeting],
      ["pilot", PILOT_ASK, () => PILOT_TEXT],
      // 1.35.0: before the age rules, so "Why is there a kids app here?" is the story, not who may buy.
      ["story", storyAsk, storyAnswer],
      // 1.36.0: "I bought an app but lost the email": the link again.
      ["resend", RESEND_ASK, () => RESEND],
      ["account", (t) => /\bacc?ounts?\b|\bsign ?(up|in)\b|\blog ?in\b|\bregister\b|\bregistration\b|\bpassword\b/.test(t) && !/\b(stripe|bank)\b/.test(t), () => APPVAULT_ACCOUNT, BROAD],
      ["age", (t) => AGE18.test(t) || /\bhow old\b|\bold enough\b|\b(age|ages|aged|young|younger|teens?|teenagers?|kids?|child|children|parent|guardian|under ?18|minors?)\b|\b(i'?m|i am|im)\s+(only |just )?\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b/.test(t), appvaultAgeAnswer],
      ["refund", /\brefund(s|ed|ing)?\b|\bmoney back\b/, () => APPVAULT_REFUND],
      ["versus", (t) => ORB.test(t) || VERSUS.test(t), () => APPVAULT_VS, BROAD],
      ["email", EMAIL_ASK, () => APPVAULT_EMAIL],
      ["feature", FEATURE_ASK, () => FEATURE_VAULT],
      // A long "how do I list it and get paid, from start to finish" is the sell answer, as steps.
      ["sell", SELL_LONG, sellAnswer],
      ["subscription", /\b(un)?subscri\w*\b|\bmonthly\b|\brecurring\b|\b(per|a|every) month\b/, subscriptionAnswer, BROAD],
      ["own", (t) => OWN_ASK.test(t) || /\b(own|owns|ownership)\b.*\b(app|apps|game|it)\b/.test(t)
        // 1.39.0: "Does MTRX want a share of my app?"
        || /\b(share|part|piece|slice|stake) (of|in) (my|our) (app|apps|game|software|tool)\b/.test(t), appvaultOwnAnswer],
      ["safe", SAFE_ASK, () => APPVAULT_SAFE, BROAD],
      ["keep", /\bmy cut\b|\bhow much( money)? (do|will|would|can|does) (i|we|you|sellers?|builders?|the builder) (keep|get|make|earn)\b|\bwhat (do|will|does) (i|we|sellers?|builders?|the builder) (keep|get|earn|make)\b|\b(keep|earn|make) (per|from (a|each)) sale\b|\bmy share\b/, () => APPVAULT_KEEP],
      ["when", /\bwhen\b.*\b(paid|pay|payouts?|money|payments?)\b|\bhow (long|soon|fast|quickly)\b.*\b(paid|pays|pay (me|out|you)|payouts?|money)\b|\bpayout (schedule|times?|dates?|days?)\b/, () => APPVAULT_WHEN],
      ["fee", (t) => vaultFee(t) || (CUT.test(t) && !/\b(stripe|card)\b/.test(t)) || /\bhow much (does|do) (you|you guys|you lot|mtrx( horizyn)?|it|appvault) (take|charge|keep)\b/.test(t), () => APPVAULT_FEE],
      ["key", /\blicen[cs]e\b|\bkeys?\b|\bdownloads?\b|\bmy app ?vault\b/, keyAnswer, BROAD],
      ["paid", /\b(payouts?|paid out|payed|stripe|bank|earn|earnings|tax|taxes|vat)\b|\bget paid\b/, () => APPVAULT_PAID, BROAD],
      // 1.35.0: "How do I upload a new version?" is the manage link's (it was the sell form's).
      ["edit", (t) => EDIT_ASK.test(t) || /\b(new|next|latest|newer) version\b|\bupdate (my|the|an) (app|file|download)\b|\b(upload|replace)\b.*\b(version|update|file)\b/.test(t), () => APPVAULT_EDIT],
      ["approved", (t) => APPROVED_ASK.test(t) && !CONCEPTS.payWith.test(t), () => APPVAULT_APPROVED],
      ["invest", INVEST_ASK, () => INVEST],
      ["contactUs", (t) => CONTACT_US_ASK.test(t) && !/\b(builders?|sellers?|developers?)\b/.test(t) && !CONCEPTS.broken.test(t), contactUsAnswer],
      ["sell", /\b(how|where|can) (do |can |should |would )?(i|we)\b.*\b(sell|list|upload|publish|put)\b|\bsell(ing)? (my|an?|the|our) (app|game|software|tool)\b|^sell\b/, sellAnswer, BROAD],
      // What it is, what it costs and buying: "Is it free?", "How does AppVault work?", "Can I buy an app?".
      ["what", /\b(free|cost|costs|price|prices|how much|buy|buying|purchase)\b|\bhow does (it|this|app ?vault) work\b|\bwhat is (it|this|app ?vault)\b/, () => APPVAULT_TEXT, BROAD],
    ],
  };
  // Every pill's and suggestion's own words on this page, made plain: a
  // button pressed, or its words typed, always gets that button's answer.
  const plainLabel = (t) => String(t || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const LABELS = new Set();
  // What typed words are about on this page ([id, answer]), or null: none,
  // or a button's own words. 1.37.0: read in general (resolve, below).
  function topicFor(typed) {
    const hit = resolve(typed);
    return hit ? [hit.id, null, hit.answer] : null;
  }

  // Spelling slips (1.35.0): "hw do i shwo my projct" is "how do i show my
  // project". A few short chat words are spelled out (SHORT). Then a word
  // that isn't one we know is mended to the one word of MEND it is a single
  // slip from: two letters side by side swapped ("shwo", "downlaod"); for a
  // word of 6 letters or more, one letter missing or added ("projct",
  // "aproved"); for one of 7 or more, one letter changed ("genisis"). None,
  // or two such words, and it's left as typed, so real words ("protects",
  // "sale", "pill") stay themselves. All in this browser.
  const SHORT = { hw: "how", wat: "what", wht: "what", wut: "what", whta: "what", u: "you", ur: "your", r: "are", cn: "can",
    wen: "when", whn: "when", y: "why", abt: "about", pls: "please", plz: "please", ppl: "people", lng: "long", ne1: "anyone",
    dont: "don't", cant: "can't", wont: "won't", doesnt: "doesn't", isnt: "isn't", whats: "what's", hows: "how's", wats: "what's", whos: "who's",
    // 1.39.0
    hav: "have", aks: "ask", aps: "apps", teh: "the",
    // 1.40.0
    ngl: "honestly", lowkey: "really", rn: "right now", fr: "really", tho: "though", cuz: "because", coz: "because",
    // 1.41.0
    wtf: "what", wth: "what", tmrw: "tomorrow", thx: "thanks", ty: "thanks", pls: "please", bc: "because", smth: "something", sth: "something" };
  const MEND = ("show sell free data safe copy edit cost idea ideas email steal money price phone spark steps build built "
    + "project projects listing listings genesis orbyt appvault upload version download downloads refund refunds licence license "
    + "subscription subscriptions stripe investor investors investment approved approval approve review pitch export delete deleted "
    + "privacy private account accounts contact company difference different laptop rankup cyberlogix omniarmor business showcase "
    + "children chores family payout payouts address virus malware cancel monthly publish someone website change remove create "
    + "finish finished backup restore import password invest shares equity percent percentage commission charge kids "
    + "access legal terms store investors featured feature "
    // 1.37.0: the words of the concepts below (resolve) too.
    + "early human person cookies prototype invisible paypal unsubscribe seller sellers picture launched launch release "
    + "coming waitlist upgrade premium licence logo").split(" ");
  // 1.36.0: short topic words (5 letters) may also be typed with one letter
  // missing ("stps", "prce", "legl"). 1.37.0: every 5-letter word of MEND
  // ("erly" is "early"), except where the 4 letters are a real word (KNOWN:
  // every real word one letter short of one was listed, so "rice", "step",
  // "term", "card", "mail" and "hone" stay themselves). ("acess" is a slip
  // from "access", 6 letters, like "projct".)
  // Real words a slip from one of those, never mended.
  const KNOWN = new Set(("protects protect projector prospect objects subject reject inject listen listens listened lifting "
    + "listing changes charged changer chance chances charges hinge orbit orbits pitches bitch ditch witch itch patch match catch "
    + "watch prices pricey prince prized spice slice choose chose chore close those whose shoe shoes shot shop show shown shows "
    + "sells shell spell cell bell tell fell well yell sale safe save same sane cafe free tree three freed fees feed data date "
    + "copy cops edit exit cost post most host lost idea ideal ideas email emails steel steal stale money monkey phone phones "
    + "prone spark spare sparks stark shark steps stems stamps build guild built guilt deleted related relates delegate "
    + "deflect select review reviews preview reviewed approve approves approver improved removed moved remover removes create "
    + "creates created credit finish finest finishes fishing backup back backed import importer impart support export expert "
    + "exports experts invest invests invent invents events share shares shared sharer strip strips shapes shades shave equity equality percent "
    + "present prevent parent percents patent charge change charges kids kits kid kind bids lids "
    + "step rice term tore sore park spar legs sips skis excess accent assess feather "
    + "card cars cads earl ides itch mail park pith seal teal hone pone leal pice humane persons poison prison paypals "
    + "coping combing homing lunch launches released relapse "
    // 1.40.0
    + "iphone iphones ipad ipads ipod "
    // 1.42.0: kinds of idea (never mended into "came", "clue"...)
    + "cake club charity fundraiser stall band book podcast garden gardening youth community hustle wedding party scout scouts guides").split(" "));
  function oneSlip(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    if (a.length === b.length) {
      const diff = [];
      for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff.push(i);
      if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return true;
      return diff.length === 1 && b.length >= 7;
    }
    if (b.length < 6 && !(b.length === 5 && a.length === 4)) return false;
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    for (let i = 0; i < long.length; i += 1) if (long.slice(0, i) + long.slice(i + 1) === short) return true;
    return false;
  }
  const mendCache = new Map();
  function mendWord(w) {
    if (SHORT[w]) return SHORT[w];
    if (w.length < 4 || !/^[a-z]+$/.test(w) || KNOWN.has(w) || MEND.includes(w)) return w;
    // A form of one of them ("uploads", "changed") is a word too.
    if ([w.replace(/(es|s|ed|d)$/, ""), w.replace(/(s|d)$/, "")].some((x) => MEND.includes(x))) return w;
    if (mendCache.has(w)) return mendCache.get(w);
    const near = MEND.filter((v) => oneSlip(w, v));
    const got = near.length === 1 ? near[0] : w;
    mendCache.set(w, got);
    return got;
  }
  const mended = (text) => text.replace(/[a-z0-9']+/g, (w) => mendWord(w));
  function topical(answer) {
    return (ctx) => {
      const label = ctx && typeof ctx.label === "string" ? ctx.label : "";
      // (1.42.0: the rules only: a button the words matched beats a guess from the word lists.)
      wordsOff = true;
      let hit = null;
      try { hit = resolve(label); } finally { wordsOff = false; }
      if (hit) return hit.answer(ctx);
      const got = typeof answer === "function" ? answer(ctx) : answer;
      // 1.40.0: typed words that matched this button on a word or two, that
      // no topic here read: its answer, but never its Yes or No (a guess at
      // the question is no ground for one).
      return label && !LABELS.has(plainLabel(label)) && typeof got === "string" ? unled(got) : got;
    };
  }

  // ---------------------------------------------------------------- 1.37.0: what a question is about, in general
  // Each round a reviewer asked in new words, and each round the misses were
  // patched one wording at a time (the topics above). So typed words are now
  // read in general, still in this browser, with no AI and nothing sent:
  //  1. Mended: chat spellings and slips (SHORT, mendWord below).
  //  2. Concepts: the words for one idea count as that idea, in any form
  //     ("pay", "paid", "charge", "fee", "card", "free" are all cost; "talk to",
  //     "a real person", "email you" are all contact). CONCEPTS below.
  //  3. Scored: every answer on the page that fits gets points for the
  //     concepts it needs and the ones that help (INTENTS), and for its topic's
  //     own words above (a precise topic's many, a broad one's few). The
  //     highest wins, and when only concepts back it, only by a clear margin:
  //     a tie is "not sure", and then Pilot doesn't guess.
  //  4. Parts: a question with two parts ("is it safe, and do I need to pay?")
  //     gets each part's answer, briefly, the first part first; a part's Yes
  //     or No is read from its own words, so "is this site safe" is a Yes.
  // Questions about other things find no concept here and still get the
  // core's "needs a key" reply. tests/js/pilot-bench holds 300 questions
  // written before this was tuned, and a held-out third of them is never tuned on.
  // 1.42.0: whose side a money question is on. A buyer says "when I pay",
  // "I bought", "I'm buying"; a seller says "when someone buys my app",
  // "I sell", "my sales". It gates AppVault's money answers (rankOf): a
  // buyer never gets a seller's payout, and the reverse.
  const BUYER_SIDE = [/\b(when|if|after|once|before) (i|we) (pay|buy|purchase|order)\b/, /\b(i|we)('ve| have)? (just |recently |already )?(bought|purchased|paid for|ordered)\b/,
    /\b(i'?m|i am|we'?re|we are) (buying|purchasing|paying for)\b/, /\bas a (buyer|customer|purchaser)\b/, /\bwhat (i|we) (pay|paid|spend|spent)\b/,
    /\bmy (purchases?|orders?|receipts?)\b/, /\b(apps?|games?|ones?|things?) (i|we) (bought|got|paid for|purchased|downloaded)\b/, /\bwho (gets|receives|takes|ends up with) my money\b/,
    /\b(where|who) does my money go\b/, /^(bought|purchased|paid for)\b/,
    // 1.42.1: "I'm a buyer, does the 5% get added on top?"
    /\b(i'?m|im|i am|we'?re|we are) (a |the |just a )?(buyer|customer|purchaser)s?\b/];
  const SELLER_SIDE = [/\b(when|if|after|once) (some|any|every)(one|body) (buys|bought|pays? for|purchases?|downloads?|gets) (my|our)\b/,
    /\b(people|buyers?|customers?|users?|someone|somebody) (buy|buys|bought|pay for|pays for|purchase|purchases|purchased) (my|our)\b/,
    /\b(i|we)('m| am|'re| are)? (sell|sold|selling)\b/, /\bas a (seller|builder|developer|dev|creator)\b/, /\bmy (sales?|earnings|payouts?|buyers|customers)\b/,
    /\b(sell|selling|list|listing|upload\w*) (my|our) (own )?(app|game|software|tool|program)s?\b/, /\b(i|we) get paid\b/,
    /\b(i'?m|im|i am|we'?re|we are) (a |the )?(seller|builder|developer|dev|creator)s?\b/];
  // The whole question's side, while its parts are read one by one (resolve):
  // "when I buy an app here, who gets my money?" is a buyer's second part too.
  let wholeSide = "";
  function perspectiveOf(t) {
    if (wholeSide) return wholeSide;
    const b = BUYER_SIDE.some((r) => r.test(t));
    const s = SELLER_SIDE.some((r) => r.test(t));
    return b && !s ? "buyer" : s && !b ? "seller" : "";
  }
  // The money answers only one side asks for.
  const SELLER_ONLY = ["when", "paid", "keep", "sales", "setPrice", "listFee", "fileTypes", "sell", "sellSteps", "fee", "own", "finishedOnly", "edit", "approved"];
  const BUYER_ONLY = ["payWith", "key", "resend", "checkout", "myVault", "reinstall", "updates", "keyShare", "support", "avPlatforms"];
  const CONCEPTS = {
    cost: /\b(pay|pays|paid|paying|payments?|costs?|costing|prices?|priced|pricing|charges?|charged|charging|fees?|money|free|expensive|cheap|catch|dollars?|bucks|how much)\b|\$ ?\d/,
    card: /\b(cards?|credit|debit|bank details|card details|my payments?)\b/,
    payWith: /\b(paypal|pay ?pal|apple ?pay|google ?pay|payment methods?|ways? (to|of) pay(ing)?|pay (with|by|using)|bank transfer|crypto|venmo|klarna|cash|only cards?|accept)\b/,
    // 1.38.0: and an email to write to ("is there an email address i can write to", "how can i reach you guys").
    contact: /\b(reach (the )?(people|person|team|folks|someone|somebody|humans?)|(call|phone|ring|telephone|text) (your|the) (company|team|office)|on the (tele)?phone|complain\w*|complaints?|someone in charge|somebody in charge|the (manager|boss|owner)|contact\w*|write to (the )?(company|team|office)|(your|the|company'?s?|which|what) (e-?mail |contact |postal )?(address|addy)|(telephone|ring|phone) (you|u|us|your (office|company|team)|the (office|company|team)|someone|somebody)|by telephone|telephone number|e-?mail (address )?(of|for) (you|your|the|this) (company|team|business|office|support)|(your|company|contact|support|official) e-?mail( address| addy)?|an? e-?mail( address)? (i can|to) (write|send|contact|reach|use)|e-?mail address (i can|to write|for (questions|help|support))|e-?mail (you|u|us|mtrx|the company|the team|someone|somebody|a person|a human)|(can|could) (i )?e-?mail (you|u|us|someone|somebody|a person|with|about)|someone i can e-?mail|e-?mail (with|about) (a |my )?(question|problem)|write to (you|u|us|mtrx|the company|the team|someone|somebody|a person)|send (you |u |us )?(a |an )?(message|e-?mail|note) to (you|u|us|mtrx|the company|the team)|in touch|in contact (with (you|u|us|mtrx|the company|the team))?|reach (you|u|out)|partner (with|up)|partnership|collaborat\w*|work with (you|mtrx|us)|speak\w*|talk(ing)? (to|with)|chat (to|with)|(call|phone|ring|text) (you|u|us|mtrx|the team|someone|somebody|a person|a human|me)|phone number|by phone|human|humans|real person|actual person|a person|support|helpdesk|help desk|get in touch|get hold of|reach (you|us|mtrx|the team|someone|a person)|email (you|us|mtrx|the team|someone)|write to (you|us|mtrx))\b/,
    you: /\b(you|your|u|ur|y'all|mtrx|horizyn|the company|this company|the team|you guys)\b/,
    // 1.39.0: reaching MTRX Horizyn itself ("speak to somebody responsible", "contacting your team"): a question about this site.
    contactUs: (t) => CONCEPTS.contact.test(t) && /\b(you|your|u|ur|mtrx|horizyn|company|team|office|somebody|someone|a person|human|real person|support|staff|responsible|in charge|guys)\b/.test(t),
    company: /\b(compan(y|ies)|mtrx( horizyn)?|horizyn|firm|business behind|run by|behind (this|it|the site)|founder\w*|owns? (mtrx|this site|the site|this website))\b/,
    made: /\b(who (made|makes|built|runs|owns|created|started)|run by|behind (this|it|the site|mtrx)|founded|founder\w*|(real|actual|proper|legit|big|small) (company|business)|side project|(an? )?(actual|real|proper) team|team behind)\b/,
    story: /\b(weird|odd|strange|random|unrelated|mix\w*|both|together|link|connection|connected|in common|related|same company|so different|why)\b/,
    kids: /\b(kids?|children|child|son|sons|daughters?|grandsons?|granddaughters?|grandchild(ren)?|grandkids?|boys|girls|teens?|teenagers?|famil(y|ies)|chores?|tidy|tidying|parents?|household|bedrooms?|rooms)\b/,
    // 1.38.0: a home's jobs, in a parent's words ("my boys never help around the house").
    chores: /\b(chores?|housework|house ?work|tidy\w*|clean(ing)? (up|their|his|her|the house)|(help|helping|helps) (out )?(around|at|with) (the )?(house|home)|around the house|(do|does|help|helps) (anything|nothing|much|any) (at|around) (home|the house)|pocket money|the dishes|washing up|make (their|his|her) beds?|bedrooms?)\b/,
    biz: /\b(business(es)?|restaurants?|cafes?|caf[eé]s?|bakery|bakeries|kitchens?|fridges?|freezers?|care homes?|nursing homes?|shops?|pubs?|hotels?|safety checks?|compliance|inspections?|inspectors?|deadlines?|warehouse|hygiene|food safety|temperatures?|cleaning (checks?|records?|logs?|schedules?)|butchers?|canteens?|takeaways?|catering|caterers?|chillers?|cold rooms?)\b/,
    appName: /\b(rankup|rank up|cyberlogix|cyber logix|omniarmor|omni armor)\b/,
    when: /\b(when|launch\w*|releas\w*|out yet|come out|coming out|comming|coming|available|ready|open|opens|opening|yet|soon|date)\b/,
    now: /\b((any|all|your|the) (of (your|the|these) )?apps (\w+ )?(launched|released|out|open|live|ready|working)|right now|today|now|currently|at the moment|actually use|can i use|i can use|(are|is) (the |any |your )?(apps?|they|it) out|use already|ready|apps (you'?re|you are) (making|building))\b/,
    early: /\b(early|wait ?list|waiting list|signed up|mailing list|(put|add) me (on|to) (the |a |your )?list|sign me up|beta|testers?|testing|first to (try|know|hear)|notif\w*|let me know|hear when|told when|tell me when)\b/,
    // (1.39.0: "keeping track of checks" isn't tracking people.)
    data: /\b(data|privacy|info|information|personal|cookies?|(?<!keep(ing)? )(?<!keeps )track\w*\b(?! of| when| how| (my|the|our|his|her|their) (?!data|info|details|e-?mail|activity|visits|browsing|clicks))|collect\w*|spy\w*|ads|advert\w*|(sell|share) my (data|info|information|details|email|e-?mail address|name)|(sell|share) (it|them) with|(pass|hand|give|sell|share)\w* (\w+ ){0,2}(details|data|info|e-?mail( address)?) (on )?to|marketing|advertis\w*|third[- ]part(y|ies)|other companies|spammers?|junk mail)\b/,
    see: /\b(see|sees|seen|seeing|shared|sharing|read|reads|reading|view|views|look at|looks at|visible|public|access|strangers|other people|others|anyone else|everyone|anybody)\b/,
    private: /\b(private|privately|secret|confidential|privacy|protect\w*)\b/,
    // A business's "safety checks" are OmniArmor's, not a question of whether this site is safe.
    safe: (t) => /\b(wreck\w*|harm\w*|damag\w*|break my|mess up|infect\w*|viruses|virus|malware|dodgy|safe|safety|secure|security|trust\w*|legit|scams?|scammers?|dangerous|risky|ok for|okay for|suitable|appropriate|alright for)\b/
      .test(t.replace(/\b(food )?safety (checks?|checklists?|inspections?|rules|records?|deadlines?|paperwork|compliance)\b/g, "")),
    weAre: /\b(i|we) (run|own|have|manage|work (in|at|for)|am a|are a)\b|\b(he|she|they|my (friend|mum|mom|dad|son|daughter|sister|brother|wife|husband|partner|neighbou?r|boss)) (runs?|owns?|manages?|works? (in|at|for))\b|\bmy (business|restaurant|cafe|shop|kitchen|kids|family|children|son|daughter)\b/,
    account: /\b(acc?ounts?|sign ?(up|in)|signup|register\w*|registration|log ?in|login|password|username|profiles?)\b/,
    age: /\b((she'?s|he'?s|is|i'?m|im|i am|aged?|of) (only |just )?(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)|(eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen)[ -]years?[ -]old|age|ages|aged|adults?|grown-?ups?|over ?18|(can|do|could) (my )?(kids?|children|child|son|daughter|teens?) use|how old|old enough|years? old|year olds?|yrs|yo|teens?|teenagers?|young|younger|minors?|under ?18s?|(for|ok for|okay for|suitable for|safe for|meant for) (kids|children|teens|teenagers|young people))\b|\b(i'?m|im|i am|he'?s|she'?s|is) (only |just )?\d{1,2}\b/,
    invest: /\b(shareholders?|share holders?|stockholders?|invest\w*|put (my |some |any )?money (in|into)|investors?|(shares|stocks?) (in|of) (mtrx|you|your company|the company|horizyn|this company)|funding|raise capital|acquir\w*|outright|buy (mtrx|the company|your company|this company|the business))\b/,
    project: /\b(projects?|ideas?|plans?|stuff|work|things?|everything|(what|anything|everything) i (write|wrote|type|typed|put)|my (writing|words|notes))\b/,
    save: /\b(saves?|saved|saving|keep|kept|stores?|stored|lose|lost|losing|disappear\w*|gone|still (be )?(here|there)|close (the |my )?(tab|browser|window)|incognito|private (window|browsing|mode)|clear\w*|wipe\w*|history|cache|cookies?|automatic\w*|stays? on (my|this|the)|refresh\w*|reload\w*|remember\w*)\b/,
    clear: /\b(clear\w*|wipe\w*|delet\w* (my |the |all )?(history|cookies|cache|browsing|browser|site data)|(browsing|browser|site) data|incognito|private (window|browsing|mode)|cookies?|cache|history)\b/,
    device: /\b(phones?|laptops?|computers?|tablets?|ipads?|pc|mac|devices?|another browser|other browser|new computer|friend'?s|two of us|both of us|my friend|a friend|brother|sister|together|collaborat\w*|send it to|share (it|my project|my idea|with)|same project)\b/,
    moveIt: /\b(move|moving|transfer\w*|sync\w*|open (it|them|my)|carry on|continue|work on|use (it|this|genesis) on|same project|share)\b/,
    exportIt: /\b(print\w*|download\w*|export\w*|import\w*|files?|copy|copies|backups?|back up|transfer\w*|move|moving)\b/,
    deleteIt: /\b(delet\w*|undo|undelete|recover\w*|restor\w*|get (it )?back|bring (it )?back|accidentally)\b/,
    step: /\b(steps?|stages?|tasks?|checklist)\b/,
    // 1.38.0: and jumping ahead ("can i jump straight to step 10", "skip ahead", "the launch steps first").
    skip: /\b(irrelevant|not relevant|(don'?t|doesn'?t|do not) (apply|matter)|go away|remove (some |a |the )?steps?|delete (some |a |the )?steps?|(only|just) do (the )?(steps|ones)|steps (i|we) (like|want|choose|pick)|pick (which|the) steps|skip\w*|hide|hiding|get rid of|optional|(change|in|any|re-?) ?(the )?order|order of|own steps?|add (a |my |new |more )?(step|task)s?|put (my own|in)|custom|doesn'?t (apply|fit)|don'?t need|have to do|jump\w*|go (straight |right )?to (step|the (last|end|final|launch|build))|straight to (step|the (last|end|final|launch|build))|steps? first|(start|begin) (at|from|with) (step|the (last|launch|build))|steps? one (by|at a) (one|time)|one (by|at a) (one|time)\b.*\bsteps?|out of order|in sequence|go through (every|each|all) (the |of the )?steps?|(skip|jump|go|move) ahead)\b/,
    // (1.39.0: "daily" only with the spark's own words: "what's the daily limit" is Ask Genesis's.)
    spark: /\b(sparks?|daily (question|prompt|challenge|idea|spark)|question of the day|streaks?)\b/,
    pro: /\bpro\b|\bpremium\b|\bupgrade\b/,
    // 1.39.0: Genesis Pro by name, on Genesis (not "premium" or "upgrade", which other services have too).
    proName: (t) => path === "/genesis" && /\b(genesis )?pro\b/.test(t),
    cancel: /\b(end (the |my )?(payments?|subscription|billing)|done with (it|pro)|stop (the )?payments?|cancel\w*|stop|stops|stopping|unsubscri\w*|end it|quit|turn off|get out of|no longer)\b/,
    aiAsk: /\b(ai|ask genesis|answers?|questions|unlimited|limits?)\b/,
    make: /\b(build|builds|coding|program\w*|develop\w*|design\w*|draw|draws|drawing|create|make|makes|write|writes|generate)\b/,
    thing: /\b(logos?|pictures?|images?|drawings?|illustrations?|videos?|websites?|web ?site|code|the app|my app|an app|the game|my game|a game|icons?|graphics?|artwork|music|songs?)\b/,
    visual: /\b(logos?|pictures?|images?|drawings?|illustrations?|videos?|icons?|graphics?|artwork|music|songs?)\b/,
    itSubj: /^(so )?(can|could|will|would|does|do|is) it\b/,
    forMe: /\b(for me|for us|me a|me an|for my|for (him|her|them))\b/,
    finish: /\b(finish\w*|done|complete\w*|now what|what next|what now|after that|what comes (after|next)|(all|every|everything|boxes|steps|them)( \w+){0,3} ticked|ticked (them |it )?all|ticked (every|everything))\b/,
    nextUp: /\b(next|first) (step|task|thing|move|job)\b|\bwhat (do|should|can) (i|we) do (next|now|first|after)\b|\bwhere do i go from here\b/,
    selfSee: /\b(can|do|where|how) (i|we) (see|view|find|look at|get to) (all )?my\b/,
    mine: /\bmy (saved |old |previous |other |past |earlier |last )?(projects?|ideas?|plans?|stuff|work)\b|\bwhat i('ve| have)? (saved|made|written|done)\b/,
    steal: /\b(steal\w*|stole|stolen|copied|nick|nicks|nicking|nicked|pinch\w*|rip off|rips off|ripping off|ripped off|take my idea|swipe my idea)\b|\bcop(y|ies) (my|our|the|your|it|them|this)\b/,
    form: /\bforms?\b/,
    versus: /\b(differen\w*|versus|vs|compare\w*|worth it|what do i get|what extra|extra stuff|what('s| is) (in|included)|better)\b/,
    askWhat: /\b(what|which|list|explain|tell me)\b/,
    showMe: /\b(show me|list|where (are|is|did|do))\b/,
    amount: /\$ ?\d|\b\d+(\.\d\d)? ?(dollars?|bucks|usd)\b/,
    show: /\b(show\w*|showcase|investors?|publish\w*|orbyt|pitch|present)\b/,
    sell: /\b(sell\w*|sale|earn\w*|make money|income|revenue)\b/,
    example: /\b(examples?|stuck|inspiration|suggest\w*|any ideas|give me (an? )?(app |game )?idea|idea for me|no ideas?|(don'?t|do not) have (an|any) ideas?|haven'?t (got )?(an|any) ideas?|out of ideas|(get|find|need) (an? |some )?(free |new |good )?ideas?$|think of (an|a|some) (idea|something)|come up with (an|a|some) ideas?|give me (one|something))\b/,
    validate: /\b(good idea|any good|will people|ask people|talk to people|test (my|the) idea|validat\w*|build (it )?first|ask (people|users|anyone))\b/,
    listing: /\b(listings?|listed|list|post|posts|posted|project|projects|my page)\b/,
    hide: /\b(hide|hidden|invisible|private|pause\w*|unlist\w*|take (it |my \w+ |the \w+ )?down|offline|temporar\w*|for now|for a (while|bit)|for a few)\b/,
    edit: /\b(edit\w*|change\w*|update\w*|fix\w*|typo|rename|amend\w*)\b/,
    approve: /\b(okays?|okayed|ok'?d|sign(ed)? (it )?off|green ?light|(the|a|quick) check\b|approv\w*|reject\w*|declin\w*|accepted|turned down|go(es)? live|is live|be live|up yet|showing yet|not showing|isn'?t showing|not (up|live)|appear\w*|moderat\w*|(still|yet) not (visible|showing|there|public|listed)|not (visible|showing|there|public|listed) yet|still (invisible|missing)|can'?t (see|find) (it|my listing|my project|my app) (on|in)|(has|have)n'?t (gone|come) (up|live)|where is my (listing|project|app))\b/,
    email: /\b(e-?mails?|email address|phone number|contact details|home address|(e-?)?mail (addy|address)|addy)\b/,
    stage: /\b(built (something|anything|it|stuff)( already| first| yet)?|(is )?(an|just an|the|my) idea enough|idea on paper|on paper|finished (app|product|project)|just an idea|only an idea|(only|just) (have|got) an idea|an idea so far|idea stage|prototype|launched|built yet|nothing built|built first|working (version|app|prototype|product)|unfinished|not finished|early stage|mock-?up|stage)\b/,
    feature: /\b(featur\w*|(at|to|on) the top( of (the )?(list|page|results|orbyt|appvault))?$|(at|to) the top of (the )?(list|page|results|orbyt|appvault)|front page|homepage|home page|promot\w*|boost\w*|more people see|more views|visibility|spotlight|shown first|first in)\b/,
    review: /\bpitch review\b|\breview\b|\bfeedback\b/,
    refund: /\b(cancel (my|the|this) (order|purchase)|(clicked|pressed|hit|tapped) (on )?(buy|purchase|the buy button)|bought (it |this |that )?by (mistake|accident)|refund\w*|refnd|money back|return it|changed my mind|regret\w*|didn'?t mean to (buy|pay|get)|(paid|bought|purchased|subscribed)( for)? (it |pro |this |that )?(by mistake|by accident|accidentally))\b/,
    // 1.38.0: an app that doesn't work: its builder helps first (the app's support link).
    broken: /\b(broken|crash\w*|bugs?|buggy|doesn'?t work|does not work|not working|isn'?t working|stopped working|won'?t (open|work|start|load|install|run)|wont (open|work|start|load|install|run)|can'?t (open|install|run|get it to work)|problems? with (an|the|my|this) (app|game|download)|issues? with (an|the|my|this) (app|game|download)|help with (an|the|my|this) (app|game)|glitch\w*)\b/,
    dev: /\b(developer|developers|dev|devs|builder|builders|maker|makers|seller|sellers|creator|creators|whoever made|who made (it|the app|this app))\b/,
    // What a builder may upload: AppVault's file types and size (appvault.EXTENSIONS, the upload limit).
    fileKind: /\b((biggest|largest|max\w*) (file|upload|size|download)|how (big|large) (my |the |a |an )?(file|upload|app|installer)|too (big|large)|(big|large|huge) (files?|uploads?)|size of (my|the|a) (file|app|upload)|file ?(types?|formats?|kinds?|extensions?|size)|formats?|extensions?|(what|which|what kind of|what kinds of|what type of|what types of|what sort of|kinda) files?|(zip|dmg|pkg|exe|msi|apk|appimage|deb|rpm|ipa|jar|tar|aab|msix)( files?)?|how (big|large) (can|is|should|may) (my |the |a |an )?(file|upload|app|download|installer)|size limit|max(imum)? (file |upload )?size|megabytes?|gigabytes?|\d+ ?(mb|gb))\b/,
    upload: /\b(upload\w*|put (up|on)|attach)\b/,
    // A seller's price, set by them ("can I set my own price", "who decides the price").
    setPrice: /\b((decide|choose|pick|set|say|control) how much( \w+){0,3} (costs?|charge|sells? for|goes for)|(price|pricing|cost)( of (my|our|the) \w+)?( \w+){0,2} (is |are )?(set|decided|chosen|picked|up to)( by)? (me|you|mtrx|the builder|us)|who (sets|decides|chooses|picks) (the |my )?(price|pricing)|(set|choose|pick|decide|name) (my |the |our |a |its |what |how much |what i |how much i )?(own )?(price|prices|cost|charge|to charge|i charge|it costs)|(my|our) own price|price (it|my app|my game)|what (to|i can|should i) charge|how much (to|i can|can i|should i|do i) charge|(cheapest|lowest|minimum|min|highest|maximum|max|top|smallest|biggest) (price|amount|charge)|price (limit|range)|who decides (the )?(price|prices|what)|(make|sell|list|offer|give) (it|my app|my game|the app|my apps|my games)( away)? (for )?free|(sell|list|offer) (it|my app|my game) for (zero|0|nothing)|currenc(y|ies) (can i|do i|to) (charge|sell|price|use|set)|(don'?t|do not) (want to )?(charge|ask) (anything|money|for (it|money))|charge nothing|(for|at) (zero|no) (price|cost|charge)|zero price|give (it|my app|my game|the app) away|(make|list|put|offer) (it|my app|my game|the app) (up )?(as |for |at )?(free|zero)|free (app|game)s?|(app|game|it) (cost|costs|be) (nothing|zero|free)|(my )?(app|game) for free|without (a )?price|no price|without charg\w*|not charg\w*|no charge)\b/,
    // Orbyt: taking a listing off ("i want my listing gone", "get rid of my post").
    removeIt: /\b(delet\w*|remov\w*|take (it |them |my \w+ |the \w+ |this \w+ )?(down|off)|taken (down|off)|get rid of|gone|off (orbyt|the site|the website|here)|permanent\w*|for good|unlist\w*|close (my|the) (listing|post))\b/,
    // More than one ("can i post more than one project", "both of them").
    // (Of projects, not of people: "can both of us be on the listing" isn't this.)
    several: /\b(each (one|idea|project) (can )?(have|get|has|gets) (its|their) own|a few (ideas|projects)|(several|multiple|lots of|loads of) ideas)\b|\b(one|a) (project|plan|idea) for\b.*\band (another|a second|one)\b|\banother (one )?for (my|the)\b|\b(make|have|start|create|do|plan) (many|lots of|multiple|several) (projects?|ideas?|plans?)\b|\b(more than one|two|three|four|five|several|multiple|another|a second|second) (\w+ ){0,2}(projects?|listings?|ideas?|apps?|games?|posts?|plans?)\b|\b([2-9]|10) (different |more |separate |other |new |business(es)? )?(projects?|listings?|ideas?|apps?|games?|plans?)\b|\b(post|list|show|put|publish|share|send|plan|start|do|make|keep)\w* (them all|all of them|both of them|them both|each of them|every one of them)\b|\b(at once|at the same time|switch between)\b|\bonly (one|1) (project|idea|plan)s?\b|\bone (project|idea|plan) at a time\b|\b(projects?|ideas?) and (also )?(my|another|a second|one more|the other)\b|\bxname and (my |the )?xname\b/,
    me: /\b(i|we|me|my|our|i'?m|i'?ve)\b/,
    postVerb: /\b(post|posts|posting|list|listing|show|showing|put (it |them )?(up|on)|publish\w*|add|submit\w*)\b/,
    limit: /\blimit\w* (on|to|for) (how many|the number of) (projects|listings|ideas|posts)\b|\bhow many (projects|listings|ideas|posts) (can|may|could|am) i\b|\bmax(imum)? (number of )?(projects|listings|posts)\b|\bas many (projects|listings|ideas|as i (like|want))\b/,
    // Paying through Orbyt ("can buyers pay for my app through orbyt").
    takePay: /\b(charg\w* (people|buyers|customers|users|money|for (it|my \w+))|(customers?|buyers?|people|investors?|users?|someone|anyone|they) (can |could |to )?(pay|buy|purchase) (me|for (my|it|the app|the game|this app)|my|it)|pay me|sell (it|copies|my (app|game|project|software|tool)s?|apps?|games?))\b/,
    // A project not made in Genesis ("can I list a project not made in Genesis").
    elsewhere: (t) => /\b((have|has|need|needs) to (be )?(made|built|started|created|written|done|come|from) (in|with|on|from|using|through) genesis|(must|should) (it )?(be )?(made|built|from) (in|with|on|from) genesis|(wasn'?t|isn'?t|was not|is not) (made|built|created|started) (in|with|on|using) genesis|only (for )?(genesis|ideas from genesis|projects from genesis)|not (made |built |from |created )?(in|with|from|on|using) genesis|not genesis|without (using )?genesis|didn'?t (make|build|use|do|create) (it )?(in |with |on )?genesis|(made|built|created|done) (it )?(somewhere else|elsewhere|outside|another way|with (another|a different|other)|on (another|a different)|in (another|a different))|another tool|other tools?|different (tool|app|site)|outside (of )?genesis|non-?genesis)\b/.test(t)
      || (/\bgenesis\b/.test(t) && /\b(have to|has to|need to|needs to|must|required|only|necessary)\b/.test(t) && /\b(post|posting|list|listing|show|showing|publish|orbyt|here|project)\b/.test(t)),
    // Selling shares or raising money through Orbyt is the shares answer's (SHARES_ASK).
    // (Money given to a builder, not paid for an app, is raising money: "can people send me money here".)
    raise: (t) => SHARES_ASK.test(t) || /\b(send|give|donate|lend|invest) (me |us )?(some )?(money|cash|funds|donations?)\b|\bdonat\w*\b/.test(t),
    investIn: (t) => INVEST_IN(t),
    // 1.39.0: a business need one of the apps answers (NEED: "food hygiene checks", "the freezer gets warm").
    bizNeed: (t) => Object.values(NEED).some((r) => r.test(t)),
    // 1.39.0: money sent to a builder through the site ("can they wire me the cash through orbyt").
    moneyIn: /\b(put|putting|invest|investing) (\w+ ){0,2}(money|cash|funds)\b.*\b(through|via|on|using|over|with) (orbyt|orbit|here|this site|the site|this website|the website)\b|\b(wire|wiring|wired|transfer\w*|send|sending|pay|paying|give|giving|fund\w*) (me |us |you )?(the |some |any |my )?(money|cash|funds|payments?|investment)?\b.*\b(through|via|on|using|over|with) (orbyt|orbit|here|this site|the site|this website|the website)\b|\b(wire|wiring|wired|transfer\w*) (me |us )?(the |some )?(money|cash|funds)\b|\bwire (me|us|money|cash|it)\b|\b(investors?|people|buyers?|backers?) (pay|send|give) (\w+ ){0,2}(through|via|on|using) (it|orbyt|orbit|here|this site|the site)\b/,
    // 1.39.0: is showing it a risk ("isn't it risky to put my idea out in public").
    risk: /\b(unwise|foolish|stupid|silly|careless|naive|risk\w*|dangerous|danger|unsafe|scared|afraid|worried|worry|nervous|bad idea|wise|sensible|could (copy|steal)|might (copy|steal))\b/,
    exposed: /\b((list|post|share|publish|put)(ing)? (it|my \w+)|public|publicly|strangers|everyone|anyone|the world|out there|online|on the internet|copy|copied|steal|put (it|my \w+) (out|here|up|online|on (here|orbyt|this site))|post(ing)? (it|my \w+)|show(ing)? (it|my \w+)|if i put it here)\b/,
    // 1.39.0: Genesis Pro renewing, a Pro refund, unticking a step, offline, "not good with computers", "is Pro a waste".
    renew: /\b(renew\w*|auto-?renew\w*|automatic\w*|keep (on )?(charging|taking|billing)|charge (me|my card) (again|every|each)|charged (again|every|each)|recurring|every (month|year)|each (month|year)|rebill\w*|roll(s)? over)\b/,
    untick: /\b(ticked\b.*\btoo (early|soon|fast)|(oops|whoops|didn'?t mean)\b.*\bticked|(mistake|accident\w*|wrongly)\b.*\bticks?\b|remove (the |a |my )?tick|take (the |a )?tick (off|away)|untick\w*|un-tick\w*|uncheck\w*|untik\w*|undo (a |the |my |that )?(tick|step|check)|ticked (it |the wrong|a step|the step|by mistake|by accident|wrongly|too soon)|(tick|ticked)\b.*\b(by mistake|by accident|wrong)|wrong step|take (the |a )?tick off|mark (it |a step )?(as )?(not done|undone)|be unticked|unticked)\b/,
    offline: /\b((internet|wi-?fi|connection|signal)( \w+)? (goes|went|is|cuts?|drops?|stops?) (down|off|out)|lose (my |the )?(internet|signal|wi-?fi)|(no|bad|weak) signal|(be|being|stay|get|go) online|online (all the time|always|to use)|internet access|offline|off-line|without (the |an? )?(internet|wifi|wi-fi|connection|signal|data)|no (internet|wifi|wi-fi|connection|signal)|(need|needs|require\w*) (the )?(internet|wifi|wi-fi|a connection)|internet (connection )?(all the time|always)|on (a|the) plane|airplane mode|flight mode|connection drops|lose (my |the )?connection)\b/,
    techSkill: /\b((need|have) to (know|be able) (how )?to (code|program)|know how to (code|program)|coding (skills|experience)|(can'?t|cannot|don'?t know how to) (code|program)|(will|would|could|can) i (cope|manage|struggle|follow|keep up|figure (it|this) out|understand)|(old|older|elderly) (people|person|folks|users|ladies|men)|seniors?|grandparents?|not (an? )?expert|(genesis|it|this|site) is (difficult|hard|complicated)|is (it|this|genesis) (difficult|hard|complicated)|(hopeless|useless|terrible|bad|rubbish|not great|no good|clueless) (with|at) (computers|technology|tech|phones)|good with (computers|technology|tech)|not (very |that |so )?(technical|techy|good with (computers|technology|tech))|tech(nology)?[- ]?savvy|computer skills|tech skills|technical skills|complicated|hard to use|difficult to use|easy to use|simple to use|is (it|this|genesis) (easy|hard|difficult|simple)|not an expert|(no|not much) experience with (computers|tech)|only know how to use|i'?m (old|70|75|80|85|a pensioner|retired|elderly)|will i manage|can i manage|(can|could) (a|an) (complete |total |absolute )?(beginner|novice|newbie|amateur)|(ok|okay|good|suitable|fine|right) for (a |an |complete |total )*(beginners?|novices?|newbies?)|i'?m (a |an |a complete |a total )?(beginner|novice|newbie)|(don'?t|do not) know (anything|much|a lot|a thing|the first thing) about (tech|technology|computers|coding|apps|websites)|know nothing about (tech|technology|computers|coding|apps)|(ok|okay|good|suitable|fine|alright) for (a |an |my |her |his |their )?(school|homework|class|students?|pupils?)( project| work)?)\b/,
    proDoubt: /\b(money to burn|for rich people|(only|just) for (people|those) with money|waste( of money)?|rip-? ?off|pointless|overpriced|too expensive|why (would|should) (i|anyone) (pay|buy|get)|do i (really )?need (it|pro)|necessary|scam)\b/,
    // 1.39.0: "isn't everything still in beta?": what works today, and what's coming.
    notReady: /\b((all |just |only |still )?coming soon|usable|useable|(actually |even |really )?exists?( yet)?|(just|only|all) (plans|concepts|talk|vapou?rware)|(work|works|working|out|ready|live|available|finished|done) yet|none of (these|the|your|them|this)( apps)?|(they|apps?|it) (are|is) (finished|ready|done)|finished or not|ready or not|(just|all|only|still|mostly) (\w+ )?(prototypes?|demos?|mock-?ups?)|(still|all|everything|it'?s|is it|this|these|they)( \w+){0,2} (in )?beta|unfinished|not (finished|ready|done|working)|half[- ]?(built|finished|done)|work in progress|(still|all) (in )?(beta|development|testing|being built)|actually (finished|ready|work|works|working)|anything (actually )?(work|works|ready|finished))\b/,
    // 1.39.0: AppVault's currencies ("can i pay in pounds") and its fees for sellers ("is it free to list an app").
    currency: /\b(currenc(y|ies|ys)|pounds?|gbp|sterling|euros?|eur|cad|aud|usd|canadian dollars?|australian dollars?|us dollars?|in dollars|with dollars|£|€)\b/,
    listFee: /\b((hidden|extra|any|monthly) (fees?|charges?|costs?)( for (sellers|builders|me))?|(fees?|charges?) for (sellers|builders)|pay\w*\b.*\b(to|for) (sell|selling|list|listing)\b|(to )?list(ing)? (the |my |an? )?(app|game)s? (is|be) free|(listing|monthly|yearly|annual|sign-?up|seller'?s?|setup|set-up|joining|membership|subscription) (fee|fees|charge|charges|cost)( for (sellers|builders))?|(fee|fees|charge|cost|pay|money) ((just|only|\w+) ){0,2}(to|for) (list|listing|put|sell|selling|join|be on|sign up|upload)|free to (list|sell|join|put)|cost\w* (\w+ ){0,2}to (list|put|sell)|(do|does|must) (sellers?|builders?|i) (have to )?pay (a |anything|monthly|every|to)|sellers? pay|pay (monthly|every month) (to|as a) (sell|seller))\b/,
    // Getting noticed ("how do i get investors to notice my project").
    noticed: /\b((no ?one|nobody) (has )?(looked|viewed|seen|visited|clicked|noticed)|get (it|my \w+|this) (seen|noticed)|more (people|eyes) (on|to see)|heard nothing|(haven'?t|not|never) heard (anything|back|a thing)|no (response|word|reply|replies)|not (one|a single) (\w+ )?(investor|person|message|reply|email)|what (can|should|could) i improve|(no ?one|nobody) (has )?(writ\w*|wrote|messag\w*|contact\w*|e-?mail\w*|answer\w*|repl\w*)|(no ?one|nobody|zero|no) (has |have )?(messag\w*|contact\w*|interest\w*|replies|responses|views|emails?|investors|got in touch)|(got|had|received|get|getting) (no|zero|0|any) (messages?|replies|contacts?|interest|emails?|responses|views)|haven'?t (heard|had|got)|nothing (has )?happen\w*|no luck|what am i doing wrong|notic\w*|stand out|attention|attract\w*|get (more )?(views|interest|clicks|eyes|attention)|(people|investors|someone|anyone|them) (to be |get |gets )?interested|interest in my|click on|catch (the |their )?eye|good listing|great listing|better listing|best listing|strong listing|improve (my )?(listing|project|chances|pitch)|make (my )?(listing|project|pitch) (better|good|great|stronger|appealing|pop)|my chances|tips?|advice|what makes (a |my )?(good|great|strong) (listing|project|pitch)|more people (to )?see|get seen|be seen|get found|be found)\b/,
    key: /\b(licen[cs]e|lisence|keys?|serial|activation)\b/,
    payout: /\b(get paid|paid out|payouts?|my money|earnings|bank|stripe|when (do|will) i get|(the )?money (get|gets|come|comes|go|goes) to|money (arrive|arrives|land|lands)|get the money|receive (the )?money)\b/,
    sharesBuy: /\b(buy|sell|selling|offer|issue|get|invest in) (some |any )?(shares|stock|equity)\b|\b(get|raise|find) (some |any )?(funding|investment|capital)\b|\b(shares|stock) (in|of) (my|our|a|the|someone'?s) (project|startup|company|idea|app)\b/,
    // 1.42.1: "I keep getting your updates" is going on, not keeping money.
    fee: /\b(fees?|cut|commission|percent\w*|take|takes|profits?)\b|\bkeeps?\b(?! (on )?(getting|receiving|coming|sending|seeing|having|going|trying|asking|forgetting|losing|being|popping|showing|happening)\b)|%/,
    // "my own copy" isn't about who owns it.
    // (1.40.0: and "salon owner", "a shop owner", "as a business owner" is who's asking.)
    own: (t) => /\b(own|owns|owner\w*|rights|copyright|claim|belongs?)\b/.test(t.replace(/\b(my|our|your|their|his|her|its|each) own\b/g, "")
      .replace(/\b(shop|salon|business|cafe|café|restaurant|pub|bakery|store|hotel|gym|bar|farm|home|house|pet|dog|cat|car|property|land|takeaway|kitchen|small business)s? owners?\b/g, "")),
    // (1.39.0: and cancelling an app by its name: "how do I cancel Budget Buddy", deName.)
    sub: /\b(subscri\w*|monthly|recurring|per month|a month|every month|(cancel\w*|stop paying for|unsubscribe from|end) xname|charged (me )?(again|twice|every month|each month|monthly)|keeps? charging|charging me)\b/,
    tax: /\b(tax|taxes|vat)\b/,
    sales: /\b(my sales|see (my )?sales|sales|sold|how (many|much) .*\b(sold|sell|made|earn)\w*)\b/,
    appWord: /\b(apps?|games?|software|tools?|programs?|programmes?)\b/,
    // 1.38.0: a shop for apps ("is there an app store for things people built").
    store: /\b(app ?store|marketplace|market place|(shop|store|place) (for|to (buy|sell|get)) (apps?|games?|software|things)|buy (other people'?s |people'?s )?apps|sell (my |our )?(apps?|games?) (on|here))\b/,
    crowd: /\b(people|users|investors?|buyers|sellers|builders|visitors|members|customers|projects|listings|apps|sold|sales|downloads|views|use (it|this|genesis|orbyt|appvault|your apps))\b/,
    count: /\bhow many\b|\bhow popular\b|\bnumber of\b|\bhow much money (do|does|did|will)\b/,
    promise: /\b(definitely|guarantee\w*|promise\w*|for sure|certain(ly)?|will .* succeed)\b/,
    spam: /\b(spam\w*|harass\w*|creeps?|weirdos?|abuse\w*|unwanted|block)\b/,
    link: /\b(link|links|url|website|site link)\b/,
    vet: /\b(check|checks|checked|checking|vet|vets|vetted|screen|screens|screened|scan|scans|scanned|test|tests|tested|moderat\w*)\b/,
    others: /\b(top|other|others|best|biggest|average|typical|most|successful) (sellers?|builders?|apps?|projects?)\b|\bother people'?s\b/,
    pilotSelf: /\b(are|r) (you|u) (a |an )?(real|human|robot|bot|ai|person|chatgpt|computer|machine|people)\b|\bwho are you\b|\bwhat are you\b|\bwho am i (talking|speaking|chatting) to\b/,
    start: /\b(start|begin|get started|new project|new idea|make a project|create a project|add an? (new )?(idea|project)|don'?t know how|dont know how|no idea how|where do i)\b/,
    genesisName: /\bgenesis\b/,
    orbytName: ORB,
    vaultName: VAULT,
    page: /\b(this page|this site|this website|this place|the site|the website|here)\b/,
    explain: /\b(explain\w*|what('s| is) (this|on)|what is this|tell me about this|overview|what can i do here|what do you do here|what('s| is) this (place|site|page|website)|what (does|do) (this|the) (site|page|website|place|company)( \w+)? do\b(?! with)|what (do|does) (you|mtrx( horizyn)?)( guys| lot| people)? (actually |even |really )?do\b(?! with| about| if| when)|what('s| is) (this|the) (site|page|website) (for|about))\b/,
    after: /\b(after|then|next|happens)\b/,
    buy: /\b(buy|buying|purchase\w*|bought|get an app|download an app)\b/,
    run: /\b(run|runs|running|host\w*)\b/,
    refundWho: /\b(who|handles?)\b/,
    install: /\b(download\w*|(re-?)?install\w*|get my app|what i bought|my purchase\w*|my order)\b/,
    // 1.40.0: the early access email that didn't come, stopping the emails, the bundle, a site for kids.
    confirmMail: /\b(confirm\w*|no (e-?mail|confirmation|link)|never (got|get|received|came|arrived)|didn'?t (get|receive|come|arrive)|did not (get|receive|come|arrive)|has(n'?t| not) (come|arrived|shown up)|not (come|arrived|received|shown up)|did it (actually )?work|(and )?then nothing|(don'?t|do not) know if (i'?m|i am|it'?s|it) (on|in|worked|went)|not sure if (i'?m|i am|it) (on|in|worked|went)|am i (actually |even )?(on|in) (the |your )?(list|wait ?list)|(did|has) it (go|gone) through|nothing (came|arrived|yet))\b/,
    buildForMe: /\b((you|u|you guys|you lot|y'?all|mtrx( horizyn)?|your (team|company|developers|devs))( \w+){0,3} (build|make|create|develop|code|design)\w*( \w+){0,4} (app|website|site|game|program|software|platform|tool)s?\b(?=.*\b(pay|paid|fee|hire|charge|for (me|us|my|our)|quote|cost)\b)|(hire|pay) (you|mtrx|your (team|company))( \w+){0,4} (to )?(build|make|create|develop|code|design)|(can|could|will|would) (you|mtrx( horizyn)?|you guys|pilot|genesis) (build|make|create|develop|code|write) (me |us )?(my|our|an?|the|this) (\w+ )?(app|website|site|game|program|software|idea)|(build|make|create|develop|code) (it|this|one|my \w+|an? \w+|the \w+) for (me|us)|(build|make|create|develop|code) (me|us) (an?|my|the|our) (\w+ )?(app|website|site|game|program))\b/,
    msgOff: /\b((turn|switch|shut) (off|of) (the |my )?(messages|contact( the builder)?|e-?mails? from (investors|people))|(turn|switch) (messages|contact) off|(stop|block) (people|investors|anyone|strangers) (from )?(messag\w*|contact\w*|e-?mail\w*)|no more messages)\b/,
    legit: /\b(legit\w*|scam\w*|real (company|business|site|website|thing)|genuine|trustworthy|trust (you|this|the site|mtrx)|dodgy|fake|fraud\w*|con artists?|too good to be true|for real|(are|r) (you|u)( lot| guys| people)? (real|legit|for real)\b(?! (person|human|people|bot))|actual company)\b/,
    collab: /\b((two|2|three|3|several|multiple) (of us|people|users)|both of us|together|collaborat\w*|same (plan|project)( \w+){0,2} (on|from) (two|2|different|separate))\b/,
    pitchWrite: /\b(what (should|do|shall|to) (i |we )?(write|put|say|include|mention)|how (do i|to|should i|can i) (write|word|phrase)|(write|writing|draft\w*|word|phrase|come up with|help (me )?with|improve|polish)\b( \w+){0,4} (pitch|listing|description|one[- ]liner|one line|blurb|tagline|summary)|pitch (for|about) (my|our|an?|the)\b)\b/,
    // 1.42.1: and wanting the emails or updates gone ("I keep getting your launch updates and want them gone, where's the off switch").
    stopMail: /\b(unsubscri\w*|opt(ing)? out|(stop|stopping|end|cancel\w*|turn off|switch off|get off|come off|leave|quit|no more) (\w+ ){0,3}(e-?mails?|list|newsletters?|wait ?list|updates)|(remove|take) me (off|from)|(off|from) (the|your) (list|e-?mails?|wait ?list|mailing list)|(e-?mails?|updates|newsletters?|mailing list)\b.*\b(off switch|(want|need|like|get) (them|it|these|those|that) (gone|stopped|to stop|to go away|off)|make (them|it) stop|(switch|turn) (them|it) off|get rid of (them|it)|go away|stop (coming|sending|arriving))|(off switch|get rid of|sick of|fed up with|too many)\b.*\b(e-?mails?|updates|newsletters?))\b/,
    bundle: /\b(kitchen safety bundle|bundle|bundles|bundled)\b/,
    kidsOk: /\b(kids?|children|child|son|daughter|grand\w+|teens?|teenagers?|\d{1,2}[- ]years?[- ]olds?|she|he)\b.*\b(ok|okay|safe|alright|all right|suitable|appropriate|allowed|fine)\b.*\b(site|website|here|this|on (it|here)|around|poke|browse|alone|without me|by (him|her|them)sel\w+|unsupervised)\b|\b(ok|okay|safe|alright|fine|let)\b.*\b(kids?|children|child|son|daughter|grand\w+)\b.*\b(use|poke|browse|go on|on this|on the|around|alone|unsupervised|by (him|her|them)sel\w+|without me)\b/,
    tooOld: /\btoo old\b|\btoo late (for me|to start|at my age)\b|\b(never|ever) too (old|late)\b/,
    // Orbyt: someone asking for bank details, a password or money; a display name; a lost manage link.
    scamAsk: (t) => /\b(ask\w*|want\w*|request\w*|need\w*|demand\w*)\b( \w+){0,4}? (for )?(my |your |our |his |her )?(bank (details|account|number|info\w*)|card (details|number)|passwords?|pin|sort code|account number|id|passport|login|money|cash|a fee|fees?|a deposit|deposit|payment|\d+ (quid|pounds?|dollars?|euros?|bucks)|quid|bucks)\b|\b(up ?front|advance) (fee|payment)|\bfee up ?front\b|\b(send|give|pay|wire|transfer) (them|him|her) (my |some |a |an )?(money|cash|bank details|password|fee|deposit)\b|\bgift cards?\b/.test(t),
    nick: /\b(nick ?names?|pseudonyms?|pen names?|made[- ]up name|fake name|aliases|alias|real name|display name|anonymous\w*|stage name|another name|different name|not my (real )?name|use a name)\b/,
    lostMail: /\b(e-?mails?|mail|link)\b( \w+){0,6} (never|hasn'?t|has not|didn'?t|did not|still hasn'?t) (arrived|came|come|shown up|showed up|turned up|got here)\b|\b(lost|lose|deleted|binned|missing|can'?t find|cannot find|couldn'?t find|never got|didn'?t get|got rid of)\b.*\b(e-?mails?|link)\b|\b(e-?mails?|link)\b( \w+){0,5} (got |was |been |is )?(deleted|lost|binned|gone|missing|disappeared|wiped)\b|\bresend\b|\bsend (it|me|the link|my link|the email)\b.*\bagain\b/,
    postIt: /\b(list|post|show|add|put up) (her|his|their) (\w+ ){0,2}(idea|project|business|startup|app|game|shop|bakery)s?\b|\b(put|list|post|show|add|get)\b (\w+ ){0,3}(idea|project|business|startup|app|game|thing|bakery|shop)s?\b (\w+ ){0,2}(on|onto|up|here)\b|\b(put|list|post|get) (it|this|that|hers?|his|theirs|one) (on|onto|up) (it|here|orbyt|orbit|there)\b/,
    // Genesis: the visitor sending a copy to one person ("email my plan to my partner", "print it for my mum").
    sendIt: /\b(i|we)\b( \w+){0,4} (e-?mail|send|sending|share|sharing|attach|print|give|show|forward|pass)\b|\b(e-?mail|send|print|forward|attach)\w* (it|this|my (plan|project|idea)|the (plan|project)|a copy)\b|\b(plan|project|idea)\b.*\b(to|with) (my|our|a|her|his|the) (business )?(partner|co-?founder|teacher|tutor|mum|mom|dad|wife|husband|accountant|mate|friend|boss|colleague|family|sister|brother|grand\w+)\b/,
    // AppVault: new versions for a buyer; sharing or pirating an app.
    updates: /\b(updates?|updated|new versions?|newer versions?|upgrades?|latest version|next version|new releases?|version \d+|v\d+(\.\d+)?|brings? out (a |another )?(new|second|next|newer)|(pay|buy|charged?|paying) (for )?(it |them )?(again|twice|a second time))\b/,
    piracy: /\b((friends?|mates?|brother|sister|family|someone else|others|other people|wife|husband|partner|kids?|son|daughter)( \w+){0,2} (use|have|borrow|share|install|copy|get)\w*( \w+){0,2} (my|the) (licen[cs]e|key|copy|purchase)|(use|install|share) (it|my app|my key|the app|my licen[cs]e) on (two|2|three|3|multiple|several|more than one|another|a second) (computers|machines|devices|pcs|laptops|phones)|pirat\w*|crack\w*|torrent\w*|pass(es|ed|ing)? (it|my app|the app|my game|them|copies) (on|around|round)|shar(e|es|ed|ing) (it|my app|the app|my game|copies|the file)( \w+){0,3} (with|around)|(stop|stops|prevent\w*) (people|someone|anyone|buyers?|them) (from )?(just )?(shar\w*|copy\w*|pass\w*|giv\w*|steal\w*)|copies (for|to) (friends|mates|others)|(wants?|want to|wanting|can|could|might|will|try\w*) (to )?(copy|duplicate|clone) (my|the|our|this) (app|game|code|file|program)|(giv|lend|pass|send|shar)\w* (my |the |a |this |our )?(licen[cs]e key|key|copy|licen[cs]e)\b( \w+)? (to|with) (?!you\b|support|appvault|mtrx)|give (it|copies) away|for free to (friends|mates)|shar(e|es|ed|ing) (an?|the|this|my) (app|game|purchase)s?( (i|we) (bought|got|purchased|paid for))?|(apps?|purchases?) (be )?shar(ed|able))\b/,
    // ---- 1.41.0: concept groups read from the whole question, by meaning (each round's misses were new wordings
    // of the same few ideas, so each idea is a group of words, not a phrase).
    // Sharing with one person, privately: never "show it to the world".
    privateShare: /\b(privately|in private|just (for|to|with) (one|my|me|him|her|them|us)|only (for|to|with) (one|my|me|him|her|them|us)|(just|only) (one person|them|my \w+)|not (to )?(post|publish|put|share|show|list)\w*( (it|this|my \w+))?( (up|online|publicly|for everyone|to everyone|for the world|on orbyt))?|not (for|to|with) (everyone|everybody|anyone else|the (whole )?(world|internet|public))|not (public|publicly|online)|(no ?one|nobody|noone) else|without (posting|publishing|making it public|everyone seeing))\b/,
    // A seller's own money after a sale (AppVault): the payout, never checkout.
    payoutAsk: /\b(see (the|my|any) (money|cash)|get (the|my) (money|cash)|(money|cash|payment) (lands?|arrives?|comes? (in|through)|shows? up|hits?|goes (in|into))|after (a|the|each|every|my first) sale|after (some|any)(one|body) (buys?|bought|pays?|paid)|(somebody|someone|anybody|anyone|people|buyers?|customers?) (buys?|bought|pays?|paid for|purchases?|purchased) (my|our)|paid out|payouts?|sold (my|our|an?)|first sale|my (earnings|takings|revenue|sales money)|get paid for (my|our|each))\b/,
    // How long a payout takes.
    payTime: /\b(how (long|soon|fast|quickly)|what day|which day|how many days|days?|weeks?)\b/,
    // Two people on one plan at the same moment: Genesis has no live sync.
    together: /\b(at the same time|same time|at once|(plan|planning|edit|editing|work|working|write|writing)\w* (on it |on the plan )?together on (two|2|separate|different|our own|both)|together on (two|2|separate|different) (laptops|computers|devices|phones|tablets)|while (i'?m|i am|im|i'?m also|we'?re) (on|in|using|editing|working on|changing) (it|the plan|the project)|from (his|her|their|my|our) (own )?(house|home|place|flat|desk|laptop|computer)|from (different|separate|two) (houses|homes|places|computers|laptops|cities|countries)|simultaneous\w*|in real[- ]?time|real[- ]?time|live (edit\w*|sync\w*|collab\w*)|edit\w* (\w+ ){0,3}live|co-?edit\w*|both (of us )?(edit|work|change|update|type|use)\w*|(edit|work on|work|change|update)\w* (it |the plan |one plan |the same plan |on the same plan |on it )?together|syncs?|syncing|synced|(two|2|multiple|several) (people|of us|users|devices|laptops|computers)( \w+){0,4} (edit|work|change|use|open|type)\w*)\b/,
    // More than one person on it (with "together": Genesis has no live sync).
    people: /\b(we|us|both of us|two of us|(two|2|three|3|several|multiple) (people|users|of us|persons)|partners?|co-?founders?|team|teammates?|friends?|mates?|colleagues?|wife|husband|brother|sister|mum|mom|dad|someone else|others|and i|me and)\b/,
    // Pro's price by the year.
    yearly: /\b((a|per|each|every|the whole|whole|full|one|1|for a) year|yearly|annual\w*|per annum|12 months|twelve months|a year'?s)\b/,
    // Showing a project and selling it, both ("or do I have to pick one?").
    bothWays: (t) => /\b(investors?|orbyt|orbit|show\w*|showcase)\b/.test(t) && /\b(sell\w*|appvault|app vault)\b/.test(t)
      && (/\b(both|as well|also|pick one|choose (one|between)|either|or do i have to|at the same time|and later|and then|then sell|and sell|or sell)\b/.test(t)
        // 1.42.0: or the two joined by "and" ("I want investors and to sell my app").
        || /\b(investors?|backers?|funding|feedback)\b,? (and|&|plus) (also )?(to )?(sell|selling|sales|list)\b|\b(sell|selling|sales)( it)? (and|&|plus) (also )?(to )?(get |find |have )?(investors?|backers?|funding)\b/.test(t)),
    // Early access and money.
    eaCost: (t) => CONCEPTS.early.test(t) && /\b(free|cost\w*|pay\w*|charg\w*|money|price|fee|catch|subscri\w*|commit\w*)\b/.test(t)
      && !/\b(app|apps|rankup|cyberlogix|omniarmor|bundle) (cost|price)/.test(t),
    // Selling or passing on someone's email or data.
    sellMyData: /\b(sell\w*|flog\w*|pass\w* (it |them )?on|hand\w* over|rent\w*|giv\w* away|trad\w*)\b( \w+){0,3} (my |your |our )?(e-?mails?|e-?mail address\w*|data|details|info\w*|address\w*|contacts?)\b|\b(advertis\w*|spammers?|spamm\w*|marketers?|third[- ]part\w*|other companies|data brokers?|junk mail|cold call\w*)\b/,
    // Whether anything works yet, in plain words.
    usableNow: /\b(use|try|click|access|open|play with)\w* (\w+ ){0,3}(right now|now|today|already|at the moment|currently|yet)\b|\bwhich (bits|parts|things|ones|features|of these|of them)\b.*\b(work|works|working|use|usable|ready|live|real)\b|\bwhat (actually |really )?(works|is working|is live|can i use)\b|\b(is|are) (any|anything|all|it|they)( \w+){0,2} (usable|working|live|real yet)\b|\b(coming soon|vapou?r ?ware|hype)\b/,
    // Which phones or computers.
    platformAsk: (t) => /\b(iphones?|ipads?|ios|android|apple|app store|play ?store|google play|phones?|mobiles?|tablets?|macs?|windows|pcs?|laptops?|computers?|chromebooks?|desktops?)\b/.test(t)
      && /\b(run|runs|work|works|working|available|come to|coming to|out on|get (it|them) on|download|install|support\w*|on (an? |my )?(iphone|android|phone|mobile|tablet|mac|pc|computer|laptop)|just (computers?|desktops?|pcs?|phones?)|(on|in) (the )?(app store|play ?store|google play))\b/.test(t),
    // A new computer for apps already bought.
    newDevice: /\bnew (laptop|computer|pc|mac|macbook|phone|device|machine|tablet|ipad)\b|\b(another|different|second|other|my (wife|husband|son|daughter)'?s?) (laptop|computer|pc|mac|device|machine|tablet)\b|\b(switch\w*|chang\w*|mov\w*|upgrad\w*|replac\w*) (my )?(laptops?|computers?|pcs?|phones?|devices?|machines?|macs?)\b/,
    // Visiting Orbyt as an investor: anything to pay?
    browseFree: (t) => /\b(invest\w*|browsing|browse|look\w* around|viewing|visitors?|backers?|just looking|having a look|someone|anyone|people)\b/.test(t)
      && /\b(charged?|pay|paying|cost\w*|fees?|free|subscri\w*|anything to)\b/.test(t) && /\b(brows\w*|look\w*|see|seeing|view\w*|visit\w*|us(e|ing) orbyt|charged|message|messaging|contact\w*)\b/.test(t)
      && !/\b(list|post|show|publish|my (project|listing|idea))\b/.test(t) && !CONCEPTS.scamAsk(t) && !/\b(should i|up ?front|wants? (a|me)|asking (me )?for)\b/.test(t),
    // Orbyt's filters.
    filterAsk: /\b(filter\w*|sort (by|them|the|\w+ by)|only (see|show|want|looking)|see only|show (me )?only|narrow\w*|search (for|by)|find (projects|ones|listings) (that|which|who))\b|\bprojects (that|who|which) (actually )?(want|need|seek|are looking for) (funding|investment|investors?|money)\b/,
    // Contacting the person behind a listing.
    contactPerson: /\b(message|contact|email|e-?mail|dm|text|talk to|speak to|get in touch with|get hold of)( the| a| an| that| this)? (builder|founder|maker|creator)s?( directly| direct| privately)?(?! of (orbyt|appvault|mtrx|this site|the site))\b|\b(message|contact|reach|email|e-?mail|talk to|speak to|get hold of|get in touch with|write to|dm|text)\b( \w+){0,3} (person|people|guy|girl|team|owner|creator|founder|maker|builder|whoever|someone) (behind|who (made|built|runs|posted|listed)|of)\b|\b(who'?s|who is|who are|who'?re) (the )?(person|people|guy|girl|team|owner|creator|founder|maker|builder)s? (behind|who (made|built|runs|posted|listed))\b/,
    // An unfinished app on AppVault.
    betaAsk: /\b(betas?|unfinished|not (yet )?finished|half[- ]?(built|finished|done)|work in progress|early version|not (quite )?(done|ready)|still (building|in development|working on it)|(must|has|have|does|do|need) (it )?(to )?be (a )?(finished|done|complete|completed|ready)|finished or|only finished|finished apps? only|(finish|complete)\w* (it|my app|the app|my game|the game)( \w+)? (before|first))\b/,
    // Stopping the Kitchen Safety Bundle.
    bundleStop: (t) => CONCEPTS.bundle.test(t) && /\b(cancel\w*|stop\w*|contract|tie|tied|locked|lock me|commit\w*|minimum (term|period)|notice|leave|quit|get out|whenever|any ?time|end it|monthly rolling|rolling)\b/.test(t),
    // Moving on before every step is done.
    moveOnAsk: /\b(must|have to|need to|got to|gotta|should|required to|compulsory|mandatory|necessary|obligatory|required)\b( \w+){0,4} (finish|complete|tick( off)?|done)\w*( \w+){0,2} (every|all|each)( \w+){0,3} (steps?|tasks?|stages?)\b|\bbefore (the next stage|the next step|\w+) (unlocks?|opens?|is unlocked)\b|\b(unlock|open) (the next|the \w+) stage\b|\b(move|carry) on\b|\b(go|move) (on|ahead|forward) to (the )?next\b|\bbefore (moving|going|i move|i go|starting) (on|to the next)\b/,
    // Asking whether something stays private ("is my plan private?"): on Orbyt, a listing is public.
    isPrivate: /\b(is|are|will|would|does|do|stays?|kept|keep|remain\w*) (it|my \w+|this|they|the \w+|everything)( \w+){0,2} (private|secret|confidential)\b|\b(private|secret|confidential) (or|and) (public|not|can)\b/,
    // The visitor letting one person see it (with privateShare: a file, not Orbyt).
    // Who can see it ("is my project visible to everyone", "who can see my listing").
    whoSees: /\b(who (can|could|will|would|gets to|is able to) (see|view|read|look at|find)|(is|are|will|would) (it|my \w+|this|they|the \w+)( \w+){0,2} (visible|public|seen)|visible to|seen by|(can|could|will) (everyone|anyone|people|strangers|the public|the world|the whole world) (see|view|read|find)|for (everyone|anyone|the world) to see)\b/,
    // Where something is kept ("where do my plans get saved").
    whereSaved: /\bwhere\b.*\b(saved|stored|kept|saves|stores|save|store|keep)\b(?! (projects?|plans?|ideas?|ones?|work|stuff|files?))|\b(saved|stored|kept) where\b/,
    // How long until it's up ("how long till my listing shows up").
    waitLive: /\b(submitted|sent|posted|uploaded|published|put (it|my \w+) up|listed)\b.*\b(when|how long|how soon|yet)\b.*\b(see|find|view|live|public|visible|up|appear|show up|seen)\b|\bhow (long|soon|quickly|fast) (till|until|til|before|for|does it take (for|until|till|before)|will it take)\b.*\b(shows?|showing|appears?|appearing|live|up|public|visible|approved|accepted|online|listed|seen)\b/,
    letSee: /\b(let|send|show|share|give|email|e-?mail|forward|pass)\w*\b|\b(want|like|need|wish)\w* (just |only )?(my|our|her|his|one|a|the) (\w+ ){0,2}to (see|read|look|check|have)\b/,
    // 1.42.0: the new questions' ideas, each in general words.
    // Pocket money for chores (RankUp's record).
    pocketAsk: /\b(pocket money|allowance|what (each|my) (kid|child|son|daughter) is owed)\b|\b(earn|earning|earns|paid|pay|reward\w*|owed|money)\b( \w+){0,6} (chores?|jobs|tasks|housework)\b|\b(chores?|jobs|housework)\b( \w+){0,6} (earn\w*|money|owed|paid|reward\w*)\b/,
    // Any kind of idea, not only an app.
    anyIdeaAsk: /\b(only|just) (for )?(apps?|software|tech|games?|websites?|startups?)\b|\bany (kind|sort|type) of (idea|project|business)\b|\b(not|isn'?t|without) (an? )?(app|tech|software)( idea)?\b|\b(plan|organi[sz]e|use (it|genesis) for|good for|work for|ok for|okay for|suitable for|help (me )?(with|organi[sz]e)) (a |an |my |our )?(\w+ )?(cake|bakery|club|charity|event|fundraiser|stall|band|book|podcast|garden\w*|youth|community|side hustle|service|shop|small business|business idea|wedding|party)\b/,
    // Installing anything ("is it all in the browser?").
    installAsk: /\b(install\w*|download\w* (anything|an app|the app|software|a program)|need (an|the) app|app (is )?(required|needed)|is (it|there) an app|(all )?in (the|my|a) browser|chrome|safari|firefox|chromebooks?|web ?app|runs? in (a |the )?browser)\b/,
    // A class or a group ("could my whole year 9 class use it", "a youth club with 20 kids").
    classAsk: /\b(class|classes|classroom|pupils?|students|year \d+|form group|youth club|scout\w*|guides|whole (class|group|school|year)|(\d+|twenty|thirty) (kids|children|pupils|students|teens)|each (kid|child|pupil|student))\b/,
    // The Spark stage itself, or its point.
    sparkStageAsk: /\bspark (stage|step|steps|part|bit|phase)\b|\b(point|purpose|for|meaning) of (the )?spark\b|\bstage (called )?spark\b/,
    // A company's own money ("how much revenue did you make").
    figuresAsk: /\b(?<!\b(my|our|of my|of our|any of my) )(revenue|turnover|profits?|profitable|valuation|valued at|annual (sales|income)|income|sales figures)\b|\b(how much (money )?(do|does|did|have|has) (you|mtrx|the company|your company)( \w+)? (make|made|earn|earned|raise|raised))\b/,
    // Just looking around, no sign-up ("do I have to give my email just to look around").
    browseOnly: /\b(look(ing)? around|brows\w*|just (look|looking|have a look|to look)|have a look|to look|use (the|this) (site|website)|read (the|this) (site|page))\b/,
    // Closing the tab or browser ("what happens if I shut the tab").
    closeTab: /\b(shut|close|closed|closes|closing|quit|refresh\w*|reload\w*|crash\w*|lose power|turn off|switch off) (down )?(the |my |this |a )?(tab|browser|window|page|laptop|computer|phone|app)\b|\b(tab|browser|window|laptop|computer) (closes|closed|crash\w*|dies|died|shuts)\b/,
    // Making the code or the app itself ("will it spit out working code").
    makeCode: /\b(codes?|coding|programs?)( \w+){0,2} (the whole thing|whole thing|everything|it all|the app|my app|for me)\b|\b(write|writes|writing|generate\w*|spit\w* out|produce\w*|output\w*)( \w+){0,3} (code|coding|source code|apps?|software|websites?|programs?)\b|\b(make|makes|create\w*|build\w*|give me)( \w+){0,2} (working |real |actual )?(source )?code\b|\b(make|makes|create\w*|build\w*|code)\w* (the|an|my) (app|website|game) for (me|us)\b|\b(do|does) (the )?coding\b|\bworking code\b/,
    // An app for a device ("I'm on a Samsung Galaxy, will it run").
    deviceAsk: /\b(samsung|galaxy|pixel|huawei|oneplus|xiaomi|motorola|nokia|android|iphones?|ipads?|ios|macs?|macbook|windows|linux|chromebooks?|pcs?|tablets?)\b/,
    // Finding what you bought ("where do I find both of them").
    findMine: /\b(where (do|can|will|would|should) (i|we) (find|see|get to|access)|where (are|is) (they|it|them|both|my)|find (them|both|it|my \w+)( again)?|(see|get to|access) (all|both) (of )?(them|my))\b/,
    // About me ("what do investors see about me").
    // 1.42.0: hearing when something comes out.
    newsAsk: /\b(newsletter|mailing list|e-?mail list|keep me (posted|updated|in the loop)|let me know when|tell me when|notify me|get notified|be notified|heads up|ping me)\b/,
    // 1.42.0: "what's the catch", "hidden fees".
    catchAsk: /\b(what'?s|whats|what is|is there|any|there'?s (always )?a|where'?s) (the |a |any )?catch\b|\bhidden (costs?|fees?|charges?)\b/,
    // 1.42.0: a guess at the fee ("you take half of every sale").
    feeGuess: /\b(you|you guys|you lot|mtrx|appvault|they) (take|keep|grab|pocket|get)( \w+){0,2} (half|most|a cut|a percentage|a share|part|\d+ ?%|\d+ percent)\b|\b(half|most) of (every|each|my|the) (sale|sales|payment|money)\b/,
    // 1.42.0: something on the site broke.
    siteIssue: /\b(something|anything|it|the site|the page|a page|a link|a button|the website)\b( \w+){0,4} (breaks?|broke|is broken|goes wrong|went wrong|doesn'?t work|stops working|stopped working|isn'?t working|not working|crash\w*)\b|\b(report|found|spotted|reporting) (a |an )?(bug|problem|issue|broken link|error|mistake)\b/,
    // Stripe for a free app (only a paid app needs it).
    freeStripe: (t) => /\bstripe\b/.test(t) && /\bfree (app|game|one|version|tool|program)s?\b|\b(for|is|it'?s|are|as) free\b|\bfreebie\b/.test(t),
    // Paying money (not "free").
    payMoney: /\b(money|pay|paid|paying|payments?|charged?|charges|card|fees?|percent|cut|price|cost|costs)\b|%/,
    // Where the money goes ("who actually gets my money").
    moneyWhere: /\b(who|where)\b.*\bmoney\b|\bmoney (go|goes|end up|ends up)\b|\bwho (gets|receives|is paid|takes)\b|\b(goes|go) to (the )?(builder|seller|you|mtrx)\b/,
    aboutMe: /\babout me\b|\bmy (details|info|information|identity|real name|name|personal \w+)\b/,
    // Hiding instead of deleting.
    hideOnly: /\b(instead of delet\w*|rather than delet\w*|without delet\w*|not delet\w*|for a (bit|while|few|week|month|day)|temporar\w*|for now|pause\w*|(take|put) (it )?(offline|down) for)\b/,
  };
  // The concepts in some (mended) words, and two found together: a family
  // app beside a business one, or two apps named ("isn't it weird you make a
  // kids app and business stuff", "what's the link between RankUp and CyberLogix").
  function conceptsOf(t) {
    const got = new Set(Object.keys(CONCEPTS).filter((k) => (typeof CONCEPTS[k] === "function" ? CONCEPTS[k](t) : CONCEPTS[k].test(t))));
    const names = new Set((t.match(new RegExp(CONCEPTS.appName.source, "g")) || []).map((n) => n.replace(/\s/g, "").slice(0, 4)));
    // 1.39.0: "my son runs a cafe" is a grown-up's business, not a family app.
    if (got.has("biz") && /\bmy (sons?|daughters?|grand\w+|kids?|children|boys?|girls?) (runs?|owns?|manages?|works? (in|at|for)|has (a|an|his|her|their))\b/.test(t)
      && !/\b(chores?|tidy|household|bedrooms?|famil(y|ies))\b/.test(t)) got.delete("kids");
    if ((got.has("kids") && (got.has("biz") || /\bbusiness\b|\bserious\b|\bwork\b/.test(t))) || names.size > 1) got.add("mix");
    if (/^((so|and|hey|hi|ok|okay|but|also|wait|um|pilot),? )?(is|are|do|does|did|can|could|will|would|should|may|am|isn'?t|aren'?t|don'?t|doesn'?t|won'?t|can'?t)\b/.test(t)) got.add("yesno");
    if (/\b(have to|need to|must|required|necessary|do i need|got to)\b/.test(t)) got.add("must");
    // 1.42.0: the two kitchen apps together ("fridge alarms and the safety checklist together") is the bundle.
    if (/\b(fridges?|freezers?|alarms?|sensors?|cyberlogix|temperatures?)\b/.test(t) && /\b(safety|checklists?|inspections?|omniarmor)\b/.test(t)
      && /\b(together|both|combo|combined|package|deal|bundle|at once|one price|as one|with each other)\b/.test(t)) got.add("bundle");
    // One key or copy for two people is sharing it.
    if (got.has("key") && /\b(share|sharing|split|splitting|same (key|licen[cs]e|copy)|one (key|copy|licen[cs]e)|both (use|of us)|each of us|use (it|the same))\b/.test(t)) got.add("piracy");
    // The site's makers ("is there an actual team behind this"): a question about this site.
    if ((got.has("company") || got.has("made")) && /\b(you|your|this|the site|here|mtrx|horizyn)\b/.test(t)) got.add("aboutUs");
    if (/\b(run|runs|running|work|works|working|compatible|supported|available|play|install)( \w+){0,3} (on|with|for)\b/.test(t)) got.add("worksOn");
    // Something to join or give before using the site ("must I join early access to use Genesis").
    if (/\b(have to|has to|must|need to|required|compulsory|mandatory|necessary|do i need)\b/.test(t)
      && /\b(join\w*|early access|wait ?list|mailing list|subscribe|give (you |u )?(my )?e-?mail)\b/.test(t) && !/\b(sign ?up|register|log ?in|accounts?|password)\b/.test(t)
      && /\b(to|before (i|we) (can )?|before) (use|using|try|trying|open|access|look around|browse|start|get into)\b/.test(t)) got.add("prereqAsk");
    const side = perspectiveOf(t);
    if (side) got.add(side === "buyer" ? "buyerSide" : "sellerSide");
    return got;
  }
  // How much a concept says on its own: a narrow one ("subscription",
  // "hide", "refund") more than a broad one ("cost", "project", "sell").
  const SPEC = { sub: 4, hide: 4, stage: 4, refund: 4, payWith: 5, feature: 4, mix: 4, early: 4, pilotSelf: 6, promise: 4,
    key: 3, approve: 3, spam: 3, appName: 3, account: 3, invest: 3, deleteIt: 3, clear: 3, spark: 3, step: 3, skip: 3,
    review: 3, email: 3, own: 3, tax: 3, sales: 3, count: 3, contact: 3, pro: 3, cancel: 3, vet: 3, others: 4, explain: 3,
    validate: 3, sharesBuy: 4, example: 3, finish: 3, thing: 3, made: 3, aiAsk: 3, payout: 3, exportIt: 3, nextUp: 4, mine: 3, steal: 3,
    form: 3, amount: 5, link: 3, card: 3, device: 3, data: 3,
    // 1.38.0
    limit: 5, chores: 4, broken: 4, fileKind: 5, setPrice: 5, removeIt: 4, several: 3, elsewhere: 6, noticed: 4, takePay: 4, store: 4, dev: 3,
    // 1.39.0
    contactUs: 4, bizNeed: 4, moneyIn: 7, risk: 3, renew: 6, untick: 7, offline: 7, techSkill: 6, proDoubt: 5, notReady: 6, currency: 6, listFee: 9,
    // 1.40.0
    confirmMail: 3, stopMail: 6, bundle: 7, kidsOk: 6, tooOld: 7, scamAsk: 8, nick: 7, lostMail: 4, postIt: 3, updates: 3, piracy: 8, sendIt: 3, legit: 6, collab: 6, pitchWrite: 7, buildForMe: 7, msgOff: 7,
    // 1.41.0
    privateShare: 3, isPrivate: 8, payoutAsk: 7, together: 8, yearly: 8, bothWays: 12, eaCost: 9, sellMyData: 9, usableNow: 7, platformAsk: 6,
    newDevice: 5, browseFree: 9, filterAsk: 9, contactPerson: 7, betaAsk: 9, bundleStop: 10, moveOnAsk: 11, hideOnly: 6,
    whoSees: 6, whereSaved: 9, waitLive: 8,
    // 1.42.0
    pocketAsk: 9, anyIdeaAsk: 9, installAsk: 7, classAsk: 9, sparkStageAsk: 10, figuresAsk: 9, browseOnly: 3, closeTab: 9, makeCode: 8,
    deviceAsk: 5, findMine: 5, freeStripe: 9, newsAsk: 8, catchAsk: 7, feeGuess: 7, siteIssue: 5, aboutMe: 4, worksOn: 3, prereqAsk: 12, aboutUs: 3 };
  // What each answer needs ("a+b": both; "a/b": either) and what helps it
  // ({concept: points}), per page. The id is the topic's (TOPICS above) or a
  // new answer's (MORE below).
  const NEEDS = {
    "/": [
      ["contactUs", "contact", { company: 1, you: 2, made: -2, pilotSelf: -5 }],
      // 1.39.0
      ["contactUs", "contactUs", { company: 1, you: 1, made: -2, pilotSelf: -5 }],
      ["apps", "notReady", { you: 1 }],
      ["easy", "techSkill", { page: 1, genesisName: 1 }],
      ["fit", "bizNeed", { biz: 2, weAre: 1, you: 1, data: -2, mix: -8, story: -3 }],
      ["made", "made/company", { you: 1, safe: 1, contact: -2, invest: -2, story: -1, fee: -3, data: -3 }],
      ["made", "legit", { page: 1, you: 1, company: 1 }],
      ["build", "buildForMe", {}],
      ["story", "mix", { story: 2, you: 1 }],
      ["appPrice", "appName+cost", { when: 1 }],
      ["appWhen", "appName+when", { yesno: 1, newsAsk: -6 }],
      ["appAbout", "appName", { kids: 1, biz: 1, cost: -3, early: -3 }],
      ["fit", "kids/biz/chores", { forMe: 1, you: 1, weAre: 1, chores: 2, safe: -1, age: -1, cost: -2, appName: -1, story: -3, explain: -2, mix: -4 }],
      ["apps", "now", { you: 1, appName: -1, appWord: 1 }],
      ["early", "early", { appName: 1, account: 1, notReady: -6 }],
      ["privacy", "data/safe/private", { see: 1, email: 1, age: -1, you: 1, payWith: -6, contact: -2, bizNeed: -4 }],
      ["age", "age", { safe: 2, genesisName: 1, kids: 1, cost: -1 }],
      ["account", "account", { must: 1 }],
      ["invest", "invest", { you: 1, company: 1 }],
      ["free", "cost/card", { genesisName: 1, must: 1, pro: 1, yesno: 1, you: 1, vaultName: -3, orbytName: -2, appName: -3 }],
      ["orbytText", "orbytName", {}],
      ["versus", "orbytName+vaultName", { versus: 2 }],
      ["appvault", "vaultName/store", { sell: 1 }],
      ["pilot", "pilotSelf", { contact: 1 }],
      ["example", "example", {}],
      ["genesis", "start", { make: 1, genesisName: 1 }],
      ["summary", "explain", { page: 1 }],
      ["equity", "own/fee", { you: 1, project: 1, made: -3, biz: -3, kids: -3 }],
      ["howMany", "count+crowd", { you: 1 }],
      // 1.40.0
      ["eaConfirm", "early+confirmMail", { email: 2 }],
      ["eaConfirm", "confirmMail+email", {}],
      ["unsub", "stopMail", { early: 2, email: 1 }],
      ["bundle", "bundle", { cost: 1, biz: 1 }],
      // 1.41.0
      ["bundleTerms", "bundleStop", {}],
      ["eaFree", "eaCost", { sellMyData: -12 }],
      ["privacy", "sellMyData", { early: 1, email: 1 }],
      ["apps", "usableNow", { appName: -4 }],
      ["platforms", "platformAsk", { appWord: 1, appName: -9, genesisName: -6, orbytName: -6, vaultName: -6 }],
      ["both", "bothWays", {}],
      // 1.42.0
      ["pocket", "pocketAsk", { appName: 2, kids: 1, chores: 1 }],
      ["figures", "figuresAsk+company/you", { company: 2, you: 1 }],
      ["account", "must+browseOnly", { email: 3, account: 2 }],
      ["noJoin", "prereqAsk", {}],
      ["free", "catchAsk", { cost: 1 }],
      ["contactUs", "siteIssue", { email: 2, contact: 2 }],
      ["privacy", "spam+email", { you: 1 }],
      ["early", "newsAsk", { appName: 2, when: 1 }],
      ["appvault", "sell+appWord", { me: 1, sellerSide: 1 }],
      ["anyIdea", "anyIdeaAsk+genesisName/project", { genesisName: 2 }],
      ["noInstall", "installAsk+genesisName/must", { genesisName: 2 }],
      ["classUse", "classAsk+genesisName/project", { genesisName: 2 }],
      ["apps", "now+appWord", { you: 2, count: 2, install: 2 }],
      ["age", "kidsOk", { safe: 2 }],
      ["tooOld", "tooOld", { age: 3 }],
      ["pitchHelp", "pitchWrite", {}],
    ],
    "/genesis": [
      // 1.39.0: Pro renewing and refunds, unticking a step, offline, "not good with computers", "is Pro a waste",
      // and more than one project.
      ["proRenew", "renew+pro/sub", { cancel: 1, card: 1 }],
      ["proRefund", "refund", { pro: 2 }],
      ["untick", "untick", { step: 2 }],
      ["offline", "offline", { genesisName: 1 }],
      ["easy", "techSkill", { genesisName: 1 }],
      ["export", "collab", { project: 1, device: 1 }],
      ["build", "buildForMe", {}],
      ["proVs", "pro+proDoubt", {}],
      ["many", "several/limit", { project: 1, yesno: 1, step: -3 }],
      ["export", "exportIt", { project: 1, device: 1, deleteIt: -3 }],
      ["export", "device+project/moveIt", { deleteIt: -3 }],
      ["saved", "save/clear", { project: 1, clear: 2, device: -1, exportIt: -2, several: -4 }],
      ["firstStep", "nextUp", { step: 1 }],
      ["projects", "mine", { showMe: 2, save: -1, selfSee: 2, own: -3, see: -2 }],
      ["deleted", "deleteIt", { project: 1, save: -3, clear: -4, untick: -8 }],
      ["steps", "step+count/askWhat", { skip: -3, nextUp: -3, finish: -3 }],
      ["skip", "skip", { step: 2, untick: -8 }],
      ["sparkWhat", "spark", { explain: 1 }],
      ["proCancel", "pro+cancel", { sub: 1, cost: 1, renew: -6, refund: -6 }],
      ["proCancel", "sub+cancel", { pro: 1, renew: -6, refund: -6 }],
      ["proVs", "pro+versus", {}],
      ["free", "pro", { cost: 1, cancel: -3, refund: -6, renew: -6, proDoubt: -4 }],
      ["askLimit", "aiAsk", { count: 1, cost: 1, spark: -3 }],
      // 1.41.0
      ["noSync", "together+people", { collab: 2, edit: 1, project: 1, several: -6 }],
      ["proPrice", "yearly+pro/proName", { cost: 1 }],
      ["both", "bothWays", {}],
      // 1.42.0
      ["anyIdea", "anyIdeaAsk+genesisName/itSubj", { project: 1 }],
      ["noInstall", "installAsk", { must: 2, genesisName: 1, yesno: 1 }],
      ["classUse", "classAsk", { genesisName: 1, project: 1 }],
      ["sparkStage", "sparkStageAsk", { spark: 1, skip: -12, moveOnAsk: -12 }],
      ["saved", "closeTab", { project: 2 }],
      ["notGenesis", "makeCode+genesisName/itSubj", { forMe: 1 }],
      ["noJoin", "prereqAsk", {}],
      ["free", "catchAsk", { cost: 1 }],
      ["contactUs", "siteIssue", { email: 2, contact: 2 }],
      ["moveOn", "moveOnAsk", { step: 1 }],
      ["platforms", "platformAsk", { appWord: 1, appName: -9, genesisName: -6, orbytName: -6, vaultName: -6, project: -6 }],
      // A picture, a video or music: neither Genesis nor Pilot makes those here.
      // Code or a website: Genesis doesn't, but Pilot can help with a key, so
      // only "Can Genesis (or it) build my app?" gets this answer.
      ["notGenesis", "make+visual", { forMe: 2, show: -3, sell: -3 }],
      ["notGenesis", "make+thing+genesisName/itSubj", { forMe: 2, show: -3, sell: -3 }],
      ["finished", "finish", { step: 1, project: 1 }],
      ["genesisShow", "show", { project: 1, invest: 2 }],
      ["genesisSell", "sell", { project: 1 }],
      ["own", "orbytName+own/steal", {}],
      ["genesisOwn", "data", { you: 1, project: 1, clear: -4 }],
      ["genesisOwn", "see/private/own", { project: 2, safe: 1, you: 1, selfSee: -4, others: 3 }],
      // 1.39.0: "is genesis safe for my son?"
      ["genesisOwn", "safe+genesisName/kids/forMe/project", { kids: 1, age: -2 }],
      ["free", "cost/card", { genesisName: 1, must: 1, example: -4 }],
      ["account", "account", {}],
      ["start", "start", { project: 1 }],
      ["example", "example", {}],
      ["talkFirst", "validate", {}],
      ["projects", "project", { see: 1 }],
      ["summary", "explain", { page: 1 }],
      ["age", "age", { genesisName: 1, kids: 1 }],
      ["orbytName", "orbytName", {}],
      ["versus", "orbytName+vaultName", { versus: 2 }],
      ["howMany", "count+crowd", { you: 1, project: 1 }],
      // 1.40.0
      ["tooOld", "tooOld", { age: 3 }],
      ["saved", "whereSaved", { project: 1 }],
      ["pitchHelp", "pitchWrite", {}],
      ["export", "sendIt+project/exportIt", { device: 1, exportIt: 1 }],
    ],
    "/orbyt": [
      ["versus", "orbytName+vaultName", { versus: 2 }],
      ["equity", "fee+company", { project: 1, you: 1 }],
      ["build", "make+appWord+forMe/crowd", { you: 2 }],
      ["hide", "hide", { listing: 2, edit: -1 }],
      // 1.38.0: taking a listing off, more than one, paying, a project not
      // from Genesis, and getting noticed.
      ["remove", "removeIt", { listing: 2, edit: -1, hide: -1 }],
      ["many", "several/limit+postVerb", { show: 1, count: -3, yesno: 1, edit: -3, hide: -3, removeIt: -3, contact: -3, see: -2, age: -3, vaultName: -5 }],
      ["noPay", "moneyIn", { orbytName: 1, page: 1 }],
      ["risky", "risk+exposed", { project: 1, listing: 1 }],
      ["noPay", "takePay+orbytName/page", { orbytName: 1, page: 1, invest: -5, cost: 1, sell: 1, review: -4, fee: -2, email: -4, data: -4, sharesBuy: -4, raise: -5 }],
      ["notGenesisOk", "elsewhere", { listing: 1, project: 1 }],
      ["tips", "noticed", { listing: 2, invest: 1, project: 1, promise: -2 }],
      ["tips", "pitchWrite", { listing: 1, show: 1 }],
      ["stage", "stage", { listing: 2, must: 1 }],
      ["edit", "edit", { listing: 2 }],
      ["approved", "approve", { listing: 1 }],
      ["contact", "contact/email", { invest: 2, listing: 1, you: -2, company: -2, promise: -6, steal: -4, noticed: -5, moneyIn: -6 }],
      ["contactUs", "contact+company", { you: 1 }],
      ["invest", "invest+company", { buy: 1 }],
      ["invest", "buy+company", {}],
      ["copy", "own/steal", { project: 1, listing: 1, risk: -3 }],
      ["feature", "feature", { cost: 1, noticed: -2 }],
      ["investorCheck", "invest+safe/vet", {}],
      ["shares", "sharesBuy", { listing: 1, project: 1 }],
      ["shares", "raise", { orbytName: 1, page: 1, invest: 1, moneyIn: -8 }],
      ["safe", "spam/safe", { listing: 1, invest: -2, exposed: -3 }],
      ["howPitch", "link", { listing: 1, edit: -1 }],
      ["howPitch", "listing+start", {}],
      ["howPitch", "listing+form", {}],
      ["cost", "cost", { listing: 1, review: -1, takePay: -2 }],
      ["howMany", "count+crowd", { limit: -4, several: -1 }],
      ["promise", "promise", { invest: 1 }],
      ...(review ? [["reviewAbout", "review", { cost: -1 }]] : []),
      ["summary", "explain", { page: 1 }],
      ["form", "page", { listing: -1 }],
      ["email", "email+see", {}],
      // 1.40.0
      ["scam", "scamAsk", { contact: 1, invest: 1, feature: 3 }],
      ["edit", "msgOff", { listing: 1 }],
      ["nickname", "nick", { listing: 1 }],
      ["lostLink", "lostMail", { edit: 2, listing: 1, link: 1, email: 1 }],
      // 1.41.0
      ["lookFilter", "filterAsk", { invest: 2, project: 1, listing: 1 }],
      ["browseFree", "browseFree", { invest: 1 }],
      ["contact", "contactPerson", { invest: 1 }],
      // 1.42.0
      ["age", "age+listing/postVerb/project", { people: 1 }],
      ["hide", "hideOnly+hide", { listing: 1 }],
      ["risky", "isPrivate", { project: 1, listing: 1, email: -9 }],
      ["stage", "notReady+orbytName/show/listing/project", {}],
      ["both", "bothWays", {}],
      // 1.42.0
      ["email", "see+aboutMe", { invest: 2 }],
      ["figures", "figuresAsk+company/you", { company: 2 }],
      ["howPitch", "postIt", { listing: 1, cost: -2 }],
      ["tooOld", "tooOld", { age: 3 }],
      ["risky", "whoSees", { project: 1, listing: 1, email: -9, contact: -4, hide: -3 }],
      ["risky", "privateShare", { project: 1, listing: 1, email: -9 }],
      ["approved", "waitLive", { listing: 1 }],
    ],
    "/appvault": [
      ["payWith", "payWith", { cost: 1, card: 1 }],
      ["payWith", "card+safe/save", { buy: 1 }],
      ["versus", "orbytName", { fee: 1, cost: 1 }],
      ["keep", "sell+cost", { fee: 1, others: -6, count: -3, payout: -3, setPrice: -3, listFee: -9, currency: -4 }],
      ["keep", "amount", { sell: 1, fee: 1, cost: 1 }],
      ["safe", "safe/vet", { card: 1, you: 1 }],
      ["sell", "sell", { listing: 1 }],
      ["approved", "approve", {}],
      ["edit", "edit/hide", { listing: 1 }],
      ["email", "email+see", {}],
      ["email", "email+buy", {}],
      ["own", "own", { you: 1 }],
      ["feature", "feature", {}],
      ["subscription", "cancel", { sub: 2 }],
      ["subscription", "sub", { listFee: -9 }],
      ["refund", "refund", { refundWho: 1, broken: 1 }],
      // 1.38.0: help with an app, a seller's price, and what can be uploaded.
      ["support", "broken", { contact: 2, refundWho: 1, buy: 1, dev: 1, refund: -6 }],
      ["support", "contact+dev", { buy: 1, refund: -6 }],
      ["setPrice", "setPrice", { sell: 1, listing: 1, cost: 1, yesno: 1, listFee: -9 }],
      // 1.39.0: the currencies, and what a seller pays (nothing but 5% of a sale).
      ["currency", "currency", { buy: 1, sell: 1, cost: 1, setPrice: -4 }],
      ["listFee", "listFee", { sell: 1, listing: 1 }],
      ["fileTypes", "fileKind", { upload: 2, listing: 1 }],
      ["fileTypes", "upload+askWhat", {}],
      ["key", "key/install", { buy: 1 }],
      ["account", "account", {}],
      ["age", "age", { buy: 1, sell: 1 }],
      ["sales", "sales", { others: -6 }],
      ["howMany", "count+crowd/others", { sales: 1, sell: 1 }],
      ["what", "run+buy", {}],
      ["what", "run", { you: 1, page: 1 }],
      ["paid", "payout/tax", {}],
      ["summary", "explain", { page: 1 }],
      ["contactUs", "contact", { you: 1, refund: -3, broken: -4, dev: -4 }],
      // 1.40.0
      ["updates", "updates+cost/buy/install", { key: 1 }],
      ["keyShare", "piracy", { key: 2, appWord: 1 }],
      // 1.41.0
      ["finishedOnly", "betaAsk", { sell: 1 }],
      ["reinstall", "newDevice+buy/install/appWord/key", { buy: 1 }],
      ["when", "payoutAsk+when/payTime", {}],
      ["paid", "payoutAsk", { when: -6, payTime: -6 }],
      ["both", "bothWays", {}],
      // 1.42.0
      ["avPlatforms", "deviceAsk+worksOn/run", { worksOn: 2, run: 2, sell: -8, sellerSide: -8 }],
      ["setPrice", "freeStripe", { must: 2 }],
      ["fee", "feeGuess", { sell: 1 }],
      ["myVault", "buy+findMine", { appWord: 2, several: 2, broken: -8, refund: -8, contact: -4, newDevice: -4 }],
      ["checkout", "buyerSide+payMoney", { moneyWhere: 6, fee: 2, key: -8, refund: -8, sub: -8, cancel: -8, lostMail: -8, install: -6, broken: -8, updates: -8, payWith: -6 }],
      ["tooOld", "tooOld", { age: 3 }],
    ],
  };
  // 1.39.0: who owns what. The subject of "could I own a piece of MTRX
  // Horizyn?", "can I become a shareholder in RankUp?", "how do I invest in
  // you?" is the visitor; the thing owned is the company or one of its apps.
  const COMPANY = "(mtrx( horizyn)?|horizyn|the company|your company|this company|you guys|you|your business|the business|rankup|rank up|cyberlogix( ai)?|cyber logix|omniarmor|omni armor)";
  const INVEST_RE = [
    new RegExp(`\\b(own|owning|buy|buying|get|getting|have|hold|purchase)\\w* (a |some |any |a little |a small )?(piece|part|share|shares|slice|stake|bit|percentage|chunk|portion|equity|stock)( of| in)? ${COMPANY}\\b`),
    new RegExp(`\\b(become|be|becoming) (a |an )?(shareholder|share holder|stockholder|investor|owner|co-?owner|part[- ]owner|backer)s? (in|of|at|for) ${COMPANY}\\b`),
    new RegExp(`\\b(invest|investing|put (my |some |any |a little |a bit of )?(money|cash|savings))( \\w+){0,3} (in|into) ${COMPANY}\\b`),
    new RegExp(`\\b(shares|stock|equity|a stake) (in|of) ${COMPANY}\\b`),
  ];
  // Not when the company is the one doing it ("will MTRX take a piece of my idea?").
  const INVEST_IN = (t) => INVEST_RE.some((r) => r.test(t)) && !/\b(does|do|will|would|could|can) (you|mtrx( horizyn)?|the company|they)\b.*\b(take|want|get|own|ask)\b/.test(t);
  // The answers that aren't a topic above (1.37.0).
  // "How much will RankUp cost?": not set yet, honestly.
  function appPriceAnswer(ctx) {
    const t = asked(ctx);
    const a = namedApp(t);
    // 1.38.0: an app whose card names its plans (app_pages.WORDS: RankUp's
    // "Free for one child. Standard and Elite plans add more."), in those words.
    const plans = a && a.price ? stop(words(a.price)) : "";
    if (plans) {
      const [first, ...rest] = plans.split(/(?<=\.)\s+/);
      const free = /^free\b/i.test(first);
      const name = words(a.name);
      const said = free ? `${name} is ${first[0].toLowerCase()}${first.slice(1)}` : `${name}: ${first}`;
      const lead = free && /\bfree\b/.test(t) && conceptsOf(t).has("yesno") && !/\b(totally|completely|fully|all) free\b/.test(t) ? `**Yes: ${said}**` : `**${said}**`;
      const more = LEARN[a.key] ? ` [What ${name} does](${LEARN[a.key]})` : "";
      const body = `${lead}${rest.length ? ` ${rest.join(" ")}` : ""}`
        + `${a.open ? "" : ` It's still in development, so ${/\bplans?\b/.test(plans) ? "the paid plans' price isn't set yet" : "its price isn't set yet"}.`}${more}`;
      const hear = a.open ? "" : early ? "[Get early access](/#early-access) to hear the day it opens." : "[Write to us in Orbyt](/orbyt) to hear when it opens.";
      return hear ? `${body}\n\n${hear}` : body;
    }
    const name = a ? `**${words(a.name)}'s price isn't set yet**` : "**The apps' prices aren't set yet**";
    return `${name}: ${a ? "it's" : "they're"} still in development, so I can't give you a price. `
      + (early ? "[Get early access](/#early-access) to hear the day it opens, with its price." : "[Write to us in Orbyt](/orbyt) to hear when it opens.");
  }
  // "How do I stop paying for Pro?": Manage subscription, Stripe's own page (genesis.html, the terms).
  function proCancelAnswer(ctx) {
    if (!pro) return "**Genesis Pro isn't on sale right now**, so there's nothing to cancel: Genesis is free.\n\n[Start my idea](/genesis#new)";
    const lead = YES_NO_Q.test(asked(ctx)) ? "**Yes: cancel any time with Manage subscription in Genesis.**" : "**Cancel with Manage subscription in Genesis.**";
    return `${lead} It's under **Your Pro** in the Genesis Pro part of this page, and opens Stripe's own page, where you cancel or change how you pay. `
      + "Pro then lasts until the end of the time already paid for, and Genesis itself stays free.\n\n"
      + "In another browser, turn Pro on first with **I have a Pro key** (the key is in the email you got).\n\n[Genesis Pro](/genesis#pro)";
  }
  // "Can Genesis make me a logo?": what Genesis does and doesn't, plainly.
  function notGenesisAnswer(ctx) {
    const t = asked(ctx);
    const what = /\b(logos?|pictures?|images?|drawings?|illustrations?|icons?|graphics?|artwork|draw)\b/.test(t) ? "draw logos or pictures"
      : /\bvideos?\b/.test(t) ? "make videos"
        : /\b(websites?|web ?site)\b/.test(t) ? `build websites${pro ? " (Genesis Pro writes website words: the text for one)" : ""}`
          : /\b(music|songs?)\b/.test(t) ? "make music"
            : "build or code the app for you";
    return `**No: Genesis doesn't ${what}.** It turns your idea into a plan of small steps you tick off, from Spark to Launch, `
      + `and Ask Genesis answers questions about your project. MTRX Horizyn doesn't build other people's ideas either.\n\n`
      + "With a grown-up's own AI key in my settings, I can help you think it through in words, but I can't make pictures here.\n\n"
      + "[Start my idea](/genesis#new)";
  }
  // "Can I make my listing private for now?": Hide it, on the manage link (showcase_manage.html).
  const ORBYT_HIDE = "**Yes: use Hide it, on your private manage link.** Your listing comes off Orbyt, with nothing lost, until "
    + "you press **Show it again**. You can turn messages off there too. The link is in the email we sent when you sent your "
    + "listing. (A listing left hidden for a year is deleted; Delete takes it off for good.)";
  // "My project is just an idea, can I list it?": every stage (showcase.STAGES).
  function stageAnswer(ctx) {
    const t = asked(ctx);
    const lead = conceptsOf(partsOf(t)[0]).has("must") ? "**No: a project can be shown at any stage.**" : "**Yes: a project can be shown at any stage.**";
    return `${lead} When you show it, you pick its stage: an idea, a prototype or launched, and investors and partners can filter by it. `
      + "Nothing has to be built first: say clearly what it is, who it's for and what you're looking for.\n\n[Show your project](/orbyt#show)";
  }
  // "Do you take PayPal?": Stripe's checkout (appvault.py checkout sessions, which name no payment methods).
  function payWithAnswer(ctx) {
    const t = asked(ctx);
    if (/\b(get paid|paid out|payouts?|sellers?|receive)\b/.test(t)) return APPVAULT_PAID;
    return "**Payments go through Stripe**, on its own checkout page: pay by card, or another way that page offers you. "
      + "AppVault has no separate PayPal checkout, and card details never reach MTRX Horizyn.\n\n[Browse apps](/appvault#browse)";
  }
  // "If I sell for $5, what do I get?": that very price (appvault.fee_cents: half a cent rounds up).
  function priceOf(t) {
    const m = t.match(/\$ ?(\d{1,5}(?:\.\d{1,2})?)|\b(\d{1,5}(?:\.\d{1,2})?) ?(?:dollars?|bucks|usd)\b/);
    if (!m) return 0;
    const cents = Math.round(Number(m[1] || m[2]) * 100);
    return cents > 0 && cents <= 9999900 ? cents : 0;
  }
  function keepAnswer(ctx) {
    const cents = priceOf(asked(ctx));
    if (!cents || !FEE) return APPVAULT_KEEP;
    const cut = Math.min(cents, Math.floor((cents * FEE + 50) / 100));
    return `**On a ${dollars(cents)} sale, ${dollars(cents - cut)} is yours**, before Stripe's own card fees, which Stripe charges you. `
      + `MTRX Horizyn's ${fee} fee is ${dollars(cut)}, and it takes nothing else. On a monthly price it's ${fee} of each payment.\n\n[Sell your app](/appvault#sell)`;
  }
  const SITE_COUNT = "**I don't know, and there are no figures to share.** This site has no accounts and doesn't track visitors, so nothing counts them.\n\n"
    + "What's sure: Genesis and Pilot work for anyone, free, today. [Start my idea](/genesis#new)";
  const VAULT_SALES = "**I don't know: nobody's sales are shown.** Each builder sees their own sales on their private manage link, "
    + "and Stripe pays them; no other figures are shared.\n\n[Browse apps](/appvault#browse)";
  const SEE_SALES = "**On your private manage link:** it shows your sales, and opens your Stripe dashboard, where Stripe shows each payment and payout.\n\n"
    + `You keep ${keep} of each sale, minus Stripe's card fees. [Sell your app](/appvault#sell)`;
  const PROMISE = "**I can't promise that.** Nobody can say whether an investor or partner will get in touch: Orbyt shows your "
    + "project to anyone who browses, newest first, and MTRX Horizyn doesn't pick or push listings. A clear name, one line "
    + "and description, and saying what you're looking for, help most.\n\n[Show your project](/orbyt#show)";
  // ---------------------------------------------------------------- 1.38.0: more of what people ask
  // Orbyt: "i want my listing gone" (showcase_manage.html: Delete, and Hide it).
  function removeAnswer(ctx) {
    if (/\b(for now|for a (while|bit)|temporar\w*|pause|private|hide|hidden|offline)\b/.test(asked(ctx))) return ORBYT_HIDE;
    return "**Delete it on your private manage link: Delete takes your listing off Orbyt for good.** The link is in the email we "
      + "sent when you sent your listing, and in every email about it. To take it off only for now, press **Hide it** there "
      + "instead: nothing is lost until you press **Show it again**.";
  }
  // "Can I post more than one project?": yes, each its own listing (showcase.publish keeps no count per builder, only
  // a few sends an hour from one place, showcase.RATES).
  // 1.38.0: the hour and day limits are the server's own (showcase.RATES, data-show-hour/-day).
  const PER_HOUR = Number.parseInt(d.showHour, 10) || 0;
  const PER_DAY = Number.parseInt(d.showDay, 10) || 0;
  const PACE = PER_HOUR && PER_DAY ? `up to ${PER_HOUR} an hour and ${PER_DAY} a day` : "";
  function manyAnswer(ctx) {
    const t = asked(ctx);
    const yesno = conceptsOf(t).has("yesno");
    const limitAsk = /\b(is there|are there|any) (a )?(limit|max\w*|cap)\b/.test(t);
    // "In an hour", "a day", "at once": the real answer is the rate limit, not "no limit".
    const window = PACE && /\b(a|an|per|each|every|one|in an?|in one) (day|hour)\b|\bat (once|a time)\b|\b(today|tonight)\b|\bin a row\b/.test(t);
    // "In one listing", "together": each project is its own listing.
    const oneListing = /\b(one|same|single|a single) (listing|post|page|entry)\b|\btogether\b|\bcombine\w*\b/.test(t);
    const pace = PACE ? `From one place, Orbyt takes ${PACE}, so space them out.` : "Only a few can be sent in an hour from one place, so space them out.";
    const lead = window ? (limitAsk ? `**Yes: ${PACE}.**` : `**${PACE[0].toUpperCase()}${PACE.slice(1)} from one place.**`)
        + " Over time, there's no limit on how many projects you show."
      : oneListing ? `**${yesno ? "No: each" : "Each"} project is its own listing.** Show as many as you like.`
      : limitAsk ? "**No: there's no limit. Show as many projects as you like.**"
      : /\bhow many\b/.test(t) ? "**There's no limit: show as many projects as you like.**"
      : yesno && CONCEPTS.several.test(t) ? "**Yes: show as many projects as you like.**" : "**Show as many projects as you like.**";
    const each = oneListing ? "each one gets its own check and its own private manage link"
      : "each project is its own listing, with its own check and its own private manage link";
    return `${lead} Use Show your project on this page for each one: ${each}.${window ? "" : ` ${pace}`}\n\n[Show your project](/orbyt#show)`;
  }
  // "Can buyers pay for my app through Orbyt?": no, Orbyt is a showcase; AppVault sells.
  function noPayAnswer(ctx) {
    const t = asked(ctx);
    // A "No" only to "can it happen through Orbyt?", asked as such.
    const through = /\b(through|on|via|in|using|with) (orbyt|orbit|here|this site|the site|this website|the website)\b|\bhere\b/.test(t);
    const yesno = conceptsOf(t).has("yesno") || /\b(can|could|will|would|do|does|is it possible for)( \w+)? (they|investors?|someone|somebody|people|buyers?|backers?|anyone)\b/.test(t);
    const lead = through && yesno ? "**No: Orbyt is a showcase, so no money moves through it.**" : "**Orbyt is a showcase: no money moves through it.**";
    return `${lead} Orbyt is free and only for showing your project: investors and partners contact you with Contact the builder, any deal is between you, and nothing on Orbyt is an offer of shares or any investment.\n\n`
      + `To sell a finished app, list it on AppVault: buyers pay you through Stripe, and MTRX Horizyn takes ${fee} of each sale.\n\n`
      + `${review ? `${PITCH_FREE.replace(/ No money moves between builders and investors through Orbyt\.$/, "")}\n\n` : ""}[Sell it on AppVault](/appvault#sell)`;
  }
  // "Can I list a project I didn't make in Genesis?": yes (the form needs no Genesis; "Bring a project from Genesis" only fills it in).
  function notGenesisOkAnswer(ctx) {
    const t = asked(ctx);
    const must = conceptsOf(partsOf(t)[0]).has("must") || /\b(has to|have to) (come|be)\b|\bonly (for )?genesis\b/.test(t);
    const lead = must ? "**No: your project doesn't have to come from Genesis.**"
      : conceptsOf(t).has("yesno") ? "**Yes: your project doesn't have to come from Genesis.**" : "**Your project doesn't have to come from Genesis.**";
    return `${lead} Fill in **Show your project** yourself; **Bring a project from Genesis** only fills the form in for you. `
      + "It must be your own idea, that you have the right to share, and a person checks each listing before it's public.\n\n[Show your project](/orbyt#show)";
  }
  // "How do I get investors to notice my project?": the listing's own fields, used well (vortex.html's form, showcase.LOOKING).
  const TIPS = "**To get noticed on Orbyt:**\n\n"
    + "- **Say it plainly in the name and one line:** what it does and who it's for, so someone scrolling understands it at once.\n"
    + "- **Pick what you're looking for** (investors, a co-founder, partners or feedback) and your honest stage: people filter by both.\n"
    + "- **Show progress in the description:** what you've built or learnt so far (people you talked to, a first version), "
    + "with a link to a demo or page if you have one.\n\n"
    + "Nobody can pay to be shown first: projects are listed newest first."
    + (review ? ` A Pitch Review (${words(d.reviewPrice)}, optional) gives feedback before you publish.` : "")
    + "\n\n[Show your project](/orbyt#show)";
  // AppVault: an app that doesn't work. Its builder helps first (appvault.js: "Help with the app comes from its builder").
  const SUPPORT = "**Ask the builder first: help with an app comes from the builder who made it.** Their support link is on the "
    + "app's page here, or their support email comes with your licence key. MTRX Horizyn doesn't run the apps, so it can't fix them.\n\n"
    + "Still not working? Refunds come from the builder too, who's the seller: they refund from their Stripe dashboard. If something's gone wrong (the app "
    + "was removed, or the builder doesn't answer), MTRX Horizyn can refund it.\n\n[The AppVault rules](/terms#appvault)";
  // "Can I set my own price?": yes (appvault.PRICE_TYPES, MIN_CENTS to MAX_CENTS, CURRENCIES, from main.pilot_facts).
  function setPriceAnswer(ctx) {
    const t = asked(ctx);
    const range = d.appvaultMin && d.appvaultMax ? ` A price is from ${words(d.appvaultMin)} to ${words(d.appvaultMax)}` : "";
    const cur = words(d.appvaultCurrencies);
    // 1.39.0: "I don't want to charge anything": a free app, first.
    if (/\b(don'?t|do not) (want to )?(charge|ask)|charge nothing|cost nothing|be free|for free|without (a )?price|no price|without charg\w*|not charg\w*|no charge|nothing for|(for|at) (zero|no) (price|cost|charge)|zero price|give (it|my app|my game|the app) away|free (app|game)|(as|for|at) (free|zero)\b/.test(t)) {
      // 1.42.0: Stripe is only for a paid app (appvault.py: "before a paid app can go on sale").
      if (/\bstripe\b/.test(t)) {
        return "**No: a free app needs no Stripe account.** Stripe is only for a paid app, so its sales can reach you. List it as **Free** "
          + "when you sell it: there's no listing fee, and MTRX Horizyn takes nothing from a free app. Set a price later on your private "
          + "manage link, and connect Stripe then.\n\n[Sell your app](/appvault#sell)";
      }
      return `**${conceptsOf(t).has("yesno") || /\b(ok|okay|allowed|fine)\b/.test(t) ? "Yes: list it as a free app" : "List it as a free app"}.** `
        + "You set your own price, and **Free** is one of the choices when you list it: there's no listing fee, and MTRX Horizyn takes nothing from a free app. "
        + "People still get it through AppVault, with a licence key and your support link, and you can set a price later on your private manage link.\n\n"
        + "[Sell your app](/appvault#sell)";
    }
    const lead = /\bwho\b/.test(t) ? "**You do: you set your own price.**"
      : conceptsOf(t).has("yesno") && !/\b(max\w*|min\w*|limit|highest|lowest|cheapest)\b/.test(t) ? "**Yes: you set your own price.**"
        : "**You set your own price.**";
    return `${lead} When you list your app, pick **Free**, **One-time** or **Monthly**.${range ? `${range}${cur ? `, in ${cur.replace(/, ([^,]+)$/, " or $1")}` : ""}.` : ""} `
      + "Change it later on your private manage link (a new price is checked again before it shows).\n\n"
      + `MTRX Horizyn takes ${fee} of each sale, and nothing from a free app. [Sell your app](/appvault#sell)`;
  }
  // "What files can I upload?": appvault.EXTENSIONS and the upload limit (main.pilot_facts).
  const FILES = String(d.appvaultFiles || "").split(/\s+/).filter((x) => /^[a-z0-9.]{2,12}$/.test(x));
  function fileTypesAnswer(ctx) {
    if (!FILES.length) return APPVAULT_EDIT;
    const t = asked(ctx);
    const list = FILES.map((x) => `.${x}`);
    const named = (t.match(/\b(zip|dmg|pkg|exe|msi|apk|appimage|deb|rpm|ipa|jar|aab|msix|tar(\.gz)?)\b/) || [])[0];
    const ok = named && FILES.some((x) => x === named || x.startsWith(`${named}.`));
    const mb = Number(d.appvaultMaxMb) || 0;
    // 1.39.0: the size on its own ("what's the biggest file?", "is 300 MB too big?").
    const size = mb && !named && /\b(big|bigger|biggest|large|larger|largest|huge|size|max\w*|limit|mb|gb|megabytes?|gigabytes?)\b/.test(t) && !/\b(types?|kinds?|formats?|extensions?|which files|what files)\b/.test(t);
    const typed = (t.match(/\b(\d+(?:\.\d+)?) ?(mb|gb|megabytes?|gigabytes?)\b/) || []);
    const typedMb = typed[1] ? Number(typed[1]) * (/^g/.test(typed[2]) ? 1000 : 1) : 0;
    const lead = named && conceptsOf(t).has("yesno") ? (ok ? `**Yes: .${named} is one of the files you can upload.**` : `**No: .${named} isn't one of them.**`)
      : size && typedMb ? (typedMb > mb ? `**That's too big: a file can be up to ${mb} MB.**` : `**That fits: a file can be up to ${mb} MB.**`)
        : size ? `**A file can be up to ${mb} MB.**` : "";
    const upload = `${list.slice(0, -1).join(", ")} or ${list[list.length - 1]}${mb && !size ? `, up to ${mb} MB` : ""}`;
    return `${size && lead ? `${lead} Upload an installer or an archive: ${upload}.` : `${lead ? `${lead} ` : ""}**Upload an installer or an archive:** ${upload}.`} Anything else is refused, whatever it says it is. Instead of a file, or as well, you can give `
      + "a link to your own web app.\n\nYou upload on your private manage link, emailed once you list your app, and each file is checked "
      + "before buyers can get it. [Sell your app](/appvault#sell)";
  }
  // ---------------------------------------------------------------- 1.39.0: more of what people ask
  // Genesis Pro renews by itself until it's cancelled (genesis_pro.checkout's
  // mode "subscription"; the terms: "It renews by itself until it is cancelled").
  function proRenewAnswer(ctx) {
    if (!pro) return "**Genesis Pro isn't on sale right now**, so nothing renews: Genesis is free.\n\n[Start my idea](/genesis#new)";
    const lead = conceptsOf(asked(ctx)).has("yesno") ? "**Yes: Genesis Pro renews by itself**" : "**Genesis Pro renews by itself**";
    return `${lead} at the end of each month (or year, on a yearly plan) until you cancel. Cancel any time with **Manage subscription** `
      + "in Genesis, which opens Stripe's own page: Pro then lasts until the end of the time already paid for, and nothing more is "
      + "taken. Genesis itself stays free.\n\n[Genesis Pro](/genesis#pro)";
  }
  // A Pro refund: no button and no promise; a person makes it through
  // Stripe, and a full refund ends Pro at once (docs/GENESIS-PRO.md, the terms:
  // "If something isn't right, please get in touch").
  function proRefundAnswer() {
    if (!pro) return "**Genesis Pro isn't on sale right now**, so there's nothing to refund: Genesis is free.\n\n[Start my idea](/genesis#new)";
    const write = REACH ? `email us at ${REACH} (the address on the home page)` : "write to us in Orbyt";
    return `**For a Genesis Pro refund, get in touch:** ${write} and say what happened. There's no refund button: a refund is `
      + "made by hand, through Stripe, back to how you paid, and a full refund ends Pro straight away.\n\n"
      + "To stop the next payment, cancel with **Manage subscription** in Genesis: Pro then lasts until the end of the time already "
      + "paid for. Nothing here takes away any right you have by law.\n\n[Genesis Pro](/genesis#pro)";
  }
  // A step ticked by mistake: its tick box works both ways (genesis.js drawProject).
  function untickAnswer(ctx) {
    const lead = conceptsOf(asked(ctx)).has("yesno") ? "**Yes: tap a ticked step again to untick it.**" : "**Tap the ticked step again to untick it.**";
    return `${lead} Open your project: each step's tick box works both ways, so a step ticked by mistake comes straight back. `
      + "Nothing is locked, and your progress updates as you go.\n\nIt all stays in this browser.";
  }
  // Offline: there's no app to install (no service worker); once open, Genesis
  // keeps everything in this browser, and only Ask Genesis, Pro's backup and an
  // AI key's answers go over the internet.
  const OFFLINE = "**Genesis needs the internet to open, then keeps working offline.** Your projects are saved in this browser "
    + "as you go, so you can write and tick steps with no connection, and nothing is lost. Open Genesis while you're online and "
    + "leave the page open.\n\nAsk Genesis" + (pro ? ", Genesis Pro's cloud backup" : "") + " and my answers with an AI key need the "
    + "internet. There's no app to install.";
  const EASY_GENESIS = "**You don't need to be good with computers.** If you can type a few words, you can use Genesis: write your "
    + "idea in three lines (a name, one line about it, and who it's for), then tick off small steps in plain words, one at a time. "
    + "There's no account and nothing to install, and it's free.\n\n"
    + "Not sure where to begin? [Try an example](/genesis#example) to see a plan first, or [start my idea](/genesis#new).";
  const EASY_SITE = "**You don't need to be good with computers.** There's no account to make and nothing to install. "
    + "Genesis turns an idea into small steps in plain words, one at a time, and I answer questions here, like this one.\n\n"
    + "[Start my idea](/genesis#new), free, or [try an example](/genesis#example).";
  // Genesis: as many projects as you like, each its own (genesis-store.js LIMITS.projects).
  const MAX_PROJECTS = (window.GenesisStore && window.GenesisStore.LIMITS && Number(window.GenesisStore.LIMITS.projects)) || 100;
  function genesisManyAnswer(ctx) {
    const t = asked(ctx);
    const only = /\bonly (one|1)\b|\bone (project|idea|plan) at a time\b|\b(limit|max\w*)\b/.test(t);
    const lead = only ? "**No: start as many projects as you like.**"
      : conceptsOf(t).has("yesno") ? "**Yes: start as many projects as you like.**" : "**Start as many projects as you like.**";
    return `${lead} Each idea is its own project, with its own steps and progress, all saved in this browser (up to ${MAX_PROJECTS}). `
      + "Press **Start another idea** under Your projects for each new one, and open any of them from that list to switch between them.\n\n"
      + "[Start my idea](/genesis#new)";
  }
  // Orbyt: "isn't it risky to put my idea out in public?" The showcase's own
  // promise, first: it's public, so share only what you'd show anyone.
  const RISKY = "**It's public, so share only what you're happy for anyone to see.** Listings are public: anyone can see them, "
    + "including people who may copy ideas. Say what it does, who it's for and what you're looking for, and keep anything "
    + "confidential out.\n\n"
    + "- Your email is never shown: people reach you with Contact the builder.\n"
    + "- Your idea stays 100% yours: MTRX Horizyn takes no cut, no equity and no ownership.\n"
    + "- Hide or delete your listing any time with your private manage link.\n\n[Show your project](/orbyt#show)";
  // 1.41.0: who can see it, or showing just one person: the same promise,
  // led by the answer to what was asked.
  function riskyAnswer(ctx) {
    const t = asked(ctx);
    const rest = RISKY.replace(/^\*\*[^*]+\*\* Listings are public: anyone can see them, including people who may copy ideas\./,
      "Anyone can see a listing, including people who may copy ideas, so share only what you're happy for anyone to see.");
    if (CONCEPTS.privateShare.test(t) && !wideSee(t)) {
      return `**Orbyt has no private sharing: listings are public.** ${rest.replace("\n\n[Show your project]",
        "\n\nTo show just one person, send them your plan instead: in Genesis, press **Download** under Your projects and send the file.\n\n[Show your project]")}`;
    }
    if (CONCEPTS.whoSees.test(t) && !CONCEPTS.email.test(t)) {
      const yes = /^(is|are|will|would|can|could)\b/.test(t) && /\b(everyone|anyone|everybody|anybody|public|the world|strangers)\b/.test(t);
      return `${yes ? "**Yes: listings are public on Orbyt.**" : "**Anyone can: listings are public on Orbyt.**"} ${rest}`;
    }
    return RISKY;
  }
  // AppVault's currencies (appvault.CURRENCIES, from main.pilot_facts): the builder picks one per app.
  function currencyAnswer(ctx) {
    const t = asked(ctx);
    const cur = words(d.appvaultCurrencies);
    if (!cur) return APPVAULT_TEXT;
    const all = cur.replace(/, ([^,]+)$/, " or $1");
    const names = cur.split(/,\s*/);
    const asks = names.find((n) => new RegExp(`\\b${n.split(" ").pop().toLowerCase().replace(/s$/, "")}s?\\b`).test(t)
      && (!/dollars/i.test(n) || new RegExp(`\\b${n.split(" ")[0].toLowerCase()}\\b`).test(t)));
    const sells = /\b(sell|selling|seller|charge|list|listing|price (it|my)|my (app|game)|set)\b/.test(t);
    const yesno = conceptsOf(t).has("yesno");
    const lead = asks && yesno ? (sells ? `**Yes: you can set your price in ${asks}.**` : `**Yes, if the builder priced the app in ${asks}.**`) : "";
    const head = `A price on AppVault is in one of ${names.length} currencies: ${all}.`;
    return `${lead ? `${lead} ${head}` : `**${head}**`} The builder picks one `
      + "when they list the app, and buyers pay in it on Stripe's checkout (if your card is in another currency, your bank converts it).\n\n"
      + `MTRX Horizyn takes ${fee} of each sale, whatever the currency. [Browse apps](/appvault#browse)`;
  }
  // What a seller pays: nothing to list, no monthly fee, only the 5% of each
  // sale (appvault.py: application_fee_amount on a sale, nothing else).
  function listFeeAnswer(ctx) {
    const t = asked(ctx);
    const yes = /\bfree to\b/.test(t) && conceptsOf(t).has("yesno");
    const lead = yes ? "**Yes: listing an app is free, and there's no monthly fee.**"
      : conceptsOf(t).has("yesno") ? "**No: listing an app is free, and there's no monthly fee.**" : "**Listing an app is free, and there's no monthly fee.**";
    return `${lead} MTRX Horizyn takes ${fee} of each sale, and nothing else; a free app costs nothing at all. On a paid sale, `
      + "Stripe charges its own card fees too.\n\n[Sell your app](/appvault#sell)";
  }
  // ---------------------------------------------------------------- 1.40.0: more of what people ask
  // Early access: the confirmation email (early_access.py: double opt-in,
  // a link and a Confirm button; unconfirmed sign-ups go after 7 days;
  // signing up again sends a new email) and stopping the emails (every
  // email has a one-click unsubscribe link, and unsubscribing deletes you).
  const EA_CONFIRM = "**It isn't finished until you confirm.** We send an email with a link: open it and press **Confirm**, and "
    + "only then are you on the list.\n\n- Nothing there? Check your spam or junk folder.\n"
    + "- Still nothing? Sign up again with the same address and we'll send a new email. A sign-up that's never confirmed is deleted after 7 days.\n\n"
    + "[Get early access](/#early-access)";
  const UNSUB = "**Yes: every early access email has a one-click unsubscribe link** at the bottom (and your mail app's own "
    + "unsubscribe button works too). Unsubscribing takes you off the list, and your address is deleted.\n\n[Read the privacy page](/privacy)";
  // The Kitchen Safety Bundle: a monthly add-on per location to CyberLogix AI,
  // with OmniArmor.ai Pro for that location included (offers.BUNDLE_PRICE,
  // the /bundle page's own words). Its free trial starts in CyberLogix AI once that's open.
  const bundlePrice = /^\d{1,5}$/.test(String(d.bundlePrice || "")) ? Number(d.bundlePrice) : 0;
  function bundleAnswer(ctx) {
    const t = asked(ctx);
    const cyber = APPS.find((a) => a.key === "cyberlogix");
    const monthly = /\b(month\w*|subscri\w*|one-?off|one time|once|recurring|every month|billed|renew\w*)\b/.test(t);
    const price = bundlePrice ? `It adds $${bundlePrice} a month per location to CyberLogix AI, and OmniArmor.ai Pro for that location is included.`
      : "Ask about bundle pricing in Orbyt.";
    const lead = bundlePrice && monthly ? `**It's monthly, not a one-off: $${bundlePrice} a month per location**, added to CyberLogix AI, with OmniArmor.ai Pro for that location included.`
      : "**The Kitchen Safety Bundle** is CyberLogix AI's fridge and freezer alarms and OmniArmor.ai's inspection checklists together: "
        + `CyberLogix AI fills in OmniArmor.ai's temperature checks for you, every day. ${price}`;
    const trial = cyber && cyber.open ? "The free trial starts in CyberLogix AI." : "The free trial opens soon, while CyberLogix AI is still in development.";
    return `${lead}\n\nIt's for restaurants, cafés, pharmacies and school kitchens. ${trial}\n\n[See the Kitchen Safety Bundle](/bundle)`;
  }
  // Orbyt: someone asking for bank details, passwords or money (the words of
  // the builder's own email: showcase.relay_email).
  const SCAM = "**No: never send bank details, passwords or money because of a message.** MTRX Horizyn won't ask for them, and no money "
    + "moves through Orbyt. Messages from Contact the builder come with the sender's own email address, and MTRX Horizyn doesn't check "
    + "who they are.\n\nThe email each message comes in says the same: be careful with anyone who asks for money, passwords or ID, and get "
    + "proper advice before agreeing anything. You can turn messages off any time with your private manage link."
    + (REACH ? ` Worried about one? Email us at ${REACH}.` : "");
  // A display name on a listing (the form's "Your display name"): any name.
  // 1.40.0: its lead follows the question. Whether a real name is needed or
  // shown ("do I have to use my real name?", "is my real name shown?") is a
  // No; asking leave ("can I use a nickname?", "is a pen name OK?") a Yes.
  const NICK_REST = "the name you type in \"Your display name\" on the form, and it doesn't have to be your real name. Your email is "
    + "never shown: people reach you with Contact the builder.\n\n[Show your project](/orbyt#show)";
  const NICK_SHOWN = /\b((is|are|will|would|does|do) (my|your) (real|actual|full|legal|own|proper) names? (be )?(shown|visible|public|displayed|on (it|the listing|show|display))|(will|would|does|do|can) (people|investors|anyone|everyone|everybody|they|it|orbyt|the listing|strangers) (\w+ )?(see|show|display) my (real|actual|full|legal|own|proper) name)\b/;
  const NICK_MUST = /\b(have to|has to|must|need to|needs to|required?|requirement|compulsory|mandatory|obligatory|(do|does|will) (you|they|orbyt|it|i) need|need (my|a|your|the) (real|actual|full|legal|own|proper)|insist|forced to)\b/;
  const NICK_MAY = /\b(can|could|may|might|allowed|ok|okay|alright|all right|fine|possible|let me|permitted)\b/;
  function nicknameAnswer(ctx) {
    const t = asked(ctx);
    if (NICK_SHOWN.test(t)) return `**No: only your display name is shown**, ${NICK_REST}`;
    if (NICK_MUST.test(t)) return `**No: it doesn't have to be your real name.** The listing shows your display name, ${NICK_REST}`;
    if (NICK_MAY.test(t)) return `**Yes: the listing shows your display name**, ${NICK_REST}`;
    return `**The listing shows your display name**, ${NICK_REST}`;
  }
  // A lost Orbyt manage link: there's no resend for a listing (showcase.py
  // emails it with every message about the listing).
  const LOST_LINK = "**Search your inbox for \"Orbyt\":** every email about your listing (when you sent it, and when it went public) has "
    + "your private manage link. There's no button to send it again."
    + (REACH ? ` Can't find any of them? Email us at ${REACH} from the address you used, with your listing's name.` : "")
    + "\n\nKeep the link to yourself: anyone with it can change your listing.";
  // AppVault: new versions (My AppVault downloads the newest approved file
  // while the licence is good: appvault.me, _current_version).
  // 1.40.0: "do I get them free?" is a Yes; "do they cost extra?" a No.
  function updatesAnswer(ctx) {
    const t = asked(ctx);
    const yes = /\b(free|included|for nothing|automatic\w*|get (the )?(new|newer|latest|updates?))\b/.test(t) && !/\b(cost\w*|pay\w*|charge\w*|extra|money|price\w*|again|twice|fee)\b/.test(t);
    const ask = conceptsOf(t).has("yesno") || /\b(do|does|will|would|can|could|is|are) (i|we|you|they|buyers?|it|updates?|new versions?)\b/.test(t);
    const lead = !ask ? "**New versions don't cost extra.**" : yes ? "**Yes: new versions are free.**" : "**No: new versions don't cost extra.**";
    return `${lead}${UPDATES}`;
  }
  const UPDATES = " My AppVault always has the newest approved version of each app you have: "
    + "download it again there whenever the builder adds one (each new file is checked first). A monthly app's downloads last while "
    + "you subscribe; a one-time purchase keeps them while its licence is good.\n\n[Send me my link again](/appvault#mine)";
  // Sharing an app: each purchase has its own key, and the builder's app can
  // check keys (appvault.licence, POST /api/appvault/licence).
  const KEY_SHARE = "**Each purchase gets its own licence key**, so a copy passed around comes without a key of its own. Your app can ask "
    + "AppVault whether a key is good (valid, one-time or monthly, and until when) with the licence check, and a refunded or ended key "
    + "stops working. AppVault can't stop a file being passed on, so check the key in your app if that matters.\n\n"
    + "[For builders: checking a licence key](/appvault#licence-api)";
  // "Am I too old?" with no age, on every page: a No.
  function tooOldAnswer(ctx) {
    // With an age ("am I too old at 75?"): the page's own age answer, which says No to "too old".
    if (typedAge(ctx)) return path === "/orbyt" ? ageAnswer(ctx) : path === "/appvault" ? appvaultAgeAnswer(ctx) : homeAgeAnswer(ctx);
    if (path === "/orbyt") return "**No: there's no upper age limit.** Showing a project is for 18 and over, at any age after that. "
      + "Your idea stays 100% yours.\n\n[Show your project](/orbyt#show)";
    if (path === "/appvault") return "**No: there's no upper age limit.** Sellers must be 18 or over; buyers 18 or over, or with a parent or guardian's "
      + "permission.\n\n[Browse apps](/appvault#browse)";
    return "**No: nobody is too old for this.** Anyone can use this site, at any age, with no account to make, and Genesis "
      + "breaks an idea into small steps you tick off one at a time.\n\n[Start my idea](/genesis#new)";
  }
  const TOO_OLD = /\btoo old\b/;
  // ---------------------------------------------------------------- 1.41.0: answers for things people asked in new words
  // Genesis has no live sync (genesis-store.js keeps each plan in its own
  // browser); a file is how a plan moves.
  const NO_SYNC_REST = " Each plan lives in the browser it was made in. To work on it together, take turns: press Download under "
    + "Your projects and send the file, and the other person presses **Import** to open it. Send the newest file back each time, so you "
    + "both have the latest.\n\nNothing is sent anywhere unless you send the file yourself.";
  function noSyncAnswer(ctx) {
    const live = /\b(same time|simultaneous\w*|real[- ]?time|live|syncs?|syncing|synced|both (of us )?(edit|work|change|update|type))\b/.test(asked(ctx));
    return live ? `**No: Genesis has no live sync, so two people can't edit one plan at the same time.**${NO_SYNC_REST}`
      : `**Genesis has no live sync: two people take turns, with a file.**${NO_SYNC_REST}`;
  }
  // Genesis Pro's price, monthly and (when the page offers it) yearly, as the page shows them.
  function proPriceAnswer() {
    if (!pro) return "**There's no Genesis Pro to buy right now:** Genesis is free, every project, step and spark.\n\n[Start my idea](/genesis#new)";
    const month = proPrice ? `${proPrice} a month` : "a monthly price (shown before you pay)";
    const months = proMonthsFree ? ` (${proMonthsFree} month${proMonthsFree === 1 ? "" : "s"} free)` : "";
    const year = !proYearly ? "; there's no yearly plan right now"
      : proYear ? `, or ${proYear} a year${months}` : ", or yearly (the page shows the yearly price before you pay)";
    return `**Genesis Pro is ${month}${year}.** It's optional: Genesis itself is free. A grown-up pays, and you can cancel any time.\n\n`
      + "[See Genesis Pro](/genesis#pro)";
  }
  // Orbyt and AppVault aren't a choice: a project can be shown while it's
  // built and sold once it's finished.
  const BOTH = "**You can do both, you don't have to pick one.** Show it on Orbyt while you build it (free, for investors, partners "
    + `and feedback), and once it's a finished app, sell it on AppVault${FEE ? ` (MTRX Horizyn takes ${FEE}% of each sale)` : ""}. In your `
    + "Genesis project, **Show it on Orbyt** and **Built it? Sell it on AppVault** each fill in their form from it.\n\nYour idea stays "
    + "100% yours either way. [Start my idea](/genesis#new)";
  // AppVault is for finished apps (its page: "List a finished app you made").
  const FINISHED_ONLY = "**AppVault is for finished apps only, not betas or half-built ones.** List an app once it works and it's yours "
    + "to sell; each new listing and file is checked before buyers see it. Still building it? Show it on [Orbyt](/orbyt), free: any "
    + "stage is welcome there.\n\n[Sell your app](/appvault#sell)";
  // The Kitchen Safety Bundle has no terms yet (offers.py: a price only).
  function bundleTermsAnswer() {
    const cyber = APPS.find((a) => a.key === "cyberlogix");
    const price = bundlePrice ? ` The price is $${bundlePrice} a month per location, added to CyberLogix AI.` : "";
    const open = cyber && cyber.open ? "Ask us before you start the trial." : "It isn't open yet.";
    return `**Its terms aren't set yet:** this site doesn't say whether there's a contract or whether you can stop any time. ${open}${price}`
      + " Ask in Orbyt and we'll tell you before you sign up for anything.\n\n[See the Kitchen Safety Bundle](/bundle)";
  }
  // Early access costs nothing (early_access.py: an email address only).
  const EA_FREE = "**Joining early access is free**, and it never commits you to paying for anything. You pick the apps and leave your "
    + "email; we email you the day each one opens, and you decide then. Every email has a one-click unsubscribe link."
    + (early ? "\n\n[Get early access](/#early-access)" : "");
  // Orbyt's Looking for filter (vortex.html, shown once there are projects).
  const LOOK_FILTER = "**Use the Looking for filter** above the projects: choose **Investors** to see only projects looking for "
    + "investment (or a co-founder, partners or feedback), and **Stage** to narrow it further. Then use **Contact the builder** on any "
    + "listing. The filters show once there are projects to sort.\n\n[See the projects](/orbyt#projects)";
  // Moving on before every step is ticked (nothing in Genesis is locked).
  const MOVE_ON = "**Move on when it feels right.** Nothing is locked: open any stage or step, tick what's done, and come back to "
    + "the rest later. You can also hide any step that doesn't fit your idea, with its **Hide** button.\n\nIt all stays in this browser.";
  const list = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  // Which phones or computers MTRX Horizyn's apps come to: none is out yet.
  function platformsAnswer() {
    const open = APPS.filter((a) => a.open);
    const coming = APPS.filter((a) => !a.open);
    const site = "Genesis, Orbyt and AppVault work today in any up-to-date browser, on a phone, tablet or computer, with nothing to install.";
    if (!coming.length) return `**${list(open.map((a) => words(a.name)))} ${open.length === 1 ? "is" : "are"} open now:** each one's page says where it runs. ${site}\n\n[See all the apps](/#apps)`;
    const which = coming.length === APPS.length ? "none of MTRX Horizyn's apps is out yet (all are still in development)"
      : `${list(coming.map((a) => words(a.name)))} ${coming.length === 1 ? "is" : "are"} still in development`;
    return `**Not yet: ${which}**, so they aren't on iPhone, Android or computers yet, and this site doesn't say which they'll come to first.`
      + `${early ? " [Get early access](/#early-access) to hear the day each one opens." : ""}\n\n${site}`;
  }
  // A new computer on AppVault: My AppVault has every purchase to download again.
  const REINSTALL = "**Open your private My AppVault link on the new computer:** it lists every app you bought or got free, to "
    + "download again (the newest approved version), with each licence key. Can't find the link? Use Send me my link again on AppVault "
    + "with the email you bought with.\n\n[Send me my link again](/appvault#mine)";
  // Orbyt costs a visitor nothing (no accounts; Contact the builder is free).
  const BROWSE_FREE = "**No: Orbyt is free for anyone browsing, investors included.** Looking at projects and using Contact the builder "
    + `cost nothing, and there's no account. Any deal is between you and the builder.\n\n${PITCH_FREE}\n\n[See the projects](/orbyt#projects)`;
  // "Write me a pitch": what a good one line says, and where Genesis asks for it.
  const PITCH_HELP = "**A good one-line pitch says what it does and who it's for**, in under 140 characters, for example: "
    + "\"Reminds you to water your plants, and tells you how much\", for people who keep forgetting their houseplants. Pilot doesn't "
    + "write it for you, but Genesis asks for exactly that when you start an idea (a name, a one-line pitch and who it's for), and you "
    + "can change it any time.\n\n[Start my idea](/genesis#new)";
  // 1.42.0: answers the reviewers' new questions needed, in the site's own words.
  // RankUp's pocket money record (the home page's RankUp screens).
  function pocketAnswer() {
    const r = APPS.find((a) => a.key === "rankup");
    const state = r && r.open ? "It's open now." : "It's still in development.";
    return "**RankUp keeps a pocket money record:** a grown-up sets the chores, the child taps Done (with a photo as proof), "
      + "a grown-up approves it, and the Kids screen shows what each child is owed. "
      + `${state}${early && !(r && r.open) ? " [Get early access](/#early-access) to hear the day it opens." : ""}\n\n[What RankUp does](${LEARN.rankup})`;
  }
  // Any idea, not only apps (genesis-store.js: "for anyone launching an app or a small business").
  const ANY_IDEA = "**Any idea, not only apps:** a small business, a club, a stall, an event or a service works too. Genesis's steps are "
    + "plain jobs anyone launching something does (talk to 5 people it's for, decide the price, pick a launch day): **hide** the ones "
    + "that don't fit yours, and **add your own**.\n\n[Start my idea](/genesis#new), free.";
  // Nothing to install: Genesis is a web page.
  const NO_INSTALL = "**No: there's nothing to install.** Genesis works in any up-to-date browser, on a phone, tablet, laptop or "
    + "Chromebook, with no account. Your projects are saved in that browser. It needs the internet to open, then keeps working offline."
    + "\n\n[Start my idea](/genesis#new), free.";
  // A class: truthfully, no class or teacher view.
  const CLASS_USE = "**Yes, a class can use Genesis, but there's no class or teacher view.** Each student opens it in their own "
    + "browser: it's free, with no accounts, and their projects stay on that device (on a shared computer, in that browser). You "
    + "can't see their plans from yours: they press **Download** under Your projects and send you the file, and you open it with "
    + "**Import**. Showing a project on Orbyt is for 18 and over, so a teacher or parent publishes one for a younger student."
    + "\n\n[Start my idea](/genesis#new)";
  // Spark, the stage.
  const SPARK_STAGE = "**Spark is the first stage of every project: the idea, and a name that's yours.** Its 3 steps: pick a name "
    + "and check nobody else uses it, say the problem it solves in one sentence, and talk to 5 people it's for. Then Plan, Build and "
    + "Launch. (A spark is also Genesis's small question of the day.)\n\n[Start my idea](/genesis#new)";
  // Genesis, Orbyt and AppVault: which does what.
  const THREE_TOOLS = "**Three tools, one after the other:**\n\n"
    + "- **Genesis** turns your idea into a plan, step by step, free.\n"
    + "- **Orbyt** is where you show your project to investors and partners, free.\n"
    + "- **AppVault** is where builders sell finished apps, and you buy them (MTRX Horizyn takes " + fee + " of a sale).\n\n"
    + "[Start my idea](/genesis#new)";
  // AppVault: each app says where it runs (appvault.PLATFORMS).
  const AV_PLATFORMS = "**Each app lists its platforms** on its card: Web, Windows, Mac, Linux, Android, or iPhone and iPad. Use the "
    + "platform filter above the apps to see only the ones for your device. A Samsung or other Android phone runs apps marked "
    + "Android, and a web app runs in any phone's browser.\n\n[Browse apps](/appvault#browse)";
  // AppVault, the buyer's side of the money (the builder is the seller).
  const CHECKOUT = "**When you pay for an app, the money goes to the builder who made it.** You pay by card on Stripe's own checkout "
    + `page; the builder, who's the seller, gets the money in their own Stripe account, and MTRX Horizyn takes ${fee} of the sale. `
    + "Your card details never reach MTRX Horizyn. You get the app, its licence key and your private My AppVault link."
    + "\n\n[Browse apps](/appvault#browse)";
  // 1.42.1 (round-21 review): is the 5% added on top of the price? No: it
  // comes out of the price (appvault.py: the application fee is taken from
  // the sale), so a buyer pays the price shown.
  const FEE_WORD = "(\\b5 ?%|\\b(5 ?percent|five ?percent|5 per ?cent|five per ?cent|fees?|cut|commission|percent\\w*|charges?)\\b)";
  const ON_TOP = "\\b(on top|added|add(ed)? (on|to)|extra|more than (the )?(listed |shown |advertised )?price|plus|in addition|surcharge|at (the )?checkout)\\b";
  const FEE_ON_TOP_ASK = new RegExp(`${FEE_WORD}.*${ON_TOP}|${ON_TOP}.*${FEE_WORD}`);
  function feeOnTopAnswer(ctx) {
    const t = asked(ctx);
    const seller = perspectiveOf(t) === "seller";
    const lead = seller ? "**No: buyers pay the price you set.**" : "**No: you pay the listed price.**";
    // Asked as a choice ("taken from it or added on top?"): no No in front.
    const said = eitherOr(t) ? unled(lead) : lead;
    return seller
      ? `${said} MTRX Horizyn's ${fee} comes out of that price, never on top of it, and you keep the rest, minus Stripe's card fees.`
        + "\n\n[Sell your app](/appvault#sell)"
      : `${said} MTRX Horizyn's ${fee} comes out of that price, from the builder's share, never on top of it; Stripe's card fees `
        + "come out of the builder's share too. You pay by card on Stripe's own checkout page, and the rest goes to the builder."
        + "\n\n[Browse apps](/appvault#browse)";
  }
  // 1.42.1 (round-21 review): sharing a key, for a buyer: written to the
  // buyer (each purchase has its own key; keep yours to yourself). The
  // builder's side (KEY_SHARE) for a seller.
  const KEY_SELLER = /\b(my (app|game|software|program|tool)s?|my buyers|my customers|(stop|stops|prevent\w*) (people|someone|anyone|buyers?|them|customers?)|licen[cs]e check|check (the |a )?keys?)\b/;
  function keyShareAnswer(ctx) {
    const t = asked(ctx);
    if (perspectiveOf(t) === "seller" || KEY_SELLER.test(t)) return KEY_SHARE;
    const must = /\b(have to|has to|need to|needs to|must|got to|do (we|i) need)\b/.test(t);
    // ("I'm a buyer, can I share my key?": the question after who's asking.)
    const yesno = conceptsOf(t.replace(/^((as|i'?m|im|i am) (a |the |just a )?\w+),? /, "")).has("yesno") && !must;
    const lead = must ? "**Yes: each purchase has its own licence key, so each person needs their own copy.**"
      : yesno ? "**No: each purchase has its own licence key, so please don't share yours.**"
        : "**Each purchase has its own licence key, so please don't share yours.**";
    return `${lead} Your key is for your copy. Someone else who wants the app gets their own (bought, or free if the app is free), `
      + "and it comes with its own key. The builder's app can check whether a key is good. If your key has got out, make a new one in "
      + "My AppVault: the old one stops working.\n\n[Send me my link again](/appvault#mine)";
  }
  const MY_VAULT = "**Open your private My AppVault link:** My AppVault is your private link to everything you got here. It lists every "
    + "app you bought or got free, each with its download or link and its licence key, and your monthly ones to cancel. We email it with "
    + "each purchase. Can't find it? Use Send me my link again with the email you bought with.\n\n[Send me my link again](/appvault#mine)";
  // A company's own figures: none are published.
  const FIGURES = "**I don't know, and there are no figures to share.** This site doesn't publish MTRX Horizyn's revenue, profits, "
    + "users or valuation. To talk about investing in MTRX Horizyn, use Investors on Orbyt.\n\n[Investors](/orbyt#invest)";
  const NO_JOIN = "**No account, and nothing to join:** Genesis, Orbyt and AppVault are open to everyone now, and looking around needs no "
    + "email. Early access is only for hearing the day each of MTRX Horizyn's apps opens (CyberLogix AI, OmniArmor.ai and RankUp), and joining it is free."
    + "\n\n[Start my idea](/genesis#new)";
  const MORE = {
    noJoin: () => NO_JOIN,
    pocket: pocketAnswer,
    anyIdea: () => ANY_IDEA,
    noInstall: () => NO_INSTALL,
    classUse: () => CLASS_USE,
    sparkStage: () => SPARK_STAGE,
    threeTools: () => THREE_TOOLS,
    avPlatforms: () => AV_PLATFORMS,
    checkout: () => CHECKOUT,
    feeOnTop: feeOnTopAnswer,
    myVault: () => MY_VAULT,
    figures: () => FIGURES,
    remove: removeAnswer,
    many: (ctx) => (path === "/genesis" ? genesisManyAnswer(ctx) : manyAnswer(ctx)),
    // 1.39.0
    proRenew: proRenewAnswer,
    proRefund: proRefundAnswer,
    untick: untickAnswer,
    offline: () => OFFLINE,
    easy: () => (path === "/genesis" ? EASY_GENESIS : EASY_SITE),
    risky: riskyAnswer,
    currency: currencyAnswer,
    listFee: listFeeAnswer,
    noPay: noPayAnswer,
    notGenesisOk: notGenesisOkAnswer,
    tips: () => TIPS,
    support: () => SUPPORT,
    setPrice: setPriceAnswer,
    fileTypes: fileTypesAnswer,
    appPrice: appPriceAnswer,
    proCancel: proCancelAnswer,
    notGenesis: notGenesisAnswer,
    hide: () => ORBYT_HIDE,
    stage: stageAnswer,
    payWith: payWithAnswer,
    keep: keepAnswer,
    sales: () => SEE_SALES,
    promise: () => PROMISE,
    reviewAbout: () => REVIEW,
    howMany: () => (path === "/orbyt" ? HOW_MANY : path === "/appvault" ? VAULT_SALES : SITE_COUNT),
    summary: () => (SUMMARIES[path] ? SUMMARIES[path]() : null),
    orbytText: () => ORBYT_TEXT,
    orbytName: () => ORBYT_TEXT,
    projects: projectsAnswer,
    form: () => FORM_CHOOSER,
    // Each page's own suggestions, answered by name.
    fit: fitAnswer,
    apps: readyAnswer,
    // 1.40.0
    eaConfirm: () => EA_CONFIRM,
    build: () => BUILD,
    // 1.42.1: its Yes only for a yes-or-no question ("where's the off switch" gets none).
    unsub: (ctx) => (conceptsOf(asked(ctx)).has("yesno") ? UNSUB : unled(UNSUB)),
    bundle: bundleAnswer,
    // 1.40.0: "should I be worried?", "is it a scam?" aren't a No.
    scam: (ctx) => (/\b(worr\w*|concern\w*|careful|suspicious|scam\w*|dodgy|fishy|red flags?|warning signs?|fake|sus|shady)\b/.test(asked(ctx))
      ? SCAM.replace("**No: never send", "**Be careful: never send") : SCAM),
    nickname: nicknameAnswer,
    lostLink: () => LOST_LINK,
    updates: updatesAnswer,
    keyShare: keyShareAnswer,
    tooOld: tooOldAnswer,
    // 1.41.0
    noSync: noSyncAnswer,
    proPrice: proPriceAnswer,
    both: () => BOTH,
    finishedOnly: () => FINISHED_ONLY,
    bundleTerms: bundleTermsAnswer,
    eaFree: () => EA_FREE,
    lookFilter: () => LOOK_FILTER,
    // 1.42.1: "am I supposed to finish Spark before Plan?" and "is Build locked?" are asked as a requirement too.
    moveOn: (ctx) => (/\b(supposed|meant|expected) to\b|^(is|are|does|do|will)\b.*\b(locked|lock)\b/.test(asked(ctx)) ? `**No: m${MOVE_ON.slice(3)}` : MOVE_ON),
    platforms: platformsAnswer,
    reinstall: () => REINSTALL,
    browseFree: () => BROWSE_FREE,
    pitchHelp: () => PITCH_HELP,
  };
  // ---------------------------------------------------------------- 1.39.0: names that aren't this site's topics
  // A question often names a thing this site doesn't know: an app from an
  // AppVault listing ("stop paying for Shift Swap"), a project ("my Paw Board
  // project"), anything in quotes. Such a name is the question's object, not
  // its subject, so it's read as one placeholder word, NAME, that neither
  // blocks a match nor makes one: it only stands in. A name is
  //  - anything in quotes ("Garden Buddy", 'Snack Swap');
  //  - a run of Capitalised Words with one this site doesn't know (known words
  //    at either end stay: "Can Budget Buddy" keeps "Can"); one word on its own
  //    only away from the start of a sentence;
  //  - lower-case unknown words (up to three) right after "for", "of", "on",
  //    "called" or "named", or after "subscription to", up to the end or a known word.
  // Well-known other services (OUTSIDE) are never a name here: "How do I cancel
  // my Netflix subscription?" is still about something else. offTopic: a
  // name with nothing of this site's own beside it is still another subject.
  const NAME = "xname";
  const OUTSIDE = new Set(("netflix spotify amazon apple google facebook instagram tiktok youtube uber roblox minecraft fortnite "
    + "iphone ipad android windows microsoft steam xbox playstation nintendo twitter whatsapp snapchat disney tesla bitcoin "
    + "ebay etsy shopify chatgpt openai siri alexa telegram discord linkedin zoom gmail outlook hotmail").split(" "));
  // A word this site reads: one it knows, a chat spelling, or a slip of one of its words.
  const readable = (w) => w.length < 3 || /\d/.test(w) || Boolean(SHORT[w]) || knownWord(w) || mendWord(w) !== w || looseOne(w) !== w;
  const nameWord = (w) => !readable(w) && !OUTSIDE.has(w);
  const THING_BEFORE = /\b(apps?|games?|tools?|subscriptions?|payments?|paying|charges?|charging( me)?|charged( me)?|billing( me)?|billed( me)?|licen[cs]es?|keys?|refunds?|listings?|projects?|downloads?|purchases?|orders?|monthly|plans?|page|versions?|price|updates?|files?|support|builder|seller)\b(\s+\S+){0,2}\s*$/;
  // 1.40.0: on AppVault and Orbyt, the names of the apps or projects on the
  // page (each card's name), read once: typed in any case, each is a name.
  let pageNames = null;
  function listedNames() {
    if (pageNames) return pageNames;
    pageNames = [];
    if ((path === "/appvault" || path === "/orbyt") && typeof document.querySelectorAll === "function") {
      try {
        for (const el of document.querySelectorAll(".sc-card .sc-name")) {
          const n = String(el.textContent || "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
          if (n.length >= 3 && n.length <= 48 && !pageNames.includes(n)) pageNames.push(n);
        }
      } catch (_) { pageNames = []; }
    }
    return pageNames;
  }
  // 1.42.0: does the question name one of this page's apps or projects?
  const namedHere = (raw) => {
    const low = String(raw || "").toLowerCase().replace(/[’]/g, "'");
    return listedNames().some((n) => new RegExp(`(^|[^a-z0-9])${escapeRe(n).replace(/ /g, "\\s+")}(?![a-z0-9])`).test(low));
  };
  const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function deName(raw) {
    let s = String(raw || "").replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
    for (const n of listedNames()) s = s.replace(new RegExp(`(^|[^A-Za-z0-9])${escapeRe(n).replace(/ /g, "\\s+")}(?![A-Za-z0-9])`, "gi"), `$1 ${NAME} `);
    // 1.42.0: one plain word in quotes is that word ("another 'free' tool").
    const quoted = (word, keep) => (/^[a-z]+$/i.test(word) && readable(word.toLowerCase()) ? keep : null);
    s = s.replace(/["“”]([^"“”]{1,48})["“”]/g, (all, w) => quoted(w, ` ${w} `) || ` ${NAME} `)
      .replace(/(^|\s)'([^'\s][^']{0,46})'(?=[\s,.?!;:]|$)/g, (all, pre, w) => quoted(w, `${pre}${w}`) || `${pre}${NAME}`);
    s = s.replace(/\b[A-Z][A-Za-z0-9]*(?:\s+[A-Z][A-Za-z0-9]*)*/g, (run, at, all) => {
      const toks = run.split(" ");
      const plain = toks.map((x) => x.toLowerCase());
      let a = 0;
      let b = toks.length;
      while (a < b && !nameWord(plain[a])) a += 1;
      while (b > a && !nameWord(plain[b - 1])) b -= 1;
      if (a >= b) return run;
      const start = at === 0 || /[.!?]\s*$/.test(all.slice(0, at));
      // One capitalised word at the start of a sentence is just how sentences start.
      if (start && a === 0 && toks.length === 1) return run;
      return [...toks.slice(0, a), NAME, ...toks.slice(b)].join(" ");
    });
    s = s.toLowerCase();
    s = s.replace(/\b(for|of|on|called|named|subscription to|subscribed to)( the| my| a| an| this| that)? ((?:[a-z][a-z0-9']*)(?: [a-z][a-z0-9']*){0,2})(?=$|[\s,.?!;:])/g, (all, prep, det, run, at, whole) => {
      // Only a thing of this site's is named so: an app, a payment, a key, a listing...
      if (!/^(called|named|subscri)/.test(prep) && !THING_BEFORE.test(whole.slice(Math.max(0, at - 40), at))) return all;
      const toks = run.split(" ");
      let n = 0;
      while (n < toks.length && nameWord(toks[n].replace(/'s$/, ""))) n += 1;
      if (!n) return all;
      return `${prep}${det || ""} ${NAME}${n < toks.length ? ` ${toks.slice(n).join(" ")}` : ""}`;
    });
    // 1.40.0: two or three words after "bought", "cancel", "whoever made",
    // "the builder of" and the like, or between "my" and "subscription",
    // with one this site doesn't know and none of its own topic words: a
    // name in lower case ("cancel shift swap", "whoever made kettle club",
    // "my word ladder subscription").
    s = s.replace(/\b(bought|buy|buying|purchased|cancel|cancell?ing|stop paying for|unsubscribe from|refund( for)?|whoever (made|built|created|makes)|who (made|built|created|makes)|(builder|creator|maker|developer|dev|owner|seller|author) of|(person|people|guy|girl|team|owner|founder|creator|folks|brains) behind|made|built|created)( the| my| a| an| this| that)? (?<run>(?:[a-z][a-z0-9']*)(?: [a-z][a-z0-9']*){1,2})(?=$|[\s,.?!;:])/g, (...args) => {
      const all = args[0];
      const { run } = args[args.length - 1];
      const lead = all.slice(0, all.length - run.length);
      const toks = run.split(" ");
      for (let k = Math.min(3, toks.length); k >= 2; k -= 1) {
        const part = toks.slice(0, k);
        if (part.every((w) => nameable(w.replace(/'s$/, ""))) && part.some((w) => nameWord(w.replace(/'s$/, "")))) {
          return `${lead}${NAME}${k < toks.length ? ` ${toks.slice(k).join(" ")}` : ""}`;
        }
      }
      return all;
    });
    s = s.replace(/\bmy ((?:[a-z][a-z0-9']* ){1,3})(subscription|subscriptions|licen[cs]e|key|download|purchase|order|app|game)\b/g, (all, run, thing) => {
      const toks = run.trim().split(" ");
      return toks.length >= 1 && toks.every((w) => nameable(w)) && toks.some((w) => nameWord(w)) ? `my ${NAME} ${thing}` : all;
    });
    return s.replace(new RegExp(`\\b${NAME}( ${NAME})+\\b`, "g"), NAME).replace(/\s+/g, " ").trim();
  }
  // Words that can be part of a name: not this site's topic words, and not
  // the little words of a sentence ("before", "last", "it").
  const NOT_NAME = new Set(("a an the my your our their his her its it this that these those i me we you he she they them and or but so to "
    + "of for on in at by with from up out off before after last next week weeks month months year years day days today yesterday "
    + "tomorrow ago now then again too also please because when if is are was were be been do does did have has had will would can "
    + "could should how what why where which who just still already yet soon later early "
    + "need needs needed require requires required").split(" "));
  const TOPIC_WORDS = /^(apps?|games?|subscriptions?|monthly|plans?|projects?|listings?|keys?|licen[cs]es?|pro|genesis|orbyt|appvault|refunds?|payments?|accounts?|e-?mails?|links?|versions?|updates?|downloads?|ideas?|steps?|sparks?|price|money|fee|cut|investors?|builders?|sellers?|site|website|page|rankup|cyberlogix|omniarmor|mtrx|horizyn|thing|stuff|one|something|anything|everything|mistake|accident)$/;
  const nameable = (w) => Boolean(w) && !NOT_NAME.has(w) && !TOPIC_WORDS.test(w) && !OUTSIDE.has(w);
  // Typed words made plain: names first (above), then lower case, one space, "’" as "'", slips mended.
  const plainText = (t) => mended(deName(t));
  // The page's topics, each with its answer and how much its own words count.
  const topicList = () => (TOPICS[path] || []).map(([id, test, answer, broad], i) => ({ id, test, answer, weight: broad ? 2 : 5, order: i }));
  function rawAnswerFor(id) {
    if (MORE[id] && !(id === "keep" && path !== "/appvault")) return MORE[id];
    const hit = (TOPICS[path] || []).find(([tid]) => tid === id);
    return hit ? hit[2] : null;
  }
  // 1.41.0: a fixed Yes or No follows the question, for every answer, not
  // only the ones written for it (1.40.0). A requirement question ("must I
  // finish every step?", "do I have to pay again?") is never answered with a
  // Yes unless the answer is about something that IS required (an
  // AppVault app being finished, a Stripe account to sell, being 18 to show);
  // and the answers that say a thing isn't required open with that No.
  // Asking leave ("may I move on?", "can I join for free?") gets their Yes.
  const REQUIRE_Q = /\b(have to|has to|having to|must|need to|needs to|got to|gotta|required?|requirement|compulsory|mandatory|obligatory|necessary|obliged|forced to|do i need|does it need|insist)\b/;
  const MAY_Q = /^((so|and|but|ok|okay|hey|hi),? )?(can|could|may|am i allowed|are we allowed|is it ok(ay)?|is it alright|is it fine)\b/;
  const NOT_NEEDED = { moveOn: true, eaFree: true, proVs: false };
  const NEEDED = new Set(["finishedOnly", "paid", "age", "avAge", "sell", "sellSteps"]);
  const PROPER = /^(Genesis|Orbyt|AppVault|MTRX|Stripe|Pilot|RankUp|CyberLogix|OmniArmor|I|My AppVault)\b/;
  // 1.42.0: in general, from the answer's own words: a requirement to pay,
  // buy, join, sign up, install or give an email ("do I have to pay for Pro
  // to use Genesis?", "do I have to buy a Pitch Review?") is a No when the
  // answer says that thing is optional, free or not needed. And a question
  // asking how, where, what, who or why ("how do I email my plan to my
  // dad?") is never answered Yes or No.
  const REQUIRE_WHAT = /\b(pay|paying|buy|buying|purchase|subscribe|upgrade|get pro|join|joining|sign ?up|register|install\w*|download\w*|give (you |u )?(my )?e-?mail|connect|make an account|create an account|log ?in)\b/;
  const OPTIONAL = /\boptional\b|\bnothing to (pay|install|join)\b|\bno account\b|\bisn'?t (needed|required)\b|\b(don'?t|doesn'?t) (have|need) to\b|\bnever (required|needed|commits)\b|\b(is|are|it'?s|stays?) free\b|\bfree to\b|\bcosts? nothing\b/;
  const WH_Q = /^((so|and|but|ok|okay|hey|hi|um|right|then|also|quick question),? )?(how|where|when|what|what's|whats|which|who|who's|whose|why)\b/;
  function polar(id, text, q) {
    if (typeof text !== "string" || !q) return text;
    const bold = text.startsWith("**");
    // A plain opening ("A **Pitch Review** is optional..."): its No goes in front.
    if (!bold) {
      if (REQUIRE_Q.test(q) && !WH_Q.test(q) && REQUIRE_WHAT.test(q) && !NEEDED.has(id) && OPTIONAL.test(text.split("\n\n")[0])) return `**No:** ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
      return text;
    }
    const lead = /^\*\*(Yes|No)\b/.exec(text);
    const lower = (rest) => (PROPER.test(rest) ? rest : rest.charAt(0).toLowerCase() + rest.slice(1));
    if (WH_Q.test(q)) return unled(text);
    if (REQUIRE_Q.test(q)) {
      if (!lead && id in NOT_NEEDED) return `**No: ${lower(text.slice(2))}`;
      if (lead && lead[1] === "Yes" && !NEEDED.has(id)) return unled(text);
      if (!lead && !NEEDED.has(id) && REQUIRE_WHAT.test(q) && OPTIONAL.test(text.split("\n\n")[0])) return `**No: ${lower(text.slice(2))}`;
      return text;
    }
    if (MAY_Q.test(q) && !lead && NOT_NEEDED[id]) return `**Yes: ${lower(text.slice(2))}`;
    return text;
  }
  const POLAR = new Map();
  function answerFor(id) {
    const raw = rawAnswerFor(id);
    if (!raw) return null;
    if (!POLAR.has(raw)) POLAR.set(raw, (ctx) => polar(id, typeof raw === "function" ? raw(ctx) : raw, asked(ctx)));
    return POLAR.get(raw);
  }
  // One part of a question: [id, answer] or null.
  const OTHERS = "(investors?|people with (money|cash)|(rich|wealthy|moneyed) people|backers?|funders?|sponsors?|the public|everyone|everybody|"
    + "anyone|people|others|other people|strangers|the world|partners?|buyers?|customers?)";
  const WANT_SEEN_RE = [
    new RegExp(`\\b(i'?d like|i would like|i want|i wanna|i'?d love|i hope|hoping|how (do|can|could|would) (i|we) (get|let|make|have)|help me (get|let)|i need|let|so( that)?)( \\w+){0,3} ${OTHERS}( \\w+){0,4} (to )?(see|look at|find|notice|read|discover|view|know about)\\b`),
    new RegExp(`\\b(get|put) (it|this|my (idea|plan|project|pitch|app)) in front of ${OTHERS}\\b`),
    new RegExp(`\\bwhere (do|can|should|would) (i|we) (put|post|share|show|publish)\\b.*\\b${OTHERS}\\b|\\b${OTHERS}\\b.*\\bwhere (do|can|should|would) (i|we) (put|post|share|show|publish)\\b`),
  ];
  const WANT_SEEN = (t) => WANT_SEEN_RE.some((r) => r.test(t));
  // "Can anyone see my plan?", "will investors see it?", "is it visible to others?"
  const ASK_SEEN = (t) => new RegExp(`^((so|and|but|ok|okay|hi|hey),? )?(can|could|will|would|does|do|is|are|might|may)( \\w+){0,2} (${OTHERS}|you|mtrx( horizyn)?|someone|somebody)\\b.*\\b(see|read|look at|access|view|visible)\\b|\\b(is|are) (it|my \\w+) (visible|private|public)\\b|\\b(stays?|kept|keep it) private\\b`).test(t);
  // Can I cope (not "am I allowed"): the "easy" answer's questions.
  const ABLE = (t, have) => have.has("techSkill") || /\b(can|could) (a|an) (complete |total |absolute )?(beginner|novice|newbie|amateur|non-?techie)\b|\b(ok|okay|good|suitable|fine|right) for (a |an |complete |total )*(beginners?|novices?|newbies?)\b|\bi'?m (a |an |a complete |a total )?(beginner|novice|newbie)\b/.test(t);
  const ALLOWED = /\b(old enough|young enough|too (old|young)|age limit|age limits|minimum age|maximum age|age restrictions?|any age|allowed|permitted|is there an age|what age|how old (do|must|should)|under ?1[38]|over ?1[38]|18\+|let (me|him|her|them) (use|join|sign))\b/;
  // 1.40.0: words that say the leading answer is the wrong one. Each round a
  // reviewer found an answer chosen on a shared word: "the money lands in my
  // account" isn't a site login, "do I need an account to get a free app"
  // is a buyer's question, not how to list one, "sharing my app with mates"
  // isn't cancelling it, and "email my plan to my partner" isn't showing it
  // to the world. Such a winner loses points, and the answers the words do
  // mean are put forward; when it's then still close, Pilot asks which was
  // meant (a chooser) instead of guessing.
  const BUYS = /\b(get|getting|download\w*|install\w*|buy|buying|bought|purchas\w*|use|using|try|trying|grab)\b( \w+){0,3}? (a |an |the |this |that |any )?(free )?(apps?|games?|software|programs?|tools?)\b|\b(as a|i'?m a|for a|for the) (buyer|customer)\b/;
  const SELLS = /\b(sell\w*|list\w*|upload\w*|publish\w*|seller|sellers|(i'?m|i am|as) an? (builder|developer|dev|seller)|payouts?|earn\w*|(my|our) (own )?(app|game|software|program|tool)s?\b(?! (from|i bought|i got))|i (made|built|wrote|created|coded|make|build))\b/;
  const MONEY_WORDS = /\b(money|cash|paid|payouts?|pay me|paying me|earnings|sales?|funds|bank|stripe|income|revenue|deposit\w*|profits?)\b/;
  const SHARE_ON = /\b(shar(e|es|ed|ing)|pass(es|ed|ing)? (it |them |my \w+ )?(on|around|round)|pirat\w*|copy|copies|copied|crack\w*|mates|friends|for free|give (it |them )?away|torrent\w*|distribut\w*|resell\w*|steal\w*)\b/;
  const PRIVATE_COPY = /\b(e-?mail\w*|send|sending|sent|attach\w*|print\w*|files?|download\w*|privately|in private|only (with|to)|just (with|to)|my (business )?partners?|co-?founders?|teachers?|tutors?|mum|mom|dad|wife|husband|accountant|mates?|friends?|boss|colleagues?|famil(y|ies)|sister|brother|grand\w+)\b/;
  const WIDE_SEE = /\b(investors?|backers?|funders?|the public|public|publicly|world|everyone|everybody|strangers|people with (money|cash)|(rich|wealthy) people|loads of people|lots of people|orbyt|orbit|showcase)\b/;
  // 1.41.0: "not post it for everyone", "not public", "nobody else" is private: the wide words said only to be denied don't count.
  const NOT_WIDE = /\bnot (\w+ ){0,4}(everyone|everybody|anyone|the (whole )?(world|internet|public)|public(ly)?|online|strangers|orbyt|investors)\b|\b(no ?one|nobody|noone) else\b|\bwithout (\w+ ){0,4}(everyone|everybody|anyone|the public|public(ly)?|strangers|posting|publishing|online|on (the )?(internet|web|orbyt))\b|\b(to|with) (one|a single|just one|only one|a specific|a particular|one specific) (investor|backer|funder|person)\b/g;
  const wideSee = (t) => WIDE_SEE.test(t.replace(NOT_WIDE, " "));
  const privateCopy = (t) => (PRIVATE_COPY.test(t) || CONCEPTS.privateShare.test(t)) && !wideSee(t);
  const CONFLICTS = [
    // A buyer's question ("to get a free app") on a seller's answer, and the reverse.
    [["sell", "setPrice", "listFee", "keep", "fileTypes", "sales", "approved", "fee"], (t) => path === "/appvault" && BUYS.test(t) && !SELLS.test(t), ["account", "key", "what"]],
    [["key", "subscription", "refund", "resend", "what", "account"], (t) => path === "/appvault" && SELLS.test(t) && MONEY_WORDS.test(t) && !/\b(refund\w*|money back)\b/.test(t), ["when", "paid"]],
    // Money or a payout on the no-accounts answer ("when does the money land in my account").
    [["account"], (t) => MONEY_WORDS.test(t) || /\b(stripe|bank) account\b/.test(t), path === "/appvault" ? ["when", "paid"] : []],
    // Sharing or piracy on cancelling.
    [["subscription"], (t) => SHARE_ON.test(t) && !/\b(cancel\w*|stop paying|unsubscri\w*)\b/.test(t), ["keyShare"]],
    // Sending a copy to someone (email, a file, a partner) isn't showing it to the world.
    [["genesisShow"], (t) => privateCopy(t), ["export"]],
    // 1.41.0: letting one person see it ("let just my sister read it, not public") isn't asking who can see it.
    [["genesisOwn", "genesisShow", "projects"], (t) => path === "/genesis" && CONCEPTS.privateShare.test(t) && CONCEPTS.letSee.test(t) && !wideSee(t), ["export"]],
    // "Is my plan private?" on Orbyt isn't hiding a listing: listings are public.
    [["hide"], (t) => path === "/orbyt" && CONCEPTS.isPrivate.test(t) && !CONCEPTS.email.test(t) && !/\b(hid\w*|take (it )?(down|off)|offline|pause\w*|unlist\w*)\b/.test(t), ["risky"]],
    // On Orbyt a listing is public: private sharing gets that, not the form.
    [["howPitch", "cost", "edit", "contact"], (t) => path === "/orbyt" && CONCEPTS.privateShare.test(t) && !wideSee(t), ["risky"]],
    // A lost or deleted email on Orbyt's manage-link answer: how to find it again.
    [["edit"], (t) => path === "/orbyt" && CONCEPTS.lostMail.test(t), ["lostLink"]],
    // A buyer's new versions aren't uploading one; a seller's are.
    [["edit"], (t) => path === "/appvault" && CONCEPTS.updates.test(t) && !SELLS.test(t) && (BUYS.test(t) || CONCEPTS.cost.test(t) || /\b(do i get|again|extra)\b/.test(t)), ["updates"]],
    [["updates"], (t) => SELLS.test(t), ["edit"]],
    // An early access email that didn't come (or "did it work?") isn't how to join.
    [["early"], (t) => CONCEPTS.confirmMail.test(t), ["eaConfirm"]],
    // Paying for Pro, or ending it, isn't finishing a project.
    [["finished"], (t) => CONCEPTS.pro.test(t) || /\b(payments?|subscription|paying|billing|charged?)\b/.test(t), ["proCancel"]],
    // A login on a free app is the no-accounts answer, not listing one.
    [["sell", "setPrice", "listFee"], (t) => path === "/appvault" && CONCEPTS.account.test(t) && !SELLS.test(t), ["account"]],
    // Buying or selling a phone, a laptop or a car: another subject, whatever answer it reached.
    [["*"], (t) => /\b(buy|sell|selling|buying|bought|sold|wanna buy|want to buy)\w*\b( \w+){0,3}? (second-?hand|used|old|refurbished|my old|a used) ?(iphones?|phones?|laptops?|cars?|house|bikes?|clothes|furniture|ipads?|computers?|tablets?|watch|consoles?|books?|tickets?)\b|\b(second-?hand|used|refurbished) (iphones?|phones?|laptops?|cars?|bikes?|computers?|tablets?)\b|\b(sell|selling|sold|list|listing|buy|buying)\b (my|a|an|our|the|this|his|her) (car|house|flat|home|bike|motorbike|van|sofa|furniture|clothes|shoes|jewell?ery|watch|phone|iphone|laptop|tv|console|tickets?|books?|stuff|things|old \w+)\b(?! (app|game|idea))/.test(t), []],
    // Stopping the emails isn't joining.
    [["early"], (t) => CONCEPTS.stopMail.test(t), ["unsub"]],
    // The visitor sending a copy to someone ("I want my teacher to see it, can I email it to her?") isn't
    // asking who can see it.
    [["genesisOwn", "projects", "genesisShow"], (t) => CONCEPTS.sendIt.test(t) && !wideSee(t), ["export"]],
    // Tracking a thing (a lost phone, an order) isn't tracking you.
    [["privacy", "genesisOwn"], (t) => /\btrack (it|them|down|my (phone|parcel|order|package|car|kids?|child|dog|cat|location|steps|spending|money|time|habits?|fridges?|temperatures?))\b/.test(t), []],
    // 1.41.0: concept groups against the answers they're often mistaken for, read from the whole question.
    // A seller's payout ("when will I see the cash after somebody buys my app") isn't checkout, an account or a licence.
    [["payWith", "what", "account", "key", "subscription", "resend", "approved", "updates", "sell", "fee"], (t) => path === "/appvault"
      && CONCEPTS.payoutAsk.test(t) && !/\b(refund\w*|money back)\b/.test(t) && !CONCEPTS.listFee.test(t) && !/\bhow much\b|\bwhat (cut|percent)/.test(t), ["when", "paid"]],
    // A lost or deleted email or link isn't Delete, Hide or editing: it's finding the link again.
    [["remove", "hide", "edit", "deleted"], (t) => (path === "/orbyt" || path === "/appvault") && CONCEPTS.lostMail.test(t), path === "/orbyt" ? ["lostLink"] : ["resend"]],
    // Both of us at the same time isn't "as many projects as you like", or a file sent once.
    [["many", "projects", "export", "saved"], (t) => path === "/genesis" && CONCEPTS.together.test(t) && CONCEPTS.people.test(t) && !CONCEPTS.several.test(t.replace(/\b(two|2) (people|of us|users|devices|laptops|computers)\b/g, "")), ["noSync"]],
    // Selling an email to advertisers isn't joining early access.
    [["early", "eaConfirm", "eaFree"], (t) => CONCEPTS.sellMyData.test(t), ["privacy"]],
    // Hiding for a while isn't deleting or editing.
    [["remove", "edit"], (t) => path === "/orbyt" && CONCEPTS.hideOnly.test(t) && /\b(hid\w*|take (it )?(down|off)|offline|pause\w*|delet\w*)\b/.test(t), ["hide"]],
    // A beta isn't a finished app to sell.
    [["sell", "listFee", "setPrice"], (t) => path === "/appvault" && CONCEPTS.betaAsk.test(t), ["finishedOnly"]],
    // Writing a pitch isn't building an app.
    [["build", "notGenesis"], (t) => CONCEPTS.pitchWrite.test(t), path === "/orbyt" ? ["tips"] : ["pitchHelp"]],
    // Where plans are kept isn't the list of them.
    [["projects", "mine", "list", "next"], (t) => path === "/genesis" && CONCEPTS.whereSaved.test(t), ["saved"]],
    // How long until a listing is up is the check's wait, not filling in the form.
    [["time", "form", "howPitch"], (t) => path === "/orbyt" && CONCEPTS.waitLive.test(t), ["approved"]],
    // Showing it and selling it, both: not one of them.
    [["genesisShow", "genesisSell", "versus", "appvault", "sell", "howPitch", "orbytText", "orbytName"], (t) => CONCEPTS.bothWays(t), ["both"]],
    // Moving on before every step is done isn't "every step done".
    [["finished", "export"], (t) => path === "/genesis" && CONCEPTS.moveOnAsk.test(t), ["moveOn"]],
    // An investor browsing isn't the builder's costs.
    [["cost", "contact", "review", "reviewAbout"], (t) => path === "/orbyt" && CONCEPTS.browseFree(t), ["browseFree"]],
    // Filtering the projects isn't what Orbyt costs.
    [["cost", "shares", "howPitch", "noPay"], (t) => path === "/orbyt" && CONCEPTS.filterAsk.test(t), ["lookFilter"]],
    // Stopping the bundle isn't what it is.
    [["bundle"], (t) => CONCEPTS.bundleStop(t), ["bundleTerms"]],
  ];
  // 1.40.0: how each answer on this page fits the words: {rule} when one of
  // the rules below decides alone, or {ranked, flagged}: the answers by
  // points (best first), and those a conflict above marked.
  function rankOf(text) {
    const t = text;
    // A share or stock price is never this site's price ("price" is a word
    // several buttons answer): an honest "no share price here" (1.36.0).
    if (/\b(share|stock) prices?\b/.test(t)) return { rule: ["sharePrice", () => SHARE_PRICE] };
    // 1.39.0: owning a piece of, or investing in, MTRX Horizyn or one of its
    // apps is the visitor's question about the company (Investors), never
    // "MTRX never takes equity of your idea", which answers the reverse.
    if (INVEST_IN(t) && answerFor("invest")) return { rule: ["invest", answerFor("invest")] };
    // 1.42.1: the 5% added on top of the price: No, you pay the listed price.
    if (FEE_ON_TOP_ASK.test(t) && /\b5 ?%|\b(5 ?percent|five|appvault|app vault|buy\w*|buyers?|pay|paying|price|checkout|purchase\w*)\b/.test(t)
      && !/\b(stripe|card fees?|tax|vat|gst)\b/.test(t) && (path === "/appvault" || /\b(appvault|app vault)\b/.test(t)) && answerFor("feeOnTop")) return { rule: ["feeOnTop", answerFor("feeOnTop")] };
    // 1.42.1: a stage before another (FINISH_BEFORE): nothing is locked.
    if (path === "/genesis" && FINISH_BEFORE.test(t) && !WH_Q.test(t) && /\b(spark|plan|build|launch|stages?|steps?|tasks?|next|everything|all)\b/.test(t) && answerFor("moveOn")) return { rule: ["moveOn", answerFor("moveOn")] };
    // 1.42.1: a sourdough stall planned with Genesis: any idea, not AppVault (offlineIdea).
    if (offlineIdea(t) && answerFor("anyIdea")) return { rule: ["anyIdea", answerFor("anyIdea")] };
    // 1.42.1: stopping the emails or updates is the unsubscribe link, never
    // "MTRX never takes equity" ("I keep getting your launch updates and want
    // them gone"). Messages from people on Orbyt and a monthly app aren't these emails.
    if (CONCEPTS.stopMail.test(t) && answerFor("unsub") && !/\b(investors?|builders?|buyers?|people|someone|strangers|contact|messages?|listing|subscriptions?|monthly|pro|apps?|games?|purchases?)\b/.test(t)) return { rule: ["unsub", answerFor("unsub")] };
    // 1.42.1: "what is it you lot actually do": the company overview (companyWhat).
    if (companyWhat(t) && answerFor("story")) return { rule: ["story", answerFor("story")] };
    // 1.42.0: Genesis with Orbyt or AppVault, asked which does what: all three in one answer
    // (Orbyt against AppVault alone keeps its own answer).
    const tools = ["genesisName", "orbytName", "vaultName"].filter((c) => CONCEPTS[c].test(t));
    if (answerFor("threeTools") && (tools.length === 3 || (tools.length === 2 && tools.includes("genesisName")))
      && /\b(which|what (does|do|is|are)|differen\w*|vs|versus|explain|confus\w*|lost|each|does what|do what|compare\w*)\b/.test(t)
      && !/\b(both|and also|as well|at the same time)\b/.test(t)) return { rule: ["threeTools", answerFor("threeTools")] };
    // 1.39.0: wanting others to see your work ("I'd like people with money to
    // see my plan", "how do I get investors to look at it") is showing it, on
    // Orbyt; only asking whether others can or will see it is the privacy No.
    // (Getting more people to see what's already shown is Orbyt's tips.)
    // 1.40.0: not sending a copy to one person ("I want my teacher to see it,
    // can I email it to her?"): that's a download (CONFLICTS).
    if (WANT_SEEN(t) && !ASK_SEEN(t) && answerFor("genesisShow") && !privateCopy(t)
      && !/\b(more|noticed|attention|views|traffic|promote|seen more)\b/.test(t)) return { rule: ["genesisShow", answerFor("genesisShow")] };
    // 1.40.0: "does Genesis share my plan with investors?": the site doing it
    // (it never does), not the visitor showing it.
    if (answerFor("genesisOwn") && /\b(does|do|will|would|could|can|might) (genesis|it|mtrx( horizyn)?|you|this( site)?|the site|pilot|anyone)( \w+)? (share|send|show|give|sell|pass|post|publish|upload|leak)\w*\b/.test(t)
      && !/\bif (i|we)\b/.test(t) && !/\b(sell|post|publish|upload|list)\w* (it|my \w+|the \w+)( \w+)? (for me|on my behalf)\b/.test(t)) return { rule: ["genesisOwn", answerFor("genesisOwn")] };
    // And "can investors see my plan?" in Genesis is that No (it isn't on
    // Orbyt unless you put it there), not "Show it on Orbyt".
    // Asked about after showing it ("...if I put it on Orbyt?"), they can: Orbyt's answer.
    if (ASK_SEEN(t) && answerFor("genesisOwn") && new RegExp(`\\b${OTHERS}\\b`).test(t)) {
      const shown = /\b(orbyt|orbit|showcase|publish\w*|post(ed|ing)?|list(ed|ing)?|show(n|ed|ing)? (it|my \w+))\b/.test(t);
      if (!shown) return { rule: ["genesisOwn", answerFor("genesisOwn")] };
      if (answerFor("genesisShow")) return { rule: ["genesisShow", answerFor("genesisShow")] };
    }
    const scores = new Map();
    const add = (id, n, order) => {
      const was = scores.get(id) || { n: 0, regex: false, order: 999 };
      scores.set(id, { n: was.n + n, regex: was.regex || order < 999, order: Math.min(was.order, order) });
    };
    for (const tp of topicList()) {
      const hit = typeof tp.test === "function" ? tp.test(t) : tp.test.test(t);
      if (hit && !(scores.get(tp.id) || {}).regex) add(tp.id, tp.weight, tp.order);
    }
    const have = conceptsOf(t);
    for (const [id, need, plus] of NEEDS[path] || []) {
      const ok = need.split("+").every((g) => g.split("/").some((c) => have.has(c)));
      if (!ok) continue;
      let n = need.split("+").reduce((sum, g) => sum + Math.max(...g.split("/").filter((c) => have.has(c)).map((c) => SPEC[c] || 2)), 0);
      for (const [c, w] of Object.entries(plus)) if (have.has(c)) n += w;
      const was = scores.get(id);
      // One answer counts its best fit once (some have two ways in).
      if (was && was.concept !== undefined) { if (n > was.concept) { was.n += n - was.concept; was.concept = n; } continue; }
      if (was) { was.n += n; was.concept = n; } else scores.set(id, { n, regex: false, order: 999, concept: n });
    }
    // Words this site never uses, and nothing of the site's named ("How old
    // is the universe?", "How much does a Tesla cost?", "Is coffee safe for
    // kids?"): another subject, so no built-in answer (the core then says it
    // needs a key for that one).
    if (offTopic(t)) return { ranked: [], flagged: new Set(), off: true };
    // Tax is only a seller's question on AppVault ("Do I pay tax on crypto?").
    if (have.has("tax") && path !== "/appvault") return { ranked: [], flagged: new Set(), off: true };
    // 1.40.0: "Can you recommend a good accountant for my cafe?": a recommendation of something
    // that isn't this site's, whatever words it shares.
    if (/\b(recommend\w*|can you suggest|could you suggest|know (a|any) good|any good \w+ (for|near|in))\b/.test(t)
      && !/\b(apps?|tools?|software|programs?|genesis|orbyt|orbit|appvault|rankup|cyberlogix|omniarmor|forms?|steps?|projects?|ideas?|listings?)\b/.test(t)) return { ranked: [], flagged: new Set(), off: true };
    // "Who are the best investors?": a recommendation this site can't give.
    if (/\b((who|which|what) (are|is)|what'?s|whats) (the|a) (best|top|good|biggest|richest|most \w+)\b(?! (route|place|option|person|people|contact|e-?mail|form))/.test(t)
      && !["contactUs", "fileKind", "listFee", "currency", "untick", "offline", "genesisName", "orbytName", "vaultName", "appName", "appWord", "project", "listing", "page"].some((c) => have.has(c))) return { ranked: [], flagged: new Set(), off: true };
    // 1.39.0: "I'm 70 and not very technical, will I manage?" asks whether
    // it's easy, not whether you're allowed: the age answer only for being
    // old or young enough, or an age limit.
    if (ABLE(t, have) && !ALLOWED.test(t)) scores.delete("age");
    // 1.40.0: a conflict (CONFLICTS) takes 4 points and the trust of its own
    // words from the answer it marks, and puts forward the answers meant.
    const flagged = new Set();
    for (const [ids, test, alts] of CONFLICTS) {
      const marked = ids[0] === "*" ? [...scores.keys()] : ids.filter((id) => scores.has(id));
      if (!marked.length || !test(t)) continue;
      for (const id of marked) {
        const sc = scores.get(id);
        sc.n -= 4;
        sc.regex = false;
        flagged.add(id);
      }
      for (const id of alts) {
        if (!answerFor(id) || ids.includes(id)) continue;
        const sc = scores.get(id);
        if (sc) sc.n += 2; else scores.set(id, { n: 2, regex: false, order: 998 });
      }
    }
    // 1.42.0: a buyer gets only a buyer's money answers, and a seller only a
    // seller's (perspectiveOf): never a payout for "where does my money go when I pay".
    const side = path === "/appvault" ? perspectiveOf(t) : "";
    if (side) {
      for (const id of side === "buyer" ? SELLER_ONLY : BUYER_ONLY) scores.delete(id);
      if (side === "seller" && have.has("buyerSide")) scores.delete("checkout");
    }
    const ranked = [...scores.entries()].filter(([id, sc]) => sc.n > 0 && answerFor(id))
      .sort((a, b) => b[1].n - a[1].n || a[1].order - b[1].order);
    return { ranked, flagged };
  }
  // A yes-or-no question asked as a choice ("one-off or monthly?", "free or
  // is there a catch?"): a Yes or No would answer only half of it.
  const EITHER = /\b\w+ or (a |an |the |is |are |do |does |am |will |can |just |only |all |it'?s |its )?\w+/;
  const eitherOr = (t) => EITHER.test(t.replace(/\bor (not|no|what|something|anything|so|maybe)\b/g, ""));
  // One question (not in parts): {id, answer} to give, {choose: [ids]} when
  // it's close (1.40.0), or null for none.
  // 1.41.0: three bands. STRONG: a rule, or a clear winner with no conflict
  // signal: answered outright (with its Yes or No only on a clear margin).
  // MEDIUM: a conflict signal (CONFLICTS: words that say the leader is the
  // wrong reading), two answers tied, or two different topics asked as a
  // choice (pairOf): "I'm not sure which you mean:" and the two or three
  // closest, the leader always among them. WEAK: too little to go on, or
  // only marked answers: no built-in answer (the panel then shows this
  // page's own buttons). Calibrated on the tuning sets: a band drawn by
  // score and margin alone (a chooser below a margin of 3) turned about
  // fifty right answers into choosers for each wrong one it caught, so the
  // medium band is drawn by meaning, from the conflict groups.
  function decideOf(text) {
    const r = rankOf(text);
    if (r.rule) return { id: r.rule[0], answer: r.rule[1], band: "strong" };
    const { ranked, flagged } = r;
    if (!ranked.length) return wordsDecide(text, r);
    const [bestId, best] = ranked[0];
    const others = ranked.filter(([id]) => answerFor(id) !== answerFor(bestId));
    const next = others[0];
    const margin = next ? best.n - next[1].n : best.n;
    // A marked answer that leads with nothing else in sight: no answer (a guess would be wrong).
    if (flagged.has(bestId) && !others.some(([id]) => !flagged.has(id))) return wordsDecide(text, r);
    // A marked answer that still leads, or two that a conflict made close: ask which.
    if (flagged.size && (flagged.has(bestId) || (next && flagged.has(next[0]) && margin < 3))) {
      const ids = [bestId, ...others.map(([id]) => id)].filter((id) => !flagged.has(id) || id === bestId);
      return { choose: flagged.has(bestId) ? [...ids.slice(1), bestId] : ids, fallback: null };
    }
    // Backed by concepts only: a clear winner, or nothing (not sure: no guess).
    if (!best.regex && best.n < 3) return wordsDecide(text, r);
    // 1.41.0: a tie between two answers that each fit is medium: ask which.
    if (!best.regex && next && next[1].n >= best.n) {
      return { choose: [bestId, ...others.filter(([, sc]) => sc.n >= best.n).map(([id]) => id)], tie: true, band: "medium" };
    }
    // 1.38.0: sure enough for a Yes or No? A topic's own words, or concepts
    // that win by a clear margin; otherwise the answer drops its Yes or No (hedged).
    // 1.40.0: and never for a question asked as a choice ("one-off or monthly?").
    const sure = (best.regex || !next || margin >= 3) && !eitherOr(text);
    return { id: bestId, answer: sure ? answerFor(bestId) : hedged(answerFor(bestId)), close: !best.regex && next && margin < 3 ? others.map(([id]) => id) : null, band: "strong" };
  }
  // 1.42.0: when the rules find nothing, the answers' own words (WORDS,
  // wordsPick): a clear winner, without a Yes or No; or two or three close
  // ones, asked back. Never for another subject (r.off), never an answer a
  // conflict marked, and only with two telling words matched.
  const WORDS_MIN = 6;
  let wordsOff = false;
  function wordsDecide(text, r) {
    if (r.off || wordsOff) return null;
    // Only for a question that names something of this site's (a tool, an app, a project, a step, a key...).
    const have = conceptsOf(text);
    // ("App" or "this page" alone isn't enough: "what's the best email app?"; an app bought or sold is.)
    const named = ANCHORS.some((c) => have.has(c) && !LOOSE.includes(c) && c !== "appWord" && c !== "page");
    if (!named && !(have.has("appWord") && (have.has("buy") || have.has("sell")))) return null;
    // A task for Pilot to do ("write my business plan for me", "plan my wedding") isn't a question about the site.
    if (/^((can|could|will|would) you |please )?(write|make|create|plan|draw|design|build|generate|do|find|give) (me |us )?(my|our|a|an|the|me|some)\b/.test(text)) return null;
    const picks = wordsPick(text).filter((p) => !r.flagged.has(p.id));
    const top = picks[0];
    if (!top || top.hits < 2 || top.score < WORDS_MIN) return null;
    // Its rivals: other answers with two telling words too.
    const rest = picks.filter((p) => answerFor(p.id) !== answerFor(top.id) && p.hits >= 2);
    if (!rest.length || top.score >= 1.5 * rest[0].score) return { id: top.id, answer: hedged(answerFor(top.id)), band: "medium", words: true };
    const near = [top.id, ...rest.filter((p) => p.score >= 0.6 * top.score).map((p) => p.id)];
    return { choose: [...new Set(near)], band: "medium", words: true };
  }
  // One part of a question: [id, answer] or null (a part is never asked back).
  function intentOf(text) {
    const d = decideOf(text);
    if (!d || d.tie) return null;
    if (d.choose) {
      const top = d.choose.find((id) => answerFor(id));
      return top ? [top, hedged(answerFor(top))] : null;
    }
    return [d.id, d.answer];
  }
  // The words of this site: its answers' own words and its concepts', and
  // everyday words (COMMON). A typed word outside them all is "foreign".
  const COMMON = ("about above actually after again against ago all almost alone already also always am among an and another any "
    + "anyone anything anyway are around as ask asked asking at away back bad be because been before being best better between big bit "
    + "both but by came can cannot could day days did different do does doing done down each easy either else enough even ever every "
    + "exactly fast few find fine first for found from full get gets getting give given go goes going gone good got great guys had has "
    + "have having he hello help her here hey hi him his how however i if im in instead into is it its just keep kind know last later "
    + "least left less let like likely little long look looking lot lots made make many may maybe me mean means might mine more most much "
    + "must my myself need needs never new next nice no none not nothing now of off often ok okay old on once one only or other our out "
    + "over own part people place please point pretty probably put quick quite rather real really right said same say says see seem "
    + "seems should show since so some someone something sometimes soon sorry still such sure take tell than thank thanks that the their "
    + "them then there these they thing things think this those though thought through time times to today told too took try trying two "
    + "under until up us use used using very want wanted wants was way we well went were what whatever when where whether which while who "
    + "whole why will wish with without wonder word words work would yeah yes yet you your yours yourself thing stuff guess wondering "
    + "curious quickly question questions hmm um wait also lol pls please idk tbh btw honestly basically literally kinda gonna wanna "
    + "besides else extra sort type whats hows ones bought buying sells hit press click tap pressed clicked tapped button buttons "
    + "didnt dont doesnt cant wont isnt arent wasnt werent havent hasnt shouldnt couldnt wouldnt ive youre theyre thats theres "
    + "ill youll itll theyll youd minimum maximum limit limits require required requires allowed allow possible available whenever become became guarantee guaranteed homework school student students class teacher friend friends family mum dad mom parent parents brother sister "
    + "arrive arrives arrived arriving receive received come comes coming happen happens happened "
    // 1.38.0
    + "currency currencies dollars pounds euros "
    // 1.40.0
    + "usable useable newsletter newsletters legit legitimate genuine trustworthy roughly approx approximately nickname angel kickstarter indiegogo gofundme patreon "
    // 1.41.0: blunt, chatty and second-language wordings.
    + "normal normally nah nope yep yup addy suppose supposed privilege route policy policies mandatory compulsory obligatory necessary "
    + "rules visible invisible posted honest seriously whatever properly simply anyway explain catch deal fair cheap expensive worth "
    + "possible impossible correct wrong understand understood confused confusing please kindly sir madam hello thanks "
    + "forever anymore useful useless clue reckon reckons spotted manually based short fancy solo freebie "
    + "overwhelmed professional english bro omg saw met everywhere sometime somewhere somehow mate mates bloke lads folks "
    + "proper bother bothered fuss hassle gist means meaning mean simple simpler shortly asap urgent urgently quickly beginner").split(" ");
  let siteWords = null;
  function foreignOf(t) {
    if (!siteWords) {
      const said = [ORBYT_TEXT, FORM_CHOOSER, AFTER_SEND, OWN_IDEA, REVIEW, APPVAULT_TEXT, APPVAULT_PAID, APPVAULT_KEY, APPVAULT_AGE,
        APPVAULT_REFUND, APPVAULT_VS, ORBYT_CUT, EQUITY, ORBYT_CONTACT, ORBYT_EDIT, ORBYT_SAFE, APPVAULT_SAFE, APPVAULT_EDIT, APPVAULT_SELL,
        APPVAULT_SUBSCRIPTION, APPVAULT_ACCOUNT, APPVAULT_EMAIL, GENESIS_OWN, GENESIS_SELL, GENESIS_SHOW, START_IDEA, PRIVACY, MADE,
        PILOT_TEXT, IDEA, PRO_TEXT, SAVED, BUILD, CONTACT_US, SITE_ACCOUNT, EXPORT, DELETED, FINISHED, TALK_FIRST, SHARES, HOW_MANY,
        RESEND, SELL_STEPS, ORBYT_HIDE, PROMISE, storyAnswer(), fitAnswer(), homeSummary(), genesisSummary(), appvaultSummary(),
        Object.values(CONCEPTS).map((c) => (typeof c === "function" ? String(c) : c.source)).join(" "), MEND.join(" "), [...KNOWN].join(" "),
        Object.keys(SHORT).join(" "), COMMON.join(" "), JSON.stringify(MATCH), JSON.stringify(TUNE), GREET.source,
        // Every page's topics' own words.
        Object.values(TOPICS).flat().map(([, test]) => (typeof test === "function" ? String(test) : test.source)).join(" ")].join(" ").toLowerCase();
      // (A pattern's \b and \w aren't letters of its words.)
      siteWords = new Set(said.replace(/\\[bwsdBWSD]/g, " ").split(/[^a-z]+/).filter((w) => w.length > 2));
      siteWords.add(NAME);
      // 1.39.0: words only a concept's phrase gives meaning ("without wifi",
      // "on the plane"): on their own they're other subjects ("is my wifi password safe?").
      for (const w of ["wifi", "internet", "plane", "connection", "signal", "airplane", "flight", "pensioner", "elderly", "savvy",
        "sterling", "hygiene", "butcher", "butchers", "canteen", "canteens", "takeaway", "takeaways",
        // 1.42.0: the kinds of idea anyIdeaAsk names ("could I plan a cake business with it"): with Genesis named they count; alone, other subjects.
        "cake", "club", "charity", "fundraiser", "stall", "band", "book", "podcast", "garden", "gardening", "youth", "community", "hustle",
        "wedding", "party", "scout", "scouts", "guides"]) siteWords.delete(w);
    }
    return t.split(/[^a-z']+/).map((w) => w.replace(/'s$|'/g, "")).some((w) => w.length > 2 && !/\d/.test(w) && !knownWord(w));
  }
  function knownWord(w) {
    if (!siteWords) foreignOf("");
    return [w, w.replace(/ies$/, "y"), w.replace(/(es|s|ed|d|ing|ly)$/, ""), w.replace(/(s|ing|ly)$/, ""),
      w.replace(/(ing|ed)$/, "e"), w.replace(/(\w)\1(ing|ed)$/, "$1")].some((x) => siteWords.has(x))
      // Any form a concept knows ("scam", "cancelling", "charged").
      || Object.values(CONCEPTS).some((c) => (typeof c === "function" ? c(w) : c.test(w)));
  }
  // 1.38.0: a looser second reading. A word still unknown after mending may
  // be a site word or an everyday question word (LOOSE_WORDS) with one letter
  // changed, added, missing or swapped, in a word of 4 letters or more ("meny"
  // is "many").
  // 1.39.0: word by word, so a question with several slips ("how meny free
  // questons do i get a day") is read too. Each unknown word is mended on its
  // own, to its nearest word: the same first letter first, then a letter
  // missing or added (the commonest slip), then two swapped, then one changed,
  // then the more common word; a tie, and it's left as typed. Real words this
  // site knows are never touched (knownWord), nor names (deName). The loose
  // reading is used only when concepts back it (readText): every word is then
  // one this site reads, and one of its own topics is named; otherwise, as
  // before, only when the strict reading already found a precise concept.
  const LOOSE_WORDS = [...new Set(MEND.concat(("many much questions question answers answer what where which there does have "
    + "limit limits daily week month free help step list post file files price plan plans stuff money "
    + "every times time ask asking actually anything something everything history until because really should would could "
    + "computer computers internet offline online refund tick ticked untick step steps idea ideas business businesses "
    + "currency currencies pounds euros dollars biggest largest size seller sellers listing charge charges monthly "
    + "investors invest shareholder piece own owner contact contacting telephone phone email address company team "
    + "finished ready beta development working available today right technical complicated easy simple "
    + "renew renews renewal automatically").split(" "))
    .concat(COMMON.filter((w) => w.length >= 4)))];
  const RANK = new Map(LOOSE_WORDS.map((w, i) => [w, i]));
  // How a word is one slip from another: 1 a letter missing or added, 2 two swapped, 3 one changed; 0 not.
  function slipKind(a, b) {
    if (a === b || a.length < 4 || b.length < 4 || Math.abs(a.length - b.length) > 1) return 0;
    if (a.length === b.length) {
      const diff = [];
      for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) diff.push(i);
      if (diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]]) return 2;
      return diff.length === 1 ? 3 : 0;
    }
    const [long, short] = a.length > b.length ? [a, b] : [b, a];
    for (let i = 0; i < long.length; i += 1) if (long.slice(0, i) + long.slice(i + 1) === short) return 1;
    return 0;
  }
  const looseSlip = (a, b) => slipKind(a, b) > 0;
  const looseCache = new Map();
  function looseOne(w) {
    if (w.length < 4 || !/^[a-z]+$/.test(w) || w === NAME) return w;
    if (looseCache.has(w)) return looseCache.get(w);
    if (!siteWords) foreignOf("");
    let got = w;
    if (!knownWord(w) && !KNOWN.has(w)) {
      const score = (v) => [v[0] === w[0] ? 0 : 1, slipKind(w, v), RANK.get(v)];
      const near = LOOSE_WORDS.filter((v) => slipKind(w, v)).map((v) => [v, score(v)])
        .sort((x, y) => x[1][0] - y[1][0] || x[1][1] - y[1][1] || x[1][2] - y[1][2]);
      // A clear best: it beats the next on first letter or kind of slip.
      if (near.length === 1 || (near.length > 1 && (near[0][1][0] < near[1][1][0] || near[0][1][1] < near[1][1][1]))) got = near[0][0];
    }
    looseCache.set(w, got);
    return got;
  }
  const loosen = (t) => t.replace(/[a-z]+/g, (w) => looseOne(w));
  // The words to read: as mended, or loosened when concepts back it (above).
  function readText(typed) {
    const t = plainText(typed).replace(/\b(or )?(is (that|it|this) )?(just |only |all )?for show\b/g, " ").replace(/\s+/g, " ").trim();
    if (!foreignOf(t)) return t;
    const l = loosen(t);
    if (l === t) return t;
    const after = conceptsOf(l);
    if (!foreignOf(l) && [...after].some((c) => (SPEC[c] || 2) >= 3 || ANCHORS.includes(c))) return l;
    return [...conceptsOf(t)].some((c) => ((SPEC[c] || 2) >= 3 || ANCHORS.includes(c)) && after.has(c)) ? l : t;
  }
  // What names a question as being about this site: its tools and apps,
  // a project or listing, a licence key, a spark, a step, this page, an
  // investor... (Not "cost", "safe", "account" or "contact": a Tesla's cost,
  // a Facebook account or the police are other subjects.)
  const ANCHORS = ["genesisName", "orbytName", "vaultName", "appName", "page", "project", "listing", "key", "pro", "spark", "step",
    "review", "early", "mine", "stage", "pilotSelf", "appWord", "invest", "sub", "hide", "feature", "approve", "skip", "sales", "sharesBuy",
    // 1.38.0: a home's chores (RankUp), and on AppVault an upload's file types.
    "chores", "fileKind",
    // 1.39.0: reaching MTRX Horizyn, unticking a step, Genesis offline, "not good with computers", AppVault's fees.
    "contactUs", "untick", "offline", "techSkill", "listFee", "investIn", "refund", "bizNeed", "install", "broken", "proName", "setPrice",
    // 1.40.0
    "bundle", "kidsOk", "tooOld", "scamAsk", "nick", "piracy", "updates", "confirmMail", "stopMail", "aiAsk",
    // 1.42.0
    "aboutUs", "pocketAsk", "sparkStageAsk", "closeTab", "makeCode", "prereqAsk"];
  // Anchors other subjects share: investing, a subscription, "premium", a licence.
  const LOOSE = ["invest", "sub", "pro", "key", "sharesBuy", "refund", "install", "broken", "setPrice",
    // 1.40.0: words other subjects share ("any updates?", "is my dog too old?", "confirm my booking").
    "updates", "confirmMail", "stopMail", "tooOld", "aiAsk"];
  // Typed words about something else entirely: words this site never uses,
  // and nothing of the site's named.
  const OTHER_SERVICE = /\b(use|using|for|on|join|into|log ?in(to)?|sign up (for|to|on)|cancel|watch|play) (the |my )?(chat ?gpt|netflix|spotify|youtube|facebook|instagram|tiktok|whatsapp|twitter|snapchat|amazon prime|disney|uber|ebay|etsy|gmail|outlook|zoom|discord|roblox|fortnite|minecraft)\b/;
  const SITE_NAMED = /\b(genesis|orbyt|appvault|mtrx|horizyn|pilot|rankup|cyberlogix|omniarmor|this site|your site|here)\b/;
  const COUNTRY_BIZ = /\b(start|register|form|set up|setting up|open|run|incorporat)\w* (a|my|an|our) (business|company|shop|limited company|ltd|llc)\b.*\b(in|from) (the )?(uk|us|usa|america|england|scotland|wales|ireland|australia|canada|india|europe|eu)\b/;
  // 1.41.0: traps that share this site's words. A fridge at home playing up
  // (not a business's, and no alarm asked for), search-engine ranking (not
  // RankUp), and a vault for passwords or files, or a bank's own app (not AppVault).
  const BIZ_PLACE = /\b(business\w*|restaurants?|caf[eé]s?|shops?|bakery|bakeries|pubs?|hotels?|care homes?|nursery|nurseries|pharmac\w*|canteens?|takeaways?|catering|walk-?in|stock|customers?|kitchens? (at work|in (my|our|the) (restaurant|cafe|shop|pub))|school)\b/;
  const HOME_FRIDGE = (t) => /\b(fridges?|freezers?)\b/.test(t) && !BIZ_PLACE.test(t)
    && /\b(at home|in (my|our|the) (house|flat|home)|home (fridge|freezer)|my (own |home |kitchen )?(fridge|freezer)|our (own |home |kitchen )?(fridge|freezer))\b/.test(t)
    && /\b(hum|hums|humming|nois\w*|loud\w*|buzz\w*|rattl\w*|leak\w*|ice|ices|iced|icing|frost\w*|defrost\w*|light|seal|repair\w*|fix\w*|broke\w*|wrong with|not cold|smell\w*|clean\w*|which (fridge|freezer)|best (fridge|freezer)|temperature should)\b/.test(t)
    && !/\b(apps?|alarms?|alerts?|warn\w*|notif\w*|text me|call me|tell me|ring me|sensors?|cyberlogix|monitor\w*|watch\w*|anything (here|you|of yours)|would (any|your))\b/.test(t);
  const SEO = /\b(seo|search engine\w*|google rank\w*|rank\w* (on|in|higher on|higher in|top of) google|backlinks?|keyword research|serps?|page ?rank|ranking (for|of) (my )?(web ?site|site|page))\b/;
  const VAULT_TRAP = (t) => /\bvault\b/.test(t.replace(/\bapp ?vault\b|\bmy app ?vault\b/g, ""))
    && /\b(passwords?|files|documents|photos|pictures|valuables|crypto|bitcoin|fallout|vault[- ]?boy|vault[- ]?tec|bank vault|safe deposit|wallpapers?|locations?|jewell?ery|money|cash|savings|gold|coins)\b/.test(t);
  const BANK_APP = (t) => /\b(bank|banking|bank's|banks)( \w+)? app\b|\bonline banking\b/.test(t)
    && !/\b(bought|purchas\w*|appvault|licen[cs]e|sell\w*|listed|selling|my own)\b/.test(t);
  // 1.42.0: one of this site's names in another sense: a game's rank, a
  // games console, a book of the Bible or a band, a satellite's orbit, a spark
  // plug, a vault in a game. In general: a product name beside a context word
  // from another world (SENSE_WORLD) and none of this site's topic words
  // (SITE_TOPIC; "any ideas?" is only a way of asking); or the name in a set
  // phrase of that other sense (SENSE_PHRASE), whatever else is said.
  const SENSE_NAME = /\b(rank(ing)? ?up|ranking|genesis|orbit\w*|orbyt|vault\w*|sparks?|showcase|armou?r|cyber|pilot|horizon|pro)\b/;
  const SENSE_WORLD = /\b(fortnite|valorant|minecraft|roblox|call of duty|warzone|league of legends|overwatch|apex|fifa|gta|fallout|borderlands|skyrim|zelda|pokemon|xbox|playstation|ps[2345]|nintendo|steam|consoles?|sega|mega ?drive|emulat\w*|cartridges?|roms?|game ?boy|ranked|elo|mmr|levels?|xp|simulator|satellites?|planets?|moon|earth|sun|space ?(ship|craft|station)?|nasa|iss|gravity|rockets?|astronauts?|universe|big bang|cosmos|bible|scripture|verse|chapter|church|band|album|songs?|lyrics|tour\w*|concerts?|tickets?|phil collins|peter gabriel|plugs?|engine|car|cars|mower|gum|chewing|cinema|cinemas|film|films|movie|movies|linkedin|tinder|instagram|tiktok|bank vault|safe deposit|vault hunters?|vault boy|motorbike|knight|medieval|body|security course|courses|degree|certificat\w*|airline|flight|aircraft|cockpit|plane|nfl|nba|ufc|kick ?off|tonight|tv|telly|episode|netflix|weather)\b/;
  const SITE_TOPIC = /\b(apps?|sell\w*|buy\w*|bought|price|listings?|projects?|ideas?|plans?|steps?|investors?|builders?|sellers?|licen[cs]es?|keys?|upload\w*|refunds?|accounts?|free|cost|early access|chores?|fridges?|freezers?|kitchen|safety checks?|restaurant|cafe|startups?|pitch|mtrx|horizyn|appvault|this site|your site|here)\b/;
  const SENSE_PHRASE = /\bsega genesis\b|\bgenesis (emulator|console|games?|controller|cartridge|roms?|mini|band|album|tour\w*|lyrics|songs?|chapter|verse)\b|\bgenesis \d+[:.]\d+|\bbook of genesis\b|\b(in|into|stable|low|earth'?s?|geostationary|lunar) orbit\b|\borbit(s|ing|ed)? (around |the |round )*(earth|sun|moon|planets?|stars?)\b|\bspark ?plugs?\b|\bvault (hunters?|boy|tec|door|101|111)\b|\bbank vault\b|\borbit (gum|trimmer|strimmer)\b|\bshowcase (cinemas?|de luxe)\b|\bbody armou?r\b|\bcyber ?security\b|\bautopilot\b|\bpilot'?s licen[cs]e\b|\bpro (football|soccer|rugby|cricket|basketball|baseball|golf|tennis|wrestling|boxing|darts|snooker|league|players?|athletes?|wrestlers?)\b/;
  // 1.42.0: early access to someone else's new thing.
  const OTHER_EARLY = /\bearly access to (the |a )?(new|next|latest) (iphone|phone|samsung|galaxy|pixel|xbox|playstation|ps5|switch|console|film|movie|album|season|series|car|tesla)\b/;
  const SENSE_TRAP = (t) => SENSE_NAME.test(t) && (SENSE_PHRASE.test(t) || (SENSE_WORLD.test(t) && !SITE_TOPIC.test(t.replace(/\bany ideas\b/g, " "))));
  // 1.42.0: a shop's questions ("do you sell fridges?"), and a bank's ("is my bank account safe?").
  const FRIDGE_SHOP = (t) => /\b(do|does|can|could) (you|you guys|mtrx|cyberlogix|anyone here|i buy) (sell|stock|make|fix|repair|deliver|install|rent|get)?( me)?( any| a| new)? (fridges?|freezers?|ovens?|cookers?|appliances|dishwashers?|washing machines?)\b/.test(t)
    && !/\b(apps?|alarms?|alerts?|warn\w*|sensors?|monitor\w*|software)\b/.test(t);
  const BANK_SAFE = (t) => /\bmy (bank|bank account|savings|money in the bank)\b( \w+){0,3} (safe|secure|hacked|protected)\b|\bis (my )?(bank|bank account)\b( \w+){0,2} (safe|secure)\b/.test(t)
    && !/\b(stripe|connect\w*|sell\w*|payouts?|paid|sales?|appvault|orbyt|card|buy\w*|bought|here|this site|you|your)\b/.test(t);
  const trap = (t) => OTHER_EARLY.test(t) || FRIDGE_SHOP(t) || BANK_SAFE(t) || HOME_FRIDGE(t) || (SEO.test(t) && !APP_NAME.test(t)) || VAULT_TRAP(t) || BANK_APP(t) || SENSE_TRAP(t);
  function offTopic(typed) {
    if (!typed || LABELS.has(plainLabel(typed))) return false;
    const t = readText(typed);
    if (trap(t)) return true;
    // 1.42.1: a stall or a service planned with Genesis is about this site (offlineIdea), whatever its goods.
    if (offlineIdea(t)) return false;
    // 1.42.0: one of the apps or projects on this page, named ("bought invoice snap and it crashes"): about this site.
    if (namedHere(typed)) return false;
    const named = new RegExp(`\\b${NAME}\\b`).test(t);
    const foreign = foreignOf(t);
    // 1.40.0: another service by name ("do I need an account to use
    // Spotify?"), or setting up a business in a country ("is it free to
    // start a business in the UK?"): another subject, words known or not.
    if (OTHER_SERVICE.test(t) && !/\b(keys?|api)\b/.test(t) && !SITE_NAMED.test(t)) return true;
    if (COUNTRY_BIZ.test(t) && !SITE_NAMED.test(t)) return true;
    if (!foreign && !named) return false;
    const have = conceptsOf(t);
    // 1.40.0: on AppVault and Orbyt, a name with only this site's words
    // beside it ("cancel shift swap", "contact the builder of paw board")
    // is one of the apps or projects people ask about.
    if (!foreign && named && (path === "/appvault" || path === "/orbyt") && have.size) return false;
    if (!ANCHORS.some((c) => have.has(c))) return true;
    // 1.39.0: only a name was new (deName). On AppVault an app's name, and on
    // Orbyt a project's, are what people ask about; elsewhere a name beside
    // only a shared word ("subscription", "invest") is another subject.
    if (!foreign) return !(path === "/appvault" || path === "/orbyt") && ANCHORS.filter((c) => have.has(c)).every((c) => LOOSE.includes(c)) && !have.has("company");
    // With a word from outside, only this site's own things count: "Is
    // bitcoin a good investment?", "How do I cancel my Netflix subscription?",
    // "Do I need a licence to drive?" are other subjects (1.37.0).
    // 1.40.0: a business's or a home's need ("leave chicken out of the
    // fridge", "make my kids eat vegetables") counts only when the question
    // asks for something to help: an app, a reminder, an alarm.
    const seeks = /\b(apps?|anything|something|tools?|software|system|help (me|us)|warn\w*|alert\w*|alarms?|remind\w*|track of|keep (track|on top)|sort (it|that|this) out|which (one|of your)|do you (have|do|make)|have you got|got anything|what (do|have) you)\b/.test(t);
    const weak = seeks || have.has("weAre") ? LOOSE : LOOSE.concat(["bizNeed", "chores", "kidsOk"]);
    return ANCHORS.filter((c) => have.has(c)).every((c) => weak.includes(c)) && !have.has("company")
      && !/\b(projects?|ideas?|listings?|startups?|keys?|my apps?)\b/.test(t);
  }
  // A question in parts: "is it safe and do I need to pay", "how much do you
  // take and when do I get paid". The parts are cut where a new question
  // starts; a part that isn't a question ("I'm a parent and my teenager
  // wants to build an app") is kept with the next part, for its words.
  // 1.39.0: and "whether", "must", "if it" ("... and whether it costs anything", ", and must I register first").
  const ASKS = "(is|are|do|does|did|can|could|will|would|should|how|what|whats|what's|who|where|when|why|which|may|am i|any|if i|if it|if there|whether|must|have you|have u|got any)";
  function partsOf(t) {
    // 1.39.0: and after a lead-in ("my wife asks: is it private, and does
    // it cost anything", "quick q - ...", "two things: ...", "my son wants to
    // know is it free"): the lead-in is kept with the first part.
    // 1.40.0: and a softening word before the next question (", and roughly what would it cost").
    const cut = t.replace(new RegExp(`(\\?|,|;|\\.|:|\\s[-–—]|\\b(and|or|also|plus|but)\\b)\\s+(and |or |also |so |but )?((roughly|about|approximately|then|just|actually|honestly|really|maybe|please|ok|okay|oh|also) )?(?=${ASKS}\\b)`, "g"), "\u0001")
      .replace(new RegExp(`(?<=\\b(asks?|asked|asking|wants? to know|wanted to know|like to know|wondering|wonders?|says))\\s+(?=${ASKS}\\b)`, "g"), "\u0001")
      .replace(/\?/g, "\u0001");
    const bits = cut.split("\u0001").map((s) => s.replace(/^[\s,.;]*(and|or|also|so|but)?\s*/, "").trim()).filter((s) => s.split(" ").length >= 2);
    const out = [];
    let lead = "";
    for (const b of bits) {
      // 1.39.0: "my mum wants to know if genesis is safe" asks too.
      if (new RegExp(`^${ASKS}\\b|^(tell me|i want to know|i'd like to know|explain)\\b`).test(b) || bits.length === 1
        || /\b(know|wondering|wonder|asks?|asking|curious)( \w+)? (if|whether)\b/.test(b)) {
        out.push(lead ? `${lead} ${b}` : b);
        lead = "";
      } else lead = lead ? `${lead} ${b}` : b;
    }
    if (lead && out.length) out[out.length - 1] = `${out[out.length - 1]} ${lead}`;
    return out.length ? out : [t];
  }
  // The first part of an answer, for one part of a two-part question: its
  // first paragraph (and a list right under a short one), and its link line.
  function briefOf(text) {
    const blocks = String(text).split("\n\n");
    let body = blocks[0];
    if (body.length < 90 && blocks[1] && /^(- |\d\. )/.test(blocks[1])) body = `${body}\n\n${blocks[1]}`;
    const tail = blocks.length > 1 && /^\[[^\]]+\]\([^)]+\)/.test(blocks[blocks.length - 1]) ? blocks[blocks.length - 1] : "";
    return { body, tail };
  }
  // 1.38.0: an answer without its opening Yes or No ("**No: Orbyt is a
  // showcase**" is "**Orbyt is a showcase**"), for a question Pilot read from
  // concepts alone by a narrow margin: the facts, but no confident first word
  // that could be the wrong way round.
  const unled = (text) => String(text).replace(/^\*\*(Yes|No)[:.,] +(\w)/, (_, __, c) => `**${c.toUpperCase()}`);
  const hedgeCache = new Map();
  // Each hedged answer's own answer (1.39.0: for telling two parts' answers apart).
  const BASE = new Map();
  function hedged(answer) {
    if (!hedgeCache.has(answer)) {
      const h = typeof answer === "function" ? (ctx) => unled(answer(ctx)) : unled(answer);
      hedgeCache.set(answer, h);
      BASE.set(h, answer);
    }
    return hedgeCache.get(answer);
  }
  // 1.40.0: each answer's button in a chooser: a short question in a
  // visitor's words, per page (the same words everywhere it's the same answer).
  const CHOICE = {
    all: {
      pilot: "Who are you, Pilot?", story: "Why these apps together?", made: "Who made this site?", proVs: "What does Genesis Pro add?",
      versus: "Orbyt or AppVault?", appvaultFee: "What does AppVault take?", orbytCut: "Does Orbyt take a cut?",
      invest: "How do I invest in MTRX Horizyn?", shares: "Can I sell shares on Orbyt?", equity: "Does MTRX take a share of my idea?",
      early: "How do I join early access?", apps: "What's ready today?", own: "Who owns my idea?", contactUs: "How do I contact you?",
      account: "Do I need an account?", appvault: "What is AppVault?", privacy: "What do you keep about me?", age: "Is there an age limit?",
      example: "Give me an idea", genesis: "What is Genesis?", talkFirst: "Should I talk to people first?", easy: "Is it easy to use?",
      orbytText: "What is Orbyt?", orbytName: "What is Orbyt?", appWhen: "When do the apps open?", appPrice: "What will the apps cost?",
      fit: "Which app fits me?", free: "Is Genesis free?", genesisFree: "Is Genesis free?",
      eaConfirm: "My early access email didn't come", unsub: "Can I stop the emails?", bundle: "What's the Kitchen Safety Bundle?",
      tooOld: "Am I too old?",
      eaFree: "Is early access free?", bundleTerms: "Can I stop the bundle any time?", platforms: "Which phones will the apps run on?",
      both: "Can I show it and sell it?",
      // 1.42.0
      pocket: "Does RankUp keep a pocket money record?", anyIdea: "Is Genesis only for apps?", noInstall: "Do I need to install anything?",
      classUse: "Can a class use Genesis?", sparkStage: "What's the Spark stage for?", threeTools: "Genesis, Orbyt, AppVault: which does what?",
      avPlatforms: "Will an app run on my device?", checkout: "Where does my money go when I buy?", feeOnTop: "Is the fee added to what I pay?", myVault: "Where are the apps I bought?",
      figures: "Do you share your figures?", noJoin: "Do I have to join anything?",
    },
    "/genesis": {
      steps: "How many steps are there?", skip: "Can I skip or hide steps?", sparkWhat: "What's a spark?", firstStep: "What's my next step?",
      askLimit: "How many free questions a day?", deleted: "Can I get a deleted project back?", export: "How do I download or move my plan?",
      finished: "What happens when every step is done?", genesisOwn: "Can anyone see my plan?", genesisSell: "Where can I sell my app?",
      genesisShow: "How do I show my plan on Orbyt?", start: "How do I start a project?", saved: "Is my project saved?",
      proRenew: "Does Pro renew by itself?", proRefund: "Can I get a Pro refund?", proCancel: "How do I cancel Pro?",
      untick: "Can I untick a step?", offline: "Does it work offline?", many: "Can I have more than one project?",
      notGenesis: "Can Genesis build my app?", projects: "Show my projects", pitchHelp: "How do I write a pitch?",
      noSync: "Can two people edit one plan?", proPrice: "What does Pro cost?", moveOn: "Must I finish every step?",
    },
    "/orbyt": {
      hide: "Can I hide my listing?", remove: "How do I delete my listing?", edit: "How do I edit my listing?",
      contact: "How do investors contact me?", email: "Is my email shown?", approved: "How long until it's public?",
      cost: "Is Orbyt free?", howPitch: "How do I show my project?", stage: "Can I show just an idea?", copy: "Can someone copy my idea?",
      noPay: "Can people pay me through Orbyt?", tips: "How do I get noticed?", reviewAbout: "What's a Pitch Review?",
      reviewWho: "Who writes the Pitch Review?", reviewTime: "How long does a Pitch Review take?", age: "How old do I need to be?",
      feature: "Can my listing be featured?", investorCheck: "Are investors checked?", safe: "Is Orbyt safe?", public: "Who can see my listing?",
      time: "How long does it take?", risky: "Is it risky to show my idea?", many: "Can I show more than one project?",
      notGenesisOk: "Does it have to come from Genesis?", form: "Which form is for me?", build: "Can you build my app?",
      scam: "Someone asked me for bank details", nickname: "Can I use a nickname?", lostLink: "I lost my manage link",
      lookFilter: "Can I see only projects wanting investors?", browseFree: "Do investors pay anything?",
    },
    "/appvault": {
      account: "Do I need an account?", key: "What's a licence key?", when: "When do sellers get paid?", paid: "How do sellers get paid?",
      subscription: "How do I cancel a monthly app?", refund: "How do refunds work?", resend: "I lost my My AppVault link",
      what: "What is AppVault?", sell: "How do I sell my app?", setPrice: "Can I set my own price?", listFee: "Is it free to list an app?",
      keep: "How much do I keep?", fileTypes: "What files can I upload?", sales: "Where do I see my sales?",
      approved: "How long until my app is approved?", fee: "What does AppVault take?", support: "An app doesn't work, who helps?",
      safe: "Are the apps safe?", own: "Do I still own my app?", age: "How old do I need to be?", currency: "Which currencies can I use?",
      payWith: "How can I pay?", edit: "How do I update my app?", email: "Is my email shown?",
      updates: "Do updates cost extra?", keyShare: "Can an app be shared?", tooOld: "Am I too old?",
      finishedOnly: "Does my app have to be finished?", reinstall: "How do I get my apps on a new computer?",
    },
  };
  const choiceLabel = (id) => ((CHOICE[path] || {})[id] || CHOICE.all[id] || "");
  // Each of this page's choice buttons, made plain, and the answer it gets.
  // The choice buttons shown so far: only those words, pressed or typed, go
  // straight to their answer (typed anywhere else, they're read as usual).
  const OFFERED = new Set();
  const CHOSEN = new Map(Object.entries({ ...CHOICE.all, ...(CHOICE[path] || {}) }).map(([id, label]) => [plainLabel(label), id]));
  // Words this site doesn't know, or a name: too unsure for a button's answer alone (typedGate).
  const guessy = (typed) => { const t = readText(typed); return foreignOf(t) || new RegExp(`\\b${NAME}\\b`).test(t); };
  // What typed words get on this page: {id, answer(ctx)} or null.
  function resolve(typed) {
    if (!typed || LABELS.has(plainLabel(typed))) return null;
    // 1.40.0: a chooser's button, pressed (or its words typed): that answer.
    const chosen = OFFERED.has(plainLabel(typed)) ? CHOSEN.get(plainLabel(typed)) : null;
    if (chosen && answerFor(chosen)) return { id: chosen, answer: (ctx) => answerFor(chosen)({ ...ctx, label: typed }) };
    const text = readText(typed);
    const parts = partsOf(text);
    if (parts.length > 1) {
      wholeSide = perspectiveOf(text);
      try { return partsResolve(text, parts); } finally { wholeSide = ""; }
    }
    return wholeResolve(text);
  }
  // A question in parts: each part's answer (resolve).
  function partsResolve(text, parts) {
    {
      const found = [];
      let subject = "";
      // 1.39.0: the thing an answer was about is the subject of the next
      // part too ("have you got an app for that, and is it free?": RankUp).
      let missed = 0;
      const SAID = /^\*\*(?:Yes: |No: |Not yet: )?(RankUp|CyberLogix AI|OmniArmor\.ai|Genesis Pro|Genesis|Orbyt|AppVault)\b/;
      for (const part of parts) {
        const named = part.match(new RegExp(`${CONCEPTS.appName.source}|\\b(genesis pro|genesis|orbyt|appvault)\\b`));
        const it = /\b(it|its|it's|they|them|that one|this one|that|this)\b/.test(part);
        const p = !named && subject && it ? `${part} ${subject}` : part;
        if (named) subject = named[0];
        // Every part is answered: a part read on its own words, else with the subject beside it.
        const hit = intentOf(p) || (!named && subject && !it ? intentOf(`${part} ${subject}`) : null);
        if (!hit) { missed += 1; continue; }
        const base = BASE.get(hit[1]) || hit[1];
        const text = String(hit[1]({ label: p }) || "");
        const about = SAID.exec(text);
        if (about) subject = about[1].toLowerCase().replace(/\.ai$/, "").replace(" ai", "");
        // 1.39.0: never the same answer twice (two parts can reach one answer,
        // once with its Yes or No and once without: one paragraph, once).
        const body = briefOf(text).body.replace(/^\*\*(Yes|No)[:.,] +/, "**");
        if (!found.some((f) => f.base === base || f.body === body)) found.push({ id: hit[0], answer: hit[1], words: p, base, body });
      }
      // 1.39.0: a part nothing answered on its own words: the whole question's
      // answer stands in for it, first, when it's a different one.
      if (missed && found.length) {
        const whole = intentOf(text);
        const base = whole && (BASE.get(whole[1]) || whole[1]);
        if (whole && !found.some((f) => f.base === base)) {
          const body = briefOf(String(whole[1]({ label: text }) || "")).body.replace(/^\*\*(Yes|No)[:.,] +/, "**");
          if (!found.some((f) => f.body === body)) found.unshift({ id: whole[0], answer: whole[1], words: text, base, body });
        }
      }
      // 1.42.1 (round-21 review): in Genesis, "does the AI read my idea and
      // could someone steal it" is one privacy answer (nobody sees it), not
      // that plus Orbyt's "it's public, share only what you're happy for
      // anyone to see", which says the opposite, unless Orbyt is asked about.
      if (path === "/genesis" && found.some((f) => f.id === "genesisOwn") && !/\b(orbyt|orbit|showcase|publish\w*|listings?|public)\b/.test(text)) {
        for (let i = found.length - 1; i >= 0; i -= 1) if (found[i].id === "risky") found.splice(i, 1);
      }
      if (found.length > 1) {
        return {
          id: found.map((f) => f.id).join("+"),
          answer: (ctx) => {
            const said = found.map((f) => briefOf(f.answer({ ...ctx, label: f.words })));
            const bodies = said.map((s) => s.body).filter((b, i, all) => all.indexOf(b) === i);
            const tails = [...new Set(said.map((s) => s.tail).filter(Boolean))].filter((t) => !bodies.some((b) => b.includes(t)));
            return [...bodies, ...tails].join("\n\n");
          },
        };
      }
      // Every part asks the same thing ("is my idea safe, or can you see
      // it?"): one answer, read from all the words.
      if (found.length === 1) {
        const f = found[0];
        const all = parts.every((p) => { const h = intentOf(p); return !h || h[1] === f.answer; });
        return { id: f.id, answer: (ctx) => f.answer({ ...ctx, label: all ? text : f.words }) };
      }
    }
    return wholeResolve(text);
  }
  // A question read whole (resolve).
  function wholeResolve(text) {
    // 1.41.0: two different topics asked as a choice ("should I cancel it or share it?").
    const pair = pairOf(text);
    if (pair) return pair;
    const d = decideOf(text);
    if (d && d.choose) {
      const ask = chooser(d.choose);
      if (ask) return ask;
      if (d.tie) return null;
      const top = d.choose.find((id) => answerFor(id));
      return top ? { id: top, answer: (ctx) => hedged(answerFor(top))({ ...ctx, label: text }) } : null;
    }
    return d ? { id: d.id, answer: (ctx) => d.answer({ ...ctx, label: text }) } : null;
  }
  // 1.40.0: "I'm not sure which you mean:", and two or three of the answers
  // it could be as buttons (core: an answer of {text, choices}, opt-in).
  // Each button's words are a question of its own (CHOICE), answered by
  // exactly that answer when pressed (resolve, CHOSEN).
  const NOT_SURE = "I'm not sure which you mean:";
  // 1.41.0: "X or Y" where each side is a different topic of this page:
  // the chooser with both (the whole question's reading first, when it's one
  // of them), not one side's answer as if the other weren't asked.
  function pairOf(text) {
    const at = text.lastIndexOf(" or ");
    if (at < 0) return null;
    const left = text.slice(0, at).trim();
    let right = text.slice(at + 4).trim().replace(/[?.!]+$/, "");
    // 1.42.0: a one-word choice ("on orbyt or appvault") is the other side in the same words.
    const SITE_THING = /^(genesis|orbyt|orbit|appvault|vault|pro|rankup|cyberlogix|omniarmor|showcase)$/;
    if (right.split(" ").length === 1 && left.split(" ").length >= 3 && SITE_THING.test(right) && SITE_THING.test(left.split(" ").pop())) {
      right = left.split(" ").slice(0, -1).concat(right).join(" ");
    }
    if (left.split(" ").length < 2 || right.split(" ").length < 2) return null;
    if (/^(not|no|what|something|anything|so|maybe|whatever|nah|nothing|otherwise|else|even|just|only|whether|if)\b/.test(right)) return null;
    const opener = (/^((?:\w+ ){0,2}?(?:i|we|you|it|they))\b/.exec(left) || ["", ""])[1];
    const a = decideOf(left);
    const b = decideOf(right) || (opener ? decideOf(`${opener} ${right}`) : null);
    if (!a || !b || a.choose || b.choose || answerFor(a.id) === answerFor(b.id)) return null;
    const whole = decideOf(text);
    if (whole && !whole.choose && ![a.id, b.id].includes(whole.id)) return null;
    const first = whole && !whole.choose ? whole.id : a.id;
    return chooser([first, ...[a.id, b.id].filter((id) => id !== first)]);
  }
  function chooser(ids) {
    const labels = [];
    for (const id of ids) {
      const label = choiceLabel(id);
      if (label && answerFor(id) && !labels.includes(label)) labels.push(label);
      if (labels.length === 3) break;
    }
    if (labels.length < 2) return null;
    return { id: "choose", answer: () => { for (const l of labels) OFFERED.add(plainLabel(l)); return { text: NOT_SURE, choices: labels }; } };
  }

  // ---------------------------------------------------------------- 1.42.0: each answer's own words
  // The rules above learned the wordings they were shown, and missed new ones
  // whose words they had never been given ("my business partner wants to
  // work on it from his house while I'm on it too"). So every answer also
  // has a word list, built by tools/pilot_words.js from the answer's own text,
  // its chooser button, and the tuning questions written for it (WORDS,
  // below), as simple stems ("charging", "charged" and "charges" are
  // "charg"). When the rules find nothing, the known words are scored
  // against those lists, each word by how few answers have it (a word
  // every answer has says nothing): a clear winner is answered without a
  // Yes or No; a close call is asked back ("I'm not sure which you mean:").
  // Questions about other subjects never get here (offTopic), and a
  // question needs two telling words for any of this.
  const STOP = new Set(("a an the and or but if so to of for on in at by with from up out off as is are was were be been being am "
    + "do does did done doing have has had having i me my mine myself we us our you your yours he him his she her it its they them "
    + "their this that these those there here what which who whom whose when where why how can could will would shall should may "
    + "might must just also too very really actually please hi hey hello thanks thank ok okay yes no not dont don't im i'm ive i've "
    + "it's what's whats there's thats that's than then any some all each every one ones thing things stuff get gets got getting "
    + "know like want wants wanted go going gonna wanna let lets let's say tell told think xname about into onto over again still "
    + "yet already now even only lot lots bit much many more most other another such same sure way well right new good bad").split(" "));
  // Some forms no ending says ("paid" is "pay").
  const IRREGULAR = { paid: "pay", bought: "buy", sold: "sell", sent: "send", built: "build", made: "make", kept: "keep", lost: "lose",
    gave: "give", given: "give", took: "take", taken: "take", wrote: "write", written: "write", shown: "show", seen: "see", saw: "see",
    children: "child", kids: "kid", kiddo: "kid", people: "person", folks: "person", men: "man", women: "woman", ran: "run", won: "win",
    stole: "steal", stolen: "steal", left: "leave", met: "meet", chose: "choos", chosen: "choos", fell: "fall", felt: "feel" };
  function stemOf(word) {
    let w = word.replace(/'s$|'/g, "");
    if (IRREGULAR[w]) return IRREGULAR[w];
    if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
    if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
    else if (w.length > 4 && /(sh|ch|x|ss|z)es$/.test(w)) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
    else if (w.length > 5 && w.endsWith("ly")) w = w.slice(0, -2);
    if (/([b-df-hj-np-tv-z])\1$/.test(w) && !/(ll|ss|ff|zz)$/.test(w)) w = w.slice(0, -1);
    if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
    return w;
  }
  // The telling words of some (plain) words, as stems.
  const stemsOf = (t) => String(t || "").toLowerCase().replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").split(/[^a-z']+/)
    .filter((w) => w.length > 2 && !STOP.has(w) && !STOP.has(w.replace(/'s$/, ""))).map(stemOf).filter((s) => s.length > 2 && !STOP.has(s));
  // Every answer on this page, and its words as said with no question.
  const answerIds = () => [...new Set((TOPICS[path] || []).map(([id]) => id).concat(Object.keys(MORE)))].filter((id) => answerFor(id));
  function answerText(id) {
    const a = answerFor(id);
    let got = "";
    try { got = typeof a === "function" ? a({ label: "" }) : a; } catch (_) { got = ""; }
    return typeof got === "string" ? got : "";
  }
  // <pilot-words> Written by tools/pilot_words.js (node tools/pilot_words.js): don't edit by hand.
  // Each answer: [words of two or more questions written for it, other telling words of its questions and its own text].
  const WORDS = {
    account: ["login freebi password sign need account requir purchas buy mak download business someth befor use genesis anyth fre","creat profil usernam using register around buyer look email sell upload anywher connect edit lose licenc subscription manag key through browser privat sal start strip sit builder send link appvault see own"],
    age: ["lov shouldnt old year age daughter allow gam click son around kid websit use buy saf sell post sit genesis card put list own anyth plan see orbyt idea","adult alon alright fifteen granddaughter hover invention minimum young internet school startup without join charg access ups permission either younger guardian"],
    anyIdea: ["genesis","garden organis retir club littl business help plan idea event stall decid job servic fit talk pick hid launch small anyon pric someth step day start work own person fre"],
    appAbout: ["availabl play rankup cyberlogix restaurant launch exact freezer omniarmor kid stor chor mak","simpl boss ipad actual argu break dish great bakery releas call android explain count daughter ready household non routin deadlin checklist development safety alarm hear join fridg access early day open horizyn mtrx"],
    appPrice: ["android iphon computer chor run rankup phon work sit","aged english nightmar product sorry everywher hous singl soon wonder basical becaus around honest stor alarm theyr set arent development hear cant access giv pric early day cost open"],
    appWhen: ["availabl play rankup cyberlogix restaurant launch exact freezer omniarmor kid stor chor mak","simpl boss ipad actual argu break dish great bakery releas call android explain count daughter ready household non routin deadlin checklist development safety alarm hear join fridg access early day open horizyn mtrx"],
    approved: ["ago till long approval hour liv approv befor list tak show","reject submit normal visibl listing isnt post someon after check send person project wait text set connect edit web fil goe onc until chang public manag buyer account sal strip link email sell see horizyn pay mtrx"],
    apps: ["today soon use com","exist salon owner part everywher click wonder basical becaus beta ready download finish anyth work plan pilot extra hear question optional answer review cyberlogix access pro rankup omniarmor pitch early turn partner day open builder appvault sell investor pay fre show idea orbyt genesis project"],
    appvault: ["gam sell appvault person orbyt","orbit differenc between stor copy charg build through differ plus claim web minus ownership equity els fee licenc make mov run cut pric brows card download key buyer finish month never partner sal tim strip money sit builder buy link noth investor own use tak"],
    appvaultFee: ["tak","profit appvault sell mtrx genesis claim minus ownership equity els fee cut card sal cost open strip builder noth own horizyn keep fre show list orbyt project"],
    askLimit: ["reset leave limit question ask box day answer genesis stop tim fre","dayly unlimit helper break used honest reply someth befor daily longer setting few arent hour choos word grown stor giv pro key month help need send anyth own"],
    avPlatforms: ["","galaxy samsung linux abov mac mark window ipad platform devic android filter iphon web run brows card phon browser see use list"],
    both: ["later both today pick sell finish put appvault investor orbyt start show genesis","pitch plan idea project either whil fill form feedback onc stay partner build sal tak horizyn fre mtrx"],
    browseFree: ["","charg brows someon anyth investor using includ between deal feedback optional publish review anyon mov pitch account look through contact cost befor money builder noth see pay fre show orbyt project"],
    build: ["groom guy build dog business writ mak genesis pay","websit help person mtrx futur yourself direct founder doesnt never partner shar contact plan investor tak horizyn keep fre show idea orbyt project"],
    bundle: ["bundl kitchen per safety","shop checklist together alarm payment fridg business omniarmor pric cost trial inspection location pharmacy temperatur caf restaurant soon includ whil development fill freezer school cyberlogix pro month check day open see fre"],
    bundleTerms: ["bundl tie kitchen whenever per safety stop contact","quit roll lock shop checklist together alarm cancel payment fridg business omniarmor pric month cost term location set arent whether sign isnt cyberlogix doesnt ask tim open befor sit anyth see orbyt"],
    checkout: ["","buyer money detail checkout reach goe licenc make seller pag brows card key account never privat sal strip builder buy link appvault own tak horizyn pay mtrx"],
    classUse: ["project","youth class teacher whol club year genesis view student younger import devic parent computer fil under press publish cant stay download account shar browser open start send plan see own use fre show idea orbyt"],
    contact: ["lik behind hold messag happen founder reach contact investor without delet stop person someon list through project orbyt","green loop ring angel kettl team touch club invest talk next public pitch turn privat send sender direct deal reply address join answer brows manag writ doesnt never partner com tim builder"],
    contactUs: ["speak human partnership support actual touch somebody reach company talk email someon contact person mtrx","arrang customer media offic responsibl social telephon sensor hold team best mail problem number address real quickest mtrxhorizyn hom within invest form reply question pag writ help partner day com builder buy investor use horizyn"],
    copy: ["nick steal someon company copy idea put list project","dangerous copi stranger trust onlin somebody honest isnt equity post after stop person keep mtrx show confidential display happy includ remov ownership deal listing join until anyon public cut doesnt shar mak anyth see own tak horizyn orbyt"],
    cost: ["wonder brother different review pitch fre long put cost investor brows two messag charg pay list orbyt money anyth look project tak builder see show idea","candl skat catch approval backer shop around founder listing refund feedback post business pric someon check lat strong usual write fix full hour within"],
    currency: ["euro","currency charg convert australian canadian pound whatever dollar checkout bank pick pric brows card buyer sal strip builder appvault use tak horizyn pay mtrx list"],
    deleted: ["accidental history accident delet mistak clear back project plan","forever whol press lose after help browser idea brought restor latest backup bring cloud import anywher choos fil saf under next cant copy pro download com tim send noth use genesis"],
    eaConfirm: ["cam sign through email","confirmation waitlist confirm access early turn never noth list junk didnt folder spam address press isnt until delet after finish check day com open send link"],
    eaFree: ["early access later sign join charg cost fre list","catch money anyth commit decid unsubscrib click leav pick never day open link email pay"],
    early: ["early access sign rankup launch join omniarmor list","tester releas everyth beta daughter hear find youd leav pick cyberlogix day open email"],
    easy: ["clu walk cod school dog genesis use someon help need anyth idea","complicat tech chrom young chromebook install requir daughter year phon browser email plan project easy begin few thre exampl word computer typ question try lin small tick answer turn writ nam account step first tim start mak noth"],
    edit: ["spot typo fix updat chang remov after post later messag hid list pric turn stop nam sal project","spell ther take mistak description spam upload edit down websit version delet send link investor person hidden text quick yourself connect fil until anyon public manag buyer check privat strip befor email"],
    email: ["number everyon stor email card address saf typ see investor seller sit privat show person keep list project","addy nervous personal random info visitor mail visibl backer public phon look partner shar idea orbyt privacy text total detail becaus reply licenc messag manag writ key someon buyer doesnt never contact"],
    equity: ["land slic startup investment company shar equity tak money mtrx orbyt own idea use","privileg suppos youll percentag owed backer rais someth investor keep list genesis project whatever ownership els mov stay cut never through browser sal mak appvault noth horizyn fre"],
    example: ["idea","suggest stuck school someth help need genesis project annoy easier pal remind houseplant forget week exampl later try small giv start mak plan see own person keep"],
    export: ["print teacher laptop everyon mum bring read week plan brother phon computer mov two without next post send business look shar privat project see partner work genesis use email person","accountant across sister swap switch export cooky forget tablet write devic onlin clear everyth together nobody carry themselv tidy backup"],
    feature: ["featur top pay project","homepag choos person show favourit category search platform description clear filter newest approv nobody pick lin stag find pric buyer nam doesnt help look partner first builder appvault sell investor horizyn mtrx list orbyt"],
    fee: ["seller tak fee sal buyer appvault pay keep","compar appl besid percentag away cancel charg sell claim minus ownership equity els cut card cost open strip builder noth own horizyn fre mtrx show list orbyt project"],
    feeOnTop: ["","best checkout top goe fee pag pric brows card never shar com strip builder own horizyn pay mtrx list"],
    figures: ["look person put use money mak sell investor genesis project orbyt","definit grandad visit revenu wifi chromebook school last nobody websit whether listing without year chang fridg valuation figur profit user invest talk publish doesnt shar sit horizyn mtrx"],
    fileTypes: ["upload fil big typ","biggest format allow appimag archiv deb dmg exe installer msi pkg refus rpm tar zip apk whatever instead web onc els giv manag buyer check privat befor anyth link email sell own list"],
    finished: ["happen step last finish after","beta genesis world fill ready button form reach both next buyer partner build through contact sal start strip builder appvault sell investor tak horizyn pay keep fre mtrx show idea orbyt project"],
    finishedOnly: ["beta half finish prototyp post version need build sell list idea project","literal enough make early someth befor work noth orbyt welcom fil onc stag buyer check appvault see fre show"],
    firstStep: ["sav next first project idea plan","yesterday final overwhelm task treat begin said worri somewher half down year lose chang subscription writ exampl try step browser start work see"],
    fit: ["paperwork restaurant temperatur bakery track safety kid top chor freezer anyth fridg run help small check keep need","calibrat canteen childminder died electrician food health holiday mess nursery pharmacist roofer rung staff useful warm sound fami household routin deadlin call fit checklist count development instead alarm hear cyberlogix business access"],
    form: ["orbyt mtrx","crowdfund fancy groomer market plac littl prototyp form founder talk find phon someon look partner build recommend resell sound conversation offer showcas connect invest investment pick try join lin company back mov business run access brows early someth shar day through contact first open start need money builder"],
    free: ["catch somewher cost anyth genesis use pro fre need pay","export register trust beta sign phon finish first pilot extra grown feedback onc optional publish answer review stay pitch month account help browser ask start befor noth person show idea orbyt project"],
    genesis: ["start mak genesis","daughter idea easy thre exampl try launch spark lin small tick stay turn writ nam account step browser tim need plan fre"],
    genesisOwn: ["read typ anyon see idea writ plan mtrx own genesis project","automatical steal stranger brother laptop stor charg shar privat investor keep ever unless few leav yourself arent choos ownership word question equity goe lin answer stag public cut nam account never browser ask send noth tak horizyn show orbyt"],
    genesisSell: ["onc sell stag mak build money finish idea genesis","ready quick fill form lin els public seller after buyer nam check through sal strip appvault noth tak horizyn pay mtrx project"],
    genesisShow: ["investor show plan idea project","front load find finish money person younger guardian quick fill parent reach publish public after check never partner contact builder email keep fre list orbyt"],
    greet: ["","below fit pilot form typ try without next seller key step help appvault own pay fre show idea genesis project"],
    hide: ["paus hid week whil down delet tak list project orbyt","invisibl summer forever offlin possibl instead later keep leave hidden press year lose until messag manag turn privat com send link email noth use show"],
    howMany: ["look person put use money mak sell investor genesis project orbyt","definit grandad visit revenu wifi chromebook school last nobody websit whether listing without year chang fridg figur visitor track newest straight arent count pilot approv today sign goe anyon messag brows manag account doesnt shar contact privat sal first"],
    howPitch: ["websit put pitch list link idea project","skat submit fancy groomer market approval bakery wher shop plac fill littl prototyp form long founder http guardian short confidential display description box thre parent button under press optional publish lin tick stag pag nam look never ask email noth own use show"],
    idea: ["walk clu dog cod help idea start someon mak genesis","cool garden organis retir final overwhelm treat begin said worri basical club daughter year subscription never futur easy great direct thre founder launch spark lin small tick stay turn writ nam step partner build browser contact tim plan investor keep"],
    invest: ["becom chat rout angel best itself invest company back investor mtrx horizyn put money buy","shareholder possibl launch cyberlogix look shar befor conversation offer instead within investment reply talk real brows day contact start sit builder noth use person orbyt project"],
    investorCheck: ["investor check orbyt","verifi verify meet scam detail happen spam bank invest real stop contact send person idea introduc succ careful advic proper sender allow tru agre password theyr deal reply whether address isnt goe join anyon els messag public brows manag someth turn doesnt look partner ask com tim"],
    keep: ["fee cut sal tak sell keep","besid cancel seller after buyer cost appvault mtrx minus exampl payment els charg pric card month strip befor noth own horizyn fre"],
    key: ["key licenc purchas lose computer download buy stop find pay work person","licens macbook pass pirat reinstall friend round fami mistak wher onlin laptop isnt without post buyer fail valid end old whether try onc payment until subscription month never privat ask com tim strip mak builder send link appvault"],
    keyShare: ["friend pass pirat round brother key licenc stop giv without copy person use pay","flatmat split ladder fami purchas word both cancel month shar old whether els someon check com mak builder buy send link appvault work own fre"],
    listFee: ["dev solo fee seller month put list","charg download someon anyth els card sal cost strip sell noth own tak horizyn pay fre mtrx"],
    lookFilter: ["fund filter investor look project see money","cofounder sort theyr invest startup investment after need show further narrow abov choos founder feedback onc stag partner contact builder use list"],
    lostLink: ["edit delet link lose email manag cant chang back find list","mail anywher updat messag after help privat need send project went inbox search mtrxhorizyn used yourself button address anyon public nam com keep orbyt"],
    made: ["tru legit behind honest company run look","offenc seem team actual laptop real make business contact mtrx independent softwar parent pilot small cyberlogix rankup omniarmor writ sit appvault horizyn orbyt genesis"],
    many: ["thre put tim project idea plan list","limit post business show spac switch progress plac hour between sav under press pag manag step check day browser privat open start link own use tak orbyt"],
    moveOn: ["skip apply rid step order singl wher stag exact prototyp button post mov need finish hid spark build next tick befor idea list own project","ahead complet irrelevant jump literal enough task shop half away remov launch chang early someth doesnt feel lock best fit later back stay browser com"],
    myVault: ["","both find everyth purchas cancel cant licenc download key month privat open buy send link appvault email use fre list"],
    nickname: ["instead under real make nam put list project","pseudonym allow different investor nicknam display form reach typ doesnt never contact builder email use person show"],
    noInstall: ["","chrom install requir browser need anyth genesis dat internet offlin tablet chromebook laptop sav phon account open start work noth keep fre idea project"],
    noJoin: ["login password sign need account mak use genesis anyth","using register requir around look befor email everyon hear join cyberlogix access rankup omniarmor early day open start appvault noth horizyn fre mtrx idea orbyt"],
    noPay: ["fund through investor charg orbyt brows shar gam buy messag money sit pay sell someon anyth look person project","kickstarter stak kettl crowdfund backer rais basical club around bank startup founder listing copy cost send offer showcas investment between deal feedback optional publish review mov pitch buyer finish partner contact"],
    noSync: ["edit hous possibl together founder both laptop liv two business plan partner tim work","simultaneous cofounder sync friend different whil between person genesis latest unless import yourself anywher newest fil under press back make turn download browser open send noth tak project"],
    notGenesis: ["logo design cod websit genesis mak","brand draw program spit video pictur itself writ build work plan either setting word grown question launch spark small tick answer cant turn key doesnt step help through ask start own person horizyn mtrx idea project"],
    notGenesisOk: ["make genesis project","notion used somewher post need show bring yourself fill form public doesnt check shar com befor own person list idea"],
    offline: ["internet wifi without use genesis work","offlin chromebook school phon need plan connection backup cloud install leav onlin whil sav lose tick answer pro pag writ key step browser ask open noth keep project"],
    orbytCut: ["land slic percentag investment company shar tak orbyt money mtrx","privileg suppos youll fund owed backer rais startup equity investor keep list idea project different direct between deal feedback optional publish review els mov cut pitch finish partner through contact sal befor appvault sell noth horizyn pay fre show"],
    orbytName: ["orbyt","crowdfund fancy groomer market plac littl prototyp founder find phon look build cost anyth work noth conversation showcas direct within reply real try company mov messag business access cut brows early partner day through contact first open start money builder buy investor own use person tak horizyn keep mtrx"],
    orbytText: ["orbyt","crowdfund fancy groomer market plac littl prototyp founder find phon look build cost anyth work noth conversation showcas direct within reply real try company mov messag business access cut brows early partner day through contact first open start money builder buy investor own use person tak horizyn keep mtrx"],
    own: ["own idea appvault sell use keep mtrx list","mean after shar genesis copi claim confidential display happy includ rul remov cod ownership deal listing hid equity join until copy delet anyon els stay public cut manag doesnt sal tim mak anyth link noth see person tak horizyn show orbyt project"],
    paid: ["tax requir bank account strip sell sal need seller pay money start befor","mandatory besid paypal connect copy after first receipt vat apply dashboard theyr wrong straight gon minus refund goe fee charg someth card buyer look ask builder own tak horizyn keep mtrx"],
    payWith: ["accept method paypal saf payment card pay","appl info number bank privat keep separat detail offer checkout reach pag brows never through strip appvault own horizyn mtrx"],
    pilot: ["real pilot person","robot corner helper setting leav explain straight choos grown typ question answer company pag key help never browser sit send anyth noth own horizyn mtrx idea orbyt genesis"],
    pitchHelp: ["pitch writ help","short character houseplant forget exact pilot exampl later under lin chang nam doesnt ask tim start plan person keep idea genesis"],
    platforms: ["android iphon computer chor run rankup phon work sit","aged english nightmar product sorry everywher hous singl soon wonder basical becaus around honest stor alarm theyll dat non tablet install arent development today hear access early doesnt day browser first com open appvault noth horizyn mtrx orbyt genesis"],
    pocket: ["chor android hous iphon rankup kid dad computer phon run anyth help work sit","earn grandson lazy teenager housework aged english nightmar pocket product round sorry wont argu dish everywher photo proof record screen child tap owed set development approv grown hear access early day open money keep show"],
    privacy: ["advertiser flog information spammer data wait saf anyon join email sell shar sit list","personal ever cooky track legit spam address sign year company plan horizyn keep mtrx show ads privacy visitor read devic leav showcas straight littl pilot choos word reply goe answer messag stay public pag key account"],
    proCancel: ["pro cancel end stop subscription genesis pay","anytim bail grab penalty unsubscrib button without payment next month plan part itself last under until chang stay pag manag turn key browser first tim open strip email own fre"],
    proPrice: ["year pro whol per pric","annual cheaper month cost genesis itself grown cancel optional tim see pay fre"],
    proRefund: ["refund pro","back money genesis hand law mtrxhorizyn touch full happen straight away end hom button last address cancel payment next until make subscription pag manag stop help through com tim strip email noth tak pay"],
    proRenew: ["renew automatical pro month","manual itself payment until subscription charg card stop cost need money keep genesis take end last cancel year stay pag manag tim open strip noth plan own pay fre"],
    proVs: ["professional catch worth pro mean developer somewher fiv cost explain genesis month fre per anyth need use giv isnt money pay pric build","credit bail grab penalty differenc ever export register trust used everyth iphon beta exact down honest four longer plus tidy backup cloud import week websit word extra"],
    projects: ["sav next first project idea plan","yesterday final overwhelm task treat begin said worri somewher half down year lose chang subscription writ exampl try pag browser start work see keep show genesis"],
    promise: ["use money mak sell genesis person project","guarante definit grandad revenu wifi chromebook school investment last websit whether without year chang fridg make push promis touch description clear newest nobody listing pick lin cant anyon brows nam doesnt help look partner first investor horizyn mtrx show orbyt"],
    public: ["nick steal someon company copy idea put list project","dangerous copi stranger trust onlin somebody honest isnt equity post after stop person keep mtrx show confidential display happy includ remov ownership deal listing join until anyon public cut doesnt shar mak anyth see own tak horizyn orbyt"],
    refund: ["refund job mistak back order buy money doesnt someon buyer phon work","policy crash owed click problem said sort talk cancel open support dashboard wrong rul remov gon purchas answer licenc seller someth key stop ask first com strip builder link appvault horizyn mtrx"],
    reinstall: ["developer updat bring version buy pay","twic releas extra both find charg after cost newest approv computer cant licenc download key privat open send link appvault email use fre list"],
    remove: ["down tak project","forever delet list orbyt instead press hid lose until manag privat send link email noth show"],
    resend: ["ladder reinstall laptop word anywher download find lose computer cant buy link key licenc email never pay","didnt macbook wher purchas back buyer help send appvault cam folder password used spam typ subscription account check privat need noth use"],
    reviewAbout: ["reckon wast review pitch dollar mat long post money cost","worth till servic approval refund feedback pric befor need show list strong usual write agre fix full checkout hour ready within grown whether isnt without goe optional payment publish next cant subscription writ nam step day through privat first strip"],
    reviewTime: ["review back pitch","fast long promis usual full hour within extra later refund feedback optional publish day first befor tak pay fre show project"],
    reviewWho: ["human read review pitch real writ person","follow instruction automatic servic agre rul checkout instead extra grown feedback goe optional publish cant nam check first befor send email horizyn pay fre mtrx show idea project"],
    risky: ["nick whol saf put someon idea privat plan show investor project","world dangerous copi visibl everyon steal stranger trust onlin somebody instead honest isnt company copy business risky confidential happy includ ownership listing reach hid equity delet anyon stay public cut manag look never shar contact tim builder anyth link"],
    safe: ["virus scam saf steal check post card download someon idea","malwar wreck guarante info nick legit number somebody spam whol investment isnt business stop privat send calm fully sha inbox test promis take agre happy wrong detail rul checkout edit down gon choos purchas deal reply whether fil listing reach"],
    sales: ["","payout dashboard minus payment fee manag card privat sal open strip link sell see keep show"],
    saved: ["tab clos los history wip clear cooky everyth data forget write sav happen delet stor plan browser lose project genesis","incognito refresh remember shut tomorrow automatic accident automatical yesterday tablet somewher half laptop computer press next backup cloud devic anywher arent under until copy stay pro download account privat com"],
    scam: ["featur normal number sort guy cod fee someon messag ask account through list pay orbyt","blok boost upfront meet card money investor project careful advic proper sender wont mtrxhorizyn agre password worri detail becaus bank address anyon mov manag turn doesnt check help never contact privat com tim befor builder"],
    sell: ["mac requir sell beta strip finish account someth need start befor plan genesis","programm spar mandatory window student dollar offer iphon away make seller step work category platform quick description upload connect direct web lin giv public pag pric manag after buyer month nam check never privat sal tim link"],
    setPrice: ["currency euro set pric charg away month giv fre","cheapest giveaway maximum decid possibl choos later chang seller noth keep mtrx list australian canadian pound dollar pick manag check privat sal tim befor link sell own tak horizyn show"],
    shares: ["shar through buy sit orbyt project","fund rais startup money sell investor outsid advic part proper offer investment between deal isnt payment cant cut partner contact builder noth tak horizyn mtrx show"],
    skip: ["skip apply rid step order singl wher stag exact button mov hid spark next tick befor finish need own idea","ahead complet irrelevant jump task shop away remov launch chang doesnt build through first plan hidden fit under press back stay browser com tim project"],
    sparkStage: ["","point spark stag solv sentenc problem nobody talk pick question launch small els nam step check build day first start plan use person idea genesis project"],
    sparkWhat: ["spark today","daily mean streak question answer flow lin small stag writ nam day first keep idea genesis project"],
    stage: ["prototyp post need build finish idea list project","literal enough half early someth work noth orbyt clear filter pick launch stag look partner first investor show"],
    start: ["walk clu begin dog cod help idea someon genesis","garden organis retir final overwhelm treat said worri basical club explain year subscription never first start easy thre exampl try launch spark lin small tick stay turn writ nam account step browser tim need plan fre project"],
    steps: ["step","total whol long back stag plan list job different fit order exampl hid try launch spark small tick build start own idea"],
    story: ["chart confus seem child random sensor softwar restaurant chor company exact mak kid fridg business run sit horizyn mtrx","husband kind connection behind scam fami great sentenc legit explain plac startup websit between real cyberlogix important matter slip family household routin deadlin call checklist together count freezer hom top safety"],
    subscription: ["cancel month subscription charg end card buy sell befor need keep","anymor cancell shift swap tidy whenever away sign after buyer stop plan subscriber subscrib last whether payment until licenc pric key through ask tim strip appvault work tak horizyn pay fre mtrx"],
    summary: ["exact sit orbyt genesis","sentenc short legit explain plac today spark lose answer help appvault horizyn keep mtrx enquiry bottom family quickest category search streak unless enough platform quick theyr everyth filter showcas development direct hom ready thre web invest minus exampl extra reply hear press feedback question try goe"],
    support: ["broken crash talk help buy contact keep","maker planner whoever pocket wont developer problem order reach someon doesnt build open work support dashboard fix wrong rul remov gon refund answer cant licenc make run seller pag someth key ask first com strip builder link appvault email horizyn mtrx"],
    talkFirst: ["build first","better user down talk writ after person idea lay simplest decid sentenc problem wrong deal real version try goe spark step day browser ask start befor mak anyth plan fre genesis"],
    threeTools: ["","tool thre turn after finish step partner sal start builder buy appvault sell plan investor tak horizyn fre mtrx show idea orbyt genesis project"],
    time: ["long tak","till normal visibl approval hour post list minut usual full few fill within extra refund goe onc optional review public pitch check day com email horizyn mtrx show project"],
    tips: ["short pitch writ help look mak see person list project","buddy draft interest stand study student bakery nobody listing find investor demo learnt notic plain scroll understand youv progress far description filter newest honest founder talk both pick version feedback onc optional publish lin review stag giv pag someon nam"],
    tooOld: ["","upper permission age break guardian limit old parent nobody small tick anyon stay seller brows after buyer account step tim start sit mak use show idea genesis project"],
    unsub: ["","mind newsletter unsubscrib whenever later sign chang access early stop email list bottom privacy mail click read button address delet pag link work own tak"],
    untick: ["step tick","unclick undo accidental accident skip back need untick tap lock progress mistak box straight updat both stay browser com open work noth project"],
    updates: ["developer updat bring version buy pay","twic releas extra charg after cost alway subscrib whenever whil newest approv last purchas fil licenc download month check first tim builder send link appvault keep"],
    versus: ["differenc between gam appvault orbyt sell","orbit different copy charg through person els mov buyer finish sal strip money noth use tak horizyn pay keep fre mtrx show project"],
    what: ["buy","away appvault differ plus claim web minus ownership equity els fee licenc make run cut pric brows card download key finish month never partner sal tim strip sit builder link sell noth investor own tak horizyn keep fre mtrx show orbyt project"],
    when: ["cash arriv somebody long bank sal money after pay seller see buy account","payout paypal week connect reach until copy someon first strip befor sell schedul hold dashboard straight minus goe fee manag card never open send link own horizyn keep mtrx show"],
  };
  // </pilot-words>
  // Each page's word lists, scored: {id: {stem: weight}} and how telling each stem is (fewer answers, more telling).
  let wordIndex = null;
  function indexOfWords() {
    if (wordIndex) return wordIndex;
    const lists = new Map();
    for (const id of answerIds()) {
      const w = WORDS[id];
      if (!w) continue;
      const m = new Map();
      for (const s of w[1].split(" ").filter(Boolean)) m.set(s, 1);
      for (const s of w[0].split(" ").filter(Boolean)) m.set(s, 2);
      lists.set(id, m);
    }
    const df = new Map();
    for (const m of lists.values()) for (const s of m.keys()) df.set(s, (df.get(s) || 0) + 1);
    const n = lists.size || 1;
    const idf = new Map([...df.entries()].map(([s, k]) => [s, Math.log(1 + n / k)]));
    wordIndex = { lists, idf };
    return wordIndex;
  }
  // The answers some words point to, best first: [{id, score, hits}] (hits: how many telling words matched).
  function wordsPick(t) {
    const { lists, idf } = indexOfWords();
    const asked = [...new Set(stemsOf(t))];
    const out = [];
    for (const [id, m] of lists) {
      let score = 0;
      let hits = 0;
      for (const s of asked) {
        if (!m.has(s)) continue;
        const k = idf.get(s) || 0;
        score += m.get(s) * k;
        if (k >= 1.5) hits += 1;
      }
      if (score > 0) out.push({ id, score, hits });
    }
    return out.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  }

  // `match` (core 1.4.2): more words a typed question may use for each of
  // these answers, with no AI key ("What is Genesis?", "Is it free?", "When
  // does RankUp open?", "Do you reply?"). One typed word that is listed is
  // enough, so a word is listed on one answer per page only, and never a
  // word another answer's label has ("idea" is "Help with my idea"'s),
  // except the few listed on purpose (below, and SHARED in
  // tests/js/site_pilot_answers.test.js).
  // 1.28.0: the topics above have their words here too (at most 20 an answer:
  // the core reads no more), so the typed question reaches one answer.
  const MATCH = {
    // 1.29.0: "kids" and "families" were the same words as "kid" and
    // "family" once made plain, so they made room for "teen" and "use" ("Can
    // kids use this?", answered with the site's age rules: TOPICS).
    fit: ["family", "kid", "child", "children", "teen", "parent", "chore", "business", "restaurant", "kitchen",
      "fridge", "freezer", "safety", "compliance", "suit", "best", "right", "choose", "pick", "use"],
    // 1.29.0: and what the site keeps ("Is my info private?", answered by
    // the privacy topic), moved here from "Explain this page" to make room.
    ready: ["ready", "today", "now", "available", "use", "try", "live", "working",
      "data", "safe", "privacy", "private", "secure", "security", "track", "info", "information", "cookie", "personal",
      "appvault"],
    // "Is Genesis free?" (home, 1.28.0): Genesis itself, and money.
    free: ["genesis", "free", "cost", "much", "price", "pay", "paid", "money", "pro", "charge", "subscription"],
    // "Help with my idea": starting, an idea of one's own, an example idea.
    idea: ["start", "begin", "game", "invent", "invention", "plan", "planner", "give", "suggest", "example", "app"],
    apps: ["rankup", "cyberlogix", "omniarmor", "open", "opening", "launch", "release", "coming", "soon", "date", "early", "access"],
    orbyt: ["orbyt", "pitch", "showcase", "partner", "invest", "investor", "contact", "work"],
    // Home (1.29.0): "How old do I have to be?", "Is there an age limit?",
    // "I'm 12, can I use this?", on "What is Orbyt?" (the age rule is Orbyt's).
    homeAge: ["old", "age", "limit", "im", "10", "11", "12", "13", "14", "15", "16", "17"],
    // 1.29.0: "start" and "begin" are here on Genesis, not on "Help with my
    // idea", so "How do I start a project?" finds one answer (the start
    // topic: "Help with my idea"'s answer) and a plain "How do I start?" too.
    projects: ["project", "projects", "saved", "save", "list", "mine", "progress", "stage", "done", "where", "keep", "lose", "lost", "backup",
      "start", "begin"],
    next: ["next", "step", "steps", "todo", "continue", "tick", "task"],
    spark: ["spark", "sparks", "prompt", "daily", "today", "streak", "challenge"],
    // "Which form is for me?", and (1.28.0) who may show a project: "I'm 16, can I show it?"
    // 1.29.0: the ages themselves are on Orbyt's "Help with my idea" (orbytIdea).
    form: ["form", "path", "investor", "invest", "buy", "business", "partner", "orbyt", "pitch",
      "im", "age", "old", "young", "younger", "teen", "kid", "child", "project", "listing", "showcase"],
    after: ["reply", "person", "human", "real", "read", "answer", "email", "hear", "back", "long", "wait", "days", "keep", "delete"],
    // 1.29.0: "Is a human writing my review?", "How fast is the review?",
    // "How long does it take?" ("long" is on "What happens after I send?" too).
    review: ["review", "price", "cost", "pay", "paid", "money", "much", "free", "charge", "refund", "stripe", "take", "written", "writes", "ai",
      "writing", "robot", "long", "fast", "quick"],
    // 1.29.0: "game" ("Can you make my game?"), off Orbyt's "Help with my idea".
    own: ["own", "owns", "owner", "ownership", "mine", "build", "without", "steal", "copy", "publish", "share", "secret", "safe", "rights", "app", "make", "create",
      "game", "appvault", "sell"],
    // AppVault's page (1.32.0): what it is and its cut; how sellers are paid
    // (and refunds and tax); licence keys and downloads.
    appvault: ["appvault", "vault", "store", "marketplace", "library", "buy", "sell", "selling", "fee", "cut", "percent", "cost",
      "price", "free", "difference", "different", "versus", "share", "sale", "list"],
    sellers: ["seller", "payout", "stripe", "bank", "earn", "earnings", "keep", "card", "payment", "refund", "refunded",
      "tax", "taxes", "vat", "connect", "account", "money", "back"],
    // "How do I sell my app?" on AppVault (1.34.0): selling, and what a
    // seller asks next ("Who owns my app?", "Can I sell a subscription?", "Is
    // my email private?", "How long until it's approved?").
    sell: ["sell", "selling", "list", "upload", "publish", "own", "subscription", "cancel", "edit", "listing", "email", "private",
      "until", "approved", "see", "18"],
    licence: ["key", "keys", "license", "licence", "code", "serial", "activate", "activation", "valid", "check", "download",
      "downloads", "file", "install", "lost", "new", "subscription", "cancel", "monthly", "link"],
    // "Explain this page" with no key: the page itself, a hello, Pilot, and
    // (home) who made the site and what it keeps.
    explain: {
      // 1.29.0: more ways to say hello ("yo", "good morning").
      "/": ["page", "here", "site", "website", "pilot", "hi", "hello", "hey", "hiya", "yo", "good", "morning", "afternoon", "evening",
        "made", "built", "created", "company", "founder"],
      "/genesis": ["page", "here", "site", "hi", "hello", "hey", "hiya", "pilot", "genesis", "pro", "free", "cost", "much", "price",
        "pay", "paid", "money", "subscription", "good", "morning"],
      "/orbyt": ["page", "here", "site", "hi", "hello", "hey", "hiya", "yo", "good", "morning", "afternoon", "evening", "pilot"],
      "/appvault": ["page", "here", "site", "hi", "hello", "hey", "pilot", "old", "age", "young", "teen", "18", "parent", "guardian",
        "kid", "child", "im", "13", "15", "16"],
    },
  };
  // Words listed on purpose although another answer's label has them: "app"
  // ("I have an idea for an app", home and Genesis; "Can you build my app?"
  // on Orbyt, where "Help with my idea" doesn't list it); on Genesis "saved"
  // and "keep" are on "Show my projects" and "Help with my idea" both, so
  // "Is my idea saved?" and "Where are my saved projects?" each find theirs
  // (1.29.0: "lose" and "lost" too, for "Will I lose my idea?").
  // 1.29.0: on Orbyt, "Help with my idea" also has the ages a visitor types
  // with "send" or "idea" ("I'm 11, can I send an idea?", "i am 10 can i send
  // my idea"; the age topic answers) and "submit"; "game" is on "Who owns my
  // idea?" there ("Can you make my game?"). On Genesis "start" and "begin"
  // are on "Show my projects" (MATCH.projects).
  const ideaMatch = path === "/orbyt"
    ? MATCH.idea.filter((w) => !["app", "game", "start"].includes(w)).concat(["submit", "10", "11", "12", "13", "14", "15", "16", "17"])
    : path === "/genesis" ? MATCH.idea.filter((w) => w !== "start" && w !== "begin").concat(["saved", "keep", "lose", "lost", "disappear", "gone"])
      : MATCH.idea;
  // 1.34.0: the words each page's answers need so the builders' questions
  // ("Does Orbyt take a cut?", "How much do I keep?", "Who owns my app?",
  // tests/js/site_pilot_answers.test.js) reach an answer on that page: [added,
  // taken off]. The core picks an item only when no other has as many of the
  // typed words, so a question's words sit together on one item; the topics
  // above then give the right reply whichever item that is.
  const TUNE = {
    "/": {
      idea: [["own", "sell"]],
      explain: [["share", "mtrx"], ["here"]],
      free: [["take", "cut", "equity", "orbit", "appvalt", "really"]],
    },
    "/genesis": {
      idea: [["mtrx"]],
      orbyt: [["free", "take", "cut", "equity", "put", "safe", "16", "publish", "appvault", "find", "orbit"]],
      explain: [["make"], ["free"]],
      apps: [["sell"]],
    },
    "/appvault": {
      orbyt: [["free", "difference", "versus", "diffrent", "orbit"], ["work"]],
      explain: [["buy", "app"], ["18", "here"]],
      appvault: [["account", "safe", "take", "equity", "percentage", "buyer", "sign", "acount", "work", "payout", "refund"],
        ["sell", "selling", "list", "buy", "cost", "free", "difference", "versus", "library", "store", "marketplace"]],
      sellers: [["cost", "paid", "much", "make", "payed"], ["payout", "refund", "refunded", "account"]],
      licence: [["charge"], ["subscription", "cancel"]],
    },
  };
  // On Orbyt each list is given whole, one set with Pitch Review on and one
  // with it off: its button ("What's a Pitch Review?", or "Bring a Genesis
  // project") holds different words, and the price words move with it.
  const ORBYT_COMMON = {
    idea: ["begin", "invent", "invention", "plan", "planner", "give", "suggest", "example", "submit",
      "10", "11", "12", "13", "14", "15", "16", "17", "publish"],
    own: ["app", "own", "owner", "ownership", "mine", "build", "without", "steal", "copy", "share", "secret", "safe", "rights",
      "make", "create", "game", "sell"],
    apps: ["appvault", "rankup", "cyberlogix", "omniarmor", "open", "opening", "launch", "release", "coming", "soon", "date",
      "early", "access", "diference"],
    form: ["pitch", "form", "investor", "invest", "buy", "business", "partner", "orbyt", "im", "age", "old", "young", "teen", "kid",
      "project", "showcase", "contact", "difference", "reach", "builder"],
  };
  TUNE["/orbyt"] = review ? {
    ...ORBYT_COMMON,
    explain: ["page", "here", "site", "hi", "hello", "hey", "hiya", "yo", "good", "morning", "afternoon", "evening", "pilot",
      "until", "go", "live", "till", "scam"],
    after: ["long", "reply", "person", "human", "real", "read", "answer", "email", "hear", "back", "wait", "keep", "delete",
      "private", "remove", "see", "edit", "change", "listing", "approved"],
    review: ["long", "review", "price", "cost", "pay", "paid", "money", "much", "free", "refund", "take", "written", "writes", "ai",
      "writing", "robot", "fast", "cut", "equity", "commission"],
  } : {
    ...ORBYT_COMMON,
    // The button's own name holds "project", so the form doesn't.
    form: ORBYT_COMMON.form.filter((w) => w !== "project"),
    explain: ["page", "here", "site", "hi", "hello", "hey", "hiya", "yo", "good", "morning", "afternoon", "evening", "pilot", "scam"],
    after: ["long", "reply", "person", "human", "real", "read", "answer", "hear", "wait", "keep",
      "free", "cost", "much", "price", "pay", "take", "fast", "cut", "equity", "commission"],
    bring: ["genesis", "bring", "project", "remove", "edit", "change", "delete", "listing", "approved", "email", "private", "people", "see", "until",
      "till", "go", "live"],
  };
  const tuned = (key, list) => {
    const t = (TUNE[path] || {})[key];
    if (Array.isArray(t) && typeof t[0] === "string") return t;
    const [add, drop] = t || [[], []];
    return list.filter((w) => !(drop || []).includes(w)).concat(add || []);
  };
  // While Pitch Review is off, "Is it free?" and the like go to what happens
  // after showing a project, which says it is free.
  const AFTER = review ? AFTER_SEND : `${AFTER_SEND} Showing a project is free.`;
  const CHIPS = {
    "/": [["Which app fits me?", { answer: fitAnswer, match: tuned("fit", MATCH.fit) }],
      ["What's ready today?", { answer: readyAnswer, match: tuned("ready", MATCH.ready) }],
      ["Is Genesis free?", { answer: freeAnswer, match: tuned("free", MATCH.free) }]],
    "/genesis": [["Show my projects", { answer: projectsAnswer, match: tuned("projects", MATCH.projects) }],
      ["What's my next step?", { answer: nextAnswer, match: tuned("next", MATCH.next) }],
      ["Help with today's spark", { answer: sparkAnswer, match: tuned("spark", MATCH.spark) }]],
    // At most three: while Pitch Review is on, its answer takes the third place.
    "/orbyt": [["Which form is for me?", { answer: FORM_CHOOSER, match: tuned("form", MATCH.form) }],
      // Without Pitch Review (1.29.0): "How long does it take?" too, and
      // still 20 words at most (the core reads no more).
      ["What happens after I send?", { answer: AFTER, match: tuned("after", review ? MATCH.after
        : MATCH.after.filter((w) => w !== "back").concat(["free", "cost", "much", "price", "pay", "take", "fast"])) }],
      review ? ["What's a Pitch Review?", { answer: REVIEW, match: tuned("review", MATCH.review) }]
        // 1.34.0: answered at once (it was an AI prompt, so with no key it only asked for one).
        : ["Bring a Genesis project", { answer: GENESIS_BRING, match: tuned("bring", []) }]],
    // AppVault (1.32.0): three answers at once, from the site's own words.
    "/appvault": [["What is AppVault?", { answer: APPVAULT_TEXT, match: tuned("appvault", MATCH.appvault) }],
      ["How do sellers get paid?", { answer: APPVAULT_PAID, match: tuned("sellers", MATCH.sellers) }],
      ["What's a licence key?", { answer: APPVAULT_KEY, match: tuned("licence", MATCH.licence) }]],
    "/partners": [["How do partners earn?", "How do CyberLogix AI partners earn?"], ["What can partners see?", "What can a partner see in the partner portal?"],
      ["How do I apply?", "How do I apply to be a partner?"]],
    "/bundle": [["What does it do?", "What does the Kitchen Safety Bundle do?"], ["What does it cost?", "How much does the bundle cost?"],
      ["Who is it for?", "Who is the Kitchen Safety Bundle for?"]],
    "/privacy": [["What do you keep?", "In plain words, what does this site keep about me?"], ["What does Pilot send?", "What does Pilot send, and to whom?"]],
    "/terms": [["Terms in plain words", "Summarise the terms in plain words."]],
    "/brand": [["How do I write the name?", "How should I write the MTRX Horizyn name?"]],
    "/early-access": [["What do founding members get?", "What do early access founding members get?"]],
    "/creators": [["How does the program pay?", "How does the creator program work?"]],
  };

  const TASKS = {
    "/": "Help me pick the right MTRX Horizyn app for me: ",
    "/genesis": "Turn today's spark into a project and add 3 first steps",
    "/orbyt": "Help me write a short, clear listing for the Orbyt showcase about: ",
    "/appvault": "Help me write a short, clear AppVault listing for my finished app: ",
    "/partners": "Help me write a partner application note for my business: ",
  };

  function screen() {
    let name = PAGES[path] || document.title;
    if (path === "/genesis" && window.GenesisBridge) {
      const g = window.GenesisBridge.screen();
      name = `Genesis, ${g.view}${g.project ? ` (“${g.project}”)` : ""}`;
    }
    return { name };
  }

  // The page's own answers, each made once: its links sent to the right
  // address, and the topics above checked first (topical).
  const own = (answer) => answered(topical(answer));
  // "Help with my idea" (1.28.0): an answer on every address (it was a link
  // to Genesis's start form on the main site), so "I have an idea for a
  // game" or "Give me an idea" typed with no key gets its own reply. The
  // answer ends with that same link.
  const startPill = { icon: "spark", label: "Help with my idea", answer: own(START_IDEA), match: tuned("idea", ideaMatch) };
  const secondPill = onOrbyt ? { icon: "chat", label: "Who owns my idea?", answer: own(OWN_IDEA), match: tuned("own", MATCH.own) }
    : { icon: "chat", label: "What is Orbyt?", answer: own(ORBYT_TEXT), match: tuned("orbyt", path === "/" ? MATCH.orbyt.concat(MATCH.homeAge) : MATCH.orbyt) };
  // On AppVault (1.34.0) "How do I sell my app?" in its place: there, the
  // apps are builders' own, and MTRX Horizyn's coming apps are on Home and Orbyt.
  const appsPill = path === "/appvault" ? { icon: "bolt", label: "How do I sell my app?", answer: own(APPVAULT_SELL), match: tuned("sell", MATCH.sell) }
    : { icon: "bolt", label: "What apps are coming?", answer: own(appsAnswer), match: tuned("apps", MATCH.apps) };
  const keyPill = { icon: "key", label: "Add my AI key", action: "settings" };
  // "Explain this page" (1.28.0): with no key, on Home, Genesis and Orbyt,
  // the page's built-in summary (SUMMARIES), at once; with a key, the AI's
  // own explanation of the screen, as before. Read when the window is built
  // (and on every typed question), so a key added on another page counts.
  const summaryAnswer = SUMMARIES[path] ? own(SUMMARIES[path]) : null;
  const aiExplain = { icon: "bars", label: "Explain this page", action: "explain-screen" };
  const keySet = () => { try { return Boolean(window.Pilot.ready && window.Pilot.ready()); } catch (_) { return false; } };
  const explainPill = () => (summaryAnswer && !keySet()
    ? { icon: "bars", label: "Explain this page", answer: summaryAnswer, match: tuned("explain", MATCH.explain[path]) } : aiExplain);
  // This page's suggestions: an AI prompt (words), or an answer given at once (core 1.4.0).
  const pageChips = (CHIPS[path] || []).map(([label, what]) => (typeof what === "string" ? { label, prompt: what }
    : { label, ...what, ...(what.answer ? { answer: own(what.answer) } : {}) }));
  for (const item of [startPill, secondPill, aiExplain, appsPill, keyPill, ...pageChips]) LABELS.add(plainLabel(item.label));

  // What the robot keeps clear of (the `avoid` getter below).
  const AVOID = [".g-track", "#g-address", ".g-head .g-address", ".g-item-row", ".g-group-head", ".g-hidden-steps > summary",
    ".g-add-form", ".g-moves", "#g-week", ".g-week .g-day", ".v-path-go", ".page .app-card", ".fact-projects",
    ".v-how", ".v-h", ".v-kicker", ".v-catalog-head", "#v-apps-title", ".v-catalog-head .v-lede",
    ".v-bundle", ".v-app-head", ".v-app-line",
    // 1.37.0: at 375 px on Orbyt it covered the arrow of "I'd like to buy"
    // and the first project card's stage badge (Prototype).
    ".v-business-pick .v-pick", ".sc-stage",
    // and on /apps each tile's arrow.
    ".apps-tile .apps-go",
    // 1.39.0: the form field being filled in, wherever it is (at 375 px it
    // stood over AppVault's Category, focused after "Bring a project from
    // Genesis"). Read on every placement, and focus moving places it again.
    "input:focus", "select:focus", "textarea:focus",
    // 1.40.0: at 320 px it touched Genesis's Ask Genesis answer card, and at
    // 375 px it stood on AppVault's card titles.
    ".g-answer", ".av-card .sc-name"];
  const AVOID_WIDE = [".v-paths-other", ".v-business"];

  window.Pilot.mount({
    appName: "MTRX Horizyn",
    name: "Pilot",
    // Core 1.2.0: the welcome is this site's own (docs/PILOT.md). The Mac app
    // keeps the design's.
    tagline: "Help with ideas and MTRX apps",
    // Core 1.4.0: the pills that can work with no AI key do. "Help with my
    // idea", "What is Orbyt?" and "What apps are coming?" are answered at
    // once from the site's own facts.
    // 1.27.0: `match` words for typed questions (MATCH above). On Orbyt,
    // where "What is Orbyt?" is the page itself (and "Which form is for
    // me?" answers "orbyt"), the second pill is the page's first question
    // before sending, "Who owns my idea?".
    // 1.28.0: "Explain this page" works with no key (explainPill above).
    get welcomePills() { return [startPill, secondPill, explainPill(), appsPill, keyPill]; },
    // Under an answer Pilot gives without a key.
    answerMore: "Want more? Add your AI key to ask anything.",
    // This site has no use for making pictures or videos.
    hideKeySections: ["image", "video"],
    // Tucked away, the robot shrinks into its corner instead of hanging off
    // the screen's edge.
    keepInViewport: true,
    // The home page's cards (Learn more, Projects, About...) are CSS :target
    // pop-ups, not dialogs: the robot steps back while one is open.
    modals: [".sheet:target"],
    storagePrefix: "mtrx-pilot",
    pack: d.pack || "",
    // Exactly the hosts the site's security policy lets a browser reach for
    // an OpenAI-compatible API (main.PILOT_COMPATIBLE_HOSTS and the visitor's
    // own computer).
    compatibleHosts: (d.hosts || "").split(/\s+/).filter(Boolean),
    privacyUrl: addressOf("/privacy"),
    // Visitors may be young: said once, plainly, with no nagging. It sits
    // just above the message box until a key is added.
    keyNote: "Pilot uses a grown-up's AI key (the AI companies require 18+).",
    // Core 1.3.0: on the welcome, one short line, so the pills and this
    // page's suggestions keep their room (the full note is its tooltip and
    // sits beside the key settings).
    keyNoteShort: "AI keys are for grown-ups (18+).",
    audienceNote: "Visitors to this site may be young people starting their first idea. Keep answers safe, kind and simple. For money, contracts, sign-ups or anything needing an adult, suggest asking a trusted adult.",
    // The MTRX site has no child accounts; RankUp's config says when a view is a child's.
    kidView: () => false,
    // The core already keeps the robot off the page's words and buttons
    // wherever it is scrolled to. On top of that, the row of streak dots
    // under today's spark, and on the Genesis project
    // screen it keeps clear of the stage bar, the web address and the whole
    // launch checklist: each row with its Hide button, and each stage's
    // heading with its count and arrow (it moves to a free corner, or tucks
    // away beside them). On Orbyt, each path card's arrow (1.19.0: on a
    // phone it tucked over Partner's arrow, a big card being cheap to cover).
    // 1.28.0: on the home page the app cards (RankUp's is on a phone's first
    // screen) and the Projects tile (1.33.0: all six apps share that card,
    // .app-card, so the one selector keeps the robot off every one); on Genesis each day of the spark week
    // with its letter; on Orbyt the three steps and the section headings.
    // 1.29.0: Orbyt's "Our apps" heading and the line under it (named, as
    // well as their block), the Kitchen Safety Bundle card and each app's
    // name and line in "Our apps" (it tucked over their edge); on a computer
    // (wider than 720 px) also the "Other ways to talk to us" label and the
    // Business enquiries card. On a phone those two span the screen, so the
    // handle (shown while the robot is hidden) would find no free edge.
    // Read on every placement, so it follows the window's width. (Genesis's
    // week is narrower on a phone, genesis.css, so the hello wave in the
    // corner stays clear of it.)
    get avoid() {
      const wide = typeof window.innerWidth === "number" && window.innerWidth > 720;
      return AVOID.concat(wide ? AVOID_WIDE : []);
    },
    screen,
    // 1.34.0: which topic typed words get here (an id such as "orbytCut"),
    // or null. Only tests/js/site_pilot_answers.test.js reads it.
    topicOf: (text) => { const hit = topicFor(String(text || "")); return hit ? hit[0] : null; },
    // 1.35.0 (core 1.4.3, opt-in): typed words that no single button fits (a
    // tie, too few of the words, a long question) still reach this page's
    // topics; null when none is about them, and the core goes on as before.
    typedAnswer: (text) => { const hit = resolve(String(text || "")); return hit ? answered((ctx) => hit.answer({ ...ctx, label: String((ctx && ctx.label) || text || "") })) : null; },
    // 1.37.0 (core 1.4.3, opt-in): typed words about another subject
    // entirely ("How old is the universe?") match none of this page's answers.
    // 1.40.0: and a question with words this site doesn't know (or a name)
    // that none of its topics answers doesn't get a button's answer on a
    // shared word or two ("what's the best app for learning Spanish?" isn't
    // "Which app fits me?"): the core's no-key reply instead.
    typedGate: (text) => !offTopic(String(text || "")) && !(guessy(String(text || "")) && !resolve(String(text || ""))),
    // A suggestion is an AI prompt (words), or an answer given at once (core 1.4.0).
    chips: () => pageChips,
    taskPrompt: () => TASKS[path] || "Help me get started on this page.",
    facts: {
      ai: d.ai === "on", freeDay: Number(d.freeDay) || 0, freeHour: Number(d.freeHour) || 0,
      pro: d.pro === "on", proPrice: d.proPrice || "", early: d.early === "on", creators: d.makers === "on",
      review, reviewPrice: review ? d.reviewPrice || "" : "", reviewDays, reviewAi, appvaultFee: FEE,
    },
  });

  // 1.37.0: "Ask Pilot" in the phone menus (Genesis, Orbyt and AppVault's
  // Menu, and the home page's Menu sheet): hidden until Pilot is here, then
  // it closes that menu and opens Pilot's window. On a phone the robot is
  // often tucked away, so this is the plain way in.
  const opens = typeof document.querySelectorAll === "function" ? document.querySelectorAll("[data-pilot-open]") : [];
  for (const el of opens) {
    el.hidden = false;
    el.addEventListener("click", (e) => {
      e.preventDefault();
      const menu = el.closest("details");
      if (menu) menu.open = false;
      if (el.closest(".sheet") && location.hash.length > 1) location.hash = "";
      if (window.Pilot && typeof window.Pilot.open === "function") window.Pilot.open();
    });
  }
})();
