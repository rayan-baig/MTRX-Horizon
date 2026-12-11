#if os(macOS)
import SwiftUI
import KeyPopCore

/// First run, and whenever Accessibility access is missing.
struct OnboardingView: View {
    @ObservedObject var controller: AppController
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            if controller.trusted {
                readySection
            } else {
                stepsSection
            }
            Divider()
            privacySection
            Spacer(minLength: 0)
            buttons
        }
        .padding(24)
        .frame(width: 540)
        .frame(minHeight: 520)
    }

    private var header: some View {
        HStack(spacing: 14) {
            Image(systemName: controller.trusted ? "checkmark.circle.fill" : "keyboard")
                .font(.system(size: 40))
                .foregroundColor(controller.trusted ? .green : .accentColor)
            VStack(alignment: .leading, spacing: 4) {
                Text(controller.trusted ? "You're set!" : "Welcome to KeyPop")
                    .font(.title)
                    .bold()
                Text(controller.trusted
                     ? "KeyPop can hear your typing now. No restart needed."
                     : "KeyPop plays a sound every time you press a key, in any app.")
                    .foregroundColor(.secondary)
            }
        }
    }

    private var stepsSection: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("To hear your keys, KeyPop needs **Accessibility** access. Your Mac asks for this for every app that reacts to typing.")
                .fixedSize(horizontal: false, vertical: true)
            step(1, "Click **Open Settings** below.")
            step(2, "Find **KeyPop** in the list and switch it **on**. Type your Mac password if it asks.")
            step(3, "Come back here. KeyPop notices by itself and says “You're set!”.")
            HStack(alignment: .top, spacing: 8) {
                Image(systemName: "arrow.triangle.2.circlepath")
                    .foregroundColor(.orange)
                Text("**Just updated KeyPop?** If keys go quiet, select KeyPop in that list, click the **–** button to remove it, then add it again with **+** (or switch it back on). KeyPop isn't signed by Apple, so your Mac treats each update as a new app.")
                    .font(.callout)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(10)
            .background(RoundedRectangle(cornerRadius: 8).fill(Color.orange.opacity(0.12)))
        }
    }

    private var readySection: some View {
        VStack(alignment: .leading, spacing: 10) {
            if controller.settings.enabled {
                Text("KeyPop is **on**. Start typing anywhere and you'll hear it.")
            } else {
                Text("Turn KeyPop on from here, from the keyboard in the menu bar, or with **\(controller.settings.shortcut.displayString)**.")
            }
            Text("Want your own sounds? Use **Add Sounds…** in the menu bar and choose MP3s or your Thyonix Labs file.")
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var privacySection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Private by design", systemImage: "lock.fill")
                .font(.headline)
            Text("KeyPop only notices *that* you pressed a key, to pick a sound. It never saves, logs or sends what you type, and it doesn't use the internet.")
                .fixedSize(horizontal: false, vertical: true)
            Text("Password boxes stay silent: macOS hides typing in them from every app (that's “secure input”).")
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .font(.callout)
    }

    private var buttons: some View {
        HStack {
            if !controller.trusted {
                ProgressView()
                    .controlSize(.small)
                Text("Waiting for access…")
                    .foregroundColor(.secondary)
            }
            Spacer()
            if controller.trusted {
                if !controller.settings.enabled {
                    Button("Turn KeyPop On") {
                        controller.setEnabled(true)
                    }
                    .buttonStyle(.borderedProminent)
                }
                Button("Done") { close() }
                    .keyboardShortcut(.defaultAction)
            } else {
                Button("Later") { close() }
                Button("Open Settings") {
                    controller.requestAccessibility()
                }
                .buttonStyle(.borderedProminent)
                .keyboardShortcut(.defaultAction)
            }
        }
    }

    private func step(_ n: Int, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Text("\(n)")
                .font(.headline)
                .frame(width: 24, height: 24)
                .background(Circle().fill(Color.accentColor.opacity(0.18)))
            Text(text)
                .fixedSize(horizontal: false, vertical: true)
        }
    }
}
#endif
