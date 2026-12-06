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
  const answered = (answer) => (typeof answer === "function" ? (...a) => links(answer(...a)) : links(answer));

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
  function appsAnswer(ctx) {
    if (!APPS.length) return "MTRX Horizyn's apps are listed on the [home page](/).";
    const typed = nameKey(ctx && ctx.label);
    const named = typed ? APPS.find((a) => { const k = nameKey(String(a.name).split(/[\s.]/)[0]); return k.length > 2 && typed.includes(k); }) : null;
    const lead = !named ? ""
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
  function readyAnswer() {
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
    return `${text}\n\n${free}\n\nGenesis turns your idea into a plan, Orbyt is where you show it to investors and partners (or work with us), AppVault is where builders sell finished apps, and Pilot (me) answers questions.`;
  }

  // Home's "Which app fits me?" (1.22.0): a three-way chooser from the site's
  // own words, no AI needed.
  const FIT = {
    rankup: "**For a family**, household chores and routines kids actually do",
    cyberlogix: "**For a business with fridges or freezers**, alarms that call you",
    omniarmor: "**For a business with safety checks**, checklists that count the deadlines",
  };
  function fitAnswer() {
    const rows = APPS.filter((a) => FIT[a.key]).map((a) => `- ${FIT[a.key]}: ${appLink(a)}${a.open ? "" : " (in development)"}`);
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
    return "**MTRX Horizyn makes software that keeps people on top of what matters**, at work and at home:\n\n"
      + "- **For builders:** [Genesis](/genesis), [Orbyt](/orbyt) and [AppVault](/appvault), to plan an idea, show it and sell it.\n"
      + `- **For businesses:** ${named("cyberlogix", "CyberLogix AI")}, fridge and freezer alarms that call you, and ${named("omniarmor", "OmniArmor.ai")}, checklists that count the safety deadlines.\n`
      + `- **For families:** ${named("rankup", "RankUp")}, household chores and routines kids actually do.\n\n`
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
  const GENESIS_OWN = "**No. Your idea is 100% yours, and MTRX Horizyn never sees it.** Genesis keeps your projects in this browser "
    + "only, with no account. The only words that ever leave it are the few you choose to send with Ask Genesis (the name, "
    + "one line, who it's for, the stage and your question), to write the answer, and they aren't stored.\n\n"
    + "MTRX Horizyn takes no cut, equity or ownership. If you later show it on Orbyt, the listing is public, so share only what "
    + "you're happy for anyone to see.";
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
  const PRIVACY = "**Yes, MTRX Horizyn keeps very little:**\n\n"
    + "- No accounts, no cookies for visitors, and no tracking or ads.\n"
    + "- **Genesis** keeps your projects in this browser only. The only words that leave it are the ones you choose to send with Ask Genesis.\n"
    + "- **Orbyt** keeps messages you send MTRX Horizyn only to reply, for up to 365 days. A showcase listing is public, but your email is never shown.\n"
    + "- **Pilot** (me): answers like this one stay on your device. With your own AI key, what you send goes straight from this browser to the AI company you chose, never to us.\n\n"
    + "[Read the privacy page](/privacy)";
  const MADE = "**MTRX Horizyn** made this site: a small independent software company, and the parent company of "
    + "RankUp, CyberLogix AI and OmniArmor.ai. It made Genesis, Orbyt, AppVault and me, Pilot, too.\n\n"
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
      return "**Yes, Genesis is free:** no account, nothing to pay, and your ideas stay in this browser."
        + (pro ? ` Genesis Pro (${proPrice} a month) is an optional extra for people who ask Genesis for help a lot.` : "")
        + `\n\n${ALSO_FREE}\n\n[Start my idea](/genesis#new)`;
    }
    // "Is it free?", "How much does it cost?": everything free first, then
    // the optional extras that are on.
    const extras = [pro ? `Genesis Pro (${proPrice} a month)` : "", review ? `a Pitch Review (${words(d.reviewPrice)}, once) for feedback before you publish` : ""].filter(Boolean);
    return "**Free:** Genesis, showing your project on Orbyt, and answers like this one from Pilot."
      + (extras.length ? `\n\n**Optional paid extras:** ${extras.join(" and ")}. A grown-up pays.` : "")
      + "\n\n[Start my idea](/genesis#new), free.";
  }
  // "Is my idea saved?" (Genesis): where it is kept, from the privacy page.
  const SAVED = "**Your projects are saved in this browser**, as you go, with no account. They stay on this device until "
    + "you delete them or clear this site's data, so they aren't on your other devices or browsers. To keep a copy, use "
    + `**Download** under your projects${pro ? " (Genesis Pro adds a private cloud backup)" : ""}.\n\n${PRIVATE}`;
  // Orbyt's age rules, from the page and the terms (1.31.0): showing a
  // project is for 18 and over, because investors and strangers can contact
  // the builder; a parent or guardian can publish it for someone younger.
  // The age typed ("I'm 11", "i am 10", "a 12 year old"), or 0.
  function typedAge(ctx) {
    const asked = String((ctx && ctx.label) || "").toLowerCase().replace(/[’]/g, "'");
    const m = asked.match(/\b(?:i'?m|i am|im|age|aged)\s+(\d{1,2})\b/) || asked.match(/\b(\d{1,2})\s*(?:years?|yrs?|yo)\b/);
    return m ? Number(m[1]) : 0;
  }
  const ADULT_WHY = "because investors and strangers can contact the builder";
  function ageAnswer(ctx) {
    const age = typedAge(ctx);
    const lead = !age ? `**You need to be 18 or over to show a project on Orbyt**, ${ADULT_WHY}. If you're under 18, ask a parent or guardian to publish it for you.`
      : age < 18 ? `**At ${age}, ask a parent or guardian to publish your project for you.** Orbyt's showcase is for 18 and over, ${ADULT_WHY}.`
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
    if (age >= 18) return `**Yes, you can use everything here.** There's no account to make.${go}`;
    if (age) {
      return `**At ${age}, you can plan your idea in Genesis and ask me questions.** To show it on Orbyt, ask a parent or guardian to publish it for you.\n\n${grown}${go}`;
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

  // Topics (1.28.0): what a typed question is about, checked first by every
  // built-in answer on the page. A typed question reaches one answer through
  // its `match` words (core 1.4.2); whichever it reaches, these make sure the
  // words get the right reply ("Is my data safe?", "I'm 16, can I show my project?").
  // A button pressed (or its own words typed) always gets its own answer.
  // 1.29.0: a greeting may be "yo" or "good morning"; more ways to ask each
  // thing (an age next to "send", "how long does it take", "how do I start a
  // project", "will I lose my idea", "is my info private", "can kids use this").
  const GREET = /^(hi+|hello|hey+|hiya|howdy|yo|(good )?(morning|afternoon|evening))\b[\s,!.]*(there|pilot)?[\s!.?]*$/;
  const IDEA_HAD = /\b(i|we)('ve| have|'ve got| got| have got)\b.*\bideas?\b|\bidea for\b|^(my )?idea\b/;
  const EXAMPLE_ASK = /\b(give|suggest|need|want)\b.*\bideas?\b|\bany ideas\b|\bideas? (please|for me)\b|\bexample\b/;
  // 1.34.0: what builders ask about Orbyt and AppVault, on every page where
  // it fits ("Does Orbyt take a cut?", "How much do I keep?", "Who owns my
  // app?"), with the names as they're often typed ("orbit", "app vault",
  // "appvalt").
  const ORB = /\b(orbyt|orbit|orbyte|orbt|obryt|orybt|showcase)\b/;
  const VAULT = /\b(app ?vault|app ?valt|appvalt|app ?vualt|app ?volt|vault)\b/;
  const CUT = /\b(cut|cuts|commission|percent|percentage|equity|stake|fee|fees)\b|%/;
  const MONEY = /\b(free|cost|costs|price|pay|paid|charge|charges|money)\b/;
  const orbytCut = (all) => (t) => ORB.test(t) && !VAULT.test(t) && (CUT.test(t) || /\btakes? (a|any|anything|money)\b/.test(t) || (all && MONEY.test(t)));
  const EQUITY_ASK = /\bequity\b|\bstakes?\b|\b(take|want|get|own)s? (a |any )?(share|part|piece|slice) (of|in)\b|\bshares in\b/;
  const vaultFee = (t) => VAULT.test(t) && /\b(take|takes|taking|cut|fee|fees|commission|percent|percentage|charge|charges|much|keep)\b|%/.test(t);
  const VERSUS = /\b(differen\w*|versus|vs|compare\w*|same thing)\b/;
  const versus = (t) => VERSUS.test(t) || (ORB.test(t) && VAULT.test(t));
  const OWN_ASK = /\bwho owns?\b|\bownership\b|\bowner of\b|\b(steal|stole|stolen|copy|copied|nick|take|taking)\b.*\b(my )?(idea|ideas|project|app)\b/;
  const AGE18 = /\b18\b|\badults?\b|\bgrown ?ups?\b|\bunder ?age\b/;
  const EDIT_ASK = /\b(edit|editing|change|update|fix|hide|delete|remove|unlist|take down)\b.*\b(listing|listings|project|app|it|description|price|post)\b|\bmanage link\b|^edit\b/;
  const APPROVED_ASK = /\bapprov\w*\b|\b(go|goes|going|be|is) (live|public)\b|\bpublished\b|\baccepted\b|\bquick check\b/;
  const EMAIL_ASK = (t) => /\b(e-?mails?|email address|phone)\b/.test(t)
    && /\b(private|shown|show|showing|public|see|seen|sees|visible|share|shared|safe|hidden|hide|sell|sold|who)\b/.test(t);
  const SAFE_ASK = /\b(safe|safety|secure|security|trust|trustworthy|legit|scam|scams|virus|viruses|malware|dangerous|risky|risk)\b/;
  const STORY_ASK = /\bwhy\b.*\b(kids?|children|child|family|families|rankup|chores?|business|businesses|different|so many|these|three|six)\b.*\b(apps?|here|site|make|company)?\b|\b(kids?|family) apps? (here|on this)\b|\bwhat (does|do) (mtrx( horizyn)?|you|the company) (do|make)\b|\bwhat ties\b/;
  const TOPICS = {
    "/": [
      ["greet", GREET, greeting],
      ["pilot", /\bpilot\b|^who are you\b/, () => PILOT_TEXT],
      ["story", STORY_ASK, storyAnswer],
      ["versus", versus, () => APPVAULT_VS],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["orbytCut", orbytCut(true), () => ORBYT_CUT],
      ["equity", EQUITY_ASK, () => EQUITY],
      ["own", OWN_ASK, () => OWN_IDEA],
      ["appvault", (t) => VAULT.test(t) || /\bsell(ing)? (my|an?|the|our) (app|game)\b/.test(t), () => APPVAULT_TEXT],
      ["made", /\bwho('s| is)? ?(made|makes|built|created|runs|is behind)\b|\b(made|built|created) (this|it|the (web)?site|mtrx)\b|\b(company|founder)\b/, () => MADE],
      ["privacy", /\b(data|privacy|private|safe|secure|security|track|tracking|tracked|cookies?|info|information|personal)\b/, () => PRIVACY],
      ["age", /\bhow old\b|\bold enough\b|\b(age|ages|aged)\b|\b(i'?m|i am|im)\s+\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b|\b(kids?|children|child|teens?|teenagers?)\b.*\b(use|join|try|allowed|sign ?up)\b/, homeAgeAnswer],
      ["example", EXAMPLE_ASK, exampleIdea],
      ["free", /\bgenesis\b.*\b(free|cost|costs|price|pay|paid|much|pro|charge|money)\b|\b(free|cost|costs|price|pay|paid|much|charge|money)\b.*\bgenesis\b|\bpro\b/, freeAnswer],
      ["genesis", /\bgenesis\b/, () => START_IDEA],
      ["idea", IDEA_HAD, () => IDEA],
    ],
    "/genesis": [
      ["greet", GREET, greeting],
      ["pilot", /\bpilot\b|^who are you\b/, () => PILOT_TEXT],
      ["versus", versus, () => APPVAULT_VS],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["orbytCut", orbytCut(true), () => ORBYT_CUT],
      ["equity", EQUITY_ASK, () => EQUITY],
      // "Who owns my idea if I put it on Orbyt?": the showcase's promises.
      ["own", (t) => ORB.test(t) && OWN_ASK.test(t), () => OWN_IDEA],
      // "Will you steal my idea?", "Is it safe?": ownership, and where it's kept.
      ["genesisOwn", (t) => OWN_ASK.test(t) || /\b(safe|secure|private|privacy|see|read|look at)\b.*\b(idea|ideas|project|projects|it|this)\b|\b(idea|ideas|project|projects)\b.*\b(safe|secure|private)\b|\bis (it|this) (safe|private|secure)\b|^(safe|private)\b/.test(t), () => GENESIS_OWN],
      ["genesisSell", /\bsell\w*\b|\bmake money\b|\bearn (money )?from\b|\b(app ?store|marketplace)\b/, () => GENESIS_SELL],
      ["appvault", VAULT, () => APPVAULT_TEXT],
      ["genesisShow", (t) => /\binvestors?\b|\bfunding\b|\bpartners?\b|\b(show|pitch|present|publish|post|list)\b.*\b(it|idea|project|world|people|everyone|public)\b.*\b(investors?|people|world|everyone|online|public|orbyt|orbit)?\b/.test(t)
        && !/\b(my projects|saved|where)\b/.test(t), () => GENESIS_SHOW],
      ["age", /\bhow old\b|\bold enough\b|\b(age|ages|aged)\b|\b(i'?m|i am|im)\s+\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b/, homeAgeAnswer],
      // "How do I start a project?", "Where do I begin?" (1.29.0).
      ["start", /\b(how|where) (do|can|should|would) (i|we|you) (start|begin)\b|\b(start|begin|create|make)( a| an| my| another)?( new)? (project|idea)\b|^(start|begin)\b/, () => START_IDEA],
      ["example", EXAMPLE_ASK, exampleIdea],
      ["free", /\bpro\b|\b(free|cost|costs|price|pay|paid|much|charge|money)\b/, freeAnswer],
      // "Is my idea saved?", "Will I lose my idea?"; "Where are my saved
      // projects?" is the list itself.
      ["saved", (t) => /\b(save|saved|saving|keep|kept|store|stored|lose|lost|losing|backup|back up|disappear|gone)\b/.test(t) && !/\b(where|show|list|see)\b/.test(t), () => SAVED],
      ["idea", IDEA_HAD, () => IDEA],
    ],
    "/orbyt": [
      ["greet", GREET, greeting],
      ["pilot", /\bpilot\b|^who are you\b/, () => PILOT_TEXT],
      ["versus", versus, () => APPVAULT_VS],
      ["appvaultFee", vaultFee, () => APPVAULT_FEE],
      ["appvault", (t) => VAULT.test(t) || /\bsell(ing)? (it|this|(my|an?|the|our) (app|game|project))\b/.test(t), () => APPVAULT_VS],
      ["equity", EQUITY_ASK, () => EQUITY],
      ["orbytCut", (t) => orbytCut(false)(t) || (CUT.test(t) && !/\b(stripe|card)\b/.test(t)) || /\btakes? (a|any) cut\b/.test(t), () => ORBYT_CUT],
      ["age", /\b(i'?m|i am|im|age|aged)\s+\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b|\b(how old|old enough|age|young|younger|teen|teenager|kids?|child|children|under ?1[38])\b/, ageAnswer],
      ["email", EMAIL_ASK, () => ORBYT_EMAIL],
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
      ["time", (t) => /\bhow (long|fast|quick|quickly|soon)\b|\bhow much time\b/.test(t) && !/\b(reply|replies|respond|answer|hear)\b/.test(t), timeAnswer],
      ["cost", /\b(cost|costs|price|pay|paid|much|free|charge|money|fee|fees)\b/, costAnswer],
      ["build", /\b(build|make|create|develop|code)\b.*\b(my|an?|the|our)\b.*\b(app|game|website|site|idea)\b(?!.*\bwithout\b)|\b(build|make) (it|this) for (me|us)\b/, () => BUILD],
      // "Who can see my listing?": the showcase's promises (listings are public).
      ["public", /\bwho (can|could|will|gets to) see\b|\b(is|are) (it|my listing|my project|listings) public\b/, () => OWN_IDEA],
      ["safe", (t) => SAFE_ASK.test(t) && !/\b(idea|ideas)\b/.test(t), () => ORBYT_SAFE],
      ["howPitch", (t) => /\bsubmit\b|^(how|where) (do|can|should|would) (i|we) (send|pitch|show|publish|post|list)\b|\b(send|show|publish|post|list) (my|an|the|our|a) (idea|pitch|project)\b/.test(t)
        && !/\b(after|happens|then|next)\b/.test(t), () => PITCH_HOW],
      ["idea", IDEA_HAD, () => PITCH_IT],
    ],
    "/appvault": [
      ["greet", GREET, greeting],
      ["pilot", /\bpilot\b|^who are you\b/, () => PILOT_TEXT],
      ["account", (t) => /\bacc?ounts?\b|\bsign ?(up|in)\b|\blog ?in\b|\bregister\b|\bpassword\b/.test(t) && !/\b(stripe|bank)\b/.test(t), () => APPVAULT_ACCOUNT],
      ["age", (t) => AGE18.test(t) || /\bhow old\b|\bold enough\b|\b(age|ages|aged|young|younger|teens?|teenagers?|kids?|child|children|parent|guardian|under ?18|minors?)\b|\b(i'?m|i am|im)\s+\d{1,2}\b|\b\d{1,2}\s*(years?|yrs?|yo)\b/.test(t), () => APPVAULT_AGE],
      ["refund", /\brefund(s|ed|ing)?\b|\bmoney back\b/, () => APPVAULT_REFUND],
      ["versus", (t) => ORB.test(t) || VERSUS.test(t), () => APPVAULT_VS],
      ["email", EMAIL_ASK, () => APPVAULT_EMAIL],
      ["subscription", /\bsubscri\w*\b|\bmonthly\b|\brecurring\b|\b(per|a|every) month\b/, () => APPVAULT_SUBSCRIPTION],
      ["own", OWN_ASK, () => APPVAULT_OWN],
      ["safe", SAFE_ASK, () => APPVAULT_SAFE],
      ["keep", /\bhow much (do|will|would|can|does) (i|we|you|sellers?|builders?|the builder) (keep|get|make|earn)\b|\bwhat (do|will|does) (i|we|sellers?|builders?|the builder) (keep|get|earn|make)\b|\b(keep|earn|make) (per|from (a|each)) sale\b|\bmy share\b/, () => APPVAULT_KEEP],
      ["when", /\bwhen\b.*\b(paid|pay|payouts?|money|payments?)\b|\bhow (long|soon|fast|quickly)\b.*\b(paid|payouts?|money)\b|\bpayout (schedule|times?|dates?|days?)\b/, () => APPVAULT_WHEN],
      ["fee", (t) => vaultFee(t) || (CUT.test(t) && !/\b(stripe|card)\b/.test(t)) || /\bhow much (does|do) (you|mtrx( horizyn)?|it) (take|charge|keep)\b/.test(t), () => APPVAULT_FEE],
      ["key", /\blicen[cs]e\b|\bkeys?\b|\bdownloads?\b|\bmy app ?vault\b/, () => APPVAULT_KEY],
      ["paid", /\b(payouts?|paid out|payed|stripe|bank|earn|earnings|tax|taxes|vat)\b|\bget paid\b/, () => APPVAULT_PAID],
      ["edit", EDIT_ASK, () => APPVAULT_EDIT],
      ["approved", APPROVED_ASK, () => APPVAULT_APPROVED],
      ["sell", /\b(how|where|can) (do |can |should |would )?(i|we)\b.*\b(sell|list|upload|publish|put)\b|\bsell(ing)? (my|an?|the|our) (app|game|software|tool)\b|^sell\b/, () => APPVAULT_SELL],
      // What it is, what it costs and buying: "Is it free?", "How does AppVault work?", "Can I buy an app?".
      ["what", /\b(free|cost|costs|price|prices|how much|buy|buying|purchase)\b|\bhow does (it|this|app ?vault) work\b|\bwhat is (it|this|app ?vault)\b/, () => APPVAULT_TEXT],
    ],
  };
  // Every pill's and suggestion's own words on this page, made plain: a
  // button pressed, or its words typed, always gets that button's answer.
  const plainLabel = (t) => String(t || "").toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const LABELS = new Set();
  // The topic typed words are about on this page ([id, test, answer]), or
  // null: none, or a button's own words.
  function topicFor(asked) {
    if (!asked || LABELS.has(plainLabel(asked))) return null;
    const text = String(asked).toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
    return (TOPICS[path] || []).find(([, test]) => (typeof test === "function" ? test(text) : test.test(text))) || null;
  }
  function topical(answer) {
    return (ctx) => {
      const hit = topicFor(ctx && typeof ctx.label === "string" ? ctx.label : "");
      if (hit) return hit[2](ctx);
      return typeof answer === "function" ? answer(ctx) : answer;
    };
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
    ".v-bundle", ".v-app-head", ".v-app-line"];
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
    // A suggestion is an AI prompt (words), or an answer given at once (core 1.4.0).
    chips: () => pageChips,
    taskPrompt: () => TASKS[path] || "Help me get started on this page.",
    facts: {
      ai: d.ai === "on", freeDay: Number(d.freeDay) || 0, freeHour: Number(d.freeHour) || 0,
      pro: d.pro === "on", proPrice: d.proPrice || "", early: d.early === "on", creators: d.makers === "on",
      review, reviewPrice: review ? d.reviewPrice || "" : "", reviewDays, reviewAi, appvaultFee: FEE,
    },
  });
})();
