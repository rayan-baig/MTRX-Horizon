import Foundation

/// Looks for Quasar Labs sound files the person downloaded, so they can be
/// added with one click: .tlpack files, and web pages with the pack baked in
/// ("Quasar Labs - My Sounds….html" and "quasar-labs….html"; the older
/// "Thyonix Labs - My Sounds….html", "thyonix-labs….html",
/// "QOR Quasar - My Sounds….html" and "qor-quasar….html"; or any other
/// .html with the `labs-baked-pack` script). Only the folders it is given are
/// read, never their subfolders.
public enum LabsFinder {
    /// Bigger files are not Labs packs (a pack holds at most 30 sounds of 12 MB).
    public static let maxFileBytes = 500 * 1024 * 1024

    public struct Found {
        public var url: URL
        public var result: LabsImportResult
    }

    /// How downloaded sound pages are named.
    /// "Quasar Labs" is the current name; the older names still count.
    public static let knownPrefixes = [
        "quasar labs - my sounds", "quasar-labs",
        "thyonix labs - my sounds", "thyonix-labs",
        "qor quasar - my sounds", "qor-quasar",
    ]

    static func isHTML(_ lower: String) -> Bool {
        lower.hasSuffix(".html") || lower.hasSuffix(".htm")
    }

    /// A name a Labs download has.
    public static func isKnownName(_ name: String) -> Bool {
        let lower = name.lowercased()
        if lower.hasPrefix(".") { return false }
        if lower.hasSuffix(".tlpack") { return true }
        return isHTML(lower) && knownPrefixes.contains { lower.hasPrefix($0) }
    }

    /// Files worth opening: .tlpack files and web pages (a page only counts
    /// if the `labs-baked-pack` script is inside).
    public static func isCandidateName(_ name: String) -> Bool {
        let lower = name.lowercased()
        return !lower.hasPrefix(".") && (lower.hasSuffix(".tlpack") || isHTML(lower))
    }

    /// .tlpack and .html files in these folders (not in subfolders): the
    /// known download names first, then the rest, each newest first.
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
        found.sort { a, b in
            let ka = isKnownName(a.url.lastPathComponent), kb = isKnownName(b.url.lastPathComponent)
            if ka != kb { return ka }
            return a.date != b.date ? a.date > b.date : a.url.path < b.url.path
        }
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
