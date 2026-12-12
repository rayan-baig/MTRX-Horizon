import XCTest
@testable import KeyPopCore

final class MemoryStore: KeyValueStore {
    var values: [String: Any] = [:]
    func data(forKey key: String) -> Data? { values[key] as? Data }
    func set(_ value: Any?, forKey key: String) { values[key] = value }
}

final class SettingsTests: XCTestCase {
    func testDefaults() {
        let s = Settings()
        XCTAssertFalse(s.enabled)
        XCTAssertEqual(s.mode, .oneSound, "One meme on every key is the default")
        XCTAssertEqual(s.oneSound, .builtIn(.softThock), "the built-in click until a meme is picked")
        XCTAssertFalse(s.pickFirstSound)
        XCTAssertNil(s.memeID)
        XCTAssertEqual(s.dockIcon, .untilSetUp)
        XCTAssertEqual(s.schema, Settings.currentSchema)
        XCTAssertEqual(s.maxVoices, 6)
        XCTAssertTrue(s.ignoreRepeats)
        XCTAssertEqual(s.longSounds, .stopWhenAnotherPlays)
        XCTAssertEqual(s.shortcut, Shortcut.defaultToggle)
        XCTAssertEqual(s.shortcut.displayString, "⌃⌥K")
        XCTAssertTrue(s.pausedApps.isEmpty)
    }

    func testSaveAndLoad() {
        let store = MemoryStore()
        var s = Settings()
        s.enabled = true
        s.mode = .clickAndMemes
        s.builtInPack = .typewriter
        s.oneSound = .user("abc")
        s.volume = 0.25
        s.maxVoices = 9
        s.longSounds = .overlap
        s.shortcut = Shortcut(keyCode: 0x0B, modifiers: [.command, .shift])
        s.addPausedApp(PausedApp(bundleID: "com.example.game", name: "Game"))
        s.save(to: store)
        XCTAssertEqual(Settings.load(from: store), s)
    }

    func testNothingSavedGivesDefaults() {
        XCTAssertEqual(Settings.load(from: MemoryStore()), Settings())
    }

    func testBrokenValuesFallBackOneByOne() {
        let store = MemoryStore()
        let json = #"{"enabled":true,"mode":"dance","maxVoices":500,"volume":7,"oneSound":"nope","shortcut":{"keyCode":40,"modifiers":0},"pausedApps":[{"bundleID":"a","name":"A"},{"bundleID":"a","name":"A again"}]}"#
        store.set(Data(json.utf8), forKey: Settings.storageKey)
        let s = Settings.load(from: store)
        XCTAssertTrue(s.enabled, "good values survive")
        XCTAssertEqual(s.mode, .oneSound, "an unknown mode falls back (and 1.0 settings move to one meme)")
        XCTAssertTrue(s.pickFirstSound)
        XCTAssertEqual(s.maxVoices, 16)
        XCTAssertEqual(s.volume, 1)
        XCTAssertEqual(s.oneSound, .builtIn(.softThock))
        XCTAssertEqual(s.shortcut, Shortcut.defaultToggle, "a shortcut without ⌃⌥⌘ is not allowed")
        XCTAssertEqual(s.pausedApps.count, 1)
    }

    func testSettingsFrom10MoveToOneMemeOnce() throws {
        let store = MemoryStore()
        // What KeyPop 1.0 saved: no "schema", a built-in mode.
        let old = #"{"enabled":true,"mode":"click-memes","builtInPack":"typewriter","volume":0.4,"onboardingSeen":true}"#
        store.set(Data(old.utf8), forKey: Settings.storageKey)
        var s = Settings.load(from: store)
        XCTAssertEqual(s.mode, .oneSound, "1.0 went to the memes mix in 1.1, and on to one meme in 1.2")
        XCTAssertTrue(s.pickFirstSound)
        XCTAssertEqual(s.schema, Settings.currentSchema)
        XCTAssertTrue(s.enabled, "everything else is kept")
        XCTAssertEqual(s.builtInPack, .typewriter)
        XCTAssertEqual(s.volume, 0.4)
        XCTAssertTrue(s.onboardingSeen)

        // Picking another mode afterwards sticks: the switch happens only once.
        s.mode = .perKey
        s.save(to: store)
        XCTAssertEqual(Settings.load(from: store).mode, .perKey)
        let saved = try XCTUnwrap(store.data(forKey: Settings.storageKey))
        XCTAssertTrue(String(decoding: saved, as: UTF8.self).contains("\"schema\":3"))
    }

