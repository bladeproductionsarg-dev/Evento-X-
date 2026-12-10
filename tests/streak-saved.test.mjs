import test from "node:test";
import assert from "node:assert/strict";
import { newStreak, saveSchedule, streakStats, streakTimeline, timelineText, SAVE_EVERY, SAVE_MAX } from "../streak.js";

const at = (key) => new Date(`${key}T15:00:00`);
// Every day is a gym day; `days` lists the dates attended.
function streakOf(days, from = "2026-11-01") {
  const streak = saveSchedule(newStreak(), [0, 1, 2, 3, 4, 5, 6], at(from));
  return { ...streak, attendance: days.map((date) => ({ date, at: +at(date), source: "geofence" })) };
}
const range = (from, count) => Array.from({ length: count }, (_, i) => { const d = at(from); d.setDate(d.getDate() + i); return d.toISOString().slice(0, 10); });

test("7 days of streak earn one saved streak, and a missed day spends it instead of breaking the streak", () => {
  assert.equal(SAVE_EVERY, 7);
  const six = streakStats(streakOf(range("2026-11-01", 6)), at("2026-11-06"));
  assert.equal(six.saves, 0);
  const seven = streakStats(streakOf(range("2026-11-01", 7)), at("2026-11-07"));
  assert.equal(seven.saves, 1);
  // Day 8 missed, day 9 attended: the streak goes on (8 days) and the save is spent.
  const days = [...range("2026-11-01", 7), "2026-11-09"];
  const stats = streakStats(streakOf(days), at("2026-11-09"));
  assert.equal(stats.current, 8);
  assert.deepEqual(stats.saved, ["2026-11-08"]);
  assert.equal(stats.saves, 0);
  const week = stats.week.find((day) => day.key === "2026-11-08");
  if (week) assert.equal(week.missed, false);
  const row = streakTimeline(streakOf(days), [], at("2026-11-09")).find((item) => item.date === "2026-11-08");
  assert.equal(row.kind, "saved");
  assert.match(timelineText(row).what, /Falta cubierta/);
});

test("without a saved streak, a missed day still breaks it; saves cap at 2 and are lost with the streak", () => {
  const short = streakStats(streakOf(["2026-11-01", "2026-11-02", "2026-11-04"]), at("2026-11-04"));
  assert.equal(short.current, 1);
  assert.deepEqual(short.saved, []);
  const long = streakStats(streakOf(range("2026-11-01", 28)), at("2026-11-28"));
  assert.equal(long.saves, 2);
  // Three days missed in a row: two are saved, the third breaks the streak and the saves are gone.
  const days = [...range("2026-11-01", 28), "2026-12-02"];
  const broken = streakStats(streakOf(days), at("2026-12-02"));
  assert.deepEqual(broken.saved, ["2026-11-29", "2026-11-30"]);
  assert.equal(broken.current, 1);
  assert.equal(broken.saves, 0);
});

test("today, still waiting for the arrival, spends nothing", () => {
  const stats = streakStats(streakOf(range("2026-11-01", 7)), at("2026-11-08"));
  assert.equal(stats.current, 7);
  assert.equal(stats.saves, 1);
  assert.deepEqual(stats.saved, []);
});

test("monthly earnings roll over, cap at six, and spending does not reopen the monthly quota", () => {
  const start = "2027-01-01";
  const days = range(start, 100);
  const stats = (attendance, today) => streakStats(streakOf(attendance, start), at(today));
  assert.equal(stats(days, "2027-01-31").saves, 2);
  assert.equal(stats(days, "2027-02-28").saves, 4);
  assert.equal(stats(days, "2027-03-31").saves, SAVE_MAX);
  assert.equal(stats(days, "2027-04-10").saves, 6);
  const missed = stats(days.filter(d => d !== "2027-01-16"), "2027-01-31");
  assert.equal(missed.saves, 1);
  assert.equal(missed.earnedThisMonth, 2);
  assert.deepEqual(missed.saved, ["2027-01-16"]);
});
