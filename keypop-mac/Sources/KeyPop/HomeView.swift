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
        VStack(alignment: .leading, spacing: 14) {
            header
            onOffSwitch
            if !controller.hasAllAccess { accessRow }
            if soundCount > 0 {
                memePicker
            } else {
                soundsRow
            }
            buttons
            Divider()
            Text("KeyPop lives in your menu bar (the keyboard icon). If you can't see it, it may be hidden behind the notch; you can always open this window by opening KeyPop again.")
                .font(.callout)
                .foregroundColor(.secondary)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(22)
        .frame(width: HomeView.width)
    }

    static let width: CGFloat = 540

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

    // MARK: Pick your meme

    private static let columns = 3
    private static let tileHeight: CGFloat = 88
    private static let spacing: CGFloat = 10

    private var memePicker: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Pick your meme")
                    .font(.title2)
                    .bold()
                Text("Every key you press plays the meme you pick. Press ▶ to hear one first.")
                    .foregroundColor(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            ScrollView {
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: HomeView.spacing), count: HomeView.columns),
                          spacing: HomeView.spacing) {
                    ForEach(controller.library.sounds) { sound in
                        MemeTile(sound: sound,
                                 selected: controller.currentMeme?.id == sound.id,
                                 broken: controller.failedSoundIDs.contains(sound.id),
                                 choose: { controller.chooseMeme(sound.id) },
                                 preview: { controller.preview(sound.id) })
                            .frame(height: HomeView.tileHeight)
                    }
                }
                .padding(2)
            }
            .frame(height: gridHeight)
            statusLine
        }
    }

    /// Up to three rows show at once; more scroll.
    private var gridHeight: CGFloat {
        let rows = min(max((soundCount + HomeView.columns - 1) / HomeView.columns, 1), 3)
        return CGFloat(rows) * HomeView.tileHeight + CGFloat(rows - 1) * HomeView.spacing + 4
    }

    private var statusLine: some View {
        HStack(spacing: 6) {
            Image(systemName: controller.currentMeme == nil ? "info.circle" : "checkmark.circle.fill")
                .foregroundColor(controller.currentMeme == nil ? .secondary : .green)
            Text(statusText)
                .fixedSize(horizontal: false, vertical: true)
        }
        .font(.callout)
    }

    private var statusText: String {
        if let meme = controller.currentMeme {
            if let status = controller.memeStatus, status.hasSuffix("“\(meme.name)”") { return status }
            return "Every key plays “\(meme.name)”"
        }
        if controller.settings.mode == .oneSound {
            return "Every key plays the built-in click. Pick a meme above."
        }
        return "Playing “\(controller.settings.mode.displayName)”. Pick a meme to play it on every key."
    }

    private var soundsRow: some View {
        HStack(spacing: 8) {
            Image(systemName: "music.note")
                .foregroundColor(.secondary)
            if controller.scanningForLabs {
                Text("Looking for your Thyonix Labs sounds…")
            } else {
                Text("No sounds yet. Add your memes, then pick one: every key plays it.")
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer()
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
                Button("Your Sounds (\(soundCount))…") { showSounds() }
            }
            Spacer()
            Button("Settings…") { showSettings() }
            Button("Quit") { NSApp.terminate(nil) }
        }
    }
}

/// One big button in "Pick your meme": its colour, its name and a small ▶.
/// Clicking it makes it the meme on every key; ▶ only plays it.
struct MemeTile: View {
    let sound: UserSound
    let selected: Bool
    let broken: Bool
    let choose: () -> Void
    let preview: () -> Void

    var body: some View {
        ZStack(alignment: .topTrailing) {
            Button(action: choose) {
                VStack(spacing: 6) {
                    ZStack {
                        Circle()
                            .fill(color)
                            .frame(width: 34, height: 34)
                        Image(systemName: selected ? "checkmark" : (broken ? "exclamationmark" : "music.note"))
                            .font(.system(size: 15, weight: .bold))
                            .foregroundColor(.white)
                    }
                    Text(sound.name)
                        .font(.headline)
                        .lineLimit(2)
                        .multilineTextAlignment(.center)
                        .minimumScaleFactor(0.8)
                }
                .padding(.horizontal, 8)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(
                    RoundedRectangle(cornerRadius: 12)
                        .fill(selected ? color.opacity(0.28) : color.opacity(0.10))
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 12)
                        .strokeBorder(selected ? Color.accentColor : color.opacity(0.35), lineWidth: selected ? 3 : 1)
                )
                .contentShape(RoundedRectangle(cornerRadius: 12))
            }
            .buttonStyle(.plain)
            .help(tip)
            .accessibilityLabel(Text(sound.name))
            .accessibilityAddTraits(selected ? [.isSelected] : [])

            if selected {
                Image(systemName: "checkmark.circle.fill")
                    .font(.system(size: 18))
                    .foregroundColor(.accentColor)
                    .background(Circle().fill(Color(nsColor: .windowBackgroundColor)))
                    .padding(6)
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    .allowsHitTesting(false)
            }

            Button(action: preview) {
                Image(systemName: "play.circle.fill")
                    .font(.system(size: 18))
                    .foregroundColor(color)
            }
            .buttonStyle(.borderless)
            .help("Play “\(sound.name)”")
            .accessibilityLabel(Text("Play \(sound.name)"))
            .padding(6)
        }
    }

    private var tip: String {
        broken ? "This sound can't be played. Remove it in Your Sounds." : "Make every key play “\(sound.name)”"
    }

    /// A colour of its own for each sound, the same every time.
    private var color: Color {
        let palette: [Color] = [.pink, .orange, .green, .teal, .blue, .purple, .red, .indigo, .mint, .brown]
        var hash: UInt64 = 0xcbf2_9ce4_8422_2325
        for byte in sound.id.utf8 {
            hash ^= UInt64(byte)
            hash = hash &* 0x0000_0100_0000_01B3
        }
        return palette[Int(hash % UInt64(palette.count))]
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
            Text("From “\(offer.fileName)”. Then pick your meme in the KeyPop window: every key plays it.")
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

    private var addedText: String {
        let meme = controller.currentMeme.map { "“\($0.name)”" } ?? "your meme"
        return controller.settings.enabled
            ? "KeyPop is on. Type anywhere and every key plays \(meme). Pick a different meme in the KeyPop window or the menu bar."
            : "Turn KeyPop on and every key plays \(meme). Pick a different meme in the KeyPop window or the menu bar."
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
                Text(addedText)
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
