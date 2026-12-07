import test from "node:test";
import assert from "node:assert/strict";
import { mergeVisits, streakStats, saveSchedule, attendanceReason, newStreak, flameLevel } from "../streak.js";

const at = (day, hour = 18, minute = 42) => new Date(2026, 11, day, hour, minute);
// December 2026: Monday 7, Tuesday 8, Wednesday 9, Thursday 10.
const visit = (day, source = "geofence", hour = 18, minute = 42) => ({
  date: `2026-12-${String(day).padStart(2, "0")}`,
  at: +at(day, hour, minute),
  source,
});

test("journey 2: one arrival counts once, rest keeps the streak, a missed day resets after it ends", () => {
  let streak = saveSchedule(newStreak(), [1, 2, 4], at(7, 8)); // Mon, Tue, Thu
  // Monday: enter, leave, enter again, verify from the app. Only one attendance.
  streak = mergeVisits(streak, [visit(7), visit(7, "geofence", 19, 30), visit(7, "gps", 20)], at(7, 21));
  assert.equal(streak.attendance.length, 1);
  assert.equal(streakStats(streak, at(7, 22)).current, 1);
  assert.equal(attendanceReason(streak, {}, { now: at(7, 22) }).title, "Asistencia confirmada a las 18:42");
  // Tuesday arrival.
  streak = mergeVisits(streak, [visit(8)], at(8, 19));
  assert.equal(streakStats(streak, at(8, 23, 59)).current, 2);
  // Wednesday is a rest day: walking all day changes nothing, the streak stays.
  const rest = attendanceReason(streak, {}, { now: at(9, 15) });
  assert.equal(rest.title, "Hoy descansás");
  assert.equal(streakStats(streak, at(9, 23, 59)).current, 2);
  // A gym visit on a rest day is not attendance.
  streak = mergeVisits(streak, [visit(9)], at(9, 20));
  assert.equal(streakStats(streak, at(9, 23)).current, 2);
  // Thursday: no arrival yet. During the day the streak is still alive.
  assert.equal(streakStats(streak, at(10, 23, 59)).current, 2);
  assert.equal(attendanceReason(streak, { gym: { enabled: true }, preciseGranted: true, backgroundGranted: true, trackingActive: true }, { native: true, now: at(10, 12) }).title, "Esperando llegada al gimnasio");
  // Friday 00:00: Thursday ended without attendance, back to zero.
  const friday = streakStats(streak, at(11, 0, 1));
  assert.equal(friday.current, 0);
  assert.equal(friday.best, 2);
  assert.equal(friday.level.id, 1);
});

test("changing days later keeps past obligations", () => {
  let streak = saveSchedule(newStreak(), [1], at(7, 8)); // Mondays from Dec 7
  streak = mergeVisits(streak, [visit(7)], at(7, 20));
  streak = saveSchedule(streak, [3], at(8, 9)); // from Dec 9 only Wednesdays
  assert.deepEqual(streak.schedules.map((s) => s.from), ["2026-12-07", "2026-12-09"]);
  streak = mergeVisits(streak, [visit(9)], at(9, 20));
  assert.equal(streakStats(streak, at(13, 12)).current, 2);
  // Monday 14 is no longer a gym day: it doesn't break the streak.
  assert.equal(streakStats(streak, at(15, 12)).current, 2);
});

test("each state explains itself", () => {
  const streak = saveSchedule(newStreak(), [4], at(10, 8));
  const now = { native: true, now: at(10, 12) };
  assert.equal(attendanceReason(newStreak(), {}, now).kind, "setup");
  assert.equal(attendanceReason(streak, { gym: null }, now).kind, "no-gym");
  const gym = { name: "Club", latitude: 0, longitude: 0, radius: 200, enabled: true };
  assert.equal(attendanceReason(streak, { gym, preciseGranted: false }, now).title, "Falta permiso de ubicación");
  assert.equal(attendanceReason(streak, { gym, preciseGranted: true, backgroundGranted: false, locationEnabled: true }, now).title, "Falta permiso de ubicación");
  assert.equal(attendanceReason(streak, { gym, preciseGranted: true, backgroundGranted: true, locationEnabled: false }, now).kind, "location-off");
  const imprecise = attendanceReason(streak, { gym, preciseGranted: true, backgroundGranted: true, locationEnabled: true, lastIssue: { at: +at(10, 11, 5), reason: "accuracy" } }, now);
  assert.equal(imprecise.kind, "imprecise");
  assert.match(imprecise.detail, /11:05/);
  const waiting = attendanceReason(streak, { gym, preciseGranted: true, backgroundGranted: true, locationEnabled: true, trackingActive: true }, now);
  assert.equal(waiting.title, "Esperando llegada al gimnasio");
  assert.match(waiting.detail, /bloqueado/);
});

test("flame levels follow attendances inside the streak", () => {
  assert.deepEqual([1, 20, 21, 40, 41, 59, 60, 120].map((n) => flameLevel(n).id), [1, 1, 2, 2, 3, 3, 4, 4]);
});
