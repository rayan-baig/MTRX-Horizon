#if os(macOS)
import AppKit
import SwiftUI

/// Opens KeyPop's few windows (each SwiftUI content in a plain NSWindow).
@MainActor
final class WindowManager {
    private let controller: AppController
    private var windows: [String: NSWindow] = [:]

    init(controller: AppController) {
        self.controller = controller
    }

    func showOnboarding() {
        let controller = self.controller
        show("onboarding", title: "Welcome to KeyPop", size: NSSize(width: 540, height: 560), resizable: false) {
            OnboardingView(controller: controller, close: { [weak self] in self?.close("onboarding") })
        }
    }

    func showSounds() {
        let controller = self.controller
        show("sounds", title: "Your Sounds", size: NSSize(width: 640, height: 460), resizable: true) {
            SoundsView(controller: controller)
        }
    }

    func showSettings() {
        let controller = self.controller
        show("settings", title: "KeyPop Settings", size: NSSize(width: 520, height: 640), resizable: true) {
            SettingsView(controller: controller)
        }
    }

    func showAbout() {
        NSApp.activate(ignoringOtherApps: true)
        let credits = NSAttributedString(
            string: "Made by Thyonix Labs.\nKeyPop never stores, logs or sends what you type.",
            attributes: [.font: NSFont.systemFont(ofSize: NSFont.smallSystemFontSize),
                         .foregroundColor: NSColor.secondaryLabelColor]
        )
        NSApp.orderFrontStandardAboutPanel(options: [
            .applicationName: "KeyPop",
            .applicationVersion: AppInfo.version,
            .version: AppInfo.build,
            .credits: credits,
        ])
    }

    func close(_ id: String) {
        windows[id]?.close()
    }

    private func show<Content: View>(_ id: String, title: String, size: NSSize, resizable: Bool,
                                     content: () -> Content) {
        NSApp.activate(ignoringOtherApps: true)
        if let window = windows[id] {
            window.makeKeyAndOrderFront(nil)
            return
        }
        let host = NSHostingController(rootView: content())
        let window = NSWindow(contentViewController: host)
        window.title = title
        var style: NSWindow.StyleMask = [.titled, .closable, .miniaturizable]
        if resizable { style.insert(.resizable) }
        window.styleMask = style
        window.isReleasedWhenClosed = false
        window.setContentSize(size)
        window.center()
        window.makeKeyAndOrderFront(nil)
        windows[id] = window
    }
}
#endif
