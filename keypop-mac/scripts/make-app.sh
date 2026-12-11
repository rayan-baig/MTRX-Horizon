#!/usr/bin/env bash
# Builds KeyPop.app (one universal binary for Apple Silicon and Intel) and a
# drag-to-Applications disk image, dist/KeyPop-<version>-mac.dmg.
# Runs on macOS with Xcode (or the Command Line Tools) installed.
#
# The app is ad-hoc signed ("codesign -s -"): it runs on any Mac after
# "Open Anyway" once (see INSTALL.md), but it isn't notarised by Apple.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="$(tr -d '[:space:]' < VERSION)"
BUILD_NUMBER="${BUILD_NUMBER:-${GITHUB_RUN_NUMBER:-$(git rev-list --count HEAD 2>/dev/null || echo 1)}}"
BUNDLE_ID="com.thyonix.keypop"
DIST="$ROOT/dist"
APP="$DIST/KeyPop.app"
DMG="$DIST/KeyPop-$VERSION-mac.dmg"
WORK="$DIST/work"

echo "==> KeyPop $VERSION ($BUILD_NUMBER)"
rm -rf "$DIST"
mkdir -p "$WORK"

echo "==> Building a universal release binary (arm64 + x86_64)"
swift build -c release --arch arm64 --arch x86_64 --product KeyPop
BIN_DIR="$(swift build -c release --arch arm64 --arch x86_64 --show-bin-path)"
BIN="$BIN_DIR/KeyPop"
test -x "$BIN"
lipo -archs "$BIN"

echo "==> Assembling KeyPop.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/KeyPop"
printf 'APPL????' > "$APP/Contents/PkgInfo"

echo "==> Drawing the icon"
swiftc -O -o "$WORK/make-icon" "$ROOT/scripts/make-icon.swift"
"$WORK/make-icon" "$WORK/KeyPop.iconset"
iconutil -c icns "$WORK/KeyPop.iconset" -o "$APP/Contents/Resources/KeyPop.icns"

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>en</string>
    <key>CFBundleDisplayName</key>
    <string>KeyPop</string>
    <key>CFBundleExecutable</key>
    <string>KeyPop</string>
    <key>CFBundleIconFile</key>
    <string>KeyPop</string>
    <key>CFBundleIdentifier</key>
    <string>$BUNDLE_ID</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>KeyPop</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>$VERSION</string>
    <key>CFBundleVersion</key>
    <string>$BUILD_NUMBER</string>
    <key>LSApplicationCategoryType</key>
    <string>public.app-category.utilities</string>
    <key>LSMinimumSystemVersion</key>
    <string>13.0</string>
    <key>LSUIElement</key>
    <true/>
    <key>NSHighResolutionCapable</key>
    <true/>
    <key>NSHumanReadableCopyright</key>
    <string>Made by Thyonix Labs</string>
    <key>NSPrincipalClass</key>
    <string>NSApplication</string>
</dict>
</plist>
PLIST
plutil -lint "$APP/Contents/Info.plist"

echo "==> Signing (ad-hoc)"
codesign --force --deep -s - "$APP"
codesign --verify --deep --strict --verbose=2 "$APP"

echo "==> Making the disk image"
STAGE="$WORK/dmg"
mkdir -p "$STAGE"
ditto "$APP" "$STAGE/KeyPop.app"
ln -s /Applications "$STAGE/Applications"
# hdiutil now and then fails with "Resource busy" on build machines; try again.
for attempt in 1 2 3; do
    if hdiutil create -volname "KeyPop" -srcfolder "$STAGE" -ov -format UDZO "$DMG"; then
        break
    fi
    if [ "$attempt" = 3 ]; then
        echo "hdiutil create failed" >&2
        exit 1
    fi
    sleep 5
done
rm -rf "$WORK"

echo "==> Done"
echo "App: $APP"
echo "DMG: $DMG"
