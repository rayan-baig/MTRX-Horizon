#if os(macOS)
import AVFoundation
import KeyPopCore

/// One sound file to decode (plain values, safe to hand to a background queue).
struct SoundJob {
    let id: String
    let url: URL
    let trimStart: Double?
    let trimEnd: Double?
    let gain: Double
}

enum AudioDecodingError: Error {
    case empty
    case noSamples
}

/// Turns audio files (mp3, m4a, wav, aiff, caf, flac) into samples.
enum AudioDecoding {
    /// Reads a file into one float array per channel (at most 60 seconds).
    static func readFile(_ url: URL) throws -> (channels: [[Float]], sampleRate: Double) {
        let file = try AVAudioFile(forReading: url)
        let format = file.processingFormat // deinterleaved Float32
        let maxFrames = AVAudioFramePosition(AudioMath.maxSeconds * format.sampleRate)
        let frames = AVAudioFrameCount(max(0, min(file.length, maxFrames)))
        guard frames > 0, let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else {
            throw AudioDecodingError.empty
        }
        try file.read(into: buffer, frameCount: frames)
        guard let data = buffer.floatChannelData, buffer.frameLength > 0 else { throw AudioDecodingError.noSamples }
        let n = Int(buffer.frameLength)
        var channels: [[Float]] = []
        for c in 0..<Int(format.channelCount) {
            channels.append(Array(UnsafeBufferPointer(start: data[c], count: n)))
        }
        return (channels, format.sampleRate)
    }

    /// Decodes and prepares one sound; nil if the file can't be played.
    static func prepare(_ job: SoundJob, normalize: Bool) -> PreparedAudio? {
        guard let raw = try? readFile(job.url) else { return nil }
        return AudioMath.prepare(channels: raw.channels, sampleRate: raw.sampleRate,
                                 trimStart: job.trimStart, trimEnd: job.trimEnd,
                                 userGain: job.gain, normalize: normalize)
    }
}
#endif
