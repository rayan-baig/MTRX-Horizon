#if os(macOS)
import AppKit

@main
enum KeyPopMain {
    @MainActor
    static func main() {
        if CommandLine.arguments.contains("--self-test") {
            exit(SelfTest.run())
        }
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory) // menu bar only (LSUIElement)
        withExtendedLifetime(delegate) {
            app.run()
        }
    }
}

#else
// KeyPop is a Mac app. On other systems only KeyPopCore (and its tests) build.
@main
enum KeyPopMain {
    static func main() {
        print("KeyPop runs on macOS.")
    }
}
#endif
