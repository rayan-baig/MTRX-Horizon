import Foundation

/// Where an imported sound came from in a Thyonix Labs pack.
public struct LabsOrigin: Codable, Hashable, Sendable {
    public var packId: String
    public var padId: String

    public init(packId: String, padId: String) {
        self.packId = packId
        self.padId = padId
    }
}

/// One of the person's own sounds. The audio file lives in
/// ~/Library/Application Support/KeyPop/Sounds/<fileName>.
public struct UserSound: Codable, Equatable, Identifiable, Sendable {
    public var id: String
    public var name: String
    public var fileName: String
    public var key: KeyID?
    /// Extra volume from the Labs pack (its "volume" effect), 0...1.5.
    public var gain: Double
    /// Part of the clip to play, in seconds (from the Labs pack's trim).
    public var trimStart: Double?
    public var trimEnd: Double?
    public var labs: LabsOrigin?

    public init(id: String, name: String, fileName: String, key: KeyID? = nil, gain: Double = 1,
                trimStart: Double? = nil, trimEnd: Double? = nil, labs: LabsOrigin? = nil) {
        self.id = id
        self.name = name
        self.fileName = fileName
        self.key = key
        self.gain = gain
        self.trimStart = trimStart
        self.trimEnd = trimEnd
        self.labs = labs
    }

    enum CodingKeys: String, CodingKey {
        case id, name, fileName, key, gain, trimStart, trimEnd, labs
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        fileName = try c.decode(String.self, forKey: .fileName)
        name = (try? c.decodeIfPresent(String.self, forKey: .name)) ?? fileName
        key = try? c.decodeIfPresent(KeyID.self, forKey: .key)
        gain = (try? c.decodeIfPresent(Double.self, forKey: .gain)) ?? 1
        trimStart = try? c.decodeIfPresent(Double.self, forKey: .trimStart)
        trimEnd = try? c.decodeIfPresent(Double.self, forKey: .trimEnd)
        labs = try? c.decodeIfPresent(LabsOrigin.self, forKey: .labs)
    }
}

/// The list of the person's sounds, with their names and keys.
/// Saved as library.json next to the Sounds folder (no keystrokes in it).
public struct SoundLibrary: Codable, Equatable, Sendable {
    public static let maxNameLength = 40

    public var sounds: [UserSound]

    public init(sounds: [UserSound] = []) {
        self.sounds = sounds
    }

    public func sound(id: String) -> UserSound? {
        sounds.first { $0.id == id }
    }

    public func sound(forKey key: KeyID) -> UserSound? {
        sounds.first { $0.key == key }
    }

    /// Adds a sound. If it has a key, no other sound keeps that key.
    public mutating func add(_ sound: UserSound) {
        if let key = sound.key { clearKey(key) }
        sounds.append(sound)
    }

    /// Renames a sound. Empty names are ignored. Returns whether it changed.
    @discardableResult
    public mutating func rename(id: String, to name: String) -> Bool {
        guard let clean = SoundLibrary.cleanName(name),
              let i = sounds.firstIndex(where: { $0.id == id }),
              sounds[i].name != clean else { return false }
        sounds[i].name = clean
        return true
    }

    /// Removes a sound and returns it (so its file can be deleted).
    @discardableResult
    public mutating func remove(id: String) -> UserSound? {
        guard let i = sounds.firstIndex(where: { $0.id == id }) else { return nil }
        return sounds.remove(at: i)
    }

    /// Gives a key to a sound (nil removes its key). One key, one sound.
    public mutating func assign(key: KeyID?, to id: String) {
        guard let i = sounds.firstIndex(where: { $0.id == id }) else { return }
        if let key = key { clearKey(key) }
        sounds[i].key = key
    }

    private mutating func clearKey(_ key: KeyID) {
        for i in sounds.indices where sounds[i].key == key {
            sounds[i].key = nil
        }
    }

    /// Adds sounds from a Labs pack. Sounds imported earlier from the same
    /// Labs keys are replaced (and returned, so their files can be deleted);
    /// imported keys win over keys you set by hand.
    public mutating func mergeLabsImport(_ imported: [UserSound]) -> [UserSound] {
        let origins = Set(imported.compactMap { $0.labs })
        let replaced = sounds.filter { s in s.labs.map { origins.contains($0) } ?? false }
        let replacedIDs = Set(replaced.map { $0.id })
        sounds.removeAll { replacedIDs.contains($0.id) }
        for sound in imported { add(sound) }
        return replaced
    }

    /// A tidy name: trimmed, at most 40 characters; nil if empty.
    public static func cleanName(_ name: String) -> String? {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        return String(trimmed.prefix(maxNameLength))
    }

