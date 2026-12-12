#if os(macOS)
import AppKit
import ApplicationServices
import CoreGraphics
import UniformTypeIdentifiers
import KeyPopCore

/// The heart of the app: settings, the key monitor, the sounds and the
/// Accessibility check. Everything here runs on the main thread.
@MainActor
final class AppController: ObservableObject {
    @Published var settings: Settings {
        didSet { settingsChanged(from: oldValue) }
    }
    @Published private(set) var library: SoundLibrary
    @Published private(set) var trusted: Bool
    /// Input Monitoring (newer macOS versions can ask for it to hear keys in other apps).
    @Published private(set) var listenAccess: Bool
    @Published private(set) var failedSoundIDs: Set<String> = []
    @Published private(set) var loadingSounds = false
    @Published private(set) var isRecordingShortcut = false
    @Published private(set) var shortcutProblem: String?
    @Published var startAtLogin: Bool {
        didSet { if !syncingLoginItem { applyLoginItem() } }
    }
    @Published private(set) var loginItemNeedsApproval = false
    @Published private(set) var loginItemProblem: String?
    /// Thyonix Labs sounds found in Downloads, Desktop or Documents, ready to add.
    @Published private(set) var labsOffer: LabsOffer?
    @Published private(set) var scanningForLabs = false
    /// "Every key now plays “Bruh”", after a meme is picked.
    @Published private(set) var memeStatus: String?

    /// Called when the menu bar icon should be redrawn.
    var onStateChange: (() -> Void)?
    /// Called when the Accessibility window should be shown.
    var onNeedsOnboarding: (() -> Void)?
    /// Called when the KeyPop window should be shown.
    var onShowHome: (() -> Void)?
    /// Called when Thyonix Labs sounds were found and should be offered.
    var onShowLabsOffer: (() -> Void)?

    let engine = SoundEngine()
    let store: SoundStore
    private let defaults = UserDefaults.standard
    private let hotKey = HotKey()
    private var picker = SoundPicker()
    private var rng = SystemRandomNumberGenerator()
    private var globalMonitor: Any?
    private var localMonitor: Any?
    private var recorderMonitor: Any?
    private var accessTicker: Ticker?
    private var restTicker: Ticker?
    private var playable: [UserSound] = []
    private var loadGeneration = 0
    private var syncingLoginItem = false
    private var scannedForLabs = false
    private var pendingLabsFallback: LabsScanFallback?
    /// Turning on by picking a meme: the meme plays instead of the chime.
    private var skipChime = false

    static let accessibilitySettingsURL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!
    static let inputMonitoringSettingsURL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")!

    init() {
        let store = SoundStore()
        self.store = store
        settings = Settings.load(from: UserDefaults.standard)
        library = store.loadLibrary()
        trusted = AXIsProcessTrusted()
        listenAccess = CGPreflightListenEventAccess()
        startAtLogin = LoginItem.isEnabled
        hotKey.onPress = { [weak self] in
            self?.toggleEnabled()
        }
        accessTicker = Ticker { [weak self] in
            self?.checkAccess()
        }
        restTicker = Ticker { [weak self] in
            self?.stopEngineIfOff()
        }
    }

    // MARK: Lifecycle

    /// - Parameter openedByUser: false when macOS started KeyPop at login;
    ///   then the KeyPop window stays closed.
    func start(openedByUser: Bool) {
        engine.configure(volume: settings.volume, limiter: settings.limiter,
                         maxVoices: settings.maxVoices, longSounds: settings.longSounds)
        // Settings from 1.1 get their first sound as the meme; a meme that
        // went missing falls back to the first sound.
        settleMeme()
        registerHotKey()
        syncLoginItem()
        accessTicker?.start(every: 1.0)
        reloadUserSounds()
        applyDockIcon()
        // Opening KeyPop is never silent: its window shows every time.
        if openedByUser { onShowHome?() }
        if settings.enabled { applyEnabled(sound: true, byUser: false) }
        let needsAccess = openedByUser ? !hasAllAccess : !trusted
        if !settings.onboardingSeen || needsAccess {
            onNeedsOnboarding?()
            if !settings.onboardingSeen { settings.onboardingSeen = true }
        }
        // No sounds yet: look once for a downloaded Thyonix Labs file.
        if library.sounds.isEmpty { findLabsFiles(ifNoneFound: .doNothing) }
        onStateChange?()
    }

