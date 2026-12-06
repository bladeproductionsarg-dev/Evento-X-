import test from "node:test";
import assert from "node:assert/strict";
import { newState, readState } from "../model.js";
import {
  backupFileName,
  createBackup,
  parseBackup,
  mergeBackup,
} from "../backup.js";

const session = (id, finishedAt) => ({
  id,
  routineName: "Tren superior",
  finishedAt,
  duration: 40,
  volume: 1000,
  records: [{ exercise: "Press de banca", kg: 60, reps: 10 }],
});

test("a backup round-trips the routine, sessions, streak and gym", () => {
  const state = newState();
  state.routines[0].name = "Mi rutina";
  state.sessions.push(session("a", 1000));
  state.streak = {
    schedules: [{ from: "2026-12-01", weekdays: [1, 3, 5] }],
    attendance: [{ date: "2026-12-02", source: "gps", at: 5 }],
  };
  const gym = { name: "Club", latitude: -34.6, longitude: -58.4, radius: 200, enabled: true };
  const text = createBackup(state, gym, "0.4.0", new Date(2026, 11, 6));
  const parsed = parseBackup(text);
  assert.deepEqual(parsed.state, readState(JSON.stringify(state)));
  assert.deepEqual(parsed.gym, { name: "Club", latitude: -34.6, longitude: -58.4, radius: 200 });
  assert.equal(backupFileName(new Date(2026, 11, 6)), "evento-x-copia-2026-12-06.json");
});

test("files that are not Evento X backups are rejected with a clear message", () => {
  assert.throws(() => parseBackup("hola"), /no es una copia/);
  assert.throws(() => parseBackup('{"app":"otra"}'), /no es una copia/);
  assert.throws(
    () => parseBackup('{"app":"evento-x","kind":"backup","format":99,"data":{}}'),
    /versión más nueva/,
  );
  assert.throws(
    () => parseBackup('{"app":"evento-x","kind":"backup","format":1,"data":{}}'),
    /incompleta/,
  );
});

test("importing joins history without losing what is already on the phone", () => {
  const current = newState();
  current.sessions = [session("a", 1000), session("b", 3000)];
  current.streak = {
    schedules: [{ from: "2026-11-01", weekdays: [2] }],
    attendance: [{ date: "2026-11-03", source: "gps", at: 1 }],
  };
  const incoming = newState();
  incoming.routines[0].name = "Rutina de la copia";
  incoming.routines[0].days = [2];
  current.routines.push({ id: "local", name: "Solo en el teléfono", days: [2, 5], exercises: current.routines[0].exercises });
  incoming.weekGoal = 5;
  incoming.sessions = [session("b", 3000), session("c", 2000)];
  incoming.streak = {
    schedules: [{ from: "2026-10-01", weekdays: [1, 4] }],
    attendance: [
      { date: "2026-10-02", source: "geofence", at: 2 },
      { date: "2026-11-03", source: "gps", at: 1 },
    ],
  };
  const merged = mergeBackup(current, incoming);
  assert.deepEqual(merged.sessions.map((s) => s.id), ["a", "c", "b"]);
  assert.equal(merged.routines[0].name, "Rutina de la copia");
  assert.deepEqual(merged.routines[1].days, [5]);
  assert.equal(merged.weekGoal, 5);
  assert.deepEqual(merged.streak.schedules, incoming.streak.schedules);
  assert.deepEqual(merged.streak.attendance.map((a) => a.date), ["2026-10-02", "2026-11-03"]);
});

test("an active workout on this phone is kept when importing", () => {
  const current = newState();
  current.active = { marker: true };
  const merged = mergeBackup(current, newState());
  assert.deepEqual(merged.active, { marker: true });
});

test("a copy made by version 0.4 (one routine) imports into the new format", () => {
  const legacy = { version: 1, routine: { name: "Vieja", exercises: [{ name: "Remo con barra", muscle: "Espalda", sets: 3, reps: 10, kg: 40 }] }, sessions: [], active: null, weekGoal: 4, streak: { schedules: [], attendance: [] } };
  const text = JSON.stringify({ app: "evento-x", kind: "backup", format: 1, appVersion: "0.4.0", exportedAt: "2026-12-06T10:00:00Z", data: legacy, gym: null });
  const parsed = parseBackup(text);
  assert.equal(parsed.state.routines[0].name, "Vieja");
  assert.equal(parsed.state.routines[0].exercises[0].kg, 40);
});
