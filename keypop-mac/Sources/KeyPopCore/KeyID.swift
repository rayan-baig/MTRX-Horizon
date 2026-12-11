import Foundation

/// A key on the keyboard, as KeyPop thinks about it: a lowercase character
/// ("a", "7", ";") or a named key ("space", "return", "backspace"...).
///
/// It is only ever used to pick a sound. KeyPop never stores, logs or sends
/// which keys were pressed.
public struct KeyID: RawRepresentable, Hashable, Codable, Comparable, Sendable {
    public let rawValue: String

    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }

    public static let space = KeyID("space")
    public static let returnKey = KeyID("return")
    public static let backspace = KeyID("backspace")
    public static let forwardDelete = KeyID("forward-delete")
    public static let tab = KeyID("tab")
    public static let escape = KeyID("escape")
    public static let arrowLeft = KeyID("arrow-left")
    public static let arrowRight = KeyID("arrow-right")
    public static let arrowUp = KeyID("arrow-up")
    public static let arrowDown = KeyID("arrow-down")

    public static func < (lhs: KeyID, rhs: KeyID) -> Bool { lhs.rawValue < rhs.rawValue }

    /// macOS virtual key codes (the Carbon kVK_* values), kept here so the
    /// mapping can be tested without AppKit.
    public enum KeyCode {
        public static let returnKey: UInt16 = 36
        public static let tab: UInt16 = 48
        public static let space: UInt16 = 49
        public static let delete: UInt16 = 51
        public static let escape: UInt16 = 53
        public static let keypadEnter: UInt16 = 76
        public static let forwardDelete: UInt16 = 117
        public static let left: UInt16 = 123
        public static let right: UInt16 = 124
        public static let down: UInt16 = 125
        public static let up: UInt16 = 126
    }

    /// The key for a key-down event: its virtual key code plus the
    /// characters it typed (NSEvent.charactersIgnoringModifiers).
    public static func from(keyCode: UInt16, characters: String?) -> KeyID {
        switch keyCode {
        case KeyCode.space: return .space
        case KeyCode.returnKey, KeyCode.keypadEnter: return .returnKey
        case KeyCode.delete: return .backspace
        case KeyCode.forwardDelete: return .forwardDelete
        case KeyCode.tab: return .tab
        case KeyCode.escape: return .escape
        case KeyCode.left: return .arrowLeft
        case KeyCode.right: return .arrowRight
        case KeyCode.up: return .arrowUp
        case KeyCode.down: return .arrowDown
        default: break
        }
        if let chars = characters?.lowercased(), chars.count == 1,
           let scalar = chars.unicodeScalars.first,
           scalar.value >= 0x20, scalar.value != 0x7F,
           !(0xF700...0xF8FF).contains(scalar.value) {
            // 0xF700...0xF8FF are the function keys (F1, Home, Page Up...).
            return KeyID(chars)
        }
        return KeyID("code-\(keyCode)")
    }

    /// The key a Thyonix Labs pad uses ("q", or " " for the space bar).
    public static func fromLabs(_ key: String) -> KeyID? {
        guard key.utf16.count == 1 else { return nil }
        if key == " " { return .space }
        if key == "\r" || key == "\n" { return .returnKey }
        return KeyID(key.lowercased())
    }

    /// Space, Return and Backspace: the keys that get their own sound variant.
    public var isSpecial: Bool {
        self == .space || self == .returnKey || self == .backspace
    }

    private static let names: [KeyID: String] = [
        .space: "Space",
        .returnKey: "Return",
        .backspace: "Delete (Backspace)",
        .forwardDelete: "Forward Delete",
        .tab: "Tab",
        .escape: "Esc",
        .arrowLeft: "Left Arrow",
        .arrowRight: "Right Arrow",
        .arrowUp: "Up Arrow",
        .arrowDown: "Down Arrow",
    ]

    /// A friendly name for menus ("A", "Space", "Return").
    public var displayName: String {
        if let name = KeyID.names[self] { return name }
        if rawValue.hasPrefix("code-") { return "Key \(rawValue.dropFirst(5))" }
        return rawValue.uppercased()
    }

    /// Keys you can give a sound to in "Your sounds".
    public static let assignable: [KeyID] = {
        var keys: [KeyID] = "abcdefghijklmnopqrstuvwxyz0123456789".map { KeyID(String($0)) }
        keys += [.space, .returnKey, .backspace, .tab]
        keys += ["-", "=", "[", "]", ";", "'", ",", ".", "/", "\\", "`"].map { KeyID($0) }
        return keys
    }()
}