    func testSettingsFrom11OnTheMixMoveToTheirFirstMemeOnce() throws {
        let store = MemoryStore()
        // What KeyPop 1.1 saved for someone on "Memes on every key".
        let old = #"{"schema":2,"enabled":true,"mode":"memes","builtInPack":"bubble-pop","unassignedKeys":"pack","oneSound":"builtin:soft-thock","ignoreRepeats":true,"maxVoices":6,"longSounds":"stop","volume":0.7,"normalize":true,"limiter":true,"shortcutEnabled":true,"shortcut":{"keyCode":40,"modifiers":10},"pausedApps":[],"onboardingSeen":true,"dockIcon":"until-set-up"}"#
        store.set(Data(old.utf8), forKey: Settings.storageKey)
        var s = Settings.load(from: store)
        XCTAssertEqual(s.mode, .oneSound)
        XCTAssertTrue(s.pickFirstSound, "the first sound becomes the meme once KeyPop knows the sounds")
        XCTAssertEqual(s.schema, 3)
        XCTAssertTrue(s.enabled)
        XCTAssertEqual(s.volume, 0.7)
        XCTAssertEqual(s.builtInPack, .bubblePop)
        XCTAssertTrue(s.onboardingSeen)

        // No sounds yet: still waiting for the first one.
        XCTAssertFalse(s.settleOneSound(soundIDs: []))
        XCTAssertTrue(s.pickFirstSound)
        // With sounds: the first one is the meme, once.
        XCTAssertTrue(s.settleOneSound(soundIDs: ["first", "second"]))
        XCTAssertEqual(s.oneSound, .user("first"))
        XCTAssertEqual(s.memeID, "first")
        XCTAssertFalse(s.pickFirstSound)
        XCTAssertFalse(s.settleOneSound(soundIDs: ["first", "second"]), "nothing more to do")

        // Saved as 1.2 settings: choosing the mix again sticks.
        s.mode = .memes
        s.save(to: store)
        let again = Settings.load(from: store)
        XCTAssertEqual(again.mode, .memes)
        XCTAssertFalse(again.pickFirstSound)
        XCTAssertEqual(again.oneSound, .user("first"))
    }

    func testSettingsFrom11InOtherModesStayPut() {
        for mode in ["per-key", "random", "one-sound", "click-memes"] {
            let store = MemoryStore()
            let old = #"{"schema":2,"mode":"\#(mode)","oneSound":"user:abc"}"#
            store.set(Data(old.utf8), forKey: Settings.storageKey)
            let s = Settings.load(from: store)
            XCTAssertEqual(s.mode.rawValue, mode)
            XCTAssertEqual(s.oneSound, .user("abc"))
            XCTAssertFalse(s.pickFirstSound, mode)
        }
    }

    func testDockIconChoice() {
        XCTAssertTrue(DockIconChoice.untilSetUp.isVisible(setUp: false))
        XCTAssertFalse(DockIconChoice.untilSetUp.isVisible(setUp: true))
        XCTAssertTrue(DockIconChoice.show.isVisible(setUp: true))
        XCTAssertFalse(DockIconChoice.hide.isVisible(setUp: false))
        let store = MemoryStore()
        var s = Settings()
        s.dockIcon = .hide
        s.save(to: store)
        XCTAssertEqual(Settings.load(from: store).dockIcon, .hide)
    }

    func testModeNamesAndOrder() {
        XCTAssertFalse(PlayMode.memes.usesBuiltInSounds)
        XCTAssertTrue(PlayMode.allCases.filter { $0 != .memes }.allSatisfy { $0.usesBuiltInSounds })
        XCTAssertEqual(PlayMode.allCases.first, .oneSound, "listed first in menus")
        XCTAssertEqual(PlayMode.oneSound.displayName, "One meme on every key")
        XCTAssertEqual(PlayMode.memes.displayName, "Mix: a different meme per key")
        XCTAssertEqual(PlayMode.memes.rawValue, "memes", "saved names don't change")
        XCTAssertEqual(PlayMode.oneSound.rawValue, "one-sound")
    }