    func shutdown() {
        removeMonitors()
        hotKey.unregister()
        accessTicker?.stop()
        restTicker?.stop()
        engine.stop()
    }

    // MARK: On / off

    func toggleEnabled() {
        settings.enabled.toggle()
    }

    func setEnabled(_ on: Bool) {
        if settings.enabled != on { settings.enabled = on }
    }

    /// - Parameter byUser: turned on just now (not KeyPop starting up on).
    private func applyEnabled(sound: Bool, byUser: Bool) {
        restTicker?.stop()
        if settings.enabled {
            engine.start()
            if sound { engine.playChime() }
            if canHearKeys { installMonitors() }
            if byUser {
                if !hasAllAccess {
                    // The welcome window also has the "Add your memes" step.
                    onNeedsOnboarding?()
                } else if needsMemes {
                    // Memes mode with nothing to play yet: help add some.
                    Task { @MainActor [weak self] in self?.addYourMemes() }
                }
            }
        } else {
            removeMonitors()
            engine.stopAllVoices()
            if sound { engine.playOffChime() }
            // Let the "off" sound finish, then rest the audio hardware.
            restTicker?.once(after: 1.0)
        }
    }

    private func stopEngineIfOff() {
        if !settings.enabled { engine.stop() }
    }

    private func settingsChanged(from old: Settings) {
        settings.save(to: defaults)
        if old.volume != settings.volume { engine.setVolume(settings.volume) }
        if old.limiter != settings.limiter { engine.setLimiter(settings.limiter) }
        if old.maxVoices != settings.maxVoices { engine.setMaxVoices(settings.maxVoices) }
        if old.longSounds != settings.longSounds { engine.longSounds = settings.longSounds }
        if old.normalize != settings.normalize { reloadUserSounds() }
        if old.shortcut != settings.shortcut || old.shortcutEnabled != settings.shortcutEnabled { registerHotKey() }
        if old.enabled != settings.enabled { applyEnabled(sound: !skipChime, byUser: true) }
        if old.dockIcon != settings.dockIcon { applyDockIcon() }
        onStateChange?()
    }

    // MARK: Accessibility and Input Monitoring

    /// Either one lets the key monitor hear other apps (which one is needed
    /// depends on the macOS version), so the monitor runs with either.
    var canHearKeys: Bool { trusted || listenAccess }
    var hasAllAccess: Bool { trusted && listenAccess }

    /// Asks macOS for Accessibility access and opens the right Settings page.
    func requestAccessibility() {
        let options = ["AXTrustedCheckOptionPrompt": true] as CFDictionary
        trusted = AXIsProcessTrustedWithOptions(options)
        _ = NSWorkspace.shared.open(AppController.accessibilitySettingsURL)
    }

    /// Asks macOS for Input Monitoring access and opens the right Settings page.
    func requestInputMonitoring() {
        if !CGPreflightListenEventAccess() {
            _ = CGRequestListenEventAccess()
        }
        _ = NSWorkspace.shared.open(AppController.inputMonitoringSettingsURL)
        checkAccess()
    }

    /// Polled every second: notices when access is granted (or taken away),
    /// so the key monitor starts again without a restart.
    private func checkAccess() {
        let nowTrusted = AXIsProcessTrusted()
        let nowListen = CGPreflightListenEventAccess()
        guard nowTrusted != trusted || nowListen != listenAccess else { return }
        trusted = nowTrusted
        listenAccess = nowListen
        if settings.enabled && canHearKeys {
            installMonitors() // fresh monitors pick up the new access
        } else {
            removeMonitors()
        }
        applyDockIcon()
        onStateChange?()
    }

    // MARK: Dock icon

    /// Set up: Accessibility allowed and some sounds added.
    var isSetUp: Bool { trusted && !library.sounds.isEmpty }

