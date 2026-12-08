#!/usr/bin/env bash
# Runs inside android-emulator-runner. Installs the debug APK and drives the three journeys.
set -u
OUT="${E2E_OUT:-e2e-out}"
mkdir -p "$OUT"
adb wait-for-device
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
adb shell getprop ro.build.version.release > "$OUT/android-version.txt"
# With E2E_OLD_APK (0.6.0) that one goes first: journey 0 installs 0.7 on top of it and checks the data.
if [ -n "${E2E_OLD_APK:-}" ] && [ -f "$E2E_OLD_APK" ]; then
  adb install -r "$E2E_OLD_APK"
else
  unset E2E_OLD_APK
  adb install -r -g android/app/build/outputs/apk/debug/app-debug.apk
fi
adb logcat -c
adb logcat -v time > "$OUT/logcat.txt" 2>&1 &
LOGCAT=$!
timeout 55m node scripts/e2e/android.mjs 2>&1 | tee "$OUT/run-log.txt"
status=${PIPESTATUS[0]}
kill $LOGCAT 2>/dev/null || true
timeout 30 adb shell dumpsys appwidget > "$OUT/appwidget.txt" 2>&1 || true
grep -E "FATAL|AndroidRuntime|EventoX|Capacitor/Console" "$OUT/logcat.txt" | tail -40 > "$OUT/logcat-app.txt" || true
exit $status
