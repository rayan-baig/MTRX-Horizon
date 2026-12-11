#if os(macOS)
import AVFoundation
import KeyPopCore

/// Low-latency playback: AVAudioEngine with every sound decoded ahead of
/// time into buffers, and a small pool of player nodes (the voices).
///
///   players (voices) → voice mixer → peak limiter → main mixer (volume) → speakers
final class SoundEngine: NSObject {
    /// How loud the built-in clicks are next to normalised clips.
    static let builtInGain: Float = 0.6
    static let chimeGain: Float = 0.55

    struct Sound {
        let buffer: AVAudioPCMBuffer
        let duration: Double
        let gain: Float
    }

    let format: AVAudioFormat
    private let engine = AVAudioEngine()
    private let voiceMixer = AVAudioMixerNode()
    private let limiter: AVAudioUnitEffect
    private var players: [AVAudioPlayerNode] = []
    private var allocator = VoiceAllocator(maxVoices: 6)
    private var graphBuilt = false
    private var wantRunning = false

    private var builtIn: [BuiltInSoundKey: Sound] = [:]
    private var user: [String: Sound] = [:]
    private var chime: Sound?
    private var offChime: Sound?

    private(set) var maxVoices = 6
    private(set) var lastError: String?
    var longSounds: LongSoundPolicy = .stopWhenAnotherPlays
    private var volume: Float = 0.8
    private var limiterOn = true

