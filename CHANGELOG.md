# What changed

The newest version is at the top. The number in `VERSION` is shown at the
bottom of the home page and the console, and by `/healthz`, so you can tell
which version is live.

## 1.43.0 (7 December 2026)

**The site comes alive in 3D: a glowing horizon on Home, each app's own object, real screens and gentle motion.**

- **Home:** the picture at the top is a glowing horizon in real 3D with Genesis, Orbyt, AppVault,
  CyberLogix AI, OmniArmor.ai and RankUp orbiting it. It turns slowly, leans a little toward a mouse
  pointer and drifts as you scroll; the headline and buttons stay on top of it and readable.
- **Each app has its own object**, made for the site: Genesis's crystals that assemble, Orbyt's planet
  with its rings, AppVault's glass shelves of apps, CyberLogix AI's glass fridge, OmniArmor.ai's shield
  and RankUp's coin and badge. They are on the app cards on Home (a small still picture that floats and
  leans toward the pointer), at the top of the Genesis, Orbyt and AppVault pages (alive in 3D), on the
  apps list, and at the top of each app's page.
- **Real screens on Home:** a new "Real screens (pretend data)" row shows the site's own pages in a
  laptop and phones: Genesis with a pretend project, Orbyt's and AppVault's lists, and the hands-on
  demos of CyberLogix AI, OmniArmor.ai and RankUp. They are pictures of the real pages, with made-up
  data (tools/gx_shots.py takes them again).
- **Motion:** sections rise in as you scroll to them, numbers count up, buttons and cards lift a little
  under the mouse, and moving between pages fades instead of flashing (in browsers that can).
- **Fast first:** every 3D picture starts as a still of the same scene (made by tools/gx_posters.py), in
  the very box the 3D will use, so nothing jumps. The 3D code (about 17 KB gzipped, written for the site,
  nothing from another site) is fetched only after the page has loaded, one 3D scene a page, paused
  when it is scrolled away or the tab is hidden. A computer that can't keep up gets fewer pixels
  drawn, and the panels around a scene no longer blur what is behind them (that cost half the frames).
- **Never on the words:** on Genesis, Orbyt and AppVault (computers) the object has a column of its own
  between the words and the example, so it never covers a line or reaches the panel's edge; on phones
  it sits in the title's row, smaller where the title fills it. Each app's page leaves its object room
  on tablets, and Home's orbit keeps clear of "sale.".
- **Fixes on the way:** on a tablet (721 to 900 px wide) Home's headline lost "sale." off its edge;
  it is a little smaller there now and fits.
- **Less motion:** where you asked your device for less motion, turned on calm mode, save data, have a
  small device, or a computer without a graphics card (or without 3D at all), the still picture stays
  and nothing moves. On phones the 3D never takes a tap or a scroll and never covers the words or
  buttons, and Home's cards stay put (Pilot rests in the gaps between them).
- **Tests:** every 3D box has its still picture, the 3D code is fetched only after the page and only
  when wanted, less motion keeps the still pictures, nothing comes from another site, the extra code
  stays within its budget, the horizon pauses off screen, a computer drawing in software keeps the
  still picture, no page scrolls sideways at 320 or 375 px, and no 3D object covers a line of words, a
  button or a link, or is cut off, at 1024, 1280, 1440, 1920, 375 and 320 px.

## 1.42.1 (6 December 2026)

**A few fixes: Orbyt duplicates, some wrong Pilot answers, and two layout details.**

- **Orbyt:** the same project sent twice from the same email (case and spaces ignored) while the first is
  still waiting makes no second listing and no second email, as on AppVault. The form says "Already
  waiting." and leaves out the spam-folder line, because no new email was sent.
