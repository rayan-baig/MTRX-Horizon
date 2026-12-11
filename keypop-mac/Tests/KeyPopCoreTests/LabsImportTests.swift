import XCTest
@testable import KeyPopCore

/// Fixtures were written by QOR Quasar's own makeTlpack/bakeHtml
/// (scripts/make-test-fixtures.mjs) with generated audio only.
func fixture(_ name: String) throws -> Data {
    let url = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent()
        .appendingPathComponent("Fixtures")
        .appendingPathComponent(name)
    return try Data(contentsOf: url)
}

final class LabsImportTests: XCTestCase {
    private func item(_ result: LabsImportResult, _ padId: String) -> LabsImportItem? {
        result.items.first { $0.origin.padId == padId }
    }

    private func checkSamplePack(_ result: LabsImportResult, file: StaticString = #filePath, line: UInt = #line) {
        XCTAssertEqual(result.packName, "Fixture <Sounds>", file: file, line: line)
        XCTAssertEqual(result.items.count, 7, file: file, line: line)
        XCTAssertEqual(result.skipped.count, 2, file: file, line: line)

        let alpha = item(result, "alpha")
        XCTAssertEqual(alpha?.key, KeyID("a"), "pad keys are lowercased", file: file, line: line)
        XCTAssertEqual(alpha?.label, "Alpha <1>", file: file, line: line)
        XCTAssertEqual(alpha?.format, .wav, file: file, line: line)
        XCTAssertEqual(alpha?.gain ?? 0, 0.5, accuracy: 0.0001, file: file, line: line)
        XCTAssertEqual(alpha?.trimStart ?? 0, 0.1, accuracy: 0.0001, file: file, line: line)
        XCTAssertEqual(alpha?.trimEnd ?? 0, 0.4, accuracy: 0.0001, file: file, line: line)
        XCTAssertEqual(alpha.map { AudioFormat.detect(bytes: $0.audio, mime: nil) }, .wav, file: file, line: line)

        XCTAssertEqual(item(result, "beta")?.key, KeyID("s"), file: file, line: line)
        XCTAssertEqual(item(result, "beta")?.format, .mp3, file: file, line: line)
        XCTAssertEqual(item(result, "beta")?.label, "Beta", "label falls back to the pad label", file: file, line: line)
        XCTAssertEqual(item(result, "spacey")?.key, .space, "a pad on the space bar", file: file, line: line)
        XCTAssertEqual(item(result, "quack")?.key, KeyID("q"), file: file, line: line)
        XCTAssertNil(item(result, "nokey")?.key, file: file, line: line)
        XCTAssertEqual(item(result, "nokey")?.label, "No Key", file: file, line: line)

        // Labs built-in pads: keys from Labs' own packs.
        XCTAssertEqual(item(result, "bruh")?.key, KeyID("g"), file: file, line: line)
        XCTAssertEqual(item(result, "bruh")?.label, "Bruh", file: file, line: line)
        // "huss" is on q in Labs, but the pack Labs opens with ("mine") already uses q.
        XCTAssertNotNil(item(result, "huss"), file: file, line: line)
        XCTAssertNil(item(result, "huss")?.key, file: file, line: line)

        XCTAssertTrue(result.skipped.contains(LabsImportSkip(label: "Air Blast", reason: .noAudio)), file: file, line: line)
        XCTAssertTrue(result.skipped.contains(LabsImportSkip(label: "Recorded Boop", reason: .unsupportedFormat(.webm))), file: file, line: line)

        let keys = result.items.compactMap { $0.key }
        XCTAssertEqual(keys.count, Set(keys).count, "one sound per key", file: file, line: line)
    }

    func testTlpackFromLabs() throws {
        checkSamplePack(try LabsImporter.parse(try fixture("labs-sample.tlpack")))
    }

    func testLabsSingleFileHTML() throws {
        checkSamplePack(try LabsImporter.parse(try fixture("labs-sample.html")))
    }

