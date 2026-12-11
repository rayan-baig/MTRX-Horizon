#if os(macOS)
import SwiftUI
import KeyPopCore

/// "Your Sounds": rename, preview, remove, and give each sound a key.
struct SoundsView: View {
    @ObservedObject var controller: AppController

    var body: some View {
        VStack(spacing: 0) {
            toolbar
            Divider()
            if controller.library.sounds.isEmpty {
                emptyState
            } else {
                List {
                    ForEach(controller.library.sounds) { sound in
                        SoundRow(controller: controller, sound: sound)
                            .id(sound.id)
                    }
                }
            }
            Divider()
            footer
        }
        .frame(minWidth: 600, minHeight: 380)
    }

    private var toolbar: some View {
        HStack {
            Text("Your Sounds")
                .font(.title2)
                .bold()
            Spacer()
            Button("Add Sounds…") { controller.addSoundsPanel() }
            Button("Import Thyonix Labs File…") { controller.importLabsPanel() }
        }
        .padding(12)
    }

    private var emptyState: some View {
        VStack(spacing: 12) {
            Spacer()
            Image(systemName: "music.note.list")
                .font(.system(size: 44))
                .foregroundColor(.secondary)
            Text("No sounds yet")
                .font(.title3)
                .bold()
            Text("Click **Add Sounds…** and choose MP3s, M4As or WAVs (or a whole folder),\nor choose your downloaded “Thyonix Labs - My Sounds.html” to get every sound on the same keys.")
                .multilineTextAlignment(.center)
                .foregroundColor(.secondary)
            Spacer()
        }
        .frame(maxWidth: .infinity)
        .padding()
    }

    private var footer: some View {
        HStack {
            Text(summary)
                .font(.footnote)
                .foregroundColor(.secondary)
            Spacer()
            Button("Show in Finder") { controller.revealSoundsFolder() }
        }
        .padding(10)
    }

    private var summary: String {
        let all = controller.library.sounds
        if controller.loadingSounds { return "Loading sounds…" }
        let keyed = all.filter { $0.key != nil }.count
        let broken = controller.failedSoundIDs.count
        var text = "\(all.count) sound\(all.count == 1 ? "" : "s"), \(keyed) on keys."
        if broken > 0 { text += " \(broken) can't be played." }
        text += " Mode: \(controller.settings.mode.displayName)."
        return text
    }
}

struct SoundRow: View {
    @ObservedObject var controller: AppController
    let sound: UserSound
    @State private var name: String

    init(controller: AppController, sound: UserSound) {
        _controller = ObservedObject(wrappedValue: controller)
        self.sound = sound
        _name = State(initialValue: sound.name)
    }

    var body: some View {
        HStack(spacing: 10) {
            Button {
                controller.preview(sound.id)
            } label: {
                Image(systemName: "play.circle.fill")
                    .font(.title2)
            }
            .buttonStyle(.borderless)
            .help("Play it")
            .disabled(controller.failedSoundIDs.contains(sound.id))

            TextField("Name", text: $name)
                .textFieldStyle(.roundedBorder)
                .onSubmit { controller.rename(sound.id, to: name) }
                .onDisappear { controller.rename(sound.id, to: name) }

            if controller.failedSoundIDs.contains(sound.id) {
                Label("Can't play", systemImage: "exclamationmark.triangle.fill")
                    .foregroundColor(.orange)
                    .help("macOS can't read this file. Remove it and add an MP3 or WAV instead.")
            }

            keyMenu
                .frame(width: 170)

            Button(role: .destructive) {
                controller.removeSound(sound.id)
            } label: {
                Image(systemName: "trash")
            }
            .buttonStyle(.borderless)
            .help("Remove this sound")
        }
        .padding(.vertical, 2)
    }

    private var keyMenuTitle: String {
        if let key = sound.key { return "Key: " + key.displayName }
        return "Give it a key"
    }

    private var keyMenu: some View {
        Menu(keyMenuTitle) {
            Button("No key") { controller.assignKey(nil, to: sound.id) }
            Divider()
            ForEach(KeyID.assignable, id: \.self) { key in
                Button(menuTitle(for: key)) { controller.assignKey(key, to: sound.id) }
            }
        }
        .help("Pick the key that plays this sound (in Memes on every key and Per key modes)")
    }

    private func menuTitle(for key: KeyID) -> String {
        guard let owner = controller.library.sound(forKey: key), owner.id != sound.id else {
            return key == sound.key ? "\(key.displayName) ✓" : key.displayName
        }
        return "\(key.displayName)  (now: \(owner.name))"
    }
}
#endif
