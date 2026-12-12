import XCTest
@testable import KeyPopCore

/// A repeatable random number generator for tests.
struct SeededRNG: RandomNumberGenerator {
    var state: UInt64
    init(_ seed: UInt64) { state = seed }
    mutating func next() -> UInt64 {
        state &+= 0x9E37_79B9_7F4A_7C15
        var z = state
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
}

final class SoundPickerTests: XCTestCase {
    var rng = SeededRNG(42)
    let sounds = [
        UserSound(id: "s1", name: "One", fileName: "1.mp3", key: KeyID("a")),
        UserSound(id: "s2", name: "Two", fileName: "2.mp3", key: .space),
        UserSound(id: "s3", name: "Three", fileName: "3.mp3"),
    ]

    func settings(_ mode: PlayMode, _ change: (inout Settings) -> Void = { _ in }) -> Settings {
        var s = Settings()
        s.mode = mode
        change(&s)
        return s
    }

    func testPerKeyPlaysAssignedSound() {
        var picker = SoundPicker()
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: settings(.perKey), sounds: sounds, using: &rng), .user("s1"))
        XCTAssertEqual(picker.choose(key: .space, settings: settings(.perKey), sounds: sounds, using: &rng), .user("s2"))
    }

    func testPerKeyOtherKeysPlayThePackOrNothing() {
        var picker = SoundPicker()
        let s = settings(.perKey) { $0.builtInPack = .typewriter }
        guard case .builtIn(.typewriter, .key) = picker.choose(key: KeyID("z"), settings: s, sounds: sounds, using: &rng) else {
            return XCTFail("expected a typewriter key sound")
        }
        XCTAssertEqual(picker.choose(key: .returnKey, settings: s, sounds: sounds, using: &rng), .builtIn(.typewriter, .returnKey))
        XCTAssertEqual(picker.choose(key: .backspace, settings: s, sounds: sounds, using: &rng), .builtIn(.typewriter, .backspace))

        let quiet = settings(.perKey) { $0.unassignedKeys = .silent }
        XCTAssertEqual(picker.choose(key: KeyID("z"), settings: quiet, sounds: sounds, using: &rng), .silent)
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: quiet, sounds: sounds, using: &rng), .user("s1"))
    }

    func testPackVariantsNeverRepeatTwiceInARow() {
        var picker = SoundPicker()
        var last: BuiltInVariant?
        var seen = Set<BuiltInVariant>()
        for _ in 0..<200 {
            guard case .builtIn(_, let v) = picker.choose(key: KeyID("e"), settings: settings(.perKey), sounds: [], using: &rng) else {
                return XCTFail("expected a pack sound")
            }
            XCTAssertNotEqual(v, last)
            last = v
            seen.insert(v)
        }
        XCTAssertEqual(seen.count, BuiltInVariant.keyVariantCount)
    }

    func testRandomUsesYourSoundsWithoutRepeats() {
        var picker = SoundPicker()
        var last: PlayChoice?
        var seen = Set<String>()
        for _ in 0..<100 {
            let c = picker.choose(key: KeyID("x"), settings: settings(.random), sounds: sounds, using: &rng)
            guard case .user(let id) = c else { return XCTFail("expected a user sound") }
            XCTAssertNotEqual(c, last)
            last = c
            seen.insert(id)
        }
        XCTAssertEqual(seen, ["s1", "s2", "s3"])
    }

    func testRandomWithoutSoundsFallsBackToPack() {
        var picker = SoundPicker()
        guard case .builtIn(.softThock, _) = picker.choose(key: KeyID("x"), settings: settings(.random), sounds: [], using: &rng) else {
            return XCTFail("expected the pack")
        }
    }

    func testOneSound() {
        var picker = SoundPicker()
        let pack = settings(.oneSound) { $0.oneSound = .builtIn(.bubblePop) }
        XCTAssertEqual(picker.choose(key: .returnKey, settings: pack, sounds: sounds, using: &rng), .builtIn(.bubblePop, .key(0)))
    }

    func testThePickedMemePlaysOnEveryKey() {
        var picker = SoundPicker()
        // s1 is on A and s2 on Space, but the picked meme wins on every key.
        let mine = settings(.oneSound) { $0.chooseMeme(id: "s3") }
        var keys = MemeMap.typingKeys
        keys += [KeyID("a"), .space, .returnKey, .backspace, KeyID("9"), KeyID("f5")]
        for key in keys {
            XCTAssertEqual(picker.choose(key: key, settings: mine, sounds: sounds, using: &rng), .user("s3"), key.rawValue)
        }
        let other = settings(.oneSound) { $0.chooseMeme(id: "s1") }
        for key in [KeyID("q"), .space, KeyID("a")] {
            XCTAssertEqual(picker.choose(key: key, settings: other, sounds: sounds, using: &rng), .user("s1"))
        }
    }

    func testDeletedMemeFallsBackToFirstSoundThenClick() {
        var picker = SoundPicker()
        let gone = settings(.oneSound) { $0.chooseMeme(id: "deleted"); $0.builtInPack = .retro8bit }
        for key in [KeyID("a"), .space, KeyID("z")] {
            XCTAssertEqual(picker.choose(key: key, settings: gone, sounds: sounds, using: &rng), .user("s1"),
                           "the first remaining sound")
        }
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: gone, sounds: [], using: &rng), .builtIn(.retro8bit, .key(0)),
                       "the built-in click when no sounds are left")
    }

    func testDefaultSettingsClickUntilAMemeIsPicked() {
        var picker = SoundPicker()
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: Settings(), sounds: sounds, using: &rng), .builtIn(.softThock, .key(0)))
    }

    func testClickAndMemes() {
        var picker = SoundPicker()
        let s = settings(.clickAndMemes) { $0.builtInPack = .clickyBlue }
        for letter in "hello" {
            guard case .builtIn(.clickyBlue, .key) = picker.choose(key: KeyID(String(letter)), settings: s, sounds: sounds, using: &rng) else {
                return XCTFail("letters click")
            }
        }
        for key in [KeyID.space, .returnKey, .backspace] {
            guard case .user = picker.choose(key: key, settings: s, sounds: sounds, using: &rng) else {
                return XCTFail("Space, Return and Backspace play a personal sound")
            }
        }
        // No personal sounds yet: the pack's own Space sound.
        XCTAssertEqual(picker.choose(key: .space, settings: s, sounds: [], using: &rng), .builtIn(.clickyBlue, .space))
    }
}

