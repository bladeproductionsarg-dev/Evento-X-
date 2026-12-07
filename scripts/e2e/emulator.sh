#!/usr/bin/env bash
# Boots an Android 15 (API 35) emulator with Google APIs and runs the journeys. Everything is logged to e2e-out.
set -u
OUT="${E2E_OUT:-e2e-out}"
mkdir -p "$OUT"
exec > >(tee "$OUT/emulator-setup.log") 2>&1
# GitHub shows these as annotations on the run, even when the log is not reachable.
note() { local text; text="$(tail -c 3500)"; text="${text//'%'/'%25'}"; text="${text//$'\n'/'%0A'}"; echo "::$1 title=$2::${text}"; }
API="${E2E_API:-35}"
IMG="system-images;android-${API};google_apis;x86_64"
ls -l /dev/kvm 2>&1 | note notice "kvm"
yes | sdkmanager --licenses > /dev/null 2>&1 || true
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
sdkmanager "$IMG" "emulator" "platform-tools" > "$OUT/sdkmanager.log" 2>&1 || tail -20 "$OUT/sdkmanager.log" | note warning "sdkmanager"
ls "$ANDROID_HOME/system-images/android-${API}/google_apis/" 2>&1 | note notice "imagen"
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
"$ANDROID_HOME/emulator/emulator" -accel-check 2>&1 | note notice "aceleración"
AVDMANAGER="$(command -v avdmanager || ls "$ANDROID_HOME"/cmdline-tools/*/bin/avdmanager | head -1)"
echo no | "$AVDMANAGER" create avd -n e2e -k "$IMG" -d pixel_6 --force > "$OUT/avdmanager.log" 2>&1
"$ANDROID_HOME/emulator/emulator" -list-avds 2>&1 | cat - "$OUT/avdmanager.log" | tail -15 | note notice "avd"
"$ANDROID_HOME/emulator/emulator" -avd e2e -no-window -gpu "${E2E_GPU:-swiftshader_indirect}" -noaudio -no-boot-anim \
  -camera-back none -no-snapshot -memory "${E2E_MEMORY:-3072}" > "$OUT/emulator.log" 2>&1 &
echo "Esperando el emulador…"
# Liveness trail: if the emulator vanishes mid-run we want to know when and why.
( while sleep 15; do echo "$(date +%T) qemu=$(pgrep -f qemu-system | head -1) adb=$(timeout 5 adb get-state 2>&1) mem=$(free -m | awk '/Mem/{print $7}')MB"; done ) > "$OUT/liveness.log" 2>&1 &
WATCH=$!
timeout 600 adb wait-for-device || { echo "El emulador no apareció"; tail -40 "$OUT/emulator.log" | note warning "emulador"; exit 2; }
booted=""
for i in $(seq 1 180); do
  booted="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  [ "$booted" = "1" ] && break
  sleep 5
done
echo "boot_completed=$booted después de $((i * 5)) s"
[ "$booted" = "1" ] || { tail -40 "$OUT/emulator.log" | note warning "emulador sin arrancar"; exit 3; }
sleep 20
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
bash scripts/e2e/run.sh
status=$?
[ -f "$OUT/results.md" ] && note notice "Recorridos en Android" < "$OUT/results.md"
[ -s "$OUT/logcat-app.txt" ] && note warning "logcat de la app" < "$OUT/logcat-app.txt"
timeout 10 adb devices 2>&1 | note notice "adb al final"
kill $WATCH 2>/dev/null
tail -25 "$OUT/liveness.log" | note notice "vida del emulador (${E2E_GPU:-swiftshader_indirect})"
grep -iE "fatal|crash|abort|killed|error|segv" "$OUT/emulator.log" | tail -25 | note notice "emulator.log"
sudo dmesg 2>/dev/null | grep -iE "oom|killed process|qemu" | tail -10 | note notice "dmesg"
timeout 20 adb emu kill > /dev/null 2>&1 || true
exit $status
