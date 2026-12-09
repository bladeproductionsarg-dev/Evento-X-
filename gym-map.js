import { registerPlugin } from "@capacitor/core";
import L from "leaflet";
import { isNative } from "./native.js";
import { html } from "./model.js";
import { parseMapsText, coordinatesFromUrl } from "./maps-link.js";

// Choosing the gym on a map instead of typing coordinates: search by name (OpenStreetMap's Nominatim), tap the
// map to move the pin, or paste/share a Google Maps link. Needs a connection only while choosing; the gym is
// then stored on the phone like before and detection keeps working offline.
const GymLocation = registerPlugin("GymLocation");
const FALLBACK = { latitude: -34.6037, longitude: -58.3816 }; // Buenos Aires, until we know better
const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const SEARCH = "https://nominatim.openstreetmap.org/search";

/** A Maps link or shared text → `{ latitude, longitude, name }`, following a short link when needed. */
export async function placeFromMaps(text) {
  const parsed = parseMapsText(text);
  if (!parsed) throw new Error("Ese texto no tiene un lugar de Google Maps. Copiá el link desde «Compartir».");
  if (!parsed.resolve) return parsed;
  if (!isNative) throw new Error("Abrí el link, copiá la dirección completa de la barra y pegala acá.");
  const { url } = await GymLocation.resolveLink({ url: parsed.resolve });
  const found = coordinatesFromUrl(url);
  if (!found) throw new Error("Google Maps no devolvió coordenadas para ese link. Probá elegirlo en el mapa.");
  const name = parsed.name || decodeURIComponent((url.match(/\/maps\/place\/([^/@?]+)/)?.[1] ?? "").replace(/\+/g, " "));
  return { ...found, name: name.slice(0, 60) };
}

/** A place shared to Evento X from Google Maps while it was closed or in the background. */
export async function takeSharedPlace(callback) {
  if (!isNative) return;
  await GymLocation.addListener("sharedPlace", ({ text }) => callback(text));
  const { text } = await GymLocation.takeSharedPlace();
  if (text) callback(text);
}

