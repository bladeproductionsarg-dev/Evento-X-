import test from "node:test";
import assert from "node:assert/strict";
import { LIBRARY } from "../library.js";
import { exercisesFromPicks, finishWorkout, isRepsOnly, isRecord, liftText, markExercise, newWorkout, personalBest, improvements, sessionRecords, validRoutine } from "../model.js";
import { newStreak, saveSchedule } from "../streak.js";
import { noticePlan, workoutNotice } from "../notices.js";

const pick = (...ids) => ids.map((id) => LIBRARY.find((item) => item.id === id));
const routine = (exercises) => ({ id: "r1", name: "Mixta", days: [1], exercises });

test("0.8.1: body-weight exercises come in as «solo repeticiones»; weighted ones do not", () => {
  const [pushups, bench] = exercisesFromPicks(pick("flexiones", "press-banca"));
  assert.equal(pushups.repsOnly, true);
  assert.equal(bench.repsOnly, false);
  assert.ok(validRoutine(routine([pushups, bench])));
  // A routine from before 0.8.1 has no choice stored: a catalogue body-weight movement without weight counts as reps only.
  assert.equal(isRepsOnly({ name: "Dominadas", ref: "dominadas", kg: null }), true);
  assert.equal(isRepsOnly({ name: "Dominadas", ref: "dominadas", kg: 10 }), false);
  assert.equal(isRepsOnly({ name: "Press de banca", ref: "press-banca", kg: null }), false);
  // Turned off in the editor, it stays off.
  assert.equal(isRepsOnly({ name: "Dominadas", ref: "dominadas", kg: null, repsOnly: false }), false);
});

test("a reps-only exercise is marked without weight, shown as repetitions and compared by reps", () => {
  const [pushups] = exercisesFromPicks(pick("flexiones"));
  const plan = routine([pushups]);
  let workout = newWorkout(1000, plan, []);
  workout = markExercise(workout, 0, 25, 12, 2000);
  assert.equal(workout.sets[0][0].kg, 0, "any weight typed is ignored");
  const first = finishWorkout(workout, 3000);
  assert.equal(liftText(first.records[0]), "12 repeticiones");
  let again = markExercise(newWorkout(4000, plan, [first]), 0, 0, 15, 5000);
  const second = finishWorkout(again, 6000);
  const best = personalBest([first], pushups);
  assert.deepEqual([best.kg, best.reps], [0, 12]);
  assert.ok(isRecord({ kg: 0, reps: 15 }, best));
  assert.deepEqual(improvements(second, [first, second]).map((item) => item.text), ["Flexiones de brazos · 3 repeticiones más que la última vez"]);
  assert.deepEqual(sessionRecords(second, [first, second]).map((item) => item.text), ["Flexiones de brazos · 15 repeticiones"]);
});

test("an old weighted mark never hides a record of the same exercise done reps only", () => {
  const dips = { id: "e1", ref: "fondos", name: "Fondos en paralelas", muscle: "Pecho", sets: 3, reps: 10, kg: null, repsOnly: true };
  const weighted = { id: "s0", finishedAt: 1, duration: 1, volume: 100, records: [{ exercise: "Fondos en paralelas", ref: "fondos", kg: 10, reps: 10 }] };
  assert.equal(personalBest([weighted], dips), null);
  assert.equal(liftText({ kg: 60, reps: 8 }), "60 kg × 8");
});

test("the lock screen gets the current exercise and what «Hecho» marks for each", () => {
  const [bench, pushups] = exercisesFromPicks(pick("press-banca", "flexiones"));
  let workout = newWorkout(1000, routine([bench, pushups]), []);
  let notice = workoutNotice(workout);
  assert.equal(notice.active, true);
  assert.equal(notice.current, 0);
  // No weight known for the bench yet: «Hecho» opens the app instead of marking 0 kg.
  assert.equal(notice.exercises[0].canMark, false);
  assert.equal(notice.exercises[1].canMark, true);
  assert.equal(notice.exercises[1].proposal, "10 repeticiones");
  workout = markExercise(workout, 0, 60, 8, 2000);
  workout.exercise = 1;
  notice = workoutNotice(workout);
  assert.equal(notice.exercises[0].done, true);
  assert.equal(notice.current, 1);
  assert.deepEqual(workoutNotice(null), { active: false });
});

test("the notices plan: today's gym days, routines by weekday and whether the gym is done today", () => {
  const now = new Date("2026-12-07T19:00:00"); // a Monday
  const streak = saveSchedule(newStreak(), [1, 3, 5], new Date("2026-12-01T10:00:00"));
  const state = { routines: [routine([])], sessions: [], streak };
  let plan = noticePlan(state, now);
  assert.deepEqual(plan.gymDays, [1, 3, 5]);
  assert.equal(plan.routines[1], "Mixta");
  assert.equal(plan.gymDoneDate, null);
  plan = noticePlan({ ...state, streak: { ...streak, attendance: [{ date: "2026-12-07", at: +now, source: "geofence" }] } }, now);
  assert.equal(plan.gymDoneDate, "2026-12-07");
  assert.equal(plan.streak, 1);
});