    public func encoded() throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(self)
    }

    public static func decode(_ data: Data) -> SoundLibrary? {
        try? JSONDecoder().decode(SoundLibrary.self, from: data)
    }
}

/// File names inside the Sounds folder.
public enum FileNames {
    /// Letters, digits, spaces, "-" and "_" only; at most 60 characters.
    public static func sanitize(_ base: String) -> String {
        var out = ""
        var lastWasSpace = false
        for ch in base {
            if ch.isLetter || ch.isNumber || ch == "-" || ch == "_" {
                out.append(ch)
                lastWasSpace = false
            } else if !lastWasSpace && !out.isEmpty {
                out.append(" ")
                lastWasSpace = true
            }
        }
        let trimmed = String(out.trimmingCharacters(in: .whitespaces).prefix(60))
            .trimmingCharacters(in: .whitespaces)
        return trimmed.isEmpty ? "sound" : trimmed
    }

    /// "Name.mp3", or "Name 2.mp3", "Name 3.mp3"... if taken (ignoring case).
    public static func unique(base: String, ext: String, existing: Set<String>) -> String {
        let clean = sanitize(base)
        let lowerExisting = Set(existing.map { $0.lowercased() })
        let dotExt = ext.isEmpty ? "" : ".\(ext.lowercased())"
        var candidate = clean + dotExt
        var n = 2
        while lowerExisting.contains(candidate.lowercased()) {
            candidate = "\(clean) \(n)\(dotExt)"
            n += 1
        }
        return candidate
    }
}

/// Friendly names for sounds, matching Thyonix Labs' labelFromFilename.
public enum Labels {
    /// "door-knock_Xk3Pq9a.mp3" → "Door Knock".
    public static func fromFilename(_ file: String, index: Int = 0) -> String {
        var base = file
        if let slash = base.lastIndex(where: { $0 == "/" || $0 == "\\" }) {
            base = String(base[base.index(after: slash)...])
        }
        base = stripExtension(base)
        base = stripRandomSuffix(base)

        var spaced = ""
        var inSeparator = false
        for ch in base {
            if ch == "_" || ch == "-" || ch == "." || ch == "+" {
                if !inSeparator { spaced.append(" ") }
                inSeparator = true
            } else {
                inSeparator = false
                spaced.append(ch.isLetter || ch.isNumber || ch == " " || ch == "'" ? ch : " ")
            }
        }
        let words = spaced.split(whereSeparator: { $0.isWhitespace }).map { word -> String in
            let w = String(word)
            return w.prefix(1).uppercased() + w.dropFirst().lowercased()
        }
        var label = ""
        for w in words {
            let next = label.isEmpty ? w : "\(label) \(w)"
            if next.count > 32 { break }
            label = next
        }
        if label.isEmpty, let first = words.first { label = String(first.prefix(32)) }
        return label.isEmpty ? "Sound \(index + 1)" : label
    }

    private static func isASCIIAlnum(_ c: Character) -> Bool {
        guard let a = c.asciiValue else { return false }
        return (48...57).contains(a) || (65...90).contains(a) || (97...122).contains(a)
    }

    /// Drops ".mp3" and other 1-5 letter/digit extensions.
    static func stripExtension(_ s: String) -> String {
        guard let dot = s.lastIndex(of: ".") else { return s }
        let ext = s[s.index(after: dot)...]
        guard (1...5).contains(ext.count), ext.allSatisfy(isASCIIAlnum) else { return s }
        return String(s[..<dot])
    }

    /// Drops random upload suffixes such as "_Xk3Pq9a" (6-8 mixed characters).
    static func stripRandomSuffix(_ s: String) -> String {
        let chars = Array(s)
        for k in stride(from: 8, through: 6, by: -1) where chars.count > k {
            let tail = chars.suffix(k)
            let sep = chars[chars.count - k - 1]
            guard sep == "_" || sep == "-", tail.allSatisfy(isASCIIAlnum) else { continue }
            let hasUpper = tail.contains { $0.isUppercase }
            let hasLowerOrDigit = tail.contains { $0.isLowercase || $0.isNumber }
            let hasDigit = tail.contains { $0.isNumber }
            if hasUpper && hasLowerOrDigit && (hasDigit || upperLowerUpper(Array(tail))) {
                return String(chars.prefix(chars.count - k - 1))
            }
            // The regex matches the longest suffix first; if that one is not
            // random-looking, shorter ones would start mid-word, so stop.
            return s
        }
        return s
    }

    private static func upperLowerUpper(_ t: [Character]) -> Bool {
        guard let firstUpper = t.firstIndex(where: { $0.isUppercase }) else { return false }
        guard let lower = t[(firstUpper + 1)...].firstIndex(where: { $0.isLowercase }) else { return false }
        return t[(lower + 1)...].contains { $0.isUppercase }
    }
}
