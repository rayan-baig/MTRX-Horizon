import Foundation

/// Every built-in sound, made from scratch with a little maths: decaying
/// tones, filtered noise and simple resonators. No recordings are used.
public enum Synth {
    public static let sampleRate = AudioMath.engineSampleRate

    /// How loud each pack peaks. Square waves and pure tones sound louder
    /// than clicks at the same peak, so they peak lower.
    public static func peakLevel(_ pack: BuiltInPack) -> Float {
        switch pack {
        case .softThock, .clickyBlue, .typewriter: return 0.85
        case .bubblePop: return 0.7
        case .retro8bit: return 0.45
        }
    }

    /// One sound of a built-in pack, mono, peaking at `peakLevel(pack)`.
    public static func render(_ pack: BuiltInPack, _ variant: BuiltInVariant, sampleRate: Double = AudioMath.engineSampleRate) -> [Float] {
        let c: Canvas
        switch pack {
        case .softThock: c = softThock(variant, sampleRate)
        case .clickyBlue: c = clickyBlue(variant, sampleRate)
        case .typewriter: c = typewriter(variant, sampleRate)
        case .bubblePop: c = bubblePop(variant, sampleRate)
        case .retro8bit: c = retro8bit(variant, sampleRate)
        }
        return c.finished(peak: peakLevel(pack))
    }

    /// The "KeyPop is on" chime: three bright, soft notes going up.
    public static func powerOnChime(sampleRate: Double = AudioMath.engineSampleRate) -> [Float] {
        var c = Canvas(seconds: 1.15, sampleRate: sampleRate)
        let notes: [Double] = [1046.50, 1318.51, 1567.98] // C6, E6, G6
        for (i, f) in notes.enumerated() {
            let t = Double(i) * 0.085
            let last = i == notes.count - 1
            c.tone(at: t, freq: f, amp: 0.34, attack: 0.004, decay: last ? 0.38 : 0.22)
            c.tone(at: t, freq: f * 2, amp: 0.07, attack: 0.004, decay: last ? 0.16 : 0.1)
            c.tone(at: t, freq: f * 3.01, amp: 0.025, attack: 0.002, decay: 0.05)
        }
        // A soft sparkle on top of the last note.
        c.tone(at: 0.17, freq: 3135.96, amp: 0.05, attack: 0.01, decay: 0.12)
        return c.finished(peak: 0.8)
    }

    /// The "KeyPop is off" sound: two soft notes going down.
    public static func powerOffChime(sampleRate: Double = AudioMath.engineSampleRate) -> [Float] {
        var c = Canvas(seconds: 0.6, sampleRate: sampleRate)
        c.tone(at: 0, freq: 1318.51, amp: 0.3, attack: 0.004, decay: 0.12)
        c.tone(at: 0.09, freq: 987.77, amp: 0.3, attack: 0.004, decay: 0.2)
        return c.finished(peak: 0.6)
    }

    private static func keyIndex(_ v: BuiltInVariant) -> Int? {
        if case .key(let i) = v { return ((i % BuiltInVariant.keyVariantCount) + BuiltInVariant.keyVariantCount) % BuiltInVariant.keyVariantCount }
        return nil
    }

    private static func seed(_ pack: BuiltInPack, _ v: BuiltInVariant) -> UInt32 {
        let p = UInt32(BuiltInPack.allCases.firstIndex(of: pack) ?? 0)
        let k: UInt32
        switch v {
        case .key: k = UInt32(keyIndex(v) ?? 0)
        case .space: k = 10
        case .returnKey: k = 11
        case .backspace: k = 12
        }
        return 0x9E37_79B9 &* (p &+ 1) &+ k &* 7919 &+ 17
    }

    // MARK: Soft Thock: a deep, rounded "thock".

