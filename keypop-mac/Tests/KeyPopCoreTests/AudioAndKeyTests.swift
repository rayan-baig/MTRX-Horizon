import XCTest
@testable import KeyPopCore

final class SynthTests: XCTestCase {
    func testEveryBuiltInSoundIsShortCleanAndAudible() {
        for pack in BuiltInPack.allCases {
            for variant in BuiltInVariant.all {
                let s = Synth.render(pack, variant)
                let name = "\(pack.rawValue) \(variant)"
                XCTAssertFalse(s.isEmpty, name)
                XCTAssertTrue(s.allSatisfy { $0.isFinite }, name)
                XCTAssertEqual(AudioMath.peak(s), Synth.peakLevel(pack), accuracy: 0.01, name)
                let seconds = Double(s.count) / Synth.sampleRate
                let limit = (pack == .typewriter && variant == .returnKey) ? 1.5 : 0.3
                XCTAssertLessThanOrEqual(seconds, limit, name)
                XCTAssertLessThan(abs(s.first ?? 1), 0.01, "\(name) starts without a click")
                XCTAssertLessThan(abs(s.last ?? 1), 0.01, "\(name) ends without a click")
                XCTAssertGreaterThan(AudioMath.rms(of: [s]), 0.01, "\(name) is not silent")
            }
        }
    }

    func testSoundsAreTheSameEveryTime() {
        XCTAssertEqual(Synth.render(.clickyBlue, .key(2)), Synth.render(.clickyBlue, .key(2)))
        XCTAssertNotEqual(Synth.render(.clickyBlue, .key(1)), Synth.render(.clickyBlue, .key(2)))
        XCTAssertEqual(Synth.render(.softThock, .key(5)), Synth.render(.softThock, .key(1)), "variants wrap around")
    }

    func testSpecialKeysSoundDifferent() {
        for pack in BuiltInPack.allCases {
            let key = Synth.render(pack, .key(0))
            XCTAssertNotEqual(key, Synth.render(pack, .space), pack.rawValue)
            XCTAssertNotEqual(key, Synth.render(pack, .returnKey), pack.rawValue)
            XCTAssertNotEqual(key, Synth.render(pack, .backspace), pack.rawValue)
        }
    }

    func testTypewriterReturnHasABell() {
        // The bell rings on after the ratchet: there is still sound half a second in.
        let s = Synth.render(.typewriter, .returnKey)
        let at = Int(0.6 * Synth.sampleRate)
        let tail = Array(s[at..<min(s.count, at + 2000)])
        XCTAssertGreaterThan(AudioMath.peak(tail), 0.05)
    }

    func testChimes() {
        let on = Synth.powerOnChime()
        XCTAssertTrue(on.allSatisfy { $0.isFinite })
        XCTAssertLessThanOrEqual(Double(on.count) / Synth.sampleRate, 1.5)
        XCTAssertEqual(AudioMath.peak(on), 0.8, accuracy: 0.01)
        XCTAssertFalse(Synth.powerOffChime().isEmpty)
    }
}

final class AudioMathTests: XCTestCase {
    func testResample() {
        let s = (0..<480).map { Float($0) / 480 }
        let r = AudioMath.resample(s, from: 48_000, to: 44_100)
        XCTAssertEqual(r.count, 441)
        XCTAssertEqual(r.first ?? -1, 0, accuracy: 0.0001)
        XCTAssertEqual(AudioMath.resample(s, from: 44_100, to: 44_100), s)
        XCTAssertEqual(AudioMath.resample([0, 1], from: 22_050, to: 44_100).count, 4)
    }

    func testStereoAndTrim() {
        XCTAssertEqual(AudioMath.toStereo([[1, 2]]), [[1, 2], [1, 2]])
        XCTAssertEqual(AudioMath.toStereo([[1], [2], [3]]), [[1], [2]])
        let ch: [[Float]] = [Array(repeating: 0.5, count: 1000)]
        XCTAssertEqual(AudioMath.trim(ch, sampleRate: 1000, start: 0.25, end: 0.5)[0].count, 250)
        XCTAssertEqual(AudioMath.trim(ch, sampleRate: 1000, start: nil, end: nil)[0].count, 1000)
        XCTAssertEqual(AudioMath.trim(ch, sampleRate: 1000, start: 5, end: 9)[0].count, 1000, "a trim past the end is ignored")
    }

    func testNormalisationEvensOutLoudness() {
        let quiet: [[Float]] = [(0..<1000).map { i in Float(sin(Double(i) * 0.1)) * 0.02 }]
        let loud: [[Float]] = [(0..<1000).map { i in Float(sin(Double(i) * 0.1)) * 0.9 }]
        let gq = AudioMath.loudnessGain(channels: quiet)
        let gl = AudioMath.loudnessGain(channels: loud)
        XCTAssertGreaterThan(gq, 1)
        XCTAssertLessThan(gl, 1)
        XCTAssertLessThanOrEqual(AudioMath.peak(of: loud) * gl, 0.951, "never pushed into clipping")
        XCTAssertEqual(AudioMath.loudnessGain(channels: [[0, 0, 0]]), 1, "silence is left alone")
    }

    func testPrepare() throws {
        let mono: [[Float]] = [(0..<22_050).map { i in Float(sin(Double(i) * 0.05)) * 0.5 }]
        let p = try XCTUnwrap(AudioMath.prepare(channels: mono, sampleRate: 22_050, trimStart: 0.5, trimEnd: nil,
                                                userGain: 0.5, normalize: false))
        XCTAssertEqual(p.sampleRate, 44_100)
        XCTAssertEqual(p.duration, 0.5, accuracy: 0.001)
        XCTAssertEqual(p.left, p.right)
        XCTAssertEqual(p.gain, 0.5, accuracy: 0.0001)
        XCTAssertNil(AudioMath.prepare(channels: [[]], sampleRate: 44_100, normalize: true))
        let long: [[Float]] = [Array(repeating: 0.1, count: 8000 * 61)]
        let capped = try XCTUnwrap(AudioMath.prepare(channels: long, sampleRate: 8000, normalize: true))
        XCTAssertEqual(capped.duration, AudioMath.maxSeconds, accuracy: 0.01)
    }

