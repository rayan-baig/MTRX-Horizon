import XCTest
@testable import KeyPopCore

final class MemeMapTests: XCTestCase {
    /// Like the owner's Labs file: 17 sounds on Q W E R T Y U I O A S D F G H J K.
    let labsKeys = ["q", "w", "e", "r", "t", "y", "u", "i", "o", "a", "s", "d", "f", "g", "h", "j", "k"]

    func labsSounds() -> [UserSound] {
        labsKeys.enumerated().map { i, k in
            UserSound(id: "meme-\(i)", name: "Meme \(i)", fileName: "\(i).mp3", key: KeyID(k),
                      labs: LabsOrigin(packId: "mine", padId: "pad-\(i)"))
        }
    }

    func plainSounds(_ n: Int) -> [UserSound] {
        (0..<n).map { UserSound(id: "s\($0)", name: "S\($0)", fileName: "\($0).mp3") }
    }

    func testTypingKeys() {
        let keys = Set(MemeMap.typingKeys)
        for k in "abcdefghijklmnopqrstuvwxyz0123456789-=[];',./\\`" {
            XCTAssertTrue(keys.contains(KeyID(String(k))), String(k))
        }
        for k in [KeyID.space, .returnKey, .backspace, .tab] { XCTAssertTrue(keys.contains(k), k.rawValue) }
        XCTAssertEqual(keys.count, MemeMap.typingKeys.count, "no key twice")
    }

    func testDeterministic() {
        let sounds = labsSounds() + plainSounds(3)
        let a = MemeMap(sounds: sounds)
        let b = MemeMap(sounds: sounds)
        XCTAssertEqual(a, b)
        for key in MemeMap.typingKeys {
            XCTAssertEqual(a.soundID(for: key), b.soundID(for: key))
        }
        // The same through the picker, whatever the random numbers.
        var picker1 = SoundPicker()
        var picker2 = SoundPicker()
        var rng1 = SeededRNG(1)
        var rng2 = SeededRNG(999)
        var settings = Settings()
        settings.mode = .memes
        for _ in 0..<3 {
            for key in MemeMap.typingKeys {
                XCTAssertEqual(picker1.choose(key: key, settings: settings, sounds: sounds, using: &rng1),
                               picker2.choose(key: key, settings: settings, sounds: sounds, using: &rng2))
            }
        }
    }

    func testImportedKeyAssignmentsWin() {
        let sounds = labsSounds()
        let map = MemeMap(sounds: sounds)
        for (i, k) in labsKeys.enumerated() {
            XCTAssertEqual(map.soundID(for: KeyID(k)), "meme-\(i)", k)
        }
        // Also when other sounds come first in the list.
        let mixed = plainSounds(5) + sounds
        let map2 = MemeMap(sounds: mixed)
        for (i, k) in labsKeys.enumerated() {
            XCTAssertEqual(map2.soundID(for: KeyID(k)), "meme-\(i)", k)
        }
    }

    func testEveryKeyGetsASound() {
        for n in [1, 2, 3, 17, 51, 52, 120] {
            let map = MemeMap(sounds: plainSounds(n))
            for key in MemeMap.typingKeys {
                XCTAssertNotNil(map.soundID(for: key), "\(n) sounds, \(key.rawValue)")
            }
        }
        let map = MemeMap(sounds: labsSounds())
        XCTAssertEqual(Set(MemeMap.typingKeys.compactMap { map.soundID(for: $0) }).count, 17, "every meme gets keys")
    }

    func testSoundsShareTheKeysFairly() {
        for n in [2, 3, 7, 17] {
            let map = MemeMap(sounds: plainSounds(n))
            var counts: [String: Int] = [:]
            for key in MemeMap.typingKeys { counts[map.soundID(for: key)!, default: 0] += 1 }
            XCTAssertEqual(counts.count, n)
            XCTAssertLessThanOrEqual(counts.values.max()! - counts.values.min()!, 1, "\(n) sounds")
        }
        // With the Labs keys taken, the other keys are still spread over all 17 memes.
        let map = MemeMap(sounds: labsSounds())
        let others = MemeMap.typingKeys.filter { !labsKeys.contains($0.rawValue) }
        let used = Set(others.compactMap { map.soundID(for: $0) })
        XCTAssertGreaterThanOrEqual(used.count, 12)
    }

