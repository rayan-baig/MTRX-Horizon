import Foundation

/// Audio file formats KeyPop meets, and which ones macOS can play.
public enum AudioFormat: String, Sendable {
    case mp3, m4a, aac, wav, aiff, caf, flac
    case webm, ogg
    case unknown

    /// AVFoundation on macOS decodes these. WebM and Ogg (browser
    /// recordings) it does not.
    public var isPlayableOnMac: Bool {
        switch self {
        case .mp3, .m4a, .aac, .wav, .aiff, .caf, .flac: return true
        case .webm, .ogg, .unknown: return false
        }
    }

    public var fileExtension: String {
        switch self {
        case .unknown: return "bin"
        default: return rawValue
        }
    }

    /// File types "Add sounds..." accepts.
    public static let addableExtensions: Set<String> = [
        "mp3", "m4a", "wav", "wave", "aiff", "aif", "aifc", "caf", "flac", "aac",
    ]

    public static func isAddable(fileExtension ext: String) -> Bool {
        addableExtensions.contains(ext.lowercased())
    }

    /// The format of some audio bytes: by their first bytes, else by MIME type.
    public static func detect(bytes: Data, mime: String?) -> AudioFormat {
        let b = [UInt8](bytes.prefix(16))
        func ascii(_ at: Int, _ s: String) -> Bool {
            let want = Array(s.utf8)
            guard b.count >= at + want.count else { return false }
            return Array(b[at..<(at + want.count)]) == want
        }
        if ascii(0, "RIFF") && ascii(8, "WAVE") { return .wav }
        if ascii(0, "FORM") && (ascii(8, "AIFF") || ascii(8, "AIFC")) { return .aiff }
        if ascii(0, "caff") { return .caf }
        if ascii(0, "fLaC") { return .flac }
        if ascii(0, "OggS") { return .ogg }
        if b.count >= 4 && b[0] == 0x1A && b[1] == 0x45 && b[2] == 0xDF && b[3] == 0xA3 { return .webm }
        if ascii(4, "ftyp") { return .m4a }
        if ascii(0, "ID3") { return .mp3 }
        if b.count >= 2 && b[0] == 0xFF {
            if (b[1] & 0xF6) == 0xF0 { return .aac } // ADTS
            if (b[1] & 0xE0) == 0xE0 { return .mp3 } // MPEG audio frame
        }
        return fromMime(mime)
    }

    public static func fromMime(_ mime: String?) -> AudioFormat {
        guard let m = mime?.lowercased() else { return .unknown }
        let base = m.split(separator: ";").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? m
        switch base {
        case "audio/mpeg", "audio/mp3", "audio/mpeg3", "audio/x-mpeg": return .mp3
        case "audio/mp4", "audio/x-m4a", "audio/m4a": return .m4a
        case "audio/aac", "audio/x-aac", "audio/aacp": return .aac
        case "audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave": return .wav
        case "audio/aiff", "audio/x-aiff": return .aiff
        case "audio/x-caf": return .caf
        case "audio/flac", "audio/x-flac": return .flac
        case "audio/webm": return .webm
        case "audio/ogg", "audio/opus": return .ogg
        default: return .unknown
        }
    }
}
