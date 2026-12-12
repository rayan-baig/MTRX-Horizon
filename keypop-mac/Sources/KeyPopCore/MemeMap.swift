import Foundation

/// The "Mix: a different meme per key" mode: which of the person's own sounds each typing key
/// plays. Never random and never a built-in click:
///
/// - A sound that has a key (from the Thyonix Labs file, or set in Your
///   Sounds) always plays on that key.
/// - Every other typing key gets one of the sounds, dealt out in turn like
///   cards, so each sound gets about the same number of keys and a key
///   always plays the same sound.
/// - Adding a sound only hands some keys to the new sound; no key moves
///   from one old sound to another.
///
/// It is built from the sound list only. No key presses are kept.
public struct MemeMap: Equatable, Sendable {
    /// The typing keys: letters, digits, punctuation, Space, Return,
    /// Backspace and Tab (the same keys you can give a sound to).
    public static let typingKeys: [KeyID] = KeyID.assignable
    private static let typingKeySet = Set(typingKeys)

    /// Shifted symbols on a US keyboard and the key they are typed on, so
    /// "!" plays the same sound as "1".
    static let shiftedSymbols: [String: String] = [
        "!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "^": "6", "&": "7", "*": "8", "(": "9", ")": "0",
        "_": "-", "+": "=", "{": "[", "}": "]", ":": ";", "\"": "'", "<": ",", ">": ".", "?": "/",
        "|": "\\", "~": "`",
    ]

    /// Sound id for each typing key.
    public private(set) var assignments: [KeyID: String] = [:]
    /// The sounds in their stable order (the order they were added).
    public private(set) var soundIDs: [String] = []

    public init(sounds: [UserSound]) {
        var ids: [String] = []
        var seen = Set<String>()
        for sound in sounds where seen.insert(sound.id).inserted { ids.append(sound.id) }
        soundIDs = ids
        guard !ids.isEmpty else { return }

        // Deal every typing key out. Dealing over all of them (not only the
        // keys without a sound of their own) keeps the deal the same when a
        // sound gets or loses its own key.
        let keys = MemeMap.typingKeys
        var held: [[Int]] = [Array(keys.indices)]
        for j in 1..<ids.count {
            let share = keys.count / (j + 1)
            var mine: [Int] = []
            for _ in 0..<share {
                // Take a key from the sound that holds the most (the earliest on a tie),
                // from the middle of its keys so each sound's keys are spread out.
                var donor = 0
                for d in 1..<j where held[d].count > held[donor].count { donor = d }
                let k = held[donor].remove(at: held[donor].count / 2)
                let at = mine.firstIndex(where: { $0 > k }) ?? mine.count
                mine.insert(k, at: at)
            }
            held.append(mine)
        }
        for (soundIndex, keyIndexes) in held.enumerated() {
            for k in keyIndexes { assignments[keys[k]] = ids[soundIndex] }
        }

        // A sound's own key always wins (the first sound with that key, as in the library).
        var own = Set<KeyID>()
        for sound in sounds {
            guard let key = sound.key, MemeMap.typingKeySet.contains(key), own.insert(key).inserted else { continue }
            assignments[key] = sound.id
        }
    }

    public var isEmpty: Bool { soundIDs.isEmpty }

    /// The sound for a key press, or nil (no sounds yet, or not a typing
    /// key: arrows, Esc, function keys stay quiet).
    public func soundID(for key: KeyID) -> String? {
        guard !soundIDs.isEmpty else { return nil }
        if let id = assignments[key] { return id }
        guard key.rawValue.count == 1 else { return nil } // named keys and "code-N"
        if let base = MemeMap.shiftedSymbols[key.rawValue], let id = assignments[KeyID(base)] { return id }
        // Another character (an accented letter, "§"...): still always the same sound.
        return soundIDs[Int(MemeMap.stableHash(key.rawValue) % UInt64(soundIDs.count))]
    }

    /// FNV-1a: the same number on every run (unlike Swift's Hasher).
    static func stableHash(_ s: String) -> UInt64 {
        var h: UInt64 = 0xcbf2_9ce4_8422_2325
        for b in s.utf8 {
            h ^= UInt64(b)
            h = h &* 0x0000_0100_0000_01B3
        }
        return h
    }
}