export async function searchPlaces(query, near, fetcher = fetch) {
  const params = new URLSearchParams({ format: "jsonv2", limit: "6", "accept-language": "es", q: query });
  if (near) {
    const d = 0.4;
    params.set("viewbox", [near.longitude - d, near.latitude + d, near.longitude + d, near.latitude - d].join(","));
  }
  const response = await fetcher(`${SEARCH}?${params}`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("La búsqueda no respondió. Probá de nuevo en un rato.");
  const list = await response.json();
  return list
    .map((item) => ({
      name: (item.name || item.display_name.split(",")[0]).trim(),
      address: item.display_name,
      latitude: Number(Number(item.lat).toFixed(7)),
      longitude: Number(Number(item.lon).toFixed(7)),
    }))
    .filter((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
}

/**
 * Opens the map. `start` is the gym being edited (or null), `radius` its detection radius, `locate` gives the
 * phone's position to centre on. `onPick({ latitude, longitude, name })` gets the chosen place.
 */
export function openGymMap({ start, radius = 150, locate, onPick, toast }) {
  const dialog = document.createElement("dialog");
  dialog.className = "sheet map-sheet";
  dialog.setAttribute("aria-label", "Elegir el gimnasio en el mapa");
  dialog.innerHTML = `<div class="sheet-body">
    <header class="sheet-head"><h2>Tu gimnasio en el mapa</h2><button type="button" class="icon-button" data-map="close" aria-label="Cerrar">✕</button></header>
    <form class="map-search" data-map="search"><input class="text-input" type="search" name="q" placeholder="Buscar por nombre o dirección" aria-label="Buscar gimnasio" autocomplete="off" enterkeyhint="search"/><button class="button secondary" type="submit">Buscar</button></form>
    <ul class="map-results" aria-label="Resultados"></ul>
    <div class="map-frame"><span class="map-radius">Zona de llegada · ${radius} m</span><div class="map-canvas" role="application" aria-label="Mapa. Tocá para mover el punto del gimnasio."></div><p class="map-offline" hidden>Sin conexión no se ve el mapa. Podés pegar un link o usar tu ubicación actual.</p></div>
    <p class="field-hint map-hint">Tocá el mapa para mover el punto al lugar exacto. El círculo es la zona de detección (${radius} m).</p>
    <label class="field-label" for="maps-link">¿Lo tenés en Google Maps?</label>
    <input id="maps-link" class="text-input" name="maps-link" placeholder="Pegá el link de «Compartir»" autocomplete="off" inputmode="url"/>
    <footer class="sheet-foot"><button type="button" class="button primary wide" data-map="use" disabled>Elegí un lugar</button></footer>
  </div>`;
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    // Removing a Leaflet map mid-animation throws: stop it and let pending frames run first.
    map.stop();
    map.off();
    dialog.remove();
    setTimeout(() => map.remove(), 500);
  }, { once: true });
  dialog.showModal();

  const canvas = dialog.querySelector(".map-canvas");
  const useButton = dialog.querySelector('[data-map="use"]');
  const results = dialog.querySelector(".map-results");
  let chosen = null;
  const center = start && Number.isFinite(start.latitude) ? start : FALLBACK;
  const map = L.map(canvas, { zoomControl: true, attributionControl: true }).setView([center.latitude, center.longitude], start ? 16 : 12);
  const tiles = L.tileLayer(TILES, { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  let failed = 0;
  tiles.on("tileerror", () => {
    if (++failed >= 4) dialog.querySelector(".map-offline").hidden = false;
  });
  tiles.on("tileload", () => (dialog.querySelector(".map-offline").hidden = true));
  const zone = L.circle([center.latitude, center.longitude], { radius, color: "#e5baff", dashArray: "5 4", weight: 2, fillColor: "#b14bfa", fillOpacity: 0.18, interactive: false });
  const pin = L.marker([center.latitude, center.longitude], { interactive: false, keyboard: false, icon: L.divIcon({ className: "gym-star-pin", html: '<img src="./assets/emblema.webp" alt="">', iconSize: [36, 36], iconAnchor: [18, 18] }) });
  setTimeout(() => map.invalidateSize(), 60);

  function choose(place, { fly = true } = {}) {
    chosen = { latitude: place.latitude, longitude: place.longitude, name: place.name ?? chosen?.name ?? "" };
    const at = [chosen.latitude, chosen.longitude];
    zone.setLatLng(at).addTo(map);
    pin.setLatLng(at).addTo(map);
    if (fly) map.setView(at, Math.max(map.getZoom(), 16), { animate: false });
    useButton.disabled = false;
    useButton.textContent = chosen.name ? `Usar «${chosen.name}»` : "Usar este punto";
  }
  if (start && Number.isFinite(start.latitude)) choose({ ...start, name: "" }, { fly: false });
  else if (locate) {
    locate()
      .then((point) => !chosen && map.setView([point.latitude, point.longitude], 15))
      .catch(() => {});
  }
  map.on("click", (event) => choose({ latitude: Number(event.latlng.lat.toFixed(7)), longitude: Number(event.latlng.lng.toFixed(7)), name: "" }, { fly: false }));

  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-map], [data-place]");
    if (!button) return;
    if (button.dataset.map === "close") dialog.close();
    if (button.dataset.map === "use" && chosen) {
      onPick(chosen);
      dialog.close();
    }
    if (button.dataset.place) {
      choose(JSON.parse(button.dataset.place));
      results.innerHTML = "";
    }
  });
  dialog.querySelector('[data-map="search"]').addEventListener("submit", async (event) => {
    event.preventDefault();
    const query = event.target.elements.q.value.trim();
    if (!query) return;
    results.innerHTML = '<li class="map-result muted">Buscando…</li>';
    try {
      const c = map.getCenter();
      const found = await searchPlaces(query, { latitude: c.lat, longitude: c.lng });
      results.innerHTML = found.length
        ? found.map((place) => `<li><button type="button" class="map-result" data-place="${html(JSON.stringify(place))}"><strong>${html(place.name)}</strong><small>${html(place.address)}</small></button></li>`).join("")
        : '<li class="map-result muted">No encontramos ese lugar. Probá con la dirección o movete por el mapa.</li>';
    } catch (error) {
      results.innerHTML = `<li class="map-result muted">${html(navigator.onLine === false ? "Sin conexión. Pegá un link de Google Maps o usá tu ubicación actual." : error.message || "No se pudo buscar.")}</li>`;
    }
  });
  dialog.querySelector("#maps-link").addEventListener("input", async (event) => {
    const text = event.target.value.trim();
    if (!text) return;
    try {
      choose(await placeFromMaps(text));
    } catch (error) {
      if (text.length > 12) toast?.(error.message);
    }
  });
  return dialog;
}
