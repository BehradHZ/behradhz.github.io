// The text is authored in index.html; the canvas only renders its scroll-driven visual.
(() => {
  const section = document.querySelector(".character-reveal");
  if (!section) return;
  const frame = section.querySelector(".character-reveal-frame");
  const canvas = section.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const lines = [...section.querySelectorAll("#reveal-title span")].map(line => line.textContent);
  const longest = Math.max(...lines.map(line => line.length));
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&*+-=<>?@/.:[]";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--acid").trim();
  const ink = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim();
  let width, height, fontSize, cellWidth, cellHeight, columns, rows;
  let targets = new Map();
  let raf = 0;
  let lastTick = -1;

  function hash(value) {
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
  }

  const clamp = value => Math.max(0, Math.min(1, value));

  function draw() {
    raf = 0;
    const rect = section.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) return;
    const distance = Math.max(1, section.offsetHeight - frame.offsetHeight);
    const progress = reduced.matches ? 1 : clamp(-rect.top / distance);
    const tick = Math.round(progress * 100);
    if (tick === lastTick) return;
    lastTick = tick;
    const p = tick / 100;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `400 ${fontSize}px "IBM Plex Mono", monospace`;

    const left = (width - columns * cellWidth) / 2;
    const top = (height - rows * cellHeight) / 2;
    const noiseColors = ["#252525", "#393939", "#555555", "#695443", "#343434"];

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const id = row * columns + col;
        const target = targets.get(id);
        const jitter = hash(id + tick * 7919 + 42);
        const glyph = alphabet[Math.floor(jitter * alphabet.length)];
        let color = noiseColors[Math.floor(hash(id * 17 + tick * 23) * noiseColors.length)];
        let char = glyph;
        let opacity = 1 - p * .72;
        if (target) {
          const threshold = .12 + .72 * target.order;
          if (p >= threshold) {
            char = target.char;
            color = target.accent ? accent : ink;
            opacity = 1;
          } else if (p > threshold - .16) {
            color = accent;
            opacity = .85;
          }
        }
        // The letters immediately surrounding the message recede as it resolves.
        if (!target && Math.abs(row - (rows - 1) / 2) <= lines.length &&
          Math.abs(col - (columns - 1) / 2) <= longest / 2 + 2) opacity *= 1 - p * .65;
        if (char === " ") continue;
        ctx.globalAlpha = opacity;
        ctx.fillStyle = color;
        ctx.fillText(char, left + (col + .5) * cellWidth, top + (row + .5) * cellHeight);
      }
    }
    ctx.globalAlpha = 1;
  }

  function schedule() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function resize() {
    width = frame.clientWidth;
    height = frame.clientHeight;
    if (!width || !height) return;

    const scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);

    fontSize = Math.max(12, Math.min(34, width / ((longest + 8) * .64)));
    cellWidth = fontSize * .64;
    cellHeight = fontSize * 1.35;
    columns = Math.floor(width / cellWidth);
    rows = Math.floor(height / cellHeight);
    targets = new Map();

    lines.forEach((line, lineIndex) => {
      const row = Math.floor((rows - (lines.length * 2 - 1)) / 2) + lineIndex * 2;
      const start = Math.floor((columns - line.length) / 2);
      [...line].forEach((char, index) => {
        const id = row * columns + start + index;
        targets.set(id, {
          char,
          accent: lineIndex === lines.length - 1,
          order: .55 * (lineIndex * longest + index) / (lines.length * longest) + .45 * hash(id + 59),
        });
      });
    });
    lastTick = -1;
    schedule();
  }

  section.setAttribute("data-reveal-ready", "");
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", resize);
  reduced.addEventListener("change", resize);
  document.fonts.ready.then(resize);
  resize();
})();
