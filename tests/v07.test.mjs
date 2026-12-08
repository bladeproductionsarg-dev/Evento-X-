import test from "node:test";
import assert from "node:assert/strict";
import {
  newStreak,
  saveSchedule,
  mergeVisits,
  streakTimeline,
  timelineText,
  pendingCelebration,
  markCelebrated,
  nextDay,
} from "../streak.js";
import { readState, newState, lastPerformance, sameExercise, improvements, comparableCount, finishWorkout, newWorkout, normalizeRoutine } from "../model.js";
import { LIBRARY, replacementsFor } from "../library.js";
import { mergeBackup } from "../backup.js";

const at = (key, hour = 18, minute = 42) => new Date(`${key}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`);
const visit = (date) => ({ date, at: +at(date), source: "geofence" });

// ---------- ¿Por qué cambió mi racha?

test("the streak history explains arrivals, rest days and a missed day, newest first", () => {
  let streak = saveSchedule(newStreak(), [1, 3], at("2026-12-07")); // Monday and Wednesday
  streak = mergeVisits(streak, [visit("2026-12-07")], at("2026-12-07"));
  const rows = streakTimeline(streak, [], at("2026-12-10"));
  assert.deepEqual(rows.map((row) => row.kind), ["rest", "missed", "rest", "attended"]);
  assert.deepEqual(timelineText(rows[3]), { day: "Lunes 7", what: "llegada confirmada a las 18:42", effect: "racha 1" });
  assert.equal(timelineText(rows[2]).what, "descanso");
  assert.equal(timelineText(rows[2]).effect, "racha 1, se conserva");
  assert.deepEqual(timelineText(rows[1]), { day: "Miércoles 9", what: "sin asistencia registrada", effect: "racha de 1 a 0" });
});

test("a missed day is blamed on a permission only with evidence from that same day", () => {
  let streak = saveSchedule(newStreak(), [1, 3], at("2026-12-07"));
  streak = mergeVisits(streak, [visit("2026-12-07")], at("2026-12-07"));
  const evidence = [
    { date: "2026-12-08", reason: "permission", at: +at("2026-12-08", 9, 0) }, // a rest day: never shown as the cause
    { date: "2026-12-09", reason: "background", at: +at("2026-12-09", 17, 20) },
  ];
  const rows = streakTimeline(streak, evidence, at("2026-12-10"));
  const missed = rows.find((row) => row.kind === "missed");
  assert.equal(timelineText(missed).what, "sin asistencia registrada · ese día faltaba «Permitir siempre» en la ubicación (17:20)");
  const withoutEvidence = streakTimeline(streak, [{ date: "2026-12-10", reason: "permission", at: 1 }], at("2026-12-10"));
  assert.equal(timelineText(withoutEvidence.find((row) => row.kind === "missed")).what, "sin asistencia registrada");
  // Today, still waiting: not a miss.
  assert.equal(streakTimeline(streak, [], at("2026-12-09", 10))[0].kind, "waiting");
});

// ---------- One celebration per event

function run(days, from = "2026-01-05") {
  let streak = saveSchedule(newStreak(), [0, 1, 2, 3, 4, 5, 6], at(from));
  let key = from;
  const visits = [];
  for (let i = 0; i < days; i++, key = nextDay(key)) visits.push(visit(key));
  streak = mergeVisits(streak, visits, at(visits.at(-1).date));
  return { streak, last: visits.at(-1).date, next: key };
}

test("a new attendance is celebrated once, also when the app opens later", () => {
  const { streak, last } = run(3);
  const now = at(last, 21);
  const event = pendingCelebration(streak, { celebratedThrough: "" }, now);
  assert.equal(event.kind, "arrival");
  assert.equal(event.count, 3);
  assert.equal(event.level.id, 1);
  assert.equal(event.show, true);
  const ui = markCelebrated({}, event);
  assert.equal(pendingCelebration(streak, ui, now), null); // reopening: nothing
  // Opened the next morning: the locked-screen arrival is still shown once.
  assert.equal(pendingCelebration(streak, { celebratedThrough: "" }, at(nextDay(last), 8)).show, true);
});

test("59 → 60 plays the milestone instead of the arrival, once per run; 61 is a normal arrival", () => {
  const { streak: at59, last: day59 } = run(59);
  assert.equal(pendingCelebration(at59, markCelebrated({}, { date: "2000-01-01" }), at(day59)).kind, "arrival");
  const { streak, last } = run(60);
  let ui = markCelebrated({}, { date: day59 });
  const sixty = pendingCelebration(streak, ui, at(last));
  assert.equal(sixty.kind, "milestone");
  assert.equal(sixty.count, 60);
  ui = markCelebrated(ui, sixty);
  assert.equal(pendingCelebration(streak, ui, at(last, 23)), null);
  const { streak: s61, last: d61 } = run(61);
  const sixtyOne = pendingCelebration(s61, ui, at(d61));
  assert.equal(sixtyOne.kind, "arrival");
  assert.equal(sixtyOne.level.id, 4);
  // A milestone still pending when 60 and 61 both arrived while closed is not lost.
  const both = pendingCelebration(s61, markCelebrated({}, { date: day59 }), at(d61));
  assert.equal(both.kind, "milestone");
  assert.equal(markCelebrated({}, both).celebratedThrough, d61);
});