    var showsDockIcon: Bool { settings.dockIcon.isVisible(setUp: isSetUp) }

    func setDockIcon(_ visible: Bool) {
        settings.dockIcon = visible ? .show : .hide
    }

    /// A Dock icon as well as the menu bar one, so KeyPop can always be found
    /// (the menu bar icon can hide behind the notch).
    func applyDockIcon() {
        let policy: NSApplication.ActivationPolicy = showsDockIcon ? .regular : .accessory
        guard NSApp.activationPolicy() != policy else { return }
        let wasActive = NSApp.isActive
        NSApp.setActivationPolicy(policy)
        if wasActive {
            // Leaving the Dock can send KeyPop to the back; keep its window in front.
            Task { @MainActor in
                AppActivation.activate()
                NSApp.keyWindow?.orderFrontRegardless()
            }
        }
    }

    // MARK: Memes

    /// A meme mode with no sounds to play yet.
    var needsMemes: Bool {
        library.sounds.isEmpty && (settings.mode == .oneSound || settings.mode == .memes)
    }

    /// The sound every key plays in "One meme on every key" (nil when it is
    /// a built-in sound or another mode is on).
    var currentMeme: UserSound? {
        guard settings.mode == .oneSound, let id = settings.memeID else { return nil }
        return library.sound(id: id)
    }

    /// Picking a meme in the KeyPop window or the menu bar: every key plays
    /// it from now on. It plays once, and KeyPop turns on if it was off.
    func chooseMeme(_ id: String) {
        guard let sound = library.sound(id: id) else { return }
        var s = settings
        s.chooseMeme(id: id)
        let turningOn = !s.enabled
        s.enabled = true
        skipChime = turningOn
        settings = s
        skipChime = false
        memeStatus = "Every key now plays “\(sound.name)”"
        preview(id)
    }

    /// "One meme on every key" with a built-in sound (from Settings).
    func chooseBuiltInSound(_ pack: BuiltInPack) {
        settings.chooseBuiltInSound(pack)
        memeStatus = nil
        preview(pack: pack)
    }

    /// Keeps the meme on a sound that exists (see Settings.settleOneSound).
    private func settleMeme() {
        var s = settings
        guard s.settleOneSound(soundIDs: library.sounds.map { $0.id }) else { return }
        settings = s
        memeStatus = currentMeme.map { "Every key now plays “\($0.name)”" }
    }

    /// After the first sounds are added (or for settings moved over from
    /// 1.1): the first new sound becomes the meme on every key.
    private func pickFirstMeme(from added: [UserSound], force: Bool) {
        guard let first = added.first, force || settings.pickFirstSound else { return }
        settings.chooseMeme(id: first.id)
        memeStatus = "Every key now plays “\(first.name)”"
    }

    /// "Add your memes…": offer a downloaded Thyonix Labs file if there is
    /// one, otherwise choose sounds.
    func addYourMemes() {
        findLabsFiles(ifNoneFound: .chooseSounds)
    }

    enum LabsScanFallback {
        case doNothing
        case chooseSounds
        case explain
    }

    struct LabsOffer {
        let url: URL
        let result: LabsImportResult
        var added: Int?

        var count: Int { result.items.count }
        var fileName: String { url.lastPathComponent }
    }

    /// The folders a Labs download usually ends up in.
    static func labsFolders() -> [URL] {
        let fm = FileManager.default
        return [FileManager.SearchPathDirectory.downloadsDirectory, .desktopDirectory, .documentDirectory]
            .compactMap { fm.urls(for: $0, in: .userDomainMask).first }
    }

