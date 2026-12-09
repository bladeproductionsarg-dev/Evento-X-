import test from "node:test";
import assert from "node:assert/strict";
import { parseMapsText, coordinatesFromUrl } from "../maps-link.js";

test("a full Google Maps place link gives the place's own pin, not the view's centre", () => {
  const url = "https://www.google.com/maps/place/Megatlon+Palermo/@-34.5810,-58.4290,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x1!8m2!3d-34.5812345!4d-58.4301234!16s";
  assert.deepEqual(parseMapsText(url), { latitude: -34.5812345, longitude: -58.4301234, name: "Megatlon Palermo" });
});

test("«Compartir» text: the name comes from the first line; a short link has to be followed", () => {
  assert.deepEqual(parseMapsText("SportClub Caballito\nhttps://maps.app.goo.gl/AbC123xyz"), { resolve: "https://maps.app.goo.gl/AbC123xyz", name: "SportClub Caballito" });
  assert.deepEqual(parseMapsText("https://maps.app.goo.gl/AbC123xyz?g_st=ic"), { resolve: "https://maps.app.goo.gl/AbC123xyz?g_st=ic", name: "" });
});

test("query links, @ links, consent pages, geo: and plain coordinates", () => {
  assert.deepEqual(coordinatesFromUrl("https://maps.google.com/?q=-34.6037,-58.3816"), { latitude: -34.6037, longitude: -58.3816 });
  assert.deepEqual(coordinatesFromUrl("https://www.google.com/maps/search/?api=1&query=-31.4201%2C-64.1888"), { latitude: -31.4201, longitude: -64.1888 });
  assert.deepEqual(coordinatesFromUrl("https://www.google.com/maps/@-32.9442,-60.6505,15z"), { latitude: -32.9442, longitude: -60.6505 });
  assert.deepEqual(coordinatesFromUrl("https://consent.google.com/m?continue=https%3A%2F%2Fwww.google.com%2Fmaps%2Fplace%2FGym%2F%40-34.1%2C-58.2%2C17z%2Fdata%3D!3d-34.11!4d-58.22&gl=AR"), { latitude: -34.11, longitude: -58.22 });
  assert.deepEqual(parseMapsText("geo:-34.6,-58.4?q=gym"), { latitude: -34.6, longitude: -58.4, name: "" });
  assert.deepEqual(parseMapsText("-34.6037, -58.3816"), { latitude: -34.6037, longitude: -58.3816, name: "" });
});

test("text without a place is not taken as one", () => {
  assert.equal(parseMapsText("hola"), null);
  assert.equal(parseMapsText("https://example.com/maps"), null);
  assert.equal(parseMapsText("0,0"), null);
  assert.equal(parseMapsText("-134.6, -58.3"), null);
});
