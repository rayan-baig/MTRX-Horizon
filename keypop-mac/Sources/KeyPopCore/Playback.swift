import Foundation

/// What to play for one key press.
public enum PlayChoice: Equatable, Sendable {
    case silent
    case builtIn(BuiltInPack, BuiltInVariant)
    case user(String)
}

/// Picks the sound for a key press, following the play mode.
/// It only sees the key for this one press and keeps nothing about it,
/// apart from which random sound it played last (so it doesn't repeat).
public struct SoundPicker {
    private var lastUserID: String?
    private var lastVariant: Int?
    private var memeSounds: [UserSound] = []
    private var memeMap = MemeMap(sounds: [])

    public init() {}

    /// - Parameter sounds: the person's sounds that are loaded and playable.
    public mutating func choose<R: RandomNumberGenerator>(
        key: KeyID, settings: Settings, sounds: [UserSound], using rng: inout R
    ) -> PlayChoice {
        switch settings.mode {
        case .memes:
            // Only the person's own sounds, never a click; quiet until they add some.
            if let id = memeMapFor(sounds).soundID(for: key) { return .user(id) }
            return .silent

        case .perKey:
            if let sound = sounds.first(where: { $0.key == key }) { return .user(sound.id) }
            return settings.unassignedKeys == .silent ? .silent : builtIn(settings.builtInPack, key: key, using: &rng)

        case .random:
            if let id = randomUser(sounds, using: &rng) { return .user(id) }
            return builtIn(settings.builtInPack, key: key, using: &rng)

        case .oneSound:
            // Every key plays the picked meme. If it is gone (or can't be
            // played), the first remaining sound plays, else the built-in click.
            switch settings.oneSound {
            case .builtIn(let pack):
                return .builtIn(pack, .key(0))
            case .user(let id):
                if sounds.contains(where: { $0.id == id }) { return .user(id) }
                if let first = sounds.first { return .user(first.id) }
                return .builtIn(settings.builtInPack, .key(0))
            }

        case .clickAndMemes:
            if key.isSpecial, let id = randomUser(sounds, using: &rng) { return .user(id) }
            return builtIn(settings.builtInPack, key: key, using: &rng)
        }
    }

    /// The meme map, rebuilt only when the sounds (or their keys) change.
    mutating func memeMapFor(_ sounds: [UserSound]) -> MemeMap {
        if sounds != memeSounds {
            memeSounds = sounds
            memeMap = MemeMap(sounds: sounds)
        }
        return memeMap
    }

    /// A built-in sound: Space/Return/Backspace get theirs, other keys get
    /// one of the key variants (never the same one twice in a row).
    mutating func builtIn<R: RandomNumberGenerator>(_ pack: BuiltInPack, key: KeyID, using rng: inout R) -> PlayChoice {
        if let special = BuiltInVariant.special(for: key) { return .builtIn(pack, special) }
        let count = BuiltInVariant.keyVariantCount
        var i = Int.random(in: 0..<count, using: &rng)
        if count > 1, i == lastVariant { i = (i + 1 + Int.random(in: 0..<(count - 1), using: &rng)) % count }
        lastVariant = i
        return .builtIn(pack, .key(i))
    }

    mutating func randomUser<R: RandomNumberGenerator>(_ sounds: [UserSound], using rng: inout R) -> String? {
        guard !sounds.isEmpty else { return nil }
        if sounds.count == 1 { return sounds[0].id }
        var pick = sounds[Int.random(in: 0..<sounds.count, using: &rng)].id
        if pick == lastUserID {
            let others = sounds.filter { $0.id != lastUserID }
            if let other = others.randomElement(using: &rng) { pick = other.id }
        }
        lastUserID = pick
        return pick
    }
}

/// Hands out the player voices (a fixed pool, default 6). A voice is busy
/// until its sound would have finished. When all are busy the oldest is
/// reused. With "stop when another key plays", long clips still playing are
/// stopped as soon as any key plays.
public struct VoiceAllocator {
    public struct Voice: Equatable {
        public var start: Double = -1
        public var end: Double = -1
        public var isLong = false
    }

    public struct Allocation: Equatable {
        /// The voice to play on (interrupting whatever it was playing).
        public var voice: Int
        /// Other voices to stop now.
        public var stop: [Int]
    }

    public private(set) var voices: [Voice]

    public init(maxVoices: Int) {
        voices = Array(repeating: Voice(), count: VoiceAllocator.clamp(maxVoices))
    }

    public static func clamp(_ n: Int) -> Int { min(max(n, 1), 32) }

    public var count: Int { voices.count }

    public func busyCount(now: Double) -> Int {
        voices.filter { $0.end > now }.count
    }

    public mutating func allocate(now: Double, duration: Double, policy: LongSoundPolicy,
                                  longThreshold: Double = LongSoundPolicy.longThreshold) -> Allocation {
        var stop: [Int] = []
        if policy == .stopWhenAnotherPlays {
            for i in voices.indices where voices[i].isLong && voices[i].end > now {
                stop.append(i)
                voices[i].end = now
                voices[i].isLong = false
            }
        }
        // A free voice (the one idle longest), else the oldest busy one.
        let chosen: Int
        if let free = voices.indices.filter({ voices[$0].end <= now }).min(by: { voices[$0].start < voices[$1].start }) {
            chosen = free
        } else {
            chosen = voices.indices.min(by: { voices[$0].start < voices[$1].start }) ?? 0
        }
        stop.removeAll { $0 == chosen }
        let length = max(0, duration.isFinite ? duration : 0)
        voices[chosen] = Voice(start: now, end: now + length, isLong: length > longThreshold)
        return Allocation(voice: chosen, stop: stop)
    }

    /// Everything stopped (all voices free).
    public mutating func reset() {
        voices = Array(repeating: Voice(), count: voices.count)
    }
}
