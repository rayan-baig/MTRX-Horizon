#if os(macOS)
import Foundation
import KeyPopCore

/// The person's sound files, in ~/Library/Application Support/KeyPop/Sounds,
/// and the list of names and keys (library.json) next to them.
final class SoundStore {
    let folder: URL
    let soundsFolder: URL
    private var libraryURL: URL { folder.appendingPathComponent("library.json") }

    init() {
        let fm = FileManager.default
        let support = (try? fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true))
            ?? fm.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support", isDirectory: true)
        folder = support.appendingPathComponent("KeyPop", isDirectory: true)
        soundsFolder = folder.appendingPathComponent("Sounds", isDirectory: true)
        try? fm.createDirectory(at: soundsFolder, withIntermediateDirectories: true)
    }

    func loadLibrary() -> SoundLibrary {
        guard let data = try? Data(contentsOf: libraryURL), let library = SoundLibrary.decode(data) else {
            return SoundLibrary()
        }
        return library
    }

    func save(_ library: SoundLibrary) {
        guard let data = try? library.encoded() else { return }
        try? data.write(to: libraryURL, options: .atomic)
    }

    func url(for sound: UserSound) -> URL {
        soundsFolder.appendingPathComponent(sound.fileName)
    }

    private func existingNames() -> Set<String> {
        Set((try? FileManager.default.contentsOfDirectory(atPath: soundsFolder.path)) ?? [])
    }

    /// Copies an audio file in. Returns its new file name.
    func copyIn(_ source: URL, name: String) throws -> String {
        let fileName = FileNames.unique(base: name, ext: source.pathExtension, existing: existingNames())
        try FileManager.default.copyItem(at: source, to: soundsFolder.appendingPathComponent(fileName))
        return fileName
    }

    /// Writes audio bytes (from a Labs pack) as a new file. Returns its file name.
    func write(_ data: Data, name: String, ext: String) throws -> String {
        let fileName = FileNames.unique(base: name, ext: ext, existing: existingNames())
        try data.write(to: soundsFolder.appendingPathComponent(fileName), options: .atomic)
        return fileName
    }

    func delete(fileName: String) {
        guard !fileName.isEmpty, !fileName.contains("/") else { return }
        try? FileManager.default.removeItem(at: soundsFolder.appendingPathComponent(fileName))
    }
}
#endif
