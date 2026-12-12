#if os(macOS)
import SwiftUI
import KeyPopCore

/// First run, and whenever Accessibility or Input Monitoring access is missing.
struct OnboardingView: View {
    @ObservedObject var controller: AppController
    let close: () -> Void

    private var ready: Bool { controller.hasAllAccess }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            stepsSection
            Divider()
            privacySection
            Spacer(minLength: 0)
            buttons
        }
        .padding(24)
        .frame(width: 560)
        .frame(minHeight: 600)
    }

    private var header: some View {
        HStack(spacing: 14) {
            Image(systemName: ready ? "checkmark.circle.fill" : "keyboard")
                .font(.system(size: 40))
                .foregroundColor(ready ? .green : .accentColor)
            VStack(alignment: .leading, spacing: 4) {
                Text(ready ? "You're set!" : "Welcome to KeyPop")
                    .font(.title)
                    .bold()
                Text(ready
                     ? "KeyPop can hear your typing now. No restart needed."
                     : "KeyPop plays a sound every time you press a key, in any app.")
                    .foregroundColor(.secondary)
            }
        }
    }

    private var stepsSection: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !ready {
                Text("Your Mac asks you to allow this for every app that reacts to typing. Click **Open Settings**, find **KeyPop** in the list and switch it **on**. KeyPop notices by itself.")
                    .fixedSize(horizontal: false, vertical: true)
            }
            permissionRow(1, done: controller.trusted, title: "Accessibility",
                          detail: "Lets KeyPop notice that a key was pressed.") {
                controller.requestAccessibility()
            }
            permissionRow(2, done: controller.listenAccess, title: "Input Monitoring",
                          detail: "Newer Macs also ask for this before an app can hear keys in other apps.") {
                controller.requestInputMonitoring()
            }
            memesRow(3)
            if !ready {
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: "arrow.triangle.2.circlepath")
                        .foregroundColor(.orange)
                    Text("**Just updated KeyPop?** If keys go quiet, select KeyPop in those lists, click the **–** button to remove it, then add it again with **+** (or switch it back on). KeyPop isn't signed by Apple, so your Mac treats each update as a new app.")
                        .font(.callout)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(10)
                .background(RoundedRectangle(cornerRadius: 8).fill(Color.orange.opacity(0.12)))
            }
        }
    }

    private func permissionRow(_ n: Int, done: Bool, title: String, detail: String,
                               open: @escaping () -> Void) -> some View {
        HStack(alignment: .center, spacing: 10) {
            tick(n, done: done)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(detail)
                    .font(.callout)
                    .foregroundColor(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            if done {
                Text("Allowed")
                    .foregroundColor(.green)
            } else {
                Button("Open Settings") { open() }
            }
        }
    }

    private func memesRow(_ n: Int) -> some View {
        let count = controller.library.sounds.count
        return HStack(alignment: .center, spacing: 10) {
            tick(n, done: count > 0)
            VStack(alignment: .leading, spacing: 2) {
                Text("Your memes").font(.headline)
                Text(count > 0
                     ? "\(count) sound\(count == 1 ? "" : "s") ready. Pick your meme in the KeyPop window: every key plays it."
                     : "Add your Thyonix Labs file or some MP3s, then pick one: every key will play it.")
                    .font(.callout)
                    .foregroundColor(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            if count > 0 {
                Text("Added")
                    .foregroundColor(.green)
            } else {
                Button("Add your memes…") { controller.addYourMemes() }
            }
        }
    }

    /// A number that turns into a green tick when the step is done.
    private func tick(_ n: Int, done: Bool) -> some View {
        ZStack {
            Circle().fill(done ? Color.green : Color.accentColor.opacity(0.18))
            if done {
                Image(systemName: "checkmark")
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(.white)
            } else {
                Text("\(n)").font(.headline)
            }
        }
        .frame(width: 26, height: 26)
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
            if !ready {
                ProgressView()
                    .controlSize(.small)
                Text("Waiting for access…")
                    .foregroundColor(.secondary)
            }
            Spacer()
            if controller.canHearKeys && !controller.settings.enabled {
                Button("Turn KeyPop On") {
                    controller.setEnabled(true)
                }
                .buttonStyle(.borderedProminent)
            }
            Button(ready ? "Done" : "Later") { close() }
                .keyboardShortcut(.defaultAction)
        }
    }
}
#endif
