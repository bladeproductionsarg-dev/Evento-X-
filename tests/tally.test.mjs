import test from "node:test";
import assert from "node:assert/strict";
import { tallyGroups } from "../tally.js";

test("marks come in groups of the days per week; a full group is slashed until the next day", () => {
  assert.deepEqual(tallyGroups(0, 4), { group: 4, marks: 0, closed: 0, complete: false });
  assert.deepEqual(tallyGroups(3, 4), { group: 4, marks: 3, closed: 0, complete: false });
  assert.deepEqual(tallyGroups(4, 4), { group: 4, marks: 4, closed: 0, complete: true });
  assert.deepEqual(tallyGroups(5, 4), { group: 4, marks: 1, closed: 1, complete: false });
  assert.deepEqual(tallyGroups(21, 7), { group: 7, marks: 7, closed: 2, complete: true });
  assert.equal(tallyGroups(5, 0).group, 1);
  assert.equal(tallyGroups(5, 12).group, 7);
});
