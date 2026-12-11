import test from "node:test";
import assert from "node:assert/strict";
import {
  newState,
  readState,
  saveRoutine,
  duplicateRoutine,
  deleteRoutine,
  addCustomExercise,
  exercisesFromPicks,
  routineForDay,
  nextRoutine,
  suggestedRoutine,
  newWorkout,
  resumePoint,
  swapExercise,
  reuseLast,
  finishWorkout,
  lastPerformance,
  improvements,
} from "../model.js";
import { searchExercises, LIBRARY } from "../library.js";

const pick = (...names) => names.map((name) => LIBRARY.find((item) => item.name === name));

test("the quick path builds a routine from several picks with editable defaults and pending weight", () => {
  const exercises = exercisesFromPicks(pick("Sentadilla", "Prensa de piernas", "Curl femoral"), { sets: 4, reps: 8 });
  const { state, routine } = saveRoutine(newState(), { name: "Piernas", days: [1, 4], exercises });
  assert.equal(state.routines.length, 2);
  assert.deepEqual(routine.days, [1, 4]);
  assert.deepEqual(routine.exercises.map((e) => [e.name, e.sets, e.reps, e.kg]), [
    ["Sentadilla", 4, 8, null],
    ["Prensa de piernas", 4, 8, null],
    ["Curl femoral", 4, 8, null],
  ]);
  const saved = readState(JSON.stringify(state));
  assert.deepEqual(saved.routines, state.routines);
});

test("a weekday belongs to one routine; assigning it elsewhere moves it and reports it", () => {
  let { state, routine: legs } = saveRoutine(newState(), { name: "Piernas", days: [1, 3], exercises: exercisesFromPicks(pick("Sentadilla")) });
  const result = saveRoutine(state, { name: "Empuje", days: [3, 5], exercises: exercisesFromPicks(pick("Press de banca")) });
  assert.deepEqual(result.moved, [{ from: "Piernas", days: [3] }]);
  assert.deepEqual(result.state.routines.find((r) => r.id === legs.id).days, [1]);
  const monday = new Date(2026, 11, 7, 10);
  assert.equal(routineForDay(result.state, monday).name, "Piernas");
  const tuesday = new Date(2026, 11, 8, 10);
  assert.equal(routineForDay(result.state, tuesday), null);
  assert.equal(nextRoutine(result.state, tuesday).routine.name, "Empuje");
  assert.equal(suggestedRoutine(result.state, tuesday).name, "Empuje");
});

test("duplicate and delete keep the rest intact; the last routine cannot be deleted", () => {
  const state = newState();
  const original = state.routines[0];
  const copy = duplicateRoutine(state, original.id);
  assert.equal(copy.routines.length, 2);
  assert.equal(copy.routines[1].name, "Tren superior (copia)");
  assert.deepEqual(copy.routines[1].days, []);
  assert.notEqual(copy.routines[1].exercises[0].id, original.exercises[0].id);
  assert.equal(deleteRoutine(copy, original.id).routines.length, 1);
  assert.throws(() => deleteRoutine(state, original.id), /al menos una/);
});

test("search ignores accents and finds custom exercises; duplicates are not created", () => {
  assert.ok(searchExercises("extension cuadriceps").some((e) => e.name === "Extensión de cuádriceps"));
  assert.ok(searchExercises("", [], "Glúteos").every((e) => e.muscle === "Glúteos"));
  const { state, exercise } = addCustomExercise(newState(), "Máquina aductora", "Piernas");
  assert.equal(exercise.muscle, "Piernas");
  assert.equal(searchExercises("aductora", state.customExercises)[0].custom, true);
  assert.equal(addCustomExercise(state, "maquina aductora").state, state);
  assert.equal(addCustomExercise(state, "press de BANCA").exercise.id, "press-banca");
});

test("version 1 data keeps the current routine, history and active workout", () => {
  const legacyRoutine = { name: "Mi rutina", exercises: [{ name: "Press de banca", muscle: "Pecho", sets: 2, reps: 10, kg: 60 }] };
  const v1 = {
    version: 1,
    routine: legacyRoutine,
    sessions: [{ id: "s1", routineName: "Mi rutina", finishedAt: 5, duration: 30, volume: 600, records: [{ exercise: "Press de banca", kg: 60, reps: 10 }] }],
    active: { routine: legacyRoutine, startedAt: 1, exercise: 0, sets: [[{ kg: 60, reps: 10, done: true }, { kg: 60, reps: 10, done: false }]] },
    weekGoal: 4,
    streak: { schedules: [], attendance: [] },
  };
  const state = readState(JSON.stringify(v1));
  assert.equal(state.version, 2);
  assert.equal(state.routines.length, 1);
  assert.equal(state.routines[0].name, "Mi rutina");
  assert.equal(state.routines[0].exercises[0].kg, 60);
  assert.equal(state.sessions.length, 1);
  assert.equal(state.active.routineId, state.routines[0].id);
  assert.deepEqual(resumePoint(state.active), { exercise: 0, set: 1 });
});

