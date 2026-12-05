import test from "node:test";
import assert from "node:assert/strict";
import {
  newStreak,
  dateKey,
  saveSchedule,
  mergeVisits,
  streakStats,
  flameLevel,
  sanitizeStreak,
  distanceMeters,
} from "../streak.js";
const at = (key) => new Date(`${key}T15:00:00`);
const visit = (date) => ({ date, at: +at(date), source: "gps" });

test("attendance counts once per scheduled day; rest days preserve the streak", () => {
  let streak = saveSchedule(newStreak(), [1, 3, 5], at("2026-12-07"));
  streak = mergeVisits(
    streak,
    [visit("2026-12-07"), visit("2026-12-07")],
    at("2026-12-07"),
  );
  assert.equal(streakStats(streak, at("2026-12-07")).current, 1);
  streak = mergeVisits(streak, [visit("2026-12-08")], at("2026-12-08"));
  assert.equal(streak.attendance.length, 1);
  assert.equal(streakStats(streak, at("2026-12-08")).status, "rest");
  assert.equal(streakStats(streak, at("2026-12-09")).current, 1);
  assert.equal(streakStats(streak, at("2026-12-09")).status, "pending");
  assert.equal(streakStats(streak, at("2026-12-10")).current, 0);
  assert.equal(streakStats(streak, at("2026-12-10")).best, 1);
  streak = mergeVisits(streak, [visit("2026-12-11")], at("2026-12-11"));
  assert.equal(streakStats(streak, at("2026-12-11")).current, 1);
});

test("changing the calendar takes effect tomorrow and preserves historical obligations", () => {
  let streak = saveSchedule(newStreak(), [1, 3, 5], at("2026-12-07"));
  streak = mergeVisits(streak, [visit("2026-12-07")], at("2026-12-07"));
  streak = saveSchedule(streak, [2, 4], at("2026-12-09"));
  assert.equal(streak.schedules[1].from, "2026-12-10");
  assert.equal(streakStats(streak, at("2026-12-10")).current, 0);
  streak = mergeVisits(streak, [visit("2026-12-10")], at("2026-12-10"));
  assert.equal(streakStats(streak, at("2026-12-10")).current, 1);
  assert.equal(streakStats(streak, at("2026-12-10")).best, 1);
});

test("first setup does not penalize days before it and rejects future or unverified visits", () => {
  let streak = saveSchedule(newStreak(), [1, 3, 5], at("2026-12-09"));
  streak = mergeVisits(
    streak,
    [
      visit("2026-12-07"),
      visit("2026-12-11"),
      { ...visit("2026-12-09"), source: "manual" },
      visit("2026-12-09"),
    ],
    at("2026-12-09"),
  );
  assert.equal(streak.attendance.length, 1);
  assert.equal(streakStats(streak, at("2026-12-09")).current, 1);
});

test("white, neon, detailed and glitch fire unlock at the specified attendance boundaries", () => {
  for (const [days, level] of [
    [0, 1],
    [1, 1],
    [20, 1],
    [21, 2],
    [40, 2],
    [41, 3],
    [59, 3],
    [60, 4],
    [100, 4],
  ])
    assert.equal(flameLevel(days).id, level);
});

test("streak is recomputed across sixty consecutive scheduled attendances", () => {
  const start = at("2026-09-01");
  let streak = saveSchedule(newStreak(), [0, 1, 2, 3, 4, 5, 6], start);
  const visits = Array.from({ length: 60 }, (_, index) => {
    const day = new Date(start);
    day.setDate(day.getDate() + index);
    return visit(dateKey(day));
  });
  const end = at(visits.at(-1).date);
  streak = mergeVisits(streak, visits, end);
  const stats = streakStats(streak, end);
  assert.equal(stats.current, 60);
  assert.equal(stats.best, 60);
  assert.equal(stats.level.id, 4);
});

test("malformed saved dates, duplicate attendance and invalid weekdays are sanitized", () => {
  const clean = sanitizeStreak({
    schedules: [
      { from: "2026-02-31", weekdays: [1] },
      { from: "2026-12-07", weekdays: [8] },
      { from: "2026-12-07", weekdays: [1] },
    ],
    attendance: [visit("2026-12-07"), visit("2026-12-07"), visit("bad")],
  });
  assert.equal(clean.schedules.length, 1);
  assert.equal(clean.attendance.length, 1);
  assert.throws(() => saveSchedule(newStreak(), [1, 1]));
});

test("gym distance distinguishes the same point, a nearby point and another neighborhood", () => {
  const gym = { latitude: -34.6037, longitude: -58.3816 };
  assert.equal(distanceMeters(gym, gym), 0);
  assert.ok(distanceMeters(gym, { ...gym, latitude: -34.604 }) < 100);
  assert.ok(distanceMeters(gym, { ...gym, longitude: -58.4 }) > 1000);
});
