#if os(macOS)
import AppKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    private var controller: AppController?
    private var windows: WindowManager?
    private var statusMenu: StatusMenuController?

    func applicationDidFinishLaunching(_ notification: Notification) {
        let controller = AppController()
        let windows = WindowManager(controller: controller)
        controller.onNeedsOnboarding = { [weak windows] in windows?.showOnboarding() }
        statusMenu = StatusMenuController(controller: controller, windows: windows)
        self.controller = controller
        self.windows = windows
        controller.start()
    }

    func applicationWillTerminate(_ notification: Notification) {
        controller?.shutdown()
    }

    // A menu-bar app keeps running when its windows close.
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }
}
#endif