test("last time, reuse and resume point follow the exact set", () => {
  const sessions = [
    { id: "a", finishedAt: 100, duration: 1, volume: 0, records: [{ exercise: "Sentadilla", kg: 55, reps: 10 }] },
    { id: "b", finishedAt: 200, duration: 1, volume: 0, records: [{ exercise: "Sentadilla", kg: 60, reps: 8 }, { exercise: "Sentadilla", kg: 60, reps: 7 }] },
  ];
  const last = lastPerformance(sessions, "sentadilla");
  assert.deepEqual([last.kg, last.reps], [60, 8]);
  const routine = { name: "Piernas", days: [], exercises: exercisesFromPicks(pick("Sentadilla", "Prensa de piernas"), { sets: 3, reps: 10 }) };
  let workout = newWorkout(1000, routine, sessions);
  assert.deepEqual(workout.sets[0].map((s) => s.kg), [60, 60, 60]);
  assert.deepEqual(workout.sets[1].map((s) => s.kg), [null, null, null]);
  workout = reuseLast(workout, 0, last);
  assert.deepEqual(workout.sets[0].map((s) => [s.kg, s.reps]), [[60, 8], [60, 7], [60, 7]]);
  workout.sets[0][0].done = true;
  workout.sets[0][1].done = true;
  assert.deepEqual(resumePoint(workout), { exercise: 0, set: 2 });
  workout.sets[0][2].done = true;
  assert.deepEqual(resumePoint(workout), { exercise: 1, set: 0 });
  const restored = readState(JSON.stringify({ ...newState(), active: workout }));
  assert.deepEqual(resumePoint(restored.active), { exercise: 1, set: 0 });
});

test("a pending weight cannot be marked done in saved data", () => {
  const routine = { name: "Piernas", days: [], exercises: exercisesFromPicks(pick("Sentadilla")) };
  const workout = newWorkout(1000, routine);
  workout.sets[0][0].done = true;
  assert.equal(readState(JSON.stringify({ ...newState(), active: workout })).active, null);
});

test("swapping an exercise only changes today's session, never the routine or history", () => {
  const { state, routine } = saveRoutine(newState(), { name: "Piernas", days: [], exercises: exercisesFromPicks(pick("Prensa de piernas", "Curl femoral")) });
  const before = structuredClone(state.routines);
  let workout = newWorkout(1000, routine, []);
  workout = swapExercise(workout, 0, LIBRARY.find((e) => e.name === "Sentadilla hack"));
  assert.equal(workout.routine.exercises[0].name, "Sentadilla hack");
  assert.equal(workout.routine.exercises[0].replaces, "Prensa de piernas");
  assert.deepEqual(state.routines, before);
  workout.sets[0][0] = { kg: 80, reps: 10, done: true };
  assert.throws(() => swapExercise(workout, 0, LIBRARY[0]), /Ya registraste/);
  const session = finishWorkout(workout, 61000);
  assert.deepEqual(session.records, [{ exercise: "Sentadilla hack", kg: 80, reps: 10, ref: "hack", replaces: "Prensa de piernas" }]);
  assert.equal(session.routineId, routine.id);
  const back = swapExercise(newWorkout(1000, routine), 0, { name: "Sentadilla hack", muscle: "Piernas" });
  assert.equal(swapExercise(back, 0, { name: "Prensa de piernas", muscle: "Piernas" }).routine.exercises[0].replaces, undefined);
});

test("improvements report one more rep with the same weight, or more weight", () => {
  const previous = { id: "p", finishedAt: 100, duration: 1, volume: 0, records: [{ exercise: "Press de banca", kg: 60, reps: 8 }, { exercise: "Sentadilla", kg: 80, reps: 5 }, { exercise: "Remo con barra", kg: 50, reps: 10 }] };
  const session = { id: "n", finishedAt: 200, duration: 1, volume: 0, records: [{ exercise: "Press de banca", kg: 60, reps: 9 }, { exercise: "Sentadilla", kg: 82.5, reps: 5 }, { exercise: "Remo con barra", kg: 50, reps: 9 }, { exercise: "Plancha", kg: 0, reps: 1 }] };
  const list = improvements(session, [previous, session]);
  assert.deepEqual(list.map((item) => item.text), [
    "Press de banca · una repetición más con 60 kg",
    "Sentadilla · 2,5 kg más que la última vez (82,5 kg × 5)",
  ]);
});

test("Mis rutinas follow the week: Monday first, by each routine's first day, routines without days last", async () => {
  const { routinesByWeek } = await import("../model.js");
  const r = (id, days) => ({ id, days });
  // Felipe's case: Tuesday was moved from «Espalda» to «Pecho», which was made last.
  const list = [r("piernas", [1]), r("espalda", [3]), r("libre", []), r("pecho", [2]), r("finde", [0, 6])];
  assert.deepEqual(routinesByWeek(list).map((x) => x.id), ["piernas", "pecho", "espalda", "finde", "libre"]);
  assert.deepEqual(list.map((x) => x.id), ["piernas", "espalda", "libre", "pecho", "finde"]);
});