    func testExtractsBakedJSONOnly() throws {
        let json = try XCTUnwrap(LabsImporter.extractBakedJSON(fromHTML: try fixture("labs-sample.html")))
        XCTAssertEqual(json.first, UInt8(ascii: "{"))
        XCTAssertEqual(json.last, UInt8(ascii: "}"))
    }

    func testHTMLWithoutPack() throws {
        XCTAssertThrowsError(try LabsImporter.parse(try fixture("plain-page.html"))) { error in
            XCTAssertEqual(error as? LabsImportError, .noPackInHTML)
        }
    }

    func testOtherJSONIsRejected() throws {
        XCTAssertThrowsError(try LabsImporter.parse(try fixture("not-labs.json"))) { error in
            XCTAssertEqual(error as? LabsImportError, .notLabsFile)
        }
    }

    func testGarbageIsRejected() {
        XCTAssertThrowsError(try LabsImporter.parse(Data([0x00, 0x01, 0x02, 0xFF]))) { error in
            XCTAssertEqual(error as? LabsImportError, .notLabsFile)
        }
        XCTAssertThrowsError(try LabsImporter.parse(Data("{not json".utf8))) { error in
            XCTAssertEqual(error as? LabsImportError, .notJSON)
        }
    }

    func testBothAppNamesAreAccepted() throws {
        let tlpack = String(decoding: try fixture("labs-sample.tlpack"), as: UTF8.self)
        XCTAssertTrue(tlpack.contains(#""app":"thyonix-labs""#))
        // The old name (before the rename to QOR Quasar)...
        checkSamplePack(try LabsImporter.parse(Data(tlpack.utf8)))
        // ...and the new one, as a .tlpack and baked into a page.
        let renamed = tlpack.replacingOccurrences(of: #""app":"thyonix-labs""#, with: #""app":"qor-quasar""#)
        checkSamplePack(try LabsImporter.parse(Data(renamed.utf8)))
        let html = String(decoding: try fixture("labs-sample.html"), as: UTF8.self)
            .replacingOccurrences(of: #""app":"thyonix-labs""#, with: #""app":"qor-quasar""#)
        XCTAssertTrue(html.contains(#""app":"qor-quasar""#))
        checkSamplePack(try LabsImporter.parse(Data(html.utf8)))
        // Other apps are not packs.
        let other = tlpack.replacingOccurrences(of: #""app":"thyonix-labs""#, with: #""app":"qor-quasar-x""#)
        XCTAssertThrowsError(try LabsImporter.parse(Data(other.utf8))) { error in
            XCTAssertEqual(error as? LabsImportError, .notLabsFile)
        }
    }

    func testEmptyPack() {
        let json = #"{"app":"thyonix-labs","kind":"tlpack","version":1,"packs":[],"sounds":[]}"#
        XCTAssertThrowsError(try LabsImporter.parse(Data(json.utf8))) { error in
            XCTAssertEqual(error as? LabsImportError, .emptyPack)
        }
    }

    private func wavBase64() -> String {
        WavEncoder.encode(mono: [0, 0.5, -0.5, 0], sampleRate: 8000).base64EncodedString()
    }

    func testBadEntriesAreSkippedNotFatal() throws {
        let wav = wavBase64()
        let json = """
        {"app":"thyonix-labs","kind":"tlpack","version":1,"name":"Mixed",
         "packs":[{"id":"Bad ID","name":"x","pads":[{"id":"a","key":"a"}]},
                  {"id":"ok","name":"OK","pads":[{"id":"a","key":"z"},{"id":"b","key":"zz"}]}],
         "sounds":[
           {"packId":"ok","padId":"a","mime":"audio/wav","data":"\(wav)"},
           {"packId":"ok","padId":"b","mime":"audio/wav","data":"\(wav)"},
           {"packId":"ok","padId":"c","mime":"text/plain","data":"\(wav)"},
           {"packId":"ok","padId":"d","mime":"audio/wav","data":"!!!!"},
           {"packId":"NOPE","padId":"e","mime":"audio/wav","data":"\(wav)"},
           {"packId":"ok","padId":"f","mime":"audio/wav","data":"\(wav)","fx":{"volume":9},"trim":{"start":2,"end":1}},
           42
         ]}
        """
        let result = try LabsImporter.parse(Data(json.utf8))
        XCTAssertEqual(result.items.map { $0.origin.padId }, ["a", "b", "f"])
        XCTAssertEqual(result.items[0].key, KeyID("z"))
        XCTAssertNil(result.items[1].key, "a two-letter key is ignored")
        XCTAssertEqual(result.items[2].gain, 1.5, "volume is clamped")
        XCTAssertNil(result.items[2].trimStart, "a backwards trim is ignored")
        XCTAssertEqual(result.skipped.count, 4)
        XCTAssertEqual(result.items[2].label, "F", "label from the pad id")
    }

    func testSamePadTwiceKeepsTheLaterOne() throws {
        let a = WavEncoder.encode(mono: [0, 0.1], sampleRate: 8000).base64EncodedString()
        let b = WavEncoder.encode(mono: [0, 0.2, 0.3], sampleRate: 8000).base64EncodedString()
        let json = """
        {"app":"thyonix-labs","kind":"tlpack","version":1,"sounds":[
          {"packId":"meme","padId":"sigma","label":"First","mime":"audio/wav","data":"\(a)"},
          {"packId":"meme","padId":"sigma","label":"Second","mime":"audio/wav","data":"\(b)"}]}
        """
        let result = try LabsImporter.parse(Data(json.utf8))
        XCTAssertEqual(result.items.count, 1)
        XCTAssertEqual(result.items[0].label, "Second")
        XCTAssertEqual(result.items[0].key, KeyID("f"))
    }

    func testHTMLWithSwappedAttributes() throws {
        let wav = wavBase64()
        let pack = #"{"app":"thyonix-labs","kind":"tlpack","version":1,"sounds":[{"packId":"beats","padId":"kick","mime":"audio/wav","data":"WAV"}]}"#
            .replacingOccurrences(of: "WAV", with: wav)
        let html = "<html><head><meta charset=\"utf-8\"><script id=\"labs-baked-pack\" type=\"application/json\">\(pack)</script></head></html>"
        let result = try LabsImporter.parse(Data(html.utf8))
        XCTAssertEqual(result.items.first?.key, KeyID("q"))
    }

    func testBOMBeforeJSON() throws {
        let wav = wavBase64()
        var data = Data([0xEF, 0xBB, 0xBF, 0x0A])
        data.append(Data(#"{"app":"thyonix-labs","kind":"tlpack","version":1,"sounds":[{"packId":"party","padId":"coin","mime":"audio/wav","data":"\#(wav)"}]}"#.utf8))
        let result = try LabsImporter.parse(data)
        XCTAssertEqual(result.items.first?.key, KeyID("x"))
    }

    func testNewerVersionStillImportsWithAWarning() throws {
        let wav = wavBase64()
        let json = #"{"app":"thyonix-labs","kind":"tlpack","version":2,"sounds":[{"packId":"voices","padId":"yay","mime":"audio/wav","data":"\#(wav)"}]}"#
        let result = try LabsImporter.parse(Data(json.utf8))
        XCTAssertEqual(result.items.count, 1)
        XCTAssertFalse(result.warnings.isEmpty)
    }

    func testSummaryIsFriendly() throws {
        let result = try LabsImporter.parse(try fixture("labs-sample.tlpack"))
        let text = result.summary
        XCTAssertTrue(text.contains("Added 7 sounds"))
        XCTAssertTrue(text.contains("WebM/Ogg"))
        XCTAssertTrue(text.contains("built-in sound"))
    }

    func testEveryBuiltInLabsPackHasUniqueKeys() {
        for (pack, pads) in LabsBuiltInPads.pads {
            let keys = pads.map { $0.key }
            XCTAssertEqual(keys.count, Set(keys).count, pack)
            XCTAssertTrue(pads.allSatisfy { LabsImporter.isValidID($0.id) }, pack)
        }
        XCTAssertEqual(Set(LabsBuiltInPads.packOrder), Set(LabsBuiltInPads.pads.keys))
    }
}
