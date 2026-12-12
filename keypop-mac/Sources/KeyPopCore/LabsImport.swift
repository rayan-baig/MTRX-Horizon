import Foundation

/// A forgiving JSON tree, so one odd value in a pack never spoils the rest.
public enum JSONValue: Decodable, Equatable {
    case null
    case bool(Bool)
    case number(Double)
    case string(String)
    case array([JSONValue])
    case object([String: JSONValue])

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() {
            self = .null
        } else if let b = try? c.decode(Bool.self) {
            self = .bool(b)
        } else if let n = try? c.decode(Double.self) {
            self = .number(n)
        } else if let s = try? c.decode(String.self) {
            self = .string(s)
        } else if let a = try? c.decode([JSONValue].self) {
            self = .array(a)
        } else if let o = try? c.decode([String: JSONValue].self) {
            self = .object(o)
        } else {
            throw DecodingError.dataCorruptedError(in: c, debugDescription: "Not JSON")
        }
    }

    public subscript(key: String) -> JSONValue? {
        if case .object(let o) = self { return o[key] }
        return nil
    }

    public var string: String? {
        if case .string(let s) = self { return s }
        return nil
    }

    public var number: Double? {
        if case .number(let n) = self, n.isFinite { return n }
        return nil
    }

    public var array: [JSONValue]? {
        if case .array(let a) = self { return a }
        return nil
    }
}

/// A Quasar Labs pad of the built-in packs (no audio here: just which key
/// each pad uses, so imported sounds land on the same keys as in Labs).
public struct LabsPad: Equatable, Sendable {
    public var id: String
    public var key: String
    public var label: String
}

public enum LabsBuiltInPads {
    /// Labs' own pack order (public/packs/index.json); "meme" is its default.
    public static let packOrder = ["meme", "party", "beats", "voices"]

    public static let pads: [String: [LabsPad]] = [
        "meme": [
            LabsPad(id: "huss", key: "q", label: "Huss huss huss"),
            LabsPad(id: "sixseven", key: "w", label: "67"),
            LabsPad(id: "doobie", key: "e", label: "Doobie scoot canoe"),
            LabsPad(id: "skibidi", key: "r", label: "Skibidi"),
            LabsPad(id: "chicken", key: "t", label: "Chicken jockey"),
            LabsPad(id: "tung", key: "y", label: "Tung tung tung sahur"),
            LabsPad(id: "tralalero", key: "a", label: "Tralalero tralala"),
            LabsPad(id: "bombardiro", key: "s", label: "Bombardiro crocodilo"),
            LabsPad(id: "aura", key: "d", label: "+1000 Aura"),
            LabsPad(id: "sigma", key: "f", label: "Sigma"),
            LabsPad(id: "bruh", key: "g", label: "Bruh"),
            LabsPad(id: "w", key: "h", label: "W"),
            LabsPad(id: "l", key: "z", label: "L"),
            LabsPad(id: "cook", key: "x", label: "Let him cook"),
            LabsPad(id: "giving", key: "c", label: "It's giving"),
            LabsPad(id: "rizz", key: "v", label: "Rizz"),
            LabsPad(id: "ohio", key: "b", label: "Ohio"),
        ],
        "party": [
            LabsPad(id: "airhorn", key: "q", label: "Air Blast"),
            LabsPad(id: "boing", key: "w", label: "Boing"),
            LabsPad(id: "pop", key: "e", label: "Pop"),
            LabsPad(id: "laser", key: "r", label: "Laser"),
            LabsPad(id: "whoosh", key: "a", label: "Whoosh"),
            LabsPad(id: "scratch", key: "s", label: "Scratch"),
            LabsPad(id: "raspberry", key: "d", label: "Raspberry"),
            LabsPad(id: "tada", key: "f", label: "Ta-da!"),
            LabsPad(id: "slide", key: "z", label: "Slide Whistle"),
            LabsPad(id: "coin", key: "x", label: "Coin"),
            LabsPad(id: "bubble", key: "c", label: "Bubbles"),
            LabsPad(id: "buzzer", key: "v", label: "Buzzer"),
        ],
        "beats": [
            LabsPad(id: "kick", key: "q", label: "Kick"),
            LabsPad(id: "snare", key: "w", label: "Snare"),
            LabsPad(id: "hat", key: "e", label: "Hi-hat"),
            LabsPad(id: "openhat", key: "r", label: "Open Hat"),
            LabsPad(id: "clap", key: "a", label: "Clap"),
            LabsPad(id: "tomlo", key: "s", label: "Low Tom"),
            LabsPad(id: "tomhi", key: "d", label: "High Tom"),
            LabsPad(id: "cowbell", key: "f", label: "Cowbell"),
            LabsPad(id: "wub", key: "z", label: "Wub"),
            LabsPad(id: "riser", key: "x", label: "Riser"),
            LabsPad(id: "sparkle", key: "c", label: "Sparkle"),
            LabsPad(id: "zap", key: "v", label: "Zap"),
        ],
        "voices": [
            LabsPad(id: "boop", key: "q", label: "Boop"),
            LabsPad(id: "banana", key: "w", label: "Ba-na-na"),
            LabsPad(id: "weeoo", key: "e", label: "Wee-oo"),
            LabsPad(id: "doobee", key: "r", label: "Doo-bee"),
            LabsPad(id: "yahoo", key: "a", label: "Ya-hoo!"),
            LabsPad(id: "meep", key: "s", label: "Meep"),
            LabsPad(id: "ohno", key: "d", label: "Oh no"),
            LabsPad(id: "hmm", key: "f", label: "Hmm-mm"),
            LabsPad(id: "lala", key: "z", label: "La-la"),
            LabsPad(id: "wahwah", key: "x", label: "Wah-wah"),
            LabsPad(id: "tiki", key: "c", label: "Ti-ki-ti"),
            LabsPad(id: "yay", key: "v", label: "Yaaay"),
        ],
    ]
}

