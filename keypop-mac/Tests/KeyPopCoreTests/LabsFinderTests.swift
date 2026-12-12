import XCTest
@testable import KeyPopCore

final class LabsFinderTests: XCTestCase {
    private var root: URL!

    override func setUpWithError() throws {
        root = FileManager.default.temporaryDirectory.appendingPathComponent("keypop-finder-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: root, withIntermediateDirectories: true)
    }

    override func tearDownWithError() throws {
        try? FileManager.default.removeItem(at: root)
    }

    private func folder(_ name: String) throws -> URL {
        let url = root.appendingPathComponent(name, isDirectory: true)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private func write(_ data: Data, _ name: String, in dir: URL, age: TimeInterval = 0) throws -> URL {
        let url = dir.appendingPathComponent(name)
        try data.write(to: url)
        try FileManager.default.setAttributes([.modificationDate: Date(timeIntervalSinceNow: -age)], ofItemAtPath: url.path)
        return url
    }

    func testFileNames() {
        // "Quasar Labs" names (the current one)...
        XCTAssertTrue(LabsFinder.isKnownName("Quasar Labs - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isKnownName("Quasar Labs - My Sounds (1).html"))
        XCTAssertTrue(LabsFinder.isKnownName("quasar labs - my sounds (12).HTM"))
        XCTAssertTrue(LabsFinder.isKnownName("quasar-labs.html"))
        XCTAssertTrue(LabsFinder.isKnownName("quasar-labs-my-sounds.html"))
        XCTAssertFalse(LabsFinder.isKnownName("Quasar Labs - My Sounds.mp3"))
        XCTAssertFalse(LabsFinder.isKnownName("my quasar-labs.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("Quasar Labs - My Sounds (1).html"))
        // ..."QOR Quasar" names...
        XCTAssertTrue(LabsFinder.isKnownName("QOR Quasar - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isKnownName("QOR Quasar - My Sounds (3).html"))
        XCTAssertTrue(LabsFinder.isKnownName("qor quasar - my sounds copy.HTML"))
        XCTAssertTrue(LabsFinder.isKnownName("qor-quasar.html"))
        XCTAssertTrue(LabsFinder.isKnownName("qor-quasar-my-sounds.htm"))
        XCTAssertFalse(LabsFinder.isKnownName("QOR Quasar - My Sounds.mp3"))
        XCTAssertFalse(LabsFinder.isKnownName("my qor-quasar.html"))
        // ...and "Thyonix Labs" names.
        XCTAssertTrue(LabsFinder.isKnownName("Thyonix Labs - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isKnownName("Thyonix Labs - My Sounds (2).html"))
        XCTAssertTrue(LabsFinder.isKnownName("thyonix-labs.html"))
        XCTAssertTrue(LabsFinder.isKnownName("thyonix-labs-my-sounds.html"))
        XCTAssertFalse(LabsFinder.isKnownName("my thyonix-labs.html"))
        XCTAssertTrue(LabsFinder.isKnownName("party.tlpack"))
        XCTAssertFalse(LabsFinder.isKnownName("homework.html"))
        XCTAssertFalse(LabsFinder.isKnownName("tlpack.txt"))
        // Any web page is worth opening: it counts only with the pack baked in.
        XCTAssertTrue(LabsFinder.isCandidateName("homework.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("QOR Quasar - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("Thyonix Labs - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("party.tlpack"))
        XCTAssertFalse(LabsFinder.isCandidateName("song.mp3"))
        XCTAssertFalse(LabsFinder.isCandidateName(".hidden.html"))
    }

    func testFindsLabsFilesInTheFolders() throws {
        let downloads = try folder("Downloads")
        let desktop = try folder("Desktop")
        let documents = try folder("Documents")
        let html = try fixture("labs-sample.html")
        _ = try write(html, "Thyonix Labs - My Sounds.html", in: downloads, age: 3600)
        let newer = try write(try fixture("labs-sample.tlpack"), "my-pack.tlpack", in: desktop, age: 60)
        _ = try write(try fixture("plain-page.html"), "qor-quasar-notes.html", in: documents)  // newest known name, no sounds
        _ = try write(Data("hello".utf8), "notes.txt", in: documents)                          // not a candidate
        _ = try write(try fixture("plain-page.html"), "homework.html", in: documents, age: 10) // a page, no sounds

        let candidates = LabsFinder.candidates(in: [downloads, desktop, documents])
        XCTAssertEqual(candidates.map { $0.lastPathComponent },
                       ["qor-quasar-notes.html", "my-pack.tlpack", "Thyonix Labs - My Sounds.html", "homework.html"],
                       "known names first, newest first")

        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads, desktop, documents], imported: []))
        XCTAssertEqual(found.url.lastPathComponent, newer.lastPathComponent)
        XCTAssertEqual(found.result.items.count, 7)
    }

    func testFindsTheQorQuasarName() throws {
        let downloads = try folder("Downloads")
        // A "QOR Quasar" page: the same pack with "qor-quasar" as its app.
        let html = String(decoding: try fixture("labs-sample.html"), as: UTF8.self)
            .replacingOccurrences(of: #""app":"thyonix-labs""#, with: #""app":"qor-quasar""#)
        XCTAssertTrue(html.contains(#""app":"qor-quasar""#), "the fixture has an app field to rename")
        _ = try write(Data(html.utf8), "QOR Quasar - My Sounds (1).html", in: downloads)
        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads], imported: []))
        XCTAssertEqual(found.url.lastPathComponent, "QOR Quasar - My Sounds (1).html")
        XCTAssertEqual(found.result.items.count, 7)
    }

    func testFindsBothLabsFileNames() throws {
        // The same baked pack (still "app":"thyonix-labs" inside) under the
        // new and the old file name: both are found and import the same sounds.
        let html = try fixture("labs-sample.html")
        XCTAssertTrue(String(decoding: html, as: UTF8.self).contains(#""app":"thyonix-labs""#))
        var results: [LabsImportResult] = []
        for name in ["Quasar Labs - My Sounds.html", "Quasar Labs - My Sounds (1).html",
                     "Thyonix Labs - My Sounds.html", "Thyonix Labs - My Sounds (2).html"] {
            let dir = try folder(UUID().uuidString)
            _ = try write(html, name, in: dir)
            _ = try write(try fixture("plain-page.html"), "homework.html", in: dir) // newer, but not a known name
            XCTAssertEqual(LabsFinder.candidates(in: [dir]).first?.lastPathComponent, name, "known names come first")
            let found = try XCTUnwrap(LabsFinder.findNew(in: [dir], imported: []), name)
            XCTAssertEqual(found.url.lastPathComponent, name)
            XCTAssertEqual(found.result.items.count, 7, name)
            results.append(found.result)
        }
        XCTAssertTrue(results.allSatisfy { $0.items == results[0].items })

        // Both names in one folder: the newest one is offered first.
        let both = try folder("Both")
        _ = try write(html, "Thyonix Labs - My Sounds.html", in: both, age: 3600)
        _ = try write(html, "Quasar Labs - My Sounds (1).html", in: both, age: 60)
        XCTAssertEqual(LabsFinder.candidates(in: [both]).map { $0.lastPathComponent },
                       ["Quasar Labs - My Sounds (1).html", "Thyonix Labs - My Sounds.html"])
    }

    func testPackAppIDs() throws {
        let html = String(decoding: try fixture("labs-sample.html"), as: UTF8.self)
        for app in ["thyonix-labs", "quasar-labs", "qor-quasar"] {
            let renamed = html.replacingOccurrences(of: #""app":"thyonix-labs""#, with: "\"app\":\"\(app)\"")
            XCTAssertEqual(try LabsImporter.parse(Data(renamed.utf8)).items.count, 7, app)
        }
        let other = html.replacingOccurrences(of: #""app":"thyonix-labs""#, with: #""app":"someone-else""#)
        XCTAssertThrowsError(try LabsImporter.parse(Data(other.utf8)))
    }

    func testFindsAnyPageWithThePackInside() throws {
        let downloads = try folder("Downloads")
        _ = try write(try fixture("plain-page.html"), "homework.html", in: downloads)
        XCTAssertNil(LabsFinder.findNew(in: [downloads], imported: []), "a page without the pack")
        _ = try write(try fixture("labs-sample.html"), "my sounds backup.html", in: downloads, age: 60)
        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads], imported: []))
        XCTAssertEqual(found.url.lastPathComponent, "my sounds backup.html")
    }

    func testNotInSubfolders() throws {
        let downloads = try folder("Downloads")
        let inner = try folder("Downloads/old")
        _ = try write(try fixture("labs-sample.html"), "Thyonix Labs - My Sounds.html", in: inner)
        XCTAssertTrue(LabsFinder.candidates(in: [downloads]).isEmpty)
        XCTAssertNil(LabsFinder.findNew(in: [downloads], imported: []))
    }

    func testSkipsSoundsAlreadyAdded() throws {
        let downloads = try folder("Downloads")
        _ = try write(try fixture("labs-sample.html"), "Thyonix Labs - My Sounds.html", in: downloads)
        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads], imported: []))
        let origins = Set(found.result.items.map { $0.origin })
        XCTAssertNil(LabsFinder.findNew(in: [downloads], imported: origins), "already added")
        var some = origins
        some.remove(found.result.items[0].origin)
        XCTAssertNotNil(LabsFinder.findNew(in: [downloads], imported: some), "one sound is still new")
    }

    func testMissingFoldersAreFine() {
        let nowhere = root.appendingPathComponent("does-not-exist")
        XCTAssertTrue(LabsFinder.candidates(in: [nowhere]).isEmpty)
        XCTAssertNil(LabsFinder.findNew(in: [nowhere], imported: []))
    }

    func testFoundSoundsMakeAFullMemeMap() throws {
        let downloads = try folder("Downloads")
        _ = try write(try fixture("labs-sample.tlpack"), "sounds.tlpack", in: downloads)
        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads], imported: []))
        let library = found.result.items.enumerated().map { i, item in
            UserSound(id: "id\(i)", name: item.label, fileName: "\(i).wav", key: item.key, labs: item.origin)
        }
        let map = MemeMap(sounds: library)
        for key in MemeMap.typingKeys { XCTAssertNotNil(map.soundID(for: key), key.rawValue) }
        for sound in library {
            if let key = sound.key { XCTAssertEqual(map.soundID(for: key), sound.id) }
        }
    }
}
