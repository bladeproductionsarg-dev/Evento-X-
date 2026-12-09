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

const RADII = [100, 150, 200, 300, 500];
const TILES_DARK = "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";

/**
 * Opens the map, full screen. `start` is the gym being edited (or null), `radius` its detection radius,
 * `locate` gives the phone's position. `onPick({ latitude, longitude, name, radius })` gets the chosen place.
 */
export function openGymMap({ start, radius = 150, locate, onPick, toast }) {
  const dialog = document.createElement("dialog");
  dialog.className = "sheet map-sheet";
  dialog.setAttribute("aria-label", "Elegir el gimnasio en el mapa");
  dialog.innerHTML = `<div class="map-screen">
    <div class="map-canvas" role="application" aria-label="Mapa. Tocá o arrastrá el punto hasta tu gimnasio."></div>
    <div class="map-top">
      <button type="button" class="map-round" data-map="close" aria-label="Cerrar">✕</button>
      <form class="map-search" data-map="search" role="search"><input type="search" name="q" placeholder="Buscá tu gimnasio" aria-label="Buscar gimnasio" autocomplete="off" enterkeyhint="search"/><button type="submit" aria-label="Buscar">→</button></form>
    </div>
    <ul class="map-results" aria-label="Resultados"></ul>
    <button type="button" class="map-round map-me" data-map="me" aria-label="Centrar en mi ubicación">⌖</button>
    <p class="map-offline" hidden>Sin conexión no se ve el mapa. Pegá un link o usá tu ubicación actual.</p>
    <section class="map-card" aria-label="Lugar elegido">
      <div class="map-place"><img src="./assets/emblema.webp" alt="" aria-hidden="true"/><div><strong data-place-name>Elegí tu gimnasio</strong><small data-place-detail>Buscalo, o tocá el mapa donde está.</small></div></div>
      <div class="map-radius" role="group" aria-label="Zona de detección">${RADII.map((r) => `<button type="button" data-radius="${r}" aria-pressed="${r === radius}">${r} m</button>`).join("")}</div>
      <input class="map-link" name="maps-link" placeholder="o pegá el link de Google Maps" aria-label="¿Lo tenés en Google Maps?" autocomplete="off" inputmode="url"/>
      <button type="button" class="button primary wide" data-map="use" disabled>Elegí un lugar</button>
    </section>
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
  const nameLine = dialog.querySelector("[data-place-name]");
  const detailLine = dialog.querySelector("[data-place-detail]");
  let chosen = null;
  let size = radius;
  const known = start && Number.isFinite(start.latitude);
  const center = known ? start : FALLBACK;
  const map = L.map(canvas, { zoomControl: false, attributionControl: true }).setView([center.latitude, center.longitude], known ? 16 : 12);
  map.attributionControl.setPrefix(false);
  const tiles = L.tileLayer(TILES_DARK, { maxZoom: 20, subdomains: "abcd", attribution: "© OpenStreetMap · © CARTO" }).addTo(map);
  let failed = 0;
  tiles.on("tileerror", () => {
    if (++failed >= 4) dialog.querySelector(".map-offline").hidden = false;
  });
  tiles.on("tileload", () => (dialog.querySelector(".map-offline").hidden = true));
  const zone = L.circle([center.latitude, center.longitude], { radius: size, color: "#c77dff", weight: 1.5, dashArray: "4 6", fillColor: "#a64dff", fillOpacity: 0.16, interactive: false });
  const pin = L.marker([center.latitude, center.longitude], {
    draggable: true,
    keyboard: false,
    icon: L.divIcon({ className: "map-pin", html: '<span class="map-pin-glow"></span><img src="./assets/emblema.webp" alt=""/>', iconSize: [44, 44], iconAnchor: [22, 22] }),
  });
  pin.on("drag", (event) => zone.setLatLng(event.target.getLatLng()));
  pin.on("dragend", (event) => {
    const at = event.target.getLatLng();
    choose({ latitude: Number(at.lat.toFixed(7)), longitude: Number(at.lng.toFixed(7)), name: chosen?.name ?? "", address: "Punto ajustado a mano" }, { fly: false });
  });
  // Leaflet's corner controls and «my location» sit above the bottom card, whatever its height.
  const card = dialog.querySelector(".map-card");
  const fit = () => dialog.style.setProperty("--card-h", `${card.offsetHeight}px`);
  fit();
  new ResizeObserver(fit).observe(card);
  setTimeout(() => map.invalidateSize(), 60);

  function describe() {
    nameLine.textContent = chosen?.name || (chosen ? "Punto elegido" : "Elegí tu gimnasio");
    detailLine.textContent = chosen ? `${chosen.address ? `${chosen.address} · ` : ""}zona de ${size} m` : "Buscalo, o tocá el mapa donde está.";
    useButton.disabled = !chosen;
    useButton.textContent = chosen ? (chosen.name ? `Usar «${chosen.name}»` : "Usar este punto") : "Elegí un lugar";
  }
  function choose(place, { fly = true } = {}) {
    chosen = { latitude: place.latitude, longitude: place.longitude, name: place.name ?? "", address: place.address ?? "" };
    const at = [chosen.latitude, chosen.longitude];
    zone.setLatLng(at).addTo(map);
    pin.setLatLng(at).addTo(map);
    if (fly) map.setView(at, Math.max(map.getZoom(), 16), { animate: false });
    describe();
  }
  if (known) choose({ ...start, name: "", address: "Tu gimnasio guardado" }, { fly: false });
  else if (locate) {
    locate()
      .then((point) => !chosen && map.setView([point.latitude, point.longitude], 15))
      .catch(() => {});
  }
  map.on("click", (event) => {
    results.innerHTML = "";
    choose({ latitude: Number(event.latlng.lat.toFixed(7)), longitude: Number(event.latlng.lng.toFixed(7)), name: "", address: "Punto elegido en el mapa" }, { fly: false });
  });

  dialog.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-map], [data-place], [data-radius]");
    if (!button) return;
    if (button.dataset.radius) {
      size = Number(button.dataset.radius);
      dialog.querySelectorAll("[data-radius]").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
      zone.setRadius(size);
      describe();
    }
    if (button.dataset.map === "close") dialog.close();
    if (button.dataset.map === "me" && locate) {
      try {
        const point = await locate();
        map.setView([point.latitude, point.longitude], 17, { animate: false });
      } catch (error) {
        toast?.(error.message || "No se pudo obtener tu ubicación.");
      }
    }
    if (button.dataset.map === "use" && chosen) {
      onPick({ latitude: chosen.latitude, longitude: chosen.longitude, name: chosen.name, radius: size });
      dialog.close();
    }
    if (button.dataset.place) {
      choose(JSON.parse(button.dataset.place));
      results.innerHTML = "";
      dialog.querySelector(".map-search input").blur();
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
        : '<li class="map-result muted">No encontramos ese lugar. Probá con la dirección o tocá el mapa.</li>';
    } catch (error) {
      results.innerHTML = `<li class="map-result muted">${html(navigator.onLine === false ? "Sin conexión. Pegá un link de Google Maps o usá tu ubicación actual." : error.message || "No se pudo buscar.")}</li>`;
    }
  });
  dialog.querySelector(".map-link").addEventListener("input", async (event) => {
    const text = event.target.value.trim();
    if (!text) return;
    try {
      const place = await placeFromMaps(text);
      choose({ ...place, address: "Desde Google Maps" });
    } catch (error) {
      if (text.length > 12) toast?.(error.message);
    }
  });
  return dialog;
}
