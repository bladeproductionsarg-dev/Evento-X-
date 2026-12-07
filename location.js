import { registerPlugin } from "@capacitor/core";
import { isNative } from "./native.js";
import { dateKey, distanceMeters } from "./streak.js";
const GymLocation = registerPlugin("GymLocation");
const KEY = "evento-x:gym";
function webStatus() {
  let data;
  try {
    data = JSON.parse(localStorage.getItem(KEY));
  } catch {}
  const gym = data?.gym;
  const valid =
    gym &&
    typeof gym.name === "string" &&
    Number.isFinite(gym.latitude) &&
    Math.abs(gym.latitude) <= 90 &&
    Number.isFinite(gym.longitude) &&
    Math.abs(gym.longitude) <= 180 &&
    Number.isFinite(gym.radius) &&
    gym.radius >= 100 &&
    gym.radius <= 500;
  return {
    gym: valid ? gym : null,
    visits: Array.isArray(data?.visits) ? data.visits : [],
    trackingActive: false,
    backgroundGranted: false,
    preciseGranted: false,
    locationEnabled: true,
  };
}
export const getGymStatus = () =>
  isNative ? GymLocation.getStatus() : Promise.resolve(webStatus());
export async function saveGym(gym) {
  if (isNative) return GymLocation.configure(gym);
  if (
    !Number.isFinite(gym.latitude) ||
    Math.abs(gym.latitude) > 90 ||
    !Number.isFinite(gym.longitude) ||
    Math.abs(gym.longitude) > 180 ||
    !Number.isFinite(gym.radius) ||
    gym.radius < 100 ||
    gym.radius > 500
  )
    throw new Error("Revisá las coordenadas y el radio.");
  const data = {
    ...webStatus(),
    gym: { ...gym, name: gym.name.slice(0, 60), enabled: false },
  };
  localStorage.setItem(KEY, JSON.stringify(data));
  return data;
}
export const locate = () =>
  isNative
    ? GymLocation.getCurrentPosition()
    : new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("Este dispositivo no ofrece ubicación."));
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (position) =>
            resolve({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
            }),
          () =>
            reject(
              new Error(
                "No se pudo obtener tu ubicación. Revisá el permiso y volvé a intentar.",
              ),
            ),
          { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
        );
      });
export async function verifyGym() {
  if (isNative) return GymLocation.verify();
  const status = webStatus();
  if (!status.gym) throw new Error("Primero guardá tu gimnasio.");
  const point = await locate();
  // Same rule as GymRules.java: trust a fix up to the radius, never stricter than 150 m.
  if (point.accuracy > Math.max(status.gym.radius, 150))
    throw new Error(
      "La ubicación todavía es imprecisa. Esperá una mejor señal GPS.",
    );
  const distance = distanceMeters(point, status.gym);
  const inside = distance <= status.gym.radius;
  if (inside && !status.visits.some((visit) => visit.date === dateKey())) {
    status.visits.push({ date: dateKey(), at: Date.now(), source: "gps" });
    localStorage.setItem(KEY, JSON.stringify(status));
  }
  return { ...status, inside, distance, accuracy: point.accuracy };
}
export async function enableBackground() {
  if (!isNative)
    throw new Error(
      "La detección con la app cerrada está disponible en el APK de Android.",
    );
  return GymLocation.enableBackground();
}
export const disableBackground = () =>
  isNative ? GymLocation.disableBackground() : Promise.resolve(webStatus());
export async function clearGym() {
  if (isNative) return GymLocation.clear();
  localStorage.removeItem(KEY);
  return webStatus();
}
export async function listenForVisits(callback) {
  if (isNative) await GymLocation.addListener("attendanceChanged", callback);
}
