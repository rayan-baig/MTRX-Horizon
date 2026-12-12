import Foundation

/// The built-in sound packs. Every sound in them is synthesized in code
/// (see Synth.swift): no recorded or downloaded audio.
public enum BuiltInPack: String, CaseIterable, Codable, Hashable, Sendable {
    case softThock = "soft-thock"
    case clickyBlue = "clicky-blue"
    case typewriter
    case bubblePop = "bubble-pop"
    case retro8bit = "retro-8bit"

    public var displayName: String {
        switch self {
        case .softThock: return "Soft Thock"
        case .clickyBlue: return "Clicky Blue"
        case .typewriter: return "Typewriter"
        case .bubblePop: return "Bubble Pop"
        case .retro8bit: return "Retro 8-bit"
        }
    }
}

/// One sound of a built-in pack: a few variations for ordinary keys (so
/// typing doesn't sound like a machine gun) plus Space, Return and Backspace.
public enum BuiltInVariant: Hashable, Sendable {
    case key(Int)
    case space
    case returnKey
    case backspace

    public static let keyVariantCount = 4

    public static var all: [BuiltInVariant] {
        (0..<keyVariantCount).map { BuiltInVariant.key($0) } + [.space, .returnKey, .backspace]
    }

    /// The variant for Space, Return or Backspace; nil for other keys.
    public static func special(for key: KeyID) -> BuiltInVariant? {
        if key == .space { return .space }
        if key == .returnKey { return .returnKey }
        if key == .backspace { return .backspace }
        return nil
    }
}

public struct BuiltInSoundKey: Hashable, Sendable {
    public var pack: BuiltInPack
    public var variant: BuiltInVariant
    public init(_ pack: BuiltInPack, _ variant: BuiltInVariant) {
        self.pack = pack
        self.variant = variant
    }
}

/// A sound the person picked: a built-in pack or one of their own sounds.
/// Stored as a string ("builtin:typewriter" or "user:<id>").
public enum SoundChoice: Hashable, Codable, Sendable {
    case builtIn(BuiltInPack)
    case user(String)

    public var rawValue: String {
        switch self {
        case .builtIn(let pack): return "builtin:\(pack.rawValue)"
        case .user(let id): return "user:\(id)"
        }
    }

    public init?(rawValue: String) {
        if rawValue.hasPrefix("builtin:"), let pack = BuiltInPack(rawValue: String(rawValue.dropFirst(8))) {
            self = .builtIn(pack)
        } else if rawValue.hasPrefix("user:"), rawValue.count > 5 {
            self = .user(String(rawValue.dropFirst(5)))
        } else {
            return nil
        }
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.singleValueContainer()
        let raw = try container.decode(String.self)
        guard let value = SoundChoice(rawValue: raw) else {
            throw DecodingError.dataCorruptedError(in: container, debugDescription: "Unknown sound \(raw)")
        }
        self = value
    }

    public func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        try container.encode(rawValue)
    }
}

public enum PlayMode: String, CaseIterable, Codable, Hashable, Sendable {
    // Listed in this order in menus: the main way to play first.
    case oneSound = "one-sound"
    case memes
    case perKey = "per-key"
    case random
    case clickAndMemes = "click-memes"

    public var displayName: String {
        switch self {
        case .oneSound: return "One meme on every key"
        case .memes: return "Mix: a different meme per key"
        case .perKey: return "Per key"
        case .random: return "Random"
        case .clickAndMemes: return "Click + memes"
        }
    }

    public var explanation: String {
        switch self {
        case .oneSound: return "Every key plays the meme you picked. Pick it in the KeyPop window or the menu bar."
        case .memes: return "Every key plays one of your own sounds. Keys from your Thyonix Labs file keep theirs; every other key always plays the same one of your memes. No clicks."
        case .perKey: return "Keys you gave a sound play it. Other keys play the built-in sound (or stay quiet)."
        case .random: return "Every key plays a random sound from your sounds."
        case .clickAndMemes: return "Letters click. Space, Return and Delete play one of your sounds at random."
        }
    }

    /// Modes that can play the built-in clicks (everything but the memes mix).
    public var usesBuiltInSounds: Bool { self != .memes }
}

