# KeyPop

A tiny Mac app by Quasar Labs. Pick one of **your memes**, and while
KeyPop is on, every key you press, in any app, plays it.

**Install it:** see [INSTALL.md](INSTALL.md). Short version:

1. Open the dmg and drag KeyPop to Applications.
2. Open it, then go to **System Settings → Privacy & Security → Open Anyway**, once.
3. Allow **Accessibility** and **Input Monitoring** (the welcome window ticks each one off).
4. KeyPop finds your downloaded Quasar Labs file and asks
   "Found your Quasar Labs sounds (17). Add them?" Press **Add**.
5. In the KeyPop window, under **Pick your meme**, click the meme you want.
   Type anywhere: every key plays it.

## What's new in 1.2.0

- **Pick your meme.** The KeyPop window shows a big button for each of your
  sounds. Click one and every key plays it (it plays once so you hear it,
  and KeyPop turns on). The small ▶ only plays it. The menu bar has the same
  list under **Your Meme**, with a tick on the current one.
- "One meme on every key" is now the normal mode. After your first sounds
  are added, the first one is your meme until you pick another.
- People coming from 1.1 on "Memes on every key" move to "One meme on every
  key" once, with their first sound. That mode is still there as
  **Mix: a different meme per key**, with the others, under **More ways to
  play** in Settings (**More Ways to Play** in the menu).
- Thyonix Labs is now **Quasar Labs**. KeyPop finds both "Quasar Labs - My
  Sounds.html" and the older "Thyonix Labs - My Sounds.html" (packs inside
  are unchanged). The bundle id stays `com.thyonix.keypop`.
- Removing your meme makes the first remaining sound the meme (or the
  built-in click if none are left).

## What it does

- **One meme on every key** (the normal mode). Pick a meme in the KeyPop
  window (**Pick your meme**) or the menu bar (**Your Meme**) and every key
  plays it. No sounds yet? The window and the menu say **Add your memes…**
  (until then keys play the built-in click).
- **One-click Labs import.** KeyPop looks in Downloads, Desktop and Documents
  (not in folders inside them) for "Quasar Labs - My Sounds….html",
  "quasar-labs….html", the older "Thyonix Labs - My Sounds….html" and
  "thyonix-labs….html" names, any other web page with the Labs sounds baked in, or
  `.tlpack` files, and offers to add them. It looks by
  itself once per launch, only while you have no sounds; **Find My Thyonix
  Labs Sounds…** in the menu looks again. Your Mac may ask once whether
  KeyPop may look in those folders.
- **The KeyPop window** opens every time you open KeyPop: an On/Off switch,
  **Pick your meme** (a button for each sound, with ▶ to hear it first),
  **Add your memes…**, **Your Sounds**, Settings and Quit. The menu
  bar icon can hide behind the notch, so opening KeyPop again always brings
  this window back. (It stays closed when KeyPop starts at login.)
- **Menu bar and Dock.** A keyboard icon in the menu bar: filled when on,
  outline when off. A Dock icon shows until KeyPop is set up (you can switch
  it on or off in Settings). Turn KeyPop on or off from the window, the menu or
  with **⌃⌥K** (you can change or switch off the shortcut in Settings). A
  short chime plays when it turns on.
- **Built-in sounds**, all made in code (no recordings): Soft Thock, Clicky
  Blue, Typewriter (with a bell on Return), Bubble Pop and Retro 8-bit.
  Space, Return and Delete have their own sounds.
- **Your sounds.** Add MP3, M4A, WAV, AIFF or CAF files (or a folder). They
  are copied into `~/Library/Application Support/KeyPop/Sounds`. In **Your
  Sounds** you can rename, play, remove, and give each one a key.
- **Quasar Labs packs.** Choose a `.tlpack` file or your downloaded
  "Quasar Labs - My Sounds.html" and every sound lands on the same key as in
  Labs. (Keys that use a Labs built-in sound stay in Labs. Browser recordings
  in WebM/Ogg format can't be played by macOS; upload an MP3 for those in Labs.
  Volume and trim come across; other Labs effects don't.)
- **Play modes** ("More ways to play" in Settings):
  - **One meme on every key**: described above (the default; 1.0 and 1.1 settings on the memes mix switch to it once).
  - **Mix: a different meme per key**: every typing key plays one of your
    own sounds, never a click. Keys from your Labs file keep their sound
    (Q W E R T Y…); every other key always plays the same one of your memes,
    shared out fairly between them.
  - **Per key**: keys with a sound play it; other keys play the built-in sound, or stay quiet.
  - **Random**: every key plays a random one of your sounds.
  - **Click + memes**: letters click; Space, Return and Delete play a random one of your sounds.
- **Playback** with AVAudioEngine: every sound is decoded ahead of time, and
  a pool of voices (6 by default) keeps it quick. Long clips can **stop when
  another key plays** or **overlap**. Volume slider, loudness normalisation
  and a limiter.
- **Stay quiet in these apps**, **Start at login** (off by default), and held
  keys don't repeat the sound unless you want them to.

## Privacy

KeyPop needs Accessibility access (and, on newer macOS, Input Monitoring)
to notice key presses in other apps. It uses each key press only to choose which sound to play, then forgets it.
**It never stores, logs or sends which keys you press**, and it doesn't use
the internet. Your settings and sound list are kept on your Mac only.

Password fields don't make sounds: while you type in one, macOS turns on
"secure input" and hides those keys from every app, KeyPop included.

## Building it

You need a Mac with Xcode 15 or newer.

```sh
cd keypop-mac
swift test                 # tests for KeyPopCore (they also run on Linux)
./scripts/make-app.sh      # dist/KeyPop.app and dist/KeyPop-<version>-mac.dmg
dist/KeyPop.app/Contents/MacOS/KeyPop --self-test   # decoding, Labs file scan, meme map on this Mac
```

`make-app.sh` builds one universal binary (Apple Silicon and Intel), draws
the icon, writes the Info.plist (menu-bar only, `com.thyonix.keypop`),
ad-hoc signs the app and makes a drag-to-Applications dmg. The version is in
[VERSION](VERSION). The GitHub workflow `.github/workflows/keypop-mac.yml`
does the same on a Mac runner, checks the result and uploads the dmg as the
`keypop-mac-dmg` artifact.

### Layout

- `Sources/KeyPopCore`: the logic with no AppKit or AVFoundation: Quasar Labs
  pack and HTML reading, finding Labs files, the meme map, key-to-sound
  choices for each mode, voice
  allocation, settings, sound synthesis and sample maths.
- `Sources/KeyPop`: the app (menu bar, key monitor, audio engine, windows).
- `Tests/KeyPopCoreTests`: XCTest. The fixtures are synthetic packs written
  by Quasar Labs' own pack code (`scripts/make-test-fixtures.mjs`), with
  generated tones only.

Made by Quasar Labs.
