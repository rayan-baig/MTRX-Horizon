// swift-tools-version:5.9
// KeyPop: a menu-bar app that plays a sound for every key you type.
//
// Tools version 5.9 on purpose: it builds in the Swift 5 language mode, so the
// stricter Swift 6 concurrency checks of newer compilers stay warnings and
// never break the build. KeyPopCore has no AppKit or AVFoundation imports, so
// `swift test` also runs on Linux.
import PackageDescription

let package = Package(
    name: "KeyPop",
    platforms: [.macOS(.v13)],
    products: [
        .executable(name: "KeyPop", targets: ["KeyPop"]),
        .library(name: "KeyPopCore", targets: ["KeyPopCore"]),
    ],
    targets: [
        .target(name: "KeyPopCore"),
        .executableTarget(name: "KeyPop", dependencies: ["KeyPopCore"]),
        .testTarget(
            name: "KeyPopCoreTests",
            dependencies: ["KeyPopCore"],
            exclude: ["Fixtures"]
        ),
    ],
    swiftLanguageVersions: [.v5]
)