    func testWavEncoder() {
        let wav = WavEncoder.encode(mono: [0, 1, -1, 2], sampleRate: 8000)
        XCTAssertEqual(wav.count, 44 + 8)
        XCTAssertEqual(AudioFormat.detect(bytes: wav, mime: nil), .wav)
        XCTAssertEqual(Array(wav[44..<46]), [0, 0])
        XCTAssertEqual(Array(wav[46..<48]), [0xFF, 0x7F])
    }

    func testFormatDetection() {
        func bytes(_ s: String, pad: Int = 12) -> Data { Data(s.utf8) + Data(repeating: 0, count: pad) }
        XCTAssertEqual(AudioFormat.detect(bytes: bytes("ID3"), mime: nil), .mp3)
        XCTAssertEqual(AudioFormat.detect(bytes: Data([0xFF, 0xFB, 0x90, 0x00]), mime: nil), .mp3)
        XCTAssertEqual(AudioFormat.detect(bytes: Data([0xFF, 0xF1, 0x50, 0x80]), mime: nil), .aac)
        XCTAssertEqual(AudioFormat.detect(bytes: Data([0, 0, 0, 0x20]) + bytes("ftypM4A "), mime: nil), .m4a)
        XCTAssertEqual(AudioFormat.detect(bytes: bytes("FORM\0\0\0\0AIFF"), mime: nil), .aiff)
        XCTAssertEqual(AudioFormat.detect(bytes: bytes("caff"), mime: nil), .caf)
        XCTAssertEqual(AudioFormat.detect(bytes: bytes("OggS"), mime: "audio/ogg"), .ogg)
        XCTAssertEqual(AudioFormat.detect(bytes: Data([0x1A, 0x45, 0xDF, 0xA3]), mime: "audio/mpeg"), .webm, "bytes beat the label")
        XCTAssertEqual(AudioFormat.detect(bytes: Data([1, 2, 3]), mime: "audio/mp4; codecs=mp4a.40.2"), .m4a)
        XCTAssertEqual(AudioFormat.detect(bytes: Data(), mime: "audio/x-unknown"), .unknown)
        XCTAssertFalse(AudioFormat.webm.isPlayableOnMac)
        XCTAssertTrue(AudioFormat.isAddable(fileExtension: "MP3"))
        XCTAssertTrue(AudioFormat.isAddable(fileExtension: "caf"))
        XCTAssertFalse(AudioFormat.isAddable(fileExtension: "txt"))
    }
}

final class KeyTests: XCTestCase {
    func testKeysFromEvents() {
        XCTAssertEqual(KeyID.from(keyCode: 49, characters: " "), .space)
        XCTAssertEqual(KeyID.from(keyCode: 36, characters: "\r"), .returnKey)
        XCTAssertEqual(KeyID.from(keyCode: 76, characters: "\u{3}"), .returnKey)
        XCTAssertEqual(KeyID.from(keyCode: 51, characters: "\u{7F}"), .backspace)
        XCTAssertEqual(KeyID.from(keyCode: 0, characters: "a"), KeyID("a"))
        XCTAssertEqual(KeyID.from(keyCode: 0, characters: "A"), KeyID("a"), "Shift doesn't change the key")
        XCTAssertEqual(KeyID.from(keyCode: 18, characters: "!"), KeyID("!"))
        XCTAssertEqual(KeyID.from(keyCode: 122, characters: "\u{F704}"), KeyID("code-122"), "F1")
        XCTAssertEqual(KeyID.from(keyCode: 0, characters: nil), KeyID("code-0"))
        XCTAssertTrue(KeyID.space.isSpecial)
        XCTAssertFalse(KeyID("a").isSpecial)
    }

    func testLabsKeys() {
        XCTAssertEqual(KeyID.fromLabs("Q"), KeyID("q"))
        XCTAssertEqual(KeyID.fromLabs(" "), .space)
        XCTAssertNil(KeyID.fromLabs("ab"))
        XCTAssertNil(KeyID.fromLabs(""))
    }

    func testNames() {
        XCTAssertEqual(KeyID.space.displayName, "Space")
        XCTAssertEqual(KeyID("k").displayName, "K")
        XCTAssertEqual(KeyID("code-99").displayName, "Key 99")
        XCTAssertEqual(Set(KeyID.assignable).count, KeyID.assignable.count)
        XCTAssertTrue(KeyID.assignable.contains(.returnKey))
    }

    func testShortcuts() {
        let s = Shortcut.defaultToggle
        XCTAssertTrue(s.isValid)
        XCTAssertTrue(s.matches(keyCode: 40, modifiers: [.control, .option]))
        XCTAssertFalse(s.matches(keyCode: 40, modifiers: [.control]))
        XCTAssertFalse(s.matches(keyCode: 41, modifiers: [.control, .option]))
        XCTAssertFalse(Shortcut(keyCode: 0, modifiers: [.shift]).isValid, "Shift+letter is just typing")
        XCTAssertEqual(Shortcut(keyCode: 0x31, modifiers: [.command, .shift, .control]).displayString, "⌃⇧⌘Space")
        XCTAssertEqual(KeyNames.name(forKeyCode: 200), "Key 200")
    }
}