- **Pilot, what MTRX Horizyn does:** on Home, a broad "what do you do", "what is this company" or
  "what's all this" (in many wordings, such as a grandparent's "what is it you lot actually do") gets
  the company as a whole: its one idea and its three groups, not a single app.
- **Pilot, stopping emails:** "I keep getting your launch updates and want them gone" and other ways
  of stopping, unsubscribing or turning off the emails get the unsubscribe answer, never "MTRX never
  takes equity". ("I keep getting" no longer reads as keeping money.)
- **Pilot, any idea:** an idea that isn't software (sourdough at a farmers market, a stall, a service)
  planned with Genesis gets "any idea, not only apps", never "sell it on AppVault".
- **Pilot, must I finish one stage before another:** "No: move on when it feels right", never "Every
  step done? Well done!".
- **Pilot, Genesis privacy:** Orbyt's "it's public, share only what you're happy for anyone to see" is
  no longer added to Genesis's answer that MTRX Horizyn never sees your idea.
- **Pilot, two apps compared:** "the difference between CyberLogix and OmniArmor" describes both.
- **Pilot, AppVault buyers:** sharing a key is answered to the buyer (each purchase has its own key,
  so don't share yours), and "does the 5% get added on top?" is "No: you pay the listed price."
  "I'm a buyer" and "I'm a seller" now say whose side a question is on.
- **Orbyt:** the room kept for the apps list before it's drawn matches its height at each width
  (it was 900px; folded on a phone the list is about 240px, so the page shrank while scrolling).
- **Home:** the What's new and Menu buttons are 44 x 44 on phones (they were 40 x 40).
- **Tests:** the duplicate Orbyt listing, the "Already waiting." form, the header buttons, the apps
  list's height, and the round-21 Pilot questions in several wordings each.

## 1.42.0 (6 December 2026)

**Pilot reads more wordings it was never shown, and knows whose side a money question is on.**

- **Pilot, word lists from the answers:** each built-in answer now has a list of the words that
  point to it, written by `tools/pilot_words.js` from the answer's own text and the tuning questions
  (never the held-out sets). When no rule fits, Pilot weighs the question's words against those
  lists; a clear winner is answered (without a Yes or No), a close call gets a chooser.
  `node tools/pilot_words.js --check` (run by the tests) says when the lists are out of date.
- **Pilot, buyer or seller:** "when I pay", "as a buyer", "my purchase" and the like mark the
  buyer's side, "my sales", "as a seller", "my listing" the seller's; on AppVault the other side's
  money answers are left out. Paying for an app now says where the money goes (to the builder,
  through Stripe's checkout; MTRX Horizyn takes 5%).
- **Pilot, have to and must:** "do I have to pay for Pro / buy a Pitch Review / connect Stripe for
  a free app / join early access" is a "No" with the right answer; a "what/where/how" question gets
  no Yes or No.
- **Pilot, "X or Y" and both:** "investors and to sell my app" is "you can do both"; a one-word
  second half is read as the first half's kind of thing only for the site's own names.
- **Pilot, traps:** one of the site's names beside another world's words and none of the site's
  topics (pro football, a games console, early access to a new phone, a shop's fridges, a bank
  account's safety) gets no built-in answer. Kinds of idea (a cake business, a club, a stall) are
  no longer mended into other words.
- **Pilot, the round-20 answers:** money at checkout; a crashing app's refund (the builder); My
  AppVault for apps bought; one key per purchase; each app's platforms; emailing a plan to someone
  without putting it online (Download); a closed tab (saved in this browser); "compulsory" steps
  (No: move on when it feels right); any idea, not only apps; nothing to install; a teacher and a
  class (no class view); Genesis doesn't write code; the Spark stage; what's ready today; revenue
  (no figures); fridge alarms with a safety checklist (the Kitchen Safety Bundle); which of the
  three tools does what; RankUp's pocket money record; who made the site; no email to look around;
  a listing waiting for its check. Also: "what's the catch", spam, a broken page, a guessed fee,
  a mail that never arrived, a newsletter, messaging a builder, a price you decide.
- **Pilot's chooser:** its buttons are at least 44px tall on phones and touch screens.
- **Genesis:** a step-tick toast no longer covers a card's heading or its opening line (the Launch
  checklist's, at 375x667): it checks from just above to just below itself, and at the bottom of
  the screen it never sits on a heading.
- **AppVault:** the same app sent twice from the same email while the first is still waiting makes
  no second listing and no second email; the form says it's already waiting.
- **Tests:** the round-19 and round-20 reviewers' questions, a new tuning set (80) and a sixth
  held-out set (40, counted three times, never looked at); browser checks for the chooser's height
  and the checklist toast; a test for the duplicate listing.

## 1.41.0 (6 December 2026)

**Pilot asks when a question pulls two ways, and the phone pages read as one.**

- **Pilot, how sure it is:** an answer is given outright when one topic clearly fits; when the
  question's meaning pulls two ways (sharing one plan privately vs showing it on Orbyt, a seller's
  payout vs checkout or the account, cancelling vs sharing, a lost or deleted email vs Delete or
  Edit, two people at the same time vs many projects, "X or Y?"), Pilot says "I'm not sure which
  you mean:" with two or three buttons, the likeliest first; with nothing that fits, the page's
  topic buttons, as before.
- **Pilot, must and may:** a question about whether something is required gets a "No" when the
  answer says it isn't (finishing every step, joining early access, paying to browse Orbyt), and a
  "Yes" lead is dropped from any other answer that doesn't say it's required.
- **Pilot, the round-19 wrong answers:** a deleted manage-link email is "search your inbox", not
  Delete; sharing a plan with one person is Download and send the file (on Orbyt: there's no
  private sharing, listings are public); two people editing one plan at the same time is "Genesis
  has no live sync", not "many projects".
- **Pilot, new answers and new words:** Genesis Pro's yearly price as the page shows it; showing
  on Orbyt and selling on AppVault (you can do both); AppVault is for finished apps; the Kitchen
  Safety Bundle's terms (not set yet); early access is free; Orbyt's Looking for filter; moving on
  before every step is ticked; which phones the apps come to (none is out yet); a new computer on
  AppVault (My AppVault); browsing Orbyt is free for investors; who can see a listing; where plans
  are saved; how long until a listing is up; how to write a one-line pitch; and more wordings for
  "is this legit?", "what can I use now?", the person behind a listing and an angel investor.
  A fridge at home, SEO, a password vault and a bank's app get no built-in answer.
- **Home page on a phone:** the hero keeps "an idea, a fridge, a deadline, the chores", so "what
  matters" leads into the apps.
- **Genesis:** with no clear place near the top (a 320px phone), a toast goes to the bottom of the
  screen, above the safe area and clear of Pilot's robot; its check for headings no longer misses
  short ones.
- **AppVault:** each promise's heading is its own opening words, said once.
- **Tests:** a fifth held-out set (counted three times, never looked at) and five new tuning sets;
  browser tests for the toast at 320x568, 320x640 and 375x812, and for the phone hero.

## 1.40.0 (6 December 2026)

**Pilot would rather ask than guess.**

- **Pilot, "I'm not sure which you mean":** when a question pulls two ways (a buyer's words on a
  seller's answer, money words on the account answer, sharing words on cancelling, emailing a plan
  on "show it on Orbyt"), Pilot says "I'm not sure which you mean:" with two or three buttons, and
  each button gets that topic's answer. It's opt-in in the chat window (still core 1.4.3): an app's
  answer may be words plus a short list of choices.
- **Pilot, a Yes or No only when it's sure:** an answer drops its Yes or No when the question is
  asked as a choice ("one-off or monthly?"), and when typed words only matched a button on a word
  or two. A fixed Yes or No follows the question: "do I have to use my real name?" is a No, "can I
  use a nickname?" a Yes (and the same for updates, kids on the site and the safety warning). A
  question with words the site doesn't use, or another service by name ("do I need an
  account to use Spotify?"), gets no button's answer on a shared word.
- **Pilot, the round-18 answers:** emailing a plan to a partner is Download and send the file; a
  buyer's "do I need an account for a free app?" is No accounts; "when does the money land?" is
  Stripe's own payout schedule; sharing or pirating an app is the licence key (each purchase has
  its own, and builders can check keys); "am I too old?" is a No on every page; early access
  typos get "check spam, then press Confirm"; and stopping the emails is the unsubscribe link.
- **Pilot, names:** two or three unknown words after "bought", "cancel", "made" or "the builder of"
  are read as an app's or project's name, and on AppVault and Orbyt the live listings' names count.
- **Pilot, new answers:** what's usable today, passing details to other companies (no), the
  Kitchen Safety Bundle (monthly, per location), kids using the site, which phones an app in
  development will come to (not out yet), "is this a scam?", "can you build my app?" (no, but
  Genesis is free); on Orbyt a stranger asking for bank details or a fee (never send them), "a
  slice" (no cut), a nickname (your display name), a lost manage link (search your inbox for
  "Orbyt"), writing a pitch and turning messages off; on AppVault free updates (My AppVault always
  has the newest approved version) and a lost purchase.
- **Orbyt:** each promise's heading is its own first sentence ("You keep 100% of your idea.", once).
- **AppVault:** "Browse apps" shows only once there are apps, as on Orbyt.
- **Genesis:** "On to Launch!" sits clear of the Stage card's edge and heading.
- **Pilot's robot:** steps clear of Genesis's Ask Genesis answer and AppVault's card titles.
- **Tests:** a fourth held-out benchmark set and two new tuning sets; a chooser that offers the
  right topic counts as partial, never as a wrong answer, and no set has a confident wrong answer.

## 1.39.0 (6 December 2026)

**Pilot reads messier questions, and the pages fit on every phone.**

- **Pilot, reading:** several typos in one question are mended word by word, still only when the
  question's subject backs the reading (short real words stay as typed). A name Pilot doesn't know
  (an app's, a project's, a person's, or anything in quotes) is read as a name, so it no longer
  makes a site question look like another subject. Every part of a question in parts is answered,
  and the same paragraph is never printed twice.
- **Pilot, who owns what:** "Could I own a piece of MTRX Horizyn?", "a shareholder in RankUp" and
  "invest in you" go to the Investors answer; "does MTRX want a share of my idea?" is still a No.
- **Pilot, home page:** more ways to ask how to contact us, food hygiene goes to OmniArmor.ai, and
  "isn't everything still in beta?" says what's ready and what's in development.
- **Pilot, Genesis:** whether Genesis Pro renews by itself (yes, until you cancel) and how a Pro
  refund works (email us; there's no refund button, and it's made by hand through Stripe), unticking
  a step, "give me an idea" (an example and today's spark), "I'm not good with computers", using it
  offline (it needs the internet to open, then keeps working), "isn't Pro a waste?" (you don't need
  it), more than one idea at once, and the daily limits from the page's own numbers.
- **Pilot, Orbyt:** "can investors wire me money through Orbyt?" (no: it's a showcase), "nobody has
  messaged me" (tips), and "isn't it risky to put my idea in public?" (it's public, so share only
  what you're happy for anyone to see).
- **Pilot, AppVault:** the largest file on its own, listing a free app, the currencies ("can I
  charge in pounds?"), and no listing or monthly fee (only 5% of each sale).
- **Pilot, three kinds of wrong answer:** wanting people to see your plan ("I'd like people with
  money to see it, where do I put it?") now gets Show it on Orbyt, while asking whether they can see
  it stays the privacy No; a lead-in ("my wife asks:", "quick q -", "two things:") no longer stops a
  question in parts from being split; and "I'm 70 and not very technical, will I manage?" gets the
  easy answer, with the age answer kept for being allowed ("am I too old?" is now a No).
- **Benchmark:** 120 new questions in another voice (older visitors, second-language writers,
  sceptics), split into a tuning set (`tune5.txt`) and a third held-out set (`heldout3.txt`, now
  seen: its wrong leads were reviewed and their kinds fixed).
- **AppVault:** opening "For builders: checking a licence key" no longer makes the page 634px wide on
  a phone: the code sample wraps inside its box, and no opened answer anywhere on the site can widen
  the page.
- **Orbyt:** with no projects yet, "Show your project" is on screen twice, not four times.
- **Pilot's robot:** keeps clear of the form field being filled in, on every page.
- **Apps page:** in the home page's order: For builders first (Genesis, Orbyt and AppVault, with
  AppVault's fee on its tile), then For businesses, then For families.
- **AppVault:** with the site's email off, "Send me my link again" says so straight away, without
  asking the server (which showed an error in the browser's console).

## 1.38.0 (6 December 2026)

**Pilot answers more everyday questions, and the pages agree with each other.**

- **Pilot, home page:** "How do I contact you?" gives the real address (the one the home page
  shows), and says there's no phone line when asked for one. "Is RankUp free?" reads the same words
  as RankUp's Learn more card ("Free for one child. Standard and Elite plans add more."), from one
  place. A parent asking about kids or chores gets RankUp straight away.
- **Pilot, Genesis:** "cookies" gets the clear-your-data answer; "can I jump to step 3?" and "skip
  ahead" get "tick the steps in any order"; small typos ("questons", "meny") are read.
- **Pilot, Orbyt:** new answers for taking a listing down for good, showing more than one project
  (no limit, but up to 3 an hour and 6 a day from one place, the server's own numbers), "can buyers
  pay me through Orbyt?" (no: Orbyt is a showcase, sell it on AppVault), a project not made in
  Genesis (fine), and a few tips for getting noticed.
- **Pilot, AppVault:** stopping a monthly payment, setting your own price (free, one-time or
  monthly, with the real range and currencies), the file types and size the form takes (from
  AppVault's own list), and an app that doesn't work (ask the builder first, then refunds).
- **Pilot, overall:** when two answers score close together, Pilot gives the facts without a
  leading Yes or No. A second held-out benchmark set (50 questions, casual wordings with typos) and
  a new tuning set are in `tests/js/pilot-bench/`.
- **Apps page:** the apps by their full names (CyberLogix AI, OmniArmor.ai) under For businesses
  and For families, as on the home page. Pilot is a short note at the end, not a product.
- **Console:** RankUp is last in Our platforms and in the chart's legend, from the same list.
- **AppVault:** a failed submit moves to the first wrong field on the page and scrolls it into
  view. After "Bring a project from Genesis" fills the form, focus moves to the first empty field.
  With nothing listed and selling closed, one note says so (there were two saying nearly the same).
- **Early access:** "when OmniArmor.ai and RankUp open" (and "opens" for one app), in the email
  and on the confirm page.
- **Orbyt:** with no projects yet, there's no "Browse projects" button leading to an empty list.
- **Genesis:** on a 320 wide phone the spark week leaves room for the robot in the corner.

## 1.37.0 (6 December 2026)

**Pilot understands more ways of asking, and the site says one thing everywhere.** With no AI key,
Pilot now gets far more new wordings right, still never guesses, and is easy to open on a phone.

- **Pilot:** typed questions are matched by meaning, not only by exact words: words that mean the
  same thing, simple word endings, one slip in a longer word, and a score for each answer that has
  to win clearly, or Pilot says it isn't sure. A question in two parts ("is it safe and do I have
  to pay?") gets both answers. Questions about something else entirely ("How old is the universe?",
  "Is bitcoin a good investment?") get the usual "add a key" reply instead of a wrong answer. New
  answers: a price for an app that isn't set yet, cancelling Genesis Pro, what Genesis doesn't make
  (logos, videos, code), hiding a listing, showing a project at any stage, paying with PayPal (it's
  Stripe's checkout), what a seller keeps from a given price ("$5.00 sale: $4.75 is yours"), sending
  a project to a friend, and clearing the browser's data. "Are the investors real?" no longer gets a
  "No". On a phone, **Ask Pilot** is in the Menu (Genesis, Orbyt, AppVault and the home page's menu).
  On Orbyt the robot keeps clear of "I'd like to buy" and each project's stage.
- **A benchmark for Pilot:** about 500 questions in new words, in `tests/js/pilot-bench/`, graded
  as correct, off-target, missed or confidently wrong. The held-out set (never tuned on) is part of
  the JavaScript tests.
- **One order:** CyberLogix AI, OmniArmor.ai and RankUp, RankUp last, in every list and sentence
  (early access, Orbyt, Genesis, the creators page, privacy, terms), from one place.
- **Apps page:** Genesis and Orbyt are "For builders", as on the home page (it said "Side shows").
- **RankUp pictures:** both are calm screens from the parent side of the demo, framed below the
  demo's own bar: the Kids screen with what each child is owed, and the pocket money record. No
  XP and no game icons.
- **Home:** at 1280 wide "sale." no longer runs onto the planet; wider than 1366 the whole second
  line of the headline shows.
- **Orbyt:** while publishing is closed the page says "Publishing opens soon." (the console still
  says why), and "You can still browse the projects" only when there are some.
- **AppVault:** a new licence key appears inside its app's card and names the app; focus still moves
  to it. With the site's email off, a free app's "What you get" no longer promises an emailed key.

## 1.36.0 (6 December 2026)

**Pilot's first words fit the question.** A "Yes" or "No" at the start of an answer now matches the
way the question was asked, Pilot answers more of what people really type, and AppVault and Orbyt
get a round of fixes.

- **Pilot:** "Do I keep my idea?" gets a "Yes" and "Does MTRX own my idea?" a "No", and the same for
  the free, privacy, equity, selling age and subscription answers. "Is Pro better than free?" goes to
  the Pro answer. "How do I stop my subscription?" gets the buyer's cancel answer. New answers: what
  MTRX Horizyn makes, who's behind it and which apps there are (home); how many steps Genesis has,
  hiding or skipping steps, what a spark is, and help with the first step, with the dog-walking
  example (Genesis); selling shares ("No: nothing on Orbyt is an offer of shares"), whether investors
  are checked (they aren't, and Pilot says so), how many investors there are and featured projects
  (Orbyt); a lost email goes to "Send me my link again", and a long question about selling gets the
  steps (AppVault). One missing letter in a short topic word, such as "acess", is understood.
  Questions Pilot can't answer still get no made-up answer.
- **Apps:** CyberLogix AI, OmniArmor.ai and RankUp each have one short line and one longer one,
  used everywhere from one place. On Orbyt's "Our apps" RankUp comes last, as on the home page. The
  RankUp pictures are now real screens from the parent side of the app, with pretend data: the chore
  history and the pocket money record.
- **Home:** at laptop widths the hero's words keep clear of the picture.
- **Orbyt:** the manage page has the same top menu as every other page (with AppVault, without
  Brand). On a computer a project's details open with the contact form beside them.
- **AppVault:** the thank-you page has a **Copy** button for the licence key, and a key only ever
  breaks after a dash, never inside a group. After "Make a new key" the focus moves to the new key.
  On a computer an app's price sits beside its name. "You can cancel the subscription any time" is
  shown only for monthly apps. While selling or listing isn't open the page says so plainly ("Selling
  isn't open yet. Check back soon."); the console still gives the reason. Without email, "Send me my
  link again" no longer promises free downloads, and "Get it free" gives way to what still works for
  that app (its download or web app). On the narrowest phones the search box says "Search apps".

## 1.35.0 (6 December 2026)

**Pilot answers what people type.** With no AI key, a typed question that matches no button, or
matches two equally, now goes to the page's own topic answers, long questions included, and small
spelling slips are mended. The home page's quick tour starts with the three tools ready today, and
Genesis, Orbyt and AppVault get a round of layout fixes.

- **Pilot:** the panel has a new, opt-in `typedAnswer(text)` setting (the core stays 1.4.3 and works
  as before without it; see docs/PILOT.md). The site uses it, so questions such as "Is Orbyt free?",
  "Will people see my email?", "I deleted my project, can I get it back?", "How many free AI questions
  do I get?", "Can I sell a game?", "Can I cancel my subscription?", "Who owns this?" and "How do I
  contact you?" get their own answers on the right page, and the first line fits the question (a
  "No" to "Will people see my email?", a "Yes" to "Is it private?"). "Do you track me?" now starts
  with "No". One swapped, missing or extra letter in a topic word ("genisis", "subscribtion",
  "shwo") is understood; real words are never changed into others. "What's My AppVault?" gets its own
  answer.
- **Home:** the quick tour opens with "Plan it. Show it. Sell it." (Genesis, Orbyt and AppVault),
  then the apps in development: CyberLogix AI and OmniArmor.ai for businesses, RankUp for families.
  RankUp is described as household chores and routines everywhere, never as a game with points or
  levels, and its demo shows chores done today. On a phone the tour is taller and its words keep
  clear of the close button.
- **Genesis:** on a phone the top bar has a **Menu** with every page (it showed only Home); the same
  menu is on Orbyt, AppVault and their manage, thanks and My AppVault pages. "Built it? Sell it on
  AppVault" is a proper button beside "Show it on Orbyt". A message never covers "All projects" or
  any other button: it moves down to a clear spot, and checks again after the page scrolls.
- **Orbyt:** on a laptop the first row of projects is on the first screen: the hero is shorter, the
  long heading over the projects is now just "Projects" beside the filters, and the three promises
  sit under the projects (the hero names them in one line). The empty showcase only asks you to be
  first while publishing is open. The manage page has clear spacing and dividers, and **Delete** has
  its own red section at the end, with a warning.
- **AppVault:** a long app name wraps between words on a narrow phone, with the price under it. On a
  phone Category, Platform and Price wait behind a **Filters** button. The desktop hero shows an
  example app card, marked "Example app". Buying without the 18+ tick puts the focus on the tick,
  and the message is linked to it. The new-key panel in My AppVault says "shown only now" once and
  has a **Copy** button that says "Copied". The thanks page no longer says "Thank you" twice. The
  manage page matches Orbyt's (spacing, dividers, a red Delete section) and no longer lists "No file
  yet" as if it were a file. The closed and empty notices only promise what's there: free apps to
  get only while one is listed, and "Be the first to sell it here" only while listing is open.

## 1.34.0 (6 December 2026)

**Plan it. Show it. Sell it.** The home page's headline now covers all three tools that are ready
today, with "From first idea to first sale." as its calm second line (also in the page's description
and share text). Pilot answers the questions builders actually ask about Orbyt and AppVault, and the
console's showcase, AppVault and Pitch Review lists get the whole width.

- **Pilot, with no AI key,** now answers on the right page: whether Orbyt takes a cut or any equity,
  what AppVault takes and how much a seller keeps (worked out from the server's own 5% fee), when and
  how payouts come, how to sell, edit a listing or sell a subscription, who owns an app or an idea,
  whether an email stays private, how long approval takes, how investors make contact, whether it's
  safe, and the difference between Orbyt and AppVault. On Genesis, "Will you steal my idea?" gets a
  real answer (it's yours, and it stays in this browser), and "How do I sell it?" and "Show it to
  investors" point to AppVault and Orbyt. Typos such as "orbit", "appvalt" and "payed" are understood.
  "Do I need an account?" on AppVault and "Why is there a kids app here?" on Home were answered by the
  wrong button; they now get their own answers (no accounts, private links; the company's story). On
  AppVault, "How do I sell my app?" replaces "What apps are coming?" among Pilot's buttons, and on
  Orbyt (while Pitch Review is off) "Bring a Genesis project" is answered at once instead of being sent
  to the AI. "Is Orbyt free?" still gets the no-key reply on Home and Orbyt, where its two words belong
  to two other buttons; it's answered on Genesis and AppVault.
- **Console:** the Orbyt showcase, AppVault and Pitch Reviews sections span the full width, and on a
  phone or narrow window a **Sections** menu reaches every section (Sign out moves into it on a phone).
  On a laptop-width window the top bar drops the device name so **Sign out** stays on one line.
- **Orbyt:** after **Contact the builder**, a clear "Sent" panel replaces the form and takes the focus;
  on a computer an opened project fills the whole row, with its details and the contact form side by
  side. The three promises show once, near the top, with a one-line reminder in the form, and the
  leftover 18+ box no longer shows above "Received.". The top menu has AppVault.
- **AppVault:** the search box and the manage page's file picker match the other fields. The promises
  sit below the apps, so the first row of apps is on a computer's first screen. Each app has a tile
  with its initials on one of six calm tones (a monogram, not an uploaded picture: uploads would need a
  new checked-image pipeline). The "approved" email now says only what's still missing (Stripe, or a
  file or web-app link). Genesis's **Built it? Sell it on AppVault** fills in the sell form from the
  project, the way **Show it on Orbyt** does.
- **Genesis:** "On to Launch!" and the other toasts sit just under the top bar instead of over the
  logo. The Launch step reads "Show it on Orbyt, or sell it on AppVault.", and the menu has AppVault.
- **One calm tone:** RankUp is "Household chores and routines kids actually do" everywhere (Pilot,
  Orbyt's Our apps, early access, the projects list); Orbyt's Our apps buttons are neutral like the
  home cards. The Projects tile is now the Apps tile and counts the six apps on the cards (3 ready, 3
  in development), the phone's hero paragraph is shorter (with room above the first group of cards
  for Pilot's handle), and the home page's top menu has AppVault.

## 1.33.0 (6 December 2026)

**The home page shows all six apps as one even family.** Genesis, Orbyt, AppVault, CyberLogix AI,
OmniArmor.ai and RankUp now sit on the same card: the same size, border, background, type and two
buttons. Each keeps only its own icon and a faint tint of its colour, at the same low strength. No
card glows and no app gets a louder button.

- **Grouped by who it's for:** For builders (Genesis, Orbyt, AppVault), For businesses (CyberLogix AI,
  OmniArmor.ai) and For families (RankUp). RankUp is described by what it does for a household: chores
  and routines kids actually do.
- **Ready first.** Ready apps are marked "Ready today" with **Open** and **What it does**. Apps still
  being made follow on the same card, marked "In development", with **What it does** and **See
  screens** (or **Early access** when it's on). The status label is the only difference.
- **No phone previews on the cards.** The screens are still one tap away in the big viewer.
- **The hero no longer repeats the ready apps** as chips; its line, the About tile and the company
  sheet now tell one story: software that keeps people on top of what matters, with Genesis, Orbyt and
  AppVault for builders and CyberLogix AI, OmniArmor.ai and RankUp for businesses and families.
- **AppVault is no longer left out:** the Projects tile ("This site (Genesis, Orbyt & AppVault)"), the
  phone's What's new line, the news strip (a new AppVault item) and Pilot's answers about what's ready
  and what MTRX Horizyn made all name it. Genesis, Orbyt and AppVault have their own icons.
- **On a computer the home page scrolls:** the first screen is the hero and the first row of cards, and
  the rest follows below. Pilot rests beside the cards, never over one, at any scroll.

## 1.32.1 (3 December 2026)

**Pilot no longer sits on a button at the very bottom of the screen.** When it checked a corner for
nearby links and buttons, its last row of checks fell just past the window's edge, where the browser
finds nothing, so a button whose top was a few pixels above the edge was missed (Genesis's "Save my
spark" at 1024 px wide). The checks now stay on screen.

## 1.32.0 (3 December 2026)

**AppVault: an app library where builders sell finished apps.** Builders list apps they made, buyers
buy them or get the free ones, and MTRX Horizyn takes 5% of each sale. Orbyt doesn't change: it stays
free, only for showing a project, with no cut and no money through it. Every page that mentions both
says so.

- **Browse, search and filter** at `/appvault` (by category, what it runs on and price), with a
  shareable details view for each app (`/appvault#a-<id>`): what you get (a download with its SHA-256
  and/or a web-app link, plus a licence key), the builder, and help. Fits 320px phones to computers.
- **Sell your app.** The name, a line, a description, a category, platforms, the price (free, one-time
  or monthly), an optional web-app link and support contact, a display name, an email that's never
  shown, and three ticks (18 or over, it's mine to sell, no malware or stolen code). The form shows the
  fee on the price as it's typed. The owner checks each listing and each new file first.
- **The builder's manage link**: edit (text or price changes go back for a check; a new price is only
  for new buyers), upload a new version (streamed to disk, size cap and extension allow-list), hide,
  delete, **Connect Stripe** (Express onboarding) and their sales: count, gross, fee and net.
- **Paying the builder.** Direct charges on the builder's own Stripe account, with a 5% application
  fee (`application_fee_amount` on one-time sales, `application_fee_percent` on subscriptions). The 5%
  is one constant used everywhere. The builder keeps 95% minus Stripe's card fees; MTRX Horizyn takes
  no ownership, equity or claim on the app.
- **Buyers need no account.** The licence key shows once after paying and comes by email with a
  private **My AppVault** link: apps, downloads (ten-minute tickets), keys, subscription status,
  **Make a new key** and **Cancel** (at the end of the time paid for). "Send me my link again" answers
  the same whoever asks.
- **Licence check for builders' apps:** `POST /api/appvault/licence` answers valid, one-time or monthly,
  and active until; it never says who bought the key. Monthly keys stop when the subscription ends or
  payment finally fails.
- **A Connect webhook of its own** (`/api/appvault/stripe`, `APPVAULT_STRIPE_WEBHOOK_SECRET`), applied
  once per event: checkout completed, subscription updated and deleted, invoice paid and failed, charge
  refunded, account updated. Selling opens only when the Stripe key, this secret, email and
  `MTRX_PUBLIC_URL` are all set; browsing and free apps work without Stripe.
- **The console's AppVault section:** Approve, Reject and Remove listings, Download to check, Approve or
  Reject each file, the latest purchases with **Refund** (which refunds the 5% fee too), and what keeps
  selling closed.
- **Files are only downloads**, served as attachments with a name made by the server, `nosniff` and a
  sandbox CSP, never from `static/`. Old files go by themselves (replaced versions 30 days on, deleted
  listings 35 days on), with the other clean-up jobs.
- **Everywhere else:** AppVault is on the apps list (with a simple page and a demo), the home page's
  Ready today (on a computer the three tiles now say only their names, so they keep one line), the
  home menu and search, the footer and the menus. Genesis offers "Built it? Sell it on AppVault" on a
  launched project, next to the Orbyt button. Pilot answers what AppVault is, the cut, payouts,
  refunds, keys, 18+ and the Orbyt difference.
- **Terms and privacy** (last updated 3 December 2026): an AppVault section in the terms (the fee, the
  seller's responsibilities, banned content, moderation, sellers 18+, buyers 18+ or with a parent's
  permission, refunds, and VAT and sales tax), and in the privacy page what is kept, what Stripe holds
  and for how long.
- **Safe by default:** same-site checks, rate limits, the hidden field for bots, the "mostly links"
  check and body limits on every form; no builder or buyer email on any page, answer, log or owner
  notice; everything a builder types is placed as text.

## 1.31.0 (1 December 2026)

**Orbyt is now a showcase: builders keep 100% of their idea.** Nobody who builds something in Genesis
should have to hand it to us. So Orbyt no longer asks people to pitch their idea to MTRX Horizyn: a
builder shows their own project, and investors and partners contact the builder directly. MTRX Horizyn
takes no cut, no equity and no ownership, doesn't see or join any deal, and no money moves through the
site.

- **"Built in Genesis: projects looking for investors and partners"** is the first thing on Orbyt: a card
  for each approved project (its name, one line, stage, what the builder is looking for, their display
  name and link), a details view, filters by "looking for" and by stage, and a plain "No projects here
  yet" when there are none. Each project has its own link (`/orbyt#p-...`) the builder can send to
  investors. It fits 320px phones to computers.
- **Show your project.** On a Genesis project, **Show it on Orbyt** (it was "Pitch this in Orbyt") opens
  the publish form with the project filled in: only its id is handed over, and nothing is sent until the
  builder presses the button. The form asks for the name, a one-line pitch, who it's for, a short
  description, the stage (idea, prototype, launched), what they're looking for (investors, a co-founder,
  partners, feedback), an optional https link, a display name and an email that is never shown, and three
  ticks: 18 or over (under-18s are asked to have a parent or guardian publish it), "this is my own idea",
  and "nothing confidential: this is public". The server checks every field again.
- **The owner checks each listing first.** A new listing waits until it's approved in the console's new
  **Orbyt showcase** section (Approve, Reject, Remove, and the number waiting on the sidebar). The builder
  is emailed when it arrives and when it's approved, each time with a private manage link to edit, hide or
  delete it, or turn messages off (only a fingerprint of each link is kept). Editing the public text sends
  it back for a check. While email isn't set up, Orbyt says plainly that publishing is closed for now.
- **Contact the builder.** Name, organisation (optional), email, investor / partner / other, and a message,
  passed on by email with the sender as the reply address. The builder's email is never on a page or in an
  answer. Same-site only, a few an hour per address and a fair number a day per builder, the hidden field
  for bots, the "mostly links" check and the 16 KB limit, as for Orbyt's other forms. Only a short record
  is kept (which listing, when, and investor/partner/other), for 90 days.
- **Plain promises** near the showcase, in the publish form and in the emails: you keep 100% of your idea;
  no money moves through Orbyt and nothing there is an offer of shares or any investment; listings are
  public, so share only what you're happy to make public.
- **Terms and privacy.** The terms have an "Orbyt showcase" section (listings stay the builder's, shown
  only with their permission until removed, checked and removable, 18+, no investment offers, deals are
  between the people involved). The privacy page says what a listing keeps, that the email is used only to
  pass on messages and send the manage link, and how long everything is kept (rejected listings 30 days,
  hidden ones a year, message records 90 days). The words about messages to MTRX Horizyn itself (partner,
  invest, buy) stay.
- **The old "Pitch an idea" path is gone.** Its card is now **Show your project**, with **Browse projects**
  beside it. Partner with us, Investors and Buy the company or an app are as they were. Pitches already in
  the inbox still show there (as "Idea for feedback").
- **Pitch Review is now "Get feedback on your listing before you publish".** While it's on (it's off by
  default), a private "Get feedback first" form takes the old pitch form's place, linked from the publish
  form, and the paid review says whether the project is ready to show on Orbyt. Its checkout, Stripe
  webhook and console are unchanged. While it's off, a pitch is refused.
- **Every page that said "pitch it to us" now describes the showcase:** the home page (its "today" line,
  the Orbyt tile and fact, the menu), Genesis's Launch step, the Orbyt app page and its demo, the footer
  links, Pilot's built-in answers (who owns it, the 18+ rule, what it costs, how to show a project) and
  its knowledge pack, the page titles and descriptions.

## 1.30.0 (25 November 2026)

- **Every app has a very simple page, then a hands-on demo.** Clicking an app on the home page
  (its name, "What it does", or the Genesis and Orbyt tiles) now opens a short page first: what it
  does in one sentence, three steps, one picture and two buttons. From there, "Try the demo" opens
  a pretend version you can tap through, with pretend data and nothing saved or sent:
  - **RankUp:** tap Done on a chore, accept it as the grown-up, and watch the coins and level go up.
  - **CyberLogix:** leave a fridge door open, get the text, say you're on it, and record the food.
  - **OmniArmor:** mark red and amber checks as done until everything is green.
  - **Genesis:** write an idea, get a plan and tick a step, then open the real Genesis.
  - **Orbyt:** pick a path and write a note (not sent), then open the real Orbyt.
  - **Pilot:** tap a question and get an answer straight away.
- **All apps in one place** at /apps (the home page's "Apps" link). Genesis and Orbyt are free
  tools on this site, so they have their own lighter "side show" look, and their first button opens
  the real thing.

## 1.29.0 (24 November 2026)

Home, Genesis and Orbyt round-12 polish.

- **Orbyt: "Is the review AI?" is answered "Yes".** It used to say "No: a Pitch Review is written by an AI
  service", the answer meant for "Is it written by a person?". Now the answer follows the question: asked
  about AI, a robot or a computer, Pilot says yes (or, while reviews are written by a person, "No, it isn't
  AI"); asked about a person, a human or someone, it says no (or yes); asked "Who writes it?", it just says
  who.
- **Shorter answers about the Pitch Review.** Who writes it, how long it takes and what it costs no longer
  repeat the whole "What's a Pitch Review?" paragraph (that button still gives it), and "Pitching is free"
  is said once.
- **More typed questions get Pilot's built-in answers with no key.** Orbyt: "I'm 11, can I send an idea?",
  "i am 10 can i send my idea", "How long does it take?", "How fast?", "How long until I get my review?",
  "Can you make my game?", "Is a human writing my review?", "How do I submit my idea?" and "I have an idea
  for a game" (pitch it here). Genesis: "How do I start a project?" and "Will I lose my idea?". Home: "Is my
  info private?", "How old do I have to be?" and "Can kids use this?" (anyone can use the site; Orbyt's
  rule for under 13s and under 18s; an AI key and the paid extras are for grown-ups), and "yo", "good
  morning" or "good evening".
- **Genesis: "Give me an idea" fills in the idea Pilot named.** Its "Try this example" link opens the start
  form with that very example (`#example/N`), not another one picked at random.
- **Orbyt: a send error stays in view.** The error box is placed again once the fonts are in and the page
  has drawn (like "Sent."), and arriving at a form no longer pulls the page back to the form's top once an
  error has shown, so "That didn't send", "Please wait a while" or "No connection" is always whole, just
  under the bar, however many sends fail.
- **Pilot keeps clear of more:** Orbyt's "Our apps" heading and the line under it, the Kitchen Safety
  Bundle card and each app's name and line, and on a computer "Other ways to talk to us" and the Business
  enquiries card (on a phone they fill the width, and the handle Pilot shows while hidden needs a free
  edge). On a
  phone, Genesis's spark week ends a little short of the card's edge, so Pilot's hello wave in the corner
  never covers today's circle.

## 1.28.0 (23 November 2026)

Home, Genesis and Orbyt round-11 fixes.

- **Home: the main button is "Start my idea (free)"**, straight to Genesis's start form, on a phone and a
  computer alike. "Get early access" is now the outline button beside it.
- **Home on a computer: "Ready today" (Genesis and Orbyt) under the headline**, as on a phone. Genesis
  and Orbyt are once each there now (the bottom row keeps About us and Projects), and where the screen
  isn't tall (940 px or less) the one-line "New" strip makes room for it (the bell still has the news).
  The page still fits one screen at 1024x768, 1280x720 and 1440x900.
- **Home: Learn more's close button has its own room.** It crowded "An MTRX Horizyn app"; now it sits
  beside the heading on a computer, and in a strip of its own above it on a phone.
- **"Explain this page" works without an AI key** on Home, Genesis and Orbyt: Pilot gives a short
  built-in summary of the page at once. With a key it is still the AI's own explanation.
- **Home: more typed questions get Pilot's built-in answers with no key:** "Is Genesis free?" (now one of
  the suggestions), "How much is Genesis Pro?" (only while Pro is offered, with its price from the
  settings), "Is my data safe?", "I have an idea for a game", "Who made this?", "What is Pilot?" and a
  plain "hi". "Help with my idea" now answers in the chat (its "Start my idea" link opens the form), so
  typed ideas get a reply too.
- **Genesis: "How do I start?", "Is my idea saved?", "What is Genesis Pro?" and "Where are my
  projects?"** are answered when typed, and "Give me an idea" gets one of Genesis's example ideas with
  a "Try an example" link.
- **Orbyt: "How long does the review take?", "Is the review written by a person?", "I'm 13, can I
  pitch?"** (the page's own age rules: under 13 a parent or guardian sends it; under 18 a grown-up signs
  any agreement) **and "Can you build my app?"** are answered when typed. "How much does it cost?" now
  starts with "Pitching is free; the only paid thing is an optional $19 Pitch Review" (the price from the
  settings), or "Pitching is free" while there's no Pitch Review.
- **Orbyt: a send error shows whole, just under the bar,** like "Sent." (its scroll margin is the bar's
  measured height), and is read out by screen readers.
- **Pilot keeps clear of more:** the home page's app cards (RankUp's is on a phone's first screen) and the
  Projects tile, each day of Genesis's spark week, and Orbyt's three steps and section headings.

## 1.27.0 (23 November 2026)

Home, Genesis and Orbyt round-10 fixes.

- **Home: the headline says what works today.** "Plan your idea today. Three apps on the way.", which
  matches "Ready today" (Genesis and Orbyt) right under it on a phone, and says honestly that the
  three apps are still coming. The day they open it says "Three apps, open now." (or "More apps on the
  way." while only some are). The demo keeps "Three apps that watch, warn and motivate."
- **Home: Pilot answers typed questions without an AI key.** "What is Genesis?", "Is it free?", "How
  much does it cost?", "When does RankUp open?", "Which app is for my family?" and the like get the
  right built-in answer. "What's ready today?" now also says what's free (Genesis, sending a pitch in
  Orbyt, and Pilot's built-in answers; Genesis Pro and Pitch Review named as optional paid extras only
  while they're on), and asking about one app starts with a line about that app ("RankUp is still in
  development.").
- **Home: the About card says "three apps, all in development"** (it said "three apps (3 in
  development)").
- **Home on a computer: room under the bar.** "Welcome to MTRX Horizyn" sat 6 px under it at 1440x900
  and touched it at 1280x720. The page still fits one screen.
- **Home: RankUp's screens no longer show a "Start for free" button.** RankUp is in development, so
  in the three pictures of its demo (the card, "Tap to see" and Learn more) the button is covered by a
  plain "Pretend data" label.
- **Genesis: "Show my projects" and "What's my next step?" are found when typed,** with or without the
  exact words ("my projects", "how is my progress", "what should I do next"), and so is "Help with
  today's spark" ("my streak").
- **Genesis: Pilot's spark tip gives one example answer to today's spark.** Each of the 45 sparks has
  its own example line, so a stuck visitor sees what one line can look like ("For today's spark, one
  line could be: ...").
- **Genesis at 320 px:** coming back, the star no longer sits over "back" (it steps aside under 360
  px); a first visit shows "Try an example" on one line; and today's spark's box is on the first
  screen even for the longest spark.
- **Genesis on a computer, one project:** the card's words sit at the top with their usual gaps (they
  were spread out over the card's height), and the stages fill the rest, one per line with their
  counts ("0 of 5"), down to the total.
- **Orbyt: after sending, "Sent." lands in exactly the same place every time,** right under the bar.
  The panel's top margin is the bar's own measured height (it was a 96 px guess, which left a gap on
  a phone), and it is put there again once the fonts are in and the page has drawn a frame.
- **Orbyt: coming back from a cancelled checkout only says "Your pitch was sent" when this tab sent
  it** (it holds the pitch's one-time code). Otherwise it can't know, so it says "Checkout cancelled.
  If you sent a pitch, it's on its way. Nothing was charged."
- **Orbyt: Pilot answers the page's questions when typed.** "Who owns my idea?" and "Will you build it
  without me?" (from "Before you send", now Pilot's second button on Orbyt, in place of "What is
  Orbyt?"; typed "What is Orbyt?" still gets what Orbyt is), "Do you reply?", "Is it a real person?",
  "How much does it cost?" and "Can I get a refund?".
- **Orbyt Pitch Review (AI mode): "usually within an hour"** in the offer, the FAQ, Pilot's answer and
  the terms (they said "within about an hour").
- **Orbyt on a phone: a shorter top,** one short paragraph ("It takes about 2 minutes, and a real
  person replies by email.") in place of two lines and two badges, so "Pitch an idea" shows whole on
  the first screen at 375x667 (it now ends at 445 px, was 579 px).
## 1.26.2 (23 November 2026)

Three more fixes to Pilot core 1.4.3, from the round-9 review:

- **Typing a button's own words gets its answer, every time.** "what is orbyt" gets the "What is
  Orbyt?" answer and "show my projects" lists your Genesis projects, with no AI key.
- **Typing on a small phone keeps the answer in view.** With the keyboard open, Pilot's tagline, the
  18+ line and the row of round buttons step aside while you type, so more of the answer shows. They
  come back when you're done typing.
- **The robot keeps off footer words at the end of a page.** Near the bottom of a page, when it would
  sit on dense words (like "© 2026 / YOUR IDEA") and the other corner is empty, it moves there.

## 1.26.1 (22 November 2026)

Pilot core 1.4.3, a small patch to the helper on every page:

- **Typed questions with no AI key: "does" and "this" no longer count as real words.** Pilot tidied
  each word before checking whether it was a filler word, so "does" became "doe" and "this" became
  "thi" and both counted. "What does this check mean?" now gets the "Explain this check" answer, and
  "Does this work with my sensor?" no longer gets an unrelated answer just because both say "does
  this". "How much does it cost?" still gets "What does it cost?".
- **The same answer is offered once.** Two buttons that give the same answer or open the same page
  (or say the same words) count as one: Pilot no longer gives up because they "tie", and only one
  shows in the row under an answer.
- **After a typed question, the button it matched isn't offered again** right under its own answer
  (also on the next page).
- **No key, and Pilot can't answer what you typed: it says so in the chat** instead of jumping
  straight to key settings. "I need an AI key to answer that one. Here's what I can help with right
  now:", with the answers that work without a key and an "Add my AI key" button under it. What you
  typed stays in the box and sends as soon as you add a key.
- **Phones: a little more room at the sides (34 px, was 30 px)**, so the tucked-away robot no longer
  sits 3 px over the edge of full-width cards at 320-390 px. It is still a 44 px tap target and looks
  the same.
- Pilot for Mac's six shared core files are re-copied (version line only), and its README now says
  which core they come from (1.4.3).

## 1.26.0 (22 November 2026)

- **Genesis and Orbyt can have their own addresses: genesis.mtrxhorizyn.com and
  orbyt.mtrxhorizyn.com,** like RankUp, CyberLogix and OmniArmor. The same site answers all three
  and shows Genesis or Orbyt at the top of its own address. It's off until you add the two
  addresses in Render and at your DNS provider and set `MTRX_APP_SUBDOMAINS=1`: the README's
  "Genesis and Orbyt on their own addresses" has the steps in plain words.
- **Once on, old links keep working.** `mtrxhorizyn.com/genesis` and `/orbyt` (and anything after
  them, such as `/orbyt#pitch`) send visitors to the new addresses. Every link on the site, Pilot's
  answers, the sitemap, link previews, the Genesis Pro key email and the addresses Stripe sends
  buyers back to (Genesis Pro, and Pitch Review's thanks page and cancelled-checkout return) use
  the new ones. The Pitch Review's AI is told Genesis's new address too.
- **Nobody loses their Genesis projects.** A browser keeps each address's saved data separate, so
  the first time someone opens Genesis at its new address it asks the old address, once, for
  everything Genesis saved there (projects, sparks, a Pro key) and brings it over in the browser
  ("Your projects moved here"). It travels in the part of the address after `#`, which is never
  sent to any server, is checked like an imported file, and needs a one-time code made in that
  tab, so a made-up link can't add anything. Too much for one address: a file to download and
  import.
- **"Pitch this in Orbyt" still brings the idea along** when Orbyt is on its own address: Orbyt
  opens in a new tab and Genesis hands it the idea's name, pitch and who it's for by message, never
  in an address.
- **Safe by design:** Genesis and Orbyt set no cookies, can't open the console or any API but
  their own, every change must come from a page on the exact same address, and every address sends
  the same strict security headers.

## 1.25.0 (22 November 2026)

- **Home: the Projects count adds up.** The tile said "4 · Genesis & Orbyt live · 3 apps in
  development", which reads like 5. It now says "4: This site (Genesis & Orbyt) + 3 apps in
  development", and the Projects card starts with the same sum in a sentence.
- **Home on a phone: what works today comes first.** Right under the headline, "Ready today" shows
  Genesis (plan your idea, free) and Orbyt (pitch it, or work with us), then "In development" over
  the three apps. Genesis and Orbyt appear once each on a phone.
- **Home on a phone: the picture runs edge to edge** and fades into the page at the bottom,
  instead of sitting in a band with hard edges and dark strips beside it.
- **Home: "Tap to see" shows the screens.** Tapping an app's small screen now opens its two real
  screens big, in a viewer of their own (swipe for the second on a phone), with a button on to
  Learn more. Learn more is still the card with the words.
- **Genesis on a phone:** the Continue button says just "Continue →" (the project's name is right
  above it), so it no longer breaks onto two lines, and "Welcome back" always stays on one line.
- **Genesis at 320 px:** today's spark's line to type in is on the first screen, for a first
  visit (the three steps become one compact row) and coming back (one next step instead of three;
  the rest are in the project). "TODAY'S SPARK · Sun, Nov 22" stays on one line.
- **Genesis on a computer, one project:** the project's card and today's spark beside it end level,
  with no empty patch under the card.
- **Pilot on Genesis: "Help with today's spark" works without an AI key.** It shows today's spark,
  a quick tip for finding an answer, and a "Write my spark" link that jumps to the spark box with
  its line ready to type in. Nothing is sent anywhere.
## 1.24.0 (22 November 2026)

Pilot core 1.4.2 (`static/pilot/`, docs/PILOT.md "Moving an app to core 1.4.2").

- **Pilot is always findable on a phone.** Where every spot would cover a link, the robot still
  steps out of the way, but now, about 2 seconds after the page stops moving, a small slice of the
  robot peeks in at the screen's left or right edge. Tap it to open Pilot. It only goes where it
  covers no link, button, box or bar, and leaves while you scroll. On Orbyt's first phone screen it
  shows without scrolling.
- **Pilot stays above an app's tab bar.** An app that lifts the robot above a bar along the bottom
  of the screen (OmniArmor) had it hidden on every scrolled phone page. Now it is tucked in its
  lifted corner, above the bar.
- **On a computer Pilot never sits on or right next to a link.** At 1024 pixels it no longer sits
  over the header's links at the top right of Orbyt, and on Genesis it no longer touches "Save my
  spark". Links and buttons count from 8 pixels away. If every corner is that close to one, the
  robot steps away and the small slice shows at the edge instead.
- **Without an AI key, a typed question that clearly matches one of Pilot's built-in answers gets
  that answer straight away,** under "Here's what I can tell you without an AI key:". Anything else
  works as before. Nothing is sent anywhere.
- **"Summarise this" shows only once you've added an AI key** (it needs one). An app can turn it off
  or put its own suggestion in its place.
- **Under Pilot's own answers, this page's suggestions come first,** then the welcome buttons, each
  once.
- **In Pilot's window, a scrolled chat fades out under the header,** so a half-cut line (the "Clear
  chat" underline) no longer shows there.
- Pilot for Mac's six shared files are re-copied (only their first line changed). Pilot for Mac's
  look is unchanged.


## 1.23.0 (22 November 2026)

- **Orbyt Pitch Review can write itself, with AI, free for you.** In the new AI mode, when a
  grown-up pays for a Pitch Review, the server writes it with AI and emails it to them by itself,
  usually within minutes: what's strong, what to fix, the next 3 steps, and whether it might fit
  Orbyt, kind and in plain words a child can follow. Stripe's message is never kept waiting: the
  review is written in the background, tried again if the AI service is busy, and picked up again
  after a restart.
- **Free for you:** it works with any AI service that speaks the common "OpenAI-compatible" way,
  and several have a free tier (Google AI Studio, Groq, OpenRouter). Four settings:
  `ORBYT_REVIEW_AI_URL`, `ORBYT_REVIEW_AI_KEY`, `ORBYT_REVIEW_AI_MODEL` (the model's name comes
  only from this setting) and `ORBYT_REVIEW_AI_PER_DAY` (20 AI calls a day by default, so a free
  tier's limits aren't blown). AI mode is on once the first three are set; `ORBYT_REVIEW_MODE=person`
  keeps writing them yourself. docs/ORBYT-PITCH-REVIEW.md, "Make it automatic (free)", has the steps.
- **Checked before it's sent.** Every AI review is checked: the four parts and exactly 3 steps,
  about 250 to 400 words, no email addresses, phone numbers or links (except mtrxhorizyn.com
  pages), no promise of money, investment, a partnership or building the idea, and no asking for
  personal details. A bad one is written once more. If it's still not right, or the AI declines
  the idea, or it couldn't be written in time (the service down, or the day's calls used up), the
  order comes back to you with an email saying why, in good time to write it yourself.
- **You still see every review.** The console's Pitch Reviews section shows each AI review's
  words and when it was sent, or "Needs you" and why, with **Resend** (email it again) and
  **Refund** (a full refund through Stripe; your Stripe key needs Refunds: write for that button).
- **Honest words in AI mode.** The Sent screen, the FAQ, Pilot's answer, the terms, the privacy
  page, the thanks page and the confirmation email all say it's "an AI-written review of your
  idea, sent within about an hour", that the idea is sent to an AI service to write it, and that
  the refund promise is still the days. The grown-up ticks a second box at checkout to agree.
  The idea's words go to the AI service only for a paid review whose grown-up agreed, never the
  pitcher's name or email, with email addresses, phone numbers and links taken out first. The
  privacy page says which kind of service and which address, what's sent, and how long the
  review is kept (with the buyer's email: 90 days after it's sent or refunded). Person mode keeps
  today's words.
- **Orbyt on a phone: after sending a pitch, "Sent." comes first.** The Sent screen now opens at
  its top, just under the bar, so "Sent." and "We'll reply to ..." are the first thing you see (on a
  small phone they used to be scrolled off the top, leaving the paid offer first, and on a computer
  the top of the swirl was under the bar). The Pitch Review offer now comes after the confirmation
  and "While you wait".
- **Cancelling at Stripe's checkout no longer loses your place.** It used to bring you back to an
  empty pitch form, with nothing saying the pitch had gone. Now the page says "Your pitch was sent.
  Checkout was cancelled, and nothing was charged.", with the review offer again (its one-time code
  is kept in this tab only, and goes when the tab is closed; the privacy page says so).
- **Early access says what it keeps, like Orbyt's forms do:** "We keep only your email and the
  apps you picked, until you unsubscribe (one click, any time), and never pass them on."

## 1.22.0 (22 November 2026)

- **Home: Pilot answers "What's ready today?" and "Which app fits me?" straight away.** "What's
  ready today?" now starts with what you can use today: Genesis (free), Orbyt and Pilot, then the
  apps that are coming (RankUp, CyberLogix AI, OmniArmor.ai), each linked. "Which app fits me?"
  is a quick choice: a family, a business with fridges or freezers, or a business with safety
  checks, each with its app. Neither needs an AI key.
- **Home: the "New" line on a computer shows a short headline, never cut off.** Each update has a
  short headline of its own, and the line shows all of it (it used to end in "..."). What's new
  says Pilot now shows your Genesis projects without a key, in place of the older Pilot item.
- **Home: the Projects tile says "Genesis & Orbyt live · 3 apps in development",** the same as
  the Projects card. On a narrow computer (1024 to 1100 pixels) the small tags under each app's name
  are left out instead of wrapping onto two lines, and on a phone each app's small screen says
  "Tap to see" under it.
- **Genesis: coming back on a computer, your next three steps sit beside "Welcome back",** and you
  can tick them right there. Your project's name under the greeting is plain words now; the
  Continue button is the way in.
- **Genesis: Pilot shows your projects and your next step straight away,** read from this browser
  only: no AI key, and nothing is sent anywhere. Each project has a link to open it.
- **Genesis on a phone: today's spark is on the first screen.** A first visit has a two-line intro,
  the two buttons side by side and shorter step rows. Coming back, today's spark comes straight after
  "Welcome back" (with its three steps), and your projects follow.
- **Orbyt: Pilot's "Which form is for me?" is a real choice.** One line for each kind of visitor
  (an idea, trying the apps, a business, investing or buying), each jumping straight to its form.
  While you're on Orbyt, Pilot no longer offers to "Open Orbyt".
- **Orbyt on a computer is tidier.** The Kitchen Safety Bundle bar has a gap above the app cards
  instead of touching them, "Pitch →", "Join →" and "Partner →" sit on one line at the bottom of
  their cards, and the top of the page has less empty space.
- **Orbyt: every form ends with the same privacy line,** Pitch too: "We keep what you send here
  only to reply to you, for up to 365 days, and never pass it on."

## 1.21.0 (22 November 2026)

Pilot core 1.4.1 (placement polish, the welcome stays, built-in answers stay on the device).

- **Pilot's built-in answers never leave your device.** Answers Pilot gives without an AI key (like
  "What is Orbyt?") are made from what the page shows. Before, once you added a key, they were sent
  to your AI company along with your next question. Now they stay in the chat on your screen only;
  the AI company just gets "(Pilot showed a built-in answer)" in their place.
- **Typing on a phone: Pilot steps out of the way.** Typing in a box low on the screen (Genesis's
  today's spark, Orbyt's Pitch and Partner forms) used to send the robot to the top left corner,
  over the logo and the Home link. Now, if the only place left would cover the header or a link, it
  fades out while you type and comes back when you're done.
- **Scrolling on a phone: Pilot stays put.** It used to change corners every 100 pixels or so, and
  sometimes sat full size in a top corner over the headline or a card. Now, once you scroll, it stays
  small in one bottom corner and only moves (or fades out for a moment) when a link or button would
  end up under it.
- **Pilot never sits on a link card.** At the top of Orbyt, the small robot used to sit on the
  corner of the big "Early access" and "Partner with us" cards, so tapping the card's corner opened
  Pilot. Now a link under the robot counts in full, however big the card, and when every corner has
  a link the robot waits out of sight until you scroll.
- **The welcome buttons stay.** After a built-in answer, the welcome's buttons used to disappear
  until "Clear chat". Now a small row of them sits under the answer, so the next question is one tap
  away. A long built-in answer opens at its first line, not its last.
- **Fewer words around Pilot's box.** The "Want more? Add your AI key" line shows once per chat,
  not under every built-in answer, and the grown-ups note above the message box stays one line
  with a "More" link to read all of it.
- **A sharper robot on phones.** The robot's pictures now also come in the exact sizes a phone
  shows them at, so it no longer looks a little soft. It looks the same.
- **For the apps:** other apps can recolour Pilot's window with a few CSS settings
  (docs/PILOT.md, "Theming the window"). Pilot for Mac is unchanged; its six shared core files are
  re-copied with the new version line.

## 1.20.0 (22 November 2026)

- **Orbyt Pitch Review: an optional paid extra, off until you switch it on.** Orbyt stays free:
  pitching, partnering and business enquiries never cost anything, and every pitch still gets a
  reply. Once switched on, the screen after sending a pitch offers a **Pitch Review**: for one
  payment (`$19` by default, not a subscription), a real person at MTRX Horizyn writes a personal
  review of the idea (what's strong, what to fix, the next 3 steps, and whether it might fit
  Orbyt) and emails it within 5 days. If it's late, or we can't review the idea, the buyer gets a
  full refund, which you make by hand in Stripe. A grown-up pays: they tick "I'm 18 or over" and
  pay on Stripe's checkout page with their own email. Only Stripe's signed message (its own
  webhook address and secret) records an order; the buyer gets a confirmation with the due date,
  you get a short email, and the console's new **Pitch Reviews** section lists the open ones,
  soonest due first, late ones in red, with **Write the review** and **Mark sent**. A pitch with a
  review still to write can't be deleted by mistake. The terms and the privacy page each get a
  Pitch Review section (what's paid, what you get, the day promise, the refunds, what is kept and
  for how long), Orbyt's FAQ answers "What's a Pitch Review?", and so does Pilot. While it is off,
  nothing about it shows anywhere. How to switch it on is in `docs/ORBYT-PITCH-REVIEW.md` (and in
  short in the README): a Stripe product with a one-off price, a webhook endpoint, and the
  `ORBYT_REVIEW_*` settings.
- **Orbyt says exactly what isn't sold.** "Nothing is bought or sold on this page" is now "No
  shares, apps or companies are bought or sold here", and the Buy form's notice and Pilot say the
  same, so the words stay true with Pitch Review on.

## 1.19.0 (22 November 2026)

- **Home: the app screens show whole.** On a computer each card's screen used to hang off the
  bottom of the card and get cut off. Now the whole screen sits inside the card, with a small
  magnifier, and pressing it opens Learn more with two big screens. On a phone the screen is
  bigger (about twice the size) in its own space beside the app's name, and a tap opens Learn more.
- **Home: What's new says what you can do today.** One plain line at the top: you can plan your
  idea in Genesis, send it to us on Orbyt, or ask Pilot; the apps are in development. Each app's
  item has a "Preview" label (or "In the demo", if that app has a public demo), and every item
  shows an arrow, so it's clear they are links. On a computer, the newest item is one line under
  the main buttons, with "All updates" beside it.
- **Home: a demo link only where there is a demo.** Learn more shows "See the demo (pretend
  data)" for an app only when its public demo address is set (`RANKUP_DEMO_URL`,
  `CYBERLOGIX_DEMO_URL`, `OMNIARMOR_DEMO_URL`). None is set yet, so no such link shows.
- **Home: Orbyt stays in the top menu on a 1280-pixel laptop** (it moved into the Menu below
  1320 pixels). On a phone the second button says "Try Genesis free".
- **Genesis.** A first visit on a computer shows an example plan beside the welcome (a project
  with its first three steps, one ticked) instead of an empty half. Coming back, the heading says
  "Welcome back", with your project's name under it as a link. With one project, today's spark sits
  beside it instead of below a half-empty row. In a project, Notes go under whichever column is
  shorter, so there's no big empty gap under the checklist when Ask Genesis is tall (at the free
  limit, say). Ask Genesis's buttons are a full 44 pixels tall on touch screens, and "While you
  wait:" has its colon.
- **Orbyt.** Every place that says how long we keep your message now says "up to 365 days" (the
  Pitch form's "What happens after I send?" said "then delete it" with no number). "Will you build
  it without me?" is warmer: we won't publish or pass on your idea, and if we're already working on
  something similar we'll tell you when we reply. The Sent screen says the reply date once (it also
  said "within 7 days"). On a phone the three steps are three neat columns instead of two and one.
  On a computer the hero shows a short example pitch beside the words.
- **Orbyt: a link straight to a form always lands on it.** When the fonts arrived after the first
  jump, the text above the form reflowed and the form ended up lower than it should (54 pixels on
  a phone), and the check after loading only helped a visitor still at the top. Now, until a
  moment after loading, the form is put back under the top bar whenever it drifts, unless you have
  scrolled, tapped or pressed a key. A browser test makes the late fonts certain, and another
  checks it never pulls back someone who scrolled.

## 1.18.0 (22 November 2026)

- **Pilot is useful before you add an AI key (Pilot core 1.4.0).** Before, every button in
  Pilot's welcome led to "add your AI key". Now the ones that don't need the AI just work:
  "What is Orbyt?" and "What apps are coming?" are answered straight away, from the site's own
  facts (the app list is the same one Orbyt shows), with links to the right pages; "Help with my
  idea" opens Genesis's start form. A few page suggestions work the same way ("What's ready
  today?", "How do I start an idea?", and on Orbyt "Which form is for me?" and "What happens after
  I send?"). Nothing is sent anywhere for these. Under such an answer a small line says "Want more?
  Add your AI key to ask anything." The key is still needed for typed questions and "Explain this
  page", and those still wait in the box until a key is added.
- **Pilot's robot keeps off the phone header.** On a phone it sometimes tucked itself into a top
  corner: over the "Home" link on Genesis and Orbyt (so tapping Home opened Pilot instead), or
  over another app's logo. Now on phones it uses the bottom corners first, never tucks over a link
  or button while another corner is free of them, and treats a header that stays at the top as
  busy. On small phones its first glow plays tucked into the corner until you scroll, so it never
  lands on a card as the page opens. Something an app asks it to keep clear of now only stops its
  little strolls when that thing is along the bottom of the screen (before, one anywhere on the page
  kept it still all the time).
- **For the other apps (core 1.4.0):** a Pilot button or suggestion can now be a link to a page of
  the same site, or a ready answer the app writes itself, shown safely as Pilot's message (see
  "Pill actions" in docs/PILOT.md). Pilot for Mac's six shared core files are re-copied; the Mac
  app looks and works the same.

## 1.17.0 (22 November 2026)

- **Pilot core 1.3.0: the robot never sits on the page to be noticed.** On the first page of a
  visit the robot glows for a few seconds so people see it. Before, it also showed itself whole for
  those seconds wherever it was, so it could cover a "Learn more" button, the last word of a
  heading or a form's box. Now it follows the same rules as the rest of the visit: a free corner if
  there is one, otherwise it glows where it is tucked away, in the corner where it covers least.
- **Pilot asks for your AI key once.** On this site the welcome already has an "Add my AI key"
  button, so the big "Bring Your Own API Key" card under it is gone, and the grown-ups note above
  the box is one short line on the welcome: "AI keys are for grown-ups (18+)." Website wording
  says "AI key", not "API key". The design's own welcome (and Pilot for Mac) is unchanged.
- **Pilot's buttons and suggestions all show.** On shorter screens (computers 700 to 900 pixels
  tall, phones 667 to 812) the welcome is a little tighter, so every button and suggestion is in
  full view above the message box instead of half hidden.
- **The tucked-away robot is easy to tap.** It never shrinks below 44 pixels (it was about 24 on
  phones).
- **Home shows the real apps.** Each app card has a real screen from that app's own demo (pretend
  data), and each Learn more card has two, with a line saying where they come from. On a phone the
  headline is two even lines, the spacing is tighter so the apps start sooner, and there's a second
  button, "Try Genesis now (free)" (the tour is in the menu). On a computer the cards' tags keep a
  dark fade behind them, so "Alarms" and "Records" read clearly over the artwork.
- **What's new is dated and linked**, newest first, from a small list kept in step with the
  changelogs (a test checks the dates and refuses stale lines). The old Block Craft line is gone.
- **Shorter footers on phones.** The links are three labelled groups (Your idea, Business, About)
  instead of a wall of links, on Home, Genesis and Orbyt.
- **Genesis.** Coming back, you see "Continue <your project>" with its next step instead of the
  welcome. On a computer, notes sit across the page under the checklist, so there's no big empty
  space beside it. At the free limit there's a "While you wait" line: tick your next step, use
  Pilot with your own AI key, or (softly) Pro. Free and Pro are two cards on a phone instead of a
  cramped table. Ticking a step, finishing a stage, moving on or growing your streak gets a short
  cheer with a few sparkles (words only if your device asks for less motion).
- **Orbyt.** A link straight to a form (/orbyt#pitch, #partner) now always lands on it: the first
  jump is instant, and it checks again once the page has loaded (a browser test loads it many
  times). The Pitch form has a short FAQ above Send (who owns my idea, what happens after I send,
  will you build it without me), answered from the terms and privacy page. After sending, it says
  what happens next and the date we'll reply by (from the 7 days the page already promises). On a
  phone, "How Orbyt works" is one line and "Our apps" folds behind one button; the examples in the
  boxes are short enough to read; on a computer the path cards line up at the top.

## 1.16.1 (22 November 2026)

- **Pilot stays put if you click him straight away (Pilot core 1.2.1).** On the first page of a
  visit, Pilot shows himself fully for a few seconds. If you opened his window in those seconds,
  he could slip out of place and the window looked a little off until they were up. That first
  look now has its own name inside Pilot, so it can't clash with the window's greeting. Pilot for
  Mac gets the same shared files (nothing changes in how it looks or works).

## 1.16.0 (21 November 2026)

Fixes from the next strict review of Home, Genesis and Orbyt, and Pilot core 1.2.0. Prices and the
free limits are unchanged, and Orbyt still never takes money.

- **Pilot greets visitors in this site's own words (Pilot core 1.2.0).** The owner approved
  app-specific welcome buttons for the websites (Pilot for Mac keeps the design's exactly). On this
  site the window says "Help with ideas and MTRX apps" under "Pilot", and its five buttons are
  "Help with my idea", "What is Orbyt?", "Explain this page", "What apps are coming?" and "Add my AI
  key". The suggestions for the page you're on are on the welcome too. The picture and video key
  settings are gone from this site (it has no use for them).
- **Nothing you type to Pilot is thrown away.** If you write a message (or press a button) before
  adding an AI key, it stays in the box, the key settings open with "Your message is waiting", and
  it is sent as soon as you add a key.
- **People notice the robot, and it stays out of the way.** On the first page of a visit the robot
  shows whole for a few seconds with a soft glow. After that, when it has to tuck away, it shrinks
  into its corner, fully on screen, instead of hanging off the edge. It hides while any pop-up is
  open, including the home page's cards (before, a slice of it showed on top of their blurred
  backdrop). It keeps a little more room from the ends of lines, and it no longer covers today's dot
  in Genesis's streak row.
- **Home.** On a phone, Genesis came twice in a row (its card, then a Genesis figure). The strip
  under the apps is now three big tiles, each one a link as a whole: Genesis (free: turn your idea
  into a plan), Orbyt (pitch your idea, or work with us) and Projects (1 live, 3 in development).
  The "Our apps: 3" and "CyberLogix: built for 12" figures are gone from it (the page already says
  both). Once an app reports real numbers, an Active users tile joins them.
- **Genesis.** The last stage tile says "Live" instead of a cut-off "Launch…". Once today's spark
  has become a project, its button says "Open Paw Board" (the project's name) and opens it, instead
  of starting another. The last Ask Genesis answer for each project is kept in your browser, so it
  is still there after a reload, and a new answer scrolls into view. "Delete all" moved under a
  smaller "More" button (it still asks first). The idea form's examples now say "e.g.", and on the
  smallest phones the welcome's buttons and today's spark fit inside their cards.
- **Orbyt.** App names no longer break in the middle ("OmniArmo / r.ai") on phones: the "In
  development" badge sits under the name. Two promises at the top instead of four ("Takes about 2
  minutes", "A real person replies"). Investors and buying are one "Business enquiries" row, with a
  button for each. The idea name's example reads "e.g. Nova". On a 320px phone the label at the top
  no longer runs into the swirl.
- **Pilot for Mac** carries the same six shared core files at 1.2.0 (only their version line
  changed for it). No new Mac version.
- **For the other apps:** docs/PILOT.md has the new options and the steps to move to core 1.2.0.

## 1.15.0 (21 November 2026)

Fixes from the next strict review of Home, Genesis and Orbyt. Prices and the free limits are
unchanged, and Orbyt still never takes money.

- **Pilot's robot stays off what you're reading, wherever you scroll (Pilot core 1.1.1).** Before,
  on a phone it only kept clear before you scrolled; after that it could cover the ends of lines,
  Genesis's "Hide" buttons, the step counts and arrows, and the Orbyt box you were typing in. Now
  it looks again as you scroll (at most once a frame, and cheaply), and moves to a free corner when
  your words or buttons are under it. If every corner is busy it tucks away at the edge, with only
  a thin slice showing, and on phones the page keeps a little room at the sides so line ends stop
  before that slice.
- **The robot never sits on a box you're typing in.** While a text box has focus it moves to a
  corner clear of it (a top corner when the box is low on the screen) or tucks away, and comes
  back when you're done.
- **Pilot's chat window.** On a phone, the note about AI keys was half hidden under the message
  box; it now sits just above the box, in full view. It now reads "Pilot uses a grown-up's AI key
  (the AI companies require 18+)." The five pills are still the greeting; once you start chatting,
  the suggestions for the page you're on come first.
- **Home.** The "Active Users: Soon" tile is gone: until an app reports real numbers, that tile is
  a link to Genesis (free). The Projects tile no longer hides that this website is one of the
  four: it says "1 live, 3 in development". Every status says "In development" (the Learn more
  cards and Orbyt's app cards too, instead of "opens soon" and "Opening soon"). The early access
  form says what's missing under the field itself, in plain words, instead of the browser's own
  pop-up bubbles.
- **Contact address.** help@mtrxhorizyn.com (shown on the home page while no business address is
  set) is now in the docs' list of mailboxes to create, and the README no longer says nothing is
  shown in that case.
- **Genesis at the free limit.** When the hourly (or daily) free answers are used up, the quick
  questions and Ask are greyed out, the line says "Back in 12 min" (the real minutes), and they
  switch back on by themselves when the wait is over. "Up to 3 an hour" is said up front: in the
  welcome, and in the first line of Ask Genesis, above the questions.
- **Genesis says things once.** A first visit no longer shows a second pair of "Start my idea" /
  "Try an example" buttons. Returning visitors get a smaller welcome, so their projects stay in
  view. The Free and Pro table now reads "5 a day, up to 3 an hour" and "Up to 100 a day, from a
  monthly allowance", with one plain line under it about that allowance (no daily promise).
- **Orbyt says things once.** "Within 7 days" is said once before you send (just above Send), and
  "We won't publish or pass on what you send" once, on the Pitch form. The under-13 note is only on
  Pitch and Partner (Investors and Buy don't need it; Early access has its own 18+ tick). Each app
  card has "Get early access" beside "Partner on this" while the early access list is open. The
  email box no longer shows a character count.
- **Pilot for Mac** carries the same six shared core files at 1.1.1 (only their version line
  changed for it).

## 1.14.0 (20 November 2026)

Fixes from a strict review of the main site. Prices and the free limits are unchanged.

- **Genesis no longer prints "null".** Some steps have no tip, and under "Your next step" the
  page wrote the word "null" where the tip would go. Empty spots are now left out everywhere on
  the Genesis page, and a test makes sure nothing on it can add one again.
- **The free AI limit is said honestly.** The limit is still 5 answers a day and 3 an hour. Ask
  Genesis now shows "4 of 5 left today (up to 3 an hour)" before you ask and after each answer.
  When the hourly limit is reached it says "You've used 3 this hour; more in 40 minutes" (with
  the real number of minutes), and when the day's are used, how long until more. The Free and Pro
  table says "5, up to 3 an hour".
- **Genesis puts things in a better order.** "nothing is sent to us" now reads "nothing is sent
  unless you press Ask". If you already have projects, "Your projects" comes first. Genesis Pro
  only appears after your first project or your first question. One line under Ask Genesis
  explains the difference: Ask Genesis is free here with a daily limit; Pilot uses your own AI
  key with no limit.
- **The Projects list says "In development", not "Built".** Each app's status comes from the app
  list, so it changes to "Open" by itself the day the app launches. The MTRX Horizyn row now says
  it is live, with "Next: Open the three apps to the public".
- **"Built for 12 Industries" now says whose figure it is:** "CyberLogix: built for 12".
- **The home page on a phone.** The three app cards are stacked, one per row, so they are easy to
  read. "What's new" is now on the page itself, with one plain line about who is behind the site
  ("A small independent software company") and where to write: the address in
  `MTRX_CONTACT_EMAIL`, or help@mtrxhorizyn.com while that isn't set.
- **Orbyt.** "Nobody pays or gets paid here" is now "Nothing is bought or sold on this page".
  Every place that talks about what you send says the same thing: "We won't publish or pass on
  what you send, but we can't promise we aren't working on something similar." Pitch an idea and
  Early access (while the list is open) come first; Investors and Buying are lower down. The
  "Work with MTRX Horizyn" label stays on one line on phones, and the Sent screen says "within 7
  days" once instead of twice.
- **Pilot's robot keeps clear.** On a computer, the home page's footer ("Version ...") was always
  under the robot; it now keeps its right end clear. On a phone, the app cards' lines keep clear
  of the robot's corner. Pilot core is unchanged (1.1.0).

## 1.13.0 (20 November 2026)

**Pilot's robot comes to life.** docs/PILOT.md has the details (Pilot core 1.1.0).

- **It moves around by itself, gently.** Once the page has loaded, the robot in the corner breathes
  and blinks, and every minute or two it strolls along the bottom of the page and back, does a
  backflip, a spin or a few bounces, peeks up from the bottom edge, cheers, or waves. Now and then it
  throws a football, sends a few hearts, or points up when you haven't added a key yet. It always comes back to its corner, and it keeps still while Pilot's window is open.
- **It looks like the owner's own robot.** At rest it is the original design picture, now in three
  layers so its head can tilt and look around and its eyes can blink. While it moves it uses the
  owner's 18 pose pictures (standing, waving, walking, running, flying, climbing, a backflip, a
  football throw, a kick, tennis, a cheer, a knee slide, pointing, an energy ball, a superhero landing,
  hearts, and a playful "waiting" pose).
- **You choose how lively it is.** Under "The robot" in Pilot's settings: Calm (stays put), Low,
  Normal or Playful. Playful adds flights, climbing, running, soccer, tennis, a knee slide and a
  glowing energy ball. If your device is
  set to reduce motion, the robot stays still and the moving parts aren't even downloaded.
- **Pages stay fast.** The moving robot loads only after the page is idle, and each pose picture
  only when a move needs it.
- **It stays out of the way.** On phones the robot is smaller, and it no longer sits on top of a
  pop-up: while one is open it steps back and taps go through. It keeps clear of the Genesis project
  screen's stage bar and web address, moving to a free corner (or tucking half away at the edge until
  tapped). Pages can keep their last lines clear of it. On a computer the Pilot window now opens
  beside the robot and uses the screen's height, so the "Bring Your Own API Key" card is never cut off.
- **Pilot for Mac 1.1.0** is out with the same robot, moving around your whole screen, plus a fix
  for typing in the chat (see pilot-desktop/RELEASE_NOTES.md).
- Every Pilot core file says 1.1.0. CyberLogix and OmniArmor still have core 1.0 and will get the new
  core copied in later.

## 1.12.1 (20 November 2026)

- **Pilot core 1.0.1.** Once a key was added, Pilot's window showed the word "nullnull" under the
  five buttons. Empty spots are now left out before anything is drawn. Every core file says 1.0.1.

## 1.12.0 (20 November 2026)

**Pilot, an AI assistant that runs on your own AI key.** docs/PILOT.md has the details.

- **A small robot sits in the corner of every public page** (home, Genesis, Orbyt, Partners, the
  bundle, privacy, terms, brand, and early access and creators while they're on). Tap it and the
  Pilot window opens. Drag it to any corner and it stays there. A dot on it says whether it's
  ready (green), needs a key (amber) or is thinking (pulsing).
- **Bring your own key.** Pilot works with Anthropic, OpenAI, Google Gemini, or any
  OpenAI-compatible service the site allows (including a model on your own computer). You can keep
  several keys and switch between them, and add separate keys for making pictures and videos.
  Pilot lists the models your key can use, or you type one. Keys stay in your browser, for the tab
  or on the device if you tick "Remember", and go only to that AI company. **Remove my keys**
  deletes them. Your AI company bills your key; MTRX Horizyn pays nothing and sees nothing.
- **It knows the site.** Ask how anything works, what each app does, what's ready today, or why
  Genesis or an app is better: it answers from a guide written from the real site and an honest
  list of real strengths, and says when it isn't sure. "Analyze & explain" and "Summarise this" send
  an outline of what's on the screen (never what's typed in boxes, hidden parts, or your Pro key),
  and show you exactly what was sent.
- **It can do things on Genesis.** "Show my projects" and "What's my next step" answer straight
  away. Adding a step, starting a project from an idea and filling in today's spark wait for you to
  press **Allow**. Several changes at once ("turn my spark into a project and add 3 steps") are
  shown first as a numbered plan: Approve all, Step through, or Cancel, and Stop works at any time.
  Pilot never pays, deletes or messages anyone.
- **Ask Genesis uses your key when you've set one**, from your browser, with no daily limit. The
  free help for everyone else is unchanged (5 a day, 3 an hour), and so is Genesis Pro.
- **It stays with you**: the chat and an open window follow you to the next page, and tabs of the
  site stay in step, with only one tab answering at a time.
- Optional voice input (where the browser has its own speech recognition) and optional memory
  ("remember that I like short answers", kept only in your browser, off unless you turn it on).
- **Pages stay fast**: a page loads one small Pilot script, which fetches the robot once the page
  has finished loading; the window and everything it needs load the first time you open it.
  Measured on a slow phone, the pages draw as fast as before.
- **Security**: the site's strict security policy stays. It now lets the browser reach exactly the
  AI companies' addresses Pilot needs (and your own computer, for a local model), play a video Pilot
  made from memory, and use the microphone on this site's own pages when you press the button.
  Nothing else changed. AI answers are shown as plain text: an answer can't inject anything into
  the page.
- The privacy page and the terms say what Pilot sends, to whom, and that AI keys are for grown-ups
  (the AI companies require 18+).

## 1.11.1 (20 November 2026)

- **The free plan has a smaller AI allowance.** Ask Genesis now gives free visitors 5 answers
  a day (3 an hour), down from 30 (10 an hour), so Genesis Pro's 100 a day means something.
  Everything else in free Genesis is unchanged. The limits are still the settings
  `GENESIS_AI_PER_DAY` and `GENESIS_AI_PER_HOUR`.

## 1.11.0 (19 November 2026)

Fixes from an honest review of the home page, Genesis and Orbyt: the site now says plainly what
is ready and what isn't, and nothing looks alive unless it is.

**Home page**

- **The apps are "in development" everywhere until launch.** The cards said "Early access",
  the figures said "Total Apps 3 Available" and Orbyt said "Released to the public". Now the
  figure says "Our apps: 3, In development", the opening line says "three apps, all in
  development", and Orbyt says "Our apps (opening soon)". One place decides (the app catalog),
  so it all changes together on launch day.
- **New setting, `MTRX_OPEN_APPS`.** An app counts as open only once its key is listed there
  (`rankup,cyberlogix,omniarmor`, or `all`) and it has an address. Until then there is no Open
  button or link to it anywhere, even if its address is set. **On launch day, set this.**
- **Nothing pretends.** The bell no longer shows a "3" that never goes away. The live-activity
  panel (an empty map with dashes) and its "Analytics" link are hidden until an app reports
  real numbers. "Settings" held only calm mode, so it is called **Calm mode** now. The round
  button that looked like a profile picture is a plain three-line **Menu** button.
- **Plain words.** The headline is "Three apps that watch, warn and motivate." The cards say
  what each app does: "Chores that turn into points and games", "Fridge and freezer alarms that
  call you", "Safety checklists that count the deadlines", and phones show that line too.
  "Global Reach: 12 Industries" is now "Built for 12 industries".
- **On phones**, Genesis and Orbyt have their own row under the apps, and the menu always fits
  on the screen (a long one scrolls inside itself).

**Genesis**

- **Genesis Pro is only offered while Ask Genesis is on.** Before, Pro could be shown and bought
  with AI help switched off, and its table promised daily answers that couldn't come. Ask
  Genesis is now part of Pro's own readiness check, and the console says when it is the missing
  piece. Prices and the free daily limit are unchanged.
- **The Pro price always shows.** When Stripe can't be reached, the button says "Get Pro ·
  $4.99 a month" from a new setting, `GENESIS_PRO_PRICE_TEXT`, instead of no price at all.
- **Ask Genesis is one tap away.** "Your next step" has an **Ask Genesis** button (only while AI
  help is on), and later stages of the checklist start folded so the steps that matter now come
  first.
- **Every checklist can fit its idea.** Hide steps that don't fit (and bring them back), and add
  your own to any stage. It stays in your browser like everything else, and Pro backups keep it.
- **Rough edges:** the name, pitch and "who it's for" boxes stop at the same limit their counters
  show; a day once "covered by your freeze" stays that way in the week of dots after a streak
  ends; "Spark saved" is said inside the spark card, and other messages appear at the top of the
  screen, so they no longer cover what you just used.

**Orbyt**

- "Our apps (opening soon)" until an app is open, each app marked "Opening soon", and no more
  "Ask about buying" link on every app (buying is still its own path).
- **Pitch and Partner come first;** Investors and Buy are a smaller "Other ways to talk to us"
  row below them. The home menu says "Orbyt: work with us".
- **Before you send:** the pitch form says ideas sent here aren't confidential and that we may
  already be working on something similar. Every form, and the Sent page, says we reply within 7
  days, even if the answer is no. Every form now has the under-13 note, not just Pitch.
- Orbyt always says what it is for: "Orbyt · Work with MTRX Horizyn" in every menu, footer and
  page title. Still: nobody pays or gets paid on Orbyt.

## 1.10.0 (19 November 2026)

Genesis and Orbyt are easier to understand on the first visit, and Genesis has a reason to come
back tomorrow:

- **Genesis says what it is straight away.** "Turn your idea into a real plan, one small step at
  a time", with **Start my idea**, **Try an example** and three "how it works" steps. Before,
  a first visit saw a row of five zeros and two Start buttons. The row of counts now shows only
  once you have projects.
- **No blank page.** **Try an example** (and "Stuck? Fill in an example" on the form) fills in one
  of eight example ideas to change and make your own. Nothing is saved until you press Start.
- **Today's spark: a new idea prompt every day.** Answer it in one line, see the last 7 days as
  dots, and build a streak. Every streak has one **freeze**, so one day off doesn't reset it; you
  earn it back after 7 more sparks. No reminders, no countdowns, no "don't lose your streak".
  **Turn it into a project** starts a project from your answer. Like projects, your sparks stay in
  your browser and are never sent to us; **Clear my sparks** deletes them.
- **Your next step**, at the top of every project: the first step still to do, with a **Done**
  button, or "Move to Plan" once a stage is finished. No more reading the whole checklist to
  know where you are.
- **Idea cards.** **Make an idea card** turns a project into a picture (its name, one-line pitch,
  who it's for and how far along it is) to save, send with your phone's share button, or copy as
  words. It is drawn in your browser; your notes and ticks are never on it, and it reminds you
  to leave out names, school, address and phone number. There is no link that shows someone's
  idea on our site, so nobody can use one to put words on a page of ours.
- **Free and Genesis Pro, side by side.** While Pro is on, its panel shows a small table of what
  is free and what Pro adds. When your free Ask Genesis answers run out for now, one calm line
  says what Pro would change and that a grown-up can get it. Nothing else changed about Pro, and
  the prices are the same.
- **Orbyt makes sense in five seconds.** "Want to work with MTRX Horizyn? Start here", three
  promises (about 2 minutes, a real person reads every message, nobody pays or gets paid here),
  each path saying who it's for ("I have an idea", "I run a business", "I'm an investor", "I'd
  like to buy"), and three "how it works" steps. Pitch an idea now comes first.
- **Orbyt on a phone:** one clear row per path instead of four squashed tiles, the swirl beside
  the title instead of behind it, and no blur effects in its animation, which is easier on a
  phone's battery.
- **Next steps after sending:** an idea gets "Keep building it in Genesis", a partner the partner
  page, investors and buyers the apps.
- **Plain words:** the investor and buying notices now say simply that no shares are sold, nobody
  is asked for money, and nothing can be bought or paid for on the page. "Ask about buying" under
  each app is a quiet link beside "Partner on this". If no app is released, Orbyt says so instead
  of leaving a gap.
- **Fixes:** Ask Genesis no longer shows an "AI · free" badge while AI help is switched off, and
  on a phone that panel moves below the checklist. The privacy page mentions daily sparks and idea
  cards (both stay in your browser), so its date is now 19 November 2026.
- Ask Genesis's "too busy" answer for free visitors now carries `"limit": "free"`, so the page
  knows when to show the Pro line. No new settings.

## 1.9.0 (19 November 2026)

Keeps working when something goes wrong, and tells you quickly when it can't:

- **A second health address, `/readyz`**, for a free uptime monitor. It answers 503 when the site
  can't write to its database, a setting it needs is missing, or its background jobs (checking the
  other apps, launch emails, tidying old data) stopped running. `/healthz` stays as it was, for
  Render. What to do for each alert: `docs/OPERATIONS.md`, "If the app is down". **Before
  launch:** add both addresses to an uptime monitor (that page says how).
- **The background jobs are watched.** If they stop, `/readyz` says so; if their thread dies, it
  is started again; a job that fails 3 times in a row is emailed to you like a server error.
- **A slow AI provider or Stripe can't slow the whole site down.** Measured before: with 45 asks
  stuck on an AI provider that never answered, the home page took 59 seconds to load. Now it takes
  0.04 seconds: at most 8 asks (and 8 Stripe calls) wait at once, and the rest are told to try
  again straight away. The AI provider now gets 5 seconds to connect, and a Stripe answer 15
  seconds in all, not 15 seconds for each piece.
- **The public pages keep loading if the database can't be read** (its disk gone, say). The home
  page, Orbyt, Partners and the Bundle used to show "Something went wrong"; now they load, with
  the three founding apps shown as "soon".
- **The live site checks its settings when it starts.** On Render it won't start without a
  working `MTRX_KNOCK` and an `https://` `MTRX_PUBLIC_URL`, or with `MTRX_DEV=1`, and the log
  says plainly what to set. Features switched on but not set up (Genesis Pro without Stripe, say)
  don't stop it; the log lists what they still need. The `Dockerfile` sets `MTRX_PRODUCTION=1`
  to turn this on; you never set it yourself.
- **Clearer logs**: every line from the site starts with the time (UTC) and how serious it is.

## 1.8.4 (17 November 2026)

Faster and easier on a phone, especially the first time:

- **The home page appears much sooner on a phone.** On a slow connection its big picture took
  about 3.5 seconds to show; now it takes about 2. The page asks for the picture straight away,
  and phones get a copy made for their screen. Every public page now loads in under 2.5 seconds
  on a slow phone, and nothing on them jumps while loading (`docs/PERFORMANCE.md`).
- **Every page is lighter**: a smaller logo picture in the top bar, a font file that holds only
  the weights the site uses, and a small logo picture on the brand page. About 20 KB less on
  every page, 125 KB less on the home page.
- **On a phone, the home page now says what MTRX Horizyn is, and shows both buttons.** To fit on
  one screen it used to hide the sentence about the company, and on smaller phones the buttons
  too. On a phone the page now scrolls a little instead. Computers and tablets still fit on one
  screen.
- **The first sentence says what each app does**: RankUp, a chores game for families; CyberLogix
  AI, equipment alarms for businesses; and OmniArmor.ai, compliance checklists for businesses.
- **"Watch Video" is now "Quick tour"**, because it is a short slideshow, not a video.
- **Buttons and links are easier to tap on a phone**: the app tiles' buttons, the search and
  bell buttons, the footer links, the Home link and logo at the top of each page, Genesis's
  Import and other small buttons, Orbyt's buttons under each app, the brand page's download
  links, the "I'm a grown-up" tick box, and the × and links in the home page's pop-ups are all
  at least 40 pixels tall.
- **Small fixes on narrow phones**: "Early access" on the app tiles no longer breaks over two
  lines, Genesis shows "Launched" in full instead of "Launc...", and the version number at the
  foot of the home page stays on one line.
- **New:** `tools/measure_pages.py` measures every public page on a slowed-down phone.

## 1.8.3 (17 November 2026)

More fixes from the check before launch:

- **A late checkout event can't give Pro to a subscription that has already ended.** Stripe can
  deliver the checkout's event after the subscription was cancelled or refunded. Before making a
  member, the site now asks Stripe for the subscription as it is now, and remembers a full refund
  that arrived first. If Stripe can't be asked, the event is answered "try again" and Stripe sends
  it again later.
- **Pro ends when the time paid for runs out**, even if Stripe's last "cancelled" event never
  arrives.
- **Links in emails never come from the request's address.** They use `MTRX_PUBLIC_URL` only.
  Without it, no email with a link is sent: the early access form stays hidden, launch emails are
  blocked, creators are approved without their welcome email, it is written to the log, and the
  console's Numbers cards say why.
- **A member whose payment failed can get a new key emailed**, so they can open Manage
  subscription and fix it.
- **Disputed payments (chargebacks) pause Pro**, as a failed payment does, until the dispute
  closes: won, Pro comes back; lost, it stays paused. Add `charge.dispute.created` and
  `charge.dispute.closed` to the Stripe webhook, and give the restricted key Subscriptions read
  and Charges read (`docs/GENESIS-PRO.md`, steps 2 and 3).
- **Genesis Pro stays off until email works**, like a missing Stripe setting, and the console says
  what is missing. Without email, a buyer who lost their key could never get it back.
- **The privacy page** says the early access and creator forms keep the address a request came
  from for 24 hours, and that a creator code is kept with a sign-up only until it is confirmed.
- **Docs:** limit each founder promotion code in Stripe to its own app's product, so the codes in
  launch emails don't take money off Genesis Pro.

## 1.8.2 (17 November 2026)

Fixes found in a check before launch:

- **Genesis Pro could be lost straight after paying.** Stripe often sends a subscription's
  "incomplete" moment, its payment and the finished checkout in the same second, and doesn't
  promise their order. If the "incomplete" one arrived last, a buyer who had paid had no Pro, and
  the welcome page said it wasn't active. A late "incomplete" now changes nothing.
- **Paying by bank debit never gave Pro.** For a payment that takes days, Checkout finishes
  "unpaid" and Stripe says `checkout.session.async_payment_succeeded` when the money arrives; that
  was ignored, so the buyer paid and got no key. It now makes them a member and emails the key.
  Add that event to the Stripe webhook (`docs/GENESIS-PRO.md`, step 3).
- **"Email a new key" could sign a member out.** Anyone who knows a member's email can ask for new
  keys (three a day), and each new key pushed out the member's oldest, so within two days the key
  their own browser used stopped working. Now a key that has never been used goes first, so a key
  a browser is using is kept.
- **Mail checkers confirmed early access sign-ups.** Work and school mail often opens every link in
  an email to check it, and opening the confirm link was enough to put an address on the list (and
  count a sign-up for a creator), so someone could sign up a stranger. The link now opens a page
  with a **Confirm** button, like unsubscribing.
- **One inbox could get far more than 3 confirmation emails a day**, as fan+1@..., fan+2@... or
  Gmail's dotted spellings each counted as a new address. The limit now counts the inbox.
- **Signing up again for early access gave a link that soon ran out.** Unconfirmed sign-ups were
  deleted 7 days after the first try, so a link from a second try on day six stopped working hours
  later. They now go 7 days after the last try.

## 1.8.1 (17 November 2026)

- **Chroma Vortex is now Orbyt.** The page lives at `/orbyt`; the old `/vortex` and `/chroma-vortex`
  addresses redirect there, so old links and bookmarks still work. Every page, email, the console
  and the sitemap use the new name. Behind the scenes the code, the database table and the form's
  `/api/vortex/send` address keep their old names, so nothing stored had to move.

## 1.8.0 (15 November 2026)

- **The early access list**, so the apps open with customers waiting. **Off by default**: until
  `EARLY_ACCESS_ENABLED=1` and email (`MTRX_SMTP_*`) works, no page mentions it and every address
  of it is "page not found". `docs/EARLY-ACCESS-AND-CREATORS.md` has everything.
- **Get early access** on the home page (the first button, each app's card and Learn more, each
  opening the form over the page with that app ticked) and on `/early-access`: an email address,
  tick boxes for the apps, and "I'm a grown-up (18+)". **Double opt-in**: we email a link and only
  people who press it count; the rest are deleted after 7 days. Only the email and the apps are
  kept. The answer is the same whether or not an address is already on the list.
- **Unsubscribing:** every email has a one-click unsubscribe link and `List-Unsubscribe` with
  `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058), so a mail app's own button works
  in one click. Unsubscribing deletes the person. The links keep working if the list is switched
  off later.
- **Founding members** are promised a launch discount. Each app's code is a Stripe promotion code in
  `FOUNDER_CODE_RANKUP`, `FOUNDER_CODE_CYBERLOGIX` and `FOUNDER_CODE_OMNIARMOR`; the percent
  (`FOUNDER_PERCENT_OFF`) is shown only for an app that has a code.
- **Launch emails** from the console's new **Early access** section: counts per app (confirmed and
  unconfirmed), then write a subject and message for one app, preview it, and send it to the
  people confirmed for that app with its founder code, unsubscribe link and the company's postal
  address. Sent one at a time, at most `EARLY_ACCESS_SEND_PER_MINUTE` (20) a minute, carrying on
  after a restart. An email is known by its app, subject and words, so each person gets it once,
  however often Send is pressed, and each is marked before it goes so a crash can't send it twice.
  **Blocked**, with the reason in the console, until `MTRX_POSTAL_ADDRESS` is set, email works and
  the app has its founder code.
- **The creator program**, `/creators`: "Make videos about our apps, earn 20% of what your viewers
  pay in their first year" (`CREATOR_PERCENT`, `CREATOR_MONTHS`). **Off by default**
  (`CREATORS_ENABLED`). The application (name, channel link, audience size, email, app, and "I'm 18
  or over or my parent or guardian is applying for me") is emailed to `MTRX_CONTACT_EMAIL` and
  listed in the console's new **Creators** section.
- **Approving a creator** gives them a short link, `/c/<code>`, and a private dashboard key
  (`CR-XXXX-...`, 120 bits) shown once and emailed to them; only its SHA-256 is kept. The link
  counts clicks and confirmed early access sign-ups, then forwards to the app with `?ref=<code>`
  (before launch, to its early access form here). Where it goes is worked out from the creator's
  app alone, and only to `mtrxhorizyn.com`, its subdomains or the app's own address setting: no
  open redirect. Clicks are counted with a keyed hash whose key changes every day and is deleted
  after two, never the address.
- **The creator dashboard**, `/creators/dashboard`: clicks and sign-ups (30 days and in all, with a
  chart), and what the creator has earned, been paid and is owed, as the owner writes it down in
  the console. Nothing moves money by itself.
- **Limits on everything:** joining (5 an hour, 20 a day per address), confirmation emails (3 a
  day per email address, 500 a day in all), wrong links, applications (3 an hour, 10 a day),
  wrong dashboard keys (20 an hour) and link clicks (120 an hour per visitor mark).
- The console's **Numbers** section shows both. The privacy page gains one short line about each
  while it is on. `.env.example`, `render.yaml`, the README and `docs/RUNNING-MTRX-HORIZYN.md`
  list every new setting. `send_email` can add headers (for `List-Unsubscribe`).

## 1.7.0 (14 November 2026)

- **Genesis Pro**, a paid upgrade to Genesis for the people who use it most: about $4.99 a month,
  or $49.90 a year ("2 months free", ten months' price). **Off by default**: until
  `GENESIS_PRO_ENABLED=1` and `STRIPE_SECRET_KEY`, `GENESIS_PRO_STRIPE_WEBHOOK_SECRET` and
  `GENESIS_PRO_STRIPE_PRICE` are set, no page mentions Pro and every Pro address is "page not
  found". The free plan is unchanged. `docs/GENESIS-PRO.md` has the cost sums, the settings, how
  it works and the owner's Stripe steps.
- **What Pro adds:** up to `GENESIS_PRO_PER_DAY` (100) Ask Genesis answers a day and
  `GENESIS_PRO_PER_HOUR` (30) an hour per member, counted by member and never using the free
  plan's shared daily budget; answers up to 350 words (at most 1,000 tokens, `PRO_MAX_TOKENS`)
  from a more detailed prompt; three more helpers (a four-week plan, words for a one-page website,
  price ideas); a 600-character question; a private **cloud backup** of the member's projects
  (the last 3 copies, backed up by itself as they work, merged back in on **Restore**, deleted on
  request or 60 days after Pro ends); and **Download plan**, a project as a text file made in the
  browser. Nothing a member makes is ever published or shared.
- **The cap:** besides the daily asks, each member's AI help may cost at most
  `GENESIS_PRO_MONTHLY_AI_USD` ($1.50) in any 31 days. Each ask's worst case is set aside before
  the call, so the allowance can't be passed whatever the model's price. A maxed-out member costs
  at most $1.50 a month against $4.51 (monthly) or $3.98 (yearly) a month after Stripe's fees.
- **Paying:** a Stripe Checkout subscription (`POST /api/genesis/pro/checkout`), monthly or
  yearly, named only by the price ids in `GENESIS_PRO_STRIPE_PRICE` and
  `GENESIS_PRO_YEARLY_STRIPE_PRICE`; the page shows the amounts it reads from Stripe once an hour.
  The buy button says a grown-up pays and checkout is for adults, and Stripe's page says it again.
- **Stripe's signed webhook is the only source of truth** (`POST /api/genesis/pro/stripe`, the one
  `/api/` address without the same-site check): the signature is checked (at most 5 minutes old),
  each event applied once, and older subscription events ignored. Handles a paid checkout,
  subscription changes, cancelling (Pro lasts to the end of the time paid for), failed payments
  (Pro paused until paid), and refunds (a full refund ends Pro at once). Paid invoices and refunds
  are kept for the numbers.
- **No accounts:** a **Pro key** (`GP-XXXX-...`, 120 random bits) is emailed to the buyer and shown
  once on `/genesis/pro/welcome`, which keeps it in the browser; the browser sends it in an
  `X-Genesis-Pro-Key` header, never a cookie. **I have a Pro key** turns Pro on in another browser,
  **Email a new key** sends a fresh one to a member's address (the same answer either way), and
  **Manage subscription** opens Stripe's customer portal. Only SHA-256 fingerprints of keys, of the
  buyer's email and of the checkout's id are stored; no email address and no card details. The
  welcome page's address is kept out of the server log.
- New tables `genesis_pro_members`, `genesis_pro_keys`, `genesis_pro_events`,
  `genesis_pro_payments`, `genesis_pro_spend` and `genesis_pro_backups`, tidied by the upkeep loop.
  Every new address is rate-limited (`genesis_pro.RATES`).
- The console's **Numbers** section shows a Genesis Pro card while Pro is on: members (monthly and
  yearly), monthly revenue, money collected this month and last, new, ended and cancelling members,
  failed payments, and the AI cost against the cap, with a warning while the AI price settings are
  still the safe defaults. The costs list names Pro's AI help while Pro is on.
- The privacy page and the terms gain a short Genesis Pro section, shown only while Pro is on.
- New settings: `GENESIS_PRO_ENABLED`, `STRIPE_SECRET_KEY`, `GENESIS_PRO_STRIPE_WEBHOOK_SECRET`,
  `GENESIS_PRO_STRIPE_PRICE`, `GENESIS_PRO_YEARLY_STRIPE_PRICE`, `GENESIS_PRO_PER_HOUR`,
  `GENESIS_PRO_PER_DAY`, `GENESIS_PRO_MONTHLY_AI_USD` and `GENESIS_PRO_EMAIL_FROM`, in
  `.env.example`, `render.yaml`, the README, `docs/STAGING.md` and `docs/GENESIS-PRO.md`.

## 1.6.1 (14 November 2026)

- **The domain is chosen: mtrxhorizyn.com.** `render.yaml` now sets the live addresses:
  `MTRX_PUBLIC_URL=https://mtrxhorizyn.com`, the three apps' "Open" addresses
  (`https://rankup.mtrxhorizyn.com`, `https://cyberlogix.mtrxhorizyn.com`,
  `https://omniarmor.mtrxhorizyn.com`), their health addresses (RankUp and CyberLogix AI
  `/api/health`, OmniArmor.ai `/healthz`) and stats addresses (`/api/stats`), and asks for
  `MTRX_STATS_KEY` without storing it. Staging is made by hand and gets none of them.
- The README, `docs/STAGING.md`, `docs/RUNNING-MTRX-HORIZYN.md` and `.env.example` name the
  real addresses instead of placeholders, with `hello@mtrxhorizyn.com` for business enquiries
  and `help@<app>.mtrxhorizyn.com` for each app. The code still reads every address from its
  setting, and works with them unset.

## 1.6.0 (13 November 2026)

- **Partners** (`/partners`): for fridge and refrigeration repair companies, food safety
  consultants and inspectors' trainers, and kitchen equipment sellers. "Recommend CyberLogix AI
  to the shops you already visit, and earn a share of what they pay." Three steps (apply, get a
  partner key, your customers sign up and you earn), what partners earn and see, exactly as
  CyberLogix AI's partner code works (a share of money actually collected, nothing for trials or
  unpaid or cancelled invoices, no rate printed since it is a setting), and a calm note on why a
  separate alarm matters. Linked from Chroma Vortex's Partner path and every footer.
- **Apply** opens the Chroma Vortex Partner form with CyberLogix AI picked and the new
  partnership kind **Refer my customers (repair / food safety)** (`refer-trade`) chosen. The
  server accepts the new kind; a Vortex address like `#partner/cyberlogix/refer-trade` fills in
  the form (`fromHash` in `static/js/vortex-form.js`), picking only apps the form offers.
- **Kitchen Safety Bundle** (`/bundle`): CyberLogix AI's fridge and freezer alarms with
  OmniArmor.ai's inspection checklists, for restaurants, cafés, pharmacies and school kitchens.
  "Start with a free trial" goes to CyberLogix AI's sign-up when it has an address; an app with
  none says "coming soon" and offers Chroma Vortex. The price says "Ask about bundle pricing"
  until CyberLogix AI's pricing has a bundle add-on (`BUNDLE_PRICE` in `horizon/offers.py`).
  Linked from the home page's menu, About card and footer, from Chroma Vortex and its Our apps
  list, and from the home page's search.
- **Numbers**, a new console section: each app's daily usage counts from its stats address
  (CyberLogix AI's and OmniArmor.ai's `usage`, RankUp's `daily`), with the last 30 days as small
  bars per count, this month against last with an up or down arrow, the three things done most,
  and a "What to do next" line from simple rules. Each day is kept in `usage_days` and each
  month's totals in `usage_months`, so month-over-month works after last month has left an app's
  30 days. An app that isn't connected, or sends no daily counts yet, says so. Owner-only
  `GET /api/console/numbers`.

## 1.5.0 (5 November 2026)

- **Buy the company or an app**, a fourth Chroma Vortex path: name, organisation (optional),
  email, what the visitor is interested in (MTRX Horizyn as a whole, one or more released apps,
  or both) and a message, under a clear notice that it only starts a conversation, nothing is an
  offer to sell and no sale happens through the site. Stored in `vortex_messages` as the new
  `buy` kind, with the same checks, limits, hidden bot field, link check, owner email notice and
  console inbox as the other paths. The four path cards sit four across, or two by two on
  tablets and phones.
- **The app catalog**: a new `apps` table holding every app (key, name, one line, public
  address, colour, status and when it was released), filled once on the first start with
  RankUp, CyberLogix AI and OmniArmor.ai as released. `RANKUP_URL`, `CYBERLOGIX_URL` and
  `OMNIARMOR_URL` still work: when one is set, it is that app's address.
- The console's new **Manage apps** panel adds and edits apps, releases one to the public or
  takes it back into development, and deletes one that was never released. Every change is in
  the activity list. Owner-only routes under `/api/console/apps`.
- An app appears on Chroma Vortex the moment it is released: a card in the new **Our apps**
  section, with Open, **Partner on this** and **Ask about buying** (each opens that form with
  the app picked), and a choice in the Partner and Buy forms. The server accepts exactly the
  released apps. An app in development is shown nowhere.
- The home page counts released apps, lists newer ones in About and Projects, and takes the
  founding apps' Open buttons from the catalog.
- The privacy page and the terms cover the new path.

## 1.4.0 (5 November 2026)

- **Chroma Vortex** (`/vortex`, and `/chroma-vortex` redirects there): the official place to
  partner with MTRX Horizyn, pitch an idea, or get in touch as an investor, in its own swirl of
  colour. Three paths, each a short form, linked from the home page's menu and footer, the other
  pages and the sitemap.
- Pitch an idea can **bring a project from Genesis**, read from the visitor's own browser, and
  Genesis has **Pitch this in Chroma Vortex** on each project. Only the project's id is handed
  over, in the tab's own storage, never in an address. Nothing is sent until Send is pressed.
- The investors path says plainly that the page is not an offer of shares or any investment and
  that the company is not raising money through the site.
- Messages are checked field by field, kept in a new `vortex_messages` table without the
  sender's address or any cookie, and deleted after 365 days. Each address may send 5 an hour
  and 20 a day (`VORTEX_PER_HOUR`, `VORTEX_PER_DAY`); a hidden field catches bots; messages that
  are mostly links are refused.
- The owner gets a short email notice (path and organisation or idea name only) when email is
  set up, and reads, replies to, archives and deletes messages in the console's new **Chroma
  Vortex** section, with an unread count on the sidebar.
- The privacy page says what Chroma Vortex keeps, why and for how long; the terms say a message
  creates no agreement and nothing here is an investment offer.

## 1.3.0 (5 November 2026)

- **Genesis** (`/genesis`), a new feature for every visitor: turn an idea into a project with
  a name, a one-line pitch, who it's for and a web address idea, then take it from Spark to
  Plan, Build and Launch with a launch checklist in plain words, progress per stage and
  overall, and notes. Projects are cards in a list, with an empty state for the first idea.
  Linked from the home page's menu and footer, the other pages, the sitemap, and the console.
- Genesis keeps projects only in the visitor's own browser. Download and Import move them
  between devices; Delete all clears them. It still works, and says so, when the browser
  blocks storage.
- **Ask Genesis**: free, short AI help on a project (sharpen the pitch, who might use it, the
  simplest first version, name ideas, what could go wrong, what's next, or a short question),
  which can be saved to the project's notes. Off until `GENESIS_AI_KEY` and
  `GENESIS_AI_MODEL` are set. Limited per visitor (10 an hour, 30 a day, by address, no
  cookie) and by a daily spend cap (`GENESIS_AI_DAILY_CAP_USD`, 2 dollars by default). The
  idea text is passed to the AI provider and never stored or logged.
- The privacy page says what Genesis keeps (nothing on the server but counts) and what Ask
  Genesis sends.
- The home page's links close up a little on mid-sized screens so the new Genesis link fits.

## 1.2.1 (3 November 2026)

- `docs/STAGING.md`: how to run a second copy at `staging.<your domain>` on
  its own Render service and disk, with its own setup code, knock and stats
  key, mail off or to a test inbox, and a checklist for taking a tested
  commit to live. It is set up by hand, not in `render.yaml`, so syncing
  the live Blueprint never touches it.
- `MTRX_NOINDEX=1`, for that copy only: every answer says noindex,
  robots.txt closes the site and the sitemap is empty. Unset, nothing
  changes. Leave it unset on live.

## 1.2.0 (3 November 2026)

- When the site hits an error it did not expect, you get a short email (at
  the same address as the "app is down" alerts) with nothing about the
  visitor in it, and the console's activity list shows it.
- A load test tool and its results (`docs/LOAD-TEST.md`).

## 1.1.0 (2 November 2026)

- The company is now spelled **MTRX Horizyn** everywhere people see it.
- A friendly page when something goes wrong on the server, instead of a bare
  error.
- Share previews (the picture and text a link shows in a chat) work from
  any app, and the public pages are listed in a sitemap for search engines.
- Console: what each month costs to run, and a link to each app's own admin
  page.
- A brand page (`/brand`) with the logos, colours and the right spelling.

## 1.0.0 (2 November 2026)

- The home page presents MTRX Horizyn as the parent company of RankUp,
  CyberLogix AI and OmniArmor.ai, with an About card, contact, privacy and
  terms.
- Console: every app's health on one screen, and an email when one stays
  down.
- The owner's console is reached by a secret knock from an approved device
  only.