/// Whether KeyPop shows an icon in the Dock (as well as in the menu bar).
public enum DockIconChoice: String, CaseIterable, Codable, Hashable, Sendable {
    /// Shown until KeyPop is set up (Accessibility allowed and sounds added), then hidden.
    case untilSetUp = "until-set-up"
    case show
    case hide

    public func isVisible(setUp: Bool) -> Bool {
        switch self {
        case .untilSetUp: return !setUp
        case .show: return true
        case .hide: return false
        }
    }
}

/// Per-key mode: what keys without their own sound do.
public enum UnassignedKeys: String, CaseIterable, Codable, Hashable, Sendable {
    case builtInPack = "pack"
    case silent

    public var displayName: String {
        switch self {
        case .builtInPack: return "Play the built-in sound"
        case .silent: return "Stay quiet"
        }
    }
}

/// What happens to a long clip (some are 15-18 seconds) when you keep typing.
public enum LongSoundPolicy: String, CaseIterable, Codable, Hashable, Sendable {
    case stopWhenAnotherPlays = "stop"
    case overlap

    public var displayName: String {
        switch self {
        case .stopWhenAnotherPlays: return "Stop when another key plays"
        case .overlap: return "Overlap"
        }
    }

    /// Clips longer than this count as "long".
    public static let longThreshold: Double = 1.5
}

/// An app in which KeyPop stays quiet.
public struct PausedApp: Codable, Hashable, Identifiable, Sendable {
    public var bundleID: String
    public var name: String
    public var id: String { bundleID }

    public init(bundleID: String, name: String) {
        self.bundleID = bundleID
        self.name = name
    }
}

/// Where settings are kept. UserDefaults conforms (see below); tests use a
/// dictionary.
public protocol KeyValueStore: AnyObject {
    func data(forKey key: String) -> Data?
    func set(_ value: Any?, forKey key: String)
}

extension UserDefaults: KeyValueStore {}

/// Everything the person can change. Saved as one JSON value in UserDefaults.
/// Decoding is forgiving: a missing or broken value falls back to its default.
public struct Settings: Codable, Equatable, Sendable {
    public static let storageKey = "KeyPopSettings.v1"
    /// 1: KeyPop 1.0 (no "schema" saved). 2: 1.1, where "Memes on every key"
    /// (now "Mix") arrived. 3: 1.2, where "One meme on every key" became the
    /// main way to play.
    public static let currentSchema = 3
    public static let voiceRange = 1...16

    public var schema = Settings.currentSchema
    public var enabled = false
    public var mode: PlayMode = .oneSound
    public var builtInPack: BuiltInPack = .softThock
    public var unassignedKeys: UnassignedKeys = .builtInPack
    /// The meme every key plays in "One meme on every key".
    public var oneSound: SoundChoice = .builtIn(.softThock)
    /// Set when settings from 1.0 or 1.1 move to "One meme on every key": the
    /// first of the person's sounds becomes their meme as soon as KeyPop
    /// knows their sounds (see `settleOneSound`).
    public var pickFirstSound = false
    public var ignoreRepeats = true
    public var maxVoices = 6
    public var longSounds: LongSoundPolicy = .stopWhenAnotherPlays
    public var volume: Double = 0.8
    public var normalize = true
    public var limiter = true
    public var shortcutEnabled = true
    public var shortcut: Shortcut = .defaultToggle
    public var pausedApps: [PausedApp] = []
    public var onboardingSeen = false
    public var dockIcon: DockIconChoice = .untilSetUp

    public init() {}

