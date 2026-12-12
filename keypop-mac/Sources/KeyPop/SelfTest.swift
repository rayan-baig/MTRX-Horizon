#if os(macOS)
import AVFoundation
import CoreGraphics
import KeyPopCore

/// `KeyPop --self-test`: checks the parts that need the real Mac frameworks
/// (decoding audio files, building audio buffers, importing a Labs pack)
/// without opening windows or playing sound. Used by the build workflow.
enum SelfTest {
    static func run() -> Int32 {
        var failures = 0
        func check(_ ok: Bool, _ what: String) {
            print((ok ? "ok    " : "FAIL  ") + what)
            if !ok { failures += 1 }
        }

        // 1. Every built-in sound renders and becomes an audio buffer.
        let engine = SoundEngine()
        engine.renderBuiltInsIfNeeded()
        check(engine.builtInSoundCount == BuiltInPack.allCases.count * BuiltInVariant.all.count,
              "built-in sounds: \(engine.builtInSoundCount) buffers")
        let chime = Synth.powerOnChime()
        check(engine.makeSound(left: chime, right: chime, gain: 1) != nil, "power-on chime buffer")

        // 2. Audio files decode: WAV (written here), and M4A/CAF encoded by macOS.
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("keypop-selftest-\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: dir) }
        let step = 2 * Double.pi * 440 / 22_050
        let tone: [Float] = (0..<22_050).map { i in Float(sin(Double(i) * step) * 0.5) }
        let wav = WavEncoder.encode(mono: tone, sampleRate: 22_050)
        let wavURL = dir.appendingPathComponent("tone.wav")
        try? wav.write(to: wavURL)
        let wavJob = SoundJob(id: "wav", url: wavURL, trimStart: nil, trimEnd: nil, gain: 1)
        if let p = AudioDecoding.prepare(wavJob, normalize: true) {
            check(abs(p.duration - 1.0) < 0.02, "WAV decodes and resamples to 44.1 kHz (\(String(format: "%.3f", p.duration)) s)")
            check(engine.makeSound(left: p.left, right: p.right, gain: p.gain) != nil, "WAV becomes a buffer")
        } else {
            check(false, "WAV decodes")
        }
        for (ext, formatID) in [("m4a", kAudioFormatMPEG4AAC), ("caf", kAudioFormatLinearPCM)] {
            let url = dir.appendingPathComponent("tone.\(ext)")
            let wrote = writeTone(tone, sampleRate: 22_050, to: url, formatID: formatID)
            let decoded = wrote ? AudioDecoding.prepare(SoundJob(id: ext, url: url, trimStart: 0.1, trimEnd: 0.6, gain: 1),
                                                        normalize: false) : nil
            check(decoded.map { abs($0.duration - 0.5) < 0.06 } ?? false, "\(ext.uppercased()) encodes, decodes and trims")
        }

        // 3. A Labs pack (as .tlpack JSON and inside a Labs HTML file) imports.
        let pack: [String: Any] = [
            "app": "thyonix-labs", "kind": "tlpack", "version": 1, "name": "Self-test",
            "packs": [["id": "mine", "name": "Mine", "pads": [["id": "beep", "label": "Beep", "key": "b"]]]],
            "sounds": [["packId": "mine", "padId": "beep", "mime": "audio/wav", "data": wav.base64EncodedString()]],
        ]
        if let json = try? JSONSerialization.data(withJSONObject: pack) {
            let tlpack = try? LabsImporter.parse(json)
            check(tlpack?.items.first?.key == KeyID("b"), "tlpack import puts the sound on its key")
            let jsonText = String(decoding: json, as: UTF8.self).replacingOccurrences(of: "<", with: "\\u003c")
            let html = "<!doctype html><html><head><meta charset=\"utf-8\">\n    <script type=\"application/json\" id=\"labs-baked-pack\">\(jsonText)</script></head><body></body></html>"
            let fromHTML = try? LabsImporter.parse(Data(html.utf8))
            check(fromHTML?.items.count == 1, "Labs HTML import finds the baked pack")
            if let item = fromHTML?.items.first {
                let url = dir.appendingPathComponent("imported.\(item.format.fileExtension)")
                try? item.audio.write(to: url)
                check(AudioDecoding.prepare(SoundJob(id: "i", url: url, trimStart: nil, trimEnd: nil, gain: 1),
                                            normalize: true) != nil, "imported sound decodes")
            }
        } else {
            check(false, "build the test pack")
        }

        // 4. Settings survive a save and load through UserDefaults, and 1.0
        //    and 1.1 settings on the memes mix move to "One meme on every key" once.
        if let suite = UserDefaults(suiteName: "com.thyonix.keypop.selftest") {
            var s = Settings()
            s.mode = .clickAndMemes
            s.volume = 0.3
            s.save(to: suite)
            check(Settings.load(from: suite) == s, "settings save and load")
            let old = #"{"enabled":true,"mode":"per-key","volume":0.5}"#
            suite.set(Data(old.utf8), forKey: Settings.storageKey)
            let migrated = Settings.load(from: suite)
            check(migrated.mode == .oneSound && migrated.pickFirstSound && migrated.enabled && migrated.volume == 0.5,
                  "1.0 settings switch to One meme on every key")
            let from11 = #"{"schema":2,"enabled":true,"mode":"memes","volume":0.6}"#
            suite.set(Data(from11.utf8), forKey: Settings.storageKey)
            var moved = Settings.load(from: suite)
            moved.settleOneSound(soundIDs: ["first", "second"])
            check(moved.mode == .oneSound && moved.oneSound == .user("first") && !moved.pickFirstSound && moved.schema == 3,
                  "1.1 settings on the memes mix switch to their first meme on every key")
            moved.save(to: suite)
            check(Settings.load(from: suite) == moved, "the switch happens once")
            suite.removePersistentDomain(forName: "com.thyonix.keypop.selftest")
        }

        // 5. The memes mix and one meme on every key, with a synthetic Labs
        //    file found in a folder.
        memesSelfTest(dir: dir, wav: wav, check: check)

        print(failures == 0 ? "KeyPop self-test passed" : "KeyPop self-test: \(failures) failed")
        return failures == 0 ? 0 : 1
    }

    /// A synthetic Quasar Labs pack (generated tones only) baked into a
    /// "Quasar Labs - My Sounds.html", found by the folder scan, imported and
    /// mapped onto every typing key.
    private static func memesSelfTest(dir: URL, wav: Data, check: (Bool, String) -> Void) {
        let keys = ["q", "w", "e", "r"]
        var pads: [[String: Any]] = keys.map { ["id": "pad-\($0)", "label": "Tone \($0)", "key": $0] }
        pads.append(["id": "pad-nokey", "label": "Tone no key"])
        let sounds: [[String: Any]] = pads.map {
            ["packId": "mine", "padId": $0["id"] as? String ?? "", "mime": "audio/wav", "data": wav.base64EncodedString()]
        }
        let pack: [String: Any] = [
            "app": "thyonix-labs", "kind": "tlpack", "version": 1, "name": "Self-test memes", "defaultPackId": "mine",
            "packs": [["id": "mine", "name": "Mine", "pads": pads]],
            "sounds": sounds,
        ]
        guard let json = try? JSONSerialization.data(withJSONObject: pack) else {
            check(false, "build the memes test pack")
            return
        }
        let folder = dir.appendingPathComponent("Downloads", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let jsonText = String(decoding: json, as: UTF8.self).replacingOccurrences(of: "<", with: "\\u003c")
        let html = "<!doctype html><html><head><meta charset=\"utf-8\">\n    <script type=\"application/json\" id=\"labs-baked-pack\">\(jsonText)</script></head><body></body></html>"
        try? Data(html.utf8).write(to: folder.appendingPathComponent("Quasar Labs - My Sounds (1).html"))
        try? Data("<!doctype html><html><body>notes</body></html>".utf8).write(to: folder.appendingPathComponent("qor-quasar-notes.html"))
        try? Data("<!doctype html><html><body>homework</body></html>".utf8).write(to: folder.appendingPathComponent("homework.html"))

        guard let found = LabsFinder.findNew(in: [folder], imported: []) else {
            check(false, "the folder scan finds the Quasar Labs file")
            return
        }
        check(found.url.lastPathComponent == "Quasar Labs - My Sounds (1).html" && found.result.items.count == 5,
              "the folder scan finds the Quasar Labs file (\(found.result.items.count) sounds)")
        let origins = Set(found.result.items.map { $0.origin })
        check(LabsFinder.findNew(in: [folder], imported: origins) == nil, "sounds already added are not offered again")
        // The file's older name is still found.
        let oldFolder = dir.appendingPathComponent("Older Downloads", isDirectory: true)
        try? FileManager.default.createDirectory(at: oldFolder, withIntermediateDirectories: true)
        try? Data(html.utf8).write(to: oldFolder.appendingPathComponent("Thyonix Labs - My Sounds.html"))
        check(LabsFinder.findNew(in: [oldFolder], imported: [])?.url.lastPathComponent == "Thyonix Labs - My Sounds.html",
              "the older Thyonix Labs file name is found too")

        let library = found.result.items.enumerated().map { i, item in
            UserSound(id: "sound-\(i)", name: item.label, fileName: "\(i).wav", key: item.key, labs: item.origin)
        }
        let map = MemeMap(sounds: library)
        check(MemeMap.typingKeys.allSatisfy { map.soundID(for: $0) != nil },
              "every typing key plays a sound (\(MemeMap.typingKeys.count) keys)")
        check(keys.allSatisfy { k in map.soundID(for: KeyID(k)) == library.first { $0.key == KeyID(k) }?.id },
              "imported keys keep their sounds")
        check(MemeMap(sounds: library) == map, "the meme map is the same every time")
        var picker = SoundPicker()
        var rng = SystemRandomNumberGenerator()
        var settings = Settings()
        settings.mode = .memes
        let z = picker.choose(key: KeyID("z"), settings: settings, sounds: library, using: &rng)
        let zAgain = picker.choose(key: KeyID("z"), settings: settings, sounds: library, using: &rng)
        var zIsYours = false
        if case .user = z { zIsYours = true }
        check(zIsYours && z == zAgain, "memes mode plays your sound for z, the same one each time")
        check(picker.choose(key: KeyID("z"), settings: settings, sounds: [], using: &rng) == .silent,
              "memes mode with no sounds stays quiet")

        // One meme on every key: the picked meme plays for every key, even
        // keys with a sound of their own; if it goes, the first sound plays.
        var oneMeme = Settings()
        oneMeme.chooseMeme(id: library[2].id)
        let everyKey = MemeMap.typingKeys + [KeyID("q"), .space, .returnKey]
        check(everyKey.allSatisfy { picker.choose(key: $0, settings: oneMeme, sounds: library, using: &rng) == .user(library[2].id) },
              "one meme plays on every key (\(everyKey.count) keys)")
        oneMeme.forgetUserSound(id: library[2].id, remaining: library.map { $0.id })
        check(oneMeme.oneSound == .user(library[0].id), "a removed meme falls back to the first sound")
        oneMeme.settleOneSound(soundIDs: [])
        check(picker.choose(key: KeyID("a"), settings: oneMeme, sounds: [], using: &rng) == .builtIn(oneMeme.builtInPack, .key(0)),
              "no sounds left: the built-in click")

        // The imported tones decode into buffers.
        if let item = found.result.items.first {
            let url = dir.appendingPathComponent("meme.\(item.format.fileExtension)")
            try? item.audio.write(to: url)
            check(AudioDecoding.prepare(SoundJob(id: "m", url: url, trimStart: nil, trimEnd: nil, gain: 1),
                                        normalize: true) != nil, "a found sound decodes")
        }
        print("info  Input Monitoring allowed for this process: \(CGPreflightListenEventAccess())")
    }

    private static func writeTone(_ samples: [Float], sampleRate: Double, to url: URL, formatID: AudioFormatID) -> Bool {
        var settings: [String: Any] = [
            AVFormatIDKey: formatID,
            AVSampleRateKey: sampleRate,
            AVNumberOfChannelsKey: 1,
        ]
        if formatID == kAudioFormatLinearPCM {
            settings[AVLinearPCMBitDepthKey] = 16
            settings[AVLinearPCMIsFloatKey] = false
            settings[AVLinearPCMIsBigEndianKey] = false
        }
        do {
            let file = try AVAudioFile(forWriting: url, settings: settings)
            guard let buffer = AVAudioPCMBuffer(pcmFormat: file.processingFormat,
                                                frameCapacity: AVAudioFrameCount(samples.count)),
                  let data = buffer.floatChannelData else { return false }
            buffer.frameLength = AVAudioFrameCount(samples.count)
            for i in 0..<samples.count { data[0][i] = samples[i] }
            try file.write(from: buffer)
            return true // the file is finished when `file` goes away at the end of this scope
        } catch {
            return false
        }
    }
}
#endif