    func testGarbageGivesDefaults() {
        let store = MemoryStore()
        store.set(Data("💥".utf8), forKey: Settings.storageKey)
        XCTAssertEqual(Settings.load(from: store), Settings())
    }

    func testPausedApps() {
        var s = Settings()
        s.addPausedApp(PausedApp(bundleID: "com.b", name: "Zoom"))
        s.addPausedApp(PausedApp(bundleID: "com.a", name: "Arc"))
        s.addPausedApp(PausedApp(bundleID: "com.a", name: "Arc twice"))
        XCTAssertEqual(s.pausedApps.map { $0.name }, ["Arc", "Zoom"])
        XCTAssertTrue(s.isPaused(bundleID: "com.b"))
        s.removePausedApp(bundleID: "com.b")
        XCTAssertFalse(s.isPaused(bundleID: "com.b"))
    }

    func testChoosingAMeme() {
        var s = Settings()
        s.mode = .random
        s.pickFirstSound = true
        s.chooseMeme(id: "bruh")
        XCTAssertEqual(s.mode, .oneSound)
        XCTAssertEqual(s.oneSound, .user("bruh"))
        XCTAssertEqual(s.memeID, "bruh")
        XCTAssertFalse(s.pickFirstSound, "a meme the person picked is never replaced by the first sound")
        XCTAssertFalse(s.settleOneSound(soundIDs: ["aura", "bruh"]))
        XCTAssertEqual(s.oneSound, .user("bruh"))
        s.chooseBuiltInSound(.typewriter)
        XCTAssertEqual(s.oneSound, .builtIn(.typewriter))
        XCTAssertNil(s.memeID)
        XCTAssertFalse(s.settleOneSound(soundIDs: ["aura"]), "a built-in sound the person picked stays")
    }

    func testDeletingTheMemeFallsBackToTheFirstRemainingSound() {
        var s = Settings()
        s.builtInPack = .bubblePop
        s.chooseMeme(id: "x")
        s.forgetUserSound(id: "y", remaining: ["x", "z"])
        XCTAssertEqual(s.oneSound, .user("x"), "another sound going away changes nothing")
        s.forgetUserSound(id: "x", remaining: ["z", "w"])
        XCTAssertEqual(s.oneSound, .user("z"), "the first remaining sound")
        XCTAssertEqual(s.mode, .oneSound)
        s.forgetUserSound(id: "z", remaining: ["z"])
        XCTAssertEqual(s.oneSound, .builtIn(.bubblePop), "the built-in click when none are left")
        XCTAssertEqual(s.mode, .oneSound)

        // The same when the sounds are checked later (e.g. a file went missing).
        s.chooseMeme(id: "gone")
        XCTAssertTrue(s.settleOneSound(soundIDs: ["a", "b"]))
        XCTAssertEqual(s.oneSound, .user("a"))
        XCTAssertTrue(s.settleOneSound(soundIDs: []))
        XCTAssertEqual(s.oneSound, .builtIn(.bubblePop))
    }

    func testSoundChoiceStrings() {
        XCTAssertEqual(SoundChoice.builtIn(.retro8bit).rawValue, "builtin:retro-8bit")
        XCTAssertEqual(SoundChoice(rawValue: "user:42"), .user("42"))
        XCTAssertNil(SoundChoice(rawValue: "user:"))
        XCTAssertNil(SoundChoice(rawValue: "builtin:kazoo"))
    }
}

final class SoundLibraryTests: XCTestCase {
    func sound(_ id: String, key: KeyID? = nil, labs: LabsOrigin? = nil) -> UserSound {
        UserSound(id: id, name: id.uppercased(), fileName: "\(id).mp3", key: key, labs: labs)
    }

    func testOneKeyOneSound() {
        var lib = SoundLibrary()
        lib.add(sound("a", key: KeyID("q")))
        lib.add(sound("b", key: KeyID("q")))
        XCTAssertNil(lib.sound(id: "a")?.key)
        XCTAssertEqual(lib.sound(forKey: KeyID("q"))?.id, "b")
        lib.assign(key: KeyID("q"), to: "a")
        XCTAssertEqual(lib.sound(forKey: KeyID("q"))?.id, "a")
        XCTAssertNil(lib.sound(id: "b")?.key)
        lib.assign(key: nil, to: "a")
        XCTAssertNil(lib.sound(forKey: KeyID("q")))
    }

