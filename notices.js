import { registerPlugin } from "@capacitor/core";
import { isNative } from "./native.js";
import { dateKey, scheduleFor, streakStats } from "./streak.js";
import { exerciseDone, exerciseProposal, isRepsOnly, lastSessionToday, liftText, resumePoint } from "./model.js";
import { currentStepStreak } from "./steps.js";

// 0.8.1 (Felipe): notifications (arrival, steps goal, full day, 20:00 reminder) and the workout on the lock screen.
// Android decides when to post them; the app only hands over what it alone knows.
const Notices = registerPlugin("EventoNotifications");

/** What Android needs to word the notices: gym days, today's routine, both streaks, gym done today. */
export function noticePlan(state, now = new Date()) {
  const today = dateKey(now);
  const routines = {};
  for (const routine of state.routines) for (const day of routine.days ?? []) routines[day] ??= routine.name;
  const stats = streakStats(state.streak, now);
  const attended = state.streak.attendance.some((item) => item.date === today);
  let stepStreak = 0;
  try {
    stepStreak = currentStepStreak(now).current ?? 0;
  } catch {}
  return {
    gymDays: state.streak.schedules.length ? scheduleFor(state.streak, today) : [],
    routines,
    streak: stats.current,
    stepStreak,
    gymDoneDate: attended || lastSessionToday(state, now) ? today : null,
  };
}

/** The open workout as the lock screen shows it: the current exercise and what «Hecho» marks for each. */
export function workoutNotice(workout, sessions = []) {
  if (!workout) return { active: false };
  const exercises = workout.routine.exercises.map((exercise, i) => {
    const proposal = exerciseProposal(workout, i, sessions);
    const repsOnly = isRepsOnly(exercise);
    const kg = repsOnly ? 0 : proposal.kg ?? 0;
    const reps = proposal.reps ?? exercise.reps;
    return {
      name: exercise.name,
      plan: `${exercise.sets} × ${exercise.reps}${repsOnly ? " · solo repeticiones" : ""}`,
      // Without a weight to propose (first time, nothing planned) the button would mark 0 kg: open the app instead.
      proposal: repsOnly || proposal.kg != null ? liftText({ kg, reps }) : "",
      kg,
      reps,
      canMark: repsOnly || proposal.kg != null,
      done: exerciseDone(workout, i),
    };
  });
  return { active: true, routine: workout.routine.name, startedAt: workout.startedAt, current: resumePoint(workout).exercise, exercises };
}

let lastPlan = "";
let lastWorkout = "";
export function syncNotices(state) {
  if (!isNative) return;
  const plan = JSON.stringify(noticePlan(state));
  if (plan !== lastPlan) {
    lastPlan = plan;
    Notices.sync(JSON.parse(plan)).catch(() => (lastPlan = ""));
  }
  const workout = JSON.stringify(workoutNotice(state.active, state.sessions));
  if (workout !== lastWorkout) {
    lastWorkout = workout;
    Notices.workout(JSON.parse(workout)).catch(() => (lastWorkout = ""));
  }
}

/** Buttons pressed on the lock screen, oldest first ({type: "done" | "focus", index, name, kg, reps}). */
export async function takeWorkoutActions() {
  if (!isNative) return [];
  try {
    return (await Notices.takeWorkoutActions()).actions ?? [];
  } catch {
    return [];
  }
}
export async function onWorkoutActions(callback) {
  if (isNative) await Notices.addListener("workoutAction", callback);
}