    static func softThock(_ v: BuiltInVariant, _ sr: Double) -> Canvas {
        let s = seed(.softThock, v)
        switch v {
        case .key:
            let base = [190.0, 176.0, 204.0, 184.0][keyIndex(v) ?? 0]
            var c = Canvas(seconds: 0.18, sampleRate: sr)
            c.tone(at: 0, freq: base * 1.7, endFreq: base, glide: 0.012, amp: 0.9, attack: 0.0015, decay: 0.035)
            c.tone(at: 0, freq: base * 2.6, amp: 0.14, attack: 0.001, decay: 0.014)
            c.noise(at: 0, amp: 0.32, attack: 0.0003, decay: 0.006, lowpass: 2600, seed: s)
            return c
        case .space:
            var c = Canvas(seconds: 0.26, sampleRate: sr)
            c.tone(at: 0, freq: 220, endFreq: 128, glide: 0.016, amp: 0.95, attack: 0.002, decay: 0.06)
            c.noise(at: 0, amp: 0.36, attack: 0.0005, decay: 0.012, lowpass: 1500, seed: s)
            c.resonantNoise(at: 0.004, center: 700, q: 2.5, amp: 0.25, decay: 0.03, seed: s &+ 1)
            return c
        case .returnKey:
            var c = Canvas(seconds: 0.24, sampleRate: sr)
            c.tone(at: 0, freq: 260, endFreq: 150, glide: 0.014, amp: 0.95, attack: 0.0015, decay: 0.05)
            c.noise(at: 0, amp: 0.38, attack: 0.0003, decay: 0.008, lowpass: 2200, seed: s)
            c.resonantNoise(at: 0.006, center: 900, q: 3, amp: 0.18, decay: 0.022, seed: s &+ 1)
            return c
        case .backspace:
            var c = Canvas(seconds: 0.14, sampleRate: sr)
            c.tone(at: 0, freq: 400, endFreq: 240, glide: 0.01, amp: 0.85, attack: 0.0012, decay: 0.026)
            c.noise(at: 0, amp: 0.3, attack: 0.0003, decay: 0.005, lowpass: 3200, seed: s)
            return c
        }
    }

    // MARK: Clicky Blue: a crisp click-clack, like a clicky switch.

    static func clickyBlue(_ v: BuiltInVariant, _ sr: Double) -> Canvas {
        let s = seed(.clickyBlue, v)
        var c = Canvas(seconds: 0.16, sampleRate: sr)
        var center = 3600.0
        var bodyFreq = 300.0
        var releaseAt = 0.045
        switch v {
        case .key: center = [3600.0, 3300.0, 3900.0, 3450.0][keyIndex(v) ?? 0]
        case .space: center = 2200; bodyFreq = 170; releaseAt = 0.06
        case .returnKey: center = 3000; bodyFreq = 240; releaseAt = 0.058
        case .backspace: center = 4300; bodyFreq = 340; releaseAt = 0.038
        }
        c.noise(at: 0, amp: 0.5, attack: 0.0002, decay: 0.0018, highpass: 2000, seed: s)
        c.resonantNoise(at: 0, center: center, q: 6, amp: 0.95, decay: 0.008, seed: s &+ 1)
        c.tone(at: 0, freq: center * 1.45, amp: 0.1, attack: 0.0005, decay: 0.01)
        c.tone(at: 0, freq: bodyFreq * 1.3, endFreq: bodyFreq, glide: 0.01, amp: 0.3, attack: 0.001, decay: 0.02)
        if v == .returnKey {
            c.resonantNoise(at: 0.018, center: center * 1.1, q: 5, amp: 0.6, decay: 0.006, seed: s &+ 2)
        }
        if v == .space {
            c.resonantNoise(at: 0.003, center: 1400, q: 2, amp: 0.22, decay: 0.03, seed: s &+ 3)
        }
        c.resonantNoise(at: releaseAt, center: center * 0.82, q: 5, amp: 0.45, decay: 0.006, seed: s &+ 4)
        return c
    }

    // MARK: Typewriter: a metal strike, and a carriage return with a bell.

    static func typewriter(_ v: BuiltInVariant, _ sr: Double) -> Canvas {
        let s = seed(.typewriter, v)
        switch v {
        case .key, .backspace:
            let light = v == .backspace
            let center = light ? 2500.0 : [1900.0, 2200.0, 1750.0, 2050.0][keyIndex(v) ?? 0]
            var c = Canvas(seconds: 0.2, sampleRate: sr)
            c.resonantNoise(at: 0, center: center, q: 2.5, amp: light ? 0.6 : 0.85, decay: 0.012, seed: s)
            c.tone(at: 0, freq: 150, endFreq: 95, glide: 0.01, amp: light ? 0.3 : 0.5, attack: 0.001, decay: 0.025)
            c.tone(at: 0.001, freq: light ? 2900 : 2350, amp: 0.12, attack: 0.0005, decay: 0.05)
            c.tone(at: 0.001, freq: light ? 4400 : 3710, amp: 0.07, attack: 0.0005, decay: 0.035)
            c.noise(at: 0.002, amp: 0.3, attack: 0.0005, decay: 0.02, lowpass: 420, seed: s &+ 1)
            return c
        case .space:
            var c = Canvas(seconds: 0.22, sampleRate: sr)
            c.tone(at: 0, freq: 140, endFreq: 105, glide: 0.012, amp: 0.6, attack: 0.0015, decay: 0.04)
            c.noise(at: 0, amp: 0.4, attack: 0.0005, decay: 0.03, lowpass: 800, seed: s)
            c.resonantNoise(at: 0.002, center: 900, q: 2, amp: 0.3, decay: 0.02, seed: s &+ 1)
            return c
        case .returnKey:
            var c = Canvas(seconds: 1.3, sampleRate: sr)
            // The carriage ratchet: a run of small clicks.
            for i in 0..<10 {
                let t = Double(i) * 0.022
                c.resonantNoise(at: t, center: 2600 + Double(i % 3) * 180, q: 4, amp: 0.34, decay: 0.004, seed: s &+ UInt32(i))
            }
            // The carriage hits the stop...
            c.tone(at: 0.24, freq: 140, endFreq: 100, glide: 0.012, amp: 0.6, attack: 0.001, decay: 0.05)
            c.noise(at: 0.24, amp: 0.35, attack: 0.0005, decay: 0.02, lowpass: 900, seed: s &+ 20)
            // ...and the bell rings (inharmonic partials, like a small metal bell).
            let bell = 1760.0
            c.tone(at: 0.25, freq: bell, amp: 0.36, attack: 0.001, decay: 0.45)
            c.tone(at: 0.25, freq: bell + 3, amp: 0.1, attack: 0.001, decay: 0.45)
            c.tone(at: 0.25, freq: bell * 2.76, amp: 0.12, attack: 0.001, decay: 0.25)
            c.tone(at: 0.25, freq: bell * 5.40, amp: 0.05, attack: 0.001, decay: 0.12)
            return c
        }
    }

