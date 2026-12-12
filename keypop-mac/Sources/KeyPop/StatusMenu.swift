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
        if on && !controller.hasAllAccess {
            statusItem.button?.toolTip = "KeyPop is on, but needs your permission to hear keys"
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

        if !controller.hasAllAccess {
            let warn = item(controller.trusted ? "Allow Input Monitoring…" : "Allow Accessibility access…",
                            #selector(showOnboarding(_:)))
            warn.image = NSImage(systemSymbolName: "exclamationmark.triangle", accessibilityDescription: "Needs access")
            menu.addItem(warn)
        }

        menu.addItem(.separator())

        if controller.library.sounds.isEmpty {
            // Nothing to play yet: the first thing to do.
            let title = "Add your memes…"
            let add = item(title, #selector(addMemes(_:)))
            add.attributedTitle = NSAttributedString(
                string: title, attributes: [.font: NSFont.boldSystemFont(ofSize: NSFont.systemFontSize)])
            add.image = NSImage(systemSymbolName: "plus.circle.fill", accessibilityDescription: nil)
            menu.addItem(add)
        } else {
            addMemeMenu(to: menu)
        }

        let modeItem = NSMenuItem(title: "More Ways to Play", action: nil, keyEquivalent: "")
        let modeMenu = NSMenu()
        for mode in PlayMode.allCases {
            if mode == .perKey {
                modeMenu.addItem(.separator())
                let label = NSMenuItem(title: "With built-in clicks", action: nil, keyEquivalent: "")
                label.isEnabled = false
                modeMenu.addItem(label)
            }
            let m = item(mode.displayName, #selector(chooseMode(_:)))
            m.representedObject = mode.rawValue
            m.state = mode == s.mode ? .on : .off
            m.toolTip = mode.explanation
            modeMenu.addItem(m)
        }
        modeItem.submenu = modeMenu
        menu.addItem(modeItem)

        // One meme on every key plays the meme, not the built-in sound.
        if s.mode.usesBuiltInSounds && s.mode != .oneSound {
            addPackMenu(to: menu, current: s.builtInPack)
        }

        let volumeLabel = NSMenuItem(title: "Volume", action: nil, keyEquivalent: "")
        volumeLabel.isEnabled = false
        menu.addItem(volumeLabel)
        menu.addItem(volumeSliderItem(value: s.volume))

        menu.addItem(.separator())
        menu.addItem(item("Add Sounds…", #selector(addSounds(_:))))
        menu.addItem(item("Find My Thyonix Labs Sounds…", #selector(findLabs(_:))))
        menu.addItem(item("Import Thyonix Labs File…", #selector(importLabs(_:))))
        let count = controller.library.sounds.count
        menu.addItem(item(count > 0 ? "Your Sounds (\(count))…" : "Your Sounds…", #selector(showSounds(_:))))

        menu.addItem(.separator())
        menu.addItem(item("Open KeyPop Window", #selector(showHome(_:))))
        menu.addItem(item("Settings…", #selector(showSettings(_:)), key: ","))
        menu.addItem(item("About KeyPop", #selector(showAbout(_:))))
        menu.addItem(item("Quit KeyPop", #selector(quit(_:)), key: "q"))
    }

    /// "Your Meme: Bruh" with every sound; the one every key plays is ticked.
    private func addMemeMenu(to menu: NSMenu) {
        let current = controller.currentMeme
        let memeItem = NSMenuItem(title: current.map { "Your Meme: \($0.name)" } ?? "Your Meme", action: nil, keyEquivalent: "")
        memeItem.image = NSImage(systemSymbolName: "music.note", accessibilityDescription: nil)
        let memeMenu = NSMenu()
        memeMenu.autoenablesItems = false
        let label = NSMenuItem(title: "Every key plays the meme you pick", action: nil, keyEquivalent: "")
        label.isEnabled = false
        memeMenu.addItem(label)
        for sound in controller.library.sounds {
            let m = item(sound.name, #selector(chooseMeme(_:)))
            m.representedObject = sound.id
            m.state = sound.id == current?.id ? .on : .off
            memeMenu.addItem(m)
        }
        memeItem.submenu = memeMenu
        menu.addItem(memeItem)
    }

    private func addPackMenu(to menu: NSMenu, current: BuiltInPack) {
        let packItem = NSMenuItem(title: "Built-in sound: \(current.displayName)", action: nil, keyEquivalent: "")
        let packMenu = NSMenu()
        for pack in BuiltInPack.allCases {
            let p = item(pack.displayName, #selector(choosePack(_:)))
            p.representedObject = pack.rawValue
            p.state = pack == current ? .on : .off
            packMenu.addItem(p)
        }
        packItem.submenu = packMenu
        menu.addItem(packItem)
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

    @objc private func chooseMeme(_ sender: NSMenuItem) {
        if let id = sender.representedObject as? String { controller.chooseMeme(id) }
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
    @objc private func findLabs(_ sender: Any?) { controller.findLabsFiles(ifNoneFound: .explain) }
    @objc private func addMemes(_ sender: Any?) { controller.addYourMemes() }
    @objc private func showHome(_ sender: Any?) { windows.showHome() }
    @objc private func showSounds(_ sender: Any?) { windows.showSounds() }
    @objc private func showSettings(_ sender: Any?) { windows.showSettings() }
    @objc private func showOnboarding(_ sender: Any?) { windows.showOnboarding() }
    @objc private func showAbout(_ sender: Any?) { windows.showAbout() }
    @objc private func quit(_ sender: Any?) { NSApp.terminate(nil) }
}
#endif
