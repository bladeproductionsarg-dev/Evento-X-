import test from "node:test";
import assert from "node:assert/strict";
import { missingPermissions, renderPermissionsGate } from "../permissions.js";

const all = { location: true, background: true, locationOn: true, healthAvailable: true, health: true, healthBackground: true, motion: true, battery: true, alarms: true };

test("the permissions screen asks for each missing item in order, Health Connect only where the phone has it", () => {
  assert.deepEqual(missingPermissions(all), []);
  assert.deepEqual(missingPermissions({ ...all, background: false, battery: false }), ["background", "battery"]);
  assert.deepEqual(missingPermissions({ ...all, healthBackground: false }), ["health"]);
  assert.deepEqual(missingPermissions({ ...all, healthAvailable: false, health: false }), []);
  const html = renderPermissionsGate({ ...all, location: false, background: false });
  assert.match(html, /Antes de empezar · 6 de 8/);
  assert.match(html, /gate-next" data-action="grant-permission" data-kind="location">Permitir ubicación</);
  assert.match(html, /Ubicación siempre/);
  assert.doesNotMatch(renderPermissionsGate({ ...all, healthAvailable: false }), /Health Connect/);
  assert.match(renderPermissionsGate({ ...all, health: false }), /Permitir leer mis pasos/);
});
