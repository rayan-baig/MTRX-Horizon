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
        XCTAssertTrue(LabsFinder.isCandidateName("Thyonix Labs - My Sounds.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("Thyonix Labs - My Sounds (2).html"))
        XCTAssertTrue(LabsFinder.isCandidateName("thyonix labs - my sounds copy.HTML"))
        XCTAssertTrue(LabsFinder.isCandidateName("thyonix-labs.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("thyonix-labs-my-sounds.html"))
        XCTAssertTrue(LabsFinder.isCandidateName("party.tlpack"))
        XCTAssertFalse(LabsFinder.isCandidateName("Thyonix Labs - My Sounds.mp3"))
        XCTAssertFalse(LabsFinder.isCandidateName("homework.html"))
        XCTAssertFalse(LabsFinder.isCandidateName("my thyonix-labs.html"))
        XCTAssertFalse(LabsFinder.isCandidateName("tlpack.txt"))
    }

    func testFindsTheNewestLabsFileInTheFolders() throws {
        let downloads = try folder("Downloads")
        let desktop = try folder("Desktop")
        let documents = try folder("Documents")
        let html = try fixture("labs-sample.html")
        _ = try write(html, "Thyonix Labs - My Sounds.html", in: downloads, age: 3600)
        let newer = try write(try fixture("labs-sample.tlpack"), "my-pack.tlpack", in: desktop, age: 60)
        _ = try write(try fixture("plain-page.html"), "thyonix-labs-notes.html", in: documents)  // newest, no sounds
        _ = try write(html, "homework.html", in: documents)                                      // wrong name

        let candidates = LabsFinder.candidates(in: [downloads, desktop, documents])
        XCTAssertEqual(candidates.map { $0.lastPathComponent },
                       ["thyonix-labs-notes.html", "my-pack.tlpack", "Thyonix Labs - My Sounds.html"])

        let found = try XCTUnwrap(LabsFinder.findNew(in: [downloads, desktop, documents], imported: []))
        XCTAssertEqual(found.url.lastPathComponent, newer.lastPathComponent)
        XCTAssertEqual(found.result.items.count, 7)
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
