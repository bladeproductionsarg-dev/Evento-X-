// 0.7.5 (Felipe): the steps streak. Days in a row reaching the daily step goal, with its own four stars.
// Like the gym fires, which star comes on which day is a surprise: the app never lists the thresholds.
// Today counts once the goal is reached; until then the streak is still alive from yesterday.

export function stepLevel(days) {
  if (days >= 45) return 4;
  if (days >= 21) return 3;
  if (days >= 7) return 2;
  return 1;
}

/** `days` = [{ key, count, today }] oldest first (null count = unknown). */
export function stepStreak(days, goal) {
  const list = [...days];
  const today = list.at(-1);
  const metToday = Boolean(today?.today && today.count != null && today.count >= goal);
  let current = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const day = list[i];
    if (day.today && !metToday) continue; // today still in play
    if (day.count != null && day.count >= goal) current++;
    else break;
  }
  let best = 0;
  let run = 0;
  for (const day of list) {
    if (day.count != null && day.count >= goal) best = Math.max(best, ++run);
    else if (!(day.today && !metToday)) run = 0;
  }
  return { current, metToday, best, level: current ? stepLevel(current) : 0, bestLevel: best ? stepLevel(best) : 0 };
}

// Shown once per day, the first time the goal is reached with the app on screen.
const KEY = "evento-x:steps-streak-celebrated";
export function stepCelebrationDue(streak, todayKey) {
  if (!streak.metToday) return false;
  try {
    return localStorage.getItem(KEY) !== todayKey;
  } catch {
    return false;
  }
}
export function markStepCelebrated(todayKey) {
  try {
    localStorage.setItem(KEY, todayKey);
  } catch {}
}
