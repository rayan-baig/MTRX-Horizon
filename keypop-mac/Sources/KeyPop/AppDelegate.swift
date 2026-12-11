#if os(macOS)
import AppKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private var controller: AppController?
    private var windows: WindowManager?
    private var statusMenu: StatusMenuController?
    private var launchedAtLogin = false

    func applicationWillFinishLaunching(_ notification: Notification) {
        launchedAtLogin = LaunchKind.isLoginLaunch()
        MainMenu.install()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let background = launchedAtLogin || LaunchKind.isLoginLaunch()
            || CommandLine.arguments.contains("--background")
        let controller = AppController()
        let windows = WindowManager(controller: controller)
        controller.onNeedsOnboarding = { [weak windows] in windows?.showOnboarding() }
        controller.onShowHome = { [weak windows] in windows?.showHome() }
        controller.onShowLabsOffer = { [weak windows] in windows?.showLabsOffer() }
        statusMenu = StatusMenuController(controller: controller, windows: windows)
        self.controller = controller
        self.windows = windows
        controller.start(openedByUser: !background)
    }

    /// KeyPop opened again while it is running (double-clicked in Finder or
    /// Launchpad, or its Dock icon clicked): show the KeyPop window.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        windows?.showHome()
        return false
    }

    func applicationWillTerminate(_ notification: Notification) {
        controller?.shutdown()
    }

    // A menu-bar app keeps running when its windows close.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    // MARK: Main menu actions (the menu shows while KeyPop has a Dock icon)

    @objc func showHomeWindow(_ sender: Any?) { windows?.showHome() }
    @objc func showSettingsWindow(_ sender: Any?) { windows?.showSettings() }
    @objc func showAboutPanel(_ sender: Any?) { windows?.showAbout() }
}

/// Whether macOS opened KeyPop as a login item (then no window opens). If
/// this can't be told, KeyPop treats the launch as opened by the person and
/// shows its window, so opening it is never silent.
@MainActor
enum LaunchKind {
    static func fourCharCode(_ s: String) -> UInt32 {
        s.utf8.reduce(UInt32(0)) { ($0 << 8) | UInt32($1) }
    }

    static func isLoginLaunch() -> Bool {
        // The "open application" Apple event carries keyAELaunchedAsLogInItem
        // ('lgit') in its keyAEPropData ('prdt') parameter for login items.
        guard let event = NSAppleEventManager.shared().currentAppleEvent,
              event.eventClass == fourCharCode("aevt"),
              event.eventID == fourCharCode("oapp") else { return false }
        return event.paramDescriptor(forKeyword: fourCharCode("prdt"))?.enumCodeValue == fourCharCode("lgit")
    }
}

/// The menu bar menus KeyPop shows while it has a Dock icon. The Edit menu
/// also makes ⌘C, ⌘V and friends work in KeyPop's text fields.
@MainActor
enum MainMenu {
    static func install() {
        let main = NSMenu()

        let appMenu = NSMenu(title: "KeyPop")
        appMenu.addItem(withTitle: "About KeyPop", action: #selector(AppDelegate.showAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "KeyPop Window", action: #selector(AppDelegate.showHomeWindow(_:)), keyEquivalent: "0")
        appMenu.addItem(withTitle: "Settings…", action: #selector(AppDelegate.showSettingsWindow(_:)), keyEquivalent: ",")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide KeyPop", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit KeyPop", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        addSubmenu(appMenu, to: main)

        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        addSubmenu(editMenu, to: main)

        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        addSubmenu(windowMenu, to: main)
        NSApp.windowsMenu = windowMenu

        NSApp.mainMenu = main
    }

    private static func addSubmenu(_ menu: NSMenu, to main: NSMenu) {
        let item = NSMenuItem(title: menu.title, action: nil, keyEquivalent: "")
        item.submenu = menu
        main.addItem(item)
    }
}
#endif
