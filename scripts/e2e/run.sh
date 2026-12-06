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
adb install -r -g android/app/build/outputs/apk/debug/app-debug.apk
adb logcat -c
node scripts/e2e/android.mjs
status=$?
adb logcat -d > "$OUT/logcat.txt" 2>&1 || true
adb shell dumpsys appwidget > "$OUT/appwidget.txt" 2>&1 || true
adb shell dumpsys activity service WorkManager > /dev/null 2>&1 || true
exit $status
