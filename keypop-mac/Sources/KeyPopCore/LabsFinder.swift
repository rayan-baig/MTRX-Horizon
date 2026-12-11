import Foundation

/// Looks for Thyonix Labs files the person downloaded, so they can be added
/// with one click: "Thyonix Labs - My Sounds….html", "thyonix-labs….html"
/// (with the pack baked in) and .tlpack files. Only the folders it is given
/// are read, never their subfolders.
public enum LabsFinder {
    /// Bigger files are not Labs packs (a pack holds at most 30 sounds of 12 MB).
    public static let maxFileBytes = 500 * 1024 * 1024

    public struct Found {
        public var url: URL
        public var result: LabsImportResult
    }

    /// Whether a file name looks like a Labs download.
    public static func isCandidateName(_ name: String) -> Bool {
        let lower = name.lowercased()
        if lower.hasSuffix(".tlpack") { return !lower.hasPrefix(".") }
        guard lower.hasSuffix(".html") || lower.hasSuffix(".htm") else { return false }
        return lower.hasPrefix("thyonix labs - my sounds") || lower.hasPrefix("thyonix-labs")
    }

    /// Files in these folders (not in subfolders) with a Labs-like name, newest first.
    public static func candidates(in folders: [URL], fileManager: FileManager = .default) -> [URL] {
        let keys: [URLResourceKey] = [.isRegularFileKey, .contentModificationDateKey, .fileSizeKey]
        var found: [(url: URL, date: Date)] = []
        for folder in folders {
            guard let items = try? fileManager.contentsOfDirectory(at: folder, includingPropertiesForKeys: keys,
                                                                   options: [.skipsHiddenFiles]) else { continue }
            for url in items where isCandidateName(url.lastPathComponent) {
                let values = try? url.resourceValues(forKeys: Set(keys))
                guard values?.isRegularFile == true else { continue }
                if let size = values?.fileSize, size > maxFileBytes { continue }
                found.append((url, values?.contentModificationDate ?? .distantPast))
            }
        }
        found.sort { a, b in a.date != b.date ? a.date > b.date : a.url.path < b.url.path }
        return found.map { $0.url }
    }

    /// The newest Labs file in these folders with sounds that are not in
    /// KeyPop yet (`imported` holds where the sounds already added came from).
    public static func findNew(in folders: [URL], imported: Set<LabsOrigin>,
                               fileManager: FileManager = .default) -> Found? {
        for url in candidates(in: folders, fileManager: fileManager) {
            guard let data = try? Data(contentsOf: url, options: .mappedIfSafe) else { continue }
            let isPack = url.pathExtension.lowercased() == "tlpack"
            // A Labs web page counts only with its sounds baked in.
            if !isPack && LabsImporter.extractBakedJSON(fromHTML: data) == nil { continue }
            guard let result = try? LabsImporter.parse(data), !result.items.isEmpty else { continue }
            if result.items.allSatisfy({ imported.contains($0.origin) }) { continue }
            return Found(url: url, result: result)
        }
        return nil
    }
}