/// A sound ready to be saved into the Sounds folder.
public struct LabsImportItem: Equatable {
    public var label: String
    public var key: KeyID?
    public var audio: Data
    public var format: AudioFormat
    public var gain: Double
    public var trimStart: Double?
    public var trimEnd: Double?
    public var origin: LabsOrigin
}

public struct LabsImportSkip: Equatable {
    public enum Reason: Equatable {
        /// The key uses a Labs built-in sound: the audio stays in Labs.
        case noAudio
        /// A browser recording (WebM/Ogg) that macOS can't play.
        case unsupportedFormat(AudioFormat)
        case unreadable
        case tooBig
        case invalid
    }

    public var label: String
    public var reason: Reason
}

public struct LabsImportResult: Equatable {
    public var packName: String
    public var items: [LabsImportItem]
    public var skipped: [LabsImportSkip]
    public var warnings: [String]

    /// What to tell the person after an import, in plain words.
    public var summary: String {
        var lines: [String] = []
        let keyed = items.filter { $0.key != nil }.count
        if items.isEmpty {
            lines.append("No sounds could be added from “\(packName)”.")
        } else {
            let s = items.count == 1 ? "sound" : "sounds"
            lines.append("Added \(items.count) \(s) from “\(packName)”.")
            if keyed == items.count {
                lines.append("Every one is on the same key as in Quasar Labs.")
            } else if keyed > 0 {
                lines.append("\(keyed) are on the same keys as in Quasar Labs; the rest play on other keys in the Mix mode, or you can give them a key in Your Sounds.")
            } else {
                lines.append("They have no keys of their own yet. Pick one in the KeyPop window and every key plays it, or give them keys in Your Sounds.")
            }
        }
        let builtIn = skipped.filter { $0.reason == .noAudio }.count
        let browser = skipped.filter { if case .unsupportedFormat = $0.reason { return true } else { return false } }.count
        let broken = skipped.count - builtIn - browser
        if builtIn > 0 {
            lines.append("\(builtIn) key\(builtIn == 1 ? " uses" : "s use") a Labs built-in sound, which stays in Labs.")
        }
        if browser > 0 {
            lines.append("\(browser) recording\(browser == 1 ? " is" : "s are") in a browser format (WebM/Ogg) that Macs can't play. Upload an MP3 for \(browser == 1 ? "it" : "them") in Labs, download again, and import.")
        }
        if broken > 0 {
            lines.append("\(broken) sound\(broken == 1 ? " was" : "s were") damaged or too big and skipped.")
        }
        return lines.joined(separator: "\n")
    }
}

public enum LabsImportError: Error, Equatable {
    case notLabsFile
    case noPackInHTML
    case notJSON
    case emptyPack

    public var message: String {
        switch self {
        case .notLabsFile:
            return "This isn't a Quasar Labs sound file. Choose a .tlpack file or your downloaded “Quasar Labs - My Sounds.html”."
        case .noPackInHTML:
            return "This web page has no sounds inside. In Quasar Labs, open Sounds and use “Download my copy”, then choose that file."
        case .notJSON:
            return "This sound pack is damaged and can't be read."
        case .emptyPack:
            return "This sound pack has no sounds in it yet."
        }
    }
}