    /// Looks in Downloads, Desktop and Documents (not their subfolders) for
    /// Thyonix Labs files with sounds KeyPop doesn't have yet. macOS may ask
    /// once whether KeyPop may look in those folders. On its own KeyPop only
    /// looks once per launch, and only while it has no sounds.
    func findLabsFiles(ifNoneFound fallback: LabsScanFallback) {
        if fallback == .doNothing && (scannedForLabs || !library.sounds.isEmpty) { return }
        guard !scanningForLabs else {
            // Already looking: answer the person when that finishes.
            if fallback != .doNothing { pendingLabsFallback = fallback }
            return
        }
        scannedForLabs = true
        scanningForLabs = true
        let folders = AppController.labsFolders()
        let imported = Set(library.sounds.compactMap { $0.labs })
        DispatchQueue.global(qos: .userInitiated).async {
            let found = LabsFinder.findNew(in: folders, imported: imported)
            Task { @MainActor in
                self.finishLabsScan(found, fallback: fallback)
            }
        }
    }

    private func finishLabsScan(_ found: LabsFinder.Found?, fallback scanFallback: LabsScanFallback) {
        scanningForLabs = false
        let fallback = pendingLabsFallback ?? scanFallback
        pendingLabsFallback = nil
        if let found = found {
            labsOffer = LabsOffer(url: found.url, result: found.result, added: nil)
            onShowLabsOffer?()
            return
        }
        switch fallback {
        case .doNothing:
            break
        case .chooseSounds:
            addSoundsPanel()
        case .explain:
            AppActivation.activate()
            let alert = NSAlert()
            alert.messageText = "No new Thyonix Labs sounds found"
            alert.informativeText = "KeyPop looked in Downloads, Desktop and Documents for “Thyonix Labs - My Sounds.html” or a .tlpack file with sounds it doesn't have yet. You can choose the file yourself."
            alert.addButton(withTitle: "Choose File…")
            alert.addButton(withTitle: "Cancel")
            if alert.runModal() == .alertFirstButtonReturn { importLabsPanel() }
        }
    }

    /// The big "Add" button in the found-sounds window: adds them, makes the
    /// first one the meme on every key and turns KeyPop on.
    func addLabsOffer() {
        guard var offer = labsOffer, offer.added == nil else { return }
        let added = addLabsItems(offer.result, pickFirst: true)
        offer.added = added
        labsOffer = offer
        if added > 0 {
            setEnabled(true)
        }
    }

    func dismissLabsOffer() {
        labsOffer = nil
    }

    // MARK: Listening to keys

