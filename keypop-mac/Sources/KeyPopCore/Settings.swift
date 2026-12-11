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
    case memes
    case perKey = "per-key"
    case random
    case oneSound = "one-sound"
    case clickAndMemes = "click-memes"

    public var displayName: String {
        switch self {
        case .memes: return "Memes on every key"
        case .perKey: return "Per key"
        case .random: return "Random"
        case .oneSound: return "One sound"
        case .clickAndMemes: return "Click + memes"
        }
    }

    public var explanation: String {
        switch self {
        case .memes: return "Every key plays one of your own sounds. Keys from your Thyonix Labs file keep theirs; every other key always plays the same one of your memes. No clicks."
        case .perKey: return "Keys you gave a sound play it. Other keys play the built-in sound (or stay quiet)."
        case .random: return "Every key plays a random sound from your sounds."
        case .oneSound: return "Every key plays the same sound."
        case .clickAndMemes: return "Letters click. Space, Return and Delete play one of your sounds at random."
        }
    }

    /// Modes that can play the built-in clicks (everything but memes).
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
    /// 1: KeyPop 1.0 (no "schema" saved). 2: 1.1, where "Memes on every key" arrived.
    public static let currentSchema = 2
    public static let voiceRange = 1...16

    public var schema = Settings.currentSchema
    public var enabled = false
    public var mode: PlayMode = .memes
    public var builtInPack: BuiltInPack = .softThock
    public var unassignedKeys: UnassignedKeys = .builtInPack
    public var oneSound: SoundChoice = .builtIn(.softThock)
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
        case dockIcon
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
        // Settings from KeyPop 1.0 switch to "Memes on every key", once.
        if value(.schema, 1) < 2 { mode = .memes }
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

    /// Forget a sound that was removed (One sound mode falls back to the pack).
    public mutating func forgetUserSound(id: String) {
        if oneSound == .user(id) { oneSound = .builtIn(builtInPack) }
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
