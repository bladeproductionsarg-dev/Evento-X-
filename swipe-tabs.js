// Swipe between the main sections with a finger, as on any Android app: the screen follows the finger and,
// past a quarter of the width (or with a quick flick), the next section comes in from that side. Vertical
// scrolling stays native (the app shell has touch-action: pan-y). Only transform and opacity move: no layout per frame.

const SKIP = "input:not([type=checkbox]):not([type=radio]), textarea, [contenteditable], dialog, .leaflet-container, [data-no-swipe]";

// Something that scrolls sideways (a row of chips, a chart) keeps the gesture for itself.
function scrollsSideways(element, stop) {
  for (let node = element; node && node !== stop; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 2) {
      const overflow = getComputedStyle(node).overflowX;
      if (overflow === "auto" || overflow === "scroll") return true;
    }
  }
  return false;
}

// A finger is on the screen: a repaint that replaces the screen now would orphan the gesture (touch events keep
// going to the removed element), so redraws wait until it lifts (see redrawKeepingPlace in app.js).
let touching = false;
let touchedAt = 0;
// A lost touchend (the finger lifted over something that was replaced) never blocks redraws for long.
export const fingerDown = () => touching && performance.now() - touchedAt < 4000;

export function enableTabSwipe({ main, surface = main, routes, current, go, blocked = () => false, motion = () => true }) {
  let start = null;
  let dx = 0;
  let axis = null;
  const reset = () => {
    main.style.transform = "";
    main.style.opacity = "";
    main.classList.remove("is-swiping");
  };
  surface.addEventListener(
    "touchstart",
    (event) => {
      start = null;
      touching = true;
      touchedAt = performance.now();
      if (event.touches.length !== 1 || blocked()) return;
      const index = routes.indexOf(current());
      if (index < 0) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(SKIP) || target?.closest(".bottom-nav") || scrollsSideways(target, surface)) return;
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY, at: performance.now(), index };
      dx = 0;
      axis = null;
    },
    { passive: true },
  );
  surface.addEventListener(
    "touchmove",
    (event) => {
      if (!start) return;
      const touch = event.touches[0];
      const x = touch.clientX - start.x;
      const y = touch.clientY - start.y;
      if (!axis) {
        if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
        axis = Math.abs(x) > Math.abs(y) * 1.2 ? "x" : "y";
        if (axis === "x") main.classList.add("is-swiping");
      }
      if (axis !== "x") return;
      // At the first and last section the screen resists instead of following.
      const edge = (x > 0 && start.index === 0) || (x < 0 && start.index === routes.length - 1);
      dx = edge ? x * 0.2 : x;
      if (!motion()) return;
      main.style.transform = `translate3d(${dx}px, 0, 0)`;
      main.style.opacity = String(1 - Math.min(Math.abs(dx) / window.innerWidth, 1) * 0.4);
    },
    { passive: true },
  );
  const end = (event) => {
    if (!event?.touches?.length) touching = false;
    if (!start || axis !== "x") {
      start = null;
      return;
    }
    const width = window.innerWidth;
    const elapsed = Math.max(1, performance.now() - start.at);
    const step = dx < 0 ? 1 : -1;
    const next = routes[start.index + step];
    const fling = Math.abs(dx) > 40 && Math.abs(dx) / elapsed > 0.45;
    start = null;
    if (next && (Math.abs(dx) > width * 0.22 || fling)) {
      if (!motion()) {
        reset();
        go(next, step);
        return;
      }
      const out = main.animate(
        [{ transform: `translate3d(${dx}px, 0, 0)`, opacity: main.style.opacity || 1 }, { transform: `translate3d(${-step * width * 0.35}px, 0, 0)`, opacity: 0 }],
        { duration: 120, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" },
      );
      out.finished
        .catch(() => {})
        .then(() => {
          // Stay invisible until the next section paints (render() clears this): no flash of the old one.
          main.classList.remove("is-swiping");
          main.style.transform = "";
          main.style.opacity = "0";
          out.cancel();
          go(next, step);
        });
      return;
    }
    // Not far enough: back into place.
    if (!dx || !motion()) return reset();
    const back = main.animate([{ transform: `translate3d(${dx}px, 0, 0)`, opacity: main.style.opacity || 1 }, { transform: "translate3d(0, 0, 0)", opacity: 1 }], {
      duration: 180,
      easing: "cubic-bezier(.2, .8, .2, 1)",
    });
    reset();
    void back;
  };
  surface.addEventListener("touchend", end);
  surface.addEventListener("touchcancel", end);
}
