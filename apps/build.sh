#!/bin/bash
# Builds Scrublane.app and Scrublane.dmg (Mac, Apple and Intel chips) and Scrublane.exe (Windows, 64-bit) from the four pages and hear.js in the folder above.
# Needs Go in $GO, and Xcode for the part that writes captions. Uses only what comes with them, so nothing is downloaded.
set -euo pipefail
cd "$(dirname "$0")"; HERE="$PWD"
[ -f local.sh ] && . ./local.sh # where the tools are on this computer, not on git
GO="${GO:-$(command -v go)}"
W="$(mktemp -d "${TMPDIR:-/tmp}/chop-build.XXXXXX")"
trap 'chmod -R u+w "$W"; rm -rf "$W"' EXIT
mkdir -p "$W/src/web/js" "$W/win" "$W/Scrublane.iconset" "$W/Scrublane.app/Contents/MacOS" "$W/Scrublane.app/Contents/Resources"
VERSION="$(cat version.txt)"; [ -n "$VERSION" ]
for p in index projects about; do grep -qF "Version $VERSION" "../$p.html" || { echo "$p.html does not say Version $VERSION"; exit 1; }; done
cp go.mod ./*.go "$W/src/"; cp ../index.html ../home.html ../projects.html ../about.html ../hear.js "$W/src/web/"; cp ../js/*.js "$W/src/web/js/"

# icons: the Mac one has a margin around the tile, the Windows one fills the square
for n in 16 32 128 256 512; do
  sips -z $n $n icon.png --out "$W/Scrublane.iconset/icon_${n}x${n}.png" >/dev/null
  sips -z $((n*2)) $((n*2)) icon.png --out "$W/Scrublane.iconset/icon_${n}x${n}@2x.png" >/dev/null
done
iconutil -c icns "$W/Scrublane.iconset" -o "$W/Scrublane.app/Contents/Resources/Scrublane.icns"
sips -c 824 824 icon.png --out "$W/full.png" >/dev/null
pics=(); for n in 16 24 32 48 64 128 256; do sips -z $n $n "$W/full.png" --out "$W/win/$n.png" >/dev/null; pics+=("$W/win/$n.png"); done
python3 resource.py "$W/src/chop_windows_amd64.syso" "${pics[@]}"

export GOTOOLCHAIN=local GOPROXY=off GOTELEMETRY=off GOFLAGS=-buildvcs=false CGO_ENABLED=0 GOCACHE="${CHOP_CACHE:-$W/cache}" GOPATH="$W/gopath"
cd "$W/src"
"$GO" vet .; GOOS=windows GOARCH=amd64 "$GO" vet .
"$GO" test .
# recognizes speech for captions; it needs macOS 26, and on an older Mac the rest of Scrublane works without it
xcrun swiftc -parse-as-library -O -gnone -file-prefix-map "$HERE=." -target arm64-apple-macos26.0 "$HERE/words.swift" -o "$W/Scrublane.app/Contents/MacOS/words"
strip -x "$W/Scrublane.app/Contents/MacOS/words"
# -trimpath and no build id: nothing about the computer that built it goes into the files
for a in arm64 amd64; do GOOS=darwin GOARCH=$a "$GO" build -trimpath -ldflags "-s -w -buildid=" -o "$W/mac-$a" .; done
lipo -create "$W/mac-arm64" "$W/mac-amd64" -output "$W/Scrublane.app/Contents/MacOS/Scrublane"
GOOS=windows GOARCH=amd64 "$GO" build -trimpath -ldflags "-H windowsgui -s -w -buildid=" -o "$W/Scrublane.exe" .

cat > "$W/Scrublane.app/Contents/Info.plist" <<'P'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Scrublane</string>
<key>CFBundleIdentifier</key><string>local.chop.editor</string>
<key>CFBundleExecutable</key><string>Scrublane</string>
<key>CFBundleIconFile</key><string>Scrublane</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>VERSION</string>
<key>CFBundleVersion</key><string>VERSION</string>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.video</string>
<key>LSUIElement</key><true/>
</dict></plist>
P
sed -i '' "s/VERSION/$VERSION/" "$W/Scrublane.app/Contents/Info.plist"
# Without SIGN_ID the app only opens without a warning on the Mac that built it. To give it to other people:
#   SIGN_ID="Developer ID Application: ..." NOTARY_PROFILE="name saved with xcrun notarytool store-credentials" bash build.sh
SIGN_ID="${SIGN_ID:--}"; how=(--force --options runtime --sign "$SIGN_ID"); [ "$SIGN_ID" = - ] || how+=(--timestamp)
codesign "${how[@]}" "$W/Scrublane.app/Contents/MacOS/words"
codesign "${how[@]}" "$W/Scrublane.app"
codesign --verify --strict "$W/Scrublane.app"
# the .dmg shows Scrublane next to a shortcut to Applications, to drag it across
mkdir "$W/dmg"; ditto "$W/Scrublane.app" "$W/dmg/Scrublane.app"; ln -s /Applications "$W/dmg/Applications"
hdiutil create -quiet -volname Scrublane -srcfolder "$W/dmg" -fs HFS+ -format UDZO "$W/Scrublane.dmg"
hdiutil verify -quiet "$W/Scrublane.dmg"
if [ "$SIGN_ID" != - ]; then
  codesign --force --timestamp --sign "$SIGN_ID" "$W/Scrublane.dmg"
  if [ -n "${NOTARY_PROFILE:-}" ]; then # Apple checks it, and the answer is attached to the .dmg
    xcrun notarytool submit "$W/Scrublane.dmg" --keychain-profile "$NOTARY_PROFILE" --wait
    xcrun stapler staple "$W/Scrublane.dmg"
  fi
fi
mkdir -p "$HERE/Scrublane.app"; rsync -a --delete "$W/Scrublane.app/" "$HERE/Scrublane.app/"; cp "$W/Scrublane.exe" "$W/Scrublane.dmg" "$HERE/"
ls -l "$HERE/Scrublane.app/Contents/MacOS/Scrublane" "$HERE/Scrublane.exe" "$HERE/Scrublane.dmg"
