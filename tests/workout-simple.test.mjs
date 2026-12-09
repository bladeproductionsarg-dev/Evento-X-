import test from "node:test";
import assert from "node:assert/strict";
import { newWorkout, newState, readState, markExercise, unmarkExercise, exerciseDone, doneCount, exerciseProposal, finishWorkout, personalBest, isRecord, sessionRecords, resumePoint } from "../model.js";

const routine = {
  id: "r1",
  name: "Pecho",
  days: [1],
  exercises: [
    { id: "e1", ref: "press-banca", name: "Press de banca", muscle: "Pecho", sets: 4, reps: 8, kg: null },
    { id: "e2", ref: "jalon-pecho", name: "Jalón al pecho", muscle: "Espalda", sets: 3, reps: 10, kg: 40 },
  ],
};
const past = [
  { id: "a", finishedAt: 100, duration: 50, volume: 0, records: [{ exercise: "Press de banca", ref: "press-banca", kg: 60, reps: 8 }] },
  { id: "b", finishedAt: 200, duration: 50, volume: 0, records: [{ exercise: "Press de banca", ref: "press-banca", kg: 57.5, reps: 10 }] },
];

test("an exercise is marked done once with its top weight and reps; the session survives a reload", () => {
  let workout = newWorkout(1000, routine, past);
  assert.deepEqual(exerciseProposal(workout, 0, past), { kg: 57.5, reps: 10 }); // last time
  assert.deepEqual(exerciseProposal(workout, 1, past), { kg: 40, reps: 10 }); // the routine's plan
  workout = markExercise(workout, 0, 62.5, 8, 2000);
  assert.equal(exerciseDone(workout, 0), true);
  assert.equal(doneCount(workout), 1);
  assert.deepEqual(resumePoint(workout), { exercise: 1, set: 0 });
  const restored = readState(JSON.stringify({ ...newState(), active: workout }));
  assert.deepEqual(restored.active.sets[0], [{ kg: 62.5, reps: 8, done: true }]);
  assert.throws(() => markExercise(workout, 1, -5, 8), /peso/);
  assert.throws(() => markExercise(workout, 1, 40, 0), /repeticiones/);
  const undone = unmarkExercise(workout, 0);
  assert.equal(exerciseDone(undone, 0), false);
  assert.deepEqual(exerciseProposal(undone, 0, past), { kg: 62.5, reps: 8 });
  const session = finishWorkout(workout, 3000);
  assert.deepEqual(session.records, [{ exercise: "Press de banca", kg: 62.5, reps: 8, ref: "press-banca" }]);
});

test("a record beats the best ever (more kg, or more reps with the same kg); the first time is the reference", () => {
  const best = personalBest(past, { name: "Press de banca", ref: "press-banca" });
  assert.deepEqual([best.kg, best.reps], [60, 8]); // not last time's 57.5
  assert.equal(isRecord({ kg: 62.5, reps: 5 }, best), true);
  assert.equal(isRecord({ kg: 60, reps: 9 }, best), true);
  assert.equal(isRecord({ kg: 60, reps: 8 }, best), false);
  assert.equal(isRecord({ kg: 57.5, reps: 12 }, best), false);
  assert.equal(isRecord({ kg: 40, reps: 10 }, null), false);
  const today = { id: "c", finishedAt: 300, duration: 40, volume: 0, records: [{ exercise: "Press de banca", ref: "press-banca", kg: 62.5, reps: 6 }, { exercise: "Jalón al pecho", ref: "jalon-pecho", kg: 40, reps: 10 }] };
  assert.deepEqual(sessionRecords(today, [...past, today]).map((item) => item.text), ["Press de banca · 62,5 kg × 6"]);
});

test("a session left half-done in 0.7 opens with that exercise pending and its best set proposed", () => {
  let workout = newWorkout(1000, routine, past);
  workout.sets[0][0] = { kg: 55, reps: 8, done: true };
  workout.sets[0][1] = { kg: 57.5, reps: 6, done: true };
  const restored = readState(JSON.stringify({ ...newState(), active: workout })).active;
  assert.equal(exerciseDone(restored, 0), false);
  assert.deepEqual(exerciseProposal(restored, 0, past), { kg: 57.5, reps: 6 });
});
