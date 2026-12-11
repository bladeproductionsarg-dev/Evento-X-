// Reads a place out of what Google Maps shares: a full link, a short maps.app.goo.gl link (which has to be
// followed first, see resolveMapsLink in gym-map.js), or the text of «Compartir» (name on one line, link on the next).

const number = (value) => (value == null ? NaN : Number(value));
const valid = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const point = (lat, lng) => (valid(lat, lng) ? { latitude: Number(lat.toFixed(7)), longitude: Number(lng.toFixed(7)) } : null);

export const SHORT_LINK = /^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs)\//i;

export function findUrl(text) {
  return String(text ?? "").match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[).,;]+$/, "") ?? null;
}

function placeName(url) {
  const match = url.match(/\/maps\/place\/([^/@?]+)/i);
  if (!match) return "";
  try {
    return decodeURIComponent(match[1].replace(/\+/g, " ")).trim();
  } catch {
    return "";
  }
}

/** Coordinates in a Google Maps URL, best first: the place's own pin, then a query, then the view's centre. */
export function coordinatesFromUrl(raw) {
  let url = String(raw ?? "");
  // Consent pages carry the real address in ?continue=.
  const next = url.match(/[?&]continue=([^&]+)/);
  if (next) {
    try {
      url = decodeURIComponent(next[1]);
    } catch {}
  }
  const pin = url.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/);
  if (pin) return point(number(pin[1]), number(pin[2]));
  const query = url.match(/[?&](?:q|query|ll|destination|daddr|center)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(?:\+)?(-?\d+(?:\.\d+)?)/i);
  if (query) return point(number(query[1]), number(query[2]));
  const at = url.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (at) return point(number(at[1]), number(at[2]));
  const geo = url.match(/^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  if (geo) return point(number(geo[1]), number(geo[2]));
  return null;
}

/**
 * What was pasted or shared: `{ latitude, longitude, name }` when it already has the place, `{ resolve: url, name }`
 * for a short link, or null when it is not a Maps place. Plain "lat, lng" works too.
 */
export function parseMapsText(text) {
  const value = String(text ?? "").trim();
  if (!value) return null;
  const plain = value.match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (plain) {
    const found = point(number(plain[1]), number(plain[2]));
    return found ? { ...found, name: "" } : null;
  }
  const url = findUrl(value) ?? (value.startsWith("geo:") ? value : null);
  if (!url) return null;
  // «Compartir» puts the place's name before the link; a bare link has no name.
  const before = value.slice(0, value.indexOf(url)).split("\n").map((line) => line.trim()).filter(Boolean)[0] ?? "";
  const name = (before || placeName(url)).slice(0, 60);
  const found = coordinatesFromUrl(url);
  if (found) return { ...found, name };
  if (SHORT_LINK.test(url)) return { resolve: url, name };
  return null;
}
