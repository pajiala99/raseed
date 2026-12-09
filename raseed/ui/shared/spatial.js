// Raseed's spatial cues (10 Dec), on every page: what the pointer rests on catches a soft light that follows it (the
// gaze highlight of visionOS), and what is pressed gives off a ring (a pinch). A plain script, not a module, because
// the landing page has none. It changes nothing a page does, only how pressing and pointing look.
(() => {
  const GAZE = ".btn,.chip,.rec,a.qrow,.kpi,.role,.lift";
  const PRESS = ".btn,.chip,.rec,a.qrow,.seg button,.lift";
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const el = e.target instanceof Element ? e.target.closest(GAZE) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--gx", `${Math.round(e.clientX - r.left)}px`);
    el.style.setProperty("--gy", `${Math.round(e.clientY - r.top)}px`);
  }, { passive: true });
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  addEventListener("pointerdown", (e) => {
    if (still.matches) return;
    const el = e.target instanceof Element ? e.target.closest(PRESS) : null;
    if (!el || el.disabled) return;
    el.classList.remove("pinched");
    void el.offsetWidth;   // start the ring again on a second press
    el.classList.add("pinched");
    clearTimeout(el._pinch);
    el._pinch = setTimeout(() => el.classList.remove("pinched"), 450);
  }, { passive: true });
})();
