#if os(macOS)
import AppKit
import KeyPopCore

/// The keyboard in the menu bar (filled when on, outline when off) and its menu.
@MainActor
final class StatusMenuController: NSObject, NSMenuDelegate {
    private let statusItem: NSStatusItem
    private let controller: AppController
    private let windows: WindowManager

    init(controller: AppController, windows: WindowManager) {
        self.controller = controller
        self.windows = windows
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        super.init()
        let menu = NSMenu()
        menu.delegate = self
        menu.autoenablesItems = false
        statusItem.menu = menu
        controller.onStateChange = { [weak self] in
            self?.refreshIcon()
        }
        refreshIcon()
    }

    func refreshIcon() {
        let on = controller.settings.enabled
        let image = NSImage(systemSymbolName: on ? "keyboard.fill" : "keyboard",
                            accessibilityDescription: on ? "KeyPop is on" : "KeyPop is off")
        image?.isTemplate = true
        statusItem.button?.image = image
        if on && !controller.trusted {
            statusItem.button?.toolTip = "KeyPop is on, but needs Accessibility access"
        } else {
            statusItem.button?.toolTip = on ? "KeyPop is on" : "KeyPop is off"
        }
    }

    // The menu is rebuilt each time it opens, so it always shows the latest state.
    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let s = controller.settings

        let header = NSMenuItem(title: s.enabled ? "KeyPop is On" : "KeyPop is Off", action: nil, keyEquivalent: "")
        header.isEnabled = false
        menu.addItem(header)

        var toggleTitle = s.enabled ? "Turn Off" : "Turn On"
        if s.shortcutEnabled { toggleTitle += "   \(s.shortcut.displayString)" }
        menu.addItem(item(toggleTitle, #selector(toggle(_:))))

        if !controller.trusted {
            let warn = item("Allow Accessibility access…", #selector(showOnboarding(_:)))
            warn.image = NSImage(systemSymbolName: "exclamationmark.triangle", accessibilityDescription: "Needs access")
            menu.addItem(warn)
        }

        menu.addItem(.separator())

        let modeItem = NSMenuItem(title: "Mode: \(s.mode.displayName)", action: nil, keyEquivalent: "")
        let modeMenu = NSMenu()
        for mode in PlayMode.allCases {
            let m = item(mode.displayName, #selector(chooseMode(_:)))
            m.representedObject = mode.rawValue
            m.state = mode == s.mode ? .on : .off
            m.toolTip = mode.explanation
            modeMenu.addItem(m)
        }
        modeItem.submenu = modeMenu
        menu.addItem(modeItem)

        let packItem = NSMenuItem(title: "Built-in sound: \(s.builtInPack.displayName)", action: nil, keyEquivalent: "")
        let packMenu = NSMenu()
        for pack in BuiltInPack.allCases {
            let p = item(pack.displayName, #selector(choosePack(_:)))
            p.representedObject = pack.rawValue
            p.state = pack == s.builtInPack ? .on : .off
            packMenu.addItem(p)
        }
        packItem.submenu = packMenu
        menu.addItem(packItem)

        let volumeLabel = NSMenuItem(title: "Volume", action: nil, keyEquivalent: "")
        volumeLabel.isEnabled = false
        menu.addItem(volumeLabel)
        menu.addItem(volumeSliderItem(value: s.volume))

        menu.addItem(.separator())
        menu.addItem(item("Add Sounds…", #selector(addSounds(_:))))
        menu.addItem(item("Import Thyonix Labs File…", #selector(importLabs(_:))))
        let count = controller.library.sounds.count
        menu.addItem(item(count > 0 ? "Your Sounds (\(count))…" : "Your Sounds…", #selector(showSounds(_:))))

        menu.addItem(.separator())
        menu.addItem(item("Settings…", #selector(showSettings(_:)), key: ","))
        menu.addItem(item("About KeyPop", #selector(showAbout(_:))))
        menu.addItem(item("Quit KeyPop", #selector(quit(_:)), key: "q"))
    }

    private func item(_ title: String, _ action: Selector, key: String = "") -> NSMenuItem {
        let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
        i.target = self
        return i
    }

    private func volumeSliderItem(value: Double) -> NSMenuItem {
        let slider = NSSlider(value: value, minValue: 0, maxValue: 1, target: self, action: #selector(volumeChanged(_:)))
        slider.isContinuous = true
        slider.frame = NSRect(x: 20, y: 4, width: 190, height: 22)
        let view = NSView(frame: NSRect(x: 0, y: 0, width: 230, height: 30))
        view.addSubview(slider)
        let i = NSMenuItem()
        i.view = view
        return i
    }

    @objc private func toggle(_ sender: Any?) { controller.toggleEnabled() }

    @objc private func chooseMode(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let mode = PlayMode(rawValue: raw) {
            controller.settings.mode = mode
        }
    }

    @objc private func choosePack(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let pack = BuiltInPack(rawValue: raw) {
            controller.settings.builtInPack = pack
            controller.preview(pack: pack)
        }
    }

    @objc private func volumeChanged(_ sender: NSSlider) {
        controller.settings.volume = sender.doubleValue
    }

    @objc private func addSounds(_ sender: Any?) { controller.addSoundsPanel() }
    @objc private func importLabs(_ sender: Any?) { controller.importLabsPanel() }
    @objc private func showSounds(_ sender: Any?) { windows.showSounds() }
    @objc private func showSettings(_ sender: Any?) { windows.showSettings() }
    @objc private func showOnboarding(_ sender: Any?) { windows.showOnboarding() }
    @objc private func showAbout(_ sender: Any?) { windows.showAbout() }
    @objc private func quit(_ sender: Any?) { NSApp.terminate(nil) }
}
#endif
