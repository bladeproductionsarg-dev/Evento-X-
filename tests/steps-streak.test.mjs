import test from "node:test";
import assert from "node:assert/strict";
import { stepStreak, stepLevel } from "../steps-streak.js";

const days = (counts, todayIndex = counts.length - 1) => counts.map((count, i) => ({ key: `d${i}`, count, today: i === todayIndex }));

test("today counts once the goal is reached; until then yesterday's streak stays alive", () => {
  assert.deepEqual(
    (({ current, metToday }) => ({ current, metToday }))(stepStreak(days([9000, 8500, 3000]), 8000)),
    { current: 2, metToday: false },
  );
  assert.equal(stepStreak(days([9000, 8500, 8001]), 8000).current, 3);
  assert.equal(stepStreak(days([9000, 8500, 8001]), 8000).metToday, true);
});

test("a missed or unknown day breaks the streak; the best run is kept", () => {
  const streak = stepStreak(days([9000, 9000, 9000, 100, 9000, 3000]), 8000);
  assert.equal(streak.current, 1);
  assert.equal(streak.best, 3);
  assert.equal(stepStreak(days([9000, null, 9000, 9000]), 8000).current, 2);
});

test("four stars, never listed in the app", () => {
  assert.deepEqual([1, 6, 7, 20, 21, 44, 45, 300].map(stepLevel), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(stepStreak(days([1000]), 8000).level, 0);
});
