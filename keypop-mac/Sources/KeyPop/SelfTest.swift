#if os(macOS)
import AVFoundation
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

        // 4. Settings survive a save and load through UserDefaults.
        if let suite = UserDefaults(suiteName: "com.thyonix.keypop.selftest") {
            var s = Settings()
            s.mode = .clickAndMemes
            s.volume = 0.3
            s.save(to: suite)
            check(Settings.load(from: suite) == s, "settings save and load")
            suite.removePersistentDomain(forName: "com.thyonix.keypop.selftest")
        }

        print(failures == 0 ? "KeyPop self-test passed" : "KeyPop self-test: \(failures) failed")
        return failures == 0 ? 0 : 1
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
