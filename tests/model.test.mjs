import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  newWorkout,
  readState,
  workoutVolume,
  finishWorkout,
  weeklyCount,
  periodSessions,
} from "../model.js";

test("only completed sets contribute to a saved session", () => {
  const workout = newWorkout(1000);
  assert.equal(finishWorkout(workout, 61000), null);
  workout.sets[0][0] = { kg: 62.5, reps: 8, done: true };
  workout.sets[0][1] = { kg: 60, reps: 10, done: true };
  workout.sets[1][0] = { kg: 100, reps: 10, done: false };
  assert.equal(workoutVolume(workout), 1100);
  const session = finishWorkout(workout, 121000);
  assert.equal(session.duration, 2);
  assert.equal(session.records.length, 2);
  assert.equal(session.volume, 1100);
  workout.sets[0][0].done = false;
  assert.equal(workoutVolume(workout), 600);
});

test("corrupted saved state recovers and invalid active workouts are discarded", () => {
  assert.deepEqual(readState("{broken"), newState());
  assert.deepEqual(
    readState(JSON.stringify({ version: 20, sessions: [] })),
    newState(),
  );
  assert.equal(
    readState(
      JSON.stringify({ ...newState(), active: { exercise: 9, sets: [] } }),
    ).active,
    null,
  );
  const state = newState();
  state.active = newWorkout();
  state.active.sets[0][0].done = true;
  assert.deepEqual(readState(JSON.stringify(state)), state);
  state.active.sets[0][0].kg = -10;
  assert.equal(readState(JSON.stringify(state)).active, null);
});

test("week starts on Monday in local time and excludes future sessions", () => {
  const now = new Date(2026, 11, 5, 15);
  const sessions = [
    { finishedAt: +new Date(2026, 10, 29, 23, 59) },
    { finishedAt: +new Date(2026, 10, 30, 0, 0) },
    { finishedAt: +new Date(2026, 11, 5, 14) },
    { finishedAt: +new Date(2026, 11, 6, 14) },
  ];
  assert.equal(weeklyCount(sessions, now), 2);
  assert.equal(periodSessions(sessions, "Mes", now).length, 1);
  assert.equal(periodSessions(sessions, "Año", now).length, 3);
});