    enum CodingKeys: String, CodingKey {
        case schema, enabled, mode, builtInPack, unassignedKeys, oneSound, ignoreRepeats, maxVoices
        case longSounds, volume, normalize, limiter, shortcutEnabled, shortcut, pausedApps, onboardingSeen
        case dockIcon, pickFirstSound
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let d = Settings()
        func value<T: Decodable>(_ key: CodingKeys, _ fallback: T) -> T {
            (try? c.decodeIfPresent(T.self, forKey: key)) ?? fallback
        }
        enabled = value(.enabled, d.enabled)
        mode = value(.mode, d.mode)
        builtInPack = value(.builtInPack, d.builtInPack)
        unassignedKeys = value(.unassignedKeys, d.unassignedKeys)
        oneSound = value(.oneSound, d.oneSound)
        ignoreRepeats = value(.ignoreRepeats, d.ignoreRepeats)
        maxVoices = value(.maxVoices, d.maxVoices)
        longSounds = value(.longSounds, d.longSounds)
        volume = value(.volume, d.volume)
        normalize = value(.normalize, d.normalize)
        limiter = value(.limiter, d.limiter)
        shortcutEnabled = value(.shortcutEnabled, d.shortcutEnabled)
        shortcut = value(.shortcut, d.shortcut)
        pausedApps = value(.pausedApps, d.pausedApps)
        onboardingSeen = value(.onboardingSeen, d.onboardingSeen)
        dockIcon = value(.dockIcon, d.dockIcon)
        pickFirstSound = value(.pickFirstSound, d.pickFirstSound)
        let savedSchema = value(.schema, 1)
        // Settings from KeyPop 1.0 switched to the memes mode (now "Mix"), once.
        if savedSchema < 2 { mode = .memes }
        // Settings from 1.0 and 1.1 still on the memes mix move to "One meme on
        // every key", once, with their first sound as the meme.
        if savedSchema < 3 && mode == .memes {
            mode = .oneSound
            pickFirstSound = true
        }
        schema = Settings.currentSchema
        self = sanitized()
    }

    /// Values pulled back into range (voices 1-16, volume 0-1, no duplicate apps).
    public func sanitized() -> Settings {
        var s = self
        s.maxVoices = min(max(s.maxVoices, Settings.voiceRange.lowerBound), Settings.voiceRange.upperBound)
        s.volume = s.volume.isFinite ? min(max(s.volume, 0), 1) : 0.8
        var seen = Set<String>()
        s.pausedApps = s.pausedApps.filter { !$0.bundleID.isEmpty && seen.insert($0.bundleID).inserted }
        if !s.shortcut.isValid { s.shortcut = .defaultToggle }
        return s
    }

    public func isPaused(bundleID: String) -> Bool {
        pausedApps.contains { $0.bundleID == bundleID }
    }

    public mutating func addPausedApp(_ app: PausedApp) {
        guard !app.bundleID.isEmpty, !isPaused(bundleID: app.bundleID) else { return }
        pausedApps.append(app)
        pausedApps.sort { $0.name.lowercased() < $1.name.lowercased() }
    }

    public mutating func removePausedApp(bundleID: String) {
        pausedApps.removeAll { $0.bundleID == bundleID }
    }

    /// "One meme on every key" with this sound (it also plays for keys that
    /// have a sound of their own).
    public mutating func chooseMeme(id: String) {
        mode = .oneSound
        oneSound = .user(id)
        pickFirstSound = false
    }

    /// "One meme on every key" with a built-in sound.
    public mutating func chooseBuiltInSound(_ pack: BuiltInPack) {
        mode = .oneSound
        oneSound = .builtIn(pack)
        pickFirstSound = false
    }

    /// The meme, if it is one of the person's sounds.
    public var memeID: String? {
        if case .user(let id) = oneSound { return id }
        return nil
    }

    /// Keeps the meme pointing at a sound that exists. `soundIDs` are the
    /// person's sounds, in order. A meme that was removed becomes the first
    /// remaining sound, or the built-in click when none are left; settings
    /// moved over from 1.0 or 1.1 get the first sound. Returns whether
    /// anything changed.
    @discardableResult
    public mutating func settleOneSound(soundIDs: [String]) -> Bool {
        let before = self
        if pickFirstSound, let first = soundIDs.first {
            oneSound = .user(first)
            pickFirstSound = false
        }
        if let id = memeID, !soundIDs.contains(id) {
            oneSound = soundIDs.first.map { .user($0) } ?? .builtIn(builtInPack)
        }
        return self != before
    }

    /// Forget a sound that was removed: if it was the meme, the first
    /// remaining sound takes over (or the built-in click if none are left).
    public mutating func forgetUserSound(id: String, remaining: [String]) {
        guard memeID == id else { return }
        settleOneSound(soundIDs: remaining.filter { $0 != id })
    }

    public static func load(from store: KeyValueStore) -> Settings {
        guard let data = store.data(forKey: storageKey),
              let settings = try? JSONDecoder().decode(Settings.self, from: data) else {
            return Settings()
        }
        return settings
    }

    public func save(to store: KeyValueStore) {
        if let data = try? JSONEncoder().encode(self) {
            store.set(data, forKey: Settings.storageKey)
        }
    }
}
