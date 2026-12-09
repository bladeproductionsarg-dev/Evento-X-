import { isNative } from "./native.js";
import { dateKey, saveSchedule, mergeVisits, streakStats } from "./streak.js";
import {
  getGymStatus,
  saveGym,
  locate,
  verifyGym,
  enableBackground,
  disableBackground,
  clearGym,
  listenForVisits,
} from "./location.js";
import { openGymMap, placeFromMaps, takeSharedPlace } from "./gym-map.js";

export function createStreakController({
  getState,
  setStreak,
  render,
  persist,
  onAttendance = () => {},
  onStatus = () => {},
  toast,
  route,
}) {
  let status = {
    gym: null,
    visits: [],
    trackingActive: false,
    locationEnabled: true,
  };
  const schedule = getState().streak.schedules.at(-1);
  const freshGym = () => ({
    name: "Mi gimnasio",
    latitude: null,
    longitude: null,
    radius: 200,
  });
  const draft = {
    count: schedule?.weekdays.length || 3,
    weekdays: [...(schedule?.weekdays || [])],
    gym: freshGym(),
  };
  let lastAutoCheck = 0;
  let busy = false,
    dirty = false,
    lastDay = dateKey();
  // A status check may be running (it can take a few seconds): a tap waits for it instead of being ignored.
  async function idle() {
    for (let waited = 0; busy && waited < 15000; waited += 150)
      await new Promise((resolve) => setTimeout(resolve, 150));
    if (busy) toast("Esperá a que termine la consulta de ubicación.");
    return !busy;
  }
  function redraw() {
    const scroll = window.scrollY;
    render();
    window.scrollTo(0, scroll);
  }
  function accept(next) {
    status = { ...next, feedback: next.feedback || status.feedback || "" };
    if (status.gym && !dirty) draft.gym = { ...status.gym };
    const streak = getState().streak;
    const updated = mergeVisits(streak, next.visits || []);
    setStreak(updated);
    if (
      JSON.stringify(updated.attendance) !== JSON.stringify(streak.attendance)
    ) {
      void persist();
      onAttendance();
    }
    onStatus(status);
    if (["inicio", "racha"].includes(route())) redraw();
  }
  async function refresh({ auto = false } = {}) {
    if (busy) return;
    busy = true;
    try {
      const next = await getGymStatus();
      accept(next);
      if (
        auto &&
        isNative &&
        Date.now() - lastAutoCheck > 10 * 60000 &&
        next.gym &&
        next.preciseGranted &&
        streakStats(getState().streak).status === "pending"
      )
      {
        lastAutoCheck = Date.now();
        accept(await verifyGym());
      }
    } catch (error) {
      status.feedback =
        error.message || "Revisá la ubicación y los permisos del teléfono.";
    } finally {
      busy = false;
    }
  }
  const actions = [
    "streak-frequency",
    "streak-use-routines",
    "streak-weekday",
    "locate-gym",
    "map-gym",
    "verify-gym",
    "enable-background",
    "disable-background",
  ];
  async function handle(action, button) {
    if (action === "streak-frequency") {
      draft.count = Number(button.dataset.count);
      draft.weekdays = draft.weekdays.slice(0, draft.count);
      redraw();
      return;
    }
    if (action === "streak-use-routines") {
      draft.weekdays = button.dataset.days.split(",").map(Number);
      draft.count = draft.weekdays.length;
      redraw();
      return;
    }
    if (action === "streak-weekday") {
      const day = Number(button.dataset.day);
      if (draft.weekdays.includes(day))
        draft.weekdays = draft.weekdays.filter((item) => item !== day);
      else if (draft.weekdays.length < draft.count) draft.weekdays.push(day);
      else {
        toast(
          `Ya elegiste ${draft.count} días. Deseleccioná uno para cambiarlo.`,
        );
        return;
      }
      redraw();
      return;
    }
    if (action === "enable-background") {
      document.querySelector("#background-dialog").showModal();
      return;
    }
    if (action === "map-gym") {
      const known = Number.isFinite(draft.gym.latitude) && Number.isFinite(draft.gym.longitude);
      openGymMap({
        start: known ? draft.gym : null,
        radius: draft.gym.radius || 150,
        locate,
        toast,
        onPick: usePlace,
      });
      return;
    }
    if (!(await idle())) return;
    busy = true;
    button.disabled = true;
    try {
      if (action === "locate-gym") {
        const point = await locate();
        if (point.accuracy > 200)
          throw new Error(
            "Esperá una mejor señal GPS antes de guardar el gimnasio.",
          );
        draft.gym.latitude = Number(point.latitude.toFixed(7));
        draft.gym.longitude = Number(point.longitude.toFixed(7));
        dirty = true;
        redraw();
        toast("Ubicación elegida. Guardá el gimnasio para confirmarla.");
      } else if (action === "verify-gym") {
        const next = await verifyGym();
        const scheduled = streakStats(getState().streak).status !== "rest";
        next.feedback = next.inside
          ? scheduled
            ? "Estás en tu gimnasio. Asistencia de hoy confirmada."
            : "Estás en tu gimnasio. Hoy es descanso: tu racha se conserva."
          : `Estás fuera de la zona (${Math.round(next.distance)} m del gimnasio).`;
        accept(next);
        toast(next.feedback);
      } else if (action === "disable-background") {
        accept(await disableBackground());
        toast("Detección con la app cerrada desactivada.");
      }
    } catch (error) {
      toast(error.message || "No se pudo completar la acción.");
      if (action === "verify-gym") {
        status.feedback = error.message || "";
        try { accept(await getGymStatus()); } catch {}
      }
    } finally {
      busy = false;
      if (button.isConnected) button.disabled = false;
    }
  }
  // A place from the map or from Google Maps fills the form; the gym is saved when the user confirms it.
  function usePlace(place) {
    draft.gym.latitude = place.latitude;
    draft.gym.longitude = place.longitude;
    if (place.radius) draft.gym.radius = place.radius;
    // The place's name replaces the default one, never a name the user wrote.
    if (place.name && (!draft.gym.name.trim() || draft.gym.name === freshGym().name)) draft.gym.name = place.name.slice(0, 60);
    dirty = true;
    redraw();
    document.querySelector("#gym-form")?.closest("details")?.setAttribute("open", "");
    document.querySelector("#gym-form")?.scrollIntoView({ block: "center", behavior: "smooth" });
    toast(`Lugar elegido${place.name ? `: ${place.name}` : ""}. Guardá el gimnasio para confirmarlo.`);
  }
  async function sharedPlace(text, goToStreak) {
    try {
      const place = await placeFromMaps(text);
      goToStreak();
      setTimeout(() => usePlace(place), 250);
    } catch (error) {
      toast(error.message);
    }
  }
  function input(event) {
    if (!event.target.closest("#gym-form")) return;
    const field = {
      "gym-name": "name",
      latitude: "latitude",
      longitude: "longitude",
      radius: "radius",
    }[event.target.name];
    if (field) {
      draft.gym[field] =
        field === "name"
          ? event.target.value
          : event.target.value === ""
            ? null
            : Number(event.target.value);
      dirty = true;
    }
  }
  async function submit(event) {
    if (!["schedule-form", "gym-form"].includes(event.target.id)) return;
    event.preventDefault();
    if (event.target.id === "schedule-form") {
      if (draft.weekdays.length !== draft.count) {
        toast(`Elegí exactamente ${draft.count} días.`);
        return;
      }
      setStreak(saveSchedule(getState().streak, draft.weekdays));
      await persist();
      redraw();
      toast("Calendario de racha guardado.");
      void refresh({ auto: true });
    } else {
      if (!event.target.reportValidity()) return;
      const fields = event.target.elements;
      if (fields.latitude.value === "" || fields.longitude.value === "") {
        toast("Elegí el lugar en el mapa o usá tu ubicación actual.");
        return;
      }
      if (!(await idle())) return;
      const gym = {
        name: fields["gym-name"].value.trim(),
        latitude: Number(fields.latitude.value),
        longitude: Number(fields.longitude.value),
        radius: Number(fields.radius.value),
      };
      busy = true;
      try {
        dirty = false;
        accept(await saveGym(gym));
        toast("Gimnasio guardado. Tu racha ya tiene un lugar.");
      } catch (error) {
        toast(error.message || "No se pudo guardar el gimnasio.");
      } finally {
        busy = false;
      }
      void refresh({ auto: true });
    }
  }
  async function reset() {
    if (busy) throw new Error("Esperá a que termine la consulta de ubicación.");
    status = await clearGym();
    draft.count = 3;
    draft.weekdays = [];
    draft.gym = freshGym();
    dirty = false;
  }
  function init() {
    const main = document.querySelector("main");
    main.addEventListener("input", input);
    main.addEventListener("change", input);
    main.addEventListener("submit", (event) => {
      void submit(event).catch((error) => toast(error.message));
    });
    document
      .querySelector("#cancel-background")
      .addEventListener("click", () =>
        document.querySelector("#background-dialog").close(),
      );
    document
      .querySelector("#confirm-background")
      .addEventListener("click", async () => {
        document.querySelector("#background-dialog").close();
        try {
          const next = await enableBackground();
          accept(next);
          toast(
            next.settingsOpened
              ? "En Permisos → Ubicación, elegí «Permitir siempre» y ubicación precisa."
              : "Detección automática activada.",
          );
        } catch (error) {
          toast(error.message || "No se pudo activar la detección.");
        }
      });
    void listenForVisits(accept).catch(() => {});
    void takeSharedPlace((text) => sharedPlace(text, () => (window.location.hash = "#racha"))).catch(() => {});
    void refresh({ auto: true });
    setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (dateKey() !== lastDay) {
        lastDay = dateKey();
        if (["inicio", "racha"].includes(route())) redraw();
      }
      if (isNative) void refresh({ auto: true });
    }, 60000);
  }
  return {
    get status() {
      return status;
    },
    draft,
    refresh,
    handle,
    handles: (action) => actions.includes(action),
    reset,
    init,
  };
}
