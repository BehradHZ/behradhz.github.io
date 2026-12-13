// Browsers do not expose an absolute pointer position before a pointer event.
// Start at the viewport center, or keep the last observed position on navigation.
(() => {
  let pointer;
  let render = () => {};
  try {
    const previous = JSON.parse(sessionStorage.getItem("pattern-pointer"));
    if (Array.isArray(previous) && previous.length === 2 && previous.every(Number.isFinite)) pointer = previous;
  } catch {}
  function observe(event) {
    if (event.pointerType === "touch") return;
    pointer = [event.clientX, event.clientY];
    render();
  }
  for (const type of ["pointerover", "pointermove", "pointerdown"]) {
    document.addEventListener(type, observe, { passive: true, capture: true });
  }
  window.addEventListener("pagehide", () => {
    if (pointer) try { sessionStorage.setItem("pattern-pointer", JSON.stringify(pointer)); } catch {}
  });
  function setup() {
    const footer = document.querySelector(".home-status");
    if (!footer) return;
    const clock = footer.querySelector("time");
    const hours = footer.querySelector("[data-clock-hours]");
    const minutes = footer.querySelector("[data-clock-minutes]");
    const x = footer.querySelector("[data-pointer-x]");
    const y = footer.querySelector("[data-pointer-y]");
    const format = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    function updateClock() {
      const now = new Date();
      const parts = Object.fromEntries(format.formatToParts(now).map(({ type, value }) => [type, value]));
      hours.textContent = parts.hour; minutes.textContent = parts.minute;
      clock.dateTime = now.toISOString();
    }
    render = () => {
      const [px, py] = pointer || [innerWidth / 2, innerHeight / 2];
      x.textContent = String(Math.round(Math.max(0, Math.min(px, innerWidth)))).padStart(4, "0");
      y.textContent = String(Math.round(Math.max(0, Math.min(py, innerHeight)))).padStart(4, "0");
    };
    window.addEventListener("resize", render);
    const meridians = [...footer.querySelectorAll(".globe-meridian")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function rotateGlobe(time) {
      if (!reduced.matches) meridians.forEach((path, i) => {
        const phase = (time / 3600 + i / meridians.length) % 1;
        const control = 32 + 40 * Math.sin((phase - .5) * Math.PI);
        path.setAttribute("d", `M32 2 C${control} 2 ${control} 32 32 32`);
      });
      requestAnimationFrame(rotateGlobe);
    }
    requestAnimationFrame(rotateGlobe);
    render(); updateClock(); setInterval(updateClock, 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
  else setup();
})();