    override init() {
        // A standard float format: 44.1 kHz stereo. Everything is converted to it.
        format = AVAudioFormat(standardFormatWithSampleRate: AudioMath.engineSampleRate, channels: 2)!
        let desc = AudioComponentDescription(componentType: kAudioUnitType_Effect,
                                             componentSubType: kAudioUnitSubType_PeakLimiter,
                                             componentManufacturer: kAudioUnitManufacturer_Apple,
                                             componentFlags: 0, componentFlagsMask: 0)
        limiter = AVAudioUnitEffect(audioComponentDescription: desc)
        super.init()
        NotificationCenter.default.addObserver(self, selector: #selector(configurationChanged(_:)),
                                               name: .AVAudioEngineConfigurationChange, object: engine)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: Settings

    func configure(volume: Double, limiter: Bool, maxVoices: Int, longSounds: LongSoundPolicy) {
        setVolume(volume)
        setLimiter(limiter)
        setMaxVoices(maxVoices)
        self.longSounds = longSounds
    }

    func setVolume(_ v: Double) {
        volume = Float(min(max(v, 0), 1))
        if graphBuilt { engine.mainMixerNode.outputVolume = volume }
    }

    func setLimiter(_ on: Bool) {
        limiterOn = on
        limiter.bypass = !on
    }

    func setMaxVoices(_ n: Int) {
        let count = VoiceAllocator.clamp(n)
        guard count != maxVoices || players.count != count else { return }
        maxVoices = count
        if graphBuilt { rebuildPlayers() } else { allocator = VoiceAllocator(maxVoices: count) }
    }

    // MARK: Running

    /// Builds the graph the first time and starts the engine.
    @discardableResult
    func start() -> Bool {
        wantRunning = true
        buildGraphIfNeeded()
        return ensureRunning()
    }

    func stop() {
        wantRunning = false
        stopAllVoices()
        if engine.isRunning { engine.stop() }
    }

    var isRunning: Bool { engine.isRunning }

    private func ensureRunning() -> Bool {
        if engine.isRunning { return true }
        guard graphBuilt else { return false }
        do {
            engine.prepare()
            try engine.start()
            for p in players { p.play() }
            lastError = nil
            return true
        } catch {
            lastError = error.localizedDescription
            return false
        }
    }

    private func buildGraphIfNeeded() {
        guard !graphBuilt else { return }
        renderBuiltInsIfNeeded()
        engine.attach(voiceMixer)
        engine.attach(limiter)
        engine.connect(voiceMixer, to: limiter, format: format)
        engine.connect(limiter, to: engine.mainMixerNode, format: format)
        engine.mainMixerNode.outputVolume = volume
        limiter.bypass = !limiterOn
        graphBuilt = true
        rebuildPlayers()
    }

    private func rebuildPlayers() {
        for p in players {
            p.stop()
            engine.detach(p)
        }
        players = (0..<maxVoices).map { _ in AVAudioPlayerNode() }
        for p in players {
            engine.attach(p)
            engine.connect(p, to: voiceMixer, format: format)
        }
        if engine.isRunning { for p in players { p.play() } }
        allocator = VoiceAllocator(maxVoices: maxVoices)
    }

    /// Headphones plugged in, speakers changed...: the engine stops itself,
    /// so start it again.
    @objc private func configurationChanged(_ note: Notification) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.wantRunning else { return }
            self.allocator.reset()
            _ = self.ensureRunning()
        }
    }

    // MARK: Sounds

    func renderBuiltInsIfNeeded() {
        guard builtIn.isEmpty else { return }
        for pack in BuiltInPack.allCases {
            for variant in BuiltInVariant.all {
                let mono = Synth.render(pack, variant)
                if let s = makeSound(left: mono, right: mono, gain: SoundEngine.builtInGain) {
                    builtIn[BuiltInSoundKey(pack, variant)] = s
                }
            }
        }
        let on = Synth.powerOnChime()
        chime = makeSound(left: on, right: on, gain: SoundEngine.chimeGain)
        let off = Synth.powerOffChime()
        offChime = makeSound(left: off, right: off, gain: SoundEngine.chimeGain)
    }

    var builtInSoundCount: Int { builtIn.count }

    func setUserSounds(_ prepared: [String: PreparedAudio]) {
        var out: [String: Sound] = [:]
        for (id, p) in prepared {
            if let s = makeSound(left: p.left, right: p.right, gain: p.gain) { out[id] = s }
        }
        user = out
    }

    func removeUserSound(id: String) {
        user[id] = nil
    }

    func hasUserSound(id: String) -> Bool {
        user[id] != nil
    }

    func makeSound(left: [Float], right: [Float], gain: Float) -> Sound? {
        let frames = min(left.count, right.count)
        guard frames > 0,
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(frames)),
              let data = buffer.floatChannelData else { return nil }
        buffer.frameLength = AVAudioFrameCount(frames)
        let l = data[0], r = data[1]
        left.withUnsafeBufferPointer { src in
            for i in 0..<frames { l[i] = src[i] }
        }
        right.withUnsafeBufferPointer { src in
            for i in 0..<frames { r[i] = src[i] }
        }
        return Sound(buffer: buffer, duration: Double(frames) / format.sampleRate, gain: gain)
    }

    // MARK: Playing

    func play(_ choice: PlayChoice) {
        switch choice {
        case .silent:
            return
        case .builtIn(let pack, let variant):
            if let s = builtIn[BuiltInSoundKey(pack, variant)] { play(s) }
        case .user(let id):
            if let s = user[id] { play(s) }
        }
    }

    func playChime() {
        if let s = chime { play(s) }
    }

    func playOffChime() {
        if let s = offChime { play(s) }
    }

    func stopAllVoices() {
        for p in players where p.isPlaying {
            p.stop()
            if engine.isRunning { p.play() }
        }
        allocator.reset()
    }

    private func play(_ sound: Sound) {
        guard ensureRunning(), !players.isEmpty else { return }
        let now = ProcessInfo.processInfo.systemUptime
        let a = allocator.allocate(now: now, duration: sound.duration, policy: longSounds)
        for i in a.stop where i < players.count {
            players[i].stop()
            players[i].play()
        }
        guard a.voice < players.count else { return }
        let player = players[a.voice]
        player.volume = sound.gain
        player.scheduleBuffer(sound.buffer, at: nil, options: .interrupts, completionHandler: nil)
        if !player.isPlaying { player.play() }
    }
}
#endif
