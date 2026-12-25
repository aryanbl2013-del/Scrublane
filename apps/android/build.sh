#!/bin/bash
# Builds Scrublane.apk (Android 10 and newer) from the four pages and hear.js two folders up. Needs only the Android SDK and a JDK; nothing is downloaded.
# The key in $KEYS proves that an update comes from the same maker. Without it, phones refuse updates, so keep a copy somewhere safe and never put it in git.
set -euo pipefail
cd "$(dirname "$0")"; HERE="$PWD"
[ -f ../local.sh ] && . ../local.sh # where the tools are on this computer, not on git
SDK="${ANDROID_HOME:?Set ANDROID_HOME to the folder of the Android SDK}"; [ -z "${JAVA_HOME:-}" ] || export PATH="$JAVA_HOME/bin:$PATH"
KEYS="${SCRUBLANE_KEYS:-$HOME/Scrublane signing key}"; PAGES="${PAGES:-../..}"; OUT="${OUT:-$HERE/../Scrublane.apk}"
T="$(ls -d "$SDK"/build-tools/* | tail -1)"; JAR="$(ls -d "$SDK"/platforms/android-*/android.jar | tail -1)"
W="$(mktemp -d "${TMPDIR:-/tmp}/scrublane-apk.XXXXXX")"; trap 'rm -rf "$W"' EXIT
for p in index projects about; do grep -qF "Version $(cat ../version.txt)" "$PAGES/$p.html" || { echo "$p.html does not say Version $(cat ../version.txt)"; exit 1; }; done
mkdir -p "$W/assets" "$W/src" "$W/classes" "$W/dex"
for p in index home projects about; do cp "$PAGES/$p.html" "$W/assets/"; done; cp "$PAGES/hear.js" "$W/assets/"; cp -R "$PAGES/js" "$W/assets/"
cp -R src/. "$W/src/"
# the page rules come from the computer version, so there is one place to change them
python3 -I - "$W/src/app/scrublane/editor/MainActivity.java" ../main.go <<'P'
import re,sys
f,go=sys.argv[1:];s=open(f).read();rules=''.join(re.findall(r'"([^"]*)"',re.search(r'const policy = ((?:"[^"]*"[\s+]*)+)',open(go).read())[1]));assert "default-src 'self'" in rules and 'frame-ancestors' in rules;assert s.count('@POLICY@')==1;open(f,'w').write(s.replace('@POLICY@',rules))
P
"$T/aapt2" compile --dir res -o "$W/res.zip"
IFS=. read -r major minor patch <<< "$(cat ../version.txt)" # Android only installs an update whose number is higher
"$T/aapt2" link --version-name "$major.$minor.$patch" --version-code $((major*10000+minor*100+patch)) -o "$W/base.apk" -I "$JAR" --manifest AndroidManifest.xml -A "$W/assets" "$W/res.zip"
find "$W/src" -name '*.java' > "$W/list"
javac -Xlint:all,-options,-serial,-deprecation -source 17 -target 17 -encoding utf-8 -classpath "$JAR" -d "$W/classes" @"$W/list"
"$T/d8" --release --min-api 29 --lib "$JAR" --output "$W/dex" $(find "$W/classes" -name '*.class')
(cd "$W/dex" && zip -q -X "$W/base.apk" classes.dex)
"$T/zipalign" -f 4 "$W/base.apk" "$W/aligned.apk"
if [ ! -f "$KEYS/scrublane.p12" ]; then
  mkdir -p "$KEYS"; chmod 700 "$KEYS"; (umask 077; openssl rand -hex 24 > "$KEYS/password.txt")
  keytool -genkeypair -keystore "$KEYS/scrublane.p12" -storetype PKCS12 -storepass:file "$KEYS/password.txt" -alias scrublane -keyalg RSA -keysize 4096 -validity 36500 -dname "CN=Scrublane" 2>/dev/null
  chmod 600 "$KEYS/scrublane.p12"; echo "made a new signing key in $KEYS"
fi
"$T/apksigner" sign --ks "$KEYS/scrublane.p12" --ks-pass "file:$KEYS/password.txt" --min-sdk-version 29 --out "$W/Scrublane.apk" "$W/aligned.apk"
"$T/apksigner" verify --min-sdk-version 29 "$W/Scrublane.apk"
cp "$W/Scrublane.apk" "$OUT"; ls -l "$OUT"