    // MARK: Bubble Pop: little bubbles that pop up in pitch.

    static func bubblePop(_ v: BuiltInVariant, _ sr: Double) -> Canvas {
        let s = seed(.bubblePop, v)
        switch v {
        case .key:
            let f0 = [380.0, 440.0, 500.0, 330.0][keyIndex(v) ?? 0]
            var c = Canvas(seconds: 0.14, sampleRate: sr)
            c.tone(at: 0, freq: f0, endFreq: f0 * 2.6, glide: 0.015, amp: 0.9, attack: 0.002, decay: 0.03)
            c.noise(at: 0, amp: 0.08, attack: 0.0002, decay: 0.002, highpass: 3000, seed: s)
            return c
        case .space:
            var c = Canvas(seconds: 0.2, sampleRate: sr)
            c.tone(at: 0, freq: 240, endFreq: 640, glide: 0.025, amp: 0.95, attack: 0.003, decay: 0.05)
            return c
        case .returnKey:
            var c = Canvas(seconds: 0.26, sampleRate: sr)
            c.tone(at: 0, freq: 300, endFreq: 780, glide: 0.018, amp: 0.9, attack: 0.002, decay: 0.035)
            c.tone(at: 0.07, freq: 420, endFreq: 1090, glide: 0.016, amp: 0.85, attack: 0.002, decay: 0.035)
            return c
        case .backspace:
            var c = Canvas(seconds: 0.14, sampleRate: sr)
            c.tone(at: 0, freq: 900, endFreq: 340, glide: 0.02, amp: 0.85, attack: 0.002, decay: 0.03)
            return c
        }
    }

    // MARK: Retro 8-bit: square-wave blips, like an old game console.

    static func retro8bit(_ v: BuiltInVariant, _ sr: Double) -> Canvas {
        let s = seed(.retro8bit, v)
        switch v {
        case .key:
            let note = [1046.50, 1174.66, 1318.51, 1567.98][keyIndex(v) ?? 0] // C6 D6 E6 G6
            var c = Canvas(seconds: 0.07, sampleRate: sr)
            c.tone(at: 0, freq: note, amp: 0.35, attack: 0.0008, decay: 0.08, length: 0.05, wave: .square)
            return c
        case .space:
            var c = Canvas(seconds: 0.08, sampleRate: sr)
            c.noise(at: 0, amp: 0.4, attack: 0.0005, decay: 0.03, holdSamples: Int(sr / 9000), seed: s)
            return c
        case .returnKey:
            var c = Canvas(seconds: 0.26, sampleRate: sr)
            let notes = [1046.50, 1318.51, 1567.98, 2093.00] // C6 E6 G6 C7: a "coin"
            for (i, f) in notes.enumerated() {
                let last = i == notes.count - 1
                c.tone(at: Double(i) * 0.035, freq: f, amp: 0.3, attack: 0.0008, decay: last ? 0.09 : 0.2,
                       length: last ? 0.12 : 0.035, wave: .square)
            }
            return c
        case .backspace:
            var c = Canvas(seconds: 0.1, sampleRate: sr)
            c.tone(at: 0, freq: 900, endFreq: 300, glide: 0.03, amp: 0.3, attack: 0.0008, decay: 0.06, length: 0.08, wave: .square)
            return c
        }
    }
}

/// A mono buffer that sounds are drawn onto.
struct Canvas {
    enum Wave { case sine, square }

    let sampleRate: Double
    var samples: [Float]

