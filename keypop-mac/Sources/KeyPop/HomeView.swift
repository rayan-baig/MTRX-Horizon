#if os(macOS)
import SwiftUI
import KeyPopCore

/// The KeyPop window. It opens every time KeyPop is opened, so opening the
/// app is never silent, even when the menu bar icon hides behind the notch.
struct HomeView: View {
    @ObservedObject var controller: AppController
    let showSetup: () -> Void
    let showSounds: () -> Void
    let showSettings: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            header
            onOffSwitch
            soundsRow
            if !controller.hasAllAccess { accessRow }
            buttons
            Divider()
            Text("KeyPop lives in your menu bar (the keyboard icon). If you can't see it, it may be hidden behind the notch; you can always open this window by opening KeyPop again.")
                .font(.callout)
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(22)
        .frame(width: 400)
    }

    private var header: some View {
        HStack(spacing: 12) {
            Image(systemName: controller.settings.enabled ? "keyboard.fill" : "keyboard")
                .font(.system(size: 34))
                .foregroundColor(.accentColor)
            VStack(alignment: .leading, spacing: 2) {
                Text("KeyPop")
                    .font(.title)
                    .bold()
                Text("Mode: \(controller.settings.mode.displayName)")
                    .foregroundColor(.secondary)
            }
        }
    }

    private var onOffSwitch: some View {
        HStack {
            Text(controller.settings.enabled ? "KeyPop is On" : "KeyPop is Off")
                .font(.title2)
                .bold()
            Spacer()
            Toggle("KeyPop is on", isOn: $controller.settings.enabled)
                .toggleStyle(.switch)
                .labelsHidden()
                .controlSize(.large)
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color.accentColor.opacity(controller.settings.enabled ? 0.15 : 0.06)))
    }

    private var soundCount: Int { controller.library.sounds.count }

    private var soundsRow: some View {
        HStack(spacing: 8) {
            Image(systemName: soundCount > 0 ? "music.note.list" : "music.note")
                .foregroundColor(.secondary)
            if soundCount > 0 {
                Text("\(soundCount) sound\(soundCount == 1 ? "" : "s") ready")
            } else if controller.scanningForLabs {
                Text("Looking for your Thyonix Labs sounds…")
            } else {
                Text("No sounds yet. Add your memes to hear them when you type.")
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
            if soundCount > 0 {
                Button("Your Sounds…") { showSounds() }
            }
        }
    }

    private var accessRow: some View {
        HStack(spacing: 8) {
            Image(systemName: "exclamationmark.triangle.fill")
                .foregroundColor(.orange)
            Text(controller.canHearKeys ? "One more permission to allow" : "KeyPop needs permission to hear your keys")
                .fixedSize(horizontal: false, vertical: true)
            Spacer()
            Button("Set Up…") { showSetup() }
        }
        .padding(10)
        .background(RoundedRectangle(cornerRadius: 8).fill(Color.orange.opacity(0.12)))
    }

    private var buttons: some View {
        HStack {
            if soundCount == 0 {
                Button {
                    controller.addYourMemes()
                } label: {
                    Text("Add your memes…").bold()
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .keyboardShortcut(.defaultAction)
            } else {
                Button("Add your memes…") { controller.addYourMemes() }
            }
            Spacer()
            Button("Settings…") { showSettings() }
            Button("Quit") { NSApp.terminate(nil) }
        }
    }
}

/// "Found your Thyonix Labs sounds (17). Add them?"
struct LabsOfferView: View {
    @ObservedObject var controller: AppController
    let close: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let offer = controller.labsOffer {
                if let added = offer.added {
                    addedView(added)
                } else {
                    offerView(offer)
                }
            } else {
                Text("Nothing to add right now.")
                HStack {
                    Spacer()
                    Button("Close") { close() }
                        .keyboardShortcut(.defaultAction)
                }
            }
        }
        .padding(24)
        .frame(width: 420)
    }

    private func offerView(_ offer: AppController.LabsOffer) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 12) {
                Image(systemName: "sparkles")
                    .font(.system(size: 32))
                    .foregroundColor(.accentColor)
                Text("Found your Thyonix Labs sounds (\(offer.count)). Add them?")
                    .font(.title2)
                    .bold()
                    .fixedSize(horizontal: false, vertical: true)
            }
            Text("From “\(offer.fileName)”. Each one plays on its key from Thyonix Labs, and every other key plays one of them too.")
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                controller.addLabsOffer()
            } label: {
                Text("Add")
                    .font(.title2)
                    .bold()
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 6)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .keyboardShortcut(.defaultAction)
            HStack {
                Spacer()
                Button("Not now") {
                    controller.dismissLabsOffer()
                    close()
                }
            }
        }
    }

    private func addedView(_ added: Int) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(spacing: 12) {
                Image(systemName: added > 0 ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
                    .font(.system(size: 32))
                    .foregroundColor(added > 0 ? .green : .orange)
                Text(added > 0 ? "Added \(added) sound\(added == 1 ? "" : "s")!" : "No sounds could be added")
                    .font(.title2)
                    .bold()
            }
            if added > 0 {
                Text(controller.settings.enabled
                     ? "KeyPop is on. Type anywhere and every key plays one of your memes."
                     : "Turn KeyPop on and every key plays one of your memes.")
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let summary = controller.labsOffer?.result.summary {
                Text(summary)
                    .font(.callout)
                    .foregroundColor(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            HStack {
                Spacer()
                Button("Done") {
                    controller.dismissLabsOffer()
                    close()
                }
                .keyboardShortcut(.defaultAction)
            }
        }
    }
}
#endif