    private func installMonitors() {
        removeMonitors()
        globalMonitor = NSEvent.addGlobalMonitorForEvents(matching: [.keyDown]) { [weak self] event in
            self?.handleKey(event)
        }
        // KeyPop's own windows (the global monitor never sees those).
        localMonitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown]) { [weak self] event in
            self?.handleKey(event)
            return event
        }
    }

    private func removeMonitors() {
        if let m = globalMonitor { NSEvent.removeMonitor(m) }
        if let m = localMonitor { NSEvent.removeMonitor(m) }
        globalMonitor = nil
        localMonitor = nil
    }

    var isListening: Bool { globalMonitor != nil }

    /// One key press. The key is used only to choose a sound, then forgotten:
    /// nothing about it is stored, logged or sent.
    private func handleKey(_ event: NSEvent) {
        guard settings.enabled, !isRecordingShortcut else { return }
        if settings.ignoreRepeats && event.isARepeat { return }
        if !settings.pausedApps.isEmpty,
           let front = NSWorkspace.shared.frontmostApplication?.bundleIdentifier,
           settings.isPaused(bundleID: front) {
            return
        }
        let key = KeyID.from(keyCode: event.keyCode, characters: event.charactersIgnoringModifiers)
        let choice = picker.choose(key: key, settings: settings, sounds: playable, using: &rng)
        engine.play(choice)
    }

    // MARK: Shortcut

    private func registerHotKey() {
        hotKey.unregister()
        shortcutProblem = nil
        guard settings.shortcutEnabled, !isRecordingShortcut else { return }
        if !hotKey.register(settings.shortcut) {
            shortcutProblem = "\(settings.shortcut.displayString) is already used by another app. Pick another shortcut."
        }
    }

    func beginRecordingShortcut() {
        guard !isRecordingShortcut else { return }
        isRecordingShortcut = true
        hotKey.unregister()
        recorderMonitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown]) { [weak self] event in
            guard let self = self else { return event }
            return self.recordShortcut(event) ? nil : event
        }
    }

    func cancelRecordingShortcut() {
        endRecordingShortcut()
    }

    private func recordShortcut(_ event: NSEvent) -> Bool {
        if event.keyCode == KeyID.KeyCode.escape {
            endRecordingShortcut()
            return true
        }
        let shortcut = Shortcut(keyCode: event.keyCode, modifiers: ShortcutModifiers(event.modifierFlags))
        guard shortcut.isValid else {
            NSSound.beep() // needs ⌃, ⌥ or ⌘
            return true
        }
        endRecordingShortcut()
        settings.shortcut = shortcut
        settings.shortcutEnabled = true
        return true
    }

    private func endRecordingShortcut() {
        if let m = recorderMonitor { NSEvent.removeMonitor(m) }
        recorderMonitor = nil
        isRecordingShortcut = false
        registerHotKey()
    }

    // MARK: Start at login

    private func applyLoginItem() {
        loginItemProblem = nil
        do {
            try LoginItem.set(startAtLogin)
        } catch {
            loginItemProblem = "Couldn't change this: \(error.localizedDescription)"
        }
        syncLoginItem()
    }

    func syncLoginItem() {
        syncingLoginItem = true
        startAtLogin = LoginItem.isEnabled || LoginItem.needsApproval
        loginItemNeedsApproval = LoginItem.needsApproval
        syncingLoginItem = false
    }

    // MARK: Pause in apps

    func runningAppChoices() -> [PausedApp] {
        let mine = Bundle.main.bundleIdentifier
        var seen = Set<String>()
        return NSWorkspace.shared.runningApplications.compactMap { app -> PausedApp? in
            guard app.activationPolicy == .regular, let id = app.bundleIdentifier, id != mine,
                  !settings.isPaused(bundleID: id), seen.insert(id).inserted else { return nil }
            return PausedApp(bundleID: id, name: app.localizedName ?? id)
        }.sorted { $0.name.lowercased() < $1.name.lowercased() }
    }

    func addPausedApp(_ app: PausedApp) {
        settings.addPausedApp(app)
    }

    func removePausedApp(_ bundleID: String) {
        settings.removePausedApp(bundleID: bundleID)
    }

    func choosePausedApp() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.application]
        panel.directoryURL = URL(fileURLWithPath: "/Applications")
        panel.allowsMultipleSelection = true
        panel.message = "Choose apps where KeyPop should stay quiet"
        panel.prompt = "Pause in these apps"
        AppActivation.activate()
        guard panel.runModal() == .OK else { return }
        for url in panel.urls {
            guard let id = Bundle(url: url)?.bundleIdentifier else { continue }
            let name = FileManager.default.displayName(atPath: url.path).replacingOccurrences(of: ".app", with: "")
            settings.addPausedApp(PausedApp(bundleID: id, name: name))
        }
    }

    // MARK: Your sounds

    private func saveLibrary() {
        store.save(library)
        refreshPlayable()
        applyDockIcon()
    }

    private func refreshPlayable() {
        playable = library.sounds.filter { engine.hasUserSound(id: $0.id) }
    }

    /// Decodes every sound file on a background queue, then swaps them in.
    func reloadUserSounds() {
        loadGeneration += 1
        let generation = loadGeneration
        let jobs = library.sounds.map {
            SoundJob(id: $0.id, url: store.url(for: $0), trimStart: $0.trimStart, trimEnd: $0.trimEnd, gain: $0.gain)
        }
        let normalize = settings.normalize
        loadingSounds = true
        DispatchQueue.global(qos: .userInitiated).async {
            var ok: [String: PreparedAudio] = [:]
            var failed = Set<String>()
            for job in jobs {
                if let prepared = AudioDecoding.prepare(job, normalize: normalize) {
                    ok[job.id] = prepared
                } else {
                    failed.insert(job.id)
                }
            }
            let loaded = ok
            let broken = failed
            Task { @MainActor in
                self.finishLoading(generation: generation, loaded: loaded, failed: broken)
            }
        }
    }

    private func finishLoading(generation: Int, loaded: [String: PreparedAudio], failed: Set<String>) {
        guard generation == loadGeneration else { return }
        engine.setUserSounds(loaded)
        failedSoundIDs = failed
        loadingSounds = false
        refreshPlayable()
    }

    /// "Add sounds...": audio files, folders of them, or a Thyonix Labs file.
    func addSoundsPanel() {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = true
        panel.allowsMultipleSelection = true
        panel.allowedContentTypes = [.audio] + AppController.labsContentTypes
        panel.message = "Choose sounds (MP3, M4A, WAV, AIFF, CAF), a folder of sounds, or your Thyonix Labs file"
        panel.prompt = "Add"
        AppActivation.activate()
        guard panel.runModal() == .OK else { return }
        let labsFiles = panel.urls.filter { AppController.isLabsFile($0) }
        let others = panel.urls.filter { !AppController.isLabsFile($0) }
        for url in labsFiles { importLabsFile(url) }
        if !others.isEmpty { addSounds(from: others) }
    }

    static let labsContentTypes: [UTType] =
        [.html, .json] + [UTType(filenameExtension: "tlpack", conformingTo: .data)].compactMap { $0 }

    static func isLabsFile(_ url: URL) -> Bool {
        ["tlpack", "html", "htm", "json"].contains(url.pathExtension.lowercased())
    }

    func addSounds(from urls: [URL]) {
        let files = expandAudioFiles(urls)
        guard !files.isEmpty else {
            showAlert("No sounds found", "KeyPop can use MP3, M4A, WAV, AIFF and CAF files.")
            return
        }
        let wasEmpty = library.sounds.isEmpty
        var added: [UserSound] = []
        for url in files.prefix(300) {
            let name = Labels.fromFilename(url.lastPathComponent, index: library.sounds.count)
            guard let fileName = try? store.copyIn(url, name: name) else { continue }
            let sound = UserSound(id: UUID().uuidString, name: name, fileName: fileName)
            library.add(sound)
            added.append(sound)
        }
        saveLibrary()
        reloadUserSounds()
        if added.isEmpty {
            showAlert("Couldn't add those sounds", "KeyPop couldn't copy them into its Sounds folder.")
        } else {
            // The first sounds: the first one plays on every key.
            pickFirstMeme(from: added, force: wasEmpty)
        }
    }

    private func expandAudioFiles(_ urls: [URL]) -> [URL] {
        let fm = FileManager.default
        var out: [URL] = []
        for url in urls {
            var isDir: ObjCBool = false
            guard fm.fileExists(atPath: url.path, isDirectory: &isDir) else { continue }
            if isDir.boolValue {
                let items = fm.enumerator(at: url, includingPropertiesForKeys: nil,
                                          options: [.skipsHiddenFiles, .skipsPackageDescendants])
                while let item = items?.nextObject() as? URL {
                    if KeyPopCore.AudioFormat.isAddable(fileExtension: item.pathExtension) { out.append(item) }
                }
            } else if KeyPopCore.AudioFormat.isAddable(fileExtension: url.pathExtension) {
                out.append(url)
            }
        }
        return out.sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
    }

    /// "Import Thyonix Labs file...": a .tlpack or the Labs single-file HTML.
    func importLabsPanel() {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.allowedContentTypes = AppController.labsContentTypes
        panel.message = "Choose your “Thyonix Labs - My Sounds.html” or a .tlpack file"
        panel.prompt = "Import"
        AppActivation.activate()
        guard panel.runModal() == .OK, let url = panel.url else { return }
        importLabsFile(url)
    }

    func importLabsFile(_ url: URL) {
        let data: Data
        do {
            data = try Data(contentsOf: url, options: .mappedIfSafe)
        } catch {
            showAlert("Couldn't open that file", error.localizedDescription)
            return
        }
        let result: LabsImportResult
        do {
            result = try LabsImporter.parse(data)
        } catch let error as LabsImportError {
            showAlert("That's not a Thyonix Labs sound file", error.message)
            return
        } catch {
            showAlert("Couldn't read that file", error.localizedDescription)
            return
        }
        let added = addLabsItems(result)
        showAlert(added == 0 ? "No sounds added" : "Sounds added", result.summary)
    }

    /// Saves the sounds of a Labs pack into the Sounds folder, each on its Labs
    /// key. Returns how many were added.
    @discardableResult
    func addLabsItems(_ result: LabsImportResult, pickFirst: Bool = false) -> Int {
        let wasEmpty = library.sounds.isEmpty
        var imported: [UserSound] = []
        for item in result.items {
            guard let fileName = try? store.write(item.audio, name: item.label, ext: item.format.fileExtension) else { continue }
            imported.append(UserSound(id: UUID().uuidString, name: item.label, fileName: fileName, key: item.key,
                                      gain: item.gain, trimStart: item.trimStart, trimEnd: item.trimEnd,
                                      labs: item.origin))
        }
        let replaced = library.mergeLabsImport(imported)
        for old in replaced { store.delete(fileName: old.fileName) }
        // A meme that was imported again stays the meme (as its new copy).
        if let memeID = settings.memeID, let old = replaced.first(where: { $0.id == memeID }),
           let fresh = imported.first(where: { $0.labs == old.labs }) {
            settings.oneSound = .user(fresh.id)
        }
        saveLibrary()
        reloadUserSounds()
        // The first sounds: the first one plays on every key.
        pickFirstMeme(from: imported, force: wasEmpty || pickFirst)
        settleMeme()
        return imported.count
    }

    func rename(_ id: String, to name: String) {
        if library.rename(id: id, to: name) { saveLibrary() }
    }

    func assignKey(_ key: KeyID?, to id: String) {
        library.assign(key: key, to: id)
        saveLibrary()
    }

    func removeSound(_ id: String) {
        guard let sound = library.remove(id: id) else { return }
        store.delete(fileName: sound.fileName)
        engine.removeUserSound(id: id)
        failedSoundIDs.remove(id)
        // The meme was removed: the first remaining sound (or the click) takes over.
        let wasMeme = settings.memeID == id
        settings.forgetUserSound(id: id, remaining: library.sounds.map { $0.id })
        if wasMeme { memeStatus = currentMeme.map { "Every key now plays “\($0.name)”" } }
        saveLibrary()
    }

    func preview(_ id: String) {
        engine.start()
        engine.play(.user(id))
        scheduleRestIfOff()
    }

    func preview(pack: BuiltInPack) {
        engine.start()
        engine.play(.builtIn(pack, .key(0)))
        scheduleRestIfOff()
    }

    private func scheduleRestIfOff() {
        guard !settings.enabled else { return }
        restTicker?.once(after: 20)
    }

    func revealSoundsFolder() {
        NSWorkspace.shared.activateFileViewerSelecting([store.soundsFolder])
    }

    func showAlert(_ title: String, _ text: String) {
        AppActivation.activate()
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = text
        alert.addButton(withTitle: "OK")
        alert.runModal()
    }
}

/// Calls an action from a Timer (a repeating check, or once after a delay).
final class Ticker: NSObject {
    private let action: () -> Void
    private var timer: Timer?

    init(_ action: @escaping () -> Void) {
        self.action = action
        super.init()
    }

    func start(every interval: TimeInterval) {
        stop()
        timer = Timer.scheduledTimer(timeInterval: interval, target: self, selector: #selector(fire),
                                     userInfo: nil, repeats: true)
    }

    func once(after delay: TimeInterval) {
        stop()
        timer = Timer.scheduledTimer(timeInterval: delay, target: self, selector: #selector(fire),
                                     userInfo: nil, repeats: false)
    }

    func stop() {
        timer?.invalidate()
        timer = nil
    }

    @objc private func fire() {
        action()
    }
}

extension ShortcutModifiers {
    init(_ flags: NSEvent.ModifierFlags) {
        var m: ShortcutModifiers = []
        if flags.contains(.control) { m.insert(.control) }
        if flags.contains(.option) { m.insert(.option) }
        if flags.contains(.shift) { m.insert(.shift) }
        if flags.contains(.command) { m.insert(.command) }
        self = m
    }
}
#endif
