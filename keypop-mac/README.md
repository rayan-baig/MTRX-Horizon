# KeyPop

A tiny Mac app by QOR Quasar. While it's on, every key you press, in any
app, plays one of **your memes**.

**Install it:** see [INSTALL.md](INSTALL.md). Short version:

1. Open the dmg and drag KeyPop to Applications.
2. Open it, then go to **System Settings → Privacy & Security → Open Anyway**, once.
3. Allow **Accessibility** and **Input Monitoring** (the welcome window ticks each one off).
4. KeyPop finds your downloaded QOR Quasar file and asks
   "Found your QOR Quasar sounds (17). Add them?" Press **Add**.
5. Type anywhere. Every key plays a meme.

## What it does

- **Memes on every key** (the normal mode). Every typing key (letters,
  digits, punctuation, Space, Return, Delete, Tab) plays one of your own
  sounds, never a click. Keys from your Labs file keep their sound (Q W E R
  T Y…); every other key always plays the same one of your memes, shared out
  fairly between them. No sounds yet? Keys stay quiet and the menu says
  **Add your memes…**.
- **One-click Labs import.** KeyPop looks in Downloads, Desktop and Documents
  (not in folders inside them) for "QOR Quasar - My Sounds….html",
  "qor-quasar….html" (or the older "Thyonix Labs - My Sounds….html" and
  "thyonix-labs….html"), any other web page with the sounds baked in, or
  `.tlpack` files, and offers to add them. It looks by
  itself once per launch, only while you have no sounds; **Find My QOR
  Quasar Sounds…** in the menu looks again. Your Mac may ask once whether
  KeyPop may look in those folders.
- **The KeyPop window** opens every time you open KeyPop: an On/Off switch,
  how many sounds you have, **Add your memes…**, Settings and Quit. The menu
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
- **QOR Quasar packs.** Choose a `.tlpack` file or your downloaded
  "QOR Quasar - My Sounds.html" and every sound lands on the same key as in
  Labs. (Keys that use a Labs built-in sound stay in Labs. Browser recordings
  in WebM/Ogg format can't be played by macOS; upload an MP3 for those in Labs.
  Volume and trim come across; other Labs effects don't.)
- **Play modes:**
  - **Memes on every key**: described above (the default; 1.0 settings switch to it once).
  - **Per key**: keys with a sound play it; other keys play the built-in sound, or stay quiet.
  - **Random**: every key plays a random one of your sounds.
  - **One sound**: every key plays the same sound.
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
the icon, writes the Info.plist (menu-bar only, `com.qorquasar.keypop`),
ad-hoc signs the app and makes a drag-to-Applications dmg. The version is in
[VERSION](VERSION). The GitHub workflow `.github/workflows/keypop-mac.yml`
does the same on a Mac runner, checks the result and uploads the dmg as the
`keypop-mac-dmg` artifact.

### Layout

- `Sources/KeyPopCore`: the logic with no AppKit or AVFoundation: QOR Quasar
  pack and HTML reading, finding Labs files, the meme map, key-to-sound
  choices for each mode, voice
  allocation, settings, sound synthesis and sample maths.
- `Sources/KeyPop`: the app (menu bar, key monitor, audio engine, windows).
- `Tests/KeyPopCoreTests`: XCTest. The fixtures are synthetic packs written
  by QOR Quasar's own pack code (`scripts/make-test-fixtures.mjs`), with
  generated tones only.

Made by QOR Quasar.