/// Reads Quasar Labs sound packs: a .tlpack (JSON) or the Labs single-file
/// HTML with the pack baked into
/// `<script type="application/json" id="labs-baked-pack">`.
public enum LabsImporter {
    public static let bakedScriptID = "labs-baked-pack"
    /// The `app` id inside a pack. Packs say "thyonix-labs" (the format did not
    /// change with the Quasar Labs name); the other ids are accepted too.
    public static let appNames: Set<String> = ["thyonix-labs", "quasar-labs", "qor-quasar"]
    public static let maxAudioBytes = 12 * 1024 * 1024
    public static let maxPackPads = 30

    public static func parse(_ data: Data) throws -> LabsImportResult {
        let json: Data
        if firstMeaningfulByte(data) == UInt8(ascii: "{") {
            json = hasBOM(data) ? data.subdata(in: (data.startIndex + 3)..<data.endIndex) : data
        } else if let baked = extractBakedJSON(fromHTML: data) {
            json = baked
        } else if looksLikeHTML(data) {
            throw LabsImportError.noPackInHTML
        } else {
            throw LabsImportError.notLabsFile
        }
        let root: JSONValue
        do {
            root = try JSONDecoder().decode(JSONValue.self, from: json)
        } catch {
            throw LabsImportError.notJSON
        }
        return try parse(root)
    }

    /// The JSON text of the pack baked into a Labs HTML file, or nil.
    public static func extractBakedJSON(fromHTML data: Data) -> Data? {
        let open = Data("<script type=\"application/json\" id=\"\(bakedScriptID)\">".utf8)
        let close = Data("</script>".utf8)
        let start: Data.Index
        if let r = data.range(of: open) {
            start = r.upperBound
        } else if let idRange = data.range(of: Data("id=\"\(bakedScriptID)\"".utf8)),
                  let gt = data.range(of: Data(">".utf8), in: idRange.upperBound..<data.endIndex) {
            start = gt.upperBound
        } else {
            return nil
        }
        guard let end = data.range(of: close, in: start..<data.endIndex) else { return nil }
        return data.subdata(in: start..<end.lowerBound)
    }

    static func hasBOM(_ data: Data) -> Bool {
        let i = data.startIndex
        return data.count >= 3 && data[i] == 0xEF && data[i + 1] == 0xBB && data[i + 2] == 0xBF
    }

    static func firstMeaningfulByte(_ data: Data) -> UInt8? {
        // Skip a UTF-8 byte order mark and whitespace.
        var i = data.startIndex + (hasBOM(data) ? 3 : 0)
        while i < data.endIndex {
            let b = data[i]
            if b != 0x20 && b != 0x09 && b != 0x0A && b != 0x0D { return b }
            i += 1
        }
        return nil
    }

    static func looksLikeHTML(_ data: Data) -> Bool {
        let head = String(decoding: data.prefix(2048), as: UTF8.self).lowercased()
        return head.contains("<!doctype html") || head.contains("<html")
    }

    static func isValidID(_ s: String) -> Bool {
        !s.isEmpty && s.utf8.count <= 32 && s.utf8.allSatisfy { b in
            (97...122).contains(b) || (48...57).contains(b) || b == 45
        }
    }

    private struct PadInfo {
        var key: String?
        var label: String
    }

    private static func cleanLabel(_ v: JSONValue?) -> String? {
        guard let s = v?.string?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        return String(s.prefix(32))
    }

