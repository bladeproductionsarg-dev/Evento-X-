import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";

export const isNative = Capacitor.isNativePlatform();
export async function readSavedState(key) {
  return isNative
    ? (await Preferences.get({ key })).value
    : localStorage.getItem(key);
}
export async function writeSavedState(key, value) {
  if (isNative) await Preferences.set({ key, value });
  else localStorage.setItem(key, value);
}
export async function initializeAndroid({ onBack, onPause, onResume }) {
  if (!isNative) return;
  await SystemBars.setStyle({ style: SystemBarsStyle.Dark });
  await App.addListener("backButton", async () => {
    if (await onBack()) return;
    await App.minimizeApp();
  });
  await App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) onResume();
    else onPause();
  });
}
