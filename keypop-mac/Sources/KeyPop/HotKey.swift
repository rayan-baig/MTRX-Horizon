#if os(macOS)
import Carbon.HIToolbox
import KeyPopCore

/// The global on/off shortcut, registered with the system (Carbon hot keys).
/// The system takes only that exact key combination; every other key goes
/// where it always goes. It works even while KeyPop is off and doesn't need
/// Accessibility access.
final class HotKey {
    var onPress: (() -> Void)?

    private var hotKeyRef: EventHotKeyRef?
    private var handlerRef: EventHandlerRef?

    /// Registers the shortcut. Returns false if another app already uses it.
    @discardableResult
    func register(_ shortcut: Shortcut) -> Bool {
        unregister()
        installHandlerIfNeeded()
        let hotKeyID = EventHotKeyID(signature: OSType(0x4B50_4F50), id: 1) // 'KPOP'
        var ref: EventHotKeyRef?
        let status = RegisterEventHotKey(UInt32(shortcut.keyCode), HotKey.carbonModifiers(shortcut.modifiers),
                                         hotKeyID, GetApplicationEventTarget(), 0, &ref)
        guard status == noErr, let ref = ref else { return false }
        hotKeyRef = ref
        return true
    }

    func unregister() {
        if let ref = hotKeyRef {
            UnregisterEventHotKey(ref)
            hotKeyRef = nil
        }
    }

    deinit {
        unregister()
        if let handler = handlerRef { RemoveEventHandler(handler) }
    }

    fileprivate func fire() {
        onPress?()
    }

    private func installHandlerIfNeeded() {
        guard handlerRef == nil else { return }
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let me = Unmanaged.passUnretained(self).toOpaque()
        InstallEventHandler(GetApplicationEventTarget(), { _, _, userData in
            guard let userData = userData else { return OSStatus(eventNotHandledErr) }
            Unmanaged<HotKey>.fromOpaque(userData).takeUnretainedValue().fire()
            return OSStatus(noErr)
        }, 1, &spec, me, &handlerRef)
    }

    static func carbonModifiers(_ m: ShortcutModifiers) -> UInt32 {
        var out: UInt32 = 0
        if m.contains(.control) { out |= UInt32(controlKey) }
        if m.contains(.option) { out |= UInt32(optionKey) }
        if m.contains(.shift) { out |= UInt32(shiftKey) }
        if m.contains(.command) { out |= UInt32(cmdKey) }
        return out
    }
}
#endif
