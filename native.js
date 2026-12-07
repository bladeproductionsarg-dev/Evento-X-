import { Capacitor, SystemBars, SystemBarsStyle, registerPlugin } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";

export const isNative = Capacitor.isNativePlatform();
export async function readSavedState(key) {
  return isNative
    ? (await Preferences.get({ key })).value
    : localStorage.getItem(key);
}
// On Android the write is committed to disk before it resolves (see SavedStatePlugin.java).
const SavedState = registerPlugin("SavedState");
export async function writeSavedState(key, value) {
  if (isNative) await SavedState.write({ key, value });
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

const BackupFile = registerPlugin("BackupFile");
// Returns false when the user closes the file picker without choosing.
export async function saveTextFile(name, content) {
  if (isNative) return !(await BackupFile.save({ name, content })).cancelled;
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
// Returns the file's text, or null when the user cancels.
export async function openTextFile() {
  if (isNative) {
    const result = await BackupFile.open();
    return result.cancelled ? null : result.content;
  }
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement("input"), {
      type: "file",
      accept: "application/json,.json",
    });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) resolve(null);
      else file.text().then(resolve, () => resolve(null));
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
