// Pilot's knowledge pack for the MTRX Horizyn site, and its Genesis tools.
// Fetched only when someone first opens Pilot. Written from the real site,
// its templates and docs: if something here stops being true, change it
// here (tests/test_pilot.py checks the main facts are present).
//
// Live facts (whether Ask Genesis and Genesis Pro are on, the free limits,
// Pro's price text) come from the server's settings through the config
// (static/js/pilot-mtrx.js), so the pack never states a number the site
// doesn't use.
(function () {
  "use strict";

  const KNOWLEDGE = `## MTRX Horizyn
MTRX Horizyn is a software company, the parent company of three apps: RankUp, CyberLogix AI and OmniArmor.ai. Its website is mtrxhorizyn.com; each app lives on its own subdomain (rankup., cyberlogix., omniarmor.mtrxhorizyn.com). The site also has Genesis (turn an idea into a plan, free) and Orbyt (a showcase where builders show their own Genesis projects to investors and partners, and the official place to work with MTRX Horizyn) and AppVault (an app library where builders sell finished apps, for a small share of each sale). Every number the site shows is real or absent; nothing is made up.
Status: until launch, all three apps are "in development" and the site says so everywhere. An app gets an "Open" button only on the day it opens. Never say an app is open unless the page shows an Open button for it.

## RankUp: household chores and routines kids actually do
- A parent sets a chore; the child does it and snaps a photo as proof.
- A smart photo check gives its opinion, but the parent always makes the call.
- Each approved chore adds to the child's progress, with small rewards inside the app. Describe it calmly: household chores and routines, never as a game.
- Free for one child. Standard and Elite plans add more.

## CyberLogix AI: fridge and freezer alarms that call you
- Wireless sensors watch freezers, fridges, vaccine fridges, server racks and more.
- When something goes wrong it sends a text, then makes a phone call, then tries the next person, until someone answers.
- Every reading is kept in a sealed record, ready for an insurance claim or an inspector.
- Built for 12 industries, from restaurants to data centers. The sensors read the temperature on their own, apart from the fridge's controls.

## OmniArmor.ai: safety checklists that count the deadlines
- 500 compliance checks across 50 industries, each naming the rule it comes from.
- Counts the days by itself and emails the team before anything is due.
- Keeps a record an inspector, auditor or insurer can be shown.
- Includes the Future Owner Academy, a business course for the next generation.

## Kitchen Safety Bundle (page: /bundle)
CyberLogix AI's alarms and OmniArmor.ai's inspection checklists together. Every day CyberLogix AI hands OmniArmor.ai the day's real readings, so the temperature checks fill themselves in. For restaurants, cafés, pharmacies and school kitchens. Price: the bundle adds $29 a month per location to CyberLogix AI, and OmniArmor.ai Pro for that location is included. The free trial starts in CyberLogix AI once it is open; until then the page offers a way to ask in Orbyt.

## Partners (page: /partners)
For fridge and refrigeration repair companies, food safety consultants and kitchen equipment sellers who recommend CyberLogix AI to shops they already visit.
- Apply in the Orbyt partner form; MTRX Horizyn replies by email. Once agreed, the partner gets a partner key for a partner portal.
- The portal shows the businesses they look after: units, where they are, when each last reported, battery and signal, and open alerts. Never staff, phone numbers or invoices, never a business that isn't theirs, and they can't change anything.
- Partners earn a share of what their customers actually paid in the last 30 days (a free trial, unpaid or cancelled invoice earns nothing). The share is agreed when they join and paid by bank transfer each month.

## Genesis (page: /genesis)
Free, with no account. Projects stay in the visitor's own browser (local storage) and are never sent to MTRX Horizyn. Only Ask Genesis sends anything, and only when its button is pressed.
- Start a project with three lines: a name, a one-line pitch and who it's for, plus an optional web address idea. "Try an example" fills the form with one to change.
- Four stages: Spark, Plan, Build, Launch, with a 19-step launch checklist in plain words. Tick steps in any order; move to the next stage when it feels right. Steps that don't fit can be hidden (and brought back), and a project can have up to 30 steps of its own.
- "Your next step" at the top of a project shows one clear thing to do now, with a Done button.
- Notes save themselves. "Make an idea card" draws a picture of the project to save or share (never the notes or ticks). "Show it on Orbyt" opens the Orbyt showcase's publish form with the project filled in; nothing is sent until the builder presses the button there.
- Today's spark: a new idea prompt every day, answered in one line (up to 140 characters). A streak counts days in a row; every streak has one freeze that covers a missed day, and it comes back after 7 more sparks. It never nags. "Turn it into a project" starts a project from the answer.
- Download saves every project as a file; Import loads it on another device. Clearing the browser's data deletes projects that weren't downloaded.
- Ask Genesis: short AI help with the open project. Buttons: Sharpen my pitch, Who might use this?, Simplest first version, Name ideas, What could go wrong?, What should I do next?, or a short question. It sends only the project's name, pitch, who it's for and stage (never the notes).
- With the visitor's own AI key set in Pilot, Ask Genesis runs from their browser on their key, with no daily limit, and nothing goes to MTRX Horizyn.

## Orbyt (page: /orbyt)
First, the showcase: "Built in Genesis: projects looking for investors and partners". Builders show their own project; investors, partners and future co-founders browse the listings (filter by what the builder is looking for and by stage) and use "Contact the builder".
- The builder keeps 100% of their idea. MTRX Horizyn takes no cut, no equity and no ownership, and doesn't see or join any deal. No money moves through Orbyt, and nothing there is an offer to sell or buy shares or any investment: any deal is between the two people, who should get proper advice and written agreements.
- Show your project: the project's name, a one-line pitch, who it's for, a short description, the stage (idea, prototype or launched), what they're looking for (investors, a co-founder, partners, feedback), an optional https link, a display name and an email that is never shown. Three ticks: 18 or over (under-18s ask a parent or guardian to publish it for them), it's their own idea, and nothing confidential (listings are public, and people may copy ideas). Each listing waits for a quick check by MTRX Horizyn before it's public. The builder gets a private manage link by email to edit, hide or delete it, or turn messages off; editing the public text sends it back for a check.
- Contact the builder: name, organisation (optional), email, investor / partner / other, and a message. It goes to the builder by email with the sender's address to reply to; the builder's email is never shown, and the message isn't kept by MTRX Horizyn.
- Publishing and contact are open only while the site's email works; otherwise the page says publishing is closed for now.
The other paths are messages to MTRX Horizyn itself: Partner with us (resell, integrate or build on, refer customers, or recommend CyberLogix AI), Investors (to talk about MTRX Horizyn; it is not selling shares or asking for money, and nothing there is an investment), and Buy the company or an app (this only starts a conversation; no shares, apps or companies are bought or sold there). A real person replies by email within 7 days. Those messages are kept only to reply, for up to 365 days, and never passed on. Under-13s should ask a parent or guardian to send the partner form.

## AppVault (page: /appvault)
An app library on this site: builders list finished apps they made, and buyers buy them or get free ones. Apps never run on the site: a buyer gets a download and/or a link to the web app on the builder's own site, plus a licence key. Prices are free, one-time or monthly.
- Selling isn't free, unlike Orbyt: MTRX Horizyn takes a small share of each sale (the exact percentage is in the live facts below); the builder keeps the rest, minus Stripe's own card fees. Free apps cost nothing. MTRX Horizyn takes no ownership, equity or claim on the app.
- Payouts come from Stripe, straight to the builder's own Stripe account (they connect it from their private manage link). MTRX Horizyn never holds the money.
- Sell your app: the app's name, a one-line description, a longer description, a category, what it runs on, the price, an optional https web-app link, an optional support link or email, a display name and an email that is never shown. Three ticks: 18 or over, the app is theirs to sell, and no malware or stolen code. Each listing and each new file version waits for a quick check by MTRX Horizyn. Editing the text or price sends it back for a check; a new price is only for new buyers.
- Buyers need no account: after paying they see their licence key once, and get an email with a private "My AppVault" link for their apps, downloads, keys and subscriptions (cancel a monthly one there; it ends at the end of the period paid for). "Send me my link again" emails it again. A monthly key stops working when the subscription ends.
- Refunds come from the builder, who is the seller; MTRX Horizyn can also refund a sale. Sellers must be 18 or over; buyers 18 or over, or with a parent or guardian's permission.
- Orbyt vs AppVault: Orbyt is free and only for showing a project (no money moves through it, the builder keeps 100%); AppVault is where you sell a finished app, and it takes a share of sales.

## Privacy and terms (pages: /privacy, /terms)
No cookies for visitors, no tracking, no analytics, no ads, and nothing loaded from other companies' servers: every picture, font and script comes from this site under a strict security policy. Like every website, the server notes each request it answers. The privacy page has the details, including Genesis Pro and the forms.

## Brand (page: /brand)
The MTRX Horizyn name, logos and colours, for anyone writing about the company.

## Pilot (this assistant)
Pilot runs on the visitor's own AI key from Anthropic, OpenAI, Google Gemini, or any OpenAI-compatible API (including a model on their own computer). The key is kept only in their browser (for this tab, or on this device if they choose "remember") and goes only to that provider; MTRX Horizyn never sees it or pays for it. The provider bills the key. AI keys are for grown-ups (the AI companies require 18+). Pilot can optionally make pictures or videos with a separate image or video key. On the Genesis page Pilot can show projects and the next step, and (after the visitor presses Allow) add a step, start a project or fill in today's spark. It never deletes, pays or messages anyone. Its settings are behind the gear button.`;

  // Genuine strengths, from the real features. No rival is named and there
  // are no made-up numbers.
  const STRENGTHS = [
    "Genesis is free, needs no account and no sign-up, and keeps every project in the visitor's own browser: ideas are never sent to MTRX Horizyn.",
    "Genesis's checklist is 19 plain-word steps from Spark to Launch, and it bends to each idea: hide steps that don't fit, add up to 30 of your own.",
    "Today's spark builds a habit without pressure: a streak with a freeze for a missed day, and no reminders, countdowns or nagging.",
    "Ask Genesis is made for first-time founders, many of them young: plain words, short answers, no personal details asked for, and unsafe requests refused. It's free each day, or unlimited with your own AI key.",
    "Your projects move with you as a file you own (Download and Import); nothing locks you in.",
    "The site sets no cookies for visitors, has no tracking, analytics or ads, and loads nothing from other companies.",
    "On Orbyt builders keep 100% of their idea: MTRX Horizyn takes no cut, no equity and no ownership, no money moves through Orbyt, and investors contact the builder directly.",
    "CyberLogix AI keeps calling, a text then a phone call then the next person, until someone answers, and its sensors work apart from the fridge's own controls.",
    "OmniArmor.ai names the rule behind every check and counts the deadlines for you.",
    "With the Kitchen Safety Bundle the daily temperature checks fill themselves in from real readings.",
    "In RankUp a parent always makes the final call on a chore's photo proof, and it's free for one child.",
    "Pilot works with the AI provider you already use, on your own key, and asks before it changes anything.",
    "The site is honest about where things stand: the apps say \"in development\" until the day they open.",
  ];

  function liveFacts() {
    const f = (window.Pilot && window.Pilot.config && window.Pilot.config.facts) || {};
    const lines = [];
    lines.push(f.ai
      ? `Ask Genesis's free help is on: ${f.freeDay} answers a day per visitor (${f.freeHour} an hour), shared fairly. With their own Pilot key there is no limit.`
      : "Ask Genesis's free help isn't switched on right now; visitors can still use it with their own AI key set in Pilot.");
    lines.push(f.pro
      ? `Genesis Pro is on. It's a subscription a grown-up buys through Stripe (from ${f.proPrice} a month; the exact price shows before paying; cancel any time with Manage subscription). It gives up to 100 Ask Genesis answers a day of its own, longer answers, a four-week plan, website words and price ideas, a private cloud backup and a tidy plan download. Genesis stays free without it.`
      : "Genesis Pro isn't offered right now: everything in Genesis is free.");
    lines.push(f.review && f.reviewAi
      ? `Orbyt Pitch Review is on: optional feedback before publishing a listing. The builder sends the project privately with Orbyt's "Get feedback first" form, then pays once, ${f.reviewPrice} (not a subscription), as a grown-up (18+) through Stripe. It is an AI-written review of the idea, usually within an hour: what's strong, what to fix, the next 3 steps, and whether it's ready to show on Orbyt. To write it, the idea's words (never a name or email) go to an AI service, and the grown-up agrees to that at checkout. Full refund if it isn't there within ${f.reviewDays} days or the idea can't be reviewed. Showing a project stays free. Never push it, and never say a person writes it.`
      : f.review
      ? `Orbyt Pitch Review is on: optional feedback before publishing a listing. The builder sends the project privately with Orbyt's "Get feedback first" form, then pays once, ${f.reviewPrice} (not a subscription), as a grown-up (18+) through Stripe. A real person at MTRX Horizyn emails a personal review of the idea within ${f.reviewDays} days: what's strong, what to fix, the next 3 steps, and whether it's ready to show on Orbyt. Full refund if it's late or the idea can't be reviewed. Showing a project stays free. Never push it.`
      : "Nothing in Orbyt costs anything: showing a project, contacting a builder, partnering and business enquiries are free.");
    if (f.early) lines.push("The early access list is open (page: /early-access): people can join to hear first about the apps; founding members get a launch discount.");
    if (f.appvaultFee) lines.push(`AppVault's fee is ${f.appvaultFee}% of each sale; the builder keeps ${100 - f.appvaultFee}% minus Stripe's card fees. Free apps cost nothing.`);
    if (f.creators) lines.push("The creator program is open (page: /creators): creators make videos about the apps and earn a share of what their viewers pay.");
    return lines.join("\n");
  }

  // ---------------------------------------------------------------- Genesis tools
  // Only on the Genesis page, where its own code (window.GenesisBridge) is
  // there to do the work through the page's own rules. Read-only tools run at
  // once; the others run only after the visitor presses Allow.

  const G = () => window.GenesisBridge;
  const onGenesis = () => Boolean(G());
  const STAGE_NAMES = { spark: "Spark", plan: "Plan", build: "Build", launch: "Launch" };

  function pick(args, ctx) {
    if (args.project) return args.project;
    if (ctx && ctx.lastProject) return ctx.lastProject;
    return "";
  }

  const TOOLS = [
    {
      name: "show_my_projects", kind: "read", available: onGenesis,
      description: "List the visitor's Genesis projects in this browser: name, pitch, who it's for, stage, progress and next step.",
      parameters: { type: "object", properties: {} },
      run: () => {
        const list = G().list();
        return list.length ? { projects: list.slice(0, 25) } : "There are no projects yet.";
      },
    },
    {
      name: "whats_my_next_step", kind: "read", available: onGenesis,
      description: "The next step for a Genesis project (the one open on screen, or the most recent, unless a name is given).",
      parameters: { type: "object", properties: { project: { type: "string", maxLength: 60, description: "The project's name, if not the current one." } } },
      run: (args) => G().next(args.project || ""),
    },
    {
      name: "add_step", kind: "change", available: onGenesis,
      description: "Add a step of the visitor's own to a stage of a Genesis project's checklist.",
      parameters: {
        type: "object",
        properties: {
          project: { type: "string", maxLength: 60, description: "The project's name. Leave out for the project open now, or the one just started." },
          stage: { type: "string", enum: ["spark", "plan", "build", "launch"], description: "Which stage the step belongs to." },
          step: { type: "string", maxLength: 120, description: "The step, in a few plain words." },
        },
        required: ["stage", "step"],
      },
      describe: (args, info) => {
        const fresh = !args.project && info && Array.isArray(info.before) && info.before.includes("start_project");
        const found = fresh ? null : G().find(args.project || "");
        const where = fresh ? "the new project" : found ? found.name : args.project || "your project";
        return `add the step “${args.step}” to ${where} (${STAGE_NAMES[args.stage]})`;
      },
      run: (args, ctx) => G().addStep(pick(args, ctx), args.stage, args.step),
    },
    {
      name: "start_project", kind: "change", available: onGenesis,
      description: "Start a new Genesis project from an idea, with its name, one-line pitch and who it's for.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", maxLength: 60, description: "A short name." },
          pitch: { type: "string", maxLength: 140, description: "What it does, in one line." },
          audience: { type: "string", maxLength: 120, description: "Who it's for." },
        },
        required: ["name", "pitch", "audience"],
      },
      describe: (args) => `start a new project “${args.name}”: ${args.pitch} (for ${args.audience})`,
      run: (args, ctx) => {
        const r = G().startProject(args);
        if (r && r.ok && ctx) ctx.lastProject = r.id;
        return r;
      },
    },
    {
      name: "fill_spark", kind: "change", available: onGenesis,
      description: "Save the visitor's answer to today's spark (one line, up to 140 characters). Today's prompt is in the screen facts.",
      parameters: { type: "object", properties: { answer: { type: "string", maxLength: 140, description: "The one-line answer." } }, required: ["answer"] },
      describe: (args) => `save “${args.answer}” as today's spark answer`,
      run: (args) => G().fillSpark(args.answer),
    },
  ];

  window.PilotPack = {
    knowledge: KNOWLEDGE,
    get strengths() { return STRENGTHS; },
    tools: () => TOOLS,
    facts: () => {
      const lines = [liveFacts()];
      if (onGenesis()) {
        const s = G().spark();
        lines.push(`Today's spark prompt: “${s.prompt}”. ${s.answer ? "The visitor has answered it today." : "Not answered yet today."}`);
      }
      return lines.join("\n");
    },
  };
  if (typeof module === "object" && module.exports) module.exports = window.PilotPack;
})();