    init(seconds: Double, sampleRate: Double) {
        self.sampleRate = sampleRate
        samples = [Float](repeating: 0, count: max(16, Int(seconds * sampleRate)))
    }

    func finished(peak: Float) -> [Float] {
        var out = samples
        for i in out.indices where !out[i].isFinite { out[i] = 0 }
        AudioMath.fadeEdges(&out, sampleRate: sampleRate)
        AudioMath.normalizePeak(&out, to: peak)
        return out
    }

    private func range(at t0: Double, length: Double) -> Range<Int> {
        let start = min(max(0, Int(t0 * sampleRate)), samples.count)
        let end = min(samples.count, start + max(0, Int(length * sampleRate)))
        return start..<end
    }

    private static func envelope(_ t: Double, attack: Double, decay: Double) -> Double {
        if t < attack { return attack > 0 ? t / attack : 1 }
        return exp(-(t - attack) / max(decay, 0.0001))
    }

    /// A tone that fades out, optionally gliding from `freq` towards `endFreq`.
    mutating func tone(at t0: Double, freq: Double, endFreq: Double? = nil, glide: Double = 0.02, amp: Float,
                       attack: Double, decay: Double, length: Double? = nil, wave: Wave = .sine) {
        let r = range(at: t0, length: length ?? (attack + decay * 7))
        var phase = 0.0
        let twoPi = 2 * Double.pi
        for i in r {
            let t = Double(i - r.lowerBound) / sampleRate
            var f = freq
            if let target = endFreq { f = target + (freq - target) * exp(-t / max(glide, 0.0001)) }
            phase += twoPi * f / sampleRate
            if phase > twoPi { phase -= twoPi }
            let osc: Double
            switch wave {
            case .sine: osc = sin(phase)
            case .square: osc = phase < twoPi * 0.25 ? 1 : -0.6 // 25% duty, a bit softer below
            }
            samples[i] += amp * Float(osc * Canvas.envelope(t, attack: attack, decay: decay))
        }
    }

    /// A burst of noise, optionally low-passed or high-passed, or held in
    /// steps (`holdSamples`) for a crunchy 8-bit sound.
    mutating func noise(at t0: Double, amp: Float, attack: Double, decay: Double, lowpass: Double? = nil,
                        highpass: Double? = nil, holdSamples: Int = 1, seed: UInt32) {
        let r = range(at: t0, length: attack + decay * 7)
        var rng = NoiseSource(seed: seed)
        var lp: Double = 0
        var hpState: Double = 0
        let lpA = lowpass.map { 1 - exp(-2 * Double.pi * $0 / sampleRate) }
        let hpA = highpass.map { 1 - exp(-2 * Double.pi * $0 / sampleRate) }
        var held: Double = 0
        let hold = max(1, holdSamples)
        for i in r {
            let n = i - r.lowerBound
            if n % hold == 0 { held = Double(rng.next()) }
            var x = held
            if let a = lpA { lp += a * (x - lp); x = lp }
            if let a = hpA { hpState += a * (x - hpState); x -= hpState }
            let t = Double(n) / sampleRate
            samples[i] += amp * Float(x * Canvas.envelope(t, attack: attack, decay: decay))
        }
    }

    /// Noise through a ringing band-pass filter: clicks, clacks and ticks.
    mutating func resonantNoise(at t0: Double, center: Double, q: Double, amp: Float, decay: Double, seed: UInt32) {
        let r = range(at: t0, length: decay * 8 + 0.01)
        var rng = NoiseSource(seed: seed)
        let w0 = 2 * Double.pi * min(center, sampleRate * 0.45) / sampleRate
        let alpha = sin(w0) / (2 * max(q, 0.1))
        let a0 = 1 + alpha
        let b0 = alpha / a0, b2 = -alpha / a0
        let a1 = -2 * cos(w0) / a0, a2 = (1 - alpha) / a0
        var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0
        let excite = max(0.0005, decay * 0.35) // the noise burst that sets it ringing
        for i in r {
            let t = Double(i - r.lowerBound) / sampleRate
            let x = t < excite * 6 ? Double(rng.next()) * exp(-t / excite) : 0
            let y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
            x2 = x1; x1 = x
            y2 = y1; y1 = y
            samples[i] += amp * Float(y * 3 * exp(-t / max(decay, 0.0001)))
        }
    }
}

/// Repeatable white noise, so every built-in sound is the same each time.
struct NoiseSource {
    var state: UInt32

    init(seed: UInt32) { state = seed == 0 ? 0x1234_5678 : seed }

    mutating func next() -> Float {
        state = state &* 1_664_525 &+ 1_013_904_223
        return Float(state >> 8) / Float(1 << 24) * 2 - 1
    }
}