    func testRenameAndRemove() {
        var lib = SoundLibrary(sounds: [sound("a")])
        XCTAssertFalse(lib.rename(id: "a", to: "   "))
        XCTAssertTrue(lib.rename(id: "a", to: "  Air horn  "))
        XCTAssertEqual(lib.sound(id: "a")?.name, "Air horn")
        XCTAssertTrue(lib.rename(id: "a", to: String(repeating: "x", count: 99)))
        XCTAssertEqual(lib.sound(id: "a")?.name.count, SoundLibrary.maxNameLength)
        XCTAssertEqual(lib.remove(id: "a")?.fileName, "a.mp3")
        XCTAssertNil(lib.remove(id: "a"))
        XCTAssertTrue(lib.sounds.isEmpty)
    }

    func testLabsReimportReplacesOldCopies() {
        var lib = SoundLibrary()
        let origin = LabsOrigin(packId: "meme", padId: "bruh")
        lib.add(sound("old", key: KeyID("g"), labs: origin))
        lib.add(sound("mine", key: KeyID("q")))
        let replaced = lib.mergeLabsImport([sound("new", key: KeyID("g"), labs: origin),
                                            sound("other", key: KeyID("q"), labs: LabsOrigin(packId: "meme", padId: "huss"))])
        XCTAssertEqual(replaced.map { $0.id }, ["old"])
        XCTAssertEqual(lib.sounds.map { $0.id }, ["mine", "new", "other"])
        XCTAssertEqual(lib.sound(forKey: KeyID("q"))?.id, "other", "imported keys win")
        XCTAssertNil(lib.sound(id: "mine")?.key)
    }

    func testCodableRoundTripAndOldFiles() throws {
        let lib = SoundLibrary(sounds: [
            UserSound(id: "1", name: "One", fileName: "one.wav", key: .space, gain: 0.7, trimStart: 0.2, trimEnd: 1,
                      labs: LabsOrigin(packId: "mine", padId: "one")),
        ])
        XCTAssertEqual(SoundLibrary.decode(try lib.encoded()), lib)
        let minimal = #"{"sounds":[{"id":"x","fileName":"x.mp3"}]}"#
        let decoded = try XCTUnwrap(SoundLibrary.decode(Data(minimal.utf8)))
        XCTAssertEqual(decoded.sounds.first?.name, "x.mp3")
        XCTAssertEqual(decoded.sounds.first?.gain, 1)
    }
}

final class NamesTests: XCTestCase {
    func testLabelsMatchLabs() {
        XCTAssertEqual(Labels.fromFilename("door-knock_Xk3Pq9a.mp3"), "Door Knock")
        XCTAssertEqual(Labels.fromFilename("/Users/me/Music/vine_BOOM.wav"), "Vine Boom")
        XCTAssertEqual(Labels.fromFilename("bruh_7RtWmZe.m4a"), "Bruh")
        XCTAssertEqual(Labels.fromFilename("hello_world.mp3"), "Hello World", "a real word is not a random suffix")
        XCTAssertEqual(Labels.fromFilename("it's+giving.mp3"), "It's Giving")
        XCTAssertEqual(Labels.fromFilename("a very long file name that goes on and on.mp3"), "A Very Long File Name That Goes")
        XCTAssertEqual(Labels.fromFilename("$$$.mp3", index: 4), "Sound 5")
    }

    func testFileNames() {
        XCTAssertEqual(FileNames.sanitize("../../etc/passwd"), "etc passwd")
        XCTAssertEqual(FileNames.sanitize("   "), "sound")
        XCTAssertEqual(FileNames.unique(base: "Bruh", ext: "MP3", existing: []), "Bruh.mp3")
        XCTAssertEqual(FileNames.unique(base: "Bruh", ext: "mp3", existing: ["bruh.mp3", "Bruh 2.mp3"]), "Bruh 3.mp3")
        XCTAssertFalse(FileNames.unique(base: "a/b:c", ext: "wav", existing: []).contains("/"))
    }
}
