#if os(macOS)
import AppKit
import SwiftUI

/// Brings KeyPop to the front. On macOS 14 and newer `activate(ignoringOtherApps:)`
/// is ignored, so `activate()` is used there; `orderFrontRegardless` makes
/// sure the window shows even if macOS doesn't let KeyPop become active.
@MainActor
enum AppActivation {
    static func activate() {
        if #available(macOS 14.0, *) {
            NSApp.activate()
        } else {
            NSApp.activate(ignoringOtherApps: true)
        }
    }

    static func bringToFront(_ window: NSWindow) {
        activate()
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        window.orderFrontRegardless()
    }
}

/// Opens KeyPop's few windows (each SwiftUI content in a plain NSWindow).
@MainActor
final class WindowManager {
    private let controller: AppController
    private var windows: [String: NSWindow] = [:]

    init(controller: AppController) {
        self.controller = controller
    }

    /// The KeyPop window: shown every time someone opens KeyPop.
    func showHome() {
        let controller = self.controller
        show("home", title: "KeyPop", size: NSSize(width: 400, height: 470), resizable: false) {
            HomeView(controller: controller,
                     showSetup: { [weak self] in self?.showOnboarding() },
                     showSounds: { [weak self] in self?.showSounds() },
                     showSettings: { [weak self] in self?.showSettings() })
        }
    }

    func showOnboarding() {
        let controller = self.controller
        show("onboarding", title: "Welcome to KeyPop", size: NSSize(width: 560, height: 660), resizable: false) {
            OnboardingView(controller: controller, close: { [weak self] in self?.close("onboarding") })
        }
    }

    /// "Found your Thyonix Labs sounds. Add them?"
    func showLabsOffer() {
        let controller = self.controller
        show("labs", title: "Your Thyonix Labs Sounds", size: NSSize(width: 420, height: 300), resizable: false) {
            LabsOfferView(controller: controller, close: { [weak self] in self?.close("labs") })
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
        AppActivation.activate()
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
        if let window = windows[id] {
            AppActivation.bringToFront(window)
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
        windows[id] = window
        AppActivation.bringToFront(window)
    }
}
#endif
