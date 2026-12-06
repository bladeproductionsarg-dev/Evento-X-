import { html } from "./model.js";
import { streakStats } from "./streak.js";
import { streakTile } from "./streak-ui.js";
export function renderHomeScreen(state, icon) {
  const routine = state.active?.routine ?? state.routine;
  const stats = streakStats(state.streak);
  const configured = state.streak.schedules.length > 0;
  const goal = stats.weekGoal;
  const percentage = goal
    ? Math.min(100, Math.round((stats.weekCount / goal) * 100))
    : 0;
  return `<section class="home-intro"><span class="eyebrow">TU ESPACIO DE ENTRENAMIENTO</span><h1>Superá tus<br />límites.</h1><p>Un entrenamiento a la vez.</p><div class="hero-x" aria-hidden="true"></div></section>
    ${streakTile(state.streak)}
    <section class="panel workout-hero" aria-labelledby="today-title"><div class="hero-top"><span class="eyebrow">${state.active ? "TU ENTRENAMIENTO EN CURSO" : "TU ENTRENAMIENTO"}</span><span class="tag">${icon("spark")} FUERZA</span></div><span class="x-mark hero-emblem" aria-hidden="true"></span><h2 id="today-title">${html(routine.name)}</h2><p class="workout-meta">${icon("dumbbell")} ${routine.exercises.length} ejercicios <span>·</span> ${routine.exercises.reduce((n, e) => n + e.sets, 0)} series</p><button class="button primary wide" data-action="start">${state.active ? "Continuar entrenamiento" : "Empezar entrenamiento"}${icon("arrow")}</button><a class="section-link" href="#rutina">Ver mi rutina →</a></section>
    <div class="stats-grid"><section class="panel stat"><div class="stat-label">${icon("calendar")} ESTA SEMANA</div><strong class="stat-number">${stats.weekCount} <small>/ ${goal}</small></strong><span class="stat-caption">asistencias confirmadas</span></section><section class="panel stat"><div class="stat-label">${icon("trophy")} MEJOR RACHA</div><strong class="stat-number">${stats.best} <small>días</small></strong><span class="stat-caption">tu récord de constancia</span></section></div>
    <section><div class="section-row"><h2 class="section-heading">Tu calendario</h2><a class="section-link" href="#racha">Configurar →</a></div><div class="panel goal-panel">${configured ? `<div class="goal-caption"><span>Asistencias de esta semana</span><strong>${percentage} %</strong></div><div class="track" role="progressbar" aria-label="Meta semanal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percentage}"><span style="width:${percentage}%"></span></div><div class="week-days">${stats.week.map((day) => `<span class="week-day"><span>${day.short}</span><span class="day-dot ${day.done ? "done" : ""} ${day.today ? "today" : ""}" aria-label="${day.name}${day.planned ? ", programado" : ", descanso"}${day.done ? ", completado" : ""}">${day.done ? icon("check") : day.planned ? "·" : ""}</span></span>`).join("")}</div>` : `<p class="muted tiny">Elegí cuántos días vas al gimnasio y cuáles son. Tu racha sigue tu calendario.</p><a href="#racha" class="button secondary wide" style="margin-top:16px">Configurar mi racha</a>`}</div></section>`;
}
