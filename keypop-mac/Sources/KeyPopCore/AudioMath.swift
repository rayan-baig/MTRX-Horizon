import Foundation

/// Audio decoded and made ready to play: stereo, at the engine's sample
/// rate, with the gain to play it at.
public struct PreparedAudio: Equatable, Sendable {
    public var left: [Float]
    public var right: [Float]
    public var sampleRate: Double
    public var gain: Float

    public init(left: [Float], right: [Float], sampleRate: Double, gain: Float) {
        self.left = left
        self.right = right
        self.sampleRate = sampleRate
        self.gain = gain
    }

    public var frameCount: Int { left.count }
    public var duration: Double { sampleRate > 0 ? Double(left.count) / sampleRate : 0 }
}

/// Plain sample maths (no Core Audio), so it can be tested anywhere.
public enum AudioMath {
    public static let engineSampleRate: Double = 44_100
    /// Longest clip KeyPop keeps in memory.
    public static let maxSeconds: Double = 60

    public static func peak(_ s: [Float]) -> Float {
        var m: Float = 0
        for v in s where abs(v) > m { m = abs(v) }
        return m
    }

    public static func peak(of channels: [[Float]]) -> Float {
        channels.map { peak($0) }.max() ?? 0
    }

    /// Loudness (RMS) of the parts that aren't silence, so long clips with
    /// gaps aren't boosted too much.
    public static func rms(of channels: [[Float]], gate: Float = 0.001) -> Float {
        var sum: Double = 0
        var n = 0
        for ch in channels {
            for v in ch where abs(v) > gate {
                sum += Double(v) * Double(v)
                n += 1
            }
        }
        return n == 0 ? 0 : Float((sum / Double(n)).squareRoot())
    }

    /// The gain that brings a clip to a common loudness without clipping
    /// (normalisation). Quiet clips get louder, loud ones quieter.
    public static func loudnessGain(channels: [[Float]], targetRMS: Float = 0.12, maxPeak: Float = 0.95,
                                    range: ClosedRange<Float> = 0.25...6) -> Float {
        let level = rms(of: channels)
        let top = peak(of: channels)
        guard level > 0, top > 0 else { return 1 }
        var g = targetRMS / level
        g = min(g, maxPeak / top)
        return min(max(g, range.lowerBound), range.upperBound)
    }

    /// Linear-interpolation resampling (fine for short effects and clips).
    public static func resample(_ s: [Float], from: Double, to: Double) -> [Float] {
        guard !s.isEmpty, from > 0, to > 0 else { return s }
        if abs(from - to) < 0.5 { return s }
        let outCount = max(1, Int((Double(s.count) * to / from).rounded()))
        var out = [Float](repeating: 0, count: outCount)
        let step = from / to
        let last = s.count - 1
        for i in 0..<outCount {
            let pos = Double(i) * step
            let i0 = min(Int(pos), last)
            let i1 = min(i0 + 1, last)
            let frac = Float(pos - Double(i0))
            out[i] = s[i0] + (s[i1] - s[i0]) * frac
        }
        return out
    }

    /// Mono becomes both sides; more than two channels keep the first two.
    public static func toStereo(_ channels: [[Float]]) -> [[Float]] {
        guard let first = channels.first else { return [[], []] }
        if channels.count == 1 { return [first, first] }
        return [channels[0], channels[1]]
    }

    /// Keeps the part between start and end (seconds). Nil means the edge.
    public static func trim(_ channels: [[Float]], sampleRate: Double, start: Double?, end: Double?) -> [[Float]] {
        guard let n = channels.first?.count, n > 0, start != nil || end != nil else { return channels }
        let a = min(max(0, Int(((start ?? 0) * sampleRate).rounded())), n)
        let b = min(max(a, Int(((end ?? Double(n) / sampleRate) * sampleRate).rounded())), n)
        guard b > a else { return channels }
        return channels.map { Array($0[a..<b]) }
    }

    /// Scales so the loudest sample is `target`.
    public static func normalizePeak(_ s: inout [Float], to target: Float) {
        let p = peak(s)
        guard p > 0 else { return }
        let g = target / p
        for i in s.indices { s[i] *= g }
    }

    /// Short fades at both ends, so sounds never start or stop with a click.
    public static func fadeEdges(_ s: inout [Float], sampleRate: Double, fadeIn: Double = 0.0008, fadeOut: Double = 0.01) {
        let n = s.count
        guard n > 2 else { return }
        let fin = min(n / 2, max(1, Int(fadeIn * sampleRate)))
        let fout = min(n / 2, max(1, Int(fadeOut * sampleRate)))
        for i in 0..<fin { s[i] *= Float(i) / Float(fin) }
        for i in 0..<fout { s[n - 1 - i] *= Float(i) / Float(fout) }
    }

    /// From decoded channels to something the engine can play: cut to the
    /// trim (or 60 s), resampled, stereo, with its gain worked out.
    public static func prepare(channels: [[Float]], sampleRate: Double, trimStart: Double? = nil,
                               trimEnd: Double? = nil, userGain: Double = 1, normalize: Bool,
                               targetRate: Double = AudioMath.engineSampleRate) -> PreparedAudio? {
        guard let n = channels.first?.count, n > 0, sampleRate > 0 else { return nil }
        var ch = trim(channels, sampleRate: sampleRate, start: trimStart, end: trimEnd)
        let maxFrames = Int(maxSeconds * sampleRate)
        if let count = ch.first?.count, count > maxFrames { ch = ch.map { Array($0.prefix(maxFrames)) } }
        ch = toStereo(ch).map { resample($0, from: sampleRate, to: targetRate) }
        for i in ch.indices {
            for j in ch[i].indices where !ch[i][j].isFinite { ch[i][j] = 0 }
        }
        guard let frames = ch.first?.count, frames > 0 else { return nil }
        var gain = normalize ? loudnessGain(channels: ch) : 1
        gain *= Float(min(max(userGain.isFinite ? userGain : 1, 0), 1.5))
        return PreparedAudio(left: ch[0], right: ch[1], sampleRate: targetRate, gain: gain)
    }
}

/// A tiny 16-bit PCM WAV writer (used for tests and the app's self-test).
public enum WavEncoder {
    public static func encode(mono samples: [Float], sampleRate: Int) -> Data {
        var d = Data()
        func u32(_ v: UInt32) {
            for shift in stride(from: 0, to: 32, by: 8) { d.append(UInt8(truncatingIfNeeded: v >> UInt32(shift))) }
        }
        func u16(_ v: UInt16) {
            d.append(UInt8(truncatingIfNeeded: v))
            d.append(UInt8(truncatingIfNeeded: v >> 8))
        }
        let dataBytes = UInt32(samples.count * 2)
        d.append(contentsOf: Array("RIFF".utf8)); u32(36 + dataBytes)
        d.append(contentsOf: Array("WAVE".utf8))
        d.append(contentsOf: Array("fmt ".utf8)); u32(16); u16(1); u16(1)
        u32(UInt32(sampleRate)); u32(UInt32(sampleRate * 2)); u16(2); u16(16)
        d.append(contentsOf: Array("data".utf8)); u32(dataBytes)
        for s in samples {
            let clamped = max(-1, min(1, s.isFinite ? s : 0))
            u16(UInt16(bitPattern: Int16(clamped * 32767)))
        }
        return d
    }
}
