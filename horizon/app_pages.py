"""The simple page for each app, and its demo (1.30.0).

Clicking an app on the home page opens its simple page first: what it does
in one sentence, three steps, one picture, and two buttons (the demo, and
opening it). The demo is a pretend, hands-on version that runs in the
browser (static/js/app-demo.js) with pretend data: nothing is saved or sent.
"""

# The order every list shows them in. 1.36.0: as on the home page, the apps
# for businesses first and the one for families last (it was RankUp first).
ORDER = ("cyberlogix", "omniarmor", "rankup", "genesis", "orbyt", "appvault", "pilot")

# 1.36.0: each founding app in one short line and one longer description,
# the same everywhere on this site (the home page's cards, Learn more and
# About, the early access page, Orbyt's "Our apps" through the catalog's
# founding lines, the Projects list, and Pilot). Change them here only.
WORDS = {
    "cyberlogix": {
        "short": "Fridge and freezer alarms that call you.",
        "long": "Sensors watch your fridges and freezers. If one gets too warm, it texts, then calls, then the next "
                "person, until someone answers, and every reading is kept in a sealed record.",
    },
    "omniarmor": {
        "short": "Safety checklists that count the deadlines.",
        "long": "It lists the safety checks that apply to your business, counts the days to each deadline, tells "
                "the team before anything is due, and keeps a record an inspector can be shown.",
    },
    "rankup": {
        "short": "Household chores and routines kids actually do.",
        "long": "A grown-up sets the chores, one-off or every day or week, kids tap Done, and the grown-ups approve "
                "them and see what got done.",
        # 1.38.0: its plans, as its Learn more card says them (home.html reads
        # this, and Pilot's "Is RankUp free?" too).
        "price": "Free for one child. Standard and Elite plans add more.",
    },
}


def short(key: str) -> str:
    return WORDS[key]["short"]


def card_line(key: str) -> str:
    """The short line as a card shows it, with no full stop."""
    return WORDS[key]["short"].rstrip(".")

APPS = {
    "rankup": {
        "name": "RankUp", "full": "RankUp", "color": "green",
        "icon": "/static/img/rankup-icon.svg",
        "one": WORDS["rankup"]["short"],
        "who": "For families",
        # 1.38.0: the home page's group, so /apps groups them the same way.
        "group": "families",
        "steps": [("✅", "A grown-up adds chores"),
                  ("🧹", "Kids do them and tap Done"),
                  ("📈", "Grown-ups approve, and progress adds up")],
        "shots": ["/static/img/rankup-screen-1.webp", "/static/img/rankup-screen-2.webp"],
        "kind": "app",
    },
    "cyberlogix": {
        "name": "CyberLogix", "full": "CyberLogix AI", "color": "blue",
        "icon": "/static/img/cyberlogix-icon.svg",
        "one": WORDS["cyberlogix"]["short"],
        "who": "For restaurants, cafés and shops",
        "group": "businesses",
        "steps": [("🌡️", "A sensor watches the fridge"),
                  ("📱", "Too warm? You get a text"),
                  ("📋", "Everything is saved for inspectors")],
        "shots": ["/static/img/cyberlogix-screen-1.webp", "/static/img/cyberlogix-screen-2.webp"],
        "kind": "app",
    },
    "omniarmor": {
        "name": "OmniArmor", "full": "OmniArmor.ai", "color": "violet",
        "icon": "/static/img/omniarmor-icon.svg",
        "one": WORDS["omniarmor"]["short"],
        "who": "For small businesses and schools",
        "group": "businesses",
        "steps": [("📝", "Pick your kind of business"),
                  ("📅", "Enter when you last did each check"),
                  ("🟢", "It shows what's due and what's fine")],
        "shots": ["/static/img/omniarmor-screen-1.webp", "/static/img/omniarmor-screen-2.webp"],
        "kind": "app",
    },
    "genesis": {
        "name": "Genesis", "full": "Genesis", "color": "gold",
        "icon": "",
        "one": "Turns your idea into a simple plan, step by step.",
        "who": "For anyone with an idea (free)",
        "steps": [("💡", "Write your idea"),
                  ("🗺️", "Get a step-by-step plan"),
                  ("✔️", "Tick off steps as you go")],
        "shots": [],
        "kind": "tool",
    },
    "orbyt": {
        "name": "Orbyt", "full": "Orbyt", "color": "teal",
        "icon": "",
        "one": "Show your Genesis project to investors and partners, and keep 100% of it.",
        "who": "For builders, investors and partners",
        "steps": [("🚀", "Show your project"),
                  ("🔎", "Investors and partners browse"),
                  ("✉️", "They contact you directly")],
        "shots": [],
        "kind": "tool",
    },
    # AppVault (1.32.0, appvault.py): on this site, like Genesis and Orbyt,
    # but not free to sell on: it takes a cut of builders' sales, so it has
    # its own kind and its own badge (the fee comes from appvault.FEE_PERCENT).
    "appvault": {
        "name": "AppVault", "full": "AppVault", "color": "vault",
        "icon": "",
        "one": "Buy finished apps from the people who built them, or sell yours.",
        "who": "For builders and buyers",
        "steps": [("📦", "A builder lists a finished app"),
                  ("💳", "You buy it, or get it free"),
                  ("🔑", "Download it with your licence key")],
        "shots": [],
        "kind": "market",
    },
    "pilot": {
        "name": "Pilot", "full": "Pilot", "color": "sky",
        "icon": "/static/pilot/pilot-robot-112.webp",
        "one": "A friendly robot helper that answers questions on every page.",
        "who": "On every app, and on your Mac",
        "steps": [("🤖", "Tap the robot"),
                  ("❓", "Ask a question or tap a button"),
                  ("⚡", "Get an answer straight away")],
        "shots": [],
        "kind": "helper",
    },
}


def get(key: str):
    """One app's page data, or None."""
    return APPS.get(key)


def listing() -> list:
    """Every app, in order, with its key."""
    return [{"key": k, **APPS[k]} for k in ORDER]


# 1.38.0: the founding apps' groups, in the home page's order and words.
GROUPS = (("businesses", "For businesses"), ("families", "For families"))
