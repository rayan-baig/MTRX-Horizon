#if os(macOS)
import SwiftUI
import KeyPopCore

struct SettingsView: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Form {
            PlayingSection(controller: controller)
            SoundSection(controller: controller)
            ShortcutSection(controller: controller)
            GeneralSection(controller: controller)
            PausedAppsSection(controller: controller)
            AboutSection()
        }
        .formStyle(.grouped)
        .frame(minWidth: 480, minHeight: 520)
    }
}

private struct PlayingSection: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Section("Playing") {
            Toggle("KeyPop is on", isOn: $controller.settings.enabled)

            Picker("Mode", selection: $controller.settings.mode) {
                ForEach(PlayMode.allCases, id: \.self) { mode in
                    Text(mode.displayName).tag(mode)
                }
            }
            Text(controller.settings.mode.explanation)
                .font(.callout)
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)

            if controller.settings.mode == .memes {
                HStack {
                    Text(controller.library.sounds.isEmpty
                         ? "No sounds yet: keys stay quiet until you add some."
                         : "\(controller.library.sounds.count) sounds on your keys.")
                    Spacer()
                    Button("Add your memes…") { controller.addYourMemes() }
                }
            } else {
                HStack {
                    Picker("Built-in sound", selection: $controller.settings.builtInPack) {
                        ForEach(BuiltInPack.allCases, id: \.self) { pack in
                            Text(pack.displayName).tag(pack)
                        }
                    }
                    Button {
                        controller.preview(pack: controller.settings.builtInPack)
                    } label: {
                        Image(systemName: "play.circle")
                    }
                    .buttonStyle(.borderless)
                    .help("Play it")
                }
            }

            if controller.settings.mode == .perKey {
                Picker("Keys without a sound", selection: $controller.settings.unassignedKeys) {
                    ForEach(UnassignedKeys.allCases, id: \.self) { option in
                        Text(option.displayName).tag(option)
                    }
                }
            }

            if controller.settings.mode == .oneSound {
                Picker("The one sound", selection: $controller.settings.oneSound) {
                    ForEach(BuiltInPack.allCases, id: \.self) { pack in
                        Text(pack.displayName).tag(SoundChoice.builtIn(pack))
                    }
                    ForEach(controller.library.sounds) { sound in
                        Text(sound.name).tag(SoundChoice.user(sound.id))
                    }
                }
            }

            Toggle("Ignore keys held down (repeats)", isOn: $controller.settings.ignoreRepeats)
        }
    }
}

private struct SoundSection: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Section("Sound") {
            HStack {
                Image(systemName: "speaker.fill")
                    .foregroundColor(.secondary)
                Slider(value: $controller.settings.volume, in: 0...1)
                Image(systemName: "speaker.wave.3.fill")
                    .foregroundColor(.secondary)
            }
            Toggle("Even out loudness (normalise)", isOn: $controller.settings.normalize)
            Toggle("Stop loud sounds from distorting (limiter)", isOn: $controller.settings.limiter)
            Picker("Long sounds", selection: $controller.settings.longSounds) {
                ForEach(LongSoundPolicy.allCases, id: \.self) { policy in
                    Text(policy.displayName).tag(policy)
                }
            }
            Stepper(value: $controller.settings.maxVoices, in: KeyPopCore.Settings.voiceRange) {
                Text("Sounds at once: \(controller.settings.maxVoices)")
            }
        }
    }
}

private struct ShortcutSection: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Section("Shortcut") {
            Toggle("Turn KeyPop on and off with \(controller.settings.shortcut.displayString)",
                   isOn: $controller.settings.shortcutEnabled)
            HStack {
                if controller.isRecordingShortcut {
                    Text("Press the new shortcut (with ⌃, ⌥ or ⌘). Esc cancels.")
                        .foregroundColor(.accentColor)
                    Spacer()
                    Button("Cancel") { controller.cancelRecordingShortcut() }
                } else {
                    Text("Shortcut: \(controller.settings.shortcut.displayString)")
                    Spacer()
                    Button("Change…") { controller.beginRecordingShortcut() }
                    if controller.settings.shortcut != Shortcut.defaultToggle {
                        Button("Reset") { controller.settings.shortcut = Shortcut.defaultToggle }
                    }
                }
            }
            if let problem = controller.shortcutProblem {
                Text(problem)
                    .font(.callout)
                    .foregroundColor(.orange)
            }
        }
    }
}

private struct GeneralSection: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Section("General") {
            Toggle("Start KeyPop when you log in", isOn: $controller.startAtLogin)
            if controller.loginItemNeedsApproval {
                Text("Allow KeyPop in System Settings → General → Login Items.")
                    .font(.callout)
                    .foregroundColor(.secondary)
            }
            if let problem = controller.loginItemProblem {
                Text(problem)
                    .font(.callout)
                    .foregroundColor(.orange)
            }
            Toggle("Show KeyPop in the Dock", isOn: Binding(
                get: { controller.showsDockIcon },
                set: { controller.setDockIcon($0) }
            ))
            Text(controller.settings.dockIcon == .untilSetUp
                 ? "Shown until KeyPop is set up, so you can always find it. The keyboard in the menu bar is always there too."
                 : "The keyboard in the menu bar is always there too (it can hide behind the notch).")
                .font(.callout)
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            HStack {
                Text(controller.trusted ? "Accessibility access: allowed" : "Accessibility access: not allowed yet")
                Spacer()
                if !controller.trusted {
                    Button("Open Settings") { controller.requestAccessibility() }
                }
            }
            HStack {
                Text(controller.listenAccess ? "Input Monitoring: allowed" : "Input Monitoring: not allowed yet")
                Spacer()
                if !controller.listenAccess {
                    Button("Open Settings") { controller.requestInputMonitoring() }
                }
            }
        }
    }
}

private struct PausedAppsSection: View {
    @ObservedObject var controller: AppController

    var body: some View {
        Section("Stay quiet in these apps") {
            if controller.settings.pausedApps.isEmpty {
                Text("None yet. KeyPop plays in every app.")
                    .foregroundColor(.secondary)
            }
            ForEach(controller.settings.pausedApps) { app in
                HStack {
                    Text(app.name)
                    Spacer()
                    Button {
                        controller.removePausedApp(app.bundleID)
                    } label: {
                        Image(systemName: "minus.circle")
                    }
                    .buttonStyle(.borderless)
                    .help("Play sounds in this app again")
                }
            }
            HStack {
                Menu("Add an open app") {
                    ForEach(controller.runningAppChoices()) { app in
                        Button(app.name) { controller.addPausedApp(app) }
                    }
                }
                Button("Choose an app…") { controller.choosePausedApp() }
            }
        }
    }
}

private struct AboutSection: View {
    var body: some View {
        Section("About") {
            Text("KeyPop \(AppInfo.version)")
            Text("Made by Thyonix Labs")
                .foregroundColor(.secondary)
            Text("KeyPop never stores, logs or sends what you type. Every built-in sound is made in code.")
                .font(.callout)
                .foregroundColor(.secondary)
        }
    }
}
#endif
