#!/bin/bash
# Standalone sample. Run only inside the extracted example workspace.
set -euo pipefail
cd "$(dirname "$0")"
for prog in swift cargo codesign; do
    command -v "$prog" >/dev/null || { echo "Missing $prog on PATH" >&2; exit 1; }
done
(
    cd ../GlassDesign
    export CARGO_TARGET_DIR="$PWD/target"
    cargo build --locked --release -p glass-ffi
    mkdir -p macos/Vendor
    cp target/release/libglass_ffi.a macos/Vendor/
)
swift build --product GlassSettings
bin="$(swift build --show-bin-path)/GlassSettings"
app="$PWD/.build/GlassSettings.app"
mkdir -p "$app/Contents/MacOS"
cp "$bin" "$app/Contents/MacOS/GlassSettings"
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>GlassSettings</string>
<key>CFBundleName</key><string>GlassSettings</string>
<key>CFBundleIdentifier</key><string>local.glassdesign.settings-example</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>LSMinimumSystemVersion</key><string>14.0</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
codesign --force --sign - --timestamp=none "$app"
codesign --verify --strict "$app"
printf '%s\n' "$app"