test("old arrivals are never replayed: updating from 0.6 or importing a copy marks them as seen", () => {
  const { streak, last } = run(5, "2026-11-30");
  const from06 = readState(JSON.stringify({ version: 2, sessions: [], routines: [], streak, ui: { celebrated: { date: last, level: 1, count: 5 } } }));
  assert.equal(from06.ui.celebratedThrough, last);
  assert.equal(pendingCelebration(from06.streak, from06.ui, at(last, 22)), null);
  const old = pendingCelebration(streak, { celebratedThrough: "" }, at("2026-12-20"));
  assert.equal(old.show, false); // too old to pop up
});

// ---------- Memory per exercise and honest progress

test("last time matches the same exercise, not a similar name", () => {
  const sessions = [
    { id: "a", finishedAt: 10, records: [{ exercise: "Press de banca", ref: "press-banca", kg: 60, reps: 8 }] },
    { id: "b", finishedAt: 20, records: [{ exercise: "Press inclinado con mancuernas", ref: "press-inclinado-mancuernas", kg: 24, reps: 10 }] },
    { id: "c", finishedAt: 5, records: [{ exercise: "press de BANCA", kg: 55, reps: 8 }] },
  ];
  assert.deepEqual(lastPerformance(sessions, { name: "Press de banca", ref: "press-banca" }), { kg: 60, reps: 8, sets: [{ kg: 60, reps: 8 }], finishedAt: 10 });
  assert.equal(lastPerformance(sessions, { name: "Press banca", ref: null }), null);
  assert.equal(sameExercise({ exercise: "Press de banca", ref: "press-banca" }, { name: "Press de banca", ref: "custom-1" }), false);
  assert.equal(sameExercise({ exercise: "press de BANCA" }, { name: "Press de banca", ref: "press-banca" }), true);
});

test("the first session is the reference; later ones show a concrete improvement", () => {
  const routine = normalizeRoutine({ name: "Pecho", exercises: [{ ref: "press-banca", name: "Press de banca", muscle: "Pecho", sets: 1, reps: 8, kg: 60 }] });
  const w1 = newWorkout(0, routine, []);
  w1.sets[0][0] = { kg: 60, reps: 8, done: true };
  const first = finishWorkout(w1, 60000);
  assert.equal(comparableCount(first, [first]), 0);
  const w2 = newWorkout(100000, routine, [first]);
  w2.sets[0][0] = { kg: 60, reps: 10, done: true };
  const second = finishWorkout(w2, 160000);
  assert.equal(comparableCount(second, [first, second]), 1);
  assert.deepEqual(improvements(second, [first, second]).map((item) => item.text), ["Press de banca: 2 repeticiones más con 60 kg."]);
});

// ---------- Library

test("every catalogue exercise has equipment, a cue and valid alternatives", () => {
  for (const item of LIBRARY) {
    assert.ok(item.equipment && item.cue.length > 10, item.id);
    for (const alt of item.alternatives) assert.ok(LIBRARY.some((other) => other.id === alt), `${item.id} → ${alt}`);
  }
});

test("«Reemplazar por hoy» offers the same muscle group without the busy equipment first", () => {
  const options = replacementsFor({ name: "Jalón al pecho", ref: "jalon-pecho", muscle: "Espalda" });
  const suggested = options.filter((item) => item.suggested);
  assert.equal(suggested[0].name, "Dominadas");
  assert.ok(suggested.every((item) => item.muscle === "Espalda" && item.equipment !== "polea"));
  assert.ok(options.some((item) => !item.suggested && item.equipment === "polea"));
  assert.ok(!options.some((item) => item.id === "jalon-pecho"));
});

// ---------- Data from 0.6 survives

test("a 0.6 save keeps routines, sessions, streak and the active session; evidence survives a backup merge", () => {
  const v06 = {
    version: 2,
    routines: [{ id: "r1", name: "Piernas", days: [1], exercises: [{ id: "e1", name: "Sentadilla", muscle: "Piernas", sets: 2, reps: 8, kg: null }] }],
    customExercises: [],
    sessions: [{ id: "s1", routineId: "r1", routineName: "Piernas", startedAt: 1, finishedAt: 600001, duration: 10, volume: 960, records: [{ exercise: "Sentadilla", kg: 60, reps: 8 }] }],
    active: null,
    weekGoal: 4,
    streak: { schedules: [{ from: "2026-12-01", weekdays: [1, 3] }], attendance: [{ date: "2026-12-07", at: 1, source: "geofence" }] },
    ui: { celebrated: { date: "2026-12-07", level: 1, count: 1 }, lastSession: "s1" },
  };
  const state = readState(JSON.stringify(v06));
  assert.equal(state.routines[0].name, "Piernas");
  assert.deepEqual(state.routines[0].days, [1]);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.streak.attendance.length, 1);
  assert.deepEqual(state.evidence, []);
  assert.equal(lastPerformance(state.sessions, state.routines[0].exercises[0]).kg, 60);
  const merged = mergeBackup({ ...newState(), evidence: [{ date: "2026-12-02", reason: "accuracy", at: 5 }] }, { ...state, evidence: [{ date: "2026-12-02", reason: "accuracy", at: 5 }, { date: "2026-12-03", reason: "permission", at: 6 }] });
  assert.equal(merged.evidence.length, 2);
});