    func testStableAfterAddingASound() {
        var sounds = labsSounds()
        let before = MemeMap(sounds: sounds)
        sounds.append(UserSound(id: "new", name: "New", fileName: "new.mp3"))
        let after = MemeMap(sounds: sounds)
        var moved = 0
        for key in MemeMap.typingKeys {
            let old = before.soundID(for: key)
            let now = after.soundID(for: key)
            if old != now {
                XCTAssertEqual(now, "new", "\(key.rawValue) may only move to the new sound")
                moved += 1
            }
        }
        XCTAssertGreaterThan(moved, 0, "the new sound gets some keys")
        for (i, k) in labsKeys.enumerated() {
            XCTAssertEqual(after.soundID(for: KeyID(k)), "meme-\(i)")
        }

        // Plain sounds, one at a time.
        for n in 1..<30 {
            let a = MemeMap(sounds: plainSounds(n))
            let b = MemeMap(sounds: plainSounds(n + 1))
            for key in MemeMap.typingKeys where a.soundID(for: key) != b.soundID(for: key) {
                XCTAssertEqual(b.soundID(for: key), "s\(n)")
            }
        }

        // A new sound with its own key takes that key and nothing moves between old sounds.
        let keyed = sounds + [UserSound(id: "zed", name: "Zed", fileName: "z.mp3", key: KeyID("z"))]
        let third = MemeMap(sounds: keyed)
        XCTAssertEqual(third.soundID(for: KeyID("z")), "zed")
        for key in MemeMap.typingKeys where after.soundID(for: key) != third.soundID(for: key) {
            XCTAssertEqual(third.soundID(for: key), "zed")
        }
    }

    func testOtherKeys() {
        let map = MemeMap(sounds: labsSounds())
        XCTAssertNil(map.soundID(for: .escape), "Esc stays quiet")
        XCTAssertNil(map.soundID(for: .arrowLeft))
        XCTAssertNil(map.soundID(for: KeyID("code-122")), "F1")
        XCTAssertEqual(map.soundID(for: KeyID("!")), map.soundID(for: KeyID("1")), "Shift+1 plays the 1 sound")
        XCTAssertEqual(map.soundID(for: KeyID("?")), map.soundID(for: KeyID("/")))
        let accented = map.soundID(for: KeyID("é"))
        XCTAssertNotNil(accented, "other characters still play a meme")
        XCTAssertEqual(accented, MemeMap(sounds: labsSounds()).soundID(for: KeyID("é")))
        XCTAssertNil(MemeMap(sounds: []).soundID(for: KeyID("a")))
        XCTAssertNil(MemeMap(sounds: []).soundID(for: KeyID("é")))
    }

    func testMemesModeNeverClicks() {
        var picker = SoundPicker()
        var rng = SeededRNG(7)
        var settings = Settings()
        settings.mode = .memes
        let sounds = plainSounds(2)
        for key in MemeMap.typingKeys {
            guard case .user = picker.choose(key: key, settings: settings, sounds: sounds, using: &rng) else {
                return XCTFail("\(key.rawValue) should play one of your sounds")
            }
        }
        // No sounds yet: quiet, never a built-in click.
        for key in [KeyID("a"), .space, .returnKey, .backspace] {
            XCTAssertEqual(picker.choose(key: key, settings: settings, sounds: [], using: &rng), .silent)
        }
        // A changed key is picked up.
        var changed = sounds
        changed[1].key = KeyID("a")
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: settings, sounds: changed, using: &rng), .user("s1"))
        changed[0].key = KeyID("a")
        changed[1].key = nil
        XCTAssertEqual(picker.choose(key: KeyID("a"), settings: settings, sounds: changed, using: &rng), .user("s0"))
    }
}