    static func parse(_ root: JSONValue) throws -> LabsImportResult {
        guard let app = root["app"]?.string, appNames.contains(app), root["kind"]?.string == "tlpack" else {
            throw LabsImportError.notLabsFile
        }
        var warnings: [String] = []
        if root["version"]?.number != 1 {
            warnings.append("This pack was made by a newer Quasar Labs; some parts may be missing.")
        }
        let packName = root["name"]?.string.map { String($0.prefix(60)) } ?? "Sound pack"

        // Pads of custom packs in this file, then the Labs built-in packs.
        var pads: [String: [String: PadInfo]] = [:]
        var customOrder: [String] = []
        for p in root["packs"]?.array ?? [] {
            guard let id = p["id"]?.string, isValidID(id),
                  let name = p["name"]?.string, !name.trimmingCharacters(in: .whitespaces).isEmpty,
                  let list = p["pads"]?.array, (1...maxPackPads).contains(list.count) else { continue }
            var map: [String: PadInfo] = [:]
            var ok = true
            for pad in list {
                guard let padId = pad["id"]?.string, isValidID(padId), map[padId] == nil else { ok = false; break }
                var key: String?
                if let k = pad["key"]?.string, k.utf16.count == 1 { key = k.lowercased() }
                map[padId] = PadInfo(key: key, label: cleanLabel(pad["label"]) ?? padId)
            }
            guard ok else { continue }
            pads[id] = map
            if !customOrder.contains(id) { customOrder.append(id) }
        }
        for (packId, list) in LabsBuiltInPads.pads where pads[packId] == nil {
            var map: [String: PadInfo] = [:]
            for pad in list { map[pad.id] = PadInfo(key: pad.key, label: pad.label) }
            pads[packId] = map
        }

        // When two packs use the same key, the pack Labs opens with wins,
        // then this file's own packs, then Labs' built-in pack order.
        var priority: [String] = []
        if let d = root["defaultPackId"]?.string, isValidID(d) { priority.append(d) }
        for id in customOrder + LabsBuiltInPads.packOrder where !priority.contains(id) {
            priority.append(id)
        }
        func rank(_ packId: String) -> Int { priority.firstIndex(of: packId) ?? priority.count }

        guard let soundList = root["sounds"]?.array, !soundList.isEmpty else {
            throw LabsImportError.emptyPack
        }

        var items: [LabsImportItem] = []
        var itemIndexByOrigin: [LabsOrigin: Int] = [:]
        var padKeys: [Int: String] = [:]
        var skipped: [LabsImportSkip] = []

        for s in soundList {
            guard let packId = s["packId"]?.string, isValidID(packId),
                  let padId = s["padId"]?.string, isValidID(padId) else {
                skipped.append(LabsImportSkip(label: "Sound", reason: .invalid))
                continue
            }
            let pad = pads[packId]?[padId]
            let label = cleanLabel(s["label"]) ?? pad?.label ?? Labels.fromFilename(padId)
            guard let b64 = s["data"]?.string, !b64.isEmpty else {
                skipped.append(LabsImportSkip(label: label, reason: .noAudio))
                continue
            }
            guard b64.utf8.count / 4 * 3 <= maxAudioBytes + 3 else {
                skipped.append(LabsImportSkip(label: label, reason: .tooBig))
                continue
            }
            let mime = s["mime"]?.string
            guard let mimeValue = mime, mimeValue.lowercased().hasPrefix("audio/") else {
                skipped.append(LabsImportSkip(label: label, reason: .invalid))
                continue
            }
            guard let audio = Data(base64Encoded: b64) ?? Data(base64Encoded: b64, options: .ignoreUnknownCharacters),
                  !audio.isEmpty else {
                skipped.append(LabsImportSkip(label: label, reason: .unreadable))
                continue
            }
            guard audio.count <= maxAudioBytes else {
                skipped.append(LabsImportSkip(label: label, reason: .tooBig))
                continue
            }
            let format = AudioFormat.detect(bytes: audio, mime: mimeValue)
            guard format.isPlayableOnMac else {
                skipped.append(LabsImportSkip(label: label, reason: format == .unknown ? .unreadable : .unsupportedFormat(format)))
                continue
            }
            var gain = 1.0
            if let v = s["fx"]?["volume"]?.number { gain = min(max(v, 0), 1.5) }
            var trimStart: Double?
            var trimEnd: Double?
            if let start = s["trim"]?["start"]?.number, let end = s["trim"]?["end"]?.number, end > start {
                trimStart = max(0, start)
                trimEnd = end
            }
            let origin = LabsOrigin(packId: packId, padId: padId)
            let item = LabsImportItem(label: label, key: nil, audio: audio, format: format, gain: gain,
                                      trimStart: trimStart, trimEnd: trimEnd, origin: origin)
            // The same pad twice: the later one wins, as in Labs.
            if let existing = itemIndexByOrigin[origin] {
                items[existing] = item
            } else {
                itemIndexByOrigin[origin] = items.count
                items.append(item)
            }
            if let k = pad?.key { padKeys[itemIndexByOrigin[origin]!] = k }
        }

        // Hand out keys: one sound per key, best-ranked pack first.
        let order = items.indices.sorted { a, b in
            let ra = rank(items[a].origin.packId), rb = rank(items[b].origin.packId)
            return ra != rb ? ra < rb : a < b
        }
        var taken = Set<KeyID>()
        for i in order {
            guard let raw = padKeys[i], let key = KeyID.fromLabs(raw), !taken.contains(key) else { continue }
            taken.insert(key)
            items[i].key = key
        }

        return LabsImportResult(packName: packName, items: items, skipped: skipped, warnings: warnings)
    }
}
