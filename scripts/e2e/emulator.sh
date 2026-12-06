#!/usr/bin/env bash
# Boots an Android 15 (API 35) emulator with Google APIs and runs the journeys. Everything is logged to e2e-out.
set -u
OUT="${E2E_OUT:-e2e-out}"
mkdir -p "$OUT"
exec > >(tee "$OUT/emulator-setup.log") 2>&1
API="${E2E_API:-35}"
IMG="system-images;android-${API};google_apis;x86_64"
ls -l /dev/kvm || true
yes | sdkmanager --licenses > /dev/null 2>&1 || true
sdkmanager "$IMG" "emulator" "platform-tools" > /dev/null
export PATH="$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
echo no | avdmanager create avd -n e2e -k "$IMG" -d pixel_6 --force
"$ANDROID_HOME/emulator/emulator" -avd e2e -no-window -gpu swiftshader_indirect -noaudio -no-boot-anim \
  -camera-back none -no-snapshot -memory 4096 > "$OUT/emulator.log" 2>&1 &
echo "Esperando el emulador…"
timeout 600 adb wait-for-device || { echo "El emulador no apareció"; tail -50 "$OUT/emulator.log"; exit 2; }
booted=""
for i in $(seq 1 180); do
  booted="$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')"
  [ "$booted" = "1" ] && break
  sleep 5
done
echo "boot_completed=$booted después de $((i * 5)) s"
[ "$booted" = "1" ] || { tail -80 "$OUT/emulator.log"; exit 3; }
sleep 20
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
bash scripts/e2e/run.sh
status=$?
adb emu kill > /dev/null 2>&1 || true
exit $status