final class VoiceAllocatorTests: XCTestCase {
    func testUsesFreeVoicesFirst() {
        var a = VoiceAllocator(maxVoices: 3)
        let v1 = a.allocate(now: 0, duration: 0.2, policy: .overlap).voice
        let v2 = a.allocate(now: 0.01, duration: 0.2, policy: .overlap).voice
        let v3 = a.allocate(now: 0.02, duration: 0.2, policy: .overlap).voice
        XCTAssertEqual(Set([v1, v2, v3]).count, 3)
        XCTAssertEqual(a.busyCount(now: 0.05), 3)
        XCTAssertEqual(a.busyCount(now: 1), 0)
    }

    func testStealsTheOldestWhenFull() {
        var a = VoiceAllocator(maxVoices: 2)
        let first = a.allocate(now: 0, duration: 5, policy: .overlap)
        _ = a.allocate(now: 0.1, duration: 5, policy: .overlap)
        let third = a.allocate(now: 0.2, duration: 5, policy: .overlap)
        XCTAssertEqual(third.voice, first.voice)
        XCTAssertEqual(third.stop, [])
    }

    func testLongSoundsStopWhenAnotherKeyPlays() {
        var a = VoiceAllocator(maxVoices: 6)
        let meme = a.allocate(now: 0, duration: 16, policy: .stopWhenAnotherPlays)
        let click = a.allocate(now: 1, duration: 0.1, policy: .stopWhenAnotherPlays)
        XCTAssertEqual(click.stop, [meme.voice])
        XCTAssertNotEqual(click.voice, meme.voice)
        // Short sounds are never stopped early.
        let next = a.allocate(now: 1.02, duration: 0.1, policy: .stopWhenAnotherPlays)
        XCTAssertEqual(next.stop, [])
    }

    func testLongSoundsOverlapWhenAsked() {
        var a = VoiceAllocator(maxVoices: 6)
        _ = a.allocate(now: 0, duration: 16, policy: .overlap)
        let b = a.allocate(now: 1, duration: 18, policy: .overlap)
        XCTAssertEqual(b.stop, [])
        XCTAssertEqual(a.busyCount(now: 2), 2)
    }

    func testClampsAndResets() {
        XCTAssertEqual(VoiceAllocator(maxVoices: 0).count, 1)
        XCTAssertEqual(VoiceAllocator(maxVoices: 99).count, 32)
        var a = VoiceAllocator(maxVoices: 4)
        _ = a.allocate(now: 0, duration: 10, policy: .overlap)
        a.reset()
        XCTAssertEqual(a.busyCount(now: 0.5), 0)
    }

    func testBadDurationsAreSafe() {
        var a = VoiceAllocator(maxVoices: 2)
        _ = a.allocate(now: 0, duration: .nan, policy: .stopWhenAnotherPlays)
        _ = a.allocate(now: 0, duration: -3, policy: .stopWhenAnotherPlays)
        XCTAssertEqual(a.busyCount(now: 0.001), 0)
    }
}
